import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/platform";
import { LocationComparison } from "@/components/myyes/location-comparison";
import {
  chosenSites,
  comparisonQuery,
  comparisonSort,
  locationComparison,
  measured,
  MEASURES,
  sortedSites,
  toggledSites,
  type LocationComparisonData,
  type LocationNumbers,
} from "@/domain/location-comparison";
import type { User } from "@/domain/myyes";
import { parseSearch } from "@/lib/search";
import { withGrants } from "./access-fixture";

let demo: Record<string, unknown>;
let search: Record<string, string>;
let answer: unknown;
let calls: string[];
const navigate = vi.fn();
vi.mock("@/components/myyes/context", () => ({ useDemo: () => demo }));
vi.mock("@/lib/navigation", () => ({
  Link: ({
    to,
    search: query,
    children,
    ...rest
  }: {
    to: string;
    search?: Record<string, string>;
    children: ReactNode;
  }) => (
    <a {...rest} href={`${to}?${new URLSearchParams(query)}`}>
      {children}
    </a>
  ),
  useNavigate: () => navigate,
  useSearch: () => search,
  usePath: () => "/portal/locations",
}));
vi.mock("@/api/platform", async (original) => ({
  ...(await original<typeof import("@/api/platform")>()),
  api: async (_area: string, path: string) => {
    calls.push(path);
    if (answer instanceof Error) throw answer;
    return answer;
  },
  apiFile: async (_area: string, path: string) => {
    calls.push(path);
    return new Blob(["x"]);
  },
}));
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

const feed = { state: "historical" as const, checkedAt: null };
const numbers = (change: Partial<LocationNumbers> = {}): LocationNumbers => ({
  headcount: 10,
  assignments: 12,
  starts: 2,
  nearConversion: 1,
  trend: [{ day: "2026-12-26", count: 9 }],
  endings: 3,
  turnover: 12.5,
  openOrders: {
    count: 2,
    requested: 8,
    filled: 6,
    open: 2,
    scheduledNextShift: 4,
    fillRate: 75,
  },
  fills: 5,
  ratings: { rated: 4, average: 4.25, active: 10, activeRated: 3 },
  nps: { nps: 40, answers: 5, aboutYes: 50, aboutClient: 25, feed },
  ...change,
});
const none = { nps: null, answers: 0, aboutYes: null, aboutClient: null, feed };
const data = (change: Partial<LocationComparisonData> = {}): LocationComparisonData => ({
  period: { code: "mtd", start: "2026-12-01", end: "2026-12-31", partial: true },
  today: "2026-12-31",
  availableFrom: "2025-01-01",
  scope: "company",
  sites: [
    { id: 3, name: "Annex", ...numbers({ turnover: null, nps: none }) },
    { id: 4, name: "Plant", ...numbers({ headcount: 20, turnover: 0 }) },
    { id: 5, name: "Warehouse", ...numbers({ headcount: 0, turnover: 30 }) },
  ],
  total: numbers({ headcount: 28 }),
  metrics: Object.keys(numbers()) as LocationComparisonData["metrics"],
  unavailable: [],
  freshness: {
    headcount: { lastUpdated: "2026-12-31T15:00:00Z", updateFailed: false },
    orders: null,
  },
  ...change,
});
const person = (...keys: string[]): User => ({
  ...withGrants("locations", "dashboard", ...keys),
  email: "person@demo.example",
});
const show = () =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })}
    >
      <LocationComparison />
    </QueryClientProvider>,
  );
const table = () => screen.findByRole("table", { name: "All numbers by location" });
const names = async () =>
  [...(await table()).querySelectorAll("tbody tr")].map((r) => r.querySelector("td")!.textContent);

beforeEach(() => {
  search = {};
  calls = [];
  answer = data();
  navigate.mockClear();
  demo = {
    company: "Demo",
    client: person("headcount-export"),
    preview: null,
    operational: null,
  };
});
afterEach(cleanup);

describe("location comparison rules", () => {
  const { sites } = data();
  it("needs two known locations in the address, or compares all", () => {
    const ids = (value?: string) => chosenSites(value, sites).map((s) => s.id);
    expect(ids("5,3,99")).toEqual([3, 5]);
    for (const value of [undefined, "", "4", "x,y", "98,99"]) expect(ids(value)).toEqual([3, 4, 5]);
    expect(parseSearch("?sites=3,5").sites).toBe("3,5");
    expect(toggledSites(4, sites, sites)).toBe("3,5");
    expect(toggledSites(4, chosenSites("3,5", sites), sites)).toBeUndefined();
  });
  it("asks for the period and the chosen locations", () => {
    expect(comparisonQuery({ period: "last_month", siteIds: [3, 5] })).toBe(
      "?period=last_month&siteIds=3%2C5",
    );
    expect(comparisonQuery({ period: "nonsense" })).toBe("?period=mtd");
  });
  it("sorts by any number and keeps missing ones last", () => {
    const order = (sort: string) => sortedSites(sites, comparisonSort(sort)).map((s) => s.name);
    expect(order("turnover:asc")).toEqual(["Plant", "Warehouse", "Annex"]);
    expect(order("turnover:desc")).toEqual(["Warehouse", "Plant", "Annex"]);
    expect(order("name:desc")).toEqual(["Warehouse", "Plant", "Annex"]);
    for (const sort of ["", "toString:asc", "headcount"])
      expect(comparisonSort(sort)).toEqual({ key: "name", direction: "asc" });
  });
  it("keeps zero, no value and a failed source apart", () => {
    const turnover = MEASURES.find((m) => m.key === "turnover")!;
    const failed = data({ unavailable: [{ part: "turnover", reason: "error" }] });
    expect(sites.map((s) => measured(turnover, s, data()))).toEqual(["N/A", "0%", "30%"]);
    expect(measured(turnover, numbers({ turnover: null }), failed)).toBe("—");
  });
  it("refuses an impossible answer", () => {
    expect(locationComparison.safeParse(data()).success).toBe(true);
    const wrong = data({ total: numbers({ headcount: -1 }) });
    expect(locationComparison.safeParse(wrong).success).toBe(false);
  });
});

