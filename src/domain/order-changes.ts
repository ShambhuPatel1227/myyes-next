import { z } from "zod";

/** What a client can change on a running order: its headcount, its people, and keeping it filled. */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const when = z.string().nullable();

export const SHIFT_CHOICES = ["1st", "2nd", "3rd"] as const;

/* Release and replace. */

export const RELEASE_REASONS = [
  ["performance", "Performance"],
  ["attendance", "Attendance"],
  ["safety", "Safety Violation"],
  ["no_longer_needed", "No Longer Needed"],
  ["project_complete", "Project Complete"],
  ["other", "Other"],
] as const;
const releasable = z.object({
  placementId: id,
  associateId: id,
  name: text,
  title: text,
  shift: text,
  siteId: id.nullable(),
  siteName: text.nullable(),
  orderKey: text.nullable(),
  /** Null when the job was entered in Avionté without its shift. */
  orderShift: text.nullable(),
  startDate: when,
  hours: z.number(),
  /** The request that already releases them. */
  releasing: text.nullable(),
});
export type Releasable = z.infer<typeof releasable>;
export const releaseOptions = z.object({
  order: z.object({ key: text, title: text, requested: count, filled: count }).nullable(),
  canReplace: z.boolean(),
  people: z.array(releasable),
});
export type ReleaseOptions = z.infer<typeof releaseOptions>;

export interface LeavingPerson {
  lastDay: string;
  reason: string;
  rehire: "" | "yes" | "no";
}
export interface ReleaseForm {
  /** By placement: one person can hold two assignments. */
  leaving: Record<string, LeavingPerson>;
  notes: string;
  replace: boolean;
  replacements: string;
  neededBy: string;
  shift: string;
}
/** Whether the replacement needs its shift asked, because YES does not know the job's. */
export const asksShift = (people: Releasable[]) => people.some((p) => p.orderShift === null);

/** The body to send and what is still wrong, by input. */
export function releaseBody(form: ReleaseForm, options: ReleaseOptions, today: string) {
  const problems: Record<string, string> = {};
  const chosen = options.people.filter((p) => !p.releasing && form.leaving[p.placementId]);
  const count = chosen.length;
  if (count === 0) problems["people"] = "Choose who is leaving";
  if (count > 50) problems["people"] = "Release at most 50 associates at a time";
  if (new Set(chosen.map((p) => p.associateId)).size < count)
    problems["people"] = "Release one assignment of the same associate at a time";
  if (new Set(chosen.map((p) => p.siteId)).size > 1)
    problems["people"] = "Release people from one site at a time";
  const people = chosen.map((p) => {
    const { lastDay, reason, rehire } = form.leaving[p.placementId]!;
    if (!lastDay) problems[`last-${p.placementId}`] = "Enter the last day worked";
    if (!reason) problems[`reason-${p.placementId}`] = "Choose a reason";
    if (!rehire) problems[`rehire-${p.placementId}`] = "Choose yes or no";
    return {
      associateId: p.associateId,
      placementId: p.placementId,
      lastDay,
      reason,
      eligibleForRehire: rehire === "yes",
    };
  });
  const notes = form.notes.trim();
  if (!notes && people.some((p) => p.reason === "other"))
    problems["notes"] = "Tell YES what happened";
  const replace = form.replace && options.canReplace;
  const positions = Number(form.replacements);
  if (replace && count > 0) {
    if (!Number.isInteger(positions) || positions < 1)
      problems["replacements"] = "Enter how many people you need";
    else if (positions > count)
      problems["replacements"] =
        `You are releasing ${count}. To add more people, change the headcount instead.`;
    if (!form.neededBy) problems["neededBy"] = "Choose when you need them";
    else if (form.neededBy < today) problems["neededBy"] = "This date can't be in the past";
    if (new Set(chosen.map((p) => p.orderKey)).size > 1)
      problems["people"] = "Replace people from one job at a time";
    if (asksShift(chosen) && !form.shift) problems["shift"] = "Choose a shift";
  }
  return {
    problems,
    body: {
      people,
      ...(notes ? { notes } : {}),
      ...(replace
        ? {
            replacement: {
              positions,
              neededBy: form.neededBy,
              ...(asksShift(chosen) ? { shift: form.shift } : {}),
            },
          }
        : {}),
    },
  };
}
export type ReleaseBody = ReturnType<typeof releaseBody>["body"];

/* Headcount change. */

export const CHANGE_REASONS = [
  ["more_work", "More work than planned"],
  ["less_work", "Less work than planned"],
  ["schedule_change", "Schedule or shift change"],
  ["other", "Other"],
] as const;
export const MAX_CHANGE = 500;
export interface HeadcountBody {
  positions: number;
  reason: string;
  effectiveDate: string;
  stopPostings: boolean;
  details?: string;
}
export const headcountSent = z.object({ key: text, respondBy: text });
/** Why this number cannot be asked for, or an empty text. */
export function headcountIssue(now: { requested: number; filled: number }, positions: number) {
  if (!Number.isInteger(positions) || positions < 1) return "Enter a number from 1 up.";
  if (positions > MAX_CHANGE) return `Enter at most ${MAX_CHANGE}.`;
  if (positions === now.requested) return `This order already asks for ${now.requested}.`;
  if (positions < now.filled)
    return `${now.filled} associates are already placed. Release associates before going below ${now.filled}.`;
  return "";
}

/* What is already on its way, on the order itself. */

export const orderChanges = z.object({
  canChange: z.boolean(),
  headcount: z.object({ key: text, from: count, to: count, approved: z.boolean() }).nullable(),
  keepFilled: z.object({ isOn: z.boolean(), shift: text.nullable() }),
  replacements: z.array(
    z.object({
      key: text,
      positions: count,
      startDate: text,
      origin: z.enum(["client", "replacement", "backfill"]),
      status: text,
    }),
  ),
});
export type OrderChanges = z.infer<typeof orderChanges>;
