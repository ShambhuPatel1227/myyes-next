"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, Lock, Minus, Pencil, Plus, Search, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { ApiError, type Profile } from "@/api/platform";
import {
  createRole,
  permissionsOptions,
  profileOptions,
  rolesOptions,
  saveRolePermissions,
  updateRole,
  type RolePatch,
  type RoleSaved,
} from "@/api/roles";
import { can } from "@/domain/myyes";
import {
  actionLabel,
  beyondClientAdmin,
  coverage,
  groupModules,
  heldBy,
  modulesFor,
  permissionChanges,
  readOnlyReason,
  ROLE_CODE,
  roleCode,
  roleSummary,
  SCOPE_LABELS,
  searchModules,
  STAFF_SCOPES,
  withPermissions,
  type Module,
  type Role,
  type RoleScope,
  type UserType,
} from "@/domain/roles";
import { ClientPages } from "./client-pages";
import { useDemo } from "./context";
import { Badge, Button, Empty, Modal, Section } from "./primitives";
import { AdminHeading, Choose, Confirm, Kpis, Tabs, useFilters } from "./admin-ui";
import { useLeaveGuard } from "./use-leave-guard";

type Ask = Parameters<typeof Confirm>[0]["ask"];
const TYPE_LABELS: Record<UserType, string> = { staff: "YES staff", client: "Client users" };
const problem = (error: unknown) =>
  error instanceof ApiError ? error.message : "Something went wrong. Please try again.";
const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

function Heading({ children }: { children?: ReactNode }) {
  return (
    <AdminHeading
      title="Roles & Permissions"
      purpose="What each role can see and do, module by module."
      about="Every person has one role. Staff roles and client roles have separate modules. Only Super Admins can open this page. Changes apply at once to everyone in the role. Nobody can change their own role, or give access they do not have. Roles are kept for the audit trail: deactivate one when it is no longer needed, after moving its people to another role."
    >
      {children}
    </AdminHeading>
  );
}

export function AdminRoles() {
  const { staff } = useDemo();
  if (!staff || !can(staff, "roles")) return null;
  return <RolesWorkspace key={staff.email} email={staff.email} />;
}

function RolesWorkspace({ email }: { email: string }) {
  const me = useQuery(profileOptions(email));
  const roles = useQuery(rolesOptions(email));
  const permissions = useQuery(permissionsOptions(email));
  const queries = [me, roles, permissions];
  if (queries.some((q) => q.error instanceof ApiError && q.error.status === 401)) return null;
  if (me.data && roles.data && permissions.data)
    return (
      <Workspace
        email={email}
        me={me.data}
        roles={roles.data}
        modules={groupModules(permissions.data)}
      />
    );
  const failed = queries.find((q) => q.isError);
  return (
    <>
      <Heading />
      {failed ? (
        <Section title="Roles could not be loaded">
          <div className="panel-form">
            <div className="form-error" role="alert">
              {problem(failed.error)}
            </div>
            <div className="form-actions">
              <Button primary onClick={() => queries.forEach((q) => q.isError && void q.refetch())}>
                Try again
              </Button>
            </div>
          </div>
        </Section>
      ) : (
        <div className="roles-layout" role="status" aria-label="Loading roles">
          <div className="loading-skeleton" />
          <div className="loading-skeleton" />
        </div>
      )}
    </>
  );
}

