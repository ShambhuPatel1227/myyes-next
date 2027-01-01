"use client";

import { useState, lazy, Suspense, type Dispatch, type SetStateAction } from "react";
import { useMutation, useQuery, useQueryClient, type UseQueryResult } from "@tanstack/react-query";
import { ClientOnly, Link, useNavigate, useSearch } from "@/lib/navigation";
import {
  SlidersHorizontal,
  Download,
  ArrowRight,
  TriangleAlert,
  Plus,
  GripVertical,
  Check,
  Info,
  ArrowUpRight,
  CalendarDays,
  X,
} from "lucide-react";
import {
  attentionOptions,
  dashboardKey,
  dashboardSummaryOptions,
  DASHBOARD_REFRESH_MS,
  fetchReport,
  layoutOptions,
  resetLayout,
  saveLayout,
  widgetsOptions,
} from "@/api/dashboard";
import { requestListOptions } from "@/api/requests";
import {
  alertView,
  changeNote,
  dashboardAccess,
  type DashboardAlert,
  type DashboardKpi,
  type DashboardSummary,
  type Freshness,
  type SavedLayout,
} from "@/domain/client-dashboard";
import {
  LAYOUT_TEXT,
  WIDGETS,
  WIDGET_CATEGORIES,
  addWidget,
  customRange,
  exportBlock,
  ordered,
  periodCode,
  removeWidget,
  type LayoutItem,
} from "@/domain/dashboard-layout";
import { dateLabel, sessionUser } from "@/domain/myyes";
import { businessToday } from "@/domain/order-form";
import { TYPE_LABEL } from "@/domain/request-contract";
import { savePdf } from "@/domain/dashboard-pdf";
import { toast } from "sonner";
import { AccessDenied } from "./access-denied";
import { useDemo } from "./context";
import { LocationCards } from "./dashboard-locations";
import { ActiveOrders } from "./dashboard-orders";
import { widgetViews } from "./dashboard-widgets";
import { ForecastSection } from "./extras";
import {
  Badge,
  Banner,
  Button,
  Empty,
  Modal,
  PageHeading,
  PeriodControl,
  type BannerStat,
} from "./primitives";
import { initials, Loaded, stamp, useOrderSites } from "./use-orders";
import { useRequestUser } from "./use-requests";

const CustomGrid = lazy(() => import("./custom-grid"));

/** `/portal/dashboard`: the client's numbers from the platform, within the person's role and sites. */
export function Dashboard() {
  const demo = useDemo();
  const { location } = useSearch();
  const { query, selected } = useOrderSites();
  if (demo.preview || demo.operational)
    return (
      <>
        <PageHeading title="Dashboard" subtitle={`${demo.company} staffing overview`} />
        <Empty
          text="The dashboard is only shown to the client's own users, not in a staff preview."
          hint=""
        />
      </>
    );
  // Numbers for every site must never stand under the name of a site this person cannot see.
  if (location && query.isSuccess && !selected) return <AccessDenied kind="location" />;
  return <ClientDashboard />;
}

