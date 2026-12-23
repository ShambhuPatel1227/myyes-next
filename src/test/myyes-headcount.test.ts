import { describe, expect, it } from "vitest";
import { NOW, seedTickets } from "@/api/mock";
import { FUTURE_COMP, futureReqs } from "@/api/future-comp";
import {
  applyHeadcount,
  headcountEvents,
  headcountProblem,
  headcountTicket,
  pendingChange,
} from "@/domain/headcount";
import { requestType } from "@/domain/orders";

const packer = futureReqs.find((r) => r.id === "48190")!;
const line = futureReqs.find((r) => r.id === "48160")!;
const ctx = {
  tickets: seedTickets,
  company: FUTURE_COMP,
  author: "Dana Cole",
  now: NOW,
  date: "Dec 10, 2026",
};
const input = { to: 6, reason: "More work than expected", effective: "2026-12-14", details: "" };

describe("headcount change", () => {
  it("becomes an AR- request that names the order and both numbers", () => {
    const r = headcountTicket(input, packer, ctx);
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value.id).toMatch(/^AR-\d+$/);
    expect(r.value.subject).toBe("Headcount change JO-48190: 4 → 6");
    expect(requestType(r.value)).toBe("Headcount change");
    expect(pendingChange([r.value], "48190")?.id).toBe(r.value.id);
    expect(
      headcountTicket(input, packer, { ...ctx, tickets: [r.value, ...seedTickets] }).problem,
    ).toContain("already waiting");
    expect(pendingChange([{ ...r.value, status: "Closed" }], "48190")).toBeUndefined();
  });
  it("refuses numbers that make no sense, past dates and a missing reason", () => {
    expect(headcountProblem(packer, 4)).toContain("already asks for 4");
    expect(headcountProblem(packer, 1)).toContain("2 associates are already placed");
    expect(headcountProblem(packer, 0)).not.toBe("");
    expect(headcountProblem(packer, 2)).toBe("");
    expect(headcountTicket({ ...input, reason: "" }, packer, ctx).problem).not.toBeNull();
    expect(
      headcountTicket({ ...input, effective: "2026-12-01" }, packer, ctx).problem,
    ).not.toBeNull();
  });
  it("updates the job order and its status on approval", () => {
    expect(applyHeadcount(packer, 6, false)).toMatchObject({ positions: 6, filled: 2 });
    expect(applyHeadcount(packer, 2, true)).toMatchObject({ job: "Closed", postings: "Stopped" });
    expect(applyHeadcount(line, 8, false).job).toBeUndefined();
    expect(applyHeadcount({ ...packer, job: "On Hold" }, 6, false).job).toBe("On Hold");
  });
  it("shows the request and the approval in the order's activity", () => {
    const r = headcountTicket(input, packer, ctx);
    if (r.problem !== null) throw new Error(r.problem);
    const event = { at: NOW, by: "Priya Shah", staff: true, public: true, text: "" };
    const t = { ...r.value, events: [{ ...event, type: "Headcount updated" }] };
    expect(headcountEvents([t], "48190").map((e) => e.text)).toEqual([
      "YES updated headcount from 4 to 6",
      "Dana Cole asked to change headcount from 4 to 6",
    ]);
  });
});
