import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/platform";
import { Dashboard } from "@/components/myyes/dashboard";
import type { User } from "@/domain/myyes";
import { withGrants } from "./access-fixture";

let demo: Record<string, unknown>;
let search: Record<string, string>;
let answers: Record<string, unknown>;
let calls: { path: string; method: string; body: unknown }[];

vi.mock("@/components/myyes/context", () => ({ useDemo: () => demo }));
vi.mock("@/components/myyes/custom-grid", () => ({
  default: ({
    layout,
    views,
    onRemove,
  }: {
    layout: { id: string }[];
    views: Record<string, ReactNode>;
    onRemove: (id: string) => void;
  }) => (
    <div data-testid="grid">
      {layout.map((l) => (
        <div key={l.id}>
          <button onClick={() => onRemove(l.id)}>Remove {l.id}</button>
          {views[l.id]}
        </div>
      ))}
    </div>
  ),
}));
// The refused page names the person's sites, which come from the session.
vi.mock("@/components/myyes/use-location", async (original) => ({
  ...(await original<typeof import("@/components/myyes/use-location")>()),
  useLocationView: () => ({ mode: "all", allowed: [] }),
}));
vi.mock("@/lib/navigation", () => ({
  Link: ({
    to,
    params,
    search: query,
    children,
  }: {
    to: string;
    params?: Record<string, string>;
    search?: Record<string, string>;
    children: ReactNode;
  }) => (
    <a href={`${to.replace("$id", params?.["id"] ?? "")}?${new URLSearchParams(query ?? {})}`}>
      {children}
    </a>
  ),
  ClientOnly: ({ children }: { children: ReactNode }) => <>{children}</>,
  useNavigate: () => vi.fn(),
  useSearch: () => search,
  useOpenHref: () => vi.fn(),
  usePath: () => "/portal/dashboard",
}));
vi.mock("@/api/platform", async (original) => ({
  ...(await original<typeof import("@/api/platform")>()),
  api: async (_area: string, path: string, options: { method?: string; body?: unknown } = {}) => {
    const method = options.method ?? "GET";
    calls.push({ path, method, body: options.body });
    const found = answers[`${method} ${path.split("?")[0]}`];
    if (found instanceof Error) throw found;
    if (found === undefined) throw new ApiError(404, "Not found");
    return found;
  },
}));

const period = { code: "mtd", start: "2026-12-01", end: "2026-12-31", partial: true };
const kpi = { value: 7, previous: 7, change: 0, unit: "percent", comparison: "ok" };
const layout = (ids: string[]) => ({
  status: "default",
  layout: ids.map((id, i) => ({ id, x: 0, y: i * 4, w: 6, h: 4 })),
  available: ["headcount-card", "nps-score", "shifts-breakdown"],
  updatedAt: null,
});
const user = (...keys: string[]): User => ({
  ...withGrants("dashboard", ...keys),
  email: "person@demo.example",
});
const show = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } });
  render(
    <QueryClientProvider client={client}>
      <Dashboard />
    </QueryClientProvider>,
  );
};
const asked = (part: string) => calls.filter((c) => c.path.startsWith(part));

beforeEach(() => {
  search = {};
  calls = [];
  demo = {
    company: "Demo Packaging",
    client: user("dashboard-export", "orders", "headcount"),
    preview: null,
    operational: null,
  };
  answers = {
    "GET /access/scope": {
      clients: [{ id: 1, name: "Demo Packaging" }],
      sites: [
        { id: 3, clientId: 1, name: "Warehouse", city: null, state: null },
        { id: 4, clientId: 1, name: "Plant", city: null, state: null },
      ],
    },
    "GET /dashboard/summary": {
      period,
      previous: { start: "2026-11-01", end: "2026-11-30" },
      today: "2026-12-31",
      availableFrom: "2025-01-01",
      kpis: { headcount: { ...kpi, value: 41 } },
      shifts: [{ shift: "1st", count: 41 }],
      unavailable: [{ part: "starts", reason: "error" }],
      accountManager: null,
      freshness: {
        headcount: { lastUpdated: "2026-12-31T15:00:00Z", updateFailed: true },
        orders: null,
      },
    },
    "GET /dashboard/attention": {
      items: [{ kind: "stale_orders", tone: "amber", count: 2, days: 30 }],
      unavailable: [{ part: "invoices", reason: "error" }],
    },
    "GET /dashboard/orders": { total: 0, items: [] },
    "GET /dashboard/locations": new ApiError(400, "The server is busy."),
    "GET /dashboard/widgets": {
      period,
      today: "2026-12-31",
      widgets: {
        "headcount-card": { status: "ok", data: { value: 41 } },
        "nps-score": { status: "unavailable", reason: "error" },
      },
    },
    "GET /dashboard/layout": layout(["headcount-card", "nps-score"]),
  };
});
afterEach(cleanup);

