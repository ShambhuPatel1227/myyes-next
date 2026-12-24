"use client";

import { PlatformUsers } from "./platform-users";
import { useState } from "react";
import { useNavigate } from "@/lib/navigation";
import { ArrowLeft, Download, Eye, Plus, Search } from "lucide-react";
import { toast } from "sonner";
import {
  avionteCompanies,
  branchRegion,
  industries,
  lockedPages,
  pageKeys,
  pagePresets,
  type Client,
  type PortalUser,
} from "@/api/admin-mock";
import { NOW } from "@/api/mock";
import { mayPreviewClient, previewUser, can, type Role } from "@/domain/myyes";
import { toCsv } from "@/domain/admin";
import { addHours, INVITE_HOURS } from "@/domain/auth";
import { useDemo } from "./context";
import { ClientTimeline } from "./extras";
import { Badge, Button, Modal, Section } from "./primitives";
import {
  AdminHeading,
  Confirm,
  DataTable,
  Kpis,
  Switch,
  Tabs,
  download,
  portalPaths,
  roleLabel,
  scopeClients,
  useFilters,
  useInviteToast,
  when,
  type PageKey,
} from "./admin-ui";

type Ask = Parameters<typeof Confirm>[0]["ask"];
const about =
  "Each client is one deployed portal, linked to its company record by Avionté ID. Deploying, editing and page access need the Manage clients permission. A preview opens the client portal as that client with a banner; read-only previews block every write.";

