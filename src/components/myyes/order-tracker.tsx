"use client";

import { useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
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
import {
  askAboutOrder,
  decideOrderApproval,
  nextShiftOptions,
  orderOptions,
  ordersKey,
  questionsOptions,
  replyToOrder,
  TRACKER_REFRESH_MS,
} from "@/api/orders";
import { ApiError } from "@/api/platform";
import {
  eventLabel,
  ORDER_STATUS,
  type OrderDetail,
  type OrderStatus,
} from "@/domain/client-orders";
import { dateLabel } from "@/domain/myyes";
import type { OrderChanges } from "@/domain/order-changes";
import { currentStep, type ClientOrder, type ClientStatus } from "@/domain/tracker";
import { Link } from "@/lib/navigation";
import { Drawer } from "./admin-ui";
import { HeadcountForm } from "./headcount";
import { KeepFilled } from "./keep-filled";
import { PipelineView } from "./open-orders";
import { Badge, Button } from "./primitives";
import {
  initials,
  Loaded,
  OrderStatusBadge,
  PreviewNotice,
  stamp,
  Updated,
  useOrderSites,
  useOrderUser,
} from "./use-orders";
import { useRequestUser } from "./use-requests";

const weekday = (d: string) =>
  new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" }).format(
    new Date(`${d.slice(0, 10)}T12:00:00Z`),
  );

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
  const { email, previewing } = useOrderUser();
  const { keep } = useOrderSites();
  const order = useQuery({
    ...orderOptions(email, id),
    enabled: !previewing,
    refetchInterval: TRACKER_REFRESH_MS,
  });
  // The platform answers the same for an order that is missing and one at another client or site.
  const missing = order.error instanceof ApiError && order.error.status === 404;
  return (
    <>
      <Link className="back-link" to="/portal/orders" search={keep}>
        <ArrowLeft size={15} />
        Open Orders
      </Link>
      {previewing ? (
        <PreviewNotice />
      ) : missing ? (
        <section className="panel tracker-missing">
          <h1>{id} was not found</h1>
          <p>Check the number, or open it from your order list.</p>
        </section>
      ) : (
        <Loaded query={order}>{(o) => <Tracker key={id} id={id} o={o} />}</Loaded>
      )}
    </>
  );
}

