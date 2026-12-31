"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowUpRight,
  CircleCheck,
  ClipboardList,
  MapPin,
  Send,
  TriangleAlert,
} from "lucide-react";
import { approvalRuleOptions, orderOptions, ordersKey, submitOrder } from "@/api/orders";
import { needsApproval } from "@/domain/approvals";
import { orderTypes } from "@/api/orders-mock";
import { ApiError } from "@/api/platform";
import { orderReplacement, requestOptions, requestsKey } from "@/api/requests";
import {
  businessToday,
  emptyOrderForm,
  fromRequest,
  MAX_POSITIONS,
  orderBody,
  orderFormErrors,
  SHIFTS,
  TEXT_LIMITS,
  type OrderFormErrors,
  type OrderFormFields,
} from "@/domain/order-form";
import { requestKey } from "@/domain/request-contract";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { useDemo, type OrderTemplate } from "./context";
import { Button, Empty, PageHeading } from "./primitives";
import { useLeaveGuard } from "./use-leave-guard";
import { Loaded, PreviewNotice, useOrderSites, useOrderUser } from "./use-orders";
import { DateInput, Picker } from "./controls";

/** One per form, so sending the same order twice saves it once. */
const newKey = () => `ord_${crypto.randomUUID()}`;

const templateFields = (t: OrderTemplate): OrderFormFields => ({
  ...emptyOrderForm,
  title: t.title,
  positions: String(t.positions),
  description: t.details,
  ...t.fields,
});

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

