"use client";

import { useEffect, useState, type ReactNode } from "react";
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type UseMutationResult,
} from "@tanstack/react-query";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Clock3,
  Download,
  Heart,
  Pencil,
  Search,
  Star,
  UserCheck,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { setFavorite } from "@/api/headcount";
import {
  exportFavorites,
  exportTeam,
  favoritesOptions,
  pastOptions,
  saveFavoriteNote,
  summaryOptions,
  talentOptions,
  teamOptions,
} from "@/api/ratings";
import { ROSTER_PAGE_SIZES } from "@/domain/client-headcount";
import {
  MOST_PEOPLE,
  RATING_TABS,
  ratingsAccess,
  ratingTab,
  TEAM_SORTS,
  TEAM_STATUS,
  teamSort,
  tierLabel,
  type Favorite,
  type PastTalent,
  type RatingsAccess,
  type RatingsSummary,
  type Talent,
  type TeamSort,
} from "@/domain/client-ratings";
import { dateLabel, sessionUser } from "@/domain/myyes";
import { useNavigate, useSearch } from "@/lib/navigation";
import { useDemo } from "./context";
import { Pages } from "./headcount-page";
import { Badge, Button, Empty, Metric, Modal, PageHeading, Section } from "./primitives";
import { RatingPanel, useRefreshRatings } from "./rating-panel";
import { RosterFreshness, RosterPreviewNotice } from "./use-headcount";
import { Loaded, useOrderSites } from "./use-orders";
import { SearchInput } from "./controls";

const TITLE = "Talent Ratings";
const SUBTITLE = "Recognize great associates, and ask the best ones back.";

/** `/portal/ratings`: rate the team, keep favorites and find people who worked here before. */
export function TalentRatings() {
  const demo = useDemo();
  if (!demo.preview && !demo.operational) return <Ratings />;
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      <RosterPreviewNotice />
    </>
  );
}

/** What every tab needs to show people and act on them. */
interface Pool {
  email: string;
  access: RatingsAccess;
  siteId: number | undefined;
  ready: boolean;
  chosen: ReadonlySet<number>;
  choose: (ids: number[], on: boolean) => void;
  open: (person: Shown) => void;
  favorite: UseMutationResult<unknown, Error, Talent>;
}
type Shown = Talent & Partial<Omit<Favorite & PastTalent, keyof Talent>>;

