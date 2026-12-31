"use client";

import { Lock, LoaderCircle, TriangleAlert } from "lucide-react";
import {
  billRates,
  detailFields,
  draftProblems,
  jobRules,
  requestFields,
  settingFields,
  type DraftField,
  type DraftKey,
  type DraftTag,
  type JobDraft,
} from "@/domain/job-draft";
import { Badge, Button } from "./primitives";
import { DateInput } from "./controls";

const usd = (n: number | null) => (n === null ? "—" : `$${n.toFixed(2)}`);

/** The Avionté job order draft beside the client's request: staff complete it, then approve it. */
export function JobDraftPanel({
  values,
  tags,
  dirty,
  off,
  blocked,
  busy,
  onChange,
  onApprove,
  onSave,
  onManual,
}: {
  values: JobDraft;
  tags: Record<DraftKey, DraftTag>;
  dirty: boolean;
  off: boolean;
  /** Why approval is not possible yet, beyond missing values. */
  blocked?: string | undefined;
  busy: boolean;
  onChange: (key: DraftKey, value: string) => void;
  onApprove: () => void;
  onSave: () => void;
  onManual: () => void;
}) {
  const problems = draftProblems(values);
  const left = Object.keys(problems).length;
  const bills = billRates(values);
  const control = (f: DraftField) => {
    const id = `draft-${f.key}`;
    const problem = problems[f.key];
    const common = {
      id,
      value: values[f.key],
      disabled: off || busy,
      "aria-invalid": Boolean(problem),
      "aria-describedby": problem ? `${id}-problem` : undefined,
      onChange: (e: { target: { value: string } }) => onChange(f.key, e.target.value),
    };
    if (f.kind === "area") return <textarea rows={2} {...common} />;
    if (f.kind === "select")
      return (
        <select {...common}>
          <option value="">Choose…</option>
          {f.options?.map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      );
    if (f.kind === "date")
      return (
        <DateInput
          id={common.id}
          value={common.value}
          disabled={common.disabled}
          invalid={Boolean(problem)}
          describedBy={common["aria-describedby"]}
          onChange={(day) => onChange(f.key, day)}
        />
      );
    const input = (
      <input
        type="text"
        inputMode={f.kind === "number" ? "decimal" : undefined}
        autoComplete="off"
        {...common}
      />
    );
    return f.prefix || f.suffix ? (
      <span className="draft-affix">
        {f.prefix && <span aria-hidden="true">{f.prefix}</span>}
        {input}
        {f.suffix && <span aria-hidden="true">{f.suffix}</span>}
      </span>
    ) : (
      input
    );
  };
  const problem = (key: DraftKey) =>
    problems[key] && (
      <small className="draft-problem" id={`draft-${key}-problem`}>
        <TriangleAlert size={12} aria-hidden="true" />
        {problems[key]}
      </small>
    );
  const row = (f: DraftField) => (
    <div
      key={f.key}
      className={`draft-field ${f.kind === "area" ? "full" : ""} ${problems[f.key] ? "needs" : ""}`}
    >
      <span className="draft-label">
        <label htmlFor={`draft-${f.key}`}>{f.label}</label>
        <em className={`draft-tag ${tags[f.key] === "Set by staff" ? "by-staff" : ""}`}>
          {tags[f.key]}
        </em>
      </span>
      {control(f)}
      {problem(f.key)}
    </div>
  );
  return (
    <section className="order-card job-draft" aria-label="Avionté job order" id="job-draft">
      <div className="draft-head">
        <h3>Avionté job order</h3>
        <Badge tone={left ? "amber" : "green"}>
          {left ? `${left} value${left === 1 ? "" : "s"} needed` : "Ready to approve"}
        </Badge>
      </div>
      <h4>From the request</h4>
      <div className="draft-grid">{requestFields.map(row)}</div>
      <h4>Custom job details</h4>
      <table className="draft-details">
        <thead>
          <tr>
            <th>Detail</th>
            <th>Active</th>
            <th>Value</th>
            <th>Source</th>
          </tr>
        </thead>
        <tbody>
          {detailFields.map((f) => (
            <tr key={f.key} className={problems[f.key] ? "needs" : ""}>
              <td>
                <label htmlFor={`draft-${f.key}`}>{f.label}</label>
              </td>
              <td>
                <span className="draft-locked">
                  <Lock size={12} aria-hidden="true" />
                  Yes
                </span>
              </td>
              <td>
                {control(f)}
                {problem(f.key)}
              </td>
              <td>
                <em className={`draft-tag ${tags[f.key] === "Set by staff" ? "by-staff" : ""}`}>
                  {tags[f.key]}
                </em>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <h4>From client settings</h4>
      <p className="muted draft-info">Job ads need min and max pay.</p>
      <div className="draft-grid">{settingFields.map(row)}</div>
      <h4>
        Rules <em className="draft-tag">Rule</em>
      </h4>
      <dl className="draft-rules">
        {jobRules.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>
              <Lock size={12} aria-hidden="true" />
              {v}
            </dd>
          </div>
        ))}
      </dl>
      <h4>
        Bill rates <em className="draft-tag">Calculated</em>
      </h4>
      <dl className="draft-rules">
        <div>
          <dt>Min bill rate</dt>
          <dd>{usd(bills.min)}</dd>
        </div>
        <div>
          <dt>Target bill rate</dt>
          <dd>{usd(bills.target)}</dd>
        </div>
        <div>
          <dt>Max bill rate</dt>
          <dd>{usd(bills.max)}</dd>
        </div>
      </dl>
      <div className="draft-actions">
        {(blocked || (left > 0 && !off)) && (
          <p className="muted" id="draft-blocked">
            {blocked ?? "Fill in the values marked in amber to approve."}
          </p>
        )}
        <Button
          primary
          disabled={off || busy || left > 0 || Boolean(blocked)}
          onClick={onApprove}
          className="draft-approve"
        >
          {busy && <LoaderCircle size={15} className="spin" aria-hidden="true" />}
          {busy ? "Creating in Avionté…" : "Approve & create in Avionté"}
        </Button>
        <Button disabled={off || busy || !dirty} onClick={onSave}>
          Save draft
        </Button>
        <button
          type="button"
          className="table-text-button"
          disabled={off || busy || Boolean(blocked)}
          onClick={onManual}
        >
          Record Avionté number manually
        </button>
      </div>
    </section>
  );
}
