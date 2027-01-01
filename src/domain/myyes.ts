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
  /** The platform's id for this account. */
  id?: number;
  email: string;
  name: string;
  role: string;
  area: "portal" | "admin";
  pages?: string[];
  job?: ClientRole;
  flags?: string[];
  /** Effective grants returned by the platform for this session. */
  permissions?: string[];
  roleName?: string;
  platformRole?: string;
  capabilities?: string[];
  consoleAdmin?: boolean;
  sites?: string[];
  clients?: string[];
  previewClients?: string[];
  allClients?: boolean;
}

/** Only the area guard mounts these components, after a verified platform response. */
export function sessionUser(user: User | null): User {
  if (!user?.platformRole) throw new Error("A verified session is required.");
  return user;
}

const PREVIEW_BLOCKED = [
  "write",
  "export",
  "settings",
  "edit-settings",
  "manage",
  "reply",
  "approve-client-order",
];

export function can(
  user: User | null | undefined,
  capability: string,
  context?: { preview?: boolean },
) {
  if (!user?.platformRole) return false;
  if (context?.preview && PREVIEW_BLOCKED.includes(capability)) return false;
  if (capability === "roles") return user.area === "admin" && user.consoleAdmin === true;
  return user.capabilities?.includes(capability) === true;
}
export const searchSchema = z.object({
  period: z.string().optional(),
  location: z.string().optional(),
  q: z.string().optional(),
  status: z.string().optional(),
  page: z.number().optional(),
  associate: z.string().optional(),
  people: z.string().optional(),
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
  reason: z.string().optional(),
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
/** `Dec 6`, for chart axes. */
export const dayLabel = (day: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", timeZone: "UTC" }).format(
    new Date(`${day}T00:00:00Z`),
  );
export function money(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(n);
}

export function mayPreviewClient(user: User, company: string) {
  return (
    can(user, "preview") && (user.allClients || user.previewClients?.includes(company)) === true
  );
}

export function previewUser(staff: User, pages: string[]): User {
  return { ...staff, area: "portal", consoleAdmin: false, capabilities: pages };
}
