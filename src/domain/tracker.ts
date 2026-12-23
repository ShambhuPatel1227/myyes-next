import type { Associate, Ticket } from "@/api/mock";
import type { Candidate, JobStatus, Requisition } from "@/api/orders-mock";
import { isWaiting } from "./approvals";
import { headcountEvents } from "./headcount";
import { releaseEvents, replacementsOn } from "./release";
import { jobNo, jobStatus } from "./job-orders";
import { daysBetween, isExit, orderStage } from "./orders";

/** One order as the client follows it: from the request, through the job order, to the first shift. */
export type ClientStatus =
  JobStatus | "Awaiting job order" | "Waiting for approval" | "Declined" | "Cancelled";
export interface ClientOrder {
  /** JO-48190 once the job order exists, otherwise the request number. Also the page address. */
  key: string;
  title: string;
  site: string;
  shift: string;
  status: ClientStatus;
  requested: number;
  filled: number;
  open: number;
  /** First day on the job, YYYY-MM-DD, or "". */
  start: string;
  opened: string;
  ticket?: Ticket;
  req?: Requisition;
  /** The newest order replacing people who left this one: its request number. */
  replacedBy?: string;
}

export function toClientOrder(
  ticket: Ticket | undefined,
  req: Requisition | undefined,
  tickets: Ticket[] = [],
) {
  const requested = req?.positions ?? ticket?.request?.positions ?? ticket?.order?.positions ?? 0;
  const filled = req?.filled ?? 0;
  const stage = orderStage(ticket?.status ?? null, req ?? null);
  const replacement = req ? replacementsOn(tickets, req.id)[0] : undefined;
  const order: ClientOrder = {
    key: req ? jobNo(req.id) : (ticket?.id ?? ""),
    title: req?.title ?? ticket?.subject ?? "",
    site: req?.location ?? ticket?.location ?? "",
    shift: ticket?.request?.shift || req?.shift || ticket?.order?.shift || "",
    status: isExit(stage)
      ? (stage as "Declined" | "Cancelled")
      : req
        ? jobStatus(req)
        : ticket && isWaiting(ticket)
          ? "Waiting for approval"
          : "Awaiting job order",
    requested,
    filled,
    open: req?.closed ? 0 : Math.max(0, requested - filled),
    start: req?.start ?? ticket?.request?.start ?? "",
    opened: ticket?.opened ?? req?.opened ?? "",
    ...(ticket ? { ticket } : {}),
    ...(req ? { req } : {}),
    ...(replacement ? { replacedBy: replacement.id } : {}),
  };
  return order;
}

/** Every order the client still follows: requests awaiting a job order, then job orders. */
export function clientOrderList(
  tickets: Ticket[],
  reqs: Requisition[],
  company: string,
  sites: string[] | null,
): ClientOrder[] {
  const own = tickets.filter((t) => t.kind === "New order" && t.client === company);
  const waiting = own
    .filter((t) => !t.orderNumber && !isExit(orderStage(t.status, null)))
    .map((t) => toClientOrder(t, undefined));
  const jobs = reqs
    .filter((r) => r.client === company && !r.closed)
    .map((r) =>
      toClientOrder(
        own.find((t) => t.orderNumber === r.id),
        r,
        own,
      ),
    );
  return [...waiting, ...jobs].filter((o) => !sites || sites.includes(o.site));
}

/** The order behind a page address, and whether this person may open it. */
export function findClientOrder(
  id: string,
  tickets: Ticket[],
  reqs: Requisition[],
  company: string,
  sites: string[] | null,
): { state: "ok"; order: ClientOrder } | { state: "missing" } | { state: "denied"; site: string } {
  const key = id.trim().toUpperCase();
  const own = tickets.filter((t) => t.kind === "New order" && t.client === company);
  const byTicket = own.find((t) => t.id === key);
  const number = byTicket?.orderNumber ?? key.replace(/^JO-/, "");
  const req = reqs.find((r) => r.id === number && r.client === company);
  const ticket = byTicket ?? (req ? own.find((t) => t.orderNumber === req.id) : undefined);
  if (!req && !ticket) return { state: "missing" };
  const order = toClientOrder(ticket, req, own);
  if (sites && !sites.includes(order.site)) return { state: "denied", site: order.site };
  return { state: "ok", order };
}

export interface TrackerStep {
  label: string;
  state: "done" | "current" | "todo";
  /** When the step was reached, ISO. */
  at?: string;
  note?: string;
}
/** The job is closed to candidates; its open positions are filled by a separate replacement order. */
export const replacing = (o: ClientOrder) =>
  o.status === "Closed" && o.open > 0 && Boolean(o.replacedBy);

/** The branch asked for something before it can create the job order. */
export const needsReply = (o: ClientOrder) => !o.req && o.ticket?.status === "Needs your reply";

