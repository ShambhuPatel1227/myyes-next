import { describe, expect, it } from "vitest";
import {
  alertView,
  changeNote,
  dashboardQuery,
  dashboardWidgets,
  type DashboardKpi,
  type DashboardReport,
} from "@/domain/client-dashboard";
import { drawReport, reportName, reportTiles } from "@/domain/dashboard-pdf";

const kpi = (more: Partial<DashboardKpi> = {}): DashboardKpi => ({
  value: 12,
  previous: 10,
  change: 20,
  unit: "percent",
  comparison: "ok",
  ...more,
});
const report = (more: Partial<DashboardReport> = {}): DashboardReport => ({
  period: { code: "last_month", start: "2026-11-01", end: "2026-11-30", partial: false },
  previous: { start: "2026-10-01", end: "2026-10-31" },
  today: "2026-12-31",
  availableFrom: "2025-01-01",
  kpis: {
    headcount: kpi(),
    starts: kpi({ value: 0, previous: 3, change: -100 }),
    endings: kpi(),
    turnover: kpi({ value: null, previous: null, change: null, comparison: "none" }),
    openOrders: {
      value: 4,
      requested: 20,
      filled: 15,
      open: 5,
      fillRate: 75,
      openedLast7Days: 1,
    },
  },
  shifts: [],
  unavailable: [{ part: "fills", reason: "error" }],
  accountManager: "Alex Partner",
  freshness: {
    headcount: { lastUpdated: "2026-12-31T15:00:00Z", updateFailed: false },
    orders: { lastUpdated: null, updateFailed: true },
  },
  client: "Demo Packaging & Co.",
  scope: "All locations",
  generatedAt: "2026-12-31T16:00:00Z",
  ...more,
});

describe("dashboard wording", () => {
  it("compares with the period before only when there is one", () => {
    expect(changeNote(kpi())).toBe("▲ 20.0% · Prior: 10");
    expect(changeNote(kpi({ change: -1.5, unit: "points" }))).toBe("▼ 1.5 pts · Prior: 10%");
    expect(changeNote(kpi({ change: 0 }))).toBe("No change · Prior: 10");
    expect(changeNote(kpi({ previous: 0, change: null, comparison: "from_zero" }))).toBe(
      "Prior: 0",
    );
    expect(changeNote(kpi({ previous: null, change: null, comparison: "none" }))).toBe(
      "No earlier period to compare",
    );
  });
  it("links each alert to the records it counts", () => {
    expect(
      alertView({
        kind: "starting_short",
        tone: "rose",
        count: 2,
        key: "JO-5",
        title: "Packer",
        startDate: "2026-12-28",
        today: false,
      }),
    ).toMatchObject({ text: "JO-5 still needs 2 packers for Monday", params: { id: "JO-5" } });
    expect(alertView({ kind: "orders_to_approve", tone: "amber", count: 2, key: null })).toEqual({
      text: "2 orders are waiting for your approval",
      to: "/portal/orders",
    });
    expect(
      alertView({
        kind: "near_conversion",
        tone: "amber",
        count: 1,
        hours: 40,
        limit: 480,
        pending: 1,
      }),
    ).toMatchObject({
      text: "1 associate is within 40 hours of conversion (1 already requested)",
      search: { view: "soon" },
    });
    expect(
      alertView({
        kind: "recent_endings",
        tone: "amber",
        count: 3,
        start: "2026-12-24",
        end: "2026-12-30",
      }).search,
    ).toEqual({ period: "custom", start: "2026-12-24", end: "2026-12-30" });
    expect(
      alertView({
        kind: "overdue_invoices",
        tone: "rose",
        count: 1,
        over60Days: true,
        asOf: "2026-12-30",
      }),
    ).toMatchObject({
      text: "1 overdue invoice, some over 60 days late",
      search: { status: "pastdue" },
    });
  });
  it("sends the period, both custom dates and the site", () => {
    expect(dashboardQuery({})).toBe("?period=mtd");
    expect(dashboardQuery({ period: "nonsense" })).toBe("?period=mtd");
    expect(
      dashboardQuery({ period: "custom", start: "2026-02-01", end: "2026-02-28", siteId: 3 }),
    ).toBe("?period=custom&start=2026-02-01&end=2026-02-28&siteId=3");
  });
  it("refuses widget data of another shape", () => {
    const answer = (data: unknown) => ({
      period: report().period,
      today: "2026-12-31",
      widgets: { "headcount-card": { status: "ok", data } },
    });
    expect(dashboardWidgets.safeParse(answer({ value: 3 })).success).toBe(true);
    expect(dashboardWidgets.safeParse(answer({ value: "3" })).success).toBe(false);
  });
});

describe("dashboard PDF", () => {
  it("shows the six numbers, and says when one is missing", () => {
    expect(reportTiles(report()).map((t) => [t.title, t.value])).toEqual([
      ["Active associates", "12"],
      ["Associate starts", "0"],
      ["Associate endings", "12"],
      ["Turnover", "N/A"],
      ["Open orders", "4"],
      ["Fills this period", "Unavailable"],
    ]);
  });
  it("names the file after the client, site and dates", () => {
    expect(reportName(report())).toBe(
      "YES_Dashboard_Demo_Packaging_Co_last_month_2026-11-01_to_2026-11-30.pdf",
    );
    expect(reportName(report({ scope: "Warehouse" }))).toContain("_Warehouse_");
  });
  it("is one Letter page with the client, period, scope and real numbers", async () => {
    const pdf = await drawReport(report({ scope: "Warehouse" }), null);
    expect(pdf.getNumberOfPages()).toBe(1);
    expect(pdf.internal.pageSize.getWidth()).toBe(612);
    const text = pdf.output();
    for (const words of [
      "Demo Packaging & Co.",
      "Warehouse",
      "Last month: Nov 1, 2026 - Nov 30, 2026",
      "Up 20.0% | Prior: 10",
      "Alex Partner",
      "did not finish",
    ])
      expect(text).toContain(words);
  });
});
