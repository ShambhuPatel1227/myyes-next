import type { Ticket } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import { firstResponse } from "./admin";
import { reachedYes } from "./approvals";
import { dueState } from "./response-time";

export const stages = [
  "Received",
  "In review",
  "Needs client reply",
  "Entered in Avionté",
  "Sourcing",
  "Filling",
  "Filled",
  "Closed",
] as const;
export const exits = ["Declined", "Cancelled"] as const;
export type Stage = (typeof stages)[number] | (typeof exits)[number];
export const allStages: Stage[] = [...stages, ...exits];
/** What the client sees for each intake stage. */
export const clientStatus = {
  Received: "Received",
  "In review": "YES is reviewing",
  "Needs client reply": "Needs your reply",
  "Entered in Avionté": "Intake closed",
} as const;

/** What the request asks for. Every type lives in the one Order workspace. */
export const requestTypes = [
  "New order",
  "Headcount change",
  "Removal",
  "Conversion",
  "Associate change",
  "Named workers",
  "Question",
] as const;
export type RequestType = (typeof requestTypes)[number];
export function requestType(t: Pick<Ticket, "kind" | "changeType">): RequestType {
  if (t.kind === "New order" || t.kind === "Named workers" || t.kind === "Question") return t.kind;
  switch (t.changeType) {
    case "Headcount Change":
      return "Headcount change";
    case "Removal Request":
      return "Removal";
    case "Conversion to Hire":
      return "Conversion";
    default:
      return "Associate change";
  }
}

interface ReqLike {
  positions: number;
  filled: number;
  closed?: string;
  candidates: unknown[];
  direct?: boolean;
}
/**
 * One stage per order. Intake stages come from the ticket status; once a requisition is linked,
 * the stage comes from its fill data. Filled and Closed are never set by hand.
 */
export function orderStage(status: string | null, req: ReqLike | null): Stage {
  if (status === "Declined" || status === "Cancelled" || status === "Closed") return status;
  if (req) {
    if (req.closed) return "Closed";
    if (req.positions > 0 && req.filled >= req.positions) return "Filled";
    if (req.filled > 0) return "Filling";
    if (req.candidates.length > 0 || req.direct) return "Sourcing";
    return "Entered in Avionté";
  }
  if (status === "Needs your reply") return "Needs client reply";
  if (status === "Received") return "Received";
  if (status === "Intake closed") return "Entered in Avionté";
  return "In review";
}
export const isActive = (s: Stage) => !["Filled", "Closed", "Declined", "Cancelled"].includes(s);
const intake = (s: Stage) => stages.indexOf(s as (typeof stages)[number]) <= 2 && !isExit(s);
export const isExit = (s: Stage) => s === "Declined" || s === "Cancelled";

export const riskLabels = [
  "First response overdue",
  "Waiting on client 3+ days",
  "Open 14+ days",
  "Open 30+ days",
  "Open 60+ days",
  "Start within 3 days, positions unfilled",
  "No candidates in pipeline",
  "Delivery failed",
] as const;
export type Risk = (typeof riskLabels)[number];
const DAY = 86400000;
const asDate = (s: string) => new Date(s.length <= 10 ? `${s}T19:00:00Z` : s).getTime();
export const daysBetween = (from: string, to: string) =>
  Math.floor((asDate(to) - asDate(from)) / DAY);

export interface OrderView {
  /** ORD-{n} for portal orders, REQ-{number} for orders raised with a branch directly. */
  id: string;
  request: RequestType;
  ticket?: Ticket;
  req?: Requisition;
  stage: Stage;
  risks: Risk[];
  title: string;
  client: string;
  location: string;
  branch: string;
  positions: number;
  filled: number;
  type: string;
  priority: string;
  assignee: string;
  requester: string;
  submitted: string;
  start: string;
  daysOpen: number;
  due?: string;
  entered?: string;
  source: "Portal request" | "Avionté (no portal request)";
}
export function orderRisks(
  o: Pick<OrderView, "stage" | "ticket" | "req" | "submitted" | "start" | "positions" | "filled">,
  now: string,
): Risk[] {
  const risks: Risk[] = [];
  const t = o.ticket;
  if (t && intake(o.stage) && firstResponse(t, now) === "Overdue")
    risks.push("First response overdue");
  if (o.stage === "Needs client reply" && t?.waitingSince && daysBetween(t.waitingSince, now) >= 3)
    risks.push("Waiting on client 3+ days");
  if (isActive(o.stage)) {
    const open = daysBetween(o.submitted, now);
    if (open >= 60) risks.push("Open 60+ days");
    else if (open >= 30) risks.push("Open 30+ days");
    else if (open >= 14) risks.push("Open 14+ days");
    const untilStart = o.start ? Math.ceil((asDate(o.start) - asDate(now)) / DAY) : null;
    if (untilStart !== null && untilStart >= 0 && untilStart <= 3 && o.filled < o.positions)
      risks.push("Start within 3 days, positions unfilled");
    // Recruiters get two days to source before an empty pipeline counts as a risk.
    const entered = o.req ? daysBetween(o.req.opened, now) : 0;
    if (o.req && entered >= 2 && o.req.candidates.length === 0 && o.filled === 0)
      risks.push("No candidates in pipeline");
  }
  if (!isExit(o.stage) && (t?.deliveries ?? []).some((d) => d.status === "Failed"))
    risks.push("Delivery failed");
  return risks;
}

