import { describe, it, expect } from "vitest";
import { answer, forecast, isNew, lockout, slaBy, type AssistantContext } from "@/domain/features";
const min = 60000;
describe("sign-in lockout", () => {
  it("blocks after 5 failures within 15 minutes", () => {
    const now = 100 * min;
    expect(
      lockout(
        [96, 97, 98, 99].map((m) => m * min),
        now,
      ).locked,
    ).toBe(false);
    const l = lockout(
      [95, 96, 97, 98, 99].map((m) => m * min),
      now,
    );
    expect(l.locked).toBe(true);
    expect(l.retryMinutes).toBe(10);
  });
  it("forgets failures older than 15 minutes", () =>
    expect(
      lockout(
        [80, 96, 97, 98, 99].map((m) => m * min),
        100 * min,
      ).locked,
    ).toBe(false));
});
describe("new badge", () => {
  it("shows for the first 30 days only", () => {
    expect(isNew("2026-12-10", "2026-12-10T17:00:00Z")).toBe(true);
    expect(isNew("2026-12-10", "2027-01-09T00:00:00Z")).toBe(true);
    expect(isNew("2026-12-10", "2027-01-10T00:00:01Z")).toBe(false);
  });
});
describe("headcount forecast", () => {
  it("projects six weeks from open orders and the recent ending rate", () => {
    const f = forecast({
      current: 164,
      openPositions: 10,
      weeklyFills: 4,
      weeklyEndingRate: 0.0125,
    });
    expect(f).toHaveLength(6);
    expect(f.map((w) => w.fills)).toEqual([4, 4, 2, 0, 0, 0]);
    expect(f[0]).toMatchObject({ value: 166, endings: 2 });
    expect(f[5]?.value).toBe(162);
  });
});
describe("SLA by group", () => {
  const t = (o: object) => ({
    kind: "Question",
    status: "Closed",
    client: "A",
    assignee: "Marcus",
    opened: "2026-12-09T15:00:00Z",
    due: "2026-12-09T19:00:00Z",
    ...o,
  });
  it("averages first response and resolution hours and counts overdue", () => {
    const rows = slaBy(
      [
        t({ responded: "2026-12-09T17:00:00Z", closed: "2026-12-10T01:00:00Z" }),
        t({ responded: "2026-12-09T21:00:00Z", closed: "2026-12-09T23:00:00Z" }),
        t({ status: "Received", kind: "New order", assignee: "" }),
      ],
      "workflow",
      "2026-12-10T17:00:00Z",
    );
    expect(rows[0]).toMatchObject({
      name: "Question",
      tickets: 2,
      firstResponse: 4,
      resolution: 9,
      onTime: 50,
      overdue: 0,
    });
    expect(rows[1]).toMatchObject({
      name: "Order intake",
      firstResponse: null,
      resolution: null,
      onTime: null,
      overdue: 1,
    });
  });
});
describe("assistant", () => {
  const ctx: AssistantContext = {
    area: "portal",
    associates: [
      {
        name: "A",
        status: "Active",
        location: "Ogden Plant",
        shift: "1st Shift",
        start: "2026-12-02",
      },
    ],
    orders: [
      { id: "1", title: "Packer", open: 2, filled: 2, days: 44 },
      { id: "2", title: "Lead", open: 1, filled: 0, days: 12 },
    ],
    invoices: [{ id: "INV-1", due: "2026-11-01", balance: 500, status: "Past Due" }],
    tickets: [],
    endings: [{ name: "Nov", value: 10 }],
    clients: [],
    pendingUsers: [],
    now: "2026-12-10T17:00:00Z",
  };
  it("answers endings for a covered month and says so for an uncovered one", () => {
    expect(answer("How many associates ended in November?", ctx).text).toBe(
      "10 associates ended in November 2026.",
    );
    expect(answer("How many associates ended in March?", ctx).text).toContain("unavailable");
  });
  it("finds orders open 30+ days", () => {
    const a = answer("Which orders are open 30+ days?", ctx);
    expect(a.text).toBe("1 of 2 orders have been open 30 days or more.");
    expect(a.rows).toEqual([["1", "Packer", 2, 44]]);
  });
  it("totals past-due invoices and computes fill rate", () => {
    expect(answer("Which invoices are past due?", ctx).text).toBe(
      "1 invoices are past due, totalling $500.",
    );
    expect(answer("What is our fill rate?", ctx).text).toBe(
      "2 of 5 requested positions are filled (40%).",
    );
  });
});
