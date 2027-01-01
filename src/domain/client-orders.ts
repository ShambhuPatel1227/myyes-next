import { z } from "zod";
import { can, type User } from "./myyes";
import { orderChanges } from "./order-changes";

/** A client's orders as the platform API returns them (`/orders`), and the rules for showing them. */

const id = z.number().int().positive();
const count = z.number().int().nonnegative();
const text = z.string();
/** A date (`2026-12-23`) or a full timestamp. */
const when = z.string().nullable();

export const ORDER_STATUS = {
  waiting_approval: ["Waiting for approval", "amber"],
  awaiting_job_order: ["Awaiting job order", "amber"],
  open: ["Open", "green"],
  filled: ["Filled", "green"],
  closed: ["Closed", "neutral"],
  declined: ["Declined", "rose"],
  cancelled: ["Cancelled", "neutral"],
} as const;
export type OrderStatus = keyof typeof ORDER_STATUS;

const order = z.object({
  key: z.string().regex(/^(ORD|JO)-\d+$/),
  requestId: id.nullable(),
  jobNumber: id.nullable(),
  title: text,
  site: z.object({ id, name: text }).nullable(),
  status: z.enum(Object.keys(ORDER_STATUS) as [OrderStatus, ...OrderStatus[]]),
  stage: text,
  requested: count,
  filled: count,
  open: count,
  fillRate: z.number(),
  scheduledNextShift: count,
  inPipeline: count,
  daysToNominate: count.nullable(),
  nextShiftOn: text,
  startDate: when,
  openedOn: text,
  daysOpen: count,
  stageNote: text.nullable(),
  /** Who asked: the client, a release, or "Keep this order filled". */
  origin: z.enum(["client", "replacement", "backfill"]).default("client"),
  /** The job order whose people this order replaces. */
  replacementFor: text.nullable().default(null),
});
export type PlatformOrder = z.infer<typeof order>;

export const orderPage = z.object({
  items: z.array(order),
  total: count,
  page: id,
  pageSize: id,
  lastUpdated: when,
});
export const orderSummary = z.object({
  orders: count,
  awaitingJobOrder: count,
  waitingApproval: count.default(0),
  requested: count,
  filled: count,
  open: count,
  scheduledNextShift: count,
  inPipeline: count,
  averageDaysToNominate: z.number().nullable(),
  averageDaysOpen: z.number().nullable(),
  lastUpdated: when,
});

const answer = z.boolean().nullable();
const request = z.object({
  title: text,
  positions: count,
  shift: text,
  shiftStart: when,
  shiftEnd: when,
  startDate: text,
  endDate: when,
  backgroundCheck: answer,
  drugTest: answer,
  resume: answer,
  spanish: answer,
  orderType: text.nullable(),
  description: text,
  pay: text,
  department: text,
  line: text,
  supervisor: text,
  schedule: text,
  instructions: text,
  notes: text,
});
export type SubmittedRequest = z.infer<typeof request>;

export const orderApproval = z
  .object({
    state: z.enum(["waiting", "approved", "declined"]),
    limit: z.number().int().positive().nullable(),
    by: text.nullable(),
    at: when,
    comment: text.nullable(),
  })
  .nullable();
export const approvalRule = z.object({
  on: z.boolean(),
  limit: z.number().int().positive(),
});
export type ApprovalRule = z.infer<typeof approvalRule>;

export const orderDetail = order.extend({
  stages: z.array(
    z.object({
      name: text,
      state: z.enum(["done", "current", "todo"]),
      date: when,
      note: text.nullable(),
    }),
  ),
  request: request.nullable(),
  needsReply: z.boolean(),
  activity: z.array(z.object({ at: text, type: text, message: text, by: text.nullable() })),
  /** Null until the job order exists. */
  changes: orderChanges.nullable().default(null),
  lastUpdated: when,
  version: z.number().int().positive().nullable().default(null),
  approval: orderApproval.default(null),
  canDecide: z.boolean().default(false),
});
export type OrderDetail = z.infer<typeof orderDetail>;

export const orderPipeline = z.object({
  stages: z.array(
    z.object({
      key: text,
      name: text,
      count,
      candidates: z.array(z.object({ name: text, date: when, currentStatus: text })),
    }),
  ),
  currentStatus: z.array(z.object({ key: text, name: text, count })),
  people: z.array(z.object({ name: text, currentStatus: text })),
  lastUpdated: when,
});

