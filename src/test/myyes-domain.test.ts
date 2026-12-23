import { describe, it, expect } from "vitest";
import {
  accounts,
  can,
  turnover,
  nps,
  composite,
  fillStatus,
  trend,
  periodRange,
} from "@/domain/myyes";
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
  it("viewer cannot export", () => expect(can(accounts[6]!, "export")).toBe(false));
  it("viewer can submit replies", () => expect(can(accounts[6]!, "reply")).toBe(true));
  it("viewer cannot open Settings", () => expect(can(accounts[6]!, "settings")).toBe(false));
  it("read-only preview denies writes even for admins", () =>
    expect(can(accounts[0]!, "write", { preview: true })).toBe(false));
  it("a preview never opens client Settings", () =>
    expect(can(accounts[0]!, "settings", { preview: true })).toBe(false));
  it("ticket viewer has tickets only", () => {
    expect(can(accounts[5]!, "tickets")).toBe(true);
    expect(can(accounts[5]!, "dashboard")).toBe(false);
  });
  it("support cannot read ticket conversations", () =>
    expect(can(accounts[4]!, "tickets")).toBe(false));
  it("account manager may reply to tickets", () => expect(can(accounts[3]!, "reply")).toBe(true));
  it("executive may not reply to tickets", () => expect(can(accounts[2]!, "reply")).toBe(false));
  it("week begins on Sunday", () => expect(periodRange("Week to date").start.getUTCDay()).toBe(0));
});

describe("date-only reporting labels", () => {
  it("keeps a date-only start date on its intended Mountain calendar day", async () => {
    const { dateLabel } = await import("@/domain/myyes");
    expect(dateLabel("2026-12-01")).toBe("Dec 1, 2026");
  });
});
