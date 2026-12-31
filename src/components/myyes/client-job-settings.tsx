"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import {
  clientJobSettingsOptions,
  fillClientJobSettings,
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
        purpose="Choose a client to load its Avionté job-create IDs, then save any YES defaults that Avionté does not hold."
        about="When a client is chosen, the platform reads Avionté and saves the company, office, contact, job types, custom details, overtime, status and site IDs. Pay bands, markup, the template and Snowflake keys stay as YES saved them. Staff create the Avionté job from the Order workspace after the client submits. Every change is kept in the audit log."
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
                  hint=""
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
  const { staff } = useDemo();
  const cache = useQueryClient();
  const edit = can(staff, "manage-clients");
  const filled = useQuery({
    queryKey: [...clientJobSettingsOptions(email, id).queryKey, "from-avionte"],
    queryFn: async () => {
      const next = await fillClientJobSettings(id);
      cache.setQueryData(clientJobSettingsOptions(email, id).queryKey, next);
      return next;
    },
    enabled: edit,
    retry: false,
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: false,
  });
  const settings = useQuery({
    ...clientJobSettingsOptions(email, id),
    enabled: !edit || filled.isError,
  });
  if (edit && filled.isPending)
    return (
      <div className="loading-skeleton" role="status" aria-label="Loading Avionté job settings" />
    );
  if (edit && filled.data)
    return (
      <>
        <p className="muted">Avionté job-create IDs were loaded and saved for this client.</p>
        <Form saved={filled.data} email={email} />
      </>
    );
  return (
    <Loaded query={settings}>
      {(saved) => (
        <>
          {filled.error && (
            <div className="form-error" role="alert">
              <span>{filled.error.message}</span>{" "}
              <Button onClick={() => void filled.refetch()} disabled={filled.isFetching}>
                Try Avionté again
              </Button>
            </div>
          )}
          <Form saved={saved} email={email} />
        </>
      )}
    </Loaded>
  );
}

