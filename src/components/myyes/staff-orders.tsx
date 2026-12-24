"use client";

import { useEffect, useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Search, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import {
  answerQuestion,
  claimFromList,
  staffClientsOptions,
  staffOrderListOptions,
  staffOrdersKey,
  staffQuestionsOptions,
} from "@/api/staff-orders";
import { can } from "@/domain/myyes";
import { dueState } from "@/domain/response-time";
import {
  PRIORITIES,
  REQUEST_STATUS,
  STAFF_PAGE_SIZE,
  staffOrderFilters,
  workspaceQueue,
  type RequestStatus,
  type StaffOrder,
  type StaffQuestion,
} from "@/domain/staff-orders";
import { Link } from "@/lib/navigation";
import { OrdersPage } from "./admin-orders";
import { AdminHeading, Choose, useFilters, when } from "./admin-ui";
import { useDemo } from "./context";
import { Owner, PriorityChip } from "./orders-shared";
import { Button, Section } from "./primitives";
import { Loaded } from "./use-orders";

export function RequestStatusPill({ status }: { status: RequestStatus }) {
  const [label, tone] = REQUEST_STATUS[status];
  return (
    <span className={`stage-pill stage-${tone}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

/** Time left for the first response. The label carries the meaning, not only the colour. */
export function ResponseDue({
  o,
}: {
  o: Pick<StaffOrder, "respondBy" | "firstResponseAt" | "status">;
}) {
  const closed = ["entered", "declined", "cancelled"].includes(o.status);
  const { light, label } = dueState(
    {
      due: o.respondBy,
      ...(o.firstResponseAt ? { responded: o.firstResponseAt } : {}),
      ...(closed ? { closed: o.respondBy } : {}),
    },
    new Date().toISOString(),
  );
  return (
    <span className={`due due-${light}`} title={`First response due ${when(o.respondBy)}`}>
      {label}
    </span>
  );
}

export const sentence = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const STATES = [
  ["open", "Open"],
  ["closed", "Closed"],
  ["all", "All"],
] as const;
/** `who` in the address, and its label. */
const OWNERS = [
  ["", "My clients"],
  ["me", "Assigned to me"],
  ["unassigned", "Unassigned"],
  ["overdue", "Overdue"],
] as const;

// The sample requests have no tab until they have an API. Links from the sample dashboard and
// notifications (`?queue=requests`) still open them, marked as sample data.
const QUEUES = [
  ["orders", "New orders"],
  ["questions", "Order questions"],
] as const;

/** `/admin/orders`: orders and their questions from the platform, and the other sample requests. */
export function OrderWorkspace() {
  const [f, set] = useFilters();
  const queue = workspaceQueue(f);
  // Keep an older link on the sample list when one of its filters is cleared.
  useEffect(() => {
    if (queue === "requests" && f.queue !== queue) set({ queue });
  });
  const switcher = (
    <div className="segmented" role="group" aria-label="Request type">
      {QUEUES.map(([id, label]) => (
        <button
          key={id}
          className={queue === id ? "active" : ""}
          aria-pressed={queue === id}
          onClick={() => {
            // The three lists do not share filters.
            const none = Object.fromEntries(Object.keys(f).map((key) => [key, undefined]));
            set({ ...none, queue: id === "orders" ? undefined : id });
          }}
        >
          {label}
        </button>
      ))}
    </div>
  );
  if (queue === "requests") return <OrdersPage switcher={switcher} />;
  return (
    <>
      <AdminHeading
        title="Order workspace"
        purpose="Review client orders, answer questions and create job orders in Avionté."
        about="An order arrives as ORD when a client submits it, and gets its JO number once the job order exists in Avionté. A first response is due within 24 hours, not counting weekends. You see the clients you cover. All times are Mountain Time."
      >
        {switcher}
      </AdminHeading>
      {queue === "questions" ? <OrderQuestions /> : <OrderList />}
    </>
  );
}

function Pages({
  page,
  total,
  busy,
  onPage,
}: {
  page: number;
  total: number;
  busy: boolean;
  onPage: (page: number) => void;
}) {
  const pages = Math.max(1, Math.ceil(total / STAFF_PAGE_SIZE));
  if (pages === 1 && page === 1) return null;
  return (
    <div className="pagination">
      <span>
        Page {page} of {pages}
      </span>
      <Button disabled={page <= 1 || busy} onClick={() => onPage(Math.min(page - 1, pages))}>
        Previous
      </Button>
      <Button disabled={page >= pages || busy} onClick={() => onPage(page + 1)}>
        Next
      </Button>
    </div>
  );
}

function OrderList() {
  const { staff } = useDemo();
  const email = staff?.email ?? "";
  const cache = useQueryClient();
  const [picked, setPicked] = useState<number[]>([]);
  const [f, set] = useFilters();
  const filters = staffOrderFilters(f);
  const who = OWNERS.find(([id]) => id === f.who)?.[0] ?? "";
  const clients = useQuery(staffClientsOptions(email));
  const names = clients.data?.clients ?? [];
  const client = names.find((c) => c.name === f.client);
  const list = useQuery({
    ...staffOrderListOptions(email, { ...filters, clientId: client?.id }),
    // Until the clients are known, a client in the address cannot be turned into its number.
    enabled: !f.client || clients.isSuccess,
    placeholderData: keepPreviousData,
  });
  const counts = useQueries({
    queries: OWNERS.map(([who]) => ({
      ...staffOrderListOptions(email, {
        ...staffOrderFilters({ ...f, who }),
        clientId: client?.id,
        page: 1,
      }),
      enabled: !f.client || clients.isSuccess,
      placeholderData: keepPreviousData,
    })),
  });
  const filter = (patch: Parameters<typeof set>[0]) => {
    setPicked([]);
    set({ page: undefined, ...patch });
  };
  const mayClaim = can(staff, "orders-act");
  const claimable = (o: StaffOrder) => mayClaim && o.status === "received" && !o.assignee;
  const ready = (list.data?.items ?? []).filter(claimable).map((o) => o.id);
  // An order that a colleague took, or that left the page, is no longer selected.
  const selected = picked.filter((id) => ready.includes(id));
  const claim = useMutation({
    mutationFn: async (ids: number[]) => {
      const failed: string[] = [];
      for (const id of ids)
        await claimFromList(id).catch((error: Error) => failed.push(error.message));
      return { done: ids.length - failed.length, failed };
    },
    onSuccess: ({ done, failed }) => {
      if (done) toast.success(`${done} order${done === 1 ? "" : "s"} assigned to you`);
      if (failed.length) toast.error([...new Set(failed)].join(" "));
      setPicked([]);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: staffOrdersKey(email) }),
  });
  return (
    <>
      {clients.error && <Loaded query={clients}>{() => null}</Loaded>}
      <div className="chip-row quick-filters">
        <div className="chip-set" role="group" aria-label="Open or closed">
          {STATES.map(([id, label]) => (
            <button
              key={id}
              className={`chip ${filters.view === id ? "active" : ""}`}
              aria-pressed={filters.view === id}
              onClick={() => filter({ quick: id === "open" ? undefined : id })}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="chip-set" role="group" aria-label="Owner">
          {OWNERS.map(([id, label], i) => (
            <button
              key={label}
              className={`chip ${who === id ? "active" : ""}`}
              aria-pressed={who === id}
              onClick={() => filter({ who: id })}
            >
              {label}
              <b>{counts[i]?.data?.total ?? "…"}</b>
            </button>
          ))}
        </div>
      </div>
      <div className="orders-filters">
        <label className="search-field">
          <Search size={15} />
          <input
            aria-label="Search orders"
            placeholder="Search number, title, client or site"
            maxLength={100}
            value={f.q ?? ""}
            onChange={(e) => filter({ q: e.target.value })}
          />
        </label>
        <Choose
          label="Client"
          value={client?.name ?? ""}
          onChange={(v) => filter({ client: v })}
          options={[["", "All clients"], ...names.map((c) => c.name)]}
        />
        <Choose
          label="Priority"
          value={filters.priority ?? ""}
          onChange={(v) => filter({ priority: v })}
          options={[["", "All"], ...PRIORITIES.map((p) => [p, sentence(p)] as [string, string])]}
        />
      </div>
      {selected.length > 0 && (
        <div className="bulk-bar orders-bulk" role="region" aria-label="Selected orders">
          <strong>{selected.length} selected</strong>
          <Button primary disabled={claim.isPending} onClick={() => claim.mutate(selected)}>
            <UserRoundCheck size={14} /> Assign to me
          </Button>
          <button className="text-link" onClick={() => setPicked([])}>
            Clear selection
          </button>
        </div>
      )}
      <Loaded query={list}>
        {({ items, total }) => (
          <Section title={`${total} order${total === 1 ? "" : "s"}`}>
            <div className="table-scroll">
              <table className="data-table" aria-label="Client orders">
                <thead>
                  <tr>
                    {mayClaim && (
                      <th>
                        <input
                          type="checkbox"
                          aria-label="Select every order you can claim"
                          disabled={!ready.length}
                          checked={ready.length > 0 && selected.length === ready.length}
                          onChange={(e) => setPicked(e.target.checked ? ready : [])}
                        />
                      </th>
                    )}
                    <th>Order</th>
                    <th>Client and site</th>
                    <th>Positions</th>
                    <th>Owner</th>
                    <th>Priority</th>
                    <th>First response</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((o) => (
                    <tr key={o.id} className={o.overdue ? "row-overdue" : ""}>
                      {mayClaim && (
                        <td>
                          {claimable(o) && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${o.key}`}
                              checked={selected.includes(o.id)}
                              onChange={(e) =>
                                setPicked(
                                  e.target.checked
                                    ? [...selected, o.id]
                                    : selected.filter((id) => id !== o.id),
                                )
                              }
                            />
                          )}
                        </td>
                      )}
                      <td>
                        <Link
                          className="table-text-button"
                          to="/admin/orders/$id"
                          params={{ id: o.key }}
                        >
                          {o.title}
                          <small>
                            {[o.key, o.jobNumber && `JO-${o.jobNumber}`]
                              .filter(Boolean)
                              .join(" · ")}
                          </small>
                        </Link>
                      </td>
                      <td>
                        <span className="cell-two">
                          {o.client.name}
                          <small>{o.site.name}</small>
                        </span>
                      </td>
                      <td>
                        <span className="cell-two">
                          {o.positions}
                          <small>From {when(o.startDate, false)}</small>
                        </span>
                      </td>
                      <td>
                        <span className="owner-cell">
                          <Owner name={o.assignee?.name ?? ""} />
                          {claimable(o) && (
                            <Button disabled={claim.isPending} onClick={() => claim.mutate([o.id])}>
                              Claim
                            </Button>
                          )}
                        </span>
                      </td>
                      <td>
                        <PriorityChip value={o.priority} />
                      </td>
                      <td>
                        <ResponseDue o={o} />
                      </td>
                      <td>
                        <RequestStatusPill status={o.status} />
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={mayClaim ? 8 : 7} className="table-empty">
                        No orders match these filters.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <Pages
              page={filters.page}
              total={total}
              busy={list.isFetching}
              onPage={(page) => set({ page })}
            />
          </Section>
        )}
      </Loaded>
    </>
  );
}

