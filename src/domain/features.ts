import {
  firstResponse,
  grade,
  healthScore,
  isClosed,
  workflowOf,
  type HealthInputs,
} from "./admin";

/** Features added beyond the original product carry a "New" badge for 30 days. */
export function isNew(since: string, now: string) {
  const days = (new Date(now).getTime() - new Date(since).getTime()) / 86400000;
  return days >= 0 && days <= 30;
}

/** Sign-in is blocked after 5 failed attempts from this browser within 15 minutes. */
export function lockout(failures: number[], now: number) {
  const windowMs = 15 * 60000;
  const recent = failures.filter((t) => now - t < windowMs);
  const oldest = recent[0];
  const locked = recent.length >= 5 && oldest !== undefined;
  return {
    locked,
    recent,
    retryMinutes: locked ? Math.max(1, Math.ceil((windowMs - (now - oldest)) / 60000)) : 0,
  };
}

/** Headcount projection: each week adds expected fills (capped by open positions) and removes expected endings. */
export function forecast(input: {
  current: number;
  openPositions: number;
  weeklyFills: number;
  weeklyEndingRate: number;
  weeks?: number;
}) {
  let { current, openPositions } = input;
  const out: { week: number; value: number; fills: number; endings: number }[] = [];
  for (let week = 1; week <= (input.weeks ?? 6); week++) {
    const fills = Math.min(openPositions, input.weeklyFills);
    const endings = Math.round(current * input.weeklyEndingRate);
    openPositions -= fills;
    current = Math.max(0, current + fills - endings);
    out.push({ week, value: current, fills, endings });
  }
  return out;
}

export interface SlaTicket {
  kind: string;
  status: string;
  client?: string;
  assignee?: string;
  opened?: string;
  due?: string;
  responded?: string;
  closed?: string;
}
const hours = (from?: string, to?: string) =>
  from && to ? (new Date(to).getTime() - new Date(from).getTime()) / 3600000 : null;
const average = (values: (number | null)[]) => {
  const v = values.filter((x): x is number => x !== null);
  return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
};
/** Average first-response and resolution hours per group; null means no ticket in the group has that time. */
export function slaBy(tickets: SlaTicket[], key: "workflow" | "client" | "assignee", now: string) {
  const groups = new Map<string, SlaTicket[]>();
  for (const t of tickets) {
    const name =
      key === "workflow"
        ? workflowOf(t.kind)
        : key === "client"
          ? (t.client ?? "Unknown")
          : t.assignee || "Unassigned";
    groups.set(name, [...(groups.get(name) ?? []), t]);
  }
  return [...groups.entries()]
    .map(([name, list]) => {
      const answered = list.filter((t) => t.responded && t.due);
      return {
        name,
        tickets: list.length,
        firstResponse: average(list.map((t) => hours(t.opened, t.responded))),
        resolution: average(list.map((t) => hours(t.opened, t.closed))),
        onTime: answered.length
          ? Math.round(
              (answered.filter((t) => (t.responded ?? "") <= (t.due ?? "")).length /
                answered.length) *
                100,
            )
          : null,
        overdue: list.filter((t) => firstResponse(t, now) === "Overdue").length,
      };
    })
    .sort((a, b) => b.tickets - a.tickets);
}

export type AssistantPage =
  "terms" | "orders" | "invoices" | "headcount" | "requests" | "tickets" | "clients" | "users";
