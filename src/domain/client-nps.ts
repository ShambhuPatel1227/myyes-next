import { z } from "zod";
import type { User } from "./myyes";

/** Survey results as the platform API returns them (`/nps`, `/staff/nps`), and how they are worded. */

const count = z.number().int().nonnegative();
const text = z.string();
const day = z.string().nullable();
const percent = z.number();
const nps = z.number().int().min(-100).max(100).nullable();

const score = z.object({
  /** Null when nobody gave a score, which is not 0. */
  nps,
  answers: count,
  promoters: count,
  passives: count,
  detractors: count,
  promoterPercent: percent,
  passivePercent: percent,
  detractorPercent: percent,
  average: z.number().nullable(),
});
export type NpsScore = z.infer<typeof score>;
const overview = { score, aboutYes: score, aboutClient: score };
const trend = z.array(z.object({ month: text, nps, answers: count }));
export type NpsMonth = z.infer<typeof trend>[number];
const place = score.extend({ id: count, name: text });
export type NpsPlace = z.infer<typeof place>;
const feed = z.object({
  state: z.enum(["active", "delayed", "paused", "historical"]),
  checkedAt: day,
});
export type NpsFeed = z.infer<typeof feed>;

export const npsCard = score.extend({ lastSurveyOn: day, feed });

export const npsSummary = z.object({
  ...overview,
  answers: z.object({ total: count, surveys: count, people: count, unidentified: count }),
  lastSurveyOn: day,
  trend,
  campaigns: z.array(
    z.object({
      ...overview,
      name: text,
      answers: count,
      surveys: count,
      averageRating: z.number().nullable(),
      firstSentOn: day,
      lastSentOn: day,
    }),
  ),
  locations: z.array(place),
  /** Null for a person or view that may not know about them. */
  unconfirmedAnswers: count.nullable(),
  feed,
});
export type NpsSummary = z.infer<typeof npsSummary>;

const entry = {
  id: count,
  campaign: text,
  question: text,
  answer: text,
  about: text.nullable(),
  sentOn: day,
  office: text,
  site: text.nullable(),
};
const paged = <T extends z.ZodType>(item: T) =>
  z.object({ total: count, page: count, pageSize: count, items: z.array(item) });
export const npsComments = paged(z.object(entry));
export type NpsComment = z.infer<typeof npsComments>["items"][number];

export const GROUPS = {
  promoter: ["Promoter", "green"],
  passive: ["Passive", "neutral"],
  detractor: ["Detractor", "rose"],
} as const;
export type NpsGroup = keyof typeof GROUPS;
export const ANSWER_TYPES = {
  nps: "NPS score",
  rating: "Rating",
  choice: "Choice",
  comment: "Comment",
  text: "Short text",
} as const;
export type AnswerType = keyof typeof ANSWER_TYPES;
export const npsResponses = paged(
  z.object({
    ...entry,
    type: z.enum(["nps", "rating", "choice", "comment", "text"]),
    score: z.number().nullable(),
    group: z.enum(["promoter", "passive", "detractor"]).nullable(),
    completedOn: day,
  }),
);
export type NpsResponse = z.infer<typeof npsResponses>["items"][number];

const staffClient = z.object({
  id: count,
  name: text,
  feed: z.object({
    state: z.enum(["active", "delayed", "paused", "historical", "unavailable"]),
    checkedAt: day,
  }),
  /** Null when the client's stored answers failed their check. It is then in no total. */
  results: z
    .object({
      ...overview,
      allAnswers: count,
      lastSurveyOn: day,
      unconfirmedAnswers: count,
      locations: z.array(place),
    })
    .nullable(),
});
export type StaffNpsClient = z.infer<typeof staffClient>;
export const staffNps = z.object({
  ...overview,
  trend,
  campaigns: z.array(score.extend({ name: text })),
  coverage: z.object({
    clients: count,
    withScores: count,
    withAnswers: count,
    unavailable: count,
  }),
  clients: z.array(staffClient),
  syncOnHold: z.boolean(),
});
export type StaffNps = z.infer<typeof staffNps>;

export interface NpsQuery {
  siteId?: number | undefined;
  campaign?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
}
export interface NpsListQuery extends NpsQuery {
  sort?: "newest" | "oldest" | undefined;
  page?: number | undefined;
  type?: AnswerType | undefined;
  group?: NpsGroup | undefined;
}
export function npsQuery(query: NpsListQuery) {
  const sent = Object.entries(query).filter(([, v]) => v !== undefined && v !== "");
  return sent.length ? `?${new URLSearchParams(sent.map(([k, v]) => [k, String(v)]))}` : "";
}

