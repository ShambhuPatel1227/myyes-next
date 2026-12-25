"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import {
  clientJobSettingsOptions,
  saveClientJobSettings,
  staffClientsOptions,
  staffOrdersKey,
} from "@/api/staff-orders";
import {
  DETAIL_TYPES,
  DETAILS,
  JOB_TYPES,
  REFS,
  sameForm,
  settingsBody,
  settingsForm,
  settingsGaps,
  type JobSettingsForm,
  type JobSettingsRecord,
} from "@/domain/client-job-settings";
import { can } from "@/domain/myyes";
import { AdminHeading, Choose, useFilters, when } from "./admin-ui";
import { useDemo } from "./context";
import { Badge, Button, Empty, Modal } from "./primitives";
import { Problem } from "./staff-orders";
import { useLeaveGuard } from "./use-leave-guard";
import { Loaded } from "./use-orders";

/** `/admin/job-settings?client=`: what fills in each client's Avionté job orders. */
export function ClientJobSettings() {
  const email = useDemo().staff?.email ?? "";
  const [f, set] = useFilters();
  const clients = useQuery(staffClientsOptions(email));
  return (
    <>
      <AdminHeading
        title="Client job settings"
        purpose="Save each client's Avionté IDs and defaults once, so every job order starts filled in."
        about="A client order is sent to Avionté as soon as every required ID is saved. The other values are defaults: staff can change them on each order. The IDs come from Avionté. Every change is kept in the audit log."
      />
      <Loaded query={clients}>
        {({ clients: list }) => {
          const client = list.find((c) => c.name === f.client) ?? (list.length === 1 && list[0]);
          return (
            <>
              <div className="orders-filters">
                <Choose
                  label="Client"
                  value={client ? client.name : ""}
                  onChange={(name) => set({ client: name })}
                  options={[
                    ...(client ? [] : [["", "Choose a client"] as [string, string]]),
                    ...list.map((c) => c.name),
                  ]}
                />
              </div>
              {client ? (
                <Settings key={client.id} id={client.id} email={email} />
              ) : (
                <Empty
                  text={
                    list.length ? "Choose a client to see its settings." : "You cover no clients."
                  }
                />
              )}
            </>
          );
        }}
      </Loaded>
    </>
  );
}

function Settings({ id, email }: { id: number; email: string }) {
  const settings = useQuery(clientJobSettingsOptions(email, id));
  return <Loaded query={settings}>{(saved) => <Form saved={saved} email={email} />}</Loaded>;
}

