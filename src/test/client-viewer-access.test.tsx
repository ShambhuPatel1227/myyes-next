import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccessDenied } from "@/components/myyes/access-denied";
import { portalGroups } from "@/components/myyes/nav";
import registry from "@/domain/access-registry.json";
import { backToHome } from "@/domain/access";
import { can, type User } from "@/domain/myyes";
import { sendableKinds, visibleKinds } from "@/domain/requests";
import { PAGE_ACCESS_GROUPS } from "@/domain/settings";
import { withGrants } from "./access-fixture";

let client: User;
vi.mock("@/components/myyes/context", () => ({ useDemo: () => ({ client }) }));
vi.mock("@/components/myyes/use-location", () => ({
  useLocationView: () => ({ mode: "all", allowed: [] }),
}));
vi.mock("@/lib/navigation", () => ({
  Link: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));
afterEach(cleanup);

/** What the platform sends a Client Viewer for the modules an admin selected. */
const VIEWER = /\.(view|create)$/;
const viewer = (...modules: string[]) =>
  withGrants(
    ...registry.modules
      .filter((m) => modules.includes(m.code))
      .flatMap((m) => m.permissions)
      .filter((p) => VIEWER.test(p.code) && p.code !== "orders.create")
      .flatMap((p) => p.uiKeys),
  );
const menu = (user: User) =>
  portalGroups.flatMap((g) => g.items.filter((i) => can(user, i[3])).map((i) => i[0] as string));

describe("a Client Viewer's selected modules", () => {
  it.each<[string[], string[], string[]]>([
    [["orders"], ["Open Orders"], []],
    [["invoices"], ["Invoices"], []],
    [
      ["associate_requests", "worker_requests"],
      ["Requests & Questions"],
      ["Associate request", "Named workers"],
    ],
    [["associate_requests"], ["Requests & Questions"], ["Associate request"]],
    [["orders", "questions"], ["Requests & Questions", "Open Orders", "Questions"], ["Question"]],
    [
      ["headcount", "ratings"],
      ["Headcount", "Conversion Watchlist", "Talent Ratings", "Location Comparison"],
      [],
    ],
    [[], [], []],
  ])("%j", (modules, pages, sends) => {
    const user = viewer(...modules);
    expect(menu(user).sort()).toEqual([...pages].sort());
    expect(sendableKinds(user)).toEqual(sends);
    expect(can(user, "new-request")).toBe(sends.length > 0);
    expect(visibleKinds(user).filter((k) => k !== "New order")).toEqual(sends);
  });
  it("keeps request types by page in a staff preview", () =>
    expect(visibleKinds(withGrants("headcount", "ratings"), true)).toEqual([
      "Associate request",
      "Named workers",
    ]));
});

describe("the way back from a closed page", () => {
  it.each(PAGE_ACCESS_GROUPS.flatMap((g) => g.pages))("names %s", (key, name) => {
    client = withGrants(key);
    render(<AccessDenied kind="page" />);
    const link = screen.getByRole("link");
    expect(link).toHaveTextContent(
      key === "dashboard" ? "Back to my dashboard" : `Back to ${name}`,
    );
    const path = `/portal/${key.replaceAll("_", "-")}`;
    expect(link).toHaveAttribute("href", path);
    expect(readFileSync(join(__dirname, `../app${path}/page.tsx`), "utf8")).toBeTruthy();
  });
  it("offers nothing when no page is open to the person", () => {
    client = withGrants();
    expect(backToHome(client)).toBeNull();
    render(<AccessDenied kind="page" />);
    expect(screen.queryByRole("link")).toBeNull();
  });
});
