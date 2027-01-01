"use client";

import { useState, type ReactNode } from "react";
import { useNavigate, useSearch } from "@/lib/navigation";
import { Bookmark, Pause, Play, Plus, Send, Sparkles, Trash2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { npsSummaryOptions } from "@/api/nps";
import { npsText } from "@/domain/client-nps";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { NOW, type Ticket } from "@/api/mock";
import { programStats } from "@/api/program-stats";
import { asOrders, clientOrders } from "@/domain/portal-orders";
import type { Client } from "@/api/admin-mock";
import { reachedYes } from "@/domain/approvals";
import { forClient } from "@/domain/job-orders";
import { dayLabel, sessionUser, can, turnover } from "@/domain/myyes";
import { firstResponse, healthScore, isClosed, workflowOf } from "@/domain/admin";
import {
  adminSuggestions,
  forecast,
  isNew,
  localEngine,
  portalSuggestions,
  slaBy,
  type AssistantAnswer,
  type AssistantContext,
  type AssistantEngine,
  type AssistantPage,
} from "@/domain/features";
import type { WidgetData } from "@/domain/client-dashboard";
import { useLocationView, useSiteScope } from "./use-location";
import { useDemo } from "./context";
import { useOrders } from "./orders-shared";
import { useRequisitions, useWorkspace } from "./use-data";
import { Badge, Button, Eyebrow, Modal, Section } from "./primitives";
import { SimpleBar, axisTick, chartMotion, gridProps, useProgram, tooltipProps } from "./charts";
import { DataTable, Drawer, Kpis, scopeClients, when } from "./admin-ui";

/** Features beyond the original product show this for their first 30 days. */
export const NEW_SINCE = "2026-12-10";
export function NewBadge() {
  return isNew(NEW_SINCE, NOW) ? <Badge tone="green">New</Badge> : null;
}

const assistantRoutes = {
  terms: "/portal/terms",
  orders: "/portal/orders",
  invoices: "/portal/invoices",
  headcount: "/portal/headcount",
  requests: "/portal/requests",
  tickets: "/admin/orders",
  clients: "/admin/clients",
  users: "/admin/users",
} as const satisfies Record<AssistantPage, string>;

export function Assistant({
  admin,
  open,
  onClose,
  engine = localEngine,
}: {
  admin: boolean;
  open: boolean;
  onClose: () => void;
  engine?: AssistantEngine;
}) {
  const demo = useDemo();
  const navigate = useNavigate();
  const data = useWorkspace();
  const siteScope = useSiteScope();
  const { work } = useOrders();
  const [log, setLog] = useState<{ q: string; a: AssistantAnswer }[]>([]);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const scope = admin ? scopeClients(demo.db, demo.staff) : [];
  const names = admin ? scope.map((c) => c.name) : [demo.company];
  const clientReqs = useRequisitions();
  const reqs = admin ? demo.db.reqs : clientReqs;
  const user = sessionUser(admin ? demo.staff : demo.client);
  const sees = (key: string) => can(user, key, { preview: demo.preview });
  const ctx: AssistantContext = {
    area: admin ? "admin" : "portal",
    associates:
      admin && sees("clients")
        ? forClient(demo.db.associates, demo.company)
        : sees("headcount")
          ? data.associates
          : [],
    orders: sees("orders") ? asOrders(names.flatMap((n) => clientOrders(reqs, n, null, NOW))) : [],
    invoices: sees("invoices") ? data.invoices : [],
    tickets: admin
      ? work.flatMap((o) => (o.ticket ? [o.ticket] : []))
      : demo.tickets.filter(
          (t) =>
            names.includes(t.client ?? demo.company) &&
            sees("requests") &&
            (can(user, "manage") || t.author === user.name) &&
            (!siteScope || !t.location || siteScope.includes(t.location)),
        ),
    endings: programStats(demo.company).endings.map((e) => ({
      name: e.name,
      value: e.voluntary + e.involuntary + e.complete + e.converted,
    })),
    clients: scope,
    pendingUsers: demo.db.users
      .filter((u) => u.status === "Pending" && scope.some((c) => c.id === u.client))
      .map((u) => ({
        name: `${u.first} ${u.last}`,
        client: scope.find((c) => c.id === u.client)?.name ?? u.client,
      })),
    now: NOW,
  };
  const ask = async (question: string) => {
    const text = question.trim();
    if (!text || busy) return;
    setBusy(true);
    setQ("");
    try {
      const a = await engine.ask(text, ctx);
      setLog((l) => [...l, { q: text, a }]);
    } catch {
      setLog((l) => [
        ...l,
        { q: text, a: { text: "That question could not be answered. Try again." } },
      ]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Drawer
      open={open}
      onClose={onClose}
      title="Ask myYES"
      subtitle={
        admin ? "Questions about your clients and tickets" : "Questions about your staffing program"
      }
    >
      <p className="muted">
        Answers come from the data in this workspace. Times are Mountain Time.
      </p>
      <div className="chip-row assistant-suggestions">
        {(admin ? adminSuggestions : portalSuggestions).map((s) => (
          <button key={s} className="chip" onClick={() => void ask(s)}>
            {s}
          </button>
        ))}
      </div>
      <div className="assistant-log" aria-live="polite">
        {log.map((m, i) => (
          <div key={i} className="assistant-turn">
            <p className="assistant-question">{m.q}</p>
            <div className="case-block">
              <p>{m.a.text}</p>
              {m.a.rows && m.a.columns && m.a.rows.length > 0 && (
                <DataTable
                  label={`Answer ${i + 1} details`}
                  head={m.a.columns}
                  rows={m.a.rows.map((r, j) => ({ key: String(j), cells: r }))}
                />
              )}
              {m.a.chart && m.a.chart.length > 0 && <SimpleBar data={m.a.chart} />}
              {m.a.link && (
                <button
                  className="text-link"
                  onClick={() => {
                    const page = m.a.link?.page;
                    if (!page) return;
                    onClose();
                    navigate({ to: assistantRoutes[page] });
                  }}
                >
                  {m.a.link.label} →
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
      <form
        className="assistant-form"
        onSubmit={(e) => {
          e.preventDefault();
          void ask(q);
        }}
      >
        <input
          aria-label="Ask a question"
          placeholder={
            admin ? "Which tickets are overdue?" : "How many associates ended in November?"
          }
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <Button primary type="submit" disabled={!q.trim() || busy}>
          <Send size={14} />
          Ask
        </Button>
      </form>
    </Drawer>
  );
}
export function AssistantButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="action ask-button" onClick={onClick}>
      <Sparkles size={14} />
      Ask myYES
      <NewBadge />
    </button>
  );
}

/** Save and reapply the current filters, sort and period for one page. */
export function SavedViews({
  page,
  presets = [],
}: {
  page: string;
  presets?: { name: string; search: Record<string, unknown> }[];
}) {
  const demo = useDemo();
  const search = useSearch() as Record<string, unknown>;
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const views = demo.ui.views[page] ?? [];
  const setViews = (next: typeof views) =>
    demo.setUi((u) => ({ ...u, views: { ...u.views, [page]: next } }));
  return (
    <>
      <div className="saved-views">
        <select
          aria-label="Saved views"
          value=""
          onChange={(e) => {
            const view = [...views, ...presets].find((v) => v.name === e.target.value);
            if (!view) return;
            navigate({ to: ".", search: () => view.search as never });
            toast.success(`View "${view.name}" applied`);
          }}
        >
          <option value="">
            {views.length + presets.length
              ? `Saved views (${views.length + presets.length})`
              : "No saved views"}
          </option>
          {presets.length > 0 && (
            <optgroup label="Built in">
              {presets.map((v) => (
                <option key={v.name}>{v.name}</option>
              ))}
            </optgroup>
          )}
          {views.map((v) => (
            <option key={v.name}>{v.name}</option>
          ))}
        </select>
        <Button onClick={() => setOpen(true)}>
          <Bookmark size={14} />
          Save view
        </Button>
      </div>
      <Modal title="Save this view" open={open} onClose={() => setOpen(false)}>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const clean = name.trim();
            const {
              ticket: _t,
              order: _o,
              user: _u,
              associate: _a,
              requisition: _r,
              invoice: _i,
              ...rest
            } = search;
            setViews([...views.filter((v) => v.name !== clean), { name: clean, search: rest }]);
            toast.success(`View "${clean}" saved`);
            setName("");
            setOpen(false);
          }}
        >
          <p>
            Saves the current filters, sorting and period under a name. <NewBadge />
          </p>
          <label>
            View name
            <input required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {views.length > 0 && (
            <div>
              {views.map((v) => (
                <div className="case-block case-row" key={v.name}>
                  <span>{v.name}</span>
                  <Button onClick={() => setViews(views.filter((x) => x.name !== v.name))}>
                    Delete
                  </Button>
                </div>
              ))}
            </div>
          )}
          <div className="form-actions">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button primary type="submit">
              Save view
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

const tourSteps = {
  portal: [
    [
      "Welcome to myYES",
      "Your staffing program in one place: associates, orders, invoices and conversations with YES.",
    ],
    ["Find anything", "Press Ctrl+K to jump to a page, associate, order, invoice or request."],
    [
      "Ask myYES",
      "Ask a plain question such as “Which orders are open 30+ days?” and get the answer with its data.",
    ],
    [
      "Save your views",
      "On Headcount, Terminations, Orders and Invoices, save a set of filters and reopen it later.",
    ],
  ],
  admin: [
    [
      "Welcome to myYES Admin",
      "Manage client portals, users and requests for the clients in your scope.",
    ],
    [
      "Move quickly",
      "Press Ctrl+K or / to search, 1 to 6 to open the first six tabs, and O to open the Order workspace.",
    ],
    [
      "Work requests",
      "The Order workspace holds every client request. Filter to what is yours, unassigned or overdue, and claim it.",
    ],
    ["Ask myYES", "Ask about overdue requests, client health or pending invites from the top bar."],
  ],
} as const;
export function Tour({
  admin,
  open,
  onClose,
}: {
  admin: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const steps = tourSteps[admin ? "admin" : "portal"];
  const current = steps[step] ?? steps[0];
  const close = () => {
    setStep(0);
    onClose();
  };
  return (
    <Modal title={current[0]} open={open} onClose={close}>
      <p className="tour-text">{current[1]}</p>
      <div className="tour-footer">
        <span className="tour-count">
          <span className="sr-only">
            Step {step + 1} of {steps.length}
          </span>
          <b aria-hidden="true">{String(step + 1).padStart(2, "0")}</b>
          <span aria-hidden="true"> / {String(steps.length).padStart(2, "0")}</span>
          <i className="tour-progress" aria-hidden="true">
            <b style={{ width: `${((step + 1) / steps.length) * 100}%` }} />
          </i>
        </span>
        <div className="form-actions">
          <Button onClick={close}>Skip tour</Button>
          {step > 0 && <Button onClick={() => setStep(step - 1)}>Back</Button>}
          <Button primary onClick={() => (step === steps.length - 1 ? close() : setStep(step + 1))}>
            {step === steps.length - 1 ? "Done" : "Next"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export function Subscriptions() {
  const demo = useDemo();
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const user = demo.client;
  const clientId = demo.db.clients.find((c) => c.name === demo.company)?.id;
  const people = demo.db.users.filter((u) => u.client === clientId && u.status === "Active");
  const manage = Boolean(user && can(user, "create-report", { preview: demo.preview }));
  const setSubs = (fn: (s: typeof demo.ui.subs) => typeof demo.ui.subs) =>
    demo.setUi((u) => ({ ...u, subs: fn(u.subs) }));
  return (
    <>
      <Section
        title="Scheduled report subscriptions"
        subtitle="Reports sent to portal users on a schedule"
        action={
          manage ? (
            <Button onClick={() => setOpen(true)}>
              <Plus size={15} />
              New subscription
            </Button>
          ) : (
            <NewBadge />
          )
        }
      >
        <DataTable
          label="Report subscriptions"
          empty="No report subscriptions yet."
          head={["Report", "Cadence", "Scope", "Recipients", "Status", ""]}
          rows={demo.ui.subs.map((s) => ({
            key: s.id,
            cells: [
              <strong>{s.report}</strong>,
              s.cadence,
              s.scope,
              s.recipients.join(", "),
              <Badge tone={s.paused ? "amber" : "green"}>{s.paused ? "Paused" : "Active"}</Badge>,
              manage && (
                <div className="table-actions">
                  <Button
                    onClick={() => {
                      setSubs((l) =>
                        l.map((x) => (x.id === s.id ? { ...x, paused: !x.paused } : x)),
                      );
                      toast.success(s.paused ? "Subscription resumed" : "Subscription paused");
                    }}
                  >
                    {s.paused ? <Play size={14} /> : <Pause size={14} />}
                    {s.paused ? "Resume" : "Pause"}
                  </Button>
                  <Button
                    onClick={() => {
                      setSubs((l) => l.filter((x) => x.id !== s.id));
                      demo.log("client", "subscription.delete", s.report);
                      toast.success("Subscription deleted");
                    }}
                  >
                    <Trash2 size={14} />
                    Delete
                  </Button>
                </div>
              ),
            ],
          }))}
        />
      </Section>
      <Modal title="New report subscription" open={open} onClose={() => setOpen(false)}>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            if (!picked.length) return void toast.error("Choose at least one recipient.");
            const data = new FormData(e.currentTarget);
            const report = String(data.get("report"));
            setSubs((l) => [
              ...l,
              {
                id: `SUB-${l.length + 2}`,
                report,
                cadence: String(data.get("cadence")),
                scope: String(data.get("scope")),
                recipients: picked,
                paused: false,
              },
            ]);
            demo.log("client", "subscription.create", report, { recipients: picked.length });
            toast.success("Subscription saved");
            setPicked([]);
            setOpen(false);
          }}
        >
          <label>
            Report type
            <select name="report">
              {[
                "Monthly Business Review",
                "Quarterly Business Review",
                "Headcount Summary",
                "Invoice Aging",
              ].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Cadence
            <select name="cadence">
              {["Weekly", "Monthly", "Quarterly"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <label>
            Scope
            <select name="scope">
              {["Company-wide", "Salt Lake City DC", "Ogden Plant"].map((r) => (
                <option key={r}>{r}</option>
              ))}
            </select>
          </label>
          <fieldset className="check-grid one">
            <legend>Recipients (portal users only)</legend>
            {people.map((p) => (
              <label key={p.id}>
                <input
                  type="checkbox"
                  checked={picked.includes(p.email)}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked ? [...picked, p.email] : picked.filter((x) => x !== p.email),
                    )
                  }
                />
                {p.first} {p.last} · {p.email}
              </label>
            ))}
          </fieldset>
          <div className="form-actions">
            <Button onClick={() => setOpen(false)}>Cancel</Button>
            <Button primary type="submit">
              Save subscription
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

function MiniLine({ data, label }: { data: { name: string; value: number }[]; label: string }) {
  return (
    <div className="mini-chart">
      <h3>{label}</h3>
      <div style={{ height: 130 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 6, right: 8, left: -26, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="name" tick={axisTick} interval={8} tickLine={false} axisLine={false} />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              domain={["dataMin - 5", "dataMax + 5"]}
            />
            <Tooltip {...tooltipProps} />
            <Line
              dataKey="value"
              name="Headcount"
              stroke="var(--chart-green)"
              strokeWidth={2}
              dot={false}
              {...chartMotion()}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="chart-data">
        <summary>View chart data</summary>
        <table>
          <thead>
            <tr>
              <th>Week</th>
              <th>Headcount</th>
            </tr>
          </thead>
          <tbody>
            {data.map((d) => (
              <tr key={d.name}>
                <td>{d.name}</td>
                <td>{d.value}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
export function LocationComparison() {
  const demo = useDemo();
  const data = useWorkspace();
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const sites = useLocationView().allowed;
  const openOrders = asOrders(clientOrders(useRequisitions(), demo.company, null, NOW));
  const active = data.associates.filter((a) => a.status === "Active");
  const program = useProgram();
  const user = sessionUser(demo.client);
  const surveys = useQuery({
    ...npsSummaryOptions(user, {}),
    enabled: !demo.preview && !demo.operational && can(user, "nps"),
  });
  const cols = sites.map((s, index) => {
    const here = active.filter((a) => a.location === s.name);
    const share = active.length ? here.length / active.length : 0;
    const endings = data.associates.filter(
      (a) => a.status === "Termed" && a.location === s.name,
    ).length;
    const orders = openOrders.filter((o) => o.location === s.name);
    const filled = orders.reduce((a, o) => a + o.filled, 0);
    const requested = filled + orders.reduce((a, o) => a + o.open, 0);
    const t = turnover(endings, 0, here.length);
    return {
      name: s.name,
      headcount: here.length,
      starts: here.filter((a) => a.start.startsWith("2026-12")).length,
      endings,
      turnover: t === null ? "N/A" : `${t}%`,
      orders: orders.length,
      fill: requested ? `${Math.round((filled / requested) * 100)}%` : "N/A",
      nps: npsText(surveys.data?.locations.find((l) => l.name === s.name)?.nps ?? null),
      trend: program.headcount.map((d) => ({ name: d.name, value: Math.round(d.value * share) })),
    };
  });
  const rows: [string, (c: (typeof cols)[number]) => ReactNode][] = [
    ["Headcount", (c) => c.headcount],
    ["Starts (month to date)", (c) => c.starts],
    ["Endings (year to date)", (c) => c.endings],
    ["Turnover", (c) => c.turnover],
    ["Open orders", (c) => c.orders],
    ["Fill rate", (c) => c.fill],
    ["NPS", (c) => c.nps],
  ];
  return (
    <>
      <div className="page-heading" data-enter>
        <div>
          <Eyebrow />
          <h1>
            Location Comparison <NewBadge />
          </h1>
          <p>Your sites side by side. Reporting times are America/Denver.</p>
        </div>
      </div>
      {!client?.flags.multiLocation || cols.length < 2 ? (
        <Section title="One location">
          <p className="panel-note">
            Location comparison is available for clients with more than one active site.
          </p>
        </Section>
      ) : (
        <>
          <Section
            title="Key numbers by site"
            subtitle="Turnover is endings divided by current headcount; conversions are not counted"
          >
            <DataTable
              label="Location comparison"
              head={["Measure", ...cols.map((c) => c.name)]}
              rows={rows.map(([label, pick]) => ({
                key: label,
                cells: [<strong>{label}</strong>, ...cols.map(pick)],
              }))}
            />
          </Section>
          <Section title="Headcount trend by site" subtitle="Last 26 weeks, same scale per chart">
            <div className="mini-multiples">
              {cols.map((c) => (
                <MiniLine key={c.name} label={c.name} data={c.trend} />
              ))}
            </div>
          </Section>
        </>
      )}
    </>
  );
}

export function ForecastSection({ data }: { data: WidgetData<"forecast"> }) {
  const { current, openPositions, weeklyFills, weeklyEndings } = data;
  const weeks = forecast({
    current,
    openPositions,
    weeklyFills,
    weeklyEndingRate: current ? weeklyEndings / current : 0,
  });
  const past = [
    ...data.past.map((w) => ({ name: dayLabel(w.day), actual: w.count })),
    { name: "Today", actual: current },
  ];
  const rows = [
    ...past.map((p, i) => ({
      ...p,
      projection: i === past.length - 1 ? p.actual : (null as number | null),
    })),
    ...weeks.map((w) => ({
      name: `+${w.week} wk`,
      actual: null as number | null,
      projection: w.value,
    })),
  ];
  return (
    <Section title="Headcount forecast" subtitle="Projection · next 6 weeks" action={<NewBadge />}>
      <div className="chart-wrap" style={{ height: 210 }}>
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={rows} margin={{ top: 10, right: 16, left: -18, bottom: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="name" tick={axisTick} tickLine={false} axisLine={false} />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              domain={[(least: number) => Math.max(0, least - 6), "dataMax + 6"]}
              allowDecimals={false}
            />
            <Tooltip {...tooltipProps} />
            <Line
              name="Actual"
              dataKey="actual"
              stroke="var(--chart-green)"
              strokeWidth={2}
              dot={false}
              {...chartMotion()}
            />
            <Line
              name="Projection"
              dataKey="projection"
              stroke="var(--chart-sage)"
              strokeWidth={2}
              strokeDasharray="5 4"
              dot={false}
              {...chartMotion()}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-legend line-legend">
        <span>
          <i style={{ background: "var(--chart-green)" }} />
          Actual
        </span>
        <span>
          <i style={{ background: "var(--chart-sage)" }} />
          Projection (dashed)
        </span>
      </div>
      <p className="panel-note">
        Projection, not a commitment: assumes {weeklyFills} {weeklyFills === 1 ? "fill" : "fills"} a
        week, the average of the last 12 weeks, against {openPositions} open{" "}
        {openPositions === 1 ? "position" : "positions"}, and about {weeklyEndings} endings a week,
        the average of the last 13 weeks without conversions.
      </p>
      <details className="chart-data">
        <summary>View chart data</summary>
        <table>
          <thead>
            <tr>
              <th>Week</th>
              <th>Actual</th>
              <th>Projection</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.actual ?? "—"}</td>
                <td>{r.projection ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Section>
  );
}

const fmt = (h: number | null) => (h === null ? "N/A" : `${h} h`);
export function SlaDashboard({
  tickets,
  onOpen,
}: {
  tickets: Ticket[];
  onOpen: (id: string) => void;
}) {
  const overdue = tickets.filter((t) => !isClosed(t.status) && firstResponse(t, NOW) === "Overdue");
  const all = slaBy(tickets, "workflow", NOW);
  const answered = tickets.filter((t) => t.responded && t.due);
  const table = (key: "workflow" | "client" | "assignee", title: string) => (
    <Section title={title}>
      <DataTable
        label={title}
        empty="No requests in view."
        head={[
          key[0]?.toUpperCase() + key.slice(1),
          "Requests",
          "Avg first response",
          "Avg resolution",
          "On time",
          "Overdue",
        ]}
        rows={slaBy(tickets, key, NOW).map((r) => ({
          key: r.name,
          cells: [
            <strong>{r.name}</strong>,
            r.tickets,
            fmt(r.firstResponse),
            fmt(r.resolution),
            r.onTime === null ? "N/A" : `${r.onTime}%`,
            r.overdue ? <Badge tone="rose">{r.overdue}</Badge> : 0,
          ],
        }))}
      />
    </Section>
  );
  return (
    <>
      <Kpis
        items={[
          { label: "Requests in view", value: tickets.length },
          {
            label: "First response on time",
            value: answered.length
              ? `${Math.round((answered.filter((t) => (t.responded ?? "") <= (t.due ?? "")).length / answered.length) * 100)}%`
              : "N/A",
            note: "Target: 24 hours, weekends excluded",
          },
          { label: "Overdue now", value: overdue.length, tone: overdue.length ? "rose" : "plain" },
          { label: "Workflows", value: all.length },
        ]}
      />
      {table("workflow", "By workflow")}
      <div className="two-columns">
        {table("client", "By client")}
        {table("assignee", "By assignee")}
      </div>
      <Section title="Overdue list" subtitle="Open requests past the first-response deadline">
        <DataTable
          label="Overdue requests"
          empty="No requests are overdue."
          head={["Request", "Subject", "Client", "Workflow", "Owner", "Due"]}
          rows={overdue.map((t) => ({
            key: t.id,
            onClick: () => onOpen(t.id),
            cells: [
              <button className="table-text-button" onClick={() => onOpen(t.id)}>
                {t.id}
              </button>,
              t.subject,
              t.client ?? "",
              workflowOf(t.kind),
              t.assignee || "Unassigned",
              when(t.due ?? null),
            ],
          }))}
        />
      </Section>
    </>
  );
}

export function ClientTimeline({ client }: { client: Client }) {
  const demo = useDemo();
  const score = healthScore(client.health);
  const events = [
    ...demo.tickets
      .filter((t) => t.client === client.name && reachedYes(t))
      .flatMap((t) => [
        { at: t.opened ?? NOW, kind: "Ticket", text: `${t.id} opened: ${t.subject}` },
        ...(t.closed
          ? [{ at: t.closed, kind: "Ticket", text: `${t.id} closed (${t.status})` }]
          : []),
      ]),
    ...demo.db.audit
      .filter((a) => a.client === client.id || a.target === client.name)
      .filter((a) => a.action !== "page_view")
      .map((a) => ({
        at: a.at,
        kind:
          a.action === "login"
            ? "Login"
            : a.action === "export"
              ? "Export"
              : a.action.startsWith("report")
                ? "Report"
                : a.action.startsWith("user")
                  ? "User change"
                  : "Change",
        text: `${a.who} · ${a.action.replaceAll(/[._]/g, " ")} · ${a.target}`,
      })),
    ...(client.trend !== 0
      ? [
          {
            at: "2026-12-01T16:00:00Z",
            kind: "Health score",
            text: `Health score ${score - client.trend} → ${score}`,
          },
        ]
      : []),
  ].sort((a, b) => b.at.localeCompare(a.at));
  const tone = (k: string) =>
    k === "Ticket" ? "amber" : k === "Health score" ? "rose" : k === "Login" ? "green" : "neutral";
  return (
    <Section
      title="Client 360 timeline"
      subtitle="Tickets, logins, exports, reports, user changes and health score"
      action={<NewBadge />}
    >
      {events.length === 0 ? (
        <p className="panel-note">No activity recorded for this client yet.</p>
      ) : (
        <ol className="case-history timeline">
          {events.slice(0, 40).map((e, i) => (
            <li key={i}>
              <div>
                <Badge tone={tone(e.kind)}>{e.kind}</Badge>
                <small>{when(e.at)}</small>
              </div>
              <p>{e.text}</p>
            </li>
          ))}
        </ol>
      )}
    </Section>
  );
}
