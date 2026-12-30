"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, CircleCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/api/platform";
import {
  assignOrder,
  cancelOrder,
  claimOrder,
  confirmNotCreated,
  declineOrder,
  orderOwnersOptions,
  recordJobNumber,
  replyToClient,
  requestInformation,
  setOrderPriority,
  staffOrderKey,
  staffOrderOptions,
  staffOrdersKey,
} from "@/api/staff-orders";
import { eventLabel } from "@/domain/client-orders";
import {
  MESSAGES,
  NEXT_STEP,
  orderRequestId,
  PRIORITIES,
  splitEvents,
  type StaffOrderDetail,
} from "@/domain/staff-orders";
import { requestKey } from "@/domain/request-contract";
import { Link } from "@/lib/navigation";
import { OrderPage } from "./admin-orders";
import { when } from "./admin-ui";
import { useDemo } from "./context";
import { Menu, PriorityChip } from "./orders-shared";
import { Badge, Button, Modal } from "./primitives";
import { StaffJobDraft } from "./staff-job-draft";
import { StaffRequestPage } from "./staff-request-detail";
import { Problem, RequestStatusPill, ResponseDue, sentence } from "./staff-orders";
import { Loaded } from "./use-orders";

/** `/admin/orders/$id`: an order or a request from the platform, or one from the sample data. */
export function WorkspaceItem({ id }: { id: string }) {
  const request = orderRequestId(id);
  const other = requestKey(id);
  if (other) return <StaffRequestPage key={other} id={other} />;
  return request === null ? <OrderPage id={id} /> : <StaffOrderPage key={request} id={request} />;
}

function StaffOrderPage({ id }: { id: number }) {
  const { staff, tickets } = useDemo();
  const email = staff?.email ?? "";
  const order = useQuery({
    ...staffOrderOptions(email, id),
    refetchInterval: (query) => (query.state.data?.requestStatus === "creating" ? 3000 : false),
  });
  // The platform answers the same for an order that is missing and one at a client not covered.
  const missing = order.error instanceof ApiError && order.error.status === 404;
  // Sample requests still create ORD numbers of their own. A real order always comes first.
  if (missing && tickets.some((t) => t.id === `ORD-${id}`)) return <OrderPage id={`ORD-${id}`} />;
  return (
    <>
      <Link className="back-link" to="/admin/orders">
        <ArrowLeft size={14} /> Order workspace
      </Link>
      {missing ? (
        <div className="panel order-missing" role="alert">
          <h2>ORD-{id} was not found</h2>
          <p>Check the number. It may also belong to a client you do not cover.</p>
        </div>
      ) : (
        <Loaded query={order}>{(o) => <Detail o={o} email={email} />}</Loaded>
      )}
    </>
  );
}

/** Runs one change. Only one can run at a time, because each needs the latest version. */
export type Act = (run: () => Promise<StaffOrderDetail>, done: string, after?: () => void) => void;
type DialogKind = "decline" | "cancel" | "number" | "not_created";