function Workspace({
  email,
  me,
  roles,
  modules,
}: {
  email: string;
  me: Profile;
  roles: Role[];
  modules: Module[];
}) {
  const [f, set] = useFilters();
  const [adding, setAdding] = useState(false);
  const tab = f.tab === "matrix" || f.tab === "clients" ? f.tab : "roles";
  const shown = roles.filter(
    (r) =>
      (!f.type || r.userType === f.type) &&
      (!f.status || r.isActive === (f.status === "active")) &&
      `${r.name} ${r.code} ${r.description}`.toLowerCase().includes((f.q ?? "").toLowerCase()),
  );
  // The open role does not depend on the filters, so filtering never drops unsaved changes.
  const open = roles.find((r) => r.code === f.role) ?? roles[0];
  const count = (type: UserType) => roles.filter((r) => r.userType === type).length;
  const live = modules.filter((m) => m.active).length;
  return (
    <>
      <Heading>
        <Button primary onClick={() => setAdding(true)}>
          <Plus size={16} />
          Add role
        </Button>
      </Heading>
      <Kpis
        items={[
          {
            label: "Roles",
            value: roles.length,
            note: `${roles.filter((r) => r.isActive).length} active`,
          },
          {
            label: "Staff / client roles",
            value: `${count("staff")} / ${count("client")}`,
            note: "Separate modules for each",
          },
          { label: "Modules", value: modules.length, note: `${live} live` },
          {
            label: "Permissions",
            value: modules.reduce((n, m) => n + m.permissions.length, 0),
            note: "Across all modules",
          },
        ]}
      />
      <Tabs
        label="Roles and permissions views"
        value={tab}
        onChange={(t) => set({ tab: t === "roles" ? undefined : t })}
        tabs={[
          ["roles", "Roles"],
          ["matrix", "Access by module"],
          ["clients", "Client pages"],
        ]}
      />
      {tab !== "clients" && (
        <div className="filter-panel">
          <label className="search-field">
            <Search size={15} />
            <input
              aria-label="Search roles"
              placeholder="Search roles"
              value={f.q ?? ""}
              onChange={(e) => set({ q: e.target.value })}
            />
          </label>
          <Choose
            label="For"
            value={f.type ?? (tab === "matrix" ? "staff" : "")}
            onChange={(v) => set({ type: v })}
            options={[
              ...(tab === "matrix" ? [] : [["", "Everyone"] as [string, string]]),
              ["staff", TYPE_LABELS.staff],
              ["client", TYPE_LABELS.client],
            ]}
          />
          <Choose
            label="Status"
            value={f.status ?? ""}
            onChange={(v) => set({ status: v })}
            options={[
              ["", "All"],
              ["active", "Active"],
              ["inactive", "Inactive"],
            ]}
          />
        </div>
      )}
      {tab === "clients" ? (
        <ClientPages email={email} />
      ) : tab === "matrix" ? (
        <AccessMatrix
          roles={shown}
          modules={modules}
          type={f.type === "client" ? "client" : "staff"}
          onOpen={(role) => set({ role: role.code, tab: undefined })}
        />
      ) : (
        <div className="roles-layout">
          <Section title="Roles" action={<Badge>{shown.length} shown</Badge>}>
            <ul className="role-list">
              {shown.map((role) => (
                <RoleItem
                  key={role.id}
                  role={role}
                  modules={modules}
                  current={role.id === open?.id}
                  onOpen={() => set({ role: role.code })}
                />
              ))}
            </ul>
            {shown.length === 0 && <Empty text="No roles match these filters." />}
          </Section>
          {open ? (
            <RoleDetail
              key={open.id}
              email={email}
              role={open}
              roles={roles}
              modules={modulesFor(modules, open.userType)}
              readOnly={readOnlyReason(open, me.role.id)}
            />
          ) : (
            <Section title="No roles yet">
              <Empty text="Add a role to choose what it can do." />
            </Section>
          )}
        </div>
      )}
      <Modal title="Add role" open={adding} onClose={() => setAdding(false)}>
        <RoleForm
          email={email}
          roles={roles}
          onClose={() => setAdding(false)}
          onSaved={(role) => {
            setAdding(false);
            set({ role: role.code, tab: undefined, q: undefined, type: undefined });
          }}
        />
      </Modal>
    </>
  );
}

function RoleItem({
  role,
  modules,
  current,
  onOpen,
}: {
  role: Role;
  modules: Module[];
  current: boolean;
  onOpen: () => void;
}) {
  const s = roleSummary(role, modules);
  return (
    <li>
      <button
        type="button"
        className={`role-item ${current ? "active" : ""}`}
        aria-current={current || undefined}
        onClick={onOpen}
      >
        <span className="role-item-top">
          <strong>{role.name}</strong>
          {role.isLocked && <Lock size={13} aria-label="Locked" />}
          {!role.isActive && <Badge>Inactive</Badge>}
        </span>
        <small>
          {TYPE_LABELS[role.userType]} · {s.modules} of {s.ofModules} modules · {s.count} of{" "}
          {s.total} permissions
        </small>
        <span className="role-meter" aria-hidden="true">
          <i style={{ width: `${s.total ? (s.count / s.total) * 100 : 0}%` }} />
        </span>
      </button>
    </li>
  );
}