const ANSWERS = [
  ["open", "Waiting for an answer"],
  ["answered", "Answered"],
] as const;

function OrderQuestions() {
  const demo = useDemo();
  const email = demo.staff?.email ?? "";
  const [f, set] = useFilters();
  const status = f.status === "answered" ? "answered" : "open";
  const { page } = staffOrderFilters(f);
  // New questions and their counts appear by themselves; a half-written answer stays in its card.
  const refetchInterval = 60_000;
  const list = useQuery({ ...staffQuestionsOptions(email, status, page), refetchInterval });
  const counts = useQueries({
    queries: ANSWERS.map(([id]) => ({ ...staffQuestionsOptions(email, id, 1), refetchInterval })),
  });
  return (
    <>
      <div className="chip-row quick-filters">
        <div className="chip-set" role="group" aria-label="Questions to show">
          {ANSWERS.map(([id, label], i) => (
            <button
              key={id}
              className={`chip ${status === id ? "active" : ""}`}
              aria-pressed={status === id}
              onClick={() => set({ status: id === "open" ? undefined : id, page: undefined })}
            >
              {label}
              <b>{counts[i]?.data?.total ?? "…"}</b>
            </button>
          ))}
        </div>
      </div>
      <Loaded query={list}>
        {({ items, total }) => (
          <div className="staff-questions">
            {items.map((q) => (
              <QuestionCard key={q.id} q={q} email={email} mayAnswer={can(demo.staff, "reply")} />
            ))}
            {items.length === 0 && (
              <p className="order-card muted">
                {status === "open"
                  ? "No client is waiting for an answer."
                  : "No answered questions yet."}
              </p>
            )}
            <Pages
              page={page}
              total={total}
              busy={list.isFetching}
              onPage={(next) => set({ page: next })}
            />
          </div>
        )}
      </Loaded>
    </>
  );
}

