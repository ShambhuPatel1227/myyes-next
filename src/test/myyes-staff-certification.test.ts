import { describe, expect, it } from "vitest";
import {
  certificationReport,
  filterCertification,
  type CertificationRow,
} from "@/domain/staff-certification";

const assigned = {
  userId: 1,
  name: "Pat Lee",
  email: "pat@yes.example",
  role: "Account Manager",
  status: "active",
  assignedCount: 1,
  assignedClients: "Demo Packaging",
  branchCount: 0,
  branchNames: "",
  scope: "1 assigned · Demo Packaging",
  activeSessions: 1,
  lastLoginAt: "2026-12-31T12:00:00.000Z",
  permissions: [],
  flags: ["has_client_assignments"],
  risk: "normal",
  disposition: "Certify role, permissions, and client scope during staff access review.",
} as const;
const elevated = {
  ...assigned,
  userId: 2,
  name: "Sam Roe",
  email: "sam@yes.example",
  role: "Super Admin",
  assignedCount: 0,
  assignedClients: "",
  branchCount: 0,
  branchNames: "",
  scope: "All clients",
  flags: ["elevated_permissions", "super_admin"],
  risk: "review",
  disposition: "Certify elevated permissions against the approved role template.",
} as const;
const inactive = {
  ...assigned,
  userId: 3,
  name: "Kim Fox",
  email: "kim@yes.example",
  status: "inactive",
  flags: ["inactive_staff_profile", "has_client_assignments", "inactive_profile_with_assignments"],
  risk: "review",
  disposition:
    "Review assigned clients and owner before any assignment removal or profile deactivation cleanup.",
} as const;
const rows = certificationReport.shape.rows.parse([assigned, elevated, inactive]);
const names = (found: CertificationRow[]) => found.map((row) => row.name);

describe("staff certification", () => {
  it("filters by risk, signal and words", () => {
    expect(names(filterCertification(rows, {}))).toEqual(["Pat Lee", "Sam Roe", "Kim Fox"]);
    expect(names(filterCertification(rows, { risk: "attention" }))).toEqual(["Sam Roe", "Kim Fox"]);
    expect(names(filterCertification(rows, { action: "elevated_permissions" }))).toEqual([
      "Sam Roe",
    ]);
    expect(
      names(filterCertification(rows, { action: "inactive_profile_with_assignments" })),
    ).toEqual(["Kim Fox"]);
    expect(names(filterCertification(rows, { q: " packaging " }))).toEqual(["Pat Lee", "Kim Fox"]);
  });
});
