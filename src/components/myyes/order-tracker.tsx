"use client";

import { useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "@/lib/navigation";
import {
  ArrowLeft,
  Ban,
  Check,
  CircleCheck,
  CircleDot,
  CirclePause,
  Hourglass,
  MessageCircleQuestion,
  Send,
  UserRoundMinus,
  UsersRound,
} from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { pendingChange } from "@/domain/headcount";
import { sessionUser, can, dateLabel } from "@/domain/myyes";
import { pipelineDetail } from "@/domain/portal-orders";
import { onOrder, pendingReleases } from "@/domain/release";
import { submitQuestion } from "@/domain/questions";
import { dueText } from "@/domain/response-time";
import {
  PIPELINE,
  currentStep,
  daysOpen,
  dropped,
  findClientOrder,
  needsReply,
  replacing,
  nextShift,
  orderActivity,
  pipelineStage,
  trackerSteps,
  type ClientOrder,
  type ClientStatus,
} from "@/domain/tracker";
import { isWaiting, reachedYes } from "@/domain/approvals";
import { Drawer } from "./admin-ui";
import { useDemo } from "./context";
import { HeadcountForm } from "./headcount";
import { KeepFilled } from "./keep-filled";
import { useRequisitions, useWorkspace } from "./use-data";
import { useLocationView } from "./use-location";
import { Badge, Button } from "./primitives";

const weekday = (d: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(
    new Date(`${d.slice(0, 10)}T12:00:00Z`),
  );
const stamp = (iso: string) =>
  iso.length <= 10
    ? dateLabel(iso)
    : new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Denver",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(new Date(iso));
const initials = (name: string) =>
  name
    .split(" ")
    .map((n) => n[0])
    .join("");

const STATUS: Record<ClientStatus, [typeof CircleDot, string]> = {
  Open: [CircleDot, "green"],
  Pending: [Hourglass, "amber"],
  "On Hold": [CirclePause, "amber"],
  Closed: [CircleCheck, "neutral"],
  Canceled: [Ban, "neutral"],
  "Customer Filled": [CircleCheck, "neutral"],
  "Awaiting job order": [Hourglass, "amber"],
  "Waiting for approval": [Hourglass, "amber"],
  Declined: [Ban, "rose"],
  Cancelled: [Ban, "neutral"],
};
export function JobStatusChip({ status }: { status: ClientStatus }) {
  const [Icon, tone] = STATUS[status];
  return (
    <Badge tone={tone}>
      <span className="chip-icon">
        <Icon size={12} aria-hidden="true" />
        {status}
      </span>
    </Badge>
  );
}

export function FilledBar({ o }: { o: Pick<ClientOrder, "filled" | "requested"> }) {
  return (
    <span className="fill-bar">
      <span>
        {o.filled} of {o.requested} filled
      </span>
      <i
        role="progressbar"
        aria-label="Positions filled"
        aria-valuemin={0}
        aria-valuemax={o.requested}
        aria-valuenow={o.filled}
      >
        <b style={{ width: `${o.requested ? (o.filled / o.requested) * 100 : 0}%` }} />
      </i>
    </span>
  );
}

/** `/portal/orders/$id`: where one order is, who is coming, and what can be done about it. */
export function OrderTracker({ id }: { id: string }) {
  const demo = useDemo();
  const reqs = useRequisitions();
  const view = useLocationView();
  const sites = view.mode === "all" ? null : view.allowed.map((l) => l.name);
  const found = findClientOrder(id, demo.tickets, reqs, demo.company, sites);
  const back = (
    <Link
      className="back-link"
      to="/portal/orders"
      search={view.selected ? { location: view.selected } : {}}
    >
      <ArrowLeft size={15} />
      Open Orders
    </Link>
  );
  if (found.state !== "ok")
    return (
      <>
        {back}
        <section className="panel tracker-missing">
          <h1>{id} was not found</h1>
          <p>Check the number, or open it from your order list.</p>
        </section>
      </>
    );
  return (
    <>
      {back}
      <Tracker key={found.order.req?.id ?? found.order.key} o={found.order} />
    </>
  );
}

function Tracker({ o }: { o: ClientOrder }) {
  const demo = useDemo();
  const { associates } = useWorkspace();
  const [ask, setAsk] = useState(false);
  const [resize, setResize] = useState(false);
  const canWrite = can(demo.client, "write", { preview: demo.preview });
  const seesRequests = can(demo.client, "requests");
  const canAsk = demo.preview || demo.operational || can(demo.client, "reply");
  const canApprove = can(demo.client, "approve-client-order", { preview: demo.preview });
  const pending = o.req ? pendingChange(demo.tickets, o.req.id) : undefined;
  const waiting = [
    ...(pending
      ? [
          {
            id: pending.id,
            text: `Headcount change from ${pending.headcount!.from} to ${pending.headcount!.to}`,
          },
        ]
      : []),
    ...(o.req ? pendingReleases(demo.tickets, o.req.id) : []).map((t) => ({
      id: t.id,
      text: `The release of ${(t.workers ?? []).map((w) => w.name).join(", ")}`,
    })),
  ];
  const shift = nextShift(o, associates, NOW);
  const activity = orderActivity(o, demo.tickets, NOW);
  const contact = o.ticket?.request?.supervisor;
  const full = Boolean(o.req) && o.open === 0;
  const days = daysOpen(o, NOW);
  const held = o.status === "On Hold";
  const replaced = replacing(o);
  const recruiting = replaced
    ? `${o.open} position${o.open === 1 ? " is" : "s are"} being replaced through ${o.replacedBy}.`
    : `${o.open} position${o.open === 1 ? "" : "s"} ${held ? "open. This order is on hold." : "still recruiting."}`;
  return (
    <article className="tracker" aria-label={`Order ${o.key}`}>
      <header className="tracker-head">
        <div>
          <h1>{o.title}</h1>
          <p>
            {[o.site, o.shift].filter(Boolean).join(" · ")}
            <span className="tracker-number">{o.key}</span>
            <JobStatusChip status={o.status} />
          </p>
        </div>
        <div className="tracker-actions">
          {seesRequests && needsReply(o) && o.ticket && (
            <Link
              className="action action-primary"
              to="/portal/requests"
              search={{ ticket: o.ticket.id, tab: "conversation" }}
            >
              Answer YES
            </Link>
          )}
          {seesRequests && o.ticket && isWaiting(o.ticket) && canApprove && (
            <Link
              className="action action-primary"
              to="/portal/requests"
              search={{ ticket: o.ticket.id }}
            >
              Approve or decline
            </Link>
          )}
          {canAsk && (
            <Button
              onClick={() => setAsk(true)}
              disabled={Boolean(o.ticket && !reachedYes(o.ticket))}
            >
              <MessageCircleQuestion size={15} />
              Ask about this order
            </Button>
          )}
          {o.req && canWrite && (
            <Button onClick={() => setResize(true)} disabled={Boolean(pending)}>
              <UsersRound size={15} />
              Change headcount
            </Button>
          )}
          {o.req && canWrite && onOrder(associates, o.req.id).length > 0 && (
            <Link className="action" to="/portal/orders/$id/release" params={{ id: o.key }}>
              <UserRoundMinus size={15} />
              Release & replace
            </Link>
          )}
        </div>
      </header>
      {waiting.map((w) => (
        <p className="tracker-notice" key={w.id}>
          <Hourglass size={15} aria-hidden="true" />
          <span>{w.text} is with YES.</span>
          {seesRequests && (
            <Link
              className="text-link"
              to="/portal/requests"
              search={{ ticket: w.id, tab: "conversation" }}
            >
              View {w.id}
            </Link>
          )}
        </p>
      ))}
      <section className="tracker-tiles" aria-label="Positions">
        <Tile label="Requested" value={o.requested} />
        <Tile label="Filled" value={o.filled} />
        <Tile label="Open" value={o.open} />
        <Tile label={full ? "Days to fill" : "Days open"} value={days} />
        <div className="tracker-ring">
          <span
            className="ring"
            aria-hidden="true"
            style={{
              ["--fill" as string]: `${o.requested ? (o.filled / o.requested) * 360 : 0}deg`,
            }}
          />
          <strong>
            {o.filled} of {o.requested} filled
          </strong>
        </div>
      </section>
      <section className="panel tracker-steps-panel" aria-label="Progress">
        <ol className="tracker-steps">
          {trackerSteps(o, NOW).map((s) => (
            <li
              key={s.label}
              className={s.state}
              {...(s.state === "current" ? { "aria-current": "step" as const } : {})}
            >
              <i aria-hidden="true">{s.state === "done" && <Check size={14} />}</i>
              <div>
                <strong>{s.label}</strong>
                <span className="sr-only">
                  {s.state === "done" ? " (done)" : s.state === "current" ? " (now)" : " (to do)"}
                </span>
                {s.at && (
                  <small>
                    {s.label === "Starting" ? `${weekday(s.at)}, ${dateLabel(s.at)}` : stamp(s.at)}
                  </small>
                )}
                {s.note && <small>{s.note}</small>}
              </div>
            </li>
          ))}
        </ol>
        <p className="tracker-line">
          {o.req
            ? `${o.ticket?.closed ? `Intake closed ${Date.parse(NOW) - Date.parse(o.ticket.closed) < 6 * 86400000 ? dueText(o.ticket.closed) : stamp(o.ticket.closed)}. ` : ""}${o.req.closed ? "This order has ended." : full ? "Every position is filled." : recruiting}`
            : o.status === "Awaiting job order"
              ? needsReply(o)
                ? "YES needs an answer from you before the job order can be created."
                : `YES is reviewing your request.${o.ticket?.due && !o.ticket.responded ? ` You will hear back by ${dueText(o.ticket.due)}.` : ""}`
              : o.status === "Waiting for approval"
                ? "This order is over your company's limit. It goes to YES once an HR Director approves it."
                : o.ticket?.approval?.state === "declined"
                  ? `${o.ticket.approval.by} declined this order, so it did not go to YES.`
                  : `This request was ${o.status.toLowerCase()}.`}
        </p>
      </section>
      <div className="tracker-columns">
        <div className="work-main">
          {o.req && <Pipeline o={o} />}
          <section className="panel tracker-card" aria-label="Activity">
            <h2>Activity</h2>
            <ol className="tracker-activity">
              {activity.map((a, i) => (
                <li key={i}>
                  <strong>{a.text}</strong>
                  {a.detail && <p>{a.detail}</p>}
                  <small>{stamp(a.at)}</small>
                </li>
              ))}
            </ol>
          </section>
        </div>
        {shift && (
          <div className="tracker-side">
            <section className="panel tracker-card next-shift" aria-label="Next shift">
              <h2>Next shift</h2>
              <p className="shift-date">
                {weekday(shift.date)}, {dateLabel(shift.date)}
              </p>
              <dl className="shift-facts">
                <Fact label="Shift">{o.shift || "Not set"}</Fact>
                <Fact label="Site">{o.site}</Fact>
                {contact && <Fact label="Check in with">{contact}</Fact>}
              </dl>
              <p className="shift-counts">
                <strong>
                  {shift.roster.length} scheduled for {weekday(shift.date)}
                </strong>
                {o.open > 0 && (
                  <span>
                    {o.open} open position{o.open === 1 ? "" : "s"}{" "}
                    {replaced ? "being replaced" : held ? "on hold" : "still recruiting"}
                  </span>
                )}
              </p>
              {shift.roster.length ? (
                <ul className="roster">
                  {shift.roster.map((p) => (
                    <li key={p.name}>
                      <span className="avatar avatar-small" aria-hidden="true">
                        {initials(p.name)}
                      </span>
                      <span>
                        {p.name}
                        <small>
                          {p.badge === "First shift"
                            ? "Starts this shift"
                            : `Since ${dateLabel(p.since)}`}
                        </small>
                      </span>
                      <Badge tone="green">On assignment</Badge>
                    </li>
                  ))}
                  {shift.ended.map((name) => (
                    <li key={name} className="is-ended">
                      <span className="avatar avatar-small" aria-hidden="true">
                        {initials(name)}
                      </span>
                      <span>{name}</span>
                      <Badge>Ended</Badge>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="muted">
                  No one is scheduled yet. Names appear here once they are placed.
                </p>
              )}
              <p className="roster-note">Roster updates from YES scheduling.</p>
            </section>
            <KeepFilled req={o.req!} canWrite={canWrite} />
          </div>
        )}
      </div>
      <Drawer
        open={ask}
        onClose={() => setAsk(false)}
        title="Ask about this order"
        subtitle={`${o.key} · ${o.title}`}
      >
        <AskForm o={o} onDone={() => setAsk(false)} />
      </Drawer>
      {o.req && (
        <Drawer
          open={resize}
          onClose={() => setResize(false)}
          title="Change headcount"
          subtitle={`${o.key} · ${o.title}`}
        >
          <HeadcountForm req={o.req} onDone={() => setResize(false)} />
        </Drawer>
      )}
    </article>
  );
}

const Tile = ({ label, value }: { label: string; value: number }) => (
  <div className="tracker-tile">
    <span>{label}</span>
    <strong>{value}</strong>
  </div>
);
const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>{children}</dd>
  </div>
);

function Pipeline({ o }: { o: ClientOrder }) {
  const req = o.req!;
  const [stage, setStage] = useState("");
  const out = dropped(req);
  const picked = PIPELINE.find((p) => p.key === stage);
  const people =
    stage === "dropped" ? out.people : picked ? pipelineStage(req, picked.key).people : [];
  const count = picked ? pipelineStage(req, picked.key).count : out.people.length;
  const toggle = (key: string) => setStage((s) => (s === key ? "" : key));
  const all = pipelineDetail(req);
  return (
    <section className="panel tracker-card" aria-label="Candidate pipeline">
      <h2>Candidate pipeline</h2>
      <div className="pipeline-flow" role="group" aria-label="Stages">
        {PIPELINE.map((p) => (
          <button
            key={p.key}
            type="button"
            title={p.help}
            aria-pressed={stage === p.key}
            className={stage === p.key ? "active" : ""}
            onClick={() => toggle(p.key)}
          >
            <strong>{pipelineStage(req, p.key).count}</strong>
            <span>{p.label}</span>
          </button>
        ))}
      </div>
      {out.people.length > 0 && (
        <button
          type="button"
          className={`pipeline-dropped ${stage === "dropped" ? "active" : ""}`}
          aria-pressed={stage === "dropped"}
          onClick={() => toggle("dropped")}
        >
          <strong>Declined / Dropped {out.people.length}</strong>
          <span>{out.reasons.map(([why, n]) => `${why} ${n}`).join(" · ")}</span>
        </button>
      )}
      {stage && (
        <div className="pipeline-people" aria-live="polite">
          <p className="muted">
            {picked ? picked.help : "People who left the process, with the reason they gave."}
          </p>
          {people.map((c) => (
            <div className="candidate-row" key={`${c.name}-${c.since}`}>
              <span className="avatar">{initials(c.name)}</span>
              <div>
                <strong>{c.name}</strong>
                <small>
                  {dateLabel(c.since)}
                  {stage === "dropped" && c.outcome ? ` · ${c.outcome}` : ""}
                </small>
              </div>
              {stage !== "dropped" && <Badge>{c.status}</Badge>}
            </div>
          ))}
          {people.length === 0 && (
            <p className="muted">
              {count > 0
                ? "YES shares names once a recruiter nominates a candidate."
                : "No one has reached this stage yet."}
            </p>
          )}
        </div>
      )}
      {all.rows.length > 0 && (
        <details className="pipeline-table">
          <summary>All candidates and dates</summary>
          <div className="table-scroll">
            <table className="data-table compact" aria-label="Candidates">
              <thead>
                <tr>
                  {[
                    "Candidate",
                    "Status",
                    "Nominated",
                    "Interview",
                    "Placed",
                    "Started",
                    "BG check",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {all.rows.map((c) => (
                  <tr key={`${c.name}-${c.status}`}>
                    <td>{c.name}</td>
                    <td>{c.status}</td>
                    {[c.nominated, c.interview, c.placed, c.started].map((d, i) => (
                      <td key={i}>{d ? dateLabel(d) : "—"}</td>
                    ))}
                    <td>{c.background ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </section>
  );
}

/** A question with the order attached; it becomes a Q- request for the branch. */
function AskForm({ o, onDone }: { o: ClientOrder; onDone: () => void }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const user = sessionUser(demo.client);
  const [subject, setSubject] = useState(`Question about ${o.title}, ${o.key}`);
  const [message, setMessage] = useState("");
  const [problem, setProblem] = useState("");
  const key = useRef(
    `q_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.padEnd(16, "0"),
  );
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (demo.preview) return void toast.info("Preview only: this question was not sent.");
        const r = submitQuestion(
          {
            subject,
            category: "Orders",
            message,
            contextType: "order",
            contextRef: o.req?.id ?? o.key,
          },
          {
            tickets: demo.tickets,
            company: demo.company,
            author: user.name,
            location: o.site,
            key: key.current,
            now: NOW,
            date: dateLabel(NOW),
            verify: { canInvoices: false, allLocations: false, invoices: null, lines: () => [] },
          },
        );
        if (r.problem !== null) return setProblem(r.problem);
        if (!r.existing) {
          demo.setTickets([r.value, ...demo.tickets]);
          demo.notify(
            "staff",
            demo.company,
            `New question ${r.value.id}: ${r.value.subject}`,
            r.value.id,
          );
          demo.log("client", "ticket.create", r.value.id, { kind: "Question", order: o.key });
        }
        const id = r.value.id;
        toast.success(`${id} sent to YES`, {
          description: `${o.key} is attached. The reply arrives in Requests & Questions.`,
          action: {
            label: "Open",
            onClick: () => navigate({ to: "/portal/requests", search: { ticket: id } }),
          },
        });
        onDone();
      }}
    >
      <label>
        Subject
        <input
          required
          maxLength={120}
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
        />
      </label>
      <label>
        Your question
        <textarea
          required
          rows={5}
          maxLength={2000}
          autoFocus
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="form-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button primary type="submit" disabled={!message.trim() || !subject.trim()}>
          <Send size={14} />
          Send question
        </Button>
      </div>
    </form>
  );
}

/** The dashboard list: what each order is waiting on, with a link to its page. */
export function ActiveOrders({
  orders,
  location,
}: {
  orders: ClientOrder[];
  location: string | null;
}) {
  const search = location ? { location } : {};
  const shown = orders.slice(0, 6);
  return (
    <section className="panel active-orders" aria-label="Active orders">
      <header>
        <h2>Active orders</h2>
        <Link className="text-link" to="/portal/orders" search={search}>
          {orders.length > shown.length ? `View all ${orders.length}` : "Open Orders"}
        </Link>
      </header>
      <ul>
        {shown.map((o) => (
          <li key={o.key}>
            <Link to="/portal/orders/$id" params={{ id: o.key }} search={search}>
              <span className="active-title">
                <strong>{o.title}</strong>
                <small>
                  {o.key} · {o.site}
                </small>
              </span>
              <JobStatusChip status={o.status} />
              <FilledBar o={o} />
              <span className="active-stage">
                {currentStep(o, NOW)}
                <small>
                  {!o.start
                    ? "No start date"
                    : o.start < NOW.slice(0, 10)
                      ? `Started ${dateLabel(o.start)}`
                      : `Starts ${dateLabel(o.start)}`}
                </small>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
