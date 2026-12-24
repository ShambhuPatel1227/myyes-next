"use client";

import { useState } from "react";
import { useNavigate, useSearch } from "@/lib/navigation";
import { ChevronLeft, ChevronRight, Info, LogIn, MessageCircleQuestion, Users } from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { can, dateLabel } from "@/domain/myyes";
import {
  ACTIVITY_ACTIONS,
  ACTIVITY_PAGE_SIZE,
  NOTIFICATION_TYPES,
  actionLabel,
  defaultNotificationPrefs,
  filterActivity,
  frequencyOptions,
  savePrefs,
  type NotificationPref,
} from "@/domain/settings";
import { useDemo } from "./context";
import { Button, Metric, Section } from "./primitives";

const timeLabel = (iso: string) =>
  `${dateLabel(iso)} · ${new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Denver",
  }).format(new Date(iso))}`;

function useClient() {
  const demo = useDemo();
  const client = demo.db.clients.find((c) => c.name === demo.company);
  return { demo, client, id: client?.id ?? "", me: demo.client?.email ?? "" };
}

/** Company Profile: read-only facts and usage stats. */
export function CompanyProfile() {
  const { demo, client, id } = useClient();
  const since = new Date(new Date(NOW).getTime() - 30 * 86400000);
  const activeUsers = demo.db.users.filter(
    (u) => u.client === id && u.type === "external" && u.status === "Active",
  ).length;
  const logins = demo.db.audit.filter(
    (e) => e.client === id && e.action === "login" && new Date(e.at) >= since,
  ).length;
  const questions = demo.tickets.filter(
    (t) => t.client === demo.company && t.kind === "Question",
  ).length;
  return (
    <Section title="Company profile">
      <div className="metrics-grid three company-stats">
        <Metric
          title="Active users"
          value={activeUsers}
          trend="Signed-up portal users"
          icon={<Users size={17} />}
        />
        <Metric
          title="Logins (30 days)"
          value={logins}
          trend="Portal sign-ins"
          icon={<LogIn size={17} />}
        />
        <Metric
          title="Your questions"
          value={questions}
          trend="Asked through myYES"
          icon={<MessageCircleQuestion size={17} />}
        />
      </div>
      <div className="info-grid">
        <div>
          <span>Company name</span>
          <strong>{demo.company}</strong>
        </div>
        <div>
          <span>Account since</span>
          <strong>{client ? dateLabel(client.contractStart) : "—"}</strong>
        </div>
        <div>
          <span>Region</span>
          <strong>{client?.region || "No region assigned"}</strong>
        </div>
        <div>
          <span>Branch</span>
          <strong>{client?.branch ?? "—"}</strong>
        </div>
        <div>
          <span>Billing</span>
          <strong>Weekly</strong>
        </div>
        <div>
          <span>Portal features</span>
          <strong>
            {client ? `${client.features.length} pages enabled` : "All pages enabled"}
          </strong>
        </div>
      </div>
    </Section>
  );
}

/** Notifications: frequency and on/off per type; the save bar appears after a change. */
export function NotificationSettings() {
  const { demo, id } = useClient();
  const stored = demo.db.clientNotifications[id] ?? defaultNotificationPrefs();
  const mayEdit = can(demo.client, "edit-settings", { preview: demo.preview });
  const [draft, setDraft] = useState<NotificationPref[]>(stored);
  const dirty = JSON.stringify(draft) !== JSON.stringify(stored);
  const set = (type: string, patch: Partial<NotificationPref>) =>
    setDraft((d) => d.map((p) => (p.type === type ? { ...p, ...patch } : p)));
  return (
    <Section title="Notification preferences">
      <div className="info-banner">
        <Info size={16} />
        <span>
          Email notifications coming soon. Set your preferences now and they&apos;ll be ready when
          notifications launch.
        </span>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!mayEdit) return;
          const saved = savePrefs(stored, draft);
          demo.setDb((d) => ({
            ...d,
            clientNotifications: { ...d.clientNotifications, [id]: saved },
          }));
          setDraft(saved);
          demo.log("client", "notification_updated", demo.company, {
            enabled: saved.filter((p) => p.enabled).map((p) => p.type),
          });
          toast.success("Preferences saved.");
        }}
      >
        {NOTIFICATION_TYPES.map((t) => {
          const pref = draft.find((p) => p.type === t.type)!;
          return (
            <div className="preference-row" key={t.type}>
              <div>
                <strong>{t.name}</strong>
                <small>{t.help}</small>
              </div>
              <select
                aria-label={`${t.name} frequency`}
                value={pref.frequency}
                disabled={!mayEdit || !pref.enabled}
                onChange={(e) => set(t.type, { frequency: e.target.value })}
              >
                {frequencyOptions(t.type).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
              <label className="switch">
                <input
                  type="checkbox"
                  role="switch"
                  aria-label={`${t.name} on or off`}
                  checked={pref.enabled}
                  disabled={!mayEdit}
                  onChange={(e) => set(t.type, { enabled: e.target.checked })}
                />
                <span aria-hidden="true" />
              </label>
            </div>
          );
        })}
        {mayEdit && dirty && (
          <div className="form-actions save-bar">
            <Button type="button" onClick={() => setDraft(stored)}>
              Cancel
            </Button>
            <Button primary type="submit">
              Save preferences
            </Button>
          </div>
        )}
      </form>
    </Section>
  );
}

