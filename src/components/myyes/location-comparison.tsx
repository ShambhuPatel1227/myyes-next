"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowDown, ArrowUp, ArrowUpRight, Building2, Download, Info, MapPin } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { toast } from "sonner";
import { exportLocations, locationComparisonOptions } from "@/api/locations";
import { customRange, periodCode } from "@/domain/dashboard-layout";
import {
  chosenSites,
  comparisonAccess,
  comparisonSort,
  measured,
  measuresFor,
  missingParts,
  sortedSites,
  surveyNotice,
  toggledSites,
  type LocationComparisonData,
  type LocationNumbers,
  type LocationRow,
  type Measure,
} from "@/domain/location-comparison";
import { dateLabel, dayLabel, sessionUser, type User } from "@/domain/myyes";
import { Link, useNavigate, useSearch } from "@/lib/navigation";
import { axisTick, chartMotion, gridProps, tooltipProps } from "./charts";
import { useDemo } from "./context";
import { Button, Empty, PageHeading, PeriodControl, Section } from "./primitives";
import { SyncWarning, Updated } from "./sync-notes";
import { Loaded } from "./use-orders";

const TITLE = "Location Comparison";
const SUBTITLE = "Your locations side by side, with the numbers of each page.";

/** `/portal/locations`: every location the signed-in person may see, compared. */
export function LocationComparison() {
  const demo = useDemo();
  if (!demo.preview && !demo.operational) return <Comparison user={sessionUser(demo.client)} />;
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      <Empty
        text="The comparison is only shown to the client's own users, not in a staff preview."
        hint=""
      />
    </>
  );
}

function Comparison({ user }: { user: User }) {
  const access = comparisonAccess(user, false);
  const search = useSearch();
  const code = periodCode(search.period);
  const range = code === "custom" ? customRange(search.start, search.end) : null;
  const dated = code !== "custom" || range !== null;
  const period = { period: code, ...(range ?? {}) };
  const page = useQuery({ ...locationComparisonOptions(user, period), enabled: dated });
  const data = page.data;
  const chosen = chosenSites(search.sites, data?.sites ?? []);
  const comparable = data !== undefined && data.sites.length > 1;
  const download = useMutation({
    mutationFn: () =>
      exportLocations({
        ...period,
        siteIds: chosen.length < (data?.sites.length ?? 0) ? chosen.map((s) => s.id) : undefined,
      }),
    onSuccess: (file) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "LocationComparison.xlsx";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Location comparison exported");
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE}>
        <PeriodControl earliest={data?.availableFrom} latest={data?.today} />
        {access.export && (
          <Button
            disabled={!comparable || !dated}
            busy={download.isPending}
            onClick={() => download.mutate()}
          >
            <Download size={15} />
            {download.isPending ? "Exporting…" : "Export"}
          </Button>
        )}
      </PageHeading>
      {dated ? (
        <Loaded query={page}>
          {(loaded) =>
            loaded.sites.length > 1 ? (
              <Compared
                data={loaded}
                chosen={chosen}
                period={period}
                home={access.dashboard ? "/portal/dashboard" : "/portal/headcount"}
                retry={() => void page.refetch()}
                busy={page.isFetching}
              />
            ) : (
              <Empty
                text={
                  loaded.sites.length
                    ? `You have one location, ${loaded.sites[0]!.name}, so there is nothing to compare.`
                    : "You have no active locations yet."
                }
                hint={loaded.sites.length ? "" : "Ask your YES team to set up your locations."}
              />
            )
          }
        </Loaded>
      ) : (
        <Empty text="Choose both dates to compare the days between them." hint="" />
      )}
    </>
  );
}

type Period = { period: string; start?: string; end?: string };
const totalName = (data: LocationComparisonData) =>
  data.scope === "company" ? "Company total" : "Your locations total";

