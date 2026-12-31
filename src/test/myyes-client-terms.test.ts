import { describe, expect, it } from "vitest";
import {
  endingSort,
  endingsPage,
  endingsQuery,
  hasDates,
  monthLabel,
  tenure,
  termsAccess,
} from "@/domain/client-terms";
import { withGrants } from "./access-fixture";

describe("terminations address", () => {
  it("sends the same filters to the list and the export", () => {
    const query = {
      period: "custom",
      start: "2027-01-01",
      end: "2027-01-31",
      search: " ann packer ",
      type: "converted",
      reason: "Direct & perm",
      siteId: 3,
      sort: "tenure:asc",
    };
    const filters =
      "?period=custom&start=2027-01-01&end=2027-01-31&search=ann+packer&category=converted&reason=Direct+%26+perm&siteId=3&sort=tenure&direction=asc";
    expect(endingsQuery(query)).toBe(filters);
    expect(endingsQuery(query, { page: 2, pageSize: 50 })).toBe(`${filters}&page=2&pageSize=50`);
  });
  it("falls back to this month and the latest ending for anything it does not know", () => {
    expect(endingsQuery({ period: "decade", type: "fired", sort: "pay:asc" })).toBe(
      "?period=mtd&sort=end&direction=desc",
    );
    expect(endingSort("tenure:up")).toEqual({ sort: "end", direction: "desc" });
    // Dates left over from a custom period are not sent with another one.
    expect(endingsQuery({ period: "ytd", start: "2027-01-01", end: "2027-01-31" })).not.toContain(
      "start",
    );
  });
  it("waits for both custom dates, in order", () => {
    expect(hasDates({ period: undefined })).toBe(true);
    expect(hasDates({ period: "custom", start: "2027-01-02" })).toBe(false);
    expect(hasDates({ period: "custom", start: "2027-01-02", end: "2027-01-01" })).toBe(false);
    expect(hasDates({ period: "custom", start: "2027-01-01", end: "2027-01-01" })).toBe(true);
  });
});

describe("terminations rights and answers", () => {
  it("follows each permission's screen key, and gives a staff preview nothing", () => {
    expect(termsAccess(withGrants("terms"), false)).toEqual({
      view: true,
      export: false,
      review: false,
      favorite: false,
    });
    const all = withGrants("terms", "terms-export", "review-ending", "favorite");
    expect(Object.values(termsAccess(all, false)).every(Boolean)).toBe(true);
    expect(Object.values(termsAccess(all, true)).some(Boolean)).toBe(false);
  });
  it("refuses an answer that leaves out a type", () => {
    const types = {
      involuntary: 0,
      voluntary: 0,
      converted: 0,
      assignment_complete: 0,
      other: 0,
    };
    const page = {
      items: [],
      total: 0,
      page: 1,
      pageSize: 25,
      types,
      reasons: [],
      averageTenure: null,
      periodTotal: 0,
      reasonOptions: [],
      turnover: null,
      period: { start: "2027-01-01", end: "2027-01-31", partial: false },
      availableFrom: "2025-01-31",
      columns: { timerackId: false },
      lastUpdated: null,
      updateFailed: false,
    };
    expect(endingsPage.safeParse(page).success).toBe(true);
    const { other: _other, ...four } = types;
    expect(endingsPage.safeParse({ ...page, types: four }).success).toBe(false);
  });
  it("writes tenure and months for people", () => {
    expect([tenure(null), tenure(1), tenure(96)]).toEqual(["—", "1 day", "96 days"]);
    expect(monthLabel("2027-02")).toBe("Feb 2027");
    expect(monthLabel("2027-02", "long")).toBe("February 2027");
  });
});
