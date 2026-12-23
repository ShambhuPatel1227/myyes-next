import type { PortalUser } from "@/api/admin-mock";
import type { Ticket } from "@/api/mock";
import { can } from "./myyes";
import { responseDue } from "./response-time";

/** A client's own rule: orders over the limit need an HR Director before YES sees them. */
export interface ApprovalRule {
  on: boolean;
  limit: number;
}
export const defaultRule: ApprovalRule = { on: false, limit: 5 };
export const WAITING = "Waiting for HR Director approval";
export const LIMIT_MAX = 500;

export function limitProblem(text: string) {
  const n = Number(text.trim());
  return Number.isInteger(n) && n >= 1 && n <= LIMIT_MAX
    ? null
    : `Enter a whole number from 1 to ${LIMIT_MAX}.`;
}

/** Whether an order of this size has to wait. People who can approve never wait for themselves. */
export const needsApproval = (
  rule: ApprovalRule | undefined,
  positions: number,
  canApprove: boolean,
) => Boolean(rule?.on) && !canApprove && positions > (rule?.limit ?? Infinity);

export const isWaiting = (t: Pick<Ticket, "approval">) => t.approval?.state === "waiting";
/** False while an order waits for approval, and after the client's own HR Director declined it. */
export const reachedYes = (t: Pick<Ticket, "approval">) =>
  !t.approval || t.approval.state === "approved";

/** Hold a new order back from YES. Its response time starts only when it is approved. */
export function holdForApproval(t: Ticket, limit: number): Ticket {
  const { due: _due, ...rest } = t;
  return { ...rest, status: WAITING, approval: { state: "waiting", limit } };
}

/** Approve sends the order to YES as a new request; decline ends it with the client. */
export function decideApproval(
  t: Ticket,
  decision: "approved" | "declined",
  comment: string,
  ctx: { by: string; now: string },
): { problem: string } | { problem: null; value: Ticket } {
  if (!isWaiting(t)) return { problem: "This order has already been decided." };
  const text = comment.trim();
  if (text.length > 500) return { problem: "Keep the comment under 500 characters." };
  const approved = decision === "approved";
  return {
    problem: null,
    value: {
      ...t,
      status: approved ? "Received" : "Declined",
      approval: {
        ...t.approval!,
        state: decision,
        by: ctx.by,
        at: ctx.now,
        ...(text ? { comment: text } : {}),
      },
      ...(approved
        ? {
            opened: ctx.now,
            due: responseDue(ctx.now),
            deliveries: (t.deliveries ?? []).map((d) => ({ ...d, at: ctx.now })),
          }
        : { closed: ctx.now }),
      version: (t.version ?? 1) + 1,
      events: [
        ...(t.events ?? []),
        {
          at: ctx.now,
          by: ctx.by,
          staff: false,
          public: true,
          type: approved ? "Approved" : "Declined",
          text: text || (approved ? "Approved and sent to YES." : "Declined. YES did not get it."),
        },
      ],
    },
  };
}

/** The people at this client who can approve an order at a site. */
export function approversFor(users: PortalUser[], clientId: string, siteId: string | undefined) {
  return users
    .filter(
      (u) =>
        u.client === clientId &&
        u.type === "external" &&
        u.status === "Active" &&
        (u.scope === "all" || (siteId !== undefined && Boolean(u.locations?.includes(siteId)))) &&
        can(
          {
            email: u.email,
            name: "",
            role: u.role,
            area: "portal",
            ...(u.job ? { job: u.job } : {}),
          },
          "manage",
        ),
    )
    .map((u) => `${u.first} ${u.last}`.trim());
}
