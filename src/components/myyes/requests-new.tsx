"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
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
import { orderListOptions } from "@/api/orders";
import {
  associatesOptions,
  chosenOptions,
  pastWorkersOptions,
  releaseOptionsOptions,
  requestChange,
  requestWorkers,
} from "@/api/requests";
import { associateId } from "@/domain/client-headcount";
import { chosenPeople } from "@/domain/client-ratings";
import { dateLabel } from "@/domain/myyes";
import {
  ASSOCIATE_LIMIT,
  ASSOCIATE_SUBTYPES,
  associateAnswers,
  firstAnswers,
  YES_NO,
  type AssociateChoice,
  type PastWorker,
} from "@/domain/request-contract";
import { PRIORITIES, REQUEST_TYPES, type RequestType } from "@/domain/request-intake";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { Field, OrderForm } from "./order-form";
import { Button, Empty, PageHeading } from "./primitives";
import { QuestionForm } from "./questions-page";
import { useLeaveGuard } from "./use-leave-guard";
import { Loaded, stamp, useOrderSites, useOrderUser } from "./use-orders";
import { RequestPreviewNotice, useRequestUser, useSendRequest } from "./use-requests";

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
          Watch for “Needs your reply” there when YES needs something from you.
        </li>
      </ol>
    </section>
  );
}

/** Focuses the first field with a problem, once its message is on the page. */
const focusFirst = (prefix: string, problems: Record<string, string>) => {
  const first = Object.keys(problems)[0];
  if (first) window.setTimeout(() => document.getElementById(`${prefix}-${first}`)?.focus(), 0);
  return Boolean(first);
};
const about = (a: AssociateChoice) =>
  [a.position || a.order?.title, a.site?.name, a.status === "ended" ? "Past associate" : ""]
    .filter(Boolean)
    .join(" · ");

function Segmented({
  id,
  label,
  value,
  options,
  onChange,
  full = false,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
  full?: boolean;
}) {
  return (
    <div className={`intake-field ${full ? "full" : ""}`}>
      <span className="intake-label" id={`${id}-label`}>
        {label}
      </span>
      <div className="segmented" role="radiogroup" aria-labelledby={`${id}-label`}>
        {options.map(([v, text]) => (
          <label key={v} className={value === v ? "checked" : ""}>
            <input
              type="radio"
              name={id}
              value={v}
              checked={value === v}
              onChange={() => onChange(v)}
            />
            {text}
          </label>
        ))}
      </div>
    </div>
  );
}

function SiteField({
  id,
  value,
  onChange,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { sites } = useOrderSites();
  return (
    <Field id={id} label="Location">
      <select id={id} value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not sure</option>
        {sites.map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
          </option>
        ))}
      </select>
    </Field>
  );
}

function FormEnd({
  problem,
  pending,
  onCancel,
}: {
  problem: string;
  pending: boolean;
  onCancel: () => void;
}) {
  return (
    <>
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
          Required.
        </small>
        <div>
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button primary type="submit" disabled={pending}>
            <Send size={15} />
            {pending ? "Submitting..." : "Submit Request"}
          </Button>
        </div>
      </div>
    </>
  );
}

const TYPED = "typed";