const download = (file: Blob, name: string) => {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = `${name}.xlsx`;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

function Ratings() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const { email } = user;
  const access = ratingsAccess(user, false);
  const { query: siteQuery, sites, selected, keep } = useOrderSites();
  const search = useSearch();
  const navigate = useNavigate();
  const refresh = useRefreshRatings(email);
  const tab = ratingTab(search.tab);
  // Until the sites are known, a site in the address cannot be turned into its number.
  const ready = !search.location || siteQuery.isSuccess;
  const siteId = selected?.id;
  const summary = useQuery({ ...summaryOptions(email, siteId), enabled: ready });
  // Kept over pages and tabs, so people can be gathered from several places.
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [shown, setShown] = useState<Shown | null>(null);
  const favorite = useMutation({
    mutationFn: (person: Talent) => setFavorite(person.id, !person.isFavorite),
    onSuccess: (answer, person) => {
      refresh();
      setShown((x) => (x?.id === person.id ? { ...x, ...answer } : x));
      toast.success(answer.isFavorite ? "Added to favorites" : "Removed from favorites");
    },
    onError: (error) => toast.error(error.message),
  });
  const save = useMutation({
    mutationFn: async () =>
      tab === "favorites"
        ? download(await exportFavorites(siteId), "Favorites")
        : download(
            await exportTeam({ search: search.q, shift: search.shift, siteId }),
            "Talent_Ratings",
          ),
    onSuccess: () => toast.success(tab === "favorites" ? "Favorites exported" : "Ratings exported"),
    onError: (error) => toast.error(error.message),
  });
  const show = (change: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, ...change }) });
  const pool: Pool = {
    email,
    access,
    siteId,
    ready,
    chosen,
    choose: (ids, on) =>
      setChosen((x) => {
        const next = new Set(x);
        for (const id of ids)
          if (on) next.add(id);
          else next.delete(id);
        return next;
      }),
    open: setShown,
    favorite,
  };
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE}>
        {access.export && tab !== "past" && (
          <Button
            disabled={save.isPending || !ready}
            title={
              tab === "team"
                ? "Rated associates that match the search, shift and location"
                : undefined
            }
            onClick={() => save.mutate()}
          >
            <Download size={15} />
            {save.isPending ? "Exporting…" : tab === "team" ? "Export ratings" : "Export favorites"}
          </Button>
        )}
      </PageHeading>
      {siteQuery.error && <Loaded query={siteQuery}>{() => null}</Loaded>}
      {sites.length > 1 && (
        <div className="location-toggle" role="group" aria-label="Location">
          <span>Location:</span>
          {[null, ...sites].map((site) => (
            <button
              key={site?.id ?? 0}
              className={siteId === site?.id ? "active" : ""}
              aria-pressed={siteId === site?.id}
              onClick={() => {
                setChosen(new Set());
                show({ location: site?.name });
              }}
            >
              {site?.name ?? `All ${sites.length}`}
            </button>
          ))}
        </div>
      )}
      <Loaded query={summary}>{(s) => <Cards summary={s} />}</Loaded>
      <Section title="Your talent pool">
        <div className="tabs padded-tabs" role="group" aria-label="Talent pool">
          {RATING_TABS.map(([key, label]) => (
            <button
              key={key}
              className={tab === key ? "active" : ""}
              aria-pressed={tab === key}
              onClick={() =>
                show({
                  tab: key,
                  q: undefined,
                  shift: undefined,
                  status: undefined,
                  sort: undefined,
                  view: undefined,
                })
              }
            >
              {label}
            </button>
          ))}
        </div>
        {tab === "team" && <Team pool={pool} summary={summary.data} />}
        {tab === "favorites" && <Favorites pool={pool} />}
        {tab === "past" && <Past pool={pool} />}
      </Section>
      {chosen.size > 0 && (
        <div className="selection-bar" role="region" aria-label="Selected associates">
          <span role="status">
            {chosen.size} selected
            {chosen.size > MOST_PEOPLE && `. One request can name ${MOST_PEOPLE}.`}
          </span>
          <Button onClick={() => setChosen(new Set())}>Clear</Button>
          <Button
            primary
            disabled={chosen.size > MOST_PEOPLE}
            onClick={() =>
              navigate({
                to: "/portal/requests/new",
                search: { type: "workers", people: [...chosen].join(","), ...keep },
              })
            }
          >
            Request workers
          </Button>
        </div>
      )}
      {shown && (
        <TalentDialog key={shown.id} person={shown} pool={pool} onClose={() => setShown(null)} />
      )}
    </>
  );
}

const Cards = ({ summary }: { summary: RatingsSummary }) => (
  <div className="metrics-grid three">
    <Metric
      title="Associates rated"
      value={summary.rated}
      trend="By everyone at your company"
      icon={<Star size={16} />}
    />
    <Metric
      title="Average composite score"
      value={summary.average === null ? "N/A" : summary.average.toFixed(1)}
      trend="Overall performance has 2x weight"
      icon={<Activity size={16} />}
    />
    <Metric
      title="My favorites"
      value={summary.favorites}
      trend="Your personal talent list"
      icon={<Heart size={16} />}
    />
  </div>
);

/** A search box that answers at once and asks the platform when the typing pauses. */
function SearchBox({ label, placeholder }: { label: string; placeholder: string }) {
  const search = useSearch();
  const navigate = useNavigate();
  const [typed, setTyped] = useState(search.q ?? "");
  const [sent, setSent] = useState(search.q);
  if (sent !== search.q) {
    setSent(search.q);
    setTyped(search.q ?? "");
  }
  useEffect(() => {
    const q = typed.trim() || undefined;
    if (q === (search.q || undefined)) return;
    const id = window.setTimeout(() => {
      setSent(q);
      navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, q }), replace: true });
    }, 300);
    return () => window.clearTimeout(id);
  }, [typed, search.q, navigate]);
  return (
    <SearchInput
      label={label}
      placeholder={placeholder}
      value={typed}
      onChange={setTyped}
      maxLength={200}
    />
  );
}

