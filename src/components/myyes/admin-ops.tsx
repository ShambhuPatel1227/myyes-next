"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Download, Plus, Upload } from "lucide-react";
import { toast } from "sonner";
import type { MarketFile } from "@/api/admin-mock";
import { NOW } from "@/api/mock";
import { can } from "@/domain/myyes";
import { matchRegion, toCsv } from "@/domain/admin";
import { reachedYes } from "@/domain/approvals";
import { NOTIFICATION_LIST } from "@/domain/notifications";
import { useDemo } from "./context";
import { Badge, Button, Modal, Section } from "./primitives";
import {
  AdminHeading,
  Choose,
  Confirm,
  DataTable,
  Kpis,
  Tabs,
  daysBetween,
  download,
  scopeClients,
  useFilters,
  when,
} from "./admin-ui";

type Ask = Parameters<typeof Confirm>[0]["ask"];
const MAX = 10 * 1024 * 1024;
async function countRows(file: File) {
  const XLSX = await import("xlsx-js-style");
  const book = XLSX.read(await file.arrayBuffer());
  const sheets = book.SheetNames.map((name) => {
    const sheet = book.Sheets[name];
    return { name, rows: sheet ? XLSX.utils.sheet_to_json(sheet, { header: 1 }).length : 0 };
  });
  return { sheets, rows: sheets.reduce((a, s) => a + s.rows, 0) };
}

