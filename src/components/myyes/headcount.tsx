"use client";

import { useEffect, useRef, useState } from "react";
import { Link } from "@/lib/navigation";
import { CircleCheck, LoaderCircle, Minus, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import {
  HEADCOUNT_REASONS,
  MAX_HEADCOUNT,
  headcountProblem,
  headcountTicket,
} from "@/domain/headcount";
import { jobNo } from "@/domain/job-orders";
import { sessionUser, dateLabel } from "@/domain/myyes";
import type { OrderView } from "@/domain/orders";
import { dueText } from "@/domain/response-time";
import { useDemo } from "./context";
import { useOrderOps, useOrders } from "./orders-shared";
import { Button } from "./primitives";
import type { Run } from "./work-parts";

/** Client: ask for a different number of associates on a job order. */
export function HeadcountForm({ req, onDone }: { req: Requisition; onDone: () => void }) {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const [to, setTo] = useState(String(req.positions));
  const [reason, setReason] = useState("");
  const [effective, setEffective] = useState(NOW.slice(0, 10));
  const [details, setDetails] = useState("");
  const [problem, setProblem] = useState("");
  const count = Number(to);
  const low = Math.max(1, req.filled);
  const diff = count - req.positions;
  const wrong = to && diff !== 0 ? headcountProblem(req, count) : "";
  const step = (by: number) =>
    setTo(String(Math.min(MAX_HEADCOUNT, Math.max(low, (Number(to) || low) + by))));
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (demo.preview) return void toast.info("Preview only: this change was not sent.");
        const r = headcountTicket({ to: count, reason, effective, details }, req, {
          tickets: demo.tickets,
          company: demo.company,
          author: user.name,
          now: NOW,
          date: dateLabel(NOW),
        });
        if (r.problem !== null) return setProblem(r.problem);
        const t = r.value;
        demo.setTickets([t, ...demo.tickets]);
        demo.notify("staff", demo.company, `New request ${t.id}: ${t.subject}`, t.id);
        demo.log("client", "ticket.create", t.id, {
          kind: "Headcount change",
          from: req.positions,
          to: count,
        });
        toast.success(`${t.id} sent to YES`, {
          description: `YES will review it${t.due ? ` by ${dueText(t.due)}` : ""}. The order changes once YES approves.`,
        });
        onDone();
      }}
    >
      <div className="headcount-field">
        <label htmlFor="headcount-to">Number of associates</label>
        <div className="count-stepper">
          <button
            type="button"
            aria-label="One fewer"
            disabled={count <= low}
            onClick={() => step(-1)}
          >
            <Minus size={16} />
          </button>
          <input
            id="headcount-to"
            inputMode="numeric"
            value={to}
            aria-describedby="headcount-hint"
            aria-invalid={Boolean(wrong)}
            onChange={(e) => setTo(e.target.value.replace(/\D/g, "").slice(0, 3))}
          />
          <button type="button" aria-label="One more" onClick={() => step(1)}>
            <Plus size={16} />
          </button>
        </div>
        <p id="headcount-hint" className={wrong ? "form-error" : "muted"} aria-live="polite">
          {wrong ||
            (diff
              ? `${diff > 0 ? `${diff} more` : `${-diff} fewer`} than now. ${count - req.filled} would be open.`
              : `Now ${req.positions} requested, ${req.filled} filled.`)}
        </p>
      </div>
      <label>
        Reason
        <select value={reason} onChange={(e) => setReason(e.target.value)} required>
          <option value="">Choose a reason</option>
          {HEADCOUNT_REASONS.map((r) => (
            <option key={r}>{r}</option>
          ))}
        </select>
      </label>
      <label>
        Effective date
        <input
          type="date"
          required
          min={NOW.slice(0, 10)}
          value={effective}
          onChange={(e) => setEffective(e.target.value)}
        />
      </label>
      <label>
        Details (optional)
        <textarea
          rows={3}
          maxLength={2000}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
        />
      </label>
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="form-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button primary type="submit" disabled={!diff || Boolean(wrong) || !reason || !effective}>
          <Send size={14} />
          Send to YES
        </Button>
      </div>
    </form>
  );
}

/** Staff: approve the new number, which updates the job order in Avionté (simulated). */
export function HeadcountPanel({ o, run, off }: { o: OrderView; run: Run; off: boolean }) {
  const ops = useOrderOps();
  const { orders, reqs } = useOrders();
  const h = o.ticket!.headcount!;
  const req = reqs.find((r) => r.id === h.order);
  const linked = orders.find((x) => x.req?.id === h.order);
  const [stop, setStop] = useState(Boolean(req && h.to <= req.filled));
  const [busy, setBusy] = useState(false);
  // The write runs after a pause, so it must see the session as it is then.
  const live = useRef({ ops, run });
  live.current = { ops, run };
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const done = o.stage === "Closed";
  const stopped = o.stage === "Declined" || o.stage === "Cancelled";
  if (!req) return null;
  const from = done || stopped ? h.from : req.positions;
  const problem = done || stopped ? "" : headcountProblem(req, h.to);
  const unclaimed = o.stage === "Received";
  const approve = () => {
    setBusy(true);
    timer.current = window.setTimeout(() => {
      live.current.run((v) => live.current.ops.headcount(o, stop, v));
      setBusy(false);
    }, 1200);
  };
  return (
    <section className="order-card" aria-label="Update Avionté job order">
      <h3>Update Avionté job order</h3>
      <p>
        {linked ? (
          <Link to="/admin/orders/$id" params={{ id: linked.id }} className="table-text-button">
            {jobNo(req.id)} · {req.title}
          </Link>
        ) : (
          `${jobNo(req.id)} · ${req.title}`
        )}
        <br />
        <span className="muted">{req.location}</span>
      </p>
      <dl className="headcount-change">
        <div>
          <dt>{done ? "Was" : "Current positions"}</dt>
          <dd>{from}</dd>
        </div>
        <div>
          <dt>New positions</dt>
          <dd>{h.to}</dd>
        </div>
        <div>
          <dt>Filled</dt>
          <dd>{req.filled}</dd>
        </div>
      </dl>
      {done ? (
        <p className="job-created" role="status">
          <CircleCheck size={17} aria-hidden="true" />
          {jobNo(req.id)} updated in Avionté.{h.stopPostings ? " Job postings stopped." : ""}
        </p>
      ) : stopped ? null : (
        <>
          <label className="check-row">
            <input
              type="checkbox"
              checked={stop}
              disabled={off || busy}
              onChange={(e) => setStop(e.target.checked)}
            />
            <span>
              Also stop job postings
              <small>Use it when the count goes down or the order is covered.</small>
            </span>
          </label>
          {problem && (
            <p className="form-error">{problem} Decline this request or ask the client.</p>
          )}
          {unclaimed && (
            <p className="muted">Claim or assign this request before you approve it.</p>
          )}
          <Button primary disabled={off || busy || unclaimed || Boolean(problem)} onClick={approve}>
            {busy && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
            {busy ? "Updating Avionté…" : "Approve & update in Avionté"}
          </Button>
        </>
      )}
    </section>
  );
}
