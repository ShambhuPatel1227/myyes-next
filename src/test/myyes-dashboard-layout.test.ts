import { describe, expect, it } from "vitest";
import { periodRange } from "@/domain/myyes";
import {
  WIDGETS,
  addWidget,
  customRange,
  exportBlock,
  periodCode,
  removeWidget,
} from "@/domain/dashboard-layout";

describe("dashboard layout", () => {
  const two = [
    { id: "recent-terms", x: 0, y: 0, w: 6, h: 4 },
    { id: "recent-starts", x: 6, y: 4, w: 6, h: 4 },
  ];
  it("has the inventory's widgets, each at least as big as its smallest size", () => {
    expect(WIDGETS).toHaveLength(23);
    for (const w of WIDGETS) expect(w.w >= w.minW && w.h >= w.minH).toBe(true);
  });
  it("adds widgets once at their default size, below the rest, and removes them", () => {
    expect(addWidget(two, "nps-score")?.at(-1)).toEqual({
      id: "nps-score",
      x: 0,
      y: 8,
      w: 3,
      h: 3,
    });
    expect(addWidget(two, "recent-starts")).toBeNull();
    expect(addWidget(two, "unknown")).toBeNull();
    expect(removeWidget(two, "recent-starts")).toEqual([two[0]]);
  });
});

describe("period and export", () => {
  it("reads codes and older labels", () => {
    expect(periodCode(undefined)).toBe("mtd");
    expect(periodCode("Last quarter")).toBe("last_quarter");
    expect(periodCode("ytd")).toBe("ytd");
    expect(periodRange("wtd").start.toISOString()).toBe(
      periodRange("Week to date").start.toISOString(),
    );
    expect(customRange("2026-11-01", "2026-10-01")).toBeNull();
    expect(customRange("2026-11-01", undefined)).toBeNull();
    const r = periodRange("custom", "2026-11-01", "2026-11-15");
    expect(r.start.toISOString().slice(0, 10)).toBe("2026-11-01");
    expect(r.partial).toBe(false);
  });
  it("explains why export is unavailable", () => {
    expect(exportBlock({ preview: true, allowed: true })).toBe(
      "Exports are unavailable in read-only preview.",
    );
    expect(exportBlock({ preview: false, allowed: false })).toBe(
      "Exporting is not available with your current access.",
    );
    expect(exportBlock({ preview: false, allowed: null })).toMatch(/could not be verified/);
    expect(exportBlock({ preview: false, allowed: true })).toBeNull();
  });
});
