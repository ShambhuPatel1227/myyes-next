import { z } from "zod";

/** Access Review as the platform reports it. Saving a finding does not change access. */

const id = z.number().int().positive();
const text = z.string();

export const FLAG_LABEL = {
  expired_invite: "Expired invite",
  pending_invite: "Pending invite",
  never_logged_in: "Never logged in",
  stale_login: "Stale login",
  custom_page_access: "Custom page access",
  inactive_client: "Inactive client",
  inactive_staff_profile: "Inactive staff profile",
  inactive_with_assignments: "Inactive with assignments",
  view_all_clients: "Can view all clients",
  super_admin: "Super admin",
  manage_users: "Can manage users",
  no_client_assignments: "No client assignments",
} as const;
export type AccessFlag = keyof typeof FLAG_LABEL;
const flag = z.enum(Object.keys(FLAG_LABEL) as [AccessFlag, ...AccessFlag[]]);

export const RISK = {
  critical: ["Critical", "rose"],
  review: ["Review", "amber"],
  normal: ["Normal", "green"],
} as const;

export const REVIEW_STATUS = {
  open: "Open",
  reviewed: "Reviewed",
  deferred: "Deferred",
  resolved: "Resolved",
  dismissed: "Dismissed",
} as const;
export type ReviewStatus = keyof typeof REVIEW_STATUS;

export const KIND = {
  portal_user: "Portal user",
  staff_profile: "Staff",
} as const;

export const DISPLAY_STATUS = {
  active: "Active",
  pending: "Pending invite",
  expired_invite: "Expired invite",
  inactive: "Inactive",
} as const;

const accessRow = z.object({
  kind: z.enum(["portal_user", "staff_profile"]),
  findingKey: text,
  risk: z.enum(["critical", "review", "normal"]),
  flags: z.array(flag),
  status: z.enum(["active", "pending", "expired_invite", "inactive"]),
  userId: id,
  name: text,
  email: text,
  role: text,
  scope: text,
  clientId: id.nullable(),
  clientName: text,
  lastLoginAt: text.nullable(),
  activeSessions: z.number().int().nullable(),
  pageAccess: text,
  assignedCount: z.number().int().nullable(),
  reviewStatus: z.enum(["open", "reviewed", "deferred", "resolved", "dismissed"]),
  reviewerEmail: text,
  reviewedAt: text.nullable(),
  reviewNote: text,
});

export const accessReviewReport = z.object({
  generatedAt: text,
  summary: z.object({
    portalUsers: z.number().int(),
    staffProfiles: z.number().int(),
    usersNeedingReview: z.number().int(),
    expiredInvites: z.number().int(),
    staffNeedingReview: z.number().int(),
    openFindings: z.number().int(),
    findingsNeedingReview: z.number().int(),
  }),
  rows: z.array(accessRow),
});

export const savedFinding = z.object({
  findingKey: text,
  status: z.enum(["open", "reviewed", "deferred", "resolved", "dismissed"]),
  reviewerEmail: text,
  reviewedAt: text.nullable(),
  note: text,
});

export type AccessReviewReport = z.infer<typeof accessReviewReport>;
export type AccessReviewRow = AccessReviewReport["rows"][number];

export interface AccessReviewFilters {
  kind?: string | undefined;
  risk?: string | undefined;
  action?: string | undefined;
  status?: string | undefined;
  q?: string | undefined;
}

const ELEVATED: AccessFlag[] = ["view_all_clients", "super_admin", "manage_users"];

export function matchesSignal(row: AccessReviewRow, signal: string | undefined): boolean {
  if (!signal) return true;
  if (signal === "needs_review") return row.risk !== "normal";
  if (signal === "expired_invites")
    return row.status === "expired_invite" || row.flags.includes("expired_invite");
  if (signal === "staff_elevated")
    return row.kind === "staff_profile" && row.flags.some((flag) => ELEVATED.includes(flag));
  if (signal === "inactive")
    return row.status === "inactive" || row.flags.includes("inactive_staff_profile");
  if (signal === "no_assignments") return row.flags.includes("no_client_assignments");
  return row.flags.some((flag) => flag === signal);
}

export function filterAccessReview(
  rows: AccessReviewRow[],
  f: AccessReviewFilters,
): AccessReviewRow[] {
  const words = (f.q ?? "").trim().toLowerCase();
  return rows.filter((row) => {
    if (f.kind && row.kind !== f.kind) return false;
    if (f.risk && (f.risk === "attention" ? row.risk === "normal" : row.risk !== f.risk))
      return false;
    if (!matchesSignal(row, f.action)) return false;
    if (f.status && row.reviewStatus !== f.status) return false;
    if (!words) return true;
    return [
      row.name,
      row.email,
      row.clientName,
      row.scope,
      row.role,
      row.reviewStatus,
      row.reviewerEmail,
      row.reviewNote,
      ...row.flags.map((item) => FLAG_LABEL[item]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(words);
  });
}
