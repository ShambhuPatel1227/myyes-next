"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Plus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  exportOrders,
  orderListOptions,
  orderSummaryOptions,
  pipelineOptions,
  recentOrdersOptions,
  TRACKER_REFRESH_MS,
  waitingApprovalOptions,
} from "@/api/orders";
import { ORDER_TABLE, orderSort, PAGE_SIZE, type PlatformOrder } from "@/domain/client-orders";
import { jobNo } from "@/domain/job-orders";
import { dateLabel } from "@/domain/myyes";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { useDemo } from "./context";
import { SavedViews } from "./extras";
import { Badge, Button, Metric, Modal, PageHeading, Section } from "./primitives";
import {
  initials,
  Loaded,
  OrderStatusBadge,
  PreviewNotice,
  Updated,
  useOrderSites,
  useOrderUser,
} from "./use-orders";

/** `/portal/orders`: the client's orders from the platform. */
export function OpenOrders() {
  const { previewing } = useOrderUser();
  const search = useSearch();
  const navigate = useNavigate();
  const { new_request, replacement_for, location, requisition } = search;
  useEffect(() => {
    // Older links opened the order form or one job order here; both now have their own page.
    const keep = location ? { location } : {};
    if (new_request || replacement_for)
      navigate({
        to: "/portal/orders/new",
        search: { ...(replacement_for ? { replacement_for } : {}), ...keep },
        replace: true,
      });
    else if (requisition)
      navigate({
        to: "/portal/orders/$id",
        params: { id: jobNo(requisition) },
        search: keep,
        replace: true,
      });
  }, [new_request, replacement_for, location, requisition, navigate]);
  if (!previewing) return <Orders />;
  return (
    <>
      <PageHeading title="Open Orders" subtitle="Track your requisitions from sourcing to start." />
      <PreviewNotice />
    </>
  );
}

