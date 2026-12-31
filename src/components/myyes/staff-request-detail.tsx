"use client";

import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronDown, ClipboardCheck, LoaderCircle, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/api/platform";
import {
  askRequester,
  assignRequest,
  claimRequest,
  closeRequest,
  correctRequest,
  endRequest,
  recordOutcome,
  reopenRequest,
  replyToRequester,
  requestAssociatesOptions,
  requestOwnersOptions,
  setRequestPriority,
  staffRequestOptions,
  staffRequestsKey,
} from "@/api/staff-requests";
import {
  CORRECTIONS,
  isClosed,
  leavingFacts,
  OUTCOMES,
  requestEvent,
  settled,
  shownDetails,
  splitActivity,
  STAFF_OUTCOMES,
  subtypeLabel,
  TYPE_LABEL,
  type CorrectionField,
  type PersonOutcome,
  type RequestPerson,
  type StaffRequestDetail,
} from "@/domain/request-contract";
import { can } from "@/domain/myyes";
import { PRIORITIES } from "@/domain/staff-orders";
import { Link } from "@/lib/navigation";
import { OrderPage } from "./admin-orders";
import { when } from "./admin-ui";
import { useDemo } from "./context";
import { Menu, PriorityChip } from "./orders-shared";
import { Badge, Button, Modal } from "./primitives";
import { Problem, sentence } from "./staff-orders";
import { Checklist, HeadcountApproval } from "./staff-request-work";
import { RequestDue, StaffRequestStatus } from "./staff-requests";
import { Loaded } from "./use-orders";
import { SearchInput, Picker } from "./controls";

/** `/admin/requests/AR-12` and the other request numbers. */
export function StaffRequestPage({ id }: { id: string }) {
  const { staff, tickets } = useDemo();
  const email = staff?.email ?? "";
  const request = useQuery({ ...staffRequestOptions(email, id), refetchInterval: 60_000 });
  // The platform answers the same for a request that is missing and one at a client not covered.
  const missing = request.error instanceof ApiError && request.error.status === 404;
  // Links on the sample screens use numbers of their own. A real request always comes first.
  if (missing && tickets.some((t) => t.id === id)) return <OrderPage id={id} />;
  return (
    <>
      <Link className="back-link" to="/admin/requests">
        <ArrowLeft size={14} /> Requests
      </Link>
      {missing ? (
        <div className="panel order-missing" role="alert">
          <h2>{id} was not found</h2>
          <p>Check the number. It may also belong to a client you do not cover.</p>
        </div>
      ) : (
        <Loaded query={request}>{(r) => <Detail r={r} email={email} />}</Loaded>
      )}
    </>
  );
}

/** Runs one change. Only one can run at a time, because each needs the latest version. */
type Act = (run: () => Promise<StaffRequestDetail>, done: string, after?: () => void) => void;
type Dialog =
  | { kind: "close" | "decline" | "cancel" | "reopen" | "correct" }
  | { kind: "outcome"; person: RequestPerson };
interface Part {
  r: StaffRequestDetail;
  email: string;
  busy: boolean;
  act: Act;
}

