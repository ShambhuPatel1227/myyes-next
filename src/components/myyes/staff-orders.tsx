"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { toast } from "sonner";
import {
  answerQuestion,
  staffClientsOptions,
  staffOrderListOptions,
  staffOrdersKey,
  staffQuestionsOptions,
} from "@/api/staff-orders";
import { can } from "@/domain/myyes";
import { dueState } from "@/domain/response-time";
import {
  REQUEST_STATUS,
  STAFF_PAGE_SIZE,
  staffOrderFilters,
  workspaceQueue,
  type RequestStatus,
  type StaffOrder,
} from "@/domain/staff-orders";
import { Link } from "@/lib/navigation";
import { OrdersPage } from "./admin-orders";
import { AdminHeading, Choose, useFilters, when } from "./admin-ui";
import { useDemo } from "./context";
import { Owner } from "./orders-shared";
import { Button, Section } from "./primitives";
import { Loaded, stamp } from "./use-orders";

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

const QUEUES = [
  ["orders", "New orders"],
  ["questions", "Order questions"],
  ["requests", "Other requests (sample)"],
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
  const email = useDemo().staff?.email ?? "";
  const [f, set] = useFilters();
  const filters = staffOrderFilters(f);
  const clients = useQuery(staffClientsOptions(email));
  const names = clients.data?.clients ?? [];
  const client = names.find((c) => c.name === f.client);
  const list = useQuery({
    ...staffOrderListOptions(email, { ...filters, clientId: client?.id }),
    // Until the clients are known, a client in the address cannot be turned into its number.
    enabled: !f.client || clients.isSuccess,
    placeholderData: keepPreviousData,
  });
  const filter = (patch: Parameters<typeof set>[0]) => set({ page: undefined, ...patch });
  return (
    <>
      {clients.error && <Loaded query={clients}>{() => null}</Loaded>}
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
          label="Show"
          value={filters.view}
          onChange={(v) => filter({ quick: v === "open" ? undefined : v })}
          options={[
            ["open", "Open"],
            ["closed", "Closed"],
            ["all", "All"],
          ]}
        />
        <Choose
          label="Owner"
          value={filters.assignee === "nobody" ? "unassigned" : (filters.assignee ?? "")}
          onChange={(v) => filter({ who: v })}
          options={[
            ["", "Anyone"],
            ["me", "Me"],
            ["unassigned", "Unassigned"],
          ]}
        />
        <Choose
          label="Client"
          value={client?.name ?? ""}
          onChange={(v) => filter({ client: v })}
          options={[["", "All clients"], ...names.map((c) => c.name)]}
        />
      </div>
      <Loaded query={list}>
        {({ items, total }) => (
          <Section title={`${total} order${total === 1 ? "" : "s"}`}>
            <div className="table-scroll">
              <table className="data-table" aria-label="Client orders">
                <thead>
                  <tr>
                    <th>Order</th>
                    <th>Client and site</th>
                    <th>Positions</th>
                    <th>Start date</th>
                    <th>Owner</th>
                    <th>First response</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((o) => (
                    <tr key={o.id}>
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
                      <td>{o.positions}</td>
                      <td>{when(o.startDate, false)}</td>
                      <td>
                        <Owner name={o.assignee?.name ?? ""} />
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
                      <td colSpan={7} className="table-empty">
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

function OrderQuestions() {
  const demo = useDemo();
  const email = demo.staff?.email ?? "";
  const [f, set] = useFilters();
  const status = f.status === "answered" ? "answered" : "open";
  const { page } = staffOrderFilters(f);
  const list = useQuery(staffQuestionsOptions(email, status, page));
  return (
    <>
      <div className="orders-filters">
        <Choose
          label="Show"
          value={status}
          onChange={(v) => set({ status: v === "open" ? undefined : v, page: undefined })}
          options={[
            ["open", "Waiting for an answer"],
            ["answered", "Answered"],
          ]}
        />
      </div>
      <Loaded query={list}>
        {({ items, total }) => (
          <Section title={`${total} question${total === 1 ? "" : "s"}`}>
            <ol className="tracker-activity">
              {items.map((q) => (
                <li key={q.id}>
                  <strong>{q.message}</strong>
                  <small>
                    {[q.askedBy, q.client.name, q.order.key, q.order.title, stamp(q.askedAt)].join(
                      " · ",
                    )}
                  </small>
                  {q.replies.map((r, i) => (
                    <p key={i}>
                      {r.message}{" "}
                      <small>
                        {r.by} · {stamp(r.at)}
                      </small>
                    </p>
                  ))}
                  {can(demo.staff, "reply") && <Answer id={q.id} email={email} />}
                </li>
              ))}
            </ol>
            {items.length === 0 && <p className="muted">No questions here.</p>}
            <Pages
              page={page}
              total={total}
              busy={list.isFetching}
              onPage={(next) => set({ page: next })}
            />
          </Section>
        )}
      </Loaded>
    </>
  );
}

function Answer({ id, email }: { id: number; email: string }) {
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
      className="form-grid"
      onSubmit={(e) => {
        e.preventDefault();
        if (!sending.isPending) sending.mutate();
      }}
    >
      <label>
        Your answer
        <textarea
          rows={2}
          maxLength={2000}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </label>
      <Problem error={sending.error} />
      <div className="form-actions">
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
