"use client";

import { useState } from "react";
import { Plus, Search, Upload } from "lucide-react";
import { toast } from "sonner";
import { pageKeys, type PortalUser, type Staff } from "@/api/admin-mock";
import { can, type Role } from "@/domain/myyes";
import { NOW } from "@/api/mock";
import { addHours, INVITE_HOURS, STAFF_SETUP_HOURS } from "@/domain/auth";
import {
  allFlags,
  flagLabels,
  parseBulkInvite,
  roleDefaults,
  type StaffFlag,
} from "@/domain/admin";
import { useDemo } from "./context";
import { Badge, Button, Modal, Section } from "./primitives";
import {
  AdminHeading,
  Choose,
  Confirm,
  DataTable,
  Drawer,
  Switch,
  Tabs,
  roleLabel,
  scopeClients,
  useFilters,
  useInviteToast,
  when,
} from "./admin-ui";

type Ask = Parameters<typeof Confirm>[0]["ask"];
const statusTone = (s: string) =>
  s === "Active" ? "green" : s === "Pending" ? "amber" : "neutral";

export function AdminUsers() {
  const demo = useDemo();
  const invite = useInviteToast();
  const [f, set] = useFilters();
  const [picked, setPicked] = useState<string[]>([]);
  const [modal, setModal] = useState<"invite" | "bulk" | null>(null);
  const [bulk, setBulk] = useState("");
  const [form, setForm] = useState({
    first: "",
    last: "",
    email: "",
    client: "",
    role: "viewer" as "admin" | "viewer",
  });
  const [tab, setTab] = useState<"profile" | "activity" | "sessions" | "pages">("profile");
  const staff = demo.staff;
  if (!staff) return null;
  const { db } = demo;
  const manage = can(staff, "manage-users");
  const clients = scopeClients(db, staff);
  const ids = clients.map((c) => c.id);
  const name = (id: string) => clients.find((c) => c.id === id)?.name ?? id;
  const users = db.users.filter(
    (u) =>
      ids.includes(u.client) &&
      (!f.client || u.client === f.client) &&
      (!f.role || u.role === f.role) &&
      (!f.status || u.status === f.status) &&
      `${u.first} ${u.last} ${u.email}`.toLowerCase().includes((f.q ?? "").toLowerCase()),
  );
  const open = db.users.find((u) => u.id === f.user && ids.includes(u.client));
  const update = (list: string[], p: Partial<PortalUser>, action: string) => {
    demo.setDb((d) => ({
      ...d,
      users: d.users.map((u) => (list.includes(u.id) ? { ...u, ...p } : u)),
    }));
    demo.log(
      "admin",
      action,
      list.length === 1
        ? (db.users.find((u) => u.id === list[0])?.email ?? "")
        : `${list.length} users`,
    );
  };
  const addUsers = (
    rows: { email: string; first: string; last: string; role: "admin" | "viewer" }[],
    client: string,
  ) => {
    const made = rows.map((r, i) => ({
      ...r,
      id: `PU-${300 + db.users.length + i}`,
      token: `inv-${r.email.split("@")[0] ?? i}`,
    }));
    demo.setDb((d) => ({
      ...d,
      users: [
        ...d.users,
        ...made.map((m): PortalUser => ({
          id: m.id,
          email: m.email,
          first: m.first,
          last: m.last,
          client,
          role: m.role,
          type: "external",
          pages: null,
          status: "Pending",
          lastLogin: null,
          scope: "all",
          sessions: 0,
          token: m.token,
          tokenExpires: addHours(NOW, INVITE_HOURS),
        })),
      ],
    }));
    demo.log(
      "admin",
      "user.invite",
      made.length === 1 ? (made[0]?.email ?? "") : `${made.length} users`,
      { client },
    );
    const firstMade = made[0];
    if (firstMade)
      void invite(
        made.length === 1 ? firstMade.email : `${made.length} users (first: ${firstMade.email})`,
        firstMade.token,
      );
  };
  const parsed = parseBulkInvite(
    bulk,
    db.users.map((u) => u.email),
  );
  const bulkClient = form.client || ids[0] || "";
  const resend = (u: PortalUser) => {
    const token = u.token ?? `inv-${u.id}`;
    update([u.id], { token, tokenExpires: addHours(NOW, INVITE_HOURS) }, "user.resend_invite");
    void invite(u.email, token);
  };
  const activity = open
    ? db.audit
        .filter((a) => a.who === `${open.first} ${open.last}` || a.target === open.email)
        .slice(0, 30)
    : [];
  return (
    <>
      <AdminHeading
        title="Users"
        purpose="Everyone who can sign in to a client portal in your scope."
        about="Portal users belong to one client and are either a Client Admin or a Client Viewer. Invites expire after 72 hours. Inviting, editing and bulk actions need the Manage users permission; everyone else sees this directory read-only."
      >
        {manage && (
          <>
            <Button onClick={() => setModal("bulk")}>
              <Upload size={15} />
              Bulk Invite
            </Button>
            <Button primary onClick={() => setModal("invite")}>
              <Plus size={16} />
              Invite User
            </Button>
          </>
        )}
      </AdminHeading>
      <div className="filter-panel">
        <label className="search-field">
          <Search size={15} />
          <input
            aria-label="Search users"
            placeholder="Search name or email"
            value={f.q ?? ""}
            onChange={(e) => set({ q: e.target.value })}
          />
        </label>
        <Choose
          label="Client"
          value={f.client ?? ""}
          onChange={(v) => set({ client: v })}
          options={[["", "All clients"], ...clients.map((c): [string, string] => [c.id, c.name])]}
        />
        <Choose
          label="Role"
          value={f.role ?? ""}
          onChange={(v) => set({ role: v })}
          options={[
            ["", "All roles"],
            ["admin", "Client Admin"],
            ["viewer", "Client Viewer"],
          ]}
        />
        <Choose
          label="Status"
          value={f.status ?? ""}
          onChange={(v) => set({ status: v })}
          options={[["", "All statuses"], "Active", "Pending", "Inactive"]}
        />
      </div>
      {manage && picked.length > 0 && (
        <div className="bulk-bar" role="region" aria-label="Bulk actions">
          <strong>{picked.length} selected</strong>
          <Button
            onClick={() => {
              update(picked, { status: "Inactive", sessions: 0 }, "user.bulk_deactivate");
              toast.success(`${picked.length} users deactivated`);
              setPicked([]);
            }}
          >
            Deactivate
          </Button>
          <Button
            onClick={() => {
              update(
                picked.filter((id) => db.users.find((u) => u.id === id)?.status !== "Pending"),
                { status: "Active" },
                "user.bulk_activate",
              );
              toast.success("Users activated");
              setPicked([]);
            }}
          >
            Activate
          </Button>
          <Button
            onClick={() => {
              update(picked, { sessions: 0 }, "user.bulk_reset_password");
              toast.success("Email sent (simulated)", {
                description: `${picked.length} password reset links sent.`,
              });
              setPicked([]);
            }}
          >
            Reset PW
          </Button>
          <Button
            onClick={() => {
              demo.log("admin", "user.bulk_resend_invite", `${picked.length} users`);
              toast.success("Email sent (simulated)", {
                description: "Invites resent to pending users.",
              });
              setPicked([]);
            }}
          >
            Resend Invite
          </Button>
          <select
            aria-label="Change role"
            value=""
            onChange={(e) => {
              if (!e.target.value) return;
              update(picked, { role: e.target.value as "admin" | "viewer" }, "user.bulk_role");
              toast.success("Roles updated");
              setPicked([]);
            }}
          >
            <option value="">Change Role…</option>
            <option value="admin">Client Admin</option>
            <option value="viewer">Client Viewer</option>
          </select>
        </div>
      )}
      <Section title="Portal user directory" action={<Badge>{users.length} users</Badge>}>
        <DataTable
          label="Portal users"
          empty="No users match these filters."
          head={[
            manage ? (
              <input
                type="checkbox"
                aria-label="Select all users"
                checked={users.length > 0 && users.every((u) => picked.includes(u.id))}
                onChange={(e) => setPicked(e.target.checked ? users.map((u) => u.id) : [])}
              />
            ) : (
              ""
            ),
            "Name",
            "Email",
            "Client",
            "Role",
            "Status",
            "Last Login",
            "Actions",
          ]}
          rows={users.map((u) => ({
            key: u.id,
            cells: [
              manage && (
                <input
                  type="checkbox"
                  aria-label={`Select ${u.first} ${u.last}`}
                  checked={picked.includes(u.id)}
                  onChange={(e) =>
                    setPicked(
                      e.target.checked ? [...picked, u.id] : picked.filter((p) => p !== u.id),
                    )
                  }
                />
              ),
              <strong>
                {u.first} {u.last}
              </strong>,
              u.email,
              name(u.client),
              <Badge>{u.role === "admin" ? "Client Admin" : "Client Viewer"}</Badge>,
              <Badge tone={statusTone(u.status)}>{u.status}</Badge>,
              when(u.lastLogin, false),
              <Button
                onClick={() => {
                  setTab("profile");
                  set({ user: u.id });
                }}
              >
                {manage ? "Manage" : "View"}
              </Button>,
            ],
          }))}
        />
      </Section>
      <Drawer
        open={Boolean(open)}
        onClose={() => set({ user: undefined })}
        title={open ? `${open.first} ${open.last}` : "User"}
        subtitle={open ? `${open.email} · ${name(open.client)}` : "User"}
      >
        {open && (
          <>
            <Tabs
              label="User detail"
              value={tab}
              onChange={setTab}
              tabs={[
                ["profile", "Profile"],
                ["activity", "Activity"],
                ["sessions", "Sessions"],
                ["pages", "Page Access"],
              ]}
            />
            {tab === "profile" && (
              <form
                key={open.id}
                className="form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  update(
                    [open.id],
                    {
                      first: String(data.get("first")),
                      last: String(data.get("last")),
                      role: data.get("role") === "admin" ? "admin" : "viewer",
                    },
                    "user.edit",
                  );
                  toast.success("Profile saved");
                }}
              >
                <div className="case-badges">
                  <Badge tone={statusTone(open.status)}>{open.status}</Badge>
                  <Badge>{open.type}</Badge>
                </div>
                <label>
                  First name
                  <input name="first" required defaultValue={open.first} disabled={!manage} />
                </label>
                <label>
                  Last name
                  <input name="last" required defaultValue={open.last} disabled={!manage} />
                </label>
                <label>
                  Email
                  <input value={open.email} disabled readOnly />
                </label>
                <label>
                  Role
                  <select name="role" defaultValue={open.role} disabled={!manage}>
                    <option value="admin">Client Admin</option>
                    <option value="viewer">Client Viewer</option>
                  </select>
                </label>
                {manage && (
                  <div className="case-actions">
                    <Button primary type="submit">
                      Save profile
                    </Button>
                    {open.status !== "Pending" && (
                      <Button
                        onClick={() => {
                          update(
                            [open.id],
                            {
                              status: open.status === "Active" ? "Inactive" : "Active",
                              sessions: 0,
                            },
                            "user.toggle",
                          );
                          toast.success(
                            open.status === "Active" ? "User deactivated" : "User activated",
                          );
                        }}
                      >
                        {open.status === "Active" ? "Deactivate" : "Activate"}
                      </Button>
                    )}
                    {open.status === "Active" && (
                      <Button
                        onClick={() => {
                          update([open.id], { sessions: 0 }, "user.reset_password");
                          toast.success("Email sent (simulated)", {
                            description: `Password reset link sent to ${open.email}.`,
                          });
                        }}
                      >
                        Reset password
                      </Button>
                    )}
                    {open.status === "Pending" && (
                      <Button onClick={() => resend(open)}>Resend invite</Button>
                    )}
                    {open.sessions > 0 && (
                      <Button
                        onClick={() => {
                          update([open.id], { sessions: 0 }, "user.force_logout");
                          toast.success("All sessions ended");
                        }}
                      >
                        Force logout
                      </Button>
                    )}
                  </div>
                )}
              </form>
            )}
            {tab === "activity" && (
              <>
                <h3>Last 30 actions</h3>
                {activity.length === 0 && (
                  <p className="muted">No activity recorded for this user.</p>
                )}
                <ol className="case-history">
                  {activity.map((a) => (
                    <li key={a.id}>
                      <div>
                        <strong>{a.action.replaceAll(/[._]/g, " ")}</strong>
                      </div>
                      <p>{a.target}</p>
                      <small>{when(a.at)}</small>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {tab === "sessions" && (
              <>
                <h3>Sessions</h3>
                {open.sessions === 0 ? (
                  <p className="muted">No active sessions.</p>
                ) : (
                  Array.from({ length: open.sessions }, (_, i) => (
                    <div className="case-block case-row" key={i}>
                      <span>Browser session · started {when(open.lastLogin)} · lasts 24 hours</span>
                      <Badge tone="green">Active</Badge>
                    </div>
                  ))
                )}
              </>
            )}
            {tab === "pages" && (
              <>
                <Switch
                  label="All pages the client has enabled"
                  checked={open.pages === null}
                  disabled={!manage || open.role === "admin"}
                  onChange={(v) => {
                    update([open.id], { pages: v ? null : ["dashboard"] }, "user.pages");
                    toast.success("Page access updated");
                  }}
                />
                {open.role === "admin" && (
                  <p className="muted">Client Admins always see every enabled page.</p>
                )}
                {[...new Set(pageKeys.map((p) => p[2]))].map((group) => (
                  <fieldset
                    className="check-grid"
                    key={group}
                    disabled={!manage || open.pages === null}
                  >
                    <legend>{group}</legend>
                    {pageKeys
                      .filter((p) => p[2] === group && p[0] !== "settings")
                      .map(([key, label]) => (
                        <label key={key}>
                          <input
                            type="checkbox"
                            checked={open.pages === null || open.pages.includes(key)}
                            disabled={key === "dashboard"}
                            onChange={(e) => {
                              const pages = open.pages ?? [];
                              update(
                                [open.id],
                                {
                                  pages: e.target.checked
                                    ? [...pages, key]
                                    : pages.filter((p) => p !== key),
                                },
                                "user.pages",
                              );
                            }}
                          />
                          {label}
                        </label>
                      ))}
                  </fieldset>
                ))}
              </>
            )}
          </>
        )}
      </Drawer>
      <Modal title="Invite User" open={modal === "invite"} onClose={() => setModal(null)}>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            if (db.users.some((u) => u.email.toLowerCase() === form.email.toLowerCase()))
              return void toast.error("That email already has a portal account.");
            addUsers([form], bulkClient);
            setForm({ ...form, first: "", last: "", email: "" });
            setModal(null);
          }}
        >
          <label>
            First name
            <input
              required
              value={form.first}
              onChange={(e) => setForm({ ...form, first: e.target.value })}
            />
          </label>
          <label>
            Last name
            <input
              required
              value={form.last}
              onChange={(e) => setForm({ ...form, last: e.target.value })}
            />
          </label>
          <label>
            Email
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            Client
            <select
              value={bulkClient}
              onChange={(e) => setForm({ ...form, client: e.target.value })}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Role
            <select
              value={form.role}
              onChange={(e) =>
                setForm({ ...form, role: e.target.value === "admin" ? "admin" : "viewer" })
              }
            >
              <option value="viewer">Client Viewer</option>
              <option value="admin">Client Admin</option>
            </select>
          </label>
          <div className="form-actions">
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button primary type="submit">
              Send invite
            </Button>
          </div>
        </form>
      </Modal>
      <Modal wide title="Bulk Invite" open={modal === "bulk"} onClose={() => setModal(null)}>
        <div className="form-grid">
          <label>
            Client
            <select
              value={bulkClient}
              onChange={(e) => setForm({ ...form, client: e.target.value })}
            >
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Paste CSV rows: email, first_name, last_name, role
            <textarea
              rows={5}
              value={bulk}
              onChange={(e) => setBulk(e.target.value)}
              placeholder={
                "pat.rivers@example.test, Pat, Rivers, viewer\nsam.cole@example.test, Sam, Cole, admin"
              }
            />
          </label>
          {parsed.length > 0 && (
            <DataTable
              label="Bulk invite preview"
              head={["Email", "First name", "Last name", "Role", "Check"]}
              rows={parsed.map((r, i) => ({
                key: `${r.email}-${i}`,
                cells: [
                  r.email,
                  r.firstName,
                  r.lastName,
                  r.role === "admin" ? "Client Admin" : "Client Viewer",
                  <Badge tone={r.error ? "rose" : "green"}>{r.error ?? "Ready"}</Badge>,
                ],
              }))}
            />
          )}
          <div className="form-actions">
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button
              primary
              disabled={!parsed.some((r) => !r.error)}
              onClick={() => {
                const good = parsed.filter((r) => !r.error);
                addUsers(
                  good.map((r) => ({
                    email: r.email,
                    first: r.firstName,
                    last: r.lastName,
                    role: r.role,
                  })),
                  bulkClient,
                );
                toast.success(`${good.length} invites sent`);
                setBulk("");
                setModal(null);
              }}
            >
              Send {parsed.filter((r) => !r.error).length} invites
            </Button>
          </div>
        </div>
      </Modal>
    </>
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

export function StaffAccess() {
  const demo = useDemo();
  const invite = useInviteToast();
  const [f, set] = useFilters();
  const [modal, setModal] = useState<"staff" | "internal" | null>(null);
  const [tab, setTab] = useState<"profile" | "permissions" | "clients" | "activity">("profile");
  const [ask, setAsk] = useState<Ask>(null);
  const [form, setForm] = useState({
    name: "",
    email: "",
    role: "account_manager" as Role,
    flags: [] as StaffFlag[],
  });
  const me = demo.staff;
  if (!me) return null;
  const { db } = demo;
  const create = can(me, "create-staff");
  const rows = db.staff.filter(
    (s) =>
      (!f.role || s.role === f.role) &&
      `${s.name} ${s.email}`.toLowerCase().includes((f.q ?? "").toLowerCase()),
  );
  const open = db.staff.find((s) => s.id === f.user);
  const self = open?.email === me.email;
  const update = (id: string, p: Partial<Staff>, action: string) => {
    demo.setDb((d) => ({ ...d, staff: d.staff.map((s) => (s.id === id ? { ...s, ...p } : s)) }));
    demo.log("admin", action, db.staff.find((s) => s.id === id)?.email ?? id, p);
  };
  const clientsOf = (email: string) => db.assignments.filter((a) => a.staff === email);
  return (
    <>
      <AdminHeading
        title="Staff Access"
        purpose="Who at YES can use myYES Admin, with which role and permissions."
        about="A role sets what a staff member can do; five permissions add management abilities on top, except for Ticket Viewers, whose permissions are ignored. Only super admins see every client; everyone else sees assigned clients. You cannot change your own role or permissions, or deactivate yourself."
      >
        {create && (
          <>
            <Button onClick={() => setModal("internal")}>Create internal / demo user</Button>
            <Button primary onClick={() => setModal("staff")}>
              <Plus size={16} />
              Add Staff Member
            </Button>
          </>
        )}
      </AdminHeading>
      <div className="filter-panel">
        <label className="search-field">
          <Search size={15} />
          <input
            aria-label="Search staff"
            placeholder="Search name or email"
            value={f.q ?? ""}
            onChange={(e) => set({ q: e.target.value })}
          />
        </label>
        <Choose
          label="Role"
          value={f.role ?? ""}
          onChange={(v) => set({ role: v })}
          options={[
            ["", "All roles"],
            ...(
              ["super_admin", "executive", "account_manager", "support", "ticket_viewer"] as const
            ).map((r): [string, string] => [r, roleLabel(r)]),
          ]}
        />
      </div>
      <Section title="Directory" action={<Badge>{rows.length} staff</Badge>}>
        <DataTable
          label="Staff directory"
          empty="No staff match these filters."
          head={["Name", "Email", "Role", "Clients", "Status", "Last Login"]}
          rows={rows.map((s) => ({
            key: s.id,
            onClick: () => {
              setTab("profile");
              set({ user: s.id });
            },
            cells: [
              <button
                className="table-text-button"
                onClick={() => {
                  setTab("profile");
                  set({ user: s.id });
                }}
              >
                {s.name}
              </button>,
              s.email,
              <Badge>{roleLabel(s.role)}</Badge>,
              s.role === "super_admin" ? "All clients" : clientsOf(s.email).length,
              <Badge tone={s.active ? (s.token ? "amber" : "green") : "neutral"}>
                {s.active ? (s.token ? "Invited" : "Active") : "Inactive"}
              </Badge>,
              when(s.lastLogin, false),
            ],
          }))}
        />
      </Section>
      <Section
        title="My Notification Preferences"
        subtitle="How often you hear about each kind of event."
      >
        <StaffNotificationPrefs />
      </Section>
      <Drawer
        open={Boolean(open)}
        onClose={() => set({ user: undefined })}
        title={open?.name ?? "Staff"}
        subtitle={open ? `${open.email} · ${roleLabel(open.role)}` : "Staff"}
      >
        {open && (
          <>
            <Tabs
              label="Staff detail"
              value={tab}
              onChange={setTab}
              tabs={[
                ["profile", "Profile"],
                ["permissions", "Permissions"],
                ["clients", "Clients"],
                ["activity", "Activity"],
              ]}
            />
            {tab === "profile" && (
              <form
                key={open.id}
                className="form-grid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget);
                  const role = (data.get("role") as Role | null) ?? open.role;
                  update(
                    open.id,
                    { name: String(data.get("name")), ...(self ? {} : { role }) },
                    "staff.edit",
                  );
                  toast.success("Staff profile saved");
                }}
              >
                <label>
                  Display Name
                  <input name="name" required defaultValue={open.name} />
                </label>
                <label>
                  Email
                  <input value={open.email} disabled readOnly />
                </label>
                <label>
                  Role
                  <select name="role" defaultValue={open.role} disabled={self}>
                    {(
                      [
                        "super_admin",
                        "executive",
                        "account_manager",
                        "support",
                        "ticket_viewer",
                      ] as const
                    ).map((r) => (
                      <option key={r} value={r}>
                        {roleLabel(r)}
                      </option>
                    ))}
                  </select>
                </label>
                {self && <p className="muted">You cannot change your own role.</p>}
                <div className="case-actions">
                  <Button primary type="submit">
                    Save profile
                  </Button>
                  <Button
                    onClick={() => {
                      const token = open.token ?? `setup-${open.id}`;
                      update(
                        open.id,
                        { token, tokenExpires: addHours(NOW, STAFF_SETUP_HOURS) },
                        "staff.resend_welcome",
                      );
                      void invite(open.email, token, true);
                    }}
                  >
                    Resend Welcome
                  </Button>
                  <Button
                    onClick={() => {
                      update(open.id, { sessions: 0 }, "staff.reset_password");
                      toast.success("Email sent (simulated)", {
                        description: `Password reset link sent to ${open.email}.`,
                      });
                    }}
                  >
                    Reset Password
                  </Button>
                </div>
                {!self && (
                  <fieldset className="danger-zone">
                    <legend>Danger Zone</legend>
                    <Button
                      onClick={() =>
                        setAsk({
                          title: "Deactivate & Remove Access",
                          body: `${open.name} will be signed out and removed from every client assignment.`,
                          action: "Deactivate",
                          run: () => {
                            demo.setDb((d) => ({
                              ...d,
                              staff: d.staff.map((s) =>
                                s.id === open.id ? { ...s, active: false, sessions: 0 } : s,
                              ),
                              assignments: d.assignments.filter((a) => a.staff !== open.email),
                            }));
                            demo.log("admin", "staff.deactivate", open.email);
                            toast.success(`${open.name} deactivated`);
                          },
                        })
                      }
                      disabled={!open.active}
                    >
                      Deactivate &amp; Remove Access
                    </Button>
                    {me.role === "super_admin" && (
                      <Button
                        onClick={() =>
                          setAsk({
                            title: "Delete Profile",
                            body: `This permanently removes ${open.name}'s staff profile and assignments.`,
                            action: "Delete profile",
                            run: () => {
                              demo.setDb((d) => ({
                                ...d,
                                staff: d.staff.filter((s) => s.id !== open.id),
                                assignments: d.assignments.filter((a) => a.staff !== open.email),
                              }));
                              demo.log("admin", "staff.delete", open.email);
                              set({ user: undefined });
                              toast.success("Staff profile deleted");
                            },
                          })
                        }
                      >
                        Delete Profile
                      </Button>
                    )}
                  </fieldset>
                )}
              </form>
            )}
            {tab === "permissions" && (
              <>
                {open.role === "ticket_viewer" && (
                  <p className="muted">
                    Ticket Viewers only read tickets. Permissions are ignored for this role.
                  </p>
                )}
                {self && <p className="muted">You cannot change your own permissions.</p>}
                {allFlags.map((flag) => (
                  <div className="case-block" key={flag}>
                    <Switch
                      label={flagLabels[flag].label}
                      checked={open.flags.includes(flag)}
                      disabled={self || open.role === "ticket_viewer"}
                      onChange={(v) => {
                        update(
                          open.id,
                          {
                            flags: v ? [...open.flags, flag] : open.flags.filter((x) => x !== flag),
                          },
                          "staff.flags",
                        );
                        toast.success("Permissions updated");
                      }}
                    />
                    <small>Unlocks: {flagLabels[flag].unlocks}</small>
                  </div>
                ))}
                <Button
                  disabled={self}
                  onClick={() => {
                    update(open.id, { flags: roleDefaults(open.role) }, "staff.flags_default");
                    toast.success("Role defaults applied");
                  }}
                >
                  Apply Role Defaults
                </Button>
              </>
            )}
            {tab === "clients" && (
              <>
                {open.role === "super_admin" && (
                  <p className="muted">Super admins see every client without assignments.</p>
                )}
                {clientsOf(open.email).map((a) => (
                  <div className="case-block case-row" key={a.client}>
                    <span>
                      <strong>{db.clients.find((c) => c.id === a.client)?.name ?? a.client}</strong>{" "}
                      {a.primary && <Badge tone="green">Primary</Badge>}
                    </span>
                    <Button
                      onClick={() => {
                        demo.setDb((d) => ({
                          ...d,
                          assignments: d.assignments.filter(
                            (x) => !(x.staff === open.email && x.client === a.client),
                          ),
                        }));
                        demo.log("admin", "assignment.remove", open.email, { client: a.client });
                        toast.success("Client removed");
                      }}
                    >
                      Remove
                    </Button>
                  </div>
                ))}
                {clientsOf(open.email).length === 0 && open.role !== "super_admin" && (
                  <p className="muted">No clients assigned.</p>
                )}
                <label className="filter-field">
                  <span>Assign a client</span>
                  <select
                    value=""
                    onChange={(e) => {
                      if (!e.target.value) return;
                      const viewer = open.role === "ticket_viewer";
                      demo.setDb((d) => ({
                        ...d,
                        assignments: [
                          ...d.assignments,
                          {
                            staff: open.email,
                            client: e.target.value,
                            role: open.role,
                            primary: false,
                            notify: !viewer,
                            preview: !viewer,
                          },
                        ],
                      }));
                      demo.log("admin", "assignment.create", open.email, {
                        client: e.target.value,
                      });
                      toast.success("Client assigned");
                    }}
                  >
                    <option value="">Choose a client…</option>
                    {db.clients
                      .filter((c) => !clientsOf(open.email).some((a) => a.client === c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              </>
            )}
            {tab === "activity" && (
              <>
                <h3>Last 50 actions</h3>
                {db.audit.filter((a) => a.who === open.name).length === 0 && (
                  <p className="muted">No activity recorded.</p>
                )}
                <ol className="case-history">
                  {db.audit
                    .filter((a) => a.who === open.name)
                    .slice(0, 50)
                    .map((a) => (
                      <li key={a.id}>
                        <div>
                          <strong>{a.action.replaceAll(/[._]/g, " ")}</strong>
                        </div>
                        <p>{a.target}</p>
                        <small>{when(a.at)}</small>
                      </li>
                    ))}
                </ol>
              </>
            )}
          </>
        )}
      </Drawer>
      <Modal title="Add Staff Member" open={modal === "staff"} onClose={() => setModal(null)}>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            if (db.staff.some((s) => s.email.toLowerCase() === form.email.toLowerCase()))
              return void toast.error("That email already has a staff profile.");
            const token = `setup-${form.email.split("@")[0] ?? "staff"}`;
            demo.setDb((d) => ({
              ...d,
              staff: [
                ...d.staff,
                {
                  id: `S${d.staff.length + 10}`,
                  email: form.email,
                  name: form.name,
                  role: form.role,
                  flags: form.role === "ticket_viewer" ? [] : form.flags,
                  active: true,
                  profile: true,
                  lastLogin: null,
                  sessions: 0,
                  token,
                  tokenExpires: addHours(NOW, STAFF_SETUP_HOURS),
                },
              ],
            }));
            demo.log("admin", "staff.create", form.email, { role: form.role });
            void invite(form.email, token, true);
            setForm({ name: "", email: "", role: "account_manager", flags: [] });
            setModal(null);
          }}
        >
          <label>
            Display Name
            <input
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </label>
          <label>
            Email
            <input
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </label>
          <label>
            Role
            <select
              value={form.role}
              onChange={(e) => {
                const role = e.target.value as Role;
                setForm({ ...form, role, flags: roleDefaults(role) });
              }}
            >
              {(
                ["account_manager", "executive", "support", "ticket_viewer", "super_admin"] as const
              ).map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="check-grid one" disabled={form.role === "ticket_viewer"}>
            <legend>Permissions (set from the role, adjust if needed)</legend>
            {allFlags.map((flag) => (
              <label key={flag}>
                <input
                  type="checkbox"
                  checked={form.flags.includes(flag)}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      flags: e.target.checked
                        ? [...form.flags, flag]
                        : form.flags.filter((x) => x !== flag),
                    })
                  }
                />
                {flagLabels[flag].label}
              </label>
            ))}
          </fieldset>
          <p>A welcome email with a 7-day password setup link is sent.</p>
          <div className="form-actions">
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button primary type="submit">
              Add staff member
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        title="Create internal / demo user"
        open={modal === "internal"}
        onClose={() => setModal(null)}
      >
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const password = String(data.get("password"));
            if (password.length < 8)
              return void toast.error("Use at least 8 characters for the password.");
            const [first = "", ...rest] = String(data.get("name")).trim().split(" ");
            const email = String(data.get("email"));
            demo.setDb((d) => ({
              ...d,
              users: [
                ...d.users,
                {
                  id: `PU-${400 + d.users.length}`,
                  email,
                  first,
                  last: rest.join(" "),
                  client: String(data.get("client")),
                  role: "admin",
                  type: data.get("type") === "demo" ? "demo" : "internal",
                  pages: null,
                  status: "Active",
                  lastLogin: null,
                  scope: "all",
                  sessions: 0,
                  password,
                },
              ],
            }));
            demo.log("admin", "user.create_internal", email);
            toast.success("Internal user created");
            setModal(null);
          }}
        >
          <label>
            Name
            <input name="name" required />
          </label>
          <label>
            Email
            <input name="email" type="email" required />
          </label>
          <label>
            Password
            <input name="password" type="password" required minLength={8} />
          </label>
          <label>
            Type
            <select name="type">
              <option value="internal">Internal</option>
              <option value="demo">Demo</option>
            </select>
          </label>
          <label>
            Client
            <select name="client">
              {db.clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button primary type="submit">
              Create user
            </Button>
          </div>
        </form>
      </Modal>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
