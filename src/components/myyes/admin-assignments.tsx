"use client";

import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  assignmentChoicesOptions,
  assignmentReportOptions,
  createAssignment,
  exportAssignments,
  handOverAssignment,
  removeAssignment,
  saveAssignment,
  staffAssignmentsKey,
} from "@/api/staff-assignments";
import { staffClientsKey } from "@/api/staff-clients";
import {
  addDays,
  assignmentLimits,
  FLAG_LABEL,
  filterAssignments,
  RISK,
  STATE,
  type AssignmentFilters,
  type AssignmentOptions,
  type AssignmentReport,
  type AssignmentRow,
} from "@/domain/staff-assignments";
import { can, type User } from "@/domain/myyes";
import { businessToday } from "@/domain/order-form";
import { Link } from "@/lib/navigation";
import {
  AdminHeading,
  Choose,
  Confirm,
  DataTable,
  Kpis,
  download,
  useFilters,
  when,
} from "./admin-ui";
import { DateInput, PageControls, Picker, SearchInput } from "./controls";
import { useDemo } from "./context";
import { Badge, Button, Modal, Section } from "./primitives";
import { Loaded } from "./use-orders";

const PAGE_SIZE = 25;
type Dialog =
  | { type: "assign"; clientId: number | undefined }
  | { type: "edit" | "hand-over"; row: AssignmentRow }
  | null;

/** `/admin/assignments`: who looks after which client, and what needs cleaning up. */
export function AdminAssignments() {
  const { staff } = useDemo();
  return staff ? <Assignments staff={staff} /> : null;
}

