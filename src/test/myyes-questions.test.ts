import { describe, expect, it } from "vitest";
import { NOW, associates, invoices, seedTickets } from "@/api/mock";
import {
  contextPrefill,
  emptyQuestion,
  invoiceLines,
  nextQuestionId,
  submitQuestion,
  verifyContext,
} from "@/domain/questions";

const inv = invoices[0]!;
const lines = (i: (typeof invoices)[number]) => invoiceLines(i, associates);
const verify = { canInvoices: true, allLocations: true, invoices, lines };
const ctx = (over: Partial<Parameters<typeof submitQuestion>[1]> = {}) => ({
  tickets: seedTickets,
  company: "Northwind Packaging Co.",
  author: "Dana Whitfield",
  location: null,
  key: "q_abcdefghijklmnop",
  now: NOW,
  date: "Dec 10, 2026",
  verify,
  ...over,
});

describe("invoice context", () => {
  it("builds charge lines that add up to the invoice", () => {
    const l = lines(inv);
    expect(l.length).toBeGreaterThanOrEqual(3);
    expect(Math.round(l.reduce((s, x) => s + x.amount, 0) * 100) / 100).toBe(inv.amount);
  });
  it("prefills subject, category and banner", () => {
    const p = contextPrefill("invoice", JSON.stringify({ invoice_number: inv.id }), {
      invoices,
      lines,
    });
    expect(p).toMatchObject({ subject: `Question about Invoice #${inv.id}`, category: "Billing" });
    expect(p?.title).toBe(`Referencing Invoice #${inv.id}`);
    const line = lines(inv)[1]!;
    const lp = contextPrefill(
      "line_item",
      { invoice_number: inv.id, row_id: line.rowId },
      { invoices, lines },
    );
    expect(lp?.subject).toBe(`Question about ${line.employee} on Invoice #${inv.id}`);
    expect(lp?.details).toContain(`Week Ending: ${line.weekEnding}`);
  });
  it("verifies invoices and charge lines", () => {
    const ref = (o: object) => JSON.stringify(o);
    expect(
      verifyContext("invoice", ref({ invoice_number: inv.id }), { ...verify, allLocations: false })
        .problem,
    ).toBe("This invoice is unavailable in the current account or worksite.");
    expect(verifyContext("invoice", ref({ invoice_number: "INV-0" }), verify).problem).toBe(
      "Select a valid invoice from Invoices.",
    );
    expect(verifyContext("invoice", ref({ invoice_number: "x".repeat(71) }), verify).problem).toBe(
      "Select a valid invoice from Invoices.",
    );
    expect(
      verifyContext("invoice", ref({ invoice_number: inv.id }), { ...verify, invoices: null })
        .problem,
    ).toBe("The invoice could not be verified. Try again when Invoices is available.");
    expect(
      verifyContext("line_item", ref({ invoice_number: inv.id, row_id: "nope" }), verify).problem,
    ).toBe("Select a specific charge line from Invoices.");
    const l = lines(inv)[0]!;
    const legacy = verifyContext(
      "line_item",
      ref({
        invoice_number: inv.id,
        employee: l.employee,
        week_ending: l.weekEnding,
        job_title: l.jobTitle,
      }),
      verify,
    );
    expect(legacy.problem === null && legacy.value?.line).toBe(l.rowId);
  });
});

describe("submitting a question", () => {
  it("trims, defaults the category and is idempotent by key", () => {
    expect(submitQuestion({ ...emptyQuestion(), subject: "  ", message: "x" }, ctx()).problem).toBe(
      "Subject and message are required.",
    );
    expect(
      submitQuestion({ ...emptyQuestion(), subject: "a", message: "b" }, ctx({ key: "short" }))
        .problem,
    ).toBe("Invalid submission identifier. Refresh the form and try again.");
    const f = { ...emptyQuestion(), subject: " Overtime ", message: " Why? " };
    const r = submitQuestion(f, ctx());
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value).toMatchObject({
      id: nextQuestionId(seedTickets),
      subject: "Overtime",
      category: "General",
      status: "Received",
    });
    const tickets = [r.value, ...seedTickets];
    const again = submitQuestion(f, ctx({ tickets }));
    expect(again.problem === null && again.existing).toBe(true);
    expect(submitQuestion({ ...f, message: "other" }, ctx({ tickets })).problem).toBe(
      "This submission identifier belongs to a different request.",
    );
  });
  it("forces Billing for verified invoice questions", () => {
    const r = submitQuestion(
      {
        subject: "Invoice",
        category: "Wages",
        message: "Hours look high",
        contextType: "invoice",
        contextRef: JSON.stringify({ invoice_number: inv.id }),
      },
      ctx(),
    );
    expect(r.problem === null && r.value.category).toBe("Billing");
    expect(r.problem === null && r.value.context?.invoice).toBe(inv.id);
  });
});
