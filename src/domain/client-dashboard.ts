import { z } from "zod";
import { orderPage } from "./client-orders";
import { ENDING_TYPES, type EndingType } from "./client-terms";
import { customRange, periodCode } from "./dashboard-layout";
import { can, type User } from "./myyes";
import { shortfall } from "./tracker";

/** The client dashboard as the platform API returns it (`/dashboard`), and how it is worded. */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const when = z.string().nullable();
const amount = z.number();

const reason = z.enum(["error", "client_wide", "not_linked", "no_source"]);
export type Reason = z.infer<typeof reason>;
const unavailable = z.array(z.object({ part: text, reason }));
const period = z.object({ code: text, start: text, end: text, partial: z.boolean() });
export type DashboardPeriod = z.infer<typeof period>;
const shifts = z.array(z.object({ shift: text, count }));
const kpi = z.object({
  value: amount.nullable(),
  previous: amount.nullable(),
  change: amount.nullable(),
  unit: z.enum(["percent", "points"]),
  comparison: z.enum(["ok", "from_zero", "none"]),
});
export type DashboardKpi = z.infer<typeof kpi>;
const sync = z.object({ lastUpdated: when, updateFailed: z.boolean() }).nullable();
const freshness = z.object({ headcount: sync, orders: sync });
export type Freshness = z.infer<typeof freshness>;

/** A number missing from `kpis` is closed to the person, or named in `unavailable`. */
const summary = z.object({
  period,
  previous: z.object({ start: text, end: text }),
  today: text,
  availableFrom: text,
  kpis: z.object({
    headcount: kpi.optional(),
    starts: kpi.optional(),
    endings: kpi.optional(),
    turnover: kpi.optional(),
    fills: kpi.optional(),
    openOrders: z
      .object({
        value: count,
        requested: count,
        filled: count,
        open: count,
        fillRate: amount.nullable(),
        openedLast7Days: count,
      })
      .optional(),
  }),
  shifts: shifts.nullable(),
  unavailable,
  accountManager: when,
  freshness,
});
export const dashboardSummary = summary;
export type DashboardSummary = z.infer<typeof summary>;
export const dashboardReport = summary.extend({ client: text, scope: text, generatedAt: text });
export type DashboardReport = z.infer<typeof dashboardReport>;

const tone = z.enum(["amber", "rose", "green"]);
const base = { count, tone };
const key = when;
const alert = z.discriminatedUnion("kind", [
  z.object({
    ...base,
    kind: z.literal("starting_short"),
    key: text,
    title: text,
    startDate: text,
    today: z.boolean(),
  }),
  z.object({ ...base, kind: z.literal("more_starting_short") }),
  z.object({ ...base, kind: z.literal("orders_short"), open: count, key }),
  z.object({ ...base, kind: z.literal("orders_to_approve"), key }),
  z.object({ ...base, kind: z.literal("orders_to_answer"), key }),
  z.object({ ...base, kind: z.literal("stale_orders"), days: count }),
  z.object({
    ...base,
    kind: z.literal("near_conversion"),
    hours: count,
    limit: count,
    pending: count,
  }),
  z.object({ ...base, kind: z.literal("recent_endings"), start: text, end: text }),
  z.object({
    ...base,
    kind: z.literal("overdue_invoices"),
    over60Days: z.boolean(),
    asOf: text,
  }),
  z.object({ ...base, kind: z.literal("unrated") }),
]);
export type DashboardAlert = z.infer<typeof alert>;
export const dashboardAttention = z.object({ items: z.array(alert), unavailable });

export const dashboardOrders = z.object({ total: count, items: orderPage.shape.items });

const numbers = {
  headcount: count.nullable(),
  shifts: shifts.nullable(),
  starts: count.nullable(),
  endings: count.nullable(),
  openOrders: count.nullable(),
  fills: count.nullable(),
};
export const dashboardLocations = z.object({
  period,
  scope: z.enum(["company", "sites"]),
  sites: z.array(z.object({ id, name: text, ...numbers })),
  total: z.object(numbers),
  unavailable,
});
export type DashboardLocations = z.infer<typeof dashboardLocations>;

/* Widgets. */

