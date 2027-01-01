"use client";

import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { Link } from "@/lib/navigation";
import {
  reasonText,
  type DashboardWidgets,
  type Reason,
  type WidgetData,
} from "@/domain/client-dashboard";
import { npsText, npsTone } from "@/domain/client-nps";
import { monthLabel } from "@/domain/client-terms";
import { widgetDef } from "@/domain/dashboard-layout";
import { dateLabel, dayLabel, money } from "@/domain/myyes";
import { EndingsChart, HeadcountChart, SimpleBar } from "./charts";
import { NpsSplit } from "./nps-parts";
import { Kpi, PeopleTable } from "./dashboard-widget-parts";
import { Badge, Empty, Section } from "./primitives";

type WidgetKey = Exclude<keyof DashboardWidgets, "forecast">;
type Search = Record<string, string>;
interface Place {
  /** The chosen location, for links that keep it. */
  keep: Search;
  /** The chosen period, for links to pages that have one. */
  period: Search;
  /** Whether names open their Headcount page. */
  headcount: boolean;
}

const more = (to: string, search: Search, label: string) => (
  <Link className="text-link" to={to} search={search}>
    {label} <ArrowUpRight size={14} />
  </Link>
);
const WHOLE = { allowDecimals: false };
const DOLLARS = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
});
const Note = ({ children }: { children: ReactNode }) => <p className="widget-note">{children}</p>;
const LEVEL = {
  watch: ["14+ days", "neutral"],
  late: ["30+ days", "amber"],
  critical: ["60+ days", "rose"],
} as const;
const COVERAGE = { good: "green", fair: "amber", low: "rose" } as const;

