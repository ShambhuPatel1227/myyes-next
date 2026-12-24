"use client";

import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "@/lib/navigation";
import { ChevronDown, CircleCheck, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { jobSettings } from "@/api/job-settings";
import { NOW } from "@/api/mock";
import { activityLabels, candidateStatuses } from "@/api/orders-mock";
import { can, mayPreviewClient, previewUser } from "@/domain/myyes";
import {
  canActOn,
  daysBetween,
  nextStep,
  orderActions,
  primaryAction,
  type OrderView,
} from "@/domain/orders";
import {
  draftFor,
  draftKeys,
  type DraftKey,
  type DraftTag,
  type JobDraft,
} from "@/domain/job-draft";
import { orderChanges } from "@/domain/tracker";
import { jobNo } from "@/domain/job-orders";
import { useDemo } from "./context";
import { Badge, Button } from "./primitives";
import { JobDraftPanel } from "./job-draft";
import { RequestDetail } from "./request-detail";
import { useLeaveGuard } from "./use-leave-guard";
import { Conversation, OwnerSelect, type Run } from "./work-parts";
import { Tabs, useFilters, when } from "./admin-ui";
import {
  CONFLICT,
  DueBadge,
  FillBar,
  Menu,
  OrderDialog,
  PriorityChip,
  READ_ONLY,
  Rel,
  RiskChips,
  StagePill,
  Stepper,
  orderLabel,
  useOrderOps,
  useOrders,
  type DialogKind,
} from "./orders-shared";

const tabs = ["Overview", "Pipeline", "Conversation", "Activity", "Delivery"] as const;
const intakeTabs = ["Intake", "Activity", "Delivery"] as const;
const day = (d: string) => (d ? when(d, false) : "Not provided");

export function OrderDetail({ id, full = false }: { id: string; full?: boolean }) {
  const { work } = useOrders();
  const order = work.find((o) => o.id === id);
  if (!order)
    return (
      <div className="panel order-missing" role="alert">
        <h2>{id} was not found</h2>
        <p>
          It may belong to a client or location outside your scope, or be assigned to someone else.
        </p>
        <Link className="action" to="/admin/orders">
          Back to the Order workspace
        </Link>
      </div>
    );
  if (order.request !== "New order")
    return <RequestDetail key={order.id} order={order} full={full} />;
  return <Detail key={order.id} order={order} full={full} />;
}

function Detail({ order: o, full }: { order: OrderView; full: boolean }) {
  const demo = useDemo();
  const ops = useOrderOps();
  const navigate = useNavigate();
  const [f, set] = useFilters();
  const staff = demo.staff;
  const t = o.ticket;
  const version = t?.version ?? 1;
  const [loaded, setLoaded] = useState(version);
  const [dialog, setDialog] = useState<DialogKind | null>(null);
  const [picked, setPicked] = useState<string>("");
  const [edits, setEdits] = useState<Partial<JobDraft>>(t?.draft ?? {});
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState("");
  const live = useRef(ops);
  live.current = ops;
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const can_ = orderActions(o);
  // Until the job order exists, the request, the conversation and the draft share one screen.
  const intake = Boolean(t) && !o.req && can_.assign;
  const draftDirty = intake && JSON.stringify(edits) !== JSON.stringify(t?.draft ?? {});
  const guard = useLeaveGuard(draftDirty && !busy, ["order"]);
  const shownTabs: readonly string[] = intake ? intakeTabs : tabs;
  const tab = shownTabs.find((x) => x === f.tab) ?? shownTabs[0]!;
  useEffect(() => {
    if (f.action !== "reply" && f.action !== "note") return;
    if (!intake && tab !== "Conversation") set({ tab: "Conversation" });
    // respond once to a keyboard shortcut or deep link
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [f.action]);
  if (!staff) return null;
  const act = canActOn(staff, o);
  // The platform asks for this permission on every change to a job order.
  const mayBuild = act && can(staff, "build-job-order");
  const conflict = version !== loaded;
  const off = !act || conflict;
  const why = act ? undefined : READ_ONLY;
  /** Run a write with the version this screen loaded; a successful write moves to the next version. */
  const run: Run = (fn) => {
    if (!act) return;
    if (fn(loaded)) setLoaded(loaded + 1);
  };
  const client = demo.db.clients.find((c) => c.name === o.client);
  const site = demo.db.locations.find((l) => l.client === client?.id && l.name === o.location);
  const manager = demo.db.staff.find(
    (s) => s.email === demo.db.assignments.find((a) => a.client === client?.id && a.primary)?.staff,
  )?.name;
  const inbox =
    site?.inbox || `${(o.branch || "branch").toLowerCase().replaceAll(" ", ".")}@example.test`;
  const primary = primaryAction(o.stage);
  const doPrimary = () => {
    if (primary === "Claim") run((v) => ops.claim(o, v));
    else if (primary === "Complete job order") {
      set({ tab: undefined });
      window.setTimeout(() => {
        const box = document.getElementById("job-draft");
        const next = box?.querySelector<HTMLElement>('[aria-invalid="true"], .draft-approve');
        box?.scrollIntoView({ block: "start" });
        next?.focus();
      }, 60);
    } else if (primary === "Send reminder") run((v) => ops.remind(o, v));
    else set({ tab: "Pipeline" });
  };
  const base = t ? draftFor(t, jobSettings(client, manager ?? ""), site) : null;
  const values = base ? { ...base.values, ...edits } : null;
  const draftTags = base
    ? (Object.fromEntries(
        draftKeys.map((k) => [
          k,
          edits[k] !== undefined && edits[k] !== base.values[k] ? "Set by staff" : base.tags[k],
        ]),
      ) as Record<DraftKey, DraftTag>)
    : null;
  const approve = () => {
    if (!mayBuild || !can(staff, "approve-order")) return;
    if (!values) return;
    setBusy(true);
    // Stands in for the Avionté call. A change by someone else meanwhile still stops the write.
    timer.current = window.setTimeout(() => {
      setBusy(false);
      run((v) => {
        const id = live.current.approve(o, values, edits, v);
        if (id) {
          setCreated(id);
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        return Boolean(id);
      });
    }, 1200);
  };
  const clientView = () => {
    if (!mayPreviewClient(staff, o.client)) return;
    if (!client?.features.includes("orders"))
      return void toast.error(`The Open Orders page is not enabled for ${o.client}.`);
    demo.setDb((d) => ({
      ...d,
      leases: [
        {
          id: `PL-${d.leases.length + 1}`,
          staff: staff.name,
          client: client.id,
          mode: "read_only" as const,
          scope: "Client-wide",
          pages: ["dashboard", "orders"],
          start: "orders",
          reason: `Client view of order ${orderLabel(o)}`,
          started: NOW,
          lastUsed: NOW,
          expires: new Date(new Date(NOW).getTime() + 30 * 60000).toISOString(),
        },
        ...d.leases.map((l) =>
          l.staff === staff.name && !l.revoked ? { ...l, revoked: "Replaced by a new preview" } : l,
        ),
      ],
    }));
    demo.log("admin", "preview.start", client.name, { mode: "read_only", order: o.id });
    demo.setCompany(client.name);
    demo.setClient(previewUser(staff, client.features));
    demo.setOperational(false);
    demo.setPreview(true);
    navigate({ to: "/portal/orders" });
  };
  const item = (text: string, kind: DialogKind, show: boolean, danger = false) =>
    show
      ? [
          {
            text,
            run: () => setDialog(kind),
            disabled: off,
            ...(why ? { title: why } : {}),
            danger,
          },
        ]
      : [];
  const menu = [
    ...item("Assign or transfer", "assign", can_.assign),
    ...item("Change priority", "priority", can_.priority),
    ...item("Request information", "info", can_.requestInfo),
    ...item("Correct a field", "correct", can_.correctField),
    ...item("Correct Avionté order number", "renumber", can_.correctNumber),
    ...item("Decline", "decline", can_.decline, true),
    ...item("Cancel request", "cancel", can_.cancel, true),
    ...item("Reopen", "reopen", can_.reopen),
    {
      text: "Copy link",
      run: () => {
        const url = `${window.location.origin}/admin/orders/${o.id}`;
        void navigator.clipboard?.writeText(url).catch(() => undefined);
        toast.success("Link copied", { description: url });
      },
    },
    {
      text: "Open client view",
      run: clientView,
      disabled: !act || !mayPreviewClient(staff, o.client),
      ...(why ? { title: why } : {}),
    },
  ];
  const corrected = (field: string) =>
    (t?.corrections ?? []).filter((c) => c.field === field).at(0);
  const sourceOrder = demo.tickets.find(
    (x) => x.kind === "New order" && x.orderNumber && x.orderNumber === t?.request?.source,
  );
  const requestRows: [string, string, string?][] = t
    ? [
        ["Job title", t.subject, "Job title"],
        ["Associates needed", String(t.request?.positions ?? t.order?.positions ?? "Not provided")],
        ["Department", t.request?.department || "Not provided", "Department"],
        ["Brief description", t.message || "Not provided", "Brief description"],
        ["Pay", t.request?.pay || "Not provided"],
        ["Line", t.request?.line || "Not provided"],
        ["Reporting supervisor", t.request?.supervisor || "Not provided"],
        ["Shift", t.request?.shift || t.order?.shift || "Not provided"],
        ["Schedule", t.request?.schedule || "Not provided"],
        ["Type", t.request?.type || "Not provided"],
        ["Start date", day(t.request?.start ?? "")],
        ["End date", t.request?.end ? day(t.request.end) : "Open-ended"],
        ["Requirements", t.request?.requirements || "None given"],
        ["Special instructions", t.request?.instructions || "None"],
        ["Other notes", t.request?.notes || "None"],
        [
          "Requester",
          `${t.author}${t.request?.requesterEmail ? ` · ${t.request.requesterEmail}` : ""}`,
        ],
        ["Submitted", `${when(t.opened ?? null)} · America/Denver`],
      ]
    : [];
  const stale = o.req
    ? new Date(NOW).getTime() - new Date(o.req.sourceUpdated).getTime() > 86400000
    : false;
  const thread = t
    ? [
        {
          at: t.opened ?? NOW,
          by: t.author,
          staff: false,
          public: true,
          type: "Order submitted",
          text: t.message,
        },
        ...(t.events ?? []),
      ]
    : [];
  const timeline = [
    ...thread.map((e) => ({
      at: e.at,
      title: e.type,
      text: e.text,
      by: e.by,
      staffOnly: !e.public,
    })),
    ...(t?.deliveries ?? []).map((d) => ({
      at: d.at,
      title: `Notification: ${d.status}`,
      text: `${d.channel} to ${d.to}`,
      by: "System",
      staffOnly: true,
    })),
    ...(o.req
      ? [
          {
            at: o.req.opened,
            title: "Requisition opened in Avionté",
            text: `${jobNo(o.req.id)} · ${o.req.positions} position${o.req.positions === 1 ? "" : "s"}`,
            by: "Avionté",
            staffOnly: true,
          },
          ...o.req.fills.map((x) => ({
            at: x.at,
            title: "Position filled",
            text: x.text,
            by: "Avionté",
            staffOnly: true,
          })),
          ...orderChanges(demo.tickets, o.req.id).map((e) => ({
            at: e.at,
            title: e.text,
            text: e.detail,
            by: e.by,
            staffOnly: false,
          })),
          ...(o.req.closed
            ? [
                {
                  at: o.req.closed,
                  title: "Requisition closed in Avionté",
                  text: `${jobNo(o.req.id)} closed.`,
                  by: "Avionté",
                  staffOnly: true,
                },
              ]
            : []),
        ]
      : []),
  ].sort(
    (a, b) =>
      new Date(b.at.length <= 10 ? `${b.at}T19:00:00Z` : b.at).getTime() -
      new Date(a.at.length <= 10 ? `${a.at}T19:00:00Z` : a.at).getTime(),
  );
  const count = (s: string) => o.req?.candidates.filter((c) => c.status === s).length ?? 0;
  const shown = picked || candidateStatuses.find((s) => count(s) > 0) || "Sourcing";
  const top = Math.max(1, ...activityLabels.map((l) => o.req?.activity[l] ?? 0));
  const requestCard = (
    <section className="order-card wide" aria-label="Request">
      <h3>Request</h3>
      {t ? (
        <dl className="request-grid">
          {requestRows.map(([label, value, field]) => {
            const c = field ? corrected(field) : undefined;
            return (
              <div key={label}>
                <dt>{label}</dt>
                <dd>
                  {value}
                  {c && (
                    <span className="corrected" title={`Original: ${c.from}`} tabIndex={0}>
                      Corrected
                      <span className="sr-only"> from {c.from}</span>
                    </span>
                  )}
                </dd>
              </div>
            );
          })}
          {t.request?.source && (
            <div>
              <dt>{t.request.auto ? "Requested automatically" : "Same terms as"}</dt>
              <dd>
                {t.request.auto && `${t.request.auto} left `}
                {sourceOrder ? (
                  <Link
                    className="table-text-button"
                    to="/admin/orders/$id"
                    params={{ id: sourceOrder.id }}
                  >
                    {jobNo(t.request.source)}
                  </Link>
                ) : (
                  jobNo(t.request.source)
                )}
              </dd>
            </div>
          )}
          {t.request?.replacementFor && (
            <div>
              <dt>Replacement for</dt>
              <dd>
                <Link
                  className="table-text-button"
                  to="/admin/orders/$id"
                  params={{ id: t.request.replacementFor }}
                >
                  {t.request.replacementFor}
                </Link>
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <p className="muted">
          This order was raised with the branch directly, so there is no portal request. Job details
          come from Avionté job order {jobNo(o.req?.id ?? "")}.
        </p>
      )}
    </section>
  );
  return (
    <article className={`order-detail ${full ? "full" : ""}`} aria-label={`Order ${orderLabel(o)}`}>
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
              <Button
                primary
                disabled={primary === "View pipeline" ? false : off}
                onClick={doPrimary}
                className={primary !== "View pipeline" && why ? "has-why" : ""}
              >
                <span title={primary !== "View pipeline" ? why : undefined}>
                  {primary === "Claim" && o.assignee ? "Start review" : primary}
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
          {t && <span className="id-chip">{o.id}</span>}
          {o.req && <span className="id-chip">{jobNo(o.req.id)}</span>}
          <StagePill stage={o.stage} />
          <PriorityChip value={o.priority} />
          {t && <DueBadge o={o} />}
          {!t && <Badge>{o.source}</Badge>}
          {o.req?.keepFilled && <Badge tone="blue">Kept filled</Badge>}
          <RiskChips risks={o.risks.filter((x) => x !== "First response overdue")} />
        </div>
        {t && <OwnerSelect o={o} run={run} off={off} />}
        <Stepper stage={o.stage} />
        {!act && (
          <p className="read-only-line">
            You have read-only access to this order. Actions are shown but turned off.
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
      <Tabs
        label="Order sections"
        tabs={[...shownTabs]}
        value={tab}
        onChange={(v) => set({ tab: v })}
      />
      {created && (
        <p className="job-created" role="status">
          <CircleCheck size={18} aria-hidden="true" />
          Job order {jobNo(created)} created and linked to {o.id}
        </p>
      )}
      {tab === "Intake" && values && draftTags && (
        <div className="work-columns">
          <div className="work-main">
            {requestCard}
            <section className="order-card" aria-label="Conversation">
              <h3>Conversation</h3>
              <Conversation o={o} run={run} off={off} />
            </section>
          </div>
          <div className="work-side">
            <section className="order-card callout" aria-label="Next step">
              <h3>Next step</h3>
              <p>{nextStep(o.stage)}</p>
            </section>
            <JobDraftPanel
              values={values}
              tags={draftTags}
              dirty={draftDirty}
              off={off || !mayBuild}
              blocked={
                act && !mayBuild
                  ? "Building job orders is unavailable for your account."
                  : !can(staff, "approve-order")
                    ? "Approval is unavailable for your account."
                    : o.stage === "Received"
                      ? "Claim or assign this order before you approve it."
                      : undefined
              }
              busy={busy}
              onChange={(k, v) => setEdits((x) => ({ ...x, [k]: v }))}
              onApprove={approve}
              onSave={() => run((v) => ops.saveDraft(o, edits, v))}
              onManual={() => setDialog("record")}
            />
          </div>
        </div>
      )}
      {tab === "Overview" && (
        <div className="order-overview">
          <section className="order-card callout" aria-label="Next step">
            <h3>Next step</h3>
            <p>{nextStep(o.stage)}</p>
          </section>
          {requestCard}
          <section className="order-card" aria-label="Fulfillment">
            <h3>Fulfillment</h3>
            {o.req ? (
              <>
                <FillBar o={o} />
                <p className="fill-line">
                  {o.filled} of {o.positions} positions filled
                </p>
                <dl className="mini-grid">
                  <div>
                    <dt>Positions open</dt>
                    <dd>{Math.max(0, o.positions - o.filled)}</dd>
                  </div>
                  <div>
                    <dt>Days open</dt>
                    <dd>{daysBetween(o.req.opened, o.req.closed ?? NOW)}</dd>
                  </div>
                  <div>
                    <dt>Avg days to nominate</dt>
                    <dd>{o.req.avgDaysToNominate ?? "N/A"}</dd>
                  </div>
                  <div>
                    <dt>Source updated</dt>
                    <dd>
                      <Rel at={o.req.sourceUpdated} />
                    </dd>
                  </div>
                  <div>
                    <dt>Checked</dt>
                    <dd>
                      <Rel at={o.req.checked} />
                    </dd>
                  </div>
                </dl>
                {stale && (
                  <p className="stale-warning" role="status">
                    Avionté data is more than 24 hours old. Fill counts may be out of date.
                  </p>
                )}
              </>
            ) : (
              <p className="muted">Awaiting Avionté order number</p>
            )}
          </section>
          <section className="order-card" aria-label="People">
            <h3>People</h3>
            <dl className="mini-grid">
              <div>
                <dt>Assignee</dt>
                <dd>
                  {o.assignee || "Unassigned"}{" "}
                  {t && can_.claim && (
                    <button
                      className="table-text-button"
                      disabled={off}
                      title={why}
                      onClick={() => run((v) => ops.claim(o, v))}
                    >
                      Claim
                    </button>
                  )}
                  {t && can_.assign && !can_.claim && (
                    <button
                      className="table-text-button"
                      disabled={off}
                      title={why}
                      onClick={() => setDialog("assign")}
                    >
                      Reassign
                    </button>
                  )}
                </dd>
              </div>
              <div>
                <dt>Home branch</dt>
                <dd>{o.branch || "Unavailable"}</dd>
              </div>
              <div>
                <dt>Account manager</dt>
                <dd>{manager ?? "No primary account manager"}</dd>
              </div>
              <div>
                <dt>Notification recipients</dt>
                <dd>
                  {[...new Set((t?.deliveries ?? []).map((d) => d.to))].join(", ") ||
                    "None on file"}
                </dd>
              </div>
            </dl>
          </section>
        </div>
      )}
      {tab === "Pipeline" &&
        (o.req ? (
          <div className="order-pipeline">
            <h3>Current candidate status</h3>
            <div className="pipe-strip" role="group" aria-label="Current candidate status">
              {candidateStatuses.map((s) => (
                <button
                  key={s}
                  className={shown === s ? "active" : ""}
                  aria-pressed={shown === s}
                  onClick={() => setPicked(s)}
                >
                  <strong>{count(s)}</strong>
                  <span>{s}</span>
                </button>
              ))}
            </div>
            <div className="table-scroll">
              <table className="data-table" aria-label={`Candidates in ${shown}`}>
                <thead>
                  <tr>
                    <th>Candidate</th>
                    <th>Status</th>
                    <th>Source</th>
                    <th>Since</th>
                    <th>Outcome</th>
                  </tr>
                </thead>
                <tbody>
                  {o.req.candidates
                    .filter((c) => c.status === shown)
                    .map((c, i) => (
                      <tr key={`${c.name}-${i}`}>
                        <td>
                          <strong>{c.name}</strong>
                        </td>
                        <td>{c.status}</td>
                        <td>{c.source}</td>
                        <td>{when(c.since, false)}</td>
                        <td>{c.outcome ? <Badge tone="green">{c.outcome}</Badge> : "—"}</td>
                      </tr>
                    ))}
                  {count(shown) === 0 && (
                    <tr>
                      <td colSpan={5} className="table-empty">
                        No candidates in {shown}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <h3>Order activity</h3>
            <ol className="funnel" aria-label="Order activity funnel">
              {activityLabels.map((l) => {
                const n = o.req?.activity[l] ?? 0;
                return (
                  <li key={l}>
                    <span>{l}</span>
                    <i>
                      <b style={{ width: `${(n / top) * 100}%` }} />
                    </i>
                    <strong>{n}</strong>
                  </li>
                );
              })}
            </ol>
          </div>
        ) : (
          <p className="order-empty">
            Pipeline appears after the Avionté order number is recorded.
          </p>
        ))}
      {tab === "Conversation" && <Conversation o={o} run={run} off={off} />}
      {tab === "Activity" && (
        <ol className="order-timeline" aria-label="Order activity">
          {timeline.map((e, i) => (
            <li key={i}>
              <div>
                <strong>{e.title}</strong>
                {e.staffOnly && e.by !== "System" && e.by !== "Avionté" && (
                  <Badge tone="amber">Staff only</Badge>
                )}
              </div>
              <p>{e.text}</p>
              <small>
                {e.by} · <Rel at={e.at} />
              </small>
            </li>
          ))}
        </ol>
      )}
      {tab === "Delivery" &&
        ((t?.deliveries ?? []).length === 0 ? (
          <p className="order-empty">No notification attempts are recorded for this order.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table" aria-label="Notification attempts">
              <thead>
                <tr>
                  <th>Recipient</th>
                  <th>Channel</th>
                  <th>State</th>
                  <th>Last attempt</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {(t?.deliveries ?? []).map((d, i) => (
                  <tr key={i}>
                    <td>{d.to}</td>
                    <td>{d.channel}</td>
                    <td>
                      <Badge
                        tone={
                          d.status === "Failed"
                            ? "rose"
                            : d.status === "Delivered"
                              ? "green"
                              : d.status === "Home-branch shared inbox"
                                ? "neutral"
                                : "amber"
                        }
                      >
                        {d.status}
                      </Badge>
                    </td>
                    <td>
                      <Rel at={d.at} />
                    </td>
                    <td>
                      {(d.status === "Failed" || d.status === "Pending") && (
                        <Button
                          disabled={off}
                          onClick={() => run(() => ops.delivery(o, i, "Retry", inbox))}
                        >
                          <span title={why}>Retry</span>
                        </Button>
                      )}
                      {d.status === "Recipient missing" && (
                        <Button
                          disabled={off}
                          onClick={() => run(() => ops.delivery(o, i, "Reconcile", inbox))}
                        >
                          <span title={why}>Reconcile</span>
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      {act && t && (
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
      {guard.dialog}
    </article>
  );
}