export const orderNextShift = z.object({
  date: text,
  shift: text.nullable(),
  startTime: when,
  endTime: when,
  schedule: text.nullable(),
  site: z.object({ name: text, address: text.nullable() }).nullable(),
  siteContact: z.object({ name: text, phone: text.nullable() }).nullable(),
  people: z.array(z.object({ name: text, startDate: text, firstShift: z.boolean() })),
});

export const orderQuestions = z.array(
  z.object({
    id,
    message: text,
    status: text,
    askedAt: text,
    askedBy: text,
    replies: z.array(z.object({ message: text, at: text, by: text })),
  }),
);

/** The table's columns, with the name the API sorts each one by; null cannot be sorted. */
export const ORDER_TABLE = [
  ["Job title", "title"],
  ["Requested", "requested"],
  ["Filled", "filled"],
  ["Open", "open"],
  ["Date opened", "opened"],
  ["Days open", "daysOpen"],
  ["Status", null],
  ["Fill rate", null],
] as const;
/** Older links sorted by these names. */
const OLD_SORTS: Record<string, string> = { positions: "requested", days: "daysOpen" };

/** `daysOpen:desc` from the address, or null when the API would refuse it. */
export function orderSort(value: string | undefined) {
  const [name = "", direction] = (value ?? "").split(":");
  const sort = OLD_SORTS[name] ?? name;
  if (!ORDER_TABLE.some(([, key]) => key === sort)) return null;
  return { sort, direction: direction === "desc" ? ("desc" as const) : ("asc" as const) };
}

export const PAGE_SIZE = 25;
export interface OrderQuery {
  siteId?: number | undefined;
  sort?: string | undefined;
  page?: number | undefined;
}
/** The query string for `/orders` and `/orders/export`. */
export function orderQuery({ siteId, sort, page }: OrderQuery) {
  const params = new URLSearchParams();
  if (siteId) params.set("siteId", String(siteId));
  const by = orderSort(sort);
  if (by) {
    params.set("sort", by.sort);
    params.set("direction", by.direction);
  }
  if (page !== undefined) {
    params.set("page", String(Number.isInteger(page) && page > 0 ? page : 1));
    params.set("pageSize", String(PAGE_SIZE));
  }
  const query = params.toString();
  return query && `?${query}`;
}

const EVENTS: Record<string, string> = {
  submitted: "Order submitted",
  held_for_approval: "Waiting for HR Director approval",
  approved: "Approved and sent to YES",
  claimed: "YES started reviewing the order",
  information_requested: "YES asked for information",
  client_replied: "Your team replied",
  yes_replied: "YES replied",
  job_order_created: "Job order created",
  job_order_corrected: "Job number corrected",
  job_updated: "Job order updated",
  declined: "Order declined",
  cancelled: "Order cancelled",
  associate_started: "Associate started",
  headcount_requested: "Headcount change requested",
  headcount_updated: "Headcount updated",
  headcount_declined: "Headcount change not approved",
  release_requested: "Release requested",
  release_completed: "Release completed",
  replacement_ordered: "Replacement ordered",
  keep_filled_on: "Keep this order filled turned on",
  keep_filled_off: "Keep this order filled turned off",
  backfill_ordered: "Replacement ordered automatically",
  backfill_skipped: "No automatic replacement",
};
export const eventLabel = (type: string) =>
  EVENTS[type] ?? (type.charAt(0).toUpperCase() + type.slice(1)).replaceAll("_", " ");

/**
 * What the signed-in person may do with orders. The platform checks every call again. A staff
 * preview gets nothing, because these routes only answer the client's own users.
 */
export function orderAccess(user: User | null, previewing: boolean) {
  const may = (capability: string) => !previewing && can(user, capability);
  return {
    view: may("orders"),
    create: may("new-order"),
    /** `release` is the screen key of `orders.edit`, which answering YES needs. */
    reply: may("release"),
    export: may("orders-export"),
    questions: may("questions"),
    /** For client users only `questions.create` gives this key. */
    ask: may("reply"),
    approve: may("approve-client-order"),
  };
}
