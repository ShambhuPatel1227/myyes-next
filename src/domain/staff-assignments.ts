import { z } from "zod";

/** Staff-to-client assignments as the platform reports them. Dates are Mountain Time days. */

const id = z.number().int().positive();
const text = z.string();

export const FLAG_LABEL = {
  no_staff: "No staff",
  no_primary: "No primary",
  inactive_staff: "Inactive staff",
  inactive_client: "Inactive client",
  primary_conflict: "Primary conflict",
  notifications_off: "Notifications off",
} as const;
export type AssignmentFlag = keyof typeof FLAG_LABEL;
const flag = z.enum(Object.keys(FLAG_LABEL) as [AssignmentFlag, ...AssignmentFlag[]]);

export const RISK = {
  critical: ["Critical", "rose"],
  review: ["Review", "amber"],
  normal: ["Normal", "green"],
} as const;
export const STATE = {
  current: ["Current", "green"],
  scheduled: ["Scheduled", "blue"],
  ended: ["Ended", "neutral"],
} as const;

const finding = z.object({
  risk: z.enum(["critical", "review", "normal"]),
  flags: z.array(flag),
  nextStep: text,
  clientId: id,
  clientName: text,
  clientActive: z.boolean(),
  branchName: text,
});
export const savedAssignment = z.object({
  id,
  version: id,
  userId: id,
  clientId: id,
  state: z.enum(["current", "scheduled", "ended"]),
  startsOn: text,
  /** First day without access. */
  endsOn: text.nullable(),
  isPrimary: z.boolean(),
  receivesNotifications: z.boolean(),
  canPreview: z.boolean(),
});
const assignment = finding.extend(savedAssignment.shape).extend({
  kind: z.literal("assignment"),
  staffName: text,
  staffEmail: text,
  staffStatus: z.enum(["invited", "active", "inactive"]),
  roleCode: text,
  roleName: text,
  /** Their role already opens this client's portal, whatever the assignment says. */
  previewByRole: z.boolean(),
  canManage: z.boolean(),
});
const clientGap = finding.extend({
  kind: z.literal("client_gap"),
  assignedCount: z.number().int().nonnegative(),
});
const count = z.number().int().nonnegative();
export const assignmentReport = z.object({
  generatedAt: text,
  canAssign: z.boolean(),
  summary: z.object({
    assignments: count,
    needsReview: count,
    critical: count,
    inactiveStaff: count,
    clientGaps: count,
  }),
  rows: z.array(z.discriminatedUnion("kind", [assignment, clientGap])),
});
export const assignmentOptions = z.object({
  staff: z.array(
    z.object({
      id,
      name: text,
      email: text,
      roleName: text,
      readOnly: z.boolean(),
      mayPreview: z.boolean(),
    }),
  ),
  clients: z.array(z.object({ id, name: text })),
});

export type AssignmentReport = z.infer<typeof assignmentReport>;
export type ReportRow = AssignmentReport["rows"][number];
export type AssignmentRow = z.infer<typeof assignment>;
export type AssignmentOptions = z.infer<typeof assignmentOptions>;
export type StaffOption = AssignmentOptions["staff"][number];

export interface AssignmentFilters {
  risk?: string | undefined;
  kind?: string | undefined;
  /** A finding, such as "no_primary". */
  reason?: string | undefined;
  /** "ended" or "all"; anything else shows current and scheduled assignments. */
  status?: string | undefined;
  client?: string | undefined;
  q?: string | undefined;
}

export function filterAssignments(rows: ReportRow[], f: AssignmentFilters): ReportRow[] {
  const words = (f.q ?? "").trim().toLowerCase();
  return rows.filter((row) => {
    const ended = row.kind === "assignment" && row.state === "ended";
    if (f.status === "ended" ? !ended : f.status !== "all" && ended) return false;
    if (f.risk && (f.risk === "attention" ? row.risk === "normal" : row.risk !== f.risk))
      return false;
    if (f.kind && row.kind !== f.kind) return false;
    if (f.reason && !row.flags.some((x) => x === f.reason)) return false;
    if (f.client && String(row.clientId) !== f.client) return false;
    if (!words) return true;
    return [
      row.clientName,
      row.branchName,
      row.nextStep,
      ...row.flags.map((x) => FLAG_LABEL[x]),
      ...(row.kind === "assignment" ? [row.staffName, row.staffEmail, row.roleName] : []),
    ]
      .join(" ")
      .toLowerCase()
      .includes(words);
  });
}

/** What a person's role allows on an assignment. */
export function assignmentLimits(person: Pick<StaffOption, "readOnly" | "mayPreview"> | undefined) {
  return {
    primary: person !== undefined && !person.readOnly,
    notifications: person !== undefined && !person.readOnly,
    preview: person?.mayPreview === true,
  };
}

/** The same calendar day, moved by whole days. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