/** "Submit new order": sends the order to the platform, then shows where to follow it. */
export function OrderForm({
  initial = emptyOrderForm,
  source,
  replacing,
  onCancel,
  guardKeys = [],
}: {
  initial?: OrderFormFields;
  /** Where the prefill came from, e.g. "template Packers". */
  source?: string | undefined;
  /** The request this order replaces someone for, and its site. */
  replacing?: { key: string; siteId: number | null } | undefined;
  onCancel: () => void;
  guardKeys?: string[];
}) {
  const demo = useDemo();
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { email, previewing, access } = useOrderUser();
  const rule = useQuery({ ...approvalRuleOptions(email), enabled: !previewing });
  const { query: siteQuery, sites, selected } = useOrderSites();
  const [start, setStart] = useState(initial);
  const [f, setF] = useState(initial);
  const today = businessToday();
  const [picked, setPicked] = useState<number | null>(replacing?.siteId ?? null);
  const [errors, setErrors] = useState<OrderFormErrors>({});
  const [problem, setProblem] = useState("");
  const [saveTemplate, setSaveTemplate] = useState(false);
  const key = useRef(newKey());
  // Set at once, unlike isPending, so the second click of a double click is ignored.
  const busy = useRef(false);
  const site =
    sites.find((s) => s.id === picked) ?? selected ?? (sites.length === 1 ? sites[0]! : null);
  const waitsForApproval = needsApproval(rule.data, Number(f.positions), access.approve);
  const send = useMutation({
    mutationFn: (body: ReturnType<typeof orderBody>) =>
      replacing ? orderReplacement(replacing.key, body) : submitOrder(body, key.current),
    onSuccess: (order) => {
      cache.setQueryData(orderOptions(email, order.key).queryKey, order);
      void cache.invalidateQueries({ queryKey: ordersKey(email) });
      // Read again when next opened: reading it now would take this confirmation away.
      if (replacing)
        void cache.invalidateQueries({ queryKey: requestsKey(email), refetchType: "none" });
      if (saveTemplate)
        demo.setUi((u) => ({
          ...u,
          templates: [
            ...u.templates.filter((t) => t.name !== order.title),
            {
              id: `TPL-${order.key}`,
              name: order.title,
              title: order.title,
              positions: order.requested,
              shift: f.shift,
              details: f.description,
              fields: { ...f, start: "", end: "" },
            },
          ],
        }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
    onSettled: () => {
      busy.current = false;
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        // The first try was saved although its answer never arrived, and the form changed since.
        setProblem(
          "An earlier version of this order was already saved. Check Open Orders before you submit again.",
        );
        key.current = newKey();
        void cache.invalidateQueries({ queryKey: ordersKey(email) });
      } else setProblem(error.message);
    },
  });
  const saved = send.data;
  const { dialog } = useLeaveGuard(
    !saved && JSON.stringify(f) !== JSON.stringify(start),
    guardKeys,
  );

  if (previewing) return <PreviewNotice />;
  if (!access.create)
    return (
      <Empty
        text="Your access does not include submitting orders. Ask your company administrator."
        hint=""
      />
    );
  if (saved)
    return (
      <section className="intake-success" role="status" aria-live="polite">
        <span className="intake-success-icon">
          <CircleCheck size={28} />
        </span>
        <h2>
          {saved.status === "waiting_approval"
            ? `Order ${saved.key} is waiting for approval`
            : `Order ${saved.key} sent to YES`}
        </h2>
        <p>
          {saved.requested} × {saved.title}
          {saved.site && ` for ${saved.site.name}`}.{" "}
          {saved.status === "waiting_approval"
            ? "An HR Director must approve it before YES sees it. The Avionté job is still created later by YES staff."
            : saved.jobNumber
              ? `Job order JO-${saved.jobNumber} was created in Avionté.`
              : "YES will review the order and create the job in Avionté."}
        </p>
        {saveTemplate && (
          <p className="muted">It was also saved as an order template for this session.</p>
        )}
        <div className="intake-success-actions">
          <Link
            className="action action-primary"
            to="/portal/orders/$id"
            params={{ id: saved.key }}
          >
            Track this order
            <ArrowUpRight size={15} />
          </Link>
          <Button
            onClick={() => {
              key.current = newKey();
              setStart(emptyOrderForm);
              setF(emptyOrderForm);
              setSaveTemplate(false);
              setProblem("");
              send.reset();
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

  const submit = () => {
    if (busy.current) return;
    const found = orderFormErrors(f, site?.id ?? null);
    setErrors(found);
    setProblem("");
    const first = Object.keys(found)[0];
    if (first) {
      window.setTimeout(() => document.getElementById(`order-${first}`)?.focus(), 0);
      return;
    }
    busy.current = true;
    send.mutate(orderBody(f, site!.id));
  };
  const updateField = (k: keyof OrderFormFields, value: string) => {
    setF((x) => ({ ...x, [k]: value }));
    if (errors[k]) setErrors((x) => ({ ...x, [k]: undefined }));
  };
  const set = (k: keyof OrderFormFields) => (e: { target: { value: string } }) =>
    updateField(k, e.target.value);
  const input = (
    k: keyof OrderFormFields,
    label: string,
    placeholder = "",
    opts: { required?: boolean; hint?: string } & Record<string, unknown> = {},
  ) => {
    const { required = false, hint, ...rest } = opts;
    const id = `order-${k}`;
    return (
      <Field id={id} label={label} required={required} error={errors[k]} hint={hint}>
        <input
          id={id}
          type="text"
          value={f[k]}
          onChange={set(k)}
          placeholder={placeholder}
          maxLength={k in TEXT_LIMITS ? TEXT_LIMITS[k as keyof typeof TEXT_LIMITS] : undefined}
          required={required}
          aria-invalid={Boolean(errors[k])}
          aria-describedby={errors[k] ? `${id}-error` : hint ? `${id}-hint` : undefined}
          {...rest}
        />
      </Field>
    );
  };
  const date = (
    k: "start" | "end",
    label: string,
    min: string | undefined,
    { required = false, hint }: { required?: boolean; hint?: string } = {},
  ) => {
    const id = `order-${k}`;
    return (
      <Field id={id} label={label} required={required} error={errors[k]} hint={hint}>
        <DateInput
          id={id}
          value={f[k]}
          min={min}
          onChange={(value) => set(k)({ target: { value } })}
          required={required}
          invalid={Boolean(errors[k])}
          describedBy={errors[k] ? `${id}-error` : hint ? `${id}-hint` : undefined}
        />
      </Field>
    );
  };
  const choice = (
    k: keyof OrderFormFields,
    label: string,
    blank: string,
    options: readonly (readonly [string, string])[],
    required = false,
  ) => {
    const id = `order-${k}`;
    return (
      <Field id={id} label={label} required={required} error={errors[k]}>
        <Picker
          id={id}
          value={f[k]}
          onChange={(value) => updateField(k, value)}
          required={required}
          invalid={Boolean(errors[k])}
          describedBy={errors[k] ? `${id}-error` : undefined}
          placeholder={blank}
          options={[
            ...(required ? [] : [{ value: "", label: blank }]),
            ...options.map(([value, label]) => ({ value, label })),
          ]}
        />
      </Field>
    );
  };
  const area = (
    k: "description" | "instructions" | "notes",
    label: string,
    placeholder: string,
    rows = 3,
  ) => (
    <Field id={`order-${k}`} label={label} full>
      <textarea
        id={`order-${k}`}
        rows={rows}
        maxLength={TEXT_LIMITS[k]}
        value={f[k]}
        onChange={set(k)}
        placeholder={placeholder}
      />
    </Field>
  );
  const yesNo = [
    ["yes", "Yes"],
    ["no", "No"],
  ] as const;
  return (
    <div className="intake-layout">
      <form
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
        {waitsForApproval && (
          <p className="intake-note" role="status">
            <TriangleAlert size={16} />
            Orders over {rule.data?.limit} associates need HR Director approval. This order waits
            for that approval, then YES reviews it and creates the Avionté job.
          </p>
        )}
        {source && (
          <p className="intake-note">
            <ClipboardList size={16} />
            Prefilled from {source}. Review every field before you submit.
          </p>
        )}
        {replacing && (
          <p className="intake-note">
            <ClipboardList size={16} />
            This order replaces the associate in {replacing.key}. Like any other order, it creates
            its job order in Avionté right away when nothing is missing.
          </p>
        )}
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">01</span>Position
          </legend>
          <div className="intake-grid">
            <Field id="order-site" label="Site" required error={errors.site}>
              <Picker
                id="order-site"
                value={String(site?.id ?? "")}
                required
                disabled={!siteQuery.isSuccess || Boolean(replacing?.siteId)}
                invalid={Boolean(errors.site)}
                describedBy={errors.site ? "order-site-error" : undefined}
                placeholder={siteQuery.isPending ? "Loading sites…" : "Choose a site…"}
                onChange={(value) => {
                  setPicked(Number(value) || null);
                  setErrors((x) => ({ ...x, site: undefined }));
                }}
                options={sites.map((s) => ({ value: String(s.id), label: s.name }))}
              />
            </Field>
            {input("title", "Job title", "e.g. Machine Operator", {
              required: true,
              autoComplete: "off",
            })}
            {input("positions", "Associates needed", "e.g. 4", {
              required: true,
              type: "number",
              min: 1,
              max: MAX_POSITIONS,
              step: 1,
              inputMode: "numeric",
            })}
            {input("department", "Department", "e.g. Production")}
            {input("supervisor", "Reporting supervisor", "e.g. Pat Molina")}
            {area(
              "description",
              "Brief description",
              "Describe the role and key responsibilities...",
            )}
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Pay and schedule
          </legend>
          <div className="intake-grid">
            {input("pay", "Pay", "e.g. $18/hr, DOE")}
            {choice(
              "type",
              "Type",
              "Select type...",
              orderTypes.map((t) => [t, t] as const),
            )}
            {choice(
              "shift",
              "Shift",
              "Choose a shift...",
              SHIFTS.map((s) => [s, `${s} shift`] as const),
              true,
            )}
            <div className="intake-field intake-pair">
              {input("shiftStart", "Shift starts", "", { type: "time" })}
              {input("shiftEnd", "Shift ends", "", { type: "time" })}
            </div>
            {input("schedule", "Schedule", "e.g. M-F, every other Saturday")}
            {input("line", "Line", "e.g. Line 3")}
            <div className="intake-field intake-pair">
              {date("start", "Start date", today, { required: true })}
              {date("end", "End date", f.start > today ? f.start : today, {
                hint: "Leave blank if open-ended.",
              })}
            </div>
          </div>
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">03</span>Requirements and instructions
          </legend>
          <div className="intake-grid">
            {choice("backgroundCheck", "Background check", "Not sure", yesNo)}
            {choice("drugTest", "Drug test", "Not sure", yesNo)}
            {choice("resume", "Resume needed", "Not sure", yesNo)}
            {choice("spanish", "Spanish speakers welcome", "Not sure", yesNo)}
            {area(
              "instructions",
              "Special instructions",
              "Where to report, what to bring, who to ask for...",
            )}
            {area("notes", "Other notes", "Anything else we should know...", 2)}
            <label className="check-row full">
              <input
                type="checkbox"
                checked={saveTemplate}
                onChange={(e) => setSaveTemplate(e.target.checked)}
              />
              <span>
                Save as an order template
                <small>Reuse these details until you sign out or reload the page.</small>
              </span>
            </label>
          </div>
        </fieldset>
        {siteQuery.error && <Loaded query={siteQuery}>{() => null}</Loaded>}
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
            <Button primary type="submit" disabled={send.isPending || !siteQuery.isSuccess}>
              <Send size={15} />
              {send.isPending ? "Submitting..." : "Submit order"}
            </Button>
          </div>
        </div>
      </form>
      <aside className="intake-aside" aria-label="About this order">
        <section className="intake-panel destination">
          <h3>
            <MapPin size={15} />
            Order for
          </h3>
          <strong>{site?.name ?? "No site chosen yet"}</strong>
          <small>{demo.company}</small>
        </section>
        {demo.ui.templates.length > 0 && (
          <section className="intake-panel">
            <h3>Start from a template</h3>
            <Picker
              label="Start from a template"
              placeholder="Choose a template…"
              value=""
              options={demo.ui.templates.map((t) => ({ value: t.id, label: t.name }))}
              onChange={(value) => {
                const t = demo.ui.templates.find((x) => x.id === value);
                if (t) {
                  setF(templateFields(t));
                  setErrors({});
                }
              }}
            />
          </section>
        )}
        <section className="intake-panel intake-next-panel">
          <h3>What happens next</h3>
          <ol className="intake-next">
            <li>
              <span className="intake-step">01</span>
              {waitsForApproval
                ? "An HR Director approves the order, then YES sees it."
                : "Your YES branch gets the order right away."}
            </li>
            <li>
              <span className="intake-step">02</span>YES reviews the order and creates the job in
              Avionté.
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
  const { email, access } = useOrderUser();
  const { keep } = useOrderSites();
  const template = demo.ui.templates.find((t) => t.id === search.template);
  const duplicate = search.duplicate ?? "";
  const earlier = useQuery({
    ...orderOptions(email, duplicate),
    enabled: Boolean(duplicate) && access.create && access.view,
    // A refresh must not replace what is being typed.
    staleTime: Infinity,
  });
  const request = earlier.data?.request;
  const replacing = search.replacement_for;
  const replacedKey = requestKey(replacing);
  const replaced = useQuery({
    ...requestOptions(email, replacedKey ?? ""),
    enabled: replacedKey !== null && access.create,
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });
  const initial = useMemo(
    () => ({
      ...(template ? templateFields(template) : request ? fromRequest(request) : emptyOrderForm),
      ...(replacing ? { notes: `Replacement for ${replacing}` } : {}),
    }),
    [template, request, replacing],
  );
  const source = template
    ? `template "${template.name}"`
    : request
      ? `order ${duplicate}`
      : undefined;
  const form = (
    <OrderForm
      key={replacedKey ?? source ?? "new"}
      replacing={
        replacedKey && replaced.data
          ? { key: replacedKey, siteId: replaced.data.site?.id ?? null }
          : undefined
      }
      initial={initial}
      source={source}
      onCancel={() => navigate({ to: "/portal/orders", search: keep })}
    />
  );
  return (
    <>
      <Link className="back-link" to="/portal/orders" search={keep}>
        <ArrowLeft size={15} />
        Open Orders
      </Link>
      <PageHeading
        title="Submit new order"
        subtitle="Tell your YES branch who you need and when. It takes about two minutes."
      />
      {replacedKey && access.create ? (
        <Loaded query={replaced}>
          {(r) =>
            r.canReplace ? (
              form
            ) : (
              <Empty
                text={
                  r.replacementOrder
                    ? `${r.key} already has a replacement order: ${r.replacementOrder}.`
                    : `${r.key} cannot have a replacement order.`
                }
              />
            )
          }
        </Loaded>
      ) : duplicate && !template && access.create ? (
        <Loaded query={earlier}>{() => form}</Loaded>
      ) : (
        form
      )}
    </>
  );
}
