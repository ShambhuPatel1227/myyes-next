"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { PortalUser } from "@/api/admin-mock";
import { NOW } from "@/api/mock";
import { CLIENT_ROLES } from "@/domain/access";
import { dateLabel, type ClientRole } from "@/domain/myyes";
import {
  PAGE_ACCESS_GROUPS,
  PAGE_ACCESS_KEYS,
  accountStatus,
  defaultPages,
  editUser,
  inviteUser,
  pageAccessFor,
  pagesLabel,
  resendInvite,
  sitesOf,
  toggleActive,
  type Sites,
} from "@/domain/settings";
import { Drawer } from "./admin-ui";
import { ApprovalRules } from "./approvals";
import { useDemo } from "./context";
import { Badge, Button, Modal, Section } from "./primitives";
import { useLocationView } from "./use-location";

const statusTone = {
  Active: "green",
  Invited: "amber",
  "Invite expired": "rose",
  Inactive: "neutral",
} as const;

/** Page access checkboxes: Dashboard always on, except for Finance; admins get every page. */
function PageAccess({
  role,
  job,
  checked,
  onChange,
}: {
  role: string;
  job: ClientRole | "";
  checked: string[];
  onChange: (keys: string[]) => void;
}) {
  const admin = role === "admin";
  const fixed = (key: string) => key === "dashboard" && job !== "Finance";
  return (
    <fieldset className="page-access">
      <legend>Page access</legend>
      <p className="field-help">
        {admin
          ? "Admins have access to all pages."
          : "Starts with the pages for the role. Change them for this person if needed."}
      </p>
      <div className="page-access-groups">
        {PAGE_ACCESS_GROUPS.map((g) => (
          <div key={g.group}>
            <strong>{g.group}</strong>
            {g.pages.map(([key, label]) => (
              <label className="check-row" key={key}>
                <input
                  type="checkbox"
                  value={key}
                  checked={admin || fixed(key) || checked.includes(key)}
                  disabled={admin || fixed(key)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked ? [...checked, key] : checked.filter((k) => k !== key),
                    )
                  }
                />
                {label}
              </label>
            ))}
          </div>
        ))}
      </div>
    </fieldset>
  );
}

type Confirm = { text: string; label: string; run: () => void } | null;

