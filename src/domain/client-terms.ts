import { z } from "zod";
import { can, type User } from "./myyes";
import { customRange, periodCode } from "./dashboard-layout";

/** Associate endings as the platform API returns them (`/terms`), and the rules for showing them. */

/** The types in the order they are shown, with their name and chart colour. */
export const ENDING_TYPES = {
  involuntary: ["Involuntary", "var(--ending-involuntary)"],
  voluntary: ["Voluntary", "var(--ending-voluntary)"],
  converted: ["Converted", "var(--ending-converted)"],
  assignment_complete: ["Assignment complete", "var(--ending-complete)"],
  other: ["Other", "var(--muted-foreground)"],
} as const;
export type EndingType = keyof typeof ENDING_TYPES;
export const TYPE_CODES = Object.keys(ENDING_TYPES) as [EndingType, ...EndingType[]];
export const isEndingType = (value: string | undefined): value is EndingType =>
  TYPE_CODES.some((code) => code === value);

export const REHIRE = { yes: "Yes", maybe: "Maybe", no: "No" } as const;
export type Rehire = keyof typeof REHIRE;

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const amount = z.number().nullable();
const type = z.enum(TYPE_CODES);
const types = z.record(type, count);
const reasons = z.array(z.object({ reason: text, count }));
const stars = z.number().int().min(1).max(5);

const ending = z.object({
  id,
  name: text,
  position: text,
  location: text.nullable(),
  timerackId: text.nullable(),
  startDate: text.nullable(),
  endDate: text,
  tenureDays: amount,
  category: type,
  reason: text,
  others: z.array(z.object({ endDate: text, reason: text, category: type })),
  reviews: count,
  myRating: stars.nullable(),
  isFavorite: z.boolean(),
  eligibleForRehire: z.boolean().nullable(),
});
export type Ending = z.infer<typeof ending>;
export const endingsPage = z.object({
  items: z.array(ending),
  total: count,
  page: id,
  pageSize: id,
  types,
  reasons,
  averageTenure: amount,
  periodTotal: count,
  reasonOptions: z.array(text),
  turnover: amount,
  period: z.object({ start: text, end: text, partial: z.boolean() }),
  availableFrom: text,
  columns: z.object({ timerackId: z.boolean() }),
  lastUpdated: text.nullable(),
  updateFailed: z.boolean(),
});
export type EndingsPage = z.infer<typeof endingsPage>;

export const endingsHistory = z.object({
  months: z.array(
    z.object({ month: text, partial: z.boolean(), types, reasons: z.record(type, reasons) }),
  ),
});
export type EndingsMonth = z.infer<typeof endingsHistory>["months"][number];

export const endingReviews = z.array(
  z.object({
    by: text,
    isMine: z.boolean(),
    rating: stars,
    wouldRehire: z.enum(["yes", "maybe", "no"]).nullable(),
    comment: text,
    position: text,
    endDate: text,
    endReason: text,
    at: text,
  }),
);
export type EndingReview = z.infer<typeof endingReviews>[number];

/* The list's address. */

export const ENDING_SORTS = [
  ["Associate", "name"],
  ["Bold ID", "boldId"],
  ["TimeRack ID", "timerackId"],
  ["Position", "position"],
  ["Location", "location"],
  ["Start date", "start"],
  ["End date", "end"],
  ["Tenure", "tenure"],
  ["Type", "category"],
  ["Reason", "reason"],
] as const;
export type EndingSort = (typeof ENDING_SORTS)[number][1];
/** `tenure:asc` from the address. The latest ending comes first when nothing else is asked. */
export function endingSort(value: string | undefined) {
  const [name, direction] = (value ?? "").split(":");
  const sort = ENDING_SORTS.find(([, key]) => key === name)?.[1];
  if (!sort || (direction !== "asc" && direction !== "desc"))
    return { sort: "end" as const, direction: "desc" as const };
  return { sort, direction } as const;
}

export interface EndingsQuery {
  period?: string | undefined;
  start?: string | undefined;
  end?: string | undefined;
  search?: string | undefined;
  type?: string | undefined;
  reason?: string | undefined;
  siteId?: number | undefined;
  sort?: string | undefined;
}
/** Custom dates need both days before anything can be asked. */
export const hasDates = ({ period, start, end }: EndingsQuery) =>
  periodCode(period) !== "custom" || customRange(start, end) !== null;

/** The query string for `/terms` and `/terms/export`. */
export function endingsQuery(query: EndingsQuery, page?: { page: number; pageSize: number }) {
  const params = new URLSearchParams({ period: periodCode(query.period) });
  const range = params.get("period") === "custom" ? customRange(query.start, query.end) : null;
  if (range) {
    params.set("start", range.start);
    params.set("end", range.end);
  }
  const words = query.search?.trim().slice(0, 200);
  if (words) params.set("search", words);
  if (isEndingType(query.type)) params.set("category", query.type);
  if (query.reason) params.set("reason", query.reason.slice(0, 500));
  if (query.siteId) params.set("siteId", String(query.siteId));
  const { sort, direction } = endingSort(query.sort);
  params.set("sort", sort);
  params.set("direction", direction);
  if (page) {
    params.set("page", String(page.page));
    params.set("pageSize", String(page.pageSize));
  }
  return `?${params}`;
}

/** What the signed-in person may do here. The platform checks every call again. */
export function termsAccess(user: User | null, previewing: boolean) {
  const may = (key: string) => !previewing && can(user, key);
  return {
    view: may("terms"),
    export: may("terms-export"),
    review: may("review-ending"),
    favorite: may("favorite"),
  };
}

export const tenure = (days: number | null) =>
  days === null ? "—" : `${days} ${days === 1 ? "day" : "days"}`;
/** `Feb 2027`, or `February 2027` in full. */
export const monthLabel = (month: string, style: "short" | "long" = "short") =>
  new Intl.DateTimeFormat("en-US", { month: style, year: "numeric", timeZone: "UTC" }).format(
    new Date(`${month}-01T00:00:00Z`),
  );
