import { describe, expect, it } from "vitest";
import {
  addDays,
  assignmentLimits,
  assignmentReport,
  filterAssignments,
  type ReportRow,
} from "@/domain/staff-assignments";

const base = {
  risk: "normal",
  flags: [],
  nextStep: "Nothing to do.",
  clientId: 1,
  clientName: "Demo Packaging",
  clientActive: true,
  branchName: "North Branch",
} as const;
const person = {
  ...base,
  kind: "assignment",
  id: 1,
  version: 1,
  userId: 4,
  state: "current",
  startsOn: "2027-01-01",
  endsOn: null,
  isPrimary: true,
  receivesNotifications: true,
  canPreview: false,
  staffName: "Pat Lee",
  staffEmail: "pat@yes.example",
  staffStatus: "active",
  roleCode: "account_manager",
  roleName: "Account Manager",
  previewByRole: false,
  canManage: true,
} as const;
const rows = assignmentReport.shape.rows.parse([
  person,
  { ...person, id: 2, staffName: "Sam Roe", staffEmail: "sam@yes.example", state: "ended" },
  {
    ...person,
    id: 3,
    staffName: "Kim Fox",
    staffEmail: "kim@yes.example",
    risk: "review",
    flags: ["notifications_off"],
  },
  {
    ...base,
    kind: "client_gap",
    clientId: 2,
    clientName: "Demo Logistics",
    risk: "critical",
    flags: ["no_staff"],
    assignedCount: 0,
  },
]);
const names = (found: ReportRow[]) =>
  found.map((r) => (r.kind === "assignment" ? r.staffName : r.clientName));

describe("staff assignments", () => {
  it("hides ended assignments until they are asked for", () => {
    expect(names(filterAssignments(rows, {}))).toEqual(["Pat Lee", "Kim Fox", "Demo Logistics"]);
    expect(names(filterAssignments(rows, { status: "ended" }))).toEqual(["Sam Roe"]);
    expect(filterAssignments(rows, { status: "all" })).toHaveLength(4);
  });

  it("filters by risk, record, signal, client and words", () => {
    expect(names(filterAssignments(rows, { risk: "attention" }))).toEqual([
      "Kim Fox",
      "Demo Logistics",
    ]);
    expect(names(filterAssignments(rows, { risk: "critical" }))).toEqual(["Demo Logistics"]);
    expect(names(filterAssignments(rows, { kind: "client_gap" }))).toEqual(["Demo Logistics"]);
    expect(names(filterAssignments(rows, { reason: "notifications_off" }))).toEqual(["Kim Fox"]);
    expect(names(filterAssignments(rows, { client: "2" }))).toEqual(["Demo Logistics"]);
    expect(names(filterAssignments(rows, { q: " PAT@yes " }))).toEqual(["Pat Lee"]);
    expect(names(filterAssignments(rows, { q: "no staff" }))).toEqual(["Demo Logistics"]);
  });

  it("limits what a role can be given", () => {
    expect(assignmentLimits({ readOnly: true, mayPreview: false })).toEqual({
      primary: false,
      notifications: false,
      preview: false,
    });
    expect(assignmentLimits({ readOnly: false, mayPreview: true }).preview).toBe(true);
    expect(assignmentLimits(undefined).primary).toBe(false);
  });

  it("moves days across months and clock changes", () => {
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2027-03-13", 2)).toBe("2027-03-15");
  });
});
