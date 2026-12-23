import { responseDue } from "./response-time";
import type { Associate, Invoice, Ticket } from "@/api/mock";
import { SUBMISSION_KEY } from "./order-intake";

/** Ask a question rules (inventory: questions.html, portal_routes.submit_question). */

export const QUESTION_CATEGORIES = [
  "Billing",
  "Headcount",
  "Orders",
  "Staffing Request",
  "Wages",
  "General",
];
export const QUESTION_HELD =
  "This request type is unavailable until location-specific notification ownership is configured. Contact your YES representative.";
export const QUESTION_SENT = "Your question has been submitted. We will respond shortly.";

export interface ChargeLine {
  rowId: string;
  employee: string;
  weekEnding: string;
  jobTitle: string;
  hours: number;
  amount: number;
}

/** Charge lines for an invoice: three to five associates, amounts adding up to the invoice. */
export function invoiceLines(inv: Invoice, people: Associate[]): ChargeLine[] {
  const n = Number(inv.id.replace(/\D/g, "")) || 0;
  const count = 3 + (n % 3);
  const share = Math.round((inv.amount / count) * 100) / 100;
  return Array.from({ length: count }, (_, k) => {
    const a = people.length ? people[(n * 7 + k * 13) % people.length] : undefined;
    const week = new Date(`${inv.date}T12:00:00Z`);
    week.setUTCDate(week.getUTCDate() - 7 * (k % 2));
    return {
      rowId: `${inv.id}-L${k + 1}`,
      employee: a?.name ?? `Associate ${k + 1}`,
      weekEnding: week.toISOString().slice(0, 10),
      jobTitle: a?.position ?? "General Labor",
      hours: 32 + ((n + k) % 9),
      amount: k === count - 1 ? Math.round((inv.amount - share * (count - 1)) * 100) / 100 : share,
    };
  });
}

interface Ref {
  invoice_number?: unknown;
  invoice_date?: unknown;
  amount?: unknown;
  balance?: unknown;
  row_id?: unknown;
  employee?: unknown;
  week_ending?: unknown;
  job_title?: unknown;
  hours?: unknown;
}
/** The context reference from the URL or form: JSON text or an already-parsed object. */
export function parseRef(ref: unknown): Ref | null {
  if (ref && typeof ref === "object" && !Array.isArray(ref)) return ref as Ref;
  if (typeof ref !== "string" || !ref.trim()) return null;
  try {
    const v: unknown = JSON.parse(ref);
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Ref) : null;
  } catch {
    return null;
  }
}
const text = (v: unknown) => (typeof v === "string" || typeof v === "number" ? String(v) : "");
const money = (v: number) =>
  v.toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

function matchLine(ref: Ref, lines: ChargeLine[]) {
  const row = text(ref.row_id);
  const found = row
    ? lines.filter((l) => l.rowId === row)
    : lines.filter(
        (l) =>
          l.employee === text(ref.employee) &&
          l.weekEnding === text(ref.week_ending) &&
          l.jobTitle === text(ref.job_title),
      );
  return found.length === 1 ? found[0] : undefined;
}

export interface Prefill {
  title: string;
  details: string;
  subject: string;
  category: string;
}
/** What the invoice context banner shows and what it fills in. */
export function contextPrefill(
  type: string | undefined,
  ref: unknown,
  find: { invoices: Invoice[]; lines: (inv: Invoice) => ChargeLine[] },
): Prefill | null {
  const r = parseRef(ref);
  if (!r || (type !== "invoice" && type !== "line_item")) return null;
  const number = text(r.invoice_number);
  if (!number) return null;
  if (type === "invoice") {
    const inv = find.invoices.find((i) => i.id === number);
    return {
      title: `Referencing Invoice #${number}`,
      details: [
        `Date: ${text(r.invoice_date) || inv?.date || "—"}`,
        `Amount: ${money(Number(r.amount ?? inv?.amount ?? 0))}`,
        `Balance: ${money(Number(r.balance ?? inv?.balance ?? 0))}`,
      ].join(" | "),
      subject: `Question about Invoice #${number}`,
      category: "Billing",
    };
  }
  const inv = find.invoices.find((i) => i.id === number);
  const line = inv ? matchLine(r, find.lines(inv)) : undefined;
  const who = line?.employee ?? text(r.employee);
  return {
    title: `Referencing Line Item on Invoice #${number}`,
    details: [
      `Associate: ${who || "—"}`,
      `Week Ending: ${line?.weekEnding ?? (text(r.week_ending) || "—")}`,
      `Hours: ${line?.hours ?? (text(r.hours) || "—")}`,
      `Billed: ${money(Number(line?.amount ?? r.amount ?? 0))}`,
    ].join(" | "),
    subject: who
      ? `Question about ${who} on Invoice #${number}`
      : `Question about Invoice #${number}`,
    category: "Billing",
  };
}

