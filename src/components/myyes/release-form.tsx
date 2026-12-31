"use client";

import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Send, TriangleAlert } from "lucide-react";
import { headcountKey } from "@/api/headcount";
import { orderOptions, ordersKey } from "@/api/orders";
import { releaseOptionsOptions, releasePeople } from "@/api/requests";
import { associateId } from "@/domain/client-headcount";
import { dateLabel } from "@/domain/myyes";
import {
  asksShift,
  RELEASE_REASONS,
  releaseBody,
  SHIFT_CHOICES,
  type LeavingPerson,
  type Releasable,
  type ReleaseForm as Form,
  type ReleaseOptions,
} from "@/domain/order-changes";
import { businessToday } from "@/domain/order-form";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { Field } from "./order-form";
import { Button, Empty, PageHeading } from "./primitives";
import { useLeaveGuard } from "./use-leave-guard";
import { initials, Loaded, useOrderSites, useOrderUser } from "./use-orders";
import { RequestPreviewNotice, useRequestUser, useSendRequest } from "./use-requests";
import { DateInput } from "./controls";

/** `/portal/orders/$id/release`: let people on an order go and ask for replacements in one step. */
export function OrderReleasePage({ id }: { id: string }) {
  const { keep } = useOrderSites();
  return (
    <>
      <Link className="back-link" to="/portal/orders/$id" params={{ id }} search={keep}>
        <ArrowLeft size={15} />
        {id}
      </Link>
      <Release from={{ orderKey: id }} />
    </>
  );
}

const TITLE = "Release & replace";
const SUBTITLE = "Tell YES who is leaving and whether you need someone in their place.";

/** `/portal/headcount/release?associate=`: the same for one person, chosen in Headcount. */
export function AssociateReleasePage() {
  const { associate } = useSearch();
  const { keep } = useOrderSites();
  const id = associateId(associate);
  return (
    <>
      <Link
        className="back-link"
        to="/portal/headcount"
        search={{ ...keep, ...(id ? { associate: String(id) } : {}) }}
      >
        <ArrowLeft size={15} />
        Headcount
      </Link>
      {id ? (
        <Release from={{ associateId: id }} />
      ) : (
        <>
          <PageHeading title={TITLE} subtitle={SUBTITLE} />
          <Empty
            text="Open an associate in Headcount to release them."
            hint="Choose the associate, then Release & replace."
          />
        </>
      )}
    </>
  );
}

function Release({ from }: { from: { orderKey: string } | { associateId: number } }) {
  const { email, previewing, access } = useRequestUser();
  const allowed = access.associate;
  const options = useQuery({
    ...releaseOptionsOptions(email, from),
    enabled: allowed,
    // A refresh must not change the list while someone fills in the form.
    refetchOnWindowFocus: false,
  });
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      {previewing ? (
        <RequestPreviewNotice />
      ) : !allowed ? (
        <Empty
          text="Your access does not include this request. Ask your company administrator."
          hint=""
        />
      ) : (
        <Loaded query={options}>
          {(o) =>
            o.people.length ? (
              <ReleaseForm o={o} only={"associateId" in from && o.people.length === 1} />
            ) : (
              <Empty text="No one is working on this order right now." hint="" />
            )
          }
        </Loaded>
      )}
    </>
  );
}

const STAYING: LeavingPerson = { lastDay: "", reason: "", rehire: "" };

