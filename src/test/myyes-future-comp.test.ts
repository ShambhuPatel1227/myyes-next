import { describe, expect, it } from "vitest";
import { seedAdmin } from "@/api/admin-mock";
import { FUTURE_COMP, futureAssociates, futureReqs } from "@/api/future-comp";
import { NOW, associates, seedTickets } from "@/api/mock";
import { portalSignIn, staffSignIn } from "@/domain/auth";
import { forClient, jobNo, jobStatus, nextJobId } from "@/domain/job-orders";
import { accounts } from "@/domain/myyes";
import { dueState } from "@/domain/response-time";

describe("Future Comp sample data", () => {
  it("has the five job orders from the handoff", () => {
    expect(
      futureReqs.map((r) => [jobNo(r.id), r.title, r.positions, r.filled, jobStatus(r)]),
    ).toEqual([
      ["JO-48190", "Packer", 4, 2, "Open"],
      ["JO-48160", "Line Worker", 6, 6, "Closed"],
      ["JO-48201", "Machine Operator", 2, 0, "Open"],
      ["JO-48177", "Forklift Operator", 3, 3, "Closed"],
      ["JO-48214", "Shipping Clerk", 2, 1, "On Hold"],
    ]);
  });
  it("keeps filled counts and placed associates in step", () => {
    for (const r of futureReqs)
      expect(futureAssociates.filter((a) => a.order === r.id)).toHaveLength(r.filled);
  });
  it("names at least 16 associates by first name and last initial", () => {
    expect(futureAssociates.length).toBeGreaterThanOrEqual(16);
    for (const a of futureAssociates) expect(a.name).toMatch(/^[A-Z][a-z]+ [A-Z]\.$/);
  });
  it("never repeats a request or job number", () => {
    const ids = seedTickets.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const jobs = seedAdmin.reqs.map((r) => r.id);
    expect(new Set(jobs).size).toBe(jobs.length);
  });
  it("shows every colour of the response light", () => {
    const lights = new Set(
      seedTickets.filter((t) => t.kind === "New order").map((t) => dueState(t, NOW).light),
    );
    for (const l of ["green", "yellow", "red", "done"]) expect(lights).toContain(l);
  });
  it("lets every sample account sign in", () => {
    for (const a of accounts) {
      const input = { email: a.email, password: "Demo@2026" };
      const r =
        a.area === "admin" ? staffSignIn(input, seedAdmin.staff) : portalSignIn(input, seedAdmin);
      expect(r.ok, a.email).toBe(true);
    }
  });
});

describe("job orders", () => {
  it("gives a client its own associates, or the shared sample list", () => {
    expect(forClient(seedAdmin.associates, FUTURE_COMP)).toHaveLength(futureAssociates.length);
    expect(forClient(seedAdmin.associates, "Northwind Packaging Co.")).toHaveLength(
      associates.length,
    );
  });
  it("starts new numbers at JO-48230 and never reuses one", () => {
    expect(nextJobId(seedAdmin.reqs)).toBe("48230");
    expect(nextJobId([...seedAdmin.reqs, { id: "48230" }])).toBe("48231");
  });
});