export function AdminLightcast() {
  const demo = useDemo();
  const [modal, setModal] = useState<"upload" | "mass" | "region" | null>(null);
  const [history, setHistory] = useState("");
  const [view, setView] = useState<MarketFile | null>(null);
  const [ask, setAsk] = useState<Ask>(null);
  const [up, setUp] = useState<{
    region: string;
    period: string;
    notes: string;
    file: File | null;
    summary: Awaited<ReturnType<typeof countRows>> | null;
    error: string;
  }>({ region: "", period: "Dec 2026", notes: "", file: null, summary: null, error: "" });
  const [mass, setMass] = useState<{ file: File; region: string; confidence: number }[]>([]);
  const staff = demo.staff;
  if (!staff) return null;
  const { db } = demo;
  const manage = can(staff, "lightcast-manage");
  const current = (r: string) => db.files.find((x) => x.region === r && x.current);
  const addFiles = (
    items: { region: string; period: string; name: string; notes: string; rows: number | null }[],
  ) => {
    demo.setDb((d) => ({
      ...d,
      files: [
        ...items.map((it, i) => ({
          id: `F${d.files.length + i + 1}`,
          region: it.region,
          period: it.period,
          file: it.name,
          notes: it.notes,
          uploaded: NOW,
          current: true,
          rows: it.rows,
        })),
        ...d.files.map((x) =>
          items.some((it) => it.region === x.region) ? { ...x, current: false } : x,
        ),
      ],
    }));
    demo.log("admin", "lightcast.upload", `${items.length} file${items.length === 1 ? "" : "s"}`, {
      regions: items.map((i) => i.region),
    });
  };
  const pick = async (file: File | undefined) => {
    if (!file) return;
    if (!/\.xlsx?$/i.test(file.name))
      return setUp({ ...up, file: null, summary: null, error: "Choose an .xls or .xlsx file." });
    if (file.size > MAX)
      return setUp({ ...up, file: null, summary: null, error: "The file is larger than 10 MB." });
    try {
      setUp({ ...up, file, summary: await countRows(file), error: "" });
    } catch {
      setUp({
        ...up,
        file: null,
        summary: null,
        error: "This file could not be read as a spreadsheet.",
      });
    }
  };
  const addMass = (list: FileList | null) => {
    const names = db.regions.map((r) => r.name);
    setMass([
      ...mass,
      ...Array.from(list ?? [])
        .filter((x) => /\.xlsx?$/i.test(x.name) && x.size <= MAX)
        .map((file) => {
          const m = matchRegion(file.name, names);
          return {
            file,
            region: db.regions.find((r) => r.name === m?.region)?.id ?? "",
            confidence: m?.confidence ?? 0,
          };
        }),
    ]);
  };
  const region = up.region || db.regions[0]?.id || "";
  return (
    <>
      <AdminHeading
        title="Lightcast"
        purpose="Market wage files by region, and which region each client sees."
        about="Clients see the current report for their mapped region on Market Analysis. A region with no current report shows as missing; a report older than 45 days raises a bell alert. Uploading, regions and mapping are limited to super admins."
      >
        {manage && (
          <>
            <Button
              onClick={() => {
                demo.log("admin", "lightcast.migrate_legacy", "Legacy files");
                toast.info("No legacy files were found to migrate.");
              }}
            >
              Migrate Legacy
            </Button>
            <Button onClick={() => setModal("region")}>
              <Plus size={15} />
              Add Region
            </Button>
            <Button onClick={() => setModal("mass")}>Mass Update</Button>
            <Button primary onClick={() => setModal("upload")}>
              <Upload size={15} />
              Upload New Report
            </Button>
          </>
        )}
      </AdminHeading>
      <Kpis
        items={[
          { label: "Regions Defined", value: db.regions.length },
          {
            label: "Current Reports",
            value: db.regions.filter((r) => current(r.id)).length,
            tone: "green",
          },
          {
            label: "Missing Reports",
            value: db.regions.filter((r) => !current(r.id)).length,
            tone: db.regions.some((r) => !current(r.id)) ? "amber" : "plain",
          },
          { label: "Total Files", value: db.files.length },
        ]}
      />
      <Section title="Region browser">
        <DataTable
          label="Regions"
          head={["Region", "Default branch", "Current report", "Uploaded", "Files", ""]}
          rows={db.regions.map((r) => {
            const file = current(r.id);
            const old = file ? daysBetween(file.uploaded, NOW) > 45 : false;
            return {
              key: r.id,
              cells: [
                <strong>{r.name}</strong>,
                r.branch,
                file ? (
                  <span>
                    {file.period} {old && <Badge tone="amber">Older than 45 days</Badge>}
                  </span>
                ) : (
                  <Badge tone="amber">Missing</Badge>
                ),
                file ? when(file.uploaded, false) : "N/A",
                db.files.filter((x) => x.region === r.id).length,
                <div className="table-actions">
                  <Button onClick={() => setHistory(history === r.id ? "" : r.id)}>History</Button>
                  {file && <Button onClick={() => setView(file)}>Preview</Button>}
                </div>,
              ],
            };
          })}
        />
        {history && (
          <div className="panel-form">
            <h3 className="modal-subhead">
              History · {db.regions.find((r) => r.id === history)?.name}
            </h3>
            <DataTable
              label="Region file history"
              empty="No files uploaded for this region."
              head={["Period", "File", "Uploaded", "Rows", "Status", ""]}
              rows={db.files
                .filter((x) => x.region === history)
                .map((x) => ({
                  key: x.id,
                  cells: [
                    x.period,
                    x.file,
                    when(x.uploaded),
                    x.rows ?? "Unavailable",
                    <Badge tone={x.current ? "green" : "neutral"}>
                      {x.current ? "Current" : "Archived"}
                    </Badge>,
                    manage && (
                      <div className="table-actions">
                        {!x.current && (
                          <Button
                            onClick={() => {
                              demo.setDb((d) => ({
                                ...d,
                                files: d.files.map((y) =>
                                  y.region === x.region ? { ...y, current: y.id === x.id } : y,
                                ),
                              }));
                              demo.log("admin", "lightcast.make_current", x.file);
                              toast.success(`${x.period} is now current`);
                            }}
                          >
                            Make current
                          </Button>
                        )}
                        <Button
                          onClick={() =>
                            setAsk({
                              title: "Delete report",
                              body: `${x.file} will be removed.`,
                              action: "Delete",
                              run: () => {
                                demo.setDb((d) => ({
                                  ...d,
                                  files: d.files.filter((y) => y.id !== x.id),
                                }));
                                demo.log("admin", "lightcast.delete", x.file);
                                toast.success("Report deleted");
                              },
                            })
                          }
                        >
                          Delete
                        </Button>
                      </div>
                    ),
                  ],
                }))}
            />
          </div>
        )}
      </Section>
      <Section title="Client ↔ Region mapping">
        <DataTable
          label="Client region mapping"
          head={["Client", "Branch", "Region", "Current report"]}
          rows={scopeClients(db, staff).map((c) => ({
            key: c.id,
            cells: [
              <strong>{c.name}</strong>,
              c.branch,
              manage ? (
                <select
                  aria-label={`Region for ${c.name}`}
                  value={db.mapping[c.id] ?? ""}
                  onChange={(e) => {
                    demo.setDb((d) => ({
                      ...d,
                      mapping: { ...d.mapping, [c.id]: e.target.value },
                    }));
                    demo.log("admin", "lightcast.mapping", c.name, { region: e.target.value });
                    toast.success("Mapping updated");
                  }}
                >
                  <option value="">Not mapped</option>
                  {db.regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              ) : (
                (db.regions.find((r) => r.id === db.mapping[c.id])?.name ?? "Not mapped")
              ),
              current(db.mapping[c.id] ?? "")?.period ?? <Badge tone="amber">None</Badge>,
            ],
          }))}
        />
      </Section>
      <Modal title="Upload New Report" open={modal === "upload"} onClose={() => setModal(null)}>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            if (!up.file) return setUp({ ...up, error: "Choose a file to upload." });
            addFiles([
              {
                region,
                period: up.period,
                name: up.file.name,
                notes: up.notes,
                rows: up.summary?.rows ?? null,
              },
            ]);
            toast.success("Report uploaded and made current");
            setUp({ ...up, file: null, summary: null, notes: "" });
            setModal(null);
          }}
        >
          <label>
            Region
            <select value={region} onChange={(e) => setUp({ ...up, region: e.target.value })}>
              {db.regions.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Report Period
            <input
              required
              value={up.period}
              onChange={(e) => setUp({ ...up, period: e.target.value })}
            />
          </label>
          <label>
            File (.xls or .xlsx, up to 10 MB)
            <input
              type="file"
              accept=".xls,.xlsx"
              onChange={(e) => void pick(e.target.files?.[0])}
            />
          </label>
          {up.error && (
            <p className="form-error" role="alert">
              {up.error}
            </p>
          )}
          {up.summary && (
            <div className="case-block" aria-label="Parsed summary">
              <strong>Parsed summary</strong>
              <p>
                {up.summary.sheets.length} sheet{up.summary.sheets.length === 1 ? "" : "s"} ·{" "}
                {up.summary.rows} rows
              </p>
              <small>{up.summary.sheets.map((s) => `${s.name}: ${s.rows}`).join(" · ")}</small>
            </div>
          )}
          <label>
            Notes
            <textarea value={up.notes} onChange={(e) => setUp({ ...up, notes: e.target.value })} />
          </label>
          <div className="form-actions">
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button primary type="submit">
              Upload report
            </Button>
          </div>
        </form>
      </Modal>
      <Modal wide title="Mass Update" open={modal === "mass"} onClose={() => setModal(null)}>
        <div className="form-grid">
          <label
            className="drop-zone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              addMass(e.dataTransfer.files);
            }}
          >
            <Upload size={20} />
            <span>Drop report files here, or choose files</span>
            <small>File names are matched to regions automatically.</small>
            <input
              type="file"
              multiple
              accept=".xls,.xlsx"
              onChange={(e) => addMass(e.target.files)}
            />
          </label>
          {mass.length > 0 && (
            <DataTable
              label="Files to upload"
              head={["File", "Matched region", "Confidence", ""]}
              rows={mass.map((m, i) => ({
                key: `${m.file.name}-${i}`,
                cells: [
                  m.file.name,
                  <select
                    aria-label={`Region for ${m.file.name}`}
                    value={m.region}
                    onChange={(e) =>
                      setMass(mass.map((x, j) => (j === i ? { ...x, region: e.target.value } : x)))
                    }
                  >
                    <option value="">No match — choose</option>
                    {db.regions.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>,
                  <Badge tone={m.confidence >= 80 ? "green" : m.confidence > 0 ? "amber" : "rose"}>
                    {m.confidence}%
                  </Badge>,
                  <Button onClick={() => setMass(mass.filter((_, j) => j !== i))}>Remove</Button>,
                ],
              }))}
            />
          )}
          <div className="form-actions">
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button
              primary
              disabled={!mass.length || mass.some((m) => !m.region)}
              onClick={() => {
                addFiles(
                  mass.map((m) => ({
                    region: m.region,
                    period: up.period,
                    name: m.file.name,
                    notes: "Mass update",
                    rows: null,
                  })),
                );
                toast.success(`${mass.length} reports uploaded`);
                setMass([]);
                setModal(null);
              }}
            >
              Upload All
            </Button>
          </div>
        </div>
      </Modal>
      <Modal title="Add Region" open={modal === "region"} onClose={() => setModal(null)}>
        <form
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const name = String(data.get("name"));
            demo.setDb((d) => ({
              ...d,
              regions: [
                ...d.regions,
                {
                  id: `R${d.regions.length + 1}`,
                  name,
                  state: String(data.get("state")),
                  branch: String(data.get("branch")),
                },
              ],
            }));
            demo.log("admin", "lightcast.region", name);
            toast.success("Region added");
            setModal(null);
          }}
        >
          <label>
            Region name
            <input name="name" required placeholder="Davis County, UT" />
          </label>
          <label>
            State
            <input name="state" required maxLength={2} defaultValue="UT" />
          </label>
          <label>
            Default branch
            <select name="branch">
              {["West Valley", "Ogden", "Provo"].map((b) => (
                <option key={b}>{b}</option>
              ))}
            </select>
          </label>
          <div className="form-actions">
            <Button onClick={() => setModal(null)}>Cancel</Button>
            <Button primary type="submit">
              Add region
            </Button>
          </div>
        </form>
      </Modal>
      <Modal
        title={view ? `${view.period} · ${view.file}` : ""}
        open={Boolean(view)}
        onClose={() => setView(null)}
      >
        {view && (
          <div className="form-grid">
            <p>
              Uploaded {when(view.uploaded)} · {view.rows ?? "Unavailable"} rows
              {view.notes ? ` · ${view.notes}` : ""}
            </p>
            <p>A row-level preview is unavailable in this demo because no source file is stored.</p>
          </div>
        )}
      </Modal>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