function Tracker({ id, o }: { id: string; o: OrderDetail }) {
  const { access } = useOrderUser();
  const mayRelease = useRequestUser().access.associate;
  const { keep } = useOrderSites();
  const [ask, setAsk] = useState(false);
  const [resize, setResize] = useState(false);
  const { changes } = o;
  const running = o.status === "open" || o.status === "filled";
  return (
    <article className="tracker" aria-label={`Order ${o.key}`}>
      <header className="tracker-head">
        <div>
          <h1>{o.title}</h1>
          <p>
            {[o.site?.name, o.request && `${o.request.shift} shift`].filter(Boolean).join(" · ")}
            <span className="tracker-number">{o.key}</span>
            <OrderStatusBadge status={o.status} />
          </p>
        </div>
        {(access.ask || changes?.canChange) && (
          <div className="tracker-actions">
            {changes?.canChange && (
              <>
                <Button disabled={changes.headcount !== null} onClick={() => setResize(true)}>
                  <UsersRound size={15} />
                  Change headcount
                </Button>
                {mayRelease && o.filled > 0 && (
                  <Link
                    className="action"
                    to="/portal/orders/$id/release"
                    params={{ id }}
                    search={keep}
                  >
                    <UserRoundMinus size={15} />
                    Release &amp; replace
                  </Link>
                )}
              </>
            )}
            {access.ask && o.status !== "waiting_approval" && (
              <Button onClick={() => setAsk(true)}>
                <MessageCircleQuestion size={15} />
                Ask about this order
              </Button>
            )}
          </div>
        )}
      </header>
      {changes?.headcount && (
        <p className="tracker-notice">
          <Hourglass size={16} aria-hidden="true" />
          {changes.headcount.key}: headcount {changes.headcount.from} → {changes.headcount.to}{" "}
          {changes.headcount.approved
            ? "was approved. YES is updating the job order."
            : "is waiting for YES."}
        </p>
      )}
      {o.replacementFor && (
        <p className="tracker-notice">
          Replaces associates on{" "}
          <Link to="/portal/orders/$id" params={{ id: o.replacementFor }} search={keep}>
            {o.replacementFor}
          </Link>
          {o.origin === "backfill" && ", ordered automatically to keep it filled"}.
        </p>
      )}
      {o.approval && <ApprovalPanel id={id} o={o} />}
      {o.needsReply && <Reply id={id} o={o} canReply={access.reply} />}
      <section className="tracker-tiles" aria-label="Positions">
        <Tile label="Requested" value={o.requested} />
        <Tile label="Filled" value={o.filled} />
        <Tile label="Open" value={o.open} />
        <Tile label="Days open" value={o.daysOpen} />
        <div className="tracker-ring">
          <span
            className="ring"
            aria-hidden="true"
            style={{
              ["--fill" as string]: `${o.requested ? Math.min(1, o.filled / o.requested) * 360 : 0}deg`,
            }}
          />
          <strong>
            {o.filled} of {o.requested} filled
          </strong>
        </div>
      </section>
      <section className="panel tracker-steps-panel" aria-label="Progress">
        <ol className="tracker-steps">
          {o.stages.map((s) => (
            <li
              key={s.name}
              className={s.state}
              {...(s.state === "current" ? { "aria-current": "step" as const } : {})}
            >
              <i aria-hidden="true">{s.state === "done" && <Check size={14} />}</i>
              <div>
                <strong>{s.name}</strong>
                <span className="sr-only">
                  {s.state === "done" ? " (done)" : s.state === "current" ? " (now)" : " (to do)"}
                </span>
                {s.date && <small>{stamp(s.date)}</small>}
                {s.note && <small>{s.note}</small>}
              </div>
            </li>
          ))}
        </ol>
      </section>
      <div className="tracker-columns">
        <div className="work-main">
          <section className="panel tracker-card" aria-label="Candidate pipeline">
            <h2>Candidate pipeline</h2>
            {o.jobNumber !== null ? (
              <PipelineView orderKey={id} />
            ) : (
              <p className="muted">
                {o.stageNote ??
                  "The candidate pipeline starts after the Avionté job order is created."}
              </p>
            )}
          </section>
          {access.questions && <Questions id={id} />}
          <section className="panel tracker-card" aria-label="Activity">
            <h2>Activity</h2>
            <ol className="tracker-activity">
              {o.activity.map((a, i) => (
                <li key={i}>
                  <strong>{eventLabel(a.type)}</strong>
                  {a.message && <p>{a.message}</p>}
                  <small>{[stamp(a.at), a.by].filter(Boolean).join(" · ")}</small>
                </li>
              ))}
            </ol>
            {o.activity.length === 0 && <p className="muted">Nothing has happened yet.</p>}
            <Updated at={o.lastUpdated} />
          </section>
        </div>
        {(running || changes) && (
          <div className="tracker-side">
            {running && <NextShift id={id} open={o.open} />}
            {running && changes && <KeepFilled o={o} changes={changes} />}
            {changes && changes.replacements.length > 0 && (
              <Replacements list={changes.replacements} />
            )}
          </div>
        )}
      </div>
      <Drawer
        open={resize}
        onClose={() => setResize(false)}
        title="Change headcount"
        subtitle={`${o.key} · ${o.title}`}
      >
        {resize && <HeadcountForm o={o} onDone={() => setResize(false)} />}
      </Drawer>
      <Drawer
        open={ask}
        onClose={() => setAsk(false)}
        title="Ask about this order"
        subtitle={`${o.key} · ${o.title}`}
      >
        <MessageForm
          label="Your question"
          button="Send question"
          send={(message) => askAboutOrder(id, message)}
          onSent={() => {
            toast.success("Question sent to YES", {
              description: "The answer will appear on this order.",
            });
            setAsk(false);
          }}
          onCancel={() => setAsk(false)}
        />
      </Drawer>
    </article>
  );
}