function ClientDashboard() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const access = dashboardAccess(user, false);
  const search = useSearch();
  const navigate = useNavigate();
  const { query: siteQuery, sites, selected, keep } = useOrderSites();
  // Nothing is asked until the site in the address is one of this person's: without its number the
  // answer would cover every site.
  const ready = !search.location || selected !== null;
  const code = periodCode(search.period);
  const range = code === "custom" ? customRange(search.start, search.end) : null;
  const dated = code !== "custom" || range !== null;
  const period = { period: code, ...(range ?? {}) };
  const filter = { ...period, siteId: selected?.id };
  const enabled = ready && dated;
  const summary = useQuery({ ...dashboardSummaryOptions(user, filter), enabled });
  const data = summary.data;
  const layout = useQuery(layoutOptions(user));
  // Kept here only, so a refresh never replaces changes that are not saved yet.
  const [draft, setDraft] = useState<LayoutItem[] | null>(null);
  const exportBlocked = exportBlock({ preview: false, allowed: access.export });
  const download = useMutation({
    mutationFn: async () => savePdf(await fetchReport(filter)),
    onSuccess: () => toast.success("Dashboard exported"),
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <Banner
        title="Dashboard"
        subtitle={`${demo.company} staffing overview`}
        meta={
          data && (
            <>
              <span>
                <CalendarDays size={14} />
                {dateLabel(data.period.start)} – {dateLabel(data.period.end)}
                {data.period.partial && " (partial)"} · Mountain Time
              </span>
              <Updated freshness={data.freshness} />
            </>
          )
        }
        actions={
          <>
            <PeriodControl earliest={data?.availableFrom} latest={data?.today} />
            <Button
              id="dashboard-export"
              disabled={Boolean(exportBlocked) || !enabled}
              busy={download.isPending}
              title={exportBlocked ?? undefined}
              onClick={() => download.mutate()}
            >
              <Download size={15} />
              {download.isPending ? "Exporting…" : "Export PDF"}
            </Button>
            {!draft && (
              <Button disabled={!layout.data} onClick={() => setDraft(layout.data?.layout ?? [])}>
                <SlidersHorizontal size={15} />
                Customize
              </Button>
            )}
          </>
        }
        stats={bannerStats(data, access, { to: navigate, keep, period })}
      />
      <div className="snapshot-note">
        <Info size={12} />
        <span>
          {selected ? `${selected.name} only. ` : sites.length > 1 ? "All your locations. " : ""}
          Active associates and open orders are shown as of now. Turnover excludes conversions and
          uses average daily active associates.
          {data?.shifts && data.shifts.length > 0 && (
            <> By shift: {data.shifts.map((s) => `${s.shift} ${s.count}`).join(", ")}.</>
          )}
          {exportBlocked && <b className="export-note"> {exportBlocked}</b>}
        </span>
      </div>
      {!dated && <Empty text="Choose both dates to see the numbers between them." hint="" />}
      {siteQuery.error && <Loaded query={siteQuery}>{() => null}</Loaded>}
      {summary.error && <Loaded query={summary}>{() => null}</Loaded>}
      {data && <SyncWarning freshness={data.freshness} />}
      <ReplyStrip />
      {sites.length > 1 && (
        <LocationCards user={user} query={period} ready={dated} selected={selected?.name ?? null} />
      )}
      <Attention siteId={selected?.id} ready={ready} keep={keep} />
      {access.orders && (
        <ActiveOrders
          user={user}
          siteId={selected?.id}
          ready={ready}
          today={data?.today ?? businessToday()}
          keep={keep}
        />
      )}
      <Widgets
        filter={filter}
        enabled={enabled}
        layout={layout}
        draft={draft}
        setDraft={setDraft}
      />
      <div className="account-manager">
        <span className="avatar manager-avatar">{initials(data?.accountManager ?? "Y E S")}</span>
        <div>
          <strong>
            {data?.accountManager ? `Your YES partner, ${data.accountManager}` : "Your YES team"}
          </strong>
          <p>
            Have a staffing question? Your {data?.accountManager ? "account manager" : "YES branch"}{" "}
            is here to help.
          </p>
        </div>
        {access.questions && (
          <Link to="/portal/questions" className="action">
            Ask a question
            <ArrowUpRight size={15} />
          </Link>
        )}
      </div>
      <p className="data-disclaimer">*These metrics depend on timely and accurate order entry.</p>
    </>
  );
}

/** The last time each source arrived, never the time this page was drawn. */
function Updated({ freshness: { headcount, orders } }: { freshness: Freshness }) {
  const parts = [
    headcount && `Headcount ${headcount.lastUpdated ? stamp(headcount.lastUpdated) : "not yet"}`,
    orders && `Orders ${orders.lastUpdated ? stamp(orders.lastUpdated) : "not yet"}`,
  ].filter(Boolean);
  if (!parts.length) return null;
  return (
    <span className="last-updated">
      <i />
      Updated: {parts.join(" · ")} MT
    </span>
  );
}

function SyncWarning({ freshness }: { freshness: Freshness }) {
  const late = [
    freshness.headcount?.updateFailed && "headcount",
    freshness.orders?.updateFailed && "orders",
  ].filter(Boolean);
  if (!late.length) return null;
  return (
    <p className="tracker-notice roster-warning" role="status">
      <TriangleAlert size={16} aria-hidden="true" />
      The latest update of {late.join(" and ")} did not finish, so these are the last complete
      numbers.
    </p>
  );
}

