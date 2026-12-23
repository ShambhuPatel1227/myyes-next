"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import {
  ArrowLeft,
  BriefcaseBusiness,
  Check,
  MessageCircleQuestion,
  Search,
  Send,
  TriangleAlert,
  UserCog,
  UsersRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { NOW, type Associate, type Ticket } from "@/api/mock";
import { accounts, can, dateLabel } from "@/domain/myyes";
import { emptyOrder } from "@/domain/order-intake";
import { clientOrders } from "@/domain/portal-orders";
import { QUESTION_HELD } from "@/domain/questions";
import {
  ASSOCIATE_REQUEST_FIELDS,
  ASSOCIATE_REQUEST_TYPES,
  PRIORITIES,
  REQUEST_TYPES,
  WORKER_REQUEST_SAVED,
  associateFacts,
  associateRequestProblems,
  submitAssociateRequest,
  submitWorkerRequest,
  workerRequestProblems,
  type RequestType,
} from "@/domain/request-intake";
import { KIND_FEATURE } from "@/domain/requests";
import { jobNo } from "@/domain/job-orders";
import { useRequisitions, useWorkspace } from "./use-data";
import { useDemo } from "./context";
import { Field, OrderForm } from "./order-form";
import { Button, Empty, PageHeading } from "./primitives";
import { QuestionForm } from "./questions-page";
import { useLeaveGuard } from "./use-leave-guard";
import { useLocationView } from "./use-location";

const newKey = (p: string) =>
  `${p}_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`.padEnd(16, "0");
const ICONS: Record<RequestType, ReactNode> = {
  question: <MessageCircleQuestion size={20} />,
  order: <BriefcaseBusiness size={20} />,
  associate: <UserCog size={20} />,
  workers: <UsersRound size={20} />,
};
const GUARD = ["type"];

function NextSteps({ children }: { children?: ReactNode }) {
  return (
    <section className="intake-panel intake-next-panel">
      <h3>What happens next</h3>
      <ol className="intake-next">
        <li>
          <span className="intake-step">01</span>
          Your request opens in Requests &amp; Questions right away.
        </li>
        <li>
          <span className="intake-step">02</span>
          {children ?? "Your YES team reviews it and replies there."}
        </li>
        <li>
          <span className="intake-step">03</span>
          You get a notification when they reply or need something from you.
        </li>
      </ol>
    </section>
  );
}

/** Active associates in the location view, sorted by name. */
function useScopedAssociates(includeEnded = false) {
  const data = useWorkspace();
  const view = useLocationView();
  return useMemo(
    () =>
      data.associates
        .filter(
          (a) =>
            (includeEnded || a.status === "Active") &&
            (!view.names || view.names.includes(a.location)),
        )
        .sort((a, b) => a.name.localeCompare(b.name)),
    [data.associates, view.names, includeEnded],
  );
}

function useAfterSave() {
  const demo = useDemo();
  const view = useLocationView();
  const navigate = useNavigate();
  return (t: Ticket, existing: boolean, release: () => void, message: string) => {
    if (!existing) {
      demo.setTickets((all) => [t, ...all]);
      demo.notify("staff", demo.company, `New ${t.kind.toLowerCase()} ${t.id}: ${t.subject}`, t.id);
      demo.log("client", "ticket.create", t.id, { kind: t.kind });
      toast.success(message);
    }
    release();
    navigate({
      to: "/portal/requests",
      search: { ticket: t.id, ...(view.selected ? { location: view.selected } : {}) },
    });
  };
}