export function AdminSystem() {
  const demo = useDemo();
  const [ask, setAsk] = useState<Ask>(null);
  const { db } = demo;
  const client = (id: string) => db.clients.find((c) => c.id === id)?.name ?? id;
  const active = db.leases.filter((l) => !l.revoked);
  const pack = async () => {
    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    const files: Record<string, string> = {
      "audit-log.csv": toCsv([
        ["Time", "Who", "Area", "Action", "Target", "Details", "IP"],
        ...db.audit.map((a) => [
          a.at,
          a.who,
          a.area,
          a.action,
          a.target,
          JSON.stringify(a.details),
          a.ip,
        ]),
      ]),
      "portal-users.csv": toCsv([
        ["Email", "Name", "Client", "Role", "Type", "Status", "Last login"],
        ...db.users.map((u) => [
          u.email,
          `${u.first} ${u.last}`,
          client(u.client),
          u.role,
          u.type,
          u.status,
          u.lastLogin,
        ]),
      ]),
      "staff.csv": toCsv([
        ["Email", "Name", "Role", "Permissions", "Active", "Last login"],
        ...db.staff.map((s) => [
          s.email,
          s.name,
          s.role,
          s.flags.join("; "),
          s.active,
          s.lastLogin,
        ]),
      ]),
      "assignments.csv": toCsv([
        ["Staff", "Client", "Role", "Primary", "Notifications", "Preview"],
        ...db.assignments.map((a) => [
          a.staff,
          client(a.client),
          a.role,
          a.primary,
          a.notify,
          a.preview,
        ]),
      ]),
      "preview-leases.csv": toCsv([
        ["Staff", "Client", "Mode", "Reason", "Started", "Expires", "Revoked"],
        ...db.leases.map((l) => [
          l.staff,
          client(l.client),
          l.mode,
          l.reason,
          l.started,
          l.expires,
          l.revoked,
        ]),
      ]),
    };
    for (const [name, body] of Object.entries(files)) zip.file(name, body);
    zip.file(
      "manifest.json",
      JSON.stringify(
        {
          generated: NOW,
          timezone: "America/Denver",
          generatedBy: demo.staff?.email,
          files: Object.entries(files).map(([name, body]) => ({
            name,
            rows: body.split("\n").length - 1,
          })),
        },
        null,
        2,
      ),
    );
    download("myyes-audit-pack.zip", await zip.generateAsync({ type: "blob" }), "application/zip");
    demo.log("admin", "export", "Audit Pack (ZIP)", { files: Object.keys(files).length + 1 });
    toast.success("Audit pack downloaded");
  };
  return (
    <>
      <AdminHeading
        title="System"
        purpose="Whether myYES is running, who is previewing, and what is stored."
        about="Service cards show what this workspace can verify. Preview leases list every open client preview; revoking one ends it immediately and records your reason. The Audit Pack is a ZIP of CSV files with a manifest. Needs System health."
      >
        <Button primary onClick={() => void pack()}>
          <Download size={15} />
          Export Audit Pack
        </Button>
      </AdminHeading>
      <Kpis
        items={[
          {
            label: "Portal",
            value: "Operational",
            tone: "green",
            note: "Client Portal is serving pages",
          },
          {
            label: "Dashboard",
            value: "Operational",
            tone: "green",
            note: "myYES Admin is serving pages",
          },
          {
            label: "Warehouse connection",
            value: "Not connected",
            tone: "amber",
            note: "This demo runs on sample data",
          },
          { label: "Disk Usage", value: "Unavailable", note: "No storage is connected" },
        ]}
      />
      <Section title="Active preview leases" action={<Badge>{active.length} active</Badge>}>
        <DataTable
          label="Active preview leases"
          empty="No one is previewing a client portal."
          head={["Client", "Staff", "Access", "Started", "Last Used", "Expires", ""]}
          rows={active.map((l) => ({
            key: l.id,
            cells: [
              <strong>{client(l.client)}</strong>,
              l.staff,
              <Badge tone={l.mode === "operational" ? "rose" : "neutral"}>
                {l.mode === "operational" ? "Operational" : "Read-only"} · {l.scope}
              </Badge>,
              when(l.started),
              when(l.lastUsed),
              when(l.expires),
              <Button
                onClick={() =>
                  setAsk({
                    title: "Revoke preview",
                    body: `${l.staff}'s preview of ${client(l.client)} ends immediately.`,
                    action: "Revoke",
                    reason: true,
                    run: (reason) => {
                      demo.setDb((d) => ({
                        ...d,
                        leases: d.leases.map((x) =>
                          x.id === l.id ? { ...x, revoked: reason } : x,
                        ),
                      }));
                      if (l.staff === demo.staff?.name) {
                        demo.setClient(null);
                        demo.setPreview(false);
                        demo.setOperational(false);
                      }
                      demo.log("admin", "preview.revoke", client(l.client), {
                        staff: l.staff,
                        reason,
                      });
                      toast.success("Preview revoked");
                    },
                  })
                }
              >
                Revoke
              </Button>,
            ],
          }))}
        />
      </Section>
      <div className="two-columns">
        <Section title="Database stats" subtitle="Records in this demo workspace">
          <DataTable
            label="Database stats"
            head={["Record", "Count"]}
            rows={[
              ["Clients", db.clients.length],
              ["Portal users", db.users.length],
              ["Staff profiles", db.staff.length],
              ["Tickets", demo.tickets.filter(reachedYes).length],
              ["Audit entries", db.audit.length],
              ["Market files", db.files.length],
            ].map(([k, v]) => ({ key: String(k), cells: [k, v] }))}
          />
        </Section>
        <Section title="Storage & Backups">
          <p className="panel-note">
            Unavailable. No file storage or backup schedule is connected to this demo workspace.
          </p>
        </Section>
      </div>
      <Section
        title="Notifications"
        subtitle="Who is told, and when. All of these show in the bell."
      >
        <DataTable
          label="Notifications"
          head={["Event", "Who is notified", "Email (simulated)"]}
          rows={NOTIFICATION_LIST.map((n) => ({
            key: n.event,
            cells: [<strong>{n.event}</strong>, n.who, n.email],
          }))}
        />
      </Section>
      <Section title="Recent Errors">
        <p className="panel-note">No errors recorded in this session.</p>
      </Section>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
    </>
  );
}

