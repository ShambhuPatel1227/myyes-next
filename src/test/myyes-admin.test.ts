import { describe, it, expect } from "vitest";
import { accounts, can } from "@/domain/myyes";
import {
  closeBlockers,
  firstResponse,
  grade,
  healthScore,
  matchRegion,
  parseBulkInvite,
  passwordProblem,
  readiness,
  roleDefaults,
} from "@/domain/admin";
const staff = (role: string, flags: string[] = []) => ({
  ...accounts.find((a) => a.role === role)!,
  flags,
});
const full = {
  daysSinceLogin: 0,
  loginsLast30: 20,
  featuresUsed: 10,
  featuresEnabled: 10,
  daysSinceQuestion: 1,
  exportsLast30: 5,
  userGrowth: 2,
};
describe("client health score", () => {
  it("adds up to 100 from the six weighted parts", () => expect(healthScore(full)).toBe(100));
  it("weights login recency 25, frequency 20, breadth 20, questions 15, exports 10, growth 10", () => {
    expect(healthScore({ ...full, daysSinceLogin: null })).toBe(75);
    expect(healthScore({ ...full, loginsLast30: 0 })).toBe(80);
    expect(healthScore({ ...full, featuresUsed: 0 })).toBe(80);
    expect(healthScore({ ...full, daysSinceQuestion: null })).toBe(85);
    expect(healthScore({ ...full, exportsLast30: 0 })).toBe(90);
    expect(healthScore({ ...full, userGrowth: 0 })).toBe(90);
  });
  it("grades A at 90, B at 70, C at 50, D at 25, otherwise F", () =>
    expect([90, 89, 70, 69, 50, 49, 25, 24].map(grade)).toEqual([
      "A",
      "B",
      "B",
      "C",
      "C",
      "D",
      "D",
      "F",
    ]));
});
describe("staff permissions", () => {
  it("only super admins get management permissions by default", () => {
    expect(roleDefaults("super_admin")).toHaveLength(5);
    expect(roleDefaults("executive")).toEqual([]);
    expect(roleDefaults("account_manager")).toEqual([]);
  });
  it("governance tabs need a permission for non super admins", () => {
    expect(can(staff("executive"), "access-review")).toBe(false);
    expect(can(staff("executive", ["manageUsers"]), "access-review")).toBe(true);
    expect(can(staff("executive"), "system")).toBe(false);
    expect(can(staff("executive", ["systemHealth"]), "lifecycle")).toBe(true);
    expect(can(staff("super_admin"), "data-health")).toBe(true);
  });
  it("ticket viewer permissions are ignored", () =>
    expect(can(staff("ticket_viewer", ["systemHealth", "manageUsers"]), "system")).toBe(false));
  it("only super admins manage Lightcast, Safety, staff creation and operational preview", () => {
    for (const c of ["lightcast-manage", "safety", "create-staff", "operational-preview"]) {
      expect(can(staff("super_admin"), c)).toBe(true);
      expect(can(staff("account_manager"), c)).toBe(false);
    }
  });
  it("announcements: executive reads, account manager has none, permission lets a role send", () => {
    expect(can(staff("executive"), "announcements")).toBe(true);
    expect(can(staff("executive"), "announce")).toBe(false);
    expect(can(staff("account_manager"), "announcements")).toBe(false);
    expect(can(staff("support", ["sendAnnouncements"]), "announce")).toBe(true);
  });
});
describe("closing tickets", () => {
  it("orders cannot be resolved; they close by recording the order number", () =>
    expect(closeBlockers({ kind: "New order", status: "Received", subject: "x" })).toHaveLength(1));
  it("worker tickets need every worker outcome and a disposition", () => {
    const t = {
      kind: "Named workers",
      status: "Received",
      subject: "x",
      workers: [{ name: "River S." }, { name: "Sofia Martinez", outcome: "available" as const }],
    };
    expect(closeBlockers(t)).toHaveLength(2);
    expect(closeBlockers(t, "Remaining need cancelled")).toEqual([
      "Record an outcome for River S..",
    ]);
    expect(
      closeBlockers(
        { ...t, workers: t.workers.map((w) => ({ ...w, outcome: "declined" as const })) },
        "Filled from pool",
      ),
    ).toEqual([]);
  });
  it("questions can close without conditions", () =>
    expect(closeBlockers({ kind: "Question", status: "Received", subject: "x" })).toEqual([]));
});
describe("first response standing", () => {
  const due = "2026-12-10T19:00:00Z";
  it("covers every state", () => {
    expect(firstResponse({ status: "Received" }, due)).toBe("Deadline unknown");
    expect(firstResponse({ status: "Received", due }, "2026-12-10T18:00:00Z")).toBe(
      "Awaiting response",
    );
    expect(firstResponse({ status: "Received", due }, "2026-12-10T20:00:00Z")).toBe("Overdue");
    expect(firstResponse({ status: "Closed", due }, "2026-12-10T20:00:00Z")).toBe(
      "Closed without response",
    );
    expect(firstResponse({ status: "Closed", due, responded: "2026-12-10T18:00:00Z" }, due)).toBe(
      "Responded on time",
    );
    expect(firstResponse({ status: "Closed", due, responded: "2026-12-10T21:00:00Z" }, due)).toBe(
      "Responded late",
    );
  });
});
describe("admin helpers", () => {
  it("matches a market file name to its region with confidence", () => {
    const regions = ["Salt Lake County, UT", "Weber County, UT", "Utah County, UT"];
    expect(matchRegion("weber-county-dec-2026.xlsx", regions)).toEqual({
      region: "Weber County, UT",
      confidence: 100,
    });
    expect(matchRegion("salt-report.xlsx", regions)?.confidence).toBe(50);
    expect(matchRegion("unknown.xlsx", regions)).toBeNull();
  });
  it("bulk invite flags bad emails, duplicates, missing names and bad roles", () => {
    const rows = parseBulkInvite(
      "email,first_name,last_name,role\na@example.test,A,B,admin\nbad,A,B,viewer\na@example.test,A,B,viewer\nc@example.test,,B,viewer\nd@example.test,D,E,owner\ne@example.test,E,F,",
      ["old@example.test"],
    );
    expect(rows.map((r) => r.error)).toEqual([
      undefined,
      "Invalid email",
      "Already invited",
      "Name required",
      "Role must be admin or viewer",
      undefined,
    ]);
    expect(rows[0]?.role).toBe("admin");
    expect(rows[5]?.role).toBe("viewer");
  });
  it("passwords need 8 characters and a matching confirmation", () => {
    expect(passwordProblem("short", "short")).toBe("Password must be at least 8 characters.");
    expect(passwordProblem("longenough", "different")).toBe("Passwords do not match.");
    expect(passwordProblem("longenough", "longenough")).toBeNull();
  });
  it("readiness is the share of six launch checks", () =>
    expect(
      readiness({
        mapped: true,
        pagesSet: true,
        staffAssigned: true,
        primaryAssigned: false,
        adminInvited: true,
        adminActive: false,
      }),
    ).toBe(67));
});
