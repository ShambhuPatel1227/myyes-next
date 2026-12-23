import { jobNo } from "./job-orders";
import type { JobSettings } from "@/api/job-settings";
import type { Ticket } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";

/**
 * The Avionté job order staff approve for a new order: filled from the client's request and the
 * client's settings, with fixed rules and calculated bill rates. Pure functions; nothing here writes.
 */
export const draftKeys = [
  "title",
  "skills",
  "openings",
  "start",
  "shift",
  "address",
  "notes",
  "background",
  "drugTest",
  "shiftCode",
  "resume",
  "spanish",
  "office",
  "manager",
  "everify",
  "template",
  "wcCode",
  "jobType",
  "markup",
  "minPay",
  "targetPay",
  "maxPay",
  "jobBranch",
  "salesRep",
  "jobOwner",
] as const;
export type DraftKey = (typeof draftKeys)[number];
export type JobDraft = Record<DraftKey, string>;
export type DraftTag = "From request" | "From client settings" | "Set by staff";

export interface DraftField {
  key: DraftKey;
  label: string;
  kind?: "area" | "date" | "number" | "select";
  options?: string[];
  optional?: boolean;
  prefix?: string;
  suffix?: string;
}
const yesNo = ["Yes", "No"];
export const requestFields: DraftField[] = [
  { key: "title", label: "Position title" },
  { key: "openings", label: "Number of openings", kind: "number" },
  { key: "skills", label: "Skills", kind: "area", optional: true },
  { key: "start", label: "Start date", kind: "date" },
  { key: "shift", label: "Shift" },
  { key: "address", label: "Worksite address" },
  { key: "notes", label: "Internal notes", kind: "area", optional: true },
];
/** Avionté custom job details: always active, with a value set per job. */
export const detailFields: DraftField[] = [
  { key: "background", label: "BG (background check)", kind: "select", options: yesNo },
  { key: "drugTest", label: "DT (drug test)", kind: "select", options: yesNo },
  { key: "shiftCode", label: "Shift", kind: "select", options: ["1st", "2nd", "3rd"] },
  { key: "resume", label: "Resume", kind: "select", options: yesNo },
  { key: "spanish", label: "Spanish", kind: "select", options: yesNo },
];
export const settingFields: DraftField[] = [
  { key: "office", label: "Office / department" },
  { key: "manager", label: "Job manager" },
  { key: "everify", label: "E-Verify", kind: "select", options: yesNo },
  { key: "template", label: "Job order template" },
  { key: "wcCode", label: "Workers' comp code" },
  {
    key: "jobType",
    label: "Job type",
    kind: "select",
    options: ["Temp to Perm", "Short Term", "Seasonal", "Direct Hire"],
  },
  { key: "markup", label: "Markup", kind: "number", suffix: "%" },
  { key: "targetPay", label: "Target pay rate", kind: "number", prefix: "$" },
  { key: "minPay", label: "Min pay rate", kind: "number", prefix: "$" },
  { key: "maxPay", label: "Max pay rate", kind: "number", prefix: "$" },
  { key: "jobBranch", label: "Job branch" },
  { key: "salesRep", label: "Sales rep" },
  { key: "jobOwner", label: "Job owner" },
];
/** Set by YES operating procedure; nobody edits these on a job. */
export const jobRules: [string, string][] = [
  ["Overtime", "Paid and Billed OT"],
  ["Default overtime rule", "US FED"],
  ["Status", "Open"],
  ["End date", "None"],
];

/** Hourly pay named in free text: "$18/hr" is a target, "$18 to $20" a range. */
export function parsePay(text: string): Partial<Record<"min" | "target" | "max", number>> {
  const found = [...text.matchAll(/\d+(?:\.\d+)?/g)]
    .map((m) => Number(m[0]))
    .filter((n) => n >= 7 && n <= 200);
  const [a, b] = found;
  if (a === undefined) return {};
  if (b !== undefined && b > a) return { min: a, target: (a + b) / 2, max: b };
  return { target: a };
}
const rate = (n: number | undefined) => (n === undefined ? "" : n.toFixed(2));
const shiftCode = (text: string) =>
  /\b(1st|first|day|days|am)\b/i.test(text)
    ? "1st"
    : /\b(2nd|second|swing|evening|pm)\b/i.test(text)
      ? "2nd"
      : /\b(3rd|third|night|nights|graveyard)\b/i.test(text)
        ? "3rd"
        : "";

