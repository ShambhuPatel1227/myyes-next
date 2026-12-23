import type { Associate, Ticket } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import { jobNo } from "./job-orders";
import { dateLabel } from "./myyes";
import {
  emptyOrder,
  submitOrder,
  ticketFields,
  type Destination,
  type OrderFields,
} from "./order-intake";
import { nextTicketId, requestBase } from "./request-intake";

/** Release & replace: let associates on a job order go and, if wanted, ask for new ones. */
export const RELEASE_REASONS = ["Attendance", "Performance", "No longer needed", "Other"] as const;
const OVER = ["Termed", "Ended"];
const SETTLED = ["Closed", "Declined", "Cancelled"];
const ISO = /^\d{4}-\d{2}-\d{2}$/;

/** People placed on the job order whose assignment has not ended. */
export const onOrder = (associates: Associate[], jobId: string) =>
  associates.filter((a) => a.order === jobId && !OVER.includes(a.status));
/** Releases of this job order still waiting for YES. */
export const pendingReleases = (tickets: Ticket[], jobId: string) =>
  tickets.filter((t) => t.release?.order === jobId && !SETTLED.includes(t.status));

export interface ReleaseInput {
  associates: string[];
  lastDay: string;
  reason: string;
  rehire: "" | "Yes" | "No";
  notes: string;
  replace: boolean;
  replacements: string;
  neededBy: string;
}
export type ReleaseProblems = Partial<Record<keyof ReleaseInput, string>>;
export function releaseProblems(f: ReleaseInput, now: string): ReleaseProblems {
  const out: ReleaseProblems = {};
  const n = Number(f.replacements);
  if (!f.associates.length) out.associates = "Choose at least one associate.";
  if (!ISO.test(f.lastDay)) out.lastDay = "Enter the last day worked.";
  if (!f.reason) out.reason = "Choose a reason.";
  if (!f.rehire) out.rehire = "Choose Yes or No.";
  if (f.reason === "Other" && !f.notes.trim()) out.notes = "Tell YES what happened.";
  if (f.replace) {
    if (!Number.isInteger(n) || n < 1) out.replacements = "Enter at least 1.";
    else if (f.associates.length && n > f.associates.length)
      out.replacements = `You are releasing ${f.associates.length}. To add more people, change the headcount instead.`;
    if (!ISO.test(f.neededBy) || f.neededBy < now.slice(0, 10))
      out.neededBy = "Enter a date from today on.";
  }
  return out;
}

const list = (names: string[]) =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

interface Who {
  tickets: Ticket[];
  company: string;
  author: string;
  email: string;
  destination: Destination;
  now: string;
  date: string;
}
/** A new order for the same position, pay, shift and site as an existing job order. */
export function replacementOrder(
  req: Requisition,
  source: Ticket | undefined,
  o: { positions: number; start: string; message: string; replacementFor: string; auto?: string },
  ctx: Who,
): { problem: string } | { problem: null; value: Ticket } {
  const fields: OrderFields = {
    ...(source ? ticketFields(source) : { ...emptyOrder, type: req.type }),
    title: req.title,
    shift: source?.request?.shift || req.shift,
    positions: String(o.positions),
    description: o.message,
    start: o.start,
    end: "",
    notes: "",
  };
  const r = submitOrder(fields, {
    ...ctx,
    replacementFor: o.replacementFor,
    key: `rep_${req.id}_${ctx.tickets.length}`.padEnd(16, "0"),
  });
  if (r.problem !== null) return r;
  const t = r.value;
  return {
    problem: null,
    value: {
      ...t,
      request: { ...t.request!, source: req.id, ...(o.auto ? { auto: o.auto } : {}) },
    },
  };
}

/** The removal request and, when asked for, the replacement order linked to it. */
export function releaseTickets(
  f: ReleaseInput,
  req: Requisition,
  source: Ticket | undefined,
  associates: Associate[],
  ctx: Who,
): { problem: string } | { problem: null; removal: Ticket; replacement?: Ticket } {
  const first = Object.values(releaseProblems(f, ctx.now))[0];
  if (first) return { problem: first };
  const busy = pendingReleases(ctx.tickets, req.id).flatMap((t) => t.release!.associates);
  const people = onOrder(associates, req.id).filter(
    (a) => f.associates.includes(a.id) && !busy.includes(a.id),
  );
  if (people.length !== f.associates.length)
    return { problem: "Some of these associates are already being released. Check the list." };
  const names = people.map((a) => a.name);
  const removal: Ticket = {
    ...requestBase(ctx, nextTicketId(ctx.tickets, "AR", 1060), "Associate request"),
    subject: `Release ${names.length === 1 ? names[0] : `${names.length} associates`} from ${jobNo(req.id)}`,
    message:
      f.notes.trim() ||
      `Please end the assignment${names.length === 1 ? "" : "s"} of ${list(names).replace(/\.$/, "")}.`,
    priority: "normal",
    changeType: "Removal Request",
    location: req.location,
    orderNumber: req.id,
    workers: names.map((name) => ({ name })),
    release: {
      order: req.id,
      associates: people.map((a) => a.id),
      replace: f.replace ? Number(f.replacements) : 0,
    },
    answers: [
      ["Order", `${jobNo(req.id)} · ${req.title}`],
      ["Last day worked", dateLabel(f.lastDay)],
      ["Reason", f.reason],
      ["Eligible for rehire", f.rehire],
      [
        "Replace them",
        f.replace ? `Yes, ${f.replacements} by ${dateLabel(f.neededBy)}` : "No replacement",
      ],
    ],
  };
  if (!f.replace) return { problem: null, removal };
  const r = replacementOrder(
    req,
    source,
    {
      positions: Number(f.replacements),
      start: f.neededBy,
      message: `Replacement for ${list(names)} on ${jobNo(req.id)}. Same position, pay and shift.`,
      replacementFor: removal.id,
    },
    { ...ctx, tickets: [removal, ...ctx.tickets] },
  );
  return r.problem !== null ? r : { problem: null, removal, replacement: r.value };
}

