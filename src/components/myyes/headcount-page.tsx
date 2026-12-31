"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ChevronLeft,
  ChevronRight,
  Download,
  Heart,
  Search,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { exportRoster, rosterOptions } from "@/api/headcount";
import {
  fullName,
  hourly,
  isShown,
  ROSTER_PAGE_SIZES,
  ROSTER_SORTS,
  rosterSort,
  type RosterColumns,
  type RosterRow,
  type RosterSort,
} from "@/domain/client-headcount";
import { dateLabel } from "@/domain/myyes";
import { useNavigate, useSearch } from "@/lib/navigation";
import { AssociateSheet } from "./associate-sheet";
import { SavedViews } from "./extras";
import { Badge, Button, Empty, PageHeading, Section } from "./primitives";
import { RosterFreshness, RosterPreviewNotice, useRosterUser } from "./use-headcount";
import { initials, Loaded, useOrderSites } from "./use-orders";

/** `/portal/headcount`: everyone on assignment at the client now. */
export function Headcount() {
  const { previewing } = useRosterUser();
  if (!previewing) return <Roster />;
  return (
    <>
      <PageHeading title="Headcount" subtitle="The associates behind your staffing program." />
      <RosterPreviewNotice />
    </>
  );
}

function Roster() {
  const { email, access } = useRosterUser();
  const { query: siteQuery, sites, selected } = useOrderSites();
  const search = useSearch();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState<number>(ROSTER_PAGE_SIZES[0]);
  const page = Math.max(1, Math.trunc(search.page ?? 1));
  const favorites = search.view === "favorites";
  // The box answers at once; the platform is asked when the typing pauses.
  const [typed, setTyped] = useState(search.q ?? "");
  const [sent, setSent] = useState(search.q);
  if (sent !== search.q) {
    setSent(search.q);
    setTyped(search.q ?? "");
  }
  const show = (change: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, ...change }) });
  useEffect(() => {
    const q = typed.trim() || undefined;
    if (q === (search.q || undefined)) return;
    const id = window.setTimeout(() => {
      setSent(q);
      navigate({
        to: ".",
        search: (prev) => ({ ...prev, page: undefined, q }),
        replace: true,
      });
    }, 300);
    return () => window.clearTimeout(id);
  }, [typed, search.q, navigate]);

  const filter = {
    search: search.q,
    shift: search.shift,
    siteId: selected?.id,
    favorites,
    sort: search.sort,
  };
  // Until the sites are known, a site in the address cannot be turned into its number.
  const ready = !search.location || siteQuery.isSuccess;
  const roster = useQuery({
    ...rosterOptions(email, filter, page, pageSize),
    enabled: ready,
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const download = useMutation({
    mutationFn: () => exportRoster(filter),
    onSuccess: (file) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Headcount${selected ? `_${selected.name.replace(/\W+/g, "_")}` : ""}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    },
    onError: (error) => toast.error(error.message),
  });
  const data = roster.data;
  const inShifts = data?.shifts.reduce((sum, s) => sum + s.count, 0) ?? 0;
  const filtered = Boolean(search.q || search.shift || selected || favorites);
  return (
    <>
      <PageHeading title="Headcount" subtitle="The associates behind your staffing program.">
        <SavedViews page="headcount" />
        {access.export && (
          <Button disabled={download.isPending || !ready} onClick={() => download.mutate()}>
            <Download size={15} />
            {download.isPending ? "Exporting…" : "Export filtered results"}
          </Button>
        )}
      </PageHeading>
      {siteQuery.error && <Loaded query={siteQuery}>{() => null}</Loaded>}
      {sites.length > 1 && (
        <div className="location-toggle" role="group" aria-label="Location">
          <span>Location:</span>
          <button
            className={!selected ? "active" : ""}
            aria-pressed={!selected}
            onClick={() => show({ location: undefined })}
          >
            All {sites.length}
          </button>
          {sites.map((s) => (
            <button
              key={s.id}
              className={selected?.id === s.id ? "active" : ""}
              aria-pressed={selected?.id === s.id}
              onClick={() => show({ location: s.name })}
            >
              {s.name}
            </button>
          ))}
        </div>
      )}
      <Loaded query={roster}>
        {(r) => (
          <>
            <RosterFreshness at={r.lastUpdated} failed={r.updateFailed} />
            <div className="summary-banner">
              <div className="summary-icon">
                <Users size={27} />
              </div>
              <div>
                <strong>{r.total}</strong>
                <span>Associates on assignment</span>
              </div>
              <div className="shift-chips" role="group" aria-label="Shift">
                <button
                  className={search.shift ? "" : "selected"}
                  aria-pressed={!search.shift}
                  onClick={() => show({ shift: undefined })}
                >
                  All shifts<b>{inShifts}</b>
                </button>
                {r.shifts.map((s) => {
                  const on = s.shift.toLowerCase() === search.shift?.toLowerCase();
                  return (
                    <button
                      key={s.shift}
                      className={on ? "selected" : ""}
                      aria-pressed={on}
                      onClick={() => show({ shift: s.shift })}
                    >
                      {s.shift}
                      <b>{s.count}</b>
                    </button>
                  );
                })}
              </div>
            </div>
          </>
        )}
      </Loaded>
      <Section
        title="Active associates"
        action={
          data && (
            <span className="muted">
              {data.total} matching associates of {data.active}
            </span>
          )
        }
      >
        <div className="table-toolbar">
          <label className="search-field">
            <Search size={16} />
            <span className="sr-only">Search associates</span>
            <input
              type="search"
              maxLength={200}
              placeholder="Search associates, positions or IDs"
              value={typed}
              onChange={(e) => setTyped(e.target.value)}
            />
          </label>
          <Button onClick={() => show({ view: favorites ? undefined : "favorites" })}>
            <Heart size={15} fill={favorites ? "currentColor" : "none"} />
            {favorites ? "Show everyone" : "Show favorites"}
          </Button>
          {data && <SortChoice columns={data.columns} />}
        </div>
        {data && (
          <>
            {data.items.length > 0 ? (
              <RosterTable
                rows={data.items}
                columns={data.columns}
                open={(id) =>
                  navigate({ to: ".", search: (p) => ({ ...p, associate: String(id) }) })
                }
              />
            ) : (
              <Empty
                text={
                  filtered
                    ? "No associates match these filters."
                    : "No one is on assignment right now."
                }
              />
            )}
            <div className="pagination">
              <label>
                Rows per page{" "}
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    show({});
                  }}
                >
                  {ROSTER_PAGE_SIZES.map((n) => (
                    <option key={n}>{n}</option>
                  ))}
                </select>
              </label>
              <Pages page={page} last={Math.max(1, Math.ceil(data.total / data.pageSize))} />
            </div>
          </>
        )}
      </Section>
      <AssociateSheet />
    </>
  );
}