/** The starting draft and where each value came from. */
export function draftFor(
  t: Ticket,
  settings: JobSettings,
  site: { name: string; city: string } | undefined,
): { values: JobDraft; tags: Record<DraftKey, DraftTag> } {
  const r = t.request;
  const asked = [r?.requirements, r?.instructions, r?.notes, t.message].filter(Boolean).join(" ");
  const pay = parsePay(r?.pay ?? "");
  const band = settings.bands[t.subject.trim()];
  const shift = r?.shift ?? t.order?.shift ?? "";
  const tags = Object.fromEntries(
    draftKeys.map((k) => [
      k,
      requestFields.some((f) => f.key === k) ? "From request" : "From client settings",
    ]),
  ) as Record<DraftKey, DraftTag>;
  const detail = (key: DraftKey, pattern: RegExp, fallback: string) => {
    if (!pattern.test(asked)) return fallback;
    tags[key] = "From request";
    return "Yes";
  };
  const values: JobDraft = {
    title: t.subject,
    // A replacement's message says who left, not what the job needs.
    skills: t.request?.source ? `Same as ${jobNo(t.request.source)}` : t.message,
    openings: String(r?.positions ?? t.order?.positions ?? ""),
    start: r?.start ?? "",
    shift,
    address: site ? `${site.name}, ${site.city}` : (t.location ?? ""),
    notes: [r?.requirements, r?.instructions, r?.notes].filter(Boolean).join(" "),
    background: detail("background", /background/i, settings.background),
    drugTest: detail("drugTest", /drug (test|screen)/i, settings.drugTest),
    shiftCode: shiftCode(shift),
    resume: detail("resume", /r[eé]sum[eé]/i, settings.resume),
    spanish: detail("spanish", /spanish|bilingual/i, settings.spanish),
    office: settings.office,
    manager: r?.supervisor || settings.manager,
    everify: settings.everify,
    template: settings.template,
    wcCode: settings.wcCode,
    jobType: r?.type ?? "",
    markup: settings.markup,
    minPay: rate(pay.min ?? band?.min),
    targetPay: rate(pay.target ?? band?.target),
    maxPay: rate(pay.max ?? band?.max),
    jobBranch: settings.jobBranch,
    salesRep: settings.salesRep,
    jobOwner: t.assignee || settings.jobOwner,
  };
  if (shift) tags.shiftCode = "From request";
  if (r?.supervisor) tags.manager = "From request";
  if (r?.type) tags.jobType = "From request";
  if (pay.target !== undefined) tags.targetPay = "From request";
  if (pay.min !== undefined) tags.minPay = tags.maxPay = "From request";
  return { values, tags };
}

const all = [...requestFields, ...detailFields, ...settingFields];
const num = (s: string) => (/^\d+(\.\d+)?$/.test(s.trim()) ? Number(s) : null);
/** What still stops the approval, by field. */
export function draftProblems(d: JobDraft): Partial<Record<DraftKey, string>> {
  const out: Partial<Record<DraftKey, string>> = {};
  for (const f of all) {
    const v = d[f.key].trim();
    if (!v) {
      if (!f.optional) out[f.key] = "Needs a value";
    } else if (f.kind === "number" && num(v) === null) out[f.key] = "Enter a number";
  }
  if (!out.openings && !/^[1-9]\d*$/.test(d.openings.trim())) out.openings = "Enter 1 or more";
  const [min, target, max] = [num(d.minPay), num(d.targetPay), num(d.maxPay)];
  if (min !== null && max !== null && max < min) out.maxPay = "Max pay is below min pay";
  else if (target !== null && ((min !== null && target < min) || (max !== null && target > max)))
    out.targetPay = "Target pay is outside min and max";
  return out;
}

/** Bill rate = pay x (1 + markup). Never typed by hand. */
export function billRates(d: Pick<JobDraft, "minPay" | "targetPay" | "maxPay" | "markup">) {
  const markup = num(d.markup);
  const bill = (pay: string) => {
    const p = num(pay);
    return p === null || markup === null ? null : Math.round(p * (100 + markup)) / 100;
  };
  return { min: bill(d.minPay), target: bill(d.targetPay), max: bill(d.maxPay) };
}

/** The job order Avionté returns once the draft is approved. */
export function toRequisition(d: JobDraft, t: Ticket, id: string, now: string): Requisition {
  return {
    id,
    client: t.client ?? "",
    location: t.location ?? "",
    title: d.title.trim(),
    positions: Number(d.openings),
    filled: 0,
    opened: now,
    start: d.start,
    type: d.jobType,
    shift: d.shift.trim(),
    candidates: [],
    activity: {},
    avgDaysToNominate: null,
    sourceUpdated: now,
    checked: now,
    fills: [],
  };
}
