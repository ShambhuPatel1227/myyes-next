"use client";

import { useState, lazy, Suspense } from "react";
import { useQuery } from "@tanstack/react-query";
import { ClientOnly, Link, useNavigate, useSearch } from "@/lib/navigation";
import {
  Users,
  UserRoundPlus,
  UserRoundMinus,
  Repeat2,
  BriefcaseBusiness,
  CheckCheck,
  SlidersHorizontal,
  Download,
  ArrowRight,
  MapPin,
  ChevronDown,
  TriangleAlert,
  Plus,
  GripVertical,
  Check,
  Info,
  ArrowUpRight,
  CalendarDays,
  X,
} from "lucide-react";
import { NOW } from "@/api/mock";
import { summaryOptions } from "@/api/ratings";
import { requestListOptions } from "@/api/requests";
import { can, sessionUser, periodRange, trend } from "@/domain/myyes";
import {
  DEFAULT_LAYOUT,
  LAYOUT_TEXT,
  WIDGET_CATEGORIES,
  addWidget,
  availableWidgets,
  exportBlock,
  ordered,
  projectLayout,
  removeWidget,
  type LayoutItem,
} from "@/domain/dashboard-layout";
import { unratedReminder } from "@/domain/client-ratings";
import { NEAR_HOURS, nearLine, watchlist, within } from "@/domain/conversions";
import { jobNo } from "@/domain/job-orders";
import { PAGE_ACCESS_KEYS } from "@/domain/settings";
import { clientOrders } from "@/domain/portal-orders";
import { activeOrders, clientOrderList, shortfall, startingShort } from "@/domain/tracker";
import { TYPE_LABEL } from "@/domain/request-contract";
import { ActiveOrders } from "./order-tracker";
import { useWidgetViews } from "./dashboard-widgets";
import { exportPDF } from "@/domain/exports";
import { useDemo } from "./context";
import { useRequisitions, useWorkspace } from "./use-data";
import { useLocationView, useSiteScope } from "./use-location";
import { useProgram } from "./charts";
import { ForecastSection } from "./extras";
import { Badge, Button, Banner, Empty, PeriodControl, PeriodLine, Modal } from "./primitives";
import { useOrderSites } from "./use-orders";
import { useRequestUser } from "./use-requests";
import { toast } from "sonner";
const CustomGrid = lazy(() => import("./custom-grid"));
function UnratedPill({ unrated, tone }: { unrated: number; tone: "amber" | "green" }) {
  const { location } = useSearch();
  return (
    <Link
      to="/portal/ratings"
      search={{ location, status: "unrated" }}
      className={`attention-pill ${tone}`}
    >
      {unrated} {unrated === 1 ? "associate" : "associates"} unrated
      <ArrowUpRight size={12} />
    </Link>
  );
}
/** The real number for the chosen location. Nothing is shown until it is known. */
function UnratedReminder({ email }: { email: string }) {
  const { location } = useSearch();
  const { query, selected } = useOrderSites();
  const summary = useQuery({
    ...summaryOptions(email, selected?.id),
    enabled: !location || query.isSuccess,
  });
  const reminder = summary.data && unratedReminder(summary.data);
  return reminder ? <UnratedPill {...reminder} /> : null;
}

