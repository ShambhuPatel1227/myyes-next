import type { Ticket } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import { jobNo } from "./job-orders";
import { dateLabel } from "./myyes";
import { nextTicketId, requestBase } from "./request-intake";

/** Headcount change: the client asks for a new number, staff approve it, the job order follows. */
export const HEADCOUNT_REASONS = [
  "More work than expected",
  "Less work than planned",
  "Schedule change",
  "Other",
] as const;
export const MAX_HEADCOUNT = 500;

type Job = Pick<Requisition, "positions" | "filled">;
/** Why this number cannot be used, or "". */
export function headcountProblem(job: Job, to: number) {
  if (!Number.isInteger(to) || to < 1) return "Enter at least 1 associate.";
  if (to > MAX_HEADCOUNT) return `Enter ${MAX_HEADCOUNT} associates or fewer.`;
  if (to === job.positions) return `This order already asks for ${to}.`;
  if (to < job.filled)
    return `${job.filled} associates are already placed. Ask YES to release associates before going below ${job.filled}.`;
  return "";
}

/** The change still waiting for YES on this job order; only one can be open at a time. */
export const pendingChange = (tickets: Ticket[], jobId: string) =>
  tickets.find(
    (t) => t.headcount?.order === jobId && !["Closed", "Declined", "Cancelled"].includes(t.status),
  );

export interface HeadcountInput {
  to: number;
  reason: string;
  effective: string;
  details: string;
}
export function headcountTicket(
  input: HeadcountInput,
  req: Requisition,
  ctx: { tickets: Ticket[]; company: string; author: string; now: string; date: string },
): { problem: string } | { problem: null; value: Ticket } {
  const pending = pendingChange(ctx.tickets, req.id);
  if (pending) return { problem: `${pending.id} is already waiting for YES on this order.` };
  const problem = headcountProblem(req, input.to);
  if (problem) return { problem };
  if (!input.reason) return { problem: "Choose a reason." };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input.effective) || input.effective < ctx.now.slice(0, 10))
    return { problem: "Choose an effective date from today on." };
  return {
    problem: null,
    value: {
      ...requestBase(ctx, nextTicketId(ctx.tickets, "AR", 1060), "Associate request"),
      subject: `Headcount change ${jobNo(req.id)}: ${req.positions} → ${input.to}`,
      message:
        input.details.trim() ||
        `Please change ${jobNo(req.id)} from ${req.positions} to ${input.to} associates.`,
      priority: "normal",
      changeType: "Headcount Change",
      location: req.location,
      orderNumber: req.id,
      headcount: { order: req.id, from: req.positions, to: input.to },
      answers: [
        ["Order", `${jobNo(req.id)} · ${req.title}`],
        ["Associates now", String(req.positions)],
        ["New number", String(input.to)],
        ["Effective date", dateLabel(input.effective)],
        ["Reason", input.reason],
      ],
    },
  };
}

/** The job order after approval. Reaching the filled count closes the job; going above reopens it. */
export function applyHeadcount(req: Requisition, to: number, stopPostings: boolean): Requisition {
  const { job, postings: _postings, ...rest } = req;
  const next = to <= req.filled ? "Closed" : job === "Closed" ? undefined : job;
  return {
    ...rest,
    positions: to,
    ...(next ? { job: next } : {}),
    ...(stopPostings ? { postings: "Stopped" as const } : {}),
  };
}

/** What happened to the order's headcount, newest first, for both activity lists. */
export function headcountEvents(tickets: Ticket[], jobId: string) {
  return tickets
    .filter((t) => t.headcount?.order === jobId)
    .flatMap((t) => {
      const h = t.headcount!;
      const done = (t.events ?? []).find((e) => e.type === "Headcount updated");
      return [
        ...(done
          ? [
              {
                at: done.at,
                by: done.by,
                text: `YES updated headcount from ${h.from} to ${h.to}`,
                detail: h.stopPostings ? "Job postings stopped." : "",
              },
            ]
          : []),
        {
          at: t.opened ?? "",
          by: t.author,
          text: `${t.author} asked to change headcount from ${h.from} to ${h.to}`,
          detail: t.id,
        },
      ];
    });
}
