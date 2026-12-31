import { z } from "zod";
import { projectedDate, SOON_HOURS } from "./conversions";
import { can, type User } from "./myyes";
import { requestSummary } from "./request-contract";

/** A client's roster as the platform API returns it (`/headcount`), and the rules for showing it. */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const when = z.string().nullable();
const amount = z.number().nullable();
const site = z.object({ id, name: text }).nullable();

/** The optional columns this person sees at this client. */
const columns = z.object({ pay: z.boolean(), timerackId: z.boolean(), vmsId: z.boolean() });
export type RosterColumns = z.infer<typeof columns>;
const freshness = { lastUpdated: when, updateFailed: z.boolean() };

const rosterRow = z.object({
  id,
  placementId: id,
  firstName: text,
  lastName: text,
  position: text,
  department: text,
  shift: text,
  site,
  location: text.nullable(),
  startDate: when,
  hours: z.number(),
  payRate: amount,
  billRate: amount,
  timerackId: text.nullable(),
  vmsId: text.nullable(),
  isFavorite: z.boolean(),
});
export type RosterRow = z.infer<typeof rosterRow>;
export const rosterPage = z.object({
  items: z.array(rosterRow),
  total: count,
  active: count,
  page: id,
  pageSize: id,
  shifts: z.array(z.object({ shift: text, count })),
  columns,
  ...freshness,
});

const note = z.object({ id, body: text, at: text, by: text });
export const associateNotes = z.array(note);
export type AssociateNote = z.infer<typeof note>;
export const associateRating = z.object({
  score: amount,
  raters: count,
  tier: text.nullable(),
  categories: z.array(
    z.object({
      id,
      name: text,
      description: text,
      weight: z.number(),
      average: amount,
      mine: amount,
    }),
  ),
  feedback: z.array(note.extend({ sentiment: z.enum(["positive", "negative", "neutral"]) })),
});
export type AssociateRating = z.infer<typeof associateRating>;
export const favoriteAnswer = z.object({ isFavorite: z.boolean() });

const placement = z.object({
  placementId: id,
  position: text,
  department: text,
  shift: text,
  location: text.nullable(),
  startDate: when,
  endDate: when,
  endReason: text.nullable(),
  isActive: z.boolean(),
  hours: z.number(),
  payRate: amount,
  billRate: amount,
  orderKey: text.nullable(),
});
export type Placement = z.infer<typeof placement>;
export const RELIABILITY = {
  new: ["New", "neutral"],
  low: ["Low", "rose"],
  fair: ["Fair", "amber"],
  good: ["Good", "green"],
  excellent: ["Excellent", "green"],
} as const;
export const associateDetail = z.object({
  id,
  firstName: text,
  lastName: text,
  isActive: z.boolean(),
  timerackId: text.nullable(),
  vmsId: text.nullable(),
  hours: z.number(),
  placements: z.array(placement).min(1),
  weeks: z.array(z.object({ weekStart: text, hours: z.number() })),
  reliability: z
    .object({
      weeksWorked: count,
      level: z.enum(Object.keys(RELIABILITY) as [keyof typeof RELIABILITY]),
    })
    .nullable(),
  notes: associateNotes,
  canAddNote: z.boolean(),
  rating: associateRating.nullable(),
  canRate: z.boolean(),
  isFavorite: z.boolean(),
  requests: z.array(requestSummary),
  columns,
  ...freshness,
});
export type AssociateDetail = z.infer<typeof associateDetail>;

/* The list's address. */

/** The columns, with the name the API sorts each one by. The last two groups are conditional. */
export const ROSTER_SORTS = [
  ["Associate", "name"],
  ["Position / department", "position"],
  ["Shift", "shift"],
  ["Pay / hr", "pay"],
  ["Bill / hr", "bill"],
  ["Start date", "start"],
  ["Hours", "hours"],
  ["Location", "location"],
  ["Bold ID", "boldId"],
  ["TimeRack ID", "timerackId"],
  ["VMS ID", "vmsId"],
] as const;
export type RosterSort = (typeof ROSTER_SORTS)[number][1];
export const isShown = (sort: RosterSort, shown: RosterColumns) =>
  sort === "pay" || sort === "bill"
    ? shown.pay
    : sort === "timerackId" || sort === "vmsId"
      ? shown[sort]
      : true;