function Orders() {
  const { email, access } = useOrderUser();
  const { query: siteQuery, sites, selected, keep } = useOrderSites();
  const search = useSearch();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [overview, setOverview] = useState<PlatformOrder | null>(null);
  const page = Math.max(1, Math.trunc(search.page ?? 1));
  // Until the sites are known, a site in the address cannot be turned into its number.
  const ready = !search.location || siteQuery.isSuccess;
  const filter = { siteId: selected?.id, sort: search.sort };
  const list = useQuery({
    ...orderListOptions(email, { ...filter, page }),
    enabled: ready,
    placeholderData: keepPreviousData,
    refetchInterval: TRACKER_REFRESH_MS,
  });
  const summary = useQuery({
    ...orderSummaryOptions(email, selected?.id),
    enabled: ready,
    refetchInterval: TRACKER_REFRESH_MS,
  });
  const waiting = useQuery({
    ...waitingApprovalOptions(email, selected?.id),
    enabled: ready && access.approve,
    refetchInterval: TRACKER_REFRESH_MS,
  });
  const download = useMutation({
    mutationFn: () => exportOrders(filter),
    onSuccess: (file) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Open_Orders${selected ? `_${selected.name.replace(/\W+/g, "_")}` : ""}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: (error) => toast.error(error.message),
  });
  const by = orderSort(search.sort);
  const pages = Math.max(1, Math.ceil((list.data?.total ?? 0) / PAGE_SIZE));
  const show = (change: { location?: string | undefined; sort?: string; page?: number }) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, ...change }) });
  const total = summary.data;
  const number = (value: number | undefined) => value ?? "—";
  return (
    <>
      <PageHeading title="Open Orders" subtitle="Track your requisitions from sourcing to start.">
        <SavedViews page="orders" />
        {access.export && (
          <Button disabled={download.isPending || !ready} onClick={() => download.mutate()}>
            <Download size={15} />
            {download.isPending ? "Exporting…" : "Export to Excel"}
          </Button>
        )}
        {access.create && (
          <Link className="action action-primary" to="/portal/orders/new" search={keep}>
            <Plus size={16} />
            Submit new order
          </Link>
        )}
      </PageHeading>
      {siteQuery.error && <Loaded query={siteQuery}>{() => null}</Loaded>}
      {sites.length > 1 && (
        <div className="location-toggle" role="group" aria-label="Location">
          <span>Location:</span>
          <button
            className={!selected ? "active" : ""}
            aria-pressed={!selected}
            onClick={() => show({ location: undefined })}
          >
            All {sites.length}
          </button>
          {sites.map((s) => (
            <button
              key={s.id}
              className={selected?.id === s.id ? "active" : ""}
              aria-pressed={selected?.id === s.id}
              onClick={() => show({ location: s.name })}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      {access.approve && (waiting.data?.total ?? 0) > 0 && (
        <Section
          title="Waiting for your approval"
          subtitle="These orders reach YES only after you approve them. Staff still create the Avionté job."
        >
          <ul className="associate-requests">
            {waiting.data?.items.map((row) => (
              <li key={row.key}>
                <span>
                  <Link to="/portal/orders/$id" params={{ id: row.key }} search={keep}>
                    {row.key}
                  </Link>
                  <small>
                    {row.requested} × {row.title}
                    {row.site && ` · ${row.site.name}`}
                  </small>
                </span>
                <OrderStatusBadge status={row.status} />
              </li>
            ))}
          </ul>
        </Section>
      )}
      <div className="metrics-grid four">
        <Metric
          title="Total open orders"
          value={number(total?.orders)}
          trend={
            total?.waitingApproval
              ? `${total.waitingApproval} waiting for approval`
              : total?.awaitingJobOrder
                ? `${total.awaitingJobOrder} awaiting a job order`
                : (selected?.name ?? "Across your sites")
          }
          icon={<BriefcaseBusiness size={17} />}
        />
        <Metric
          title="Positions requested"
          value={number(total?.requested)}
          trend={total ? `${total.open} still open` : "Open requisitions"}
          icon={<Users size={17} />}
        />
        <Metric
          title="Positions filled"
          value={number(total?.filled)}
          trend="Qualifying placements"
          icon={<Check size={17} />}
        />
        <Metric
          title="Fill rate"
          value={
            total
              ? `${total.requested ? Math.round((total.filled / total.requested) * 100) : 0}%`
              : "—"
          }
          trend="Filled ÷ requested positions"
          icon={<ArrowRight size={17} />}
        />
      </div>
      <div className="metrics-grid four">
        <Metric
          title="In pipeline"
          value={number(total?.inPipeline)}
          trend="Sourcing, nominated or in selection"
          icon={<Users size={17} />}
        />
        <Metric
          title="Avg days open"
          value={total?.averageDaysOpen ?? "—"}
          trend="Across the orders in this view"
          icon={<BriefcaseBusiness size={17} />}
        />
        <Metric
          title="Avg days to nominate"
          value={total?.averageDaysToNominate ?? "—"}
          trend="From the recruiting feed"
          icon={<Check size={17} />}
        />
        <Metric
          title="Expected next shift"
          value={number(total?.scheduledNextShift)}
          trend="Active placements, not a confirmed roster"
          icon={<ArrowRight size={17} />}
        />
      </div>
      <Loaded query={list}>
        {({ items, total: count, lastUpdated }) => (
          <>
            <Updated at={lastUpdated} />
            <div className="section-label">
              <h2>Order progress tracker</h2>
              <Badge tone="green">
                {count} active order{count === 1 ? "" : "s"}
              </Badge>
              <button
                className="section-toggle"
                aria-expanded={!collapsed}
                aria-controls="order-cards"
                onClick={() => setCollapsed(!collapsed)}
              >
                {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
                {collapsed ? "Expand" : "Collapse"}
              </button>
            </div>
            {!collapsed && (
              <div className="order-cards" id="order-cards">
                {items.map((o) => (
                  <OrderCard key={o.key} o={o} keep={keep} onPipeline={() => setOverview(o)} />
                ))}
                {items.length === 0 && <p className="empty-state">No open orders for this view.</p>}
              </div>
            )}
            <Section title="All open orders">
              <div className="table-scroll">
                <table className="data-table" aria-label="Open orders">
                  <thead>
                    <tr>
                      {ORDER_TABLE.map(([label, key]) => {
                        const direction = key && by?.sort === key ? by.direction : null;
                        if (!key) return <th key={label}>{label}</th>;
                        return (
                          <th
                            key={label}
                            aria-sort={
                              direction === "asc"
                                ? "ascending"
                                : direction === "desc"
                                  ? "descending"
                                  : "none"
                            }
                          >
                            <button
                              className="sort-button"
                              onClick={() =>
                                show({ sort: `${key}:${direction === "asc" ? "desc" : "asc"}` })
                              }
                            >
                              {label}
                              <span aria-hidden="true">
                                {direction === "asc" ? " ▲" : direction === "desc" ? " ▼" : ""}
                              </span>
                            </button>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((o) => (
                      <tr key={o.key}>
                        <td>
                          <Link
                            className="table-text-button"
                            to="/portal/orders/$id"
                            params={{ id: o.key }}
                            search={keep}
                          >
                            {o.title}
                            <small>{[o.key, o.site?.name].filter(Boolean).join(" · ")}</small>
                          </Link>
                        </td>
                        <td>{o.requested}</td>
                        <td>{o.filled}</td>
                        <td>{o.open}</td>
                        <td>{dateLabel(o.openedOn)}</td>
                        <td>{o.daysOpen}</td>
                        <td>
                          <OrderStatusBadge status={o.status} />
                        </td>
                        <td>{Math.round(o.fillRate)}%</td>
                      </tr>
                    ))}
                    {items.length === 0 && (
                      <tr>
                        <td colSpan={ORDER_TABLE.length} className="table-empty">
                          No open orders for this view.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {(pages > 1 || page > 1) && (
                <div className="pagination">
                  <span>
                    Page {page} of {pages}
                  </span>
                  <Button
                    disabled={page <= 1 || list.isFetching}
                    onClick={() => show({ page: Math.min(page - 1, pages) })}
                  >
                    Previous
                  </Button>
                  <Button
                    disabled={page >= pages || list.isFetching}
                    onClick={() => show({ page: page + 1 })}
                  >
                    Next
                  </Button>
                </div>
              )}
            </Section>
          </>
        )}
      </Loaded>
      <Modal
        title="Pipeline overview"
        open={Boolean(overview)}
        onClose={() => setOverview(null)}
        wide
      >
        {overview && (
          <div className="pipeline-overview">
            <p className="muted">
              {[overview.title, overview.key, overview.site?.name].filter(Boolean).join(" · ")}
            </p>
            <PipelineView orderKey={overview.key} />
          </div>
        )}
      </Modal>
      <RecentOrders siteId={selected?.id} ready={ready} keep={keep} />
    </>
  );
}

function OrderCard({
  o,
  keep,
  onPipeline,
}: {
  o: PlatformOrder;
  keep: { location?: string };
  onPipeline: () => void;
}) {
  return (
    <article className="order-card">
      <div className="order-card-heading">
        <span className="order-icon">
          <BriefcaseBusiness size={20} />
        </span>
        <div>
          <h3>
            <Link to="/portal/orders/$id" params={{ id: o.key }} search={keep}>
              {o.title}
            </Link>
          </h3>
          <small>{[o.key, o.site?.name, dateLabel(o.openedOn)].filter(Boolean).join(" · ")}</small>
        </div>
      </div>
      <div className="order-stats">
        <Badge>{o.requested} positions</Badge>
        <Badge tone="green">{o.filled} filled</Badge>
        <span>
          {o.daysOpen} {o.daysOpen === 1 ? "day" : "days"} open
        </span>
      </div>
      <div className="pipeline-mini" aria-label="Recruiting counts">
        <div>
          <span>{o.inPipeline}</span>
          <small>In pipeline</small>
        </div>
        <div>
          <span>{o.filled}</span>
          <small>Filled</small>
        </div>
        <div>
          <span className={o.open ? "highlight" : undefined}>{o.open}</span>
          <small>Open</small>
        </div>
        <div>
          <span>{o.scheduledNextShift}</span>
          <small>Next shift</small>
        </div>
      </div>
      <span className="pipeline-group">Current stage</span>
      <p>
        <strong>{o.stage}</strong>
        {o.stageNote && ` · ${o.stageNote}`}
        {o.scheduledNextShift > 0 && ` · ${o.scheduledNextShift} expected next shift`}
      </p>
      <div className="order-card-footer">
        <span>Fill rate: {Math.round(o.fillRate)}%</span>
        {o.jobNumber !== null && (
          <button type="button" className="table-text-button" onClick={onPipeline}>
            Candidates
          </button>
        )}
        <Link
          className="table-text-button"
          to="/portal/orders/$id"
          params={{ id: o.key }}
          search={keep}
        >
          Track order <ArrowRight size={13} />
        </Link>
      </div>
    </article>
  );
}

/** An order's candidates by stage; choosing a stage lists the people who reached it. */
export function PipelineView({ orderKey }: { orderKey: string }) {
  const { email } = useOrderUser();
  const pipeline = useQuery({
    ...pipelineOptions(email, orderKey),
    refetchInterval: TRACKER_REFRESH_MS,
  });
  const [picked, setPicked] = useState("");
  const [group, setGroup] = useState<"current" | "stage">("stage");
  return (
    <Loaded query={pipeline}>
      {({ stages, currentStatus, people, lastUpdated }) => {
        const stage = stages.find((s) => s.key === picked);
        const current = currentStatus.find((s) => s.key === picked);
        const currentPeople = current
          ? people.filter((person) => person.currentStatus === current.name)
          : [];
        return (
          <>
            <span className="pipeline-group">
              Where each person is now ({currentStatus.reduce((sum, s) => sum + s.count, 0)})
            </span>
            <div className="pipeline-nodes" role="group" aria-label="Current status">
              {currentStatus.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  className={group === "current" && picked === s.key ? "active" : ""}
                  aria-pressed={group === "current" && picked === s.key}
                  onClick={() => {
                    setGroup("current");
                    setPicked(group === "current" && picked === s.key ? "" : s.key);
                  }}
                >
                  <strong>{s.count}</strong>
                  <small>{s.name}</small>
                </button>
              ))}
            </div>
            {currentStatus.every((s) => s.count === 0) && (
              <p className="muted">No candidates yet. YES is recruiting for this job order.</p>
            )}
            <span className="pipeline-group">Everyone who reached each stage</span>
            <div className="pipeline-nodes" role="group" aria-label="Stages">
              {stages.map((s) => (
                <button
                  type="button"
                  key={s.key}
                  className={group === "stage" && picked === s.key ? "active" : ""}
                  aria-pressed={group === "stage" && picked === s.key}
                  onClick={() => {
                    setGroup("stage");
                    setPicked(group === "stage" && picked === s.key ? "" : s.key);
                  }}
                >
                  <strong>{s.count}</strong>
                  <small>{s.name}</small>
                </button>
              ))}
            </div>
            <div aria-live="polite">
              {group === "current" && current ? (
                <>
                  <h3>{current.name}</h3>
                  {currentPeople.map((c, i) => (
                    <div className="candidate-row" key={i}>
                      <span className="avatar" aria-hidden="true">
                        {initials(c.name)}
                      </span>
                      <div>
                        <strong>{c.name}</strong>
                      </div>
                      <Badge>{c.currentStatus}</Badge>
                    </div>
                  ))}
                  {currentPeople.length === 0 && (
                    <p className="muted">No one is in this status right now.</p>
                  )}
                </>
              ) : stage ? (
                <>
                  <h3>{stage.name}</h3>
                  {stage.candidates.map((c, i) => (
                    <div className="candidate-row" key={i}>
                      <span className="avatar" aria-hidden="true">
                        {initials(c.name)}
                      </span>
                      <div>
                        <strong>{c.name}</strong>
                        {c.date && <small>{dateLabel(c.date)}</small>}
                      </div>
                      <Badge>{c.currentStatus}</Badge>
                    </div>
                  ))}
                  {stage.candidates.length === 0 && (
                    <p className="muted">No one has reached this stage yet.</p>
                  )}
                </>
              ) : (
                <p className="muted">Choose a status or stage to see its candidates.</p>
              )}
            </div>
            <Updated at={lastUpdated} />
          </>
        );
      }}
    </Loaded>
  );
}

/** Orders the client submitted here, including those declined or cancelled since. */
function RecentOrders({
  siteId,
  ready,
  keep,
}: {
  siteId: number | undefined;
  ready: boolean;
  keep: { location?: string };
}) {
  const demo = useDemo();
  const { email, access } = useOrderUser();
  const { intake } = useSearch();
  const recent = useQuery({ ...recentOrdersOptions(email, siteId), enabled: ready });
  const { templates } = demo.ui;
  return (
    <Section title="Recent order submissions" subtitle="Orders you have sent to YES">
      <Loaded query={recent}>
        {({ items }) => {
          const submitted = items.filter((o) => o.requestId !== null).slice(0, 10);
          return (
            <div className="table-scroll">
              <table className="data-table" aria-label="Recent order submissions">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Job title</th>
                    <th>Site</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th>
                      <span className="sr-only">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {submitted.map((o) => {
                    const request = `ORD-${o.requestId}`;
                    return (
                      <tr key={request} className={intake === request ? "row-focus" : ""}>
                        <td>
                          <Link
                            className="table-text-button"
                            to="/portal/orders/$id"
                            params={{ id: request }}
                            search={keep}
                          >
                            {request}
                          </Link>
                        </td>
                        <td>{o.title}</td>
                        <td>{o.site?.name ?? "—"}</td>
                        <td>{dateLabel(o.openedOn)}</td>
                        <td>
                          <OrderStatusBadge status={o.status} />
                        </td>
                        <td>
                          {access.create && (
                            <Link
                              className="action"
                              to="/portal/orders/new"
                              search={{
                                duplicate: request,
                                ...(o.site ? { location: o.site.name } : {}),
                              }}
                            >
                              Duplicate order
                            </Link>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {submitted.length === 0 && (
                    <tr>
                      <td colSpan={6} className="table-empty">
                        No submitted orders for this view.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          );
        }}
      </Loaded>
      {templates.length > 0 && (
        <div className="template-list">
          <h3>Order templates</h3>
          {templates.map((tpl) => (
            <div className="case-block case-row" key={tpl.id}>
              <span>
                <strong>{tpl.name}</strong> · {tpl.positions} positions
                {tpl.shift ? ` · ${tpl.shift}` : ""}
              </span>
              {access.create && (
                <span className="table-actions">
                  <Link
                    className="action"
                    to="/portal/orders/new"
                    search={{ template: tpl.id, ...keep }}
                  >
                    Use template
                  </Link>
                  <Button
                    onClick={() =>
                      demo.setUi((u) => ({
                        ...u,
                        templates: u.templates.filter((x) => x.id !== tpl.id),
                      }))
                    }
                  >
                    Delete
                  </Button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}
