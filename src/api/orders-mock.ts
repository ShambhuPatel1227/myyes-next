import { queryOptions } from "@tanstack/react-query";
import type { Ticket, TicketEvent } from "./mock";
import { responseDue } from "@/domain/response-time";

export const orderTypes = ["Seasonal", "Short Term", "Temp to Perm", "Direct Hire"] as const;
/** What the client submitted with a new order. Lives on the ORD ticket, not in a second record. */
export interface OrderRequest {
  positions: number;
  department: string;
  pay: string;
  line: string;
  supervisor: string;
  shift: string;
  schedule: string;
  type: string;
  start: string;
  end?: string;
  instructions: string;
  notes: string;
  /** Plain answer to "Any requirements?", e.g. background check or drug test. */
  requirements?: string;
  requesterEmail: string;
  replacementFor?: string;
  /** The job order whose people this order replaces. */
  source?: string;
  /** Set when myYES raised it by itself: the associate whose assignment ended. */
  auto?: string;
}
export const candidateStatuses = [
  "Sourcing",
  "Nominated / In Process",
  "Selection / Next Steps",
  "Placed",
  "Started",
  "Completed / Ended",
  "Declined / Dropped",
] as const;
export const activityLabels = [
  "Web Applied",
  "AI Screened",
  "Nominated",
  "Selection Signals",
  "Placed",
  "Started",
] as const;
export interface Candidate {
  name: string;
  status: string;
  source: string;
  since: string;
  outcome?: string;
}
export const jobStatuses = [
  "Open",
  "Pending",
  "On Hold",
  "Closed",
  "Canceled",
  "Customer Filled",
] as const;
export type JobStatus = (typeof jobStatuses)[number];
/** An order as the staffing system (Avionté) holds it. Staff actions update it (simulated). */
export interface Requisition {
  id: string;
  client: string;
  location: string;
  title: string;
  positions: number;
  filled: number;
  opened: string;
  start: string;
  type: string;
  shift: string;
  /** Avionté job status when it is not simply open. Filled jobs close while people keep working. */
  job?: JobStatus;
  /** "Keep this order filled" is on: the name of the person who turned it on. */
  keepFilled?: string;
  /** Set when staff stopped the job postings in Avionté. */
  postings?: "Stopped";
  /** The requisition has ended: it leaves the client's order list. */
  closed?: string;
  /** Raised with the branch directly: there is no portal request behind it. */
  direct?: boolean;
  candidates: Candidate[];
  activity: Record<string, number>;
  avgDaysToNominate: number | null;
  sourceUpdated: string;
  checked: string;
  fills: { at: string; text: string }[];
}

const NN = "Northwind Packaging Co.";
const BB = "Bluebird Home Goods";
const SLC = "Salt Lake City DC";
const OGD = "Ogden Plant";
const BBW = "Bluebird Warehouse";
const people = [
  "River S.",
  "Jordan P.",
  "Casey M.",
  "Avery T.",
  "Morgan L.",
  "Quinn R.",
  "Skyler D.",
  "Reese B.",
  "Emerson K.",
  "Harley W.",
  "Rowan F.",
  "Sage N.",
];
const sources = ["Web application", "Referral", "Returning associate", "Job fair"];
const at = (day: string, hour = 15) => `2026-${day}T${String(hour).padStart(2, "0")}:15:00Z`;
const plus = (iso: string, hours: number) =>
  new Date(new Date(iso).getTime() + hours * 3600000).toISOString();

