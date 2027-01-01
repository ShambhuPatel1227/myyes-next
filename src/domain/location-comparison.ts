import { z } from "zod";
import { feedNotice, npsCard, npsText } from "./client-nps";
import { dashboardQuery, type DashboardQuery } from "./client-dashboard";
import { can, type User } from "./myyes";

/** A client's sites side by side as the platform returns them, and how they are worded. */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const amount = z.number().nullable();
const sync = z.object({ lastUpdated: text.nullable(), updateFailed: z.boolean() }).nullable();
const nps = z.number().min(-100).max(100).nullable();

/** Null is closed to the person, could not be loaded (see `unavailable`) or does not exist. */
const numbers = {
  headcount: count.nullable(),
  assignments: count.nullable(),
  starts: count.nullable(),
  nearConversion: count.nullable(),
  trend: z.array(z.object({ day: text, count })).nullable(),
  endings: count.nullable(),
  turnover: amount,
  openOrders: z
    .object({
      count,
      requested: count,
      filled: count,
      open: count,
      scheduledNextShift: count,
      fillRate: amount,
    })
    .nullable(),
  fills: count.nullable(),
  ratings: z
    .object({ rated: count, average: amount, active: count, activeRated: count })
    .nullable(),
  nps: z
    .object({
      nps,
      answers: count,
      aboutYes: nps,
      aboutClient: nps,
      feed: npsCard.shape.feed,
    })
    .nullable(),
};
const total = z.object(numbers);
export type LocationNumbers = z.infer<typeof total>;
const site = z.object({ id, name: text, ...numbers });
export type LocationRow = z.infer<typeof site>;
const metric = z.enum(Object.keys(numbers) as [keyof typeof numbers, ...(keyof typeof numbers)[]]);
export type Metric = z.infer<typeof metric>;
export const locationComparison = z.object({
  period: z.object({ code: text, start: text, end: text, partial: z.boolean() }),
  today: text,
  availableFrom: text,
  scope: z.enum(["company", "sites"]),
  sites: z.array(site),
  total,
  metrics: z.array(metric),
  unavailable: z.array(z.object({ part: metric, reason: text })),
  freshness: z.object({ headcount: sync, orders: sync }),
});
export type LocationComparisonData = z.infer<typeof locationComparison>;

export type ComparisonQuery = Omit<DashboardQuery, "siteId"> & { siteIds?: number[] | undefined };
export const comparisonQuery = ({ siteIds, ...query }: ComparisonQuery) =>
  dashboardQuery(query, siteIds ? { siteIds: siteIds.join() } : {});

/* What is compared. */

const plain = (value: number) => String(value);
const percent = (value: number) => `${value}%`;
const several = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export interface Measure {
  key: string;
  /** The part it comes from, which decides whether it is closed or could not be loaded. */
  metric: Metric;
  label: string;
  value: (row: LocationNumbers) => number | null | undefined;
  show: (value: number) => string;
  /** The smaller line under the number. */
  note?: (row: LocationNumbers) => string | false | null | undefined;
  /** The page with the same number. `dated` pages follow the period. */
  page: string;
  dated?: boolean;
  /** Only in the chart; the table has it in a note. */
  chartOnly?: boolean;
}
export const MEASURES: Measure[] = [
  {
    key: "headcount",
    metric: "headcount",
    label: "Associates",
    value: (r) => r.headcount,
    show: plain,
    note: (r) => r.assignments !== null && several(r.assignments, "assignment"),
    page: "/portal/headcount",
  },
  {
    key: "assignments",
    metric: "assignments",
    label: "Active assignments",
    value: (r) => r.assignments,
    show: plain,
    page: "/portal/headcount",
    chartOnly: true,
  },
  {
    key: "starts",
    metric: "starts",
    label: "Starts",
    value: (r) => r.starts,
    show: plain,
    page: "/portal/headcount",
  },
  {
    key: "endings",
    metric: "endings",
    label: "Endings",
    value: (r) => r.endings,
    show: plain,
    page: "/portal/terms",
    dated: true,
  },
  {
    key: "turnover",
    metric: "turnover",
    label: "Turnover",
    value: (r) => r.turnover,
    show: percent,
    page: "/portal/terms",
    dated: true,
  },
  {
    key: "orders",
    metric: "openOrders",
    label: "Open orders",
    value: (r) => r.openOrders?.count,
    show: plain,
    note: (r) =>
      !!r.openOrders?.count &&
      `${several(r.openOrders.open, "position")} open · ${r.openOrders.scheduledNextShift} on next shift`,
    page: "/portal/orders",
  },
  {
    key: "open",
    metric: "openOrders",
    label: "Open positions",
    value: (r) => r.openOrders?.open,
    show: plain,
    page: "/portal/orders",
    chartOnly: true,
  },
  {
    key: "fillRate",
    metric: "openOrders",
    label: "Fill rate",
    value: (r) => r.openOrders?.fillRate,
    show: percent,
    note: (r) =>
      !!r.openOrders?.requested && `${r.openOrders.filled} of ${r.openOrders.requested} filled`,
    page: "/portal/orders",
  },
  {
    key: "fills",
    metric: "fills",
    label: "Fills",
    value: (r) => r.fills,
    show: plain,
    page: "/portal/ttf",
    dated: true,
  },
  {
    key: "rating",
    metric: "ratings",
    label: "Rating",
    value: (r) => r.ratings?.average,
    show: (value) => value.toFixed(2),
    note: (r) =>
      !!r.ratings?.active && `${r.ratings.activeRated} of ${r.ratings.active} at work rated`,
    page: "/portal/ratings",
  },
  {
    key: "nps",
    metric: "nps",
    label: "NPS",
    value: (r) => r.nps?.nps,
    show: npsText,
    note: (r) =>
      r.nps &&
      (r.nps.answers
        ? `YES ${npsText(r.nps.aboutYes)} · Company ${npsText(r.nps.aboutClient)} · ${several(r.nps.answers, "score")}`
        : "No scores"),
    page: "/portal/nps",
  },
  {
    key: "npsYes",
    metric: "nps",
    label: "NPS about YES",
    value: (r) => r.nps?.aboutYes,
    show: npsText,
    page: "/portal/nps",
    chartOnly: true,
  },
  {
    key: "npsCompany",
    metric: "nps",
    label: "NPS about your company",
    value: (r) => r.nps?.aboutClient,
    show: npsText,
    page: "/portal/nps",
    chartOnly: true,
  },
  {
    key: "conversion",
    metric: "nearConversion",
    label: "Near conversion",
    value: (r) => r.nearConversion,
    show: plain,
    page: "/portal/conversions",
  },
];

