"use client";

import { useState } from "react";
import { useNavigate, useSearch } from "@/lib/navigation";
import {
  ChevronLeft,
  ChevronRight,
  Info,
  Lock,
  LogIn,
  MessageCircleQuestion,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { dateLabel } from "@/domain/myyes";
import {
  ACTIVITY_ACTIONS,
  ACTIVITY_PAGE_SIZE,
  NOTIFICATION_TYPES,
  actionLabel,
  activeSessions,
  defaultNotificationPrefs,
  filterActivity,
  forcePasswordReset,
  frequencyOptions,
  savePrefs,
  terminateSession,
  type NotificationPref,
} from "@/domain/settings";
import { useDemo } from "./context";
import { Button, Metric, Modal, Section } from "./primitives";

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
                disabled={!pref.enabled}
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
                  onChange={(e) => set(t.type, { enabled: e.target.checked })}
                />
                <span aria-hidden="true" />
              </label>
            </div>
          );
        })}
        {dirty && (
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

type Confirm = { text: string; label: string; run: () => void } | null;

/** Security: password policy, active sessions and force password reset. */
export function SecuritySettings() {
  const { demo, id, me } = useClient();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const sessions = activeSessions(demo.db.users, id, NOW);
  const others = demo.db.users.filter(
    (u) => u.client === id && u.type === "external" && u.status === "Active" && u.email !== me,
  );
  const save = (user: (typeof others)[number]) =>
    demo.setDb((d) => ({ ...d, users: d.users.map((u) => (u.id === user.id ? user : u)) }));
  return (
    <>
      <Section title="Password policy">
        <div className="security-card">
          <Lock size={25} />
          <ul className="policy-list">
            <li>Minimum 8 characters required</li>
            <li>Session expires after 24 hours of inactivity</li>
            <li>Passwords are stored with bcrypt encryption (12 rounds)</li>
            <li>All sessions use secure, HTTP-only cookies</li>
          </ul>
        </div>
        <small className="muted">
          Demo only: this frontend does not store real passwords or cookies.
        </small>
      </Section>
      <Section title="Active sessions">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>User</th>
                <th>Login time</th>
                <th>Expires</th>
                <th>IP address</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {sessions.map((s) => {
                const name = `${s.user.first} ${s.user.last}`;
                return (
                  <tr key={s.id}>
                    <td>
                      <strong>{name}</strong>
                    </td>
                    <td>{timeLabel(s.login)} MT</td>
                    <td>{timeLabel(s.expires)} MT</td>
                    <td>{s.ip}</td>
                    <td>
                      {s.user.email === me ? (
                        <span className="muted">Current session</span>
                      ) : (
                        <Button
                          onClick={() =>
                            setConfirm({
                              text: `Terminate session for ${name}? They will be logged out immediately.`,
                              label: "Terminate",
                              run: () => {
                                const r = terminateSession({ sessions, id: s.id, me });
                                if (r.problem !== null) {
                                  toast.error(r.problem);
                                  return;
                                }
                                save(r.value);
                                demo.log("client", "session_terminated", s.user.email);
                                toast.success(`Session ended for ${name}.`);
                              },
                            })
                          }
                        >
                          Terminate
                        </Button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {sessions.length === 0 && <p className="empty-state">No active sessions.</p>}
      </Section>
      <Section title="Force password reset">
        <p className="muted">
          Force a user to change their password on their next login. Their current sessions will be
          terminated.
        </p>
        {others.length === 0 ? (
          <p className="empty-state">No other active users to reset.</p>
        ) : (
          <div className="reset-list">
            {others.map((u) => {
              const name = `${u.first} ${u.last}`;
              return (
                <div className="reset-row" key={u.id}>
                  <span>
                    <strong>{name}</strong>
                    <small>{u.email}</small>
                  </span>
                  {u.forceReset ? (
                    <span className="muted">Reset required at next login</span>
                  ) : (
                    <Button
                      onClick={() =>
                        setConfirm({
                          text: `Force ${name} to reset their password? Their current sessions will be terminated.`,
                          label: "Force reset",
                          run: () => {
                            const r = forcePasswordReset({
                              users: demo.db.users,
                              client: id,
                              id: u.id,
                            });
                            if (r.problem !== null) {
                              toast.error(r.problem);
                              return;
                            }
                            save(r.value);
                            demo.log("client", "force_password_reset", u.email);
                            toast.success(`${name} must reset their password at next login.`);
                          },
                        })
                      }
                    >
                      Force reset
                    </Button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </Section>
      <Modal title="Please confirm" open={Boolean(confirm)} onClose={() => setConfirm(null)}>
        <p>{confirm?.text}</p>
        <div className="form-actions">
          <Button onClick={() => setConfirm(null)}>Cancel</Button>
          <Button
            primary
            onClick={() => {
              confirm?.run();
              setConfirm(null);
            }}
          >
            {confirm?.label}
          </Button>
        </div>
      </Modal>
    </>
  );
}
