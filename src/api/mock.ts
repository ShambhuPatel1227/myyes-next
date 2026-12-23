import type { JobDraft } from "@/domain/job-draft";
import { queryOptions } from "@tanstack/react-query";
import { futureTickets } from "./future-comp";
import { seedOrders, type OrderRequest } from "./orders-mock";
import { responseDue } from "@/domain/response-time";
export interface Associate {
  id: string;
  name: string;
  position: string;
  department: string;
  shift: string;
  pay: number;
  bill: number;
  start: string;
  location: string;
  hours: number;
  /** Active, Scheduled (placed, not started yet) or Termed. */
  status: string;
  /** Set for Future Comp; the first sample clients share one list. */
  client?: string;
  /** Recent hours a week. When set, `hours` is the total billed on this assignment. */
  weekly?: number;
  /** Avionté job order the associate is placed on. */
  order?: string;
}
export interface Order {
  id: string;
  title: string;
  open: number;
  filled: number;
  days: number;
  date: string;
  shift: string;
  location?: string;
}
export interface Ticket {
  id: string;
  subject: string;
  kind: string;
  status: string;
  date: string;
  message: string;
  author: string;
  client?: string;
  priority?: string;
  assignee?: string;
  opened?: string;
  due?: string;
  responded?: string;
  closed?: string;
  order?: { positions: number; shift: string };
  /** New orders only: the submitted order fields, site and when staff began waiting on the client. */
  request?: OrderRequest;
  location?: string;
  waitingSince?: string;
  version?: number;
  events?: TicketEvent[];
  workers?: TicketWorker[];
  corrections?: { field: string; from: string; to: string; by: string; at: string }[];
  deliveries?: { channel: string; to: string; status: string; at: string }[];
  orderNumber?: string;
  /** Associate requests: the kind of change asked for (e.g. "Removal Request"). */
  changeType?: string;
  /** Questions: the category chosen when asking. */
  category?: string;
  /** Questions raised from Invoices or an order page: what they refer to. */
  context?: { type: string; invoice?: string; line?: string; details?: string; order?: string };
  /** Associate and named-worker requests: the extra answers given, by label, in form order. */
  answers?: [string, string][];
  /** The submission identifier and body, so a repeated submit returns the saved ticket. */
  submission?: { key: string; payload: string };
  /** Staff changes to the pre-filled Avionté job order, until it is approved. */
  draft?: Partial<JobDraft>;
  /** Headcount changes: the job order, its number before, and the number asked for. */
  headcount?: { order: string; from: number; to: number; stopPostings?: boolean };
  /** Removals from a job order: whose assignments end (associate ids) and how many are replaced. */
  release?: { order: string; associates: string[]; replace: number };
  /** Big orders: the client's own approval. YES sees the order only once it is approved. */
  approval?: {
    state: "waiting" | "approved" | "declined";
    limit: number;
    by?: string;
    at?: string;
    comment?: string;
  };
  /** Conversions to hire: the associate (id) the client wants to hire. */
  conversion?: { associate: string };
  /** Steps ticked on the staff checklist. */
  checks?: string[];
  disposition?: string;
  referred?: boolean;
}
export interface TicketEvent {
  at: string;
  by: string;
  staff: boolean;
  public: boolean;
  type: string;
  text: string;
}
export interface TicketWorker {
  name: string;
  outcome?: import("@/domain/admin").WorkerOutcome;
  placement?: string;
}
/** The demo's fixed "now": Dec 10, 2026, 10:00 AM Mountain Time. */
export const NOW = "2026-12-10T17:00:00Z";
const hoursAfter = (iso: string, h: number) =>
  new Date(new Date(iso).getTime() + h * 3600000).toISOString();
