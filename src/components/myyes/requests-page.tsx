"use client";

import { useEffect, useState } from "react";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { ChevronLeft, ChevronRight, Clock, Plus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { NOW, type Ticket } from "@/api/mock";
import { sessionUser, can, dateLabel } from "@/domain/myyes";
import {
  KIND_FEATURE,
  PAGE_SIZE,
  REQUEST_VIEWS,
  WORKER_OUTCOME_LABELS,
  applyReply,
  canReplyTo,
  normalizeQuery,
  originalFields,
  primaryLink,
  replacementLink,
  replyCopy,
  sourceLink,
  visibleRequests,
} from "@/domain/requests";
import { jobNo } from "@/domain/job-orders";
import { WAITING, reachedYes } from "@/domain/approvals";
import { ApprovalPanel } from "./approvals";
import { useDemo } from "./context";
import { Badge, Button, Empty, PageHeading } from "./primitives";
import { useLocationView, useSiteScope } from "./use-location";

const tone = (status: string) =>
  status === "Needs your reply" || status === WAITING
    ? "amber"
    : ["Closed", "Resolved", "Intake closed"].includes(status)
      ? "green"
      : "neutral";
const initials = (name: string) =>
  name
    .split(" ")
    .map((n) => n[0])
    .join("");
const timeLabel = (iso: string | undefined) =>
  iso
    ? new Intl.DateTimeFormat("en-US", {
        hour: "numeric",
        minute: "2-digit",
        timeZone: "America/Denver",
      }).format(new Date(iso)) + " MT"
    : "";

/** Client Requests & Questions: the user's own requests, with replies and request links. */
export function Requests() {
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const view = useLocationView();
  const user = sessionUser(demo.client);
  const me = user.name;
  const client = demo.db.clients.find((c) => c.name === demo.company);
  const kinds = Object.entries(KIND_FEATURE)
    .filter(
      ([, f]) => (user.platformRole || !client || client.features.includes(f)) && can(user, f),
    )
    .map(([k]) => k);
  const canOrder = can(user, "write", { preview: demo.preview });
  const showScope = can(user, "manage") && !demo.preview && kinds.includes("New order");
  const scope = showScope && search.scope === "company" ? "company" : "mine";
  const approver = can(user, "manage", { preview: demo.preview });
  const base = {
    company: demo.company,
    me,
    kinds,
    scope,
    sites: useSiteScope(),
    approver,
  } as const;
  const all = visibleRequests(demo.tickets, base);
  const list = visibleRequests(demo.tickets, { ...base, view: search.view, q: search.q });
  const pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, Number(search.page) || 1), pages);
  const shown = list.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const ticket = all.find((t) => t.id === search.ticket);
  const set = (patch: Record<string, string | number | undefined>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }) });
  useEffect(() => {
    // Desktop with no query string: open the first request.
    if (search.ticket || Object.keys(search).length || window.innerWidth < 761 || !list[0]) return;
    navigate({ to: ".", search: { ticket: list[0].id }, replace: true });
  }, [search, list, navigate]);
  const canRequest = !demo.preview && can(user, "new-request");
  return (
    <>
      <PageHeading
        title="Requests & Questions"
        subtitle="One place for every conversation with YES."
      >
        {!demo.preview && canRequest && (
          <Link
            className="action action-primary"
            to="/portal/requests/new"
            search={view.selected ? { location: view.selected } : {}}
          >
            <Plus size={16} />
            New request
          </Link>
        )}
      </PageHeading>
      <div className="inbox">
        <div className="inbox-list">
          <form
            className="request-search"
            onSubmit={(e) => {
              e.preventDefault();
              const q = normalizeQuery(String(new FormData(e.currentTarget).get("q") ?? ""));
              set({ q: q || undefined, page: undefined });
            }}
          >
            {showScope && (
              <label className="request-scope">
                <span>Visibility</span>
                <select
                  name="scope"
                  value={scope}
                  onChange={(e) =>
                    set({
                      scope: e.target.value === "company" ? "company" : undefined,
                      page: undefined,
                    })
                  }
                >
                  <option value="mine">Submitted by me</option>
                  <option value="company">Company orders</option>
                </select>
              </label>
            )}
            <label className="search-field">
              <Search size={16} />
              <span className="sr-only">Search by subject or number</span>
              <input
                key={search.q ?? ""}
                name="q"
                type="search"
                maxLength={120}
                placeholder="Search by subject or number"
                defaultValue={search.q ?? ""}
              />
            </label>
            <Button type="submit">Apply</Button>
          </form>
          <nav className="tabs" aria-label="Filter requests">
            {REQUEST_VIEWS.map(([v, label]) => (
              <button
                key={v}
                className={(search.view ?? "all") === v ? "active" : ""}
                aria-current={(search.view ?? "all") === v ? "page" : undefined}
                onClick={() => set({ view: v === "all" ? undefined : v, page: undefined })}
              >
                {label}
              </button>
            ))}
          </nav>
          {shown.map((t) => (
            <button
              className={`inbox-item ${ticket?.id === t.id ? "selected" : ""}`}
              key={t.id}
              onClick={() => set({ ticket: t.id, tab: undefined })}
            >
              <div>
                <small>
                  {t.id} · {t.kind}
                </small>
                <small>{t.date.split(",")[0]}</small>
              </div>
              <strong>{t.subject}</strong>
              <p>{t.message}</p>
              <Badge tone={tone(t.status)}>{t.status}</Badge>
            </button>
          ))}
          {list.length === 0 && <Empty text="No requests match this view." />}
          {pages > 1 && (
            <div className="pagination" aria-label="Request pages">
              <button
                className="icon-button"
                aria-label="Previous"
                disabled={page === 1}
                onClick={() => set({ page: page - 1 })}
              >
                <ChevronLeft size={16} />
              </button>
              <span>
                Page {page} of {pages}
              </span>
              <button
                className="icon-button"
                aria-label="Next"
                disabled={page >= pages}
                onClick={() => set({ page: page + 1 })}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          )}
        </div>
        <div className="inbox-detail">
          {ticket ? (
            <RequestDetail ticket={ticket} scope={scope} canOrder={canOrder} />
          ) : (
            <Empty
              text={
                search.ticket ? "Ticket not found." : "Select a request to view the conversation."
              }
            />
          )}
        </div>
      </div>
    </>
  );
}