function req(
  id: string,
  client: string,
  location: string,
  title: string,
  positions: number,
  opened: string,
  start: string,
  type: string,
  statuses: string[],
  extra: Partial<Requisition> = {},
): Requisition {
  const n = (s: string) => statuses.filter((x) => x === s).length;
  const filled = n("Started");
  const candidates = statuses.map((status, i) => ({
    name: people[(i + Number(id.slice(-1))) % people.length] ?? "River S.",
    status,
    source: sources[i % sources.length] ?? "Referral",
    since: `2026-12-${String(2 + (i % 8)).padStart(2, "0")}`,
    ...(status === "Started"
      ? { outcome: "Working" }
      : status === "Declined / Dropped"
        ? { outcome: "Withdrew" }
        : {}),
  }));
  if (id === "990101" && candidates[0]) candidates[0].name = "River S.";
  return {
    id,
    client,
    location,
    title,
    positions,
    filled,
    opened,
    start,
    type,
    shift: "1st Shift",
    candidates,
    activity: {
      "Web Applied": statuses.length ? statuses.length * 3 + 2 : 0,
      "AI Screened": statuses.length * 2,
      Nominated: statuses.length,
      "Selection Signals": n("Selection / Next Steps") + n("Placed") + filled,
      Placed: n("Placed") + filled,
      Started: filled,
    },
    avgDaysToNominate: statuses.length ? 2 + (Number(id.slice(-1)) % 4) : null,
    sourceUpdated: "2026-12-10T13:00:00Z",
    checked: "2026-12-10T16:30:00Z",
    fills: candidates
      .filter((c) => c.status === "Started")
      .map((c) => ({ at: `${c.since}T16:00:00Z`, text: `${c.name} started.` })),
    ...extra,
  };
}
const S = "Started";
const N = "Nominated / In Process";
const X = "Selection / Next Steps";
const P = "Placed";
export const requisitions: Requisition[] = [
  req(
    "990101",
    NN,
    SLC,
    "Demo Packaging Associate",
    2,
    "2026-11-04",
    "2026-12-21",
    "Temp to Perm",
    [N],
  ),
  req("990201", NN, SLC, "Material Handler", 4, "2026-12-08", "2026-12-28", "Short Term", []),
  req("990202", NN, OGD, "Machine Operator", 2, "2026-12-09", "2027-01-04", "Temp to Perm", []),
  req("990203", NN, OGD, "Packer", 5, "2026-11-24", "2026-12-16", "Seasonal", [N, N, "Sourcing"]),
  req("990204", NN, SLC, "Forklift Operator", 4, "2026-11-30", "2026-12-11", "Temp to Perm", [
    S,
    S,
    P,
    N,
  ]),
  req("990205", NN, SLC, "Sanitation Tech", 3, "2026-12-01", "2026-12-18", "Short Term", [S, X, N]),
  req("990206", NN, OGD, "Quality Inspector", 2, "2026-11-20", "2026-12-07", "Direct Hire", [
    S,
    S,
    "Declined / Dropped",
  ]),
  req("990207", NN, SLC, "Machine Operator", 5, "2026-11-12", "2026-12-01", "Temp to Perm", [
    S,
    S,
    S,
    S,
    S,
  ]),
  req(
    "990208",
    NN,
    SLC,
    "Packer",
    8,
    "2026-10-20",
    "2026-11-09",
    "Seasonal",
    [S, S, S, S, S, S, S, S],
    {
      closed: "2026-12-07T18:00:00Z",
    },
  ),
  req("990301", BB, BBW, "Packer", 6, "2026-10-01", "2026-12-14", "Seasonal", [N, "Sourcing"]),
  req("990302", BB, BBW, "Line Lead", 2, "2026-11-28", "2026-12-15", "Direct Hire", [S, X], {
    sourceUpdated: "2026-12-08T13:00:00Z",
    checked: "2026-12-08T16:30:00Z",
  }),
  req(
    "990303",
    BB,
    BBW,
    "Material Handler",
    3,
    "2026-10-12",
    "2026-11-02",
    "Short Term",
    [S, S, S],
    {
      closed: "2026-12-04T18:00:00Z",
    },
  ),
  req("990209", NN, SLC, "Shipping Clerk", 2, "2026-12-02", "2026-12-17", "Temp to Perm", [S, N], {
    direct: true,
  }),
  req("990210", NN, OGD, "Maintenance Helper", 1, "2026-12-07", "2026-12-22", "Short Term", [], {
    direct: true,
  }),
  req("990304", BB, BBW, "Receiving Associate", 3, "2026-12-03", "2026-12-19", "Seasonal", [N, N], {
    direct: true,
  }),
  // Open in Avionté and not yet linked: staff can record these numbers on an order in review.
  req("990211", NN, SLC, "Machine Operator", 3, "2026-12-10", "2026-12-12", "Temp to Perm", [
    N,
    "Sourcing",
  ]),
  req("990212", NN, OGD, "Quality Inspector", 2, "2026-12-10", "2026-12-29", "Direct Hire", []),
  req("990305", BB, BBW, "Sanitation Tech", 2, "2026-12-10", "2026-12-30", "Short Term", []),
  req("990199", NN, SLC, "Packer", 2, "2026-09-01", "2026-09-14", "Seasonal", [S, S], {
    closed: "2026-10-30T18:00:00Z",
  }),
];
export const requisitionsOptions = queryOptions({
  queryKey: ["requisitions"],
  queryFn: async (): Promise<Requisition[]> => {
    await new Promise((resolve) => setTimeout(resolve, 280));
    return requisitions;
  },
  staleTime: 300000,
});