function bannerStats(
  data: DashboardSummary | undefined,
  access: ReturnType<typeof dashboardAccess>,
  go: {
    to: ReturnType<typeof useNavigate>;
    keep: { location?: string };
    period: { period: string; start?: string; end?: string };
  },
): BannerStat[] {
  const open = (to: string, search: Record<string, string> = {}) => ({
    onClick: () => go.to({ to, search: { ...go.keep, ...search } }),
  });
  const failed = (part: string) => data?.unavailable.some((u) => u.part === part);
  // Without a number, the card is closed to this person, still loading or could not be loaded.
  const stat = (
    part: keyof DashboardSummary["kpis"],
    label: string,
    shown: (() => Pick<BannerStat, "value" | "note">) | undefined,
    link: Pick<BannerStat, "onClick">,
  ): BannerStat[] => {
    if (!data) return [{ label, value: "—" }];
    if (shown) return [{ label, ...shown(), ...link }];
    return failed(part) ? [{ label, value: "—", note: "Could not be loaded" }] : [];
  };
  const moved = (kpi: DashboardKpi | undefined, suffix = "") =>
    kpi &&
    (() => ({
      value: kpi.value === null ? "N/A" : `${kpi.value}${suffix}`,
      note: changeNote(kpi),
    }));
  const { headcount, starts, endings, turnover, openOrders, fills } = data?.kpis ?? {};
  const roster = access.headcount ? open("/portal/headcount") : {};
  const terms = open("/portal/terms", go.period);
  return [
    ...stat("headcount", "Active associates", moved(headcount), roster),
    ...stat("starts", "Associate starts", moved(starts), roster),
    ...stat("endings", "Associate endings", moved(endings), terms),
    ...stat("turnover", "Turnover", moved(turnover, "%"), terms),
    ...stat(
      "openOrders",
      "Open orders",
      openOrders &&
        (() => ({
          value: openOrders.value,
          note: [
            openOrders.fillRate !== null && `${Math.round(openOrders.fillRate)}% filled`,
            `${openOrders.openedLast7Days} opened in the last 7 days`,
          ]
            .filter(Boolean)
            .join(" · "),
        })),
      open("/portal/orders"),
    ),
    ...stat("fills", "Fills this period", moved(fills), open("/portal/ttf", go.period)),
  ];
}