export function Dashboard() {
  const data = useWorkspace();
  const reqs = useRequisitions();
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const search = useSearch();
  const navigate = useNavigate();
  const locationView = useLocationView();
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const saved = projectLayout(demo.ui.dashboardLayouts[user.email]).layout;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<LayoutItem[]>(saved);
  const [library, setLibrary] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState("");
  const sees = (page: string) =>
    (user.platformRole || !client || client.features.includes(page)) &&
    can(user, page, { preview: demo.preview });
  const available = availableWidgets(PAGE_ACCESS_KEYS.filter(sees), {
    singleLocation: Boolean(locationView.selected),
  });
  const allowed = new Set(available.map((w) => w.id));
  const filtered = data.associates.filter(
    (a) =>
      a.status === "Active" &&
      (demo.company !== "Bluebird Home Goods" || Number(a.id.slice(2)) < 104269) &&
      (!locationView.names || locationView.names.includes(a.location)),
  );
  const range = periodRange(search.period, search.start, search.end);
  const starts = filtered.filter(
    (a) => new Date(a.start) >= range.start && new Date(a.start) <= range.end,
  ).length;
  // Same rows as the Orders page's "Total open orders".
  const openOrders = clientOrders(reqs, demo.company, locationView.names, NOW);
  const program = useProgram();
  const partner =
    demo.db.staff.find(
      (s) =>
        s.email === demo.db.assignments.find((a) => a.client === client?.id && a.primary)?.staff,
    )?.name ?? null;
  const stats = [
    {
      title: "Active associates",
      value: filtered.length,
      trend: program.period.headcount,
      icon: <Users size={16} />,
    },
    {
      title: "Associate starts",
      value: starts,
      trend: trend(starts, program.period.priorStarts),
      icon: <UserRoundPlus size={16} />,
    },
    {
      title: "Associate endings",
      value: program.period.endings,
      trend: program.period.endingsNote,
      icon: <UserRoundMinus size={16} />,
    },
    {
      title: "Turnover",
      value: program.period.turnover,
      trend: program.period.turnoverNote,
      icon: <Repeat2 size={16} />,
    },
    {
      title: "Open orders",
      value: openOrders.length,
      trend: `${openOrders.filter((o) => o.days <= 7).length} opened in the last 7 days`,
      icon: <BriefcaseBusiness size={16} />,
    },
    {
      title: "Fills this period",
      value: program.period.fills,
      trend: program.period.fillsNote,
      icon: <CheckCheck size={16} />,
    },
  ];
  const views = useWidgetViews({
    active: filtered,
    starts,
    endings: program.period.endings,
    turnover: program.period.turnover,
    fills: program.period.fills,
  });
  const exportBlocked = exportBlock({
    preview: demo.preview,
    allowed: can(user, "dashboard-export", { preview: demo.preview }),
  });
  const { email, access } = useRequestUser();
  const live = { enabled: access.view, refetchInterval: 60_000 };
  const toAnswer = useQuery({ ...requestListOptions(email, { view: "needs_reply" }), ...live });
  const latest = useQuery({ ...requestListOptions(email, {}), ...live });
  const waiting = toAnswer.data?.total ?? 0;
  const requestList = ((waiting ? toAnswer : latest).data?.items ?? []).slice(0, 4);
  const seesOrders = sees("orders");
  const followed = seesOrders
    ? clientOrderList(demo.tickets, reqs, demo.company, locationView.names)
    : [];
  const short = startingShort(followed, NOW).slice(0, 3);
  const near = sees("conversions")
    ? within(watchlist(filtered, demo.tickets, NOW), NEAR_HOURS).length
    : 0;
  const elsewhere =
    locationView.mode === "one" && seesOrders
      ? demo.db.reqs.find(
          (r) =>
            r.client === demo.company && !locationView.allowed.some((l) => l.name === r.location),
        )
      : undefined;
  const oldOrders = openOrders.filter((o) => o.status === "Open" && o.days >= 30).length;
  const sites = locationView.allowed;
  const startEditing = () => {
    setDraft(saved);
    setStatus("");
    setEditing(true);
  };
  const stopEditing = () => {
    setEditing(false);
    setLibrary(false);
  };
  const save = () => {
    demo.setUi((u) => ({
      ...u,
      dashboardLayouts: { ...u.dashboardLayouts, [user.email]: JSON.stringify(draft) },
    }));
    demo.log("client", "dashboard.layout.save", user.email, { widgets: String(draft.length) });
    stopEditing();
    setStatus(LAYOUT_TEXT.saved);
  };
  const reset = () => {
    demo.setUi((u) => {
      const { [user.email]: _dropped, ...rest } = u.dashboardLayouts;
      return { ...u, dashboardLayouts: rest };
    });
    demo.log("client", "dashboard.layout.reset", user.email);
    setDraft(DEFAULT_LAYOUT);
    setConfirmReset(false);
    stopEditing();
    setStatus(LAYOUT_TEXT.reset);
  };
  const shown = ordered(saved).filter((l) => allowed.has(l.id) && views[l.id]);
  return (
    <>
      <Banner
        title="Dashboard"
        subtitle={`${demo.company} staffing overview`}
        meta={
          <>
            <span>
              <CalendarDays size={14} />
              <PeriodLine />
            </span>
            <span className="last-updated">
              <i />
              Updated today, 8:42 AM MT
            </span>
          </>
        }
        actions={
          <>
            <PeriodControl />
            <Button
              id="dashboard-export"
              disabled={Boolean(exportBlocked)}
              title={exportBlocked ?? undefined}
              onClick={() => exportPDF(demo.company, stats)}
            >
              <Download size={15} />
              Export PDF
            </Button>
            {!demo.preview && !editing && (
              <Button onClick={startEditing}>
                <SlidersHorizontal size={15} />
                Customize
              </Button>
            )}
          </>
        }
        stats={stats.map((s) => ({ label: s.title, value: s.value, note: s.trend }))}
      />
      <div className="snapshot-note">
        <Info size={12} />
        <span>
          {search.location ? `${search.location} only. ` : "Company-wide. "}Current snapshots as of
          Dec 10, 2026. Turnover excludes conversions and uses average daily active associates.
          {exportBlocked && <b className="export-note"> {exportBlocked}</b>}
        </span>
      </div>
      {access.view && requestList.length > 0 && (
        <div className="reply-strip">
          <div className="reply-intro">
            <span className="reply-icon">
              <MessagesIcon />
            </span>
            <div>
              <strong>
                {waiting ? (
                  <>
                    Needs your reply <b>{waiting}</b>
                  </>
                ) : (
                  "Recent requests"
                )}
              </strong>
              <p>{waiting ? "Keep your requests moving." : "Your latest requests."}</p>
            </div>
          </div>
          <div className="reply-tickets">
            {requestList.map((r) => (
              <Link
                key={r.key}
                to="/portal/requests"
                search={{ ticket: r.key, ...(waiting ? { tab: "conversation" } : {}) }}
              >
                <span>
                  <small>
                    {r.key} · {TYPE_LABEL[r.type]}
                  </small>
                  <strong>{r.subject}</strong>
                </span>
                <ArrowUpRight size={16} />
              </Link>
            ))}
          </div>
          <Link to="/portal/requests" className="text-link">
            View all requests <ArrowRight size={15} />
          </Link>
        </div>
      )}
      {sites.length > 1 && (
        <>
          <div className="section-label">
            <h2>Staffing by location</h2>
            <span>Current assignment snapshot</span>
          </div>
          <div className="location-cards">
            {sites.map((site) => {
              const count = data.associates.filter(
                (a) => a.status === "Active" && a.location === site.name,
              ).length;
              return (
                <button
                  key={site.id}
                  className={`location-card ${search.location === site.name ? "selected" : ""}`}
                  onClick={() =>
                    navigate({ to: ".", search: (prev) => ({ ...prev, location: site.name }) })
                  }
                >
                  <span className="site-icon">
                    <BuildingIcon />
                  </span>
                  <div className="site-label">
                    <strong>{site.name}</strong>
                    <span>
                      {site.code} · {site.city}
                    </span>
                  </div>
                  <div className="site-count">
                    <strong>{count}</strong>
                    <span>associates</span>
                  </div>
                  <div className="site-assignment">
                    <strong>{openOrders.filter((o) => o.location === site.name).length}</strong>
                    <span>open orders</span>
                  </div>
                  <ArrowUpRight size={17} />
                </button>
              );
            })}
          </div>
        </>
      )}
      <div className="attention-row">
        <strong>
          <TriangleAlert size={14} />
          Needs attention
        </strong>
        {short.map((o) => (
          <Link
            key={o.key}
            to="/portal/orders/$id"
            params={{ id: o.key }}
            className="attention-pill amber"
          >
            {shortfall(o, NOW)}
            <ArrowUpRight size={12} />
          </Link>
        ))}
        {near > 0 && (
          <Link to="/portal/conversions" className="attention-pill amber">
            {nearLine(near)}
            <ArrowUpRight size={12} />
          </Link>
        )}
        {sees("terms") && (
          <Link to="/portal/terms" className="attention-pill rose">
            {program.period.endings} recent {program.period.endings === 1 ? "ending" : "endings"}
            <ArrowUpRight size={12} />
          </Link>
        )}
        {seesOrders && oldOrders > 0 && (
          <Link to="/portal/orders" search={{ sort: "days:desc" }} className="attention-pill amber">
            {oldOrders} {oldOrders === 1 ? "order" : "orders"} open 30+ days
            <ArrowUpRight size={12} />
          </Link>
        )}
        {sees("invoices") && (
          <Link to="/portal/invoices" className="attention-pill rose">
            6 overdue invoices
            <ArrowUpRight size={12} />
          </Link>
        )}
        {sees("ratings") &&
          (demo.preview || demo.operational ? (
            <UnratedPill unrated={program.unrated} tone="amber" />
          ) : (
            <UnratedReminder email={email} />
          ))}
      </div>
      {followed.length > 0 && (
        <ActiveOrders orders={activeOrders(followed)} location={locationView.selected} />
      )}
      {elsewhere && (
        <Link
          className="text-link demo-hint"
          to="/portal/orders/$id"
          params={{ id: jobNo(elsewhere.id) }}
        >
          Demo: try opening a {elsewhere.location.split(" – ")[0]} order
        </Link>
      )}
      <p className="layout-status" role="status" aria-live="polite">
        {status}
      </p>
      {editing && (
        <div className="customize-toolbar">
          <span>
            <GripVertical size={16} />
            {LAYOUT_TEXT.edit}
          </span>
          <Button onClick={() => setLibrary(!library)} expanded={library}>
            <Plus size={14} />
            Add widget
          </Button>
          <Button onClick={() => setConfirmReset(true)}>Reset</Button>
          <Button onClick={stopEditing}>Cancel</Button>
          <Button primary onClick={save}>
            <Check size={14} />
            Save layout
          </Button>
        </div>
      )}
      {editing ? (
        <div className={`customize-area ${library ? "with-library" : ""}`}>
          <ClientOnly fallback={<div className="loading-skeleton" />}>
            <Suspense fallback={<div className="loading-skeleton" />}>
              <CustomGrid
                layout={draft}
                views={views}
                onChange={setDraft}
                onRemove={(id) => setDraft((d) => removeWidget(d, id))}
              />
            </Suspense>
          </ClientOnly>
          {library && (
            <aside className="widget-library" aria-label="Widget library">
              <div className="widget-library-head">
                <strong>Add widget</strong>
                <button
                  type="button"
                  className="icon-button"
                  aria-label="Close widget library"
                  onClick={() => setLibrary(false)}
                >
                  <X size={16} />
                </button>
              </div>
              {WIDGET_CATEGORIES.map((cat) => {
                const items = available.filter((w) => w.category === cat);
                if (!items.length) return null;
                return (
                  <div key={cat} className="widget-library-group">
                    <h3>{cat}</h3>
                    {items.map((w) => {
                      const placed = draft.some((l) => l.id === w.id);
                      return (
                        <button
                          key={w.id}
                          type="button"
                          className="library-item"
                          data-widget-id={w.id}
                          onClick={() => {
                            const next = addWidget(draft, w.id);
                            if (!next) {
                              toast.info(LAYOUT_TEXT.already);
                              return;
                            }
                            setDraft(next);
                          }}
                        >
                          <span>
                            <strong>{w.title}</strong>
                            <small>
                              {w.w}×{w.h}
                            </small>
                          </span>
                          <Badge tone={placed ? "green" : "neutral"}>
                            {placed ? LAYOUT_TEXT.already : "Add"}
                          </Badge>
                        </button>
                      );
                    })}
                  </div>
                );
              })}
            </aside>
          )}
        </div>
      ) : (
        <div className="layout-grid">
          {shown.map((l) => (
            <div
              className={`widget widget-${l.id}`}
              key={l.id}
              style={{
                gridColumn: `${l.x + 1} / span ${l.w}`,
                gridRow: `${l.y + 1} / span ${l.h}`,
              }}
            >
              {views[l.id]}
            </div>
          ))}
          {shown.length === 0 && (
            <Empty text="No widgets on your dashboard. Choose Customize to add some." hint="" />
          )}
        </div>
      )}
      <div className="account-manager">
        <span className="avatar manager-avatar">
          {(partner ?? "YES")
            .split(" ")
            .map((x) => x[0])
            .join("")}
        </span>
        <div>
          <strong>{partner ? `Your YES partner, ${partner}` : "Your YES team"}</strong>
          <p>
            Have a staffing question? Your {partner ? "account manager" : "YES branch"} is here to
            help.
          </p>
        </div>
        {sees("questions") && (
          <Link to="/portal/questions" className="action">
            Ask a question
            <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      <p className="data-disclaimer">
        *These metrics depend on timely and accurate order entry. Fictional demo data; no live
        Avionté connection.
      </p>
      <Modal title="Reset layout" open={confirmReset} onClose={() => setConfirmReset(false)}>
        <p>{LAYOUT_TEXT.confirmReset}</p>
        <div className="form-actions">
          <Button onClick={() => setConfirmReset(false)}>Cancel</Button>
          <Button primary onClick={reset}>
            Reset
          </Button>
        </div>
      </Modal>
      {!editing && <ForecastSection />}
    </>
  );
}
function MessagesIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
    >
      <path d="M21 11a8 8 0 0 1-8 8H7l-4 3V7a5 5 0 0 1 5-5h8a5 5 0 0 1 5 5Z" />
      <path d="M7 8h10M7 12h6" />
    </svg>
  );
}
function BuildingIcon() {
  return (
    <svg
      width="19"
      height="19"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
    >
      <path d="M4 21V5l8-3 8 3v16M2 21h20M9 21v-5h6v5M8 7h2m4 0h2M8 11h2m4 0h2" />
    </svg>
  );
}