function ApprovalPanel({ id, o }: { id: string; o: OrderDetail }) {
  const cache = useQueryClient();
  const { email } = useOrderUser();
  const [comment, setComment] = useState("");
  const decide = useMutation({
    mutationFn: (decision: "approved" | "declined") =>
      decideOrderApproval(id, {
        version: o.version ?? 1,
        decision,
        ...(comment.trim() ? { comment: comment.trim() } : {}),
      }),
    onSuccess: (next) => {
      cache.setQueryData(orderOptions(email, id).queryKey, next);
      void cache.invalidateQueries({ queryKey: ordersKey(email) });
      toast.success(
        next.approval?.state === "approved"
          ? `${id} approved and sent to YES`
          : `${id} declined. YES did not get it.`,
      );
    },
    onError: (error) => toast.error(error.message),
  });
  const approval = o.approval;
  if (!approval) return null;
  if (approval.state !== "waiting") {
    const ok = approval.state === "approved";
    return (
      <section className="panel tracker-card" aria-label="Approval">
        <h2>{ok ? "Approved by HR Director" : "Declined by HR Director"}</h2>
        <p className="muted">
          {[approval.by, approval.at && stamp(approval.at)].filter(Boolean).join(" · ")}
        </p>
        {approval.comment ? <p>“{approval.comment}”</p> : <p className="muted">No comment.</p>}
        {!ok && <p>This order was not sent to YES.</p>}
      </section>
    );
  }
  return (
    <section className="panel tracker-card" aria-label="Waiting for approval">
      <h2>Waiting for HR Director approval</h2>
      <p>
        Orders over {approval.limit} associates need HR Director approval before they go to YES.
        After approval, YES still creates the Avionté job.
      </p>
      {o.canDecide ? (
        <>
          <label htmlFor={`approval-comment-${id}`}>Comment</label>
          <textarea
            id={`approval-comment-${id}`}
            rows={2}
            maxLength={500}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="The person who submitted this order sees this comment."
          />
          <div className="tracker-actions">
            <Button
              primary
              disabled={decide.isPending || o.version === null}
              onClick={() => decide.mutate("approved")}
            >
              <Check size={15} />
              Approve and send to YES
            </Button>
            <Button
              disabled={decide.isPending || o.version === null}
              onClick={() => decide.mutate("declined")}
            >
              <Ban size={15} />
              Decline order
            </Button>
          </div>
        </>
      ) : (
        <p className="muted">
          An HR Director has been asked to approve this. YES sees it after that.
        </p>
      )}
    </section>
  );
}

function Replacements({ list }: { list: OrderChanges["replacements"] }) {
  const { keep } = useOrderSites();
  return (
    <section className="panel tracker-card" aria-label="Replacement orders">
      <h2>Replacement orders</h2>
      <ul className="associate-requests">
        {list.map((r) => {
          const status = Object.keys(ORDER_STATUS).find((s): s is OrderStatus => s === r.status);
          return (
            <li key={r.key}>
              <span>
                <Link to="/portal/orders/$id" params={{ id: r.key }} search={keep}>
                  {r.key}
                </Link>
                <small>
                  {r.positions} {r.positions === 1 ? "person" : "people"} by{" "}
                  {dateLabel(r.startDate)}
                  {r.origin === "backfill" && " · automatic"}
                </small>
              </span>
              {status && <OrderStatusBadge status={status} />}
            </li>
          );
        })}
      </ul>
    </section>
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

/** A message to YES. Every order query is read again after it is sent. */
function MessageForm({
  label,
  button,
  send,
  onSent,
  onCancel,
}: {
  label: string;
  button: string;
  send: (message: string) => Promise<unknown>;
  onSent: () => void;
  onCancel?: () => void;
}) {
  const { email } = useOrderUser();
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  // Set at once, unlike isPending: a double click must not send the message twice.
  const busy = useRef(false);
  const sending = useMutation({
    mutationFn: send,
    onSuccess: () => {
      setMessage("");
      onSent();
    },
    // A refusal can mean the order changed, so read it again either way.
    onSettled: () => {
      busy.current = false;
      return cache.invalidateQueries({ queryKey: ordersKey(email) });
    },
  });
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (busy.current) return;
        busy.current = true;
        sending.mutate(message.trim());
      }}
    >
      <label>
        {label}
        <textarea
          required
          rows={4}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      {sending.error && (
        <p className="form-error" role="alert">
          {sending.error.message}
        </p>
      )}
      <div className="form-actions">
        {onCancel && <Button onClick={onCancel}>Cancel</Button>}
        <Button primary type="submit" disabled={!message.trim()} busy={sending.isPending}>
          <Send size={14} />
          {sending.isPending ? "Sending…" : button}
        </Button>
      </div>
    </form>
  );
}

