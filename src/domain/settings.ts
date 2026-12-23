import type { PortalUser } from "@/api/admin-mock";
import type { ClientRole } from "./myyes";
import { addHours, INVITE_HOURS, normalizeEmail } from "./auth";

/**
 * Client Settings user rules (inventory: settings_routes.py invite_user, update_user,
 * toggle_user_active, resend_invite). Pure functions over the session's users so the
 * Settings page and tests share one source.
 */

/** Page access grid: the inventory's 15 keys, plus this app's Requests and Location Comparison. */
export const PAGE_ACCESS_GROUPS: { group: string; pages: [string, string][] }[] = [
  {
    group: "Overview",
    pages: [
      ["dashboard", "Dashboard"],
      ["requests", "Requests & Questions"],
      ["headcount", "Headcount"],
      ["terms", "Terminations"],
      ["conversions", "Conversion Watchlist"],
    ],
  },
  {
    group: "Orders & billing",
    pages: [
      ["orders", "Open Orders"],
      ["ttf", "Fill Activity"],
      ["invoices", "Invoices"],
    ],
  },
  {
    group: "Performance",
    pages: [
      ["wages", "Market Analysis"],
      ["ratings", "Talent Ratings"],
      ["nps", "NPS Survey"],
      ["mbr", "Reports"],
      ["locations", "Location Comparison"],
    ],
  },
  {
    group: "Safety",
    pages: [
      ["safety_resources", "Safety Resources"],
      ["safety_report", "Report an Injury"],
      ["safety_claims", "Safety Claims"],
    ],
  },
  {
    group: "Resources",
    pages: [
      ["resources", "Help & Resources"],
      ["questions", "Questions"],
    ],
  },
];
export const PAGE_ACCESS_KEYS = PAGE_ACCESS_GROUPS.flatMap((g) => g.pages.map((p) => p[0]));

/**
 * Stored page access: null means every page. A non-list is null; unknown and repeated keys are
 * dropped, Dashboard is always in (except for Finance), and the full set is stored as null.
 */
export function normalizePageAccess(input: unknown, job?: ClientRole): string[] | null {
  if (!Array.isArray(input)) return null;
  const keys = PAGE_ACCESS_KEYS.filter(
    (k) => (k === "dashboard" && job !== "Finance") || input.includes(k),
  );
  return keys.length === PAGE_ACCESS_KEYS.length ? null : keys;
}

/** What the grid sends: null for admins or when every box is checked. */
export function pageAccessFor(role: string, checked: string[], job?: ClientRole): string[] | null {
  return role === "admin" ? null : normalizePageAccess(checked, job);
}

/** The pages a role starts with; null means every page. Settings follows the role itself. */
export function defaultPages(job: ClientRole): string[] | null {
  switch (job) {
    case "HR Director":
      return null;
    case "Site Manager":
      return PAGE_ACCESS_KEYS.filter((k) => k !== "invoices");
    case "Supervisor":
      return ["dashboard", "requests", "headcount", "orders", "safety_report", "questions"];
    case "Finance":
      return ["invoices"];
  }
}

export type Sites = "all" | string[];
const scopeOf = (sites: Sites): Pick<PortalUser, "scope" | "locations"> =>
  sites === "all"
    ? { scope: "all" }
    : { scope: sites.length === 1 ? "one" : "selected", locations: sites };
export const sitesOf = (u: Pick<PortalUser, "scope" | "locations">): Sites =>
  u.scope === "all" ? "all" : (u.locations ?? []);
const withoutSites = (u: PortalUser): PortalUser => {
  const { locations: _sites, ...rest } = u;
  return rest;
};

/** Active, Invited, Invite expired or Inactive. */
export function accountStatus(u: Pick<PortalUser, "status" | "tokenExpires">, now: string) {
  if (u.status !== "Pending") return u.status;
  return u.tokenExpires && Date.parse(u.tokenExpires) <= Date.parse(now)
    ? "Invite expired"
    : "Invited";
}

export function pagesLabel(user: Pick<PortalUser, "role" | "pages" | "job">) {
  const pages = user.role === "admin" ? null : normalizePageAccess(user.pages, user.job);
  return pages ? `${pages.length} of ${PAGE_ACCESS_KEYS.length} pages` : "All pages";
}