export interface AssistantAnswer {
  text: string;
  columns?: string[];
  rows?: (string | number)[][];
  chart?: { name: string; value: number }[];
  link?: { label: string; page: AssistantPage };
}
export interface AssistantContext {
  area: "portal" | "admin";
  associates: { name: string; status: string; location: string; shift: string; start: string }[];
  orders: { id: string; title: string; open: number; filled: number; days: number }[];
  invoices: { id: string; due: string; balance: number; status: string }[];
  tickets: (SlaTicket & { id: string; subject: string })[];
  endings: { name: string; value: number }[];
  clients: { name: string; health: HealthInputs; headcount: number | null }[];
  pendingUsers: { name: string; client: string }[];
  now: string;
}
/** Swap this for an LLM-backed engine later; the drawer only depends on this interface. */
export interface AssistantEngine {
  ask(question: string, ctx: AssistantContext): Promise<AssistantAnswer>;
}
const months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const monthNames = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const usd = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;
export const portalSuggestions = [
  "How many associates ended in November?",
  "Which orders are open 30+ days?",
  "Which invoices are past due?",
  "How many active associates do we have?",
];
export const adminSuggestions = [
  "Which requests are overdue?",
  "Which clients are at risk?",
  "Which requests are unassigned?",
  "Who has a pending invite?",
];
/** Deterministic intent matching over the workspace data. */
export function answer(question: string, ctx: AssistantContext): AssistantAnswer {
  const q = question.toLowerCase();
  const open = ctx.tickets.filter((t) => !isClosed(t.status));
  const ticketRows = (list: typeof ctx.tickets) =>
    list.slice(0, 8).map((t) => [t.id, t.subject, t.client ?? "", t.assignee || "Unassigned"]);
  if (ctx.area === "admin") {
    if (/overdue|late|sla|deadline/.test(q)) {
      const list = open.filter((t) => firstResponse(t, ctx.now) === "Overdue");
      return {
        text: list.length
          ? `${list.length} request${list.length === 1 ? " is" : "s are"} past the first-response deadline.`
          : "No requests are past the first-response deadline.",
        columns: ["Request", "Subject", "Client", "Owner"],
        rows: ticketRows(list),
        link: { label: "Open the Order workspace", page: "tickets" },
      };
    }
    if (/unassigned|no owner|nobody/.test(q)) {
      const list = open.filter((t) => !t.assignee);
      return {
        text: `${list.length} open request${list.length === 1 ? " has" : "s have"} no owner.`,
        columns: ["Request", "Subject", "Client", "Owner"],
        rows: ticketRows(list),
        link: { label: "Open the Order workspace", page: "tickets" },
      };
    }
    if (/risk|health|disengaged|churn/.test(q)) {
      const scored = ctx.clients.map((c) => ({ c, score: healthScore(c.health) }));
      const list = scored.filter((s) => s.score < 70);
      return {
        text: list.length
          ? `${list.length} client${list.length === 1 ? " scores" : "s score"} below 70 (grade C or lower).`
          : "Every client scores 70 or higher.",
        columns: ["Client", "Score", "Grade"],
        rows: scored.map((s) => [s.c.name, s.score, grade(s.score)]),
        link: { label: "Open clients", page: "clients" },
      };
    }
    if (/pending|invite/.test(q))
      return {
        text: `${ctx.pendingUsers.length} portal user${ctx.pendingUsers.length === 1 ? " has" : "s have"} a pending invite.`,
        columns: ["User", "Client"],
        rows: ctx.pendingUsers.map((u) => [u.name, u.client]),
        link: { label: "Open users", page: "users" },
      };
    if (/headcount|associates/.test(q))
      return {
        text: "Active associates by client.",
        columns: ["Client", "Headcount"],
        rows: ctx.clients.map((c) => [c.name, c.headcount ?? "Unavailable"]),
        link: { label: "Open clients", page: "clients" },
      };
    if (/ticket|question|request|open/.test(q)) {
      const by = new Map<string, number>();
      for (const t of open) by.set(t.client ?? "Unknown", (by.get(t.client ?? "Unknown") ?? 0) + 1);
      return {
        text: `${open.length} requests are open.`,
        chart: [...by.entries()].map(([name, value]) => ({ name, value })),
        link: { label: "Open the Order workspace", page: "tickets" },
      };
    }
    return {
      text: "I can answer questions about overdue or unassigned requests, client health, pending invites and headcount by client.",
    };
  }
  const active = ctx.associates.filter((a) => a.status === "Active");
  if (/end|term|left|leav|separat/.test(q)) {
    const index = months.findIndex((m) => q.includes(m));
    const row =
      index >= 0 ? ctx.endings.find((e) => months.indexOf(e.name.toLowerCase()) === index) : null;
    return {
      text:
        index < 0
          ? `Associate endings by month, ${ctx.endings[0]?.name ?? ""} to ${ctx.endings.at(-1)?.name ?? ""} 2026.`
          : row
            ? `${row.value} associates ended in ${monthNames[index]} 2026.`
            : `Ending data for ${monthNames[index]} is unavailable. History covers ${ctx.endings[0]?.name ?? ""} to ${ctx.endings.at(-1)?.name ?? ""} 2026.`,
      chart: ctx.endings,
      link: { label: "Open Terminations", page: "terms" },
    };
  }
  if (/order|requisition/.test(q)) {
    const days = Number(/(\d+)\s*\+?\s*days?/.exec(q)?.[1] ?? /(\d+)\+/.exec(q)?.[1] ?? 30);
    const list = ctx.orders.filter((o) => o.days >= days).sort((a, b) => b.days - a.days);
    return {
      text: `${list.length} of ${ctx.orders.length} orders have been open ${days} days or more.`,
      columns: ["Requisition", "Job title", "Open", "Days open"],
      rows: list.slice(0, 8).map((o) => [o.id, o.title, o.open, o.days]),
      link: { label: "Open Orders", page: "orders" },
    };
  }
  if (/invoice|past due|owe|balance|billing/.test(q)) {
    const list = ctx.invoices.filter((i) => i.status === "Past Due");
    return {
      text: list.length
        ? `${list.length} invoices are past due, totalling ${usd(list.reduce((a, i) => a + i.balance, 0))}.`
        : "No invoices are past due.",
      columns: ["Invoice", "Due", "Balance"],
      rows: list.slice(0, 8).map((i) => [i.id, i.due, usd(i.balance)]),
      link: { label: "Open Invoices", page: "invoices" },
    };
  }
  if (/fill/.test(q)) {
    const filled = ctx.orders.reduce((a, o) => a + o.filled, 0);
    const total = filled + ctx.orders.reduce((a, o) => a + o.open, 0);
    return {
      text: total
        ? `${filled} of ${total} requested positions are filled (${Math.round((filled / total) * 100)}%).`
        : "Fill rate is unavailable: there are no open orders.",
      link: { label: "Open Orders", page: "orders" },
    };
  }
  if (/repl|request|ticket|question|waiting/.test(q)) {
    const list = ctx.tickets.filter((t) => t.status === "Needs your reply");
    return {
      text: `${list.length} request${list.length === 1 ? " needs" : "s need"} your reply.`,
      columns: ["Request", "Subject"],
      rows: list.slice(0, 8).map((t) => [t.id, t.subject]),
      link: { label: "Open Requests & Questions", page: "requests" },
    };
  }
  if (/start|new hire|joined/.test(q)) {
    const month = ctx.now.slice(0, 7);
    const list = active.filter((a) => a.start.startsWith(month));
    return {
      text: `${list.length} associates started this month.`,
      columns: ["Associate", "Start"],
      rows: list.slice(0, 8).map((a) => [a.name, a.start]),
      link: { label: "Open Headcount", page: "headcount" },
    };
  }
  if (/headcount|how many|active|associates|shift|location/.test(q)) {
    const key = /shift/.test(q) ? "shift" : "location";
    const by = new Map<string, number>();
    for (const a of active) by.set(a[key], (by.get(a[key]) ?? 0) + 1);
    return {
      text: `${active.length} associates are active, shown by ${key}.`,
      chart: [...by.entries()].map(([name, value]) => ({ name, value })),
      link: { label: "Open Headcount", page: "headcount" },
    };
  }
  return {
    text: "I can answer questions about headcount, associate endings by month, open orders, past-due invoices, fill rate and requests that need your reply.",
  };
}
export const localEngine: AssistantEngine = {
  ask: async (question, ctx) => answer(question, ctx),
};
