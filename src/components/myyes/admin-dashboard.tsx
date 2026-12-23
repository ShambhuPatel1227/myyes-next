"use client";

import { useState } from "react";
import { Link, useNavigate } from "@/lib/navigation";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { activity30, npsCompany, type Announcement } from "@/api/admin-mock";
import { NOW } from "@/api/mock";
import { can } from "@/domain/myyes";
import { grade, healthBand, healthScore, isClosed } from "@/domain/admin";
import { useDemo } from "./context";
import { useOrders } from "./orders-shared";
import { Badge, Banner, Button, Modal, Section } from "./primitives";
import { SimpleBar, axisTick, chartMotion, gridProps, tooltipProps } from "./charts";
import { Choose, Confirm, DataTable, Kpis, scopeClients, useFilters, when } from "./admin-ui";

export function AdminDashboard() {
  const demo = useDemo();
  const [f, set] = useFilters();
  const [modal, setModal] = useState<"company" | "client" | "announce" | null>(null);
  const [ask, setAsk] = useState<Parameters<typeof Confirm>[0]["ask"]>(null);
  const navigate = useNavigate();
  const { orders } = useOrders();
  const staff = demo.staff;
  if (!staff) return null;
  const { db } = demo;
  const seeOrders = can(staff, "orders");
  const awaitingIntake = orders.filter((o) => o.stage === "Received" && !o.assignee).length;
  const ordersAtRisk = orders.filter((o) => o.risks.length > 0).length;
  const clients = scopeClients(db, staff);
  const ids = clients.map((c) => c.id);
  const names = clients.map((c) => c.name);
  const users = db.users.filter((u) => ids.includes(u.client));
  const openQuestions = demo.tickets.filter(
    (t) => t.kind === "Question" && !isClosed(t.status) && names.includes(t.client ?? ""),
  ).length;
  const logins = db.audit.filter(
    (a) =>
      a.action === "login" &&
      a.area === "client" &&
      a.at >= "2026-12-06" &&
      ids.includes(a.client ?? ""),
  ).length;
  const covered = clients.filter((c) =>
    db.files.some((x) => x.region === db.mapping[c.id] && x.current),
  ).length;
  const seeNps = can(staff, "nps");
  const canAnnounce = can(staff, "announce");
  const seeAnnouncements = can(staff, "announcements");
  const headcounts = clients.map((c) => c.headcount);
  const health = clients
    .map((c) => {
      const score = healthScore(c.health);
      const primary = db.assignments.find((a) => a.client === c.id && a.primary);
      return {
        c,
        score,
        grade: grade(score),
        manager: db.staff.find((s) => s.email === primary?.staff)?.name ?? "Unassigned",
        mine: db.assignments.some((a) => a.client === c.id && a.staff === staff.email),
        active: db.users.filter((u) => u.client === c.id && u.status === "Active").length,
        pending: db.users.filter((u) => u.client === c.id && u.status === "Pending").length,
      };
    })
    .filter((h) => f.scope !== "mine" || h.mine)
    .filter((h) => !f.branch || h.c.branch === f.branch)
    .filter((h) => !f.grade || f.grade.split("").includes(h.grade));
  const band = (b: string) => health.filter((h) => healthBand(h.grade) === b).length;
  const grades = (f.grade ?? "").split("").filter(Boolean);
  return (
    <>
      <Banner
        title="Dashboard"
        subtitle="How your client portals are being used, and who needs attention."
        meta={
          <>
            <Badge tone="blue">
              {staff.role === "super_admin" ? "All clients" : "Assigned clients"}
            </Badge>
            <details className="about-page">
              <summary>About this page</summary>
              <p>
                Counts cover the clients in your scope: every client for super admins, assigned
                clients for everyone else. Health scores add login recency (25), login frequency
                (20), feature breadth (20), question recency (15), exports (10) and user growth
                (10). Grades: A 90+, B 70+, C 50+, D 25+, F below 25.
              </p>
            </details>
          </>
        }
        stats={[
          {
            label: "Active clients",
            value: clients.filter((c) => c.active).length,
            note: `${clients.filter((c) => c.active).length} of ${clients.length} total`,
          },
          {
            label: "Portal users",
            value: users.filter((u) => u.status === "Active").length,
            note: `${users.filter((u) => u.status === "Pending").length} pending invites`,
          },
          {
            label: "Combined headcount",
            value: headcounts.some((h) => h === null)
              ? "Unavailable"
              : headcounts.reduce<number>((a, b) => a + (b ?? 0), 0),
            note: "Active associates",
          },
          {
            label: "Open questions",
            value: openQuestions,
            note: "Awaiting an answer or reply",
          },
        ]}
      />
      <Kpis
        items={[
          { label: "Logins This Week", value: logins, note: "Since Sunday, Dec 6 · MT" },
          {
            label: "Lightcast Coverage",
            value: clients.length ? `${Math.round((covered / clients.length) * 100)}%` : "N/A",
            note: `${covered} of ${clients.length} clients have a current file`,
          },
          ...(seeOrders
            ? [
                {
                  label: "Orders awaiting intake",
                  value: awaitingIntake,
                  tone: awaitingIntake ? "amber" : "plain",
                  note: "Received, not claimed",
                  onClick: () =>
                    navigate({
                      to: "/admin/orders",
                      search: { stage: "Received", who: "unassigned", kind: "New order" },
                    }),
                },
                {
                  label: "Orders at risk",
                  value: ordersAtRisk,
                  tone: ordersAtRisk ? "rose" : "plain",
                  note: "One or more risk flags",
                  onClick: () =>
                    navigate({ to: "/admin/orders", search: { risk: "any", kind: "New order" } }),
                },
              ]
            : []),
          ...(seeNps
            ? [
                {
                  label: "Company NPS",
                  value: npsCompany.overall,
                  onClick: () => setModal("company"),
                },
                {
                  label: "Client NPS",
                  value: clients.filter((c) => c.nps.score !== null).length,
                  note: "Clients with survey results",
                  onClick: () => setModal("client"),
                },
              ]
            : []),
        ]}
      />
      <Section
        title="Portal Activity (30 Days)"
        subtitle="Logins, page views and exports per day · America/Denver"
      >
        <div className="chart-wrap" style={{ height: 240 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={activity30} margin={{ top: 8, right: 16, left: -18, bottom: 0 }}>
              <CartesianGrid {...gridProps} />
              <XAxis
                dataKey="name"
                tick={axisTick}
                interval={4}
                tickLine={false}
                axisLine={false}
              />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} />
              <Tooltip {...tooltipProps} />
              <Line
                name="Page Views"
                dataKey="views"
                stroke="var(--chart-green)"
                strokeWidth={2}
                dot={false}
                {...chartMotion()}
              />
              <Line
                name="Logins"
                dataKey="logins"
                stroke="var(--chart-ink)"
                strokeWidth={2}
                dot={false}
                {...chartMotion()}
              />
              <Line
                name="Exports"
                dataKey="exports"
                stroke="var(--chart-sage)"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                {...chartMotion()}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
        <div className="chart-legend line-legend">
          <span>
            <i style={{ background: "var(--chart-green)" }} />
            Page Views
          </span>
          <span>
            <i style={{ background: "var(--chart-ink)" }} />
            Logins
          </span>
          <span>
            <i style={{ background: "var(--chart-sage)" }} />
            Exports (dashed)
          </span>
        </div>
        <details className="chart-data">
          <summary>View chart data</summary>
          <table>
            <thead>
              <tr>
                <th>Day</th>
                <th>Logins</th>
                <th>Page Views</th>
                <th>Exports</th>
              </tr>
            </thead>
            <tbody>
              {activity30.map((d) => (
                <tr key={d.name}>
                  <td>{d.name}</td>
                  <td>{d.logins}</td>
                  <td>{d.views}</td>
                  <td>{d.exports}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      </Section>
      {seeAnnouncements && (
        <Section
          title="Active Announcements"
          action={
            canAnnounce ? (
              <Button primary onClick={() => setModal("announce")}>
                <Plus size={15} />
                New Announcement
              </Button>
            ) : (
              <Badge>Read only</Badge>
            )
          }
        >
          <DataTable
            label="Active announcements"
            empty="No active announcements."
            head={["Title", "Type", "Target", "Created", "Expires", "Dismissed", ""]}
            rows={db.announcements
              .filter((a) => a.active)
              .map((a) => ({
                key: a.id,
                cells: [
                  <strong>{a.title}</strong>,
                  <Badge
                    tone={
                      a.type === "Warning" || a.type === "Maintenance"
                        ? "amber"
                        : a.type === "Success"
                          ? "green"
                          : "neutral"
                    }
                  >
                    {a.type}
                  </Badge>,
                  a.target,
                  when(a.created, false),
                  when(a.expires, false),
                  a.dismissible ? a.dismissed : "Not dismissible",
                  canAnnounce && (
                    <Button
                      onClick={() =>
                        setAsk({
                          title: "Deactivate announcement",
                          body: `"${a.title}" will stop showing in client notification bells.`,
                          action: "Deactivate",
                          run: () => {
                            demo.setDb((d) => ({
                              ...d,
                              announcements: d.announcements.map((x) =>
                                x.id === a.id ? { ...x, active: false } : x,
                              ),
                            }));
                            demo.log("admin", "announcement.deactivate", a.title);
                            toast.success("Announcement deactivated");
                          },
                        })
                      }
                    >
                      Deactivate
                    </Button>
                  ),
                ],
              }))}
          />
        </Section>
      )}
      <div className="two-columns">
        <Section title="Recent Portal Activity">
          <Feed
            rows={db.audit
              .filter((a) => a.area === "client" && ids.includes(a.client ?? ""))
              .slice(0, 6)}
          />
        </Section>
        {(staff.role === "super_admin" || staff.role === "executive") && (
          <Section title="Admin Actions">
            <Feed rows={db.audit.filter((a) => a.area === "admin").slice(0, 6)} />
          </Section>
        )}
      </div>
      <Section title="Client Health Scores" subtitle="Score out of 100 from portal engagement">
        <div className="filter-panel inline">
          <div className="segmented" role="group" aria-label="Client scope">
            <button
              className={f.scope !== "mine" ? "active" : ""}
              onClick={() => set({ scope: undefined })}
            >
              All Clients
            </button>
            <button
              className={f.scope === "mine" ? "active" : ""}
              onClick={() => set({ scope: "mine" })}
            >
              My Clients
            </button>
          </div>
          <Choose
            label="Branch"
            value={f.branch ?? ""}
            onChange={(v) => set({ branch: v })}
            options={[["", "All branches"], ...new Set(clients.map((c) => c.branch))]}
          />
          <fieldset className="grade-filter">
            <legend>Grade</legend>
            {["A", "B", "C", "D", "F"].map((g) => (
              <label key={g}>
                <input
                  type="checkbox"
                  checked={grades.includes(g)}
                  onChange={(e) =>
                    set({
                      grade: (e.target.checked
                        ? [...grades, g]
                        : grades.filter((x) => x !== g)
                      ).join(""),
                    })
                  }
                />
                {g}
              </label>
            ))}
          </fieldset>
        </div>
        <Kpis
          items={[
            { label: "Champions (A+B)", value: band("Champions"), tone: "green" },
            { label: "At Risk (C)", value: band("At Risk"), tone: "amber" },
            {
              label: "Disengaged (D+F)",
              value: band("Disengaged"),
              tone: band("Disengaged") ? "rose" : "plain",
            },
            {
              label: "Avg Score",
              value: health.length
                ? Math.round(health.reduce((a, h) => a + h.score, 0) / health.length)
                : "N/A",
            },
          ]}
        />
        <DataTable
          label="Client health scores"
          empty="No clients match these filters."
          head={[
            "Client",
            "Score (0-100)",
            "Branch",
            "Account Mgr",
            "Trend",
            "Last Login",
            "Active Users",
            "Pending",
            "",
          ]}
          rows={health.map((h) => ({
            key: h.c.id,
            cells: [
              <strong>{h.c.name}</strong>,
              <span className="score-cell">
                <Badge tone={h.grade <= "B" ? "green" : h.grade === "C" ? "amber" : "rose"}>
                  {h.grade}
                </Badge>{" "}
                {h.score}
              </span>,
              h.c.branch,
              h.manager,
              <span className={h.c.trend >= 0 ? "trend-up" : "trend-down"}>
                {h.c.trend >= 0 ? "▲" : "▼"} {Math.abs(h.c.trend)} pts
              </span>,
              when(h.c.lastLogin, false),
              h.active,
              h.pending,
              <Link className="table-text-button" to="/admin/clients" search={{ client: h.c.id }}>
                View
              </Link>,
            ],
          }))}
        />
      </Section>
      <Modal wide title="Company NPS" open={modal === "company"} onClose={() => setModal(null)}>
        <Kpis
          items={[
            { label: "Overall", value: npsCompany.overall },
            { label: "Promoters", value: `${npsCompany.promoters}%`, tone: "green" },
            { label: "Passives", value: `${npsCompany.passives}%` },
            { label: "Detractors", value: `${npsCompany.detractors}%`, tone: "rose" },
            { label: "YES NPS", value: npsCompany.yes, note: "How associates rate YES" },
            {
              label: "Client NPS",
              value: npsCompany.client,
              note: "How associates rate the worksite",
            },
          ]}
        />
        <DataTable
          label="NPS by campaign"
          head={["Campaign", "NPS", "Responses"]}
          rows={npsCompany.campaigns.map((c) => ({
            key: c.name,
            cells: [c.name, c.score, c.responses],
          }))}
        />
        <h3 className="modal-subhead">Monthly trend</h3>
        <SimpleBar data={npsCompany.monthly} />
      </Modal>
      <Modal wide title="Client NPS" open={modal === "client"} onClose={() => setModal(null)}>
        <DataTable
          label="Client NPS"
          head={[
            "Client",
            "NPS",
            "Responses",
            "Promoters %",
            "Detractors %",
            "Avg Rating",
            "Last Survey",
          ]}
          rows={clients.map((c) => ({
            key: c.id,
            cells: [
              <strong>{c.name}</strong>,
              c.nps.score ?? "N/A",
              c.nps.responses,
              c.nps.responses ? `${c.nps.promoters}%` : "N/A",
              c.nps.responses ? `${c.nps.detractors}%` : "N/A",
              c.nps.avg ?? "N/A",
              c.nps.last ? when(c.nps.last, false) : "No survey yet",
            ],
          }))}
        />
      </Modal>
      <AnnouncementModal open={modal === "announce"} onClose={() => setModal(null)} />
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
function Feed({
  rows,
}: {
  rows: { id: string; who: string; action: string; target: string; at: string }[];
}) {
  if (!rows.length) return <p className="panel-note">No activity recorded yet.</p>;
  return (
    <div className="activity-list">
      {rows.map((r) => (
        <div key={r.id}>
          <span className="activity-dot" />
          <div>
            <strong>
              {r.who} · {r.action.replaceAll(/[._]/g, " ")} · {r.target}
            </strong>
            <small>{when(r.at)}</small>
          </div>
        </div>
      ))}
    </div>
  );
}
export function AnnouncementModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const demo = useDemo();
  const blank = {
    title: "",
    message: "",
    type: "Info" as Announcement["type"],
    target: "All Clients",
    client: "",
    starts: "2026-12-10",
    expires: "2026-12-24",
    dismissible: true,
  };
  const [a, setA] = useState(blank);
  const target =
    a.target === "Specific Clients" ? a.client || (demo.db.clients[0]?.name ?? "") : a.target;
  return (
    <Modal wide title="New Announcement" open={open} onClose={onClose}>
      <form
        className="form-grid announce-form"
        onSubmit={(e) => {
          e.preventDefault();
          demo.setDb((d) => ({
            ...d,
            announcements: [
              {
                id: `AN-${d.announcements.length + 1}`,
                title: a.title,
                message: a.message,
                type: a.type,
                target,
                created: NOW,
                starts: a.starts,
                expires: a.expires,
                dismissible: a.dismissible,
                dismissed: 0,
                active: true,
              },
              ...d.announcements,
            ],
          }));
          demo.log("admin", "announcement.create", a.title, { target });
          toast.success("Announcement published to client notification bells");
          setA(blank);
          onClose();
        }}
      >
        <label>
          Title
          <input
            required
            maxLength={200}
            value={a.title}
            onChange={(e) => setA({ ...a, title: e.target.value })}
          />
        </label>
        <label>
          Message
          <textarea
            required
            value={a.message}
            onChange={(e) => setA({ ...a, message: e.target.value })}
          />
        </label>
        <div className="form-row">
          <label>
            Type
            <select
              value={a.type}
              onChange={(e) => setA({ ...a, type: e.target.value as Announcement["type"] })}
            >
              {["Info", "Warning", "Success", "Maintenance"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          <label>
            Target
            <select value={a.target} onChange={(e) => setA({ ...a, target: e.target.value })}>
              {["All Clients", "Specific Clients", "Client Admins", "Client Viewers"].map((t) => (
                <option key={t}>{t}</option>
              ))}
            </select>
          </label>
          {a.target === "Specific Clients" && (
            <label>
              Client
              <select value={target} onChange={(e) => setA({ ...a, client: e.target.value })}>
                {demo.db.clients.map((c) => (
                  <option key={c.id}>{c.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        <div className="form-row">
          <label>
            Starts
            <input
              type="date"
              required
              value={a.starts}
              onChange={(e) => setA({ ...a, starts: e.target.value })}
            />
          </label>
          <label>
            Expires
            <input
              type="date"
              required
              min={a.starts}
              value={a.expires}
              onChange={(e) => setA({ ...a, expires: e.target.value })}
            />
          </label>
        </div>
        <label className="checkbox-label">
          <input
            type="checkbox"
            checked={a.dismissible}
            onChange={(e) => setA({ ...a, dismissible: e.target.checked })}
          />
          Dismissible
        </label>
        <div
          className={`announce-preview announce-${a.type.toLowerCase()}`}
          aria-label="Live preview"
        >
          <small>Preview · {a.type}</small>
          <strong>{a.title || "Announcement title"}</strong>
          <p>{a.message || "Your message appears here as clients will see it."}</p>
        </div>
        <div className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button primary type="submit">
            Publish announcement
          </Button>
        </div>
      </form>
    </Modal>
  );
}
