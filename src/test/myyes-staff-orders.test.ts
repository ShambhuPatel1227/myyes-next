import { describe, expect, it } from "vitest";
import {
  draftChanges,
  draftEntry,
  draftParts,
  orderRequestId,
  splitEvents,
  staffOrderFilters,
  staffOrderQuery,
  workspaceQueue,
  type DraftField,
} from "@/domain/staff-orders";

const field = (key: string, value: DraftField["value"]): DraftField => ({
  key,
  label: key,
  value,
  source: "From request",
});

describe("the draft job order", () => {
  const fields = [
    field("title", "Packer"),
    field("positions", 4),
    field("minPay", null),
    field("office", { id: 301, name: "North" }),
  ];
  it("sends only what changed, in the type the platform takes", () => {
    const { changes, problems } = draftChanges(fields, {
      title: { text: " Packer " },
      positions: { text: "6" },
      minPay: { text: "17.50" },
      office: { text: "South", number: "302" },
    });
    expect(changes).toEqual({ positions: 6, minPay: 17.5, office: { id: 302, name: "South" } });
    expect(problems).toEqual({});
  });
  it("sends null for an emptied field, which brings back the original value", () => {
    const entries = { title: { text: "" }, office: { text: "", number: "" } };
    expect(draftChanges(fields, entries).changes).toEqual({ title: null, office: null });
  });
  it("refuses wrong numbers and an Avionté value without its ID", () => {
    const { changes, problems } = draftChanges(fields, {
      positions: { text: "2.5" },
      minPay: { text: "$17" },
      office: { text: "South", number: "" },
    });
    expect(changes).toEqual({});
    expect(Object.keys(problems)).toEqual(["positions", "minPay", "office"]);
  });
  it("treats an untouched value as no change", () => {
    const entries = Object.fromEntries(fields.map((f) => [f.key, draftEntry(f)]));
    expect(draftChanges(fields, entries)).toEqual({ changes: {}, problems: {} });
  });
});

describe("the order page", () => {
  it("reads messages from the oldest down and history from the newest", () => {
    const at = (n: number, type: string) => ({ at: `2026-12-24T0${n}:00:00Z`, type });
    const { messages, history } = splitEvents([
      at(5, "staff_note"),
      at(4, "client_replied"),
      at(3, "information_requested"),
      at(2, "claimed"),
      at(1, "submitted"),
    ]);
    expect(messages.map((e) => e.type)).toEqual([
      "information_requested",
      "client_replied",
      "staff_note",
    ]);
    expect(history.map((e) => e.type)).toEqual(["claimed", "submitted"]);
  });
  it("shows every draft field once, also one it does not know", () => {
    const fields = ["office", "minPay", "title", "resume", "something"].map((k) => field(k, "x"));
    const parts = draftParts(fields);
    expect(parts.yesOnly.map((f) => f.key)).toEqual(["office", "something"]);
    expect(Object.values(parts).flat()).toHaveLength(fields.length);
  });
});

describe("addresses", () => {
  it("become the filters of the platform", () => {
    const filters = staffOrderFilters({ who: "unassigned", quick: "closed", q: " weld ", page: 2 });
    expect(staffOrderQuery({ ...filters, clientId: 7 })).toBe(
      "?view=closed&assignee=nobody&clientId=7&search=weld&page=2&pageSize=25",
    );
    expect(staffOrderFilters({ quick: "starting", who: "clients", page: -1 })).toEqual({
      view: "open",
      assignee: undefined,
      search: undefined,
      page: 1,
    });
    const late = staffOrderFilters({ who: "overdue", priority: "high" });
    expect(staffOrderQuery(late)).toBe("?view=open&due=overdue&priority=high&page=1&pageSize=25");
    expect(staffOrderFilters({ priority: "soon" }).priority).toBeUndefined();
  });
  it("open platform orders only for ORD numbers", () => {
    expect(orderRequestId("ord-12")).toBe(12);
    for (const key of ["AR-12", "Q-1042", "ORD-0", "ORD-12x", "ORD-9999999999"])
      expect(orderRequestId(key)).toBeNull();
  });
  it("with the sample list's filters keep opening the sample list", () => {
    expect(workspaceQueue({})).toBe("orders");
    expect(workspaceQueue({ queue: "questions" })).toBe("questions");
    expect(workspaceQueue({ kind: "Question" })).toBe("requests");
    expect(workspaceQueue({ stage: "Received", kind: "New order" })).toBe("requests");
  });
});