export type Outcome<T> = { problem: string } | { problem: null; value: T };
const fail = (problem: string) => ({ problem }) as const;

export interface InviteInput {
  email: string;
  first: string;
  last: string;
  role: string;
  pages: unknown;
  job?: ClientRole | undefined;
  sites?: Sites | undefined;
}

/** Invite a user to the admin's client: a Pending user with a 72-hour invite link. */
export function inviteUser(
  input: InviteInput,
  ctx: { users: PortalUser[]; client: string; now: string; id: string; token: string },
): Outcome<PortalUser> {
  if (!input.email.trim() || !input.first.trim() || !input.last.trim())
    return fail("Please fill in all required fields");
  const email = normalizeEmail(input.email);
  if (!email.includes("@") || !email.includes(".")) return fail("Valid email is required");
  if (ctx.users.some((u) => normalizeEmail(u.email) === email))
    return fail("A user with that email already exists");
  if (input.sites && !input.sites.length) return fail("Choose at least one site");
  const role = input.role === "admin" ? "admin" : "viewer";
  return {
    problem: null,
    value: {
      id: ctx.id,
      email,
      first: input.first.trim(),
      last: input.last.trim(),
      client: ctx.client,
      role,
      type: "external",
      pages: role === "admin" ? null : normalizePageAccess(input.pages, input.job),
      status: "Pending",
      lastLogin: null,
      ...(input.job ? { job: input.job } : {}),
      ...scopeOf(input.sites ?? "all"),
      sessions: 0,
      token: ctx.token,
      tokenExpires: addHours(ctx.now, INVITE_HOURS),
    },
  };
}

export interface EditInput {
  first: string;
  last: string;
  role?: string;
  pages: unknown;
  job?: ClientRole | undefined;
  sites?: Sites | undefined;
}

/** Edit a user of the admin's client. Names may be blank; your own role cannot change. */
export function editUser(
  input: EditInput,
  ctx: { users: PortalUser[]; client: string; id: string; me: string },
): Outcome<{ user: PortalUser; changes: string[]; roleChanged: boolean }> {
  const user = ctx.users.find((u) => u.id === ctx.id && u.client === ctx.client);
  if (!user) return fail("User not found");
  let role = user.role;
  if (input.role !== undefined && input.role !== user.role) {
    if (normalizeEmail(user.email) === normalizeEmail(ctx.me))
      return fail("You cannot change your own role");
    if (input.role !== "admin" && input.role !== "viewer") return fail("Invalid role");
    role = input.role;
  }
  if (input.sites && !input.sites.length) return fail("Choose at least one site");
  const job = input.job ?? user.job;
  const pages = role === "admin" ? null : normalizePageAccess(input.pages, job);
  const next: PortalUser = {
    ...(input.sites ? { ...withoutSites(user), ...scopeOf(input.sites) } : user),
    first: input.first.trim(),
    last: input.last.trim(),
    role,
    pages,
    ...(job ? { job } : {}),
  };
  const changes = [
    next.first !== user.first && "first name",
    next.last !== user.last && "last name",
    role !== user.role && "portal access",
    next.job !== user.job && "role",
    JSON.stringify(sitesOf(next)) !== JSON.stringify(sitesOf(user)) && "sites",
    JSON.stringify(pages) !== JSON.stringify(normalizePageAccess(user.pages, user.job)) &&
      "page access",
  ].filter((c): c is string => Boolean(c));
  return { problem: null, value: { user: next, changes, roleChanged: role !== user.role } };
}

/** Deactivate or reactivate a user; deactivation ends their sessions. */
export function toggleActive(ctx: {
  users: PortalUser[];
  client: string;
  id: string;
  me: string;
}): Outcome<PortalUser> {
  const user = ctx.users.find((u) => u.id === ctx.id && u.client === ctx.client);
  if (!user) return fail("User not found");
  if (normalizeEmail(user.email) === normalizeEmail(ctx.me))
    return fail("You cannot deactivate yourself");
  const active = user.status !== "Inactive";
  return {
    problem: null,
    value: active
      ? { ...user, status: "Inactive", sessions: 0 }
      : { ...user, status: user.hasPassword || user.lastLogin ? "Active" : "Pending" },
  };
}