describe("Location Comparison page", () => {
  it("shows every location with the total last, and links to each page", async () => {
    search = { period: "last_month" };
    show();
    expect(await names()).toEqual(["Annex", "Plant", "Warehouse", "Company total"]);
    expect(calls).toEqual(["/location-comparison?period=last_month"]);
    const link = screen.getByRole("link", { name: "Turnover at Plant: 0%" });
    expect(link).toHaveAttribute("href", "/portal/terms?period=last_month&location=Plant");
    expect(screen.getByRole("link", { name: "Associates at Plant: 20" })).toHaveAttribute(
      "href",
      "/portal/headcount?location=Plant",
    );
    expect(screen.getByRole("link", { name: "View Annex" })).toHaveAttribute(
      "href",
      "/portal/dashboard?period=last_month&location=Annex",
    );
    expect(screen.getByText(/counts each associate once/)).toBeInTheDocument();
    expect(screen.getByText(/stored answers only/)).toBeInTheDocument();
    expect(screen.getAllByText("No scores")).toHaveLength(1);
  });
  it("leaves out numbers that are closed to the person", async () => {
    answer = data({ metrics: ["headcount", "assignments", "starts", "nearConversion", "trend"] });
    show();
    const shown = within(await table());
    expect(shown.queryByText("Turnover")).toBeNull();
    expect(shown.queryByText("NPS")).toBeNull();
    expect(screen.queryByRole("option", { name: "Fill rate" })).toBeNull();
  });
  it("compares the chosen locations everywhere, and exports the same ones", async () => {
    search = { sites: "3,5" };
    show();
    expect(await names()).toEqual(["Annex", "Warehouse", "Company total"]);
    expect(screen.getByRole("button", { name: "Annex" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Plant" }));
    expect(navigate.mock.lastCall![0].search(search)).toEqual({ sites: undefined });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "#", revokeObjectURL() {} }));
    fireEvent.click(screen.getByRole("button", { name: "Export" }));
    await waitFor(() =>
      expect(calls.at(-1)).toBe("/location-comparison/export?period=mtd&siteIds=3%2C5"),
    );
  });
  it("sorts from a heading and compares another number", async () => {
    search = { view: "nps" };
    show();
    await table();
    fireEvent.click(screen.getByRole("button", { name: "Turnover" }));
    expect(navigate.mock.lastCall![0].search({})).toEqual({ sort: "turnover:desc" });
    expect(screen.getByRole("heading", { name: "NPS by location" })).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Compare by"), { target: { value: "fillRate" } });
    expect(navigate.mock.lastCall![0].search({})).toEqual({ view: "fillRate" });
  });
  it("names what could not be loaded and can try again", async () => {
    answer = data({
      total: numbers({ headcount: null, assignments: null }),
      unavailable: [{ part: "headcount", reason: "error" }],
      freshness: { headcount: { lastUpdated: null, updateFailed: true }, orders: null },
    });
    show();
    expect(await screen.findByText(/Could not load associates/)).toBeInTheDocument();
    expect(screen.getByText(/Headcount has not arrived yet/)).toBeInTheDocument();
    expect(screen.getByText(/did not finish/)).toBeInTheDocument();
    answer = data();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(screen.queryByText(/Could not load/)).toBeNull());
  });
  it.each([
    [data({ sites: data().sites.slice(0, 1) }), /one location, Annex/],
    [data({ sites: [] }), /no active locations/],
    [new ApiError(400, "The server is busy."), "The server is busy."],
  ])("explains when there is nothing to compare", async (given, text) => {
    answer = given;
    show();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("button", { name: "Export" })).toBeDisabled();
  });
  it("asks for nothing without both dates, or in a staff preview", () => {
    search = { period: "custom", start: "2026-12-01" };
    show();
    expect(screen.getByText(/Choose both dates/)).toBeInTheDocument();
    cleanup();
    demo = { ...demo, preview: "Demo" };
    show();
    expect(screen.getByText(/not in a staff preview/)).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
  it("offers the export only with the permission", async () => {
    demo = { ...demo, client: person() };
    show();
    await table();
    expect(screen.queryByRole("button", { name: "Export" })).toBeNull();
  });
});
