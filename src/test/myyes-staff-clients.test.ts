import { describe, expect, it } from "vitest";
import { presetPages, previewPages } from "@/domain/staff-clients";

describe("staff client page presets", () => {
  it("keeps dashboard on every preset", () => {
    expect(presetPages("Minimal", ["orders"])).toEqual(
      expect.arrayContaining(["client_dashboard", "headcount", "questions"]),
    );
    expect(presetPages("Minimal", ["orders"])).not.toContain("orders");
  });

  it("maps enabled portal pages to preview keys", () => {
    expect(
      previewPages([
        { code: "client_dashboard", isEnabled: true },
        { code: "orders", isEnabled: true },
        { code: "invoices", isEnabled: false },
      ]),
    ).toEqual(["dashboard", "orders"]);
  });
});
