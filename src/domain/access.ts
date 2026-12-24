import type { Associate, Ticket } from "@/api/mock";
import type { Requisition } from "@/api/orders-mock";
import { can, type User } from "./myyes";
import { PAGE_ACCESS_GROUPS, PAGE_ACCESS_KEYS } from "./settings";

/** What each client role is for, shown where a role is chosen. */
export const CLIENT_ROLES = [
  ["HR Director", "Everything for their sites, including users and approvals"],
  ["Site Manager", "Everything except Settings and Invoices"],
  ["Supervisor", "Orders, requests, headcount and safety reports"],
  ["Finance", "Invoices only"],
] as const;

/** The first page a person may open: the dashboard, or for Finance the invoices. */
export function portalHome(user: User) {
  const key = PAGE_ACCESS_KEYS.find((k) => can(user, k)) ?? "dashboard";
  return { key, path: `/portal/${key.replaceAll("_", "-")}` };
}

/** The text of a link back to that page, or null when the person cannot open any page. */
export function backToHome(user: User) {
  const { key, path } = portalHome(user);
  if (!can(user, key)) return null;
  const name = PAGE_ACCESS_GROUPS.flatMap((g) => g.pages).find(([k]) => k === key)?.[1];
  return { path, label: key === "dashboard" ? "Back to my dashboard" : `Back to ${name}` };
}

interface Records {
  tickets: Ticket[];
  reqs: Requisition[];
  associates: Associate[];
}
/** The site a record belongs to, from its number: JO-48177, ORD-1085, AR-1061, B-205107. */
export function siteOfId(id: string, company: string, data: Records): string | null {
  const key = id.trim().toUpperCase();
  const ticket = data.tickets.find((t) => t.id === key && t.client === company);
  if (ticket) return ticket.location ?? null;
  const job = data.reqs.find((r) => r.id === key.replace(/^JO-/, "") && r.client === company);
  if (job) return job.location;
  return data.associates.find((a) => a.id === key && a.client === company)?.location ?? null;
}

/** The site a portal link points at: its location filter, its order page, or the record it opens. */
export function siteOfLink(
  path: string,
  search: { location?: string | undefined } & Partial<
    Record<"ticket" | "intake" | "requisition" | "associate", string | undefined>
  >,
  company: string,
  sites: string[],
  data: Records,
): string[] {
  const order = /^\/portal\/orders\/([^/]+)/.exec(path)?.[1];
  const ids = [order, search.ticket, search.intake, search.requisition, search.associate];
  const found = ids.map((id) => (id ? siteOfId(decodeURIComponent(id), company, data) : null));
  return [search.location, ...found].filter((s): s is string => Boolean(s && sites.includes(s)));
}

/** Whether a message names a record at a site the person may not see. */
export const namesOtherSite = (
  text: string,
  company: string,
  allowed: string[] | null,
  data: Records,
) =>
  allowed !== null &&
  (text.match(/\b(?:JO|ORD|AR|WR|Q)-\d+/g) ?? []).some((id) => {
    const site = siteOfId(id, company, data);
    return site !== null && !allowed.includes(site);
  });