function ReplyStrip() {
  const { email, access } = useRequestUser();
  const live = { enabled: access.view, refetchInterval: DASHBOARD_REFRESH_MS };
  const toAnswer = useQuery({ ...requestListOptions(email, { view: "needs_reply" }), ...live });
  const latest = useQuery({ ...requestListOptions(email, {}), ...live });
  const waiting = toAnswer.data?.total ?? 0;
  const list = ((waiting ? toAnswer : latest).data?.items ?? []).slice(0, 4);
  if (!access.view || list.length === 0) return null;
  return (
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
        {list.map((r) => (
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
  );
}

const PARTS: Record<string, string> = {
  shortages: "order shortages",
  approvals: "approvals",
  answers: "order questions",
  stale: "order ages",
  conversions: "conversions",
  endings: "recent endings",
  invoices: "invoices",
  ratings: "ratings",
};

function Attention({
  siteId,
  ready,
  keep,
}: {
  siteId: number | undefined;
  ready: boolean;
  keep: { location?: string };
}) {
  const user = sessionUser(useDemo().client);
  const query = useQuery({ ...attentionOptions(user, siteId), enabled: ready });
  const missing = (query.data?.unavailable ?? []).filter((u) => u.reason === "error");
  return (
    <div className="attention-row" aria-busy={query.isPending}>
      <strong>
        <TriangleAlert size={14} />
        Needs attention
      </strong>
      {query.data?.items.map((a) => (
        <AlertPill key={pillKey(a)} alert={a} keep={keep} />
      ))}
      {query.isPending && <span className="muted">Checking…</span>}
      {query.error && (
        <span className="form-error" role="alert">
          {query.error.message}{" "}
          <Button small onClick={() => void query.refetch()} disabled={query.isFetching}>
            Try again
          </Button>
        </span>
      )}
      {missing.length > 0 && (
        <span className="muted" role="status">
          Could not check: {missing.map((u) => PARTS[u.part] ?? u.part).join(", ")}.
        </span>
      )}
      {query.data && !query.error && query.data.items.length === 0 && missing.length === 0 && (
        <span className="muted">Nothing right now.</span>
      )}
    </div>
  );
}
const pillKey = (a: DashboardAlert) => (a.kind === "starting_short" ? a.key : a.kind);
function AlertPill({ alert, keep }: { alert: DashboardAlert; keep: { location?: string } }) {
  const { text, to, params, search } = alertView(alert);
  return (
    <Link
      to={to}
      {...(params ? { params } : {})}
      search={{ ...search, ...keep }}
      className={`attention-pill ${alert.tone}`}
    >
      {text}
      <ArrowUpRight size={12} />
    </Link>
  );
}

/** The person's own widgets, and the mode in which they arrange them. */
function Widgets({
  filter,
  enabled,
  layout,
  draft,
  setDraft,
}: {
  filter: { period: string; start?: string; end?: string; siteId: number | undefined };
  enabled: boolean;
  layout: UseQueryResult<SavedLayout, Error>;
  draft: LayoutItem[] | null;
  setDraft: Dispatch<SetStateAction<LayoutItem[] | null>>;
}) {
  const user = sessionUser(useDemo().client);
  const access = dashboardAccess(user, false);
  const { keep } = useOrderSites();
  const cache = useQueryClient();
  const [library, setLibrary] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [status, setStatus] = useState("");
  const editing = draft !== null;
  const available = WIDGETS.filter((w) => layout.data?.available.includes(w.id));
  const saved = layout.data?.layout ?? [];
  // While editing, every widget that can be added is asked for once instead of one by one.
  const ids = editing ? available.map((w) => w.id) : saved.map((l) => l.id);
  const widgets = useQuery({
    ...widgetsOptions(user, filter, [...ids, "forecast"]),
    enabled: enabled && layout.isSuccess,
  });
  const views = widgetViews(
    ids,
    widgets.data?.widgets,
    {
      keep,
      period: Object.fromEntries(
        Object.entries(filter).filter(([name, value]) => name !== "siteId" && value !== undefined),
      ) as Record<string, string>,
      headcount: access.headcount,
    },
    widgets.error?.message ?? (enabled ? null : "Choose both dates first."),
  );
  const stopEditing = () => {
    setDraft(null);
    setLibrary(false);
  };
  const done = (text: string) => (next: SavedLayout) => {
    cache.setQueryData(layoutOptions(user).queryKey, next);
    void cache.invalidateQueries({ queryKey: [...dashboardKey(user), "layout"] });
    setConfirmReset(false);
    stopEditing();
    setStatus(text);
  };
  const save = useMutation({
    mutationFn: saveLayout,
    onSuccess: done(LAYOUT_TEXT.saved),
    onError: (error) => setStatus(`${LAYOUT_TEXT.saveFailed} ${error.message}`),
  });
  const reset = useMutation({
    mutationFn: resetLayout,
    onSuccess: done(LAYOUT_TEXT.reset),
    onError: (error) => {
      setConfirmReset(false);
      setStatus(`${LAYOUT_TEXT.resetFailed} ${error.message}`);
    },
  });
  const shown = ordered(saved);
  const forecast = widgets.data?.widgets.forecast;
  return (
    <>
      <p className="layout-status" role="status" aria-live="polite">
        {status || (layout.data?.status === "invalid" ? LAYOUT_TEXT.invalid : "")}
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
          <Button onClick={() => setConfirmReset(true)} disabled={save.isPending}>
            Reset
          </Button>
          <Button onClick={stopEditing} disabled={save.isPending}>
            Cancel
          </Button>
          <Button
            primary
            onClick={() => {
              setStatus("");
              save.mutate(draft);
            }}
            busy={save.isPending}
          >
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
                onChange={(next) => setDraft((d) => d && next)}
                onRemove={(id) => setDraft((d) => d && removeWidget(d, id))}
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
        <Loaded query={layout}>
          {() => (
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
                <Empty
                  text={
                    available.length
                      ? "No widgets on your dashboard. Choose Customize to add some."
                      : "Your role has no dashboard widgets."
                  }
                  hint=""
                />
              )}
            </div>
          )}
        </Loaded>
      )}
      <Modal title="Reset layout" open={confirmReset} onClose={() => setConfirmReset(false)}>
        <p>{LAYOUT_TEXT.confirmReset}</p>
        <div className="form-actions">
          <Button onClick={() => setConfirmReset(false)}>Cancel</Button>
          <Button primary onClick={() => reset.mutate()} busy={reset.isPending}>
            Reset
          </Button>
        </div>
      </Modal>
      {!editing && forecast?.status === "ok" && <ForecastSection data={forecast.data} />}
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
