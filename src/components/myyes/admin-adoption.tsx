"use client";

import { useState } from "react";
import { Phone, Target } from "lucide-react";
import { toast } from "sonner";
import { NOW } from "@/api/mock";
import { sampleClients, type OfflineRequest } from "@/api/adoption-mock";
import {
  adoptionRows,
  adoptionTotals,
  offlineProblems,
  type OfflineInput,
  type PortalStatus,
} from "@/domain/adoption";
import { requestTypes } from "@/domain/orders";
import {
  AdminHeading,
  Choose,
  DataTable,
  Drawer,
  Kpis,
  scopeClients,
  useFilters,
  when,
} from "./admin-ui";
import { useDemo } from "./context";
import { Badge, Button, Section } from "./primitives";

const tones: Record<PortalStatus, string> = {
  Active: "green",
  Invited: "amber",
  "Not started": "neutral",
};
const rank: PortalStatus[] = ["Active", "Invited", "Not started"];

/** `/admin/adoption`: which clients work in the portal, and what still comes by phone or email. */
export function AdminAdoption() {
  const demo = useDemo();
  const [f, set] = useFilters();
  const [adding, setAdding] = useState(false);
  const staff = demo.staff;
  if (!staff) return null;
  const everyone = staff.role === "super_admin" || staff.role === "executive";
  const branch = demo.db.staff.find((s) => s.email === staff.email)?.branch;
  const all = adoptionRows({
    clients: everyone ? demo.db.clients : scopeClients(demo.db, staff),
    users: demo.db.users,
    tickets: demo.tickets,
    offline: demo.db.offline,
    sample: everyone ? sampleClients : sampleClients.filter((s) => s.branch === branch),
    now: NOW,
  });
  const totals = adoptionTotals(all);
  const q = (f.q ?? "").trim().toLowerCase();
  const rows = all
    .filter((r) => (!f.status || r.status === f.status) && r.name.toLowerCase().includes(q))
    .sort(
      (a, b) =>
        rank.indexOf(a.status) - rank.indexOf(b.status) ||
        b.portal + b.offline - (a.portal + a.offline),
    );
  const names = all.map((r) => r.name);
  const recent = demo.db.offline
    .filter((o) => names.includes(o.client))
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, 8);
  return (
    <>
      <AdminHeading
        title="Portal adoption"
        purpose="Which clients manage staffing in myYES, and what still comes by phone or email."
        about={`Counts cover this month up to today. A client is Active once someone there has signed in, and Invited while invitations are open. Enterprise clients are not counted. ${everyone ? "" : "You see your own clients and the other clients of your branch. "}Most rows are fictional sample clients.`}
      >
        <Button primary onClick={() => setAdding(true)}>
          <Phone size={15} />
          Log offline request
        </Button>
      </AdminHeading>
      <p className="adoption-goal">
        <Target size={17} aria-hidden="true" />
        Goal: every non-enterprise client manages staffing in myYES.
      </p>
      <Kpis
        items={[
          {
            label: "Clients using the portal",
            value: `${totals.active} of ${totals.clients}`,
            note: "Non-enterprise clients",
          },
          {
            label: "Requests via portal this month",
            value: totals.portal,
            note: `${totals.offline} by phone or email`,
          },
          {
            label: "Portal share",
            value: totals.share === null ? "N/A" : `${totals.share}%`,
            note: "Of all requests this month",
          },
          {
            label: "Active client users this week",
            value: totals.users,
            note: "Signed in during the last 7 days",
          },
        ]}
      />
      <Section
        title="By client"
        subtitle="Requests this month"
        action={
          <div className="adoption-filters">
            <Choose
              label="Portal status"
              value={f.status ?? ""}
              onChange={(v) => set({ status: v || undefined })}
              options={[["", "All"], ...rank.map((s): [string, string] => [s, s])]}
            />
            <label className="filter-field">
              <span>Client</span>
              <input
                type="search"
                placeholder="Search by name"
                value={f.q ?? ""}
                onChange={(e) => set({ q: e.target.value || undefined })}
              />
            </label>
          </div>
        }
      >
        <DataTable
          label="Portal adoption by client"
          head={[
            "Client",
            "Portal status",
            "Last login",
            "Via portal",
            "Phone or email",
            "Portal share",
          ]}
          rows={rows.map((r) => ({
            key: r.name,
            cells: [
              <>
                <strong>{r.name}</strong>
                <small>{r.branch} Branch</small>
              </>,
              <Badge tone={tones[r.status]}>{r.status}</Badge>,
              when(r.lastLogin, false),
              r.portal,
              r.offline,
              r.share === null ? (
                <span className="muted">No requests</span>
              ) : (
                <span className="share-bar">
                  <i aria-hidden="true">
                    <b style={{ width: `${r.share}%` }} />
                  </i>
                  {r.share}%
                </span>
              ),
            ],
          }))}
          empty="No clients match these filters."
        />
      </Section>
      <Section title="Logged by staff" subtitle="The latest phone and email requests">
        <DataTable
          label="Offline requests"
          head={["Date", "Client", "Came by", "Request", "Logged by"]}
          rows={recent.map((o) => ({
            key: o.id,
            cells: [
              when(o.at, false),
              <strong>{o.client}</strong>,
              o.channel,
              <>
                {o.type}
                {o.note && <small>{o.note}</small>}
              </>,
              o.by,
            ],
          }))}
          empty="Nothing logged yet."
        />
      </Section>
      <Drawer
        open={adding}
        onClose={() => setAdding(false)}
        title="Log offline request"
        subtitle="Record a request that came by phone or email, so portal use can be compared."
      >
        {adding && <OfflineForm clients={[...names].sort()} onDone={() => setAdding(false)} />}
      </Drawer>
    </>
  );
}