/** Settings, Users & access: who may sign in, their role, their sites and their pages. */
export function SettingsUsers() {
  const demo = useDemo();
  const { allowed, mode } = useLocationView();
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const me = demo.client?.email ?? "";
  const users = demo.db.users.filter((u) => u.client === client?.id && u.type === "external");
  const [editing, setEditing] = useState<PortalUser | "new" | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const save = (user: PortalUser) =>
    demo.setDb((d) => ({ ...d, users: d.users.map((u) => (u.id === user.id ? user : u)) }));
  const ctx = { users: demo.db.users, client: client?.id ?? "", me };
  const siteNames = (u: PortalUser) => {
    const sites = sitesOf(u);
    if (sites === "all") return "All sites";
    return (
      demo.db.locations
        .filter((l) => sites.includes(l.id))
        .map((l) => l.name)
        .join(", ") || "None"
    );
  };
  const resend = (u: PortalUser) =>
    setConfirm({
      text: `Send ${u.email} a new invitation?`,
      label: "Resend invite",
      run: () => {
        const r = resendInvite({
          ...ctx,
          id: u.id,
          now: NOW,
          token: `inv-${u.id}-${Date.now().toString(36)}`,
        });
        if (r.problem !== null) return void toast.error(r.problem);
        save({ ...r.value, invited: NOW });
        demo.log("client", "invite_resent", u.email);
        toast.success("Invitation resent. Demo only: no email is sent.");
      },
    });
  const toggle = (u: PortalUser, name: string) => {
    const verb = u.status === "Inactive" ? "reactivate" : "deactivate";
    setConfirm({
      text: `Are you sure you want to ${verb} ${name}?`,
      label: verb === "reactivate" ? "Reactivate" : "Deactivate",
      run: () => {
        const r = toggleActive({ ...ctx, id: u.id });
        if (r.problem !== null) return void toast.error(r.problem);
        save(r.value);
        demo.log("client", `user_${verb}d`, u.email);
        toast.success(`${name} ${verb === "reactivate" ? "reactivated" : "deactivated"}.`);
      },
    });
  };
  return (
    <>
      <Section
        title={`Users & access (${users.length})`}
        subtitle="Invites expire after 72 hours."
        action={
          <Button primary onClick={() => setEditing("new")}>
            <Plus size={15} />
            Invite user
          </Button>
        }
      >
        <div className="table-scroll">
          <table className="data-table users-table" aria-label="Users and access">
            <thead>
              <tr>
                <th>Name</th>
                <th>Role</th>
                <th>Portal access</th>
                <th>Sites</th>
                <th>Pages</th>
                <th>Last login</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const self = u.email === me;
                const name = `${u.first} ${u.last}`.trim() || u.email;
                const status = accountStatus(u, NOW);
                return (
                  <tr key={u.id}>
                    <td>
                      <strong>
                        {name}
                        {self ? " (You)" : ""}
                      </strong>
                      <small>{u.email}</small>
                    </td>
                    <td>{u.job ?? "Not set"}</td>
                    <td>{u.role === "admin" ? "Admin" : "Viewer"}</td>
                    <td>{siteNames(u)}</td>
                    <td>{pagesLabel(u)}</td>
                    <td>{u.lastLogin ? dateLabel(u.lastLogin) : "Never"}</td>
                    <td>
                      <Badge tone={statusTone[status]}>{status}</Badge>
                      {u.status === "Pending" && u.invited && (
                        <small>Sent {dateLabel(u.invited)}</small>
                      )}
                    </td>
                    <td>
                      <div className="row-actions">
                        <Button onClick={() => setEditing(u)}>Edit</Button>
                        {u.status === "Pending" && (
                          <Button onClick={() => resend(u)}>Resend invite</Button>
                        )}
                        {!self && (
                          <Button onClick={() => toggle(u, name)}>
                            {u.status === "Inactive" ? "Reactivate" : "Deactivate"}
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Section>
      <ApprovalRules />
      <Drawer
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing === "new" ? "Invite user" : "Edit user"}
        subtitle={
          editing && editing !== "new"
            ? editing.email
            : "They get an email with a link to set a password. Invites expire after 72 hours."
        }
      >
        {editing && (
          <UserForm
            key={editing === "new" ? "new" : editing.id}
            user={editing === "new" ? null : editing}
            sites={allowed}
            everySite={mode === "all"}
            ctx={ctx}
            onClose={() => setEditing(null)}
          />
        )}
      </Drawer>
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

/** One form for a new invite and for an existing person. Your own role and sites stay fixed. */
function UserForm({
  user,
  sites,
  everySite,
  ctx,
  onClose,
}: {
  user: PortalUser | null;
  sites: { id: string; name: string }[];
  /** Only someone with every site can give every site. */
  everySite: boolean;
  ctx: { users: PortalUser[]; client: string; me: string };
  onClose: () => void;
}) {
  const demo = useDemo();
  const self = user?.email === ctx.me;
  const [email, setEmail] = useState("");
  const [first, setFirst] = useState(user?.first ?? "");
  const [last, setLast] = useState(user?.last ?? "");
  const [job, setJob] = useState<ClientRole | "">(user?.job ?? "");
  const [role, setRole] = useState<string>(user?.role ?? "viewer");
  const [scope, setScope] = useState<Sites>(
    user ? sitesOf(user) : everySite ? "all" : sites.map((l) => l.id),
  );
  const [pages, setPages] = useState<string[]>(user?.pages ?? PAGE_ACCESS_KEYS);
  const [problem, setProblem] = useState("");
  const pickJob = (value: ClientRole) => {
    setJob(value);
    setPages(defaultPages(value) ?? PAGE_ACCESS_KEYS);
    setRole(value === "HR Director" ? "admin" : "viewer");
    setProblem("");
  };
  const submit = () => {
    if (!user && !job) return setProblem("Choose a role");
    const access = {
      first,
      last,
      job: job || undefined,
      pages: pageAccessFor(role, pages, job || undefined),
    };
    if (!user) {
      const r = inviteUser(
        { ...access, email, role, sites: scope },
        {
          ...ctx,
          now: NOW,
          id: `PU-${500 + demo.db.users.length}`,
          token: `inv-${Date.now().toString(36)}`,
        },
      );
      if (r.problem !== null) return setProblem(r.problem);
      demo.setDb((d) => ({ ...d, users: [...d.users, { ...r.value, invited: NOW }] }));
      demo.log("client", "user_invited", r.value.email, { role: job });
      toast.success(`Invitation sent to ${r.value.email}. Demo only: no email is sent.`);
      return onClose();
    }
    const r = editUser(
      self ? { first, last, pages: user.pages } : { ...access, role, sites: scope },
      { ...ctx, id: user.id },
    );
    if (r.problem !== null) return setProblem(r.problem);
    const next = r.value.user;
    demo.setDb((d) => ({ ...d, users: d.users.map((u) => (u.id === next.id ? next : u)) }));
    if (r.value.roleChanged) demo.log("client", "role_changed", user.email, { role: next.role });
    demo.log("client", "user_updated", user.email, {
      changes: r.value.changes.join(", ") || "none",
    });
    toast.success("User updated.");
    onClose();
  };
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <div className="two-columns">
        <label>
          First name
          <input
            required
            autoComplete="off"
            value={first}
            onChange={(e) => setFirst(e.target.value)}
          />
        </label>
        <label>
          Last name
          <input
            required
            autoComplete="off"
            value={last}
            onChange={(e) => setLast(e.target.value)}
          />
        </label>
      </div>
      {!user && (
        <label>
          Email address
          <input
            type="email"
            required
            autoComplete="off"
            placeholder="user@company.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </label>
      )}
      {self ? (
        <p className="field-help">You cannot change your own role, sites or pages.</p>
      ) : (
        <>
          <fieldset className="role-options">
            <legend>Role</legend>
            {CLIENT_ROLES.map(([name, help]) => (
              <label key={name}>
                <input
                  type="radio"
                  name="job"
                  checked={job === name}
                  onChange={() => pickJob(name)}
                />
                <span>
                  {name}
                  <small>{help}</small>
                </span>
              </label>
            ))}
          </fieldset>
          <label>
            Portal access
            <select value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="viewer">Viewer: pages below only</option>
              <option value="admin">Admin: all pages, users and settings</option>
            </select>
          </label>
          <fieldset className="role-options">
            <legend>Sites</legend>
            {everySite && (
              <label>
                <input
                  type="checkbox"
                  checked={scope === "all"}
                  onChange={(e) => setScope(e.target.checked ? "all" : [])}
                />
                <span>All sites</span>
              </label>
            )}
            {sites.map((l) => (
              <label key={l.id}>
                <input
                  type="checkbox"
                  disabled={scope === "all"}
                  checked={scope === "all" || scope.includes(l.id)}
                  onChange={(e) =>
                    setScope((s) => {
                      const list = s === "all" ? [] : s;
                      return e.target.checked ? [...list, l.id] : list.filter((x) => x !== l.id);
                    })
                  }
                />
                <span>{l.name}</span>
              </label>
            ))}
          </fieldset>
          <PageAccess role={role} job={job} checked={pages} onChange={setPages} />
        </>
      )}
      {problem && (
        <p className="form-error" role="alert">
          {problem}
        </p>
      )}
      <div className="form-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button primary type="submit">
          {user ? "Save changes" : "Send invitation"}
        </Button>
      </div>
    </form>
  );
}