export function Pages({ page, last }: { page: number; last: number }) {
  const navigate = useNavigate();
  const go = (to: number) => navigate({ to: ".", search: (prev) => ({ ...prev, page: to }) });
  return (
    <>
      <span>
        Page {page} of {last}
      </span>
      <button
        className="icon-button"
        aria-label="Previous page"
        disabled={page <= 1}
        onClick={() => go(Math.min(page - 1, last))}
      >
        <ChevronLeft size={16} />
      </button>
      <button
        className="icon-button"
        aria-label="Next page"
        disabled={page >= last}
        onClick={() => go(page + 1)}
      >
        <ChevronRight size={16} />
      </button>
    </>
  );
}

/** Sorting without the table's headings, which phones do not show. */
function SortChoice({ columns }: { columns: RosterColumns }) {
  const search = useSearch();
  const navigate = useNavigate();
  const { sort, direction } = rosterSort(search.sort);
  const set = (value: string) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, sort: value }) });
  const down = direction === "desc";
  return (
    <span className="roster-sort">
      <label>
        <span className="sr-only">Sort by</span>
        <select value={sort} onChange={(e) => set(`${e.target.value}:${direction}`)}>
          {ROSTER_SORTS.filter(([, key]) => isShown(key, columns)).map(([label, key]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className="icon-button"
        aria-label={down ? "Descending. Sort ascending" : "Ascending. Sort descending"}
        onClick={() => set(`${sort}:${down ? "asc" : "desc"}`)}
      >
        {down ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
      </button>
    </span>
  );
}

function RosterTable({
  rows,
  columns,
  open,
}: {
  rows: RosterRow[];
  columns: RosterColumns;
  open: (id: number) => void;
}) {
  const search = useSearch();
  const navigate = useNavigate();
  const by = rosterSort(search.sort);
  const heading = (label: string, key: RosterSort) => {
    const on = by.sort === key;
    const next = on && by.direction === "asc" ? "desc" : "asc";
    return (
      <th aria-sort={on ? (by.direction === "asc" ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          className="sort-button"
          onClick={() =>
            navigate({
              to: ".",
              search: (prev) => ({ ...prev, page: undefined, sort: `${key}:${next}` }),
            })
          }
        >
          {label}
          {on && (by.direction === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
      </th>
    );
  };
  return (
    <div className="table-scroll">
      <table className="data-table roster-table">
        <thead>
          <tr>
            {heading("Associate", "name")}
            {heading("Position / department", "position")}
            {heading("Shift", "shift")}
            {columns.pay && heading("Pay / hr", "pay")}
            {columns.pay && heading("Bill / hr", "bill")}
            {heading("Start date", "start")}
            {heading("Hours", "hours")}
            {heading("Location", "location")}
          </tr>
        </thead>
        <tbody>
          {rows.map((a, i) => {
            const name = fullName(a);
            const ids = [
              `Bold: ${a.id}`,
              a.timerackId && `TimeRack: ${a.timerackId}`,
              a.vmsId && `VMS: ${a.vmsId}`,
            ].filter(Boolean);
            return (
              <tr key={a.id} onClick={() => open(a.id)}>
                <td>
                  <button className="person-cell" aria-label={`View ${name}`}>
                    <span className={`initials initials-${i % 3}`}>{initials(name)}</span>
                    <div>
                      <strong>
                        {name}
                        {a.isFavorite && (
                          <Heart
                            size={12}
                            fill="currentColor"
                            className="favorite-active"
                            aria-label="Favorite"
                          />
                        )}
                      </strong>
                      <small>{ids.join(" · ")}</small>
                    </div>
                  </button>
                </td>
                <td data-label="Position">
                  {a.position}
                  <small>{a.department}</small>
                </td>
                <td data-label="Shift">
                  <Badge>{a.shift}</Badge>
                </td>
                {columns.pay && <td data-label="Pay / hr">{hourly(a.payRate)}</td>}
                {columns.pay && <td data-label="Bill / hr">{hourly(a.billRate)}</td>}
                <td data-label="Start date">{a.startDate ? dateLabel(a.startDate) : "—"}</td>
                <td data-label="Hours">{a.hours}</td>
                <td data-label="Location">{a.location ?? "—"}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