/** `hours:desc` from the address. The newest start comes first when nothing else is asked. */
export function rosterSort(value: string | undefined) {
  const [name, direction] = (value ?? "").split(":");
  const sort = ROSTER_SORTS.find(([, key]) => key === name)?.[1];
  if (!sort || !direction) return { sort: "start" as const, direction: "desc" as const };
  return { sort, direction: direction === "desc" ? ("desc" as const) : ("asc" as const) };
}
export const ROSTER_PAGE_SIZES = [25, 50, 100] as const;
export interface RosterQuery {
  search?: string | undefined;
  shift?: string | undefined;
  siteId?: number | undefined;
  favorites?: boolean | undefined;
  sort?: string | undefined;
}
/** The query string for `/headcount` and `/headcount/export`. */
export function rosterQuery(
  { search, shift, siteId, favorites, sort }: RosterQuery,
  page?: { page: number; pageSize: number },
) {
  const params = new URLSearchParams(rosterSort(sort));
  const words = search?.trim().slice(0, 200);
  if (words) params.set("search", words);
  if (shift) params.set("shift", shift);
  if (siteId) params.set("siteId", String(siteId));
  if (favorites) params.set("favorites", "true");
  if (page) {
    params.set("page", String(page.page));
    params.set("pageSize", String(page.pageSize));
  }
  return `?${params}`;
}
/** The associate a link names, or null: links on the sample dashboard use numbers of their own. */
export function associateId(value: string | undefined): number | null {
  const number = /^[1-9]\d{0,15}$/.test(value ?? "") ? Number(value) : NaN;
  return Number.isSafeInteger(number) ? number : null;
}

export const fullName = (p: { firstName: string; lastName: string }) =>
  [p.firstName, p.lastName].filter(Boolean).join(" ") || "Name not recorded";
export const hourly = (rate: number | null) => (rate === null ? "—" : `$${rate.toFixed(2)}`);

/** What the signed-in person may do here. The platform checks every call again. */
export function rosterAccess(user: User | null, previewing: boolean) {
  const may = (key: string) => !previewing && can(user, key);
  return {
    view: may("headcount"),
    export: may("headcount-export"),
    pay: may("headcount-pay"),
    favorite: may("favorite"),
    note: may("edit-headcount"),
    request: may("associate-request"),
  };
}

/* Conversion watchlist. */

const watched = z.object({
  id,
  name: text,
  position: text,
  site,
  startDate: when,
  days: count.nullable(),
  billedHours: z.number(),
  weeklyHours: z.number(),
  pending: text.nullable(),
});
export type WatchedPerson = z.infer<typeof watched>;
export const conversionList = z.object({
  limit: id.nullable(),
  items: z.array(watched),
  ...freshness,
});

export const CONVERSION_VIEWS = ["all", "soon", "reached"] as const;
export type ConversionView = (typeof CONVERSION_VIEWS)[number];
/** Someone with the hours left, their progress and the day they should reach the limit. */
export function conversionRow(person: WatchedPerson, limit: number, today: string) {
  const left = Math.max(0, Math.round((limit - person.billedHours) * 10) / 10);
  return {
    ...person,
    left,
    percent: Math.min(100, Math.round((person.billedHours / limit) * 100)),
    projected: left > 0 ? projectedDate(left, person.weeklyHours, today) : null,
  };
}
export type ConversionRow = ReturnType<typeof conversionRow>;
export const inConversionView = (row: ConversionRow, view: ConversionView) =>
  view === "all" || (view === "reached" ? row.left === 0 : row.left > 0 && row.left <= SOON_HOURS);
