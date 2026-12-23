import type { User } from "./myyes";
import type { PortalUser, Staff } from "@/api/admin-mock";

/** Shared password for every sample account that has not set its own. */
export const DEMO_PASSWORD = "Demo@2026";
export const PASSWORD_MIN = 8;
/** Link lifetimes from the inventory: portal invite 72 h, password reset 1 h, staff setup 7 days. */
export const INVITE_HOURS = 72;
export const RESET_HOURS = 1;
export const STAFF_SETUP_HOURS = 7 * 24;

export function addHours(iso: string, hours: number) {
  return new Date(new Date(iso).getTime() + hours * 3600000).toISOString();
}

/** A token without an expiry predates expiry tracking and stays valid. */
export function tokenExpired(expires: string | undefined, now: string) {
  return Boolean(expires && new Date(expires).getTime() <= new Date(now).getTime());
}

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function passwordProblem(password: string, confirm: string) {
  if (password.length < PASSWORD_MIN) return "Password must be at least 8 characters.";
  if (password !== confirm) return "Passwords do not match.";
  return null;
}

const unsafePath = (p: string) =>
  // eslint-disable-next-line no-control-regex
  p.includes("\\") || p.includes("//") || /[\u0000-\u001f\u007f]/.test(p) || /^[a-z]+:/i.test(p);

/**
 * Where a portal sign-in may continue to. Only a few pages are honoured; anything else goes
 * to the dashboard (null).
 */
export function portalNext(next: string | undefined): string | null {
  if (!next || !next.startsWith("/portal/") || unsafePath(next)) return null;
  const [path, query = ""] = next.split("?", 2);
  const simple = ["dashboard", "invoices", "headcount", "orders", "settings", "ratings", "mbr"];
  const page = path?.slice("/portal/".length);
  if (page && simple.includes(page)) return `/portal/${page}`;
  // An order keeps its number, so a pasted link still opens it (or says why it cannot).
  if (page && /^orders\/(JO|ORD|AR)-\d{1,19}(\/release)?$/.test(page)) return `/portal/${page}`;
  if (page !== "requests") return null;
  const params = new URLSearchParams(query);
  const ticket = params.get("ticket");
  if (!ticket || !/^(Q|ORD|AR|WR)-\d+$/.test(ticket)) return null;
  const keep = new URLSearchParams({ ticket });
  const location = params.get("location");
  if (location && location.length <= 120) keep.set("location", location);
  if (params.get("scope") === "company") keep.set("scope", "company");
  return `/portal/requests?${keep.toString()}`;
}

const printable = (max: number) => (v: string) => v.length <= max && /^[\x20-\x7e]+$/.test(v);
const staffQueueParams: Record<string, (v: string) => boolean> = {
  ticket: (v) => /^(Q|ORD|AR|WR)-\d{1,19}$/.test(v),
  view: printable(48),
  queue: printable(48),
  kind: printable(48),
  workflow: printable(48),
  owner: printable(48),
  priority: printable(48),
  sort: printable(48),
  response: printable(48),
  quick: printable(48),
  status: printable(48),
  client: printable(120),
  branch: printable(120),
  q: printable(120),
  stage: printable(120),
  assignee: printable(80),
  who: printable(48),
  risk: printable(48),
  page: (v) => /^[1-9]\d{0,8}$/.test(v),
};
/** Old staff links carried the queue in the hash, e.g. #tickets?view=open. */
export const STAFF_QUEUE_FRAGMENT = /^(tickets|questions|requests)(\?[^#\r\n]{0,500})?$/;

/**
 * Where a staff sign-in may continue to: a staff page, keeping only known queue parameters.
 * A legacy queue fragment opens the Order workspace through the old tickets address.
 */
export function staffNext(next: string | undefined, fragment?: string): string | null {
  let target = next;
  if (fragment && STAFF_QUEUE_FRAGMENT.test(fragment)) {
    const query = fragment.split("?", 2)[1] ?? "";
    target = `/admin/tickets${query ? `?${query}` : ""}`;
  }
  if (!target || !target.startsWith("/admin/") || unsafePath(target)) return null;
  const [path = "", query = ""] = target.split("?", 2);
  if (!/^\/admin\/[a-z-]+(\/[A-Z0-9-]+)?$/.test(path)) return null;
  if (["/admin/login", "/admin/master"].includes(path)) return null;
  const keep = new URLSearchParams();
  new URLSearchParams(query).forEach((v, k) => {
    const ok = staffQueueParams[k];
    if (ok?.(v)) keep.set(k, v);
  });
  const rest = keep.toString();
  return rest ? `${path}?${rest}` : path;
}

export type PortalSignIn =
  | { ok: false; error: string }
  | { ok: true; record: PortalUser; user: User; clients: string[]; forceReset: boolean };

/** Portal sign-in rules; `clients` lists the client ids this person can open. */
export function portalSignIn(
  input: { email: string; password: string },
  db: { users: PortalUser[]; clients: { id: string; active?: boolean }[] },
): PortalSignIn {
  const email = normalizeEmail(input.email);
  if (!email || !input.password) return { ok: false, error: "Email and password are required." };
  const record = db.users.find((u) => u.email === email && u.status === "Active");
  const expected = record ? (record.password ?? (record.token ? null : DEMO_PASSWORD)) : null;
  if (!record || expected === null || input.password !== expected)
    return { ok: false, error: "Invalid email or password." };
  const multi = record.type !== "external";
  const ids = multi ? (record.clients ?? [record.client]) : [record.client];
  const clients = ids.filter((id) => db.clients.some((c) => c.id === id && c.active !== false));
  if (multi && clients.length === 0)
    return { ok: false, error: "No client portals are assigned to your account yet." };
  if (!multi && clients.length === 0)
    return { ok: false, error: "Client access changed. Please log in again." };
  return {
    ok: true,
    record,
    clients,
    forceReset: Boolean(record.forceReset),
    user: {
      email: record.email,
      name: `${record.first} ${record.last}`.trim(),
      role: record.role,
      area: "portal",
      ...(record.pages ? { pages: record.pages } : {}),
      ...(record.job ? { job: record.job } : {}),
    },
  };
}

export type StaffSignIn = { ok: false; error: string } | { ok: true; profile: Staff; user: User };

/** Staff sign-in rules: active profiles only; a ticket viewer has no shared-password fallback. */
export function staffSignIn(
  input: { email: string; password: string },
  staff: Staff[],
): StaffSignIn {
  const email = normalizeEmail(input.email);
  if (!email || !input.password) return { ok: false, error: "Email and password are required." };
  const profile = staff.find((s) => s.email === email && s.active);
  if (!profile) return { ok: false, error: "Access denied. Your email is not authorized." };
  const expected = profile.password ?? (profile.role === "ticket_viewer" ? null : DEMO_PASSWORD);
  if (expected === null || input.password !== expected)
    return { ok: false, error: "Invalid password." };
  return {
    ok: true,
    profile,
    user: {
      email: profile.email,
      name: profile.name,
      role: profile.role,
      area: "admin",
      flags: profile.flags,
    },
  };
}

/** Copy of a record without some optional fields (exactOptionalPropertyTypes forbids `undefined`). */
export function without<T extends object, K extends keyof T>(record: T, ...keys: K[]): Omit<T, K> {
  const copy = { ...record };
  for (const key of keys) delete copy[key];
  return copy;
}

/** Read the password pair from a set-password form and check it. */
export function readPasswords(form: HTMLFormElement) {
  const data = new FormData(form);
  const password = String(data.get("password") ?? "");
  return {
    password,
    problem: passwordProblem(password, String(data.get("confirm_password") ?? "")),
  };
}