function Reply({ id, o, canReply }: { id: string; o: OrderDetail; canReply: boolean }) {
  const asked = o.activity.find((a) => a.type === "information_requested");
  return (
    <section className="panel tracker-card" aria-label="YES needs an answer">
      <h2>YES needs an answer from you</h2>
      {asked?.message && <p>{asked.message}</p>}
      {canReply ? (
        <MessageForm
          label="Your answer"
          button="Send answer"
          send={(message) => replyToOrder(id, message)}
          onSent={() => toast.success("Answer sent to YES")}
        />
      ) : (
        <p className="muted">Someone who can edit orders at your company needs to answer.</p>
      )}
    </section>
  );
}

function Questions({ id }: { id: string }) {
  const { email } = useOrderUser();
  const questions = useQuery(questionsOptions(email, id));
  if (questions.data?.length === 0) return null;
  return (
    <section className="panel tracker-card" aria-label="Questions">
      <h2>Questions</h2>
      <Loaded query={questions}>
        {(list) => (
          <ol className="tracker-activity">
            {list.map((q) => (
              <li key={q.id}>
                <strong>{q.message}</strong>
                <small>
                  {q.askedBy} · {stamp(q.askedAt)}
                </small>
                {q.replies.map((r, i) => (
                  <p key={i}>
                    {r.message}{" "}
                    <small>
                      {r.by}, YES · {stamp(r.at)}
                    </small>
                  </p>
                ))}
                {q.replies.length === 0 && <p className="muted">Waiting for an answer.</p>}
              </li>
            ))}
          </ol>
        )}
      </Loaded>
    </section>
  );
}

function NextShift({ id, open }: { id: string; open: number }) {
  const { email } = useOrderUser();
  const shift = useQuery(nextShiftOptions(email, id));
  return (
    <section className="panel tracker-card next-shift" aria-label="Next shift">
      <h2>Next shift</h2>
      <Loaded query={shift}>
        {(s) => (
          <>
            <p className="shift-date">
              {weekday(s.date)}, {dateLabel(s.date)}
            </p>
            <dl className="shift-facts">
              {s.shift && <Fact label="Shift">{s.shift}</Fact>}
              {s.startTime && (
                <Fact label="Time">{[s.startTime, s.endTime].filter(Boolean).join(" – ")}</Fact>
              )}
              {s.schedule && <Fact label="Schedule">{s.schedule}</Fact>}
              {s.site && (
                <Fact label="Site">{[s.site.name, s.site.address].filter(Boolean).join(", ")}</Fact>
              )}
              {s.siteContact && (
                <Fact label="Check in with">
                  {[s.siteContact.name, s.siteContact.phone].filter(Boolean).join(", ")}
                </Fact>
              )}
            </dl>
            <p className="shift-counts">
              <strong>
                {s.people.length} expected {weekday(s.date)}
              </strong>
              {open > 0 && (
                <span>
                  {open} open position{open === 1 ? "" : "s"} still recruiting
                </span>
              )}
            </p>
            {s.people.length > 0 ? (
              <ul className="roster">
                {s.people.map((p, i) => (
                  <li key={i}>
                    <span className="avatar avatar-small" aria-hidden="true">
                      {initials(p.name)}
                    </span>
                    <span>
                      {p.name}
                      <small>
                        {p.firstShift ? "Starts this shift" : `Since ${dateLabel(p.startDate)}`}
                      </small>
                    </span>
                    <Badge tone="green">On assignment</Badge>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">
                No one is expected yet. Names appear here once they are placed.
              </p>
            )}
            <p className="roster-note">Based on active placements, not a confirmed schedule.</p>
          </>
        )}
      </Loaded>
    </section>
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
