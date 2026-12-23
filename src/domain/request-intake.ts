import { jobNo } from "./job-orders";
import { responseDue } from "./response-time";
import type { Associate, Ticket } from "@/api/mock";
import { dateLabel } from "./myyes";
import { SUBMISSION_KEY } from "./order-intake";

/**
 * "New request" rules for associate changes and named workers (inventory: headcount.html
 * request form, portal_api.api_save_associate_request; ratings.html request modal,
 * rating_db.api_request_workers). Pure functions over the session's data.
 */

export type RequestType = "question" | "order" | "associate" | "workers";
export const REQUEST_TYPES: { id: RequestType; title: string; text: string; kind: string }[] = [
  {
    id: "question",
    title: "Ask a question",
    text: "Billing, headcount, wages or anything else for your YES team.",
    kind: "Question",
  },
  {
    id: "order",
    title: "Request new staff",
    text: "Submit an order for associates you need at a location.",
    kind: "New order",
  },
  {
    id: "associate",
    title: "Request an associate change",
    text: "Schedule, shift, rate, extension, removal or conversion to hire.",
    kind: "Associate request",
  },
  {
    id: "workers",
    title: "Request named workers",
    text: "Ask for specific associates you have worked with before.",
    kind: "Named workers",
  },
];

export interface FieldSpec {
  key: string;
  label: string;
  kind: "date" | "text" | "number" | "radio" | "select" | "checkbox" | "readonly";
  required?: boolean;
  placeholder?: string;
  options?: [string, string][];
  /** Pre-checked value for radio groups. */
  initial?: string;
  /** Read-only value taken from the associate. */
  from?: "shift" | "rate" | "days";
}

const date = (label: string, required = true): FieldSpec => ({
  key: "effective_date",
  label,
  kind: "date",
  required,
});
/** Each request type's extra fields, in the inventory's order and words (sentence case). */
export const ASSOCIATE_REQUEST_FIELDS: Record<string, FieldSpec[]> = {
  "Schedule Change": [
    date("Effective date"),
    {
      key: "new_shift",
      label: "New schedule / shift",
      kind: "text",
      placeholder: "e.g., Day shift, M-F 6am-2pm",
    },
    {
      key: "is_permanent",
      label: "Duration",
      kind: "radio",
      options: [
        ["1", "Permanent"],
        ["0", "Temporary"],
      ],
      initial: "1",
    },
  ],
  "Shift Transfer": [
    date("Effective date"),
    { key: "current_shift", label: "Current shift", kind: "readonly", from: "shift" },
    {
      key: "new_shift",
      label: "Transfer to",
      kind: "text",
      placeholder: "e.g., Graves - Production",
    },
  ],
  "Performance Issue": [
    date("Date of incident"),
    {
      key: "issue_reason",
      label: "Verbal warning given?",
      kind: "radio",
      options: [
        ["verbal_warning_given", "Yes"],
        ["no_warning", "No"],
      ],
    },
  ],
  "Attendance Issue": [
    date("Date(s) of absence"),
    {
      key: "is_ncns",
      label: "Type",
      kind: "radio",
      options: [
        ["1", "No Call / No Show"],
        ["0", "Called Out"],
      ],
      initial: "0",
    },
    {
      key: "occurrence_count",
      label: "Occurrences (if pattern)",
      kind: "number",
      placeholder: "e.g., 3",
    },
  ],
  "Removal Request": [
    date("Last day of work"),
    {
      key: "issue_reason",
      label: "Reason",
      kind: "select",
      options: [
        ["", "Select reason..."],
        ["performance", "Performance"],
        ["attendance", "Attendance"],
        ["safety", "Safety Violation"],
        ["no_longer_needed", "No Longer Needed"],
        ["project_complete", "Project Complete"],
        ["other", "Other"],
      ],
    },
    {
      key: "eligible_for_rehire",
      label: "Eligible for rehire?",
      kind: "radio",
      options: [
        ["1", "Yes"],
        ["0", "No"],
      ],
    },
  ],
  "Rate Adjustment": [
    date("Effective date"),
    { key: "current_rate", label: "Current pay rate", kind: "readonly", from: "rate" },
    {
      key: "requested_rate",
      label: "Requested new rate",
      kind: "text",
      placeholder: "e.g., $32.00/hr",
    },
    {
      key: "rate_reason",
      label: "Reason",
      kind: "select",
      options: [
        ["", "Select reason..."],
        ["performance", "Performance / Merit"],
        ["market", "Market Adjustment"],
        ["role_change", "Role / Position Change"],
        ["tenure", "Tenure Milestone"],
        ["other", "Other"],
      ],
    },
  ],
  Extension: [
    { key: "new_end_date", label: "New end date", kind: "date" },
    { key: "indefinite", label: "Indefinite / No end date", kind: "checkbox" },
  ],
  "Conversion to Hire": [
    date("Target hire date"),
    { key: "days_on_assignment", label: "Days on assignment", kind: "readonly", from: "days" },
    {
      key: "proposed_salary",
      label: "Proposed salary / rate (optional)",
      kind: "text",
      placeholder: "e.g., $55,000/yr or $28/hr",
    },
    {
      key: "new_position",
      label: "Position title (if different from current)",
      kind: "text",
      placeholder: "Leave blank if same role",
    },
  ],
  Other: [],
};
export const ASSOCIATE_REQUEST_TYPES = Object.keys(ASSOCIATE_REQUEST_FIELDS);
export const PRIORITIES: [string, string][] = [
  ["normal", "Normal"],
  ["high", "High"],
  ["urgent", "Urgent"],
];

