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
