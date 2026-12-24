import { PLATFORM_URL } from "@/lib/platform-url";

import {
  areaOf,
  browserSession,
  platformProfile,
  platformScope,
  sessionArea,
  type EffectiveModule,
  type SessionArea,
} from "@/domain/platform-contract";
export type { EffectiveModule };
/** The signed-in person, from `GET /me`. */
export interface Profile {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  userType: "client" | "staff";
  role: { id: number; code: string; name: string };
  permissions: string[];
  modules?: EffectiveModule[] | undefined;
  /** Older API deployments only returned the flattened screen keys. */
  capabilities?: string[] | undefined;
  consoleAdmin: boolean;
  activeClientId: number | null;
  scope: { allSites?: boolean; allClients?: boolean; previewClientIds?: number[] };
  company?: string;
  sites?: string[];
  clients?: string[];
  previewClients?: string[];
}

/** A failed platform call. `status` is 0 when the service could not be reached. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}
/** The message to show when a sign-in or password request fails. */
export const signInProblem = (error: unknown) =>
  error instanceof ApiError ? error.message : "Sign-in did not finish. Please try again.";
const UNREACHABLE = "The myYES service is not responding. Please try again.";
const ENDED = "Your session has ended. Please sign in again.";

/** Reads the platform's error body, where `message` is a text or a list of them. */
async function failure(response: Response) {
  const body = (await response.json().catch(() => null)) as { message?: unknown } | null;
  const message = Array.isArray(body?.message) ? body.message.join(". ") : body?.message;
  return new ApiError(
    response.status,
    typeof message === "string" && message
      ? message
      : `Something went wrong (${response.status}). Please try again.`,
  );
}
async function send(url: string, init: RequestInit) {
  const started = performance.now();
  const route = (url.startsWith(PLATFORM_URL) ? url.slice(PLATFORM_URL.length) : url)
    .split(/[?#]/)[0]
    ?.replace(/\/\d+(?=\/|$)/g, "/:id");
  let status = 0;
  try {
    const response = await fetch(url, {
      cache: "no-store",
      signal: AbortSignal.timeout(15000),
      ...init,
    });
    status = response.status;
    return response;
  } catch {
    throw new ApiError(0, UNREACHABLE);
  } finally {
    if (process.env.NODE_ENV === "development" || status === 0 || status >= 400) {
      const duration = Math.round(performance.now() - started);
      console.info(
        `[myYES API] ${init.method ?? "GET"} ${route} ${status || "network error"} ${duration}ms`,
      );
    }
  }
}

/* The access token stays in memory; the refresh token is in a cookie scripts cannot read. */
interface AreaSession {
  access: { token: string; until: number } | null;
  renewing: Promise<string | null> | null;
  restoring: Promise<Awaited<ReturnType<typeof getProfile>> | null> | null;
  /** Set on sign-out, so a renewal already on its way cannot sign the person back in. */
  ended: boolean;
  /** A request started by one account must never be retried with another account's token. */
  generation: number;
  userId: number | null;
  /** Tells other tabs about this area only. A channel never delivers its own messages. */
  channel: BroadcastChannel | null;
}
const sessionName = (area: SessionArea) => `myyes-${area}-session`;
const newSession = (area: SessionArea): AreaSession => ({
  access: null,
  renewing: null,
  restoring: null,
  ended: false,
  generation: 0,
  userId: null,
  channel:
    typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
      ? new BroadcastChannel(sessionName(area))
      : null,
});
const sessions: Record<SessionArea, AreaSession> = {
  superadmin: newSession("superadmin"),
  clientadmin: newSession("clientadmin"),
};

/** Fired as `myyes-ended`. Without an area, whoever this tab shows must be forgotten. */
export type EndedEvent = CustomEvent<{ area?: SessionArea }>;
const announceEnd = (area?: SessionArea) =>
  window.dispatchEvent(new CustomEvent("myyes-ended", { detail: area ? { area } : {} }));

async function sessionCall(action: "accept-invite" | "login" | "refresh", body: unknown) {
  const response = await send(`/api/session/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    // The new cookie must arrive even when the page is closing.
    keepalive: true,
  });
  if (!response.ok) throw await failure(response);
  const result = browserSession.safeParse(await response.json().catch(() => null));
  if (!result.success || (!result.data.session && action !== "refresh"))
    throw new ApiError(502, "The platform did not return a valid session.");
  return result.data;
}
function hold(area: SessionArea, token: { accessToken: string; expiresIn: number } | null) {
  const session = sessions[area];
  session.access =
    token && !session.ended
      ? { token: token.accessToken, until: Date.now() + (token.expiresIn - 30) * 1000 }
      : null;
  return session.access?.token ?? null;
}

/** One session change at a time per area, across all tabs. */
async function serialized<T>(area: SessionArea, run: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request(sessionName(area), run) : run();
}

/** Drops what this tab knows about one area, and leaves the other area alone. */
function invalidate(area: SessionArea, ended = true) {
  const session = sessions[area];
  session.generation++;
  session.restoring = null;
  session.ended = ended;
  session.access = null;
  session.userId = null;
  announceEnd(area);
}

type TabMessage = { type: "signed-out" } | { type: "signed-in"; userId: number };
const notifyTabs = (area: SessionArea, message: TabMessage) =>
  sessions[area].channel?.postMessage(message);
for (const area of sessionArea.options)
  sessions[area].channel?.addEventListener("message", ({ data }: MessageEvent<TabMessage>) => {
    if (data.type === "signed-out") invalidate(area);
    // The same person signing in again changes nothing here. For anyone else, start over.
    else if (sessions[area].userId !== data.userId) invalidate(area, false);
  });

function renew(area: SessionArea) {
  const session = sessions[area];
  if (session.ended) return Promise.resolve(null);
  session.renewing ??= serialized(area, async () =>
    session.ended ? null : hold(area, (await sessionCall("refresh", { area })).session),
  ).finally(() => {
    session.renewing = null;
  });
  return session.renewing;
}

interface CallOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH";
  body?: unknown;
  /** Makes a repeated submission return the first result instead of saving it twice. */
  idempotencyKey?: string;
  /** For a call that waits on another system. */
  timeoutMs?: number;
}
/** Bad requests and refusals give the same answer again; only outages are worth a retry. */
export const retryOutages = (count: number, error: Error) =>
  count < 2 && !(error instanceof ApiError && error.status >= 400 && error.status < 500);

/** Calls the platform API as the person signed in to `area`. */
export async function api<T>(
  area: SessionArea,
  path: string,
  options: CallOptions = {},
): Promise<T> {
  const response = await authorized(area, path, options);
  return (response.status === 204 ? undefined : await response.json()) as T;
}
/** The same for a file. */
export const apiFile = async (area: SessionArea, path: string) =>
  (await authorized(area, path)).blob();

async function authorized(
  area: SessionArea,
  path: string,
  { method = "GET", body, idempotencyKey, timeoutMs }: CallOptions = {},
): Promise<Response> {
  const session = sessions[area];
  const started = session.generation;
  const checkSession = () => {
    if (started !== session.generation) throw new ApiError(401, ENDED);
  };
  const attempt = (token: string) =>
    send(`${PLATFORM_URL}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(timeoutMs ? { signal: AbortSignal.timeout(timeoutMs) } : {}),
    });
  let token =
    session.access && session.access.until > Date.now() ? session.access.token : await renew(area);
  checkSession();
  if (!token) {
    invalidate(area);
    throw new ApiError(401, ENDED);
  }
  let response = await attempt(token);
  checkSession();
  if (response.status === 401) {
    token =
      session.access && session.access.token !== token ? session.access.token : await renew(area);
    checkSession();
    if (!token) {
      invalidate(area);
      throw new ApiError(401, ENDED);
    }
    response = await attempt(token);
    checkSession();
  }
  if (response.status === 401) invalidate(area);
  if (response.status === 403 && path !== "/me" && path !== "/access/scope")
    window.dispatchEvent(new Event("myyes-recheck"));
  if (!response.ok) throw await failure(response);
  return response;
}

export async function getProfile(area: SessionArea) {
  const session = sessions[area];
  const started = session.generation;
  const result = platformProfile.safeParse(await api<unknown>(area, "/me"));
  if (!result.success)
    throw new ApiError(502, "The platform returned an incomplete account profile.");
  const profile = result.data;
  if (areaOf(profile.userType) !== area)
    throw new ApiError(502, "The platform returned another account.");
  const scope = platformScope.safeParse(await api<unknown>(area, "/access/scope"));
  if (started !== session.generation || session.ended) throw new ApiError(401, ENDED);
  if (!scope.success) throw new ApiError(502, "Account scope could not be verified.");
  const { clients, sites } = scope.data;
  const company = clients.find((c) => c.id === profile.activeClientId);
  if (profile.userType === "client" && !company)
    throw new ApiError(403, "Your client is unavailable. Contact your administrator.");
  session.userId = profile.id;
  const previewIds = profile.userType === "staff" ? profile.scope.previewClientIds : [];
  return {
    ...profile,
    company: company?.name ?? "",
    clients: clients.map((c) => c.name),
    previewClients: clients.filter((c) => previewIds.includes(c.id)).map((c) => c.name),
    sites: sites
      .filter((s) => profile.userType === "staff" || s.clientId === profile.activeClientId)
      .map((s) => s.name),
  };
}

/** The person signed in to `area`, or null. Asks the platform again on every call. */
export function restoreSession(area: SessionArea) {
  const session = sessions[area];
  if (session.ended) return Promise.resolve(null);
  const current = session.generation;
  session.restoring ??= (async () => {
    const token = session.access?.token ?? (await renew(area));
    if (current !== session.generation || !token) return null;
    return getProfile(area);
  })().finally(() => {
    if (current === session.generation) session.restoring = null;
  });
  return session.restoring;
}

/** Takes over from a finished sign-in call. Runs while the area's lock is held. */
function start(area: SessionArea, token: Parameters<typeof hold>[1]) {
  const session = sessions[area];
  session.ended = false;
  session.restoring = null;
  session.userId = null;
  hold(area, token);
  return ++session.generation;
}
async function open(area: SessionArea, current: number) {
  // This tab now belongs to the new person, whichever area it showed before.
  announceEnd();
  try {
    const profile = await getProfile(area);
    notifyTabs(area, { type: "signed-in", userId: profile.id });
    return profile;
  } catch (error) {
    // A partially loaded sign-in must not be restored as a valid account on reload.
    if (current === sessions[area].generation) await endSession(area).catch(() => undefined);
    throw error;
  }
}

export async function signInWithPassword(
  email: string,
  password: string,
  area: SessionArea,
  remember = false,
) {
  const current = await serialized(area, async () =>
    start(area, (await sessionCall("login", { area, email, password, remember })).session),
  );
  return open(area, current);
}
/** The invited account decides the area, so neither may change its session meanwhile. */
export async function acceptInvite(token: string, password: string) {
  const { area, current } = await serialized("superadmin", () =>
    serialized("clientadmin", async () => {
      const { area, session } = await sessionCall("accept-invite", { token, password });
      if (!area) throw new ApiError(502, "The platform did not return a valid session.");
      return { area, current: start(area, session) };
    }),
  );
  return open(area, current);
}

export async function passwordRequest(action: "forgot-password" | "reset-password", body: unknown) {
  const response = await send(PLATFORM_URL + "/auth/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response);
  if (action === "reset-password") window.dispatchEvent(new Event("myyes-recheck"));
}

/** Signs out of one area, in every tab. The other area stays signed in. */
export async function endSession(area: SessionArea) {
  invalidate(area);
  await serialized(area, async () => {
    try {
      const response = await send("/api/session/logout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ area }),
        keepalive: true,
      });
      if (!response.ok) throw await failure(response);
    } finally {
      notifyTabs(area, { type: "signed-out" });
    }
  });
}
