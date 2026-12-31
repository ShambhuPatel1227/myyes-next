import { describe, expect, it } from "vitest";
import {
  eventLabel,
  orderAccess,
  orderPage,
  orderQuery,
  orderSort,
  type SubmittedRequest,
} from "@/domain/client-orders";
import { emptyOrderForm, fromRequest, orderBody, orderFormErrors } from "@/domain/order-form";
import { withGrants } from "./access-fixture";

const form = {
  ...emptyOrderForm,
  title: " Packer ",
  positions: "4",
  shift: "1st",
  start: "2026-12-28",
};
const today = "2026-12-23";

describe("order list address", () => {
  it("sends only sorts and pages the platform accepts", () => {
    expect(orderSort("daysOpen:desc")).toEqual({ sort: "daysOpen", direction: "desc" });
    expect(orderSort("days:desc")?.sort).toBe("daysOpen");
    expect(orderSort("fillRate:asc")).toBeNull();
    expect(orderSort(undefined)).toBeNull();
    expect(orderQuery({ siteId: 3, sort: "title:asc", page: 2 })).toBe(
      "?siteId=3&sort=title&direction=asc&page=2&pageSize=25",
    );
    expect(orderQuery({ page: -1 })).toBe("?page=1&pageSize=25");
    expect(orderQuery({})).toBe("");
  });
  it("refuses an answer with missing order fields", () => {
    const page = { items: [{ key: "JO-1" }], total: 1, page: 1, pageSize: 25, lastUpdated: null };
    expect(orderPage.safeParse(page).success).toBe(false);
    expect(orderPage.safeParse({ ...page, items: [] }).success).toBe(true);
  });
  it("names events it does not know", () => {
    expect(eventLabel("yes_replied")).toBe("YES replied");
    expect(eventLabel("site_changed")).toBe("Site changed");
  });
});

describe("order permissions", () => {
  it("follows each permission's screen key", () => {
    const none = {
      view: false,
      create: false,
      reply: false,
      export: false,
      questions: false,
      ask: false,
      approve: false,
    };
    expect(orderAccess(null, false)).toEqual(none);
    expect(orderAccess(withGrants("invoices"), false)).toEqual(none);
    expect(orderAccess(withGrants("orders"), false)).toEqual({ ...none, view: true });
    // orders.create does not bring answering, which is orders.edit.
    expect(orderAccess(withGrants("orders", "write", "new-order"), false)).toEqual({
      ...none,
      view: true,
      create: true,
    });
    expect(orderAccess(withGrants("release"), false).reply).toBe(true);
    expect(orderAccess(withGrants("reply"), false).ask).toBe(true);
  });
  it("gives a staff preview nothing", () => {
    const all = withGrants(
      "orders",
      "new-order",
      "release",
      "orders-export",
      "questions",
      "reply",
      "approve-client-order",
    );
    expect(Object.values(orderAccess(all, false)).every(Boolean)).toBe(true);
    expect(Object.values(orderAccess(all, true)).some(Boolean)).toBe(false);
  });
});

describe("order form", () => {
  it("asks for what the platform requires", () => {
    expect(Object.keys(orderFormErrors(emptyOrderForm, null, today)).sort()).toEqual([
      "positions",
      "shift",
      "site",
      "start",
      "title",
    ]);
    expect(orderFormErrors(form, 1, today)).toEqual({});
    expect(orderFormErrors({ ...form, positions: "5001" }, 1, today).positions).toBeTruthy();
    expect(orderFormErrors({ ...form, positions: "1.5" }, 1, today).positions).toBeTruthy();
    expect(orderFormErrors({ ...form, start: "2026-12-22" }, 1, today).start).toBeTruthy();
    expect(orderFormErrors({ ...form, end: "2026-12-27" }, 1, today).end).toBeTruthy();
    expect(orderFormErrors({ ...form, start: "", end: "2026-12-22" }, 1, today).end).toBeTruthy();
    expect(orderFormErrors({ ...form, start: today, end: today }, 1, today)).toEqual({});
  });
  it("leaves out what was not answered and keeps an answer of no", () => {
    expect(orderBody({ ...form, drugTest: "no", resume: "yes" }, 7)).toEqual({
      siteId: 7,
      title: "Packer",
      positions: 4,
      shift: "1st",
      startDate: "2026-12-28",
      drugTest: false,
      resume: true,
    });
  });
  it("copies an earlier order without its dates", () => {
    const request: SubmittedRequest = {
      title: "Packer",
      positions: 4,
      shift: "2nd",
      shiftStart: "14:00",
      shiftEnd: null,
      startDate: "2026-11-02",
      endDate: "2026-11-30",
      backgroundCheck: true,
      drugTest: false,
      resume: null,
      spanish: null,
      orderType: null,
      description: "",
      pay: "",
      department: "",
      line: "",
      supervisor: "",
      schedule: "",
      instructions: "",
      notes: "",
    };
    expect(fromRequest(request)).toEqual({
      ...emptyOrderForm,
      title: "Packer",
      positions: "4",
      shift: "2nd",
      shiftStart: "14:00",
      backgroundCheck: "yes",
      drugTest: "no",
    });
  });
});