export function trackerSteps(o: ClientOrder, now: string): TrackerStep[] {
  const exited = o.status === "Declined" || o.status === "Cancelled";
  const created = o.req ? (o.ticket?.closed ?? o.req.opened) : undefined;
  const full = Boolean(o.req) && o.requested > 0 && o.open === 0;
  const lastFill = o.req?.fills.at(-1)?.at;
  const started = full && Boolean(o.start) && o.start <= now.slice(0, 10);
  const held = o.ticket?.approval;
  const blocked = held && held.state !== "approved";
  const at = (iso: string | undefined) => (iso ? { at: iso } : {});
  return [
    { label: held ? "Request submitted" : "Request received", state: "done", ...at(o.opened) },
    ...(held
      ? [
          {
            label: "HR Director approval",
            state: held.state === "approved" ? ("done" as const) : ("current" as const),
            ...at(held.at),
            note:
              held.state === "waiting"
                ? "YES gets the order after this"
                : `${held.state === "approved" ? "Approved" : "Declined"} by ${held.by}`,
          },
        ]
      : []),
    {
      label: "Job order created",
      state: o.req ? "done" : exited || blocked ? "todo" : "current",
      ...at(created),
      ...(o.req || exited || blocked
        ? {}
        : {
            note: needsReply(o) ? "YES needs an answer from you" : "YES is reviewing your request",
          }),
    },
    {
      label: "Recruiting",
      state: !o.req ? "todo" : full ? "done" : "current",
      ...(full ? at(lastFill) : {}),
      ...(o.req && !full
        ? {
            note: replacing(o)
              ? `${o.open} being replaced`
              : o.status === "On Hold"
                ? "On hold"
                : `${o.open} still to find`,
          }
        : {}),
    },
    {
      label: "Placed",
      state: full ? "done" : "todo",
      ...(full ? at(lastFill) : {}),
      ...(o.req ? { note: `${o.filled} of ${o.requested} placed` } : {}),
    },
    {
      label: "Starting",
      state: started ? "done" : full ? "current" : "todo",
      ...at(o.start || undefined),
    },
  ];
}
export const currentStep = (o: ClientOrder, now: string) => {
  if (o.status === "Waiting for approval") return "Waiting for approval";
  if (o.status === "Awaiting job order") return needsReply(o) ? "Needs your answer" : "In review";
  if (o.status === "On Hold" && o.open > 0) return "On hold";
  if (o.req?.closed) return "Ended";
  if (replacing(o)) return "Replacing";
  const steps = trackerSteps(o, now);
  return steps.find((s) => s.state === "current")?.label ?? "Working";
};

/** Pipeline stages with the live app's names. Counts are cumulative: everyone who reached a stage. */
const REACHED: Record<string, string[]> = {
  Nominated: [
    "Nominated / In Process",
    "Selection / Next Steps",
    "Placed",
    "Started",
    "Completed / Ended",
  ],
  "Selection Signals": ["Selection / Next Steps", "Placed", "Started", "Completed / Ended"],
  Placed: ["Placed", "Started", "Completed / Ended"],
  Started: ["Started", "Completed / Ended"],
};
export const PIPELINE: { key: string; label: string; help: string }[] = [
  { key: "Web Applied", label: "Web Applied", help: "People who applied for this job." },
  {
    key: "AI Screened",
    label: "AI Screened",
    help: "Applicants who passed the first automated screening.",
  },
  {
    key: "Nominated",
    label: "Nominated / In Process",
    help: "Candidates a YES recruiter put forward and is working with.",
  },
  {
    key: "Selection Signals",
    label: "Selection / Next Steps",
    help: "Candidates in interviews or final checks.",
  },
  {
    key: "Placed",
    label: "Placed",
    help: "Candidates who accepted the job. They count as filled.",
  },
  { key: "Started", label: "Started", help: "Associates who have worked their first shift." },
];
export function pipelineStage(r: Requisition, key: string) {
  const reached = REACHED[key];
  const people = reached ? r.candidates.filter((c) => reached.includes(c.status)) : [];
  return { count: r.activity[key] ?? 0, people };
}
export function dropped(r: Requisition) {
  const people = r.candidates.filter((c) => c.status === "Declined / Dropped");
  const reasons = new Map<string, number>();
  for (const c of people) {
    const why = c.outcome || "No reason given";
    reasons.set(why, (reasons.get(why) ?? 0) + 1);
  }
  return { people, reasons: [...reasons.entries()] };
}

export interface RosterRow {
  name: string;
  badge: "On assignment" | "First shift";
  since: string;
}
/**
 * The next shift and who is scheduled for it. Everyone placed and not ended is on the roster, so
 * the roster and the filled count agree.
 */
