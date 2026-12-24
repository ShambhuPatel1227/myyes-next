"use client";

import { responseDue } from "@/domain/response-time";
import { useEffect, useState } from "react";
import { useWorkspace } from "./use-data";
import { SavedViews } from "./extras";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import {
  Search,
  Download,
  Plus,
  ArrowUpDown,
  ArrowRight,
  Star,
  Heart,
  ChevronLeft,
  ChevronRight,
  Users,
  MapPin,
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
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { NOW, type Associate, type Order } from "@/api/mock";
import { dateLabel, money, can, sessionUser } from "@/domain/myyes";
import { requestCapability, sendableKinds } from "@/domain/requests";
import { exportWorkbook } from "@/domain/exports";
import { useDemo } from "./context";
import { useLocationView } from "./use-location";
import {
  PageHeading,
  Button,
  Badge,
  Section,
  Empty,
  Modal,
  PeriodControl,
  Metric,
} from "./primitives";
import { SimpleBar, EndingsChart } from "./charts";
import { toast } from "sonner";
export function Headcount() {
  const data = useWorkspace();
  const search = useSearch();
  const navigate = useNavigate();
  const demo = useDemo();
  const sort = search.sort === "pay";
  const setSort = (v: boolean) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, sort: v ? "pay" : undefined }) });
  const [rows, setRows] = useState(25);
  const [note, setNote] = useState("");
  const [notes, setNotes] = useState<string[]>([]);
  const [request, setRequest] = useState(false);
  const shift = search.shift ?? "All shifts";
  const setShift = (v: string) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, shift: v === "All shifts" ? undefined : v }),
    });
  const user = sessionUser(demo.client);
  const locationView = useLocationView();
  const active = data.associates.filter((a) => a.status === "Active");
  const shifts = [...new Set(active.map((a) => a.shift))].sort();
  const matching = data.associates
    .filter(
      (a) =>
        a.status === "Active" &&
        (!locationView.names || locationView.names.includes(a.location)) &&
        (shift === "All shifts" || a.shift === shift) &&
        (!search.q ||
          `${a.name} ${a.position} ${a.id}`.toLowerCase().includes(search.q.toLowerCase())),
    )
    .sort((a, b) => (sort ? a.name.localeCompare(b.name) : b.start.localeCompare(a.start)));
  const page = Math.max(1, search.page ?? 1);
  const selected = data.associates.find((a) => a.id === search.associate);
  return (
    <>
      <PageHeading title="Headcount" subtitle="The associates behind your staffing program.">
        <SavedViews page="headcount" />
        {can(user, "headcount-export", { preview: demo.preview }) && (
          <Button
            onClick={() =>
              exportWorkbook(
                "Headcount",
                matching.map((a) => ({
                  Associate: a.name,
                  "Bold ID": a.id,
                  "TimeRack ID": `TR-${a.id.slice(2)}`,
                  Position: a.position,
                  Shift: a.shift,
                  "Pay rate": a.pay,
                  "Bill rate": a.bill,
                  "Start date": a.start,
                  Hours: a.hours,
                  Location: a.location,
                })),
                demo.company,
              )
            }
          >
            <Download size={15} />
            Export filtered results
          </Button>
        )}
      </PageHeading>
      <div className="scope-toolbar">
        <div>
          <MapPin size={15} />
          As of Dec 10, 2026 · America/Denver
        </div>
        <Badge tone="green">Live assignment snapshot</Badge>
      </div>
      <div className="summary-banner">
        <div className="summary-icon">
          <Users size={27} />
        </div>
        <div>
          <strong>{matching.length}</strong>
          <span>Associates on assignment</span>
        </div>
        <div className="shift-chips">
          {["All shifts", ...shifts].map((s) => (
            <button key={s} className={shift === s ? "selected" : ""} onClick={() => setShift(s)}>
              {s}
              <b>
                {s === "All shifts"
                  ? active.length
                  : data.associates.filter((a) => a.status === "Active" && a.shift === s).length}
              </b>
            </button>
          ))}
        </div>
      </div>
      <Section
        title="Active associates"
        action={
          <span className="muted">
            {matching.length} matching associates of {active.length}
          </span>
        }
      >
        <div className="table-toolbar">
          <label className="search-field">
            <Search size={16} />
            <input
              placeholder="Search associates, positions or IDs"
              value={search.q ?? ""}
              onChange={(e) =>
                navigate({ to: ".", search: (prev) => ({ ...prev, q: e.target.value, page: 1 }) })
              }
            />
          </label>
          <Button onClick={() => setSort(!sort)}>
            <ArrowUpDown size={15} />
            {sort ? "Name A–Z" : "Start date"}
          </Button>
        </div>
        <div className="table-scroll">
          <table className="data-table">
            <thead>
              <tr>
                <th>Associate</th>
                <th>Position / department</th>
                <th>Shift</th>
                <th>Pay / hr</th>
                <th>Bill / hr</th>
                <th>Start date</th>
                <th>Hours*</th>
                <th>Location</th>
              </tr>
            </thead>
            <tbody>
              {matching.slice((page - 1) * rows, page * rows).map((a, i) => (
                <tr
                  key={a.id}
                  onClick={() =>
                    navigate({ to: ".", search: (prev) => ({ ...prev, associate: a.id }) })
                  }
                >
                  <td>
                    <button className="person-cell" aria-label={`View ${a.name}`}>
                      <span className={`initials initials-${i % 3}`}>
                        {a.name
                          .split(" ")
                          .map((n) => n[0])
                          .join("")}
                      </span>
                      <div>
                        <strong>{a.name}</strong>
                        <small>
                          Bold: {a.id} · TimeRack: {a.id.slice(2)}
                        </small>
                      </div>
                    </button>
                  </td>
                  <td>
                    {a.position}
                    <small>{a.department}</small>
                  </td>
                  <td>
                    <Badge>{a.shift}</Badge>
                  </td>
                  <td>${a.pay.toFixed(2)}</td>
                  <td>${a.bill.toFixed(2)}</td>
                  <td>{dateLabel(a.start)}</td>
                  <td>{a.hours}</td>
                  <td>{a.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {matching.length === 0 && <Empty text="No associates match these filters." />}
        <div className="pagination">
          <label>
            Rows per page{" "}
            <select value={rows} onChange={(e) => setRows(Number(e.target.value))}>
              <option>25</option>
              <option>50</option>
              <option>100</option>
            </select>
          </label>
          <span>
            Page {page} of {Math.max(1, Math.ceil(matching.length / rows))}
          </span>
          <button
            className="icon-button"
            aria-label="Previous page"
            disabled={page === 1}
            onClick={() => navigate({ to: ".", search: (prev) => ({ ...prev, page: page - 1 }) })}
          >
            <ChevronLeft size={16} />
          </button>
          <button
            className="icon-button"
            aria-label="Next page"
            disabled={page >= Math.ceil(matching.length / rows)}
            onClick={() => navigate({ to: ".", search: (prev) => ({ ...prev, page: page + 1 }) })}
          >
            <ChevronRight size={16} />
          </button>
        </div>
      </Section>
      <Sheet
        open={Boolean(selected)}
        onOpenChange={(open) =>
          !open && navigate({ to: ".", search: (prev) => ({ ...prev, associate: undefined }) })
        }
      >
        <SheetContent className="associate-sheet">
          <SheetTitle>{selected?.name}</SheetTitle>
          <SheetDescription>
            {selected?.position} — {selected?.location}
          </SheetDescription>
          {selected && (
            <>
              <div className="associate-profile">
                <span className="avatar large-avatar">
                  {selected.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")}
                </span>
                <Badge tone="green">Active</Badge>
              </div>
              <div className="info-grid">
                {[
                  ["Position", selected.position],
                  ["Department", selected.department],
                  ["Shift", selected.shift],
                  ["Bold ID", selected.id],
                  ["TimeRack ID", selected.id.slice(2)],
                  ["Location", selected.location],
                  ["Start date", dateLabel(selected.start)],
                  ["Billed hours", selected.hours],
                ].map(([k, v]) => (
                  <div key={k}>
                    <span>{k}</span>
                    <strong>{v}</strong>
                  </div>
                ))}
              </div>
              <Button
                disabled={demo.preview}
                onClick={() => {
                  demo.setFavorites(
                    demo.favorites.includes(selected.id)
                      ? demo.favorites.filter((f) => f !== selected.id)
                      : [...demo.favorites, selected.id],
                  );
                }}
              >
                <Heart
                  size={16}
                  fill={demo.favorites.includes(selected.id) ? "currentColor" : "none"}
                />
                {demo.favorites.includes(selected.id) ? "Favorited" : "Add to Favorites"}
              </Button>
              <details className="profile-details">
                <summary>Assignment History</summary>
                <p>
                  {selected.position} · {dateLabel(selected.start)} → Current
                </p>
                <Badge tone="green">Active assignment</Badge>
              </details>
              <h3>Client Rating</h3>
              <div className="rating-placeholder">
                <Star size={20} />
                <div>
                  <strong>No rating yet</strong>
                  <Link to="/portal/ratings">Rate this associate →</Link>
                </div>
              </div>
              <h3>Notes</h3>
              {notes.map((n) => (
                <div className="note" key={n}>
                  <strong>Dana Whitfield · Just now</strong>
                  <p>{n}</p>
                </div>
              ))}
              {can(user, "edit-headcount", { preview: demo.preview }) ? (
                <>
                  <textarea
                    placeholder="Add an associate note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                  <Button
                    disabled={!note.trim()}
                    onClick={() => {
                      setNotes([...notes, note]);
                      setNote("");
                      toast.success("Note saved for this demo session");
                    }}
                  >
                    Save Note
                  </Button>
                </>
              ) : (
                <p className="muted">
                  Your role does not include this action. Ask your portal admin.
                </p>
              )}
              {(demo.preview || demo.operational || sendableKinds(user).length > 0) && (
                <>
                  <h3>Requests</h3>
                  <Button disabled={demo.preview} onClick={() => setRequest(true)}>
                    <Plus size={15} />
                    New Request
                  </Button>
                </>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
      <LinkedRequest kind="Associate request" title="Request an associate change" />
      <RequestModal
        open={request}
        onClose={() => setRequest(false)}
        title="Request an associate change"
        associate={selected?.name ?? ""}
      />
    </>
  );
}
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
