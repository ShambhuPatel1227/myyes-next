"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { LoaderCircle, Lock, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { approveJobOrder, jobDraftOptions, saveJobDraft, staffOrdersKey } from "@/api/staff-orders";
import {
  draftChanges,
  draftControl,
  draftEntry,
  draftParts,
  type DraftEntries,
  type DraftEntry,
  type DraftField,
  type JobDraft,
  type StaffOrderDetail,
} from "@/domain/staff-orders";
import { can } from "@/domain/myyes";
import { Link } from "@/lib/navigation";
import { useDemo } from "./context";
import { Badge, Button } from "./primitives";
import type { Act } from "./staff-order-detail";
import { Problem } from "./staff-orders";
import { useLeaveGuard } from "./use-leave-guard";
import { Loaded } from "./use-orders";
import { DateInput } from "./controls";

interface Props {
  o: StaffOrderDetail;
  email: string;
  /** Another change on this order is running. */
  busy: boolean;
  act: Act;
  /** Opens the form for a job that was entered in Avionté by hand. */
  onManual: (() => void) | undefined;
}

/** The Avionté job order: staff review the draft, then create the job. */
export function StaffJobDraft(props: Props) {
  const draft = useQuery(jobDraftOptions(props.email, props.o.id));
  return (
    <section className="order-card job-draft" aria-label="Avionté job order">
      <Loaded query={draft}>{(d) => <DraftForm {...props} draft={d} />}</Loaded>
    </section>
  );
}

const usd = (n: number | null) => (n === null ? "—" : `$${n.toFixed(2)}`);

function DraftForm({ o, email, busy, act, onManual, draft }: Props & { draft: JobDraft }) {
  const { staff } = useDemo();
  const cache = useQueryClient();
  const [entries, setEntries] = useState<DraftEntries>({});
  const [creating, setCreating] = useState(false);
  const { changes, problems } = draftChanges(draft.fields, entries);
  const wrong = Object.keys(problems).length > 0;
  const dirty = wrong || Object.keys(changes).length > 0;
  const guard = useLeaveGuard(dirty);
  const save = useMutation({
    mutationFn: () => saveJobDraft(o.id, draft.version, changes),
    onSuccess: (next) => {
      cache.setQueryData(jobDraftOptions(email, o.id).queryKey, next);
      setEntries({});
      toast.success("Draft saved");
    },
    onSettled: () => cache.invalidateQueries({ queryKey: staffOrdersKey(email) }),
  });
  const off = busy || save.isPending;
  const known = new Set(draft.fields.map((f) => f.key));
  // Avionté IDs that are kept in the client's settings, not in this form.
  const setup = draft.missing.filter((m) => !known.has(m.key));
  const left = draft.missing.length;
  const parts = draftParts(draft.fields);
  const row = (field: DraftField) => (
    <Row
      key={field.key}
      field={field}
      entry={entries[field.key] ?? draftEntry(field)}
      problem={problems[field.key] ?? draft.missing.find((m) => m.key === field.key)?.message}
      off={off}
      onChange={(entry) => setEntries((all) => ({ ...all, [field.key]: entry }))}
    />
  );
  const bills = {
    minPay: draft.billRates.min,
    targetPay: draft.billRates.target,
    maxPay: draft.billRates.max,
  };
  const blocked = !o.actions.includes("approve")
    ? "Your role can prepare this job order but not create it in Avionté."
    : o.requestStatus === "received"
      ? "Claim or assign this order before you create the job."
      : dirty
        ? "Save your changes before you create the job."
        : left > 0
          ? "Fill in the values marked in amber to create the job."
          : "";
  return (
    <>
      <div className="draft-head">
        <div>
          <h3>Avionté job order</h3>
          <p className="muted">
            Review the draft, then create the job in Avionté. Use this form to fill gaps or retry
            after a refusal.
          </p>
        </div>
        <Badge tone={left ? "amber" : "green"}>
          {left ? `${left} value${left === 1 ? "" : "s"} needed` : "Complete"}
        </Badge>
      </div>
      {setup.length > 0 && (
        <p className="form-error" role="note">
          Missing Avionté IDs in this client&apos;s settings: {setup.map((m) => m.label).join(", ")}
          .{" "}
          {can(staff, "manage-clients") ? (
            <Link to="/admin/job-settings" search={{ client: o.client.name }}>
              Add them in Client job settings
            </Link>
          ) : (
            "Ask someone who manages this client to add them in Client job settings."
          )}
        </p>
      )}
      <p className="muted draft-info">
        Worksite: {[draft.worksite.name, draft.worksite.address].filter(Boolean).join(", ")}.
        {draft.requestedPay && ` The client asked for pay of ${draft.requestedPay}.`} Empty a field
        to return to its original value.
      </p>
      <h4>From the client request</h4>
      <div className="draft-grid">{parts.request.map(row)}</div>
      <h4>Custom job details</h4>
      <p className="muted draft-info">All five are sent to Avionté as active.</p>
      <div className="draft-grid">{parts.details.map(row)}</div>
      <h4>YES-only fields</h4>
      <div className="draft-grid">{parts.yesOnly.map(row)}</div>
      <dl className="draft-rules">
        <Fixed label="Overtime">Paid and Billed OT</Fixed>
        <Fixed label="Overtime rule">US FED</Fixed>
        <Fixed label="End date">None</Fixed>
      </dl>
      <h4>Pay and bill rates</h4>
      <p className="muted draft-info">
        Job ads need a min and max pay. Bill rate is pay plus markup, calculated when you save.
      </p>
      <div className="draft-pay">
        {parts.pay.map((field) => (
          <div key={field.key}>
            {row(field)}
            <p className="draft-bill">
              Bill <strong>{usd(bills[field.key as keyof typeof bills])}</strong>
            </p>
          </div>
        ))}
      </div>
      <Problem error={save.error} />
      <div className="draft-actions">
        {blocked && <p className="muted">{blocked}</p>}
        <Button
          primary
          className="draft-approve"
          disabled={off || blocked !== "" || !draft.readyToApprove}
          onClick={() => {
            setCreating(true);
            // The hash proves that what is created is exactly what is on this screen.
            act(
              () =>
                approveJobOrder(o.id, draft.version, draft.hash).finally(() => setCreating(false)),
              "Job order created in Avionté",
            );
          }}
        >
          {creating && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
          {creating ? "Creating in Avionté…" : "Create in Avionté"}
        </Button>
        <Button disabled={off || !dirty || wrong} onClick={() => save.mutate()}>
          {save.isPending ? "Saving…" : "Save draft"}
        </Button>
        {onManual && (
          <Button disabled={off} onClick={onManual}>
            Record Avionté number manually
          </Button>
        )}
      </div>
      {guard.dialog}
    </>
  );
}

const Fixed = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt>{label}</dt>
    <dd>
      <Lock size={12} aria-hidden="true" />
      {children}
    </dd>
  </div>
);

