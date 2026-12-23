"use client";

import { Fragment, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
import type { AdminDb } from "@/api/admin-mock";
import { NOW } from "@/api/mock";
import { can } from "@/domain/myyes";
import { readiness, readinessBlockers, toCsv } from "@/domain/admin";
import { useDemo } from "./context";
import { Badge, Button, Section } from "./primitives";
import {
  AdminHeading,
  Choose,
  DataTable,
  Kpis,
  daysBetween,
  download,
  roleLabel,
  scopeClients,
  useFilters,
  when,
} from "./admin-ui";

const riskTone = (r: string) =>
  r === "Critical" ? "rose" : r === "Review" || r === "Warning" ? "amber" : "neutral";
const statuses = ["Open", "Reviewed", "Deferred", "Resolved", "Dismissed"];

/** Review status and note for one governance row, saved for the session. */
function ReviewCell({ id }: { id: string }) {
  const demo = useDemo();
  const review = demo.db.reviews[id] ?? { status: "Open", note: "" };
  const save = (p: Partial<typeof review>) =>
    demo.setDb((d) => ({ ...d, reviews: { ...d.reviews, [id]: { ...review, ...p } } }));
  return (
    <div className="review-cell">
      <select
        aria-label="Review status"
        value={review.status}
        onChange={(e) => {
          save({ status: e.target.value });
          demo.log("admin", "review.status", id, { status: e.target.value });
          toast.success("Review status saved");
        }}
      >
        {statuses.map((s) => (
          <option key={s}>{s}</option>
        ))}
      </select>
      <input
        aria-label="Review note"
        maxLength={1000}
        placeholder="Add a note"
        value={review.note}
        onChange={(e) => save({ note: e.target.value })}
      />
    </div>
  );
}

export function AdminActivity() {
  const demo = useDemo();
  const [f, set] = useFilters();
  const [open, setOpen] = useState("");
  const staff = demo.staff;
  if (!staff) return null;
  const ids = scopeClients(demo.db, staff).map((c) => c.id);
  const all = demo.db.audit.filter(
    (a) => staff.role === "super_admin" || a.who === staff.name || ids.includes(a.client ?? ""),
  );
  const rows = all.filter(
    (a) =>
      (!f.who || a.who === f.who) &&
      (!f.action || a.action === f.action) &&
      (!f.start || a.at.slice(0, 10) >= f.start) &&
      (!f.end || a.at.slice(0, 10) <= f.end) &&
      `${a.target} ${a.who} ${a.action}`.toLowerCase().includes((f.q ?? "").toLowerCase()),
  );
  return (
    <>
      <AdminHeading
        title="Activity Log"
        purpose="Who did what, and when, across the portal and this console."
        about="Every page view, export and change adds an entry. Client entries also appear in that client's own Activity Log. Times are Mountain Time. Exporting the log is limited to super admins."
      >
        {can(staff, "audit-export") && (
          <Button
            onClick={() => {
              download(
                "myyes-activity-log.csv",
                toCsv([
                  ["Time (America/Denver)", "Who", "Area", "Action", "Target", "Details", "IP"],
                  ...rows.map((a) => [
                    when(a.at),
                    a.who,
                    a.area,
                    a.action,
                    a.target,
                    JSON.stringify(a.details),
                    a.ip,
                  ]),
                ]),
              );
              demo.log("admin", "export", "Activity Log (CSV)", { rows: rows.length });
            }}
          >
            <Download size={15} />
            Export CSV
          </Button>
        )}
      </AdminHeading>
      <div className="filter-panel">
        <label className="search-field">
          <Search size={15} />
          <input
            aria-label="Search activity"
            placeholder="Search target or action"
            value={f.q ?? ""}
            onChange={(e) => set({ q: e.target.value })}
          />
        </label>
        <Choose
          label="Admin"
          value={f.who ?? ""}
          onChange={(v) => set({ who: v })}
          options={[["", "Everyone"], ...new Set(all.map((a) => a.who))]}
        />
        <Choose
          label="Action"
          value={f.action ?? ""}
          onChange={(v) => set({ action: v })}
          options={[["", "All actions"], ...[...new Set(all.map((a) => a.action))].sort()]}
        />
        <label className="filter-field">
          <span>From</span>
          <input
            type="date"
            value={f.start ?? ""}
            onChange={(e) => set({ start: e.target.value })}
          />
        </label>
        <label className="filter-field">
          <span>To</span>
          <input type="date" value={f.end ?? ""} onChange={(e) => set({ end: e.target.value })} />
        </label>
      </div>
      <Section title="Entries" action={<Badge>{rows.length} entries</Badge>}>
        <div className="table-scroll">
          <table className="data-table" aria-label="Activity log">
            <thead>
              <tr>
                <th>Time</th>
                <th>Admin</th>
                <th>Action</th>
                <th>Target</th>
                <th>Details</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((a) => (
                <Fragment key={a.id}>
                  <tr>
                    <td>{when(a.at)}</td>
                    <td>
                      <strong>{a.who}</strong>{" "}
                      <Badge>{a.area === "admin" ? "Staff" : "Client"}</Badge>
                    </td>
                    <td>
                      <code>{a.action}</code>
                    </td>
                    <td>{a.target}</td>
                    <td>
                      <button
                        className="table-text-button"
                        aria-expanded={open === a.id}
                        onClick={() => setOpen(open === a.id ? "" : a.id)}
                      >
                        {open === a.id ? "Hide" : "Show"} details
                      </button>
                    </td>
                    <td>{a.ip}</td>
                  </tr>
                  {open === a.id && (
                    <tr>
                      <td colSpan={6}>
                        <pre className="json-block">{JSON.stringify(a.details, null, 2)}</pre>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="table-empty">
                    No entries match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}

interface AccessRow {
  id: string;
  risk: string;
  kind: string;
  name: string;
  email: string;
  scope: string;
  role: string;
  status: string;
  evidence: string;
  flags: string[];
}
function accessRows(db: AdminDb): AccessRow[] {
  const client = (id: string) => db.clients.find((c) => c.id === id)?.name ?? id;
  const portal = db.users.map((u): AccessRow => {
    const flags: string[] = [];
    const idle = u.lastLogin ? daysBetween(u.lastLogin, NOW) : null;
    if (u.status === "Pending" && u.id === "PU-110") flags.push("Expired invite");
    else if (u.status === "Pending") flags.push("Pending invite");
    if (u.type !== "external") flags.push("Internal / demo");
    if (u.status === "Active" && idle !== null && idle > 30) flags.push("No login 30+ days");
    if (u.status === "Inactive") flags.push("Inactive account");
    const risk =
      flags.includes("Expired invite") ||
      (u.role === "admin" && flags.includes("No login 30+ days"))
        ? "Critical"
        : flags.length
          ? "Review"
          : "Normal";
    return {
      id: `access:${u.id}`,
      risk,
      kind: "Portal user",
      name: `${u.first} ${u.last}`,
      email: u.email,
      scope: client(u.client),
      role: u.role === "admin" ? "Client Admin" : "Client Viewer",
      status: u.status,
      evidence: u.lastLogin ? `Last login ${when(u.lastLogin, false)}` : "Never signed in",
      flags,
    };
  });
  const staff = db.staff.map((s): AccessRow => {
    const assigned = db.assignments.filter((a) => a.staff === s.email).length;
    const flags: string[] = [];
    if (!s.active && assigned) flags.push("Inactive with assignments");
    if (!s.profile) flags.push("Missing profile");
    if (s.flags.length && s.role !== "super_admin") flags.push("Elevated permissions");
    return {
      id: `access:${s.id}`,
      risk: flags.includes("Inactive with assignments")
        ? "Critical"
        : flags.length
          ? "Review"
          : "Normal",
      kind: "Staff",
      name: s.name,
      email: s.email,
      scope: s.role === "super_admin" ? "All clients" : `${assigned} clients`,
      role: roleLabel(s.role),
      status: s.active ? "Active" : "Inactive",
      evidence: s.lastLogin ? `Last login ${when(s.lastLogin, false)}` : "Never signed in",
      flags,
    };
  });
  return [...portal, ...staff];
}
export function AccessReview() {
  const demo = useDemo();
  const [f, set] = useFilters();
  const all = accessRows(demo.db);
  const status = (id: string) => demo.db.reviews[id]?.status ?? "Open";
  const signals = [...new Set(all.flatMap((r) => r.flags))];
  const rows = all.filter(
    (r) =>
      (!f.kind || r.kind === f.kind) &&
      (!f.risk || r.risk === f.risk) &&
      (!f.action || r.flags.includes(f.action)) &&
      (!f.status || status(r.id) === f.status),
  );
  return (
    <>
      <AdminHeading
        title="Access Review"
        purpose="Accounts that should be checked before they keep their access."
        about="Rows are flagged from sign-in history, invite age, account type and staff assignments. Set a review status and note on each row; both are saved with your name in the Activity Log. Needs Manage users, Manage staff or System health."
      >
        <Button
          onClick={() => {
            download(
              "myyes-access-review.csv",
              toCsv([
                [
                  "Risk",
                  "Type",
                  "Name",
                  "Email",
                  "Client/Scope",
                  "Role",
                  "Status",
                  "Evidence",
                  "Flags",
                  "Review",
                  "Note",
                ],
                ...rows.map((r) => [
                  r.risk,
                  r.kind,
                  r.name,
                  r.email,
                  r.scope,
                  r.role,
                  r.status,
                  r.evidence,
                  r.flags.join("; "),
                  status(r.id),
                  demo.db.reviews[r.id]?.note ?? "",
                ]),
              ]),
            );
            demo.log("admin", "export", "Access Review (CSV)", { rows: rows.length });
          }}
        >
          <Download size={15} />
          Export CSV
        </Button>
      </AdminHeading>
      <Kpis
        items={[
          {
            label: "Users Needing Review",
            value: all.filter((r) => r.kind === "Portal user" && r.risk !== "Normal").length,
            tone: "amber",
          },
          {
            label: "Expired Invites",
            value: all.filter((r) => r.flags.includes("Expired invite")).length,
            tone: "rose",
          },
          {
            label: "Internal / Demo",
            value: all.filter((r) => r.flags.includes("Internal / demo")).length,
          },
          {
            label: "Staff Review",
            value: all.filter((r) => r.kind === "Staff" && r.risk !== "Normal").length,
            tone: "amber",
          },
        ]}
      />
      <div className="filter-panel">
        <Choose
          label="Kind"
          value={f.kind ?? ""}
          onChange={(v) => set({ kind: v })}
          options={[["", "All"], "Portal user", "Staff"]}
        />
        <Choose
          label="Risk"
          value={f.risk ?? ""}
          onChange={(v) => set({ risk: v })}
          options={[["", "All"], "Critical", "Review", "Normal"]}
        />
        <Choose
          label="Signal"
          value={f.action ?? ""}
          onChange={(v) => set({ action: v })}
          options={[["", "All"], ...signals]}
        />
        <Choose
          label="Review Status"
          value={f.status ?? ""}
          onChange={(v) => set({ status: v })}
          options={[["", "All"], ...statuses]}
        />
      </div>
      <Section title="Accounts" action={<Badge>{rows.length} rows</Badge>}>
        <DataTable
          label="Access review"
          empty="No accounts match these filters."
          head={[
            "Risk",
            "Type",
            "Name / Email",
            "Client / Scope",
            "Role",
            "Status",
            "Evidence",
            "Flags",
            "Review",
          ]}
          rows={rows.map((r) => ({
            key: r.id,
            cells: [
              <Badge tone={riskTone(r.risk)}>{r.risk}</Badge>,
              r.kind,
              <span>
                <strong>{r.name}</strong>
                <small>{r.email}</small>
              </span>,
              r.scope,
              r.role,
              r.status,
              r.evidence,
              r.flags.length ? (
                <span className="flag-wrap">
                  {r.flags.map((x) => (
                    <Badge key={x} tone="amber">
                      {x}
                    </Badge>
                  ))}
                </span>
              ) : (
                "None"
              ),
              <ReviewCell id={r.id} />,
            ],
          }))}
        />
      </Section>
    </>
  );
}

export function StaffCertification() {
  const { db } = useDemo();
  const rows = db.staff.map((s) => {
    const assigned = db.assignments.filter((a) => a.staff === s.email);
    const flags = [
      !s.profile && "Missing profile",
      !s.active && assigned.length > 0 && "Inactive + assigned",
      s.flags.length > 0 && s.role !== "super_admin" && "Elevated",
      s.role === "super_admin" && "Global scope",
    ].filter((x): x is string => Boolean(x));
    const risk = flags.includes("Inactive + assigned")
      ? "Critical"
      : flags.some((x) => x !== "Global scope")
        ? "Review"
        : "Normal";
    const disposition = flags.includes("Inactive + assigned")
      ? "Remove assignments"
      : flags.includes("Missing profile")
        ? "Create or delete the profile"
        : flags.includes("Elevated")
          ? "Confirm permissions with a super admin"
          : "Certify as is";
    return { s, assigned, flags, risk, disposition };
  });
  return (
    <>
      <AdminHeading
        title="Staff Certification Inventory"
        purpose="Every staff identity with its role, scope and sessions, ready to certify."
        about="Use this list for periodic access certification. A staff member needs review when their profile is missing, they are inactive but still assigned to clients, or they hold permissions beyond their role."
      />
      <Kpis
        items={[
          {
            label: "Needs Review",
            value: rows.filter((r) => r.risk !== "Normal").length,
            tone: "amber",
          },
          {
            label: "Missing Profiles",
            value: rows.filter((r) => r.flags.includes("Missing profile")).length,
          },
          {
            label: "Inactive + Assigned",
            value: rows.filter((r) => r.flags.includes("Inactive + assigned")).length,
            tone: "rose",
          },
          { label: "Elevated", value: rows.filter((r) => r.flags.includes("Elevated")).length },
        ]}
      />
      <Section title="Staff identities" action={<Badge>{rows.length} staff</Badge>}>
        <DataTable
          label="Staff certification inventory"
          head={[
            "Risk",
            "Identity",
            "Role / Status",
            "Scope",
            "Sessions",
            "Flags",
            "Recommended Disposition",
          ]}
          rows={rows.map(({ s, assigned, flags, risk, disposition }) => ({
            key: s.id,
            cells: [
              <Badge tone={riskTone(risk)}>{risk}</Badge>,
              <span>
                <strong>{s.name}</strong>
                <small>{s.email}</small>
              </span>,
              `${roleLabel(s.role)} · ${s.active ? "Active" : "Inactive"}`,
              s.role === "super_admin"
                ? "All clients"
                : assigned
                    .map((a) => db.clients.find((c) => c.id === a.client)?.name ?? a.client)
                    .join(", ") || "No clients",
              s.sessions,
              flags.length ? (
                <span className="flag-wrap">
                  {flags.map((x) => (
                    <Badge key={x} tone={x === "Global scope" ? "neutral" : "amber"}>
                      {x}
                    </Badge>
                  ))}
                </span>
              ) : (
                "None"
              ),
              disposition,
            ],
          }))}
        />
      </Section>
    </>
  );
}

export function AssignmentCleanup() {
  const { db } = useDemo();
  const rows = db.clients.flatMap((c) => {
    const list = db.assignments.filter((a) => a.client === c.id);
    const person = (email: string) => db.staff.find((s) => s.email === email);
    const out: {
      id: string;
      risk: string;
      signal: string;
      client: string;
      who: string;
      next: string;
    }[] = [];
    const add = (signal: string, risk: string, who: string, next: string) =>
      out.push({ id: `assign:${c.id}:${signal}:${who}`, risk, signal, client: c.name, who, next });
    if (!list.length) add("No Staff", "Critical", "No one assigned", "Assign an account manager");
    if (list.length && !list.some((a) => a.primary))
      add("No Primary", "Critical", "No primary account manager", "Mark one assignment as primary");
    if (list.filter((a) => a.primary).length > 1)
      add("Primary Conflict", "Critical", "More than one primary", "Keep one primary");
    for (const a of list) {
      const p = person(a.staff);
      if (p && !p.active) add("Inactive Staff", "Critical", p.name, "Remove the assignment");
      if (!p?.profile)
        add(
          "Missing Profile",
          "Review",
          p?.name ?? a.staff,
          "Create the profile or remove the assignment",
        );
      if (a.primary && !a.notify)
        add(
          "Notifications Off",
          "Review",
          p?.name ?? a.staff,
          "Turn notifications on for the primary",
        );
    }
    return out;
  });
  return (
    <>
      <AdminHeading
        title="Assignments"
        purpose="Assignment cleanup: staff-to-client links that are broken or incomplete."
        about="Each client should have active staff with one primary account manager who receives notifications. This list shows where that is not true, with the next step to fix it in the client's Staff & Access tab."
      />
      <Kpis
        items={[
          { label: "Needs Review", value: rows.length, tone: rows.length ? "amber" : "plain" },
          {
            label: "Critical",
            value: rows.filter((r) => r.risk === "Critical").length,
            tone: "rose",
          },
          {
            label: "Inactive Staff",
            value: rows.filter((r) => r.signal === "Inactive Staff").length,
          },
          {
            label: "Client Gaps",
            value: new Set(
              rows
                .filter((r) => ["No Staff", "No Primary"].includes(r.signal))
                .map((r) => r.client),
            ).size,
          },
        ]}
      />
      <Section title="Signals" action={<Badge>{rows.length} rows</Badge>}>
        <DataTable
          label="Assignment cleanup"
          empty="Every client has clean assignments."
          head={["Risk", "Signal", "Client", "Staff", "Next Step", "Review"]}
          rows={rows.map((r) => ({
            key: r.id,
            cells: [
              <Badge tone={riskTone(r.risk)}>{r.risk}</Badge>,
              <strong>{r.signal}</strong>,
              r.client,
              r.who,
              r.next,
              <ReviewCell id={r.id} />,
            ],
          }))}
        />
      </Section>
    </>
  );
}

export function DataHealth() {
  const { db } = useDemo();
  const rows: {
    id: string;
    severity: string;
    category: string;
    client: string;
    issue: string;
    evidence: string;
    next: string;
  }[] = [];
  for (const c of db.clients) {
    const region = db.mapping[c.id];
    const file = db.files.find((x) => x.region === region && x.current);
    if (!region)
      rows.push({
        id: `dh:${c.id}:map`,
        severity: "Critical",
        category: "Client Mapping",
        client: c.name,
        issue: "No market region mapped",
        evidence: "Client ↔ Region mapping is empty",
        next: "Map a region in Lightcast",
      });
    else if (!file)
      rows.push({
        id: `dh:${c.id}:file`,
        severity: "Warning",
        category: "Lightcast",
        client: c.name,
        issue: "No current market file",
        evidence: "Region has no current report",
        next: "Upload a report",
      });
    else if (daysBetween(file.uploaded, NOW) > 45)
      rows.push({
        id: `dh:${c.id}:stale`,
        severity: "Warning",
        category: "Lightcast",
        client: c.name,
        issue: "Market file older than 45 days",
        evidence: `${file.period} uploaded ${when(file.uploaded, false)}`,
        next: "Upload the latest report",
      });
    if (c.headcount === null)
      rows.push({
        id: `dh:${c.id}:hc`,
        severity: "Critical",
        category: "Client Mapping",
        client: c.name,
        issue: "No staffing data received",
        evidence: `Avionté #${c.avionteId} returned no headcount`,
        next: "Check the company mapping",
      });
    if (!db.users.some((u) => u.client === c.id && u.role === "admin" && u.status === "Active"))
      rows.push({
        id: `dh:${c.id}:admin`,
        severity: "Critical",
        category: "Access",
        client: c.name,
        issue: "No active client admin",
        evidence: "No Client Admin can sign in",
        next: "Invite or activate an admin",
      });
    if (c.nps.responses === 0)
      rows.push({
        id: `dh:${c.id}:nps`,
        severity: "Informational",
        category: "NPS",
        client: c.name,
        issue: "No survey responses",
        evidence: "No survey has been answered",
        next: "Confirm the survey campaign is running",
      });
    const waiting = db.injuries.filter(
      (i) => i.client === c.name && i.status === "Submitted",
    ).length;
    if (waiting)
      rows.push({
        id: `dh:${c.id}:safety`,
        severity: "Warning",
        category: "Safety",
        client: c.name,
        issue: "Injury report not yet reviewed",
        evidence: `${waiting} report in Submitted`,
        next: "Review in Safety",
      });
  }
  const tone = (s: string) => (s === "Critical" ? "rose" : s === "Warning" ? "amber" : "neutral");
  return (
    <>
      <AdminHeading
        title="Data Health"
        purpose="Gaps in the data each client portal depends on."
        about="Checks run against client mapping, access, survey results, safety reports and market files. Critical issues stop a client from seeing correct data; warnings are stale or incomplete; informational rows need no action today. Needs System health."
      />
      <Kpis
        items={[
          {
            label: "Critical",
            value: rows.filter((r) => r.severity === "Critical").length,
            tone: "rose",
          },
          {
            label: "Warnings",
            value: rows.filter((r) => r.severity === "Warning").length,
            tone: "amber",
          },
          {
            label: "Informational",
            value: rows.filter((r) => r.severity === "Informational").length,
          },
          { label: "Clients Affected", value: new Set(rows.map((r) => r.client)).size },
        ]}
      />
      <Section title="Issues" action={<Badge>{rows.length} issues</Badge>}>
        <DataTable
          label="Data health issues"
          empty="No data issues found."
          head={["Severity", "Category", "Client", "Issue", "Evidence", "Next Step", "Review"]}
          rows={rows.map((r) => ({
            key: r.id,
            cells: [
              <Badge tone={tone(r.severity)}>{r.severity}</Badge>,
              r.category,
              r.client,
              <strong>{r.issue}</strong>,
              r.evidence,
              r.next,
              <ReviewCell id={r.id} />,
            ],
          }))}
        />
      </Section>
    </>
  );
}

export function Lifecycle() {
  const { db } = useDemo();
  const rows = db.clients.map((c) => {
    const list = db.assignments.filter(
      (a) => a.client === c.id && db.staff.find((s) => s.email === a.staff)?.active,
    );
    const admins = db.users.filter((u) => u.client === c.id && u.role === "admin");
    const checks = {
      mapped: Boolean(db.mapping[c.id]) && c.headcount !== null,
      pagesSet: c.features.length > 0,
      staffAssigned: list.length > 0,
      primaryAssigned: list.some((a) => a.primary),
      adminInvited: admins.length > 0,
      adminActive: admins.some((u) => u.status === "Active"),
    };
    const blockers = readinessBlockers(checks);
    const primary = list.find((a) => a.primary);
    return {
      c,
      score: readiness(checks),
      blockers,
      owner: db.staff.find((s) => s.email === primary?.staff)?.name ?? "Unassigned",
      active: db.users.filter((u) => u.client === c.id && u.status === "Active").length,
    };
  });
  return (
    <>
      <AdminHeading
        title="Lifecycle"
        purpose="Launch readiness: how close each client is to a working portal."
        about="Readiness counts six checks: data mapping, page access, staff assigned, a primary account manager, a client admin invited, and that admin signed in. Statuses run Setup, Ready for Preview, Launched, Suspended. Needs System health."
      />
      <Kpis
        items={[
          {
            label: "Avg Readiness",
            value: rows.length
              ? `${Math.round(rows.reduce((a, r) => a + r.score, 0) / rows.length)}%`
              : "N/A",
          },
          {
            label: "Ready / Preview",
            value: rows.filter((r) => r.c.lifecycle === "Ready for Preview").length,
          },
          {
            label: "Blocked",
            value: rows.filter((r) => r.blockers.length > 0).length,
            tone: "rose",
          },
          {
            label: "Setup",
            value: rows.filter((r) => r.c.lifecycle === "Setup").length,
            tone: "amber",
          },
        ]}
      />
      <Section title="Clients" action={<Badge>{rows.length} clients</Badge>}>
        <DataTable
          label="Launch readiness"
          head={["Status", "Client", "Readiness", "Owner", "Access", "Blockers", "Next Action"]}
          rows={rows.map((r) => ({
            key: r.c.id,
            cells: [
              <Badge
                tone={
                  r.c.lifecycle === "Launched"
                    ? "green"
                    : r.c.lifecycle === "Suspended"
                      ? "rose"
                      : "amber"
                }
              >
                {r.c.lifecycle}
              </Badge>,
              <strong>{r.c.name}</strong>,
              <span className="readiness">
                <span
                  role="progressbar"
                  aria-valuenow={r.score}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label={`${r.c.name} readiness`}
                >
                  <i style={{ width: `${r.score}%` }} />
                </span>
                {r.score}%
              </span>,
              r.owner,
              `${r.active} active users`,
              r.blockers.length ? r.blockers.join(" · ") : "None",
              r.blockers[0]
                ? `Resolve: ${r.blockers[0]}`
                : r.c.lifecycle === "Launched"
                  ? "No action needed"
                  : "Move to Ready for Preview",
            ],
          }))}
        />
      </Section>
    </>
  );
}
