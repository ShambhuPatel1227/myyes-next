import { PLATFORM_URL } from "@/lib/platform-url";

import {
  browserSession,
  platformProfile,
  platformScope,
  type EffectiveModule,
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
let access: { token: string; until: number } | null = null;
let renewing: Promise<string | null> | null = null;
/** Set on sign-out, so a renewal already on its way cannot sign the person back in. */
let ended = false;
// A request started by one account must never be retried with another account's token.
let generation = 0;

async function sessionCall(action: "accept-invite" | "login" | "refresh", body?: unknown) {
  const response = await send(`/api/session/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    // The new cookie must arrive even when the page is closing.
    keepalive: true,
  });
  if (!response.ok) throw await failure(response);
  const result = browserSession.safeParse(await response.json().catch(() => null));
  if (!result.success || (!result.data.session && action !== "refresh"))
    throw new ApiError(502, "The platform did not return a valid session.");
  const { session } = result.data;
  access =
    session && !ended
      ? { token: session.accessToken, until: Date.now() + (session.expiresIn - 30) * 1000 }
      : null;
  return access?.token ?? null;
}

async function serialized<T>(run: () => Promise<T>): Promise<T> {
  return navigator.locks ? navigator.locks.request("myyes-session", run) : run();
}

function invalidate() {
  generation++;
  restoring = null;
  ended = true;
  access = null;
  window.dispatchEvent(new Event("myyes-ended"));
}

// A channel never delivers its own messages. Reuse one instance per tab.
export const sessionChannel =
  typeof window !== "undefined" && typeof BroadcastChannel !== "undefined"
    ? new BroadcastChannel("myyes-session")
    : null;

function notifyTabs() {
  sessionChannel?.postMessage("changed");
}

function renew() {
  if (ended) return Promise.resolve(null);
  renewing ??= serialized(async () => (ended ? null : sessionCall("refresh"))).finally(() => {
    renewing = null;
  });
  return renewing;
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

/** Calls the platform API as the signed-in person. */
export async function api<T>(path: string, options: CallOptions = {}): Promise<T> {
  const response = await authorized(path, options);
  return (response.status === 204 ? undefined : await response.json()) as T;
}
/** The same for a file. */
export const apiFile = async (path: string) => (await authorized(path)).blob();

async function authorized(
  path: string,
  { method = "GET", body, idempotencyKey, timeoutMs }: CallOptions = {},
): Promise<Response> {
  const started = generation;
  const checkSession = () => {
    if (started !== generation) throw new ApiError(401, ENDED);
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
  let token = access && access.until > Date.now() ? access.token : await renew();
  checkSession();
  if (!token) {
    invalidate();
    throw new ApiError(401, ENDED);
  }
  let response = await attempt(token);
  checkSession();
  if (response.status === 401) {
    token = access && access.token !== token ? access.token : await renew();
    checkSession();
    if (!token) {
      invalidate();
      throw new ApiError(401, ENDED);
    }
    response = await attempt(token);
    checkSession();
  }
  if (response.status === 401) invalidate();
  if (response.status === 403 && path !== "/me" && path !== "/access/scope")
    window.dispatchEvent(new Event("myyes-recheck"));
  if (!response.ok) throw await failure(response);
  return response;
}

export async function getProfile() {
  const started = generation;
  const result = platformProfile.safeParse(await api<unknown>("/me"));
  if (!result.success)
    throw new ApiError(502, "The platform returned an incomplete account profile.");
  const profile = result.data;
  const scope = platformScope.safeParse(await api<unknown>("/access/scope"));
  if (started !== generation || ended) throw new ApiError(401, ENDED);
  if (!scope.success) throw new ApiError(502, "Account scope could not be verified.");
  const { clients, sites } = scope.data;
  const company = clients.find((c) => c.id === profile.activeClientId);
  if (profile.userType === "client" && !company)
    throw new ApiError(403, "Your client is unavailable. Contact your administrator.");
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

let restoring: Promise<Awaited<ReturnType<typeof getProfile>> | null> | null = null;
export function restoreSession() {
  if (ended) return Promise.resolve(null);
  const current = generation;
  restoring ??= (async () => {
    const token = access?.token ?? (await renew());
    if (current !== generation || !token) return null;
    return getProfile();
  })().finally(() => {
    if (current === generation) restoring = null;
  });
  return restoring;
}

/** `staff` is the area being signed in to, or null when the account itself decides. */
async function begin(action: "login" | "accept-invite", body: unknown, staff: boolean | null) {
  const current = await serialized(async () => {
    ended = false;
    if (!(await sessionCall(action, body))) throw new ApiError(401, ENDED);
    restoring = null;
    return ++generation;
  });
  window.dispatchEvent(new Event("myyes-ended"));
  try {
    const profile = await getProfile();
    if (staff !== null && (profile.userType === "staff") !== staff)
      throw new ApiError(
        403,
        staff ? "Use the client portal to sign in." : "Use the staff console to sign in.",
      );
    notifyTabs();
    return profile;
  } catch (error) {
    // A partially loaded sign-in must not be restored as a valid account on reload.
    if (current === generation) await endSession().catch(() => undefined);
    throw error;
  }
}

export const signInWithPassword = (
  email: string,
  password: string,
  staff = true,
  remember = false,
) => begin("login", { email, password, remember }, staff);
export const acceptInvite = (token: string, password: string) =>
  begin("accept-invite", { token, password }, null);

export async function passwordRequest(action: "forgot-password" | "reset-password", body: unknown) {
  const response = await send(PLATFORM_URL + "/auth/" + action, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw await failure(response);
  if (action === "reset-password") window.dispatchEvent(new Event("myyes-recheck"));
}

export async function endSession() {
  invalidate();
  await serialized(async () => {
    try {
      const response = await send("/api/session/logout", { method: "POST", keepalive: true });
      if (!response.ok) throw await failure(response);
    } finally {
      notifyTabs();
    }
  });
}
