import { isWaiting, reachedYes } from "./approvals";
import { jobNo } from "./job-orders";
import { can, type User } from "./myyes";
import type { Ticket, TicketEvent } from "@/api/mock";
import { linkedReplacement, replacementCapacity } from "./order-intake";

/** Client Requests & Questions rules (inventory: tickets.html, ticket_actions.apply_customer_reply). */

/** Each request type's key: the module it belongs to, and the page that stands for it in preview. */
const KIND_KEYS = [
  ["Question", "questions", "questions"],
  ["New order", "orders", "orders"],
  ["Associate request", "associate-request", "headcount"],
  ["Named workers", "worker-request", "ratings"],
] as const;
/** The request types a person may see. A preview only knows the client's pages. */
export const visibleKinds = (user: User, preview = false): string[] =>
  KIND_KEYS.filter(([, key, page]) => can(user, preview ? page : key)).map(([kind]) => kind);
/** The request types a person may send. */
export const sendableKinds = (user: User): string[] =>
  KIND_KEYS.map(([kind]) => kind).filter((kind) => can(user, requestCapability(kind)));
export const CLOSED_STATUSES = ["Closed", "Resolved", "Declined", "Cancelled", "Intake closed"];
export const REQUEST_VIEWS: [string, string][] = [
  ["all", "All"],
  ["reply", "Needs your reply"],
  ["open", "Open"],
  ["closed", "Closed"],
];
export const PAGE_SIZE = 25;