/** How each widget shows its numbers, and the link in its heading. Cards have no frame. */
const BODIES: {
  [K in WidgetKey]: (data: WidgetData<K>, place: Place) => ReactNode;
} = {
  "headcount-card": (d) => (
    <Kpi id="headcount-card" value={d.value} note="On assignment now, whatever the period" />
  ),
  "starts-card": (d) => <Kpi id="starts-card" value={d.value} note="New starts in this period" />,
  "terms-card": (d) => <Kpi id="terms-card" value={d.value} note="Endings in this period" />,
  "turnover-card": (d) => (
    <Kpi
      id="turnover-card"
      value={d.value === null ? "N/A" : `${d.value.toFixed(1)}%`}
      note="In this period, without conversions"
    />
  ),
  "orders-card": (d) => (
    <Kpi id="orders-card" value={d.value} note={`${d.stale} open 30+ days and not filled`} />
  ),
  "ttf-card": (d) => (
    <Kpi
      id="ttf-card"
      value={d.value}
      note={`On ${d.orders} ${d.orders === 1 ? "order" : "orders"} in this period`}
    />
  ),
  "ar-card": (d) => (
    <Kpi
      id="ar-card"
      value={money(d.value)}
      note={`${d.unpaid} unpaid, ${d.pastDue} past due · ${dateLabel(d.asOf)}`}
    />
  ),
  "ar-aging": ({ aging, asOf }) => (
    <>
      <SimpleBar
        data={[
          { name: "Current", value: Math.round(aging.current) },
          { name: "1–30", value: Math.round(aging.days1to30) },
          { name: "31–60", value: Math.round(aging.days31to60) },
          { name: "61–90", value: Math.round(aging.days61to90) },
          { name: "90+", value: Math.round(aging.days90plus) },
          ...(aging.unknownDue ? [{ name: "No date", value: Math.round(aging.unknownDue) }] : []),
        ]}
        color="var(--chart-sage)"
        axis={{ tickFormatter: (n) => DOLLARS.format(n) }}
      />
      <Note>
        Unpaid dollars by days past due, as of {dateLabel(asOf)}.
        {aging.credits < 0 && ` Credits of ${money(-aging.credits)} are not included.`}
      </Note>
    </>
  ),
  "headcount-trend": ({ weeks }) => (
    <>
      <HeadcountChart rows={weeks.map((w) => ({ name: dayLabel(w.day), value: w.count }))} />
      <Note>Active associates each Saturday, the last {weeks.length} weeks.</Note>
    </>
  ),
  "terms-by-month": ({ months }) => (
    <>
      <EndingsChart
        data={months.map(({ month, partial, types }) => ({
          name: `${monthLabel(month).replace(/ \d+$/, "")}${partial ? "*" : ""}`,
          ...types,
        }))}
      />
      <Note>The last 12 months, whatever the period. *This month so far.</Note>
    </>
  ),
  "terms-by-reason": ({ total, reasons }, { keep, period }) =>
    total === 0 ? (
      <Empty text="No assignments ended in this period." hint="" />
    ) : (
      <>
        <div className="reason-list">
          {reasons.slice(0, 6).map(({ reason, count }) => {
            const percent = Math.round((count / total) * 100);
            return (
              <div className="reason" key={reason}>
                <div>
                  <span>{reason}</span>
                  <strong>
                    {count}
                    <small>{percent}%</small>
                  </strong>
                </div>
                <div className="reason-track">
                  <i style={{ width: `${percent}%` }} />
                </div>
              </div>
            );
          })}
        </div>
        <Link className="panel-bottom-link" to="/portal/terms" search={{ ...period, ...keep }}>
          {reasons.length > 6 ? `View all ${reasons.length} reasons` : "View all associate endings"}{" "}
          <ArrowRight size={14} />
        </Link>
      </>
    ),
  "conversion-tracker": ({ months }) => {
    const converted = months.reduce((sum, m) => sum + m.converted, 0);
    const endings = months.reduce((sum, m) => sum + m.endings, 0);
    return (
      <>
        <SimpleBar
          axis={WHOLE}
          data={months.map((m) => ({
            name: monthLabel(m.month).replace(/ \d+$/, ""),
            value: m.converted,
          }))}
        />
        <Note>
          {endings
            ? `${converted} of ${endings} endings in 12 months were conversions to your payroll (${((converted / endings) * 100).toFixed(1)}%).`
            : "No endings in the last 12 months."}
        </Note>
      </>
    );
  },
  "shifts-breakdown": ({ shifts }) =>
    shifts.length ? (
      <SimpleBar axis={WHOLE} data={shifts.map((s) => ({ name: s.shift, value: s.count }))} />
    ) : (
      <Empty text="No active associates in this view." hint="" />
    ),
  "tenure-dist": ({ buckets, undated }) => (
    <>
      <SimpleBar axis={WHOLE} data={buckets.map((b) => ({ name: b.name, value: b.count }))} />
      {undated > 0 && <Note>{undated} without a start date are not included.</Note>}
    </>
  ),
  "ttf-trend": ({ weeks }) =>
    weeks.length ? (
      <SimpleBar
        axis={WHOLE}
        data={weeks.map((w) => ({ name: dayLabel(w.weekStart), value: w.fills }))}
      />
    ) : (
      <Empty text="No fills in the last 12 weeks." hint="" />
    ),
  "hours-by-dept": ({ departments, from, to }) =>
    from && to ? (
      <>
        <SimpleBar data={departments.map((d) => ({ name: d.department, value: d.hours }))} />
        <Note>
          Billed hours, {dateLabel(from)} – {dateLabel(to)}.
        </Note>
      </>
    ) : (
      <Empty text="No billed hours have arrived yet." hint="" />
    ),
  "weekly-cost-hrs": ({ weeks }) => (
    <>
      {weeks.length ? (
        <SimpleBar
          data={weeks.map((w) => ({
            name: `${dayLabel(w.weekStart)}${w.partial ? "*" : ""}`,
            value: w.hours,
          }))}
        />
      ) : (
        <Empty text="No billed hours have arrived yet." hint="" />
      )}
      <Note>
        Billed hours per week. Weekly cost is not available yet; your invoices have the billed
        amounts.{weeks.some((w) => w.partial) && " *Week not complete."}
      </Note>
    </>
  ),
  "recent-starts": ({ items }, { headcount, keep }) => (
    <PeopleTable
      rows={items}
      dateName="Started"
      opens={headcount ? (p) => ({ associate: String(p.id), ...keep }) : undefined}
    />
  ),
  "recent-terms": ({ items }) => <PeopleTable rows={items} dateName="Ended" />,
  "open-orders-list": ({ items, total }, { keep }) =>
    items.length ? (
      <div className="widget-rows">
        {items.map((o) => (
          <Link key={o.key} to="/portal/orders/$id" params={{ id: o.key }} search={keep}>
            <span>
              <strong>{o.title}</strong>
              <small>
                {[
                  o.key,
                  o.site?.name,
                  o.jobNumber === null ? "No job order yet" : `${o.filled}/${o.requested} filled`,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <small>
              {o.daysOpen} {o.daysOpen === 1 ? "day" : "days"}
            </small>
          </Link>
        ))}
        {total > items.length && (
          <small>
            The {items.length} oldest of {total} are shown.
          </small>
        )}
      </div>
    ) : (
      <Empty text="No open orders." hint="" />
    ),
  "shift-coverage": ({ shifts }) =>
    shifts.length ? (
      <div className="widget-rows">
        {shifts.map((s) => (
          <div key={s.shift}>
            <span>
              <strong>{s.shift}</strong>
              <small>
                {s.filled} of {s.requested} positions filled
                {s.gap > 0 && `, ${s.gap} to go`}
              </small>
            </span>
            <Badge tone={COVERAGE[s.level]}>{Math.round(s.percent)}%</Badge>
          </div>
        ))}
      </div>
    ) : (
      <Empty text="No job orders in this view." hint="" />
    ),
  "nps-score": (d) =>
    d.nps === null ? (
      <Empty text="No survey scores yet." hint="" />
    ) : (
      <>
        <div className={`nps-score nps-tone-${npsTone(d.nps)}`}>
          {npsText(d.nps)}
          <small>
            From {d.answers} {d.answers === 1 ? "score" : "scores"}
            {d.lastSurveyOn && ` · last survey ${dayLabel(d.lastSurveyOn)}`}
          </small>
        </div>
        <NpsSplit score={d} legend={false} />
        <Note>
          All surveys so far, whatever the period.{" "}
          {d.feed.state !== "active" && "New survey updates are not arriving now."}
        </Note>
      </>
    ),
  "order-expirations": ({ items, total }, { keep }) =>
    items.length ? (
      <div className="widget-rows">
        {items.map((o) => (
          <Link key={o.key} to="/portal/orders/$id" params={{ id: o.key }} search={keep}>
            <span>
              <strong>{o.title}</strong>
              <small>
                {[o.key, o.site, `${o.open} still open`, `${o.daysOpen} days`]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </span>
            <Badge tone={LEVEL[o.level][1]}>{LEVEL[o.level][0]}</Badge>
          </Link>
        ))}
        {total > items.length && <small>And {total - items.length} more.</small>}
      </div>
    ) : (
      <Empty text="No unfilled order has been open 14 days or more." hint="" />
    ),
};

const LINKS: Partial<Record<WidgetKey, (place: Place) => ReactNode>> = {
  "recent-starts": ({ keep, headcount }) =>
    headcount && more("/portal/headcount", keep, "View headcount"),
  "recent-terms": ({ keep }) => more("/portal/terms", keep, "View endings"),
  "open-orders-list": ({ keep }) => more("/portal/orders", keep, "View all orders"),
  "order-expirations": ({ keep }) =>
    more("/portal/orders", { sort: "daysOpen:desc", ...keep }, "View by age"),
  "conversion-tracker": ({ keep }) => more("/portal/terms", keep, "View endings"),
  "ttf-trend": ({ keep }) => more("/portal/ttf", keep, "View fill activity"),
  "nps-score": ({ keep }) => more("/portal/nps", keep, "View surveys"),
  "ar-aging": () => more("/portal/invoices", {}, "View invoices"),
};

export const Unavailable = ({ why }: { why: Reason }) => (
  <Empty text="Not available" hint={reasonText(why)} />
);

/**
 * The widgets by id. Each shows its own loading or unavailable state, so one that fails never hides
 * the others.
 */
export function widgetViews(
  ids: string[],
  widgets: DashboardWidgets | undefined,
  place: Place,
  problem: string | null,
): Record<string, ReactNode> {
  const view = (id: string) => {
    const def = widgetDef(id);
    if (!def) return null;
    const entry = widgets?.[id as keyof DashboardWidgets];
    const framed = (body: ReactNode, action?: ReactNode) => (
      <Section title={def.title} action={action}>
        {body}
      </Section>
    );
    if (!entry) {
      return framed(
        problem ? (
          <Empty text="Not available" hint={problem} />
        ) : (
          <div className="loading-skeleton" role="status" aria-label={`Loading ${def.title}`} />
        ),
      );
    }
    if (entry.status !== "ok") return framed(<Unavailable why={entry.reason} />);
    // The platform answered this id, so its data belongs to this body.
    const body = (BODIES[id as WidgetKey] as (data: unknown, place: Place) => ReactNode)(
      entry.data,
      place,
    );
    return def.category === "KPI cards" ? body : framed(body, LINKS[id as WidgetKey]?.(place));
  };
  return Object.fromEntries(ids.map((id) => [id, view(id)]));
}
