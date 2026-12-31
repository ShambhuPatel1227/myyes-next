"use client";

import type { ReactNode } from "react";
import { Link } from "@/lib/navigation";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { NOW, type Associate } from "@/api/mock";
import { money } from "@/domain/myyes";
import { widgetDef } from "@/domain/dashboard-layout";
import { jobNo } from "@/domain/job-orders";
import { clientOrders } from "@/domain/portal-orders";
import { EndingsChart, SimpleBar, WorkforceChart, useProgram } from "./charts";
import { useDemo } from "./context";
import { useRequisitions, useWorkspace } from "./use-data";
import { Empty, Section } from "./primitives";
import { Kpi, PeopleTable } from "./dashboard-widget-parts";
import { useLocationView } from "./use-location";

const DAY = 86400000;
const days = (iso: string) => Math.floor((Date.parse(NOW) - Date.parse(iso)) / DAY);

/** Every dashboard widget, by id, built from the same session data as the pages they link to. */
export function useWidgetViews(stats: {
  active: Associate[];
  starts: number;
  endings: number;
  turnover: string;
  fills: number;
}): Record<string, ReactNode> {
  const data = useWorkspace();
  const reqs = useRequisitions();
  const demo = useDemo();
  const view = useLocationView();
  const orders = clientOrders(reqs, demo.company, view.names, NOW);
  const open = orders;
  const termed = data.associates.filter(
    (a) => a.status === "Termed" && (!view.names || view.names.includes(a.location)),
  );
  const unpaid = data.invoices.filter((i) => i.balance > 0);
  const tally = (list: string[]) =>
    Object.entries(
      list.reduce<Record<string, number>>((m, k) => ({ ...m, [k]: (m[k] ?? 0) + 1 }), {}),
    ).map(([name, value]) => ({ name, value }));
  const aging = [
    ["Current", 0, 0],
    ["1–30", 1, 30],
    ["31–60", 31, 60],
    ["61–90", 61, 90],
    ["90+", 91, Infinity],
  ].map(([name, lo, hi]) => ({
    name: String(name),
    value: Math.round(
      unpaid
        .filter((i) => {
          const late = i.due === "Unavailable" ? 0 : Math.max(0, days(i.due));
          return late >= Number(lo) && late <= Number(hi);
        })
        .reduce((s, i) => s + i.balance, 0),
    ),
  }));
  const weeks = ["Nov 8", "Nov 15", "Nov 22", "Nov 29", "Dec 6"];
  const week = (a: Associate) => a.weekly ?? a.hours;
  const weeklyHours = stats.active.reduce((s, a) => s + week(a), 0);
  const weeklyCost = stats.active.reduce((s, a) => s + week(a) * a.bill, 0);
  const tenure = [
    ["Under 30 days", 0, 29],
    ["30–90 days", 30, 90],
    ["3–6 months", 91, 182],
    ["6–12 months", 183, 365],
    ["1 year+", 366, Infinity],
  ].map(([name, lo, hi]) => ({
    name: String(name),
    value: stats.active.filter((a) => days(a.start) >= Number(lo) && days(a.start) <= Number(hi))
      .length,
  }));
  const { reasons, endings: endingData } = useProgram();
  const old = open.filter((o) => o.days >= 30).sort((a, b) => b.days - a.days);
  const section = (id: string, body: ReactNode, action?: ReactNode) => (
    <Section title={widgetDef(id)?.title ?? id} action={action}>
      {body}
    </Section>
  );
  return {
    "headcount-card": (
      <Kpi id="headcount-card" value={stats.active.length} note="Active on assignment today" />
    ),
    "starts-card": <Kpi id="starts-card" value={stats.starts} note="Starts in this period" />,
    "terms-card": <Kpi id="terms-card" value={stats.endings} note="Endings in this period" />,
    "turnover-card": <Kpi id="turnover-card" value={stats.turnover} note="Excludes conversions" />,
    "orders-card": (
      <Kpi id="orders-card" value={open.length} note={`${old.length} open 30+ days`} />
    ),
    "ttf-card": <Kpi id="ttf-card" value={stats.fills} note="Positions filled this period" />,
    "ar-card": (
      <Kpi
        id="ar-card"
        value={money(unpaid.reduce((s, i) => s + i.balance, 0))}
        note={`${unpaid.length} unpaid invoices`}
      />
    ),
    "headcount-trend": section("headcount-trend", <WorkforceChart />),
    "terms-by-month": section(
      "terms-by-month",
      <>
        <EndingsChart />
        <div className="chart-legend">
          <span>
            <i className="legend-green" />
            Voluntary
          </span>
          <span>
            <i className="legend-sage" />
            Involuntary
          </span>
          <span>
            <i className="legend-pale" />
            Complete
          </span>
          <span>
            <i className="legend-lime" />
            Converted
          </span>
        </div>
      </>,
    ),
    "terms-by-reason": section(
      "terms-by-reason",
      <>
        <div className="reason-list">
          {reasons.map(([name, value, percent]) => (
            <div className="reason" key={name}>
              <div>
                <span>{name}</span>
                <strong>
                  {value}
                  <small>{percent}%</small>
                </strong>
              </div>
              <div className="reason-track">
                <i style={{ width: `${percent}%` }} />
              </div>
            </div>
          ))}
        </div>
        <Link className="panel-bottom-link" to="/portal/terms">
          View all associate endings <ArrowRight size={14} />
        </Link>
      </>,
    ),
    "shifts-breakdown": section(
      "shifts-breakdown",
      <SimpleBar data={tally(stats.active.map((a) => a.shift))} />,
    ),
    "ttf-trend": section(
      "ttf-trend",
      <SimpleBar
        data={weeks.map((name, i) => ({
          name,
          value: Math.max(0, stats.fills - 4 + ((i * 3) % 7)),
        }))}
      />,
    ),
    "ar-aging": section("ar-aging", <SimpleBar data={aging} color="var(--chart-sage)" />),
    "hours-by-dept": section(
      "hours-by-dept",
      <SimpleBar
        data={Object.entries(
          stats.active.reduce<Record<string, number>>(
            (m, a) => ({ ...m, [a.department]: (m[a.department] ?? 0) + week(a) }),
            {},
          ),
        ).map(([name, value]) => ({ name, value }))}
      />,
    ),
    "tenure-dist": section("tenure-dist", <SimpleBar data={tenure} />),
    "weekly-cost-hrs": section(
      "weekly-cost-hrs",
      <>
        <SimpleBar
          data={weeks.map((name, i) => ({
            name,
            value: Math.round(weeklyCost * (0.92 + ((i * 5) % 9) / 100)),
          }))}
        />
        <p className="widget-note">
          About {weeklyHours.toLocaleString("en-US")} hours a week at the current headcount.
        </p>
      </>,
    ),
    "recent-starts": section(
      "recent-starts",
      <PeopleTable
        rows={stats.active.filter((a) => a.start.startsWith("2026-12")).slice(0, 5)}
        dateOf={(a) => a.start}
      />,
      <Link className="text-link" to="/portal/headcount">
        View headcount <ArrowUpRight size={14} />
      </Link>,
    ),
    "recent-terms": section(
      "recent-terms",
      <PeopleTable rows={termed.slice(0, 5)} dateOf={(a) => a.start} />,
      <Link className="text-link" to="/portal/terms">
        View endings <ArrowUpRight size={14} />
      </Link>,
    ),
    "open-orders-list": section(
      "open-orders-list",
      open.length ? (
        <div className="widget-rows">
          {open.slice(0, 5).map((o) => (
            <Link key={o.id} to="/portal/orders/$id" params={{ id: jobNo(o.id) }}>
              <span>
                <strong>{o.title}</strong>
                <small>
                  {o.location} · {o.filled}/{o.positions} filled
                </small>
              </span>
              <small>
                {o.days} {o.days === 1 ? "day" : "days"}
              </small>
            </Link>
          ))}
        </div>
      ) : (
        <Empty text="No open orders." hint="" />
      ),
      <Link className="text-link" to="/portal/orders">
        View all orders <ArrowUpRight size={14} />
      </Link>,
    ),
    "conversion-tracker": section(
      "conversion-tracker",
      <SimpleBar data={endingData.map((e) => ({ name: e.name, value: e.converted }))} />,
    ),
    "shift-coverage": section(
      "shift-coverage",
      <div className="widget-rows">
        {Object.entries(
          open.reduce<Record<string, { need: number; filled: number }>>((m, o) => {
            const k = o.shift || "Unassigned";
            const cur = m[k] ?? { need: 0, filled: 0 };
            return { ...m, [k]: { need: cur.need + o.positions, filled: cur.filled + o.filled } };
          }, {}),
        ).map(([shift, c]) => (
          <div key={shift}>
            <span>
              <strong>{shift}</strong>
              <small>
                {c.filled} of {c.need} positions filled
              </small>
            </span>
            <small>{c.need ? Math.round((c.filled / c.need) * 100) : 0}%</small>
          </div>
        ))}
      </div>,
    ),
    "order-expirations": section(
      "order-expirations",
      old.length ? (
        <div className="widget-rows">
          {old.slice(0, 4).map((o) => (
            <Link key={o.id} to="/portal/orders/$id" params={{ id: jobNo(o.id) }}>
              <span>
                <strong>{o.title}</strong>
                <small>Open {o.days} days</small>
              </span>
              <ArrowUpRight size={14} />
            </Link>
          ))}
        </div>
      ) : (
        <Empty text="No orders open 30 days or more." />
      ),
    ),
    "nps-score": section(
      "nps-score",
      <div className="nps-score">
        52<small>Combined NPS</small>
      </div>,
    ),
  };
}
