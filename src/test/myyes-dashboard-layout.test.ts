import { describe, expect, it } from "vitest";
import { periodRange } from "@/domain/myyes";
import {
  DEFAULT_LAYOUT,
  WIDGETS,
  addWidget,
  availableWidgets,
  customRange,
  exportBlock,
  periodCode,
  projectLayout,
  removeWidget,
} from "@/domain/dashboard-layout";

describe("dashboard layout", () => {
  it("has the inventory's widgets and default layout", () => {
    expect(WIDGETS).toHaveLength(23);
    expect(DEFAULT_LAYOUT.map((l) => l.id)).toEqual([
      "headcount-trend",
      "terms-by-month",
      "terms-by-reason",
      "recent-starts",
    ]);
  });
  it("reads a saved layout or falls back to the default", () => {
    expect(projectLayout(null).status).toBe("default");
    expect(projectLayout("nope").status).toBe("invalid");
    expect(projectLayout('{"id":"x"}').status).toBe("invalid");
    expect(projectLayout('[{"id":"a","x":0,"y":0,"w":0,"h":1}]').status).toBe("invalid");
    expect(projectLayout('[{"id":"a","x":-1,"y":0,"w":1,"h":1}]').status).toBe("invalid");
    expect(projectLayout('[{"id":"a","x":0.5,"y":0,"w":1,"h":1}]').status).toBe("invalid");
    expect(
      projectLayout('[{"id":"a","x":0,"y":0,"w":1,"h":1},{"id":"a","x":1,"y":0,"w":1,"h":1}]')
        .status,
    ).toBe("invalid");
    const kept = projectLayout('[{"id":"retired-widget","x":0,"y":0,"w":2,"h":2}]');
    expect(kept).toMatchObject({ status: "saved", layout: [{ id: "retired-widget" }] });
  });
  it("adds widgets once at their default size, below the rest, and removes them", () => {
    const next = addWidget(DEFAULT_LAYOUT, "nps-score");
    expect(next?.at(-1)).toEqual({ id: "nps-score", x: 0, y: 8, w: 3, h: 3 });
    expect(addWidget(DEFAULT_LAYOUT, "recent-starts")).toBeNull();
    expect(addWidget(DEFAULT_LAYOUT, "unknown")).toBeNull();
    expect(removeWidget(DEFAULT_LAYOUT, "recent-starts")).toHaveLength(3);
  });
  it("gates widgets by feature and hides AR for one location", () => {
    const ids = (f: string[] | null, single = false) =>
      availableWidgets(f, { singleLocation: single }).map((w) => w.id);
    expect(ids(["headcount"])).toEqual(
      WIDGETS.filter((w) => w.feature === "headcount").map((w) => w.id),
    );
    expect(ids(null)).toContain("ar-card");
    expect(ids(null, true)).not.toContain("ar-card");
    expect(ids(null, true)).not.toContain("ar-aging");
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
