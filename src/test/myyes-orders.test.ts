import { describe, expect, it } from "vitest";
import { NOW, seedTickets } from "@/api/mock";
import { seedAdmin } from "@/api/admin-mock";
import { withGrants } from "./access-fixture";
import { can } from "@/domain/myyes";
import {
  allStages,
  buildOrders,
  canMove,
  filterOrders,
  inScope,
  inboxGroup,
  matchRequisition,
  orderActions,
  orderStage,
  riskLabels,
  summary,
} from "@/domain/orders";

const orders = buildOrders(seedTickets, seedAdmin.reqs, () => "West Valley", NOW);
const get = (id: string) => orders.find((o) => o.id === id)!;
const req = (filled: number, candidates: number, extra = {}) => ({
  positions: 4,
  filled,
  candidates: Array.from({ length: candidates }),
  ...extra,
});

describe("order stage", () => {
  it("intake stages follow the ticket status", () => {
    expect(orderStage("Received", null)).toBe("Received");
    expect(orderStage("YES is reviewing", null)).toBe("In review");
    expect(orderStage("Waiting on YES", null)).toBe("In review");
    expect(orderStage("Needs your reply", null)).toBe("Needs client reply");
  });
  it("after entry the stage comes from the requisition's fill data", () => {
    expect(orderStage("Intake closed", req(0, 0))).toBe("Entered in Avionté");
    expect(orderStage("Intake closed", req(0, 2))).toBe("Sourcing");
    expect(orderStage("Intake closed", req(1, 2))).toBe("Filling");
    expect(orderStage("Intake closed", req(4, 4))).toBe("Filled");
    expect(orderStage("Intake closed", req(4, 4, { closed: "2026-12-01" }))).toBe("Closed");
  });
  it("orders raised with a branch start at Sourcing", () =>
    expect(orderStage(null, req(0, 0, { direct: true }))).toBe("Sourcing"));
  it("declined and cancelled are side exits", () => {
    expect(orderStage("Declined", null)).toBe("Declined");
    expect(orderStage("Cancelled", null)).toBe("Cancelled");
  });
});

describe("seed orders", () => {
  it("has at least 24 orders across the three clients, with 3 that have no portal request", () => {
    expect(orders.length).toBeGreaterThanOrEqual(24);
    expect(new Set(orders.map((o) => o.client)).size).toBe(3);
    expect(orders.filter((o) => o.source === "Avionté (no portal request)")).toHaveLength(3);
  });
  it("covers every stage, both side exits and every risk flag", () => {
    for (const s of allStages)
      expect(
        orders.some((o) => o.stage === s),
        s,
      ).toBe(true);
    for (const r of riskLabels)
      expect(
        orders.some((o) => o.risks.includes(r)),
        r,
      ).toBe(true);
  });
  it("Demo Packaging Associate is linked to 990101: 2 positions, 0 filled, Sourcing, River S. nominated", () => {
    const o = orders.find((x) => x.title === "Demo Packaging Associate")!;
    expect(o.client).toBe("Northwind Packaging Co.");
    expect(o.req?.id).toBe("990101");
    expect([o.positions, o.filled, o.stage]).toEqual([2, 0, "Sourcing"]);
    expect(o.req?.candidates[0]).toMatchObject({
      name: "River S.",
      status: "Nominated / In Process",
    });
  });
});

