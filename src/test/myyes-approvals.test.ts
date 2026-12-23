import { describe, expect, it } from "vitest";
import { NOW, seedTickets, type Ticket } from "@/api/mock";
import { seedAdmin } from "@/api/admin-mock";
import { FUTURE_COMP, SITE_A } from "@/api/future-comp";
import {
  WAITING,
  approversFor,
  decideApproval,
  holdForApproval,
  limitProblem,
  needsApproval,
  reachedYes,
} from "@/domain/approvals";
import { buildOrders } from "@/domain/orders";
import { canReplyTo, visibleRequests } from "@/domain/requests";
import { responseDue } from "@/domain/response-time";
import { currentStep, toClientOrder, trackerSteps } from "@/domain/tracker";

const rule = { on: true, limit: 5 };
const order: Ticket = {
  id: "ORD-1199",
  subject: "Packer",
  kind: "New order",
  status: "Received",
  date: "Dec 10, 2026",
  message: "",
  author: "Marco Diaz",
  client: FUTURE_COMP,
  opened: "2026-12-10T10:00:00Z",
  due: "2026-12-11T10:00:00Z",
  order: { positions: 8, shift: "Day" },
  location: SITE_A,
};
const held = holdForApproval(order, 5);
const ctx = { by: "Dana Cole", now: NOW };
const staffSees = (t: Ticket) =>
  buildOrders([t, ...seedTickets], [], () => "Valley", NOW).some((o) => o.id === t.id);
const decide = (d: "approved" | "declined", comment = "") => {
  const r = decideApproval(held, d, comment, ctx);
  if (r.problem !== null) throw new Error(r.problem);
  return r.value;
};

describe("approval for big orders", () => {
  it("holds only orders over the limit from people who cannot approve", () => {
    expect(needsApproval(rule, 5, false)).toBe(false);
    expect(needsApproval(rule, 6, false)).toBe(true);
    expect(needsApproval(rule, 60, true)).toBe(false);
    expect(needsApproval({ ...rule, on: false }, 60, false)).toBe(false);
    expect(needsApproval(undefined, 60, false)).toBe(false);
  });
  it("checks the limit", () => {
    expect(limitProblem("12")).toBeNull();
    for (const bad of ["", "0", "2.5", "-1", "abc", "501"]) expect(limitProblem(bad)).toBeTruthy();
  });
  it("keeps a held order away from YES", () => {
    expect(held.status).toBe(WAITING);
    expect(held.due).toBeUndefined();
    expect(staffSees(held)).toBe(false);
    expect(canReplyTo(held, { me: "Marco Diaz", preview: false, scope: "mine" })).toBe(false);
  });
  it("sends an approved order to YES with a fresh response time", () => {
    const t = decide("approved", " Go ahead ");
    expect(t).toMatchObject({ status: "Received", opened: NOW, due: responseDue(NOW) });
    expect(t.approval).toMatchObject({ state: "approved", by: "Dana Cole", comment: "Go ahead" });
    expect(staffSees(t)).toBe(true);
    expect(decideApproval(t, "declined", "", ctx).problem).toBeTruthy();
  });
  it("never shows a declined order to YES", () => {
    const t = decide("declined", "Over budget");
    expect(t.status).toBe("Declined");
    expect(t.events?.at(-1)).toMatchObject({ by: "Dana Cole", text: "Over budget" });
    expect(reachedYes(t)).toBe(false);
    expect(staffSees(t)).toBe(false);
  });
  it("shows it to the approver and the requester only", () => {
    const list = (me: string, approver: boolean) =>
      visibleRequests([held], {
        company: FUTURE_COMP,
        me,
        kinds: ["New order"],
        scope: "mine",
        view: "reply",
        approver,
      }).length;
    expect(list("Dana Cole", true)).toBe(1);
    expect(list("Someone Else", false)).toBe(0);
  });
  it("adds the approval step to the client's tracker", () => {
    const o = toClientOrder(held, undefined);
    expect(o.status).toBe("Waiting for approval");
    expect(currentStep(o, NOW)).toBe("Waiting for approval");
    expect(trackerSteps(o, NOW).filter((s) => s.state === "current")).toHaveLength(1);
    expect(trackerSteps(o, NOW)[1]).toMatchObject({
      label: "HR Director approval",
      state: "current",
    });
    const sent = trackerSteps(toClientOrder(decide("approved"), undefined), NOW);
    expect(sent.find((s) => s.state === "current")?.label).toBe("Job order created");
    const stopped = trackerSteps(toClientOrder(decide("declined"), undefined), NOW);
    expect(stopped.find((s) => s.label === "Job order created")?.state).toBe("todo");
  });
  it("finds who can approve at a site", () => {
    expect(approversFor(seedAdmin.users, "futurecomp", "L4")).toEqual(["Dana Cole"]);
  });
});
