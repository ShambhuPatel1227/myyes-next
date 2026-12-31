"use client";

import { useState } from "react";
import { CircleCheck } from "lucide-react";
import { applyHeadcount, approveHeadcount, completeTask } from "@/api/staff-requests";
import { isClosed, TASKS, type StaffRequestDetail } from "@/domain/request-contract";
import { when } from "./admin-ui";
import { Button } from "./primitives";

interface Part {
  r: StaffRequestDetail;
  busy: boolean;
  act: (run: () => Promise<StaffRequestDetail>, done: string) => void;
}

/** The steps to finish before this request can be closed. */
export function Checklist({ r, busy, act }: Part) {
  if (r.tasks.length === 0) return null;
  const may = r.actions.includes("complete_task");
  return (
    <section className="order-card" aria-label="Checklist">
      <h3>Checklist</h3>
      <ul className="task-list">
        {r.tasks.map((t) => (
          <li key={t.task}>
            <label className="check-row">
              <input
                type="checkbox"
                checked={t.doneAt !== null}
                disabled={busy || !may}
                onChange={(e) => {
                  const done = e.target.checked;
                  act(
                    () => completeTask(r, t.task, done),
                    done ? "Step finished" : "Step opened again",
                  );
                }}
              />
              <span>
                {TASKS[t.task] ?? t.task.replaceAll("_", " ")}
                {t.doneAt && <small>{[when(t.doneAt), t.by].filter(Boolean).join(" · ")}</small>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Approve the new number, and confirm it once Avionté has it. */
export function HeadcountApproval({ r, busy, act }: Part) {
  const change = r.headcountChange;
  const [stop, setStop] = useState(change?.stopPostings ?? false);
  if (!change) return null;
  const may = (action: string) => r.actions.includes(action);
  const open = !isClosed(r.status);
  const left = r.tasks.some((t) => t.doneAt === null);
  return (
    <section className="order-card" aria-label="Update Avionté job order">
      <h3>Update Avionté job order</h3>
      <dl className="headcount-change">
        <div>
          <dt>{change.appliedAt ? "Was" : "Current positions"}</dt>
          <dd>{change.from}</dd>
        </div>
        <div>
          <dt>New positions</dt>
          <dd>{change.to}</dd>
        </div>
      </dl>
      {change.appliedAt ? (
        <p className="job-created" role="status">
          <CircleCheck size={17} aria-hidden="true" />
          Updated in Avionté {when(change.appliedAt)}.
        </p>
      ) : !open ? null : change.approvedAt ? (
        <>
          <p>
            {r.updatesAvionte
              ? "Approved. myYES sends the new number to Avionté."
              : `Approved. Change the job order to ${change.to} positions in Avionté, then confirm it here. myYES checks the number before it closes the request.`}
          </p>
          {left && <p className="muted">Finish the checklist first.</p>}
          {may("apply_headcount") && (
            <Button
              primary
              disabled={busy || left}
              onClick={() => act(() => applyHeadcount(r), "Headcount updated")}
            >
              {r.updatesAvionte ? "Update in Avionté" : "I changed it in Avionté"}
            </Button>
          )}
        </>
      ) : may("approve_headcount") ? (
        <>
          <label className="check-row">
            <input
              type="checkbox"
              checked={stop}
              disabled={busy}
              onChange={(e) => setStop(e.target.checked)}
            />
            <span>
              Also stop job postings
              <small>It adds a step to the checklist.</small>
            </span>
          </label>
          <Button
            primary
            disabled={busy}
            onClick={() => act(() => approveHeadcount(r, stop), "Headcount approved")}
          >
            {r.updatesAvionte && !stop ? "Approve & update in Avionté" : "Approve"}
          </Button>
        </>
      ) : (
        <p className="muted">Someone who can approve orders needs to approve this change.</p>
      )}
    </section>
  );
}
