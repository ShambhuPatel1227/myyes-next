import { describe, expect, it } from "vitest";
import { fillAccess, fillQuery, fillSpan, hasDates } from "@/domain/client-fill-activity";
import { withGrants } from "./access-fixture";

describe("fill activity address", () => {
  it("sends the same filters to the page and the export", () => {
    expect(
      fillQuery({
        period: "custom",
        start: "2027-01-01",
        end: "2027-01-31",
        siteId: 3,
      }),
    ).toBe("?period=custom&start=2027-01-01&end=2027-01-31&siteId=3");
  });
  it("falls back to this month and waits for both custom dates", () => {
    expect(fillQuery({ period: "decade" })).toBe("?period=mtd");
    expect(fillQuery({ period: "ytd", start: "2027-01-01", end: "2027-01-31" })).not.toContain(
      "start",
    );
    expect(hasDates({ period: "custom", start: "2027-01-01" })).toBe(false);
    expect(hasDates({ period: "custom", start: "2027-01-01", end: "2027-01-31" })).toBe(true);
  });
  it("shows a same-day span in words", () => {
    expect(fillSpan(0)).toBe("Same Day");
    expect(fillSpan(3)).toBe("3 days");
  });
  it("lets a client export only with the export permission, and never in a preview", () => {
    const admin = withGrants("ttf", "ttf-export");
    expect(fillAccess(admin, false)).toEqual({ view: true, export: true });
    expect(fillAccess(admin, true)).toEqual({ view: false, export: false });
    expect(fillAccess(withGrants("ttf"), false)).toEqual({ view: true, export: false });
  });
});