export function AdminSafety() {
  const demo = useDemo();
  const [f, set] = useFilters();
  const [add, setAdd] = useState(false);
  const [edit, setEdit] = useState("");
  const { db } = demo;
  const tab = f.tab ?? "resources";
  const docs = db.safetyDocs;
  const setDocs = (next: typeof docs, action: string, target: string) => {
    demo.setDb((d) => ({ ...d, safetyDocs: next }));
    demo.log("admin", action, target);
  };
  const move = (i: number, by: number) => {
    const next = [...docs];
    const a = next[i];
    const b = next[i + by];
    if (!a || !b) return;
    next[i] = b;
    next[i + by] = a;
    setDocs(next, "safety.reorder", a.title);
  };
  const injuries = db.injuries.filter(
    (i) => (!f.client || i.client === f.client) && (!f.status || i.status === f.status),
  );
  const editing = docs.find((d) => d.id === edit);
  return (
    <>
      <AdminHeading
        title="Safety"
        purpose="Safety documents for clients, injury reports and claim totals."
        about="Resources appear on each client's Safety Resources page in the order shown here. Injury reports arrive from the client's Report an Injury form. Claim totals come from the workers' compensation snapshot. Limited to super admins."
      >
        {tab === "resources" && (
          <Button primary onClick={() => setAdd(true)}>
            <Upload size={15} />
            Upload resource
          </Button>
        )}
      </AdminHeading>
      <Tabs
        label="Safety sections"
        value={tab}
        onChange={(t) =>
          set({ tab: t === "resources" ? undefined : t, client: undefined, status: undefined })
        }
        tabs={[
          ["resources", "Resources"],
          ["injuries", "Injury Reports"],
          ["claims", "Claims"],
        ]}
      />
      {tab === "resources" && (
        <Section title="Resources" action={<Badge>{docs.length} documents</Badge>}>
          <DataTable
            label="Safety resources"
            empty="No safety resources uploaded."
            head={["Order", "Title", "Client", "File", "Updated", "Status", ""]}
            rows={docs.map((d, i) => ({
              key: d.id,
              cells: [
                <span className="table-actions">
                  {i + 1}
                  <button
                    className="icon-button"
                    aria-label={`Move ${d.title} up`}
                    disabled={i === 0}
                    onClick={() => move(i, -1)}
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    className="icon-button"
                    aria-label={`Move ${d.title} down`}
                    disabled={i === docs.length - 1}
                    onClick={() => move(i, 1)}
                  >
                    <ArrowDown size={14} />
                  </button>
                </span>,
                <span>
                  <strong>{d.title}</strong>
                  <small>{d.description}</small>
                </span>,
                d.client,
                d.file || <Badge tone="amber">No file yet</Badge>,
                when(d.updated, false),
                <Badge tone={d.active ? "green" : "neutral"}>
                  {d.active ? "Active" : "Hidden"}
                </Badge>,
                <div className="table-actions">
                  <Button onClick={() => setEdit(d.id)}>Edit / replace</Button>
                  <Button
                    onClick={() => {
                      setDocs(
                        docs.map((x) => (x.id === d.id ? { ...x, active: !x.active } : x)),
                        "safety.toggle",
                        d.title,
                      );
                      toast.success(d.active ? "Resource hidden" : "Resource shown");
                    }}
                  >
                    {d.active ? "Hide" : "Show"}
                  </Button>
                </div>,
              ],
            }))}
          />
        </Section>
      )}
      {tab === "injuries" && (
        <>
          <div className="filter-panel">
            <Choose
              label="Client"
              value={f.client ?? ""}
              onChange={(v) => set({ client: v })}
              options={[["", "All clients"], ...db.clients.map((c) => c.name)]}
            />
            <Choose
              label="Status"
              value={f.status ?? ""}
              onChange={(v) => set({ status: v })}
              options={[["", "All statuses"], "Submitted", "Under Review", "Resolved"]}
            />
          </div>
          <Section title="Injury Reports" action={<Badge>{injuries.length} reports</Badge>}>
            <DataTable
              label="Injury reports"
              empty="No injury reports match these filters."
              head={[
                "Reference",
                "Client",
                "Associate",
                "Date",
                "Nature",
                "Missed Work",
                "Status",
                "Submitted",
              ]}
              rows={injuries.map((i) => ({
                key: i.ref,
                cells: [
                  <strong>{i.ref}</strong>,
                  i.client,
                  i.associate,
                  when(i.date, false),
                  i.nature,
                  i.missed ? "Yes" : "No",
                  <select
                    aria-label={`Status for ${i.ref}`}
                    value={i.status}
                    onChange={(e) => {
                      demo.setDb((d) => ({
                        ...d,
                        injuries: d.injuries.map((x) =>
                          x.ref === i.ref ? { ...x, status: e.target.value as typeof i.status } : x,
                        ),
                      }));
                      demo.log("admin", "safety.injury_status", i.ref, { status: e.target.value });
                      toast.success("Status updated");
                    }}
                  >
                    {["Submitted", "Under Review", "Resolved"].map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>,
                  when(i.submitted),
                ],
              }))}
            />
          </Section>
        </>
      )}
      {tab === "claims" && (
        <Section title="Claims by client" subtitle="Workers' compensation snapshot">
          <DataTable
            label="Claims by client"
            head={["Client", "Total", "Indemnity", "Medical Only", "Denied", "Status"]}
            rows={db.clients.map((c) => ({
              key: c.id,
              cells: [
                <strong>{c.name}</strong>,
                c.claims.total,
                c.claims.indemnity,
                c.claims.medical,
                c.claims.denied,
                c.claims.status,
              ],
            }))}
          />
        </Section>
      )}
      <Modal
        title={editing ? "Edit resource" : "Upload resource"}
        open={add || Boolean(editing)}
        onClose={() => {
          setAdd(false);
          setEdit("");
        }}
      >
        <form
          key={editing?.id ?? "new"}
          className="form-grid"
          onSubmit={(e) => {
            e.preventDefault();
            const data = new FormData(e.currentTarget);
            const file = data.get("file");
            const name = file instanceof File && file.name ? file.name : (editing?.file ?? "");
            if (file instanceof File && file.name && !/\.pdf$/i.test(file.name))
              return void toast.error("Choose a PDF file.");
            const doc = {
              id: editing?.id ?? `SD-${docs.length + 1}`,
              title: String(data.get("title")),
              client: String(data.get("client")),
              description: String(data.get("description")),
              file: name,
              updated: "2026-12-10",
              active: editing?.active ?? true,
            };
            setDocs(
              editing ? docs.map((x) => (x.id === editing.id ? doc : x)) : [...docs, doc],
              editing ? "safety.edit" : "safety.upload",
              doc.title,
            );
            toast.success(editing ? "Resource updated" : "Resource uploaded");
            setAdd(false);
            setEdit("");
          }}
        >
          <label>
            Title
            <input name="title" required defaultValue={editing?.title ?? ""} />
          </label>
          <label>
            Client
            <select name="client" defaultValue={editing?.client ?? "All clients"}>
              <option>All clients</option>
              {db.clients.map((c) => (
                <option key={c.id}>{c.name}</option>
              ))}
            </select>
          </label>
          <label>
            Description
            <textarea name="description" defaultValue={editing?.description ?? ""} />
          </label>
          <label>
            PDF file{editing?.file ? ` (current: ${editing.file})` : ""}
            <input name="file" type="file" accept="application/pdf,.pdf" required={!editing} />
          </label>
          <div className="form-actions">
            <Button
              onClick={() => {
                setAdd(false);
                setEdit("");
              }}
            >
              Cancel
            </Button>
            <Button primary type="submit">
              {editing ? "Save resource" : "Upload resource"}
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
