import { describe, expect, it } from "vitest";
import { NOW } from "@/api/mock";
import { requisitions } from "@/api/orders-mock";
import {
  ACTIVITY_NODES,
  CURRENT_NODES,
  clientOrders,
  exportRows,
  nodeCount,
  pipelineDetail,
  sortOrders,
  stageCandidates,
} from "@/domain/portal-orders";

const NN = "Northwind Packaging Co.";
const rows = clientOrders(requisitions, NN, null, NOW);

describe("client orders", () => {
  it("lists the client's open requisitions and follows the location view", () => {
    expect(rows.every((r) => !r.req.closed && r.req.client === NN)).toBe(true);
    const ogden = clientOrders(requisitions, NN, ["Ogden Plant"], NOW);
    expect(ogden.length).toBeGreaterThan(0);
    expect(ogden.every((r) => r.location === "Ogden Plant")).toBe(true);
    expect(rows.find((r) => r.id === "990207")?.status).toBe("Filled");
  });
  it("sorts by any column and exports every column", () => {
    const byDays = sortOrders(rows, "days:desc");
    expect(byDays[0]!.days).toBeGreaterThanOrEqual(byDays.at(-1)!.days);
    expect(sortOrders(rows, "nope:asc")).toBe(rows);
    expect(Object.keys(exportRows(rows)[0]!)).toEqual([
      "Job Title",
      "Location",
      "Positions Open",
      "Positions Filled",
      "Date Opened",
      "Days Open",
      "Status",
      "Fill Rate %",
      "Fill Status",
    ]);
  });
});

describe("pipeline", () => {
  const r = requisitions.find((x) => x.id === "990204")!;
  it("keeps current status exclusive and activity cumulative", () => {
    const current = CURRENT_NODES.reduce((a, n) => a + nodeCount(r, n), 0);
    expect(current).toBe(r.candidates.length);
    const placed = ACTIVITY_NODES.find((n) => n.key === "Placed")!;
    expect(
      stageCandidates(r, placed)
        .map((c) => c.status)
        .sort(),
    ).toEqual(["Placed", "Started", "Started"]);
  });
  it("summarises the detail view", () => {
    const d = pipelineDetail(r);
    expect(d).toMatchObject({ total: 4, active: 4, placed: 3, started: 2 });
    const started = d.rows.find((x) => x.status === "Started")!;
    expect(started.background).toBe("Clear");
    expect(started.started).not.toBeNull();
  });
});
