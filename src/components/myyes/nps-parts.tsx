"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { GROUPS, monthYear, npsText, type NpsMonth, type NpsScore } from "@/domain/client-nps";
import { axisTick, chartMotion, gridProps, tooltipProps } from "./charts";
import { Empty } from "./primitives";

const PARTS = [
  ["promoter", "9–10", (s: NpsScore) => [s.promoters, s.promoterPercent] as const],
  ["passive", "7–8", (s: NpsScore) => [s.passives, s.passivePercent] as const],
  ["detractor", "0–6", (s: NpsScore) => [s.detractors, s.detractorPercent] as const],
] as const;

/** Promoters, passives and detractors as one bar. Its numbers are always written beside it. */
export function NpsSplit({ score, legend = true }: { score: NpsScore; legend?: boolean }) {
  return (
    <>
      <div
        className="nps-track"
        role="img"
        aria-label={PARTS.map(([id, , of]) => `${of(score)[1]}% ${GROUPS[id][0]}s`).join(", ")}
      >
        {PARTS.map(([id, , of]) =>
          of(score)[0] > 0 ? (
            <i key={id} className={`nps-${id}`} style={{ flexGrow: of(score)[0] }} />
          ) : null,
        )}
      </div>
      {legend && (
        <div className="nps-distribution">
          {PARTS.map(([id, range, of]) => (
            <span key={id}>
              <b>{of(score)[1]}%</b>
              <i className={`nps-dot nps-${id}`} aria-hidden="true" />
              {GROUPS[id][0]}s<small>Score {range}</small>
              <small>
                {of(score)[0]} {of(score)[0] === 1 ? "answer" : "answers"}
              </small>
            </span>
          ))}
        </div>
      )}
    </>
  );
}

/** Every month between the first and last score. A month without scores stays empty, never 0. */
export function NpsTrend({ months }: { months: NpsMonth[] }) {
  if (!months.length) return <Empty text="No scores to show over time." hint="" />;
  const rows = months.map((m) => ({ ...m, name: monthYear(m.month) }));
  return (
    <>
      <div className="chart-wrap">
        <ResponsiveContainer width="100%" height={230}>
          <BarChart data={rows} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid {...gridProps} />
            <XAxis
              dataKey="name"
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              minTickGap={12}
            />
            <YAxis
              tick={axisTick}
              tickLine={false}
              axisLine={false}
              domain={[-100, 100]}
              ticks={[-100, -50, 0, 50, 100]}
              tickFormatter={npsText}
              width={46}
            />
            <ReferenceLine y={0} stroke="var(--border-strong)" />
            <Tooltip
              {...tooltipProps}
              formatter={(value, _name, item) => {
                const { answers } = item.payload as NpsMonth;
                return [
                  `${npsText(Number(value))} from ${answers} ${answers === 1 ? "answer" : "answers"}`,
                  "NPS",
                ];
              }}
            />
            <Bar
              dataKey="nps"
              fill="var(--chart-green)"
              maxBarSize={24}
              radius={[4, 4, 0, 0]}
              // A score of 0 keeps a thin mark; a month without scores has none.
              minPointSize={(value: unknown) => (value === null || value === undefined ? 0 : 2)}
              {...chartMotion()}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="chart-data">
        <summary>View chart data</summary>
        <table>
          <thead>
            <tr>
              <th>Month sent</th>
              <th>NPS</th>
              <th>Answers</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.month}>
                <td>{m.name}</td>
                <td>{npsText(m.nps)}</td>
                <td>{m.answers}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  );
}