function QuestionCard({
  q,
  email,
  mayAnswer,
}: {
  q: StaffQuestion;
  email: string;
  mayAnswer: boolean;
}) {
  return (
    <article className="order-card staff-question" aria-label={`Question about ${q.order.title}`}>
      <header>
        <div>
          {q.order.requestId ? (
            <Link
              className="question-order"
              to="/admin/orders/$id"
              params={{ id: `ORD-${q.order.requestId}` }}
            >
              {q.order.title}
            </Link>
          ) : (
            <strong className="question-order">{q.order.title}</strong>
          )}
          <p>{[q.client.name, q.order.site].filter(Boolean).join(" · ")}</p>
        </div>
        <span className="id-chip">{q.order.key}</span>
      </header>
      <ol className="thread">
        <li>
          <div>
            <strong>{q.askedBy}</strong>
            <span>Question</span>
            <time dateTime={q.askedAt}>{when(q.askedAt)}</time>
          </div>
          <p>{q.message}</p>
        </li>
        {q.replies.map((r, i) => (
          <li key={i} className="from-yes">
            <div>
              <strong>{r.by}</strong>
              <span>Answer</span>
              <time dateTime={r.at}>{when(r.at)}</time>
            </div>
            <p>{r.message}</p>
          </li>
        ))}
      </ol>
      {mayAnswer && <Answer id={q.id} email={email} again={q.replies.length > 0} />}
    </article>
  );
}

function Answer({ id, email, again }: { id: number; email: string; again: boolean }) {
  const cache = useQueryClient();
  const [message, setMessage] = useState("");
  const sending = useMutation({
    mutationFn: () => answerQuestion(id, message.trim()),
    onSuccess: () => {
      setMessage("");
      toast.success("Answer saved", { description: "The client sees it on the order." });
      return cache.invalidateQueries({ queryKey: [...staffOrdersKey(email), "questions"] });
    },
  });
  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        if (message.trim() && !sending.isPending) sending.mutate();
      }}
    >
      <textarea
        aria-label="Your answer"
        placeholder={again ? "Add another answer…" : "Write your answer to the client…"}
        maxLength={2000}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
      />
      <Problem error={sending.error} />
      <div className="composer-foot">
        <small>The client sees this answer on the order.</small>
        <Button primary type="submit" disabled={!message.trim() || sending.isPending}>
          {sending.isPending ? "Sending…" : "Send answer"}
        </Button>
      </div>
    </form>
  );
}

export const Problem = ({ error }: { error: Error | null }) =>
  error && (
    <p className="form-error" role="alert">
      {error.message}
    </p>
  );