function Detail({ r, email }: { r: StaffRequestDetail; email: string }) {
  const cache = useQueryClient();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const may = (action: string) => r.actions.includes(action);
  const change = useMutation({
    mutationFn: ({ run }: { run: () => Promise<StaffRequestDetail>; done: string }) => run(),
    onSuccess: (next, { done }) => {
      cache.setQueryData(staffRequestOptions(email, r.key).queryKey, next);
      toast.success(done);
    },
    // A refusal can mean the request changed, so everything is read again either way. Waiting for
    // it keeps the buttons off until the new version is known.
    onSettled: () => cache.invalidateQueries({ queryKey: staffRequestsKey(email) }),
  });
  const act: Act = (run, done, after) => {
    if (!change.isPending) change.mutate({ run, done }, { onSuccess: () => after?.() });
  };
  const open = (next: Dialog) => {
    change.reset();
    setDialog(next);
  };
  const item = (text: string, kind: "reopen" | "correct" | "decline" | "cancel", danger = false) =>
    may(kind) ? [{ text, run: () => open({ kind }), disabled: change.isPending, danger }] : [];
  const menu = [
    ...item("Correct a detail", "correct"),
    ...item("Reopen", "reopen"),
    ...item("Decline", "decline", true),
    ...item("Cancel request", "cancel", true),
  ];
  const { history } = splitActivity(r.activity);
  const part = { r, email, busy: change.isPending, act };
  const people = settled(r.people);
  const waiting = r.type === "worker" && !people.all;
  const unfinished = r.tasks.some((t) => t.doneAt === null);
  return (
    <article className="order-detail full" aria-label={`Request ${r.key}`}>
      <header className="order-head">
        <div className="order-title">
          <div>
            <h1>{r.subject}</h1>
            <p>{[r.client.name, r.site?.name].filter(Boolean).join(" · ")}</p>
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
          <span className="id-chip">{r.key}</span>
          <span className="id-chip">{TYPE_LABEL[r.type]}</span>
          <StaffRequestStatus status={r.status} />
          <RequestDue r={r} />
          {!may("set_priority") && <PriorityChip value={r.priority} />}
          {change.isPending && (
            <LoaderCircle size={15} className="spin" role="status" aria-label="Saving" />
          )}
        </div>
        <div className="orders-filters">
          <OwnerPicker {...part} />
          {may("set_priority") && (
            <label className="filter-field">
              <span>Priority</span>
              <select
                value={r.priority}
                disabled={change.isPending}
                onChange={(e) => {
                  const next = PRIORITIES.find((p) => p === e.target.value);
                  if (next) act(() => setRequestPriority(r, next), `Priority set to ${next}`);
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
            No one owns this request yet.
            <Button
              primary
              disabled={change.isPending}
              onClick={() => act(() => claimRequest(r), "Request claimed")}
            >
              Claim
            </Button>
          </div>
        )}
        {!dialog && <Problem error={change.error} />}
      </header>
      <div className="work-columns">
        <div className="work-main">
          <RequestCard r={r} />
          <Conversation {...part} />
          <section className="order-card" aria-label="History">
            <h3>History</h3>
            <ol className="tracker-activity">
              {history.map((e, i) => (
                <li key={i}>
                  <div className="history-head">
                    <strong>{requestEvent(e.type)}</strong>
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
            <p>
              {isClosed(r.status)
                ? r.type === "question"
                  ? "This question is closed. A follow-up from the client opens it again."
                  : "This request is closed. Nothing more is needed."
                : r.status === "waiting_on_client"
                  ? "YES asked the client for information. You can continue once they answer."
                  : waiting
                    ? "Record a final result for each person, then finish the request."
                    : r.headcountChange
                      ? "Approve the new number, or decline it with a reason for the client."
                      : unfinished
                        ? "Finish the checklist, then finish the request with a message for the client."
                        : r.type === "question"
                          ? "Answer the client. The answer closes the question."
                          : "Do the work, then finish the request with a message for the client."}
            </p>
            {may("close") && (
              <div className="form-actions">
                <Button
                  primary
                  disabled={change.isPending || waiting || unfinished}
                  onClick={() => open({ kind: "close" })}
                >
                  {r.type === "question" ? "Answer and close" : "Finish request"}
                </Button>
              </div>
            )}
          </section>
          <HeadcountApproval key={`${r.key}-${r.version}`} {...part} />
          <Checklist {...part} />
          {r.type !== "question" && r.people.length > 0 && (
            <section className="order-card" aria-label="People">
              <h3>{r.type === "worker" ? "Requested workers" : "Associate"}</h3>
              <ul className="request-people">
                {r.people.map((p) => {
                  const facts = [p.result, ...leavingFacts(p)].filter(Boolean);
                  return (
                    <li key={p.id}>
                      <div>
                        <strong>{p.name}</strong>
                        <span className="request-person-status">
                          {p.outcome && (
                            <Badge tone={OUTCOME_TONES[p.outcome]}>{OUTCOMES[p.outcome]}</Badge>
                          )}
                          {p.associateId === null && <Badge tone="amber">Not matched</Badge>}
                        </span>
                        {facts.length > 0 && <small>{facts.join(" · ")}</small>}
                      </div>
                      {may("record_outcome") && (
                        <Button
                          small
                          disabled={change.isPending}
                          label={`Record result for ${p.name}`}
                          onClick={() => open({ kind: "outcome", person: p })}
                        >
                          <ClipboardCheck size={14} aria-hidden="true" />
                          Record result
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
      {dialog && (
        <Modal
          title={
            dialog.kind === "outcome" ? `Result for ${dialog.person.name}` : TITLES[dialog.kind]
          }
          open
          onClose={() => setDialog(null)}
        >
          {dialog.kind === "outcome" ? (
            <OutcomeForm
              {...part}
              person={dialog.person}
              error={change.error}
              onClose={() => setDialog(null)}
            />
          ) : dialog.kind === "correct" ? (
            <CorrectForm {...part} error={change.error} onClose={() => setDialog(null)} />
          ) : (
            <EndForm
              {...part}
              kind={dialog.kind}
              error={change.error}
              onClose={() => setDialog(null)}
            />
          )}
        </Modal>
      )}
    </article>
  );
}

/** The colour beside each result. The words carry the meaning; "available" is not yet a placement. */
const OUTCOME_TONES: Record<PersonOutcome, string> = {
  requested: "neutral",
  contacted: "blue",
  awaiting_response: "amber",
  available: "blue",
  unavailable: "neutral",
  declined: "rose",
  expected: "blue",
  confirmed_assignment: "green",
};

const TITLES = {
  close: "Finish this request",
  decline: "Decline this request",
  cancel: "Cancel this request",
  reopen: "Reopen this request",
  correct: "Correct a detail",
};

function OwnerPicker({ r, email, busy, act }: Part) {
  const allowed = r.actions.includes("assign");
  const owners = useQuery({ ...requestOwnersOptions(email, r.key), enabled: allowed });
  if (!allowed) return <p>Owner: {r.assignee?.name ?? "Unassigned"}</p>;
  const people = owners.data ?? [];
  const current = r.assignee;
  return (
    <>
      <label className="filter-field">
        <span>Owner</span>
        <Picker
          label="Owner"
          value={String(current?.id ?? "")}
          disabled={busy || !owners.data}
          placeholder="Unassigned"
          onChange={(id) => {
            const person = people.find((p) => p.id === Number(id));
            if (person) act(() => assignRequest(r, person.id), `Assigned to ${person.name}`);
          }}
          options={[
            ...(current && !people.some((p) => p.id === current.id) ? [current] : []),
            ...people,
          ].map((p) => ({ value: String(p.id), label: p.name }))}
        />
      </label>
      <Problem error={owners.error} />
    </>
  );
}

function RequestCard({ r }: { r: StaffRequestDetail }) {
  // A role can have requests without orders.
  const seesOrders = can(useDemo().staff, "workspace");
  const rows: [string, string][] = [
    ["Type", subtypeLabel(r)],
    ...shownDetails(r),
    ["Message", r.message || "Not provided"],
    ["Sent", when(r.sentAt)],
    ["Requester", [r.requester.name, r.requester.email].filter(Boolean).join(" · ")],
  ];
  return (
    <section className="order-card" aria-label="Client request">
      <h3>Client request</h3>
      {r.order && (
        <p>
          About{" "}
          {seesOrders && r.order.key.startsWith("ORD-") ? (
            <Link to="/admin/orders/$id" params={{ id: r.order.key }}>
              {r.order.title} ({r.order.key})
            </Link>
          ) : (
            `${r.order.title} (${r.order.key})`
          )}
        </p>
      )}
      {r.replacementOrder && (
        <p>
          Replacement order:{" "}
          {seesOrders ? (
            <Link to="/admin/orders/$id" params={{ id: r.replacementOrder }}>
              {r.replacementOrder}
            </Link>
          ) : (
            r.replacementOrder
          )}
        </p>
      )}
      <dl className="request-grid">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd style={{ whiteSpace: "pre-line" }}>{value}</dd>
          </div>
        ))}
        {Object.entries(r.original).map(([field, value]) => (
          <div key={field}>
            <dt>{CORRECTIONS[field as CorrectionField]} as the client sent it</dt>
            <dd style={{ whiteSpace: "pre-line" }}>{value || "Not provided"}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const MODES = {
  reply: {
    label: "Public reply",
    hint: "Reply to the client…",
    foot: "The client sees this reply.",
    send: "Send reply",
  },
  request_information: {
    label: "Request information",
    hint: "What do you need from the client?",
    foot: "The client sees this. The request waits for their answer.",
    send: "Send request",
  },
  note: {
    label: "Internal note",
    hint: "Only visible to YES…",
    foot: "Only YES staff see this.",
    send: "Add note",
  },
};
type Mode = keyof typeof MODES;

function Conversation({ r, busy, act }: Part) {
  const [mode, setMode] = useState<Mode>("reply");
  const [text, setText] = useState("");
  const may = (id: Mode) => r.actions.includes(id);
  // The request may leave the state that allows a question while this is open.
  const shown = may(mode) ? mode : "reply";
  const { messages } = splitActivity(r.activity);
  const send = () => {
    const body = text.trim();
    const [run, done] =
      shown === "request_information"
        ? [() => askRequester(r, body), "Sent to the client"]
        : shown === "note"
          ? [() => replyToRequester(r, body, true), "Internal note saved"]
          : [() => replyToRequester(r, body, false), "Reply sent"];
    act(run, done, () => setText(""));
  };
  return (
    <section className="order-card" aria-label="Conversation">
      <h3>Conversation</h3>
      {messages.length ? (
        <ol className="thread">
          {messages.map((e, i) => (
            <li key={i} className={!e.isPublic ? "staff-note" : e.fromYes ? "from-yes" : ""}>
              <div>
                <strong>{e.by ?? (e.fromYes ? "YES" : r.client.name)}</strong>
                <span>{requestEvent(e.type)}</span>
                {!e.isPublic && <Badge tone="amber">Staff only</Badge>}
                <time dateTime={e.at}>{when(e.at)}</time>
              </div>
              <p style={{ whiteSpace: "pre-line" }}>{e.message}</p>
            </li>
          ))}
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

interface DialogPart extends Part {
  error: Error | null;
  onClose: () => void;
}
function DialogEnd({
  busy,
  ready,
  submit,
  error,
  onClose,
}: Pick<DialogPart, "busy" | "error" | "onClose"> & { ready: boolean; submit: string }) {
  return (
    <>
      <Problem error={error} />
      <div className="form-actions">
        <Button onClick={onClose}>Back</Button>
        <Button primary type="submit" disabled={!ready} busy={busy}>
          {busy ? "Saving…" : submit}
        </Button>
      </div>
    </>
  );
}

function EndForm({
  r,
  kind,
  busy,
  act,
  error,
  onClose,
}: DialogPart & { kind: "close" | "decline" | "cancel" | "reopen" }) {
  const [message, setMessage] = useState("");
  const [remaining, setRemaining] = useState("");
  const places = kind === "close" && r.type === "worker" && settled(r.people).openPlaces;
  const text = message.trim();
  const rest = remaining.trim();
  const send = () => {
    if (kind === "close")
      act(
        () => closeRequest(r, text, places ? rest : undefined),
        r.type === "question" ? "Answer sent" : "Request finished",
        onClose,
      );
    else if (kind === "reopen") act(() => reopenRequest(r, text), "Request reopened", onClose);
    else
      act(
        () => endRequest(r, kind, text),
        kind === "decline" ? "Request declined" : "Request cancelled",
        onClose,
      );
  };
  const ready = text !== "" && (!places || rest !== "");
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) send();
      }}
    >
      <label>
        {kind === "reopen"
          ? "Reason, for staff only"
          : kind === "close"
            ? r.type === "question"
              ? "Answer, which the client sees"
              : "What was done, which the client sees"
            : "Reason, which the client sees"}
        <textarea
          rows={4}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      {places && (
        <label>
          What happens to the open places, which the client sees
          <textarea
            rows={2}
            maxLength={2000}
            value={remaining}
            onChange={(e) => setRemaining(e.target.value)}
          />
        </label>
      )}
      <DialogEnd
        busy={busy}
        ready={ready}
        submit={
          kind === "close"
            ? r.type === "question"
              ? "Send answer"
              : "Finish request"
            : kind === "reopen"
              ? "Reopen"
              : kind === "decline"
                ? "Decline request"
                : "Cancel request"
        }
        error={error}
        onClose={onClose}
      />
    </form>
  );
}

function CorrectForm({ r, busy, act, error, onClose }: DialogPart) {
  const now = (field: CorrectionField) =>
    field === "subject"
      ? r.subject
      : field === "message"
        ? r.message
        : String(r.details["shift"] ?? "");
  const [field, setField] = useState<CorrectionField>(r.correctable[0] ?? "message");
  const [value, setValue] = useState(() => now(field));
  const [reason, setReason] = useState("");
  const next = { field, value: value.trim(), reason: reason.trim() };
  const ready = next.value !== "" && next.value !== now(field) && next.reason !== "";
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready) act(() => correctRequest(r, next), "Correction saved", onClose);
      }}
    >
      <p className="muted">The client sees the corrected text. What they sent is kept for staff.</p>
      <label>
        Detail
        <select
          value={field}
          onChange={(e) => {
            const chosen = r.correctable.find((f) => f === e.target.value);
            if (!chosen) return;
            setField(chosen);
            setValue(now(chosen));
          }}
        >
          {r.correctable.map((f) => (
            <option key={f} value={f}>
              {CORRECTIONS[f]}
            </option>
          ))}
        </select>
      </label>
      <label>
        Corrected text
        <textarea
          rows={3}
          maxLength={field === "message" ? 2000 : 200}
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
      </label>
      <label>
        Reason, for staff only
        <input maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
      </label>
      <DialogEnd busy={busy} ready={ready} submit="Save" error={error} onClose={onClose} />
    </form>
  );
}

function OutcomeForm({
  r,
  email,
  person,
  busy,
  act,
  error,
  onClose,
}: DialogPart & { person: RequestPerson }) {
  const unmatched = person.associateId === null;
  const [outcome, setOutcome] = useState("");
  const [message, setMessage] = useState("");
  const [match, setMatch] = useState("");
  // The surname is often stored as an initial, so the first name finds more people.
  const [search, setSearch] = useState(person.name.split(" ")[0] ?? "");
  const found = useQuery({
    ...requestAssociatesOptions(email, r.key, search.trim()),
    enabled: unmatched,
  });
  const result = STAFF_OUTCOMES.find((o) => o === outcome);
  const text = message.trim();
  const ready =
    result !== undefined &&
    text !== "" &&
    (result !== "confirmed_assignment" || !unmatched || match !== "");
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (ready)
          act(
            () =>
              recordOutcome(r, person.id, {
                outcome: result,
                message: text,
                ...(match ? { associateId: Number(match) } : {}),
              }),
            "Result saved",
            onClose,
          );
      }}
    >
      {unmatched && (
        <>
          <p className="muted">
            The client typed this name. Match it to an associate before confirming an assignment.
          </p>
          <label>
            Find the associate
            <SearchInput
              label="Find the associate"
              placeholder="Search by name"
              maxLength={100}
              value={search}
              onChange={(value) => {
                setSearch(value);
                setMatch("");
              }}
            />
          </label>
          <label>
            Associate
            <Picker
              value={match}
              onChange={setMatch}
              options={[
                { value: "", label: found.isPending ? "Loading…" : "Not matched" },
                ...(found.data ?? []).map((a) => ({
                  value: String(a.id),
                  label: a.name,
                  note: [a.order?.title, a.site?.name].filter(Boolean).join(" · "),
                })),
              ]}
            />
          </label>
          <Problem error={found.error} />
        </>
      )}
      <label>
        Result
        <select value={outcome} onChange={(e) => setOutcome(e.target.value)}>
          <option value="">Choose a result…</option>
          {STAFF_OUTCOMES.map((o) => (
            <option key={o} value={o}>
              {OUTCOMES[o]}
            </option>
          ))}
        </select>
      </label>
      {result === "confirmed_assignment" && (
        <p className="muted">
          This is only accepted once the person&apos;s placement has arrived from Avionté.
        </p>
      )}
      <label>
        Message, which the client sees
        <textarea
          rows={3}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <DialogEnd busy={busy} ready={ready} submit="Save result" error={error} onClose={onClose} />
    </form>
  );
}
