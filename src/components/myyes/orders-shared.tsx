"use client";

import { useMemo, useRef, useState, type ReactNode } from "react";
import { useStepperDraw } from "./motion";
import { CircleAlert, CircleCheck, Clock, Minus, TriangleAlert, UserRoundX } from "lucide-react";
import { toast } from "sonner";
import { NOW, type Ticket, type TicketEvent } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import {
  buildOrders,
  buildRequests,
  inScope,
  isExit,
  matchRequisition,
  ownersFor,
  relative,
  shortTitle,
  stages,
  type OrderView,
  type Stage,
  visibleWork,
} from "@/domain/orders";
import { dueState } from "@/domain/response-time";
import { draftProblems, toRequisition, type JobDraft } from "@/domain/job-draft";
import { useBackfill } from "./use-backfill";
import { endAssignments, releaseOf } from "@/domain/release";
import { applyHeadcount, headcountProblem } from "@/domain/headcount";
import { jobNo, nextJobId } from "@/domain/job-orders";
import { closeBlockers, type WorkerOutcome } from "@/domain/admin";
import { useDemo } from "./context";
import { Badge, Button, Modal } from "./primitives";
import { scopeClients, when } from "./admin-ui";

export const WEEK_START = "2026-12-06T07:00:00Z";
export const WEEK_END = "2026-12-12";
export const READ_ONLY = "Read-only for your role";
export const CONFLICT = "This request changed while you were viewing it. Reload to continue.";
export const priorities = ["urgent", "high", "normal", "low"];

/**
 * What the signed-in staff member may see: `orders` joined with their job orders, and `work`, which
 * adds associate requests, named workers and questions for the Order workspace.
 */
export function useOrders() {
  const demo = useDemo();
  const staff = demo.staff;
  const { db, tickets } = demo;
  const reqs = db.reqs;
  return useMemo(() => {
    const clients = scopeClients(db, staff);
    const branchOf = (name: string) => db.clients.find((c) => c.name === name)?.branch ?? "";
    const permitted: Record<string, string[] | undefined> = {};
    if (staff && staff.role !== "super_admin")
      for (const a of db.assignments.filter((x) => x.staff === staff.email)) {
        const name = db.clients.find((c) => c.id === a.client)?.name;
        if (name && a.locations?.length) permitted[name] = a.locations;
      }
    const all = buildOrders(tickets, reqs, branchOf, NOW);
    const names = clients.map((c) => c.name);
    const orders = all.filter((o) => inScope(o, names, permitted));
    const requests = buildRequests(tickets, branchOf, NOW).filter((o) =>
      inScope(o, names, permitted),
    );
    const work = visibleWork([...orders, ...requests], staff ?? { name: "", role: "" }).sort(
      (a, b) => b.submitted.localeCompare(a.submitted),
    );
    return {
      orders,
      work,
      all,
      clients,
      reqs,
    };
  }, [db, tickets, staff, reqs]);
}

