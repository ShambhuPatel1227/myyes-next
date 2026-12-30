import { z } from "zod";
import { orderDetail } from "./client-orders";

/** Order requests as YES staff work on them (`/staff/orders`), and the rules for showing them. */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
const when = z.string().nullable();
const named = z.object({ id, name: text });

export const REQUEST_STATUS = {
  received: ["Received", "intake"],
  in_review: ["In review", "intake"],
  waiting_on_client: ["Needs client reply", "waiting"],
  client_replied: ["Client replied", "intake"],
  creating: ["Creating in Avionté", "progress"],
  check_avionte: ["Check Avionté", "stopped"],
  entered: ["Entered in Avionté", "entered"],
  declined: ["Declined", "stopped"],
  cancelled: ["Cancelled", "closed"],
} as const;
export type RequestStatus = keyof typeof REQUEST_STATUS;
const requestStatus = z.enum(Object.keys(REQUEST_STATUS) as [RequestStatus, ...RequestStatus[]]);

/** Most urgent first. Only staff see it. */
export const PRIORITIES = ["urgent", "high", "normal", "low"] as const;
export type Priority = (typeof PRIORITIES)[number];
const priority = z.enum(PRIORITIES);

const staffOrder = z.object({
  id,
  key: text,
  jobNumber: id.nullable(),
  title: text,
  positions: count,
  status: requestStatus,
  priority,
  startDate: text,
  submittedAt: text,
  respondBy: text,
  firstResponseAt: when,
  overdue: z.boolean(),
  client: named,
  site: named,
  assignee: named.nullable(),
});
export type StaffOrder = z.infer<typeof staffOrder>;
const page = { total: count, page: id, pageSize: id };
export const staffOrderPage = z.object({ items: z.array(staffOrder), ...page });

export const staffOrderDetail = orderDetail
  .omit({ needsReply: true, activity: true, changes: true, lastUpdated: true })
  .extend({
    id,
    version: id,
    requestStatus,
    priority,
    client: named,
    requester: z.object({ name: text, email: text }),
    assignee: named.nullable(),
    respondBy: text,
    firstResponseAt: when,
    request: orderDetail.shape.request.unwrap(),
    /** What this person may do now. The platform checks each action again. */
    actions: z.array(text),
    events: z.array(
      z.object({
        at: text,
        type: text,
        isPublic: z.boolean(),
        message: text,
        by: text.nullable(),
      }),
    ),
  });
export type StaffOrderDetail = z.infer<typeof staffOrderDetail>;

export const orderOwners = z.array(z.object({ id, name: text, email: text }));

export const staffQuestion = z.object({
  id,
  message: text,
  status: z.enum(["open", "answered"]),
  askedAt: text,
  askedBy: text,
  /** `requestId` is null for a job that was never requested here, so it has no staff page. */
  order: z.object({ key: text, requestId: id.nullable(), title: text, site: text.nullable() }),
  client: named,
  replies: z.array(z.object({ message: text, at: text, by: text })),
});
export type StaffQuestion = z.infer<typeof staffQuestion>;
export const staffQuestionPage = z.object({ items: z.array(staffQuestion), ...page });

export const scopeClientList = z.object({ clients: z.array(named) });

/* The draft job order. */

const ref = z.object({ id, name: text });
const money = z.number().nullable();
export const jobDraft = z.object({
  version: id,
  fields: z.array(
    z.object({
      key: text,
      label: text,
      value: z.union([z.string(), z.number(), ref]).nullable(),
      source: z.enum(["From request", "From client settings", "Set by staff"]),
    }),
  ),
  worksite: z.object({ name: text, address: text }),
  requestedPay: text,
  billRates: z.object({ min: money, target: money, max: money }),
  missing: z.array(z.object({ key: text, label: text, message: text })),
  hash: text,
  readyToApprove: z.boolean(),
});
export type JobDraft = z.infer<typeof jobDraft>;
export type DraftField = JobDraft["fields"][number];

