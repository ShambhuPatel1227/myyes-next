"use client";

import { useRef, useState } from "react";
import { Link, useNavigate } from "@/lib/navigation";
import { ArrowLeft, ArrowUpRight, CircleCheck, Send, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { NOW, type Ticket } from "@/api/mock";
import { sessionUser, can, dateLabel } from "@/domain/myyes";
import { orderDestination } from "@/domain/order-intake";
import {
  RELEASE_REASONS,
  onOrder,
  pendingReleases,
  releaseProblems,
  releaseTickets,
  type ReleaseInput,
  type ReleaseProblems,
} from "@/domain/release";
import { dueText } from "@/domain/response-time";
import { findClientOrder, type ClientOrder } from "@/domain/tracker";
import { useDemo } from "./context";
import { Field } from "./order-form";
import { Button, Empty, PageHeading } from "./primitives";
import { useRequisitions, useWorkspace } from "./use-data";
import { useLeaveGuard } from "./use-leave-guard";
import { useLocationView } from "./use-location";

const initials = (name: string) =>
  name
    .split(" ")
    .map((n) => n[0])
    .join("");
const START: ReleaseInput = {
  associates: [],
  lastDay: NOW.slice(0, 10),
  reason: "",
  rehire: "",
  notes: "",
  replace: true,
  replacements: "",
  neededBy: "",
};

/** `/portal/orders/$id/release`: let people on an order go and ask for replacements in one step. */
export function ReleasePage({ id }: { id: string }) {
  const demo = useDemo();
  const reqs = useRequisitions();
  const view = useLocationView();
  const { associates } = useWorkspace();
  const sites = view.mode === "all" ? null : view.allowed.map((l) => l.name);
  const found = findClientOrder(id, demo.tickets, reqs, demo.company, sites);
  const o = found.state === "ok" && found.order.req ? found.order : null;
  const allowed = can(demo.client, "release", { preview: demo.preview });
  return (
    <>
      <Link
        className="back-link"
        to={o ? "/portal/orders/$id" : "/portal/orders"}
        params={{ id: o?.key ?? "" }}
      >
        <ArrowLeft size={15} />
        {o ? `${o.title}, ${o.key}` : "Open Orders"}
      </Link>
      <PageHeading
        title="Release & replace"
        subtitle="Tell YES who is leaving this order and whether you need someone in their place."
      />
      {!o ? (
        <Empty text="This order was not found, or its job order does not exist yet." />
      ) : !allowed ? (
        <Empty text="Your access does not include this request. Ask your company administrator." />
      ) : onOrder(associates, o.req!.id).length === 0 ? (
        <Empty text="No one is working on this order right now." />
      ) : (
        <ReleaseForm o={o} />
      )}
    </>
  );
}

function ReleaseForm({ o }: { o: ClientOrder }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const { associates } = useWorkspace();
  const req = o.req!;
  const [f, setF] = useState<ReleaseInput>(START);
  const [errors, setErrors] = useState<ReleaseProblems>({});
  const [problem, setProblem] = useState("");
  const [sent, setSent] = useState<{ removal: Ticket; replacement?: Ticket } | null>(null);
  // Follows the number of people chosen until the client types their own.
  const [own, setOwn] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const guard = useLeaveGuard(!sent && JSON.stringify(f) !== JSON.stringify(START));
  const people = onOrder(associates, req.id);
  const leaving = new Map(
    pendingReleases(demo.tickets, req.id).flatMap((t) =>
      t.release!.associates.map((a) => [a, t.id] as const),
    ),
  );
  const count = f.associates.length;
  const input = { ...f, replacements: own ? f.replacements : String(count || "") };
  const set = (patch: Partial<ReleaseInput>) => {
    setF((x) => ({ ...x, ...patch }));
    setErrors((x) => ({
      ...x,
      ...Object.fromEntries(Object.keys(patch).map((k) => [k, undefined])),
    }));
    setProblem("");
  };
  const submit = () => {
    const bad = releaseProblems(input, NOW);
    if (Object.keys(bad).length) {
      setErrors(bad);
      window.setTimeout(
        () =>
          form.current
            ?.querySelector<HTMLElement>(
              '[aria-invalid="true"]:not(fieldset), [aria-invalid="true"] input',
            )
            ?.focus(),
        0,
      );
      return;
    }
    if (demo.preview) return void toast.info("Preview only: this request was not sent.");
    const destination = orderDestination({
      client: demo.db.clients.find((c) => c.name === demo.company),
      locations: demo.db.locations,
      selected: o.site,
    });
    if (destination.problem !== null) return setProblem(destination.problem);
    const r = releaseTickets(input, req, o.ticket, associates, {
      tickets: demo.tickets,
      company: demo.company,
      author: sessionUser(demo.client).name,
      email: demo.client?.email ?? "",
      destination: destination.value,
      now: NOW,
      date: dateLabel(NOW),
    });
    if (r.problem !== null) return setProblem(r.problem);
    const made = r.replacement ? [r.replacement, r.removal] : [r.removal];
    demo.setTickets([...made, ...demo.tickets]);
    for (const t of made) {
      demo.notify(
        "staff",
        demo.company,
        `New ${t.kind === "New order" ? "order" : "request"} ${t.id}: ${t.subject}`,
        t.id,
      );
      demo.log("client", "ticket.create", t.id, {
        kind: t.kind === "New order" ? "Replacement order" : "Removal",
        order: o.key,
      });
    }
    guard.release();
    setSent({ removal: r.removal, ...(r.replacement ? { replacement: r.replacement } : {}) });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (sent)
    return (
      <section className="intake-success" role="status" aria-live="polite">
        <span className="intake-success-icon">
          <CircleCheck size={28} />
        </span>
        <h2>Sent to YES</h2>
        <ul className="created-list">
          {[sent.removal, sent.replacement].map(
            (t) =>
              t && (
                <li key={t.id}>
                  {can(demo.client, "requests") ? (
                    <Link
                      to="/portal/requests"
                      search={{ ticket: t.id }}
                      className="table-text-button"
                    >
                      {t.id}
                    </Link>
                  ) : (
                    <strong>{t.id}</strong>
                  )}
                  <span>
                    {t.kind === "New order"
                      ? `Replacement order for ${t.request?.positions} ${t.subject}${t.request?.positions === 1 ? "" : "s"}, needed by ${dateLabel(t.request?.start ?? "")}`
                      : `Removal request for ${(t.workers ?? []).map((w) => w.name).join(", ")}`}
                  </span>
                </li>
              ),
          )}
        </ul>
        <p className="muted">
          YES will contact the associates and end their assignments.
          {sent.removal.due && ` You will hear back by ${dueText(sent.removal.due)}.`}
        </p>
        <div className="intake-success-actions">
          <Link className="action action-primary" to="/portal/orders/$id" params={{ id: o.key }}>
            Back to {o.key}
          </Link>
          {sent.replacement && (
            <Link className="action" to="/portal/orders/$id" params={{ id: sent.replacement.id }}>
              Track the replacement
              <ArrowUpRight size={15} />
            </Link>
          )}
        </div>
      </section>
    );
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
          aria-invalid={Boolean(errors.associates)}
          aria-describedby={errors.associates ? "release-who-error" : undefined}
        >
          <legend>
            <span className="intake-step">01</span>Associates to release
          </legend>
          <ul className="release-people">
            {people.map((a) => {
              const busy = leaving.get(a.id);
              return (
                <li key={a.id}>
                  <label className={busy ? "is-disabled" : ""}>
                    <input
                      type="checkbox"
                      checked={f.associates.includes(a.id)}
                      disabled={Boolean(busy)}
                      onChange={(e) =>
                        set({
                          associates: e.target.checked
                            ? [...f.associates, a.id]
                            : f.associates.filter((x) => x !== a.id),
                        })
                      }
                    />
                    <span className="avatar avatar-small" aria-hidden="true">
                      {initials(a.name)}
                    </span>
                    <span>
                      <strong>{a.name}</strong>
                      <small>
                        {busy
                          ? `Already being released, ${busy}`
                          : a.start > NOW.slice(0, 10)
                            ? `Starts ${dateLabel(a.start)}`
                            : `Since ${dateLabel(a.start)} · ${a.hours} hours`}
                      </small>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          {errors.associates && (
            <small className="field-error" id="release-who-error">
              <TriangleAlert size={12} />
              {errors.associates}
            </small>
          )}
        </fieldset>
        <fieldset className="intake-section">
          <legend>
            <span className="intake-step">02</span>Details
          </legend>
          <div className="intake-grid">
            <Field id="release-last" label="Last day worked" required error={errors.lastDay}>
              <input
                id="release-last"
                type="date"
                value={f.lastDay}
                aria-invalid={Boolean(errors.lastDay)}
                onChange={(e) => set({ lastDay: e.target.value })}
              />
            </Field>
            <Field id="release-reason" label="Reason" required error={errors.reason}>
              <select
                id="release-reason"
                value={f.reason}
                aria-invalid={Boolean(errors.reason)}
                onChange={(e) => set({ reason: e.target.value })}
              >
                <option value="">Choose a reason</option>
                {RELEASE_REASONS.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </Field>
            <fieldset className="intake-field yes-no" aria-invalid={Boolean(errors.rehire)}>
              <legend>
                Eligible for rehire?{" "}
                <span className="req" aria-hidden="true">
                  *
                </span>
              </legend>
              <div>
                {(["Yes", "No"] as const).map((v) => (
                  <label key={v}>
                    <input
                      type="radio"
                      name="rehire"
                      checked={f.rehire === v}
                      onChange={() => set({ rehire: v })}
                    />
                    {v}
                  </label>
                ))}
              </div>
              {errors.rehire && (
                <small className="field-error">
                  <TriangleAlert size={12} />
                  {errors.rehire}
                </small>
              )}
            </fieldset>
            <Field
              id="release-notes"
              label="Notes for YES"
              full
              required={f.reason === "Other"}
              error={errors.notes}
            >
              <textarea
                id="release-notes"
                rows={3}
                maxLength={2000}
                value={f.notes}
                aria-invalid={Boolean(errors.notes)}
                onChange={(e) => set({ notes: e.target.value })}
              />
            </Field>
          </div>
        </fieldset>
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
                error={errors.replacements}
              >
                <input
                  id="release-count"
                  inputMode="numeric"
                  value={input.replacements}
                  aria-invalid={Boolean(errors.replacements)}
                  onChange={(e) => {
                    setOwn(true);
                    set({ replacements: e.target.value.replace(/\D/g, "").slice(0, 3) });
                  }}
                />
              </Field>
              <Field id="release-by" label="Needed by" required error={errors.neededBy}>
                <input
                  id="release-by"
                  type="date"
                  min={NOW.slice(0, 10)}
                  value={f.neededBy}
                  aria-invalid={Boolean(errors.neededBy)}
                  onChange={(e) => set({ neededBy: e.target.value })}
                />
              </Field>
            </div>
          ) : (
            <p className="muted release-none">
              The order will ask for {count || "fewer"} {count ? "fewer " : ""}
              {count === 1 ? "person" : "people"} once the assignments end.
            </p>
          )}
        </fieldset>
        {problem && (
          <p className="form-error intake-problem" role="alert">
            <TriangleAlert size={15} />
            {problem}
          </p>
        )}
        <div className="intake-actions">
          <small>YES will contact the associates and end their assignments.</small>
          <div>
            <Button onClick={() => navigate({ to: "/portal/orders/$id", params: { id: o.key } })}>
              Cancel
            </Button>
            <Button primary type="submit">
              <Send size={15} />
              {f.replace ? "Release & replace" : "Release"}
            </Button>
          </div>
        </div>
      </form>
      <aside className="intake-aside" aria-label="About this order">
        <section className="intake-panel">
          <h3>{f.replace ? "Replacements keep the same terms" : "This order"}</h3>
          <dl className="release-terms">
            {[
              ["Position", o.title],
              ["Pay", o.ticket?.request?.pay],
              ["Shift", o.shift],
              ["Site", o.site],
              ["Filled", `${o.filled} of ${o.requested}`],
            ].map(
              ([k, v]) =>
                v && (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ),
            )}
          </dl>
        </section>
      </aside>
      {guard.dialog}
    </div>
  );
}