const weekCounts = z.array(z.object({ day: text, count }));
const people = z.object({
  items: z.array(
    z.object({
      id,
      name: text,
      position: text,
      location: when,
      date: text,
      reason: text.optional(),
    }),
  ),
});
export type DashboardPerson = z.infer<typeof people>["items"][number];
const types = z.record(z.enum(Object.keys(ENDING_TYPES) as [EndingType, ...EndingType[]]), count);
const value = z.object({ value: count });
const level = z.enum(["watch", "late", "critical"]);
const data = {
  "headcount-card": value,
  "starts-card": value,
  "terms-card": value,
  "turnover-card": z.object({ value: amount.nullable() }),
  "orders-card": value.extend({ stale: count }),
  "ttf-card": value.extend({ orders: count }),
  "ar-card": z.object({ value: amount, unpaid: count, pastDue: count, asOf: text }),
  "ar-aging": z.object({
    asOf: text,
    aging: z.object({
      current: amount,
      days1to30: amount,
      days31to60: amount,
      days61to90: amount,
      days90plus: amount,
      unknownDue: amount,
      credits: amount,
    }),
  }),
  "headcount-trend": z.object({ weeks: weekCounts }),
  "terms-by-month": z.object({
    months: z.array(z.object({ month: text, partial: z.boolean(), types })),
  }),
  "terms-by-reason": z.object({
    total: count,
    reasons: z.array(z.object({ reason: text, count })),
  }),
  "conversion-tracker": z.object({
    months: z.array(
      z.object({
        month: text,
        partial: z.boolean(),
        converted: count,
        endings: count,
        rate: amount.nullable(),
      }),
    ),
  }),
  "shifts-breakdown": z.object({ shifts }),
  "tenure-dist": z.object({
    buckets: z.array(z.object({ name: text, count })),
    undated: count,
  }),
  "ttf-trend": z.object({
    weeks: z.array(z.object({ weekStart: text, fills: count, ordersWithFills: count })),
  }),
  "hours-by-dept": z.object({
    departments: z.array(z.object({ department: text, hours: amount })),
    from: when,
    to: when,
  }),
  "weekly-cost-hrs": z.object({
    weeks: z.array(z.object({ weekStart: text, hours: amount, partial: z.boolean() })),
    cost: z.null(),
  }),
  "recent-starts": people,
  "recent-terms": people,
  "open-orders-list": z.object({ total: count, items: orderPage.shape.items }),
  "shift-coverage": z.object({
    shifts: z.array(
      z.object({
        shift: text,
        requested: count,
        filled: count,
        gap: count,
        percent: amount,
        level: z.enum(["good", "fair", "low"]),
      }),
    ),
  }),
  "order-expirations": z.object({
    total: count,
    items: z.array(
      z.object({ key: text, title: text, site: when, open: count, daysOpen: count, level }),
    ),
  }),
  "nps-score": z.never(),
  forecast: z.object({
    current: count,
    openPositions: count,
    weeklyFills: count,
    weeklyEndings: amount,
    past: weekCounts,
  }),
};
const part = <T extends z.ZodType>(schema: T) =>
  z
    .discriminatedUnion("status", [
      z.object({ status: z.literal("ok"), data: schema }),
      z.object({ status: z.literal("unavailable"), reason }),
    ])
    .optional();
export const dashboardWidgets = z.object({
  period,
  today: text,
  widgets: z.object({
    "headcount-card": part(data["headcount-card"]),
    "starts-card": part(data["starts-card"]),
    "terms-card": part(data["terms-card"]),
    "turnover-card": part(data["turnover-card"]),
    "orders-card": part(data["orders-card"]),
    "ttf-card": part(data["ttf-card"]),
    "ar-card": part(data["ar-card"]),
    "ar-aging": part(data["ar-aging"]),
    "headcount-trend": part(data["headcount-trend"]),
    "terms-by-month": part(data["terms-by-month"]),
    "terms-by-reason": part(data["terms-by-reason"]),
    "conversion-tracker": part(data["conversion-tracker"]),
    "shifts-breakdown": part(data["shifts-breakdown"]),
    "tenure-dist": part(data["tenure-dist"]),
    "ttf-trend": part(data["ttf-trend"]),
    "hours-by-dept": part(data["hours-by-dept"]),
    "weekly-cost-hrs": part(data["weekly-cost-hrs"]),
    "recent-starts": part(data["recent-starts"]),
    "recent-terms": part(data["recent-terms"]),
    "open-orders-list": part(data["open-orders-list"]),
    "shift-coverage": part(data["shift-coverage"]),
    "order-expirations": part(data["order-expirations"]),
    "nps-score": part(data["nps-score"]),
    forecast: part(data.forecast),
  }),
});
export type DashboardWidgets = z.infer<typeof dashboardWidgets>["widgets"];
export type WidgetData<K extends keyof typeof data> = z.infer<(typeof data)[K]>;

const layoutItem = z.object({ id: text, x: count, y: count, w: id, h: id });
export const dashboardLayout = z.object({
  status: z.enum(["default", "saved", "invalid"]),
  layout: z.array(layoutItem),
  available: z.array(text),
  updatedAt: when,
});
export type SavedLayout = z.infer<typeof dashboardLayout>;

