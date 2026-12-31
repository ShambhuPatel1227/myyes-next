import { z } from "zod";
import { can, type User } from "./myyes";

/** Invoices as the platform API returns them (`/invoices`). */

export const INVOICE_FILTERS = ["all", "open", "pastdue", "paid"] as const;
export type InvoiceFilter = (typeof INVOICE_FILTERS)[number];
export const FILTER_LABEL: Record<InvoiceFilter, string> = {
  all: "All",
  open: "Open",
  pastdue: "Past Due",
  paid: "Paid",
};

const text = z.string();
const day = z.string().nullable();
const amount = z.number();

const invoice = z.object({
  invoiceNumber: text,
  invoiceDate: day,
  dueDate: day,
  customer: text,
  department: text,
  paymentTerms: text,
  amount,
  billAmount: amount,
  discount: amount,
  salesTax: amount,
  financeCharges: amount,
  paid: amount,
  balance: amount.nullable(),
  status: text,
});
export type InvoiceRow = z.infer<typeof invoice>;

export const invoicesPage = z.object({
  aging: z.object({
    totalUnpaid: amount,
    unpaidCount: z.number().int().nonnegative(),
    pastDueCount: z.number().int().nonnegative(),
    current: amount,
    days1to30: amount,
    days31to60: amount,
    days61to90: amount,
    days90plus: amount,
    unknownDue: amount,
    credits: amount,
  }),
  invoices: z.array(invoice),
  status: z.enum(INVOICE_FILTERS),
  asOf: text,
  companyLinked: z.boolean(),
});
export type InvoicesPage = z.infer<typeof invoicesPage>;

const charge = z.object({
  type: text,
  unitKind: z.enum(["hours", "units"]),
  units: amount,
  billRate: amount.nullable(),
  amount,
});

export const invoiceDetail = z.object({
  header: invoice,
  items: z.array(
    z.object({
      rowId: text,
      employee: text,
      weekEnding: day,
      jobTitle: text,
      department: text,
      shift: text,
      poNumber: text,
      charges: z.array(charge),
      amount,
      totalHours: amount,
    }),
  ),
  daily: z.array(
    z.object({
      date: day,
      hours: amount,
      amount,
      employee: text,
      jobTitle: text,
      department: text,
      chargeType: text,
      billRate: amount.nullable(),
    }),
  ),
  payments: z.array(
    z.object({
      dateReceived: day,
      datePosted: day,
      amountApplied: amount,
      balanceBefore: amount.nullable(),
    }),
  ),
  financeEntries: z.array(
    z.object({
      amount,
      date: day,
      type: text,
      ratePct: amount.nullable(),
      removed: z.boolean(),
      affectsBalance: z.boolean(),
    }),
  ),
  reconciliation: z.object({
    status: text,
    itemAmount: amount,
    billAmount: amount,
    discount: amount,
    salesTax: amount,
    invoiceAmount: amount,
    difference: amount,
    billDifference: amount,
    financeCharges: amount,
    financeLedgerAmount: amount,
    financeDifference: amount,
    balanceDifference: amount.nullable(),
  }),
});
export type InvoiceDetail = z.infer<typeof invoiceDetail>;

export const invoiceFilter = (status?: string): InvoiceFilter =>
  INVOICE_FILTERS.includes(status as InvoiceFilter) ? (status as InvoiceFilter) : "all";

export function invoiceQuery(status?: string) {
  const filter = invoiceFilter(status);
  return filter === "all" ? "" : `?status=${filter}`;
}

export function invoiceAccess(user: User | null, previewing: boolean) {
  const may = (key: string) => !previewing && can(user, key);
  return { view: may("invoices"), export: may("invoices-export"), ask: may("questions") };
}

export const STATUS_TONE: Record<string, "green" | "rose" | "amber" | "neutral"> = {
  Paid: "green",
  "Past Due": "rose",
  Credit: "amber",
  Current: "neutral",
  "Due date unavailable": "amber",
  Unavailable: "neutral",
};
