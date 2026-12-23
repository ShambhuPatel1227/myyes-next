import { describe, expect, it } from "vitest";
import { NOW, seedTickets, type Ticket } from "@/api/mock";
import { SITE_A, futureAssociates, FUTURE_COMP } from "@/api/future-comp";
import {
  NEAR_HOURS,
  SOON_HOURS,
  conversionTicket,
  nearLine,
  projectedDate,
  watchlist,
  within,
} from "@/domain/conversions";
import { requestType } from "@/domain/orders";

const rows = watchlist(futureAssociates, seedTickets, NOW);
const ctx = {
  tickets: seedTickets,
  company: FUTURE_COMP,
  author: "Dana Cole",
  key: "conversion-key-0001",
  now: NOW,
  date: "Dec 10, 2026",
};
const ask = (effective: string, tickets: Ticket[] = seedTickets) =>
  conversionTicket({ effective, pay: "$21/hr", position: "" }, rows[0]!.associate, {
    ...ctx,
    tickets,
  });

describe("conversion watchlist", () => {
  it("lists active associates near 480 hours, closest first", () => {
    expect(rows).toHaveLength(8);
    expect(rows[0]).toMatchObject({ billed: 462, left: 18, percent: 96 });
    expect(rows.map((r) => r.left)).toEqual([...rows.map((r) => r.left)].sort((a, b) => a - b));
    expect(rows.every((r) => r.billed >= 310 && r.billed < 480)).toBe(true);
    expect(within(rows, NEAR_HOURS)).toHaveLength(2);
    expect(nearLine(2)).toBe("2 associates are within 25 hours of conversion");
    expect(nearLine(1)).toBe("1 associate is within 25 hours of conversion");
    expect(within(rows, SOON_HOURS).map((r) => r.left)).toEqual([18, 25, 29, 39]);
  });
  it("projects the date in working days", () => {
    // Thursday Dec 10: 18 hours at 8 a day is three working days, past the weekend.
    expect(projectedDate(18, 40, NOW)).toBe("2026-12-15");
    expect(projectedDate(8, 40, NOW)).toBe("2026-12-11");
    expect(projectedDate(8, 0, NOW)).toBeNull();
  });
  it("sends a conversion request and then shows it as pending", () => {
    const r = ask("2026-12-21");
    if (r.problem !== null) throw new Error(r.problem);
    expect(requestType(r.value)).toBe("Conversion");
    expect(r.value).toMatchObject({ location: SITE_A, conversion: { associate: "B-205101" } });
    expect(Object.fromEntries(r.value.answers!)).toMatchObject({
      "Target hire date": "Dec 21, 2026",
      "Days on assignment": "87 days",
      "Proposed salary / rate (optional)": "$21/hr",
    });
    const tickets = [r.value, ...seedTickets];
    expect(watchlist(futureAssociates, tickets, NOW)[0]?.pending?.id).toBe(r.value.id);
    expect(ask("2026-12-21", tickets).problem).toContain("already has a conversion request");
    const done = [{ ...r.value, status: "Completed" }, ...seedTickets];
    expect(watchlist(futureAssociates, done, NOW)).toHaveLength(7);
    const declined = [{ ...r.value, status: "Declined" }, ...seedTickets];
    expect(watchlist(futureAssociates, declined, NOW)[0]?.pending).toBeUndefined();
  });
  it("needs a date from today on", () => {
    expect(ask("").problem).toBeTruthy();
    expect(ask("2026-12-01").problem).toBe("Choose an effective date from today on.");
  });
});