/** Activity Log: the client's audit entries with user, action and date filters, 25 per page. */
export function ActivityLog() {
  const { demo, id } = useClient();
  const search = useSearch();
  const navigate = useNavigate();
  const set = (patch: Record<string, string | number | undefined>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }) });
  const people = demo.db.users.filter((u) => u.client === id && u.type === "external");
  const userName = people.find((u) => u.id === search.user);
  const rows = filterActivity(demo.db.audit, {
    client: id,
    now: NOW,
    ...(userName ? { user: `${userName.first} ${userName.last}` } : {}),
    ...(search.action ? { action: search.action } : {}),
    ...(search.start ? { start: search.start } : {}),
    ...(search.end ? { end: search.end } : {}),
  });
  const pages = Math.max(1, Math.ceil(rows.length / ACTIVITY_PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(search.page) || 1), pages);
  const shown = rows.slice((page - 1) * ACTIVITY_PAGE_SIZE, page * ACTIVITY_PAGE_SIZE);
  return (
    <Section title="Activity log">
      <div className="table-toolbar activity-filters">
        <select
          aria-label="User"
          value={search.user ?? ""}
          onChange={(e) => set({ user: e.target.value || undefined, page: undefined })}
        >
          <option value="">All Users</option>
          {people.map((u) => (
            <option key={u.id} value={u.id}>
              {u.first} {u.last}
            </option>
          ))}
        </select>
        <select
          aria-label="Action"
          value={search.action ?? ""}
          onChange={(e) => set({ action: e.target.value || undefined, page: undefined })}
        >
          {ACTIVITY_ACTIONS.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <label>
          <span className="sr-only">Start date</span>
          <input
            type="date"
            aria-label="Start date"
            value={search.start ?? ""}
            onChange={(e) => set({ start: e.target.value || undefined, page: undefined })}
          />
        </label>
        <label>
          <span className="sr-only">End date</span>
          <input
            type="date"
            aria-label="End date"
            value={search.end ?? ""}
            onChange={(e) => set({ end: e.target.value || undefined, page: undefined })}
          />
        </label>
        {!search.start && !search.end && <small className="muted">Last 30 days</small>}
      </div>
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date/Time</th>
              <th>User</th>
              <th>Action</th>
              <th>IP address</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((e) => (
              <tr key={e.id}>
                <td>{timeLabel(e.at)} MT</td>
                <td>{e.who}</td>
                <td>{actionLabel(e)}</td>
                <td>{e.ip}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length === 0 && <p className="empty-state">No activity found.</p>}
      {pages > 1 && (
        <nav className="pagination" aria-label="Activity pages">
          <button
            className="icon-button"
            aria-label="Prev"
            disabled={page === 1}
            onClick={() => set({ page: page - 1 })}
          >
            <ChevronLeft size={16} />
          </button>
          {Array.from({ length: Math.min(10, pages) }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              className={`page-number ${n === page ? "active" : ""}`}
              aria-current={n === page ? "page" : undefined}
              onClick={() => set({ page: n })}
            >
              {n}
            </button>
          ))}
          <button
            className="icon-button"
            aria-label="Next"
            disabled={page >= pages}
            onClick={() => set({ page: page + 1 })}
          >
            <ChevronRight size={16} />
          </button>
        </nav>
      )}
    </Section>
  );
}

const prefKeys = [
  "New Client Requests",
  "New Client Questions",
  "Client Health Alerts (D/F)",
  "New Client Logins",
  "Weekly Summary Digest",
  "MBR Report Generated",
];
export function StaffNotificationPrefs() {
  const demo = useDemo();
  const email = demo.staff?.email ?? "";
  const prefs = demo.db.prefs[email] ?? {};
  return (
    <div className="pref-list">
      {prefKeys.map((k) => (
        <label key={k} className="pref-row">
          <span>{k}</span>
          <select
            value={prefs[k] ?? (k.includes("Digest") ? "Weekly" : "Immediate")}
            onChange={(e) => {
              demo.setDb((d) => ({
                ...d,
                prefs: { ...d.prefs, [email]: { ...(d.prefs[email] ?? {}), [k]: e.target.value } },
              }));
              toast.success("Notification preference saved");
            }}
          >
            {["Immediate", "Daily Digest", "Weekly", "Off"].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
