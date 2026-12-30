"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronLeft, ChevronRight, Clock, Plus, Search, Send } from "lucide-react";
import { toast } from "sonner";
import { ApiError } from "@/api/platform";
import { replyToRequest, requestListOptions, requestOptions, requestsKey } from "@/api/requests";
import { dueText } from "@/domain/response-time";
import {
  clientStatus,
  isClosed,
  leavingFacts,
  OUTCOMES,
  REQUEST_PAGE_SIZE,
  REQUEST_VIEWS,
  requestEvent,
  requestFilters,
  requestKey,
  shownDetails,
  splitActivity,
  subtypeLabel,
  TYPE_LABEL,
  type RequestDetail as Request,
} from "@/domain/request-contract";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { Badge, Button, Empty, PageHeading } from "./primitives";
import { initials, Loaded, stamp, useOrderSites } from "./use-orders";
import { RequestPreviewNotice, useRequestUser } from "./use-requests";

/** An open conversation reads itself again, so an answer from YES appears without a reload. */
const REFRESH_MS = 60_000;

function Status({ of }: { of: Pick<Request, "type" | "status"> }) {
  const [label, tone] = clientStatus(of);
  return <Badge tone={tone}>{label}</Badge>;
}

/** Client Requests & Questions: what this person sent, with the conversation for each. */
export function Requests() {
  const search = useSearch();
  const navigate = useNavigate();
  const { email, previewing, access } = useRequestUser();
  const { selected, keep } = useOrderSites();
  const filters = requestFilters(search);
  const list = useQuery({
    ...requestListOptions(email, { ...filters, siteId: selected?.id }),
    enabled: access.view,
    placeholderData: keepPreviousData,
    refetchInterval: REFRESH_MS,
  });
  const open = requestKey(search.ticket);
  const set = (patch: Record<string, string | number | undefined>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...patch }) });
  const first = list.data?.items[0]?.key;
  useEffect(() => {
    // Desktop with no query string: open the first request.
    if (Object.keys(search).length || window.innerWidth < 761 || !first) return;
    navigate({ to: ".", search: { ticket: first }, replace: true });
  }, [search, first, navigate]);
  return (
    <>
      <PageHeading
        title="Requests & Questions"
        subtitle="One place for every conversation with YES."
      >
        {(access.question || access.associate || access.worker) && (
          <Link className="action action-primary" to="/portal/requests/new" search={keep}>
            <Plus size={16} />
            New request
          </Link>
        )}
      </PageHeading>
      {previewing ? (
        <RequestPreviewNotice />
      ) : (
        <div className="inbox">
          <div className="inbox-list">
            <form
              className="request-search"
              onSubmit={(e) => {
                e.preventDefault();
                const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
                set({ q: q || undefined, page: undefined });
              }}
            >
              <label className="search-field">
                <Search size={16} />
                <span className="sr-only">Search by subject or number</span>
                <input
                  key={search.q ?? ""}
                  name="q"
                  type="search"
                  maxLength={100}
                  placeholder="Search by subject or number"
                  defaultValue={search.q ?? ""}
                />
              </label>
              <Button type="submit">Apply</Button>
            </form>
            <nav className="tabs" aria-label="Filter requests">
              {REQUEST_VIEWS.map(([view, label]) => (
                <button
                  key={view}
                  className={filters.view === view ? "active" : ""}
                  aria-current={filters.view === view ? "page" : undefined}
                  onClick={() => set({ view: view === "all" ? undefined : view, page: undefined })}
                >
                  {label}
                </button>
              ))}
            </nav>
            <Loaded query={list}>
              {({ items, total }) => {
                const pages = Math.max(1, Math.ceil(total / REQUEST_PAGE_SIZE));
                return (
                  <>
                    {items.map((r) => (
                      <button
                        className={`inbox-item ${open === r.key ? "selected" : ""}`}
                        key={r.key}
                        onClick={() => set({ ticket: r.key, tab: undefined })}
                      >
                        <div>
                          <small>
                            {r.key} · {TYPE_LABEL[r.type]}
                          </small>
                          <small>{stamp(r.sentAt)}</small>
                        </div>
                        <strong>{r.subject}</strong>
                        <p>{[subtypeLabel(r), r.site?.name].filter(Boolean).join(" · ")}</p>
                        <Status of={r} />
                      </button>
                    ))}
                    {items.length === 0 && <Empty text="No requests match this view." />}
                    {(pages > 1 || filters.page > 1) && (
                      <div className="pagination" aria-label="Request pages">
                        <button
                          className="icon-button"
                          aria-label="Previous"
                          disabled={filters.page <= 1}
                          onClick={() => set({ page: Math.min(filters.page - 1, pages) })}
                        >
                          <ChevronLeft size={16} />
                        </button>
                        <span>
                          Page {filters.page} of {pages}
                        </span>
                        <button
                          className="icon-button"
                          aria-label="Next"
                          disabled={filters.page >= pages}
                          onClick={() => set({ page: filters.page + 1 })}
                        >
                          <ChevronRight size={16} />
                        </button>
                      </div>
                    )}
                  </>
                );
              }}
            </Loaded>
          </div>
          <div className="inbox-detail">
            {open ? (
              <OpenRequest key={open} id={open} email={email} />
            ) : (
              <Empty
                text={
                  search.ticket
                    ? "Request not found."
                    : "Select a request to view the conversation."
                }
              />
            )}
          </div>
        </div>
      )}
    </>
  );
}