type Kind = "text" | "area" | "date" | "count" | "number" | "select" | "ref";
interface Control {
  kind: Kind;
  options?: readonly string[];
}
const yesNo: Control = { kind: "select", options: ["Yes", "No"] };
const refKind: Control = { kind: "ref" };
const number: Control = { kind: "number" };
const CONTROLS: Record<string, Control> = {
  description: { kind: "area" },
  notes: { kind: "area" },
  positions: { kind: "count" },
  startDate: { kind: "date" },
  backgroundCheck: yesNo,
  drugTest: yesNo,
  resume: yesNo,
  spanish: yesNo,
  shiftDetail: { kind: "select", options: ["1st", "2nd", "3rd"] },
  jobType: { kind: "select", options: ["Temp to Perm", "Short Term", "Seasonal", "Direct Hire"] },
  office: refKind,
  contact: refKind,
  workersCompCode: refKind,
  salesRep: refKind,
  jobOwner: refKind,
  markup: number,
  minPay: number,
  targetPay: number,
  maxPay: number,
};
export const draftControl = (key: string): Control => CONTROLS[key] ?? { kind: "text" };

/** What staff typed. `number` is the Avionté ID, for values Avionté knows by number. */
export interface DraftEntry {
  text: string;
  number?: string;
}
export type DraftEntries = Record<string, DraftEntry>;

export function draftEntry({ value }: Pick<DraftField, "value">): DraftEntry {
  if (value === null) return { text: "" };
  return typeof value === "object"
    ? { text: value.name, number: String(value.id) }
    : { text: String(value) };
}

const decimal = /^\d+(\.\d{1,2})?$/;
const whole = /^[1-9]\d*$/;

/**
 * The fields to save, and what is wrong with the entries. An emptied field is sent as null, which
 * returns it to the value from the request or the client's settings.
 */
export function draftChanges(fields: DraftField[], entries: DraftEntries) {
  const changes: Record<string, unknown> = {};
  const problems: Record<string, string> = {};
  for (const field of fields) {
    const entry = entries[field.key];
    if (!entry) continue;
    const saved = draftEntry(field);
    const value = entry.text.trim();
    const number = entry.number?.trim() ?? "";
    if (value === saved.text.trim() && number === (saved.number ?? "")) continue;
    const { kind } = draftControl(field.key);
    if (!value && !number) changes[field.key] = null;
    else if (kind === "ref") {
      if (value && whole.test(number)) changes[field.key] = { id: Number(number), name: value };
      else problems[field.key] = "Enter a name and its Avionté ID";
    } else if (kind === "count") {
      if (whole.test(value)) changes[field.key] = Number(value);
      else problems[field.key] = "Enter a whole number, 1 or more";
    } else if (kind === "number") {
      if (decimal.test(value)) changes[field.key] = Number(value);
      else problems[field.key] = "Enter a number with up to 2 decimals";
    } else changes[field.key] = value;
  }
  return { changes, problems };
}

/* The list. */

export const STAFF_PAGE_SIZE = 25;
export interface StaffOrderQuery {
  view: "open" | "closed" | "all";
  assignee?: "me" | "nobody" | undefined;
  due?: "overdue" | undefined;
  priority?: Priority | undefined;
  clientId?: number | undefined;
  search?: string | undefined;
  page: number;
}
/** The API's filters from the address. Older links use the same names for `quick` and `who`. */
export function staffOrderFilters(address: {
  quick?: string | undefined;
  who?: string | undefined;
  priority?: string | undefined;
  q?: string | undefined;
  page?: number | undefined;
}): Omit<StaffOrderQuery, "clientId"> {
  const { quick, who, q, page: asked } = address;
  return {
    view: quick === "closed" || quick === "all" ? quick : "open",
    assignee: who === "me" ? "me" : who === "unassigned" ? "nobody" : undefined,
    due: who === "overdue" ? who : undefined,
    priority: PRIORITIES.find((p) => p === address.priority),
    search: q?.trim().slice(0, 100) || undefined,
    page: asked && Number.isInteger(asked) && asked > 0 ? asked : 1,
  };
}
export function staffOrderQuery(query: StaffOrderQuery) {
  const params = new URLSearchParams({ view: query.view });
  if (query.assignee) params.set("assignee", query.assignee);
  if (query.due) params.set("due", query.due);
  if (query.priority) params.set("priority", query.priority);
  if (query.clientId) params.set("clientId", String(query.clientId));
  if (query.search) params.set("search", query.search);
  params.set("page", String(query.page));
  params.set("pageSize", String(STAFF_PAGE_SIZE));
  return `?${params}`;
}

