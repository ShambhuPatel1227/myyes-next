"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CircleCheck,
  ClipboardList,
  History,
  MapPin,
  Send,
  TriangleAlert,
} from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { orderTypes } from "@/api/orders-mock";
import { sessionUser, can, dateLabel } from "@/domain/myyes";
import {
  emptyOrder,
  lastOrderAt,
  orderDestination,
  orderFieldProblems,
  submitOrder,
  ticketFields,
  type OrderFields,
} from "@/domain/order-intake";
import { dueText } from "@/domain/response-time";
import { approversFor, defaultRule, holdForApproval, needsApproval } from "@/domain/approvals";
import { useDemo, type OrderTemplate } from "./context";
import { Button, Empty, PageHeading } from "./primitives";
import { useLeaveGuard } from "./use-leave-guard";
import { useLocationView } from "./use-location";

const newKey = () =>
  `ord_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.padEnd(16, "0");

/** Template to form fields; older templates only carry title, positions, shift and details. */
function templateFields(t: OrderTemplate): OrderFields {
  return {
    ...emptyOrder,
    title: t.title,
    positions: String(t.positions),
    shift: t.shift,
    description: t.details,
    ...(t.fields ?? {}),
  };
}

type Saved = {
  /** Over the client's limit: an HR Director decides before YES gets it. */
  held: boolean;
  id: string;
  branch: string;
  reviewer: string;
  by: string;
  warning: string;
};
type Errors = Partial<Record<keyof OrderFields, string>>;

/** One labelled control with its required mark, hint and inline error. */
export function Field({
  id,
  label,
  required = false,
  error,
  hint,
  full = false,
  children,
}: {
  id: string;
  label: string;
  required?: boolean;
  error?: string | undefined;
  hint?: string | undefined;
  full?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={`intake-field ${full ? "full" : ""} ${error ? "invalid" : ""}`}>
      <label htmlFor={id}>
        {label}
        {required && (
          <span className="req" aria-hidden="true">
            {" "}
            *
          </span>
        )}
      </label>
      {children}
      {error ? (
        <small className="field-error" id={`${id}-error`}>
          <TriangleAlert size={12} />
          {error}
        </small>
      ) : (
        hint && (
          <small className="field-hint" id={`${id}-hint`}>
            {hint}
          </small>
        )
      )}
    </div>
  );
}

/**
 * "Submit new order": the inventory's fields in three sections, with the notification
 * destination and next steps beside them, then a saved state with links onward.
 */
export function OrderForm({
  initial,
  replacementFor = "",
  source,
  onCancel,
  guardKeys = [],
}: {
  initial: OrderFields;
  replacementFor?: string;
  /** Where the prefill came from, e.g. "template Packers". */
  source?: string | undefined;
  onCancel: () => void;
  guardKeys?: string[];
}) {
  const demo = useDemo();
  const navigate = useNavigate();
  const view = useLocationView();
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const [start, setStart] = useState<OrderFields>(initial);
  const [f, setF] = useState<OrderFields>(initial);
  const [errors, setErrors] = useState<Errors>({});
  const [problem, setProblem] = useState("");
  const [saved, setSaved] = useState<Saved | null>(null);
  const [saveTemplate, setSaveTemplate] = useState(false);
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey());
  const formRef = useRef<HTMLFormElement>(null);
  const initialKey = JSON.stringify(initial);
  useEffect(() => {
    setStart(initial);
    setF(initial);
    setErrors({});
    setProblem("");
    // Reset only when a different prefill arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialKey]);
  const dirty = !saved && JSON.stringify(f) !== JSON.stringify(start);
  const { dialog } = useLeaveGuard(dirty, guardKeys);
  const destination = orderDestination({
    client,
    locations: demo.db.locations,
    selected: view.selected,
  });
  const rule = demo.db.approvalRules[client?.id ?? ""] ?? defaultRule;
  const canApprove = can(demo.client, "approve-client-order", { preview: demo.preview });
  const approvers = approversFor(
    demo.db.users,
    client?.id ?? "",
    destination.problem === null ? destination.value.location.id : undefined,
  );
  const last =
    destination.problem === null
      ? lastOrderAt(demo.tickets, demo.company, destination.value.location.name)
      : undefined;
  const primaryStaff = demo.db.assignments.find((a) => a.client === client?.id && a.primary)?.staff;
  const reviewer = demo.db.staff.find((s) => s.email === primaryStaff)?.name.split(" ")[0];
  const set = (k: keyof OrderFields) => (e: { target: { value: string } }) => {
    const value = e.target.value;
    setF((x) => ({ ...x, [k]: value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const input = (
    k: keyof OrderFields,
    label: string,
    placeholder: string,
    opts: { required?: boolean; hint?: string; full?: boolean; type?: string } & Record<
      string,
      unknown
    > = {},
  ) => {
    const { required, hint, full, type = "text", ...rest } = opts;
    const id = `order-${k}`;
    return (
      <Field
        id={id}
        label={label}
        required={Boolean(required)}
        error={errors[k]}
        hint={hint}
        full={Boolean(full)}
      >
        <input
          id={id}
          type={type}
          value={f[k]}
          onChange={set(k)}
          placeholder={placeholder}
          required={Boolean(required)}
          aria-invalid={Boolean(errors[k])}
          aria-describedby={errors[k] ? `${id}-error` : hint ? `${id}-hint` : undefined}
          {...rest}
        />
      </Field>
    );
  };
  const submit = () => {
    if (busy || destination.problem !== null) return;
    const fieldErrors = orderFieldProblems(f);
    if (Object.keys(fieldErrors).length) {
      setErrors(fieldErrors);
      setProblem("");
      const first = Object.keys(fieldErrors)[0];
      window.setTimeout(() => document.getElementById(`order-${first}`)?.focus(), 0);
      return;
    }
    setBusy(true);
    const r = submitOrder(f, {
      tickets: demo.tickets,
      company: demo.company,
      author: demo.client?.name ?? "",
      email: demo.client?.email ?? "",
      destination: destination.value,
      replacementFor,
      key: key.current,
      now: NOW,
      date: dateLabel(NOW),
    });
    setBusy(false);
    if (r.problem !== null) {
      setProblem(r.problem);
      return;
    }
    const held = needsApproval(rule, r.value.request?.positions ?? 0, canApprove);
    if (!r.existing && held) {
      demo.setTickets([holdForApproval(r.value, rule.limit), ...demo.tickets]);
      for (const name of approvers)
        demo.notify(
          "client",
          demo.company,
          `${r.value.id} needs your approval: ${r.value.request?.positions} × ${r.value.subject} for ${r.value.author}`,
          `/portal/requests?ticket=${r.value.id}`,
          name,
        );
      // Staff can read this log, so the order itself is not named until it is approved.
      demo.log("client", "approval_requested", "Order approval");
    }
    if (!r.existing && !held) {
      demo.setTickets([r.value, ...demo.tickets]);
      demo.notify("staff", demo.company, `New order ${r.value.id}: ${r.value.subject}`, r.value.id);
      demo.log("client", "ticket.create", r.value.id, { kind: "New order" });
    }
    if (!r.existing) {
      if (saveTemplate)
        demo.setUi((u) => ({
          ...u,
          templates: [
            ...u.templates.filter((x) => x.name !== r.value.subject),
            {
              id: `TPL-${r.value.id}`,
              name: r.value.subject,
              title: r.value.subject,
              positions: r.value.order?.positions ?? 1,
              shift: f.shift,
              details: f.description,
              fields: { ...f },
            },
          ],
        }));
    }
    setSaved({
      id: r.value.id,
      held,
      branch: `${client?.branch ?? "your"} Branch`,
      reviewer: reviewer ?? "A YES representative",
      by: r.value.due ? dueText(r.value.due) : "",
      warning: destination.value.pending
        ? "The home-branch shared inbox is still being verified, so a YES representative will confirm delivery."
        : "",
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (saved)
    return (
      <section className="intake-success" role="status" aria-live="polite">
        <span className="intake-success-icon">
          <CircleCheck size={28} />
        </span>
        <h2>
          {saved.held
            ? `Request ${saved.id} is waiting for approval`
            : `Request ${saved.id} sent to ${saved.branch}`}
        </h2>
        <p>
          {saved.held
            ? `${approvers.join(" or ") || "An HR Director"} has been asked to approve it. It goes to ${saved.branch} after that.`
            : `${saved.reviewer} will review it${saved.by && ` by ${saved.by}`}.`}
        </p>
        <p className="muted">
          {saved.held
            ? "You will be notified when it is approved or declined."
            : saved.warning || "Replies arrive in Requests & Questions and in your notifications."}
          {saveTemplate && " It was also saved as an order template."}
        </p>
        <div className="intake-success-actions">
          {can(demo.client, "requests") && (
            <Link
              className="action action-primary"
              to="/portal/requests"
              search={{ ticket: saved.id }}
            >
              Open ticket
              <ArrowUpRight size={15} />
            </Link>
          )}
          <Link className="action" to="/portal/orders/$id" params={{ id: saved.id }}>
            Track this order
          </Link>
          <Button
            onClick={() => {
              key.current = newKey();
              setStart(emptyOrder);
              setF(emptyOrder);
              setSaveTemplate(false);
              setSaved(null);
              navigate({
                to: ".",
                search: (prev) => ({
                  ...prev,
                  template: undefined,
                  duplicate: undefined,
                  replacement_for: undefined,
                }),
                replace: true,
              });
            }}
          >
            Submit another order
          </Button>
        </div>
      </section>
    );

  const sites = view.allowed;
  return (
    <div className="intake-layout">
      <form
        ref={formRef}
        className="intake-card"
        noValidate
        aria-labelledby="order-form-title"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <h2 id="order-form-title" className="sr-only">
          Order details
        </h2>
        {(replacementFor || source) && (
          <p className="intake-note">
            <ClipboardList size={16} />
            {replacementFor
              ? `Replacement staffing for ${replacementFor}. Associates needed can't exceed the open replacement demand.`
              : `Prefilled from ${source}. Review every field before you submit.`}
          </p>
        )}
        {last && !replacementFor && (
          <button
            type="button"
            className="action last-order"
            onClick={() => {
              // Dates belong to the earlier order, so they are asked for again.
              setF({ ...ticketFields(last), start: "", end: "" });
              setErrors({});
              toast.success(`Filled in from ${last.id}`, {
                description: "Check every field and add a start date.",
              });
            }}
          >
            <History size={15} />
            Use details from my last order at this site
          </button>
        )}
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">01</span>Position
          </legend>
          <div className="intake-grid">
            {input("title", "Job title", "e.g. Machine Operator", {
              required: true,
              autoComplete: "off",
            })}
            {input("positions", "Associates needed", "e.g. 4", {
              required: true,
              type: "number",
              min: 1,
              step: 1,
              inputMode: "numeric",
              ...(needsApproval(rule, Number(f.positions), canApprove)
                ? {
                    hint: `Orders over ${rule.limit} need HR Director approval before they go to YES.`,
                  }
                : {}),
            })}
            {input("department", "Department", "e.g. Production")}
            {input("supervisor", "Reporting supervisor", "e.g. Pat Molina")}
            <Field
              id="order-description"
              label="Brief description"
              full
              hint="What the role does day to day."
            >
              <textarea
                id="order-description"
                rows={3}
                value={f.description}
                onChange={set("description")}
                placeholder="Describe the role and key responsibilities..."
                aria-describedby="order-description-hint"
              />
            </Field>
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Pay and schedule
          </legend>
          <div className="intake-grid">
            {input("pay", "Pay", "e.g. $18/hr, DOE")}
            <Field id="order-type" label="Type">
              <select id="order-type" value={f.type} onChange={set("type")}>
                <option value="">Select type...</option>
                {orderTypes.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            {input("shift", "Shift", "e.g. A, B/D, Nights")}
            {input("schedule", "Schedule", "e.g. M-F 6am-6pm")}
            {input("line", "Line", "e.g. Line 3")}
            <div className="intake-field intake-pair">
              {input("start", "Start date", "", { type: "date" })}
              {input("end", "End date", "", {
                type: "date",
                min: f.start || undefined,
                hint: "Leave blank if open-ended.",
              })}
            </div>
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">03</span>Instructions
          </legend>
          <div className="intake-grid">
            {input("requirements", "Any requirements?", "e.g. drug test, steel-toe boots", {
              full: true,
              hint: "Optional. Background check, drug test, certifications. YES confirms these with you.",
            })}
            <Field id="order-instructions" label="Special instructions" full>
              <textarea
                id="order-instructions"
                rows={3}
                value={f.instructions}
                onChange={set("instructions")}
                placeholder="Where to report, what to bring, who to ask for..."
              />
            </Field>
            <Field id="order-notes" label="Other notes" full>
              <textarea
                id="order-notes"
                rows={2}
                value={f.notes}
                onChange={set("notes")}
                placeholder="Anything else we should know..."
              />
            </Field>
            <label className="check-row full">
              <input
                type="checkbox"
                checked={saveTemplate}
                onChange={(e) => setSaveTemplate(e.target.checked)}
              />
              <span>
                Save as an order template
                <small>Reuse these details for your next order.</small>
              </span>
            </label>
          </div>
        </fieldset>
        {problem && (
          <p className="form-error intake-problem" role="alert">
            <TriangleAlert size={15} />
            {problem}
          </p>
        )}
        <div className="intake-actions">
          <small>
            <span className="req" aria-hidden="true">
              *
            </span>{" "}
            Required.{" "}
            {destination.problem !== null
              ? "Choose the location this order is for before you submit."
              : "Demo only: the order is added to your requests and no email is sent."}
          </small>
          <div>
            <Button type="button" onClick={onCancel}>
              Cancel
            </Button>
            <Button primary type="submit" disabled={destination.problem !== null || busy}>
              <Send size={15} />
              {busy ? "Submitting..." : "Submit order"}
            </Button>
          </div>
        </div>
      </form>
      <aside className="intake-aside" aria-label="About this order">
        <section className={`intake-panel destination ${destination.problem ? "failed" : ""}`}>
          <h3>
            <MapPin size={15} />
            {destination.problem !== null
              ? "Order destination unavailable"
              : destination.value.pending
                ? "Home-branch shared inbox pending verification"
                : "Order notification destination"}
          </h3>
          {destination.problem === null ? (
            <>
              <strong>{destination.value.branch}</strong>
              <small>{destination.value.email || "Shared inbox not verified yet"}</small>
              <small>{destination.value.location.name}</small>
            </>
          ) : (
            <>
              <p>{destination.problem}</p>
              {sites.length > 0 && (
                <label className="intake-site">
                  <span>Order for</span>
                  <select
                    value={view.selected ?? ""}
                    onChange={(e) =>
                      navigate({
                        to: ".",
                        search: (prev) => ({ ...prev, location: e.target.value || undefined }),
                        replace: true,
                      })
                    }
                  >
                    <option value="">Choose a location...</option>
                    {sites.map((l) => (
                      <option key={l.id} value={l.name}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </>
          )}
        </section>
        {demo.ui.templates.length > 0 && (
          <section className="intake-panel">
            <h3>Start from a template</h3>
            <select
              aria-label="Start from a template"
              value=""
              onChange={(e) => {
                const t = demo.ui.templates.find((x) => x.id === e.target.value);
                if (t) {
                  setF(templateFields(t));
                  setErrors({});
                }
              }}
            >
              <option value="">Choose a template…</option>
              {demo.ui.templates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </section>
        )}
        <section className="intake-panel intake-next-panel">
          <h3>What happens next</h3>
          <ol className="intake-next">
            <li>
              <span className="intake-step">01</span>
              {needsApproval(rule, Number(f.positions), canApprove)
                ? "Your HR Director approves it, then your YES branch gets it."
                : "Your YES branch gets the order right away."}
            </li>
            <li>
              <span className="intake-step">02</span>A recruiter reviews it and replies in Requests
              &amp; Questions if anything is unclear.
            </li>
            <li>
              <span className="intake-step">03</span>
              Track sourcing and fills in Open Orders.
            </li>
          </ol>
        </section>
      </aside>
      {dialog}
    </div>
  );
}

/** `/portal/orders/new`: the order form as its own page, prefilled from the URL when asked. */
export function NewOrderPage() {
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const view = useLocationView();
  const user = sessionUser(demo.client);
  const canOrder = can(user, "write", { preview: demo.preview });
  const template = demo.ui.templates.find((t) => t.id === search.template);
  const duplicate = demo.tickets.find(
    (t) =>
      t.id === search.duplicate &&
      t.kind === "New order" &&
      (t.client ?? demo.company) === demo.company,
  );
  const initial = useMemo(
    () => (template ? templateFields(template) : duplicate ? ticketFields(duplicate) : emptyOrder),
    [template, duplicate],
  );
  const back = () =>
    navigate({
      to: "/portal/orders",
      search: view.selected ? { location: view.selected } : {},
    });
  return (
    <>
      <Link
        className="back-link"
        to="/portal/orders"
        search={view.selected ? { location: view.selected } : {}}
      >
        <ArrowLeft size={15} />
        Open Orders
      </Link>
      <PageHeading
        title="Submit new order"
        subtitle="Tell your YES branch who you need and when. It takes about two minutes."
      />
      {canOrder ? (
        <OrderForm
          initial={initial}
          replacementFor={search.replacement_for ?? ""}
          source={
            template
              ? `template "${template.name}"`
              : duplicate
                ? `order #${duplicate.id}`
                : undefined
          }
          onCancel={back}
        />
      ) : (
        <Empty
          text={
            demo.preview
              ? "Orders can't be submitted in read-only preview."
              : "Your access does not include submitting orders. Ask your company administrator."
          }
        />
      )}
    </>
  );
}
