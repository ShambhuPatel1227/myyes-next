import { describe, expect, it } from "vitest";
import { seedAdmin } from "@/api/admin-mock";
import { NOW, seedTickets } from "@/api/mock";
import {
  LOCATION_HOLD,
  emptyOrder,
  nextOrderId,
  orderDestination,
  orderProblem,
  replacementCapacity,
  submitOrder,
} from "@/domain/order-intake";

const northwind = seedAdmin.clients.find((c) => c.id === "northwind")!;
const bluebird = seedAdmin.clients.find((c) => c.id === "bluebird")!;
const locations = seedAdmin.locations;
const dest = orderDestination({ client: northwind, locations, selected: "Salt Lake City DC" });
if (dest.problem !== null) throw new Error(dest.problem);
const base = { ...emptyOrder, title: "Machine Operator", positions: "4" };
const ctx = {
  tickets: seedTickets,
  company: "Northwind Packaging Co.",
  author: "Dana Whitfield",
  email: "client-admin@example.test",
  destination: dest.value,
  replacementFor: "",
  key: "ord_test_key_000001",
  now: NOW,
  date: "Dec 10, 2026",
};

describe("order fields", () => {
  it("needs a job title with a letter or digit and a whole number of associates", () => {
    expect(orderProblem({ ...base, title: " -- " })).toBe("Enter a job title");
    for (const n of ["0", "1.5", "-2", "", "9223372036854775808"])
      expect(orderProblem({ ...base, positions: n })).toBe(
        "Associates needed must be a positive whole number",
      );
    expect(orderProblem(base)).toBeNull();
  });
});

describe("destination", () => {
  it("asks for a location when there are several and holds unrouted sites", () => {
    expect(orderDestination({ client: northwind, locations, selected: null }).problem).toBe(
      "Choose a location before submitting this order.",
    );
    expect(orderDestination({ client: bluebird, locations, selected: null }).problem).toBe(
      LOCATION_HOLD,
    );
    expect(dest.value).toMatchObject({ branch: "West Valley branch", pending: false });
  });
});

describe("submit", () => {
  it("creates the next ORD ticket with every field and the location", () => {
    const r = submitOrder({ ...base, department: " Production ", type: "Seasonal" }, ctx);
    if (r.problem !== null) throw new Error(r.problem);
    expect(r.value.id).toBe(nextOrderId(seedTickets));
    expect(r.value).toMatchObject({
      subject: "Machine Operator",
      location: "Salt Lake City DC",
      status: "Received",
      request: { positions: 4, department: "Production", type: "Seasonal" },
    });
  });
  it("returns the saved order for a repeated submit and rejects a reused key", () => {
    const first = submitOrder(base, ctx);
    if (first.problem !== null) throw new Error(first.problem);
    const tickets = [first.value, ...seedTickets];
    const again = submitOrder(base, { ...ctx, tickets });
    expect(again.problem === null && again.existing).toBe(true);
    expect(submitOrder({ ...base, positions: "5" }, { ...ctx, tickets }).problem).toBe(
      "This submission identifier belongs to a different request.",
    );
    expect(submitOrder(base, { ...ctx, key: "short" }).problem).toBe(
      "Invalid submission identifier. Refresh the form and try again.",
    );
  });
  it("checks replacement requests", () => {
    const ar = seedTickets.find((t) => t.id === "AR-1048")!;
    expect(replacementCapacity(ar)).toBe(1);
    expect(replacementCapacity(seedTickets.find((t) => t.id === "WR-1049")!)).toBe(2);
    const one = { ...base, positions: "1" };
    expect(submitOrder(one, { ...ctx, replacementFor: "ORD-1096" }).problem).toBe(
      "Select a request eligible for replacement staffing.",
    );
    expect(submitOrder(base, { ...ctx, replacementFor: "AR-1048" }).problem).toBe(
      "The selected request does not have that replacement demand in this worksite.",
    );
    expect(submitOrder(one, { ...ctx, replacementFor: "AR-1060" }).problem).toBe(
      "A replacement order has already been linked to this request.",
    );
    const ok = submitOrder(one, { ...ctx, replacementFor: "AR-1048" });
    expect(ok.problem === null && ok.value.request?.replacementFor).toBe("AR-1048");
  });
});

describe("order page helpers", () => {
  it("reports each required field inline", async () => {
    const { orderFieldProblems, emptyOrder } = await import("@/domain/order-intake");
    expect(orderFieldProblems(emptyOrder)).toEqual({
      title: "Enter a job title",
      positions: "Associates needed must be a positive whole number",
    });
    expect(orderFieldProblems({ ...emptyOrder, title: "Packer", positions: "2" })).toEqual({});
  });
  it("prefills a duplicate from the earlier order", async () => {
    const { ticketFields } = await import("@/domain/order-intake");
    const { seedTickets } = await import("@/api/mock");
    const t = seedTickets.find((x) => x.id === "ORD-1101")!;
    const f = ticketFields(t);
    expect(f.title).toBe(t.subject);
    expect(f.positions).toBe(String(t.request?.positions));
    expect(f.instructions).toBe(t.request?.instructions);
  });
});