/** Associate change request: one person, the type and that type's own answers. */
function AssociateRequestForm({ onCancel }: { onCancel: () => void }) {
  const { email } = useRequestUser();
  const { selected } = useOrderSites();
  const people = useQuery(associatesOptions(email, false));
  // The location in the address narrows the list, as on the other pages.
  const choices = (people.data ?? []).filter((p) => !selected || p.site?.id === selected.id);
  // Headcount opens this form for one person, and other pages for one type.
  const address = useSearch();
  const asked = associateId(address.associate);
  const [chosen, setChosen] = useState(asked ? String(asked) : "");
  const [placement, setPlacement] = useState("");
  const [typed, setTyped] = useState("");
  const [site, setSite] = useState(String(selected?.id ?? ""));
  const kind = address.kind && ASSOCIATE_SUBTYPES[address.kind] ? address.kind : "";
  const [subtype, setSubtype] = useState(kind);
  const [details, setDetails] = useState("");
  const [priority, setPriority] = useState("normal");
  const [values, setValues] = useState(() => firstAnswers(kind));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const guard = useLeaveGuard(
    Boolean(chosen !== String(asked ?? "") || subtype !== kind || details.trim()),
    GUARD,
  );
  const sending = useSendRequest(requestChange, guard.release);
  const person = choices.find((p) => String(p.id) === chosen);
  const assignments = useQuery({
    ...releaseOptionsOptions(email, { associateId: person?.id ?? 0 }),
    enabled: person !== undefined && person.status !== "ended",
  });
  const held = assignments.data?.people ?? [];
  const clear = (k: string) => setErrors(({ [k]: _, ...rest }) => rest);
  const submit = () => {
    const answers = associateAnswers(subtype, values);
    const found: Record<string, string> = {
      ...(chosen && (person || chosen === TYPED)
        ? {}
        : { associate: "Choose the associate this request is about." }),
      ...(person && held.length > 1 && !placement
        ? { placement: "Choose which assignment this is about." }
        : {}),
      ...(chosen === TYPED && !typed.trim() ? { name: "Enter the associate's name." } : {}),
      ...(subtype ? {} : { subtype: "Select a request type." }),
      ...answers.problems,
      ...(details.trim() ? {} : { details: "Describe your request." }),
    };
    setErrors(found);
    if (focusFirst("ar", found)) return sending.setProblem("");
    sending.submit({
      subtype,
      person: person
        ? { associateId: person.id, placementId: Number(placement) || undefined }
        : { name: typed.trim() },
      message: details.trim(),
      details: answers.details,
      priority,
      // The platform knows the site of a chosen person.
      siteId: person ? undefined : Number(site) || undefined,
    });
  };
  return (
    <div className="intake-layout">
      <form
        className="intake-card"
        noValidate
        aria-label="Associate change"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">01</span>Associate
          </legend>
          <div className="intake-grid">
            <Field
              id="ar-associate"
              label="Associate"
              required
              full
              error={errors["associate"]}
              hint={
                people.error
                  ? `${people.error.message} You can still enter a name.`
                  : (people.data?.length ?? 0) >= ASSOCIATE_LIMIT
                    ? `Showing the first ${ASSOCIATE_LIMIT}. If someone is missing, enter their name.`
                    : undefined
              }
            >
              <select
                id="ar-associate"
                value={chosen}
                aria-invalid={Boolean(errors["associate"])}
                onChange={(e) => {
                  setChosen(e.target.value);
                  setPlacement("");
                  clear("associate");
                  clear("placement");
                }}
              >
                <option value="">
                  {people.isPending ? "Loading associates..." : "Select an associate..."}
                </option>
                {choices.map((p) => (
                  <option key={p.id} value={p.id}>
                    {[p.name, about(p)].filter(Boolean).join(" · ")}
                  </option>
                ))}
                <option value={TYPED}>Someone not in this list</option>
              </select>
            </Field>
            {held.length > 1 && (
              <Field
                id="ar-placement"
                label="Assignment"
                required
                full
                error={errors["placement"]}
                hint={`${person?.name} has more than one assignment.`}
              >
                <select
                  id="ar-placement"
                  value={placement}
                  aria-invalid={Boolean(errors["placement"])}
                  onChange={(e) => {
                    setPlacement(e.target.value);
                    clear("placement");
                  }}
                >
                  <option value="">Select an assignment...</option>
                  {held.map((p) => (
                    <option key={p.placementId} value={p.placementId}>
                      {[
                        p.title,
                        p.siteName,
                        p.orderKey,
                        p.startDate && `since ${dateLabel(p.startDate)}`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </option>
                  ))}
                </select>
              </Field>
            )}
            {chosen === TYPED && (
              <>
                <Field
                  id="ar-name"
                  label="Associate's name"
                  required
                  error={errors["name"]}
                  hint="YES will match this name to their record."
                >
                  <input
                    id="ar-name"
                    value={typed}
                    maxLength={100}
                    autoComplete="off"
                    aria-invalid={Boolean(errors["name"])}
                    onChange={(e) => {
                      setTyped(e.target.value);
                      clear("name");
                    }}
                  />
                </Field>
                <SiteField id="ar-site" value={site} onChange={setSite} />
              </>
            )}
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Request
          </legend>
          <div className="intake-grid">
            <Field id="ar-subtype" label="Request type" required error={errors["subtype"]}>
              <select
                id="ar-subtype"
                value={subtype}
                aria-invalid={Boolean(errors["subtype"])}
                onChange={(e) => {
                  setSubtype(e.target.value);
                  setValues(firstAnswers(e.target.value));
                  setErrors({});
                }}
              >
                <option value="">Select request type...</option>
                {Object.entries(ASSOCIATE_SUBTYPES).map(([id, { label }]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </Field>
            <Segmented
              id="ar-priority"
              label="Priority"
              value={priority}
              options={PRIORITIES}
              onChange={setPriority}
            />
            {subtype === "removal_request" && person && person.status !== "ended" && (
              <p className="tracker-notice full">
                Need someone in their place?{" "}
                <Link
                  to="/portal/headcount/release"
                  search={{
                    associate: String(person.id),
                    ...(selected ? { location: selected.name } : {}),
                  }}
                >
                  Release &amp; replace {person.name} in one step
                </Link>
              </p>
            )}
            {(ASSOCIATE_SUBTYPES[subtype]?.answers ?? []).map((a) => {
              const id = `ar-${a.key}`;
              const value = values[a.key] ?? "";
              const set = (v: string) => {
                setValues((x) => ({ ...x, [a.key]: v }));
                clear(a.key);
              };
              if (a.kind === "yes_no")
                return (
                  <Segmented
                    key={a.key}
                    id={id}
                    label={a.label}
                    value={value}
                    options={a.options ?? YES_NO}
                    onChange={set}
                  />
                );
              return (
                <Field
                  key={a.key}
                  id={id}
                  label={a.label}
                  required={Boolean(a.required)}
                  error={errors[a.key]}
                >
                  {a.kind === "choice" ? (
                    <select id={id} value={value} onChange={(e) => set(e.target.value)}>
                      <option value="">Select reason...</option>
                      {a.options?.map(([v, label]) => (
                        <option key={v} value={v}>
                          {label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={id}
                      type={a.kind === "day" ? "date" : a.kind === "count" ? "number" : "text"}
                      value={value}
                      placeholder={a.placeholder}
                      disabled={a.key === "newEndDate" && values["indefinite"] === "yes"}
                      {...(a.kind === "count" ? { min: 1, max: 999 } : { maxLength: 200 })}
                      aria-invalid={Boolean(errors[a.key])}
                      onChange={(e) => set(e.target.value)}
                    />
                  )}
                </Field>
              );
            })}
            <Field id="ar-details" label="Details" required error={errors["details"]} full>
              <textarea
                id="ar-details"
                rows={4}
                maxLength={2000}
                value={details}
                placeholder="Describe your request..."
                aria-invalid={Boolean(errors["details"])}
                onChange={(e) => {
                  setDetails(e.target.value);
                  clear("details");
                }}
              />
            </Field>
          </div>
        </fieldset>
        <FormEnd problem={sending.problem} pending={sending.pending} onCancel={onCancel} />
      </form>
      <aside className="intake-aside" aria-label="About this request">
        <section className="intake-panel">
          <h3>Associate</h3>
          {person ? (
            <dl className="intake-facts">
              {[
                ["Name", person.name],
                ["Position", person.position || person.order?.title],
                ["Location", person.site?.name],
                ["Start date", person.startDate && stamp(person.startDate)],
              ].map(
                ([label, value]) =>
                  value && (
                    <div key={label}>
                      <dt>{label}</dt>
                      <dd>{value}</dd>
                    </div>
                  ),
              )}
            </dl>
          ) : (
            <p>Choose an associate to see their placement here.</p>
          )}
        </section>
        <NextSteps />
      </aside>
      {guard.dialog}
    </div>
  );
}

const OTHER_JOB = "other";
/** `about` tells two people with the same name apart. */
type Picked = { associateId: number | null; name: string; about: string };

interface Picking {
  search: string;
  has: (id: number) => boolean;
  toggle: (id: number, name: string, about: string) => void;
}
function Choice({
  id,
  name,
  about,
  off = "",
  has,
  toggle,
}: Omit<Picking, "search"> & { id: number; name: string; about: string; off?: string }) {
  return (
    <label className={has(id) ? "checked" : off ? "is-disabled" : ""}>
      <input
        type="checkbox"
        checked={has(id)}
        disabled={Boolean(off)}
        onChange={() => toggle(id, name, about)}
      />
      <span>
        <strong>{name}</strong>
        <small>{[about, off].filter(Boolean).join(" · ")}</small>
      </span>
      {has(id) && <Check size={15} />}
    </label>
  );
}

function CurrentWorkers({ search, ...pick }: Picking) {
  const { email } = useRequestUser();
  const { selected } = useOrderSites();
  const people = useQuery({
    ...associatesOptions(email, false, search),
    placeholderData: keepPreviousData,
  });
  return (
    <div className="picker-list" role="group" aria-label="Associates on assignment now">
      <Loaded query={people}>
        {(all) => {
          const matches = all.filter((p) => !selected || p.site?.id === selected.id);
          return (
            <>
              {matches.map((p) => (
                <Choice key={p.id} id={p.id} name={p.name} about={about(p)} {...pick} />
              ))}
              {matches.length === 0 && (
                <p className="picker-empty">No associates match. You can add a name below.</p>
              )}
              {all.length >= ASSOCIATE_LIMIT && (
                <p className="picker-empty">
                  Showing the first {ASSOCIATE_LIMIT}. Search to narrow the list.
                </p>
              )}
            </>
          );
        }}
      </Loaded>
    </div>
  );
}

const workedAs = (p: PastWorker) =>
  [
    p.position,
    p.site?.name,
    `left ${dateLabel(p.endDate)}`,
    p.rating !== null && `rated ${p.rating.toFixed(1)}`,
    p.eligibleForRehire && "eligible for rehire",
    p.onAssignment && "on assignment now",
  ]
    .filter(Boolean)
    .join(" · ");

/** People who left in the last one or two years, the best rated first. */
function PastWorkers({ search, ...pick }: Picking) {
  const { email } = useRequestUser();
  const { selected } = useOrderSites();
  const [f, setF] = useState({ months: 24, minRating: 0, page: 1 });
  const people = useQuery({
    ...pastWorkersOptions(email, {
      ...f,
      search: search || undefined,
      siteId: selected?.id,
      minRating: f.minRating || undefined,
    }),
    placeholderData: keepPreviousData,
  });
  const last = Math.max(1, Math.ceil((people.data?.total ?? 0) / (people.data?.pageSize ?? 1)));
  return (
    <>
      <div className="picker-filters">
        <label>
          Left in the last
          <select
            value={f.months}
            onChange={(e) => setF((x) => ({ ...x, months: Number(e.target.value), page: 1 }))}
          >
            <option value={12}>12 months</option>
            <option value={24}>24 months</option>
          </select>
        </label>
        {people.data?.canSeeRatings && (
          <label>
            Rating
            <select
              value={f.minRating}
              onChange={(e) => setF((x) => ({ ...x, minRating: Number(e.target.value), page: 1 }))}
            >
              <option value={0}>Any</option>
              {[4, 3, 2].map((n) => (
                <option key={n} value={n}>
                  {n} and up
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      <div className="picker-list" role="group" aria-label="Associates who worked here before">
        <Loaded query={people}>
          {(found) => (
            <>
              {found.items.map((p) => (
                <Choice
                  key={p.associateId}
                  id={p.associateId}
                  name={p.name}
                  about={workedAs(p)}
                  off={p.eligibleForRehire === false ? "not eligible for rehire" : ""}
                  {...pick}
                />
              ))}
              {found.items.length === 0 && (
                <p className="picker-empty">No associates match. You can add a name below.</p>
              )}
            </>
          )}
        </Loaded>
      </div>
      {last > 1 && (
        <div className="picker-pages">
          <Button disabled={f.page <= 1} onClick={() => setF((x) => ({ ...x, page: x.page - 1 }))}>
            Previous
          </Button>
          <span>
            Page {f.page} of {last}
          </span>
          <Button
            disabled={f.page >= last}
            onClick={() => setF((x) => ({ ...x, page: x.page + 1 }))}
          >
            Next
          </Button>
        </div>
      )}
    </>
  );
}

/** The form, with the people `?people=` names already chosen, as Talent Ratings sends them. */
function WorkerRequest({ onCancel }: { onCancel: () => void }) {
  const { email } = useRequestUser();
  const ids = chosenPeople(useSearch().people);
  const chosen = useQuery({ ...chosenOptions(email, ids), enabled: ids.length > 0 });
  if (!ids.length) return <WorkerRequestForm start={NOBODY} onCancel={onCancel} />;
  return (
    <Loaded query={chosen}>
      {(people) => (
        <WorkerRequestForm
          start={people.map((p) => ({ associateId: p.id, name: p.name, about: about(p) }))}
          onCancel={onCancel}
        />
      )}
    </Loaded>
  );
}
const NOBODY: Picked[] = [];

/** Named workers: pick or type the people, then say what the request is for. */
function WorkerRequestForm({ start, onCancel }: { start: Picked[]; onCancel: () => void }) {
  const { user, email } = useRequestUser();
  const orderAccess = useOrderUser().access;
  const { selected } = useOrderSites();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  useEffect(() => {
    const id = window.setTimeout(() => setSearch(query.trim()), 250);
    return () => window.clearTimeout(id);
  }, [query]);
  const [now, setNow] = useState(false);
  const orders = useQuery({
    ...orderListOptions(email, { siteId: selected?.id }),
    enabled: orderAccess.view,
  });
  const [picked, setPicked] = useState(start);
  // People brought along from another page are not work that could be lost.
  const [opened] = useState(start);
  const [typed, setTyped] = useState("");
  const [subtype, setSubtype] = useState<"general_request" | "specific_order">("general_request");
  const [job, setJob] = useState("");
  const [f, setF] = useState({
    jobName: "",
    startDate: "",
    shift: "",
    message: "",
    contactName: user.name,
    contactPhone: "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const guard = useLeaveGuard(
    Boolean(
      picked !== opened || [typed, job, f.jobName, f.startDate, f.shift, f.message].some((v) => v),
    ),
    GUARD,
  );
  const sending = useSendRequest(requestWorkers, guard.release);
  const has = (id: number) => picked.some((p) => p.associateId === id);
  const clear = (k: string) => setErrors(({ [k]: _, ...rest }) => rest);
  const toggle = (id: number, name: string, about: string) => {
    setPicked((x) =>
      has(id) ? x.filter((p) => p.associateId !== id) : [...x, { associateId: id, name, about }],
    );
    clear("associates");
  };
  const addTyped = () => {
    const name = typed.trim();
    if (!name) return;
    if (!picked.some((p) => p.name.toLowerCase() === name.toLowerCase()))
      setPicked((x) => [...x, { associateId: null, name, about: "Typed name" }]);
    setTyped("");
    clear("associates");
  };
  // Without the orders page there is no list to choose from, only a job name.
  const choosing = orderAccess.view;
  const other = !choosing || job === OTHER_JOB;
  const forJob = subtype === "specific_order";
  const submit = () => {
    const found: Record<string, string> = {
      ...(picked.length ? {} : { associates: "Choose or add at least one associate." }),
      ...(picked.length > 50 ? { associates: "Choose at most 50 associates." } : {}),
      ...(typed.trim() ? { typed: "Add this name, or clear it." } : {}),
      ...(forJob && choosing && !job ? { job: "Select a job order, or Other." } : {}),
      ...(forJob && other && !f.jobName.trim() ? { jobName: "Enter the job or project." } : {}),
    };
    setErrors(found);
    if (focusFirst("wr", found)) return sending.setProblem("");
    const text = (v: string) => v.trim() || undefined;
    sending.submit({
      subtype,
      people: picked.map(({ associateId, name }) => (associateId ? { associateId } : { name })),
      orderKey: forJob && !other ? job : undefined,
      jobName: forJob && other ? text(f.jobName) : undefined,
      startDate: text(f.startDate),
      shift: text(f.shift),
      message: text(f.message),
      contactName: text(f.contactName),
      contactPhone: text(f.contactPhone),
    });
  };
  const input = (
    k: keyof typeof f,
    label: string,
    maxLength: number,
    more: { type?: string; placeholder?: string; autoComplete?: string } = {},
  ) => (
    <Field id={`wr-${k}`} label={label} error={errors[k]} full={k === "jobName"}>
      <input
        id={`wr-${k}`}
        value={f[k]}
        maxLength={maxLength}
        aria-invalid={Boolean(errors[k])}
        onChange={(e) => {
          const { value } = e.target;
          setF((x) => ({ ...x, [k]: value }));
          clear(k);
        }}
        {...more}
      />
    </Field>
  );
  return (
    <div className="intake-layout">
      <form
        className="intake-card"
        noValidate
        aria-label="Named workers"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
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
                maxLength={100}
                placeholder="Search by name..."
                onChange={(e) => setQuery(e.target.value)}
                aria-describedby={errors["associates"] ? "wr-associates-error" : undefined}
              />
            </label>
            <div className="segmented" role="group" aria-label="Which associates">
              <button
                type="button"
                className={now ? "" : "active"}
                aria-pressed={!now}
                onClick={() => setNow(false)}
              >
                Worked here before
              </button>
              <button
                type="button"
                className={now ? "active" : ""}
                aria-pressed={now}
                onClick={() => setNow(true)}
              >
                On assignment now
              </button>
            </div>
            {now ? (
              <CurrentWorkers search={search} has={has} toggle={toggle} />
            ) : (
              <PastWorkers key={search} search={search} has={has} toggle={toggle} />
            )}
            {errors["associates"] && (
              <small className="field-error" id="wr-associates-error">
                <TriangleAlert size={12} />
                {errors["associates"]}
              </small>
            )}
          </div>
          <div className="intake-grid" style={{ marginTop: 16 }}>
            <Field
              id="wr-typed"
              label="Someone not in this list"
              error={errors["typed"]}
              hint="YES will match this name to their record."
            >
              <input
                id="wr-typed"
                value={typed}
                maxLength={100}
                placeholder="First and last name"
                autoComplete="off"
                onChange={(e) => {
                  setTyped(e.target.value);
                  clear("typed");
                }}
                onKeyDown={(e) => {
                  if (e.key !== "Enter") return;
                  e.preventDefault();
                  addTyped();
                }}
              />
            </Field>
            <div className="intake-field">
              <span className="intake-label" aria-hidden="true">
                &nbsp;
              </span>
              <Button type="button" onClick={addTyped} disabled={!typed.trim()}>
                Add name
              </Button>
            </div>
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Request
          </legend>
          <div className="intake-grid">
            <Segmented
              id="wr-type"
              label="Request type"
              full
              value={subtype}
              options={[
                ["general_request", "General Request"],
                ["specific_order", "Specific Job Order"],
              ]}
              onChange={(v) =>
                setSubtype(v === "specific_order" ? "specific_order" : "general_request")
              }
            />
            {forJob && choosing && (
              <Field
                id="wr-job"
                label="Job order"
                required
                error={errors["job"]}
                hint={
                  orders.error?.message ??
                  ((orders.data?.total ?? 0) > (orders.data?.items.length ?? 0)
                    ? "Showing the newest orders. For an older one, choose Other and enter its number."
                    : undefined)
                }
                full
              >
                <select
                  id="wr-job"
                  value={job}
                  aria-invalid={Boolean(errors["job"])}
                  onChange={(e) => {
                    setJob(e.target.value);
                    clear("job");
                  }}
                >
                  <option value="">
                    {orders.isPending ? "Loading orders..." : "Select a job order..."}
                  </option>
                  {orders.data?.items.map((o) => (
                    <option key={o.key} value={o.key}>
                      {[o.title, o.key, o.site?.name].filter(Boolean).join(" · ")}
                    </option>
                  ))}
                  <option value={OTHER_JOB}>Other (specify below)</option>
                </select>
              </Field>
            )}
            {forJob &&
              other &&
              input("jobName", "Specify job order / project", 200, {
                placeholder: "e.g. Machine Operators - Night Shift",
              })}
            {input("startDate", "Preferred start date", 10, { type: "date" })}
            {input("shift", "Shift preference", 100, {
              placeholder: "e.g., Day, Swing, 6am-2pm, Flexible",
            })}
            <Field id="wr-message" label="Additional notes" full>
              <textarea
                id="wr-message"
                rows={3}
                maxLength={2000}
                value={f.message}
                placeholder="Any special requirements or context..."
                onChange={(e) => setF((x) => ({ ...x, message: e.target.value }))}
              />
            </Field>
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">03</span>Contact
          </legend>
          <div className="intake-grid">
            {input("contactName", "Contact name", 100, { autoComplete: "name" })}
            {input("contactPhone", "Contact phone (optional)", 40, {
              type: "tel",
              placeholder: "555-010-0100",
              autoComplete: "tel",
            })}
          </div>
        </fieldset>
        <FormEnd problem={sending.problem} pending={sending.pending} onCancel={onCancel} />
      </form>
      <aside className="intake-aside" aria-label="About this request">
        <section className="intake-panel">
          <h3>Selected associates · {picked.length}</h3>
          {picked.length ? (
            <ul className="chip-list">
              {picked.map((p) => (
                <li key={p.associateId ?? p.name}>
                  <span>
                    <strong>{p.name}</strong>
                    <small>{p.about}</small>
                  </span>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={`Remove ${p.name}`}
                    onClick={() => setPicked((x) => x.filter((y) => y !== p))}
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p>Tick the associates you would like to work with you.</p>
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
  const search = useSearch();
  const navigate = useNavigate();
  const { previewing, access } = useRequestUser();
  const orderAccess = useOrderUser().access;
  const { keep } = useOrderSites();
  const allowed: Record<RequestType, boolean> = {
    question: access.question,
    order: orderAccess.create,
    associate: access.associate,
    workers: access.worker,
  };
  const types = REQUEST_TYPES.filter((t) => allowed[t.id]);
  const type = types.find((t) => t.id === search.type)?.id ?? null;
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
      {previewing ? (
        <RequestPreviewNotice />
      ) : types.length === 0 ? (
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
          {type === "order" && <OrderForm onCancel={back} guardKeys={GUARD} />}
          {type === "associate" && <AssociateRequestForm onCancel={back} />}
          {type === "workers" && <WorkerRequest onCancel={back} />}
        </>
      )}
    </>
  );
}
