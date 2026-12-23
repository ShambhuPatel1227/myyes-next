import { describe, expect, it } from "vitest";
import { seedAdmin } from "@/api/admin-mock";
import { jobSettings } from "@/api/job-settings";
import { NOW, seedTickets } from "@/api/mock";
import { billRates, draftFor, draftProblems, parsePay, toRequisition } from "@/domain/job-draft";
import { lastOrderAt } from "@/domain/order-intake";
import { orderStage } from "@/domain/orders";
import { dueText } from "@/domain/response-time";

const client = seedAdmin.clients.find((c) => c.id === "futurecomp");
const ticket = seedTickets.find((t) => t.id === "ORD-1120")!;
const site = seedAdmin.locations.find((l) => l.name === ticket.location);
const draft = draftFor(ticket, jobSettings(client, "Priya Shah"), site);

describe("pre-filled job order", () => {
  it("needs only the workers' comp code in the demo", () => {
    expect(draftProblems(draft.values)).toEqual({ wcCode: "Needs a value" });
    expect(draftProblems({ ...draft.values, wcCode: "8292" })).toEqual({});
  });
  it("fills from the request and from client settings, and says which", () => {
    expect(draft.values).toMatchObject({
      title: "Warehouse Associate",
      openings: "4",
      shiftCode: "1st",
      targetPay: "21.50",
      minPay: "20.50",
      maxPay: "23.00",
      jobOwner: "Priya Shah",
    });
    expect(draft.tags.title).toBe("From request");
    expect(draft.tags.targetPay).toBe("From request");
    expect(draft.tags.minPay).toBe("From client settings");
  });
  it("turns on a detail the client asked for", () => {
    const asked = {
      ...ticket,
      request: { ...ticket.request!, requirements: "Background check and bilingual" },
    };
    const d = draftFor(asked, jobSettings(client, ""), site);
    expect([d.values.background, d.values.spanish, d.tags.background]).toEqual([
      "Yes",
      "Yes",
      "From request",
    ]);
  });
  it("reads pay from free text", () => {
    expect(parsePay("$18/hr, DOE")).toEqual({ target: 18 });
    expect(parsePay("$18 to $20")).toEqual({ min: 18, target: 19, max: 20 });
    expect(parsePay("DOE")).toEqual({});
  });
  it("stops wrong numbers", () => {
    const v = { ...draft.values, wcCode: "8292" };
    expect(draftProblems({ ...v, openings: "0" }).openings).toBe("Enter 1 or more");
    expect(draftProblems({ ...v, maxPay: "10" }).maxPay).toBe("Max pay is below min pay");
    expect(draftProblems({ ...v, targetPay: "30" }).targetPay).toContain("outside");
    expect(draftProblems({ ...v, markup: "lots" }).markup).toBe("Enter a number");
  });
  it("calculates bill rates as pay x (1 + markup)", () => {
    expect(billRates({ minPay: "20", targetPay: "21.50", maxPay: "", markup: "45" })).toEqual({
      min: 29,
      target: 31.18,
      max: null,
    });
  });
  it("becomes an open job order with nothing filled yet", () => {
    const req = toRequisition(draft.values, ticket, "48230", NOW);
    expect(req).toMatchObject({ id: "48230", client: "Future Comp", positions: 4, filled: 0 });
    expect(orderStage("Intake closed", req)).toBe("Entered in Avionté");
  });
});

describe("client order form", () => {
  it("finds the last order at a site", () => {
    expect(lastOrderAt(seedTickets, "Future Comp", ticket.location!)?.id).toBe("ORD-1120");
    expect(lastOrderAt(seedTickets, "Future Comp", "Nowhere")).toBeUndefined();
  });
  it("says when the branch will answer", () =>
    expect(dueText("2026-12-14T22:00:00Z")).toBe("Mon 3:00 PM"));
});