/** Puts the platform's answer in the list at once, then reloads what only the list knows. */
function useRoleSaved(email: string) {
  const client = useQueryClient();
  return (saved: RoleSaved) => {
    const { queryKey } = rolesOptions(email);
    client.setQueryData(queryKey, (list) =>
      list?.some((r) => r.id === saved.id)
        ? list.map((r) => (r.id === saved.id ? { ...r, ...saved } : r))
        : [...(list ?? []), { ...saved, assignable: saved.isActive }],
    );
    void client.invalidateQueries({ queryKey });
  };
}
/** A failed change: say why, and reload in case the session or the role has changed. */
function useRoleFailed(email: string) {
  const client = useQueryClient();
  return (error: Error) => {
    toast.error(problem(error));
    void client.invalidateQueries({ queryKey: profileOptions(email).queryKey });
    void client.invalidateQueries({ queryKey: rolesOptions(email).queryKey });
  };
}

function RoleDetail({
  email,
  role,
  roles,
  modules,
  readOnly,
}: {
  email: string;
  role: Role;
  roles: Role[];
  modules: Module[];
  readOnly: string | null;
}) {
  const saved = heldBy(role, modules);
  // The version is the one the edit began from: the list reloads by itself in the background.
  const [draft, setDraft] = useState<{ held: ReadonlySet<string>; version: number } | null>(null);
  const [expanded, setExpanded] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const roleSaved = useRoleSaved(email);
  const roleFailed = useRoleFailed(email);
  const held = draft?.held ?? saved;
  const { added, removed } = permissionChanges(saved, held);
  const dirty = added + removed > 0;
  const stale = dirty && draft !== null && draft.version !== role.version;
  const beyond = beyondClientAdmin(role, held, roles);
  const names = new Map(modules.flatMap((m) => m.permissions.map((p) => [p.code, p.name])));
  /** Saving this role's details from here also raises its version. That must not block the edit. */
  const ownChange = (after: RoleSaved) =>
    setDraft((d) => (d && after.version === d.version + 1 ? { ...d, version: after.version } : d));
  const guard = useLeaveGuard(dirty, ["role", "tab"]);
  const save = useMutation({
    mutationFn: () => saveRolePermissions(role.id, [...held], draft?.version ?? role.version),
    onSuccess: (after) => {
      roleSaved(after);
      setDraft(null);
      toast.success(`Permissions saved for ${after.name}`);
    },
    onError: roleFailed,
  });
  const status = useMutation({
    mutationFn: (isActive: boolean) => updateRole(role.id, { isActive }),
    onSuccess: (after) => {
      roleSaved(after);
      ownChange(after);
      toast.success(`${after.name} ${after.isActive ? "reactivated" : "deactivated"}`);
    },
    onError: roleFailed,
  });
  const locked = readOnly !== null || save.isPending;
  const change = (codes: string[], on: boolean) =>
    setDraft({
      held: withPermissions(held, codes, on),
      version: dirty && draft ? draft.version : role.version,
    });
  const searching = query.trim() !== "";
  const shown = searchModules(modules, query);
  const codes = shown.flatMap((m) => m.permissions.map((p) => p.code));
  const reach = coverage(
    shown.flatMap((m) => m.permissions),
    held,
  );
  const total = coverage(
    modules.flatMap((m) => m.permissions),
    held,
  );
  const allOpen = shown.length > 0 && shown.every((m) => expanded.includes(m.code));
  return (
    <section className="panel role-detail" aria-label={`${role.name} role`}>
      <div className="panel-heading">
        <div>
          <h2>{role.name}</h2>
          {role.description && <p>{role.description}</p>}
        </div>
        {!readOnly && (
          <div className="heading-actions">
            <Button onClick={() => setEditing(true)}>
              <Pencil size={14} />
              Edit
            </Button>
            {role.isActive ? (
              <Button
                disabled={status.isPending}
                onClick={() =>
                  setAsk({
                    title: `Deactivate ${role.name}?`,
                    body: "Nobody can be given this role while it is inactive. It keeps its permissions and history, and you can reactivate it later. People still in the role must be moved to another one first.",
                    action: "Deactivate role",
                    run: () => status.mutate(false),
                  })
                }
              >
                Deactivate
              </Button>
            ) : (
              <Button disabled={status.isPending} onClick={() => status.mutate(true)}>
                Reactivate
              </Button>
            )}
          </div>
        )}
      </div>
      <dl className="role-facts">
        <div>
          <dt>Status</dt>
          <dd>
            <Badge tone={role.isActive ? "green" : "neutral"}>
              {role.isActive ? "Active" : "Inactive"}
            </Badge>
          </dd>
        </div>
        <div>
          <dt>For</dt>
          <dd>{TYPE_LABELS[role.userType]}</dd>
        </div>
        <div>
          <dt>Covers</dt>
          <dd>{SCOPE_LABELS[role.scope] ?? role.scope}</dd>
        </div>
        <div>
          <dt>Code</dt>
          <dd>{role.code}</dd>
        </div>
        <div>
          <dt>Permissions</dt>
          <dd>
            {total.count} of {total.total}
          </dd>
        </div>
      </dl>
      {(readOnly || role.requiresPageList || beyond.length > 0) && (
        <div className="role-notes">
          {readOnly && (
            <div className="info-banner">
              <Lock size={15} />
              {readOnly}
            </div>
          )}
          {role.requiresPageList && (
            <div className="info-banner">
              People in this role only see the pages chosen for each of them.
            </div>
          )}
          {beyond.length > 0 && (
            <div className="info-banner">
              <TriangleAlert size={15} aria-hidden="true" />
              <span>
                {role.code === "client_admin"
                  ? "Other client roles hold permissions this role lacks, so Client Admins cannot manage people in them: "
                  : "Client Admin lacks some of these permissions, so Client Admins cannot manage people in this role: "}
                {beyond.map((code) => names.get(code) ?? code).join(", ")}.
              </span>
            </div>
          )}
        </div>
      )}
      <div className="table-tools">
        <label className="search-field">
          <Search size={15} />
          <input
            aria-label="Search modules and permissions"
            placeholder="Search modules and permissions"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        {!readOnly && (
          <>
            <Button
              disabled={locked || reach.level === "all" || codes.length === 0}
              onClick={() => change(codes, true)}
            >
              {searching ? "Select shown" : "Select all"}
            </Button>
            <Button
              disabled={locked || reach.level === "none"}
              onClick={() => change(codes, false)}
            >
              {searching ? "Deselect shown" : "Deselect all"}
            </Button>
          </>
        )}
        <Button
          disabled={searching || shown.length === 0}
          onClick={() => setExpanded(allOpen ? [] : shown.map((m) => m.code))}
        >
          {allOpen ? "Collapse all" : "Expand all"}
        </Button>
      </div>
      <div className="module-list">
        {shown.map((m) => (
          <ModuleRow
            key={m.code}
            module={m}
            held={held}
            disabled={locked}
            open={searching || expanded.includes(m.code)}
            onToggle={() =>
              setExpanded((list) =>
                list.includes(m.code) ? list.filter((c) => c !== m.code) : [...list, m.code],
              )
            }
            onChange={change}
          />
        ))}
        {shown.length === 0 && (
          <Empty text={searching ? "No permissions match this search." : "No modules yet."} />
        )}
      </div>
      {dirty && (
        <div className="role-save" role="status">
          <span>
            {[added && `${added} added`, removed && `${removed} removed`]
              .filter(Boolean)
              .join(", ")}
            , not saved yet
            {stale && ". Someone else changed this role. Discard to see the latest version."}
          </span>
          <Button disabled={save.isPending} onClick={() => setDraft(null)}>
            Discard
          </Button>
          <Button primary disabled={locked || stale} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : "Save permissions"}
          </Button>
        </div>
      )}
      <Modal title={`Edit ${role.name}`} open={editing} onClose={() => setEditing(false)}>
        <RoleForm
          email={email}
          role={role}
          roles={[]}
          onClose={() => setEditing(false)}
          onSaved={(after) => {
            ownChange(after);
            setEditing(false);
          }}
        />
      </Modal>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
      {guard.dialog}
    </section>
  );
}

