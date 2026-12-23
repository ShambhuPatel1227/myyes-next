export const PASSWORD_MIN = 12;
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
  if (Array.from(password).length < PASSWORD_MIN) return "Password must be at least 12 characters.";
  if (new TextEncoder().encode(password).length > 72) return "Password must be at most 72 bytes.";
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
