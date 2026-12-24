"use client";
import { endSession } from "@/api/platform";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useFlipList } from "./motion";
import { Link, useNavigate } from "@/lib/navigation";
import {
  ArrowLeft,
  Columns3,
  Download,
  Inbox,
  Kanban,
  Keyboard,
  Rows3,
  Search,
  Table2,
  Timer,
  UserRoundCheck,
} from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { orderTypes } from "@/api/orders-mock";
import { can } from "@/domain/myyes";
import {
  allStages,
  canActOn,
  canMove,
  dragTarget,
  filterOrders,
  groups,
  inboxGroup,
  orderActions,
  presets,
  requestTypes,
  riskLabels,
  stages,
  subjectLine,
  summary,
  type OrderView,
  type Stage,
} from "@/domain/orders";
import { jobNo } from "@/domain/job-orders";
import { dueState } from "@/domain/response-time";
import { useDemo } from "./context";
import { useRequisitions } from "./use-data";
import { SavedViews, SlaDashboard } from "./extras";
import { Badge, Button, Modal } from "./primitives";
import { AdminHeading, Choose, Field, Kpis, useFilters, when } from "./admin-ui";
import { OrderDetail } from "./admin-order-detail";
import {
  DueBadge,
  FillBar,
  Initials,
  OrderDialog,
  Owner,
  PriorityChip,
  READ_ONLY,
  Rel,
  RiskChips,
  StagePill,
  WEEK_END,
  WEEK_START,
  orderLabel,
  priorities,
  useOrderOps,
  useOrders,
  type DialogKind,
} from "./orders-shared";

/** A saved view replaces the whole address, so it has to name this list. */
const samplePresets = presets.map((p) => ({
  ...p,
  search: { ...p.search, queue: "requests" },
}));
const views = [
  ["inbox", "Inbox", Inbox],
  ["board", "Board", Kanban],
  ["table", "Table", Table2],
  ["sla", "Service times", Timer],
] as const;
const quicks = [
  ["open", "Open"],
  ["closed", "Closed"],
  ["", "All"],
] as const;
const whos = [
  ["clients", "My clients"],
  ["me", "Assigned to me"],
  ["unassigned", "Unassigned"],
  ["overdue", "Overdue"],
] as const;
/** The due badge already says when a response is overdue. */
const notDue = (risks: string[]) => risks.filter((r) => r !== "First response overdue");
const shortcuts: [string, string][] = [
  ["j / k", "Move down or up the list"],
  ["Enter", "Open the highlighted request"],
  ["c", "Claim the highlighted request"],
  ["r", "Reply to the client"],
  ["n", "Add an internal note"],
  ["/", "Focus search"],
  ["?", "Show these shortcuts"],
  ["O", "Open the Order workspace from any staff page"],
  ["Ctrl / Cmd + K", "Search the whole workspace"],
];
type Column = { key: string; label: string; get: (o: OrderView) => string | number; on: boolean };
const pct = (o: OrderView) =>
  o.req && o.positions ? Math.round((o.filled / o.positions) * 100) : -1;
/** Answered and closed requests sort after everything that still needs a first response. */
const dueSort = (o: OrderView) =>
  o.ticket && ["green", "yellow", "red"].includes(dueState(o.ticket, NOW).light)
    ? (o.due ?? "9")
    : "9";
