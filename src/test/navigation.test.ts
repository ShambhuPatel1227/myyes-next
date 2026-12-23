import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { adminGroups, portalGroups } from "@/components/myyes/nav";
import { fillPath, formatSearch, isActive, parseSearch } from "@/lib/search";

describe("search params", () => {
  it("round-trips text, numbers and text that looks like a number", () => {
    const search = { q: "4021", page: 3, location: "Salt Lake & Ogden", tab: "true" };
    expect(parseSearch(formatSearch(search))).toEqual(search);
  });
  it("leaves undefined keys out and gives no question mark for an empty search", () => {
    expect(formatSearch({ q: undefined })).toBe("");
  });
  it("reads hand-typed links without failing", () => {
    expect(parseSearch("?q=4021&page=abc")).toEqual({ q: "4021" });
  });
  it("keeps an invoice reference as an object", () => {
    const search = { context_ref: { invoice: "INV-1", line: 2 } };
    expect(parseSearch(formatSearch(search))).toEqual(search);
  });
});

describe("paths", () => {
  it("fills and escapes path params", () => {
    expect(fillPath("/portal/orders/$id/release", { id: "A/1" })).toBe(
      "/portal/orders/A%2F1/release",
    );
  });
  it("marks a link active on its page and below, when its search matches", () => {
    const here = { pathname: "/portal/orders/1", search: { location: "Ogden" } };
    expect(isActive(here, "/portal/orders")).toBe(true);
    expect(isActive(here, "/portal/orders", { location: "Provo" })).toBe(false);
    expect(isActive(here, "/portal/ord")).toBe(false);
  });
  it("has a page for every menu item", () => {
    const paths = [...portalGroups, ...adminGroups].flatMap((g) => g.items.map((i) => i[1]));
    const missing = paths.filter((p) => !existsSync(path.join("src/app", p, "page.tsx")));
    expect(paths.length).toBeGreaterThan(20);
    expect(missing).toEqual([]);
  });
});
