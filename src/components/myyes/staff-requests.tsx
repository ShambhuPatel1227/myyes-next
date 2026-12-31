"use client";

import { useState } from "react";
import {
  keepPreviousData,
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { Search, UserRoundCheck } from "lucide-react";
import { toast } from "sonner";
import { staffClientsOptions } from "@/api/staff-orders";
import { assignRequests, staffRequestListOptions, staffRequestsKey } from "@/api/staff-requests";
import { can } from "@/domain/myyes";
import {
  isClosed,
  REQUEST_TYPES,
  requestType,
  STAFF_STATUS,
  subtypeLabel,
  TYPE_LABEL,
  type RequestStatus,
  type StaffRequest,
} from "@/domain/request-contract";
import { dueState } from "@/domain/response-time";
import { PRIORITIES, staffOrderFilters } from "@/domain/staff-orders";
import { Link } from "@/lib/navigation";
import { AdminHeading, Choose, useFilters, when } from "./admin-ui";
import { useDemo } from "./context";
import { Owner, PriorityChip } from "./orders-shared";
import { Button, Section } from "./primitives";
import { OWNERS, Pages, Problem, sentence, STATES } from "./staff-orders";
import { Loaded } from "./use-orders";

export function StaffRequestStatus({ status }: { status: RequestStatus }) {
  const [label, tone] = STAFF_STATUS[status];
  return (
    <span className={`stage-pill stage-${tone}`}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

/** Time left for the first response. The label carries the meaning, not only the colour. */
export function RequestDue({
  r,
}: {
  r: Pick<StaffRequest, "respondBy" | "firstResponseAt" | "closedAt">;
}) {
  const { light, label } = dueState(
    {
      due: r.respondBy,
      ...(r.firstResponseAt ? { responded: r.firstResponseAt } : {}),
      ...(r.closedAt ? { closed: r.closedAt } : {}),
    },
    new Date().toISOString(),
  );
  return (
    <span className={`due due-${light}`} title={`First response due ${when(r.respondBy)}`}>
      {label}
    </span>
  );
}

/** `/admin/requests`: questions, associate requests and named workers from this person's clients. */
export function StaffRequestsPage() {
  return (
    <>
      <AdminHeading
        title="Requests & Questions"
        purpose="Answer client questions, handle associate requests and place named workers."
        about="A first response is due within 24 hours, not counting weekends. You see the clients you cover. All times are Mountain Time."
      />
      <StaffRequests />
    </>
  );
}

function StaffRequests() {
  const { staff } = useDemo();
  const email = staff?.email ?? "";
  const cache = useQueryClient();
  const [picked, setPicked] = useState<string[]>([]);
  const [f, set] = useFilters();
  const filters = { ...staffOrderFilters(f), type: requestType(f.type) };
  const who = OWNERS.find(([id]) => id === f.who)?.[0] ?? "";
  const clients = useQuery(staffClientsOptions(email));
  const names = clients.data?.clients ?? [];
  const client = names.find((c) => c.name === f.client);
  // Until the clients are known, a client in the address cannot be turned into its number.
  const live = {
    enabled: !f.client || clients.isSuccess,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  };
  const list = useQuery({
    ...staffRequestListOptions(email, { ...filters, clientId: client?.id }),
    ...live,
  });
  const counts = useQueries({
    queries: OWNERS.map(([id]) => ({
      ...staffRequestListOptions(email, {
        ...staffOrderFilters({ ...f, who: id }),
        type: filters.type,
        clientId: client?.id,
        page: 1,
      }),
      ...live,
    })),
  });
  const filter = (patch: Parameters<typeof set>[0]) => {
    setPicked([]);
    set({ page: undefined, ...patch });
  };
  const me = can(staff, "client-requests-act") ? staff?.id : undefined;
  const claimable = (r: StaffRequest) =>
    me !== undefined && r.assignee === null && !isClosed(r.status);
  const ready = (list.data?.items ?? []).filter(claimable);
  // A request that a colleague took, or that left the page, is no longer selected.
  const selected = ready.filter((r) => picked.includes(r.key));
  const claim = useMutation({
    mutationFn: (requests: StaffRequest[]) => assignRequests(requests, me!),
    onSuccess: ({ assigned }) => {
      toast.success(`${assigned} request${assigned === 1 ? "" : "s"} assigned to you`);
      setPicked([]);
    },
    onSettled: () => cache.invalidateQueries({ queryKey: staffRequestsKey(email) }),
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
            aria-label="Search requests"
            placeholder="Search number, subject, client or site"
            maxLength={100}
            value={f.q ?? ""}
            onChange={(e) => filter({ q: e.target.value })}
          />
        </label>
        <Choose
          label="Type"
          value={filters.type ?? ""}
          onChange={(v) => filter({ type: v })}
          options={[
            ["", "All"],
            ...REQUEST_TYPES.map((t) => [t, TYPE_LABEL[t]] as [string, string]),
          ]}
        />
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
      <Problem error={claim.error} />
      {selected.length > 0 && (
        <div className="bulk-bar orders-bulk" role="region" aria-label="Selected requests">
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
          <Section title={`${total} request${total === 1 ? "" : "s"}`}>
            <div className="table-scroll">
              <table className="data-table" aria-label="Client requests">
                <thead>
                  <tr>
                    {me !== undefined && (
                      <th>
                        <input
                          type="checkbox"
                          aria-label="Select every request without an owner"
                          disabled={!ready.length}
                          checked={ready.length > 0 && selected.length === ready.length}
                          onChange={(e) =>
                            setPicked(e.target.checked ? ready.map((r) => r.key) : [])
                          }
                        />
                      </th>
                    )}
                    <th>Request</th>
                    <th>Type</th>
                    <th>Client and site</th>
                    <th>Owner</th>
                    <th>Priority</th>
                    <th>First response</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((r) => (
                    <tr key={r.key} className={r.overdue ? "row-overdue" : ""}>
                      {me !== undefined && (
                        <td>
                          {claimable(r) && (
                            <input
                              type="checkbox"
                              aria-label={`Select ${r.key}`}
                              checked={picked.includes(r.key)}
                              onChange={(e) =>
                                setPicked((x) =>
                                  e.target.checked ? [...x, r.key] : x.filter((k) => k !== r.key),
                                )
                              }
                            />
                          )}
                        </td>
                      )}
                      <td>
                        <Link
                          className="table-text-button"
                          to="/admin/requests/$id"
                          params={{ id: r.key }}
                        >
                          {r.subject}
                          <small>{[r.key, r.order?.key].filter(Boolean).join(" · ")}</small>
                        </Link>
                      </td>
                      <td>
                        <span className="cell-two">
                          {TYPE_LABEL[r.type]}
                          <small>{subtypeLabel(r)}</small>
                        </span>
                      </td>
                      <td>
                        <span className="cell-two">
                          {r.client.name}
                          <small>{r.site?.name ?? "No site given"}</small>
                        </span>
                      </td>
                      <td>
                        <Owner name={r.assignee?.name ?? ""} />
                      </td>
                      <td>
                        <PriorityChip value={r.priority} />
                      </td>
                      <td>
                        <RequestDue r={r} />
                      </td>
                      <td>
                        <StaffRequestStatus status={r.status} />
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr>
                      <td colSpan={me === undefined ? 7 : 8} className="table-empty">
                        No requests match these filters.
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
