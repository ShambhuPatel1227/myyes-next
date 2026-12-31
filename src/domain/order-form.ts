import type { SubmittedRequest } from "./client-orders";

/** The "Submit new order" form: its fields, their checks and the body `POST /orders` takes. */

/** "" means the client did not answer, so YES confirms it with them. */
export type Answer = "" | "yes" | "no";
export interface OrderFormFields {
  title: string;
  positions: string;
  department: string;
  supervisor: string;
  description: string;
  pay: string;
  type: string;
  shift: string;
  shiftStart: string;
  shiftEnd: string;
  schedule: string;
  line: string;
  start: string;
  end: string;
  backgroundCheck: Answer;
  drugTest: Answer;
  resume: Answer;
  spanish: Answer;
  instructions: string;
  notes: string;
}
export const emptyOrderForm: OrderFormFields = {
  title: "",
  positions: "",
  department: "",
  supervisor: "",
  description: "",
  pay: "",
  type: "",
  shift: "",
  shiftStart: "",
  shiftEnd: "",
  schedule: "",
  line: "",
  start: "",
  end: "",
  backgroundCheck: "",
  drugTest: "",
  resume: "",
  spanish: "",
  instructions: "",
  notes: "",
};
export const SHIFTS = ["1st", "2nd", "3rd"] as const;
export const MAX_POSITIONS = 5000;
/** The longest text the platform accepts in each field. */
export const TEXT_LIMITS = {
  title: 200,
  description: 4000,
  pay: 100,
  department: 100,
  line: 100,
  supervisor: 100,
  schedule: 200,
  instructions: 2000,
  notes: 2000,
} as const;

/** Today where YES works, as the platform counts it. */
export const businessToday = (now = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Denver" }).format(now);

export type OrderFormErrors = {
  [K in keyof OrderFormFields | "site"]?: string | undefined;
};
export function orderFormErrors(
  f: OrderFormFields,
  siteId: number | null,
  today = businessToday(),
): OrderFormErrors {
  const out: OrderFormErrors = {};
  if (!siteId) out.site = "Choose the site this order is for";
  if (!/[\p{L}\p{N}]/u.test(f.title)) out.title = "Enter a job title";
  const n = Number(f.positions);
  if (!/^\d+$/.test(f.positions.trim()) || n < 1 || n > MAX_POSITIONS)
    out.positions = `Enter a whole number from 1 to ${MAX_POSITIONS}`;
  if (!SHIFTS.some((s) => s === f.shift)) out.shift = "Choose a shift";
  if (!f.start) out.start = "Choose a start date";
  else if (f.start < today) out.start = "The start date can't be in the past";
  if (f.end && f.end < today) out.end = "The end date can't be in the past";
  else if (f.end && f.end < f.start) out.end = "The end date can't be before the start date";
  return out;
}

const yesNo = (a: Answer) => (a === "" ? undefined : a === "yes");
/** Empty fields are left out, because the platform refuses blank dates and choices. */
export function orderBody(f: OrderFormFields, siteId: number) {
  const body = {
    title: f.title,
    shift: f.shift,
    shiftStart: f.shiftStart,
    shiftEnd: f.shiftEnd,
    startDate: f.start,
    endDate: f.end,
    orderType: f.type,
    description: f.description,
    pay: f.pay,
    department: f.department,
    line: f.line,
    supervisor: f.supervisor,
    schedule: f.schedule,
    instructions: f.instructions,
    notes: f.notes,
  };
  const answers = {
    backgroundCheck: yesNo(f.backgroundCheck),
    drugTest: yesNo(f.drugTest),
    resume: yesNo(f.resume),
    spanish: yesNo(f.spanish),
  };
  return {
    siteId,
    positions: Number(f.positions),
    ...Object.fromEntries(
      Object.entries(body)
        .map(([key, value]) => [key, value.trim()] as const)
        .filter(([, value]) => value),
    ),
    ...Object.fromEntries(Object.entries(answers).filter(([, value]) => value !== undefined)),
  };
}

const answered = (value: boolean | null): Answer => (value === null ? "" : value ? "yes" : "no");
/** An earlier order's fields. Its dates have passed, so they are asked for again. */
export const fromRequest = (r: SubmittedRequest): OrderFormFields => ({
  ...emptyOrderForm,
  title: r.title,
  positions: String(r.positions),
  department: r.department,
  supervisor: r.supervisor,
  description: r.description,
  pay: r.pay,
  type: r.orderType ?? "",
  shift: r.shift,
  shiftStart: r.shiftStart ?? "",
  shiftEnd: r.shiftEnd ?? "",
  schedule: r.schedule,
  line: r.line,
  backgroundCheck: answered(r.backgroundCheck),
  drugTest: answered(r.drugTest),
  resume: answered(r.resume),
  spanish: answered(r.spanish),
  instructions: r.instructions,
  notes: r.notes,
});
