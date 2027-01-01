import { z } from "zod";

/** Staff Certification as the platform reports it. The page does not change access. */

const id = z.number().int().positive();
const text = z.string();

export const FLAG_LABEL = {
  inactive_staff_profile: "Inactive staff profile",
  has_client_assignments: "Has client assignments",
  inactive_profile_with_assignments: "Inactive with assignments",
  missing_client_assignments: "No client assignments",
  missing_branch: "No branch",
  elevated_permissions: "Elevated permissions",
  super_admin: "Super admin",
  active_admin_session: "Active session",
} as const;
export type CertificationFlag = keyof typeof FLAG_LABEL;
const flag = z.enum(Object.keys(FLAG_LABEL) as [CertificationFlag, ...CertificationFlag[]]);

export const RISK = {
  critical: ["Critical", "rose"],
  review: ["Review", "amber"],
  normal: ["Normal", "green"],
} as const;

const certificationRow = z.object({
  userId: id,
  name: text,
  email: text,
  role: text,
  status: z.enum(["active", "inactive"]),
  assignedCount: z.number().int(),
  assignedClients: text,
  branchCount: z.number().int(),
  branchNames: text,
  scope: text,
  activeSessions: z.number().int(),
  lastLoginAt: text.nullable(),
  permissions: z.array(text),
  flags: z.array(flag),
  risk: z.enum(["critical", "review", "normal"]),
  disposition: text,
});

export const certificationReport = z.object({
  generatedAt: text,
  summary: z.object({
    totalIdentities: z.number().int(),
    needsReview: z.number().int(),
    missingProfiles: z.number().int(),
    inactiveWithAssignments: z.number().int(),
    elevated: z.number().int(),
    critical: z.number().int(),
  }),
  rows: z.array(certificationRow),
});

export type CertificationReport = z.infer<typeof certificationReport>;
export type CertificationRow = CertificationReport["rows"][number];

export interface CertificationFilters {
  risk?: string | undefined;
  action?: string | undefined;
  q?: string | undefined;
}

export function filterCertification(
  rows: CertificationRow[],
  f: CertificationFilters,
): CertificationRow[] {
  const words = (f.q ?? "").trim().toLowerCase();
  return rows.filter((row) => {
    if (f.risk && (f.risk === "attention" ? row.risk === "normal" : row.risk !== f.risk))
      return false;
    if (f.action === "missing_scope") {
      if (
        !row.flags.includes("missing_client_assignments") &&
        !row.flags.includes("missing_branch")
      )
        return false;
    } else if (f.action && !row.flags.some((item) => item === f.action)) return false;
    if (!words) return true;
    return [
      row.name,
      row.email,
      row.role,
      row.assignedClients,
      row.branchNames,
      row.scope,
      row.disposition,
      ...row.flags.map((item) => FLAG_LABEL[item]),
    ]
      .join(" ")
      .toLowerCase()
      .includes(words);
  });
}
