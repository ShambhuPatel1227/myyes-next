"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Download, Eye, Plus, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import {
  addClientSite,
  companySearchOptions,
  deployStaffClient,
  exportStaffClients,
  saveClientPages,
  saveClientSite,
  saveStaffClient,
  selectPreviewClient,
  setClientSiteActive,
  setStaffClientActive,
  getStaffClient,
  staffClientDirectoryOptions,
  staffClientOptions,
  staffClientsKey,
  staffScopeOptions,
} from "@/api/staff-clients";
import {
  BILLING,
  INDUSTRIES,
  LOCKED_PAGES,
  PAGE_PRESETS,
  CLIENT_PAGES,
  previewPages,
  presetPages,
  type CompanyHit,
  type StaffClientDetail,
} from "@/domain/staff-clients";
import { can, mayPreviewClient, previewUser } from "@/domain/myyes";
import { Link, useNavigate } from "@/lib/navigation";
import { PlatformUsers } from "./platform-users";
import { useDemo } from "./context";
import { Badge, Button, Modal, Section } from "./primitives";
import {
  AdminHeading,
  Confirm,
  DataTable,
  Kpis,
  Switch,
  Tabs,
  download,
  useFilters,
} from "./admin-ui";
import { SearchInput, DateInput } from "./controls";

type Ask = Parameters<typeof Confirm>[0]["ask"];
const about =
  "Each client is one deployed portal, linked to its company record by Avionté ID. Deploying, editing and page access need the Manage clients permission. A preview opens the client portal as that client with a banner; read-only previews block every write.";

export function AdminClients() {
  const demo = useDemo();
  const [f, set] = useFilters();
  const staff = demo.staff;
  if (!staff) return null;
  const id = Number(f.client);
  if (Number.isInteger(id) && id > 0) return <ClientDetail id={id} />;
  return <ClientDirectory />;
}