/** Re-issue a 72-hour invite link to a user who has not set a password yet. */
export function resendInvite(ctx: {
  users: PortalUser[];
  client: string;
  id: string;
  now: string;
  token: string;
}): Outcome<PortalUser> {
  const user = ctx.users.find((u) => u.id === ctx.id && u.client === ctx.client);
  if (!user) return fail("User not found");
  if (user.hasPassword || user.status !== "Pending")
    return fail("User has already set up their account");
  return {
    problem: null,
    value: { ...user, token: ctx.token, tokenExpires: addHours(ctx.now, INVITE_HOURS) },
  };
}

/* ---------------------------------------------------------------- notifications */

export interface NotificationPref {
  type: string;
  enabled: boolean;
  frequency: string;
  recipients: string;
}
/** Order, help text and seed defaults (inventory: NOTIF_META and seed_notification_preferences). */
export const NOTIFICATION_TYPES: {
  type: string;
  name: string;
  help: string;
  frequency: string;
  enabled: boolean;
}[] = [
  {
    type: "weekly_summary",
    name: "Weekly Summary",
    help: "Weekly email with KPI summary including headcount, starts, and terms",
    frequency: "weekly",
    enabled: true,
  },
  {
    type: "new_starts",
    name: "New Starts",
    help: "Alert when new associates start their assignments",
    frequency: "daily",
    enabled: true,
  },
  {
    type: "terminations",
    name: "Terminations",
    help: "Alert when associates are terminated",
    frequency: "daily",
    enabled: true,
  },
  {
    type: "invoice_ready",
    name: "Invoice Ready",
    help: "Alert when new invoices are available",
    frequency: "weekly",
    enabled: true,
  },
  {
    type: "order_updates",
    name: "Order Updates",
    help: "Updates on open order fill progress",
    frequency: "weekly",
    enabled: false,
  },
  {
    type: "question_response",
    name: "Question Response",
    help: "Alert when YES responds to a submitted question",
    frequency: "daily",
    enabled: true,
  },
  {
    type: "order_intake",
    name: "Order Intake Updates",
    help: "Public updates on an order submitted in myYES",
    frequency: "immediate",
    enabled: false,
  },
  {
    type: "request_updates",
    name: "Staffing Request Updates",
    help: "Public updates on associate changes and named-worker requests",
    frequency: "immediate",
    enabled: false,
  },
  {
    type: "order_approvals",
    name: "Big Order Approvals",
    help: "Orders waiting for approval, and the decision",
    frequency: "immediate",
    enabled: true,
  },
  {
    type: "near_conversion",
    name: "Near 480 Hours",
    help: "Associates within 25 hours of conversion",
    frequency: "weekly",
    enabled: false,
  },
  {
    type: "monthly_business_review",
    name: "Monthly Business Review",
    help: "Receive your auto-generated staffing report on the 10th of each month",
    frequency: "monthly",
    enabled: true,
  },
];
export const TICKET_NOTIFICATION_TYPES = [
  "question_response",
  "order_intake",
  "request_updates",
  "order_approvals",
];

export function frequencyOptions(type: string): [string, string][] {
  const base: [string, string][] = [
    ["daily", "Daily"],
    ["weekly", "Weekly"],
    ["monthly", "Monthly"],
  ];
  return TICKET_NOTIFICATION_TYPES.includes(type)
    ? [["immediate", "As it happens"], ...base]
    : base;
}

export function defaultNotificationPrefs(): NotificationPref[] {
  return NOTIFICATION_TYPES.map((t) => ({
    type: t.type,
    enabled: t.enabled,
    frequency: t.frequency,
    recipients: "",
  }));
}

/**
 * Save rules: only known rows change; a frequency outside daily, weekly, monthly or never (and
 * immediate for ticket types) becomes weekly; recipients pass through untouched.
 */
export function savePrefs(stored: NotificationPref[], input: Partial<NotificationPref>[]) {
  return stored.map((row) => {
    const next = input.find((p) => p.type === row.type);
    if (!next) return row;
    const allowed = ["daily", "weekly", "monthly", "never"];
    if (TICKET_NOTIFICATION_TYPES.includes(row.type)) allowed.push("immediate");
    const frequency =
      next.frequency && allowed.includes(next.frequency) ? next.frequency : "weekly";
    return { ...row, enabled: Boolean(next.enabled), frequency, recipients: row.recipients };
  });
}

