import type { Role } from "./myyes";

export type StaffFlag =
  "manageStaff" | "manageClients" | "manageUsers" | "systemHealth" | "sendAnnouncements";
export const flagLabels: Record<StaffFlag, { label: string; unlocks: string }> = {
  manageStaff: {
    label: "Manage staff",
    unlocks: "Staff Access, Access Review, Staff Certification Inventory, Assignments",
  },
  manageClients: {
    label: "Manage clients",
    unlocks: "Deploy and edit clients, page access, staff assignments",
  },
  manageUsers: {
    label: "Manage users",
    unlocks: "Invite and edit portal users, Access Review, Assignments",
  },
  systemHealth: { label: "System health", unlocks: "System, Data Health, Lifecycle, Audit Pack" },
  sendAnnouncements: {
    label: "Send announcements",
    unlocks: "Create and deactivate announcements",
  },
};
export const allFlags = Object.keys(flagLabels) as StaffFlag[];
/** Flags a role starts with. Only super admins get management flags by default. */
export function roleDefaults(role: Role): StaffFlag[] {
  return role === "super_admin" ? [...allFlags] : [];
}

export interface HealthInputs {
  daysSinceLogin: number | null;
  loginsLast30: number;
  featuresUsed: number;
  featuresEnabled: number;
  daysSinceQuestion: number | null;
  exportsLast30: number;
  userGrowth: number;
}
/** Client health, 0-100: login recency 25, login frequency 20, feature breadth 20, question recency 15, exports 10, user growth 10. */
export function healthScore(i: HealthInputs) {
  const recency = (days: number | null, max: number, full: number, zero: number) =>
    days === null
      ? 0
      : days <= full
        ? max
        : days >= zero
          ? 0
          : max * ((zero - days) / (zero - full));
  const parts = {
    loginRecency: recency(i.daysSinceLogin, 25, 2, 45),
    loginFrequency: Math.min(1, i.loginsLast30 / 20) * 20,
    featureBreadth:
      i.featuresEnabled > 0 ? Math.min(1, i.featuresUsed / i.featuresEnabled) * 20 : 0,
    questionRecency: recency(i.daysSinceQuestion, 15, 7, 90),
    exports: Math.min(1, i.exportsLast30 / 5) * 10,
    userGrowth: Math.min(1, Math.max(0, i.userGrowth) / 2) * 10,
  };
  return Math.round(Object.values(parts).reduce((a, b) => a + b, 0));
}
export function grade(score: number) {
  return score >= 90 ? "A" : score >= 70 ? "B" : score >= 50 ? "C" : score >= 25 ? "D" : "F";
}
export function healthBand(g: string) {
  return g === "A" || g === "B" ? "Champions" : g === "C" ? "At Risk" : "Disengaged";
}

export type WorkerOutcome =
  | "contacted"
  | "awaiting_response"
  | "available"
  | "unavailable"
  | "declined"
  | "scheduled"
  | "confirmed_assignment";
export const workerOutcomes: WorkerOutcome[] = [
  "contacted",
  "awaiting_response",
  "available",
  "unavailable",
  "declined",
  "scheduled",
  "confirmed_assignment",
];
export interface CaseLike {
  kind: string;
  status: string;
  subject: string;
  workers?: { name: string; outcome?: WorkerOutcome | undefined }[];
  disposition?: string;
}
export const closedStatuses = ["Closed", "Declined", "Cancelled", "Intake closed"];
export function isClosed(status: string) {
  return closedStatuses.includes(status);
}
export function workflowOf(kind: string) {
  return kind === "New order"
    ? "Order intake"
    : kind === "Named workers"
      ? "Worker request"
      : kind === "Associate request"
        ? "Associate request"
        : "Question";
}
export function isBillingQuestion(t: CaseLike) {
  return t.kind === "Question" && /invoice|billing/i.test(t.subject);
}
/** Reasons a ticket cannot be resolved yet. Empty means it can close. */
export function closeBlockers(t: CaseLike, disposition = t.disposition ?? "") {
  if (t.kind === "New order") return ["Orders close when the Avionté order number is recorded."];
  const blockers: string[] = [];
  if (t.kind === "Named workers") {
    const missing = (t.workers ?? []).filter((w) => !w.outcome);
    if (missing.length)
      blockers.push(`Record an outcome for ${missing.map((w) => w.name).join(", ")}.`);
    if (!disposition.trim()) blockers.push("Add the disposition of the remaining staffing need.");
  }
  return blockers;
}