function ClientDirectory() {
  const demo = useDemo();
  const staff = demo.staff!;
  const [f, set] = useFilters();
  const [deploy, setDeploy] = useState(false);
  const [preview, setPreview] = useState<StaffClientDetail | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const cache = useQueryClient();
  const search = f.q ?? "";
  const list = useQuery(staffClientDirectoryOptions(staff.email, search));
  const manage = can(staff, "manage-clients");
  const mayDeploy = can(staff, "create-client");
  const mayExport = can(staff, "clients-export");
  const rows = list.data?.items ?? [];
  const refresh = () => cache.invalidateQueries({ queryKey: staffClientsKey(staff.email) });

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
          <SearchInput
            label="Search clients"
            placeholder="Search by name or Avionté ID"
            value={search}
            onChange={(value) => set({ q: value })}
          />
          {mayExport && (
            <Button
              onClick={() => {
                void exportStaffClients(search).then((file) => {
                  download("myyes-clients.csv", file);
                  toast.success("Clients exported");
                });
              }}
            >
              <Download size={15} />
              Export
            </Button>
          )}
        </div>
        {list.isError && <p className="form-error">The client list could not be loaded.</p>}
        <DataTable
          label="Clients"
          empty={list.isPending ? "Loading clients…" : "No clients match your search."}
          head={["Client Name", "Avionté ID", "Branch", "Users", "Sites", "Status", "Actions"]}
          rows={rows.map((c) => ({
            key: String(c.id),
            cells: [
              <button
                type="button"
                className="table-text-button"
                key="n"
                onClick={() => set({ client: String(c.id), q: undefined })}
              >
                {c.name}
              </button>,
              c.avionteCompanyId ?? "—",
              c.branchName,
              c.userCount,
              c.siteCount,
              manage ? (
                <Switch
                  key="s"
                  label={c.isActive ? "Active" : "Inactive"}
                  checked={c.isActive}
                  onChange={() =>
                    setAsk({
                      title: c.isActive ? "Deactivate client" : "Activate client",
                      body: c.isActive
                        ? `${c.name} portal users will not be able to sign in.`
                        : `${c.name} portal users will be able to sign in again.`,
                      action: c.isActive ? "Deactivate" : "Activate",
                      danger: c.isActive,
                      run: () => {
                        void setStaffClientActive(c.id, !c.isActive).then(() => {
                          void refresh();
                          toast.success(`${c.name} ${c.isActive ? "deactivated" : "activated"}`);
                        });
                      },
                    })
                  }
                />
              ) : (
                <Badge tone={c.isActive ? "green" : "neutral"}>
                  {c.isActive ? "Active" : "Inactive"}
                </Badge>
              ),
              <div className="table-actions" key="a">
                <Button onClick={() => set({ client: String(c.id), q: undefined })}>Detail</Button>
                {mayPreviewClient(staff, c.name) && c.isActive && (
                  <Button
                    onClick={() => {
                      void getStaffClient(c.id).then((detail) => setPreview(detail));
                    }}
                  >
                    <Eye size={14} />
                    Preview
                  </Button>
                )}
              </div>,
            ],
          }))}
        />
      </Section>
      <DeployWizard open={deploy} onClose={() => setDeploy(false)} onDone={refresh} />
      <PreviewLauncher client={preview} onClose={() => setPreview(null)} />
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

function PreviewLauncher({
  client,
  onClose,
}: {
  client: StaffClientDetail | null;
  onClose: () => void;
}) {
  const demo = useDemo();
  const navigate = useNavigate();
  const [reason, setReason] = useState("");
  const staff = demo.staff;
  if (!client || !staff)
    return (
      <Modal title="Preview" open={false} onClose={onClose}>
        {null}
      </Modal>
    );
  return (
    <Modal title={`View as client · ${client.name}`} open onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          void selectPreviewClient(client.id).then(() => {
            demo.setCompany(client.name);
            demo.setClient(previewUser(staff, previewPages(client.pages)));
            demo.setPreview(true);
            demo.setOperational(false);
            onClose();
            navigate({ to: "/portal/dashboard" });
          });
        }}
      >
        <p>A preview opens this client’s portal read-only. Give a reason for the audit log.</p>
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

function DeployWizard({
  open,
  onClose,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const demo = useDemo();
  const staff = demo.staff!;
  const [q, setQ] = useState("");
  const [company, setCompany] = useState<CompanyHit | null>(null);
  const [error, setError] = useState("");
  const scope = useQuery({ ...staffScopeOptions(staff.email), enabled: open });
  const hits = useQuery({ ...companySearchOptions(staff.email, q), enabled: open && !company });
  const [form, setForm] = useState({
    name: "",
    region: "",
    branchId: 0,
    pages: [] as string[],
    site: "Main",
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
  const branches = scope.data?.branches ?? [];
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
              placeholder="e.g. Warehouse or 1003"
            />
          </label>
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          <div className="search-results">
            {(hits.data ?? []).map((c) => (
              <button
                key={c.companyKey}
                type="button"
                className="result-row"
                onClick={() => {
                  if (c.deployedAs)
                    return setError(
                      `Avionté ID ${c.companyKey} is already deployed as ${c.deployedAs}.`,
                    );
                  const branch = branches.find((b) => b.name === c.branch) ??
                    branches[0] ?? { id: 0, name: "" };
                  setCompany(c);
                  setForm({
                    ...form,
                    name: c.name,
                    branchId: branch.id,
                    region: c.branch,
                    pages: presetPages(
                      "Enable All",
                      CLIENT_PAGES.map((page) => page.code),
                    ),
                  });
                }}
              >
                <strong>{c.name}</strong>
                <small>
                  Avionté #{c.companyKey} · {c.branch || "No branch"} · {c.activeHeadcount} working
                  {c.deployedAs ? ` · already ${c.deployedAs}` : ""}
                </small>
              </button>
            ))}
            {q.trim().length >= 2 && hits.isSuccess && hits.data.length === 0 && (
              <p className="panel-note">No company matches “{q}”.</p>
            )}
          </div>
        </div>
      ) : (
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            void deployStaffClient({
              name: form.name,
              avionteCompanyId: company.companyKey,
              branchId: form.branchId,
              region: form.region,
              pages: form.pages,
              firstSite: { name: form.site },
              ...(form.email
                ? {
                    firstAdmin: {
                      email: form.email,
                      firstName: form.first,
                      lastName: form.last,
                    },
                  }
                : {}),
            })
              .then((created) => {
                toast.success(
                  created.invite === "failed"
                    ? `${created.name} deployed, but the first admin invite failed`
                    : `${created.name} deployed`,
                );
                onDone();
                close();
              })
              .catch((err: Error) => setError(err.message));
          }}
        >
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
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
                required
                value={form.branchId || ""}
                onChange={(e) => setForm({ ...form, branchId: Number(e.target.value) })}
              >
                <option value="">Choose a branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Region
              <input
                value={form.region}
                onChange={(e) => setForm({ ...form, region: e.target.value })}
              />
            </label>
          </div>
          <label>
            First site
            <input
              required
              value={form.site}
              onChange={(e) => setForm({ ...form, site: e.target.value })}
            />
          </label>
          <PageGrid
            pages={CLIENT_PAGES}
            features={form.pages}
            onChange={(pages) => setForm({ ...form, pages })}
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
            <Button type="button" onClick={() => setCompany(null)}>
              Back
            </Button>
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
  pages,
  features,
  onChange,
  disabled = false,
}: {
  pages: { code: string; name: string }[];
  features: string[];
  onChange: (f: string[]) => void;
  disabled?: boolean;
}) {
  const all = pages.length ? pages.map((p) => p.code) : features;
  const labels = pages.length
    ? pages
    : features.map((code) => ({ code, name: code.replaceAll("_", " ") }));
  return (
    <fieldset className="check-grid" disabled={disabled}>
      <legend>Page access</legend>
      <div className="preset-row">
        {Object.keys(PAGE_PRESETS).map((name) => (
          <Button
            key={name}
            type="button"
            disabled={disabled}
            onClick={() => onChange(presetPages(name, all))}
          >
            {name}
          </Button>
        ))}
      </div>
      {labels.map((page) => (
        <label key={page.code}>
          <input
            type="checkbox"
            checked={features.includes(page.code) || LOCKED_PAGES.includes(page.code)}
            disabled={LOCKED_PAGES.includes(page.code)}
            onChange={(e) =>
              onChange(
                e.target.checked
                  ? [...features, page.code]
                  : features.filter((code) => code !== page.code),
              )
            }
          />
          {page.name}
          {LOCKED_PAGES.includes(page.code) && <small> (always on)</small>}
        </label>
      ))}
    </fieldset>
  );
}

function ClientDetail({ id }: { id: number }) {
  const demo = useDemo();
  const staff = demo.staff!;
  const [f, set] = useFilters();
  const cache = useQueryClient();
  const detail = useQuery(staffClientOptions(staff.email, id));
  const scope = useQuery(staffScopeOptions(staff.email));
  const [draft, setDraft] = useState<StaffClientDetail | null>(null);
  const [preview, setPreview] = useState(false);
  const [ask, setAsk] = useState<Ask>(null);
  const [siteForm, setSiteForm] = useState({
    name: "",
    address: "",
    contactName: "",
    contactPhone: "",
  });
  const [siteError, setSiteError] = useState("");
  const manage = can(staff, "manage-clients");
  const tab = f.tab ?? "overview";
  const client = detail.data;
  const refresh = (next?: StaffClientDetail) => {
    if (next) cache.setQueryData(staffClientOptions(staff.email, id).queryKey, next);
    void cache.invalidateQueries({ queryKey: staffClientsKey(staff.email) });
  };
  if (detail.isPending) return <p>Loading client…</p>;
  if (!client) return <p className="form-error">This client could not be loaded.</p>;
  const c = draft ?? client;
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
        purpose={`Avionté #${client.avionteCompanyId ?? "—"} · ${client.branchName} branch`}
        about={about}
      >
        <Badge tone={client.isActive ? "green" : "neutral"}>
          {client.isActive ? "Active" : "Inactive"}
        </Badge>
        {mayPreviewClient(staff, client.name) && client.isActive && (
          <Button onClick={() => setPreview(true)}>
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
          ["pages", "Page access"],
          ["staff", "Staff"],
          ...(can(staff, "users") ? [["users", "Portal Users"] as [string, string]] : []),
          ["locations", "Locations"],
        ]}
      />
      {tab === "overview" && (
        <>
          <Kpis
            items={[
              { label: "Headcount", value: client.stats.headcount },
              { label: "Open Orders", value: client.stats.openOrders },
              { label: "Users", value: client.userCount },
              { label: "Sites", value: client.siteCount },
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
                        void saveStaffClient(client.id, {
                          name: draft.name,
                          branchId: draft.branchId,
                          region: draft.region,
                          industry: draft.industry,
                          billing: draft.billing,
                          contractStart: draft.contractStart,
                          primaryContactName: draft.primaryContactName,
                          primaryContactEmail: draft.primaryContactEmail,
                          primaryContactPhone: draft.primaryContactPhone,
                          secondaryContactName: draft.secondaryContactName,
                          secondaryContactEmail: draft.secondaryContactEmail,
                          secondaryContactPhone: draft.secondaryContactPhone,
                          notes: draft.notes,
                        }).then((saved) => {
                          setDraft(null);
                          refresh(saved);
                          toast.success("Client details saved");
                        });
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
                  Client name
                  <input
                    disabled={!draft}
                    value={c.name}
                    onChange={(e) => draft && setDraft({ ...draft, name: e.target.value })}
                  />
                </label>
                <label>
                  Avionté ID
                  <input disabled value={c.avionteCompanyId ?? ""} />
                </label>
                <label>
                  Branch
                  <select
                    disabled={!draft}
                    value={c.branchId}
                    onChange={(e) =>
                      draft && setDraft({ ...draft, branchId: Number(e.target.value) })
                    }
                  >
                    {(scope.data?.branches ?? [{ id: c.branchId, name: c.branchName }]).map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Region
                  <input
                    disabled={!draft}
                    value={c.region}
                    onChange={(e) => draft && setDraft({ ...draft, region: e.target.value })}
                  />
                </label>
              </div>
              <div className="form-row">
                <label>
                  Industry
                  <select
                    disabled={!draft}
                    value={c.industry}
                    onChange={(e) => draft && setDraft({ ...draft, industry: e.target.value })}
                  >
                    <option value="">Not set</option>
                    {INDUSTRIES.map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Contract start
                  <DateInput
                    disabled={!draft}
                    value={c.contractStart ?? ""}
                    onChange={(day) => draft && setDraft({ ...draft, contractStart: day || null })}
                  />
                </label>
                <label>
                  Billing frequency
                  <select
                    disabled={!draft}
                    value={c.billing}
                    onChange={(e) => draft && setDraft({ ...draft, billing: e.target.value })}
                  >
                    <option value="">Not set</option>
                    {BILLING.map((i) => (
                      <option key={i}>{i}</option>
                    ))}
                  </select>
                </label>
              </div>
              {(
                [
                  ["Primary", "primaryContactName", "primaryContactEmail", "primaryContactPhone"],
                  [
                    "Secondary",
                    "secondaryContactName",
                    "secondaryContactEmail",
                    "secondaryContactPhone",
                  ],
                ] as const
              ).map(([label, name, email, phone]) => (
                <fieldset className="form-row" key={label}>
                  <legend>{label} contact</legend>
                  <label>
                    Name
                    <input
                      disabled={!draft}
                      value={c[name]}
                      onChange={(e) => draft && setDraft({ ...draft, [name]: e.target.value })}
                    />
                  </label>
                  <label>
                    Email
                    <input
                      disabled={!draft}
                      value={c[email]}
                      onChange={(e) => draft && setDraft({ ...draft, [email]: e.target.value })}
                    />
                  </label>
                  <label>
                    Phone
                    <input
                      disabled={!draft}
                      value={c[phone]}
                      onChange={(e) => draft && setDraft({ ...draft, [phone]: e.target.value })}
                    />
                  </label>
                </fieldset>
              ))}
              <label>
                Account notes
                <textarea
                  disabled={!draft}
                  value={c.notes}
                  onChange={(e) => draft && setDraft({ ...draft, notes: e.target.value })}
                />
              </label>
            </div>
          </Section>
        </>
      )}
      {tab === "pages" && (
        <Section
          title="Page Access"
          subtitle="The client sidebar updates the next time a portal page loads."
        >
          <div className="panel-form">
            <PageGrid
              pages={client.pages}
              features={client.pages.filter((p) => p.isEnabled).map((p) => p.code)}
              disabled={!manage}
              onChange={(features) => {
                void saveClientPages(
                  client.id,
                  client.pages.map((page) => ({
                    code: page.code,
                    isEnabled: features.includes(page.code) || LOCKED_PAGES.includes(page.code),
                  })),
                ).then(() => {
                  refresh();
                  toast.success("Page access updated");
                });
              }}
            />
          </div>
        </Section>
      )}
      {tab === "staff" && (
        <Section
          title="Assigned staff"
          subtitle="Staff assignments are kept on the Assignments page."
          action={
            can(staff, "assignments") && (
              <Link
                className="action"
                to="/admin/assignments"
                search={{ client: String(client.id) }}
              >
                Open assignments
              </Link>
            )
          }
        >
          <DataTable
            label="Assigned staff"
            empty="No staff assigned to this client."
            head={["Name", "Email", "Role", "Contact", "Notifications", "Portal preview"]}
            rows={client.staff.map((person) => ({
              key: String(person.id),
              cells: [
                `${person.firstName} ${person.lastName}`.trim(),
                person.email,
                person.roleName,
                person.isPrimary ? "Primary" : "Secondary",
                person.receivesNotifications ? "On" : "Off",
                person.canPreview ? "Allowed" : "Not allowed",
              ],
            }))}
          />
        </Section>
      )}
      {tab === "users" && can(staff, "users") && (
        <PlatformUsers company={client.name} companyId={client.id} />
      )}
      {tab === "locations" && (
        <Section
          title="Sites"
          subtitle="Each site is a location this client can use for orders, headcount and user access."
        >
          {manage && (
            <form
              className="form-grid panel-form sites-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (!siteForm.name.trim()) {
                  setSiteError("Enter a site name.");
                  return;
                }
                setSiteError("");
                void addClientSite(client.id, {
                  name: siteForm.name.trim(),
                  address: siteForm.address.trim(),
                  contactName: siteForm.contactName.trim(),
                  contactPhone: siteForm.contactPhone.trim(),
                })
                  .then((saved) => {
                    setSiteForm({ name: "", address: "", contactName: "", contactPhone: "" });
                    refresh(saved);
                    toast.success("Site added");
                  })
                  .catch((err: Error) => setSiteError(err.message));
              }}
            >
              {siteError && (
                <p className="form-error" role="alert">
                  {siteError}
                </p>
              )}
              <div className="two-columns">
                <label>
                  Site name
                  <input
                    required
                    value={siteForm.name}
                    onChange={(e) => setSiteForm({ ...siteForm, name: e.target.value })}
                  />
                </label>
                <label>
                  Address
                  <input
                    value={siteForm.address}
                    onChange={(e) => setSiteForm({ ...siteForm, address: e.target.value })}
                  />
                </label>
              </div>
              <div className="two-columns">
                <label>
                  Contact name
                  <input
                    value={siteForm.contactName}
                    onChange={(e) => setSiteForm({ ...siteForm, contactName: e.target.value })}
                  />
                </label>
                <label>
                  Contact phone
                  <input
                    value={siteForm.contactPhone}
                    onChange={(e) => setSiteForm({ ...siteForm, contactPhone: e.target.value })}
                  />
                </label>
              </div>
              <div className="form-actions">
                <Button primary type="submit">
                  <Plus size={15} />
                  Add site
                </Button>
              </div>
            </form>
          )}
          <div className="sites-table">
            <DataTable
              label="Sites"
              empty="No sites set up for this client."
              head={["Site", "Address", "Contact", "Status"]}
              rows={client.sites.map((site) => ({
                key: String(site.id),
                cells: [
                  manage ? (
                    <input
                      aria-label={`Name of ${site.name}`}
                      defaultValue={site.name}
                      onBlur={(e) => {
                        const name = e.target.value.trim();
                        if (name && name !== site.name)
                          void saveClientSite(client.id, site.id, { name }).then(refresh);
                      }}
                    />
                  ) : (
                    site.name
                  ),
                  manage ? (
                    <input
                      aria-label={`Address of ${site.name}`}
                      defaultValue={site.address}
                      onBlur={(e) => {
                        if (e.target.value !== site.address)
                          void saveClientSite(client.id, site.id, { address: e.target.value }).then(
                            refresh,
                          );
                      }}
                    />
                  ) : (
                    site.address || "—"
                  ),
                  manage ? (
                    <div className="sites-contact">
                      <input
                        aria-label={`Contact of ${site.name}`}
                        defaultValue={site.contactName}
                        onBlur={(e) => {
                          if (e.target.value !== site.contactName)
                            void saveClientSite(client.id, site.id, {
                              contactName: e.target.value,
                            }).then(refresh);
                        }}
                      />
                      <input
                        aria-label={`Phone of ${site.name}`}
                        defaultValue={site.contactPhone}
                        onBlur={(e) => {
                          if (e.target.value !== site.contactPhone)
                            void saveClientSite(client.id, site.id, {
                              contactPhone: e.target.value,
                            }).then(refresh);
                        }}
                      />
                    </div>
                  ) : (
                    [site.contactName, site.contactPhone].filter(Boolean).join(" · ") || "—"
                  ),
                  manage ? (
                    <Switch
                      label={site.isActive ? "Active" : "Inactive"}
                      checked={site.isActive}
                      onChange={() =>
                        setAsk({
                          title: site.isActive ? "Deactivate site" : "Activate site",
                          body: `${site.name} will ${site.isActive ? "no longer" : "again"} be available for this client.`,
                          action: site.isActive ? "Deactivate" : "Activate",
                          run: () => {
                            void setClientSiteActive(client.id, site.id, !site.isActive).then(
                              (saved) => {
                                refresh(saved);
                                toast.success(
                                  `${site.name} ${site.isActive ? "deactivated" : "activated"}`,
                                );
                              },
                            );
                          },
                        })
                      }
                    />
                  ) : (
                    <Badge tone={site.isActive ? "green" : "neutral"}>
                      {site.isActive ? "Active" : "Inactive"}
                    </Badge>
                  ),
                ],
              }))}
            />
          </div>
        </Section>
      )}
      <PreviewLauncher client={preview ? client : null} onClose={() => setPreview(false)} />
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}
