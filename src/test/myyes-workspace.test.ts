import { describe, expect, it } from "vitest";
import { seedAdmin } from "@/api/admin-mock";
import { NOW, seedTickets } from "@/api/mock";
import { accounts, can } from "@/domain/myyes";
import {
  buildOrders,
  buildRequests,
  canActOn,
  filterOrders,
  fromTicketSearch,
  orderActions,
  ownersFor,
  primaryAction,
  requestType,
  shortTitle,
  subjectLine,
  visibleWork,
} from "@/domain/orders";

const branchOf = (name: string) => seedAdmin.clients.find((c) => c.name === name)?.branch ?? "";
const work = [
  ...buildOrders(seedTickets, seedAdmin.reqs, branchOf, NOW),
  ...buildRequests(seedTickets, branchOf, NOW),
];
const ctx = { me: "Marcus Bell", weekStart: "", weekEnd: "", now: NOW };
const ids = (f: Parameters<typeof filterOrders>[1], c = ctx) =>
  filterOrders(work, f, c).map((o) => o.id);

describe("one workspace for every request", () => {
  it("holds every ticket once", () => {
    const withTicket = work.filter((o) => o.ticket).map((o) => o.id);
    expect(withTicket.sort()).toEqual(seedTickets.map((t) => t.id).sort());
  });
  it("names the request type", () => {
    expect(requestType({ kind: "Associate request", changeType: "Removal Request" })).toBe(
      "Removal",
    );
    expect(requestType({ kind: "Associate request", changeType: "Conversion to Hire" })).toBe(
      "Conversion",
    );
    expect(requestType({ kind: "Associate request", changeType: "Headcount Change" })).toBe(
      "Headcount change",
    );
    expect(requestType({ kind: "Associate request" })).toBe("Associate change");
    expect(requestType({ kind: "Question" })).toBe("Question");
  });
  it("closed requests are Closed, not in review", () => {
    const closed = work.filter((o) => o.ticket?.status === "Closed");
    expect(closed.length).toBeGreaterThan(0);
    for (const o of closed) expect(o.stage).toBe("Closed");
  });
});

describe("quick filters", () => {
  it("open and closed split everything", () => {
    expect(ids({ quick: "open" }).length + ids({ quick: "closed" }).length).toBe(work.length);
  });
  it("finds my clients, mine, unassigned and overdue", () => {
    const mine = filterOrders(work, { who: "clients" }, { ...ctx, myClients: ["Future Comp"] });
    expect(new Set(mine.map((o) => o.client))).toEqual(new Set(["Future Comp"]));
    for (const o of filterOrders(work, { who: "me" }, ctx)) expect(o.assignee).toBe("Marcus Bell");
    for (const o of filterOrders(work, { who: "unassigned" }, ctx)) expect(o.assignee).toBe("");
    expect(ids({ who: "overdue" })).toContain("ORD-1102");
    expect(ids({ who: "overdue" })).not.toContain("ORD-1120");
  });
  it("filters by request type", () => {
    for (const o of filterOrders(work, { kind: "Named workers" }, ctx))
      expect(o.id).toMatch(/^WR-/);
  });
  it("carries old ticket links over", () => {
    expect(fromTicketSearch({ ticket: "q-1042" })).toEqual({ order: "Q-1042" });
    expect(fromTicketSearch({ quick: "Open", workflow: "Question" })).toEqual({
      quick: "open",
      kind: "Question",
    });
    expect(fromTicketSearch({ queue: "Unassigned", response: "x" })).toEqual({ who: "unassigned" });
    expect(fromTicketSearch({ response: "Overdue", view: "sla" })).toEqual({
      who: "overdue",
      view: "sla",
    });
  });
});

describe("who sees and does what", () => {
  const person = (role: string) => accounts.find((a) => a.role === role && a.area === "admin")!;
  it("opens for every staff role", () => {
    for (const r of ["super_admin", "executive", "account_manager", "support", "ticket_viewer"])
      expect(can(person(r), "workspace"), r).toBe(true);
  });
  it("support sees and acts on assigned work only; a ticket viewer never sees orders", () => {
    const sam = { name: "Sam Ortiz", role: "support" };
    expect(visibleWork(work, sam)).toHaveLength(0);
    const given = work.map((o) => (o.id === "ORD-1120" ? { ...o, assignee: "Sam Ortiz" } : o));
    expect(visibleWork(given, sam).map((o) => o.id)).toEqual(["ORD-1120"]);
    expect(
      canActOn(
        sam,
        given.find((o) => o.id === "ORD-1120")!,
      ),
    ).toBe(true);
    expect(canActOn(sam, { assignee: "Priya Shah" })).toBe(false);
    const viewer = { name: "Tom Reyes", role: "ticket_viewer" };
    expect(visibleWork(work, viewer).some((o) => o.request === "New order")).toBe(false);
    expect(canActOn(viewer, { assignee: "Tom Reyes" })).toBe(false);
    expect(canActOn({ name: "Elena Marsh", role: "executive" }, { assignee: "" })).toBe(false);
  });
  it("offers the client's branch as owners", () => {
    const fc = seedAdmin.clients.find((c) => c.id === "futurecomp");
    expect(ownersFor(seedAdmin.staff, seedAdmin.assignments, fc).map((s) => s.name)).toEqual([
      "Jordan Blake",
      "Priya Shah",
      "Sam Ortiz",
    ]);
  });
});

describe("request actions", () => {
  const q = { stage: "In review" as const, request: "Question" as const, assignee: "" };
  it("requests are completed by hand, orders through Avionté", () => {
    const ticket = seedTickets.find((t) => t.kind === "Question")!;
    expect(orderActions({ ...q, ticket }).complete).toBe(true);
    expect(orderActions({ ...q, ticket }).record).toBe(false);
    expect(orderActions({ ...q, request: "New order", ticket }).complete).toBe(false);
    expect(orderActions({ ...q, stage: "Closed", ticket }).reopen).toBe(true);
    expect(primaryAction("In review", "Question")).toBe("Mark completed");
    expect(primaryAction("In review")).toBe("Complete job order");
  });
  it("describes an order by its size", () => {
    expect(shortTitle({ request: "New order", title: "Packer", positions: 4 })).toBe("4 Packers");
    expect(shortTitle({ request: "New order", title: "Holiday packers", positions: 10 })).toBe(
      "10 Holiday packers",
    );
    expect(shortTitle({ request: "New order", title: "Packers for 2nd shift", positions: 6 })).toBe(
      "6 Packers for 2nd shift",
    );
    expect(shortTitle({ request: "Question", title: "Invoice", positions: 0 })).toBe("Invoice");
  });
  it("writes one subject line with shift and start", () => {
    const o = work.find((x) => x.id === "ORD-1120")!;
    expect(subjectLine(o, NOW)).toMatch(
      /^\d+ .+, .+, (Mon|Tue|Wed|Thu|Fri|Sat|Sun|[A-Z][a-z]{2} \d+)$/,
    );
  });
});