const DAY = 86400000;
/** Values shown read-only, taken from the associate's record. */
export function associateFacts(a: Associate, now: string) {
  return {
    shift: a.shift,
    rate: `$${a.pay.toFixed(2)}/hr`,
    days: `${Math.max(0, Math.floor((Date.parse(now) - Date.parse(a.start)) / DAY))} days`,
  };
}

export interface AssociateRequestInput {
  associateId: string;
  requestType: string;
  details: string;
  priority: string;
  values: Record<string, string>;
}
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** Field-level problems: associate, type, details, required date, priority. */
export function associateRequestProblems(input: AssociateRequestInput): Record<string, string> {
  const out: Record<string, string> = {};
  if (!input.associateId) out["associate"] = "Choose the associate this request is about.";
  if (!input.requestType.trim()) out["requestType"] = "Select a request type.";
  else if (!ASSOCIATE_REQUEST_FIELDS[input.requestType])
    out["requestType"] = "Select a supported associate request type";
  if (!input.details.trim()) out["details"] = "Describe your request.";
  if (!["low", "normal", "high", "urgent"].includes(input.priority))
    out["priority"] = "Select a valid priority";
  for (const f of ASSOCIATE_REQUEST_FIELDS[input.requestType] ?? []) {
    const v = (input.values[f.key] ?? "").trim();
    if (f.required && !v)
      out[f.key] =
        input.requestType === "Removal Request"
          ? "Enter the last day worked"
          : `Enter the ${f.label.toLowerCase()}`;
    else if (f.kind === "date" && v && !ISO.test(v)) out[f.key] = "Enter a valid date";
  }
  return out;
}

export function nextTicketId(tickets: Ticket[], prefix: string, floor: number) {
  const top = Math.max(
    floor,
    ...tickets
      .filter((t) => t.id.startsWith(`${prefix}-`))
      .map((t) => Number(t.id.slice(prefix.length + 1)) || 0),
  );
  return `${prefix}-${top + 1}`;
}

type Outcome = { problem: string } | { problem: null; value: Ticket; existing: boolean };
interface Ctx {
  tickets: Ticket[];
  company: string;
  author: string;
  key: string;
  now: string;
  date: string;
}
function keyed(ctx: Ctx, payload: string): Outcome | null {
  if (!SUBMISSION_KEY.test(ctx.key))
    return { problem: "Invalid submission identifier. Refresh the form and try again." };
  const earlier = ctx.tickets.find((t) => t.submission?.key === ctx.key);
  if (!earlier) return null;
  return earlier.submission?.payload === payload
    ? { problem: null, value: earlier, existing: true }
    : { problem: "This submission identifier belongs to a different request." };
}
/** The fields every new client request starts with. */
export const requestBase = (
  ctx: Pick<Ctx, "date" | "author" | "company" | "now">,
  id: string,
  kind: string,
) => ({
  id,
  kind,
  status: "Received",
  date: ctx.date,
  author: ctx.author,
  client: ctx.company,
  assignee: "",
  opened: ctx.now,
  due: responseDue(ctx.now),
  version: 1,
  events: [],
});

