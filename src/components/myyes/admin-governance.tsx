"use client";

import { Fragment, useState } from "react";
import { Download, Search } from "lucide-react";
import { toast } from "sonner";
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
  scopeClients,
  useFilters,
  when,
} from "./admin-ui";
import { SearchInput, DateRange } from "./controls";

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
    (a) => staff.allClients || a.who === staff.name || ids.includes(a.client ?? ""),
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
        <SearchInput
          label="Search activity"
          placeholder="Search target or action"
          value={f.q ?? ""}
          onChange={(value) => set({ q: value })}
        />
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
        <DateRange
          from={f.start}
          to={f.end}
          onFrom={(start) => set({ start })}
          onTo={(end) => set({ end })}
        />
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
                      <Button
                        small
                        expanded={open === a.id}
                        onClick={() => setOpen(open === a.id ? "" : a.id)}
                      >
                        {open === a.id ? "Hide" : "Show"} details
                      </Button>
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