function OpenRequest({ id, email }: { id: string; email: string }) {
  const request = useQuery({ ...requestOptions(email, id), refetchInterval: REFRESH_MS });
  // The platform answers the same for a request that is missing and one from somebody else.
  if (request.error instanceof ApiError && request.error.status === 404)
    return <Empty text="Request not found. Only the person who sent a request can open it." />;
  return <Loaded query={request}>{(r) => <Detail r={r} email={email} />}</Loaded>;
}

const replyLabel = (r: Request) =>
  !r.canReply
    ? "View conversation"
    : r.needsReply
      ? "Reply to YES"
      : r.type === "question" && r.status === "done"
        ? "Ask a follow-up"
        : "View conversation and reply";

function Detail({ r, email }: { r: Request; email: string }) {
  const search = useSearch();
  const navigate = useNavigate();
  const tab = search.tab === "conversation" ? "conversation" : "overview";
  const setTab = (next: "overview" | "conversation") =>
    navigate({
      to: ".",
      search: (prev) => ({ ...prev, tab: next === "conversation" ? next : undefined }),
    });
  const { messages } = splitActivity(r.activity);
  const facts: [string, string][] = [
    ["Type", subtypeLabel(r)],
    ["Sent", [stamp(r.sentAt), r.sentBy && `by ${r.sentBy}`].filter(Boolean).join(" ")],
    ...(r.site ? [["Location", r.site.name] as [string, string]] : []),
    ...(!r.firstResponseAt && !isClosed(r.status)
      ? [["First reply due", dueText(r.respondBy)] as [string, string]]
      : []),
  ];
  return (
    <>
      <div className="inbox-detail-heading">
        <span className="eyebrow">
          {r.key} · {TYPE_LABEL[r.type]}
        </span>
        <h2>{r.subject}</h2>
        <Status of={r} />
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
          Conversation · {messages.length + (r.message ? 1 : 0)}
        </button>
      </div>
      {tab === "overview" ? (
        <div className="request-overview">
          <dl className="request-facts">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <Button primary onClick={() => setTab("conversation")}>
            {replyLabel(r)}
          </Button>
          <div className="request-links">
            {r.order && (
              <Link to="/portal/orders/$id" params={{ id: r.order.key }}>
                View order {r.order.key} →
              </Link>
            )}
            {r.replacementOrder && (
              <Link to="/portal/orders/$id" params={{ id: r.replacementOrder }}>
                View replacement order {r.replacementOrder} →
              </Link>
            )}
            {r.canReplace && (
              <Link to="/portal/orders/new" search={{ replacement_for: r.key }}>
                Order a replacement →
              </Link>
            )}
          </div>
          {r.type === "worker" && (
            <div className="worker-outcomes">
              <h3>Requested workers</h3>
              {r.people.map((p) => (
                <div key={p.id}>
                  <span>
                    {p.name}
                    {p.result && <small> · {p.result}</small>}
                  </span>
                  <Badge>{OUTCOMES[p.outcome ?? "requested"]}</Badge>
                </div>
              ))}
            </div>
          )}
          <details className="original-submission" open>
            <summary>What was sent</summary>
            <dl>
              {[
                ...(r.type === "associate"
                  ? r.people.map(
                      (p) =>
                        ["Associate", [p.name, ...leavingFacts(p)].join(" · ")] as [string, string],
                    )
                  : []),
                ...shownDetails(r),
                ["Message", r.message || "No details were added."] as [string, string],
              ].map(([label, value], i) => (
                <div key={i}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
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
              Request received · {stamp(r.sentAt)} MT
            </div>
            {r.message && (
              <Message by={r.sentBy ?? "You"} at={r.sentAt} fromYes={false} text={r.message} />
            )}
            {messages.map((e, i) => (
              <Message
                key={i}
                by={e.by ?? (e.fromYes ? "YES" : "Your team")}
                at={e.at}
                fromYes={e.fromYes}
                text={e.message}
                label={
                  ["yes_replied", "client_replied"].includes(e.type) ? "" : requestEvent(e.type)
                }
              />
            ))}
          </div>
          {r.canReply ? (
            <Reply r={r} email={email} />
          ) : (
            <p className="read-only-note">Only the person who sent this request can reply.</p>
          )}
        </>
      )}
    </>
  );
}

function Message({
  by,
  at,
  fromYes,
  text,
  label = "",
}: {
  by: string;
  at: string;
  fromYes: boolean;
  text: string;
  label?: string;
}) {
  return (
    <div className={`message ${fromYes ? "yes-message" : ""}`}>
      <span className="avatar avatar-small">{initials(by)}</span>
      <div>
        <div>
          <strong>
            {by} {fromYes && <Badge tone="green">YES</Badge>}
            {label && ` · ${label}`}
          </strong>
          <small>{stamp(at)} MT</small>
        </div>
        <p style={{ whiteSpace: "pre-line" }}>{text}</p>
      </div>
    </div>
  );
}

function Reply({ r, email }: { r: Request; email: string }) {
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const followUp = r.type === "question" && r.status === "done";
  const send = useMutation({
    mutationFn: () => replyToRequest(r.key, message.trim()),
    onSuccess: (next) => {
      cache.setQueryData(requestOptions(email, r.key).queryKey, next);
      setMessage("");
      toast.success("Your message was sent.");
      return cache.invalidateQueries({ queryKey: requestsKey(email) });
    },
  });
  return (
    <form
      className="reply-form"
      onSubmit={(e) => {
        e.preventDefault();
        if (message.trim() && !send.isPending) send.mutate();
      }}
    >
      <label htmlFor="reply-message">
        {followUp ? "Follow up on this question" : "Your message"}
      </label>
      <textarea
        id="reply-message"
        name="message"
        rows={3}
        maxLength={2000}
        required
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      {followUp && <small className="field-help">Your follow-up will reopen this question.</small>}
      {send.error && (
        <p className="form-error" role="alert">
          {send.error.message}
        </p>
      )}
      <div>
        <span>{message.length}/2000</span>
        <Button primary type="submit" disabled={!message.trim() || send.isPending}>
          <Send size={14} />
          {send.isPending ? "Sending…" : "Send reply"}
        </Button>
      </div>
    </form>
  );
}
