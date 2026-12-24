"use client";

import { useEffect, useState } from "react";
import { Check, Hourglass, X } from "lucide-react";
import { toast } from "sonner";
import { NOW, type Ticket } from "@/api/mock";
import { decideApproval, defaultRule, isWaiting, limitProblem } from "@/domain/approvals";
import { sessionUser, can } from "@/domain/myyes";
import { useDemo } from "./context";
import { Button, Section } from "./primitives";

/** Settings: the client's own limit for orders that go straight to YES. */
export function ApprovalRules() {
  const demo = useDemo();
  const id = demo.db.clients.find((c) => c.name === demo.company)?.id ?? "";
  const rule = demo.db.approvalRules[id] ?? defaultRule;
  const [limit, setLimit] = useState(String(rule.limit));
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => setLimit(String(rule.limit)), [rule.limit]);
  const save = (patch: Partial<typeof rule>, text: string) => {
    const next = { ...rule, ...patch };
    demo.setDb((d) => ({ ...d, approvalRules: { ...d.approvalRules, [id]: next } }));
    demo.log("client", "approval_rule_changed", "Approval rules", { on: next.on });
    toast.success(text);
  };
  const saveLimit = () => {
    const wrong = limitProblem(limit);
    setProblem(wrong);
    if (wrong || Number(limit) === rule.limit) return;
    save(
      { limit: Number(limit) },
      `Orders over ${Number(limit)} associates now need HR Director approval.`,
    );
  };
  return (
    <Section title="Approval rules" subtitle="YES does not see an order until it is approved.">
      <form
        className="approval-rule"
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          saveLimit();
        }}
      >
        <p className={rule.on ? "" : "is-off"}>
          <label htmlFor="approval-limit">Orders over</label>
          <input
            id="approval-limit"
            type="number"
            inputMode="numeric"
            min={1}
            step={1}
            disabled={!rule.on}
            value={limit}
            aria-describedby="approval-limit-unit"
            aria-invalid={Boolean(problem)}
            onChange={(e) => {
              setLimit(e.target.value);
              setProblem(null);
            }}
          />
          <span id="approval-limit-unit">associates need HR Director approval</span>
          {rule.on && limit !== String(rule.limit) && <Button type="submit">Save</Button>}
        </p>
        <label className="switch-row">
          {rule.on ? "On" : "Off"}
          <input
            type="checkbox"
            role="switch"
            aria-label="Require approval for big orders"
            checked={rule.on}
            onChange={(e) =>
              save(
                { on: e.target.checked },
                e.target.checked
                  ? "Big orders now wait for approval."
                  : "All orders now go straight to YES.",
              )
            }
          />
        </label>
      </form>
      {problem && (
        <p className="form-error approval-problem" role="alert">
          {problem}
        </p>
      )}
    </Section>
  );
}

/** On a held order: the decision for an approver, or where it stands for everyone else. */
export function ApprovalPanel({ ticket }: { ticket: Ticket }) {
  const demo = useDemo();
  const [comment, setComment] = useState("");
  const [problem, setProblem] = useState("");
  const a = ticket.approval;
  const user = sessionUser(demo.client);
  if (!a) return null;
  if (!isWaiting(ticket))
    return (
      <div className="approval-panel">
        <h3>
          {a.state === "approved" ? <Check size={16} /> : <X size={16} />}
          {a.state === "approved" ? "Approved" : "Declined"} by {a.by}
        </h3>
        {a.comment && <p>{a.comment}</p>}
        <small>
          {a.state === "approved" ? "The order went to YES." : "YES did not get this order."}
        </small>
      </div>
    );
  const positions = ticket.request?.positions ?? ticket.order?.positions ?? 0;
  if (!can(user, "approve-client-order", { preview: demo.preview }))
    return (
      <div className="approval-panel">
        <h3>
          <Hourglass size={16} />
          Waiting for HR Director approval
        </h3>
        <p>
          Orders over {a.limit} associates need approval. YES gets this order for {positions} once
          it is approved, and you will be notified either way.
        </p>
      </div>
    );
  const decide = (decision: "approved" | "declined") => {
    const r = decideApproval(ticket, decision, comment, { by: user.name, now: NOW });
    if (r.problem !== null) return setProblem(r.problem);
    demo.setTickets((all) => all.map((t) => (t.id === ticket.id ? r.value : t)));
    const note = comment.trim() ? ` “${comment.trim()}”` : "";
    if (decision === "approved") {
      demo.notify("staff", demo.company, `New order ${ticket.id}: ${ticket.subject}`, ticket.id);
      demo.log("client", "ticket.create", ticket.id, { kind: "New order", approvedBy: user.name });
    } else demo.log("client", "approval_declined", "Order approval");
    demo.notify(
      "client",
      demo.company,
      `${user.name} ${decision} ${ticket.id}, ${ticket.subject}.${note}`,
      `/portal/requests?ticket=${ticket.id}`,
      ticket.author,
    );
    toast.success(
      decision === "approved" ? `${ticket.id} was sent to YES` : `${ticket.id} was declined`,
      { description: `${ticket.author} has been notified.` },
    );
  };
  return (
    <div className="approval-panel is-decision">
      <h3>
        <Hourglass size={16} />
        {ticket.author} asks for {positions} associates
      </h3>
      <p>Orders over {a.limit} need your approval. YES has not seen this order.</p>
      <label htmlFor="approval-comment">Comment (optional)</label>
      <textarea
        id="approval-comment"
        rows={2}
        maxLength={500}
        placeholder={`${ticket.author.split(" ")[0]} will see this`}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="form-actions">
        <Button primary onClick={() => decide("approved")}>
          Approve
        </Button>
        <Button onClick={() => decide("declined")}>Decline</Button>
      </div>
    </div>
  );
}
