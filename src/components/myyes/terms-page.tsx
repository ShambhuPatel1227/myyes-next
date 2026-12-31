"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarDays,
  Check,
  Download,
  Search,
  Star,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { endingsOptions, exportEndings } from "@/api/terms";
import { ROSTER_PAGE_SIZES } from "@/domain/client-headcount";
import {
  ENDING_SORTS,
  ENDING_TYPES,
  endingSort,
  hasDates,
  isEndingType,
  tenure,
  termsAccess,
  TYPE_CODES,
  type Ending,
  type EndingsPage,
  type EndingSort,
} from "@/domain/client-terms";
import { dateLabel, sessionUser } from "@/domain/myyes";
import { useNavigate, useSearch } from "@/lib/navigation";
import { useDemo } from "./context";
import { SavedViews } from "./extras";
import { Pages } from "./headcount-page";
import { Badge, Button, Empty, Metric, PageHeading, PeriodControl, Section } from "./primitives";
import { EndingsHistory } from "./terms-history";
import { EndingDialog } from "./terms-review";
import { RosterFreshness, RosterPreviewNotice } from "./use-headcount";
import { Loaded, useOrderSites } from "./use-orders";

const TITLE = "Terminations";
const SUBTITLE = "Whose assignment ended, when and why.";

/** `/portal/terms`: the client's associates whose assignment ended in the chosen period. */
export function Terminations() {
  const demo = useDemo();
  if (!demo.preview && !demo.operational) return <Endings />;
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      <RosterPreviewNotice />
    </>
  );
}

