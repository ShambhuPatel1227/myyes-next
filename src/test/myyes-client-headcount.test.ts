import { describe, expect, it } from "vitest";
import {
  associateId,
  conversionRow,
  inConversionView,
  isShown,
  rosterAccess,
  rosterPage,
  rosterQuery,
  rosterSort,
} from "@/domain/client-headcount";
import { withGrants } from "./access-fixture";

const page = {
  items: [],
  total: 0,
  active: 0,
  page: 1,
  pageSize: 25,
  shifts: [],
  columns: { pay: false, timerackId: false, vmsId: false },
  lastUpdated: null,
  updateFailed: true,
};

describe("headcount address", () => {
  it("sends only sorts the platform accepts", () => {
    expect(rosterSort("hours:asc")).toEqual({ sort: "hours", direction: "asc" });
    // Older links said only `pay`, and it meant something else.
    for (const old of [undefined, "pay", "ssn:asc"])
      expect(rosterSort(old)).toEqual({ sort: "start", direction: "desc" });
  });
  it("sends the same filters to the list and the export", () => {
    const query = {
      search: " ann packer ",
      shift: "1st",
      siteId: 3,
      favorites: true,
      sort: "name:asc",
    };
    const filters = "?sort=name&direction=asc&search=ann+packer&shift=1st&siteId=3&favorites=true";
    expect(rosterQuery(query)).toBe(filters);
    expect(rosterQuery(query, { page: 2, pageSize: 50 })).toBe(`${filters}&page=2&pageSize=50`);
  });
  it("reads an associate's number and nothing else", () => {
    expect(associateId("50123")).toBe(50123);
    for (const other of [undefined, "B-205107", "0", "-1", "1e9", "99999999999999999999"])
      expect(associateId(other)).toBeNull();
  });
});

describe("headcount columns and rights", () => {
  it("offers a sort only for a column that shows", () => {
    const hidden = page.columns;
    expect(["pay", "bill", "timerackId", "vmsId"].some((k) => isShown(k as "pay", hidden))).toBe(
      false,
    );
    expect(isShown("boldId", hidden)).toBe(true);
    expect(isShown("bill", { ...hidden, pay: true })).toBe(true);
  });
  it("follows each permission's screen key, and gives a staff preview nothing", () => {
    const viewer = rosterAccess(withGrants("headcount"), false);
    expect(viewer).toMatchObject({ view: true, export: false, pay: false, note: false });
    expect(rosterAccess(withGrants("headcount", "headcount-pay"), false).pay).toBe(true);
    const all = withGrants("headcount", "headcount-pay", "edit-headcount", "favorite");
    expect(Object.values(rosterAccess(all, true)).some(Boolean)).toBe(false);
  });
  it("refuses an answer that does not say which columns are hidden", () => {
    expect(rosterPage.safeParse(page).success).toBe(true);
    expect(rosterPage.safeParse({ ...page, columns: undefined }).success).toBe(false);
  });
});

describe("conversion watchlist", () => {
  const person = {
    id: 1,
    name: "Ann P.",
    position: "Packer",
    site: null,
    startDate: "2026-10-01",
    days: 90,
    billedHours: 450.5,
    weeklyHours: 40,
    pending: null,
  };
  // 2026-12-30 is a Wednesday.
  const row = (billedHours: number, limit = 480) =>
    conversionRow({ ...person, billedHours }, limit, "2026-12-30");
  it("counts what is left and when it is done", () => {
    expect(row(450.5)).toMatchObject({ left: 29.5, percent: 94, projected: "2027-01-05" });
    expect(conversionRow({ ...person, weeklyHours: 0 }, 480, "2026-12-30").projected).toBeNull();
  });
  it("keeps people who passed the limit, in their own view", () => {
    const over = row(512);
    expect(over).toMatchObject({ left: 0, percent: 100, projected: null });
    expect(inConversionView(over, "reached")).toBe(true);
    expect(inConversionView(over, "soon")).toBe(false);
    expect(inConversionView(row(440), "soon")).toBe(true);
    expect(inConversionView(row(400), "soon")).toBe(false);
    expect(inConversionView(row(400, 420), "soon")).toBe(true);
  });
});
