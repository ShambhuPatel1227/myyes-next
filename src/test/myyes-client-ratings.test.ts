import { describe, expect, it } from "vitest";
import {
  chosenPeople,
  MOST_PEOPLE,
  pastQuery,
  ratingTab,
  teamQuery,
  teamSort,
  unratedReminder,
} from "@/domain/client-ratings";

describe("talent ratings addresses", () => {
  it("falls back when the address holds something unknown", () => {
    expect(ratingTab("past")).toBe("past");
    expect(ratingTab("x")).toBe("team");
    expect(teamSort("score:asc")).toEqual({ sort: "score", direction: "asc" });
    for (const bad of [undefined, "score", "pay:asc", "score:up"])
      expect(teamSort(bad)).toEqual({ sort: "start", direction: "desc" });
  });
  it("builds the platform's query strings", () => {
    expect(teamQuery({})).toBe("?sort=start&direction=desc");
    expect(
      teamQuery(
        { search: " Ada ", shift: "1st", status: "rated", siteId: 4, sort: "name:asc" },
        { page: 2, pageSize: 25 },
      ),
    ).toBe(
      "?sort=name&direction=asc&search=Ada&shift=1st&status=rated&siteId=4&page=2&pageSize=25",
    );
    expect(teamQuery({ status: "nonsense" })).not.toContain("status");
    expect(pastQuery({ months: 12, search: "  " }, { page: 1, pageSize: 25 })).toBe(
      "?months=12&page=1&pageSize=25",
    );
  });
  it("reads chosen people once each and leaves out anything else", () => {
    expect(chosenPeople("12,34,12,x,0,-5,1.5,,99999999999999999999")).toEqual([12, 34]);
    expect(chosenPeople(undefined)).toEqual([]);
    const many = Array.from({ length: 80 }, (_, i) => i + 1).join(",");
    expect(chosenPeople(many)).toHaveLength(MOST_PEOPLE);
  });
});

describe("unrated reminder", () => {
  const at = (active: number, activeRated: number) =>
    unratedReminder({ active, activeRated, rated: 0, average: null, favorites: 0 });
  it("follows the old portal's limits", () => {
    expect(at(0, 0)).toBeNull();
    expect(at(10, 9)).toBeNull();
    expect(at(10, 8)).toEqual({ unrated: 2, tone: "green" });
    expect(at(10, 3)).toEqual({ unrated: 7, tone: "green" });
    expect(at(10, 2)).toEqual({ unrated: 8, tone: "amber" });
  });
});
