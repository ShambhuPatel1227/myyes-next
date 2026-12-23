import type { Client, PortalUser } from "@/api/admin-mock";
import type { OfflineRequest, SampleClient } from "@/api/adoption-mock";
import type { Ticket } from "@/api/mock";
import { reachedYes } from "./approvals";

export type PortalStatus = SampleClient["status"];
export interface AdoptionRow {
  name: string;
  branch: string;
  status: PortalStatus;
  lastLogin: string | null;
  /** Client users who signed in during the last seven days. */
  users: number;
  /** Requests this month. */
  portal: number;
  offline: number;
  /** Percent of this month's requests that came through the portal; null without requests. */
  share: number | null;
}
const WEEK = 7 * 86400000;
export const shareOf = (portal: number, offline: number) =>
  portal + offline ? Math.round((portal / (portal + offline)) * 100) : null;

/** One row per client: the demo workspace's own clients from live data, then the sample clients. */
export function adoptionRows(ctx: {
  clients: Client[];
  users: PortalUser[];
  tickets: Ticket[];
  offline: OfflineRequest[];
  sample: SampleClient[];
  now: string;
}): AdoptionRow[] {
  const month = ctx.now.slice(0, 7);
  const logged = (name: string) =>
    ctx.offline.filter((o) => o.client === name && o.at.startsWith(month)).length;
  const own = ctx.clients.map((c) => {
    const users = ctx.users.filter((u) => u.client === c.id && u.type === "external");
    const logins = users.flatMap((u) => (u.lastLogin ? [u.lastLogin] : [])).sort();
    const portal = ctx.tickets.filter(
      (t) => t.client === c.name && reachedYes(t) && (t.opened ?? "").startsWith(month),
    ).length;
    return {
      name: c.name,
      branch: c.branch,
      status: (logins.length ? "Active" : users.length ? "Invited" : "Not started") as PortalStatus,
      lastLogin: logins.at(-1) ?? null,
      users: logins.filter((l) => Date.parse(ctx.now) - Date.parse(l) < WEEK).length,
      portal,
      offline: logged(c.name),
    };
  });
  const rest = ctx.sample.map((s) => ({ ...s, offline: s.offline + logged(s.name) }));
  return [...own, ...rest].map((r) => ({ ...r, share: shareOf(r.portal, r.offline) }));
}

export function adoptionTotals(rows: AdoptionRow[]) {
  const sum = (pick: (r: AdoptionRow) => number) => rows.reduce((s, r) => s + pick(r), 0);
  const portal = sum((r) => r.portal);
  const offline = sum((r) => r.offline);
  return {
    clients: rows.length,
    active: rows.filter((r) => r.status === "Active").length,
    users: sum((r) => r.users),
    portal,
    offline,
    share: shareOf(portal, offline),
  };
}

export interface OfflineInput {
  client: string;
  channel: string;
  type: string;
  at: string;
  note: string;
}
export function offlineProblems(f: OfflineInput, now: string) {
  const out: Partial<Record<keyof OfflineInput, string>> = {};
  if (!f.client) out.client = "Choose a client.";
  if (f.channel !== "Phone" && f.channel !== "Email") out.channel = "Choose phone or email.";
  if (!f.type) out.type = "Choose what they asked for.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f.at) || f.at > now.slice(0, 10))
    out.at = "Choose today or an earlier date.";
  return out;
}