function Detail({ o, email }: { o: StaffOrderDetail; email: string }) {
  const cache = useQueryClient();
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const may = (action: string) => o.actions.includes(action);
  const change = useMutation({
    mutationFn: ({ run }: { run: () => Promise<StaffOrderDetail>; done: string }) => run(),
    onSuccess: (next, { done }) => {
      cache.setQueryData(staffOrderKey(email, o.id), next);
      toast.success(done);
    },
    // A refusal can mean the order changed, so everything is read again either way. Waiting for it
    // keeps the buttons off until the new version is known.
    onSettled: () => cache.invalidateQueries({ queryKey: staffOrdersKey(email) }),
  });
  const act: Act = (run, done, after) => {
    if (!change.isPending) change.mutate({ run, done }, { onSuccess: () => after?.() });
  };
  const open = (kind: DialogKind) => () => {
    change.reset();
    setDialog(kind);
  };
  const item = (text: string, kind: DialogKind, action: string, danger = false) =>
    may(action) ? [{ text, run: open(kind), disabled: change.isPending, danger }] : [];
  const menu = [
    ...item(
      o.jobNumber === null ? "Record job number" : "Correct job number",
      "number",
      "record_job_number",
    ),
    ...item("Decline", "decline", "decline", true),
    ...item("Cancel request", "cancel", "cancel", true),
  ];
  return (
    <article className="order-detail full" aria-label={`Order ${o.key}`}>
      <header className="order-head">
        <div className="order-title">
          <div>
            <h2>{o.title}</h2>
            <p>{[o.client.name, o.site?.name].filter(Boolean).join(" · ")}</p>
          </div>
          <div className="order-head-actions">
            {menu.length > 0 && (
              <Menu
                label={
                  <>
                    More <ChevronDown size={13} />
                  </>
                }
                items={menu}
              />
            )}
          </div>
        </div>
        <div className="order-chips">
          <span className="id-chip">ORD-{o.id}</span>
          {o.jobNumber !== null && <span className="id-chip">JO-{o.jobNumber}</span>}
          <RequestStatusPill status={o.requestStatus} />
          <ResponseDue
            o={{
              respondBy: o.respondBy,
              firstResponseAt: o.firstResponseAt,
              status: o.requestStatus,
            }}
          />
          {!may("set_priority") && <PriorityChip value={o.priority} />}
          {change.isPending && (
            <LoaderCircle size={15} className="spin" role="status" aria-label="Saving" />
          )}
        </div>
        <div className="orders-filters">
          <OwnerPicker o={o} email={email} busy={change.isPending} act={act} />
          {may("set_priority") && (
            <label className="filter-field">
              <span>Priority</span>
              <select
                value={o.priority}
                disabled={change.isPending}
                onChange={(e) => {
                  const next = PRIORITIES.find((p) => p === e.target.value);
                  if (next)
                    act(() => setOrderPriority(o.id, o.version, next), `Priority set to ${next}`);
                }}
              >
                {PRIORITIES.map((p) => (
                  <option key={p} value={p}>
                    {sentence(p)}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        {may("claim") && (
          <div className="unowned-line">
            <TriangleAlert size={15} aria-hidden="true" />
            No one owns this order yet.
            <Button
              primary
              disabled={change.isPending}
              onClick={() => act(() => claimOrder(o.id, o.version), "Order claimed")}
            >
              Claim
            </Button>
          </div>
        )}
        {!dialog && <Problem error={change.error} />}
      </header>
      <div className="work-columns">
        <div className="work-main">
          <RequestCard o={o} />
          <Conversation o={o} busy={change.isPending} act={act} />
          <section className="order-card" aria-label="History">
            <h3>History</h3>
            <ol className="tracker-activity">
              {splitEvents(o.events).history.map((e, i) => (
                <li key={i}>
                  <div className="history-head">
                    <strong>{eventLabel(e.type)}</strong>
                    {!e.isPublic && <Badge tone="amber">Staff only</Badge>}
                  </div>
                  {e.message && <p>{e.message}</p>}
                  <small>{[when(e.at), e.by].filter(Boolean).join(" · ")}</small>
                </li>
              ))}
            </ol>
          </section>
        </div>
        <div className="work-side">
          <section className="order-card callout" aria-label="Next step">
            <h3>Next step</h3>
            <p>{NEXT_STEP[o.requestStatus]}</p>
            {may("confirm_not_created") && (
              <div className="form-actions">
                <Button onClick={open("number")}>Record job number</Button>
                <Button onClick={open("not_created")}>It was not created</Button>
              </div>
            )}
          </section>
          {o.jobNumber !== null && (
            <section className="order-card linked-job" aria-label="Avionté job order">
              <p className="linked-job-head">
                <CircleCheck size={18} aria-hidden="true" />
                <strong>
                  JO-{o.jobNumber} is linked to ORD-{o.id}
                </strong>
              </p>
              <p>The client now follows this order under its job number.</p>
              <dl className="request-grid">
                <div>
                  <dt>Position</dt>
                  <dd>{o.title}</dd>
                </div>
                <div>
                  <dt>Openings</dt>
                  <dd>
                    {o.filled} of {o.requested} filled, {o.open} open
                  </dd>
                </div>
              </dl>
            </section>
          )}
          {may("edit_draft") && (
            <StaffJobDraft
              o={o}
              email={email}
              busy={change.isPending}
              act={act}
              onManual={may("record_job_number") ? open("number") : undefined}
            />
          )}
        </div>
      </div>
      <ActionDialog
        key={dialog ?? "none"}
        kind={dialog}
        o={o}
        busy={change.isPending}
        problem={<Problem error={change.error} />}
        act={act}
        onClose={() => {
          setDialog(null);
          change.reset();
        }}
      />
    </article>
  );
}

function OwnerPicker({
  o,
  email,
  busy,
  act,
}: {
  o: StaffOrderDetail;
  email: string;
  busy: boolean;
  act: Act;
}) {
  const allowed = o.actions.includes("assign");
  const owners = useQuery({ ...orderOwnersOptions(email, o.id), enabled: allowed });
  if (!allowed) return <p>Owner: {o.assignee?.name ?? "Unassigned"}</p>;
  const people = owners.data ?? [];
  const current = o.assignee;
  return (
    <>
      <label className="filter-field">
        <span>Owner</span>
        <select
          value={current?.id ?? ""}
          disabled={busy || !owners.data}
          onChange={(e) => {
            const person = people.find((p) => p.id === Number(e.target.value));
            if (person)
              act(() => assignOrder(o.id, o.version, person.id), `Assigned to ${person.name}`);
          }}
        >
          {!current && <option value="">Unassigned</option>}
          {current && !people.some((p) => p.id === current.id) && (
            <option value={current.id}>{current.name}</option>
          )}
          {people.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </label>
      <Problem error={owners.error} />
    </>
  );
}

const answered = (value: boolean | null) =>
  value === null ? "Not answered" : value ? "Yes" : "No";

function RequestCard({ o }: { o: StaffOrderDetail }) {
  const r = o.request;
  const hours = [r.shiftStart, r.shiftEnd].filter(Boolean).join(" to ");
  const rows: [string, string][] = [
    ["Job title", r.title],
    ["Associates needed", String(r.positions)],
    ["Shift", [r.shift, hours].filter(Boolean).join(", ")],
    ["Schedule", r.schedule],
    ["Start date", when(r.startDate, false)],
    ["End date", r.endDate ? when(r.endDate, false) : "Open-ended"],
    ["Type", r.orderType ?? ""],
    ["Pay", r.pay],
    ["Department", r.department],
    ["Line", r.line],
    ["Reporting supervisor", r.supervisor],
    ["Background check", answered(r.backgroundCheck)],
    ["Drug test", answered(r.drugTest)],
    ["Resume", answered(r.resume)],
    ["Spanish", answered(r.spanish)],
    ["Description", r.description],
    ["Special instructions", r.instructions],
    ["Other notes", r.notes],
    ["Requester", [o.requester.name, o.requester.email].filter(Boolean).join(" · ")],
  ];
  return (
    <section className="order-card" aria-label="Client request">
      <h3>Client request</h3>
      <p className="muted">
        From {o.requester.name || "the client"}. The client's own answers stay as they were sent.
      </p>
      <dl className="request-grid">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value || "Not provided"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

type Mode = "reply" | "info" | "note";
const MODES: Record<Mode, { label: string; hint: string; foot: string; send: string }> = {
  reply: {
    label: "Public reply",
    hint: "Reply to the client…",
    foot: "The client sees this reply.",
    send: "Send reply",
  },
  info: {
    label: "Request information",
    hint: "What do you need from the client?",
    foot: "The client sees this. The order waits for their answer.",
    send: "Send request",
  },
  note: {
    label: "Internal note",
    hint: "Only visible to YES…",
    foot: "Only YES staff see this.",
    send: "Add note",
  },
};

function Conversation({ o, busy, act }: { o: StaffOrderDetail; busy: boolean; act: Act }) {
  const [mode, setMode] = useState<Mode>("reply");
  const [text, setText] = useState("");
  const may = (id: Mode) => o.actions.includes(id === "info" ? "request_information" : "reply");
  // The order may leave the state that allows a question while this is open.
  const shown = may(mode) ? mode : "reply";
  const { messages } = splitEvents(o.events);
  const send = () => {
    const body = text.trim();
    const done = () => setText("");
    if (shown === "info")
      act(() => requestInformation(o.id, o.version, body), "Sent to the client", done);
    else
      act(
        () => replyToClient(o.id, o.version, body, shown === "note"),
        shown === "note" ? "Internal note saved" : "Reply saved",
        done,
      );
  };
  return (
    <section className="order-card" aria-label="Conversation">
      <h3>Conversation</h3>
      {messages.length ? (
        <ol className="thread">
          {messages.map((e, i) => {
            const { from, label } = MESSAGES[e.type]!;
            return (
              <li
                key={i}
                className={from === "staff" ? "staff-note" : from === "yes" ? "from-yes" : ""}
              >
                <div>
                  <strong>{e.by ?? (from === "client" ? o.client.name : "YES")}</strong>
                  <span>{label}</span>
                  {from === "staff" && <Badge tone="amber">Staff only</Badge>}
                  <time dateTime={e.at}>{when(e.at)}</time>
                </div>
                <p>{e.message}</p>
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="muted">No messages yet.</p>
      )}
      {may("reply") && (
        <form
          className="composer"
          onSubmit={(e) => {
            e.preventDefault();
            if (text.trim()) send();
          }}
        >
          <div className="composer-top">
            <div className="segmented" role="group" aria-label="Message type">
              {(Object.keys(MODES) as Mode[]).map((id) => (
                <button
                  key={id}
                  type="button"
                  className={shown === id ? "active" : ""}
                  aria-pressed={shown === id}
                  disabled={!may(id)}
                  onClick={() => setMode(id)}
                >
                  {MODES[id].label}
                </button>
              ))}
            </div>
          </div>
          <textarea
            aria-label={MODES[shown].label}
            className={shown === "note" ? "note-mode" : ""}
            placeholder={MODES[shown].hint}
            maxLength={2000}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <div className="composer-foot">
            <small>{MODES[shown].foot}</small>
            <Button primary type="submit" disabled={busy || !text.trim()}>
              {MODES[shown].send}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}

const DIALOGS: Record<DialogKind, { title: string; label: string; submit: string }> = {
  decline: {
    title: "Decline this order",
    label: "Reason, which the client sees",
    submit: "Decline order",
  },
  cancel: {
    title: "Cancel this request",
    label: "Reason, which the client sees",
    submit: "Cancel request",
  },
  number: {
    title: "Avionté job number",
    label: "Reason for the correction, for staff only",
    submit: "Save job number",
  },
  not_created: {
    title: "The job order was not created",
    label: "What did you check in Avionté? For staff only",
    submit: "Confirm it is not in Avionté",
  },
};

function ActionDialog({
  kind,
  o,
  busy,
  problem,
  act,
  onClose,
}: {
  kind: DialogKind | null;
  o: StaffOrderDetail;
  busy: boolean;
  problem: ReactNode;
  act: Act;
  onClose: () => void;
}) {
  const [message, setMessage] = useState("");
  const [number, setNumber] = useState("");
  if (!kind) return null;
  const { title, label, submit } = DIALOGS[kind];
  const text = message.trim();
  const correcting = o.jobNumber !== null;
  const needsText = kind !== "number" || correcting;
  const job = /^[1-9]\d{0,9}$/.test(number.trim()) ? Number(number) : null;
  const ready = (!needsText || text !== "") && (kind !== "number" || job !== null);
  const send = () => {
    const { id, version } = o;
    if (kind === "decline") act(() => declineOrder(id, version, text), "Order declined", onClose);
    else if (kind === "cancel")
      act(() => cancelOrder(id, version, text), "Request cancelled", onClose);
    else if (kind === "not_created")
      act(() => confirmNotCreated(id, version, text), "You can create it again", onClose);
    else if (job !== null)
      act(
        () => recordJobNumber(id, version, job, correcting ? text : undefined),
        `Linked to JO-${job}`,
        onClose,
      );
  };
  return (
    <Modal title={title} open onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) send();
        }}
      >
        {kind === "number" && (
          <label>
            Job number in Avionté
            <input
              inputMode="numeric"
              autoComplete="off"
              value={number}
              onChange={(e) => setNumber(e.target.value)}
            />
          </label>
        )}
        {needsText && (
          <label>
            {label}
            <textarea
              rows={4}
              maxLength={2000}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
        )}
        {problem}
        <div className="form-actions">
          <Button onClick={onClose}>Back</Button>
          <Button primary type="submit" disabled={busy || !ready}>
            {busy ? "Saving…" : submit}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
