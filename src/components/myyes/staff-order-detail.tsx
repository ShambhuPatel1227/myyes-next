"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, LoaderCircle } from "lucide-react";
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
  staffOrderKey,
  staffOrderOptions,
  staffOrdersKey,
} from "@/api/staff-orders";
import { eventLabel } from "@/domain/client-orders";
import { NEXT_STEP, orderRequestId, type StaffOrderDetail } from "@/domain/staff-orders";
import { Link } from "@/lib/navigation";
import { OrderPage } from "./admin-orders";
import { when } from "./admin-ui";
import { useDemo } from "./context";
import { Menu } from "./orders-shared";
import { Badge, Button, Modal } from "./primitives";
import { StaffJobDraft } from "./staff-job-draft";
import { Problem, RequestStatusPill, ResponseDue } from "./staff-orders";
import { Loaded } from "./use-orders";

/** `/admin/orders/$id`: an order from the platform, or another request from the sample data. */
export function WorkspaceItem({ id }: { id: string }) {
  const request = orderRequestId(id);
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
type DialogKind = "info" | "decline" | "cancel" | "number" | "not_created";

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
    ...item("Request information", "info", "request_information"),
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
            {may("claim") && (
              <Button
                primary
                disabled={change.isPending}
                onClick={() => act(() => claimOrder(o.id, o.version), "Order claimed")}
              >
                Claim
              </Button>
            )}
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
          {change.isPending && (
            <LoaderCircle size={15} className="spin" role="status" aria-label="Saving" />
          )}
        </div>
        <OwnerPicker o={o} email={email} busy={change.isPending} act={act} />
        {!dialog && <Problem error={change.error} />}
      </header>
      <div className="work-columns">
        <div className="work-main">
          <RequestCard o={o} />
          <section className="order-card" aria-label="Conversation and history">
            <h3>Conversation and history</h3>
            {may("reply") && <Reply o={o} busy={change.isPending} act={act} />}
            <ol className="tracker-activity">
              {o.events.map((e, i) => (
                <li key={i}>
                  <strong>{eventLabel(e.type)}</strong>{" "}
                  {!e.isPublic && <Badge tone="amber">Staff only</Badge>}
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
            <section className="order-card" aria-label="Fulfillment">
              <h3>Fulfillment</h3>
              <p>
                {o.filled} of {o.requested} positions filled, {o.open} open
              </p>
            </section>
          )}
          {may("edit_draft") && (
            <StaffJobDraft o={o} email={email} busy={change.isPending} act={act} />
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
    <div className="orders-filters">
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
    </div>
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
    <section className="order-card" aria-label="Request">
      <h3>Request</h3>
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

function Reply({ o, busy, act }: { o: StaffOrderDetail; busy: boolean; act: Act }) {
  const [message, setMessage] = useState("");
  const [internal, setInternal] = useState(false);
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        act(
          () => replyToClient(o.id, o.version, message.trim(), internal),
          internal ? "Note saved" : "Reply saved",
          () => setMessage(""),
        );
      }}
    >
      <label>
        Who sees it
        <select
          value={internal ? "staff" : "client"}
          onChange={(e) => setInternal(e.target.value === "staff")}
        >
          <option value="client">The client: a reply</option>
          <option value="staff">Staff only: an internal note</option>
        </select>
      </label>
      <label>
        {internal ? "Internal note" : "Reply to the client"}
        <textarea
          rows={3}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <div className="form-actions">
        <Button primary type="submit" disabled={busy || !message.trim()}>
          {internal ? "Save note" : "Send reply"}
        </Button>
      </div>
    </form>
  );
}

const DIALOGS: Record<DialogKind, { title: string; label: string; submit: string }> = {
  info: {
    title: "Request information",
    label: "What do you need from the client?",
    submit: "Send to client",
  },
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
    if (kind === "info")
      act(() => requestInformation(id, version, text), "Sent to the client", onClose);
    else if (kind === "decline")
      act(() => declineOrder(id, version, text), "Order declined", onClose);
    else if (kind === "cancel")
      act(() => cancelOrder(id, version, text), "Request cancelled", onClose);
    else if (kind === "not_created")
      act(() => confirmNotCreated(id, version, text), "You can approve it again", onClose);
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