function Endings() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const access = termsAccess(user, false);
  const { query: siteQuery, sites, selected } = useOrderSites();
  const search = useSearch();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState<number>(ROSTER_PAGE_SIZES[0]);
  const [open, setOpen] = useState<Ending | null>(null);
  const page = Math.max(1, Math.trunc(search.page ?? 1));
  const type = isEndingType(search.type) ? search.type : undefined;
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
    period: search.period,
    start: search.start,
    end: search.end,
    search: search.q,
    type,
    reason: search.reason,
    siteId: selected?.id,
    sort: search.sort,
  };
  // Until the sites are known, a site in the address cannot be turned into its number.
  const sitesReady = !search.location || siteQuery.isSuccess;
  const dated = hasDates(filter);
  const endings = useQuery({
    ...endingsOptions(user.email, filter, page, pageSize),
    enabled: sitesReady && dated,
    placeholderData: keepPreviousData,
  });
  const download = useMutation({
    mutationFn: () => exportEndings(filter),
    onSuccess: (file) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Terminations${selected ? `_${selected.name.replace(/\W+/g, "_")}` : ""}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Terminations exported");
    },
    onError: (error) => toast.error(error.message),
  });
  const filtered = Boolean(search.q || type || search.reason);
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE}>
        <SavedViews page="terms" />
        <PeriodControl earliest={endings.data?.availableFrom} />
        {access.export && (
          <Button
            disabled={download.isPending || !sitesReady || !dated}
            onClick={() => download.mutate()}
          >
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
      {dated ? (
        <Loaded query={endings}>
          {(data) => (
            <>
              <RosterFreshness at={data.lastUpdated} failed={data.updateFailed} />
              <Summary
                data={data}
                chosen={{ type, reason: search.reason }}
                onType={(next) => show({ type: next, reason: undefined })}
                onReason={(reason) => show({ reason })}
              />
            </>
          )}
        </Loaded>
      ) : (
        <Empty text="Choose both dates to see the endings between them." />
      )}
      <EndingsHistory email={user.email} siteId={selected?.id} ready={sitesReady} />
      {dated && (
        <Section
          title="Termination details"
          subtitle="Each associate is counted once, by their latest ending in the period. An ending does not always mean the associate left."
          action={
            endings.data && (
              <span className="muted">
                {endings.data.total} of {endings.data.periodTotal} associates
              </span>
            )
          }
        >
          <div className="table-toolbar endings-toolbar">
            <label className="search-field">
              <Search size={16} />
              <span className="sr-only">Search endings</span>
              <input
                type="search"
                maxLength={200}
                placeholder="Search name, position, reason or ID"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
              />
            </label>
            <span className="roster-sort">
              <select
                aria-label="Type"
                value={type ?? ""}
                onChange={(e) => show({ type: e.target.value || undefined, reason: undefined })}
              >
                <option value="">All types</option>
                {TYPE_CODES.map((code) => (
                  <option key={code} value={code}>
                    {ENDING_TYPES[code][0]}
                  </option>
                ))}
              </select>
              <ReasonChoice
                options={endings.data?.reasonOptions ?? []}
                value={search.reason}
                onChange={(reason) => show({ reason })}
              />
            </span>
            {endings.data && <SortChoice timerack={endings.data.columns.timerackId} />}
            {filtered && (
              <Button
                onClick={() => {
                  setTyped("");
                  show({ q: undefined, type: undefined, reason: undefined });
                }}
              >
                Clear filters
              </Button>
            )}
          </div>
          {endings.data && (
            <>
              {endings.data.items.length > 0 ? (
                <EndingsTable data={endings.data} open={setOpen} canReview={access.review} />
              ) : (
                <Empty
                  text={
                    endings.data.periodTotal > 0
                      ? "No endings match these filters."
                      : "No assignments ended in this period."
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
                <Pages
                  page={page}
                  last={Math.max(1, Math.ceil(endings.data.total / endings.data.pageSize))}
                />
              </div>
            </>
          )}
        </Section>
      )}
      {open && (
        <EndingDialog
          ending={open}
          email={user.email}
          access={access}
          onClose={() => setOpen(null)}
        />
      )}
    </>
  );
}

function Summary({
  data,
  chosen,
  onType,
  onReason,
}: {
  data: EndingsPage;
  chosen: { type: string | undefined; reason: string | undefined };
  onType: (type: string | undefined) => void;
  onReason: (reason: string | undefined) => void;
}) {
  const { period, total, types, reasons } = data;
  const isChosen = (reason: string) => reason.toLowerCase() === chosen.reason?.toLowerCase();
  return (
    <>
      <p className="roster-note endings-period" role="status">
        {dateLabel(period.start)} – {dateLabel(period.end)}
        {period.partial && " (partial)"} · Mountain Time
      </p>
      <div className="metrics-grid four">
        <Metric
          title="Associate endings"
          value={total}
          trend={total === data.periodTotal ? "In this period" : `Matching, of ${data.periodTotal}`}
          icon={<Users size={16} />}
        />
        <Metric
          title="Converted"
          value={types.converted}
          trend="Client payroll"
          icon={<Check size={16} />}
        />
        <Metric
          title="Average tenure"
          value={tenure(data.averageTenure)}
          trend="At assignment end"
          icon={<CalendarDays size={16} />}
        />
        <Metric
          title="Turnover"
          value={data.turnover === null ? "N/A" : `${data.turnover.toFixed(1)}%`}
          trend="Whole period, no conversions"
          icon={<ArrowUpDown size={16} />}
        />
      </div>
      <div className="two-columns">
        <Section title="Endings by type">
          {total > 0 && (
            <div className="endings-bar" aria-hidden="true">
              {TYPE_CODES.filter((code) => types[code] > 0).map((code) => (
                <i
                  key={code}
                  style={{ background: ENDING_TYPES[code][1], flexGrow: types[code] }}
                />
              ))}
            </div>
          )}
          <div className="endings-choices" role="group" aria-label="Type">
            {TYPE_CODES.map((code) => (
              <button
                key={code}
                type="button"
                aria-pressed={chosen.type === code}
                onClick={() => onType(chosen.type === code ? undefined : code)}
              >
                <i style={{ background: ENDING_TYPES[code][1] }} aria-hidden="true" />
                <span>{ENDING_TYPES[code][0]}</span>
                <b>{types[code]}</b>
              </button>
            ))}
          </div>
        </Section>
        <Section title="Endings by reason">
          <div className="endings-choices is-long" role="group" aria-label="Reason">
            {reasons.length === 0 && <p className="muted">No matching endings.</p>}
            {reasons.map((r) => (
              <button
                key={r.reason}
                type="button"
                aria-pressed={isChosen(r.reason)}
                onClick={() => onReason(isChosen(r.reason) ? undefined : r.reason)}
              >
                <span>
                  {r.reason}
                  <em aria-hidden="true">
                    <i style={{ width: `${(100 * r.count) / total}%` }} />
                  </em>
                </span>
                <b>{r.count}</b>
              </button>
            ))}
          </div>
        </Section>
      </div>
    </>
  );
}

function ReasonChoice({
  options,
  value,
  onChange,
}: {
  options: string[];
  value: string | undefined;
  onChange: (reason: string | undefined) => void;
}) {
  const known = options.find((o) => o.toLowerCase() === value?.toLowerCase());
  return (
    <select
      aria-label="Reason"
      value={known ?? value ?? ""}
      onChange={(e) => onChange(e.target.value || undefined)}
    >
      <option value="">All reasons</option>
      {/* A reason from the address stays visible when this period does not have it. */}
      {value && !known && <option>{value}</option>}
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}

/** Sorting without the table's headings, which phones do not show. */
function SortChoice({ timerack }: { timerack: boolean }) {
  const search = useSearch();
  const navigate = useNavigate();
  const { sort, direction } = endingSort(search.sort);
  const set = (value: string) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, sort: value }) });
  const down = direction === "desc";
  return (
    <span className="roster-sort">
      <select
        aria-label="Sort by"
        value={sort}
        onChange={(e) => set(`${e.target.value}:${direction}`)}
      >
        {ENDING_SORTS.filter(([, key]) => key !== "timerackId" || timerack).map(([label, key]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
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

function EndingsTable({
  data,
  open,
  canReview,
}: {
  data: EndingsPage;
  open: (ending: Ending) => void;
  canReview: boolean;
}) {
  const search = useSearch();
  const navigate = useNavigate();
  const by = endingSort(search.sort);
  const heading = (label: string, key: EndingSort) => {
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
            {heading("Position", "position")}
            {heading("Start date", "start")}
            {heading("End date", "end")}
            {heading("Tenure", "tenure")}
            {heading("Type and reason", "category")}
            <th>Review</th>
          </tr>
        </thead>
        <tbody>
          {data.items.map((e) => (
            <tr key={e.id} onClick={() => open(e)}>
              <td>
                <button className="person-cell" aria-label={`View ${e.name}`}>
                  <div>
                    <strong>{e.name}</strong>
                    <small>
                      Bold: {e.id}
                      {e.timerackId && ` · TimeRack: ${e.timerackId}`}
                    </small>
                  </div>
                </button>
              </td>
              <td data-label="Position">
                {e.position || "—"}
                <small className="ending-site">{e.location}</small>
              </td>
              <td data-label="Start date">{e.startDate ? dateLabel(e.startDate) : "—"}</td>
              <td data-label="End date">
                {dateLabel(e.endDate)}
                {e.others.length > 0 && <small>+{e.others.length} earlier</small>}
              </td>
              <td data-label="Tenure">{tenure(e.tenureDays)}</td>
              <td data-label="Type and reason">
                <Badge tone={e.category === "converted" ? "green" : "neutral"}>
                  {ENDING_TYPES[e.category][0]}
                </Badge>
                <small className="ending-reason">{e.reason}</small>
              </td>
              <td data-label="Review">
                <span className="text-link">
                  {e.myRating ? (
                    <>
                      <Star size={13} fill="currentColor" aria-hidden="true" /> {e.myRating}/5
                    </>
                  ) : canReview ? (
                    "Review"
                  ) : (
                    "View"
                  )}
                </span>
                {e.reviews > 0 && (
                  <small>
                    {e.reviews} {e.reviews === 1 ? "review" : "reviews"}
                  </small>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