/** Join portal orders with their requisitions, and add requisitions that never had a portal request. */
export function buildOrders(
  tickets: Ticket[],
  reqs: Requisition[],
  branchOf: (client: string) => string,
  now: string,
): OrderView[] {
  const byId = new Map(reqs.map((r) => [r.id, r]));
  const linked = new Set<string>();
  const finish = (o: Omit<OrderView, "risks">): OrderView => ({ ...o, risks: orderRisks(o, now) });
  const portal = tickets
    .filter((t) => t.kind === "New order" && reachedYes(t))
    .map((t) => {
      const r = t.orderNumber ? byId.get(t.orderNumber) : undefined;
      if (r) linked.add(r.id);
      const submitted = t.opened ?? now;
      const positions = r?.positions ?? t.request?.positions ?? t.order?.positions ?? 0;
      return finish({
        id: t.id,
        request: "New order",
        ticket: t,
        ...(r ? { req: r } : {}),
        stage: orderStage(t.status, r ?? null),
        title: t.subject,
        client: t.client ?? "",
        location: t.location ?? r?.location ?? "Location not specified",
        branch: branchOf(t.client ?? ""),
        positions,
        filled: r?.filled ?? 0,
        type: t.request?.type ?? r?.type ?? "Not specified",
        priority: t.priority ?? "normal",
        assignee: t.assignee ?? "",
        requester: t.author,
        submitted,
        start: t.request?.start ?? r?.start ?? "",
        daysOpen: daysBetween(
          submitted,
          (t.status === "Declined" || t.status === "Cancelled") && t.closed
            ? t.closed
            : (r?.closed ?? now),
        ),
        ...(t.due ? { due: t.due } : {}),
        ...(t.orderNumber && t.closed ? { entered: t.closed } : {}),
        source: "Portal request",
      });
    });
  const direct = reqs
    .filter((r) => r.direct && !linked.has(r.id))
    .map((r) =>
      finish({
        id: `REQ-${r.id}`,
        request: "New order",
        req: r,
        stage: orderStage(null, r),
        title: r.title,
        client: r.client,
        location: r.location,
        branch: branchOf(r.client),
        positions: r.positions,
        filled: r.filled,
        type: r.type,
        priority: "normal",
        assignee: "",
        requester: "Branch (direct)",
        submitted: r.opened,
        start: r.start,
        daysOpen: daysBetween(r.opened, r.closed ?? now),
        source: "Avionté (no portal request)",
      }),
    );
  return [...portal, ...direct];
}

/** Associate requests, named-worker requests and questions, in the same shape as orders. */
export function buildRequests(
  tickets: Ticket[],
  branchOf: (client: string) => string,
  now: string,
): OrderView[] {
  return tickets
    .filter((t) => t.kind !== "New order")
    .map((t) => {
      const submitted = t.opened ?? now;
      const o: Omit<OrderView, "risks"> = {
        id: t.id,
        request: requestType(t),
        ticket: t,
        stage: orderStage(t.status, null),
        title: t.subject,
        client: t.client ?? "",
        location: t.location ?? "All locations",
        branch: branchOf(t.client ?? ""),
        positions: 0,
        filled: 0,
        type: requestType(t),
        priority: t.priority ?? "normal",
        assignee: t.assignee ?? "",
        requester: t.author,
        submitted,
        start: "",
        daysOpen: daysBetween(submitted, t.closed ?? now),
        ...(t.due ? { due: t.due } : {}),
        source: "Portal request",
      };
      return { ...o, risks: orderRisks(o, now) };
    });
}

/** Staff see their assigned clients, and only their permitted locations when an assignment names any. */
export function inScope(
  o: Pick<OrderView, "client" | "location">,
  clients: string[] | "all",
  locations: Record<string, string[] | undefined> = {},
) {
  if (clients !== "all" && !clients.includes(o.client)) return false;
  const allowed = locations[o.client];
  return !allowed?.length || allowed.includes(o.location) || o.location === "All locations";
}