/** `ORD-12` is an order on the platform. For AR, WR and Q numbers see `requestKey`. */
export function orderRequestId(key: string): number | null {
  const found = /^ORD-([1-9]\d{0,9})$/i.exec(key.trim());
  const number = Number(found?.[1]);
  return found && number <= 2_147_483_647 ? number : null;
}

/**
 * Which list an address asks for. `requests` is the sample list. Links that use the sample
 * list's own filters (the dashboard counts, notifications) keep opening the sample list.
 */
export function workspaceQueue(
  address: { queue?: string | undefined } & {
    [K in "kind" | "stage" | "risk" | "view" | "order"]?: string | undefined;
  },
): "orders" | "questions" | "requests" {
  const { queue, kind, stage, risk, view, order } = address;
  if (queue === "orders" || queue === "questions" || queue === "requests") return queue;
  return kind || stage || risk || view || order ? "requests" : "orders";
}

/** The events that are messages, with who wrote them; every other event is history. */
export const MESSAGES: Record<string, { from: "yes" | "client" | "staff"; label: string }> = {
  yes_replied: { from: "yes", label: "Reply to the client" },
  information_requested: { from: "yes", label: "Requested information" },
  client_replied: { from: "client", label: "Client reply" },
  staff_note: { from: "staff", label: "Internal note" },
};
/** Messages read from the oldest down, like a chat; history shows the newest first. */
export function splitEvents<T extends { at: string; type: string }>(events: T[]) {
  const ordered = [...events].sort((a, b) => a.at.localeCompare(b.at));
  return {
    messages: ordered.filter((e) => e.type in MESSAGES),
    history: ordered.filter((e) => !(e.type in MESSAGES)).reverse(),
  };
}

/** The parts of the draft, in the order staff check them. A new field lands in the last part. */
export const DRAFT_PARTS = {
  request: ["title", "positions", "startDate", "description", "notes"],
  details: ["backgroundCheck", "drugTest", "shiftDetail", "resume", "spanish"],
  pay: ["minPay", "targetPay", "maxPay"],
} as const;
export function draftParts(fields: DraftField[]) {
  const pick = (keys: readonly string[]) =>
    keys.flatMap((key) => fields.filter((f) => f.key === key));
  const placed: string[] = Object.values(DRAFT_PARTS).flat();
  return {
    request: pick(DRAFT_PARTS.request),
    details: pick(DRAFT_PARTS.details),
    pay: pick(DRAFT_PARTS.pay),
    yesOnly: fields.filter((f) => !placed.includes(f.key)),
  };
}

/** What staff do next, by status. */
export const NEXT_STEP: Record<RequestStatus, string> = {
  received:
    "Claim or assign this order. If Avionté IDs were missing, fill them and create the job.",
  in_review:
    "The job was not created yet. Fill any missing values, then create it in Avionté. Ask the client if something is missing.",
  waiting_on_client: "YES asked the client for information. You can continue once they answer.",
  client_replied: "The client answered. Read the reply, then complete the job order.",
  creating: "Avionté is creating the job order. This page updates by itself.",
  check_avionte:
    "Avionté did not confirm the job order. Look for it in Avionté: record its number if it is there, or confirm that it was not created.",
  entered: "The job order exists in Avionté. Recruiting progress comes from there.",
  declined: "This request was declined. Nothing more is needed.",
  cancelled: "This request was cancelled. Nothing more is needed.",
};