const departments = ["Production", "Warehouse", "Quality", "Sanitation"];
const event = (
  atIso: string,
  by: string,
  type: string,
  text: string,
  isPublic = true,
  staff = true,
): TicketEvent => ({ at: atIso, by, staff, public: isPublic, type, text });
interface Seed {
  status: string;
  opened: string;
  /** When intake closed, if not the usual few hours after it opened. */
  closedAt?: string;
  assignee?: string;
  priority?: string;
  type?: string;
  start?: string;
  number?: string;
  waitingSince?: string;
  delivery?: string;
  author?: string;
  replacementFor?: string;
  reason?: string;
}
/** Build a sample portal order with its timeline. */
export function ord(
  n: number,
  client: string,
  location: string,
  subject: string,
  positions: number,
  s: Seed,
): Ticket {
  const author =
    s.author ?? (client === NN ? (n % 2 ? "Jordan Lee" : "Dana Whitfield") : "Avery Stone");
  const email =
    author === "Jordan Lee"
      ? "client-viewer@example.test"
      : author === "Dana Whitfield"
        ? "client-admin@example.test"
        : `${author.replace(" ", ".")}@example.test`.toLowerCase();
  const branch =
    client === NN
      ? "account_manager@example.test"
      : client === BB
        ? "ogden.branch@example.test"
        : "orders-valley@example.test";
  const closedAt = s.closedAt ?? plus(s.opened, s.number ? 6 : 5);
  const who = s.assignee ?? "";
  const claimedAt = plus(s.opened, 2);
  const events: TicketEvent[] = [];
  if (who) events.push(event(claimedAt, who, "Claimed", `${who} is reviewing your order.`));
  if (s.waitingSince)
    events.push(
      event(
        s.waitingSince,
        who,
        "Information requested",
        "Please confirm the pay rate and the first-day reporting time so we can enter this order.",
      ),
    );
  if (s.status === "Waiting on YES")
    events.push(
      event(
        plus(s.opened, 20),
        author,
        "Reply",
        "Pay rate is confirmed at $19.50. First day starts at 6:00 AM.",
        true,
        false,
      ),
    );
  if (s.number)
    events.push(
      event(
        closedAt,
        who,
        "Order recorded",
        `Avionté order JO-${s.number} recorded. Intake closed.`,
      ),
    );
  if (s.reason) events.push(event(plus(s.opened, 5), who || "Marcus Bell", s.status, s.reason));
  const closed = s.number || s.reason ? closedAt : undefined;
  return {
    id: `ORD-${n}`,
    subject,
    kind: "New order",
    status: s.status,
    date: new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/Denver",
    }).format(new Date(s.opened)),
    message: `We need ${positions} ${subject.toLowerCase().replace(/ associates?$/, "")} associate${positions === 1 ? "" : "s"} for ${location}.`,
    author,
    client,
    location,
    priority: s.priority ?? "normal",
    assignee: who,
    opened: s.opened,
    due: responseDue(s.opened),
    ...(who ? { responded: claimedAt } : {}),
    ...(closed ? { closed } : {}),
    ...(s.number ? { orderNumber: s.number } : {}),
    ...(s.waitingSince ? { waitingSince: s.waitingSince } : {}),
    order: { positions, shift: ["1st Shift", "2nd Shift", "3rd Shift"][n % 3] ?? "1st Shift" },
    request: {
      positions,
      department: departments[n % 4] ?? "Production",
      pay: `$${17 + (n % 6)}.50 per hour`,
      line: `Line ${1 + (n % 5)}`,
      supervisor: ["Pat Molina", "Chris Vance", "Lee Arroyo"][n % 3] ?? "Pat Molina",
      shift: ["1st Shift", "2nd Shift", "3rd Shift"][n % 3] ?? "1st Shift",
      schedule: n % 2 ? "Mon–Fri, 6:00 AM – 2:30 PM" : "Mon–Thu, 4:00 PM – 2:30 AM",
      type: s.type ?? orderTypes[n % 4] ?? "Seasonal",
      start: s.start ?? "2026-12-21",
      ...(n % 3 === 0 ? { end: "2027-03-26" } : {}),
      instructions: "Steel-toe footwear required. Report to the front security desk.",
      notes: n % 4 === 0 ? "Bilingual (English/Spanish) preferred." : "",
      requesterEmail: email,
      ...(s.replacementFor ? { replacementFor: s.replacementFor } : {}),
    },
    version: 1,
    events,
    deliveries: [
      {
        channel: "Email",
        to: branch,
        status: s.delivery ?? "Delivered",
        at: s.opened,
      },
      { channel: "Email", to: email, status: "Delivered", at: s.opened },
    ],
  };
}
const M = "Marcus Bell";
const SAM = "Sam Okafor";
/** Portal orders at every stage. The demo's "now" is Dec 10, 2026, 10:00 AM Mountain Time. */
export const seedOrders: Ticket[] = [
  ord(1101, NN, SLC, "Packers for 2nd shift", 6, { status: "Received", opened: at("12-10") }),
  ord(1102, NN, OGD, "Forklift Operator", 2, {
    status: "Received",
    opened: at("12-09"),
    priority: "urgent",
  }),
  ord(1103, BB, BBW, "Material Handler", 4, { status: "Received", opened: at("12-10", 14) }),
  ord(1104, NN, SLC, "Line Lead", 1, {
    status: "Received",
    opened: at("12-10", 16),
    delivery: "Failed",
    priority: "high",
  }),
  ord(1105, NN, SLC, "Machine Operator", 3, {
    status: "YES is reviewing",
    opened: at("12-08"),
    assignee: M,
    start: "2026-12-12",
    type: "Temp to Perm",
    priority: "high",
  }),
  ord(1106, NN, OGD, "Quality Inspector", 2, {
    status: "Waiting on YES",
    opened: at("12-07"),
    assignee: M,
    type: "Direct Hire",
    replacementFor: "AR-1060",
  }),
  ord(1107, BB, BBW, "Sanitation Tech", 2, {
    status: "YES is reviewing",
    opened: at("12-09", 17),
    assignee: SAM,
    delivery: "Recipient missing",
  }),
  ord(1108, NN, SLC, "Holiday packers", 10, {
    status: "Needs your reply",
    opened: at("12-03"),
    assignee: M,
    waitingSince: at("12-05"),
    type: "Seasonal",
  }),
  ord(1109, NN, OGD, "Packer", 3, {
    status: "Needs your reply",
    opened: at("12-08", 18),
    assignee: M,
    waitingSince: at("12-09"),
  }),
  ord(1110, BB, BBW, "Forklift Operator", 1, {
    status: "Needs your reply",
    opened: at("12-04"),
    assignee: SAM,
    waitingSince: at("12-06"),
  }),
  ord(1111, NN, SLC, "Material Handler", 4, {
    status: "Intake closed",
    opened: at("12-08", 14),
    assignee: M,
    number: "990201",
    start: "2026-12-28",
    type: "Short Term",
  }),
  ord(1112, NN, OGD, "Machine Operator", 2, {
    status: "Intake closed",
    opened: at("12-09", 14),
    assignee: M,
    number: "990202",
    start: "2027-01-04",
  }),
  ord(1090, NN, SLC, "Demo Packaging Associate", 2, {
    status: "Intake closed",
    opened: at("11-04"),
    assignee: M,
    number: "990101",
    type: "Temp to Perm",
    author: "Dana Whitfield",
  }),
  ord(1091, NN, OGD, "Packer", 5, {
    status: "Intake closed",
    opened: at("11-24"),
    assignee: M,
    number: "990203",
    start: "2026-12-16",
    type: "Seasonal",
  }),
  ord(1092, BB, BBW, "Packer", 6, {
    status: "Intake closed",
    opened: at("10-01"),
    assignee: SAM,
    number: "990301",
    start: "2026-12-14",
    type: "Seasonal",
  }),
  ord(1093, NN, SLC, "Forklift Operator", 4, {
    status: "Intake closed",
    opened: at("11-30"),
    assignee: M,
    number: "990204",
    start: "2026-12-11",
    type: "Temp to Perm",
    priority: "high",
  }),
  ord(1094, NN, SLC, "Sanitation Tech", 3, {
    status: "Intake closed",
    opened: at("12-01"),
    assignee: M,
    number: "990205",
    start: "2026-12-18",
    type: "Short Term",
  }),
  ord(1095, BB, BBW, "Line Lead", 2, {
    status: "Intake closed",
    opened: at("11-28"),
    assignee: SAM,
    number: "990302",
    start: "2026-12-15",
    type: "Direct Hire",
  }),
  ord(1096, NN, OGD, "Quality Inspector", 2, {
    status: "Intake closed",
    opened: at("11-20"),
    assignee: M,
    number: "990206",
    start: "2026-12-07",
    type: "Direct Hire",
  }),
  ord(1097, NN, SLC, "Machine Operator", 5, {
    status: "Intake closed",
    opened: at("11-12"),
    assignee: M,
    number: "990207",
    start: "2026-12-01",
    type: "Temp to Perm",
  }),
  ord(1098, NN, SLC, "Packer", 8, {
    status: "Intake closed",
    opened: at("10-20"),
    assignee: M,
    number: "990208",
    start: "2026-11-09",
    type: "Seasonal",
  }),
  ord(1099, BB, BBW, "Material Handler", 3, {
    status: "Intake closed",
    opened: at("10-12"),
    assignee: SAM,
    number: "990303",
    start: "2026-11-02",
    type: "Short Term",
  }),
  ord(1100, NN, OGD, "Temporary janitorial cover", 2, {
    status: "Declined",
    opened: at("12-02"),
    assignee: M,
    reason:
      "YES does not staff janitorial roles at this site. Your account manager will suggest a partner.",
  }),
  ord(1089, NN, SLC, "Weekend packers", 4, {
    status: "Cancelled",
    opened: at("11-18"),
    assignee: M,
    reason: "Cancelled at your request: the weekend run was moved to January.",
  }),
];
