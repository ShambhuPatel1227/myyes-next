import { withGrants } from "./access-fixture";
import { describe, it, expect } from "vitest";
import { can, turnover, nps, composite, fillStatus, trend, periodRange } from "@/domain/myyes";
describe("myYES domain rules", () => {
  it("turnover excludes conversions and is not annualized", () =>
    expect(turnover(8, 2, 164)).toBe(3.7));
  it("turnover is unavailable when denominator is zero", () =>
    expect(turnover(8, 2, 0)).toBeNull());
  it("NPS uses promoters minus detractors over numeric answers", () =>
    expect(nps([10, 9, 8, 6])).toBe(25));
  it("NPS with no answers is unavailable", () => expect(nps([])).toBeNull());
  it("overall performance gets twice the other weights", () =>
    expect(composite([5, 3, 3, 3, 3])).toBeCloseTo(3.6666667));
  it("fill at 100 percent is Filled (Open)", () => expect(fillStatus(2, 2)).toBe("Filled (Open)"));
  it("zero prior does not produce a fabricated percentage", () =>
    expect(trend(12, 0)).toBe("Prior: 0 · percentage change undefined"));
  it("viewer cannot export", () => expect(can(withGrants("reply"), "export")).toBe(false));
  it("viewer can submit replies", () => expect(can(withGrants("reply"), "reply")).toBe(true));
  it("viewer cannot open Settings", () => expect(can(withGrants("reply"), "settings")).toBe(false));
  it("read-only preview denies writes even for admins", () =>
    expect(can(withGrants("write", "settings"), "write", { preview: true })).toBe(false));
  it("a preview never opens client Settings", () =>
    expect(can(withGrants("write", "settings"), "settings", { preview: true })).toBe(false));
  it("ticket viewer has tickets only", () => {
    expect(can(withGrants("tickets"), "tickets")).toBe(true);
    expect(can(withGrants("tickets"), "dashboard")).toBe(false);
  });
  it("support cannot read ticket conversations", () =>
    expect(can(withGrants(), "tickets")).toBe(false));
  it("account manager may reply to tickets", () =>
    expect(can(withGrants("reply"), "reply")).toBe(true));
  it("executive may not reply to tickets", () =>
    expect(can(withGrants("dashboard"), "reply")).toBe(false));
  it("week begins on Sunday", () => expect(periodRange("Week to date").start.getUTCDay()).toBe(0));
});

describe("date-only reporting labels", () => {
  it("keeps a date-only start date on its intended Mountain calendar day", async () => {
    const { dateLabel } = await import("@/domain/myyes");
    expect(dateLabel("2026-12-01")).toBe("Dec 1, 2026");
  });
});
