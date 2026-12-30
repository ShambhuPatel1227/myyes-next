"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, LoaderCircle, Minus, Plus, Send } from "lucide-react";
import { toast } from "sonner";
import { ordersKey } from "@/api/orders";
import { ApiError } from "@/api/platform";
import { changeHeadcount, requestsKey } from "@/api/requests";
import type { OrderDetail } from "@/domain/client-orders";
import { headcountProblem } from "@/domain/headcount";
import { jobNo } from "@/domain/job-orders";
import { CHANGE_REASONS, headcountIssue, MAX_CHANGE } from "@/domain/order-changes";
import { businessToday } from "@/domain/order-form";
import type { OrderView } from "@/domain/orders";
import { dueText } from "@/domain/response-time";
import { Link } from "@/lib/navigation";
import { useOrderOps, useOrders } from "./orders-shared";
import { Button } from "./primitives";
import { useOrderUser } from "./use-orders";
import type { Run } from "./work-parts";

/** Client: ask for a different number of associates on a job order. */
export function HeadcountForm({ o, onDone }: { o: OrderDetail; onDone: () => void }) {
  const { email } = useOrderUser();
  const cache = useQueryClient();
  const today = businessToday();
  const [to, setTo] = useState(String(o.requested));
  const [reason, setReason] = useState("");
  const [effective, setEffective] = useState(today);
  const [stop, setStop] = useState(false);
  const [details, setDetails] = useState("");
  // The same key until the platform answers, so a retry never sends a second request.
  const key = useRef(`hc_${crypto.randomUUID()}`);
  const busy = useRef(false);
  const count = Number(to);
  const low = Math.max(1, o.filled);
  const diff = count - o.requested;
  const wrong = to && diff !== 0 ? headcountIssue(o, count) : "";
  const step = (by: number) =>
    setTo(String(Math.min(MAX_CHANGE, Math.max(low, (Number(to) || low) + by))));
  const sending = useMutation({
    mutationFn: () =>
      changeHeadcount(
        o.key,
        {
          positions: count,
          reason,
          effectiveDate: effective,
          stopPostings: stop,
          ...(details.trim() ? { details: details.trim() } : {}),
        },
        key.current,
      ),
    onSuccess: (sent) => {
      toast.success(`${sent.key} sent to YES`, {
        description: `YES will review it by ${dueText(sent.respondBy)}. The order changes once YES approves.`,
      });
      onDone();
    },
    onError: (error) => {
      // The first try was saved although its answer never arrived, and the form changed since.
      if (error instanceof ApiError && error.status === 409)
        key.current = `hc_${crypto.randomUUID()}`;
    },
    // A refusal can mean the order changed, so read it again either way.
    onSettled: () => {
      busy.current = false;
      void cache.invalidateQueries({ queryKey: ordersKey(email) });
      return cache.invalidateQueries({ queryKey: requestsKey(email) });
    },
  });
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (busy.current) return;
        busy.current = true;
        sending.mutate();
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
            (diff && to
              ? `${diff > 0 ? `${diff} more` : `${-diff} fewer`} than now. ${count - o.filled} would be open.`
              : `Now ${o.requested} requested, ${o.filled} filled.`)}
        </p>
      </div>
      <label>
        Reason
        <select value={reason} onChange={(e) => setReason(e.target.value)} required>
          <option value="">Choose a reason</option>
          {CHANGE_REASONS.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Effective date
        <input
          type="date"
          required
          min={today}
          value={effective}
          onChange={(e) => setEffective(e.target.value)}
        />
      </label>
      <label className="check-row">
        <input type="checkbox" checked={stop} onChange={(e) => setStop(e.target.checked)} />
        Stop the job postings too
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
      {sending.error && (
        <p className="form-error" role="alert">
          {sending.error.message}
        </p>
      )}
      <div className="form-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button
          primary
          type="submit"
          disabled={
            !diff || !to || Boolean(wrong) || !reason || effective < today || sending.isPending
          }
        >
          <Send size={14} />
          {sending.isPending ? "Sending…" : "Send to YES"}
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
