import { responseDue } from "./response-time";
import type { Client, Location } from "@/api/admin-mock";
import type { Ticket } from "@/api/mock";
import type { OrderRequest } from "@/api/orders-mock";

/**
 * Client "Submit New Order" rules (inventory: portal_api.submit_order, get_order_branch_info,
 * ticket_store.resolve_replacement). Pure functions over the session's data.
 */

export interface OrderFields {
  title: string;
  positions: string;
  department: string;
  description: string;
  pay: string;
  line: string;
  supervisor: string;
  shift: string;
  schedule: string;
  type: string;
  start: string;
  end: string;
  instructions: string;
  notes: string;
  requirements: string;
}
export const emptyOrder: OrderFields = {
  title: "",
  positions: "",
  department: "",
  description: "",
  pay: "",
  line: "",
  supervisor: "",
  shift: "",
  schedule: "",
  type: "",
  start: "",
  end: "",
  instructions: "",
  notes: "",
  requirements: "",
};

const MAX = 2n ** 63n - 1n;
/** Field problems, in the order the server checks them. */
export function orderProblem(f: OrderFields): string | null {
  if (!/[\p{L}\p{N}]/u.test(f.title.trim())) return "Enter a job title";
  const n = f.positions.trim();
  if (!/^\d{1,19}$/.test(n) || BigInt(n) < 1n || BigInt(n) > MAX)
    return "Associates needed must be a positive whole number";
  return null;
}

export const LOCATION_HOLD =
  "Order intake is held for this location. A YES administrator must review its named owner and verified supporting inbox.";

export interface Destination {
  location: Location;
  branch: string;
  email: string;
  pending: boolean;
}
/**
 * Where the order notification goes. The selected location wins; with one location it is
 * chosen automatically; with several the user must pick one first.
 */
export function orderDestination(ctx: {
  client: Client | undefined;
  locations: Location[];
  selected: string | null;
}): { problem: string } | { problem: null; value: Destination } {
  const sites = ctx.locations.filter((l) => l.client === ctx.client?.id && l.active);
  if (!ctx.client || sites.length === 0)
    return { problem: "Location setup must be completed before submitting a site-specific order." };
  const location = sites.length === 1 ? sites[0] : sites.find((l) => l.name === ctx.selected);
  if (!location) return { problem: "Choose a location before submitting this order." };
  if (location.hold || !location.owner) return { problem: LOCATION_HOLD };
  return {
    problem: null,
    value: {
      location,
      branch: `${ctx.client.branch} branch`,
      email: location.inbox,
      pending: !location.inbox,
    },
  };
}

export const REPLACEMENT_KEY = /^(AR|WR)-[0-9]{1,19}$/;
/** How many replacement associates a request can justify. */
export function replacementCapacity(t: Ticket) {
  if (t.id.startsWith("WR-"))
    return (t.workers ?? []).filter((w) => w.outcome === "unavailable" || w.outcome === "declined")
      .length;
  if (t.id.startsWith("AR-"))
    return ["removal request", "conversion to hire"].includes((t.changeType ?? "").toLowerCase())
      ? Math.max(1, t.workers?.length ?? 1)
      : 0;
  return 0;
}
/** The same checks per field, for inline errors on the form. */
export function orderFieldProblems(f: OrderFields): Partial<Record<keyof OrderFields, string>> {
  const out: Partial<Record<keyof OrderFields, string>> = {};
  if (!/[\p{L}\p{N}]/u.test(f.title.trim())) out.title = "Enter a job title";
  const n = f.positions.trim();
  if (!/^\d{1,19}$/.test(n) || BigInt(n) < 1n || BigInt(n) > MAX)
    out.positions = "Associates needed must be a positive whole number";
  return out;
}

/** An earlier order's fields, for "Duplicate order". */
export function ticketFields(t: Ticket): OrderFields {
  const r = t.request;
  return {
    ...emptyOrder,
    title: t.subject,
    positions: String(r?.positions ?? t.order?.positions ?? ""),
    description: t.message,
    shift: r?.shift ?? t.order?.shift ?? "",
    ...(r
      ? {
          department: r.department,
          pay: r.pay,
          line: r.line,
          supervisor: r.supervisor,
          schedule: r.schedule,
          type: r.type,
          start: r.start,
          end: r.end ?? "",
          instructions: r.instructions,
          notes: r.notes,
          requirements: r.requirements ?? "",
        }
      : {}),
  };
}