function Assignments({ staff }: { staff: User }) {
  const cache = useQueryClient();
  const report = useQuery(assignmentReportOptions(staff.email));
  const [dialog, setDialog] = useState<Dialog>(null);
  const [ask, setAsk] = useState<Parameters<typeof Confirm>[0]["ask"]>(null);
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: staffAssignmentsKey(staff.email) });
    // The client's own page lists its staff too.
    void cache.invalidateQueries({ queryKey: staffClientsKey(staff.email) });
  };
  const exportCsv = useMutation({
    mutationFn: exportAssignments,
    onSuccess: (file) => {
      download("myyes-assignments.csv", file);
      toast.success("Assignments exported");
    },
    onError: (e) => toast.error(e.message),
  });
  const remove = useMutation({
    mutationFn: (row: AssignmentRow) => removeAssignment(row.id, row.version),
    onSuccess: () => toast.success("Assignment removed"),
    onError: (e) => toast.error(e.message),
    onSettled: refresh,
  });
  const saved = (message: string) => {
    toast.success(message);
    setDialog(null);
    refresh();
  };
  return (
    <>
      <AdminHeading
        title="Assignments"
        purpose="Which YES staff look after which client, and what needs cleaning up."
        about="Each active client should have staff, with one primary contact. Assigned staff can work on the client; those with notifications on get an email about its new orders and requests. Needs review includes expected cases, such as someone who chose no notifications. Access starts and ends on the dates shown, in Mountain Time. Every change is logged."
      >
        <Button
          busy={exportCsv.isPending}
          disabled={exportCsv.isPending}
          onClick={() => exportCsv.mutate()}
        >
          <Download size={15} />
          Export CSV
        </Button>
        {report.data?.canAssign && (
          <Button primary onClick={() => setDialog({ type: "assign", clientId: undefined })}>
            <Plus size={16} />
            Assign staff
          </Button>
        )}
      </AdminHeading>
      <Loaded query={report}>
        {(data) => (
          <Report
            data={data}
            staff={staff}
            busy={report.isFetching}
            onRefresh={() => void report.refetch()}
            onOpen={setDialog}
            onRemove={(row) =>
              setAsk({
                title: "Remove assignment",
                body: `${row.staffName} will no longer be assigned to ${row.clientName}, from today.${
                  row.isPrimary ? " The client will then have no primary contact." : ""
                }`,
                action: "Remove",
                danger: true,
                run: () => remove.mutate(row),
              })
            }
          />
        )}
      </Loaded>
      <Confirm ask={ask} onClose={() => setAsk(null)} />
      {dialog?.type === "assign" && (
        <AssignDialog
          staff={staff}
          clientId={dialog.clientId}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.type === "edit" && (
        <EditDialog
          staff={staff}
          row={dialog.row}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
      {dialog?.type === "hand-over" && (
        <HandOverDialog
          staff={staff}
          row={dialog.row}
          onClose={() => setDialog(null)}
          onSaved={saved}
        />
      )}
    </>
  );
}

function Report({
  data,
  staff,
  busy,
  onRefresh,
  onOpen,
  onRemove,
}: {
  data: AssignmentReport;
  staff: User;
  busy: boolean;
  onRefresh: () => void;
  onOpen: (dialog: Dialog) => void;
  onRemove: (row: AssignmentRow) => void;
}) {
  const [f, set] = useFilters();
  const filter = (patch: AssignmentFilters) => set({ ...patch, page: undefined });
  const only = (patch: AssignmentFilters) =>
    filter({
      risk: undefined,
      kind: undefined,
      reason: undefined,
      status: undefined,
      client: undefined,
      q: undefined,
      ...patch,
    });
  // The address bar may hold a number here.
  const client = f.client === undefined ? undefined : String(f.client);
  const rows = filterAssignments(data.rows, { ...f, client });
  const last = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, f.page ?? 1), last);
  const clients = [...new Map(data.rows.map((r) => [String(r.clientId), r.clientName]))].sort(
    (a, b) => a[1].localeCompare(b[1]),
  );
  const { summary } = data;
  const clientCell = (row: AssignmentReport["rows"][number]) => (
    <div className="assignment-cell">
      {can(staff, "clients") ? (
        <Link to="/admin/clients" search={{ client: String(row.clientId), tab: "staff" }}>
          {row.clientName}
        </Link>
      ) : (
        <strong>{row.clientName}</strong>
      )}
      <small>
        {row.branchName}
        {!row.clientActive && " · Inactive"}
      </small>
    </div>
  );
  const findings = (row: AssignmentReport["rows"][number]) => (
    <div className="assignment-cell assignment-finding">
      <span>
        <Badge tone={RISK[row.risk][1]}>{RISK[row.risk][0]}</Badge>
        {row.flags.map((x) => (
          <Badge key={x}>{FLAG_LABEL[x]}</Badge>
        ))}
      </span>
      <small>{row.nextStep}</small>
    </div>
  );
  return (
    <>
      <Kpis
        items={[
          {
            label: "Needs Review",
            value: summary.needsReview,
            tone: summary.needsReview ? "amber" : "plain",
            onClick: () => only({ risk: "attention" }),
          },
          {
            label: "Critical",
            value: summary.critical,
            tone: summary.critical ? "rose" : "plain",
            onClick: () => only({ risk: "critical" }),
          },
          {
            label: "Inactive Staff",
            value: summary.inactiveStaff,
            onClick: () => only({ reason: "inactive_staff" }),
          },
          {
            label: "Client Gaps",
            value: summary.clientGaps,
            onClick: () => only({ kind: "client_gap" }),
          },
        ]}
      />
      <Section
        title="Staff assignments"
        subtitle={`${summary.assignments} assignments and ${summary.clientGaps} client gaps · Updated ${when(data.generatedAt)}`}
        action={<Badge>{rows.length} rows</Badge>}
      >
        <div className="table-toolbar assignment-filters">
          <SearchInput
            label="Search assignments"
            placeholder="Search client, staff or email"
            value={f.q ?? ""}
            onChange={(q) => filter({ q })}
          />
          <Choose
            label="Risk"
            value={f.risk ?? ""}
            onChange={(risk) => filter({ risk })}
            options={[
              ["", "All risks"],
              ["attention", "Needs review"],
              ["critical", "Critical"],
              ["review", "Review"],
              ["normal", "Normal"],
            ]}
          />
          <Choose
            label="Records"
            value={f.kind ?? ""}
            onChange={(kind) => filter({ kind })}
            options={[
              ["", "All records"],
              ["assignment", "Assignments"],
              ["client_gap", "Client gaps"],
            ]}
          />
          <Choose
            label="Signal"
            value={f.reason ?? ""}
            onChange={(reason) => filter({ reason })}
            options={[["", "All signals"], ...Object.entries(FLAG_LABEL)]}
          />
          <Choose
            label="Dates"
            value={f.status ?? ""}
            onChange={(status) => filter({ status })}
            options={[
              ["", "Current and scheduled"],
              ["ended", "Ended"],
              ["all", "All dates"],
            ]}
          />
          <Choose
            label="Client"
            value={client ?? ""}
            onChange={(next) => filter({ client: next })}
            options={[["", "All clients"], ...clients]}
          />
          <Button onClick={onRefresh} busy={busy} disabled={busy}>
            <RefreshCw size={15} />
            Refresh
          </Button>
        </div>
        <DataTable
          label="Assignments"
          actions
          empty="No assignments match these filters."
          head={["Client", "Staff", "Routing", "Dates", "Review", "Actions"]}
          rows={rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map((row) => {
            if (row.kind === "client_gap")
              return {
                key: `gap-${row.clientId}`,
                cells: [
                  clientCell(row),
                  <span className="muted">Client gap</span>,
                  `${row.assignedCount} assigned, no primary`,
                  "—",
                  findings(row),
                  data.canAssign ? (
                    <div className="row-actions">
                      <Button
                        small
                        label={`Assign staff to ${row.clientName}`}
                        onClick={() => onOpen({ type: "assign", clientId: row.clientId })}
                      >
                        Assign staff
                      </Button>
                    </div>
                  ) : (
                    "—"
                  ),
                ],
              };
            const who = `${row.staffName} on ${row.clientName}`;
            return {
              key: `row-${row.id}`,
              cells: [
                clientCell(row),
                <div className="assignment-cell">
                  <strong>{row.staffName || row.staffEmail}</strong>
                  <small>{row.staffEmail}</small>
                  <small>
                    {row.roleName}
                    {row.staffStatus !== "active" &&
                      ` · ${row.staffStatus === "inactive" ? "Inactive" : "Invited"}`}
                  </small>
                </div>,
                <div className="assignment-cell">
                  <strong>{row.isPrimary ? "Primary contact" : "Secondary"}</strong>
                  <small>Notifications {row.receivesNotifications ? "on" : "off"}</small>
                  <small>
                    {row.previewByRole
                      ? "Preview allowed by role"
                      : row.canPreview
                        ? "Preview allowed"
                        : "No preview"}
                  </small>
                </div>,
                <div className="assignment-cell">
                  <span>
                    <Badge tone={STATE[row.state][1]}>{STATE[row.state][0]}</Badge>
                  </span>
                  <small>From {when(row.startsOn)}</small>
                  {row.endsOn && <small>Last day {when(addDays(row.endsOn, -1))}</small>}
                </div>,
                findings(row),
                row.canManage ? (
                  <div className="row-actions">
                    <Button
                      small
                      label={`Edit ${who}`}
                      onClick={() => onOpen({ type: "edit", row })}
                    >
                      Edit
                    </Button>
                    <Button
                      small
                      label={`Hand over ${who}`}
                      disabled={!row.clientActive}
                      onClick={() => onOpen({ type: "hand-over", row })}
                    >
                      Hand over
                    </Button>
                    <Button small danger label={`Remove ${who}`} onClick={() => onRemove(row)}>
                      Remove
                    </Button>
                  </div>
                ) : (
                  "—"
                ),
              ],
            };
          })}
        />
        {last > 1 && (
          <div className="pagination">
            <PageControls page={page} last={last} onPage={(next) => set({ page: next })} />
          </div>
        )}
      </Section>
    </>
  );
}

