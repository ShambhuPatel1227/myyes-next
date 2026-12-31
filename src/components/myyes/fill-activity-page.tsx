"use client";

import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { BriefcaseBusiness, Check, Clock, Download, Users } from "lucide-react";
import { toast } from "sonner";
import { exportFillActivity, fillActivityOptions } from "@/api/fill-activity";
import {
  fillAccess,
  fillSpan,
  hasDates,
  ORDER_TONE,
  type FillBatch,
} from "@/domain/client-fill-activity";
import { dateLabel, sessionUser } from "@/domain/myyes";
import { SimpleBar } from "./charts";
import { useDemo } from "./context";
import { Badge, Button, Empty, Metric, PageHeading, PeriodControl, Section } from "./primitives";
import { RosterFreshness } from "./use-headcount";
import { Loaded, useOrderSites } from "./use-orders";
import { useNavigate, useSearch } from "@/lib/navigation";

const TITLE = "Fill Activity";
const SUBTITLE = "See how your open positions become placements.";

const weekLabel = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });

/** `/portal/ttf`: fills, the weekly trend and standing orders for the signed-in client. */
export function FillActivity() {
  const demo = useDemo();
  if (!demo.preview && !demo.operational) return <Activity />;
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE} />
      <Empty text="Fill activity is only shown to the client's own users, not in a staff preview." />
    </>
  );
}

function Activity() {
  const demo = useDemo();
  const user = sessionUser(demo.client);
  const access = fillAccess(user, false);
  const { query: siteQuery, sites, selected } = useOrderSites();
  const search = useSearch();
  const navigate = useNavigate();
  const show = (change: Partial<typeof search>) =>
    navigate({ to: ".", search: (prev) => ({ ...prev, ...change }) });
  const filter = {
    period: search.period,
    start: search.start,
    end: search.end,
    siteId: selected?.id,
  };
  const sitesReady = !search.location || siteQuery.isSuccess;
  const dated = hasDates(filter);
  const page = useQuery({
    ...fillActivityOptions(user.email, filter),
    enabled: sitesReady && dated,
    placeholderData: keepPreviousData,
  });
  const download = useMutation({
    mutationFn: () => exportFillActivity(filter),
    onSuccess: (file) => {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = `FillActivity${selected ? `_${selected.name.replace(/\W+/g, "_")}` : ""}.xlsx`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success("Fill activity exported");
    },
    onError: (error) => toast.error(error.message),
  });
  return (
    <>
      <PageHeading title={TITLE} subtitle={SUBTITLE}>
        <PeriodControl earliest={page.data?.availableFrom} />
        {access.export && (
          <Button
            disabled={download.isPending || !sitesReady || !dated}
            onClick={() => download.mutate()}
          >
            <Download size={15} />
            {download.isPending ? "Exporting…" : "Export"}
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
        <Loaded query={page}>
          {(data) => (
            <>
              <RosterFreshness at={data.lastUpdated} failed={data.updateFailed} />
              <div className="metrics-grid four">
                <Metric
                  title="Fills this period"
                  value={data.summary.totalFillsPeriod}
                  trend="positions filled"
                  icon={<Check size={16} />}
                />
                <Metric
                  title="Quick fill rate"
                  value={`${data.summary.quickFillPct}%`}
                  trend="One batch, within 14 days of the order"
                  icon={<Clock size={16} />}
                />
                <Metric
                  title="Standing orders"
                  value={data.summary.standingOrders}
                  trend="Three or more fill batches"
                  icon={<BriefcaseBusiness size={16} />}
                />
                <Metric
                  title="Average fills / week"
                  value={data.summary.averageFillsPerWeek}
                  trend="Last 12 weeks"
                  icon={<Users size={16} />}
                />
              </div>
              <p className="roster-note">
                These metrics depend on timely and accurate order entry. Weekly fill activity and
                standing orders are not limited to the chosen period.
              </p>
              <Section title="Weekly fill activity" subtitle="Last 12 weeks">
                {data.trend.length ? (
                  <SimpleBar
                    data={data.trend.map((week) => ({
                      name: weekLabel(week.weekStart),
                      value: week.fills,
                    }))}
                  />
                ) : (
                  <Empty text="No fills in the last 12 weeks." />
                )}
              </Section>
              {data.standing.length > 0 && (
                <Section title="Standing orders" subtitle={`${data.standing.length} orders`}>
                  <div className="table-scroll">
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Job title</th>
                          <th>Date opened</th>
                          <th>Total fills</th>
                          <th>Last fill</th>
                          <th>Recent (30d)</th>
                          <th>Batches</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.standing.map((order) => (
                          <tr key={order.reqId}>
                            <td>{order.jobTitle}</td>
                            <td>{dateLabel(order.dateOpened)}</td>
                            <td>{order.totalFills}</td>
                            <td>{dateLabel(order.lastFill)}</td>
                            <td>{order.recentFills30d}</td>
                            <td>{order.batches}</td>
                            <td>
                              <Badge tone={order.active ? "green" : "neutral"}>
                                {order.active ? "Active" : "Dormant"}
                              </Badge>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Section>
              )}
              <Section title="Fill details">
                {data.batches.length ? (
                  <FillTable rows={data.batches} />
                ) : (
                  <Empty text="No fill activity data for this period." />
                )}
              </Section>
            </>
          )}
        </Loaded>
      ) : (
        <Empty text="Choose both dates to see the fills between them." />
      )}
    </>
  );
}

const SORTS = [
  ["jobTitle", "Job title"],
  ["orderType", "Order type"],
  ["positions", "Positions"],
  ["fillStart", "Fill start"],
  ["fillEnd", "Fill end"],
  ["fills", "Fills"],
  ["fillSpanDays", "Fill span"],
] as const;
type SortKey = (typeof SORTS)[number][0];

function FillTable({ rows }: { rows: FillBatch[] }) {
  const [sort, setSort] = useState<SortKey>("fillEnd");
  const [direction, setDirection] = useState<"asc" | "desc">("desc");
  const ordered = [...rows].sort((a, b) => {
    const left = a[sort];
    const right = b[sort];
    const compared =
      typeof left === "number" && typeof right === "number"
        ? left - right
        : String(left).localeCompare(String(right));
    return direction === "asc" ? compared : -compared;
  });
  const change = (key: SortKey) => {
    if (sort === key) setDirection(direction === "asc" ? "desc" : "asc");
    else {
      setSort(key);
      setDirection(key === "fillEnd" || key === "fills" ? "desc" : "asc");
    }
  };
  return (
    <div className="table-scroll">
      <table className="data-table">
        <thead>
          <tr>
            {SORTS.map(([key, label]) => (
              <th key={key}>
                <button type="button" className="sort-button" onClick={() => change(key)}>
                  {label}
                </button>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ordered.map((row) => (
            <tr key={`${row.reqId}-${row.batchNum}`}>
              <td>{row.jobTitle}</td>
              <td>
                <Badge tone={ORDER_TONE[row.orderType]}>{row.orderType}</Badge>
              </td>
              <td>{row.positions || "—"}</td>
              <td>{dateLabel(row.fillStart)}</td>
              <td>{dateLabel(row.fillEnd)}</td>
              <td>{row.fills}</td>
              <td>{fillSpan(row.fillSpanDays)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