function Compared({
  data,
  chosen,
  period,
  home,
  retry,
  busy,
}: {
  data: LocationComparisonData;
  chosen: LocationRow[];
  period: Period;
  home: string;
  retry: () => void;
  busy: boolean;
}) {
  const search = useSearch();
  const navigate = useNavigate();
  const show = (change: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...change }) });
  const all = chosen.length === data.sites.length;
  const measures = measuresFor(data);
  const measure = measures.find((m) => m.key === search.view) ?? measures[0]!;
  const surveys = surveyNotice(data);
  const waiting = data.freshness.headcount?.lastUpdated === null;
  return (
    <>
      {data.sites.length > 2 && (
        <div className="location-toggle" role="group" aria-label="Locations to compare">
          <span>Compare:</span>
          <button
            type="button"
            className={all ? "active" : ""}
            aria-pressed={all}
            onClick={() => show({ sites: undefined })}
          >
            All {data.sites.length}
          </button>
          {data.sites.map((s) => {
            const on = chosen.includes(s);
            return (
              <button
                key={s.id}
                type="button"
                className={on ? "active" : ""}
                aria-pressed={on}
                disabled={on && chosen.length === 2}
                title={on && chosen.length === 2 ? "A comparison needs two locations" : undefined}
                onClick={() => show({ sites: toggledSites(s.id, chosen, data.sites) })}
              >
                {s.name}
              </button>
            );
          })}
        </div>
      )}
      <div className="snapshot-note">
        <Info size={12} aria-hidden="true" />
        <span>
          Starts, endings, turnover and fills: {dateLabel(data.period.start)} –{" "}
          {dateLabel(data.period.end)}
          {data.period.partial && " (partial)"}, Mountain Time. Everything else is as of now, and
          NPS covers every stored survey. <Updated freshness={data.freshness} />
        </span>
      </div>
      <SyncWarning freshness={data.freshness} />
      {waiting && (
        <p className="tracker-notice roster-warning" role="status">
          Headcount has not arrived yet, so the staffing numbers are not complete.
        </p>
      )}
      {data.unavailable.length > 0 && (
        <p className="tracker-notice roster-warning" role="status">
          Could not load {missingParts(data)}. These are shown as “—”.{" "}
          <Button small onClick={retry} disabled={busy}>
            Try again
          </Button>
        </p>
      )}
      <div className="location-cards">
        <Card name={totalName(data)} numbers={data.total} to={home} search={{ ...period }} total />
        {chosen.map((s) => (
          <Card
            key={s.id}
            name={s.name}
            numbers={s}
            to={home}
            search={{ ...period, location: s.name }}
          />
        ))}
      </div>
      <Section
        title={`${measure.label} by location`}
        subtitle={`${totalName(data)}: ${measured(measure, data.total, data)}`}
        action={
          <label className="filter-field">
            <span>Compare by</span>
            <select value={measure.key} onChange={(e) => show({ view: e.target.value })}>
              {measures.map((m) => (
                <option key={m.key} value={m.key}>
                  {m.label}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <MeasureChart measure={measure} sites={chosen} data={data} />
      </Section>
      <Section
        title="All numbers by location"
        subtitle="Choose a heading to sort, or a number to open its page"
      >
        <NumbersTable
          measures={measures.filter((m) => !m.chartOnly)}
          sites={chosen}
          data={data}
          period={period}
        />
        <p className="panel-note">
          The total counts each associate once, so it can be less than the locations together.
          {data.scope === "company" && " It includes work that is not linked to a location."}{" "}
          Turnover excludes conversions and uses average daily active associates.
          {surveys && ` ${surveys}`}
        </p>
      </Section>
      {data.metrics.includes("trend") && data.total.trend && (
        <Section
          title="Headcount trend by location"
          subtitle="Last 26 weeks, every chart on the same scale"
        >
          <Trends sites={chosen} />
        </Section>
      )}
    </>
  );
}

/** Associates and assignments of one location. It opens the dashboard for that location. */
function Card({
  name,
  numbers: { headcount, assignments },
  to,
  search,
  total = false,
}: {
  name: string;
  numbers: LocationNumbers;
  to: string;
  search: Record<string, string>;
  total?: boolean;
}) {
  return (
    <Link to={to} search={search} className="location-card" aria-label={`View ${name}`}>
      <span className="site-icon" aria-hidden="true">
        {total ? <Building2 size={19} /> : <MapPin size={19} />}
      </span>
      <div className="site-label">
        <strong>{name}</strong>
      </div>
      <div className="site-count">
        <strong>{headcount ?? "—"}</strong>
        <span>{headcount === 1 ? "associate" : "associates"}</span>
      </div>
      <div className="site-assignment">
        <strong>{assignments ?? "—"}</strong>
        <span>{assignments === 1 ? "assignment" : "assignments"}</span>
      </div>
      <ArrowUpRight size={17} aria-hidden="true" />
    </Link>
  );
}

function MeasureChart({
  measure,
  sites,
  data,
}: {
  measure: Measure;
  sites: LocationRow[];
  data: LocationComparisonData;
}) {
  const rows = sortedSites(sites, { key: measure.key, direction: "desc" }).map((s) => ({
    name: s.name,
    value: measure.value(s) ?? null,
    label: measured(measure, s, data),
  }));
  if (rows.every((r) => r.value === null))
    return <Empty text={`No ${measure.label} to compare here.`} hint="" />;
  const signed = measure.metric === "nps";
  return (
    <>
      <div className="chart-wrap">
        <ResponsiveContainer width="100%" height={rows.length * 42 + 40}>
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 4, right: 52, bottom: 0, left: 4 }}
          >
            <CartesianGrid {...gridProps} vertical horizontal={false} />
            <XAxis
              type="number"
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              tickFormatter={measure.show}
              {...(signed ? { domain: [-100, 100], ticks: [-100, -50, 0, 50, 100] } : {})}
              allowDecimals={["turnover", "fillRate", "rating"].includes(measure.key)}
            />
            <YAxis
              type="category"
              dataKey="name"
              width={120}
              interval={0}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              {...tooltipProps}
              formatter={(value) => [measure.show(Number(value)), measure.label]}
            />
            <Bar
              dataKey="value"
              fill="var(--chart-green)"
              maxBarSize={22}
              radius={[0, 4, 4, 0]}
              // 0 keeps a thin mark; a location without the number has none.
              minPointSize={(value: unknown) => (value === null || value === undefined ? 0 : 2)}
              {...chartMotion()}
            >
              <LabelList
                dataKey="label"
                position="right"
                style={{ fill: "var(--foreground)", fontSize: 12, fontWeight: 600 }}
              />
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="chart-data">
        <summary>View chart data</summary>
        <table>
          <thead>
            <tr>
              <th>Location</th>
              <th>{measure.label}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name}>
                <td>{r.name}</td>
                <td>{r.label}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}

function NumbersTable({
  measures,
  sites,
  data,
  period,
}: {
  measures: Measure[];
  sites: LocationRow[];
  data: LocationComparisonData;
  period: Period;
}) {
  const search = useSearch();
  const navigate = useNavigate();
  const by = comparisonSort(search.sort);
  const heading = (label: string, key: string) => {
    const on = by.key === key;
    // Names start at A, numbers at the highest.
    const first = key === "name" ? "asc" : "desc";
    const next = on ? (by.direction === "asc" ? "desc" : "asc") : first;
    return (
      <th key={key} aria-sort={on ? (by.direction === "asc" ? "ascending" : "descending") : "none"}>
        <button
          type="button"
          className="sort-button"
          onClick={() =>
            navigate({ to: ".", search: (prev) => ({ ...prev, sort: `${key}:${next}` }) })
          }
        >
          {label}
          {on && (by.direction === "asc" ? <ArrowUp size={12} /> : <ArrowDown size={12} />)}
        </button>
      </th>
    );
  };
  const cells = (row: LocationNumbers, location?: string) =>
    measures.map((m) => {
      const shown = measured(m, row, data);
      const note = m.note?.(row);
      return (
        <td key={m.key} data-label={m.label}>
          {location && shown !== "—" ? (
            <Link
              to={m.page}
              search={{ ...(m.dated ? period : {}), location }}
              aria-label={`${m.label} at ${location}: ${shown}`}
            >
              {shown}
            </Link>
          ) : (
            shown
          )}
          {note && <small>{note}</small>}
        </td>
      );
    });
  return (
    <div className="table-scroll">
      <table className="data-table roster-table compare-table" aria-label="All numbers by location">
        <thead>
          <tr>
            {heading("Location", "name")}
            {measures.map((m) => heading(m.label, m.key))}
          </tr>
        </thead>
        <tbody>
          {sortedSites(sites, by).map((s) => (
            <tr key={s.id}>
              <td>
                <strong>{s.name}</strong>
              </td>
              {cells(s, s.name)}
            </tr>
          ))}
          <tr className="compare-total">
            <td>
              <strong>{totalName(data)}</strong>
            </td>
            {cells(data.total)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** One small chart per location. The shared scale keeps their heights comparable. */
function Trends({ sites }: { sites: LocationRow[] }) {
  const top = Math.max(1, ...sites.flatMap((s) => (s.trend ?? []).map((w) => w.count)));
  return (
    <div className="mini-multiples">
      {sites.map((s) => {
        const rows = (s.trend ?? []).map((w) => ({ name: dayLabel(w.day), value: w.count }));
        return (
          <div className="mini-chart" key={s.id}>
            <h3>{s.name}</h3>
            <div style={{ height: 130 }}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={rows} margin={{ top: 6, right: 8, left: -26, bottom: 0 }}>
                  <CartesianGrid {...gridProps} />
                  <XAxis
                    dataKey="name"
                    tick={axisTick}
                    interval={8}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    tick={axisTick}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, top]}
                    allowDecimals={false}
                  />
                  <Tooltip {...tooltipProps} />
                  <Line
                    dataKey="value"
                    name="Associates"
                    stroke="var(--chart-green)"
                    strokeWidth={2}
                    dot={false}
                    {...chartMotion()}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <details className="chart-data">
              <summary>View chart data</summary>
              <table>
                <thead>
                  <tr>
                    <th>Week ending</th>
                    <th>Associates</th>
                  </tr>
                </thead>
                <tbody>
                  {(s.trend ?? []).map((w) => (
                    <tr key={w.day}>
                      <td>{dateLabel(w.day)}</td>
                      <td>{w.count}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        );
      })}
    </div>
  );
}