export const measuresFor = (data: Pick<LocationComparisonData, "metrics">) =>
  MEASURES.filter((m) => data.metrics.includes(m.metric));

/** "—" could not be loaded; "N/A" does not exist, such as a fill rate without orders. */
export function measured(m: Measure, row: LocationNumbers, data: LocationComparisonData): string {
  if (data.unavailable.some((u) => u.part === m.metric)) return "—";
  const value = m.value(row);
  return value === null || value === undefined ? "N/A" : m.show(value);
}

const PARTS: Record<Metric, string> = {
  headcount: "associates",
  assignments: "assignments",
  starts: "starts",
  nearConversion: "conversions",
  trend: "the headcount trend",
  endings: "endings",
  turnover: "turnover",
  openOrders: "orders",
  fills: "fills",
  ratings: "ratings",
  nps: "NPS",
};
export const missingParts = (data: LocationComparisonData) =>
  data.unavailable.map((u) => PARTS[u.part]).join(", ");

/** What the surveys include, when new ones do not arrive. */
export const surveyNotice = ({ total: { nps } }: LocationComparisonData) =>
  nps ? feedNotice(nps.feed) : null;

/* The address. */

/** `3,4` from the address. Fewer than two known sites is no comparison, so that means all. */
export function chosenSites<T extends { id: number }>(value: string | undefined, sites: T[]): T[] {
  const ids = (value ?? "").split(",").map(Number);
  const chosen = sites.filter((s) => ids.includes(s.id));
  return chosen.length > 1 ? chosen : sites;
}
/** The address after one site is switched on or off. All sites need no list. */
export function toggledSites(id: number, chosen: { id: number }[], sites: { id: number }[]) {
  const on = chosen.some((s) => s.id === id);
  const next = sites.filter((s) => (s.id === id ? !on : chosen.some((c) => c.id === s.id)));
  return next.length === sites.length ? undefined : next.map((s) => s.id).join();
}

export function comparisonSort(value: string | undefined) {
  const [key, direction] = (value ?? "").split(":");
  const measure = MEASURES.find((m) => m.key === key && !m.chartOnly);
  if (direction !== "asc" && direction !== "desc")
    return { key: "name", direction: "asc" } as const;
  return { key: measure?.key ?? "name", direction };
}
/** Locations without the number stay last in both directions. */
export function sortedSites(sites: LocationRow[], sort: ReturnType<typeof comparisonSort>) {
  const measure = MEASURES.find((m) => m.key === sort.key);
  const sign = sort.direction === "asc" ? 1 : -1;
  return [...sites].sort((a, b) => {
    const byName = a.name.localeCompare(b.name);
    if (!measure) return sign * byName;
    const [x, y] = [measure.value(a) ?? null, measure.value(b) ?? null];
    if (x === null || y === null) return Number(x === null) - Number(y === null) || byName;
    return sign * (x - y) || byName;
  });
}

/** What the signed-in person may do here. The platform checks every call again. */
export function comparisonAccess(user: User | null, previewing: boolean) {
  const may = (key: string) => !previewing && can(user, key);
  return {
    view: may("locations"),
    export: may("headcount-export"),
    dashboard: may("dashboard"),
  };
}
