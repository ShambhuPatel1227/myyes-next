import { z } from "zod";
import { can, type User } from "./myyes";
import { customRange, periodCode } from "./dashboard-layout";

/** Fill Activity as the platform API returns it (`/fill-activity`). */

export const ORDER_TYPES = ["Quick Fill", "Standard", "Batch Fill", "Standing Order"] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

const count = z.number().int().nonnegative();
const text = z.string();
const day = z.string();

const batch = z.object({
  reqId: z.number().int().positive(),
  jobTitle: text,
  positions: count,
  orderOpened: day,
  batchNum: z.number().int().positive(),
  totalBatches: z.number().int().positive(),
  fillStart: day,
  fillEnd: day,
  fills: count,
  fillSpanDays: count,
  orderType: z.enum(ORDER_TYPES),
});
export type FillBatch = z.infer<typeof batch>;

const standing = z.object({
  reqId: z.number().int().positive(),
  jobTitle: text,
  positions: count,
  dateOpened: day,
  totalFills: count,
  firstFill: day,
  lastFill: day,
  recentFills30d: count,
  batches: z.number().int().positive(),
  active: z.boolean(),
});
export type StandingOrder = z.infer<typeof standing>;

export const fillActivityPage = z.object({
  summary: z.object({
    quickFillOrders: count,
    quickFillPct: z.number(),
    standardOrders: count,
    batchFillOrders: count,
    standingOrders: count,
    totalFillsPeriod: count,
    totalOrdersPeriod: count,
    averageFillsPerWeek: count,
  }),
  trend: z.array(
    z.object({
      weekStart: day,
      fills: count,
      ordersWithFills: count,
    }),
  ),
  standing: z.array(standing),
  batches: z.array(batch),
  period: z.object({
    code: text,
    start: day,
    end: day,
    partial: z.boolean(),
  }),
  availableFrom: day,
  lastUpdated: z.string().nullable(),
  updateFailed: z.boolean(),
});
export type FillActivityPage = z.infer<typeof fillActivityPage>;

export interface FillQuery {
  period?: string | undefined;
  start?: string | undefined;
  end?: string | undefined;
  siteId?: number | undefined;
}

export const hasDates = ({ period, start, end }: FillQuery) =>
  periodCode(period) !== "custom" || customRange(start, end) !== null;

export function fillQuery(query: FillQuery) {
  const params = new URLSearchParams({ period: periodCode(query.period) });
  const range = params.get("period") === "custom" ? customRange(query.start, query.end) : null;
  if (range) {
    params.set("start", range.start);
    params.set("end", range.end);
  }
  if (query.siteId) params.set("siteId", String(query.siteId));
  return `?${params}`;
}

export function fillAccess(user: User | null, previewing: boolean) {
  const may = (key: string) => !previewing && can(user, key);
  return { view: may("ttf"), export: may("ttf-export") };
}

export const fillSpan = (days: number) => (days === 0 ? "Same Day" : `${days} days`);

export const ORDER_TONE: Record<OrderType, "green" | "amber" | "neutral"> = {
  "Quick Fill": "green",
  "Batch Fill": "amber",
  "Standing Order": "amber",
  Standard: "neutral",
};
