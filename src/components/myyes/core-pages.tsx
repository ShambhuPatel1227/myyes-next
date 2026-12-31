"use client";

import { responseDue } from "@/domain/response-time";
import { useEffect, useState } from "react";
import { useWorkspace } from "./use-data";
import { SavedViews } from "./extras";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import {
  Download,
  ArrowUpDown,
  ArrowRight,
  Users,
  BriefcaseBusiness,
  Check,
  MessageSquare,
  Send,
  Clock,
  Paperclip,
  CalendarDays,
  ArrowUpRight,
  ReceiptText,
} from "lucide-react";
import { NOW, type Associate, type Order } from "@/api/mock";
import { dateLabel, money, can } from "@/domain/myyes";
import { requestCapability } from "@/domain/requests";
import { exportWorkbook } from "@/domain/exports";
import { useDemo } from "./context";
import { PageHeading, Button, Badge, Section, Modal, PeriodControl, Metric } from "./primitives";
import { SimpleBar, EndingsChart } from "./charts";
import { toast } from "sonner";
export function Invoices() {
  const data = useWorkspace();
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const invoice = data.invoices.find((i) => i.id === search.invoice);
  const items = data.invoices.filter(
    (i) =>
      !search.status ||
      search.status === "All" ||
      (search.status === "Open" ? i.balance > 0 : i.status === search.status),
  );
  const total = data.invoices.filter((i) => i.balance > 0).reduce((a, i) => a + i.balance, 0);
  return (
    <>
      <PageHeading
        title="Invoices & Aging"
        subtitle="A clear view of your billing and outstanding balances."
      >
        <SavedViews page="invoices" />
        {can(demo.client, "invoices-export", { preview: demo.preview }) && (
          <Button
            onClick={() =>
              exportWorkbook(
                "Invoices",
                items.map((i) => ({
                  "Invoice #": i.id,
                  "Invoice date": i.date,
                  "Due date": i.due,
                  Amount: i.amount,
                  Balance: i.balance,
                  Status: i.status,
                })),
              )
            }
          >
            <Download size={15} />
            Export Summary
          </Button>
        )}
      </PageHeading>
      <div className="scope-toolbar">
        <div>
          <ReceiptText size={15} />
          Scope: Client-wide view
        </div>
        <span className="muted">Last refreshed Dec 10, 2026 · 8:42 AM MT</span>
      </div>
      <div className="aging-strip">
        <div className="aging-total">
          <span>Total unpaid</span>
          <strong>{money(total)}</strong>
          <small>11 unpaid invoices</small>
        </div>
        {[
          ["Current", 43630],
          ["1–30 days", 21052],
          ["31–60 days", 17546],
          ["61–90 days", 8535],
          ["90+ days", 7850],
        ].map(([s, n]) => (
          <div key={s}>
            <span>{s}</span>
            <strong>{money(Number(n))}</strong>
          </div>
        ))}
      </div>
      <Section title="Invoice details" action={<Badge tone="rose">6 past due</Badge>}>
        <div className="tabs padded-tabs">
          {["All", "Open", "Past Due", "Paid"].map((s) => (
            <button
              key={s}
              className={(search.status ?? "All") === s ? "active" : ""}
              onClick={() => navigate({ to: ".", search: (prev) => ({ ...prev, status: s }) })}
            >
              {s}
            </button>
          ))}
        </div>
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
              {items.slice(0, 25).map((i) => (
                <tr
                  key={i.id}
                  onClick={() =>
                    navigate({ to: ".", search: (prev) => ({ ...prev, invoice: i.id }) })
                  }
                >
                  <td>
                    <button className="table-text-button">{i.id}</button>
                  </td>
                  <td>{dateLabel(i.date)}</td>
                  <td>{i.due === "Unavailable" ? "Unavailable" : dateLabel(i.due)}</td>
                  <td>{money(i.amount)}</td>
                  <td>{money(i.balance)}</td>
                  <td>
                    <Badge
                      tone={
                        i.status === "Paid" ? "green" : i.status === "Past Due" ? "rose" : "neutral"
                      }
                    >
                      {i.status}
                    </Badge>
                  </td>
                  <td>Net 30</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
      <Modal
        title={`Invoice #${invoice?.id ?? ""}`}
        open={Boolean(invoice)}
        onClose={() => navigate({ to: ".", search: (prev) => ({ ...prev, invoice: undefined }) })}
        wide
      >
        {invoice && (
          <>
            <div className="info-grid">
              <div>
                <span>Invoice amount</span>
                <strong>{money(invoice.amount)}</strong>
              </div>
              <div>
                <span>Balance due</span>
                <strong>{money(invoice.balance)}</strong>
              </div>
              <div>
                <span>Status</span>
                <Badge tone="amber">{invoice.status}</Badge>
              </div>
              <div>
                <span>Terms</span>
                <strong>Net 30</strong>
              </div>
            </div>
            <div className="tabs">
              <button className="active">Invoice details</button>
            </div>
            <p>Line items and payment reconciliation are unavailable in this first demo view.</p>
            {can(demo.client, "questions") && (
              <Link
                to="/portal/questions"
                search={{
                  context_type: "invoice",
                  context_ref: {
                    invoice_number: invoice.id,
                    invoice_date: invoice.date,
                    amount: invoice.amount,
                    balance: invoice.balance,
                  },
                }}
                className="action action-primary"
              >
                Ask a billing question
                <ArrowRight size={15} />
              </Link>
            )}
          </>
        )}
      </Modal>
    </>
  );
}
/** Opens the request form when a page is reached from "New request" (`?new_request=1`). */
export function LinkedRequest({ kind, title }: { kind: string; title: string }) {
  const search = useSearch();
  const navigate = useNavigate();
  const demo = useDemo();
  return (
    <RequestModal
      open={
        Boolean(search.new_request) &&
        !demo.preview &&
        (demo.operational || can(demo.client, requestCapability(kind)))
      }
      kind={kind}
      title={title}
      onClose={() =>
        navigate({
          to: ".",
          search: (prev) => ({ ...prev, new_request: undefined }),
          replace: true,
        })
      }
    />
  );
}
export function RequestModal({
  open,
  onClose,
  title,
  kind = "Question",
  associate = "",
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  kind?: string;
  associate?: string;
}) {
  const demo = useDemo();
  const navigate = useNavigate();
  const canOrder = can(demo.client, "write", { preview: demo.preview });
  const kinds = ["Question", "Associate request", "Named workers"].filter(
    (k) => demo.preview || demo.operational || can(demo.client, requestCapability(k)),
  );
  const [picked, setType] = useState(kind);
  const type = kinds.includes(picked) ? picked : (kinds[0] ?? picked);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  return (
    <Modal title={title} open={open} onClose={onClose}>
      <form
        className="form-grid"
        onSubmit={(e) => {
          e.preventDefault();
          if (!kinds.includes(type)) return;
          const id = `${type === "Associate request" ? "AR" : type === "Named workers" ? "WR" : "Q"}-${1062 + demo.tickets.length}`;
          demo.setTickets([
            {
              id,
              subject: subject || `${associate} — ${type}`,
              kind: type,
              status: "Received",
              date: "Dec 10, 2026",
              message,
              author: demo.client?.name ?? "Dana Whitfield",
              client: demo.company,
              priority: "normal",
              assignee: "",
              opened: NOW,
              due: responseDue(NOW),
              version: 1,
              events: [],
              ...(type === "Named workers" ? { workers: [{ name: associate || "River S." }] } : {}),
            },
            ...demo.tickets,
          ]);
          demo.notify(
            "staff",
            demo.company,
            `New ${type.toLowerCase()} ${id}: ${subject || type}`,
            id,
          );
          demo.log("client", "ticket.create", id, { kind: type });
          toast.success(`Request submitted · ${id} (demo session)`);
          setSubject("");
          setMessage("");
          onClose();
        }}
      >
        <label>
          Request type
          <select
            value={type}
            onChange={(e) => {
              if (e.target.value === "New order") {
                onClose();
                navigate({ to: "/portal/orders/new" });
                return;
              }
              setType(e.target.value);
            }}
          >
            {kinds.includes("Question") && <option>Question</option>}
            {canOrder && <option>New order</option>}
            {kinds.includes("Associate request") && <option>Associate request</option>}
            {kinds.includes("Named workers") && <option>Named workers</option>}
          </select>
        </label>
        <label>
          Subject*
          <input
            required
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            placeholder={associate ? `${associate} — schedule change` : "How can we help?"}
          />
        </label>
        {type === "Associate request" && (
          <>
            <label>
              Change type
              <select>
                <option>Schedule Change</option>
                <option>Shift Transfer</option>
                <option>Performance Issue</option>
                <option>Attendance Issue</option>
                <option>Removal Request</option>
                <option>Rate Adjustment</option>
                <option>Extension</option>
                <option>Conversion to Hire</option>
                <option>Other</option>
              </select>
            </label>
            <label>
              Effective date*
              <input type="date" required />
            </label>
          </>
        )}
        <label>
          {type === "Question" ? "Category" : "Priority"}
          <select>
            {(type === "Question"
              ? ["General", "Billing", "Headcount", "Orders", "Staffing Request", "Wages"]
              : ["Normal", "High", "Urgent"]
            ).map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </label>
        <label>
          Details*
          <textarea
            required
            maxLength={2000}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Share the details your YES team should know."
          />
        </label>
        <p className="muted">This demo adds the request to your inbox. No email is sent.</p>
        <div className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button primary type="submit">
            <Send size={15} />
            Submit request
          </Button>
        </div>
      </form>
    </Modal>
  );
}
export function Terminations() {
  return (
    <>
      <PageHeading
        title="Terminations"
        subtitle="Understand associate endings and workforce movement."
      >
        <SavedViews page="terms" />
        <PeriodControl />
      </PageHeading>
      <div className="metrics-grid four">
        <Metric
          title="Associate endings"
          value={8}
          trend="One row per associate"
          icon={<Users size={16} />}
        />
        <Metric title="Converted" value={2} trend="Client payroll" icon={<Check size={16} />} />
        <Metric
          title="Average tenure"
          value="96 days"
          trend="At assignment end"
          icon={<CalendarDays size={16} />}
        />
        <Metric
          title="Turnover"
          value="3.7%"
          trend="Excludes conversions"
          icon={<ArrowUpDown size={16} />}
        />
      </div>
      <div className="two-columns">
        <Section title="Associate endings by month" subtitle="Current month is partial">
          <EndingsChart />
        </Section>
        <Section title="Endings by category">
          <SimpleBar
            data={[
              { name: "Converted", value: 2 },
              { name: "Complete", value: 1 },
              { name: "Involuntary", value: 2 },
              { name: "Voluntary", value: 3 },
              { name: "Other", value: 0 },
            ]}
          />
        </Section>
      </div>
      <Section title="Termination details">
        <p className="panel-note">
          Each associate is counted once. The latest assignment ending takes precedence.
        </p>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Associate</th>
                <th>Position</th>
                <th>End date</th>
                <th>Tenure</th>
                <th>Category</th>
                <th>Reason</th>
              </tr>
            </thead>
            <tbody>
              {[
                "Emma Torres",
                "Liam Anderson",
                "Charlotte Baker",
                "Oliver Lewis",
                "Ava Green",
                "William Clark",
                "Sophia King",
                "Jackson Scott",
              ].map((n, i) => (
                <tr key={n}>
                  <td>
                    <strong>{n}</strong>
                    <small>B-{104410 + i}</small>
                  </td>
                  <td>{i % 2 ? "Packer" : "Machine Operator"}</td>
                  <td>Dec {9 - i}, 2026</td>
                  <td>{34 + i * 17} days</td>
                  <td>
                    <Badge tone={i < 2 ? "green" : "neutral"}>
                      {i < 2 ? "Converted" : i < 5 ? "Voluntary" : "Involuntary"}
                    </Badge>
                  </td>
                  <td>
                    {i < 2
                      ? "Converted - Client Payroll"
                      : i < 5
                        ? "Personal reasons"
                        : "Attendance"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
export function FillActivity() {
  return (
    <>
      <PageHeading title="Fill Activity" subtitle="See how your open positions become placements.">
        <PeriodControl />
      </PageHeading>
      <div className="metrics-grid four">
        <Metric
          title="Fills this period"
          value={19}
          trend="▲ 26.7% · Prior: 15"
          icon={<Check size={16} />}
        />
        <Metric
          title="Quick fill rate"
          value="68.4%"
          trend="Within 14 days, one batch"
          icon={<Clock size={16} />}
        />
        <Metric
          title="Standing orders"
          value={3}
          trend="TTF over 180 days"
          icon={<BriefcaseBusiness size={16} />}
        />
        <Metric
          title="Average fills / week"
          value="9.5"
          trend="Current reporting period"
          icon={<Users size={16} />}
        />
      </div>
      <Section title="Weekly fill activity" subtitle="Last 12 weeks">
        <SimpleBar
          data={Array.from({ length: 12 }, (_, i) => ({
            name: `W${i + 37}`,
            value: [8, 12, 7, 10, 14, 9, 13, 11, 15, 10, 12, 7][i] ?? 0,
          }))}
        />
      </Section>
      <Section title="Standing orders">
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Job title</th>
                <th>Date opened</th>
                <th>Total fills</th>
                <th>Last fill</th>
                <th>Batches</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {["Machine Operator", "Packer", "Material Handler"].map((p, i) => (
                <tr key={p}>
                  <td>{p}</td>
                  <td>Mar {2 + i}, 2026</td>
                  <td>{24 + i * 6}</td>
                  <td>Dec {8 - i}, 2026</td>
                  <td>{4 + i}</td>
                  <td>
                    <Badge tone="green">Active</Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>
    </>
  );
}