const columns: Column[] = [
  { key: "ord", label: "Request", get: (o) => orderLabel(o), on: true },
  { key: "client", label: "Client and site", get: (o) => o.client, on: true },
  { key: "kind", label: "Type", get: (o) => o.request, on: true },
  { key: "title", label: "Subject", get: (o) => subjectLine(o, NOW), on: true },
  { key: "assignee", label: "Owner", get: (o) => o.assignee, on: true },
  { key: "priority", label: "Priority", get: (o) => priorities.indexOf(o.priority), on: true },
  { key: "due", label: "Response due", get: dueSort, on: true },
  { key: "stage", label: "Status", get: (o) => allStages.indexOf(o.stage), on: true },
  { key: "req", label: "Job order", get: (o) => (o.req ? jobNo(o.req.id) : ""), on: false },
  { key: "location", label: "Location", get: (o) => o.location, on: false },
  { key: "branch", label: "Branch", get: (o) => o.branch, on: false },
  { key: "type", label: "Job type", get: (o) => o.type, on: false },
  { key: "positions", label: "Positions", get: (o) => o.positions, on: false },
  { key: "filled", label: "Filled", get: (o) => (o.req ? o.filled : -1), on: false },
  { key: "rate", label: "Fill rate", get: pct, on: false },
  { key: "requester", label: "Requester", get: (o) => o.requester, on: false },
  { key: "submitted", label: "Submitted", get: (o) => o.submitted, on: false },
  { key: "start", label: "Start date", get: (o) => o.start, on: false },
  { key: "days", label: "Days open", get: (o) => o.daysOpen, on: false },
  { key: "risk", label: "Risk", get: (o) => o.risks.length, on: false },
];
const cell = (key: string, o: OrderView) => {
  switch (key) {
    case "client":
      return (
        <span className="cell-two">
          {o.client}
          <small>{o.location}</small>
        </span>
      );
    case "type":
      return o.request === "New order" ? o.type : "—";
    case "positions":
      return o.positions || "—";
    case "req":
      return o.req ? jobNo(o.req.id) : "—";
    case "filled":
      return o.req ? o.filled : "—";
    case "rate":
      return o.req ? `${pct(o)}%` : "—";
    case "stage":
      return <StagePill stage={o.stage} />;
    case "priority":
      return <PriorityChip value={o.priority} />;
    case "assignee":
      return <Owner name={o.assignee} />;
    case "submitted":
      return <Rel at={o.submitted} />;
    case "start":
      return o.start ? when(o.start, false) : "—";
    case "due":
      return <DueBadge o={o} />;
    case "risk":
      return <RiskChips risks={o.risks} max={1} />;
    case "title":
      return <strong>{subjectLine(o, NOW)}</strong>;
    default:
      return String(columns.find((c) => c.key === key)?.get(o) ?? "");
  }
};
const plain = (key: string, o: OrderView): string | number => {
  switch (key) {
    case "type":
      return o.request === "New order" ? o.type : "";
    case "positions":
      return o.positions || "";
    case "filled":
      return o.req ? o.filled : "";
    case "rate":
      return o.req ? `${pct(o)}%` : "";
    case "stage":
      return o.stage;
    case "priority":
      return o.priority;
    case "submitted":
      return `${when(o.submitted)}`;
    case "due":
      return o.ticket && o.due ? `${when(o.due)} (${dueState(o.ticket, NOW).label})` : "";
    case "risk":
      return o.risks.join("; ");
    default:
      return columns.find((c) => c.key === key)?.get(o) ?? "";
  }
};

export function OrdersSkeleton() {
  return (
    <div className="orders-skeleton" aria-busy="true" aria-label="Loading orders">
      <div className="sk sk-title" />
      <div className="kpi-grid">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="sk sk-kpi" />
        ))}
      </div>
      <div className="sk sk-bar" />
      <div className="orders-inbox">
        <div className="orders-list">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="sk sk-row" />
          ))}
        </div>
        <div className="sk sk-pane" />
      </div>
    </div>
  );
}