describe("order rules", () => {
  it("only Received to In review and In review to Needs client reply can be dragged", () => {
    expect(canMove("Received", "In review")).toBe(true);
    expect(canMove("In review", "Needs client reply")).toBe(true);
    for (const to of ["Entered in Avionté", "Sourcing", "Filling", "Filled", "Closed"] as const)
      for (const from of allStages) expect(canMove(from, to)).toBe(false);
    expect(canMove("Received", "Needs client reply")).toBe(false);
  });
  it("claim only when unassigned; decline and cancel only before entry; reopen only after an exit", () => {
    expect(orderActions(get("ORD-1101")).claim).toBe(true);
    expect(orderActions(get("ORD-1105")).claim).toBe(false);
    expect(orderActions(get("ORD-1105")).decline).toBe(true);
    expect(orderActions(get("ORD-1090")).decline).toBe(false);
    expect(orderActions(get("ORD-1090")).cancel).toBe(false);
    expect(orderActions(get("ORD-1100")).reopen).toBe(true);
    expect(orderActions(get("ORD-1105")).reopen).toBe(false);
  });
  it("the order number must match an open, unlinked requisition for the same client", () => {
    const m = (n: string, c = "Northwind Packaging Co.") =>
      matchRequisition(n, c, seedAdmin.reqs, ["990101"]);
    expect(m("990211")).toMatchObject({ ok: true });
    expect(m("990305").ok).toBe(false);
    expect(m("990305", "Bluebird Home Goods").ok).toBe(true);
    expect(m("990199").ok).toBe(false);
    expect(m("990101").ok).toBe(false);
    expect(m("abc").ok).toBe(false);
  });
  it("groups the inbox", () => {
    expect(inboxGroup(get("ORD-1101"))).toBe("Needs action now");
    expect(inboxGroup(get("ORD-1109"))).toBe("Waiting on client");
    expect(inboxGroup(get("ORD-1090"))).toBe("In progress");
    expect(inboxGroup(get("ORD-1100"))).toBe("Recently closed");
  });
  it("fill rate is positions filled divided by requested", () => {
    const s = summary([get("ORD-1093"), get("ORD-1094")], "2026-12-06T07:00:00Z");
    expect(s.fillRate).toBe(Math.round((3 / 7) * 100));
    expect(summary([get("ORD-1101")], "2026-12-06T07:00:00Z").fillRate).toBeNull();
  });
  it("filters by stage, assignee and risk", () => {
    const ctx = { me: "Marcus Bell", weekStart: "2026-12-06T07:00:00Z", weekEnd: "2026-12-12" };
    expect(
      filterOrders(orders, { stage: "Received" }, ctx).every((o) => o.stage === "Received"),
    ).toBe(true);
    expect(
      filterOrders(orders, { assignee: "me" }, ctx).every((o) => o.assignee === "Marcus Bell"),
    ).toBe(true);
    expect(filterOrders(orders, { risk: "any" }, ctx).every((o) => o.risks.length > 0)).toBe(true);
    expect(filterOrders(orders, { q: "ORD-1090" }, ctx)).toHaveLength(1);
  });
});

describe("orders access", () => {
  const manager = withGrants("orders", "orders-act", "orders-export");
  const executive = withGrants("orders");
  const support = withGrants("reply");
  const viewer = withGrants("tickets");
  const superAdmin = withGrants("orders", "orders-act", "orders-export");
  it("requires explicit Orders visibility", () => {
    expect([superAdmin!, executive!, manager!].every((u) => can(u, "orders"))).toBe(true);
    expect(can(support!, "orders")).toBe(false);
    expect(can(viewer!, "orders")).toBe(false);
  });
  it("keeps read-only access separate from editing and export", () => {
    expect(can(manager!, "orders-act")).toBe(true);
    expect(can(superAdmin!, "orders-act")).toBe(true);
    expect(can(executive!, "orders-act")).toBe(false);
    expect(can(executive!, "orders-export")).toBe(false);
  });
  it("scope: assigned clients, and permitted locations when an assignment names them", () => {
    const o = { client: "Northwind Packaging Co.", location: "Ogden Plant" };
    expect(inScope(o, "all")).toBe(true);
    expect(inScope(o, ["Bluebird Home Goods"])).toBe(false);
    expect(inScope(o, [o.client], { [o.client]: ["Salt Lake City DC"] })).toBe(false);
    expect(inScope(o, [o.client], { [o.client]: ["Ogden Plant"] })).toBe(true);
  });
});