type Ev = Pick<TicketEvent, "type" | "text" | "public">;
/** Every staff write to an order. Each one bumps the version, logs the audit trail and the order timeline. */
export function useOrderOps() {
  const demo = useDemo();
  const backfill = useBackfill();
  const staff = demo.staff;
  const write = (
    o: OrderView,
    patch: Partial<Ticket>,
    events: Ev[],
    audit: string,
    expected?: number,
    details: Record<string, unknown> = {},
  ) => {
    const current = demo.tickets.find((t) => t.id === o.id);
    if (!current || !staff) return false;
    if (expected !== undefined && (current.version ?? 1) !== expected) {
      toast.error(CONFLICT);
      return false;
    }
    demo.setTickets((all) =>
      all.map((t) =>
        t.id === o.id
          ? {
              ...t,
              ...patch,
              version: (t.version ?? 1) + 1,
              events: [
                ...(t.events ?? []),
                ...events.map((e) => ({ ...e, at: NOW, by: staff.name, staff: true })),
              ],
            }
          : t,
      ),
    );
    demo.log("admin", audit, o.id, { client: o.client, ...details });
    return true;
  };
  // Client alerts go to the person who sent the request.
  const tell = (o: OrderView, text: string, to = `/portal/requests?ticket=${o.id}`) =>
    demo.notify("client", o.client, text, to, o.requester || undefined);
  const noun = (o: OrderView) => (o.request === "New order" ? "order" : "request");
  const first = (o: OrderView) => (o.ticket?.responded ? {} : { responded: NOW });
  const me = staff?.name ?? "";
  return {
    claim: (o: OrderView, expected?: number) => {
      if (o.stage !== "Received") {
        toast.error("Only requests in Received can be claimed.");
        return false;
      }
      const ok = write(
        o,
        { assignee: o.assignee || me, status: "YES is reviewing", ...first(o) },
        [{ type: "Claimed", text: `${me} is reviewing your ${noun(o)}.`, public: true }],
        "order.claim",
        expected,
        { stage: "In review" },
      );
      if (ok) {
        tell(o, `YES is reviewing your ${noun(o)} ${o.id}: ${o.title}`);
        toast.success(`${o.id} claimed. The client was told YES is reviewing it.`);
      }
      return ok;
    },
    /** Give the request to someone. They get an alert in the portal and an email (simulated). */
    assign: (o: OrderView, name: string, reason = "", expected?: number, quiet = false) => {
      const self = name === me;
      const before = o.assignee;
      const status = o.ticket?.status;
      const email = demo.db.staff.find((x) => x.name === name)?.email ?? "";
      const ok = write(
        o,
        {
          assignee: name,
          // An owned request is in review; the response clock keeps running until someone replies.
          ...(o.stage === "Received" ? { status: "YES is reviewing" } : {}),
          ...(self
            ? {}
            : {
                deliveries: [
                  ...(o.ticket?.deliveries ?? []),
                  { channel: "Email", to: email, status: "Delivered", at: NOW },
                ],
              }),
        },
        [{ type: "Assigned", text: `Assigned to ${name}. ${reason}`.trim(), public: false }],
        "order.assign",
        expected,
        { to: name, reason },
      );
      if (ok && !self)
        demo.notify(
          "staff",
          o.client,
          `You've been assigned ${o.id} (${shortTitle(o)}, ${o.client}).`,
          o.id,
          name,
        );
      if (ok && !quiet)
        toast.success(`${o.id} assigned to ${self ? "you" : name}`, {
          ...(self
            ? {}
            : { description: `${name} was alerted in the portal and by email (simulated).` }),
          action: {
            label: "Undo",
            onClick: () =>
              write(
                o,
                { assignee: before, ...(status ? { status } : {}) },
                [
                  {
                    type: "Assignment undone",
                    text: `Returned to ${before || "Unassigned"}.`,
                    public: false,
                  },
                ],
                "order.assign_undo",
              ),
          },
        });
      return ok;
    },
    priority: (o: OrderView, value: string, reason: string, expected?: number) => {
      const before = o.priority;
      const ok = write(
        o,
        { priority: value },
        [
          {
            type: "Priority changed",
            text: `Priority changed from ${before} to ${value}. ${reason}`,
            public: false,
          },
        ],
        "order.priority",
        expected,
        { from: before, to: value, reason },
      );
      if (ok)
        toast.success(`${o.id} priority set to ${value}`, {
          action: {
            label: "Undo",
            onClick: () =>
              write(
                o,
                { priority: before },
                [
                  {
                    type: "Priority change undone",
                    text: `Priority returned to ${before}.`,
                    public: false,
                  },
                ],
                "order.priority_undo",
              ),
          },
        });
      return ok;
    },
    note: (o: OrderView, text: string, expected?: number) =>
      write(o, {}, [{ type: "Internal note", text, public: false }], "order.note", expected),
    reply: (o: OrderView, text: string, expected?: number) => {
      const ok = write(
        o,
        {
          ...first(o),
          ...(o.request !== "New order" &&
          ["Received", "Waiting on YES"].includes(o.ticket?.status ?? "")
            ? { status: "YES is reviewing" }
            : {}),
        },
        [{ type: "Public reply", text, public: true }],
        "order.reply",
        expected,
      );
      if (ok) tell(o, `YES replied to ${o.id}: ${o.title}`);
      return ok;
    },
    requestInfo: (o: OrderView, text: string, expected?: number) => {
      const ok = write(
        o,
        {
          status: "Needs your reply",
          waitingSince: NOW,
          ...first(o),
          ...(o.assignee ? {} : { assignee: me }),
        },
        [{ type: "Information requested", text, public: true }],
        "order.request_info",
        expected,
        { stage: "Needs client reply" },
      );
      if (ok) {
        tell(o, `YES needs your reply on ${o.id}: ${o.title}`);
        toast.success(`Request sent. ${o.id} now needs the client's reply.`);
      }
      return ok;
    },
    remind: (o: OrderView, expected?: number) => {
      const ok = write(
        o,
        {},
        [
          {
            type: "Reminder",
            text: `Reminder: we still need your reply before we can ${noun(o) === "order" ? "enter this order" : "finish this request"}.`,
            public: true,
          },
        ],
        "order.remind",
        expected,
      );
      if (ok) {
        tell(o, `Reminder: YES needs your reply on ${o.id}`);
        toast.success("Reminder sent to the client (simulated email)");
      }
      return ok;
    },
    record: (o: OrderView, req: Requisition, expected?: number) => {
      const ok = write(
        o,
        { status: "Intake closed", orderNumber: req.id, closed: NOW, ...first(o) },
        [
          {
            type: "Order recorded",
            text: `Avionté order ${jobNo(req.id)} recorded. Intake closed.`,
            public: true,
          },
        ],
        "order.record_number",
        expected,
        { number: req.id, stage: "Entered in Avionté" },
      );
      if (ok) {
        tell(o, `Your order ${o.id} is now Avionté order ${jobNo(req.id)}. Intake closed.`);
        toast.success(`Avionté order ${jobNo(req.id)} recorded. Intake closed.`);
      }
      return ok;
    },
    /** Keep staff changes to the job order without approving it. */
    saveDraft: (o: OrderView, draft: Partial<JobDraft>, expected?: number) => {
      const ok = write(
        o,
        { draft },
        [{ type: "Job order draft saved", text: "Draft saved, not yet approved.", public: false }],
        "order.draft",
        expected,
      );
      if (ok) toast.success("Draft saved");
      return ok;
    },
    /** Create the job order in Avionté (simulated) and link it to the request. */
    approve: (
      o: OrderView,
      values: JobDraft,
      draft: Partial<JobDraft>,
      expected?: number,
    ): string | null => {
      const t = o.ticket;
      if (!t || Object.keys(draftProblems(values)).length) return null;
      const id = nextJobId(demo.db.reqs);
      const ok = write(
        o,
        { status: "Intake closed", orderNumber: id, closed: NOW, draft, ...first(o) },
        [
          {
            type: "Job order created",
            text: `Job order ${jobNo(id)} created in Avionté. Intake closed.`,
            public: true,
          },
        ],
        "order.create_job",
        expected,
        { number: id, stage: "Entered in Avionté" },
      );
      if (!ok) return null;
      demo.setDb((d) => ({ ...d, reqs: [toRequisition(values, t, id, NOW), ...d.reqs] }));
      tell(
        o,
        `Your order ${o.id} is now job order ${jobNo(id)}. Recruiting can start.`,
        `/portal/orders/${jobNo(id)}`,
      );
      return id;
    },
    /** Approve a headcount change: the job order takes the new number (simulated). */
    headcount: (o: OrderView, stopPostings: boolean, expected?: number) => {
      const h = o.ticket?.headcount;
      const req = demo.db.reqs.find((r) => r.id === h?.order);
      if (!h || !req || headcountProblem(req, h.to)) return false;
      const ok = write(
        o,
        {
          status: "Closed",
          closed: NOW,
          headcount: { ...h, from: req.positions, stopPostings },
          ...first(o),
        },
        [
          {
            type: "Headcount updated",
            text: `${jobNo(req.id)} now asks for ${h.to} associates (was ${req.positions}).${stopPostings ? " Job postings stopped." : ""}`,
            public: true,
          },
        ],
        "order.headcount",
        expected,
        { number: req.id, from: req.positions, to: h.to, stopPostings },
      );
      if (!ok) return false;
      demo.setDb((d) => ({
        ...d,
        reqs: d.reqs.map((r) => (r.id === req.id ? applyHeadcount(r, h.to, stopPostings) : r)),
      }));
      tell(
        o,
        `${jobNo(req.id)} now asks for ${h.to} associates (was ${req.positions}).`,
        `/portal/orders/${jobNo(req.id)}`,
      );
      toast.success(`${jobNo(req.id)} updated to ${h.to} positions. The client was notified.`);
      return true;
    },
    renumber: (o: OrderView, req: Requisition, reason: string, expected?: number) => {
      const ok = write(
        o,
        { orderNumber: req.id },
        [
          {
            type: "Order number corrected",
            text: `Avionté order number corrected from ${o.req ? jobNo(o.req.id) : "none"} to ${jobNo(req.id)}. ${reason}`,
            public: false,
          },
        ],
        "order.correct_number",
        expected,
        { from: o.req?.id, to: req.id, reason },
      );
      if (ok) toast.success(`Order number corrected to ${jobNo(req.id)}`);
      return ok;
    },
    stop: (o: OrderView, status: "Declined" | "Cancelled", reason: string, expected?: number) => {
      const ok = write(
        o,
        { status, closed: NOW },
        [{ type: status, text: reason, public: true }],
        status === "Declined" ? "order.decline" : "order.cancel",
        expected,
        { reason, stage: status },
      );
      if (ok) {
        tell(o, `${o.id} was ${status.toLowerCase()}: ${o.title}`);
        toast.success(`${o.id} ${status.toLowerCase()}. The client was told why.`);
      }
      return ok;
    },
    reopen: (o: OrderView, reason: string, expected?: number) => {
      const ok = write(
        o,
        { status: "YES is reviewing", ...(o.assignee ? {} : { assignee: me }) },
        [
          {
            type: "Reopened",
            text: `YES reopened this ${noun(o)} and is reviewing it.`,
            public: true,
          },
          { type: "Reopen reason", text: reason, public: false },
        ],
        "order.reopen",
        expected,
        { reason, stage: "In review" },
      );
      if (ok) {
        tell(o, `YES reopened your ${noun(o)} ${o.id}`);
        toast.success(`${o.id} reopened`);
      }
      return ok;
    },
    correct: (o: OrderView, field: string, value: string, reason: string, expected?: number) => {
      const t = o.ticket;
      if (!t) return false;
      const from =
        field === "Job title" || field === "Subject"
          ? t.subject
          : field === "Brief description" || field === "Message"
            ? t.message
            : (t.request?.department ?? "");
      const ok = write(
        o,
        {
          ...(field === "Job title" || field === "Subject"
            ? { subject: value }
            : field === "Brief description" || field === "Message"
              ? { message: value }
              : t.request
                ? { request: { ...t.request, department: value } }
                : {}),
          corrections: [...(t.corrections ?? []), { field, from, to: value, by: me, at: NOW }],
        },
        [
          { type: "Field corrected", text: `${field} corrected to “${value}”.`, public: true },
          { type: "Correction reason", text: reason, public: false },
        ],
        "order.correct_field",
        expected,
        { field, from, to: value, reason },
      );
      if (ok) {
        tell(o, `YES corrected the ${field.toLowerCase()} on ${o.id}`);
        toast.success(`${field} corrected`);
      }
      return ok;
    },
    /** Finish a request that is not an order. Named workers keep what is left of the need. */
    complete: (o: OrderView, text: string, expected?: number) => {
      const ok = write(
        o,
        {
          status: "Closed",
          closed: NOW,
          ...first(o),
          ...(o.request === "Named workers" ? { disposition: text } : {}),
        },
        [{ type: "Completed", text: text || "YES completed this request.", public: true }],
        "ticket.resolve",
        expected,
      );
      const t = o.ticket;
      const r =
        ok && t && o.request === "Removal" ? releaseOf(t, demo.db.associates, demo.tickets) : null;
      if (r) {
        const req = demo.db.reqs.find((x) => x.id === r.order);
        // The release form asks about replacements; the general form leaves it to the order's setting.
        const auto = Boolean(req?.keepFilled) && !t?.release && !r.replace;
        const people = demo.db.associates.filter((a) => r.associates.includes(a.id));
        demo.setDb((d) => ({
          ...d,
          ...endAssignments(d, r.order, r.associates, auto ? people.length : r.replace, NOW),
        }));
        if (req && auto)
          backfill(
            req,
            people.map((a) => a.name),
          );
      }
      if (ok) {
        tell(o, `${o.id} was completed: ${o.title}`);
        toast.success(`${o.id} completed. The client was notified.`);
      }
      return ok;
    },
    /** Tick or untick a step of the request's checklist. */
    check: (o: OrderView, step: string, on: boolean, expected?: number) =>
      write(
        o,
        {
          checks: on
            ? [...(o.ticket?.checks ?? []), step]
            : (o.ticket?.checks ?? []).filter((x) => x !== step),
        },
        [{ type: on ? "Step done" : "Step reopened", text: step, public: false }],
        "ticket.checklist",
        expected,
        { step, done: on },
      ),
    outcome: (
      o: OrderView,
      name: string,
      outcome: WorkerOutcome,
      placement: string,
      expected?: number,
    ) => {
      const ok = write(
        o,
        {
          workers: (o.ticket?.workers ?? []).map((w) =>
            w.name === name
              ? { name, outcome, ...(outcome === "confirmed_assignment" ? { placement } : {}) }
              : w,
          ),
        },
        [
          {
            type: "Worker outcome",
            text: `${name}: ${outcome.replaceAll("_", " ")}${outcome === "confirmed_assignment" ? ` (placement ${placement})` : ""}`,
            public: false,
          },
        ],
        "ticket.worker_outcome",
        expected,
      );
      if (ok) toast.success("Worker outcome updated");
      return ok;
    },
    refer: (o: OrderView, expected?: number) => {
      const ok = write(
        o,
        { referred: true },
        [
          {
            type: "Referred to Finance",
            text: "Billing question referred to Finance.",
            public: false,
          },
        ],
        "ticket.refer_finance",
        expected,
      );
      if (ok) toast.success("Email sent (simulated)");
      return ok;
    },
    delivery: (o: OrderView, index: number, mode: "Retry" | "Reconcile", inbox: string) => {
      const d = o.ticket?.deliveries?.[index];
      if (!d) return false;
      const deliveries = (o.ticket?.deliveries ?? []).map((x, i) =>
        i === index
          ? mode === "Retry"
            ? { ...x, status: "Delivered", at: NOW }
            : { ...x, to: inbox, status: "Home-branch shared inbox", at: NOW }
          : x,
      );
      const ok = write(
        o,
        { deliveries },
        [
          {
            type: mode === "Retry" ? "Delivery retried" : "Delivery reconciled",
            text:
              mode === "Retry"
                ? `${d.channel} to ${d.to} sent again.`
                : `No recipient was on file, so the notification went to ${inbox}.`,
            public: false,
          },
        ],
        mode === "Retry" ? "order.retry_delivery" : "order.reconcile_delivery",
      );
      if (ok) toast.success("Email sent (simulated)");
      return ok;
    },
  };
}

