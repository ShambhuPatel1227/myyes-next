"use client";

import { useEffect, useState } from "react";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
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
import { NOW } from "@/api/mock";
import { type Requisition } from "@/api/orders-mock";
import { exportWorkbook } from "@/domain/exports";
import { sessionUser, can, dateLabel } from "@/domain/myyes";
import {
  ACTIVITY_NODES,
  CURRENT_NODES,
  ORDER_COLUMNS,
  clientOrders,
  exportRows,
  nodeCount,
  sortOrders,
  stageCandidates,
  type StageNode,
} from "@/domain/portal-orders";
import { jobNo } from "@/domain/job-orders";
import { useRequisitions } from "./use-data";
import { ticketFields } from "@/domain/order-intake";
import { useDemo, type OrderTemplate } from "./context";
import { NewBadge, SavedViews } from "./extras";
import { Badge, Button, Metric, Modal, PageHeading, Section } from "./primitives";
import { useLocationView } from "./use-location";

/** Pipeline node buttons for one group, with counts. */
function Nodes({
  req,
  nodes,
  active,
  onPick,
}: {
  req: Requisition;
  nodes: StageNode[];
  active?: StageNode | null;
  onPick: (n: StageNode) => void;
}) {
  return (
    <div className="pipeline-nodes">
      {nodes.map((n) => (
        <button
          type="button"
          key={`${n.group}-${n.key}`}
          className={active?.group === n.group && active.key === n.key ? "active" : ""}
          aria-pressed={active?.group === n.group && active.key === n.key}
          onClick={(e) => {
            e.stopPropagation();
            onPick(n);
          }}
        >
          <strong>{nodeCount(req, n)}</strong>
          <small>{n.label}</small>
        </button>
      ))}
    </div>
  );
}