/** Trim, drop one leading "#", and cap at 120 characters. */
export function normalizeQuery(q: string | undefined) {
  return (q ?? "").trim().replace(/^#/, "").slice(0, 120).trim();
}

export interface RequestFilter {
  company: string;
  me: string;
  kinds: string[];
  scope: "mine" | "company";
  view?: string | undefined;
  q?: string | undefined;
  /** They approve big orders, so they also see the ones held back from YES. */
  approver?: boolean;
  /** Sites the person may see; null or missing means all. */
  sites?: string[] | null;
}
/**
 * Tickets the user may see: their own, of enabled kinds; "company" scope (admins) adds every
 * company order. Newest first.
 */
export function visibleRequests(tickets: Ticket[], f: RequestFilter): Ticket[] {
  const q = normalizeQuery(f.q).toLowerCase();
  return tickets
    .filter((t) => (t.client ?? f.company) === f.company && f.kinds.includes(t.kind))
    .filter((t) => !f.sites || !t.location || f.sites.includes(t.location))
    .filter(
      (t) =>
        t.author === f.me ||
        (f.scope === "company" && t.kind === "New order") ||
        (f.approver && Boolean(t.approval)),
    )
    .filter((t) =>
      f.view === "reply"
        ? t.status === "Needs your reply" || (f.approver && isWaiting(t))
        : f.view === "open"
          ? !CLOSED_STATUSES.includes(t.status) && t.status !== "Completed"
          : f.view === "closed"
            ? CLOSED_STATUSES.includes(t.status) || t.status === "Completed"
            : true,
    )
    .filter(
      (t) =>
        !q ||
        t.subject.toLowerCase().includes(q) ||
        t.id.toLowerCase().includes(q) ||
        (t.orderNumber ?? "").toLowerCase().includes(q),
    )
    .sort((a, b) => (b.opened ?? "").localeCompare(a.opened ?? ""));
}

export function canReplyTo(
  t: Ticket,
  ctx: { me: string; preview: boolean; scope: "mine" | "company" },
) {
  // A reply goes to YES, so a held or declined order has no conversation.
  return reachedYes(t) && !ctx.preview && ctx.scope !== "company" && t.author === ctx.me;
}

const resolvedQuestion = (t: Ticket) => t.kind === "Question" && t.status === "Resolved";

export function replyCopy(t: Ticket) {
  return {
    label: resolvedQuestion(t) ? "Follow up on this question" : "Your message",
    help: resolvedQuestion(t)
      ? "Your follow-up will reopen this question."
      : t.status === "Intake closed"
        ? "Replies stay with this order. Fulfillment is tracked separately."
        : "",
  };
}

export function primaryLink(t: Ticket, canReply: boolean) {
  if (!canReply) return "View conversation";
  if (t.status === "Needs your reply") return "Reply to YES";
  if (resolvedQuestion(t)) return "Ask a follow-up";
  if (t.status === "Intake closed") return "Ask about this order";
  return "View conversation and reply";
}

/**
 * Add a client reply. Needs-your-reply and resolved questions move to "YES is reviewing" (a
 * resolved question also gets a reopen event); other statuses stay as they are.
 */
export function applyReply(
  t: Ticket,
  message: string,
  ctx: { by: string; now: string },
): { problem: string } | { problem: null; value: Ticket; reopened: boolean } {
  const text = message.trim();
  if (!text || text.length > 2000) return { problem: "Enter a valid message." };
  const reopened = resolvedQuestion(t);
  const events: TicketEvent[] = [
    ...(t.events ?? []),
    { at: ctx.now, by: ctx.by, staff: false, public: true, type: "Reply", text },
    ...(reopened
      ? [
          {
            at: ctx.now,
            by: ctx.by,
            staff: false,
            public: true,
            type: "Reopened",
            text: "Question reopened by a follow-up.",
          },
        ]
      : []),
  ];
  return {
    problem: null,
    reopened,
    value: {
      ...t,
      status: t.status === "Needs your reply" || reopened ? "YES is reviewing" : t.status,
      version: (t.version ?? 1) + 1,
      events,
    },
  };
}

export type DetailLink = { label: string; to: string; search?: Record<string, string> };

/** "Request replacement staffing" or "View replacement order", when it applies. */
export function replacementLink(
  t: Ticket,
  tickets: Ticket[],
  ctx: { canReply: boolean; canOrder: boolean },
): DetailLink | null {
  if (t.headcount) return null;
  if (!t.id.startsWith("AR-") && !t.id.startsWith("WR-")) return null;
  const linked = linkedReplacement(tickets, t.id);
  if (linked)
    return {
      label: "View replacement order",
      to: "/portal/requests",
      search: { ticket: linked.id },
    };
  if (!ctx.canReply || !ctx.canOrder || replacementCapacity(t) <= 0) return null;
  return {
    label: "Request replacement staffing",
    to: "/portal/orders/new",
    search: { replacement_for: t.id, ...(t.location ? { location: t.location } : {}) },
  };
}

/** Link back to what the request is about. */
export function sourceLink(t: Ticket): DetailLink {
  if (t.context?.invoice)
    return {
      label: `View invoice ${t.context.invoice}`,
      to: "/portal/invoices",
      search: { invoice: t.context.invoice },
    };
  if (t.headcount)
    return { label: "View order tracker →", to: `/portal/orders/${jobNo(t.headcount.order)}` };
  if (t.kind === "Associate request")
    return { label: "View associate and placement", to: "/portal/headcount" };
  if (t.kind === "New order")
    return { label: "View order submission", to: "/portal/orders", search: { intake: t.id } };
  if (t.kind === "Named workers") return { label: "View selected workers", to: "/portal/ratings" };
  return { label: `View ${t.kind.toLowerCase()} source`, to: "/portal/questions" };
}

/** Every field the client sent, for the "Original submission" block. */
export function originalFields(t: Ticket): [string, string][] {
  const rows: [string, string | undefined][] = [
    ["Submitted by", t.author],
    ["Submitted", t.date],
    ["Type", t.kind],
    [t.kind === "New order" ? "Job title" : "Subject", t.subject],
  ];
  const r = t.request;
  if (r)
    rows.push(
      ["Associates needed", String(r.positions)],
      ["Department", r.department],
      ["Brief description", t.message],
      ["Pay", r.pay],
      ["Line", r.line],
      ["Reporting supervisor", r.supervisor],
      ["Shift", r.shift],
      ["Schedule", r.schedule],
      ["Type of order", r.type],
      ["Start date", r.start],
      ["End date", r.end],
      ["Requirements", r.requirements],
      ["Special instructions", r.instructions],
      ["Other notes", r.notes],
      ["Location", t.location],
      ["Replacement for", r.replacementFor],
    );
  else {
    rows.push(["Category", t.category], ["Change type", t.changeType], ["Message", t.message]);
    if (t.workers?.length) rows.push(["Workers", t.workers.map((w) => w.name).join(", ")]);
    for (const a of t.answers ?? []) rows.push(a);
    if (t.location) rows.push(["Location", t.location]);
  }
  return rows.filter((x): x is [string, string] => Boolean(x[1]));
}

export const WORKER_OUTCOME_LABELS: Record<string, string> = {
  requested: "Requested",
  contacted: "Contacted",
  awaiting_response: "Awaiting response",
  available: "Available",
  unavailable: "Unavailable",
  declined: "Declined",
  scheduled: "Scheduled",
  confirmed_assignment: "Assignment confirmed",
};

export function requestCapability(kind: string) {
  switch (kind) {
    case "Question":
      return "reply";
    case "New order":
      return "new-order";
    case "Named workers":
      return "worker-request";
    case "Associate request":
      return "associate-request";
    default:
      return "";
  }
}