export function nextShift(o: ClientOrder, associates: Associate[], now: string) {
  if (!o.req || o.req.closed) return null;
  const today = now.slice(0, 10);
  const day = new Date(`${today}T12:00:00Z`);
  do day.setUTCDate(day.getUTCDate() + 1);
  while ([0, 6].includes(day.getUTCDay()));
  const next = day.toISOString().slice(0, 10);
  const date = o.start > next ? o.start : next;
  const linked = associates.filter((a) => a.order === o.req?.id);
  const onJob = (c: Candidate) => c.status === "Started" || c.status === "Placed";
  const people = linked.length
    ? linked
        .filter((a) => a.status !== "Termed" && a.status !== "Ended")
        .map((a) => ({ name: a.name, start: a.start }))
    : [...o.req.candidates]
        .filter(onJob)
        .sort((a, b) => b.status.localeCompare(a.status))
        .slice(0, o.filled)
        .map((c) => ({ name: c.name, start: c.status === "Started" ? c.since : date }));
  const roster: RosterRow[] = people
    .filter((p) => p.start <= date)
    .map((p) => ({
      name: p.name,
      badge: p.start === date ? "First shift" : "On assignment",
      since: p.start,
    }));
  const ended = linked.filter((a) => a.status === "Ended").map((a) => a.name);
  return { date, roster, ended };
}

/** Headcount changes, releases and replacements, for the client's and the staff's activity. */
export const orderChanges = (tickets: Ticket[], jobId: string) => [
  ...headcountEvents(tickets, jobId),
  ...releaseEvents(tickets, jobId),
];

export interface ActivityRow {
  at: string;
  text: string;
  detail?: string;
}
/** What happened on the order, newest first, in words for the client. Staff notes never show. */
export function orderActivity(o: ClientOrder, tickets: Ticket[], now: string): ActivityRow[] {
  const rows: ActivityRow[] = [];
  const t = o.ticket;
  if (t?.opened)
    rows.push({
      at: t.opened,
      text: `${t.author} requested ${t.request?.positions ?? o.requested} associates`,
      detail: t.id,
    });
  for (const e of t?.events ?? []) {
    if (!e.public) continue;
    if (e.type === "Order recorded" || e.type === "Job order created")
      rows.push({ at: e.at, text: `YES created job order ${o.key}` });
    else if (e.type === "Claimed") rows.push({ at: e.at, text: `${e.by} started reviewing` });
    else if (e.type === "Information requested")
      rows.push({ at: e.at, text: `${e.by} asked for information`, detail: e.text });
    else if (/reply/i.test(e.type))
      rows.push({ at: e.at, text: `${e.by} replied`, detail: e.text });
    else if (t?.approval && (e.type === "Approved" || e.type === "Declined") && !e.staff)
      rows.push({ at: e.at, text: `${e.by} ${e.type.toLowerCase()} this order`, detail: e.text });
    else rows.push({ at: e.at, text: e.type, detail: e.text });
  }
  // Newest first from here on, so events in the same minute keep their order after sorting.
  rows.reverse();
  if (o.req) {
    if (!t) rows.push({ at: o.req.opened, text: `YES created job order ${o.key}` });
    for (const x of o.req.fills) rows.push({ at: x.at, text: x.text.replace(/\.$/, "") });
  }
  const ids = [o.req?.id, t?.id].filter(Boolean);
  for (const q of tickets.filter((x) => x.context?.order && ids.includes(x.context.order))) {
    rows.push({ at: q.opened ?? now, text: `${q.author} asked a question`, detail: q.subject });
    for (const e of q.events ?? [])
      if (e.public && e.staff && /reply|information/i.test(e.type))
        rows.push({ at: e.at, text: `${e.by} replied to ${q.id}`, detail: e.text });
  }
  const ms = (iso: string) => Date.parse(iso.length <= 10 ? `${iso}T15:00:00Z` : iso);
  if (o.req) rows.push(...orderChanges(tickets, o.req.id));
  return rows.sort((a, b) => ms(b.at) - ms(a.at));
}

/** Days since the job order opened (or the request, before that), as Open Orders counts them; once filled, the days it took. */
export function daysOpen(o: ClientOrder, now: string) {
  const end = o.req && o.open === 0 ? (o.req.fills.at(-1)?.at ?? o.start ?? now) : now;
  return Math.max(0, daysBetween((o.req?.opened ?? o.opened).slice(0, 10), end.slice(0, 10)));
}

/** The dashboard's Active orders: moving orders first, then on hold, then filled; soonest first. */
export function activeOrders(orders: ClientOrder[]) {
  const rank = (o: ClientOrder) =>
    o.open === 0 || o.status === "Closed" ? 2 : o.status === "On Hold" ? 1 : 0;
  return [...orders].sort(
    (a, b) => rank(a) - rank(b) || (a.start || "9999").localeCompare(b.start || "9999"),
  );
}

/** Orders that start within a week and still have open positions. */
export function startingShort(orders: ClientOrder[], now: string) {
  const today = now.slice(0, 10);
  return orders.filter((o) => {
    const days = o.start ? daysBetween(today, o.start) : -1;
    return Boolean(o.req) && o.status === "Open" && o.open > 0 && days >= 0 && days < 7;
  });
}

/** "JO-48190 still needs 2 packers for Monday". */
export function shortfall(o: ClientOrder, now: string) {
  const job = o.title.toLowerCase();
  const day =
    o.start === now.slice(0, 10)
      ? "today"
      : new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(
          new Date(`${o.start}T12:00:00Z`),
        );
  return `${o.key} still needs ${o.open} ${job}${o.open === 1 || job.endsWith("s") ? "" : "s"} for ${day}`;
}