/* The page's address. */

export interface DashboardQuery {
  period?: string | undefined;
  start?: string | undefined;
  end?: string | undefined;
  siteId?: number | undefined;
}
export function dashboardQuery(query: DashboardQuery, more: Record<string, string> = {}) {
  const params = new URLSearchParams({ period: periodCode(query.period) });
  const range = params.get("period") === "custom" ? customRange(query.start, query.end) : null;
  if (range) {
    params.set("start", range.start);
    params.set("end", range.end);
  }
  if (query.siteId) params.set("siteId", String(query.siteId));
  for (const [name, entry] of Object.entries(more)) params.set(name, entry);
  return `?${params}`;
}

/* Wording. */

/** The line under a number: how it moved since the period before. */
export function changeNote({ previous, change, unit, comparison }: DashboardKpi): string {
  if (comparison === "none" || previous === null) return "No earlier period to compare";
  const suffix = unit === "points" ? "%" : "";
  const prior = `Prior: ${previous}${suffix}`;
  if (change === null) return prior;
  if (change === 0) return `No change · ${prior}`;
  const size = `${Math.abs(change).toFixed(1)}${unit === "points" ? " pts" : "%"}`;
  return `${change > 0 ? "▲" : "▼"} ${size} · ${prior}`;
}

const REASONS: Record<Reason, string> = {
  error: "This could not be loaded. It is tried again automatically.",
  client_wide: "Invoices cover the whole company, so there are no numbers for single locations.",
  not_linked: "Your company's invoices are not connected to myYES yet. Ask your YES team.",
  no_source: "Survey results are not connected to myYES yet.",
};
export const reasonText = (why: Reason) => REASONS[why];

const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

interface Target {
  to: string;
  params?: Record<string, string>;
  search?: Record<string, string>;
}
/** What an alert says and the page it opens, filtered to the same records. */
export function alertView(a: DashboardAlert): { text: string } & Target {
  const order = (one: string | null, search?: Record<string, string>): Target =>
    one
      ? { to: "/portal/orders/$id", params: { id: one } }
      : { to: "/portal/orders", ...(search ? { search } : {}) };
  switch (a.kind) {
    case "starting_short":
      return {
        text: shortfall(
          { key: a.key, title: a.title, open: a.count, start: a.startDate },
          a.today ? a.startDate : "",
        ),
        ...order(a.key),
      };
    case "more_starting_short":
      return {
        text: `${a.count} more starting short this week`,
        ...order(null, { sort: "open:desc" }),
      };
    case "orders_short":
      return {
        text: a.key
          ? `${a.key} is short ${several(a.open, "associate")}`
          : `${a.count} running orders are short ${several(a.open, "associate")}`,
        ...order(a.key, { sort: "open:desc" }),
      };
    case "orders_to_approve":
      return {
        text: a.key
          ? `${a.key} is waiting for your approval`
          : `${a.count} orders are waiting for your approval`,
        ...order(a.key),
      };
    case "orders_to_answer":
      return {
        text: a.key
          ? `YES needs an answer about ${a.key}`
          : `YES needs answers about ${a.count} orders`,
        ...order(a.key),
      };
    case "stale_orders":
      return {
        text: `${several(a.count, "order")} open ${a.days}+ days`,
        ...order(null, { sort: "daysOpen:desc" }),
      };
    case "near_conversion":
      return {
        text:
          `${a.count} ${a.count === 1 ? "associate is" : "associates are"} within ${a.hours} hours of conversion` +
          (a.pending ? ` (${a.pending} already requested)` : ""),
        to: "/portal/conversions",
        search: { view: "soon" },
      };
    case "recent_endings":
      return {
        text: `${several(a.count, "ending")} in the last 7 days`,
        to: "/portal/terms",
        search: { period: "custom", start: a.start, end: a.end },
      };
    case "overdue_invoices":
      return {
        text:
          several(a.count, "overdue invoice") + (a.over60Days ? ", some over 60 days late" : ""),
        to: "/portal/invoices",
        search: { status: "pastdue" },
      };
    case "unrated":
      return {
        text: `${several(a.count, "associate")} unrated`,
        to: "/portal/ratings",
        search: { status: "unrated" },
      };
  }
}

/** What the signed-in person may do here. The platform checks every call again. */
export function dashboardAccess(user: User | null, previewing: boolean) {
  const may = (name: string) => !previewing && can(user, name);
  return {
    view: may("dashboard"),
    export: may("dashboard-export"),
    orders: may("orders"),
    headcount: may("headcount"),
    questions: may("questions"),
  };
}