/** The client's latest order at a site, for "Use details from my last order at this site". */
export function lastOrderAt(tickets: Ticket[], company: string, location: string) {
  return tickets
    .filter((t) => t.kind === "New order" && t.client === company && t.location === location)
    .sort((a, b) => (b.opened ?? "").localeCompare(a.opened ?? ""))[0];
}

/** Whether a ticket already has a replacement order linked to it. */
export function linkedReplacement(tickets: Ticket[], key: string) {
  return tickets.find((t) => t.kind === "New order" && t.request?.replacementFor === key);
}
export function replacementProblem(
  key: string,
  ctx: { tickets: Ticket[]; company: string; author: string; location: string; positions: number },
): string | null {
  const t = REPLACEMENT_KEY.test(key) ? ctx.tickets.find((x) => x.id === key) : undefined;
  if (!t || t.client !== ctx.company || t.author !== ctx.author || t.location !== ctx.location)
    return "Select a request eligible for replacement staffing.";
  if (replacementCapacity(t) < ctx.positions)
    return "The selected request does not have that replacement demand in this worksite.";
  if (linkedReplacement(ctx.tickets, key))
    return "A replacement order has already been linked to this request.";
  return null;
}

export const SUBMISSION_KEY = /^[A-Za-z0-9_-]{16,96}$/;
const payload = (f: OrderFields, replacementFor: string, location: string) =>
  JSON.stringify({ ...f, replacementFor, location });

/** The next free ORD number, so ids never collide with seeded or earlier orders. */
export function nextOrderId(tickets: Ticket[]) {
  const top = Math.max(
    1100,
    ...tickets.filter((t) => t.id.startsWith("ORD-")).map((t) => Number(t.id.slice(4)) || 0),
  );
  return `ORD-${top + 1}`;
}

export function submitOrder(
  f: OrderFields,
  ctx: {
    tickets: Ticket[];
    company: string;
    author: string;
    email: string;
    destination: Destination;
    replacementFor: string;
    key: string;
    now: string;
    date: string;
  },
): { problem: string } | { problem: null; value: Ticket; existing: boolean } {
  if (!SUBMISSION_KEY.test(ctx.key))
    return { problem: "Invalid submission identifier. Refresh the form and try again." };
  const body = payload(f, ctx.replacementFor, ctx.destination.location.name);
  const earlier = ctx.tickets.find((t) => t.submission?.key === ctx.key);
  if (earlier)
    return earlier.submission?.payload === body
      ? { problem: null, value: earlier, existing: true }
      : { problem: "This submission identifier belongs to a different request." };
  const problem = orderProblem(f);
  if (problem) return { problem };
  const positions = Number(f.positions.trim());
  if (ctx.replacementFor) {
    const r = replacementProblem(ctx.replacementFor, {
      tickets: ctx.tickets,
      company: ctx.company,
      author: ctx.author,
      location: ctx.destination.location.name,
      positions,
    });
    if (r) return { problem: r };
  }
  const id = nextOrderId(ctx.tickets);
  const request: OrderRequest = {
    positions,
    department: f.department.trim(),
    pay: f.pay.trim(),
    line: f.line.trim(),
    supervisor: f.supervisor.trim(),
    shift: f.shift.trim(),
    schedule: f.schedule.trim(),
    type: f.type,
    start: f.start,
    ...(f.end ? { end: f.end } : {}),
    instructions: f.instructions.trim(),
    notes: f.notes.trim(),
    ...(f.requirements.trim() ? { requirements: f.requirements.trim() } : {}),
    requesterEmail: ctx.email,
    ...(ctx.replacementFor ? { replacementFor: ctx.replacementFor } : {}),
  };
  return {
    problem: null,
    existing: false,
    value: {
      id,
      subject: f.title.trim(),
      kind: "New order",
      status: "Received",
      date: ctx.date,
      message: f.description.trim(),
      author: ctx.author,
      client: ctx.company,
      priority: "normal",
      assignee: "",
      opened: ctx.now,
      due: responseDue(ctx.now),
      order: { positions, shift: f.shift.trim() },
      request,
      location: ctx.destination.location.name,
      version: 1,
      events: [],
      deliveries: [
        {
          channel: "Email",
          to: ctx.destination.email || "Shared inbox pending verification",
          status: ctx.destination.pending ? "Recipient missing" : "Delivered",
          at: ctx.now,
        },
        { channel: "Email", to: ctx.email, status: "Delivered", at: ctx.now },
      ],
      submission: { key: ctx.key, payload: body },
    },
  };
}