const stageTone: Record<Stage, string> = {
  Received: "intake",
  "In review": "intake",
  "Needs client reply": "waiting",
  "Entered in Avionté": "entered",
  Sourcing: "progress",
  Filling: "progress",
  Filled: "done",
  Closed: "closed",
  Declined: "stopped",
  Cancelled: "closed",
};
export function StagePill({ stage }: { stage: Stage }) {
  return (
    <span className={`stage-pill stage-${stageTone[stage]}`}>
      <i aria-hidden="true" />
      {stage}
    </span>
  );
}
export function RiskChips({ risks, max }: { risks: string[]; max?: number }) {
  if (!risks.length) return null;
  const shown = max ? risks.slice(0, max) : risks;
  return (
    <span className="risk-chips">
      {shown.map((r) => (
        <span key={r} className="risk-chip">
          {r}
        </span>
      ))}
      {risks.length > shown.length && (
        <span className="risk-chip" title={risks.slice(shown.length).join(", ")}>
          +{risks.length - shown.length} more
        </span>
      )}
    </span>
  );
}
const DUE_ICON = {
  green: Clock,
  yellow: TriangleAlert,
  red: CircleAlert,
  done: CircleCheck,
  none: Minus,
};
/** Response countdown with its traffic light. The label and icon carry the meaning, not colour. */
export function DueBadge({ o }: { o: Pick<OrderView, "ticket"> }) {
  if (!o.ticket) return <span className="muted">—</span>;
  const { light, label } = dueState(o.ticket, NOW);
  const Icon = DUE_ICON[light];
  return (
    <span
      className={`due due-${light}`}
      title={o.ticket.due ? `First response due ${when(o.ticket.due)}` : undefined}
    >
      <Icon size={13} aria-hidden="true" />
      {label}
    </span>
  );
}
/** Owner avatar and name, or an amber "Unassigned" with an icon. */
export function Owner({ name }: { name: string }) {
  return name ? (
    <span className="owner">
      <Initials name={name} />
      {name}
    </span>
  ) : (
    <span className="owner owner-none">
      <UserRoundX size={14} aria-hidden="true" />
      Unassigned
    </span>
  );
}
export const priorityTone = (p: string) =>
  p === "urgent" ? "rose" : p === "high" ? "amber" : "neutral";
