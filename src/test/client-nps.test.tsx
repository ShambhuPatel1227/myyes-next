import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/api/platform";
import { NpsSurvey } from "@/components/myyes/nps-page";
import { StaffNpsModals, useStaffNps } from "@/components/myyes/staff-nps";
import {
  feedNotice,
  npsFilters,
  npsQuery,
  npsSummary,
  npsText,
  npsTone,
  staffRows,
  type NpsScore,
  type StaffNpsClient,
} from "@/domain/client-nps";
import type { User } from "@/domain/myyes";
import { withGrants } from "./access-fixture";

let demo: Record<string, unknown>;
let search: Record<string, unknown>;
let answers: Record<string, unknown>;
let calls: string[];
const navigate = vi.fn();
vi.mock("@/components/myyes/context", () => ({ useDemo: () => demo }));
vi.mock("@/lib/navigation", () => ({
  Link: ({ children }: { children: ReactNode }) => <span>{children}</span>,
  useNavigate: () => navigate,
  useSearch: () => search,
  useOpenHref: () => vi.fn(),
  usePath: () => "/portal/nps",
}));
vi.mock("@/api/platform", async (original) => ({
  ...(await original<typeof import("@/api/platform")>()),
  api: async (_area: string, path: string) => {
    calls.push(path);
    const found = answers[path.split("?")[0]!];
    if (found instanceof Error) throw found;
    if (found === undefined) throw new ApiError(404, "Not found");
    return found;
  },
}));

const score = (nps: number | null, promoters = 0, passives = 0, detractors = 0): NpsScore => ({
  nps,
  answers: promoters + passives + detractors,
  promoters,
  passives,
  detractors,
  promoterPercent: promoters * 10,
  passivePercent: passives * 10,
  detractorPercent: detractors * 10,
  average: 7.5,
});
const overview = {
  score: score(40, 6, 2, 2),
  aboutYes: score(-20, 1, 2, 2),
  aboutClient: score(100, 5),
};
const summary = {
  ...overview,
  answers: { total: 31, surveys: 9, people: 8, unidentified: 1 },
  lastSurveyOn: "2026-12-20",
  trend: [
    { month: "2026-11", nps: -50, answers: 4 },
    { month: "2026-12", nps: null, answers: 0 },
    { month: "2027-01", nps: 100, answers: 6 },
  ],
  campaigns: [
    {
      ...overview,
      name: "A new campaign",
      answers: 31,
      surveys: 9,
      averageRating: 4.5,
      firstSentOn: "2026-11-01",
      lastSentOn: "2026-12-20",
    },
  ],
  locations: [
    { id: 3, name: "Warehouse", ...score(50, 2, 2) },
    { id: 4, name: "Plant", ...score(null) },
  ],
  unconfirmedAnswers: 5,
  feed: { state: "historical", checkedAt: null },
};
const entry = {
  id: 1,
  campaign: "A new campaign",
  question: "Anything else?",
  answer: "<img src=x onerror=alert(1)> Good team",
  about: null,
  sentOn: "2026-12-20",
  office: "North",
  site: null,
};
const empty = {
  ...summary,
  score: score(null),
  aboutYes: score(null),
  aboutClient: score(null),
  answers: { total: 0, surveys: 0, people: 0, unidentified: 0 },
  lastSurveyOn: null,
  trend: [],
  campaigns: [],
  locations: [],
  unconfirmedAnswers: 0,
};
const show = (node: ReactNode = <NpsSurvey />) =>
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retryDelay: 1 } } })}
    >
      {node}
    </QueryClientProvider>,
  );
const person = (): User => ({ ...withGrants("nps"), email: "person@demo.example" });

// The charts measure themselves; jsdom has no sizes.
vi.stubGlobal(
  "ResizeObserver",
  class {
    observe() {}
    unobserve() {}
    disconnect() {}
  },
);

beforeEach(() => {
  search = {};
  calls = [];
  navigate.mockClear();
  demo = { company: "Demo", client: person(), preview: null, operational: null };
  answers = {
    "/access/scope": {
      clients: [{ id: 1, name: "Demo" }],
      sites: [
        { id: 3, clientId: 1, name: "Warehouse", city: null, state: null },
        { id: 4, clientId: 1, name: "Plant", city: null, state: null },
      ],
    },
    "/nps": summary,
    "/nps/comments": { total: 120, page: 1, pageSize: 50, items: [entry] },
    "/nps/responses": {
      total: 1,
      page: 1,
      pageSize: 50,
      items: [
        { ...entry, type: "nps", score: 9, answer: "9", group: "promoter", completedOn: null },
      ],
    },
  };
});
afterEach(cleanup);