function Row({
  field,
  entry,
  problem,
  off,
  onChange,
}: {
  field: DraftField;
  entry: DraftEntry;
  problem: string | undefined;
  off: boolean;
  onChange: (entry: DraftEntry) => void;
}) {
  const { kind, options = [] } = draftControl(field.key);
  const id = `draft-${field.key}`;
  const wide = kind === "area" || kind === "ref";
  const common = {
    id,
    value: entry.text,
    disabled: off,
    "aria-invalid": Boolean(problem),
    "aria-describedby": problem ? `${id}-problem` : undefined,
    onChange: (e: { target: { value: string } }) => onChange({ ...entry, text: e.target.value }),
  };
  return (
    <div className={`draft-field ${wide ? "full" : ""} ${problem ? "needs" : ""}`}>
      <span className="draft-label">
        <label htmlFor={id}>{field.label}</label>
        <em className={`draft-tag ${field.source === "Set by staff" ? "by-staff" : ""}`}>
          {field.source}
        </em>
      </span>
      {kind === "area" ? (
        <textarea rows={2} {...common} />
      ) : kind === "select" ? (
        <select {...common}>
          <option value="">Choose…</option>
          {/* A client's settings may hold a value that is not in the usual list. */}
          {[...new Set([...options, entry.text])].filter(Boolean).map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      ) : kind === "date" ? (
        <DateInput
          id={id}
          value={entry.text}
          disabled={off}
          invalid={Boolean(problem)}
          describedBy={common["aria-describedby"]}
          onChange={(day) => onChange({ ...entry, text: day })}
        />
      ) : (
        <input
          type="text"
          inputMode={kind === "number" ? "decimal" : kind === "count" ? "numeric" : undefined}
          autoComplete="off"
          placeholder={kind === "ref" ? "Name" : undefined}
          {...common}
        />
      )}
      {kind === "ref" && (
        <input
          aria-label={`${field.label}: Avionté ID`}
          placeholder="Avionté ID"
          inputMode="numeric"
          autoComplete="off"
          disabled={off}
          value={entry.number ?? ""}
          onChange={(e) => onChange({ ...entry, number: e.target.value })}
        />
      )}
      {problem && (
        <small className="draft-problem" id={`${id}-problem`}>
          <TriangleAlert size={12} aria-hidden="true" />
          {problem}
        </small>
      )}
    </div>
  );
}