/* ---------------------------------------------------------------- sessions and resets */

export const SESSION_HOURS = 24;
export interface SessionRow {
  id: string;
  user: PortalUser;
  login: string;
  expires: string;
  ip: string;
}

/** Unexpired sign-in sessions of the client's users (24 hours from the last sign-in). */
export function activeSessions(users: PortalUser[], client: string, now: string): SessionRow[] {
  return users
    .filter(
      (u) =>
        u.client === client &&
        u.type === "external" &&
        u.status === "Active" &&
        u.sessions > 0 &&
        u.lastLogin &&
        addHours(u.lastLogin, SESSION_HOURS) > new Date(now).toISOString(),
    )
    .map((u, i) => ({
      id: `S-${u.id}`,
      user: u,
      login: u.lastLogin!,
      expires: addHours(u.lastLogin!, SESSION_HOURS),
      ip: `203.0.113.${40 + i}`,
    }));
}

export function terminateSession(ctx: {
  sessions: SessionRow[];
  id: string;
  me: string;
}): Outcome<PortalUser> {
  const session = ctx.sessions.find((s) => s.id === ctx.id);
  if (!session) return fail("Session not found");
  if (normalizeEmail(session.user.email) === normalizeEmail(ctx.me))
    return fail("You cannot terminate your own session");
  return { problem: null, value: { ...session.user, sessions: 0 } };
}

export function forcePasswordReset(ctx: {
  users: PortalUser[];
  client: string;
  id: string;
}): Outcome<PortalUser> {
  const user = ctx.users.find((u) => u.id === ctx.id && u.client === ctx.client);
  if (!user) return fail("User not found");
  return { problem: null, value: { ...user, forceReset: true, sessions: 0 } };
}

/* ---------------------------------------------------------------- activity log */

export const ACTIVITY_ACTIONS: [string, string][] = [
  ["", "All Actions"],
  ["login", "Login"],
  ["logout", "Logout"],
  ["view_headcount", "Viewed Headcount"],
  ["export", "Export"],
  ["password_reset", "Password Reset"],
  ["user_invited", "User Invited"],
  ["user_deactivated", "User Deactivated"],
  ["user_reactivated", "User Reactivated"],
  ["role_changed", "Role Changed"],
  ["notification_updated", "Notification Updated"],
  ["approval_rule_changed", "Approval Rule Changed"],
  ["approval_requested", "Approval Requested"],
  ["approval_declined", "Approval Declined"],
];
export const ACTIVITY_PAGE_SIZE = 25;

export interface ActivityEntry {
  at: string;
  area: string;
  who: string;
  action: string;
  target: string;
  client?: string;
}

export function actionLabel(entry: Pick<ActivityEntry, "action" | "target">) {
  if (entry.action === "page_view") {
    const page = entry.target.replace(/^portal\//, "").replace(/-/g, " ");
    return `Viewed ${page.charAt(0).toUpperCase()}${page.slice(1)}`;
  }
  return (
    ACTIVITY_ACTIONS.find(([k]) => k === entry.action)?.[1] ??
    entry.action.replace(/[_.]/g, " ").replace(/^./, (c) => c.toUpperCase())
  );
}

/**
 * The client's own activity, newest first. With no dates the view covers the last 30 days;
 * the end date includes the whole day.
 */
export function filterActivity<T extends ActivityEntry>(
  audit: T[],
  f: { client: string; user?: string; action?: string; start?: string; end?: string; now: string },
): T[] {
  const from = f.start
    ? new Date(`${f.start}T00:00:00Z`)
    : f.end
      ? new Date(0)
      : new Date(new Date(f.now).getTime() - 30 * 86400000);
  const to = f.end ? new Date(`${f.end}T23:59:59Z`) : new Date(8.64e15);
  return audit
    .filter((e) => e.area === "client" && e.client === f.client)
    .filter((e) => !f.user || e.who === f.user)
    .filter(
      (e) =>
        !f.action ||
        e.action === f.action ||
        (f.action === "view_headcount" &&
          e.action === "page_view" &&
          e.target === "portal/headcount"),
    )
    .filter((e) => new Date(e.at) >= from && new Date(e.at) <= to)
    .sort((a, b) => b.at.localeCompare(a.at));
}
