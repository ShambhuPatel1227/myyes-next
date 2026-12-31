import { z } from "zod";
import { associateRating } from "./client-headcount";
import { can, type User } from "./myyes";

/** Talent Ratings as the platform API returns them (`/ratings`), and the rules for showing them. */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const when = z.string().nullable();
const page = { total: count, page: id, pageSize: id };
const columns = z.object({ timerackId: z.boolean() });

export const TIERS: Record<string, string> = {
  a_list: "A-List",
  solid: "Solid",
  needs_work: "Needs Work",
  provisional: "Provisional",
};
export const tierLabel = (tier: string) => TIERS[tier] ?? tier;
export const SENTIMENT = {
  positive: ["Positive", "green"],
  neutral: ["Neutral", "neutral"],
  negative: ["Negative", "rose"],
} as const;

const talent = z.object({
  id,
  name: text,
  timerackId: when,
  position: text,
  location: when,
  score: z.number().nullable(),
  tier: when,
  raters: count,
  isFavorite: z.boolean(),
  eligibleForRehire: z.boolean().nullable(),
});
export type Talent = z.infer<typeof talent>;
const member = talent.extend({ shift: text, startDate: when });
export type TeamMember = z.infer<typeof member>;
const favorite = member.extend({
  isActive: z.boolean(),
  endDate: when,
  note: text,
  addedAt: text,
});
export type Favorite = z.infer<typeof favorite>;
const pastTalent = talent.extend({
  lastEndDate: text,
  hours: z.number(),
  onAssignment: z.boolean(),
  assignments: z.array(
    z.object({
      position: text,
      startDate: when,
      endDate: text,
      hours: z.number(),
      endReason: text,
    }),
  ),
});
export type PastTalent = z.infer<typeof pastTalent>;

export const ratingsSummary = z.object({
  rated: count,
  average: z.number().nullable(),
  favorites: count,
  active: count,
  activeRated: count,
});
export type RatingsSummary = z.infer<typeof ratingsSummary>;
export const teamPage = z.object({
  items: z.array(member),
  ...page,
  shifts: z.array(text),
  columns,
  lastUpdated: when,
  updateFailed: z.boolean(),
});
export const favoriteList = z.object({ items: z.array(favorite), columns });
export const pastPage = z.object({
  items: z.array(pastTalent),
  ...page,
  pool: z.object({ people: count, available: count, hours: z.number() }),
  columns,
});
export const talentRating = z.object({ rating: associateRating, canRate: z.boolean() });
export const favoriteNote = z.object({ note: text });

/* The page's address. */

export const RATING_TABS = [
  ["team", "Rate My Team"],
  ["favorites", "My Favorites"],
  ["past", "Past Talent Pool"],
] as const;
export type RatingTab = (typeof RATING_TABS)[number][0];
export const ratingTab = (value: string | undefined): RatingTab =>
  RATING_TABS.find(([tab]) => tab === value)?.[0] ?? "team";

export const TEAM_STATUS = [
  ["rated", "Rated"],
  ["unrated", "Not rated"],
  ["favorites", "Favorites only"],
] as const;
export const TEAM_SORTS = [
  ["Associate", "name"],
  ["Bold ID", "boldId"],
  ["TimeRack ID", "timerackId"],
  ["Position", "position"],
  ["Shift", "shift"],
  ["Location", "location"],
  ["Start date", "start"],
  ["Rating", "score"],
] as const;
export type TeamSort = (typeof TEAM_SORTS)[number][1];
/** `score:desc` from the address. The newest start comes first when nothing else is asked. */
export function teamSort(value: string | undefined) {
  const [name, direction] = (value ?? "").split(":");
  const sort = TEAM_SORTS.find(([, key]) => key === name)?.[1];
  if (!sort || (direction !== "asc" && direction !== "desc"))
    return { sort: "start" as const, direction: "desc" as const };
  return { sort, direction } as const;
}

export interface TeamQuery {
  search?: string | undefined;
  shift?: string | undefined;
  status?: string | undefined;
  siteId?: number | undefined;
  sort?: string | undefined;
}
type Page = { page: number; pageSize: number };
const words = (search: string | undefined) => search?.trim().slice(0, 200);
function toQuery(values: Record<string, string | number | undefined>) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) if (value) params.set(key, String(value));
  return params.size ? `?${params}` : "";
}
/** The query string for `/ratings/team` and its export. */
export const teamQuery = ({ search, shift, status, siteId, sort }: TeamQuery, page?: Page) =>
  toQuery({
    ...teamSort(sort),
    search: words(search),
    shift,
    status: TEAM_STATUS.find(([key]) => key === status)?.[0],
    siteId,
    ...page,
  });
export interface PastQuery {
  search?: string | undefined;
  siteId?: number | undefined;
  months: 12 | 24;
}
export const pastQuery = ({ search, siteId, months }: PastQuery, page: Page) =>
  toQuery({ months, search: words(search), siteId, ...page });

/** The most people one request may name. */
export const MOST_PEOPLE = 50;
/** `?people=12,34`: the associates a request form opens with. Anything else in it is left out. */
export const chosenPeople = (value: string | undefined): number[] =>
  [...new Set((value ?? "").split(",").filter((part) => /^[1-9]\d{0,14}$/.test(part)))]
    .slice(0, MOST_PEOPLE)
    .map(Number);

/** The old portal's reminder: from one in five people unrated, and stronger from four in five. */
export function unratedReminder({ active, activeRated }: RatingsSummary) {
  const unrated = active - activeRated;
  if (!active || unrated / active < 0.2) return null;
  return { unrated, tone: unrated / active >= 0.8 ? ("amber" as const) : ("green" as const) };
}

/** What the signed-in person may do here. The platform checks every call again. */
export function ratingsAccess(user: User | null, previewing: boolean) {
  const may = (key: string) => !previewing && can(user, key);
  return {
    view: may("ratings"),
    rate: may("rate"),
    favorite: may("favorite"),
    export: may("ratings-export"),
    request: may("worker-request"),
  };
}
export type RatingsAccess = ReturnType<typeof ratingsAccess>;