function Form({ saved, email }: { saved: JobSettingsRecord; email: string }) {
  const { staff } = useDemo();
  const cache = useQueryClient();
  const edit = can(staff, "manage-clients");
  // These two decide whose data a client sees, so the platform takes them only from an admin.
  const admin = edit && staff?.permissions?.includes("client_setup.admin") === true;
  /** The version the entries are based on. */
  const [base, setBase] = useState(saved);
  const [form, setForm] = useState(() => settingsForm(saved));
  const [confirm, setConfirm] = useState(false);
  const dirty = !sameForm(form, settingsForm(base));
  const start = (record: JobSettingsRecord) => {
    setBase(record);
    setForm(settingsForm(record));
  };
  // A newer version may replace the form only while nothing is typed.
  if (!dirty && saved !== base) start(saved);
  const guard = useLeaveGuard(dirty, ["client"]);
  const { body, problems } = settingsBody(form, base);
  const wrong = Object.keys(problems).length;
  const save = useMutation({
    mutationFn: () => saveClientJobSettings(base, body),
    onSuccess: (next) => {
      cache.setQueryData(clientJobSettingsOptions(email, base.clientId).queryKey, next);
      start(next);
      toast.success("Client job settings saved");
      // Open drafts are filled from these settings.
      void cache.invalidateQueries({ queryKey: staffOrdersKey(email) });
    },
    onSettled: () => setConfirm(false),
  });
  const reload = useMutation({
    mutationFn: () =>
      cache.fetchQuery({ ...clientJobSettingsOptions(email, base.clientId), staleTime: 0 }),
    onSuccess: (latest) => {
      start(latest);
      save.reset();
    },
  });
  const newKey = "datalinkCompanyKey" in body && base.datalinkCompanyKey !== null;
  const off = !edit || save.isPending || reload.isPending;
  const gaps = settingsGaps(base);

  const input = (
    key: string,
    label: string,
    { disabled = off, max = 200, hidden = false, numeric = false, spoken = "" } = {},
  ) => (
    <Row label={label} name={key} problem={problems[key]} hidden={hidden}>
      <input
        id={`set-${key}`}
        aria-label={spoken || (hidden ? label : undefined)}
        aria-invalid={Boolean(problems[key])}
        aria-describedby={problems[key] ? `set-${key}-problem` : undefined}
        inputMode={numeric ? "numeric" : undefined}
        autoComplete="off"
        maxLength={max}
        disabled={disabled}
        value={form.values[key] ?? ""}
        onChange={(e) => change(key, e.target.value)}
      />
    </Row>
  );
  const change = (key: string, value: string) =>
    setForm((now) => ({ ...now, values: { ...now.values, [key]: value } }));
  const select = (key: string, label: string, options: readonly string[], empty?: string) => (
    <select
      id={`set-${key}`}
      aria-label={label}
      disabled={off}
      value={form.values[key] ?? ""}
      onChange={(e) => change(key, e.target.value)}
    >
      {empty !== undefined && <option value="">{empty}</option>}
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
  const setBands = (work: (bands: JobSettingsForm["bands"]) => JobSettingsForm["bands"]) =>
    setForm((now) => ({ ...now, bands: work(now.bands) }));
  const number = { numeric: true, max: 10 };

  return (
    <form
      className="job-settings"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (off || !dirty || wrong) return;
        if (newKey) setConfirm(true);
        else save.mutate();
      }}
    >
      <Card title="Ready for Avionté">
        <p>
          <Badge tone={gaps.length ? "amber" : "green"}>
            {gaps.length ? `${gaps.length} missing` : "Complete"}
          </Badge>{" "}
          {gaps.length
            ? `Orders that need one of these cannot be created in Avionté yet: ${gaps.join(", ")}.`
            : "Every Avionté ID that only this page can set is saved."}
        </p>
        <p className="muted">
          {base.updatedAt ? `Last saved ${when(base.updatedAt)}.` : "Never saved."}
          {!edit && " Your role can view these settings but not change them."}
        </p>
      </Card>

      <Card title="Company">
        <div className="draft-grid">
          {input("avionteCompanyId", "Avionté company ID", { ...number, disabled: off || !admin })}
          {input("datalinkCompanyKey", "Snowflake company key", {
            ...number,
            disabled: off || !admin,
          })}
        </div>
        {edit && !admin && (
          <p className="muted">Only a client setup admin can change the company IDs.</p>
        )}
      </Card>

      <Card title="Job order defaults">
        <div className="draft-grid">
          {input("template", "Job order template")}
          {input("markup", "Markup %", { max: 6 })}
          <Row label="Usual job type" name="defaultJobType">
            {select("defaultJobType", "Usual job type", JOB_TYPES, "None")}
          </Row>
          {input("openStatusId", "Open status: Avionté ID", number)}
          {REFS.map(([key, label]) => (
            <div key={key} className="job-settings-pair">
              {input(`${key}.name`, label)}
              {input(`${key}.id`, "Avionté ID", { ...number, spoken: `${label}: Avionté ID` })}
            </div>
          ))}
        </div>
      </Card>

      <Card title="Avionté IDs of the job types">
        <div className="draft-grid">
          {JOB_TYPES.map((type) => (
            <div key={type}>{input(`jobType.${type}`, type, number)}</div>
          ))}
        </div>
      </Card>

      <Card title="Custom job details">
        <p className="muted">
          The default is used when the client did not answer. Name, ID and type must match Avionté.
        </p>
        <div className="table-scroll">
          <table className="draft-details">
            <thead>
              <tr>
                <th>Detail</th>
                <th>Name in Avionté</th>
                <th>Avionté ID</th>
                <th>Type</th>
                <th>Default</th>
              </tr>
            </thead>
            <tbody>
              {DETAILS.map(([key, label]) => (
                <tr key={key}>
                  <td>{label}</td>
                  <td>{input(`${key}.name`, `${label}: name in Avionté`, { hidden: true })}</td>
                  <td>{input(`${key}.id`, `${label}: Avionté ID`, { ...number, hidden: true })}</td>
                  <td>{select(`${key}.type`, `${label}: type`, DETAIL_TYPES)}</td>
                  <td>
                    {input(`${key}.defaultValue`, `${label}: default`, { hidden: true, max: 100 })}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Pay rates by job title">
        <p className="muted">
          Used when the title of an order is the same. Bill rate is pay plus markup.
        </p>
        <div className="table-scroll">
          <table className="draft-details">
            <thead>
              <tr>
                <th>Job title</th>
                <th>Min $</th>
                <th>Target $</th>
                <th>Max $</th>
                <th>
                  <span className="sr-only">Remove</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {form.bands.map((band, i) => (
                <tr key={i}>
                  {(["title", "min", "target", "max"] as const).map((key) => (
                    <td key={key} className={problems[`band.${i}`] ? "needs" : ""}>
                      <input
                        aria-label={`Pay rate ${i + 1}: ${key === "title" ? "job title" : key}`}
                        inputMode={key === "title" ? undefined : "decimal"}
                        autoComplete="off"
                        maxLength={key === "title" ? 200 : 7}
                        disabled={off}
                        value={band[key]}
                        onChange={(e) =>
                          setBands((all) =>
                            all.map((x, at) => (at === i ? { ...x, [key]: e.target.value } : x)),
                          )
                        }
                      />
                      {key === "title" && <Hint text={problems[`band.${i}`]} />}
                    </td>
                  ))}
                  <td>
                    <button
                      type="button"
                      className="icon-button"
                      aria-label={`Remove pay rate ${band.title || i + 1}`}
                      disabled={off}
                      onClick={() => setBands((all) => all.filter((_, at) => at !== i))}
                    >
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Button
          disabled={off || form.bands.length >= 200}
          onClick={() => setBands((all) => [...all, { title: "", min: "", target: "", max: "" }])}
        >
          <Plus size={14} /> Add job title
        </Button>
      </Card>

      {base.sites.map((site) => {
        const at = (key: string) => `site.${site.siteId}.${key}`;
        return (
          <Card key={site.siteId} title={`Site: ${site.name}`}>
            <div className="draft-grid">
              {input(at("address"), "Address", { max: 300 })}
              {input(at("contactName"), "Contact name", { max: 100 })}
              {input(at("contactPhone"), "Contact phone", { max: 50 })}
              {input(at("avionteBranchId"), "Avionté branch ID", number)}
              {input(at("avionteAddressId"), "Avionté worksite address ID", number)}
              {input(at("datalinkBranchKey"), "Snowflake branch key", { max: 100 })}
              {input(at("datalinkLocation"), "Snowflake location", { max: 100 })}
            </div>
          </Card>
        );
      })}

      {edit && (
        <div className="job-settings-save">
          <Problem error={save.error ?? reload.error} />
          {wrong > 0 && (
            <p className="muted">
              Correct {wrong} value{wrong === 1 ? "" : "s"} marked in amber to save.
            </p>
          )}
          <div className="form-actions">
            {save.error && (
              <Button disabled={off} onClick={() => reload.mutate()}>
                Discard and load the latest
              </Button>
            )}
            <Button disabled={off || !dirty} onClick={() => start(base)}>
              Undo changes
            </Button>
            <Button primary type="submit" disabled={off || !dirty || wrong > 0}>
              {save.isPending ? "Saving…" : "Save settings"}
            </Button>
          </div>
        </div>
      )}
      <Modal
        title="Change the Snowflake company key?"
        open={confirm}
        onClose={() => setConfirm(false)}
      >
        <p>
          The orders and candidates already loaded for this client are removed, and the next sync
          loads those of the new company. With a wrong key, the client would see another
          company&apos;s data.
        </p>
        <div className="form-actions">
          <Button onClick={() => setConfirm(false)}>Back</Button>
          <Button primary disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "Saving…" : "Change key and save"}
          </Button>
        </div>
      </Modal>
      {guard.dialog}
    </form>
  );
}

const Card = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="order-card job-draft" aria-label={title}>
    <h3>{title}</h3>
    {children}
  </section>
);

const Hint = ({ text, id }: { text: string | undefined; id?: string }) =>
  text && (
    <small className="draft-problem" id={id}>
      <TriangleAlert size={12} aria-hidden="true" />
      {text}
    </small>
  );

const Row = ({
  label,
  name,
  problem,
  hidden = false,
  children,
}: {
  label: string;
  name: string;
  problem?: string | undefined;
  /** In a table the column shows the label. */
  hidden?: boolean;
  children: ReactNode;
}) => (
  <div className={`draft-field ${problem ? "needs" : ""}`}>
    {!hidden && (
      <span className="draft-label">
        <label htmlFor={`set-${name}`}>{label}</label>
      </span>
    )}
    {children}
    <Hint text={problem} id={`set-${name}-problem`} />
  </div>
);
