import {
  activityLabels,
  candidateStatuses,
  type Candidate,
  type Requisition,
} from "@/api/orders-mock";
import type { Order } from "@/api/mock";
import { fillStatus } from "./myyes";

/** Client Open Orders page: requisitions as the client sees them (inventory: orders.html). */

export interface OrderRow {
  id: string;
  title: string;
  location: string;
  shift: string;
  positions: number;
  filled: number;
  opened: string;
  days: number;
  status: "Open" | "Filled";
  fillRate: number;
  fillStatus: string;
  req: Requisition;
}

const DAY = 86400000;
/** Open requisitions for the client, limited to the location view (null = every site). */
export function clientOrders(
  reqs: Requisition[],
  company: string,
  sites: string[] | null,
  now: string,
): OrderRow[] {
  return reqs
    .filter((r) => r.client === company && !r.closed && (!sites || sites.includes(r.location)))
    .map((r) => ({
      id: r.id,
      title: r.title,
      location: r.location,
      shift: r.shift,
      positions: r.positions,
      filled: r.filled,
      opened: r.opened,
      days: Math.max(0, Math.floor((Date.parse(now) - Date.parse(r.opened)) / DAY)),
      status: r.filled >= r.positions ? "Filled" : "Open",
      fillRate: r.positions ? Math.round((r.filled / r.positions) * 100) : 0,
      fillStatus: fillStatus(r.filled, r.positions),
      req: r,
    }));
}

/**
 * Open requisitions in the older `Order` shape the assistant, forecast and comparison use, so
 * every count of open orders comes from the same requisitions as the Orders page.
 */
export function asOrders(rows: OrderRow[]): Order[] {
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    open: Math.max(0, r.positions - r.filled),
    filled: r.filled,
    days: r.days,
    date: r.opened,
    shift: r.shift,
    location: r.location,
  }));
}

export const ORDER_COLUMNS: [keyof OrderRow, string][] = [
  ["title", "Job Title"],
  ["positions", "Positions Open"],
  ["filled", "Positions Filled"],
  ["opened", "Date Opened"],
  ["days", "Days Open"],
  ["status", "Status"],
  ["fillRate", "Fill Rate %"],
  ["fillStatus", "Fill Status"],
];

/** Sort by a `key:asc|desc` string; unknown keys keep the original order. */
export function sortOrders(rows: OrderRow[], sort: string | undefined) {
  const [key, dir] = (sort ?? "").split(":") as [keyof OrderRow, string];
  if (!ORDER_COLUMNS.some(([k]) => k === key)) return rows;
  const sign = dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = a[key];
    const y = b[key];
    return (
      (typeof x === "number" && typeof y === "number"
        ? x - y
        : String(x).localeCompare(String(y))) * sign
    );
  });
}

/** Spreadsheet rows for "Export to Excel" (every table column). */
export function exportRows(rows: OrderRow[]) {
  return rows.map((o) => ({
    "Job Title": o.title,
    Location: o.location,
    "Positions Open": o.positions,
    "Positions Filled": o.filled,
    "Date Opened": o.opened,
    "Days Open": o.days,
    Status: o.status,
    "Fill Rate %": o.fillRate,
    "Fill Status": o.fillStatus,
  }));
}

export type StageNode = { group: "current" | "activity"; key: string; label: string };
export const CURRENT_NODES: StageNode[] = candidateStatuses.map((label) => ({
  group: "current",
  key: label,
  label,
}));
export const ACTIVITY_NODES: StageNode[] = activityLabels.map((label) => ({
  group: "activity",
  key: label,
  label,
}));

const reached: Record<string, string[]> = {
  "Selection Signals": ["Selection / Next Steps", "Placed", "Started", "Completed / Ended"],
  Placed: ["Placed", "Started", "Completed / Ended"],
  Started: ["Started", "Completed / Ended"],
};
/**
 * Candidates behind a node. Current status is exclusive (one stage each); order activity is
 * cumulative, so a started candidate also counts as placed and nominated.
 */
export function stageCandidates(r: Requisition, node: StageNode): Candidate[] {
  if (node.group === "current") return r.candidates.filter((c) => c.status === node.key);
  const steps = reached[node.key];
  return steps ? r.candidates.filter((c) => steps.includes(c.status)) : r.candidates;
}
export function nodeCount(r: Requisition, node: StageNode) {
  return node.group === "activity" ? (r.activity[node.key] ?? 0) : stageCandidates(r, node).length;
}

/** Pipeline detail: totals and per-candidate milestone dates. */
export function pipelineDetail(r: Requisition) {
  const ended = ["Declined / Dropped", "Completed / Ended"];
  const at = (since: string, days: number) =>
    new Date(Date.parse(`${since}T12:00:00Z`) + days * DAY).toISOString().slice(0, 10);
  const has = (c: Candidate, step: string) => (reached[step] ?? []).includes(c.status);
  return {
    total: r.candidates.length,
    active: r.candidates.filter((c) => !ended.includes(c.status)).length,
    placed: r.activity["Placed"] ?? 0,
    started: r.activity["Started"] ?? 0,
    rows: r.candidates.map((c) => ({
      name: c.name,
      status: c.status,
      nominated: c.status === "Sourcing" ? null : c.since,
      interview: has(c, "Selection Signals") ? at(c.since, 2) : null,
      placed: has(c, "Placed") ? at(c.since, 4) : null,
      started: has(c, "Started") ? at(c.since, 6) : null,
      background: has(c, "Placed")
        ? "Clear"
        : c.status === "Selection / Next Steps"
          ? "Pending"
          : null,
    })),
  };
}