/** Associate change request: the inventory's request types with their own fields. */
function AssociateRequestForm({ onCancel }: { onCancel: () => void }) {
  const demo = useDemo();
  const search = useSearch();
  const people = useScopedAssociates();
  const save = useAfterSave();
  const [associateId, setAssociateId] = useState(
    people.some((a) => a.id === search.associate) ? (search.associate ?? "") : "",
  );
  const [requestType, setRequestType] = useState("");
  const [details, setDetails] = useState("");
  const [priority, setPriority] = useState("normal");
  const [values, setValues] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const key = useRef(newKey("ar"));
  const guard = useLeaveGuard(Boolean(associateId || requestType || details.trim()), GUARD);
  const a = people.find((x) => x.id === associateId);
  const facts = a ? associateFacts(a, NOW) : null;
  const fields = ASSOCIATE_REQUEST_FIELDS[requestType] ?? [];
  const clear = (k: string) => errors[k] && setErrors((e) => ({ ...e, [k]: "" }));
  const chooseType = (t: string) => {
    setRequestType(t);
    clear("requestType");
    setValues(
      Object.fromEntries(
        (ASSOCIATE_REQUEST_FIELDS[t] ?? [])
          .filter((f) => f.initial)
          .map((f) => [f.key, f.initial ?? ""]),
      ),
    );
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const input = { associateId, requestType, details, priority, values };
    const found = associateRequestProblems(input);
    if (Object.keys(found).length) {
      setErrors(found);
      setProblem("");
      const first = Object.keys(found)[0];
      document.getElementById(`ar-${first}`)?.focus();
      return;
    }
    const r = submitAssociateRequest(input, {
      tickets: demo.tickets,
      company: demo.company,
      author: demo.client?.name ?? "",
      key: key.current,
      now: NOW,
      date: dateLabel(NOW),
      associates: people,
    });
    if (r.problem !== null) {
      setProblem(r.problem);
      return;
    }
    save(r.value, r.existing, guard.release, "Your request was submitted.");
  };
  const err = (k: string) => errors[k] || undefined;
  return (
    <div className="intake-layout">
      <form className="intake-card" noValidate onSubmit={submit} aria-label="Associate change">
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">01</span>Associate
          </legend>
          <div className="intake-grid">
            <Field id="ar-associate" label="Associate" required error={err("associate")} full>
              <select
                id="ar-associate"
                value={associateId}
                aria-invalid={Boolean(err("associate"))}
                onChange={(e) => {
                  setAssociateId(e.target.value);
                  clear("associate");
                }}
              >
                <option value="">Select an associate...</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {p.position} · {p.location}
                  </option>
                ))}
              </select>
            </Field>
            {a && (
              <Field id="ar-placement" label="Placement" full>
                <select id="ar-placement" value={a.id} disabled>
                  <option value={a.id}>
                    {a.position} · {dateLabel(a.start)}
                  </option>
                </select>
              </Field>
            )}
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Request
          </legend>
          <div className="intake-grid">
            <Field id="ar-requestType" label="Request type" required error={err("requestType")}>
              <select
                id="ar-requestType"
                value={requestType}
                aria-invalid={Boolean(err("requestType"))}
                onChange={(e) => chooseType(e.target.value)}
              >
                <option value="">Select request type...</option>
                {ASSOCIATE_REQUEST_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </Field>
            <div className="intake-field">
              <span className="intake-label" id="ar-priority-label">
                Priority
              </span>
              <div className="segmented" role="radiogroup" aria-labelledby="ar-priority-label">
                {PRIORITIES.map(([v, label]) => (
                  <label key={v} className={priority === v ? "checked" : ""}>
                    <input
                      type="radio"
                      name="request-priority"
                      value={v}
                      checked={priority === v}
                      onChange={() => setPriority(v)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            {fields.map((f) => {
              const id = `ar-${f.key}`;
              const value = values[f.key] ?? "";
              const setV = (v: string) => {
                setValues((x) => ({ ...x, [f.key]: v }));
                clear(f.key);
              };
              if (f.kind === "readonly")
                return (
                  <Field key={f.key} id={id} label={f.label}>
                    <input id={id} readOnly value={facts && f.from ? facts[f.from] : ""} />
                  </Field>
                );
              if (f.kind === "radio")
                return (
                  <div className="intake-field" key={f.key}>
                    <span className="intake-label" id={`${id}-label`}>
                      {f.label}
                    </span>
                    <div className="segmented" role="radiogroup" aria-labelledby={`${id}-label`}>
                      {f.options?.map(([v, label]) => (
                        <label key={v} className={value === v ? "checked" : ""}>
                          <input
                            type="radio"
                            name={f.key}
                            value={v}
                            checked={value === v}
                            onChange={() => setV(v)}
                          />
                          {label}
                        </label>
                      ))}
                    </div>
                  </div>
                );
              if (f.kind === "checkbox")
                return (
                  <label className="check-row" key={f.key}>
                    <input
                      type="checkbox"
                      checked={value === "1"}
                      onChange={(e) => setV(e.target.checked ? "1" : "")}
                    />
                    <span>{f.label}</span>
                  </label>
                );
              if (f.kind === "select")
                return (
                  <Field key={f.key} id={id} label={f.label} error={err(f.key)}>
                    <select id={id} value={value} onChange={(e) => setV(e.target.value)}>
                      {f.options?.map(([v, label]) => (
                        <option key={v} value={v}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </Field>
                );
              return (
                <Field
                  key={f.key}
                  id={id}
                  label={f.label}
                  required={Boolean(f.required)}
                  error={err(f.key)}
                >
                  <input
                    id={id}
                    type={f.kind}
                    value={value}
                    placeholder={f.placeholder}
                    disabled={f.key === "new_end_date" && values["indefinite"] === "1"}
                    min={f.kind === "number" ? 1 : undefined}
                    max={f.kind === "number" ? 99 : undefined}
                    aria-invalid={Boolean(err(f.key))}
                    onChange={(e) => setV(e.target.value)}
                  />
                </Field>
              );
            })}
            <Field id="ar-details" label="Details" required error={err("details")} full>
              <textarea
                id="ar-details"
                rows={4}
                value={details}
                placeholder="Describe your request..."
                aria-invalid={Boolean(err("details"))}
                onChange={(e) => {
                  setDetails(e.target.value);
                  clear("details");
                }}
              />
            </Field>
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
            Required. Demo only: the request is added to your requests and no email is sent.
          </small>
          <div>
            <Button type="button" onClick={onCancel}>
              Cancel
            </Button>
            <Button primary type="submit">
              <Send size={15} />
              Submit Request
            </Button>
          </div>
        </div>
      </form>
      <aside className="intake-aside" aria-label="About this request">
        <section className="intake-panel">
          <h3>Associate</h3>
          {a && facts ? (
            <dl className="intake-facts">
              <div>
                <dt>Name</dt>
                <dd>
                  {a.name} <small>{a.id}</small>
                </dd>
              </div>
              <div>
                <dt>Position</dt>
                <dd>{a.position}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{a.location}</dd>
              </div>
              <div>
                <dt>Shift</dt>
                <dd>{a.shift}</dd>
              </div>
              <div>
                <dt>Pay rate</dt>
                <dd>{facts.rate}</dd>
              </div>
              <div>
                <dt>On assignment</dt>
                <dd>{facts.days}</dd>
              </div>
            </dl>
          ) : (
            <p>Choose an associate to see their placement details here.</p>
          )}
        </section>
        <NextSteps />
      </aside>
      {guard.dialog}
    </div>
  );
}

/** Named workers: pick associates, then say what the request is for. */
function WorkerRequestForm({ onCancel }: { onCancel: () => void }) {
  const demo = useDemo();
  const search = useSearch();
  const view = useLocationView();
  const people = useScopedAssociates(true);
  const reqs = useRequisitions();
  const openOrders = clientOrders(reqs, demo.company, view.names, NOW)
    .filter((o) => o.status === "Open")
    .sort((a, b) => b.opened.localeCompare(a.opened));
  const save = useAfterSave();
  const [first0, ...rest] = (demo.client?.name ?? accounts[0]!.name).split(" ");
  const [query, setQuery] = useState("");
  const [ids, setIds] = useState<string[]>(
    people.some((a) => a.id === search.associate) ? [search.associate!] : [],
  );
  const [requestType, setRequestType] = useState("general_request");
  const [orderId, setOrderId] = useState("");
  const [otherName, setOtherName] = useState("");
  const [start, setStart] = useState("");
  const [shift, setShift] = useState("");
  const [notes, setNotes] = useState("");
  const [first, setFirst] = useState(first0 ?? "");
  const [last, setLast] = useState(rest.join(" "));
  const [phone, setPhone] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState("");
  const [busy, setBusy] = useState(false);
  const key = useRef(newKey("wr"));
  const guard = useLeaveGuard(
    Boolean(ids.length || [notes, shift, start, phone, otherName, orderId].some((v) => v.trim())),
    GUARD,
  );
  const q = query.trim().toLowerCase();
  const matches = people.filter(
    (p) => !q || p.name.toLowerCase().includes(q) || p.id.toLowerCase().includes(q),
  );
  const toggle = (id: string) => {
    setIds((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
    if (errors["associates"]) setErrors((e) => ({ ...e, associates: "" }));
  };
  const selected = ids
    .map((id) => people.find((p) => p.id === id))
    .filter((p): p is Associate => Boolean(p));
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const input = {
      associateIds: ids,
      requestType,
      orderId: requestType === "specific_order" ? orderId : "",
      otherName: requestType === "specific_order" && orderId === "__other" ? otherName : "",
      start,
      shift,
      notes,
      first,
      last,
      phone,
    };
    const found = workerRequestProblems(input, { associates: people, openOrders });
    if (Object.keys(found).length) {
      setErrors(found);
      document.getElementById(`wr-${Object.keys(found)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    const r = submitWorkerRequest(input, {
      tickets: demo.tickets,
      company: demo.company,
      author: demo.client?.name ?? "",
      key: key.current,
      now: NOW,
      date: dateLabel(NOW),
      associates: people,
      openOrders,
      location: view.selected,
    });
    setBusy(false);
    if (r.problem !== null) {
      setProblem(r.problem);
      return;
    }
    save(r.value, r.existing, guard.release, WORKER_REQUEST_SAVED);
  };
  return (
    <div className="intake-layout">
      <form className="intake-card" noValidate onSubmit={submit} aria-label="Named workers">
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">01</span>Associates
          </legend>
          <div className={`picker ${errors["associates"] ? "invalid" : ""}`}>
            <label className="picker-search">
              <Search size={15} />
              <span className="sr-only">Search associates</span>
              <input
                id="wr-associates"
                type="search"
                value={query}
                placeholder="Search by name or ID..."
                onChange={(e) => setQuery(e.target.value)}
                aria-describedby={errors["associates"] ? "wr-associates-error" : undefined}
              />
            </label>
            <div className="picker-list" role="group" aria-label="Associates">
              {matches.slice(0, 60).map((p) => (
                <label key={p.id} className={ids.includes(p.id) ? "checked" : ""}>
                  <input
                    type="checkbox"
                    checked={ids.includes(p.id)}
                    onChange={() => toggle(p.id)}
                  />
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.id} · {p.position} · {p.shift}
                      {p.status !== "Active" ? " · Past talent" : ""}
                    </small>
                  </span>
                  {ids.includes(p.id) && <Check size={15} />}
                </label>
              ))}
              {matches.length === 0 && <p className="picker-empty">No associates match.</p>}
              {matches.length > 60 && (
                <p className="picker-empty">
                  Showing 60 of {matches.length}. Search to narrow the list.
                </p>
              )}
            </div>
            {errors["associates"] && (
              <small className="field-error" id="wr-associates-error">
                <TriangleAlert size={12} />
                {errors["associates"]}
              </small>
            )}
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Request
          </legend>
          <div className="intake-grid">
            <div className="intake-field full">
              <span className="intake-label" id="wr-type-label">
                Request type
              </span>
              <div className="segmented" role="radiogroup" aria-labelledby="wr-type-label">
                {[
                  ["general_request", "General Request"],
                  ["specific_order", "Specific Job Order"],
                ].map(([v, label]) => (
                  <label key={v} className={requestType === v ? "checked" : ""}>
                    <input
                      type="radio"
                      name="request-type"
                      value={v}
                      checked={requestType === v}
                      onChange={() => setRequestType(v!)}
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
            {requestType === "specific_order" && (
              <Field id="wr-orderId" label="Job order" error={errors["orderId"]} full>
                <select
                  id="wr-orderId"
                  value={orderId}
                  onChange={(e) => {
                    setOrderId(e.target.value);
                    setErrors((x) => ({ ...x, orderId: "" }));
                  }}
                >
                  <option value="" disabled>
                    -- Select a Job Order --
                  </option>
                  {openOrders.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.title} ({jobNo(o.id)} - {o.status})
                    </option>
                  ))}
                  <option value="__other">Other (specify below)</option>
                </select>
              </Field>
            )}
            {requestType === "specific_order" && orderId === "__other" && (
              <Field id="wr-other" label="Specify job order / project" full>
                <input
                  id="wr-other"
                  value={otherName}
                  placeholder="e.g. Machine Operators - Night Shift"
                  onChange={(e) => setOtherName(e.target.value)}
                />
              </Field>
            )}
            <Field id="wr-start" label="Preferred start date">
              <input
                id="wr-start"
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </Field>
            <Field id="wr-shift" label="Shift preference">
              <input
                id="wr-shift"
                value={shift}
                placeholder="e.g., Day, Swing, 6am-2pm, Flexible"
                onChange={(e) => setShift(e.target.value)}
              />
            </Field>
            <Field id="wr-notes" label="Additional notes" full>
              <textarea
                id="wr-notes"
                rows={3}
                value={notes}
                placeholder="Any special requirements or context..."
                onChange={(e) => setNotes(e.target.value)}
              />
            </Field>
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">03</span>Contact
          </legend>
          <div className="intake-grid">
            <Field id="wr-first" label="Contact first name">
              <input
                id="wr-first"
                value={first}
                placeholder="First name"
                autoComplete="given-name"
                onChange={(e) => setFirst(e.target.value)}
              />
            </Field>
            <Field id="wr-last" label="Contact last name">
              <input
                id="wr-last"
                value={last}
                placeholder="Last name"
                autoComplete="family-name"
                onChange={(e) => setLast(e.target.value)}
              />
            </Field>
            <Field id="wr-phone" label="Contact phone (optional)">
              <input
                id="wr-phone"
                type="tel"
                value={phone}
                placeholder="555-010-0100"
                autoComplete="tel"
                onChange={(e) => setPhone(e.target.value)}
              />
            </Field>
          </div>
        </fieldset>
        {problem && (
          <p className="form-error intake-problem" role="alert">
            <TriangleAlert size={15} />
            {problem}
          </p>
        )}
        <div className="intake-actions">
          <small>Demo only: the request is added to your requests and no email is sent.</small>
          <div>
            <Button type="button" onClick={onCancel}>
              Cancel
            </Button>
            <Button primary type="submit" disabled={busy}>
              <Send size={15} />
              {busy ? "Submitting..." : "Submit Request"}
            </Button>
          </div>
        </div>
      </form>
      <aside className="intake-aside" aria-label="About this request">
        <section className="intake-panel">
          <h3>Selected associates · {selected.length}</h3>
          {selected.length ? (
            <ul className="chip-list">
              {selected.map((p) => (
                <li key={p.id}>
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.id} · {p.shift}
                    </small>
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => toggle(p.id)}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Tick the associates you would like back. Past talent is included.</p>
          )}
        </section>
        <NextSteps>Your YES team checks who is available and records each answer.</NextSteps>
      </aside>
      {guard.dialog}
    </div>
  );
}

/** `/portal/requests/new`: choose what you need, then fill in that form on the same page. */
export function NewRequestPage() {
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const view = useLocationView();
  const user = demo.client ?? accounts[0]!;
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const kinds = Object.entries(KIND_FEATURE)
    .filter(([, f]) => (!client || client.features.includes(f)) && can(user, f))
    .map(([k]) => k);
  const held = Boolean(
    view.selected &&
    demo.db.locations.some((l) => l.name === view.selected && (l.hold || !l.owner)),
  );
  const canOrder = can(user, "write", { preview: demo.preview });
  // Orders carry their own hold check; every other type needs a notification owner for the site.
  const types = REQUEST_TYPES.filter(
    (t) => kinds.includes(t.kind) && (t.id === "order" ? canOrder : !held),
  );
  const type = types.find((t) => t.id === search.type)?.id ?? null;
  const keep = view.selected ? { location: view.selected } : {};
  const back = () => navigate({ to: "/portal/requests", search: keep });
  const choose = (id: RequestType) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, type: id }) });
  const chooserRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (type) return;
    const id = window.setTimeout(
      () => chooserRef.current?.querySelector<HTMLButtonElement>("button")?.focus(),
      250,
    );
    return () => window.clearTimeout(id);
  }, [type]);
  return (
    <>
      <Link className="back-link" to="/portal/requests" search={keep}>
        <ArrowLeft size={15} />
        Requests &amp; Questions
      </Link>
      <PageHeading
        title="New request"
        subtitle="Choose what you need. Your YES team replies in Requests & Questions."
      />
      {demo.preview ? (
        <Empty text="Requests can't be submitted in read-only preview." />
      ) : types.length === 0 && !held ? (
        <Empty text="Your access does not include any request types. Ask your company administrator." />
      ) : (
        <>
          <div
            className={`type-chooser ${type ? "compact" : ""}`}
            role="radiogroup"
            aria-label="Request type"
            ref={chooserRef}
          >
            {types.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={type === t.id}
                className={type === t.id ? "selected" : ""}
                onClick={() => choose(t.id)}
              >
                <span className="type-icon">{ICONS[t.id]}</span>
                <span className="type-copy">
                  <strong>{t.title}</strong>
                  <small>{t.text}</small>
                </span>
                {type === t.id && <Check size={16} className="type-check" />}
              </button>
            ))}
          </div>
          {held && (
            <p className="form-status" role="status">
              {QUESTION_HELD}
            </p>
          )}
          {type === "question" && (
            <div className="intake-layout">
              <section className="intake-card intake-card-padded" aria-label="Ask a question">
                <QuestionForm onCancel={back} guardKeys={GUARD} autoFocus />
              </section>
              <aside className="intake-aside" aria-label="About this request">
                <NextSteps>
                  Your account manager answers, usually within one business day.
                </NextSteps>
              </aside>
            </div>
          )}
          {type === "order" && <OrderForm initial={emptyOrder} onCancel={back} guardKeys={GUARD} />}
          {type === "associate" && <AssociateRequestForm onCancel={back} />}
          {type === "workers" && <WorkerRequestForm onCancel={back} />}
        </>
      )}
    </>
  );
}
