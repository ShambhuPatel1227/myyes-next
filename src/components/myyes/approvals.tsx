"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { approvalRuleOptions, ordersKey, saveApprovalRule } from "@/api/orders";
import { limitProblem } from "@/domain/approvals";
import { can, sessionUser } from "@/domain/myyes";
import { useDemo } from "./context";
import { Button, Section } from "./primitives";
import { Loaded } from "./use-orders";

/** Settings: the client's own limit for orders that go straight to YES. */
export function ApprovalRules() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const email = user.email;
  const cache = useQueryClient();
  const rule = useQuery(approvalRuleOptions(email));
  const mayEdit = can(user, "edit-settings") && !demo.preview;
  const [limit, setLimit] = useState("5");
  const [problem, setProblem] = useState<string | null>(null);
  useEffect(() => {
    if (rule.data) setLimit(String(rule.data.limit));
  }, [rule.data]);
  const save = useMutation({
    mutationFn: saveApprovalRule,
    onSuccess: (next) => {
      cache.setQueryData(approvalRuleOptions(email).queryKey, next);
      void cache.invalidateQueries({ queryKey: ordersKey(email) });
      toast.success(
        next.on
          ? `Orders over ${next.limit} associates now need HR Director approval.`
          : "All orders now go straight to YES.",
      );
    },
    onError: (error) => toast.error(error.message),
  });
  const saveLimit = () => {
    const wrong = limitProblem(limit);
    setProblem(wrong);
    if (wrong || !rule.data || Number(limit) === rule.data.limit) return;
    save.mutate({ on: rule.data.on, limit: Number(limit) });
  };
  return (
    <Section title="Approval rules" subtitle="YES does not see an order until it is approved.">
      <Loaded query={rule}>
        {(current) => (
          <form
            className="approval-rule"
            noValidate
            onSubmit={(e) => {
              e.preventDefault();
              saveLimit();
            }}
          >
            <p className={current.on ? "" : "is-off"}>
              <label htmlFor="approval-limit">Orders over</label>
              <input
                id="approval-limit"
                type="number"
                inputMode="numeric"
                min={1}
                step={1}
                disabled={!current.on || !mayEdit || save.isPending}
                value={limit}
                aria-describedby="approval-limit-unit"
                aria-invalid={Boolean(problem)}
                onChange={(e) => {
                  setLimit(e.target.value);
                  setProblem(null);
                }}
              />
              <span id="approval-limit-unit">associates need HR Director approval</span>
              {mayEdit && current.on && limit !== String(current.limit) && (
                <Button type="submit" disabled={save.isPending}>
                  Save
                </Button>
              )}
            </p>
            <label className="switch-row">
              {current.on ? "On" : "Off"}
              <input
                type="checkbox"
                role="switch"
                aria-label="Require approval for big orders"
                checked={current.on}
                disabled={!mayEdit || save.isPending}
                onChange={(e) => save.mutate({ on: e.target.checked, limit: current.limit })}
              />
            </label>
            {problem && (
              <p className="form-error approval-problem" role="alert">
                {problem}
              </p>
            )}
          </form>
        )}
      </Loaded>
    </Section>
  );
}
