import type { Assignment, Client, Staff } from "@/api/admin-mock";
import { dueState } from "./response-time";
import type { OrderView } from "./orders";

/** Every notification in the handoff. All of them show in the bell; emails are simulated. */
export const NOTIFICATION_LIST: { event: string; who: string; email: string }[] = [
  {
    event: "New request submitted",
    who: "The client's assigned YES staff with notifications on",
    email: "Yes",
  },
  { event: "Request assigned to someone", who: "The new owner", email: "Yes" },
  {
    event: "First response due in 6 hours or less",
    who: "The owner, or the branch manager when no one owns it",
    email: "Yes",
  },
  { event: "First response overdue", who: "The owner and the branch manager", email: "Yes" },
  {
    event: "YES replies or needs information",
    who: "The client user who sent the request",
    email: "Yes",
  },
  {
    event: "Job order created or headcount updated",
    who: "The client user who sent the request",
    email: "Yes",
  },
  { event: "Big order waiting for approval", who: "The client's HR Director", email: "Yes" },
  {
    event: "Approval decision",
    who: "The client user who sent the order, and YES if it was approved",
    email: "Yes",
  },
  {
    event: `Associate within 25 hours of 480`,
    who: "The client's admins and HR Director",
    email: "Optional",
  },
];

/** Whether a staff member gets a client's new requests: assigned to it, with notifications on. */
export const hearsClient = (
  assignments: Assignment[],
  clients: Client[],
  email: string,
  client: string,
) => {
  const id = clients.find((c) => c.name === client)?.id;
  return assignments.some((a) => a.staff === email && a.client === id && a.notify);
};

export interface DueAlert {
  id: string;
  text: string;
  overdue: boolean;
}
/** Requests this person must answer soon: their own, and as branch manager the late or unowned ones. */
export function dueAlerts(
  work: OrderView[],
  me: Pick<Staff, "name" | "branch" | "manager">,
  now: string,
): DueAlert[] {
  return work
    .flatMap((o) => {
      if (!o.ticket) return [];
      const due = dueState(o.ticket, now);
      if (due.light !== "yellow" && due.light !== "red") return [];
      const overdue = due.light === "red";
      const manages = Boolean(me.manager) && me.branch === o.branch;
      if (o.assignee !== me.name && !(manages && (overdue || !o.assignee))) return [];
      const owner = o.assignee === me.name ? "" : `, ${o.assignee || "no owner"}`;
      return [
        {
          id: o.id,
          overdue,
          text: `${overdue ? "First response overdue" : "First response due soon"}: ${o.id}, ${o.client} (${due.label}${owner})`,
        },
      ];
    })
    .sort((a, b) => Number(b.overdue) - Number(a.overdue));
}