export const PriorityChip = ({ value }: { value: string }) => (
  <Badge tone={priorityTone(value)}>{value[0]?.toUpperCase() + value.slice(1)}</Badge>
);
/** A relative time; the full Mountain Time stamp shows on hover. */
export function Rel({ at }: { at: string }) {
  return (
    <time dateTime={at} title={`${when(at)}${at.length > 10 ? "" : " · America/Denver"}`}>
      {relative(at, NOW)}
    </time>
  );
}
export function Initials({ name }: { name: string }) {
  return name ? (
    <span className="avatar avatar-small" title={name} aria-label={`Assigned to ${name}`}>
      {name
        .split(" ")
        .map((n) => n[0])
        .join("")}
    </span>
  ) : (
    <span className="avatar avatar-small avatar-empty" title="Unassigned" aria-label="Unassigned">
      <UserRoundX size={13} aria-hidden="true" />
    </span>
  );
}
export function FillBar({ o, label = true }: { o: OrderView; label?: boolean }) {
  const pct = o.positions > 0 ? Math.min(100, Math.round((o.filled / o.positions) * 100)) : 0;
  return (
    <span className="fill-bar">
      {label && (
        <span>{o.req ? `${o.filled} of ${o.positions} filled` : `${o.positions} requested`}</span>
      )}
      <i
        role="progressbar"
        aria-label="Positions filled"
        aria-valuemin={0}
        aria-valuemax={o.positions}
        aria-valuenow={o.filled}
      >
        <b style={{ width: `${pct}%` }} />
      </i>
    </span>
  );
}
export function Stepper({ stage }: { stage: Stage }) {
  const at = stages.indexOf(stage as (typeof stages)[number]);
  const ref = useRef<HTMLOListElement>(null);
  useStepperDraw(ref);
  return (
    <ol className="stage-stepper" aria-label="Order stage" ref={ref}>
      {stages.map((s, i) => (
        <li
          key={s}
          className={isExit(stage) ? "todo" : i < at ? "done" : i === at ? "current" : "todo"}
          {...(i === at ? { "aria-current": "step" as const } : {})}
        >
          <i aria-hidden="true">{String(i + 1).padStart(2, "0")}</i>
          <span>{s}</span>
        </li>
      ))}
      {isExit(stage) && (
        <li className="current stopped" aria-current="step">
          <i aria-hidden="true">×</i>
          <span>{stage}</span>
        </li>
      )}
    </ol>
  );
}
export const orderLabel = (o: OrderView) => (o.ticket ? o.id : jobNo(o.req?.id ?? ""));