const isDay = (value?: string) => (/^\d{4}-\d{2}-\d{2}$/.test(value ?? "") ? value : undefined);
const oneOf = <T extends string>(options: Record<T, unknown>, value?: string) =>
  value && Object.hasOwn(options, value) ? (value as T) : undefined;
/** The address holds the filters, and anyone can type an address. */
export const npsFilters = (search: {
  campaign?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  sort?: string | undefined;
  page?: number | undefined;
  type?: string | undefined;
  status?: string | undefined;
  view?: string | undefined;
}) => ({
  campaign: search.campaign || undefined,
  from: isDay(search.from),
  to: isDay(search.to),
  sort: search.sort === "oldest" ? ("oldest" as const) : ("newest" as const),
  page: Number.isInteger(search.page) && search.page! > 0 ? search.page! : 1,
  type: oneOf<AnswerType>(ANSWER_TYPES, search.type),
  group: oneOf<NpsGroup>(GROUPS, search.status),
  view: search.view === "responses" ? ("responses" as const) : ("comments" as const),
});

export const npsText = (value: number | null) =>
  value === null ? "N/A" : value > 0 ? `+${value}` : String(value).replace("-", "−");
/** The old portal's bands: 50 and up, 30 and up, 0 and up, below 0. */
export const npsTone = (value: number | null) =>
  value === null
    ? "neutral"
    : value >= 50
      ? "green"
      : value >= 30
        ? "blue"
        : value >= 0
          ? "amber"
          : "rose";
export const aboutText = (about: string | null) =>
  about === "YES" ? "About YES" : about === "CLIENT" ? "About your company" : about;
export const monthYear = (month: string) =>
  new Date(`${month}-01T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });

export const FEED: Record<StaffNpsClient["feed"]["state"], readonly [string, string]> = {
  active: ["Current", "green"],
  delayed: ["Delayed", "amber"],
  paused: ["Paused", "amber"],
  historical: ["Stored answers", "neutral"],
  unavailable: ["Check needed", "rose"],
};
/** What the reader should know about how complete the answers are. Null when they are current. */
export const feedNotice = ({ state }: NpsFeed) =>
  state === "active"
    ? null
    : state === "delayed"
      ? "The latest survey update did not arrive on time. These are the last complete results."
      : "New survey updates are paused. These results include stored answers only.";

/** What a person may see: a result from before an access change is never shown after it. */
export const npsScope = (user: User) => [
  [...(user.permissions ?? user.capabilities ?? [])].sort().join(),
  (user.sites ?? []).join("|"),
];

export const STAFF_FILTERS = {
  "": "All clients",
  scores: "With scores",
  "no-scores": "Answers without scores",
  none: "No answers",
  check: "Check needed",
} as const;
export type StaffFilter = keyof typeof STAFF_FILTERS;
export const STAFF_SORTS = ["name", "nps", "answers", "last"] as const;
export type StaffSort = (typeof STAFF_SORTS)[number];

export function staffRows(
  clients: StaffNpsClient[],
  { q, filter, sort, up }: { q: string; filter: StaffFilter; sort: StaffSort; up: boolean },
) {
  const words = q.trim().toLowerCase();
  const fits = ({ results }: StaffNpsClient) =>
    filter === "" ||
    (filter === "check"
      ? !results
      : !!results &&
        (filter === "scores"
          ? results.score.answers > 0
          : filter === "none"
            ? results.allAnswers === 0
            : results.allAnswers > 0 && results.score.answers === 0));
  const value = ({ name, results }: StaffNpsClient) =>
    sort === "name"
      ? name.toLowerCase()
      : sort === "nps"
        ? (results?.score.nps ?? null)
        : sort === "answers"
          ? (results?.score.answers ?? null)
          : (results?.lastSurveyOn ?? null);
  return clients
    .filter((c) => c.name.toLowerCase().includes(words) && fits(c))
    .sort((a, b) => {
      const [x, y] = [value(a), value(b)];
      // Clients without a value stay last in both directions.
      if (x === null || y === null) return Number(x === null) - Number(y === null);
      const order = x < y ? -1 : x > y ? 1 : 0;
      return (up ? order : -order) || a.name.localeCompare(b.name);
    });
}
