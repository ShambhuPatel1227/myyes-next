import { NextResponse, type NextRequest } from "next/server";
import {
  areaOf,
  platformAccount,
  platformTokens,
  sessionArea,
  type SessionArea,
} from "@/domain/platform-contract";
import { PLATFORM_URL } from "@/lib/platform-url";

/**
 * Keeps the platform refresh token in an HttpOnly cookie, out of reach of page scripts. The
 * browser only ever holds the short-lived access token, and calls the platform API with it.
 * Staff and client users have separate cookies, so both can be signed in at once.
 */
const COOKIES: Record<SessionArea, string> = {
  superadmin: "myyes_superadmin_refresh",
  clientadmin: "myyes_clientadmin_refresh",
};
/** The cookie both areas shared before. It is only ever deleted. */
const OLD_COOKIE = "myyes_refresh";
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
const signedOut = (area: SessionArea, body: unknown = { session: null }, status = 200) => {
  const response = reply(body, status);
  response.cookies.set(COOKIES[area], "", { ...options, maxAge: 0 });
  return response;
};

/** Calls the platform: a POST with `body`, or a GET as the holder of `accessToken`. */
async function platform(
  request: NextRequest,
  path: string,
  { body, accessToken }: { body?: unknown; accessToken?: string },
) {
  const method = accessToken ? "GET" : "POST";
  // The platform limits sign-in attempts by address, so pass on the visitor's.
  const visitor = request.headers.get("x-forwarded-for");
  const started = performance.now();
  let status = 0;
  try {
    const response = await fetch(`${PLATFORM_URL}${path}`, {
      method,
      headers: {
        ...(accessToken
          ? { Authorization: `Bearer ${accessToken}` }
          : { "Content-Type": "application/json" }),
        ...(visitor ? { "X-Forwarded-For": visitor } : {}),
      },
      ...(accessToken ? {} : { body: JSON.stringify(body) }),
      cache: "no-store",
      signal: AbortSignal.timeout(10_000),
    });
    status = response.status;
    return response;
  } finally {
    const duration = Math.round(performance.now() - started);
    console.info(`[myYES session] ${method} ${path} ${status || "network error"} ${duration}ms`);
  }
}

type Tokens = ReturnType<typeof platformTokens.parse>;
const readTokens = async (response: Response) =>
  platformTokens.safeParse(await response.json().catch(() => null)).data;
const INVALID = { message: "The platform returned an invalid session." };

function withTokens(area: SessionArea, tokens: Tokens, persistent = false) {
  const { accessToken, refreshToken, expiresIn } = tokens;
  const result = reply({ area, session: { accessToken, expiresIn } });
  result.cookies.set(
    COOKIES[area],
    (persistent ? "p." : "s.") + refreshToken,
    persistent ? { ...options, maxAge: MAX_AGE } : options,
  );
  return result;
}

/**
 * Turns a successful sign-in into a cookie. The account itself decides which cookie, and it is
 * checked first: using the wrong sign-in page must leave the sessions already here alone.
 */
async function begin(
  request: NextRequest,
  response: Response,
  wanted: SessionArea | null,
  persistent = false,
) {
  if (!response.ok) return reply(await response.json().catch(() => ({})), response.status);
  const tokens = await readTokens(response);
  if (!tokens) return reply(INVALID, 502);
  // Nobody will hold this session, so do not leave it open on the platform.
  const refuse = async (message: string, status: number) => {
    await platform(request, "/auth/logout", { body: { refreshToken: tokens.refreshToken } }).catch(
      () => undefined,
    );
    return reply({ message }, status);
  };
  const me = await platform(request, "/me", { accessToken: tokens.accessToken }).catch(() => null);
  const account = platformAccount.safeParse(me?.ok ? await me.json().catch(() => null) : null);
  if (!account.success) return refuse("The myYES service could not confirm your account.", 502);
  const area = areaOf(account.data.userType);
  if (wanted && area !== wanted)
    return refuse(
      wanted === "superadmin"
        ? "Use the client portal to sign in."
        : "Use the staff console to sign in.",
      403,
    );
  return withTokens(area, tokens, persistent);
}

async function handle(request: NextRequest, action: string) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (action === "accept-invite")
    // An invite link does not say which area it is for.
    return begin(
      request,
      await platform(request, "/auth/accept-invite", {
        body: { token: body?.["token"], password: body?.["password"] },
      }),
      null,
    );
  if (!["login", "refresh", "logout"].includes(action))
    return reply({ message: "Not found." }, 404);
  const area = sessionArea.safeParse(body?.["area"]).data;
  if (!area) return reply({ message: "Unknown sign-in area." }, 400);
  if (action === "login")
    return begin(
      request,
      await platform(request, "/auth/login", {
        body: { email: body?.["email"], password: body?.["password"] },
      }),
      area,
      body?.["remember"] === true,
    );
  const cookie = request.cookies.get(COOKIES[area])?.value;
  const refreshToken = cookie?.replace(/^[ps]\./, "");
  if (action === "refresh") {
    if (!refreshToken) return reply({ session: null });
    const response = await platform(request, "/auth/refresh", { body: { refreshToken } });
    if (response.ok) {
      const tokens = await readTokens(response);
      return tokens
        ? withTokens(area, tokens, cookie?.startsWith("p."))
        : signedOut(area, INVALID, 502);
    }
    if (response.status === 401) return signedOut(area);
    return reply({ message: "The myYES service could not renew your session." }, 502);
  }
  // Signing out always clears this area's cookie, even when the platform cannot be told.
  try {
    if (refreshToken && !(await platform(request, "/auth/logout", { body: { refreshToken } })).ok)
      return signedOut(area, { message: "Server sign-out could not be confirmed." }, 502);
  } catch {
    return signedOut(area, DOWN, 503);
  }
  return signedOut(area);
}

const DOWN = { message: "The myYES service is not responding. Please try again." };

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ action: string }> },
) {
  // Another site must not be able to sign someone in or out here.
  if ((request.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin")
    return reply({ message: "Request refused." }, 403);
  const { action } = await params;
  const response = await handle(request, action).catch(() => reply(DOWN, 503));
  if (request.cookies.has(OLD_COOKIE))
    response.cookies.set(OLD_COOKIE, "", { ...options, maxAge: 0 });
  return response;
}
