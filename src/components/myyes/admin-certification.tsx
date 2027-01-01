"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Download, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { certificationReportOptions, exportCertification } from "@/api/staff-certification";
import {
  filterCertification,
  FLAG_LABEL,
  RISK,
  type CertificationFilters,
  type CertificationReport,
} from "@/domain/staff-certification";
import type { User } from "@/domain/myyes";
import { AdminHeading, Choose, DataTable, Kpis, download, useFilters, when } from "./admin-ui";
import { SearchInput } from "./controls";
import { useDemo } from "./context";
import { Badge, Button, Section } from "./primitives";
import { Loaded } from "./use-orders";

/** `/admin/certification`: a read-only inventory of staff identities. */
export function AdminCertification() {
  const { staff } = useDemo();
  return staff ? <Certification staff={staff} /> : null;
}

function Certification({ staff }: { staff: User }) {
  const report = useQuery(certificationReportOptions(staff.email));
  const exportCsv = useMutation({
    mutationFn: exportCertification,
    onSuccess: (file) => {
      download("myyes-staff-certification.csv", file);
      toast.success("Staff certification exported");
    },
    onError: (e) => toast.error(e.message),
  });
  return (
    <>
      <AdminHeading
        title="Staff Certification Inventory"
        purpose="Every staff identity with its role, scope and sessions, ready to certify."
        about="This is a read-only inventory. Elevated means the identity matched an elevated-permission review rule, not a violation count. Refresh, filters and CSV export are the only controls; the recommended disposition is advisory. Nothing is certified, ended or changed from this page. Every staff identity is one account, so missing-profile rows do not appear."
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
          <Report data={data} busy={report.isFetching} onRefresh={() => void report.refetch()} />
        )}
      </Loaded>
    </>
  );
}

function Report({
  data,
  busy,
  onRefresh,
}: {
  data: CertificationReport;
  busy: boolean;
  onRefresh: () => void;
}) {
  const [f, set] = useFilters();
  const filter = (patch: CertificationFilters) => set({ ...patch, page: undefined });
  const only = (patch: CertificationFilters) =>
    filter({ risk: undefined, action: undefined, q: undefined, ...patch });
  const rows = filterCertification(data.rows, f);
  const { summary } = data;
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
            label: "Missing Profiles",
            value: summary.missingProfiles,
          },
          {
            label: "Inactive + Assigned",
            value: summary.inactiveWithAssignments,
            tone: summary.inactiveWithAssignments ? "rose" : "plain",
            onClick: () => only({ action: "inactive_profile_with_assignments" }),
          },
          {
            label: "Elevated",
            value: summary.elevated,
            onClick: () => only({ action: "elevated_permissions" }),
          },
        ]}
      />
      <Section
        title="Staff identities"
        subtitle={`${summary.totalIdentities} staff identities · Updated ${when(data.generatedAt)}`}
        action={
          <Button busy={busy} disabled={busy} onClick={onRefresh}>
            <RefreshCw size={15} />
            Refresh
          </Button>
        }
      >
        <div className="table-toolbar assignment-filters">
          <SearchInput
            label="Search staff certification"
            placeholder="Search staff, email or client"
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
            label="Signal"
            value={f.action ?? ""}
            onChange={(action) => filter({ action })}
            options={[
              ["", "All signals"],
              ["inactive_profile_with_assignments", "Inactive + assigned"],
              ["elevated_permissions", "Elevated"],
              ["missing_scope", "No assignments"],
              ["inactive_staff_profile", "Inactive"],
            ]}
          />
        </div>
        <DataTable
          label="Staff certification inventory"
          empty="No matching staff identities."
          head={[
            "Risk",
            "Identity",
            "Role / Status",
            "Scope",
            "Sessions",
            "Flags",
            "Recommended Disposition",
          ]}
          rows={rows.map((row) => ({
            key: String(row.userId),
            cells: [
              <Badge key="risk" tone={RISK[row.risk][1]}>
                {RISK[row.risk][0]}
              </Badge>,
              <span key="who">
                <strong>{row.name || "(unnamed)"}</strong>
                <small>{row.email}</small>
              </span>,
              <span key="role">
                <strong>{row.role}</strong>
                <small>{row.status === "active" ? "Active" : "Inactive"}</small>
              </span>,
              row.scope,
              `${row.activeSessions} session${row.activeSessions === 1 ? "" : "s"}`,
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
              row.disposition,
            ],
          }))}
        />
        <p className="muted">{rows.length} rows</p>
      </Section>
    </>
  );
}