/**
 * End assignments on a job order: the people are marked Ended and the filled count drops. Positions
 * that will not be replaced leave the order; with none left, the order ends.
 */
export function endAssignments(
  db: { reqs: Requisition[]; associates: Associate[] },
  jobId: string,
  ids: string[],
  replaced: number,
  now: string,
) {
  const going = onOrder(db.associates, jobId).filter((a) => ids.includes(a.id));
  if (!going.length) return { reqs: db.reqs, associates: db.associates };
  const names = going.map((a) => a.name);
  const day = now.slice(0, 10);
  return {
    associates: db.associates.map((a) => (going.includes(a) ? { ...a, status: "Ended" } : a)),
    reqs: db.reqs.map((r) => {
      if (r.id !== jobId) return r;
      const filled = Math.max(0, r.filled - going.length);
      const positions = r.positions - Math.max(0, going.length - replaced);
      return {
        ...r,
        filled,
        ...(positions > 0 ? { positions } : { closed: now }),
        ...(positions > 0 && positions === filled ? { job: "Closed" as const } : {}),
        candidates: r.candidates.map((c) =>
          names.includes(c.name) && ["Placed", "Started"].includes(c.status)
            ? { ...c, status: "Completed / Ended", since: day, outcome: "Assignment ended" }
            : c,
        ),
      };
    }),
  };
}

/** "Keep this order filled": the replacement myYES requests by itself when assignments end. */
export function backfillOrder(
  req: Requisition,
  source: Ticket | undefined,
  names: string[],
  ctx: Omit<Who, "author">,
) {
  const day = new Date(`${ctx.now.slice(0, 10)}T12:00:00Z`);
  do day.setUTCDate(day.getUTCDate() + 1);
  while ([0, 6].includes(day.getUTCDay()));
  const who = list(names);
  return replacementOrder(
    req,
    source,
    {
      positions: names.length,
      start: day.toISOString().slice(0, 10),
      message: `Replacement for ${who} on ${jobNo(req.id)}. Requested automatically because "Keep this order filled" is on.`,
      replacementFor: "",
      auto: who,
    },
    { ...ctx, author: req.keepFilled ?? source?.author ?? "" },
  );
}

/** Who a removal request ends, also for requests sent from the general request form. */
export function releaseOf(t: Ticket, associates: Associate[], tickets: Ticket[]) {
  if (t.release) return t.release;
  const people = associates.filter(
    (a) => a.order && a.client === t.client && (t.workers ?? []).some((w) => w.name === a.name),
  );
  const order = people[0]?.order;
  if (!order) return null;
  return {
    order,
    associates: people.filter((a) => a.order === order).map((a) => a.id),
    replace: replacementFor(tickets, t.id)?.request?.positions ?? 0,
  };
}
export const replacementFor = (tickets: Ticket[], id: string) =>
  tickets.find((t) => t.kind === "New order" && t.request?.replacementFor === id);
/** Orders that replace people on this job order, newest first, leaving out stopped ones. */
export const replacementsOn = (tickets: Ticket[], jobId: string) =>
  tickets.filter(
    (t) => t.request?.source === jobId && !["Declined", "Cancelled"].includes(t.status),
  );

/** Releases and replacements on a job order, newest first, for both activity lists. */
export function releaseEvents(tickets: Ticket[], jobId: string) {
  const replacements = tickets
    .filter((t) => t.request?.source === jobId)
    .map((t) => ({
      at: t.opened ?? "",
      by: t.request?.auto ? "myYES" : t.author,
      text: t.request?.auto
        ? `Replacement requested automatically after ${t.request.auto}'s assignment ended`
        : `${t.author} requested ${t.request?.positions} replacement${t.request?.positions === 1 ? "" : "s"}`,
      detail: t.id,
    }));
  const releases = tickets
    .filter((t) => t.release?.order === jobId)
    .flatMap((t) => {
      const names = (t.workers ?? []).map((w) => w.name);
      const done = (t.events ?? []).find((e) => e.type === "Completed");
      return [
        ...(done
          ? [
              {
                at: done.at,
                by: done.by,
                text: `YES ended the assignment${names.length === 1 ? "" : "s"} of ${list(names)}`,
                detail: t.id,
              },
            ]
          : []),
        {
          at: t.opened ?? "",
          by: t.author,
          text: `${t.author} asked to release ${list(names)}`,
          detail: t.id,
        },
      ];
    });
  return [...releases.filter((e) => e.text.startsWith("YES")), ...replacements].concat(
    releases.filter((e) => !e.text.startsWith("YES")),
  );
}