export function OpenOrders() {
  const reqs = useRequisitions();
  const search = useSearch();
  const navigate = useNavigate();
  const demo = useDemo();
  const view = useLocationView();
  const user = sessionUser(demo.client);
  const [collapsed, setCollapsed] = useState(false);
  const [overview, setOverview] = useState<{ req: Requisition; node: StageNode | null } | null>(
    null,
  );
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const rows = sortOrders(clientOrders(reqs, demo.company, view.names, NOW), search.sort);
  const submissions = demo.tickets.filter(
    (t) =>
      t.kind === "New order" &&
      (t.client ?? demo.company) === demo.company &&
      (!view.names || !t.location || view.names.includes(t.location)),
  );
  const shownSubmissions = submissions
    .slice(0, 10)
    .concat(submissions.slice(10).filter((t) => t.id === search.intake));
  useEffect(() => {
    // Older links opened the order form here; it now has its own page.
    if (!search.new_request && !search.replacement_for) return;
    navigate({
      to: "/portal/orders/new",
      search: {
        ...(search.replacement_for ? { replacement_for: search.replacement_for } : {}),
        ...(search.location ? { location: search.location } : {}),
      },
      replace: true,
    });
  }, [search.new_request, search.replacement_for, search.location, navigate]);
  useEffect(() => {
    // Older links named the job order here; each order now has its own page.
    if (!search.requisition) return;
    navigate({
      to: "/portal/orders/$id",
      params: { id: jobNo(search.requisition) },
      search: search.location ? { location: search.location } : {},
      replace: true,
    });
  }, [search.requisition, search.location, navigate]);
  useEffect(() => {
    if (!search.intake) return;
    // Wait for the route's own scroll reset before bringing the row into view.
    const id = window.setTimeout(
      () => document.getElementById(`intake-${search.intake}`)?.scrollIntoView({ block: "center" }),
      250,
    );
    return () => window.clearTimeout(id);
  }, [search.intake]);
  const keep = search.location ? { location: search.location } : {};
  const open = (id: string) => navigate({ to: "/portal/orders/$id", params: { id }, search: keep });
  const canOrder = can(user, "write", { preview: demo.preview });
  const asTemplate = (t: (typeof submissions)[number]): OrderTemplate => ({
    id: `TPL-${t.id}`,
    name: t.subject,
    title: t.subject,
    positions: t.order?.positions ?? 1,
    shift: t.order?.shift ?? "",
    details: t.message,
    ...(t.request ? { fields: ticketFields(t) } : {}),
  });
  const total = rows.reduce((a, o) => a + o.positions, 0);
  const filled = rows.reduce((a, o) => a + o.filled, 0);
  const sites = view.allowed.length > 1 ? view.allowed : [];
  const [sortKey, sortDir] = (search.sort ?? "").split(":");
  return (
    <>
      <PageHeading title="Open Orders" subtitle="Track your requisitions from sourcing to start.">
        <SavedViews page="orders" />
        {can(user, "orders-export", { preview: demo.preview }) && (
          <Button
            onClick={() =>
              exportWorkbook(
                view.selected ? `Open_Orders_${view.selected.replace(/\W+/g, "_")}` : "Open_Orders",
                exportRows(rows),
              )
            }
          >
            <Download size={15} />
            Export to Excel
          </Button>
        )}
        {canOrder && (
          <Link
            className="action action-primary"
            to="/portal/orders/new"
            search={view.selected ? { location: view.selected } : {}}
          >
            <Plus size={16} />
            Submit new order
          </Link>
        )}
      </PageHeading>
      <div className="info-banner">
        <BriefcaseBusiness size={17} />
        These metrics depend on timely and accurate order entry.
      </div>
      {sites.length > 0 && (
        <div className="location-toggle" role="group" aria-label="Location">
          <span>Location:</span>
          <button
            className={!view.selected ? "active" : ""}
            aria-pressed={!view.selected}
            onClick={() =>
              navigate({ to: ".", search: (prev) => ({ ...prev, location: undefined }) })
            }
          >
            All {sites.length}
          </button>
          {sites.map((l) => (
            <button
              key={l.id}
              className={view.selected === l.name ? "active" : ""}
              aria-pressed={view.selected === l.name}
              onClick={() =>
                navigate({ to: ".", search: (prev) => ({ ...prev, location: l.name }) })
              }
            >
              {l.name}
            </button>
          ))}
        </div>
      )}
      <div className="metrics-grid four">
        <Metric
          title="Total open orders"
          value={rows.length}
          trend={view.selected ? view.selected : "Across your staffing program"}
          icon={<BriefcaseBusiness size={17} />}
        />
        <Metric
          title="Positions requested"
          value={total}
          trend="Open requisitions"
          icon={<Users size={17} />}
        />
        <Metric
          title="Positions filled"
          value={filled}
          trend="Qualifying placements"
          icon={<Check size={17} />}
        />
        <Metric
          title="Fill rate"
          value={`${total ? Math.round((filled / total) * 100) : 0}%`}
          trend="Filled ÷ requested positions"
          icon={<ArrowRight size={17} />}
        />
      </div>
      <div className="section-label">
        <h2>Order progress tracker</h2>
        <Badge tone="green">{rows.length} active requisitions</Badge>
        <a
          className="section-link"
          href="#all-open-orders"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById("all-open-orders")?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          View all orders
        </a>
        <button
          className="section-toggle"
          aria-expanded={!collapsed}
          aria-controls="order-tracker"
          onClick={() => setCollapsed(!collapsed)}
        >
          {collapsed ? <ChevronDown size={15} /> : <ChevronUp size={15} />}
          {collapsed ? "Expand" : "Collapse"}
        </button>
      </div>
      {!collapsed && (
        <div className="order-cards" id="order-tracker">
          {rows.map((o) => (
            <article className="order-card" key={o.id}>
              <div className="order-card-heading">
                <span className="order-icon">
                  <BriefcaseBusiness size={20} />
                </span>
                <div>
                  <h3>
                    <Link to="/portal/orders/$id" params={{ id: jobNo(o.id) }} search={keep}>
                      {o.title}
                    </Link>
                  </h3>
                  <small>
                    {jobNo(o.id)} · {o.location} · {dateLabel(o.opened)}
                  </small>
                </div>
              </div>
              <div className="order-stats">
                <Badge>{o.positions} positions</Badge>
                <Badge tone="green">{o.filled} filled</Badge>
                <span>
                  {o.days} {o.days === 1 ? "day" : "days"} open
                </span>
              </div>
              <span className="pipeline-group">Current candidate status</span>
              <Nodes
                req={o.req}
                nodes={CURRENT_NODES}
                onPick={(node) => setOverview({ req: o.req, node })}
              />
              <div className="order-card-footer">
                <span>Fill rate: {o.fillRate}%</span>
                <Link
                  className="table-text-button"
                  to="/portal/orders/$id"
                  params={{ id: jobNo(o.id) }}
                  search={keep}
                >
                  Track order <ArrowRight size={13} />
                </Link>
              </div>
            </article>
          ))}
          {rows.length === 0 && <p className="empty-state">No open orders for this view.</p>}
        </div>
      )}
      <Section title="All open orders">
        <div className="table-scroll" id="all-open-orders">
          <table className="data-table" aria-label="Open orders">
            <thead>
              <tr>
                {ORDER_COLUMNS.map(([key, label]) => {
                  const dir = sortKey === key ? sortDir : "";
                  return (
                    <th
                      key={key}
                      aria-sort={
                        dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"
                      }
                    >
                      <button
                        className="sort-button"
                        onClick={() =>
                          navigate({
                            to: ".",
                            search: (prev) => ({
                              ...prev,
                              sort: `${key}:${dir === "asc" ? "desc" : "asc"}`,
                            }),
                          })
                        }
                      >
                        {label}
                        <span aria-hidden="true">
                          {dir === "asc" ? " ▲" : dir === "desc" ? " ▼" : ""}
                        </span>
                      </button>
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.id} onClick={() => open(jobNo(o.id))}>
                  <td>
                    <button className="table-text-button">
                      {o.title}
                      <small>
                        {jobNo(o.id)} · {o.location}
                      </small>
                    </button>
                  </td>
                  <td>{o.positions}</td>
                  <td>{o.filled}</td>
                  <td>{dateLabel(o.opened)}</td>
                  <td>{o.days}</td>
                  <td>
                    <Badge tone={o.status === "Filled" ? "neutral" : "green"}>{o.status}</Badge>
                  </td>
                  <td>{o.fillRate}%</td>
                  <td>
                    <Badge tone={o.filled ? "amber" : "neutral"}>{o.fillStatus}</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Modal
        title="Pipeline overview"
        open={Boolean(overview)}
        onClose={() => setOverview(null)}
        wide
      >
        {overview && (
          <div className="pipeline-overview">
            <p className="muted">
              {overview.req.title} · {jobNo(overview.req.id)} · {overview.req.location}
            </p>
            <div className="info-banner">
              Current candidate status is mutually exclusive. Order activity is cumulative.
            </div>
            <span className="pipeline-group">Current candidate status</span>
            <Nodes
              req={overview.req}
              nodes={CURRENT_NODES}
              active={overview.node}
              onPick={(node) => setOverview({ ...overview, node })}
            />
            <span className="pipeline-group">Order activity</span>
            <Nodes
              req={overview.req}
              nodes={ACTIVITY_NODES}
              active={overview.node}
              onPick={(node) => setOverview({ ...overview, node })}
            />
            {overview.node ? (
              <>
                <h3>{overview.node.label}</h3>
                {stageCandidates(overview.req, overview.node).map((c) => (
                  <div className="candidate-row" key={`${c.name}-${c.since}`}>
                    <span className="avatar">
                      {c.name
                        .split(" ")
                        .map((p) => p[0])
                        .join("")}
                    </span>
                    <div>
                      <strong>{c.name}</strong>
                      <small>
                        Since {dateLabel(c.since)} · {c.source}
                      </small>
                    </div>
                    <Badge tone="amber">{c.status}</Badge>
                  </div>
                ))}
                {stageCandidates(overview.req, overview.node).length === 0 && (
                  <p className="empty-state">No candidates at this stage.</p>
                )}
              </>
            ) : (
              <p className="muted">Choose a stage to see its candidates.</p>
            )}
          </div>
        )}
      </Modal>
      <Section
        title="Recent order submissions"
        subtitle="Orders you have sent to YES"
        action={<NewBadge />}
      >
        <div className="table-scroll">
          <table className="data-table" aria-label="Recent order submissions">
            <thead>
              <tr>
                <th>#</th>
                <th>Job title</th>
                <th>Branch</th>
                <th>Type</th>
                <th>Submitted</th>
                <th>Status</th>
                <th>
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {shownSubmissions.map((t) => (
                <tr
                  key={t.id}
                  id={`intake-${t.id}`}
                  className={search.intake === t.id ? "row-focus" : ""}
                >
                  <td>
                    <Link
                      className="table-text-button"
                      to="/portal/orders/$id"
                      params={{ id: t.id }}
                      search={keep}
                    >
                      {t.id}
                    </Link>
                  </td>
                  <td>{t.subject}</td>
                  <td>{client ? `${client.branch} branch` : "—"}</td>
                  <td>{t.request?.type || "—"}</td>
                  <td>{t.date}</td>
                  <td>
                    <Badge>{t.status}</Badge>
                  </td>
                  <td>
                    {canOrder && (
                      <div className="table-actions">
                        <Link
                          className="action"
                          to="/portal/orders/new"
                          search={{
                            duplicate: t.id,
                            ...(t.location ? { location: t.location } : {}),
                          }}
                        >
                          Duplicate order
                        </Link>
                        <Button
                          onClick={() => {
                            const tpl = asTemplate(t);
                            demo.setUi((u) => ({
                              ...u,
                              templates: [...u.templates.filter((x) => x.id !== tpl.id), tpl],
                            }));
                            toast.success(`Template "${tpl.name}" saved`);
                          }}
                        >
                          Save as template
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
              {submissions.length === 0 && (
                <tr>
                  <td colSpan={7} className="table-empty">
                    No orders submitted yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {demo.ui.templates.length > 0 && (
          <div className="template-list">
            <h3>Order templates</h3>
            {demo.ui.templates.map((tpl) => (
              <div className="case-block case-row" key={tpl.id}>
                <span>
                  <strong>{tpl.name}</strong> · {tpl.positions} positions
                  {tpl.shift ? ` · ${tpl.shift}` : ""}
                </span>
                {canOrder && (
                  <span className="table-actions">
                    <Link
                      className="action"
                      to="/portal/orders/new"
                      search={{
                        template: tpl.id,
                        ...(view.selected ? { location: view.selected } : {}),
                      }}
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
    </>
  );
}