describe("client dashboard", () => {
  it("shows the platform's numbers, leaves out closed ones and names failed ones", async () => {
    show();
    expect(await screen.findByText("On assignment now, whatever the period")).toBeInTheDocument();
    expect(screen.getAllByText("41").length).toBeGreaterThan(1);
    expect(screen.getByText("Could not be loaded")).toBeInTheDocument();
    expect(screen.queryByText("Turnover")).toBeNull();
    expect(screen.getByText(/latest update of headcount did not finish/)).toBeInTheDocument();
    expect(screen.getByText(/This could not be loaded/)).toBeInTheDocument();
    expect(screen.getByText("Your YES team")).toBeInTheDocument();
  });
  it("shows the survey score with what it is based on, and a link to the page", async () => {
    const card = {
      nps: 22,
      answers: 18,
      promoters: 9,
      passives: 4,
      detractors: 5,
      promoterPercent: 50,
      passivePercent: 22.2,
      detractorPercent: 27.8,
      average: 7.5,
      lastSurveyOn: "2026-12-20",
      feed: { state: "historical", checkedAt: null },
    };
    const page = answers["GET /dashboard/widgets"] as { widgets: Record<string, unknown> };
    page.widgets["nps-score"] = { status: "ok", data: card };
    search = { location: "Warehouse" };
    show();
    expect(await screen.findByText("+22")).toHaveTextContent("From 18 scores");
    expect(screen.getByText(/whatever the period\. New survey updates/)).toBeInTheDocument();
    expect(screen.getByText("View surveys").closest("a")).toHaveAttribute(
      "href",
      "/portal/nps?location=Warehouse",
    );
    cleanup();
    page.widgets["nps-score"] = { status: "ok", data: { ...card, nps: null, answers: 0 } };
    show();
    expect(await screen.findByText("No survey scores yet.")).toBeInTheDocument();
  });
  it("keeps the rest when one part fails, and says what could not be checked", async () => {
    show();
    expect(await screen.findByText("The server is busy.")).toBeInTheDocument();
    expect(screen.getByText("Could not check: invoices.")).toBeInTheDocument();
    const pill = screen.getByText("2 orders open 30+ days");
    expect(pill).toHaveAttribute("href", "/portal/orders?sort=daysOpen%3Adesc");
  });
  it("asks for the chosen site only, and keeps it in links", async () => {
    search = { location: "Warehouse", period: "ytd" };
    show();
    const pill = await screen.findByText("2 orders open 30+ days");
    expect(pill.getAttribute("href")).toContain("location=Warehouse");
    for (const part of ["/dashboard/summary", "/dashboard/attention", "/dashboard/orders"]) {
      expect(asked(part).length).toBeGreaterThan(0);
      for (const c of asked(part)) expect(c.path).toContain("siteId=3");
    }
    expect(asked("/dashboard/summary")[0]?.path).toContain("period=ytd");
  });
  it("asks nothing for a site outside the person's access", async () => {
    search = { location: "Secret site" };
    show();
    expect(await screen.findByText(/don't have access to this location/)).toBeInTheDocument();
    expect(
      calls
        .filter((c) => c.path.startsWith("/dashboard/"))
        .filter((c) => !c.path.startsWith("/dashboard/layout"))
        .filter((c) => !c.path.startsWith("/dashboard/locations")),
    ).toEqual([]);
  });
  it("shows staff previews a notice and asks for nothing", () => {
    demo = { ...demo, preview: "Demo Packaging" };
    show();
    expect(screen.getByText(/only shown to the client's own users/)).toBeInTheDocument();
    expect(calls).toEqual([]);
    expect(screen.queryByText("Customize")).toBeNull();
  });
  it("blocks the export without its permission and hides orders from who cannot see them", async () => {
    demo = { ...demo, client: user() };
    show();
    await screen.findByText("On assignment now, whatever the period");
    expect(screen.getByRole("button", { name: /Export PDF/ })).toBeDisabled();
    expect(asked("/dashboard/orders")).toEqual([]);
  });
  it("saves a changed layout through the platform and keeps the draft when that fails", async () => {
    show();
    const customize = await screen.findByRole("button", { name: "Customize" });
    await waitFor(() => expect(customize).toBeEnabled());
    fireEvent.click(customize);
    fireEvent.click(await screen.findByText("Remove nps-score"));
    answers["PUT /dashboard/layout"] = new ApiError(400, "Try later.");
    fireEvent.click(screen.getByRole("button", { name: "Save layout" }));
    expect(await screen.findByText(/Try later\./)).toBeInTheDocument();
    const grid = within(screen.getByTestId("grid"));
    expect(grid.queryByText("Remove nps-score")).toBeNull();
    answers["PUT /dashboard/layout"] = { ...layout(["headcount-card"]), status: "saved" };
    answers["GET /dashboard/layout"] = answers["PUT /dashboard/layout"];
    fireEvent.click(screen.getByRole("button", { name: "Save layout" }));
    await waitFor(() => expect(screen.queryByTestId("grid")).toBeNull());
    expect(calls.filter((c) => c.method === "PUT").at(-1)?.body).toEqual({
      layout: [{ id: "headcount-card", x: 0, y: 0, w: 6, h: 4 }],
    });
    expect(screen.queryByText(/This could not be loaded/)).toBeNull();
  });
  it("cancels back to the saved layout without calling the platform", async () => {
    show();
    const customize = await screen.findByRole("button", { name: "Customize" });
    await waitFor(() => expect(customize).toBeEnabled());
    fireEvent.click(customize);
    fireEvent.click(await screen.findByText("Remove nps-score"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(await screen.findByText(/This could not be loaded/)).toBeInTheDocument();
    expect(calls.every((c) => c.method === "GET")).toBe(true);
  });
});