export const groups = [
  "Needs action now",
  "Waiting on client",
  "In progress",
  "Recently closed",
] as const;
export function inboxGroup(o: Pick<OrderView, "stage" | "risks">): (typeof groups)[number] {
  if (o.stage === "Closed" || isExit(o.stage)) return "Recently closed";
  if (
    o.stage === "Received" ||
    o.risks.includes("First response overdue") ||
    o.risks.includes("Delivery failed")
  )
    return "Needs action now";
  if (o.stage === "Needs client reply") return "Waiting on client";
  return "In progress";
}

/** Board moves a person may make by dragging. Later stages are set by actions or Avionté data. */
export function dragTarget(from: Stage): Stage | null {
  return from === "Received" ? "In review" : from === "In review" ? "Needs client reply" : null;
}
export const canMove = (from: Stage, to: Stage) => dragTarget(from) === to;

export function orderActions(
  o: Pick<OrderView, "stage" | "ticket" | "assignee"> & { request?: RequestType },
) {
  const isOrder = (o.request ?? "New order") === "New order";
  const pre = Boolean(o.ticket) && intake(o.stage);
  const exit = isExit(o.stage);
  const open = Boolean(o.ticket) && !exit && o.stage !== "Closed";
  return {
    claim: pre && o.stage === "Received" && !o.assignee,
    requestInfo: pre && o.stage !== "Needs client reply",
    remind: o.stage === "Needs client reply",
    record: isOrder && pre && o.stage !== "Received",
    correctNumber: isOrder && open && !pre,
    /** Orders close through Avionté; every other request is completed by hand. */
    complete: !isOrder && pre && o.stage !== "Received",
    decline: pre,
    cancel: pre,
    reopen: Boolean(o.ticket) && (exit || (!isOrder && o.stage === "Closed")),
    correctField: open,
    assign: open,
    priority: open,
    reply: open,
    note: Boolean(o.ticket),
  };
}
export function primaryAction(stage: Stage, request: RequestType = "New order") {
  if (request !== "New order" && stage === "In review") return "Mark completed";
  switch (stage) {
    case "Received":
      return "Claim";
    case "In review":
      return "Complete job order";
    case "Needs client reply":
      return "Send reminder";
    case "Sourcing":
    case "Filling":
    case "Filled":
      return "View pipeline";
    default:
      return null;
  }
}
export function nextStep(stage: Stage, request: RequestType = "New order") {
  if (request !== "New order")
    switch (stage) {
      case "Received":
        return "Claim this request to start. The client is told YES is reviewing it.";
      case "In review":
        if (request === "Headcount change")
          return "Check the new number, then approve it. Avionté is updated and the client is told.";
        return request === "Question"
          ? "Answer the client, then mark the question completed."
          : "Work through the steps for this request, then mark it completed.";
      case "Needs client reply":
        return "Waiting on the client. Send a reminder if it is urgent.";
      case "Closed":
        return request === "Headcount change"
          ? "The job order has the new number. The client can ask for another change from the order page."
          : "This request is completed. Reopen it if something is left to do.";
      default:
        return "This request was stopped. Reopen it if the client still needs it.";
    }
  switch (stage) {
    case "Received":
      return "Claim this order to start the review. The client is told YES is reviewing it.";
    case "In review":
      return "Check the pre-filled job order, add what is missing, then approve it. Avionté returns the job number.";
    case "Needs client reply":
      return "Waiting on the client. Send a reminder if the start date is close.";
    case "Entered in Avionté":
      return "Intake is closed. Recruiters are sourcing; candidates appear here once Avionté has them.";
    case "Sourcing":
      return "Candidates are in the pipeline. Watch the start date and nominate early.";
    case "Filling":
      return "Some positions are filled. Keep the remaining positions moving.";
    case "Filled":
      return "Every position is filled. The order closes when the requisition closes in Avionté.";
    case "Closed":
      return "The requisition is closed in Avionté. Nothing more to do.";
    default:
      return "This order was stopped. Reopen it if the client still needs the positions.";
  }
}

/** The number must belong to an open requisition of the same client that no other order uses. */
export function matchRequisition(
  number: string,
  client: string,
  reqs: Requisition[],
  linked: string[],
): { ok: true; req: Requisition } | { ok: false; error: string } {
  const clean = number.trim().replace(/^JO-/i, "");
  if (!/^\d{4,}$/.test(clean))
    return { ok: false, error: "Enter the Avionté job order number, for example JO-48190." };
  const req = reqs.find((r) => r.id === clean && r.client === client);
  if (!req) return { ok: false, error: `No job order JO-${clean} was found for ${client}.` };
  if (req.closed) return { ok: false, error: `Job order JO-${clean} is closed in Avionté.` };
  if (linked.includes(clean))
    return { ok: false, error: `Job order JO-${clean} is already linked to another order.` };
  return { ok: true, req };
}

