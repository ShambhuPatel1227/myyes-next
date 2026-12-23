"use client";

import { useState } from "react";
import { Link } from "@/lib/navigation";
import { ChevronDown, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { isBillingQuestion, workerOutcomes, type WorkerOutcome } from "@/domain/admin";
import { jobNo } from "@/domain/job-orders";
import {
  canActOn,
  nextStep,
  orderActions,
  primaryAction,
  type OrderView,
  type RequestType,
} from "@/domain/orders";
import { replacementFor } from "@/domain/release";
import { originalFields } from "@/domain/requests";
import { reachedYes } from "@/domain/approvals";
import { useDemo } from "./context";
import { Badge, Button } from "./primitives";
import {
  CONFLICT,
  DueBadge,
  Menu,
  OrderDialog,
  PriorityChip,
  READ_ONLY,
  Rel,
  RiskChips,
  StagePill,
  useOrderOps,
  useOrders,
  type DialogKind,
} from "./orders-shared";
import { HeadcountPanel } from "./headcount";
import { Checklist, Conversation, OwnerSelect, type Run } from "./work-parts";

/** Steps to finish before an associate request can be marked completed. */
const STEPS: Partial<Record<RequestType, string[]>> = {
  Removal: ["Contact associates", "End assignments in Avionté"],
  Conversion: [
    "Check billed hours and the fee in the agreement",
    "Agree the hire date and pay with the client",
    "End the assignment in Avionté on the hire date",
  ],
  "Associate change": ["Confirm the change with the associate", "Update the assignment in Avionté"],
};

/** Every request that is not an order: client request, conversation, and a panel per type. */
export function RequestDetail({ order: o, full }: { order: OrderView; full: boolean }) {
  const demo = useDemo();
  const ops = useOrderOps();
  const staff = demo.staff;
  const t = o.ticket!;
  const version = t.version ?? 1;
  const [loaded, setLoaded] = useState(version);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  if (!staff) return null;
  const act = canActOn(staff, o);
  const conflict = version !== loaded;
  const off = !act || conflict;
  const why = act ? undefined : READ_ONLY;
  const can_ = orderActions(o);
  const run: Run = (fn) => {
    if (fn(loaded)) setLoaded(loaded + 1);
  };
  const steps = STEPS[o.request] ?? [];
  const left = steps.filter((s) => !(t.checks ?? []).includes(s)).length;
  // A headcount change is finished by approving it in its own panel.
  const byPanel = Boolean(t.headcount) && o.stage === "In review";
  const primary = byPanel ? null : primaryAction(o.stage, o.request);
  const label = primary === "Claim" && o.assignee ? "Start review" : primary;
  const blocked = primary === "Mark completed" && left > 0;
  const client = demo.db.clients.find((c) => c.name === o.client);
  const manager = demo.db.staff.find(
    (s) => s.email === demo.db.assignments.find((a) => a.client === client?.id && a.primary)?.staff,
  )?.name;
  const doPrimary = () => {
    if (primary === "Claim") run((v) => ops.claim(o, v));
    else if (primary === "Send reminder") run((v) => ops.remind(o, v));
    else setDialog("complete");
  };
  const item = (text: string, action: () => void, show: boolean, danger = false) =>
    show ? [{ text, run: action, disabled: off, ...(why ? { title: why } : {}), danger }] : [];
  const menu = [
    ...item("Assign or transfer", () => setDialog("assign"), can_.assign),
    ...item(
      "Assign to account manager",
      () =>
        manager
          ? run((v) => ops.assign(o, manager, "", v))
          : toast.error("This client has no primary account manager."),
      can_.assign && o.assignee !== manager,
    ),
    ...item("Change priority", () => setDialog("priority"), can_.priority),
    ...item("Correct a field", () => setDialog("correct"), can_.correctField),
    ...item(
      "Refer to Finance",
      () => run((v) => ops.refer(o, v)),
      can_.assign && !t.referred && isBillingQuestion(t),
    ),
    ...item("Decline", () => setDialog("decline"), can_.decline, true),
    ...item("Cancel request", () => setDialog("cancel"), can_.cancel, true),
    ...item(
      "Reopen",
      () => setDialog("reopen"),
      can_.reopen && !(t.headcount && o.stage === "Closed"),
    ),
    {
      text: "Copy link",
      run: () => {
        const url = `${window.location.origin}/admin/orders/${o.id}`;
        void navigator.clipboard?.writeText(url).catch(() => undefined);
        toast.success("Link copied", { description: url });
      },
    },
  ];
  return (
    <article className={`order-detail ${full ? "full" : ""}`} aria-label={`${o.request} ${o.id}`}>
      <header className="order-head">
        <div className="order-title">
          <div>
            <h2>{o.title}</h2>
            <p>
              {o.client} · {o.location}
            </p>
          </div>
          <div className="order-head-actions">
            {primary && (
              <Button primary disabled={off || blocked} onClick={doPrimary}>
                <span title={why ?? (blocked ? "Finish the checklist first" : undefined)}>
                  {label}
                </span>
              </Button>
            )}
            <Menu
              label={
                <>
                  More <ChevronDown size={13} />
                </>
              }
              items={menu}
            />
          </div>
        </div>
        <div className="order-chips">
          <span className="id-chip">{o.id}</span>
          <Badge>{o.request}</Badge>
          <StagePill stage={o.stage} />
          <PriorityChip value={o.priority} />
          <DueBadge o={o} />
          {t.referred && <Badge tone="amber">Referred to Finance</Badge>}
          <RiskChips risks={o.risks.filter((r) => r !== "First response overdue")} />
        </div>
        <OwnerSelect o={o} run={run} off={off} />
        {!act && (
          <p className="read-only-line">
            You have read-only access to this request. Actions are shown but turned off.
          </p>
        )}
        {conflict && (
          <div className="conflict-banner" role="alert">
            <span>{CONFLICT}</span>
            <Button onClick={() => setLoaded(version)}>
              <RefreshCw size={14} /> Reload
            </Button>
          </div>
        )}
      </header>
      <div className="work-columns">
        <div className="work-main">
          <section className="order-card" aria-label="Client request">
            <h3>Client request</h3>
            <dl className="request-grid">
              {originalFields(t)
                .filter(([k]) => !["Type", "Subject", "Message", "Workers", "Location"].includes(k))
                .map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
            </dl>
            {(t.corrections ?? []).map((c, i) => (
              <p className="muted correction-line" key={i}>
                {c.field} corrected from “{c.from}” by {c.by}, <Rel at={c.at} />
              </p>
            ))}
          </section>
          <section className="order-card" aria-label="Conversation">
            <h3>Conversation</h3>
            <Conversation o={o} run={run} off={off} />
          </section>
        </div>
        <div className="work-side">
          <section className="order-card callout" aria-label="Next step">
            <h3>Next step</h3>
            <p>{nextStep(o.stage, o.request)}</p>
          </section>
          <TypePanel o={o} run={run} off={off} steps={steps} />
          <Deliveries o={o} off={off} />
        </div>
      </div>
      {act && (
        <button
          className="text-link demo-hint"
          onClick={() =>
            demo.setTickets((all) =>
              all.map((x) => (x.id === t.id ? { ...x, version: (x.version ?? 1) + 1 } : x)),
            )
          }
        >
          Demo: simulate an edit by another staff member
        </button>
      )}
      <OrderDialog
        kind={dialog}
        orders={[o]}
        expected={loaded}
        onClose={() => setDialog(null)}
        onDone={() => setLoaded(loaded + 1)}
      />
    </article>
  );
}

function TypePanel({
  o,
  run,
  off,
  steps,
}: {
  o: OrderView;
  run: Run;
  off: boolean;
  steps: string[];
}) {
  const demo = useDemo();
  const ops = useOrderOps();
  const { orders, reqs } = useOrders();
  const [placement, setPlacement] = useState<Record<string, string>>({});
  const t = o.ticket!;
  const open = orderActions(o).assign;
  if (o.request === "Named workers") {
    const job = orders.find((x) => x.req && x.req.id === t.orderNumber);
    return (
      <section className="order-card" aria-label="Requested associates">
        <h3>Requested associates</h3>
        <p className="muted">A request is a preference, not a guarantee.</p>
        <ul className="worker-list">
          {(t.workers ?? []).map((w) => (
            <li key={w.name}>
              <strong>{w.name}</strong>
              <select
                aria-label={`Outcome for ${w.name}`}
                value={w.outcome ?? ""}
                disabled={off || !open}
                onChange={(e) => {
                  const outcome = e.target.value as WorkerOutcome;
                  const number = (placement[w.name] ?? "").trim();
                  if (outcome === "confirmed_assignment" && !number)
                    return void toast.error("Enter the verified placement number first.");
                  run((v) => ops.outcome(o, w.name, outcome, number, v));
                }}
              >
                <option value="" disabled>
                  No outcome yet
                </option>
                {workerOutcomes.map((x) => (
                  <option key={x} value={x}>
                    {x[0]?.toUpperCase() + x.slice(1).replaceAll("_", " ")}
                  </option>
                ))}
              </select>
              <input
                aria-label={`Verified placement number for ${w.name}`}
                placeholder="Placement number"
                disabled={off || !open}
                value={placement[w.name] ?? w.placement ?? ""}
                onChange={(e) => setPlacement({ ...placement, [w.name]: e.target.value })}
              />
            </li>
          ))}
        </ul>
        <dl className="mini-grid">
          <div>
            <dt>Order to fill</dt>
            <dd>
              {job ? (
                <Link to="/admin/orders/$id" params={{ id: job.id }} className="table-text-button">
                  {jobNo(job.req!.id)} · {job.title}
                </Link>
              ) : (
                "General request, no order named"
              )}
            </dd>
          </div>
          {t.disposition && (
            <div>
              <dt>Remaining need</dt>
              <dd>{t.disposition}</dd>
            </div>
          )}
        </dl>
      </section>
    );
  }
  if (o.request === "Question") {
    const job = reqs.find((r) => r.id === t.context?.order);
    const linked = orders.find((x) => x.req?.id === t.context?.order);
    return (
      <section className="order-card" aria-label="Linked record">
        <h3>Linked record</h3>
        {job ? (
          <p>
            {linked ? (
              <Link to="/admin/orders/$id" params={{ id: linked.id }} className="table-text-button">
                {jobNo(job.id)} · {job.title}
              </Link>
            ) : (
              `${jobNo(job.id)} · ${job.title}`
            )}
            <br />
            <span className="muted">
              {job.location} · {job.filled} of {job.positions} filled
            </span>
          </p>
        ) : t.context?.invoice ? (
          <p>
            Invoice {t.context.invoice}
            {t.context.line ? ` · ${t.context.line}` : ""}
            {t.context.details && (
              <>
                <br />
                <span className="muted">{t.context.details}</span>
              </>
            )}
          </p>
        ) : (
          <p className="muted">This question is not about a specific order or invoice.</p>
        )}
      </section>
    );
  }
  if (t.headcount) return <HeadcountPanel o={o} run={run} off={off} />;
  const replacement = replacementFor(demo.tickets.filter(reachedYes), t.id);
  return (
    <section className="order-card" aria-label="Checklist">
      <h3>Checklist</h3>
      {(t.workers ?? []).length > 0 && <p>{(t.workers ?? []).map((w) => w.name).join(", ")}</p>}
      <Checklist
        o={o}
        run={run}
        off={off}
        steps={[
          ...steps.map((label) => ({ label })),
          ...(replacement
            ? [
                {
                  label: `Replacement order ${replacement.id} created`,
                  auto: true,
                  note: (
                    <Link
                      to="/admin/orders/$id"
                      params={{ id: replacement.id }}
                      className="table-text-button"
                    >
                      Open {replacement.id}
                    </Link>
                  ),
                },
              ]
            : []),
        ]}
      />
    </section>
  );
}

/** Notification attempts; a failed one can be sent again. */
function Deliveries({ o, off }: { o: OrderView; off: boolean }) {
  const ops = useOrderOps();
  const list = o.ticket?.deliveries ?? [];
  if (!list.length) return null;
  return (
    <section className="order-card" aria-label="Notifications sent">
      <h3>Notifications sent</h3>
      <ul className="delivery-list">
        {list.map((d, i) => (
          <li key={i}>
            <span>
              {d.channel} to {d.to}
              <small>
                <Rel at={d.at || NOW} />
              </small>
            </span>
            <Badge tone={d.status === "Failed" ? "rose" : "green"}>{d.status}</Badge>
            {d.status === "Failed" && (
              <Button disabled={off} onClick={() => ops.delivery(o, i, "Retry", "")}>
                Retry
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