describe("NPS wording and filters", () => {
  it("keeps no score apart from 0 and shows the sign", () => {
    expect([null, 0, 40, -7].map(npsText)).toEqual(["N/A", "0", "+40", "−7"]);
    expect([null, 50, 49, 29, 0, -1].map(npsTone)).toEqual([
      "neutral",
      "green",
      "blue",
      "amber",
      "amber",
      "rose",
    ]);
  });
  it("ignores an address it does not understand", () => {
    expect(npsFilters({ from: "x", to: "2026-12-01", type: "toString", page: -2 })).toMatchObject({
      from: undefined,
      to: "2026-12-01",
      type: undefined,
      page: 1,
      sort: "newest",
      view: "comments",
    });
    expect(npsQuery({ siteId: 3, campaign: "A & B", from: undefined })).toBe(
      "?siteId=3&campaign=A+%26+B",
    );
  });
  it("warns unless updates are current, and refuses an impossible score", () => {
    expect(feedNotice({ state: "active", checkedAt: null })).toBeNull();
    for (const state of ["paused", "historical"] as const)
      expect(feedNotice({ state, checkedAt: null })).toMatch(/paused/);
    expect(feedNotice({ state: "delayed", checkedAt: null })).toMatch(/did not arrive/);
    expect(npsSummary.safeParse({ ...summary, score: score(101) }).success).toBe(false);
  });
});