function ModuleRow({
  module,
  held,
  disabled,
  open,
  onToggle,
  onChange,
}: {
  module: Module;
  held: ReadonlySet<string>;
  disabled: boolean;
  open: boolean;
  onToggle: () => void;
  onChange: (codes: string[], on: boolean) => void;
}) {
  const { count, total, level } = coverage(module.permissions, held);
  const actions = [
    ...new Set(module.permissions.filter((p) => held.has(p.code)).map((p) => p.action)),
  ];
  const body = `module-${module.code}`;
  return (
    <div className={`module-row ${module.parent ? "is-submodule" : ""}`}>
      <div className="module-head">
        <input
          type="checkbox"
          aria-label={`All ${module.name} permissions`}
          checked={level === "all"}
          ref={(el) => {
            if (el) el.indeterminate = level === "some";
          }}
          disabled={disabled}
          onChange={() =>
            onChange(
              module.permissions.map((p) => p.code),
              level !== "all",
            )
          }
        />
        <button type="button" aria-expanded={open} aria-controls={body} onClick={onToggle}>
          <span className="module-name">
            <strong>{module.name}</strong>
            {!module.active && <Badge>Not live yet</Badge>}
          </span>
          <span className="module-actions">
            {actions.map((a) => (
              <Badge key={a} tone="blue">
                {actionLabel(a)}
              </Badge>
            ))}
          </span>
          <span className="module-count">
            {count} of {total}
          </span>
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      </div>
      {open && (
        <div className="module-body" id={body}>
          {!module.active && (
            <p className="muted">
              These permissions are saved now and take effect when the module goes live.
            </p>
          )}
          <fieldset className="check-grid" disabled={disabled}>
            {module.permissions.map((p) => (
              <label key={p.code} title={p.code}>
                <input
                  type="checkbox"
                  checked={held.has(p.code)}
                  onChange={(e) => onChange([p.code], e.target.checked)}
                />
                <span className="permission-name">
                  <strong>{actionLabel(p.action)}</strong>
                  <small>{p.name}</small>
                </span>
                {p.isSensitive && <Badge tone="amber">Sensitive</Badge>}
              </label>
            ))}
          </fieldset>
        </div>
      )}
    </div>
  );
}

