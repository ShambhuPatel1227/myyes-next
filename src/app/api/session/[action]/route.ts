import { NextResponse, type NextRequest } from "next/server";
import { platformTokens } from "@/domain/platform-contract";
import { PLATFORM_URL } from "@/lib/platform-url";

/**
 * Keeps the platform refresh token in an HttpOnly cookie, out of reach of page scripts. The
 * browser only ever holds the short-lived access token, and calls the platform API with it.
 */
const COOKIE = "myyes_refresh";
/** The platform enforces the shorter staff expiry and absolute session lifetime. */
const MAX_AGE = 7 * 24 * 60 * 60;
const options = {
  httpOnly: true,
  sameSite: "strict",
  secure: process.env.NODE_ENV === "production",
  path: "/api/session",
} as const;

const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
const signedOut = (body: unknown = { session: null }, status = 200) => {
  const response = reply(body, status);
  response.cookies.set(COOKIE, "", { ...options, maxAge: 0 });
  return response;
};

async function platform(request: NextRequest, path: string, body: unknown) {
  // The platform limits sign-in attempts by address, so pass on the visitor's.
  const visitor = request.headers.get("x-forwarded-for");
  const started = performance.now();
  let status = 0;
  try {
    const response = await fetch(`${PLATFORM_URL}/auth/${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(visitor ? { "X-Forwarded-For": visitor } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
    return response;
  } finally {
    const duration = Math.round(performance.now() - started);
    console.info(`[myYES session] POST /auth/${path} ${status || "network error"} ${duration}ms`);
  }
}

async function withTokens(response: Response, persistent = false) {
  const parsed = platformTokens.safeParse(await response.json().catch(() => null));
  if (!parsed.success)
    return signedOut({ message: "The platform returned an invalid session." }, 502);
  const { accessToken, refreshToken, expiresIn } = parsed.data;
  const result = reply({ session: { accessToken, expiresIn } });
  result.cookies.set(
    COOKIE,
    (persistent ? "p." : "s.") + refreshToken,
    persistent ? { ...options, maxAge: MAX_AGE } : options,
  );
  return result;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  // Another site must not be able to sign someone in or out here.
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin")
    return reply({ message: "Request refused." }, 403);
  const { action } = await params;
  const cookie = request.cookies.get(COOKIE)?.value;
  const refreshToken = cookie?.replace(/^[ps]\./, "");
  try {
    if (action === "accept-invite") {
      const body = await request.json().catch(() => null);
      const response = await platform(request, action, {
        token: body?.token,
        password: body?.password,
      });
      if (response.ok) return await withTokens(response);
      return reply(await response.json().catch(() => ({})), response.status);
    }
    if (action === "login") {
      const body = (await request.json().catch(() => null)) as {
        remember?: boolean;
        email?: unknown;
        password?: unknown;
      } | null;
      const response = await platform(request, "login", {
        email: body?.email,
        password: body?.password,
      });
      if (response.ok) return await withTokens(response, body?.remember === true);
      return reply(await response.json().catch(() => ({})), response.status);
    }
    if (action === "refresh") {
      if (!refreshToken) return reply({ session: null });
      const response = await platform(request, "refresh", { refreshToken });
      if (response.ok) return await withTokens(response, cookie?.startsWith("p."));
      if (response.status === 401) return signedOut();
      return reply({ message: "The myYES service could not renew your session." }, 502);
    }
    if (action === "logout") {
      if (refreshToken && !(await platform(request, "logout", { refreshToken })).ok)
        return signedOut({ message: "Server sign-out could not be confirmed." }, 502);
      return signedOut();
    }
  } catch {
    const down = { message: "The myYES service is not responding. Please try again." };
    // Signing out always clears this browser, even when the platform cannot be told.
    return action === "logout" ? signedOut(down, 503) : reply(down, 503);
  }
  return reply({ message: "Not found." }, 404);
}