const usePage = () => Math.max(1, Math.trunc(useSearch().page ?? 1));

function Paging({
  data,
  pageSize,
  setPageSize,
}: {
  data: { total: number; pageSize: number };
  pageSize: number;
  setPageSize: (size: number) => void;
}) {
  const navigate = useNavigate();
  return (
    <div className="pagination">
      <label>
        Rows per page{" "}
        <select
          value={pageSize}
          onChange={(e) => {
            setPageSize(Number(e.target.value));
            navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined }) });
          }}
        >
          {ROSTER_PAGE_SIZES.map((n) => (
            <option key={n}>{n}</option>
          ))}
        </select>
      </label>
      <Pages page={usePage()} last={Math.max(1, Math.ceil(data.total / data.pageSize))} />
    </div>
  );
}

function Team({ pool, summary }: { pool: Pool; summary: RatingsSummary | undefined }) {
  const search = useSearch();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState<number>(ROSTER_PAGE_SIZES[0]);
  const team = useQuery({
    ...teamOptions(
      pool.email,
      {
        search: search.q,
        shift: search.shift,
        status: search.status,
        siteId: pool.siteId,
        sort: search.sort,
      },
      usePage(),
      pageSize,
    ),
    enabled: pool.ready,
    placeholderData: keepPreviousData,
  });
  const show = (change: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, page: undefined, ...change }) });
  const by = teamSort(search.sort);
  const shift = team.data?.shifts.find((s) => s.toLowerCase() === search.shift?.toLowerCase());
  const heading = (label: string, key: TeamSort) => {
    const on = by.sort === key;
    const next = on && by.direction === "asc" ? "desc" : "asc";
    return (
      <th aria-sort={on ? (by.direction === "asc" ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          className="sort-button"
          onClick={() => show({ sort: `${key}:${next}` })}
        >
          {label}
          {on && (by.direction === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
      </th>
    );
  };
  return (
    <>
      <div className="table-toolbar endings-toolbar">
        <SearchBox label="Search your team" placeholder="Search name, position or ID" />
        <span className="roster-sort">
          <select
            aria-label="Shift"
            value={shift ?? search.shift ?? ""}
            onChange={(e) => show({ shift: e.target.value || undefined })}
          >
            <option value="">All shifts</option>
            {/* A shift from the address stays visible when nobody works it now. */}
            {search.shift && !shift && <option>{search.shift}</option>}
            {team.data?.shifts.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
          <select
            aria-label="Status"
            value={TEAM_STATUS.find(([key]) => key === search.status)?.[0] ?? ""}
            onChange={(e) => show({ status: e.target.value || undefined })}
          >
            <option value="">All statuses</option>
            {TEAM_STATUS.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </span>
        <span className="roster-sort">
          <select
            aria-label="Sort by"
            value={by.sort}
            onChange={(e) => show({ sort: `${e.target.value}:${by.direction}` })}
          >
            {TEAM_SORTS.filter(
              ([, key]) => key !== "timerackId" || team.data?.columns.timerackId,
            ).map(([label, key]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          <button
            type="button"
            className="icon-button"
            aria-label={
              by.direction === "desc" ? "Descending. Sort ascending" : "Ascending. Sort descending"
            }
            onClick={() => show({ sort: `${by.sort}:${by.direction === "desc" ? "asc" : "desc"}` })}
          >
            {by.direction === "desc" ? <ArrowDown size={15} /> : <ArrowUp size={15} />}
          </button>
        </span>
        {team.data && (
          <span className="muted">
            {team.data.total} {team.data.total === 1 ? "associate" : "associates"}
          </span>
        )}
      </div>
      {summary && summary.active > 0 && (
        <div className="rated-progress">
          <progress
            value={summary.activeRated}
            max={summary.active}
            aria-label="Active associates rated"
          />
          <span>
            <b>{summary.activeRated}</b> of <b>{summary.active}</b> active associates rated
          </span>
        </div>
      )}
      <Loaded query={team}>
        {(data) => (
          <>
            {data.items.length > 0 ? (
              <div className="table-scroll">
                <table className="data-table roster-table">
                  <thead>
                    <tr>
                      {heading("Associate", "name")}
                      {heading("Position", "position")}
                      {heading("Shift", "shift")}
                      {heading("Start date", "start")}
                      {heading("Rating", "score")}
                      <th>Favorite</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((p) => (
                      <tr key={p.id} onClick={() => pool.open(p)}>
                        <Who person={p} pool={pool} />
                        <Position of={p} />
                        <td data-label="Shift">{p.shift ? <Badge>{p.shift}</Badge> : "—"}</td>
                        <td data-label="Start date">
                          {p.startDate ? dateLabel(p.startDate) : "—"}
                        </td>
                        <Score of={p} canRate={pool.access.rate} />
                        <HeartCell person={p} pool={pool} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                text={
                  search.q || search.shift || search.status || pool.siteId
                    ? "No associates match these filters."
                    : "No one is on assignment right now."
                }
              />
            )}
            <Paging data={data} pageSize={pageSize} setPageSize={setPageSize} />
            <div className="ratings-fresh">
              <RosterFreshness at={data.lastUpdated} failed={data.updateFailed} />
            </div>
          </>
        )}
      </Loaded>
    </>
  );
}

function Favorites({ pool }: { pool: Pool }) {
  const favorites = useQuery({
    ...favoritesOptions(pool.email, pool.siteId),
    enabled: pool.ready,
  });
  const [noting, setNoting] = useState<Favorite | null>(null);
  return (
    <Loaded query={favorites}>
      {({ items }) =>
        items.length === 0 ? (
          <Empty text="No favorites yet. Add an associate with the heart icon." hint="" />
        ) : (
          <>
            <div className="table-scroll">
              <table className="data-table roster-table">
                <thead>
                  <tr>
                    <th>Associate</th>
                    <th>Position</th>
                    <th>Status</th>
                    <th>Rating</th>
                    <th>Note</th>
                    <th>Favorite</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((p) => (
                    <tr key={p.id} onClick={() => pool.open(p)}>
                      <Who person={p} pool={pool} />
                      <Position of={p} />
                      <td data-label="Status">
                        <Badge tone={p.isActive ? "green" : "neutral"}>
                          {p.isActive ? "Active" : "Not on assignment"}
                        </Badge>
                        {p.endDate && <small>Left {dateLabel(p.endDate)}</small>}
                      </td>
                      <Score of={p} canRate={pool.access.rate} />
                      <td data-label="Note" className="favorite-note">
                        {pool.access.favorite ? (
                          <button
                            type="button"
                            className={p.note ? "text-link" : "action action-small"}
                            aria-label={`${p.note ? "Edit" : "Add"} note for ${p.name}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setNoting(p);
                            }}
                          >
                            <Pencil size={12} aria-hidden="true" /> {p.note || "Add note"}
                          </button>
                        ) : (
                          p.note || "—"
                        )}
                      </td>
                      <HeartCell person={p} pool={pool} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="ratings-hint">
              Only you see your favorites and their notes. Removing a favorite also removes its
              note.
            </p>
            {noting && (
              <NoteDialog
                key={noting.id}
                person={noting}
                email={pool.email}
                onClose={() => setNoting(null)}
              />
            )}
          </>
        )
      }
    </Loaded>
  );
}

function NoteDialog({
  person,
  email,
  onClose,
}: {
  person: Favorite;
  email: string;
  onClose: () => void;
}) {
  const refresh = useRefreshRatings(email);
  const [note, setNote] = useState(person.note);
  const save = useMutation({
    mutationFn: () => saveFavoriteNote(person.id, note.trim()),
    onSuccess: () => {
      refresh();
      onClose();
      toast.success("Note saved");
    },
  });
  return (
    <Modal open onClose={onClose} title={`Note for ${person.name}`}>
      <form
        className="rating-form"
        onSubmit={(e) => {
          e.preventDefault();
          if (!save.isPending) save.mutate();
        }}
      >
        <label>
          Your private note
          <textarea
            maxLength={2000}
            placeholder="Add a note about this associate"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </label>
        {save.error && (
          <p className="form-error" role="alert">
            {save.error.message}
          </p>
        )}
        <div className="form-actions">
          <Button onClick={onClose}>Cancel</Button>
          <Button primary type="submit" busy={save.isPending}>
            {save.isPending ? "Saving…" : "Save note"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function Past({ pool }: { pool: Pool }) {
  const search = useSearch();
  const navigate = useNavigate();
  const [pageSize, setPageSize] = useState<number>(ROSTER_PAGE_SIZES[0]);
  const months = search.view === "12" ? 12 : 24;
  const past = useQuery({
    ...pastOptions(
      pool.email,
      { search: search.q, siteId: pool.siteId, months },
      usePage(),
      pageSize,
    ),
    enabled: pool.ready,
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="table-toolbar endings-toolbar">
        <SearchBox label="Search past associates" placeholder="Search name or Bold ID" />
        <div className="segmented" role="group" aria-label="Left in the last">
          {([24, 12] as const).map((n) => (
            <button
              key={n}
              type="button"
              className={months === n ? "active" : ""}
              aria-pressed={months === n}
              onClick={() =>
                navigate({
                  to: ".",
                  search: (prev) => ({
                    ...prev,
                    page: undefined,
                    view: n === 12 ? "12" : undefined,
                  }),
                })
              }
            >
              Last {n} months
            </button>
          ))}
        </div>
      </div>
      <Loaded query={past}>
        {(data) => (
          <>
            <div className="metrics-grid three past-pool">
              <Metric
                title="Total in pool"
                value={data.pool.people.toLocaleString("en-US")}
                trend={`Left in the last ${months} months`}
                icon={<Users size={16} />}
              />
              <Metric
                title="Available now"
                value={data.pool.available.toLocaleString("en-US")}
                trend="Not on an assignment with YES"
                icon={<UserCheck size={16} />}
              />
              <Metric
                title="Total hours logged"
                value={Math.round(data.pool.hours).toLocaleString("en-US")}
                trend="By these associates with you"
                icon={<Clock3 size={16} />}
              />
            </div>
            {data.items.length > 0 ? (
              <div className="table-scroll">
                <table className="data-table roster-table">
                  <thead>
                    <tr>
                      <th>Associate</th>
                      <th>Status</th>
                      <th>Assignments</th>
                      <th>Total hours</th>
                      <th>Last worked</th>
                      <th>Rating</th>
                      <th>Favorite</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.items.map((p) => (
                      <tr key={p.id} onClick={() => pool.open(p)}>
                        <Who person={p} pool={pool} />
                        <td data-label="Status">
                          <Availability busy={p.onAssignment} />
                        </td>
                        <td data-label="Assignments">{p.assignments.length}</td>
                        <td data-label="Total hours">
                          {Math.round(p.hours).toLocaleString("en-US")}
                        </td>
                        <td data-label="Last worked">
                          {dateLabel(p.lastEndDate)}
                          <small>{p.position}</small>
                        </td>
                        <Score of={p} canRate={pool.access.rate} />
                        <HeartCell person={p} pool={pool} />
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Empty
                text={
                  search.q
                    ? "No past associates match this search."
                    : months === 12
                      ? "No one left in the last 12 months. Try 24 months."
                      : "No one left in the last 24 months."
                }
              />
            )}
            <Paging data={data} pageSize={pageSize} setPageSize={setPageSize} />
            <p className="ratings-hint">
              “On assignment” means the associate is working on another YES assignment now, so they
              may not be free at once.
            </p>
          </>
        )}
      </Loaded>
    </>
  );
}

const Availability = ({ busy }: { busy: boolean }) => (
  <Badge tone={busy ? "amber" : "green"}>{busy ? "On assignment" : "Available"}</Badge>
);

/** The name, with a box to choose the person for a request. */
function Who({ person, pool }: { person: Talent; pool: Pool }) {
  const barred = person.eligibleForRehire === false;
  return (
    <td>
      <div className="talent-who">
        {pool.access.request && (
          <input
            type="checkbox"
            aria-label={
              barred ? `${person.name} is not eligible for rehire` : `Select ${person.name}`
            }
            disabled={barred}
            checked={pool.chosen.has(person.id)}
            onClick={(e) => e.stopPropagation()}
            onChange={(e) => pool.choose([person.id], e.target.checked)}
          />
        )}
        <button className="person-cell" aria-label={`View ${person.name}`}>
          <div>
            <strong>{person.name}</strong>
            <small>
              Bold: {person.id}
              {person.timerackId && ` · TimeRack: ${person.timerackId}`}
            </small>
            {barred && <small className="not-eligible">Not eligible for rehire</small>}
          </div>
        </button>
      </div>
    </td>
  );
}

const Position = ({ of }: { of: Talent }) => (
  <td data-label="Position">
    {of.position || "—"}
    <small>{of.location}</small>
  </td>
);

const Score = ({ of, canRate }: { of: Talent; canRate: boolean }) => (
  <td data-label="Rating">
    {of.score === null ? (
      canRate ? (
        // The row opens the associate, where the rating form is.
        <Button small className="talent-rate" label={`Rate ${of.name}`}>
          <Star size={15} fill="currentColor" aria-hidden="true" /> Rate
        </Button>
      ) : (
        <span className="muted">Not rated</span>
      )
    ) : (
      <>
        <span className="talent-score">
          <Star size={14} fill="currentColor" aria-hidden="true" /> <b>{of.score.toFixed(1)}</b>
        </span>
        <small>
          {of.tier && tierLabel(of.tier)} · {of.raters} {of.raters === 1 ? "rater" : "raters"}
        </small>
      </>
    )}
  </td>
);

const HeartCell = ({ person, pool }: { person: Talent; pool: Pool }) => (
  <td data-label="Favorite">
    <button
      type="button"
      className={`icon-button ${person.isFavorite ? "favorite-active" : ""}`}
      aria-label={`Favorite ${person.name}`}
      aria-pressed={person.isFavorite}
      disabled={!pool.access.favorite || pool.favorite.isPending}
      onClick={(e) => {
        e.stopPropagation();
        pool.favorite.mutate(person);
      }}
    >
      <Heart size={18} fill={person.isFavorite ? "currentColor" : "none"} />
    </button>
  </td>
);

/** One associate: their work here, the client's ratings and the person's own stars. */
function TalentDialog({
  person,
  pool,
  onClose,
}: {
  person: Shown;
  pool: Pool;
  onClose: () => void;
}) {
  const cache = useQueryClient();
  const query = talentOptions(pool.email, person.id);
  const talent = useQuery(query);
  const facts: [string, ReactNode][] = [
    ["Position", person.position],
    ["Location", person.location],
    ["Shift", person.shift],
    ["Bold ID", person.id],
    ["TimeRack ID", person.timerackId],
    ["Start date", person.startDate && dateLabel(person.startDate)],
    ["Rehire", person.eligibleForRehire === false && "Not eligible for rehire"],
  ];
  return (
    <Modal open onClose={onClose} title={person.name}>
      <div className="info-grid">
        {facts.map(
          ([label, value]) =>
            value && (
              <div key={label}>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            ),
        )}
      </div>
      {person.assignments && (
        <section aria-label="Assignments with you">
          <h3 className="ending-heading">Assignments with you</h3>
          {person.assignments.map((a, i) => (
            <div className="placement" key={i}>
              <p>
                <strong>{a.position}</strong>
                <small>
                  {[
                    `${a.startDate ? dateLabel(a.startDate) : "Start not recorded"} → ${dateLabel(a.endDate)}`,
                    `${Math.round(a.hours).toLocaleString("en-US")} hours`,
                    a.endReason,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </p>
            </div>
          ))}
        </section>
      )}
      {pool.access.favorite && (
        <Button disabled={pool.favorite.isPending} onClick={() => pool.favorite.mutate(person)}>
          <Heart size={16} fill={person.isFavorite ? "currentColor" : "none"} />
          {person.isFavorite ? "Remove from favorites" : "Add to favorites"}
        </Button>
      )}
      {/* The form waits for the answer, so it always starts from the person's saved stars. */}
      <Loaded query={talent}>
        {({ rating, canRate }) => (
          <RatingPanel
            id={person.id}
            email={pool.email}
            rating={rating}
            canRate={canRate}
            startOpen={!rating.categories.some((c) => c.mine)}
            onSaved={(next) =>
              cache.setQueryData(query.queryKey, (old) => (old ? { ...old, rating: next } : old))
            }
          />
        )}
      </Loaded>
    </Modal>
  );
}