function Form({ saved, email }: { saved: JobSettingsRecord; email: string }) {
  const { staff } = useDemo();
  const cache = useQueryClient();
  const edit = can(staff, "manage-clients");
  // These keys decide whose data a client sees, so the platform takes them only from an admin.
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
  const cell = (
    key: string,
    label: string,
    opts: { disabled?: boolean; max?: number; numeric?: boolean } = {},
  ) => <td>{input(key, label, { ...opts, hidden: true, spoken: label })}</td>;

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
        <div className="table-scroll">
          <table className="job-settings-table">
            <thead>
              <tr>
                <th>Setting</th>
                <th>Value</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Avionté company ID</td>
                {cell("avionteCompanyId", "Avionté company ID", {
                  ...number,
                  disabled: off || !admin,
                })}
              </tr>
              <tr>
                <td>Snowflake company key</td>
                {cell("datalinkCompanyKey", "Snowflake company key", {
                  ...number,
                  disabled: off || !admin,
                })}
              </tr>
            </tbody>
          </table>
        </div>
        {edit && !admin && (
          <p className="muted">Only a client setup admin can change the company IDs.</p>
        )}
      </Card>

      {base.headcount && (
        <Card title="Headcount">
          <div className="table-scroll">
            <table className="job-settings-table">
              <thead>
                <tr>
                  <th>Setting</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Billed hours until hiring is free</td>
                  {cell("conversionHours", "Billed hours until hiring is free", {
                    numeric: true,
                    max: 5,
                  })}
                </tr>
                <tr>
                  <td>TimeRack ID in Headcount</td>
                  <td>
                    <select
                      aria-label="TimeRack ID in Headcount"
                      disabled={off}
                      value={form.values["showTimerackId"] ?? ""}
                      onChange={(e) => change("showTimerackId", e.target.value)}
                    >
                      <option value="">Hidden</option>
                      <option value="yes">Shown</option>
                    </select>
                  </td>
                </tr>
                <tr>
                  <td>TimeRack client key for VMS IDs</td>
                  {cell("vmsClientKey", "TimeRack client key for VMS IDs", {
                    max: 50,
                    disabled: off || !admin,
                  })}
                </tr>
              </tbody>
            </table>
          </div>
          <p className="muted">
            Leave the hours empty when the contract has no free conversion: the watchlist is then
            off. VMS IDs show only with a key and a recent TimeRack file.
          </p>
        </Card>
      )}

      <Card title="Job order defaults">
        <div className="table-scroll">
          <table className="job-settings-table">
            <thead>
              <tr>
                <th>Setting</th>
                <th>Name / value</th>
                <th>Avionté ID</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Job order template</td>
                {cell("template", "Job order template")}
                <td className="muted">—</td>
              </tr>
              <tr>
                <td>Markup %</td>
                {cell("markup", "Markup %", { max: 6 })}
                <td className="muted">—</td>
              </tr>
              <tr>
                <td>Usual job type</td>
                <td>{select("defaultJobType", "Usual job type", JOB_TYPES, "None")}</td>
                <td className="muted">—</td>
              </tr>
              <tr>
                <td>Open status</td>
                <td className="muted">—</td>
                {cell("openStatusId", "Open status: Avionté ID", number)}
              </tr>
              {REFS.map(([key, label]) => (
                <tr key={key}>
                  <td>{label}</td>
                  {cell(`${key}.name`, label)}
                  {cell(`${key}.id`, `${label}: Avionté ID`, number)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Avionté IDs of the job types">
        <div className="table-scroll">
          <table className="job-settings-table">
            <thead>
              <tr>
                <th>Job type</th>
                <th>Avionté ID</th>
              </tr>
            </thead>
            <tbody>
              {JOB_TYPES.map((type) => (
                <tr key={type}>
                  <td>{type}</td>
                  {cell(`jobType.${type}`, type, number)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Custom job details">
        <p className="muted">
          The default is used when the client did not answer. Name, ID and type must match Avionté.
        </p>
        <div className="table-scroll">
          <table className="job-settings-table">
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
                  {cell(`${key}.name`, `${label}: name in Avionté`)}
                  {cell(`${key}.id`, `${label}: Avionté ID`, number)}
                  <td>{select(`${key}.type`, `${label}: type`, DETAIL_TYPES)}</td>
                  {cell(`${key}.defaultValue`, `${label}: default`, { max: 100 })}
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
          <table className="job-settings-table">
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

      <Card title="Sites">
        <div className="table-scroll">
          <table className="job-settings-table job-settings-sites">
            <thead>
              <tr>
                <th>Site</th>
                <th>Address</th>
                <th>Contact name</th>
                <th>Contact phone</th>
                <th>Avionté branch ID</th>
                <th>Worksite address ID</th>
                <th>Snowflake branch key</th>
                <th>Snowflake location</th>
              </tr>
            </thead>
            <tbody>
              {base.sites.length ? (
                base.sites.map((site) => {
                  const at = (key: string) => `site.${site.siteId}.${key}`;
                  return (
                    <tr key={site.siteId}>
                      <td>{site.name}</td>
                      {cell(at("address"), `${site.name}: address`, { max: 300 })}
                      {cell(at("contactName"), `${site.name}: contact name`, { max: 100 })}
                      {cell(at("contactPhone"), `${site.name}: contact phone`, { max: 50 })}
                      {cell(at("avionteBranchId"), `${site.name}: Avionté branch ID`, number)}
                      {cell(at("avionteAddressId"), `${site.name}: worksite address ID`, number)}
                      {cell(at("datalinkBranchKey"), `${site.name}: Snowflake branch key`, {
                        max: 100,
                      })}
                      {cell(at("datalinkLocation"), `${site.name}: Snowflake location`, {
                        max: 100,
                      })}
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={8} className="muted">
                    This client has no sites yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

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