function OfflineForm({ clients, onDone }: { clients: string[]; onDone: () => void }) {
  const demo = useDemo();
  const [f, setF] = useState<OfflineInput>({
    client: "",
    channel: "Phone",
    type: "",
    at: NOW.slice(0, 10),
    note: "",
  });
  const [errors, setErrors] = useState<ReturnType<typeof offlineProblems>>({});
  const put = (patch: Partial<OfflineInput>) => {
    setF((x) => ({ ...x, ...patch }));
    setErrors({});
  };
  const wrong = (k: keyof OfflineInput) =>
    errors[k] ? (
      <small className="form-error" role="alert">
        {errors[k]}
      </small>
    ) : null;
  return (
    <form
      className="form-grid"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const bad = offlineProblems(f, NOW);
        if (Object.keys(bad).length) return setErrors(bad);
        const entry: OfflineRequest = {
          id: `OFF-${Date.now().toString(36)}`,
          client: f.client,
          channel: f.channel as OfflineRequest["channel"],
          type: f.type,
          note: f.note.trim(),
          at: f.at,
          by: demo.staff?.name ?? "",
        };
        demo.setDb((d) => ({ ...d, offline: [entry, ...d.offline] }));
        demo.log("admin", "offline.log", f.client, { channel: f.channel, type: f.type });
        toast.success(`${f.channel} request logged for ${f.client}`, {
          action: {
            label: "Undo",
            onClick: () =>
              demo.setDb((d) => ({ ...d, offline: d.offline.filter((o) => o.id !== entry.id) })),
          },
        });
        onDone();
      }}
    >
      <label>
        Client
        <select
          value={f.client}
          aria-invalid={Boolean(errors.client)}
          onChange={(e) => put({ client: e.target.value })}
        >
          <option value="">Choose a client</option>
          {clients.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {wrong("client")}
      </label>
      <fieldset className="role-options">
        <legend>Came by</legend>
        {["Phone", "Email"].map((c) => (
          <label key={c}>
            <input
              type="radio"
              name="channel"
              checked={f.channel === c}
              onChange={() => put({ channel: c })}
            />
            <span>{c}</span>
          </label>
        ))}
      </fieldset>
      <label>
        What they asked for
        <select
          value={f.type}
          aria-invalid={Boolean(errors.type)}
          onChange={(e) => put({ type: e.target.value })}
        >
          <option value="">Choose a request type</option>
          {requestTypes.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        {wrong("type")}
      </label>
      <label>
        Date
        <input
          type="date"
          max={NOW.slice(0, 10)}
          value={f.at}
          aria-invalid={Boolean(errors.at)}
          onChange={(e) => put({ at: e.target.value })}
        />
        {wrong("at")}
      </label>
      <label>
        Note (optional)
        <textarea
          rows={3}
          maxLength={500}
          value={f.note}
          onChange={(e) => put({ note: e.target.value })}
        />
      </label>
      <div className="form-actions">
        <Button onClick={onDone}>Cancel</Button>
        <Button primary type="submit">
          Log request
        </Button>
      </div>
    </form>
  );
}