export type DialogKind =
  | "assign"
  | "priority"
  | "note"
  | "info"
  | "record"
  | "renumber"
  | "decline"
  | "cancel"
  | "reopen"
  | "correct"
  | "complete";
const copy: Record<DialogKind, { title: string; field: string; submit: string; hint?: string }> = {
  assign: { title: "Assign or transfer", field: "Note for them (optional)", submit: "Assign" },
  priority: { title: "Change priority", field: "Reason", submit: "Change priority" },
  note: { title: "Add internal note", field: "Note (staff only)", submit: "Save note" },
  info: {
    title: "Request information",
    field: "Message to the client",
    submit: "Send request",
    hint: "The client sees this message and the request moves to Needs client reply.",
  },
  record: {
    title: "Record Avionté order number",
    field: "Avionté order number",
    submit: "Confirm and close intake",
  },
  renumber: {
    title: "Correct Avionté order number",
    field: "Correct Avionté order number",
    submit: "Save correction",
  },
  decline: {
    title: "Decline",
    field: "Reason shown to the client",
    submit: "Decline",
  },
  cancel: {
    title: "Cancel request",
    field: "Reason shown to the client",
    submit: "Cancel request",
  },
  reopen: { title: "Reopen", field: "Reason", submit: "Reopen" },
  correct: { title: "Correct a field", field: "Reason", submit: "Save correction" },
  complete: {
    title: "Mark completed",
    field: "Closing note to the client (optional)",
    submit: "Mark completed",
  },
};
/** One dialog for every order action. Several orders may be passed for assign, priority and note. */
export function OrderDialog({
  kind,
  orders,
  expected,
  onClose,
  onDone,
}: {
  kind: DialogKind | null;
  orders: OrderView[];
  expected?: number;
  onClose: () => void;
  onDone?: () => void;
}) {
  return (
    <Modal title={kind ? copy[kind].title : ""} open={Boolean(kind)} onClose={onClose}>
      {kind && orders.length > 0 && (
        <DialogForm
          key={kind}
          kind={kind}
          orders={orders}
          {...(expected !== undefined ? { expected } : {})}
          onClose={onClose}
          {...(onDone ? { onDone } : {})}
        />
      )}
    </Modal>
  );
}
function DialogForm({
  kind,
  orders,
  expected,
  onClose,
  onDone,
}: {
  kind: DialogKind;
  orders: OrderView[];
  expected?: number;
  onClose: () => void;
  onDone?: () => void;
}) {
  const demo = useDemo();
  const ops = useOrderOps();
  const { all, reqs } = useOrders();
  const one = orders[0]!;
  const assignable = orders
    .map((o) =>
      ownersFor(
        demo.db.staff,
        demo.db.assignments,
        demo.db.clients.find((c) => c.name === o.client),
        demo.staff?.name,
      ),
    )
    .reduce((a, b) => a.filter((x) => b.includes(x)));
  const isOrder = one.request === "New order";
  const fields = isOrder
    ? ["Job title", "Brief description", "Department"]
    : ["Subject", "Message"];
  const [text, setText] = useState("");
  const [choice, setChoice] = useState(
    kind === "assign"
      ? (assignable.find((s) => s.name !== one.assignee)?.name ?? "")
      : kind === "priority"
        ? one.priority
        : "",
  );
  const [field, setField] = useState(fields[0]!);
  const [value, setValue] = useState(one.title);
  const [number, setNumber] = useState("");
  const numbered = kind === "record" || kind === "renumber";
  const linked = all
    .filter((o) => o.id !== one.id && o.ticket?.orderNumber)
    .map((o) => o.req?.id ?? "");
  const match = numbered ? matchRequisition(number, one.client, reqs, linked) : null;
  const current = (f: string) =>
    f === "Job title" || f === "Subject"
      ? one.title
      : f === "Brief description" || f === "Message"
        ? (one.ticket?.message ?? "")
        : (one.ticket?.request?.department ?? "");
  const needsText = kind !== "record";
  const named = kind === "complete" && one.request === "Named workers";
  const blockers = kind === "complete" && one.ticket ? closeBlockers(one.ticket, text) : [];
  const submit = () => {
    const body = text.trim();
    const run = (o: OrderView) => {
      switch (kind) {
        case "assign":
          return ops.assign(o, choice, body, expected, orders.length > 1);
        case "priority":
          return ops.priority(o, choice, body, expected);
        case "note":
          return ops.note(o, body, expected);
        case "info":
          return ops.requestInfo(o, body, expected);
        case "record":
          return match?.ok ? ops.record(o, match.req, expected) : false;
        case "renumber":
          return match?.ok ? ops.renumber(o, match.req, body, expected) : false;
        case "decline":
          return ops.stop(o, "Declined", body, expected);
        case "cancel":
          return ops.stop(o, "Cancelled", body, expected);
        case "reopen":
          return ops.reopen(o, body, expected);
        case "correct":
          return ops.correct(o, field, value.trim(), body, expected);
        case "complete":
          return ops.complete(o, body, expected);
      }
    };
    const done = orders.map(run).filter(Boolean).length;
    if (done > 1 && kind === "assign")
      toast.success(`${done} requests assigned to ${choice}`, {
        description: `${choice} was alerted in the portal and by email (simulated).`,
      });
    if (done && kind === "note")
      toast.success(done === 1 ? "Internal note saved" : `Internal note added to ${done} requests`);
    if (done) onDone?.();
    onClose();
  };
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <p className="dialog-target">
        {orders.length === 1
          ? `${orderLabel(one)} · ${one.title} · ${one.client}`
          : `${orders.length} requests selected`}
      </p>
      {copy[kind].hint && <p>{copy[kind].hint}</p>}
      {kind === "assign" && (
        <label>
          Assign to
          <select value={choice} onChange={(e) => setChoice(e.target.value)} required>
            {assignable.map((s) => (
              <option key={s.email}>{s.name}</option>
            ))}
          </select>
        </label>
      )}
      {kind === "priority" && (
        <label>
          Priority
          <select value={choice} onChange={(e) => setChoice(e.target.value)}>
            {priorities.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </label>
      )}
      {kind === "correct" && (
        <>
          <label>
            Field
            <select
              value={field}
              onChange={(e) => {
                setField(e.target.value);
                setValue(current(e.target.value));
              }}
            >
              {fields.map((f) => (
                <option key={f}>{f}</option>
              ))}
            </select>
          </label>
          <label>
            Corrected value
            <input
              required
              maxLength={200}
              value={value}
              onChange={(e) => setValue(e.target.value)}
            />
          </label>
        </>
      )}
      {numbered && (
        <>
          <label>
            {copy[kind].field}
            <input
              required
              inputMode="numeric"
              autoComplete="off"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
              aria-describedby="req-match"
            />
          </label>
          <div id="req-match" aria-live="polite">
            {number.trim().length === 0 ? (
              <p className="muted">
                Enter the number from Avionté. It must be an open requisition for {one.client}.
              </p>
            ) : match?.ok ? (
              <div className="req-preview">
                <small>Matched requisition</small>
                <strong>
                  {jobNo(match.req.id)} · {match.req.title}
                </strong>
                <span>
                  {match.req.positions} position{match.req.positions === 1 ? "" : "s"} ·{" "}
                  {match.req.location} · {match.req.client}
                </span>
              </div>
            ) : (
              <p className="field-error" role="alert">
                {match?.error}
              </p>
            )}
          </div>
          {kind === "record" && (
            <p className="muted">
              Confirming closes the intake. The client sees “Intake closed”, and Fulfillment and
              Pipeline start filling in from Avionté.
            </p>
          )}
        </>
      )}
      {blockers.length > 0 && (
        <ul className="blocker-list">
          {blockers.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      )}
      {needsText && (
        <label>
          {kind === "renumber"
            ? "Reason"
            : named
              ? "Disposition of remaining staffing need"
              : copy[kind].field}
          <textarea
            required={kind !== "assign" && (kind !== "complete" || named)}
            minLength={3}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </label>
      )}
      <div className="form-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button
          primary
          type="submit"
          disabled={
            (numbered && !match?.ok) || (kind === "assign" && !choice) || blockers.length > 0
          }
        >
          {copy[kind].submit}
        </Button>
      </div>
    </form>
  );
}
/** A small action menu that closes on Escape, on choosing an item, or on a click elsewhere. */
export function Menu({
  label,
  items,
}: {
  label: ReactNode;
  items: { text: string; run: () => void; disabled?: boolean; title?: string; danger?: boolean }[];
}) {
  const [open, setOpen] = useState(false);
  return (
    <div
      className="order-menu"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOpen(false);
      }}
      onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
    >
      <button
        type="button"
        className="action"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        {label}
      </button>
      {open && (
        <div role="menu" aria-label="More actions">
          {items.map((i) => (
            <button
              key={i.text}
              type="button"
              role="menuitem"
              disabled={i.disabled}
              title={i.title}
              className={i.danger ? "danger" : ""}
              onClick={() => {
                setOpen(false);
                i.run();
              }}
            >
              {i.text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
