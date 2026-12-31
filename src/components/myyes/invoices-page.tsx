"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { ArrowRight, Download, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import { exportInvoice, exportInvoices, invoiceOptions, invoicesOptions } from "@/api/invoices";
import {
  FILTER_LABEL,
  INVOICE_FILTERS,
  invoiceAccess,
  invoiceFilter,
  STATUS_TONE,
  type InvoiceDetail,
} from "@/domain/client-invoices";
import { dateLabel, money, sessionUser } from "@/domain/myyes";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { useDemo } from "./context";
import { Badge, Button, Empty, Modal, PageHeading, Section } from "./primitives";
import { Loaded } from "./use-orders";

const TITLE = "Invoices & Aging";
const SUBTITLE = "A clear view of your billing and outstanding balances.";
const TABS = [
  "Line items",
  "Charge breakdown",
  "Daily detail",
  "Payments",
  "Invoice details",
] as const;

const day = (value: string | null) => (value ? dateLabel(value) : "Unavailable");
const cash = (value: number | null) => (value === null ? "Unavailable" : money(value));

function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** `/portal/invoices`: aging, the ledger and the invoice explorer for the signed-in client. */
export function Invoices() {
  const demo = useDemo();
  if (!demo.preview && !demo.operational) return <Ledger />;
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      <Empty text="Invoices are only shown to the client's own users, not in a staff preview." />
    </>
  );
}

