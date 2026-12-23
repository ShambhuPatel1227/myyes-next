import { z } from "zod";
export type Role =
  | "admin"
  | "viewer"
  | "super_admin"
  | "executive"
  | "account_manager"
  | "support"
  | "ticket_viewer";
/** A client user's role in their company. It sets their default pages; `role` stays Admin or Viewer. */
export type ClientRole = "HR Director" | "Site Manager" | "Supervisor" | "Finance";
export interface User {
  email: string;
  name: string;
  role: Role;
  area: "portal" | "admin";
  pages?: string[];
  job?: ClientRole;
  flags?: string[];
  /** Sample-account group on the sign-in pages. */
  group?: string;
}
export const accounts: User[] = [
  { email: "client-admin@example.test", name: "Dana Whitfield", role: "admin", area: "portal" },
  { email: "super_admin@example.test", name: "Sam Okafor", role: "super_admin", area: "admin" },
  { email: "executive@example.test", name: "Elena Marsh", role: "executive", area: "admin" },
  {
    email: "account_manager@example.test",
    name: "Marcus Bell",
    role: "account_manager",
    area: "admin",
  },
  { email: "support@example.test", name: "Priya Nand", role: "support", area: "admin" },
  { email: "ticket_viewer@example.test", name: "Tom Reyes", role: "ticket_viewer", area: "admin" },
  {
    email: "client-viewer@example.test",
    name: "Jordan Lee",
    role: "viewer",
    area: "portal",
    pages: ["dashboard", "headcount", "orders", "questions", "requests"],
  },
  { email: "internal@example.test", name: "Riley Chen", role: "admin", area: "portal" },
  ...(
    [
      ["dana.cole@example.test", "Dana Cole", "admin", "portal"],
      ["marco.diaz@example.test", "Marco Diaz", "viewer", "portal"],
      ["lena.fischer@example.test", "Lena Fischer", "viewer", "portal"],
      ["priya.shah@example.test", "Priya Shah", "account_manager", "admin"],
      ["sam.ortiz@example.test", "Sam Ortiz", "support", "admin"],
      ["jordan.blake@example.test", "Jordan Blake", "account_manager", "admin"],
    ] as const
  ).map(([email, name, role, area]) => ({ email, name, role, area, group: "Future Comp" })),
];
export function can(user: User, capability: string, context?: { preview?: boolean }) {
  if (context?.preview && ["write", "export", "settings", "manage", "reply"].includes(capability))
    return false;
  if (user.area === "portal") {
    if (user.role === "admin") return true;
    // Finance is the one role that can do without the dashboard.
    if (capability === "dashboard" && user.job !== "Finance") return true;
    if (["settings", "manage"].includes(capability)) return user.job === "HR Director";
    if (capability === "write") return Boolean(user.job) && user.job !== "Finance";
    if (capability === "export") return Boolean(user.job) && user.job !== "Supervisor";
    if (["reply", "rate", "favorite"].includes(capability)) return true;
    return !user.pages?.length || user.pages.includes(capability);
  }
  // The Order workspace opens for every staff role; visibleWork() decides what each one sees in it.
  if (user.role === "ticket_viewer") return ["tickets", "workspace"].includes(capability);
  if (user.role === "super_admin") return true;
  const flags = user.flags ?? [];
  const has = (...names: string[]) => names.some((n) => flags.includes(n));
  switch (capability) {
    case "staff":
      return has("manageStaff");
    case "system":
    case "data-health":
    case "lifecycle":
      return has("systemHealth");
    case "access-review":
    case "certification":
    case "assignments":
      return has("manageUsers", "manageStaff", "systemHealth");
    case "manage-clients":
      return has("manageClients");
    case "manage-users":
      return has("manageUsers");
    case "announce":
      return has("sendAnnouncements");
    case "manage":
    case "export":
    case "safety":
    case "lightcast-manage":
    case "operational-preview":
    case "audit-export":
    case "create-staff":
      return false;
    case "orders":
      return user.role === "executive" || user.role === "account_manager";
    case "orders-act":
    case "orders-export":
      return user.role === "account_manager";
    case "tickets":
    case "nps":
      return user.role !== "support";
    case "reply":
      return user.role === "account_manager";
    case "announcements":
      return user.role === "executive" || has("sendAnnouncements");
    default:
      return true;
  }
}
export const searchSchema = z.object({
  period: z.string().optional(),
  location: z.string().optional(),
  q: z.string().optional(),
  status: z.string().optional(),
  page: z.number().optional(),
  associate: z.string().optional(),
  requisition: z.string().optional(),
  invoice: z.string().optional(),
  tab: z.string().optional(),
  start: z.string().optional(),
  end: z.string().optional(),
  view: z.string().optional(),
  queue: z.string().optional(),
  sort: z.string().optional(),
  priority: z.string().optional(),
  client: z.string().optional(),
  workflow: z.string().optional(),
  owner: z.string().optional(),
  response: z.string().optional(),
  branch: z.string().optional(),
  ticket: z.string().optional(),
  role: z.string().optional(),
  kind: z.string().optional(),
  risk: z.string().optional(),
  action: z.string().optional(),
  quick: z.string().optional(),
  grade: z.string().optional(),
  scope: z.string().optional(),
  user: z.string().optional(),
  who: z.string().optional(),
  shift: z.string().optional(),
  order: z.string().optional(),
  stage: z.string().optional(),
  assignee: z.string().optional(),
  type: z.string().optional(),
  from: z.string().optional(),
  to: z.string().optional(),
  /** Page to continue to after signing in. */
  next: z.string().optional(),
  new_request: z.union([z.number(), z.string()]).optional(),
  replacement_for: z.string().optional(),
  intake: z.string().optional(),
  template: z.string().optional(),
  duplicate: z.string().optional(),
  subject: z.string().optional(),
  context_type: z.string().optional(),
  /** Invoice or charge-line reference: JSON text, or the object the router already parsed. */
  context_ref: z.unknown().optional(),
});
export function turnover(endings: number, conversions: number, average: number): number | null {
  return average > 0 ? Math.round(((endings - conversions) / average) * 1000) / 10 : null;
}
export function nps(scores: number[]): number | null {
  const valid = scores.filter((s) => s >= 0 && s <= 10);
  return valid.length
    ? Math.round(
        ((valid.filter((s) => s >= 9).length - valid.filter((s) => s <= 6).length) / valid.length) *
          100,
      )
    : null;
}
export function composite(scores: number[]): number | null {
  if (scores.length !== 5) return null;
  return ((scores[0] ?? 0) * 2 + scores.slice(1).reduce((a, b) => a + b, 0)) / 6;
}
export function fillStatus(filled: number, requested: number) {
  return requested > 0 && filled >= requested
    ? "Filled (Open)"
    : filled > 0
      ? "Partially Filled"
      : "Unfilled";
}
export function trend(current: number, prior: number | null) {
  return prior === null
    ? "Comparison unavailable"
    : prior === 0
      ? "Prior: 0 · percentage change undefined"
      : `${current >= prior ? "▲" : "▼"} ${Math.abs(((current - prior) / prior) * 100).toFixed(1)}% · Prior: ${prior}`;
}
const PERIOD_CODES: Record<string, string> = {
  wtd: "Week to date",
  last_week: "Last week",
  mtd: "Month to date",
  last_month: "Last month",
  qtd: "Quarter to date",
  last_quarter: "Last quarter",
  ytd: "Year to date",
  custom: "Custom dates",
};
/** Accepts a period code (`mtd`) or its label; custom dates use `start` and `end`. */
export function periodRange(code = "mtd", from?: string, to?: string) {
  const period = PERIOD_CODES[code] ?? code;
  if (
    period === "Custom dates" &&
    from &&
    to &&
    /^\d{4}-\d{2}-\d{2}$/.test(from) &&
    /^\d{4}-\d{2}-\d{2}$/.test(to) &&
    from <= to
  )
    return {
      start: new Date(`${from}T12:00:00Z`),
      end: new Date(`${to}T12:00:00Z`),
      partial: to >= "2026-12-10",
    };
  const end = new Date("2026-12-10T12:00:00Z");
  let start = new Date("2026-12-01T12:00:00Z");
  if (period === "Week to date") start = new Date("2026-12-06T12:00:00Z");
  if (period === "Last week") {
    start = new Date("2026-11-29T12:00:00Z");
    end.setUTCDate(5);
  }
  if (period === "Last month") {
    start = new Date("2026-11-01T12:00:00Z");
    end.setUTCMonth(10, 30);
  }
  if (period === "Quarter to date") start = new Date("2026-10-01T12:00:00Z");
  if (period === "Year to date") start = new Date("2026-01-01T12:00:00Z");
  if (period === "Last quarter") {
    start = new Date("2026-07-01T12:00:00Z");
    end.setUTCMonth(8, 30);
  }
  return { start, end, partial: period.includes("to date") };
}
export function dateLabel(date: string | Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "America/Denver",
  }).format(
    new Date(
      typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? `${date}T19:00:00Z` : date,
    ),
  );
}
export function money(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}