export function AdminClients() {
  const demo = useDemo();
  const [f, set] = useFilters();
  const [deploy, setDeploy] = useState(false);
  const [preview, setPreview] = useState<Client | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const staff = demo.staff;
  if (!staff) return null;
  const { db } = demo;
  const manage = can(staff, "manage-clients");
  const mayDeploy = can(staff, "create-client");
  const mayExport = can(staff, "clients-export");
  const clients = scopeClients(db, staff);
  const detail = clients.find((c) => c.id === f.client);
  const mayPreview = (c: Client) => mayPreviewClient(staff, c.name);
  if (detail)
    return (
      <>
        <ClientDetail
          client={detail}
          manage={manage}
          onPreview={mayPreview(detail) ? () => setPreview(detail) : null}
        />
        <PreviewLauncher client={preview} onClose={() => setPreview(null)} />
      </>
    );
  const rows = clients.filter((c) =>
    `${c.name} ${c.avionteId}`.toLowerCase().includes((f.q ?? "").toLowerCase()),
  );
  return (
    <>
      <AdminHeading
        title="Clients"
        purpose="The client portals in your scope, and how each one is set up."
        about={about}
      >
        {mayDeploy && (
          <Button primary onClick={() => setDeploy(true)}>
            <Plus size={16} />
            Deploy New Client
          </Button>
        )}
      </AdminHeading>
      <Section title="Client directory" action={<Badge>{rows.length} clients</Badge>}>
        <div className="table-toolbar">
          <label className="search-field">
            <Search size={16} />
            <input
              aria-label="Search clients"
              placeholder="Search by name or Avionté ID"
              value={f.q ?? ""}
              onChange={(e) => set({ q: e.target.value })}
            />
          </label>
          {mayExport && (
            <Button
              onClick={() => {
                download(
                  "myyes-clients.csv",
                  toCsv([
                    ["Client Name", "Avionté ID", "Region", "Users", "Lightcast", "Status"],
                    ...rows.map((c) => [
                      c.name,
                      c.avionteId,
                      c.region,
                      db.users.filter((u) => u.client === c.id).length,
                      db.files.some((x) => x.region === db.mapping[c.id]) ? "Has File" : "None",
                      c.active ? "Active" : "Inactive",
                    ]),
                  ]),
                );
                demo.log("admin", "export", "Clients (CSV)", { rows: rows.length });
              }}
            >
              <Download size={15} />
              Export
            </Button>
          )}
        </div>
        <DataTable
          label="Clients"
          empty="No clients match your search."
          head={["Client Name", "Avionté ID", "Region", "Users", "Lightcast", "Status", "Actions"]}
          rows={rows.map((c) => {
            const hasFile = db.files.some((x) => x.region === db.mapping[c.id]);
            return {
              key: c.id,
              cells: [
                <strong>{c.name}</strong>,
                c.avionteId,
                c.region,
                db.users.filter((u) => u.client === c.id).length,
                <Badge tone={hasFile ? "green" : "amber"}>{hasFile ? "Has File" : "None"}</Badge>,
                manage ? (
                  <Switch
                    label={c.active ? "Active" : "Inactive"}
                    checked={c.active}
                    onChange={() =>
                      setAsk({
                        title: c.active ? "Deactivate client" : "Activate client",
                        body: c.active
                          ? `${c.name} portal users will not be able to sign in.`
                          : `${c.name} portal users will be able to sign in again.`,
                        action: c.active ? "Deactivate" : "Activate",
                        run: () => {
                          demo.setDb((d) => ({
                            ...d,
                            clients: d.clients.map((x) =>
                              x.id === c.id
                                ? {
                                    ...x,
                                    active: !x.active,
                                    lifecycle: x.active ? "Suspended" : "Launched",
                                  }
                                : x,
                            ),
                          }));
                          demo.log(
                            "admin",
                            c.active ? "client.deactivate" : "client.activate",
                            c.name,
                          );
                          toast.success(`${c.name} ${c.active ? "deactivated" : "activated"}`);
                        },
                      })
                    }
                  />
                ) : (
                  <Badge tone={c.active ? "green" : "neutral"}>
                    {c.active ? "Active" : "Inactive"}
                  </Badge>
                ),
                <div className="table-actions">
                  <Button onClick={() => set({ client: c.id, q: undefined })}>Detail</Button>
                  {mayPreview(c) && (
                    <Button onClick={() => setPreview(c)}>
                      <Eye size={14} />
                      Preview
                    </Button>
                  )}
                </div>,
              ],
            };
          })}
        />
      </Section>
      <DeployWizard open={deploy} onClose={() => setDeploy(false)} />
      <PreviewLauncher client={preview} onClose={() => setPreview(null)} />
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function PreviewLauncher({ client, onClose }: { client: Client | null; onClose: () => void }) {
  const demo = useDemo();
  const navigate = useNavigate();
  const [scope, setScope] = useState("Client-wide");
  const [pages, setPages] = useState<string[] | null>(null);
  const [start, setStart] = useState<PageKey>("dashboard");
  const [minutes, setMinutes] = useState(60);
  const [reason, setReason] = useState("");
  const [mode, setMode] = useState<"read_only" | "operational">("read_only");
  const staff = demo.staff;
  if (!client || !staff)
    return (
      <Modal title="Preview" open={false} onClose={onClose}>
        {null}
      </Modal>
    );
  const allowed = pages ?? client.features;
  return (
    <Modal wide title={`View as client · ${client.name}`} open onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          const startPage = allowed.includes(start) ? start : "dashboard";
          demo.setDb((d) => ({
            ...d,
            leases: [
              {
                id: `PL-${d.leases.length + 1}`,
                staff: staff.name,
                client: client.id,
                mode,
                scope,
                pages: allowed,
                start: startPage,
                reason: reason.trim(),
                started: NOW,
                lastUsed: NOW,
                expires: new Date(new Date(NOW).getTime() + minutes * 60000).toISOString(),
              },
              ...d.leases.map((l) =>
                l.staff === staff.name && !l.revoked
                  ? { ...l, revoked: "Replaced by a new preview" }
                  : l,
              ),
            ],
          }));
          demo.log("admin", "preview.start", client.name, { mode, minutes, scope });
          demo.setCompany(client.name);
          demo.setClient(previewUser(staff, allowed));
          demo.setPreview(mode === "read_only");
          demo.setOperational(mode === "operational");
          onClose();
          navigate({ to: portalPaths[startPage] });
        }}
      >
        <p>
          A preview replaces any other preview you have open. This demo opens it in the same tab.
        </p>
        <div className="form-row">
          <label>
            Location scope
            <select value={scope} onChange={(e) => setScope(e.target.value)}>
              {["Client-wide", "One location", "Selected locations", "All locations"].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </label>
          <label>
            Starting page
            <select value={start} onChange={(e) => setStart(e.target.value as PageKey)}>
              {pageKeys
                .filter((p) => allowed.includes(p[0]))
                .map((p) => (
                  <option key={p[0]} value={p[0]}>
                    {p[1]}
                  </option>
                ))}
            </select>
          </label>
          <label>
            Duration (15-120 minutes)
            <input
              type="number"
              min={15}
              max={120}
              step={5}
              required
              value={minutes}
              onChange={(e) => setMinutes(Number(e.target.value))}
            />
          </label>
        </div>
        <fieldset className="check-grid">
          <legend>Allowed pages</legend>
          {pageKeys
            .filter((p) => client.features.includes(p[0]))
            .map(([key, label]) => (
              <label key={key}>
                <input
                  type="checkbox"
                  checked={allowed.includes(key)}
                  disabled={key === "dashboard"}
                  onChange={(e) =>
                    setPages(
                      e.target.checked ? [...allowed, key] : allowed.filter((k) => k !== key),
                    )
                  }
                />
                {label}
              </label>
            ))}
        </fieldset>
        <label>
          Reason (3-240 characters)
          <textarea
            required
            minLength={3}
            maxLength={240}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          />
        </label>
        <fieldset className="check-grid">
          <legend>Mode</legend>
          <label>
            <input
              type="radio"
              name="mode"
              checked={mode === "read_only"}
              onChange={() => setMode("read_only")}
            />
            Read-only
          </label>
          {can(staff, "operational-preview") && (
            <label>
              <input
                type="radio"
                name="mode"
                checked={mode === "operational"}
                onChange={() => setMode("operational")}
              />
              Operational · actions are live
            </label>
          )}
        </fieldset>
        <div className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button primary type="submit">
            Start preview
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function DeployWizard({ open, onClose }: { open: boolean; onClose: () => void }) {
  const demo = useDemo();
  const invite = useInviteToast();
  const [q, setQ] = useState("");
  const [company, setCompany] = useState<(typeof avionteCompanies)[number] | null>(null);
  const [error, setError] = useState("");
  const [form, setForm] = useState({
    name: "",
    region: "",
    branch: "",
    features: pagePresets["Enable All"] ?? [],
    first: "",
    last: "",
    email: "",
  });
  const close = () => {
    setCompany(null);
    setQ("");
    setError("");
    onClose();
  };
  const matches = q.trim()
    ? avionteCompanies.filter((c) => `${c.name} ${c.id}`.toLowerCase().includes(q.toLowerCase()))
    : [];
  return (
    <Modal
      wide
      title={company ? "Deploy New Client · Step 2 of 2" : "Deploy New Client · Step 1 of 2"}
      open={open}
      onClose={close}
    >
      {!company ? (
        <div className="form-grid">
          <label>
            Find the company by name or Avionté ID
            <input
              autoFocus
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setError("");
              }}
              placeholder="e.g. Cascade or 7000303"
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="search-results">
            {matches.map((c) => (
              <button
                key={c.id}
                type="button"
                className="result-row"
                onClick={() => {
                  if (demo.db.clients.some((x) => x.avionteId === c.id))
                    return setError(`Avionté ID ${c.id} is already deployed as ${c.name}.`);
                  setCompany(c);
                  setForm({
                    ...form,
                    name: c.name,
                    branch: c.branch,
                    region: branchRegion[c.branch] ?? "",
                  });
                }}
              >
                <strong>{c.name}</strong>
                <small>
                  Avionté #{c.id} · {c.branch} branch
                </small>
              </button>
            ))}
            {q.trim() && matches.length === 0 && (
              <p className="panel-note">No company matches “{q}”.</p>
            )}
          </div>
        </div>
      ) : (
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const id = company.id;
            const token = `inv-${id}`;
            demo.setDb((d) => ({
              ...d,
              clients: [
                ...d.clients,
                {
                  id,
                  avionteId: company.id,
                  name: form.name,
                  region: form.region,
                  branch: form.branch,
                  industry: "Other",
                  contractStart: "2026-12-10",
                  billing: "Weekly",
                  primary: {
                    name: `${form.first} ${form.last}`.trim(),
                    email: form.email,
                    phone: "",
                  },
                  secondary: { name: "", email: "", phone: "" },
                  notes: "",
                  features: form.features,
                  flags: { multiLocation: false, timerack: false, whippy: false },
                  active: true,
                  lifecycle: "Setup",
                  headcount: null,
                  starts30: null,
                  terms30: null,
                  openOrders: null,
                  health: {
                    daysSinceLogin: null,
                    loginsLast30: 0,
                    featuresUsed: 0,
                    featuresEnabled: form.features.length,
                    daysSinceQuestion: null,
                    exportsLast30: 0,
                    userGrowth: 0,
                  },
                  trend: 0,
                  lastLogin: null,
                  nps: {
                    score: null,
                    responses: 0,
                    promoters: 0,
                    detractors: 0,
                    avg: null,
                    last: null,
                  },
                  claims: { total: 0, indemnity: 0, medical: 0, denied: 0, status: "No claims" },
                },
              ],
              users: form.email
                ? [
                    ...d.users,
                    {
                      id: `PU-${200 + d.users.length}`,
                      email: form.email,
                      first: form.first,
                      last: form.last,
                      client: id,
                      role: "admin",
                      type: "external",
                      pages: null,
                      status: "Pending",
                      lastLogin: null,
                      scope: "all",
                      sessions: 0,
                      token,
                      tokenExpires: addHours(NOW, INVITE_HOURS),
                    },
                  ]
                : d.users,
            }));
            demo.log("admin", "client.deploy", form.name, {
              avionteId: company.id,
              pages: form.features.length,
            });
            toast.success(`${form.name} deployed`);
            if (form.email) void invite(form.email, token);
            close();
          }}
        >
          <div className="form-row">
            <label>
              Client Name
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label>
              Branch
              <select
                value={form.branch}
                onChange={(e) =>
                  setForm({
                    ...form,
                    branch: e.target.value,
                    region: branchRegion[e.target.value] ?? form.region,
                  })
                }
              >
                {Object.keys(branchRegion).map((b) => (
                  <option key={b}>{b}</option>
                ))}
              </select>
            </label>
            <label>
              Region (suggested from branch)
              <input
                required
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
              />
            </label>
          </div>
          <PageGrid
            features={form.features}
            onChange={(features) => setForm({ ...form, features })}
          />
          <fieldset className="form-row">
            <legend>First Admin Contact (optional) — creates and invites a client admin</legend>
            <label>
              First name
              <input
                value={form.first}
                onChange={(e) => setForm({ ...form, first: e.target.value })}
                required={Boolean(form.email)}
              />
            </label>
            <label>
              Last name
              <input
                value={form.last}
                onChange={(e) => setForm({ ...form, last: e.target.value })}
                required={Boolean(form.email)}
              />
            </label>
            <label>
              Email
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </label>
          </fieldset>
          <div className="form-actions">
            <Button onClick={() => setCompany(null)}>Back</Button>
            <Button primary type="submit">
              Deploy client
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

export function PageGrid({
  features,
  onChange,
  disabled = false,
}: {
  features: string[];
  onChange: (f: string[]) => void;
  disabled?: boolean;
}) {
  return (
    <fieldset className="check-grid" disabled={disabled}>
      <legend>Page access</legend>
      <div className="preset-row">
        {Object.entries(pagePresets).map(([name, keys]) => (
          <Button key={name} disabled={disabled} onClick={() => onChange(keys)}>
            {name}
          </Button>
        ))}
      </div>
      {pageKeys.map(([key, label]) => (
        <label key={key}>
          <input
            type="checkbox"
            checked={features.includes(key) || lockedPages.includes(key)}
            disabled={lockedPages.includes(key)}
            onChange={(e) =>
              onChange(e.target.checked ? [...features, key] : features.filter((k) => k !== key))
            }
          />
          {label}
          {lockedPages.includes(key) && <small> (always on)</small>}
        </label>
      ))}
    </fieldset>
  );
}

function ClientDetail({
  client,
  manage,
  onPreview,
}: {
  client: Client;
  manage: boolean;
  onPreview: (() => void) | null;
}) {
  const demo = useDemo();
  const invite = useInviteToast();
  const [f, set] = useFilters();
  const [draft, setDraft] = useState<Client | null>(null);
  const [assign, setAssign] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const staff = demo.staff;
  if (!staff) return null;
  const { db } = demo;
  const tab = f.tab ?? "overview";
  const manageUsers = can(staff, "manage-users");
  const c = draft ?? client;
  const patch = (p: Partial<Client>, action: string, details: Record<string, unknown> = {}) => {
    demo.setDb((d) => ({
      ...d,
      clients: d.clients.map((x) => (x.id === client.id ? { ...x, ...p } : x)),
    }));
    demo.log("admin", action, client.name, details);
  };
  const assignments = db.assignments.filter((a) => a.client === client.id);
  const setAssignment = (email: string, p: Partial<(typeof assignments)[number]>) => {
    demo.setDb((d) => ({
      ...d,
      assignments: d.assignments.map((a) =>
        a.client !== client.id
          ? a
          : a.staff === email
            ? { ...a, ...p }
            : p.primary
              ? { ...a, primary: false }
              : a,
      ),
    }));
    demo.log("admin", "assignment.update", client.name, { staff: email, ...p });
  };
  const users = db.users.filter((u) => u.client === client.id);
  const setUser = (id: string, p: Partial<PortalUser>, action: string) => {
    demo.setDb((d) => ({ ...d, users: d.users.map((u) => (u.id === id ? { ...u, ...p } : u)) }));
    demo.log("admin", action, users.find((u) => u.id === id)?.email ?? id);
  };
  const locations = db.locations.filter((l) => l.client === client.id);
  const text = (
    label: string,
    key: "region" | "branch" | "contractStart" | "notes",
    type = "text",
  ) => (
    <label>
      {label}
      <input
        type={type}
        disabled={!draft}
        value={c[key]}
        onChange={(e) => draft && setDraft({ ...draft, [key]: e.target.value })}
      />
    </label>
  );
  const contact = (label: string, key: "primary" | "secondary") => (
    <fieldset className="form-row">
      <legend>{label} contact</legend>
      {(["name", "email", "phone"] as const).map((k) => (
        <label key={k}>
          {k[0]?.toUpperCase() + k.slice(1)}
          <input
            disabled={!draft}
            value={c[key][k]}
            placeholder={draft ? "" : "Not provided"}
            onChange={(e) =>
              draft && setDraft({ ...draft, [key]: { ...draft[key], [k]: e.target.value } })
            }
          />
        </label>
      ))}
    </fieldset>
  );
  return (
    <>
      <button
        className="text-link back-link"
        onClick={() => set({ client: undefined, tab: undefined })}
      >
        <ArrowLeft size={14} /> All clients
      </button>
      <AdminHeading
        title={client.name}
        purpose={`Avionté #${client.avionteId} · ${client.branch} branch · ${client.lifecycle}`}
        about={about}
      >
        <Badge tone={client.active ? "green" : "neutral"}>
          {client.active ? "Active" : "Inactive"}
        </Badge>
        {onPreview && (
          <Button onClick={onPreview}>
            <Eye size={15} />
            Preview Portal as {client.name}
          </Button>
        )}
      </AdminHeading>
      <Tabs
        label="Client detail"
        value={tab}
        onChange={(t) => set({ tab: t === "overview" ? undefined : t })}
        tabs={[
          ["overview", "Overview"],
          ["staff", "Staff & Access"],
          ...(can(staff, "users") ? [["users", "Portal Users"] as [string, string]] : []),
          ["locations", "Locations"],
          ["timeline", "Client 360"],
        ]}
      />
      {tab === "overview" && (
        <>
          <Kpis
            items={[
              { label: "Headcount", value: client.headcount ?? "Unavailable" },
              { label: "Starts (30d)", value: client.starts30 ?? "Unavailable" },
              { label: "Terms (30d)", value: client.terms30 ?? "Unavailable" },
              { label: "Open Orders", value: client.openOrders ?? "Unavailable" },
            ]}
          />
          <Section
            title="Account Details"
            action={
              manage ? (
                draft ? (
                  <div className="table-actions">
                    <Button onClick={() => setDraft(null)}>Cancel</Button>
                    <Button
                      primary
                      onClick={() => {
                        patch(draft, "client.edit");
                        setDraft(null);
                        toast.success("Client details saved");
                      }}
                    >
                      Save
                    </Button>
                  </div>
                ) : (
                  <Button onClick={() => setDraft(client)}>Edit</Button>
                )
              ) : (
                <Badge>Read only</Badge>
              )
            }
          >
            <div className="form-grid panel-form">
              <div className="form-row">
                <label>
                  Avionté ID
                  <input disabled value={c.avionteId} />
                </label>
                {text("Region", "region")}
                {text("Branch", "branch")}
              </div>
              <div className="form-row">
                <label>
                  Industry
                  <select
                    disabled={!draft}
                    value={c.industry}
                    onChange={(e) => draft && setDraft({ ...draft, industry: e.target.value })}
                  >
                    {industries.map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </label>
                {text("Contract Start", "contractStart", "date")}
                <label>
                  Billing Frequency
                  <select
                    disabled={!draft}
                    value={c.billing}
                    onChange={(e) => draft && setDraft({ ...draft, billing: e.target.value })}
                  >
                    {["Weekly", "Biweekly", "Monthly"].map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </label>
              </div>
              {contact("Primary", "primary")}
              {contact("Secondary", "secondary")}
              <label>
                Account Notes
                <textarea
                  disabled={!draft}
                  value={c.notes}
                  placeholder={draft ? "" : "No notes"}
                  onChange={(e) => draft && setDraft({ ...draft, notes: e.target.value })}
                />
              </label>
            </div>
          </Section>
        </>
      )}
      {tab === "staff" && (
        <>
          <Section
            title="Assigned staff"
            action={
              manage ? (
                <Button primary onClick={() => setAssign(true)}>
                  <Plus size={15} />
                  Assign Staff
                </Button>
              ) : (
                <Badge>Read only</Badge>
              )
            }
          >
            <DataTable
              label="Assigned staff"
              empty="No staff assigned to this client."
              head={["Name", "Email", "Role", "Receive notifications", "Allow portal preview", ""]}
              rows={assignments.map((a) => {
                const person = db.staff.find((s) => s.email === a.staff);
                const viewer = a.role === "ticket_viewer";
                return {
                  key: a.staff,
                  cells: [
                    <span>
                      <strong>{person?.name ?? a.staff}</strong>{" "}
                      {a.primary && <Badge tone="green">Primary</Badge>}{" "}
                      {person && !person.active && <Badge tone="rose">Inactive</Badge>}
                    </span>,
                    a.staff,
                    <Badge>{roleLabel(a.role)}</Badge>,
                    <Switch
                      label={a.notify ? "On" : "Off"}
                      checked={a.notify}
                      disabled={!manage || viewer}
                      onChange={(v) => setAssignment(a.staff, { notify: v })}
                    />,
                    <Switch
                      label={a.preview ? "Allowed" : "Not allowed"}
                      checked={a.preview}
                      disabled={!manage || viewer}
                      onChange={(v) => setAssignment(a.staff, { preview: v })}
                    />,
                    manage && (
                      <div className="table-actions">
                        {!a.primary && !viewer && (
                          <Button onClick={() => setAssignment(a.staff, { primary: true })}>
                            Make primary
                          </Button>
                        )}
                        <Button
                          onClick={() =>
                            setAsk({
                              title: "Remove staff assignment",
                              body: `${person?.name ?? a.staff} will lose access to ${client.name}.`,
                              action: "Remove",
                              run: () => {
                                demo.setDb((d) => ({
                                  ...d,
                                  assignments: d.assignments.filter(
                                    (x) => !(x.client === client.id && x.staff === a.staff),
                                  ),
                                }));
                                demo.log("admin", "assignment.remove", client.name, {
                                  staff: a.staff,
                                });
                                toast.success("Assignment removed");
                              },
                            })
                          }
                        >
                          Remove
                        </Button>
                      </div>
                    ),
                  ],
                };
              })}
            />
          </Section>
          <Section
            title="Page Access"
            subtitle="The client sidebar updates the next time a portal page loads."
          >
            <div className="panel-form">
              <PageGrid
                disabled={!manage}
                features={client.features}
                onChange={(features) => {
                  patch({ features: [...new Set([...features, ...lockedPages])] }, "client.pages", {
                    pages: features.length,
                  });
                  toast.success("Page access updated");
                }}
              />
            </div>
          </Section>
          <Section title="Feature Flags">
            <div className="panel-form switch-list">
              {(
                [
                  ["multiLocation", "Multi-Location"],
                  ["timerack", "TimeRack ID"],
                  ["whippy", "Whippy SMS"],
                ] as const
              ).map(([key, label]) => (
                <Switch
                  key={key}
                  label={label}
                  checked={client.flags[key]}
                  disabled={!manage}
                  onChange={(v) => {
                    patch({ flags: { ...client.flags, [key]: v } }, "client.flag", {
                      flag: key,
                      on: v,
                    });
                    toast.success(`${label} ${v ? "enabled" : "disabled"}`);
                  }}
                />
              ))}
            </div>
          </Section>
        </>
      )}
      {tab === "users" && can(staff, "users") && staff.platformRole && (
        <PlatformUsers company={client.name} />
      )}
      {tab === "users" && !staff.platformRole && (
        <Section title="Portal Users" action={<Badge>{users.length} users</Badge>}>
          <DataTable
            label="Portal users"
            empty="No portal users yet."
            head={["Name", "Email", "Role", "Status", ""]}
            rows={users.map((u) => ({
              key: u.id,
              cells: [
                <strong>
                  {u.first} {u.last}
                </strong>,
                u.email,
                <Badge>{u.role === "admin" ? "Client Admin" : "Client Viewer"}</Badge>,
                <Badge
                  tone={
                    u.status === "Active" ? "green" : u.status === "Pending" ? "amber" : "neutral"
                  }
                >
                  {u.status}
                </Badge>,
                manageUsers && (
                  <div className="table-actions">
                    {u.status !== "Pending" && (
                      <Button
                        onClick={() => {
                          setUser(
                            u.id,
                            { status: u.status === "Active" ? "Inactive" : "Active", sessions: 0 },
                            "user.toggle",
                          );
                          toast.success(
                            `${u.email} ${u.status === "Active" ? "deactivated" : "activated"}`,
                          );
                        }}
                      >
                        {u.status === "Active" ? "Deactivate" : "Activate"}
                      </Button>
                    )}
                    {u.status === "Active" && (
                      <Button
                        onClick={() => {
                          setUser(u.id, { sessions: 0 }, "user.reset_password");
                          toast.success("Email sent (simulated)", {
                            description: `Password reset link sent to ${u.email}. Their sessions were ended.`,
                          });
                        }}
                      >
                        Reset PW
                      </Button>
                    )}
                    {u.status === "Pending" && (
                      <Button
                        onClick={() => {
                          const token = u.token ?? `inv-${u.id}`;
                          setUser(
                            u.id,
                            { token, tokenExpires: addHours(NOW, INVITE_HOURS) },
                            "user.resend_invite",
                          );
                          void invite(u.email, token);
                        }}
                      >
                        Resend Invite
                      </Button>
                    )}
                  </div>
                ),
              ],
            }))}
          />
        </Section>
      )}
      {tab === "locations" && (
        <>
          <Section
            title="Sites"
            subtitle="Each site maps to a worksite in the staffing system and routes orders to one owner."
          >
            <DataTable
              label="Sites"
              empty="No sites set up for this client."
              head={[
                "Site",
                "Site code",
                "Servicing office",
                "Source mapping",
                "Order owner",
                "Verified inbox",
                "Hold",
                "Status",
              ]}
              rows={locations.map((l) => {
                const update = (p: Partial<typeof l>, action: string) => {
                  demo.setDb((d) => ({
                    ...d,
                    locations: d.locations.map((x) => (x.id === l.id ? { ...x, ...p } : x)),
                  }));
                  demo.log("admin", action, `${client.name} · ${l.name}`, p);
                };
                return {
                  key: l.id,
                  cells: [
                    <span>
                      <strong>{l.name}</strong>
                      <small>{l.city}</small>
                    </span>,
                    l.code,
                    l.office,
                    l.source,
                    manage ? (
                      <select
                        aria-label={`Order owner for ${l.name}`}
                        value={l.owner}
                        onChange={(e) => update({ owner: e.target.value }, "location.routing")}
                      >
                        <option value="">No owner</option>
                        {assignments
                          .filter((a) => a.role !== "ticket_viewer")
                          .map((a) => {
                            const name = db.staff.find((s) => s.email === a.staff)?.name ?? a.staff;
                            return <option key={a.staff}>{name}</option>;
                          })}
                      </select>
                    ) : (
                      l.owner || "No owner"
                    ),
                    l.inbox ? (
                      <span>
                        {l.inbox} <Badge tone="green">Verified</Badge>
                      </span>
                    ) : (
                      <Badge tone="amber">No inbox</Badge>
                    ),
                    <Switch
                      label={l.hold ? "On hold" : "Routing"}
                      checked={l.hold}
                      disabled={!manage}
                      onChange={(v) => update({ hold: v }, "location.hold")}
                    />,
                    manage ? (
                      <Switch
                        label={l.active ? "Active" : "Inactive"}
                        checked={l.active}
                        onChange={() =>
                          setAsk({
                            title: l.active ? "Deactivate site" : "Activate site",
                            body: `Activation changes for ${l.name} are reviewed. Give a reason.`,
                            action: l.active ? "Deactivate" : "Activate",
                            reason: true,
                            run: (reason) => {
                              update({ active: !l.active }, "location.activation");
                              toast.success(
                                `${l.name} ${l.active ? "deactivated" : "activated"}: ${reason}`,
                              );
                            },
                          })
                        }
                      />
                    ) : (
                      <Badge tone={l.active ? "green" : "neutral"}>
                        {l.active ? "Active" : "Inactive"}
                      </Badge>
                    ),
                  ],
                };
              })}
            />
          </Section>
          {staff.platformRole ? (
            can(staff, "users") && <PlatformUsers company={client.name} />
          ) : (
            <Section title="User location scope" subtitle="Which sites each portal user can see.">
              <DataTable
                label="User location scope"
                empty="No portal users yet."
                head={["User", "Role", "Scope"]}
                rows={users.map((u) => ({
                  key: u.id,
                  cells: [
                    <strong>
                      {u.first} {u.last}
                    </strong>,
                    u.role === "admin" ? "Client Admin" : "Client Viewer",
                    manageUsers ? (
                      <select
                        aria-label={`Location scope for ${u.first} ${u.last}`}
                        value={u.scope}
                        onChange={(e) => {
                          setUser(
                            u.id,
                            { scope: e.target.value as PortalUser["scope"] },
                            "user.location_scope",
                          );
                          toast.success("Location scope updated");
                        }}
                      >
                        <option value="all">All locations</option>
                        <option value="selected">Selected locations</option>
                        <option value="one">One location</option>
                        <option value="none">No locations</option>
                      </select>
                    ) : (
                      {
                        all: "All locations",
                        selected: "Selected locations",
                        one: "One location",
                        none: "No locations",
                      }[u.scope]
                    ),
                  ],
                }))}
              />
            </Section>
          )}
        </>
      )}
      {tab === "timeline" && <ClientTimeline client={client} />}
      <AssignStaff client={client} open={assign} onClose={() => setAssign(false)} />
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function AssignStaff({
  client,
  open,
  onClose,
}: {
  client: Client;
  open: boolean;
  onClose: () => void;
}) {
  const demo = useDemo();
  const { db } = demo;
  const free = db.staff.filter(
    (s) => s.active && !db.assignments.some((a) => a.client === client.id && a.staff === s.email),
  );
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<Role>("account_manager");
  const [flags, setFlags] = useState({ primary: false, notify: true, preview: true });
  const picked = email || free[0]?.email || "";
  const viewer = role === "ticket_viewer";
  return (
    <Modal title="Assign Staff" open={open} onClose={onClose}>
      {free.length === 0 ? (
        <p>Every active staff member is already assigned to this client.</p>
      ) : (
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const primary = flags.primary && !viewer;
            demo.setDb((d) => ({
              ...d,
              assignments: [
                ...d.assignments.map((a) =>
                  a.client === client.id && primary ? { ...a, primary: false } : a,
                ),
                {
                  staff: picked,
                  client: client.id,
                  role,
                  primary,
                  notify: flags.notify && !viewer,
                  preview: flags.preview && !viewer,
                },
              ],
            }));
            demo.log("admin", "assignment.create", client.name, { staff: picked, role });
            toast.success("Staff assigned");
            setEmail("");
            onClose();
          }}
        >
          <label>
            Staff member
            <select value={picked} onChange={(e) => setEmail(e.target.value)}>
              {free.map((s) => (
                <option key={s.email} value={s.email}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Role for this client
            <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
              {(["account_manager", "executive", "support", "ticket_viewer"] as const).map((r) => (
                <option key={r} value={r}>
                  {roleLabel(r)}
                </option>
              ))}
            </select>
          </label>
          {viewer && <p>Ticket viewers are never primary and receive no notifications.</p>}
          <Switch
            label="Primary"
            checked={flags.primary && !viewer}
            disabled={viewer}
            onChange={(v) => setFlags({ ...flags, primary: v })}
          />
          <Switch
            label="Receive notifications"
            checked={flags.notify && !viewer}
            disabled={viewer}
            onChange={(v) => setFlags({ ...flags, notify: v })}
          />
          <Switch
            label="Allow portal preview"
            checked={flags.preview && !viewer}
            disabled={viewer}
            onChange={(v) => setFlags({ ...flags, preview: v })}
          />
          <div className="form-actions">
            <Button onClick={onClose}>Cancel</Button>
            <Button primary type="submit">
              Assign
            </Button>
          </div>
        </form>
      )}
    </Modal>
  );
}