export function summary(orders: OrderView[], weekStart: string) {
  const fulfilled = orders.filter((o) => o.req && !isExit(o.stage));
  const requested = fulfilled.reduce((a, o) => a + o.positions, 0);
  const filled = fulfilled.reduce((a, o) => a + o.filled, 0);
  return {
    awaiting: orders.filter((o) => o.stage === "Received" && !o.assignee).length,
    needsReply: orders.filter((o) => o.stage === "Needs client reply").length,
    enteredThisWeek: orders.filter((o) => o.entered && o.entered >= weekStart).length,
    openPositions: orders
      .filter((o) => o.stage !== "Closed" && !isExit(o.stage))
      .reduce((a, o) => a + Math.max(0, o.positions - o.filled), 0),
    fillRate: requested > 0 ? Math.round((filled / requested) * 100) : null,
    atRisk: orders.filter((o) => o.risks.length > 0).length,
  };
}

export interface OrderFilters {
  q?: string | undefined;
  client?: string | undefined;
  location?: string | undefined;
  branch?: string | undefined;
  stage?: string | undefined;
  priority?: string | undefined;
  assignee?: string | undefined;
  type?: string | undefined;
  risk?: string | undefined;
  from?: string | undefined;
  to?: string | undefined;
  /** open, closed, entered or starting. */
  quick?: string | undefined;
  /** Request type. */
  kind?: string | undefined;
  /** Quick ownership view: clients, me, unassigned or overdue. */
  who?: string | undefined;
}
export function filterOrders(
  orders: OrderView[],
  f: OrderFilters,
  ctx: { me: string; weekStart: string; weekEnd: string; myClients?: string[]; now?: string },
) {
  const q = (f.q ?? "").trim().replace(/^#/, "").toLowerCase();
  const wanted = (f.stage ?? "").split(",").filter(Boolean);
  return orders.filter((o) => {
    if (
      q &&
      !`${o.id} ${o.req ? `JO-${o.req.id}` : ""} ${o.title} ${o.client} ${o.requester}`
        .toLowerCase()
        .includes(q)
    )
      return false;
    if (f.client && o.client !== f.client) return false;
    if (f.location && o.location !== f.location) return false;
    if (f.branch && o.branch !== f.branch) return false;
    if (wanted.length && !wanted.includes(o.stage)) return false;
    if (f.priority && o.priority !== f.priority) return false;
    if (f.assignee === "Unassigned" && o.assignee) return false;
    if (f.assignee === "me" && o.assignee !== ctx.me) return false;
    if (f.assignee && !["Unassigned", "me"].includes(f.assignee) && o.assignee !== f.assignee)
      return false;
    if (f.type && o.type !== f.type) return false;
    if (f.risk === "any" && o.risks.length === 0) return false;
    if (f.risk && f.risk !== "any" && !o.risks.includes(f.risk as Risk)) return false;
    const day = o.submitted.slice(0, 10);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (f.kind && o.request !== f.kind) return false;
    if (f.who === "clients" && !ctx.myClients?.includes(o.client)) return false;
    if (f.who === "me" && o.assignee !== ctx.me) return false;
    if (f.who === "unassigned" && (o.assignee || !o.ticket)) return false;
    if (f.who === "overdue" && !(o.ticket && isOverdue(o.ticket, ctx.now ?? ""))) return false;
    if (f.quick === "closed" && !(o.stage === "Closed" || isExit(o.stage))) return false;
    if (f.quick === "open" && (o.stage === "Closed" || isExit(o.stage))) return false;
    if (f.quick === "entered" && !(o.entered && o.entered >= ctx.weekStart)) return false;
    if (
      f.quick === "starting" &&
      !(o.start >= ctx.weekStart.slice(0, 10) && o.start <= ctx.weekEnd && !isExit(o.stage))
    )
      return false;
    return true;
  });
}
const isOverdue = (t: Ticket, now: string) => dueState(t, now).light === "red";

/**
 * Who sees what in the Order workspace. Support staff see only what is assigned to them, because
 * their role does not read client conversations; a ticket viewer sees requests but not orders.
 */
export function visibleWork(items: OrderView[], user: { name: string; role: string }): OrderView[] {
  if (user.role === "support") return items.filter((o) => o.assignee === user.name);
  if (user.role === "ticket_viewer") return items.filter((o) => o.request !== "New order");
  return items;
}
/** Managers act on anything in their scope; support staff act on what is assigned to them. */
export const canActOn = (user: { name: string; role: string }, o: Pick<OrderView, "assignee">) =>
  user.role === "super_admin" ||
  user.role === "account_manager" ||
  (user.role === "support" && o.assignee === user.name);

/** People who can own a client's work: active staff of the client's branch, or assigned to it. */
export function ownersFor<
  S extends { email: string; name: string; role: string; active: boolean; branch?: string },
>(
  staff: S[],
  assignments: { staff: string; client: string }[],
  client: { id: string; branch: string } | undefined,
  me?: string,
): S[] {
  return staff
    .filter(
      (s) =>
        s.active &&
        s.role !== "ticket_viewer" &&
        (s.name === me ||
          s.branch === client?.branch ||
          assignments.some((a) => a.staff === s.email && a.client === client?.id)),
    )
    .sort((a, b) => a.name.localeCompare(b.name));
}

const TICKET_STATUS: Record<string, string> = {
  New: "Received",
  "In progress": "In review",
  "Client replied": "In review",
  "Waiting on client": "Needs client reply",
  Closed: "Closed",
};
const TICKET_WORKFLOW: Record<string, RequestType> = {
  "Order intake": "New order",
  "Worker request": "Named workers",
  Question: "Question",
};
/** Old ticket-workspace links, carried over to the Order workspace's filters. */
export function fromTicketSearch(s: Record<string, unknown>): Record<string, string> {
  const text = (k: string) => (typeof s[k] === "string" ? s[k] : "");
  const quick = `${text("quick")} ${text("queue")}`.toLowerCase();
  const out: Record<string, string> = {
    order: text("ticket").toUpperCase(),
    q: text("q"),
    client: text("client"),
    branch: text("branch"),
    priority: text("priority"),
    stage: TICKET_STATUS[text("status")] ?? "",
    kind: TICKET_WORKFLOW[text("workflow")] ?? "",
    quick: quick.includes("open") ? "open" : quick.includes("closed") ? "closed" : "",
    who:
      text("response") === "Overdue"
        ? "overdue"
        : quick.includes("unassigned") || text("owner") === "Unassigned"
          ? "unassigned"
          : quick.includes("assigned to me")
            ? "me"
            : quick.includes("my clients")
              ? "clients"
              : "",
    view: text("view") === "sla" || text("view") === "board" ? text("view") : "",
  };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

/** "4 Packers" for an order, otherwise its subject: used in assignment alerts. */
export const shortTitle = (o: Pick<OrderView, "request" | "title" | "positions">) =>
  o.request === "New order" && o.positions
    ? `${o.positions} ${o.title}${o.positions === 1 || /[^s]s\b/i.test(o.title) ? "" : "s"}`
    : o.title;

/** One line that says what is asked: "4 Packers, Day shift, Mon", or the subject of a request. */
export function subjectLine(
  o: Pick<OrderView, "request" | "title" | "positions" | "start" | "ticket" | "req">,
  now: string,
) {
  if (o.request !== "New order") return o.title;
  const shift = o.ticket?.request?.shift ?? o.ticket?.order?.shift;
  const days = o.start ? daysBetween(now.slice(0, 10), o.start) : -1;
  const start = !o.start
    ? ""
    : new Intl.DateTimeFormat("en-US", {
        timeZone: "UTC",
        ...(days >= 0 && days < 7 ? { weekday: "short" } : { month: "short", day: "numeric" }),
      }).format(new Date(`${o.start.slice(0, 10)}T12:00:00Z`));
  return [shortTitle(o), shift, start].filter(Boolean).join(", ");
}

export const presets = [
  { name: "My open work", search: { who: "me", quick: "open" } },
  { name: "Unassigned", search: { who: "unassigned", quick: "open" } },
  { name: "Open questions", search: { kind: "Question", quick: "open" } },
  { name: "At risk", search: { risk: "any" } },
  { name: "Starting this week", search: { quick: "starting" } },
];

/** "3h ago", "5d ago", "in 2d". The full Mountain Time stamp belongs in the hover title. */
export function relative(at: string, now: string) {
  const diff = asDate(now) - asDate(at);
  const abs = Math.abs(diff);
  const text =
    abs < 3600000
      ? `${Math.max(1, Math.round(abs / 60000))}m`
      : abs < DAY
        ? `${Math.round(abs / 3600000)}h`
        : `${Math.round(abs / DAY)}d`;
  if (abs < 60000) return "just now";
  return diff >= 0 ? `${text} ago` : `in ${text}`;
}