function Ledger() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const access = invoiceAccess(user, false);
  const search = useSearch();
  const navigate = useNavigate();
  const status = invoiceFilter(search.status);
  const show = (change: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...change }) });
  const page = useQuery({
    ...invoicesOptions(user.email, status),
    placeholderData: keepPreviousData,
  });
  const download = useMutation({
    mutationFn: () => exportInvoices(status),
    onSuccess: (file) => {
      saveFile(file, "Invoices.xlsx");
      toast.success("Invoices exported");
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE}>
        {access.export && (
          <Button disabled={download.isPending} onClick={() => download.mutate()}>
            <Download size={15} />
            {download.isPending ? "Exporting…" : "Export Summary"}
          </Button>
        )}
      </PageHeading>
      <div className="scope-toolbar">
        <div>
          <ReceiptText size={15} />
          Scope: Client-wide view
        </div>
        <span className="muted">
          {page.data ? `As of ${dateLabel(page.data.asOf)}` : "Loading invoices"}
        </span>
      </div>
      <Loaded query={page}>
        {(data) => (
          <>
            {!data.companyLinked && (
              <Empty text="This client is not linked to a Snowflake company, so invoices cannot be loaded." />
            )}
            <div className="aging-strip">
              <div className="aging-total">
                <span>Total unpaid</span>
                <strong>{money(data.aging.totalUnpaid)}</strong>
                <small>
                  {data.aging.unpaidCount} unpaid invoice{data.aging.unpaidCount === 1 ? "" : "s"}
                </small>
              </div>
              {[
                ["Current", data.aging.current],
                ["1–30 days", data.aging.days1to30],
                ["31–60 days", data.aging.days31to60],
                ["61–90 days", data.aging.days61to90],
                ["90+ days", data.aging.days90plus],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <span>{label}</span>
                  <strong>{money(Number(value))}</strong>
                </div>
              ))}
            </div>
            <Section
              title="Invoice details"
              action={
                data.aging.pastDueCount ? (
                  <Badge tone="rose">{data.aging.pastDueCount} past due</Badge>
                ) : undefined
              }
            >
              <div className="tabs padded-tabs">
                {INVOICE_FILTERS.map((filter) => (
                  <button
                    key={filter}
                    className={status === filter ? "active" : ""}
                    onClick={() => show({ status: filter === "all" ? undefined : filter })}
                  >
                    {FILTER_LABEL[filter]}
                  </button>
                ))}
              </div>
              {data.invoices.length ? (
                <div className="table-scroll">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Invoice #</th>
                        <th>Invoice date</th>
                        <th>Due date</th>
                        <th>Amount</th>
                        <th>Balance</th>
                        <th>Status</th>
                        <th>Terms</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.invoices.map((row) => (
                        <tr
                          key={row.invoiceNumber}
                          onClick={() => show({ invoice: row.invoiceNumber })}
                        >
                          <td>
                            <button className="table-text-button">{row.invoiceNumber}</button>
                          </td>
                          <td>{day(row.invoiceDate)}</td>
                          <td>{day(row.dueDate)}</td>
                          <td>{money(row.amount)}</td>
                          <td>{cash(row.balance)}</td>
                          <td>
                            <Badge tone={STATUS_TONE[row.status] ?? "neutral"}>{row.status}</Badge>
                          </td>
                          <td>{row.paymentTerms || "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <Empty text="No invoices match this filter." />
              )}
            </Section>
          </>
        )}
      </Loaded>
      {search.invoice && (
        <Explorer
          invoiceNumber={search.invoice}
          email={user.email}
          canExport={access.export}
          canAsk={access.ask}
          onClose={() => show({ invoice: undefined })}
        />
      )}
    </>
  );
}

function Explorer({
  invoiceNumber,
  email,
  canExport,
  canAsk,
  onClose,
}: {
  invoiceNumber: string;
  email: string;
  canExport: boolean;
  canAsk: boolean;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]>("Line items");
  const detail = useQuery(invoiceOptions(email, invoiceNumber));
  const download = useMutation({
    mutationFn: () => exportInvoice(invoiceNumber),
    onSuccess: (file) => {
      saveFile(file, `${invoiceNumber}.xlsx`);
      toast.success("Invoice exported");
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <Modal title={`Invoice #${invoiceNumber}`} open onClose={onClose} wide>
      <Loaded query={detail}>
        {(data) => (
          <>
            <div className="info-grid">
              <div>
                <span>Invoice amount</span>
                <strong>{money(data.header.amount)}</strong>
              </div>
              <div>
                <span>Balance due</span>
                <strong>{cash(data.header.balance)}</strong>
              </div>
              <div>
                <span>Status</span>
                <Badge tone={STATUS_TONE[data.header.status] ?? "neutral"}>
                  {data.header.status}
                </Badge>
              </div>
              <div>
                <span>Terms</span>
                <strong>{data.header.paymentTerms || "—"}</strong>
              </div>
            </div>
            <div className="tabs">
              {TABS.map((name) => (
                <button
                  key={name}
                  className={tab === name ? "active" : ""}
                  onClick={() => setTab(name)}
                >
                  {name}
                </button>
              ))}
            </div>
            <ExplorerTab tab={tab} data={data} />
            <div className="question-actions">
              {canExport && (
                <Button disabled={download.isPending} onClick={() => download.mutate()}>
                  <Download size={15} />
                  {download.isPending ? "Exporting…" : "Export Details"}
                </Button>
              )}
              {canAsk && (
                <Link
                  to="/portal/questions"
                  search={{
                    context_type: "invoice",
                    context_ref: {
                      invoice_number: data.header.invoiceNumber,
                      invoice_date: data.header.invoiceDate,
                      amount: data.header.amount,
                      balance: data.header.balance,
                    },
                  }}
                  className="action action-primary"
                >
                  Ask a billing question
                  <ArrowRight size={15} />
                </Link>
              )}
            </div>
          </>
        )}
      </Loaded>
    </Modal>
  );
}

function ExplorerTab({ tab, data }: { tab: (typeof TABS)[number]; data: InvoiceDetail }) {
  if (tab === "Line items") {
    return (
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Associate</th>
              <th>Week ending</th>
              <th>Job</th>
              <th>Hours</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.items.map((line) => (
              <tr key={line.rowId}>
                <td>{line.employee}</td>
                <td>{day(line.weekEnding)}</td>
                <td>{line.jobTitle || "—"}</td>
                <td>{line.totalHours}</td>
                <td>{money(line.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (tab === "Charge breakdown") {
    return (
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Associate</th>
              <th>Charge</th>
              <th>Units</th>
              <th>Bill rate</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.items.flatMap((line) =>
              line.charges.map((charge, index) => (
                <tr key={`${line.rowId}-${index}`}>
                  <td>{line.employee}</td>
                  <td>{charge.type}</td>
                  <td>
                    {charge.units} {charge.unitKind}
                  </td>
                  <td>{charge.billRate === null ? "—" : money(charge.billRate)}</td>
                  <td>{money(charge.amount)}</td>
                </tr>
              )),
            )}
          </tbody>
        </table>
      </div>
    );
  }
  if (tab === "Daily detail") {
    return data.daily.length ? (
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Associate</th>
              <th>Job</th>
              <th>Hours</th>
              <th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {data.daily.map((row, index) => (
              <tr key={`${row.employee}-${row.date}-${index}`}>
                <td>{day(row.date)}</td>
                <td>{row.employee}</td>
                <td>{row.jobTitle || "—"}</td>
                <td>{row.hours}</td>
                <td>{money(row.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty text="No daily detail is recorded for this invoice." />
    );
  }
  if (tab === "Payments") {
    return data.payments.length ? (
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              <th>Received</th>
              <th>Posted</th>
              <th>Applied</th>
              <th>Balance before</th>
            </tr>
          </thead>
          <tbody>
            {data.payments.map((row, index) => (
              <tr key={`${row.dateReceived}-${index}`}>
                <td>{day(row.dateReceived)}</td>
                <td>{day(row.datePosted)}</td>
                <td>{money(row.amountApplied)}</td>
                <td>{cash(row.balanceBefore)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ) : (
      <Empty text="No payments are recorded for this invoice." />
    );
  }
  return (
    <div className="info-grid">
      <div>
        <span>Customer</span>
        <strong>{data.header.customer || "—"}</strong>
      </div>
      <div>
        <span>Department</span>
        <strong>{data.header.department || "—"}</strong>
      </div>
      <div>
        <span>Invoice date</span>
        <strong>{day(data.header.invoiceDate)}</strong>
      </div>
      <div>
        <span>Due date</span>
        <strong>{day(data.header.dueDate)}</strong>
      </div>
      <div>
        <span>Paid</span>
        <strong>{money(data.header.paid)}</strong>
      </div>
      <div>
        <span>Reconciliation</span>
        <strong>{data.reconciliation.status === "matched" ? "Matched" : "Needs review"}</strong>
      </div>
      {data.financeEntries.map((entry, index) => (
        <div key={`${entry.date}-${index}`}>
          <span>{entry.type || "Finance charge"}</span>
          <strong>{money(entry.amount)}</strong>
        </div>
      ))}
    </div>
  );
}