export interface Invoice {
  id: string;
  date: string;
  due: string;
  amount: number;
  balance: number;
  status: string;
}
const first = [
  "Sofia",
  "James",
  "Olivia",
  "Mateo",
  "Amelia",
  "Ethan",
  "Isabella",
  "Lucas",
  "Mia",
  "Noah",
  "Harper",
  "Elijah",
  "Evelyn",
  "Benjamin",
  "Aria",
  "Henry",
  "Camila",
  "Alexander",
  "Abigail",
  "Daniel",
];
const last = [
  "Martinez",
  "Wilson",
  "Anderson",
  "Garcia",
  "Thompson",
  "Clark",
  "Lewis",
  "Robinson",
  "Walker",
  "Young",
  "Allen",
  "King",
  "Wright",
  "Scott",
  "Torres",
  "Nguyen",
  "Hill",
  "Green",
  "Baker",
  "Adams",
];
const positions = [
  "Machine Operator",
  "Packer",
  "Forklift Operator",
  "Material Handler",
  "Line Lead",
  "Quality Inspector",
  "Sanitation Tech",
];
export const associates: Associate[] = Array.from({ length: 180 }, (_, i) => ({
  id: `B-${104233 + i}`,
  name: `${first[i % 20]} ${last[(i * 7 + Math.floor(i / 20)) % 20]}`,
  position: positions[i % 7] ?? "Packer",
  department: ["Production", "Warehouse", "Quality", "Sanitation"][i % 4] ?? "Production",
  shift: ["1st Shift", "2nd Shift", "3rd Shift"][i % 3] ?? "1st Shift",
  pay: 16 + (i % 9),
  bill: Math.round((16 + (i % 9)) * 1.42 * 100) / 100,
  start: `2026-${String(2 + (i % 11)).padStart(2, "0")}-${String(1 + (i % 9)).padStart(2, "0")}`,
  location: i % 4 === 0 ? "Ogden Plant" : "Salt Lake City DC",
  hours: Math.round((24 + (i % 31)) * 12.5),
  status: i < 164 ? "Active" : "Termed",
}));
export const orders: Order[] = Array.from({ length: 14 }, (_, i) => ({
  id: i === 0 ? "990101" : `${990102 + i}`,
  title: i === 0 ? "Demo Packaging Associate" : (positions[(i + 1) % 7] ?? "Packer"),
  open: i === 0 ? 2 : 3 + (i % 7),
  filled: i === 0 ? 0 : 1 + (i % 4),
  days: 8 + i * 4,
  date: `2026-11-${String(4 + i).padStart(2, "0")}`,
  shift: ["1st Shift", "2nd Shift", "3rd Shift"][i % 3] ?? "1st Shift",
}));
export const invoices: Invoice[] = Array.from({ length: 60 }, (_, i) => ({
  id: `INV-${260841 + i}`,
  date: `2026-${String(5 + (i % 8)).padStart(2, "0")}-${String(1 + (i % 27)).padStart(2, "0")}`,
  due:
    i === 3
      ? "Unavailable"
      : `2026-${String(5 + (i % 8)).padStart(2, "0")}-${String(1 + (i % 27)).padStart(2, "0")}`,
  amount: i === 6 ? -450 : 7850 + i * 137,
  balance: i < 12 ? 7850 + i * 137 : 0,
  status:
    i === 3
      ? "Due date unavailable"
      : i === 6
        ? "Credit"
        : i < 7
          ? "Past Due"
          : i < 12
            ? "Current"
            : "Paid",
}));
/** Subject and message of each sample request, matching its type. Every fourth one is an order. */
const asks: Record<number, [string, string]> = {
  0: [
    "Invoice billing clarification",
    "Could you confirm the overtime hours on our latest invoice?",
  ],
  2: [
    "Schedule change for Sofia Martinez",
    "Please move Sofia to the 6:00 start for the next two weeks.",
  ],
  3: ["Request returning associates", "Both worked with us in the fall and know the line."],
  4: ["Pay rates for the new year", "Do our pay rates change in January?"],
  6: ["Remove River S. from 2nd shift", "Please end this assignment on Friday."],
  7: [
    "Additional packers for 2nd shift",
    "We need additional coverage for the upcoming production run.",
  ],
  8: ["Start date for the packer order", "When will the new packers start?"],
  10: ["Hire Sofia Martinez permanently", "We would like to bring Sofia on to our own payroll."],
  11: ["Holiday staffing coverage", "We would like this crew for the holiday week."],
  12: ["Office hours over the holidays", "Is the branch open on December 24?"],
  14: ["Move River S. to 1st shift", "Please move River to 1st shift from Monday."],
  15: ["Request returning associates", "Both worked well with our line lead last month."],
  16: ["Headcount by shift", "How many associates do we have on 2nd shift this week?"],
  18: ["Remove Sofia Martinez from packing", "The packing project is finished."],
  19: ["Weekend crew request", "We would like this crew for the Saturday run."],
};
const otherTickets: Ticket[] = Array.from({ length: 20 }, (_, i) => ({
  id: `${["Q", "ORD", "AR", "WR"][i % 4]}-${1042 + i}`,
  subject: asks[i]?.[0] ?? "Staffing question",
  kind: ["Question", "New order", "Associate request", "Named workers"][i % 4] ?? "Question",
  status:
    i === 12
      ? "Resolved"
      : (["Needs your reply", "YES is reviewing", "Waiting on YES", "Received", "Closed"][i % 5] ??
        "Received"),
  date: `Dec ${10 - (i % 9)}, 2026`,
  message: asks[i]?.[1] ?? "",
  author: i % 2 ? "Jordan Lee" : "Dana Whitfield",
  client: i % 5 === 4 ? "Bluebird Home Goods" : "Northwind Packaging Co.",
  priority: ["normal", "high", "normal", "urgent", "low"][i % 5] ?? "normal",
  assignee: i % 3 === 0 ? "Marcus Bell" : i % 3 === 1 ? "Sam Okafor" : "",
  ...ticketTiming(i),
  version: 1,
  events: staffReply(i),
  ...(i % 4 === 0
    ? { category: ["Billing", "Headcount", "General", "Orders", "Wages"][i % 5] }
    : {}),
  ...(i % 4 === 2 || i % 4 === 3 ? { location: "Salt Lake City DC" } : {}),
  ...(i % 4 === 2
    ? {
        changeType:
          i === 6 || i === 18
            ? "Removal Request"
            : i === 10
              ? "Conversion to Hire"
              : "Schedule Change",
      }
    : {}),
  ...(i % 4 === 3
    ? {
        workers:
          i === 7
            ? [
                { name: "River S.", outcome: "unavailable" as const },
                { name: "Sofia Martinez", outcome: "declined" as const },
              ]
            : [{ name: "River S." }, { name: "Sofia Martinez" }],
      }
    : {}),
  deliveries: [
    {
      channel: "Email",
      to: "account_manager@example.test",
      status: i === 5 ? "Failed" : "Delivered",
      at: ticketTiming(i).opened,
    },
  ],
}));
/** Orders are seeded separately so every lifecycle stage is covered. */
export const seedTickets: Ticket[] = [
  ...otherTickets.filter((t) => t.kind !== "New order"),
  ...seedOrders,
  ...futureTickets,
];
/** The first YES reply on answered sample tickets. */
function staffReply(i: number): TicketEvent[] {
  const t = ticketTiming(i);
  const by = i % 3 === 0 ? "Marcus Bell" : i % 3 === 1 ? "Sam Okafor" : "Priya Nand";
  if (!t.responded) return [];
  return [
    {
      at: t.responded,
      by,
      staff: true,
      public: true,
      type: "Reply",
      text:
        i % 5 === 0 && i > 0
          ? "Thanks for reaching out. Could you share the dates you have in mind so we can confirm?"
          : i === 0
            ? "Thanks for reaching out. Could you share the week ending date and the associate's name so we can confirm the hours?"
            : "Thanks for reaching out. We're reviewing this with your branch team and will follow up here.",
    },
  ];
}
function ticketTiming(i: number) {
  const opened = `2026-12-${String(10 - (i % 9)).padStart(2, "0")}T15:15:00Z`;
  const answered = i % 5 !== 3 && i !== 19;
  return {
    opened,
    ...(i === 7 ? {} : { due: responseDue(opened) }),
    ...(answered ? { responded: hoursAfter(opened, i === 12 ? 30 : 1.5) } : {}),
    ...(i % 5 === 4 ? { closed: hoursAfter(opened, 9 + i * 2) } : {}),
  };
}
export interface Workspace {
  associates: Associate[];
  orders: Order[];
  invoices: Invoice[];
  tickets: Ticket[];
}
export const workspaceOptions = queryOptions({
  queryKey: ["workspace"],
  queryFn: async (): Promise<Workspace> => {
    await new Promise((resolve) => setTimeout(resolve, 280));
    return { associates, orders, invoices, tickets: seedTickets };
  },
  staleTime: 300000,
});