export type ResponseState =
  | "Overdue"
  | "Awaiting response"
  | "Responded on time"
  | "Responded late"
  | "Deadline unknown"
  | "Closed without response";
/** First-response standing for a ticket. Times are ISO strings. */
export function firstResponse(
  t: { opened?: string; due?: string; responded?: string; status: string },
  now: string,
): ResponseState {
  if (!t.due) return "Deadline unknown";
  if (t.responded) return t.responded <= t.due ? "Responded on time" : "Responded late";
  if (isClosed(t.status)) return "Closed without response";
  return now > t.due ? "Overdue" : "Awaiting response";
}

export interface ReadinessChecks {
  mapped: boolean;
  pagesSet: boolean;
  staffAssigned: boolean;
  primaryAssigned: boolean;
  adminInvited: boolean;
  adminActive: boolean;
}
export function readiness(c: ReadinessChecks) {
  const values = Object.values(c);
  return Math.round((values.filter(Boolean).length / values.length) * 100);
}
export function readinessBlockers(c: ReadinessChecks) {
  return [
    !c.mapped && "Avionté mapping missing",
    !c.pagesSet && "Page access not set",
    !c.staffAssigned && "No staff assigned",
    !c.primaryAssigned && "No primary account manager",
    !c.adminInvited && "No client admin invited",
    c.adminInvited && !c.adminActive && "Client admin has not signed in",
  ].filter((b): b is string => Boolean(b));
}

/** Match an uploaded market file name to a region; confidence is the share of region words found. */
export function matchRegion(filename: string, regions: string[]) {
  const words = (s: string) =>
    s
      .toLowerCase()
      .replace(/\.[a-z]+$/, "")
      .split(/[^a-z]+/)
      .filter((w) => w.length > 1 && !["county", "report", "lightcast", "ut"].includes(w));
  const file = new Set(words(filename));
  let best: { region: string; confidence: number } | null = null;
  for (const region of regions) {
    const parts = words(region);
    if (!parts.length) continue;
    const confidence = Math.round((parts.filter((p) => file.has(p)).length / parts.length) * 100);
    if (confidence > 0 && (!best || confidence > best.confidence)) best = { region, confidence };
  }
  return best;
}

export interface InviteRow {
  email: string;
  firstName: string;
  lastName: string;
  role: "admin" | "viewer";
  error?: string;
}
/** Parse pasted CSV lines of email, first_name, last_name, role. */
export function parseBulkInvite(text: string, existing: string[] = []): InviteRow[] {
  const seen = new Set(existing.map((e) => e.toLowerCase()));
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^email\s*,/i.test(l))
    .map((line) => {
      const [email = "", firstName = "", lastName = "", rawRole = ""] = line
        .split(",")
        .map((c) => c.trim());
      const role = rawRole.toLowerCase() === "admin" ? "admin" : "viewer";
      let error: string | undefined;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) error = "Invalid email";
      else if (seen.has(email.toLowerCase())) error = "Already invited";
      else if (!firstName || !lastName) error = "Name required";
      else if (rawRole && !["admin", "viewer"].includes(rawRole.toLowerCase()))
        error = "Role must be admin or viewer";
      seen.add(email.toLowerCase());
      return { email, firstName, lastName, role, ...(error ? { error } : {}) };
    });
}
export { passwordProblem } from "./auth";
export function toCsv(rows: (string | number | boolean | null | undefined)[][]) {
  return rows
    .map((r) =>
      r
        .map((c) => {
          const s = c === null || c === undefined ? "" : String(c);
          return /[",\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
        })
        .join(","),
    )
    .join("\n");
}
