"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  accessReviewKey,
  accessReviewOptions,
  exportAccessReview,
  saveAccessFinding,
} from "@/api/access-review";
import {
  DISPLAY_STATUS,
  filterAccessReview,
  FLAG_LABEL,
  KIND,
  REVIEW_STATUS,
  RISK,
  type AccessReviewFilters,
  type AccessReviewReport,
  type AccessReviewRow,
  type ReviewStatus,
} from "@/domain/access-review";
import { can, type User } from "@/domain/myyes";
import { Link } from "@/lib/navigation";
import { AdminHeading, Choose, DataTable, Kpis, download, useFilters, when } from "./admin-ui";
import { SearchInput } from "./controls";
import { useDemo } from "./context";
import { Badge, Button, Section } from "./primitives";
import { Loaded } from "./use-orders";

/** `/admin/access-review`: a read-only inventory of portal users and staff. */
export function AdminAccessReview() {
  const { staff } = useDemo();
  return staff ? <AccessReview staff={staff} /> : null;
}

function AccessReview({ staff }: { staff: User }) {
  const cache = useQueryClient();
  const report = useQuery(accessReviewOptions(staff.email));
  const refresh = () => {
    void cache.invalidateQueries({ queryKey: accessReviewKey(staff.email) });
  };
  const exportCsv = useMutation({
    mutationFn: exportAccessReview,
    onSuccess: (file) => {
      download("myyes-access-review.csv", file);
      toast.success("Access review exported");
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <AdminHeading
        title="Access Review"
        purpose="Accounts that should be checked before they keep their access."
        about="This page lists client users and staff in your scope, with flags from invite age, sign-in history, page access and assignments. Saving a review status and note does not deactivate anyone, end a session or change access. If the flags change, the finding opens again. Needs View users."
      >
        <Button
          busy={exportCsv.isPending}
          disabled={exportCsv.isPending}
          onClick={() => exportCsv.mutate()}
        >
          <Download size={15} />
          Export CSV
        </Button>
      </AdminHeading>
      <Loaded query={report}>
        {(data) => (
          <Report
            data={data}
            staff={staff}
            busy={report.isFetching}
            onRefresh={() => void report.refetch()}
            onSaved={refresh}
          />
        )}
      </Loaded>
    </>
  );
}

function Report({
  data,
  staff,
  busy,
  onRefresh,
  onSaved,
}: {
  data: AccessReviewReport;
  staff: User;
  busy: boolean;
  onRefresh: () => void;
  onSaved: () => void;
}) {
  const [f, set] = useFilters();
  const filter = (patch: AccessReviewFilters) => set({ ...patch, page: undefined });
  const only = (patch: AccessReviewFilters) =>
    filter({
      kind: undefined,
      risk: undefined,
      action: undefined,
      status: undefined,
      q: undefined,
      ...patch,
    });
  const rows = filterAccessReview(data.rows, f);
  const { summary } = data;
  useEffect(() => {
    if (!f.kind && !f.risk && !f.action && !f.status) return;
    document.querySelector('[aria-label="Access review"]')?.scrollIntoView({ block: "start" });
  }, [f.kind, f.risk, f.action, f.status]);
  return (
    <>
      <Kpis
        items={[
          {
            label: "Users Needing Review",
            value: summary.usersNeedingReview,
            tone: summary.usersNeedingReview ? "amber" : "plain",
            onClick: () => only({ kind: "portal_user", risk: "attention" }),
          },
          {
            label: "Expired Invites",
            value: summary.expiredInvites,
            tone: summary.expiredInvites ? "rose" : "plain",
            onClick: () => only({ action: "expired_invites" }),
          },
          {
            label: "Open Findings",
            value: summary.openFindings,
            tone: summary.openFindings ? "amber" : "plain",
            onClick: () => only({ risk: "attention", status: "open" }),
          },
          {
            label: "Staff Review",
            value: summary.staffNeedingReview,
            tone: summary.staffNeedingReview ? "amber" : "plain",
            onClick: () => only({ kind: "staff_profile", risk: "attention" }),
          },
        ]}
      />
      <Section
        title="Access Review"
        subtitle={`${summary.portalUsers} portal users, ${summary.staffProfiles} staff · Updated ${when(data.generatedAt)}`}
        action={
          <Button busy={busy} disabled={busy} onClick={onRefresh}>
            <RefreshCw size={15} />
            Refresh
          </Button>
        }
      >
        <div className="table-toolbar assignment-filters">
          <SearchInput
            label="Search access review"
            placeholder="Search name, email or client"
            value={f.q ?? ""}
            onChange={(q) => filter({ q })}
          />
          <Choose
            label="Kind"
            value={f.kind ?? ""}
            onChange={(kind) => filter({ kind })}
            options={[
              ["", "All records"],
              ["portal_user", "Portal users"],
              ["staff_profile", "Staff"],
            ]}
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
            label="Signal"
            value={f.action ?? ""}
            onChange={(action) => filter({ action })}
            options={[
              ["", "All signals"],
              ["needs_review", "Needs review"],
              ["expired_invites", "Expired invites"],
              ["staff_elevated", "Staff elevated"],
              ["inactive", "Inactive"],
              ["no_assignments", "No client assignments"],
            ]}
          />
          <Choose
            label="Review status"
            value={f.status ?? ""}
            onChange={(status) => filter({ status })}
            options={[
              ["", "All review status"],
              ...Object.entries(REVIEW_STATUS).map(
                ([value, label]) => [value, label] as [string, string],
              ),
            ]}
          />
        </div>
        <DataTable
          label="Access review"
          actions
          empty={
            f.kind === "portal_user" && f.risk === "attention"
              ? "No portal users need review."
              : "No matching access records."
          }
          head={[
            "Risk",
            "Type",
            "Name / Email",
            "Client / Scope",
            "Role",
            "Status",
            "Evidence",
            "Flags",
            "Review",
          ]}
          rows={rows.map((row) => ({
            key: row.findingKey,
            cells: [
              <Badge key="risk" tone={RISK[row.risk][1]}>
                {RISK[row.risk][0]}
              </Badge>,
              KIND[row.kind],
              <span key="who">
                <strong>{row.name || "(no name)"}</strong>
                <small>{row.email}</small>
              </span>,
              row.kind === "portal_user" && row.clientId && can(staff, "clients") ? (
                <Link key="scope" to="/admin/clients" search={{ client: String(row.clientId) }}>
                  {row.clientName}
                </Link>
              ) : (
                row.scope || row.clientName
              ),
              row.role,
              DISPLAY_STATUS[row.status],
              <span key="evidence" className="muted">
                {row.kind === "staff_profile"
                  ? `${row.lastLoginAt ? `Last login ${when(row.lastLoginAt, false)}` : "Never signed in"} · ${row.scope || "No assignments"}`
                  : `${row.lastLoginAt ? `Last login ${when(row.lastLoginAt, false)}` : "Never signed in"} · Sessions: ${row.activeSessions ?? 0} · Page access: ${row.pageAccess || "default"}`}
              </span>,
              row.flags.length ? (
                <span key="flags" className="flag-wrap">
                  {row.flags.map((flag) => (
                    <Badge key={flag} tone="amber">
                      {FLAG_LABEL[flag]}
                    </Badge>
                  ))}
                </span>
              ) : (
                "None"
              ),
              <ReviewCell key={row.findingKey} row={row} onSaved={onSaved} />,
            ],
          }))}
        />
        <p className="muted">{rows.length} rows</p>
      </Section>
    </>
  );
}

function ReviewCell({ row, onSaved }: { row: AccessReviewRow; onSaved: () => void }) {
  const [status, setStatus] = useState<ReviewStatus>(row.reviewStatus);
  const [note, setNote] = useState(row.reviewNote);
  const save = useMutation({
    mutationFn: () => saveAccessFinding({ findingKey: row.findingKey, status, note }),
    onSuccess: () => {
      toast.success("Access review finding saved");
      onSaved();
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <div className="review-cell">
      <select
        aria-label="Review status"
        value={status}
        onChange={(e) => setStatus(e.target.value as ReviewStatus)}
      >
        {Object.entries(REVIEW_STATUS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
      <input
        aria-label="Review note"
        maxLength={1000}
        placeholder="Review note..."
        value={note}
        onChange={(e) => setNote(e.target.value)}
      />
      <Button busy={save.isPending} disabled={save.isPending} onClick={() => save.mutate()}>
        Save
      </Button>
      {row.reviewedAt && (
        <small>
          {row.reviewerEmail}
          <br />
          {when(row.reviewedAt)}
        </small>
      )}
    </div>
  );
}