interface DialogProps {
  staff: User;
  onClose: () => void;
  onSaved: (message: string) => void;
}

/** A dialog's form: shows what the platform refused and keeps the answers. */
function AssignmentForm({
  title,
  action,
  save,
  done,
  ready = true,
  onClose,
  onSaved,
  children,
}: {
  title: string;
  action: string;
  save: () => Promise<unknown>;
  done: string;
  ready?: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  children: ReactNode;
}) {
  const submit = useMutation({ mutationFn: save, onSuccess: () => onSaved(done) });
  return (
    <Modal title={title} open onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !submit.isPending) submit.mutate();
        }}
      >
        {children}
        {submit.error && (
          <p className="form-error" role="alert">
            {submit.error.message}
          </p>
        )}
        <div className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button primary type="submit" busy={submit.isPending} disabled={!ready}>
            {action}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Check({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="check-row">
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}

const people = (staff: AssignmentOptions["staff"]) =>
  staff.map((p) => ({ value: String(p.id), label: `${p.name || p.email} · ${p.roleName}` }));

function LoadProblem({ error }: { error: Error | null }) {
  return error ? (
    <p className="form-error" role="alert">
      {error.message}
    </p>
  ) : null;
}

function AssignDialog({
  staff,
  clientId,
  onClose,
  onSaved,
}: DialogProps & { clientId: number | undefined }) {
  const choices = useQuery(assignmentChoicesOptions(staff.email));
  const today = businessToday();
  const [client, setClient] = useState(clientId ? String(clientId) : "");
  const [user, setUser] = useState("");
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState("");
  const [primary, setPrimary] = useState(false);
  const [notify, setNotify] = useState(true);
  const [preview, setPreview] = useState(false);
  const person = choices.data?.staff.find((p) => String(p.id) === user);
  const limits = assignmentLimits(person);
  return (
    <AssignmentForm
      title="Assign staff"
      action="Assign"
      done="Staff assigned"
      ready={Boolean(client && person && startsOn)}
      onClose={onClose}
      onSaved={onSaved}
      save={() =>
        createAssignment({
          clientId: Number(client),
          userId: Number(user),
          startsOn,
          endsOn: endsOn || null,
          isPrimary: limits.primary && primary,
          receivesNotifications: limits.notifications && notify,
          canPreview: limits.preview && preview,
        })
      }
    >
      <LoadProblem error={choices.error} />
      <label>
        Client
        <Picker
          required
          value={client}
          onChange={setClient}
          disabled={!choices.data}
          options={(choices.data?.clients ?? []).map((c) => ({
            value: String(c.id),
            label: c.name,
          }))}
        />
      </label>
      <label>
        Staff member
        <Picker
          required
          value={user}
          onChange={setUser}
          disabled={!choices.data}
          options={people(choices.data?.staff ?? [])}
        />
      </label>
      <div className="two-columns">
        <label>
          Starts on
          <DateInput required value={startsOn} onChange={setStartsOn} min={today} />
        </label>
        <label>
          First day without access (optional)
          <DateInput value={endsOn} onChange={setEndsOn} min={addDays(startsOn || today, 1)} />
        </label>
      </div>
      <Check
        label="Primary contact"
        checked={limits.primary && primary}
        disabled={!limits.primary}
        onChange={setPrimary}
      />
      <Check
        label="Receives notifications"
        checked={limits.notifications && notify}
        disabled={!limits.notifications}
        onChange={setNotify}
      />
      <Check
        label="Allow portal preview"
        checked={limits.preview && preview}
        disabled={!limits.preview}
        onChange={setPreview}
      />
      <p className="field-help">
        {person?.readOnly
          ? `${person.roleName} is read-only: no primary contact, notifications or preview.`
          : "A new primary contact replaces the current one. The preview is read-only."}
      </p>
    </AssignmentForm>
  );
}

function EditDialog({ staff, row, onClose, onSaved }: DialogProps & { row: AssignmentRow }) {
  const choices = useQuery(assignmentChoicesOptions(staff.email));
  const today = businessToday();
  const [primary, setPrimary] = useState(row.isPrimary);
  const [notify, setNotify] = useState(row.receivesNotifications);
  const [preview, setPreview] = useState(row.canPreview);
  const [endsOn, setEndsOn] = useState(row.endsOn ?? "");
  const person = choices.data?.staff.find((p) => p.id === row.userId);
  // Inactive people are not offered for new assignments, so they are not in the list.
  const limits =
    choices.data && !person
      ? { primary: true, notifications: true, preview: row.canPreview }
      : assignmentLimits(person);
  const firstEnd = addDays(row.startsOn > today ? row.startsOn : today, 1);
  return (
    <AssignmentForm
      title={`Edit assignment · ${row.staffName}`}
      action="Save"
      done="Assignment saved"
      ready={Boolean(choices.data)}
      onClose={onClose}
      onSaved={onSaved}
      save={() =>
        saveAssignment(row.id, {
          version: row.version,
          isPrimary: limits.primary && primary,
          receivesNotifications: limits.notifications && notify,
          canPreview: limits.preview && preview,
          ...(endsOn !== (row.endsOn ?? "") ? { endsOn: endsOn || null } : {}),
        })
      }
    >
      <LoadProblem error={choices.error} />
      <p>
        {row.roleName} on {row.clientName}, from {when(row.startsOn)}.
      </p>
      <Check
        label="Primary contact"
        checked={limits.primary && primary}
        disabled={!limits.primary}
        onChange={setPrimary}
      />
      <Check
        label="Receives notifications"
        checked={limits.notifications && notify}
        disabled={!limits.notifications}
        onChange={setNotify}
      />
      <Check
        label="Allow portal preview"
        checked={row.previewByRole || (limits.preview && preview)}
        disabled={row.previewByRole || !limits.preview}
        onChange={setPreview}
      />
      {row.previewByRole && (
        <p className="field-help">{row.roleName} can already preview this client.</p>
      )}
      <label>
        First day without access (optional)
        <DateInput value={endsOn} onChange={setEndsOn} min={firstEnd} />
      </label>
    </AssignmentForm>
  );
}

function HandOverDialog({ staff, row, onClose, onSaved }: DialogProps & { row: AssignmentRow }) {
  const choices = useQuery(assignmentChoicesOptions(staff.email));
  const today = businessToday();
  const [user, setUser] = useState("");
  const [on, setOn] = useState(row.startsOn > today ? row.startsOn : today);
  const able = (choices.data?.staff ?? []).filter(
    (p) => p.id !== row.userId && !(row.isPrimary && p.readOnly),
  );
  return (
    <AssignmentForm
      title={`Hand over ${row.clientName}`}
      action="Hand over"
      done={`${row.clientName} handed over`}
      ready={Boolean(user && on)}
      onClose={onClose}
      onSaved={onSaved}
      save={() => handOverAssignment(row.id, { version: row.version, userId: Number(user), on })}
    >
      <LoadProblem error={choices.error} />
      <p>
        {row.staffName}’s access ends and the new person’s access starts on the same day.
        {row.isPrimary && " They also become the primary contact."}
      </p>
      <label>
        New staff member
        <Picker
          required
          value={user}
          onChange={setUser}
          disabled={!choices.data}
          options={people(able)}
        />
      </label>
      <label>
        Takes over on
        <DateInput
          required
          value={on}
          onChange={setOn}
          min={today}
          max={row.endsOn ? addDays(row.endsOn, -1) : undefined}
        />
      </label>
    </AssignmentForm>
  );
}