/** The sample requests. `switcher` changes to the lists that come from the platform. */
export function OrdersPage({ switcher }: { switcher: ReactNode }) {
  useRequisitions();
  const demo = useDemo();
  const ops = useOrderOps();
  const navigate = useNavigate();
  const [f, set] = useFilters();
  const { work: orders, clients } = useOrders();
  const [selected, setSelected] = useState<string[]>([]);
  const [dialog, setDialog] = useState<{ kind: DialogKind; orders: OrderView[] } | null>(null);
  const [cursor, setCursor] = useState(0);
  const [help, setHelp] = useState(false);
  const [more, setMore] = useState(false);
  const [dragging, setDragging] = useState<OrderView | null>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const inboxRef = useRef<HTMLDivElement>(null);
  const staff = demo.staff;
  const actOn = (o: OrderView) => Boolean(staff && canActOn(staff, o));
  const act = orders.some(actOn);
  const mine = demo.db.assignments
    .filter((a) => a.staff === staff?.email)
    .map((a) => demo.db.clients.find((c) => c.id === a.client)?.name ?? "");
  const ctx = {
    me: staff?.name ?? "",
    weekStart: WEEK_START,
    weekEnd: WEEK_END,
    myClients: mine,
    now: NOW,
  };
  const view =
    views.find((v) => v[0] === (f.view ?? demo.ui.ordersView[staff?.email ?? ""]))?.[0] ?? "inbox";
  const rows = filterOrders(orders, f, ctx);
  const grouped = groups.map((g) => ({ name: g, rows: rows.filter((o) => inboxGroup(o) === g) }));
  const [sortKey = "", sortDir = "asc"] = (f.sort ?? "").split(":");
  const sortCol = columns.find((c) => c.key === sortKey);
  const sorted = sortCol
    ? [...rows].sort((a, b) => {
        const x = sortCol.get(a);
        const y = sortCol.get(b);
        const r =
          typeof x === "number" && typeof y === "number"
            ? x - y
            : String(x).localeCompare(String(y));
        return sortDir === "desc" ? -r : r;
      })
    : rows;
  const flat =
    view === "inbox"
      ? grouped.flatMap((g) => g.rows)
      : view === "board"
        ? stages.flatMap((s) => rows.filter((o) => o.stage === s))
        : sorted;
  const current = flat[Math.min(cursor, Math.max(0, flat.length - 1))];
  const paneId = view === "inbox" ? (f.order ?? flat[0]?.id) : undefined;
  const open = (id: string, extra: { tab?: string; action?: string } = {}) => {
    if (view === "inbox" && window.matchMedia("(min-width: 1024px)").matches)
      set({ order: id, ...extra });
    else navigate({ to: "/admin/orders/$id", params: { id }, search: extra });
  };
  // Glide cards only when an order changes stage or owner, never when filters change.
  const moves = orders.map((o) => `${o.id}:${o.stage}:${o.assignee ?? ""}`).join("|");
  useFlipList(boardRef, `${view}|${moves}`);
  useFlipList(inboxRef, `${view}|${moves}`);
  const canAct = current ? actOn(current) : false;
  const keys = useRef({ flat, current, open, canAct });
  keys.current = { flat, current, open, canAct };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (el && (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || el.isContentEditable)) return;
      if (document.querySelector('[role="dialog"]')) return;
      const k = keys.current;
      const stop = () => {
        e.preventDefault();
        e.stopPropagation();
      };
      if (e.key === "/") {
        stop();
        searchBox.current?.focus();
      } else if (e.key === "?") {
        stop();
        setHelp(true);
      } else if (e.key === "j" || e.key === "k") {
        stop();
        setCursor((c) =>
          Math.max(
            0,
            Math.min(k.flat.length - 1, Math.min(c, k.flat.length - 1) + (e.key === "j" ? 1 : -1)),
          ),
        );
      } else if (
        e.key === "Enter" &&
        k.current &&
        el?.tagName !== "BUTTON" &&
        el?.tagName !== "A"
      ) {
        stop();
        k.open(k.current.id);
      } else if (e.key === "c" && k.current) {
        stop();
        if (!k.canAct) toast.info(READ_ONLY);
        else if (orderActions(k.current).claim) ops.claim(k.current);
        else
          toast.info(
            `${orderLabel(k.current)} cannot be claimed: only new, unassigned requests can.`,
          );
      } else if ((e.key === "r" || e.key === "n") && k.current) {
        stop();
        if (!k.current.ticket) toast.info("This order has no portal conversation.");
        else if (!k.canAct) toast.info(READ_ONLY);
        else
          k.open(k.current.id, { tab: "Conversation", action: e.key === "r" ? "reply" : "note" });
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
    // the handler reads live values through the ref
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    document.querySelector(".is-cursor")?.scrollIntoView({ block: "nearest" });
  }, [cursor]);
  if (!staff) return null;
  const s = summary(orders, WEEK_START);
  const only = (patch: Parameters<typeof set>[0]) =>
    set({
      q: undefined,
      client: undefined,
      location: undefined,
      branch: undefined,
      stage: undefined,
      priority: undefined,
      assignee: undefined,
      type: undefined,
      risk: undefined,
      from: undefined,
      to: undefined,
      quick: undefined,
      kind: undefined,
      who: undefined,
      ...patch,
    });
  const wanted = (f.stage ?? "").split(",").filter(Boolean);
  const names = clients.map((c) => c.name);
  const sites = demo.db.locations
    .filter((l) => clients.some((c) => c.id === l.client))
    .map((l) => l.name);
  const people = [...new Set(orders.map((o) => o.assignee).filter(Boolean))];
  const activeFilters = [
    f.q,
    f.client,
    f.location,
    f.branch,
    f.stage,
    f.priority,
    f.assignee,
    f.type,
    f.risk,
    f.from,
    f.to,
    f.quick,
    f.kind,
    f.who,
  ].filter(Boolean).length;
  const picked = orders.filter((o) => selected.includes(o.id) && o.ticket && actOn(o));
  const toggle = (id: string) =>
    setSelected((x) => (x.includes(id) ? x.filter((y) => y !== id) : [...x, id]));
  const check = (o: OrderView) =>
    o.ticket && actOn(o) ? (
      <input
        type="checkbox"
        aria-label={`Select ${o.id}`}
        checked={selected.includes(o.id)}
        onChange={() => toggle(o.id)}
        onClick={(e) => e.stopPropagation()}
      />
    ) : null;
  const shownCols = columns.filter((c) =>
    demo.ui.orderColumns ? demo.ui.orderColumns.includes(c.key) : c.on,
  );
  const setCols = (key: string, on: boolean) =>
    demo.setUi((u) => {
      const now = u.orderColumns ?? columns.filter((c) => c.on).map((c) => c.key);
      return { ...u, orderColumns: on ? [...now, key] : now.filter((k) => k !== key) };
    });
  const exportExcel = async () => {
    const XLSX = await import("xlsx-js-style");
    const sheet = XLSX.utils.json_to_sheet(
      sorted.map((o) => Object.fromEntries(columns.map((c) => [c.label, plain(c.key, o)]))),
    );
    sheet["!cols"] = columns.map(() => ({ wch: 20 }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, "Requests");
    XLSX.writeFile(book, "myYES_Order_Workspace_20261210.xlsx");
    demo.log("admin", "export", "Order workspace (Excel)", { rows: sorted.length });
    toast.success(`Exported ${sorted.length} requests`);
  };
  const move = (o: OrderView, to: Stage) => {
    if (!canMove(o.stage, to))
      return void toast.info(
        to === o.stage
          ? `${orderLabel(o)} is already in ${to}.`
          : `${orderLabel(o)} can’t be moved to ${to} by hand. Stages after In review are set by actions or by Avionté data.`,
      );
    if (to === "In review") ops.claim(o);
    else setDialog({ kind: "info", orders: [o] });
  };
  const empty: Record<string, string> = {
    "Needs action now": "Nothing needs action. Nice work.",
    "Waiting on client": "Nothing is waiting on a client.",
    "In progress": "Nothing active matches these filters.",
    "Recently closed": "Nothing closed recently.",
  };
  return (
    <>
      <AdminHeading
        title="Order workspace"
        purpose="Every client request in one place: new orders, headcount changes, removals, conversions, named workers and questions."
        about="Requests arrive when a client submits them in the portal: ORD for a new order, AR for a change to associates, WR for named workers and Q for a question. An order gets its JO number once it is entered in Avionté. Stages 1 to 4 are set by staff actions; Sourcing, Filling, Filled and Closed come from Avionté for orders, and other requests close when you mark them completed. A first response is due within 24 hours, not counting weekends. All times are Mountain Time."
      >
        {switcher}
        <SavedViews page="orders" presets={samplePresets} />
        <div className="segmented" role="group" aria-label="Workspace view">
          {views
            .filter(
              ([id]) => id !== "sla" || !!staff.platformRole || staff.role !== "ticket_viewer",
            )
            .map(([id, label, Icon]) => (
              <button
                key={id}
                className={view === id ? "active" : ""}
                aria-pressed={view === id}
                onClick={() => {
                  demo.setUi((u) => ({ ...u, ordersView: { ...u.ordersView, [staff.email]: id } }));
                  setCursor(0);
                  set({ view: id === "inbox" ? undefined : id });
                }}
              >
                <Icon size={14} /> {label}
              </button>
            ))}
        </div>
        <button
          className="icon-button"
          aria-label="Keyboard shortcuts"
          onClick={() => setHelp(true)}
        >
          <Keyboard size={16} />
        </button>
        {!staff.platformRole && staff.role === "ticket_viewer" && (
          <Button
            onClick={() => {
              void endSession("superadmin").catch(() =>
                toast.error("Server sign-out could not be confirmed."),
              );
              navigate({ to: "/admin/login" });
            }}
          >
            Sign out
          </Button>
        )}
      </AdminHeading>
      <SampleNotice />
      {can(staff, "orders") && (
        <Kpis
          items={[
            {
              label: "Awaiting review",
              value: s.awaiting,
              tone: s.awaiting ? "amber" : "plain",
              note: "Received, not claimed",
              onClick: () => only({ stage: "Received", assignee: "Unassigned" }),
            },
            {
              label: "Needs client reply",
              value: s.needsReply,
              note: "Waiting on the client",
              onClick: () => only({ stage: "Needs client reply" }),
            },
            {
              label: "Entered this week",
              value: s.enteredThisWeek,
              note: "Since Sunday, Dec 6 · MT",
              onClick: () => only({ quick: "entered" }),
            },
            {
              label: "Open positions (all orders)",
              value: s.openPositions,
              note: "Requested, not yet filled",
              onClick: () => only({ quick: "open" }),
            },
            {
              label: "Fill rate",
              value: s.fillRate === null ? "N/A" : `${s.fillRate}%`,
              note: "Filled ÷ requested, entered orders",
              onClick: () =>
                only({
                  kind: "New order",
                  stage: "Sourcing,Filling,Filled,Closed,Entered in Avionté",
                }),
            },
            {
              label: "At risk",
              value: s.atRisk,
              tone: s.atRisk ? "rose" : "plain",
              note: "One or more risk flags",
              onClick: () => only({ risk: "any" }),
            },
          ]}
        />
      )}
      <div className="chip-row quick-filters">
        <div className="chip-set" role="group" aria-label="Open or closed">
          {quicks.map(([id, label]) => (
            <button
              key={label}
              className={`chip ${(f.quick ?? "") === id ? "active" : ""}`}
              aria-pressed={(f.quick ?? "") === id}
              onClick={() => set({ quick: id })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="chip-set" role="group" aria-label="Ownership">
          {whos
            .filter(([id]) => act || id === "unassigned" || id === "overdue")
            .map(([id, label]) => (
              <button
                key={id}
                className={`chip ${f.who === id ? "active" : ""}`}
                aria-pressed={f.who === id}
                onClick={() => set({ who: f.who === id ? undefined : id })}
              >
                {label}
                <b>{filterOrders(orders, { ...f, who: id }, ctx).length}</b>
              </button>
            ))}
        </div>
      </div>
      <div className="orders-filters" role="search" aria-label="Filters">
        <label className="search-field">
          <Search size={15} />
          <input
            ref={searchBox}
            aria-label="Search requests"
            placeholder="Search number, subject, client or requester"
            value={f.q ?? ""}
            onChange={(e) => set({ q: e.target.value })}
          />
        </label>
        <Choose
          label="Type"
          value={f.kind ?? ""}
          onChange={(v) => set({ kind: v })}
          options={[["", "All types"], ...requestTypes]}
        />
        <details className="multi-select">
          <summary>Stage{wanted.length ? ` (${wanted.length})` : ": All"}</summary>
          <fieldset>
            <legend className="sr-only">Stage</legend>
            {allStages.map((st) => (
              <label key={st}>
                <input
                  type="checkbox"
                  checked={wanted.includes(st)}
                  onChange={(e) =>
                    set({
                      stage: (e.target.checked
                        ? [...wanted, st]
                        : wanted.filter((x) => x !== st)
                      ).join(","),
                    })
                  }
                />
                {st}
              </label>
            ))}
          </fieldset>
        </details>
        <Choose
          label="Owner"
          value={f.assignee ?? ""}
          onChange={(v) => set({ assignee: v })}
          options={[["", "Anyone"], ["me", "Me"], "Unassigned", ...people]}
        />
        <Choose
          label="Risk"
          value={f.risk ?? ""}
          onChange={(v) => set({ risk: v })}
          options={[["", "Any or none"], ["any", "Any risk"], ...riskLabels]}
        />
        <button className="chip" aria-expanded={more} onClick={() => setMore(!more)}>
          More filters
        </button>
        {activeFilters > 0 && (
          <button className="text-link" onClick={() => only({})}>
            Clear {activeFilters} filter{activeFilters === 1 ? "" : "s"}
          </button>
        )}
        <span className="orders-count">
          {rows.length} {rows.length === 1 ? "request" : "requests"}
        </span>
      </div>
      {more && (
        <div className="filter-panel">
          <Choose
            label="Client"
            value={f.client ?? ""}
            onChange={(v) => set({ client: v })}
            options={[["", "All"], ...names]}
          />
          <Choose
            label="Location"
            value={f.location ?? ""}
            onChange={(v) => set({ location: v })}
            options={[["", "All"], ...new Set(sites)]}
          />
          <Choose
            label="Branch"
            value={f.branch ?? ""}
            onChange={(v) => set({ branch: v })}
            options={[["", "All"], ...new Set(clients.map((c) => c.branch))]}
          />
          <Choose
            label="Priority"
            value={f.priority ?? ""}
            onChange={(v) => set({ priority: v })}
            options={[["", "All"], ...priorities]}
          />
          <Choose
            label="Job type"
            value={f.type ?? ""}
            onChange={(v) => set({ type: v })}
            options={[["", "All"], ...orderTypes]}
          />
          <Field label="Submitted from">
            <input
              type="date"
              value={f.from ?? ""}
              onChange={(e) => set({ from: e.target.value })}
            />
          </Field>
          <Field label="Submitted to">
            <input type="date" value={f.to ?? ""} onChange={(e) => set({ to: e.target.value })} />
          </Field>
        </div>
      )}
      {picked.length > 0 && (
        <div className="bulk-bar orders-bulk" role="region" aria-label="Bulk actions">
          <strong>{picked.length} selected</strong>
          <Button
            primary
            onClick={() => {
              const done = picked.filter((o) =>
                orderActions(o).assign ? ops.assign(o, staff.name, "", undefined, true) : false,
              ).length;
              if (done) toast.success(`${done} request${done === 1 ? "" : "s"} assigned to you`);
              else toast.info("Closed requests cannot be assigned.");
              setSelected([]);
            }}
          >
            <UserRoundCheck size={14} /> Assign to me
          </Button>
          <Button onClick={() => setDialog({ kind: "assign", orders: picked })}>Assign to…</Button>
          <Button onClick={() => setDialog({ kind: "priority", orders: picked })}>
            Change priority
          </Button>
          <Button onClick={() => setDialog({ kind: "note", orders: picked })}>
            Add internal note
          </Button>
          <button className="text-link" onClick={() => setSelected([])}>
            Clear selection
          </button>
        </div>
      )}
      {view === "inbox" && (
        <div className="orders-inbox" ref={inboxRef}>
          <div className="orders-list" aria-label="Requests by what they need">
            {grouped.map((g) => (
              <section key={g.name} aria-label={g.name}>
                <h2>
                  {g.name} <span>{g.rows.length}</span>
                </h2>
                {g.rows.length === 0 && <p className="group-empty">{empty[g.name]}</p>}
                {g.rows.map((o) => (
                  <div
                    key={o.id}
                    className={`order-row ${paneId === o.id ? "is-open" : ""} ${current?.id === o.id ? "is-cursor" : ""}`}
                    data-flip-id={o.id}
                  >
                    {check(o)}
                    <button
                      className="order-row-main"
                      aria-current={paneId === o.id ? "true" : undefined}
                      onClick={() => {
                        setCursor(flat.indexOf(o));
                        open(o.id);
                      }}
                    >
                      <span className="row-top">
                        <StagePill stage={o.stage} />
                        <span className="row-id">{orderLabel(o)}</span>
                        <span className="row-age">
                          <Rel at={o.submitted} />
                        </span>
                      </span>
                      <strong>{subjectLine(o, NOW)}</strong>
                      <span className="row-sub">
                        {o.client} · {o.location}
                      </span>
                      <span className="row-meta">
                        {o.req ? <FillBar o={o} /> : <span className="row-kind">{o.request}</span>}
                        {o.ticket && <DueBadge o={o} />}
                        <Initials name={o.assignee} />
                      </span>
                      <RiskChips risks={notDue(o.risks)} max={2} />
                    </button>
                  </div>
                ))}
              </section>
            ))}
          </div>
          <div className="orders-pane">
            {paneId ? (
              <OrderDetail id={paneId} />
            ) : (
              <p className="order-empty">Nothing matches these filters.</p>
            )}
          </div>
        </div>
      )}
      {view === "board" && (
        <>
          <p className="board-note">
            Drag a card from Received to In review to claim it, or from In review to Needs client
            reply to request information. Other stages are set by actions or by Avionté data.
            Declined and cancelled requests are listed in Inbox and Table.
          </p>
          <div className="orders-board" aria-label="Requests by stage" ref={boardRef}>
            {stages.map((st) => {
              const cards = rows.filter((o) => o.stage === st);
              const ok = dragging ? canMove(dragging.stage, st) : false;
              return (
                <section
                  key={st}
                  className={`board-column ${dragging ? (ok ? "can-drop" : "no-drop") : ""}`}
                  aria-label={st}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const o = orders.find((x) => x.id === e.dataTransfer.getData("text/plain"));
                    setDragging(null);
                    if (o) move(o, st);
                  }}
                >
                  <h2>
                    <StagePill stage={st} />
                    <span>
                      {cards.length}
                      {cards.some((o) => o.positions) &&
                        ` · ${cards.reduce((a, o) => a + o.positions, 0)} positions`}
                    </span>
                  </h2>
                  {cards.map((o) => {
                    const target = dragTarget(o.stage);
                    const draggable = actOn(o) && Boolean(target) && Boolean(o.ticket);
                    return (
                      <div
                        key={o.id}
                        className={`board-card order-card-b ${current?.id === o.id ? "is-cursor" : ""}`}
                        data-flip-id={o.id}
                        draggable={draggable}
                        onDragStart={(e) => {
                          e.dataTransfer.setData("text/plain", o.id);
                          e.dataTransfer.effectAllowed = "move";
                          setDragging(o);
                        }}
                        onDragEnd={() => setDragging(null)}
                      >
                        <span>
                          <small>
                            {orderLabel(o)} · {o.client}
                          </small>
                          {check(o)}
                        </span>
                        <Link className="card-title" to="/admin/orders/$id" params={{ id: o.id }}>
                          {subjectLine(o, NOW)}
                        </Link>
                        {o.req ? (
                          <FillBar o={o} />
                        ) : (
                          <span className="row-kind">
                            {o.request}
                            <DueBadge o={o} />
                          </span>
                        )}
                        <span>
                          <em>
                            {o.location} · <Rel at={o.submitted} />
                          </em>
                          <Initials name={o.assignee} />
                        </span>
                        <RiskChips risks={notDue(o.risks)} max={1} />
                        {o.ticket && (
                          <select
                            aria-label={`Move ${o.id} to…`}
                            value=""
                            disabled={!actOn(o)}
                            title={actOn(o) ? undefined : READ_ONLY}
                            onChange={(e) => move(o, e.target.value as Stage)}
                          >
                            <option value="">Move to…</option>
                            {stages.map((x) => (
                              <option key={x} value={x} disabled={x !== target}>
                                {x}
                                {x === target
                                  ? ""
                                  : x === o.stage
                                    ? " (current)"
                                    : " (not available)"}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  })}
                  {cards.length === 0 && <p className="board-empty">None</p>}
                </section>
              );
            })}
          </div>
        </>
      )}
      {view === "table" && (
        <section className="panel orders-table-panel">
          <div className="table-tools">
            <details className="multi-select">
              <summary>
                <Columns3 size={14} /> Columns ({shownCols.length})
              </summary>
              <fieldset>
                <legend className="sr-only">Columns</legend>
                {columns.map((c) => (
                  <label key={c.key}>
                    <input
                      type="checkbox"
                      checked={shownCols.includes(c)}
                      onChange={(e) => setCols(c.key, e.target.checked)}
                    />
                    {c.label}
                  </label>
                ))}
              </fieldset>
            </details>
            <Button
              onClick={() =>
                demo.setUi((u) => ({
                  ...u,
                  density: u.density === "compact" ? "comfortable" : "compact",
                }))
              }
            >
              <Rows3 size={14} />
              {demo.ui.density === "compact" ? "Comfortable rows" : "Compact rows"}
            </Button>
            {can(staff, "orders-export") && (
              <Button onClick={() => void exportExcel()}>
                <Download size={14} />
                Export (Excel)
              </Button>
            )}
          </div>
          <div className="table-scroll orders-table-scroll">
            <table className="data-table orders-table" aria-label="Requests">
              <thead>
                <tr>
                  {act && <th aria-label="Select" />}
                  {shownCols.map((c) => {
                    const dir = sortKey === c.key ? sortDir : "";
                    return (
                      <th
                        key={c.key}
                        aria-sort={
                          dir === "asc" ? "ascending" : dir === "desc" ? "descending" : "none"
                        }
                      >
                        <button
                          onClick={() =>
                            set({ sort: `${c.key}:${dir === "asc" ? "desc" : "asc"}` })
                          }
                        >
                          {c.label}
                          <span aria-hidden="true">
                            {dir === "asc" ? " ▲" : dir === "desc" ? " ▼" : ""}
                          </span>
                        </button>
                      </th>
                    );
                  })}
                  {act && <th aria-label="Claim" />}
                </tr>
              </thead>
              <tbody>
                {sorted.map((o) => (
                  <tr
                    key={o.id}
                    className={`row-link ${current?.id === o.id ? "is-cursor" : ""}`}
                    onClick={() => navigate({ to: "/admin/orders/$id", params: { id: o.id } })}
                  >
                    {act && <td>{check(o)}</td>}
                    {shownCols.map((c) => (
                      <td key={c.key}>
                        {c.key === "ord" ? (
                          <Link
                            className="table-text-button"
                            to="/admin/orders/$id"
                            params={{ id: o.id }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {orderLabel(o)}
                          </Link>
                        ) : (
                          cell(c.key, o)
                        )}
                      </td>
                    ))}
                    {act && (
                      <td className="claim-cell">
                        {actOn(o) && orderActions(o).claim && (
                          <button
                            type="button"
                            className="action"
                            aria-label={`Claim ${o.id}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              ops.claim(o);
                            }}
                          >
                            Claim
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {sorted.length === 0 && (
                  <tr>
                    <td colSpan={shownCols.length + 2} className="table-empty">
                      Nothing matches these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}
      {view === "sla" && (
        <SlaDashboard
          tickets={rows.flatMap((o) => (o.ticket ? [o.ticket] : []))}
          onOpen={(id) => navigate({ to: "/admin/orders/$id", params: { id } })}
        />
      )}
      <OrderDialog
        kind={dialog?.kind ?? null}
        orders={dialog?.orders ?? []}
        onClose={() => setDialog(null)}
        onDone={() => setSelected([])}
      />
      <Modal title="Keyboard shortcuts" open={help} onClose={() => setHelp(false)}>
        <dl className="shortcut-list">
          {shortcuts.map(([k, text]) => (
            <div key={k}>
              <dt>
                <kbd>{k}</kbd>
              </dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </Modal>
    </>
  );
}

const SampleNotice = () => (
  <p className="read-only-line">
    <Badge tone="amber">Sample data</Badge> These records are examples and are not saved. Real
    client orders are under New orders.
  </p>
);

export function OrderPage({ id }: { id: string }) {
  useRequisitions();
  return (
    <>
      <Link className="back-link" to="/admin/orders" search={{ queue: "requests" }}>
        <ArrowLeft size={14} /> Other requests
      </Link>
      <SampleNotice />
      <OrderDetail id={id} full />
    </>
  );
}
