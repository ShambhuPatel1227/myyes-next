import { describe, expect, it } from "vitest";
import { invoiceAccess, invoiceFilter, invoiceQuery } from "@/domain/client-invoices";
import { withGrants } from "./access-fixture";

describe("invoices address", () => {
  it("sends the same filter to the page and the export", () => {
    expect(invoiceQuery("pastdue")).toBe("?status=pastdue");
    expect(invoiceQuery("open")).toBe("?status=open");
    expect(invoiceQuery("all")).toBe("");
  });
  it("falls back to every invoice when the address has another status", () => {
    expect(invoiceFilter("Open")).toBe("all");
    expect(invoiceFilter("paid")).toBe("paid");
  });
  it("lets a client export only with the export permission, and never in a preview", () => {
    const admin = withGrants("invoices", "invoices-export", "questions");
    expect(invoiceAccess(admin, false)).toEqual({ view: true, export: true, ask: true });
    expect(invoiceAccess(admin, true)).toEqual({ view: false, export: false, ask: false });
    expect(invoiceAccess(withGrants("invoices"), false)).toEqual({
      view: true,
      export: false,
      ask: false,
    });
  });
});