function ReleaseForm({ o, only }: { o: ReleaseOptions; only: boolean }) {
  const navigate = useNavigate();
  const cache = useQueryClient();
  const { email } = useOrderUser();
  const { keep } = useOrderSites();
  const today = businessToday();
  const start = useRef<Form>({
    leaving:
      only && !o.people[0]!.releasing
        ? { [o.people[0]!.placementId]: { ...STAYING, lastDay: today } }
        : {},
    notes: "",
    replace: o.canReplace,
    replacements: "",
    neededBy: "",
    shift: "",
  });
  const [f, setF] = useState(start.current);
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Follows the number of people chosen until the client types their own.
  const [own, setOwn] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const guard = useLeaveGuard(JSON.stringify(f) !== JSON.stringify(start.current));
  const sending = useSendRequest(releasePeople, () => {
    guard.release();
    // The order and the roster now show who is leaving.
    void cache.invalidateQueries({ queryKey: ordersKey(email) });
    void cache.invalidateQueries({ queryKey: headcountKey(email) });
  });
  const chosen = o.people.filter((p) => f.leaving[p.placementId]);
  const count = chosen.length;
  const input = { ...f, replacements: own ? f.replacements : String(count || "") };
  const forget = (keys: string[]) =>
    setErrors((x) => Object.fromEntries(Object.entries(x).filter(([k]) => !keys.includes(k))));
  const set = (patch: Partial<Form>) => {
    setF((x) => ({ ...x, ...patch }));
    forget(Object.keys(patch));
  };
  const answer = (p: Releasable, patch: Partial<LeavingPerson>) => {
    setF((x) => ({
      ...x,
      leaving: { ...x.leaving, [p.placementId]: { ...x.leaving[p.placementId]!, ...patch } },
    }));
    forget(Object.keys(patch).map((k) => `${k === "lastDay" ? "last" : k}-${p.placementId}`));
  };
  const toggle = (p: Releasable, on: boolean) => {
    const { [p.placementId]: _was, ...others } = f.leaving;
    // The next person starts with the answers of the one before; each can be changed.
    const before = Object.values(others).at(-1);
    setF((x) => ({
      ...x,
      leaving: on
        ? { ...others, [p.placementId]: before ? { ...before } : { ...STAYING, lastDay: today } }
        : others,
    }));
    forget(["people", "replacements"]);
  };
  const submit = () => {
    const { problems, body } = releaseBody(input, o, today);
    setErrors(problems);
    if (Object.keys(problems).length) {
      sending.setProblem("");
      window.setTimeout(
        () =>
          form.current
            ?.querySelector<HTMLElement>(
              '[aria-invalid="true"]:not(fieldset), [aria-invalid="true"] input:not(:disabled)',
            )
            ?.focus(),
        0,
      );
      return;
    }
    sending.submit(body);
  };
  const back = () =>
    o.order
      ? navigate({ to: "/portal/orders/$id", params: { id: o.order.key }, search: keep })
      : navigate({
          to: "/portal/headcount",
          search: { ...keep, associate: String(o.people[0]!.associateId) },
        });
  const replacing = o.canReplace && f.replace;
  return (
    <div className="intake-layout release-layout">
      <form
        ref={form}
        className="intake-card"
        noValidate
        aria-label="Release and replace"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <fieldset
          className="intake-section"
          aria-invalid={Boolean(errors["people"])}
          aria-describedby={errors["people"] ? "release-who-error" : undefined}
        >
          <legend>
            <span className="intake-step">01</span>Associates to release
          </legend>
          <ul className="release-people">
            {o.people.map((p) => (
              <li key={p.placementId}>
                <label className={p.releasing ? "is-disabled" : ""}>
                  <input
                    type="checkbox"
                    checked={Boolean(f.leaving[p.placementId])}
                    disabled={Boolean(p.releasing)}
                    onChange={(e) => toggle(p, e.target.checked)}
                  />
                  <span className="avatar avatar-small" aria-hidden="true">
                    {initials(p.name)}
                  </span>
                  <span>
                    <strong>{p.name}</strong>
                    <small>
                      {p.releasing
                        ? `Already being released, ${p.releasing}`
                        : [
                            !o.order && p.title,
                            !o.order && p.siteName,
                            p.startDate &&
                              `${p.startDate > today ? "Starts" : "Since"} ${dateLabel(p.startDate)}`,
                            `${p.hours} hours`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                    </small>
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <Problem id="release-who-error" text={errors["people"]} />
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Details
          </legend>
          {count === 0 && <p className="muted">Choose who is leaving first.</p>}
          {chosen.map((p) => (
            <Leaving
              key={p.placementId}
              p={p}
              value={f.leaving[p.placementId]!}
              errors={errors}
              onChange={(patch) => answer(p, patch)}
            />
          ))}
          <div className="intake-grid">
            <Field
              id="release-notes"
              label="Notes for YES"
              full
              required={chosen.some((p) => f.leaving[p.placementId]!.reason === "other")}
              error={errors["notes"]}
            >
              <textarea
                id="release-notes"
                rows={3}
                maxLength={2000}
                value={f.notes}
                aria-invalid={Boolean(errors["notes"])}
                onChange={(e) => set({ notes: e.target.value })}
              />
            </Field>
          </div>
        </fieldset>
        {o.canReplace && (
          <fieldset className="intake-section">
            <legend>
              <span className="intake-step">03</span>Replacement
            </legend>
            <label className="switch-row">
              <input
                type="checkbox"
                role="switch"
                checked={f.replace}
                onChange={(e) => set({ replace: e.target.checked })}
              />
              Replace them
            </label>
            {f.replace ? (
              <div className="intake-grid release-replace">
                <Field
                  id="release-count"
                  label="Number of replacements"
                  required
                  error={errors["replacements"]}
                >
                  <input
                    id="release-count"
                    inputMode="numeric"
                    value={input.replacements}
                    aria-invalid={Boolean(errors["replacements"])}
                    onChange={(e) => {
                      setOwn(true);
                      set({ replacements: e.target.value.replace(/\D/g, "").slice(0, 2) });
                    }}
                  />
                </Field>
                <Field id="release-by" label="Needed by" required error={errors["neededBy"]}>
                  <DateInput
                    id="release-by"

                    min={today}
                    value={f.neededBy}
                    invalid={Boolean(errors["neededBy"])}
                    onChange={(day) => set({ neededBy: day })}
                  />
                </Field>
                {asksShift(chosen) && (
                  <Field id="release-shift" label="Shift" required error={errors["shift"]}>
                    <select
                      id="release-shift"
                      value={f.shift}
                      aria-invalid={Boolean(errors["shift"])}
                      onChange={(e) => set({ shift: e.target.value })}
                    >
                      <option value="">Choose a shift</option>
                      {SHIFT_CHOICES.map((s) => (
                        <option key={s} value={s}>
                          {s} shift
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
              </div>
            ) : (
              <p className="muted release-none">
                The order will ask for {count || "fewer"} {count ? "fewer " : ""}
                {count === 1 ? "person" : "people"} once the assignments end.
              </p>
            )}
          </fieldset>
        )}
        <Problem text={sending.problem} />
        <div className="intake-actions">
          <small>YES will contact the associates and end their assignments.</small>
          <div>
            <Button onClick={back}>Cancel</Button>
            <Button primary type="submit" busy={sending.pending}>
              <Send size={15} />
              {sending.pending ? "Sending…" : replacing ? "Release & replace" : "Release"}
            </Button>
          </div>
        </div>
      </form>
      <aside className="intake-aside" aria-label="About this order">
        <Terms o={o} chosen={chosen} replacing={replacing} />
      </aside>
      {guard.dialog}
    </div>
  );
}

const Problem = ({ text, id }: { text: string | undefined; id?: string }) =>
  text ? (
    <small className="field-error" id={id} role="alert">
      <TriangleAlert size={12} />
      {text}
    </small>
  ) : null;

/** The three answers about one person who is leaving. */
function Leaving({
  p,
  value,
  errors,
  onChange,
}: {
  p: Releasable;
  value: LeavingPerson;
  errors: Record<string, string>;
  onChange: (patch: Partial<LeavingPerson>) => void;
}) {
  const id = (what: string) => `${what}-${p.placementId}`;
  return (
    <div className="intake-grid leaving" role="group" aria-label={p.name}>
      <h4>{p.name}</h4>
      <Field id={id("last")} label="Last day worked" required error={errors[id("last")]}>
        <DateInput
          id={id("last")}

          value={value.lastDay}
          invalid={Boolean(errors[id("last")])}
          onChange={(day) => onChange({ lastDay: day })}
        />
      </Field>
      <Field id={id("reason")} label="Reason" required error={errors[id("reason")]}>
        <select
          id={id("reason")}
          value={value.reason}
          aria-invalid={Boolean(errors[id("reason")])}
          onChange={(e) => onChange({ reason: e.target.value })}
        >
          <option value="">Choose a reason</option>
          {RELEASE_REASONS.map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <fieldset className="intake-field yes-no" aria-invalid={Boolean(errors[id("rehire")])}>
        <legend>
          Eligible for rehire?{" "}
          <span className="req" aria-hidden="true">
            *
          </span>
        </legend>
        <div>
          {(["yes", "no"] as const).map((v) => (
            <label key={v}>
              <input
                type="radio"
                name={id("rehire")}
                checked={value.rehire === v}
                onChange={() => onChange({ rehire: v })}
              />
              {v === "yes" ? "Yes" : "No"}
            </label>
          ))}
        </div>
        <Problem text={errors[id("rehire")]} />
      </fieldset>
    </div>
  );
}

/** What the replacement copies from the job order. */
function Terms({
  o,
  chosen,
  replacing,
}: {
  o: ReleaseOptions;
  chosen: Releasable[];
  replacing: boolean;
}) {
  const { email, access } = useOrderUser();
  const first = chosen[0] ?? o.people[0]!;
  const key = o.order?.key ?? first.orderKey;
  const order = useQuery({
    ...orderOptions(email, key ?? ""),
    enabled: Boolean(key) && access.view,
  });
  const facts = [
    ["Order", key],
    ["Position", o.order?.title ?? first.title],
    ["Pay", order.data?.request?.pay],
    ["Shift", first.orderShift ?? first.shift],
    ["Site", first.siteName],
    ["Filled", order.data && `${order.data.filled} of ${order.data.requested}`],
  ] as const;
  return (
    <section className="intake-panel">
      <h3>{replacing ? "Replacements keep the same terms" : "This assignment"}</h3>
      <dl className="release-terms">
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ),
        )}
      </dl>
      {replacing && <p className="muted">YES checks the replacement order before it opens.</p>}
    </section>
  );
}