export interface QuestionFields {
  subject: string;
  category: string;
  message: string;
  contextType: string;
  contextRef: string;
}
export const emptyQuestion = (): QuestionFields => ({
  subject: "",
  category: "",
  message: "",
  contextType: "",
  contextRef: "",
});

/** Checks an invoice or line-item reference against the invoices and rewrites it from them. */
export function verifyContext(
  type: string,
  ref: string,
  ctx: {
    canInvoices: boolean;
    allLocations: boolean;
    invoices: Invoice[] | null;
    lines: (inv: Invoice) => ChargeLine[];
  },
): { problem: string } | { problem: null; value: Ticket["context"] } {
  if (!type) return { problem: null, value: undefined };
  if (type === "order") return { problem: null, value: { type, order: ref } };
  if (type !== "invoice" && type !== "line_item")
    return { problem: null, value: { type, details: ref } };
  if (!ctx.canInvoices || !ctx.allLocations)
    return { problem: "This invoice is unavailable in the current account or worksite." };
  if (!ctx.invoices)
    return { problem: "The invoice could not be verified. Try again when Invoices is available." };
  const r = parseRef(ref);
  const number = r ? text(r.invoice_number).trim() : "";
  const inv = ctx.invoices.find((i) => i.id === number);
  if (!r || !number || number.length > 70 || !inv)
    return { problem: "Select a valid invoice from Invoices." };
  if (type === "invoice")
    return {
      problem: null,
      value: {
        type,
        invoice: inv.id,
        details: `Date: ${inv.date} | Amount: ${money(inv.amount)} | Balance: ${money(inv.balance)}`,
      },
    };
  const line = matchLine(r, ctx.lines(inv));
  if (!line) return { problem: "Select a specific charge line from Invoices." };
  return {
    problem: null,
    value: {
      type,
      invoice: inv.id,
      line: line.rowId,
      details: `Associate: ${line.employee} | Week Ending: ${line.weekEnding} | Hours: ${line.hours} | Billed: ${money(line.amount)}`,
    },
  };
}

export function nextQuestionId(tickets: Ticket[]) {
  const top = Math.max(
    1000,
    ...tickets.filter((t) => t.id.startsWith("Q-")).map((t) => Number(t.id.slice(2)) || 0),
  );
  return `Q-${top + 1}`;
}

export function submitQuestion(
  f: QuestionFields,
  ctx: {
    tickets: Ticket[];
    company: string;
    author: string;
    location: string | null;
    key: string;
    now: string;
    date: string;
    verify: Parameters<typeof verifyContext>[2];
  },
): { problem: string } | { problem: null; value: Ticket; existing: boolean } {
  if (!SUBMISSION_KEY.test(ctx.key))
    return { problem: "Invalid submission identifier. Refresh the form and try again." };
  const body = JSON.stringify(f);
  const earlier = ctx.tickets.find((t) => t.submission?.key === ctx.key);
  if (earlier)
    return earlier.submission?.payload === body
      ? { problem: null, value: earlier, existing: true }
      : { problem: "This submission identifier belongs to a different request." };
  const subject = f.subject.trim();
  const message = f.message.trim();
  if (!subject || !message) return { problem: "Subject and message are required." };
  const checked = verifyContext(f.contextType, f.contextRef, ctx.verify);
  if (checked.problem !== null) return { problem: checked.problem };
  const invoiceQuestion = checked.value?.invoice !== undefined;
  return {
    problem: null,
    existing: false,
    value: {
      id: nextQuestionId(ctx.tickets),
      subject,
      kind: "Question",
      status: "Received",
      date: ctx.date,
      message,
      author: ctx.author,
      client: ctx.company,
      priority: "normal",
      assignee: "",
      opened: ctx.now,
      due: responseDue(ctx.now),
      category: invoiceQuestion ? "Billing" : f.category.trim() || "General",
      ...(checked.value ? { context: checked.value } : {}),
      ...(ctx.location ? { location: ctx.location } : {}),
      version: 1,
      events: [],
      submission: { key: ctx.key, payload: body },
    },
  };
}

/** The latest public YES reply, shown as "Response from YES". */
export function latestResponse(t: Ticket) {
  return (t.events ?? []).filter((e) => e.staff && e.public).at(-1)?.text ?? "";
}
