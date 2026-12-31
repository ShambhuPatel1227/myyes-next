"use client";
import { useState, type ComponentProps } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { KeyRound, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/api/platform";
import { rolesOptions } from "@/api/roles";
import type { SessionArea } from "@/domain/platform-contract";
import { can } from "@/domain/myyes";
import { useDemo } from "./context";
import { AdminHeading, Confirm, DataTable, when } from "./admin-ui";
import { SearchInput, PageControls, Picker } from "./controls";
import { Badge, Button, Section, Modal } from "./primitives";

interface Account {
  id: number;
  email: string;
  firstName: string;
  lastName: string;
  role: { id: number; name: string };
  clientId: number | null;
  status: string;
  lastLoginAt: string | null;
}

const PAGE_SIZE = 25;
const STATUS_TONES: Record<string, string> = { active: "green", invited: "amber" };
/** What each account action is called, and what it does to the person. */
const ACTIONS = {
  activate: ["Activate account", "will be able to sign in again."],
  deactivate: ["Deactivate account", "will be signed out and will not be able to sign in."],
  "force-logout": ["Force logout", "will be signed out everywhere and can sign in again."],
  "resend-invite": ["Resend invite", "will get a new invite link."],
} as const;

export function PlatformUsers({
  staff = false,
  portal = false,
  company,
  companyId: givenCompanyId,
}: {
  staff?: boolean;
  portal?: boolean;
  company?: string;
  companyId?: number;
}) {
  const demo = useDemo();
  const actor = (portal ? demo.client : demo.staff)!;
  // A staff member previewing the portal still acts through their own staff session.
  const area = portal && !demo.preview && !demo.operational ? "clientadmin" : "superadmin";
  const type = staff ? "staff" : "client";
  const create = can(actor, staff ? "create-staff" : "create-users");
  const edit = can(actor, "manage-users");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [selected, select] = useState<Account | "new" | null>(null);
  const current = selected === "new" ? null : selected;
  const title = staff ? "Staff Access" : "Users & access";
  const [access, setAccess] = useState<Account | null>(null);
  const scope = useQuery({
    queryKey: ["platform", actor.email, "scope"],
    queryFn: () => api<ScopeOptions>(area, "/access/scope"),
  });
  const companyId =
    givenCompanyId ??
    (company ? scope.data?.clients.find((c) => c.name === company)?.id : undefined);
  const users = useQuery({
    enabled: !company || !!companyId,
    queryKey: ["platform", actor.email, "users", type, page, search, companyId],
    queryFn: () =>
      api<{ items: Account[]; total: number }>(
        area,
        `/users?userType=${type}&page=${page}&pageSize=${PAGE_SIZE}&search=${encodeURIComponent(search)}${companyId ? "&clientId=" + companyId : ""}`,
      ),
    retry: false,
  });
  const roles = useQuery({
    ...rolesOptions(actor.email, area),
    enabled: !!selected && (create || edit),
  });
  const save = useMutation({
    mutationFn: ({ path, body }: { path: string; body?: unknown }) =>
      api(area, path, { method: current && body ? "PATCH" : "POST", body }),
    onSuccess: () => {
      select(null);
      void users.refetch();
      toast.success("Account updated.");
    },
    onError: (e) => toast.error(e.message),
  });
  const [ask, setAsk] = useState<ComponentProps<typeof Confirm>["ask"]>(null);
  const action = (user: Account, name: keyof typeof ACTIONS) => {
    const [label, body] = ACTIONS[name];
    setAsk({
      title: label,
      body: `${user.firstName} ${user.lastName} (${user.email}) ${body}`,
      action: label,
      danger: name === "deactivate",
      run: () => save.mutate({ path: `/users/${user.id}/${name}` }),
    });
  };
  if (company && !companyId)
    return (
      <p>
        {scope.error?.message ??
          (scope.isPending ? "Loading access…" : "No matching platform client in your scope.")}
      </p>
    );
  return (
    <>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
      {access && edit && scope.data && (
        <AccountScope
          account={access}
          options={scope.data}
          actor={actor.email}
          area={area}
          close={() => setAccess(null)}
        />
      )}
      {!company && !portal && (
        <AdminHeading
          title={title}
          purpose="Manage accounts and role assignments."
          about="Only accounts in your scope are shown. Changes apply to the platform immediately."
        />
      )}
      <Section
        title={title}
        action={
          create ? (
            <Button primary onClick={() => select("new")}>
              <Plus size={16} aria-hidden="true" />
              {staff ? "Add staff" : "Invite user"}
            </Button>
          ) : undefined
        }
      >
        <div className="table-toolbar">
          <SearchInput
            label={staff ? "Search staff" : "Search users"}
            placeholder="Search by name or email"
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
          {users.data && (
            <span className="muted" role="status">
              {users.data.total} {users.data.total === 1 ? "account" : "accounts"}
            </span>
          )}
        </div>
        {users.error ? (
          <p className="form-error" role="alert">
            {users.error.message}
          </p>
        ) : users.data ? (
          <>
            <DataTable
              label={title}
              actions
              empty={search ? "No accounts match your search." : "No accounts yet."}
              head={[
                "User",
                staff || portal || company ? "Role" : "Client / role",
                "Status",
                "Last sign in",
                "Actions",
              ]}
              rows={users.data.items.map((u) => ({
                key: String(u.id),
                cells: [
                  <span className="cell-two" key="user">
                    <strong>{u.firstName + " " + u.lastName}</strong>
                    <small>{u.email}</small>
                  </span>,
                  [
                    !portal &&
                      !company &&
                      scope.data?.clients.find((c) => c.id === u.clientId)?.name,
                    u.role.name,
                  ]
                    .filter(Boolean)
                    .join(" · "),
                  <Badge key="status" tone={STATUS_TONES[u.status] ?? "neutral"}>
                    {u.status.charAt(0).toUpperCase() + u.status.slice(1)}
                  </Badge>,
                  when(u.lastLoginAt),
                  <div className="row-actions" key="actions">
                    {edit && u.email !== actor.email && (
                      <>
                        <Button small label={`Edit ${u.email}`} onClick={() => select(u)}>
                          <Pencil size={13} aria-hidden="true" />
                          Edit
                        </Button>
                        <Button
                          small
                          label={`Access for ${u.email}`}
                          disabled={!scope.data}
                          onClick={() => setAccess(u)}
                        >
                          <KeyRound size={13} aria-hidden="true" />
                          Access
                        </Button>
                        {u.status === "active" && (
                          <Button
                            small
                            label={`Force logout ${u.email}`}
                            disabled={save.isPending}
                            onClick={() => action(u, "force-logout")}
                          >
                            Force logout
                          </Button>
                        )}
                        {u.status !== "invited" && (
                          <Button
                            small
                            danger={u.status === "active"}
                            label={`${u.status === "active" ? "Deactivate" : "Activate"} ${u.email}`}
                            disabled={save.isPending}
                            onClick={() =>
                              action(u, u.status === "active" ? "deactivate" : "activate")
                            }
                          >
                            {u.status === "active" ? "Deactivate" : "Activate"}
                          </Button>
                        )}
                      </>
                    )}
                    {create && u.status === "invited" && (
                      <Button
                        small
                        label={`Resend invite to ${u.email}`}
                        disabled={save.isPending}
                        onClick={() => action(u, "resend-invite")}
                      >
                        Resend invite
                      </Button>
                    )}
                  </div>,
                ],
              }))}
            />
            {(page > 1 || users.data.total > PAGE_SIZE) && (
              <div className="pagination">
                <PageControls
                  page={page}
                  last={Math.max(1, Math.ceil(users.data.total / PAGE_SIZE))}
                  onPage={setPage}
                />
              </div>
            )}
          </>
        ) : (
          <p className="table-empty" role="status">
            Loading accounts…
          </p>
        )}
      </Section>
      {selected && (current ? edit : create) && (
        <Modal title={current ? "Edit account" : "Add account"} open onClose={() => select(null)}>
          <form
            className="form-grid"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const roleId = Number(data.get("roleId"));
              save.mutate({
                path: current ? "/users/" + current.id : "/users",
                body: {
                  firstName: data.get("firstName"),
                  lastName: data.get("lastName"),
                  ...(roleId !== current?.role.id ? { roleId } : {}),
                  ...(!current ? { email: data.get("email") } : {}),
                  ...(!current && !staff && !portal
                    ? { clientId: companyId ?? Number(data.get("clientId")) }
                    : {}),
                },
              });
            }}
          >
            <label>
              First name
              <input name="firstName" required defaultValue={current?.firstName} />
            </label>
            <label>
              Last name
              <input name="lastName" required defaultValue={current?.lastName} />
            </label>
            {!current && (
              <label>
                Email
                <input name="email" required type="email" />
              </label>
            )}
            {!current && !staff && !portal && !company && (
              <label>
                Client
                <Picker
                  name="clientId"
                  required
                  placeholder="Choose client"
                  options={(scope.data?.clients ?? []).map((c) => ({
                    value: String(c.id),
                    label: c.name,
                  }))}
                />
              </label>
            )}
            <label>
              Role
              <select name="roleId" required defaultValue={current?.role.id ?? ""}>
                {current ? (
                  <option value={current.role.id}>{current.role.name}</option>
                ) : (
                  <option value="">Choose role</option>
                )}
                {roles.data
                  ?.filter((r) => r.userType === type && r.assignable && r.id !== current?.role.id)
                  .map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
              </select>
            </label>
            {(roles.error || scope.error) && (
              <p role="alert">{roles.error?.message ?? scope.error?.message}</p>
            )}
            <div className="form-actions">
              <Button onClick={() => select(null)}>Cancel</Button>
              <Button primary type="submit" busy={save.isPending}>
                Save
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}

interface ScopeOptions {
  clients: { id: number; name: string }[];
  branches: { id: number; name: string }[];
  sites: { id: number; name: string; clientId: number }[];
  pages: { code: string; name: string }[];
}

interface Assignment {
  startsOn: string;
  endsOn: string | null;
}
interface AccountAccess {
  permissions: string[];
  scope: {
    allSites: boolean;
    siteIds: number[];
    pages: string[];
    pageListEnabled: boolean;
    clients: (Assignment & { clientId: number; canPreview: boolean })[];
    branches: (Assignment & { branchId: number })[];
  };
}

function AccountScope({
  account,
  options,
  actor,
  area,
  close,
}: {
  account: Account;
  options: ScopeOptions;
  actor: string;
  area: SessionArea;
  close: () => void;
}) {
  const path = "/users/" + account.id;
  const detail = useQuery({
    queryKey: ["platform", actor, "account", account.id],
    queryFn: () => api<AccountAccess>(area, path),
    retry: false,
    gcTime: 0,
  });
  const save = useMutation({
    mutationFn: (body: unknown) => api(area, path + "/scope", { method: "PUT", body }),
    onSuccess: () => {
      toast.success("Access updated.");
      close();
    },
    onError: (e) => toast.error(e.message),
  });
  const scope = detail.data?.scope;
  const sites = options.sites.filter((s) => s.clientId === account.clientId);
  return (
    <Modal title={"Access · " + account.email} open onClose={close}>
      {detail.error ? (
        <p className="form-error" role="alert">
          {detail.error.message}
        </p>
      ) : !scope ? (
        <p>Loading access…</p>
      ) : (
        <form
          className="form-grid"
          onSubmit={(event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            if (account.clientId) {
              // Keep assignments that are outside this editor's visible choices.
              save.mutate({
                allSites: data.has("allSites"),
                pageListEnabled: data.has("restrict"),
                siteIds: [
                  ...scope.siteIds.filter((id) => !sites.some((s) => s.id === id)),
                  ...data.getAll("site").map(Number),
                ],
                pages: [
                  ...scope.pages.filter((code) => !options.pages.some((p) => p.code === code)),
                  ...data.getAll("page").map(String),
                ],
              });
            } else {
              // Preserve dates and scheduled assignments when adding or removing direct access.
              const clients = data.getAll("client").map(Number);
              const branches = data.getAll("branch").map(Number);
              save.mutate({
                clients: [
                  ...scope.clients.filter(
                    (c) =>
                      clients.includes(c.clientId) ||
                      !options.clients.some((x) => x.id === c.clientId),
                  ),
                  ...clients
                    .filter((id) => !scope.clients.some((c) => c.clientId === id))
                    .map((clientId) => ({ clientId, canPreview: false })),
                ],
                branches: [
                  ...scope.branches.filter(
                    (b) =>
                      branches.includes(b.branchId) ||
                      !options.branches.some((x) => x.id === b.branchId),
                  ),
                  ...branches
                    .filter((id) => !scope.branches.some((b) => b.branchId === id))
                    .map((branchId) => ({ branchId })),
                ],
              });
            }
          }}
        >
          {account.clientId ? (
            <>
              <fieldset>
                <legend>Sites</legend>
                <label className="check-row">
                  <input type="checkbox" name="allSites" defaultChecked={scope.allSites} />
                  All sites
                </label>
                {sites.map((s) => (
                  <label key={s.id} className="check-row">
                    <input
                      type="checkbox"
                      name="site"
                      value={s.id}
                      defaultChecked={scope.siteIds.includes(s.id)}
                    />
                    {s.name}
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend>Page access</legend>
                <label className="check-row">
                  <input type="checkbox" name="restrict" defaultChecked={scope.pageListEnabled} />
                  Restrict to selected pages
                </label>
                <p className="field-help">
                  Role and client restrictions still apply. Some roles always require a page list.
                </p>
                {options.pages.map((p) => (
                  <label key={p.code} className="check-row">
                    <input
                      type="checkbox"
                      name="page"
                      value={p.code}
                      defaultChecked={scope.pages.includes(p.code)}
                    />
                    {p.name}
                  </label>
                ))}
              </fieldset>
            </>
          ) : (
            <>
              <p className="field-help">
                Clearing an assignment removes all its date ranges. New assignments start today.
              </p>
              <fieldset>
                <legend>Branches</legend>
                {options.branches.map((b) => (
                  <label key={b.id} className="check-row">
                    <input
                      type="checkbox"
                      name="branch"
                      value={b.id}
                      defaultChecked={scope.branches.some((x) => x.branchId === b.id)}
                    />
                    {b.name}
                  </label>
                ))}
              </fieldset>
              <fieldset>
                <legend>Direct client assignments</legend>
                {options.clients.map((c) => (
                  <label key={c.id} className="check-row">
                    <input
                      type="checkbox"
                      name="client"
                      value={c.id}
                      defaultChecked={scope.clients.some((x) => x.clientId === c.id)}
                    />
                    {c.name}
                  </label>
                ))}
              </fieldset>
            </>
          )}
          <details>
            <summary>Effective permissions</summary>
            {detail.data?.permissions.join(", ") || "None"}
          </details>
          <div className="form-actions">
            <Button onClick={close}>Cancel</Button>
            <Button primary type="submit" busy={save.isPending}>
              Save access
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
