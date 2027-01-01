import { describe, expect, it } from "vitest";
import {
  accessReviewReport,
  filterAccessReview,
  matchesSignal,
  type AccessReviewRow,
} from "@/domain/access-review";

const user = {
  kind: "portal_user",
  findingKey: "portal_user:1:normal:no_flags",
  risk: "normal",
  flags: [],
  status: "active",
  userId: 1,
  name: "Pat Lee",
  email: "pat@demo-packaging.example",
  role: "Client Admin",
  scope: "Demo Packaging",
  clientId: 1,
  clientName: "Demo Packaging",
  lastLoginAt: "2026-12-20T12:00:00.000Z",
  activeSessions: 1,
  pageAccess: "default",
  assignedCount: null,
  reviewStatus: "open",
  reviewerEmail: "",
  reviewedAt: null,
  reviewNote: "",
} as const;
const staff = {
  ...user,
  kind: "staff_profile",
  findingKey: "staff_profile:2:review:no_client_assignments",
  risk: "review",
  flags: ["no_client_assignments"],
  userId: 2,
  name: "Sam Roe",
  email: "sam@yes.example",
  role: "Account Manager",
  scope: "0 assigned",
  clientId: null,
  clientName: "",
  lastLoginAt: null,
  activeSessions: null,
  pageAccess: "",
  assignedCount: 0,
} as const;
const expired = {
  ...user,
  findingKey: "portal_user:3:review:expired_invite",
  risk: "review",
  flags: ["expired_invite"],
  status: "expired_invite",
  userId: 3,
  name: "Kim Fox",
  email: "kim@demo-packaging.example",
  reviewStatus: "reviewed",
} as const;
const rows = accessReviewReport.shape.rows.parse([user, staff, expired]);
const names = (found: AccessReviewRow[]) => found.map((row) => row.name);

describe("access review", () => {
  it("filters by kind, risk, signal, review status and words", () => {
    expect(names(filterAccessReview(rows, {}))).toEqual(["Pat Lee", "Sam Roe", "Kim Fox"]);
    expect(names(filterAccessReview(rows, { kind: "staff_profile" }))).toEqual(["Sam Roe"]);
    expect(names(filterAccessReview(rows, { risk: "attention" }))).toEqual(["Sam Roe", "Kim Fox"]);
    expect(names(filterAccessReview(rows, { action: "expired_invites" }))).toEqual(["Kim Fox"]);
    expect(names(filterAccessReview(rows, { action: "no_assignments" }))).toEqual(["Sam Roe"]);
    expect(names(filterAccessReview(rows, { status: "reviewed" }))).toEqual(["Kim Fox"]);
    expect(names(filterAccessReview(rows, { q: " SAM@yes " }))).toEqual(["Sam Roe"]);
  });

  it("matches the old portal signal filters", () => {
    expect(matchesSignal(rows[1]!, "needs_review")).toBe(true);
    expect(matchesSignal(rows[0]!, "needs_review")).toBe(false);
    expect(matchesSignal(rows[2]!, "expired_invites")).toBe(true);
    expect(matchesSignal(rows[1]!, "inactive")).toBe(false);
  });
});