/** Which role has which module; a module opens to show its single permissions. */
function AccessMatrix({
  roles,
  modules,
  type,
  onOpen,
}: {
  roles: Role[];
  modules: Module[];
  type: UserType;
  onOpen: (role: Role) => void;
}) {
  const [expanded, setExpanded] = useState<string[]>([]);
  const columns = roles
    .filter((r) => r.userType === type)
    .map((role) => ({ role, held: heldBy(role, modules) }));
  const rows = modulesFor(modules, type);
  return (
    <Section
      title="Access by module"
      subtitle="Open a module to see its features. Choose a role to change it."
      action={<Badge>{TYPE_LABELS[type]}</Badge>}
    >
      {columns.length === 0 || rows.length === 0 ? (
        <Empty text={rows.length ? "No roles match these filters." : "No modules yet."} />
      ) : (
        <div className="table-scroll access-matrix">
          <table className="data-table" aria-label={`Access by module, ${TYPE_LABELS[type]}`}>
            <thead>
              <tr>
                <th scope="col">Module</th>
                {columns.map(({ role }) => (
                  <th key={role.id} scope="col">
                    <button className="table-text-button" onClick={() => onOpen(role)}>
                      {role.name}
                    </button>
                    {!role.isActive && <small>Inactive</small>}
                  </th>
                ))}
              </tr>
            </thead>
            {rows.map((m) => {
              const open = expanded.includes(m.code);
              return (
                <tbody key={m.code}>
                  <tr className={m.parent ? "is-submodule" : undefined}>
                    <th scope="row">
                      <button
                        className="matrix-module"
                        aria-expanded={open}
                        onClick={() =>
                          setExpanded(
                            open ? expanded.filter((c) => c !== m.code) : [...expanded, m.code],
                          )
                        }
                      >
                        <ChevronDown size={14} aria-hidden="true" />
                        {m.name}
                      </button>
                      {!m.active && <Badge>Not live yet</Badge>}
                    </th>
                    {columns.map(({ role, held }) => {
                      const c = coverage(m.permissions, held);
                      return (
                        <td key={role.id}>
                          {c.level === "none" ? (
                            <span className="muted">None</span>
                          ) : (
                            <Badge tone={c.level === "all" ? "green" : "blue"}>
                              {c.level === "all" ? "Full" : `${c.count} of ${c.total}`}
                            </Badge>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                  {open &&
                    m.permissions.map((p) => (
                      <tr key={p.code} className="matrix-permission">
                        <th scope="row">{p.name}</th>
                        {columns.map(({ role, held }) => (
                          <td key={role.id}>
                            {held.has(p.code) ? (
                              <Check size={15} aria-label="Yes" />
                            ) : (
                              <Minus size={15} aria-label="No" className="muted" />
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              );
            })}
          </table>
        </div>
      )}
    </Section>
  );
}

/** Adds a role, or edits the details of `role`. */
function RoleForm({
  email,
  role,
  roles,
  onClose,
  onSaved,
}: {
  email: string;
  role?: Role;
  roles: Role[];
  onClose: () => void;
  onSaved: (role: RoleSaved) => void;
}) {
  const [name, setName] = useState(role?.name ?? "");
  const [ownCode, setOwnCode] = useState<string | null>(null);
  const [description, setDescription] = useState(role?.description ?? "");
  const [type, setType] = useState<UserType>(role?.userType ?? "staff");
  const [scope, setScope] = useState<RoleScope>(role?.scope ?? "assigned");
  const [copy, setCopy] = useState("");
  const roleSaved = useRoleSaved(email);
  const code = ownCode ?? roleCode(name);
  const save = useMutation({
    mutationFn: () => {
      const details = { name: name.trim(), description: description.trim() };
      if (role) {
        const patch: RolePatch = { ...details, ...(type === "staff" ? { scope } : {}) };
        return updateRole(role.id, patch);
      }
      return createRole({
        ...details,
        code,
        userType: type,
        ...(type === "staff" ? { scope } : {}),
        permissions: roles.find((r) => r.code === copy)?.permissions ?? [],
      });
    },
    onSuccess: (after) => {
      roleSaved(after);
      toast.success(role ? `${after.name} saved` : `${after.name} added`);
      onSaved(after);
    },
  });
  return (
    <form
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (!save.isPending) save.mutate();
      }}
    >
      <label>
        Name
        <input
          required
          maxLength={100}
          pattern=".*\S.*"
          title="Enter a name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      {!role && (
        <label>
          Code
          <input
            required
            pattern={ROLE_CODE.source.slice(1, -1)}
            title="2 to 50 lowercase letters, numbers and underscores, starting with a letter"
            value={code}
            onChange={(e) => setOwnCode(e.target.value || null)}
          />
          <small className="muted">Made from the name. It cannot be changed later.</small>
        </label>
      )}
      <label>
        Description
        <textarea
          maxLength={500}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
        />
      </label>
      {!role && (
        <label>
          For
          <select
            value={type}
            onChange={(e) => {
              setType(e.target.value as UserType);
              setCopy("");
            }}
          >
            <option value="staff">{TYPE_LABELS.staff}</option>
            <option value="client">{TYPE_LABELS.client}</option>
          </select>
        </label>
      )}
      {type === "staff" && (
        <label>
          Covers
          <select value={scope} onChange={(e) => setScope(e.target.value as RoleScope)}>
            {STAFF_SCOPES.map((s) => (
              <option key={s} value={s}>
                {SCOPE_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      )}
      {!role && (
        <label>
          Start with the permissions of
          <select value={copy} onChange={(e) => setCopy(e.target.value)}>
            <option value="">No role: choose them next</option>
            {roles
              .filter((r) => r.userType === type)
              .map((r) => (
                <option key={r.id} value={r.code}>
                  {r.name} ({plural(r.permissions.length, "permission")})
                </option>
              ))}
          </select>
        </label>
      )}
      {save.error && (
        <div className="form-error" role="alert">
          {problem(save.error)}
        </div>
      )}
      <div className="form-actions">
        <Button onClick={onClose}>Cancel</Button>
        <Button primary type="submit" disabled={save.isPending}>
          {save.isPending ? "Saving…" : role ? "Save role" : "Add role"}
        </Button>
      </div>
    </form>
  );
}