/** Saves an associate change request; only the chosen type's fields are kept. */
export function submitAssociateRequest(
  input: AssociateRequestInput,
  ctx: Ctx & { associates: Associate[] },
): Outcome {
  const payload = JSON.stringify(input);
  const dup = keyed(ctx, payload);
  if (dup) return dup;
  if (!input.requestType.trim() || !input.details.trim())
    return { problem: "Request type and details required" };
  const problems = associateRequestProblems(input);
  const first = Object.values(problems)[0];
  if (first) return { problem: first };
  const a = ctx.associates.find((x) => x.id === input.associateId);
  if (!a) return { problem: "Choose the associate this request is about." };
  const facts = associateFacts(a, ctx.now);
  const fields = ASSOCIATE_REQUEST_FIELDS[input.requestType] ?? [];
  const indefinite = input.values["indefinite"] === "1";
  const answers: [string, string][] = [["Placement", `${a.position} · ${dateLabel(a.start)}`]];
  for (const f of fields) {
    if (f.key === "new_end_date" && indefinite) continue;
    const raw = f.from ? facts[f.from] : (input.values[f.key] ?? "").trim();
    if (!raw) continue;
    const shown =
      f.kind === "checkbox"
        ? raw === "1"
          ? "Yes"
          : ""
        : f.kind === "date" && ISO.test(raw)
          ? dateLabel(raw)
          : (f.options?.find(([v]) => v === raw)?.[1] ?? raw);
    if (shown) answers.push([f.label, shown]);
  }
  answers.push(["Priority", PRIORITIES.find(([v]) => v === input.priority)?.[1] ?? "Normal"]);
  return {
    problem: null,
    existing: false,
    value: {
      ...requestBase(ctx, nextTicketId(ctx.tickets, "AR", 1060), "Associate request"),
      subject: `${a.name} — ${input.requestType}`,
      message: input.details.trim(),
      priority: input.priority,
      changeType: input.requestType,
      location: a.location,
      workers: [{ name: a.name }],
      ...(input.requestType === "Conversion to Hire" ? { conversion: { associate: a.id } } : {}),
      answers,
      submission: { key: ctx.key, payload },
    },
  };
}

export interface WorkerRequestInput {
  associateIds: string[];
  requestType: "general_request" | "specific_order" | string;
  /** A requisition id, "__other", or "". */
  orderId: string;
  otherName: string;
  start: string;
  shift: string;
  notes: string;
  first: string;
  last: string;
  phone: string;
}
export const WORKER_REQUEST_SAVED = "Request saved.";

export function workerRequestProblems(
  input: WorkerRequestInput,
  ctx: { associates: Associate[]; openOrders: { id: string; title: string }[] },
): Record<string, string> {
  const out: Record<string, string> = {};
  const ids = [...new Set(input.associateIds)];
  if (!ids.length) out["associates"] = "No associates selected";
  else if (ids.some((id) => !ctx.associates.some((a) => a.id === id)))
    out["associates"] = "One of the selected associates is not available in this view.";
  if (!["general_request", "specific_order"].includes(input.requestType))
    out["requestType"] = "Select a general request or a specific job order.";
  if (
    input.requestType === "specific_order" &&
    input.orderId &&
    input.orderId !== "__other" &&
    !ctx.openOrders.some((o) => o.id === input.orderId)
  )
    out["orderId"] = "Select an open job order.";
  return out;
}

/** Saves a named-worker request: one ticket listing every selected associate. */
export function submitWorkerRequest(
  input: WorkerRequestInput,
  ctx: Ctx & {
    associates: Associate[];
    openOrders: { id: string; title: string }[];
    location: string | null;
  },
): Outcome {
  const payload = JSON.stringify(input);
  const dup = keyed(ctx, payload);
  if (dup) return dup;
  const first = Object.values(workerRequestProblems(input, ctx))[0];
  if (first) return { problem: first };
  const people = [...new Set(input.associateIds)].map((id) =>
    ctx.associates.find((a) => a.id === id)!,
  );
  const specific = input.requestType === "specific_order";
  const order = specific ? ctx.openOrders.find((o) => o.id === input.orderId) : undefined;
  const job =
    order?.title ?? (specific && input.orderId === "__other" ? input.otherName.trim() : "");
  const contact = `${input.first.trim()} ${input.last.trim()}`.trim();
  const answers: [string, string][] = (
    [
      ["Request type", specific ? "Specific Job Order" : "General Request"],
      ["Job order", order ? `${order.title} (${jobNo(order.id)})` : job],
      ["Preferred start date", ISO.test(input.start) ? dateLabel(input.start) : input.start],
      ["Shift preference", input.shift.trim()],
      ["Contact", contact],
      ["Contact phone", input.phone.trim()],
    ] as [string, string][]
  ).filter(([, v]) => v);
  const n = people.length;
  return {
    problem: null,
    existing: false,
    value: {
      ...requestBase(ctx, nextTicketId(ctx.tickets, "WR", 1060), "Named workers"),
      subject: job
        ? `Named workers for ${job}`
        : `Request for ${n} named worker${n === 1 ? "" : "s"}`,
      message:
        input.notes.trim() ||
        `Please check availability for ${people.map((p) => p.name).join(", ")}.`,
      priority: "normal",
      workers: people.map((p) => ({ name: p.name })),
      ...(order ? { orderNumber: order.id } : {}),
      ...((ctx.location ?? people[0]?.location)
        ? { location: ctx.location ?? people[0]!.location }
        : {}),
      answers,
      submission: { key: ctx.key, payload },
    },
  };
}