describe("NPS Survey page", () => {
  it("shows the platform's numbers, campaigns, locations and comments as plain text", async () => {
    show();
    expect((await screen.findAllByText("+40")).length).toBeGreaterThan(1);
    expect(screen.getByText("−20", { selector: ".metric strong" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "A new campaign" })).toBeInTheDocument();
    expect(screen.getByText(/stored answers only/)).toBeInTheDocument();
    const places = within(screen.getByRole("table", { name: "NPS by location" }));
    expect(places.getByText("Plant").closest("tr")).toHaveTextContent("N/A");
    expect(screen.getByText(/not yet confirmed \(5 answers\)/)).toBeInTheDocument();
    expect(await screen.findByText(/<img src=x/)).toBeInTheDocument();
    expect(document.querySelector("img")).toBeNull();
    const months = screen.getByText("Month sent").closest("table")!;
    expect([...months.querySelectorAll("tbody tr")].map((r) => r.textContent)).toEqual([
      "Nov 2026−504",
      "Dec 2026N/A0",
      "Jan 2027+1006",
    ]);
    expect(screen.getByText("Page 1 of 3")).toBeInTheDocument();
  });
  it("asks for the chosen location, campaign and dates everywhere", async () => {
    search = { location: "Warehouse", campaign: "A new campaign", from: "2026-11-01", page: 2 };
    show();
    await screen.findByText(/<img src=x/);
    const asked = calls.filter((c) => c.startsWith("/nps"));
    expect(asked).toHaveLength(2);
    for (const path of asked) {
      expect(path).toContain("siteId=3");
      expect(path).toContain("campaign=A+new+campaign");
      expect(path).toContain("from=2026-11-01");
    }
    expect(asked.find((c) => c.startsWith("/nps/comments"))).toContain("page=2");
  });
  it("asks nothing for a location outside the person's access", async () => {
    search = { location: "Secret" };
    show();
    expect(await screen.findByText(/don't have access to this location/)).toBeInTheDocument();
    expect(calls.filter((c) => c.startsWith("/nps"))).toEqual([]);
  });
  it("shows staff previews a notice and asks for nothing", () => {
    demo = { ...demo, preview: "Demo" };
    show();
    expect(screen.getByText(/not in a staff preview/)).toBeInTheDocument();
    expect(calls).toEqual([]);
  });
  it("says so when there are no answers", async () => {
    answers["/nps"] = empty;
    show();
    expect(await screen.findByText("No survey answers in this view.")).toBeInTheDocument();
    expect(screen.queryByText("Associate feedback")).toBeNull();
  });
  it("keeps the scores when the comments fail, and can try again", async () => {
    answers["/nps/comments"] = new ApiError(400, "Comments are not available.");
    show();
    expect(await screen.findByText("Comments are not available.")).toBeInTheDocument();
    expect(screen.getByText("Survey campaigns")).toBeInTheDocument();
    answers["/nps/comments"] = { total: 0, page: 1, pageSize: 50, items: [] };
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No comments in this view.")).toBeInTheDocument();
  });
  it("lists single answers, and a new filter starts at the first page", async () => {
    search = { view: "responses", status: "promoter", page: 3 };
    show();
    const table = await screen.findByRole("table", { name: "Survey answers" });
    expect(table).toHaveTextContent("Promoter");
    expect(table).toHaveTextContent("Not yet confirmed");
    expect(calls.find((c) => c.startsWith("/nps/responses"))).toContain("group=promoter");
    fireEvent.change(screen.getByLabelText("Sort"), { target: { value: "oldest" } });
    const change = navigate.mock.lastCall![0].search(search);
    expect(change).toMatchObject({ sort: "oldest", page: undefined, view: "responses" });
  });
});

describe("staff NPS", () => {
  const client = (id: number, name: string, results: object | null): StaffNpsClient =>
    ({
      id,
      name,
      feed: { state: results ? "historical" : "unavailable", checkedAt: null },
      results: results && {
        ...overview,
        allAnswers: 31,
        lastSurveyOn: "2026-12-20",
        unconfirmedAnswers: 2,
        locations: [{ id: 9, name: "Dock", ...score(0, 1, 0, 1) }],
        ...results,
      },
    }) as StaffNpsClient;
  const clients = [
    client(1, "Alder", {}),
    client(2, "Birch", { score: score(null), allAnswers: 3, lastSurveyOn: null }),
    client(3, "Cedar", { score: score(null), allAnswers: 0, lastSurveyOn: null }),
    client(4, "Dogwood", null),
  ];
  const names = (change: object) =>
    staffRows(clients, { q: "", filter: "", sort: "name", up: true, ...change }).map((c) => c.name);

  it("searches, filters and sorts, with missing values last", () => {
    expect(names({ q: " ced" })).toEqual(["Cedar"]);
    expect(names({ filter: "scores" })).toEqual(["Alder"]);
    expect(names({ filter: "no-scores" })).toEqual(["Birch"]);
    expect(names({ filter: "none" })).toEqual(["Cedar"]);
    expect(names({ filter: "check" })).toEqual(["Dogwood"]);
    expect(names({ sort: "nps", up: true })[0]).toBe("Alder");
    expect(names({ sort: "nps", up: false })[0]).toBe("Alder");
  });

  const report = {
    ...overview,
    trend: summary.trend,
    campaigns: [{ name: "A new campaign", ...overview.score }],
    coverage: { clients: 4, withScores: 1, withAnswers: 2, unavailable: 1 },
    clients,
    syncOnHold: true,
  };
  function Tiles({ allowed }: { allowed: boolean }) {
    const nps = useStaffNps(demo["staff"] as User, allowed);
    return (
      <>
        {nps
          .tiles(() => undefined)
          .map((t) => (
            <p key={t.label}>{`${t.label}: ${t.value}`}</p>
          ))}
        <StaffNpsModals report={nps.report} open="client" onClose={() => undefined} />
      </>
    );
  }
  it("fills the tiles and the client report from the platform", async () => {
    demo = { staff: person() };
    answers["/staff/nps"] = report;
    show(<Tiles allowed />);
    expect(await screen.findByText("Company NPS: +40")).toBeInTheDocument();
    expect(screen.getByText("Client NPS: 1")).toBeInTheDocument();
    expect(screen.getByText("Check needed", { selector: ".badge" })).toBeInTheDocument();
    expect(screen.queryByText("Dock")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Alder" }));
    expect(screen.getByText("Dock")).toBeInTheDocument();
  });
  it("asks for nothing without the permission", async () => {
    demo = { staff: person() };
    show(<Tiles allowed={false} />);
    await waitFor(() => expect(screen.queryByText(/NPS:/)).toBeNull());
    expect(calls).toEqual([]);
  });
});