function RequestDetail({
  ticket,
  scope,
  canOrder,
}: {
  ticket: Ticket;
  scope: "mine" | "company";
  canOrder: boolean;
}) {
  const demo = useDemo();
  const search = useSearch();
  const navigate = useNavigate();
  const user = sessionUser(demo.client);
  const [problem, setProblem] = useState("");
  const [message, setMessage] = useState("");
  useEffect(() => {
    setProblem("");
    setMessage("");
  }, [ticket.id]);
  const canReply =
    can(user, "reply") && canReplyTo(ticket, { me: user.name, preview: demo.preview, scope });
  const tab = search.tab === "conversation" ? "conversation" : "overview";
  const publicEvents = (ticket.events ?? []).filter((e) => e.public);
  const setTab = (t: string) =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, tab: t === "conversation" ? "conversation" : undefined }),
    });
  const copy = replyCopy(ticket);
  const links = [
    sourceLink(ticket),
    ...(ticket.orderNumber && !ticket.headcount
      ? [
          {
            label: "View order tracker →",
            to: `/portal/orders/${jobNo(ticket.orderNumber)}`,
          },
        ]
      : []),
    ...[replacementLink(ticket, demo.tickets, { canReply, canOrder })].filter(
      (x): x is NonNullable<typeof x> => Boolean(x),
    ),
  ];
  return (
    <>
      <div className="inbox-detail-heading">
        <span className="eyebrow">
          {ticket.id} · {ticket.kind}
        </span>
        <h2>{ticket.subject}</h2>
        <Badge tone={tone(ticket.status)}>{ticket.status}</Badge>
      </div>
      <div className="tabs" role="tablist" aria-label="Request views">
        <button
          role="tab"
          aria-selected={tab === "overview"}
          className={tab === "overview" ? "active" : ""}
          onClick={() => setTab("overview")}
        >
          Overview
        </button>
        <button
          role="tab"
          aria-selected={tab === "conversation"}
          className={tab === "conversation" ? "active" : ""}
          onClick={() => setTab("conversation")}
        >
          Conversation · {1 + publicEvents.length}
        </button>
      </div>
      {tab === "overview" ? (
        <div className="request-overview">
          <ApprovalPanel key={ticket.id} ticket={ticket} />
          <dl className="request-facts">
            <div>
              <dt>Status</dt>
              <dd>{ticket.status}</dd>
            </div>
            <div>
              <dt>Submitted</dt>
              <dd>
                {ticket.date} by {ticket.author}
              </dd>
            </div>
            {ticket.location && (
              <div>
                <dt>Location</dt>
                <dd>{ticket.location}</dd>
              </div>
            )}
            {ticket.orderNumber && (
              <div>
                <dt>Requisition</dt>
                <dd>{jobNo(ticket.orderNumber)}</dd>
              </div>
            )}
          </dl>
          <Button primary onClick={() => setTab("conversation")}>
            {primaryLink(ticket, canReply)}
          </Button>
          <div className="request-links">
            {links.map((l) => (
              <Link key={l.label} to={l.to} search={l.search ?? {}}>
                {l.label}
              </Link>
            ))}
          </div>
          {ticket.workers?.length ? (
            <div className="worker-outcomes">
              <h3>Requested workers</h3>
              {ticket.workers.map((w) => (
                <div key={w.name}>
                  <span>{w.name}</span>
                  <Badge>{WORKER_OUTCOME_LABELS[w.outcome ?? "requested"]}</Badge>
                </div>
              ))}
            </div>
          ) : null}
          <details className="original-submission">
            <summary>Original submission</summary>
            <dl>
              {originalFields(ticket).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </details>
        </div>
      ) : (
        <>
          <div className="conversation">
            <div className="conversation-event">
              <Clock size={12} />
              Request received · {ticket.opened ? dateLabel(ticket.opened) : ticket.date} ·
              America/Denver
            </div>
            <div className="message">
              <span className="avatar avatar-small">{initials(ticket.author)}</span>
              <div>
                <div>
                  <strong>{ticket.author}</strong>
                  <small>{timeLabel(ticket.opened)}</small>
                </div>
                <p>{ticket.message || "No details were added."}</p>
              </div>
            </div>
            {publicEvents.map((e, i) => (
              <div className={`message ${e.staff ? "yes-message" : ""}`} key={i}>
                <span className="avatar avatar-small">{initials(e.by)}</span>
                <div>
                  <div>
                    <strong>
                      {e.by} {e.staff && <Badge tone="green">YES</Badge>}
                      {e.type !== "Reply" ? ` · ${e.type}` : ""}
                    </strong>
                    <small>{timeLabel(e.at)}</small>
                  </div>
                  <p>{e.text}</p>
                </div>
              </div>
            ))}
          </div>
          {canReply ? (
            <form
              className="reply-form"
              onSubmit={(e) => {
                e.preventDefault();
                const r = applyReply(ticket, message, { by: user.name, now: NOW });
                if (r.problem !== null) {
                  setProblem(r.problem);
                  return;
                }
                demo.setTickets((all) => all.map((t) => (t.id === ticket.id ? r.value : t)));
                demo.notify(
                  "staff",
                  demo.company,
                  r.reopened ? `Client reopened ${ticket.id}` : `Client replied on ${ticket.id}`,
                  ticket.id,
                );
                demo.log("client", r.reopened ? "customer_reopened" : "ticket.reply", ticket.id);
                setMessage("");
                setProblem("");
                toast.success("Your message was added.");
              }}
            >
              <label htmlFor="reply-message">{copy.label}</label>
              <textarea
                id="reply-message"
                name="message"
                rows={3}
                maxLength={2000}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
              />
              {copy.help && <small className="field-help">{copy.help}</small>}
              {problem && (
                <p className="form-error" role="alert">
                  {problem}
                </p>
              )}
              <div>
                <span>{message.length}/2000</span>
                <Button primary type="submit">
                  <Send size={14} />
                  Send reply
                </Button>
              </div>
            </form>
          ) : (
            <p className="read-only-note">
              {demo.preview
                ? "Replies are unavailable in preview."
                : !reachedYes(ticket)
                  ? "YES has not received this order, so there is no conversation yet."
                  : scope === "company" && ticket.author !== user.name
                    ? "Company orders are read-only. Only the person who submitted this order can reply."
                    : "This is a read-only conversation."}
            </p>
          )}
        </>
      )}
    </>
  );
}
