"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { historyOptions } from "@/api/terms";
import {
  ENDING_TYPES,
  monthLabel,
  TYPE_CODES,
  type EndingsMonth,
  type EndingType,
} from "@/domain/client-terms";
import { axisTick, chartMotion, gridProps, tooltipProps } from "./charts";
import { Modal, Section } from "./primitives";
import { Loaded } from "./use-orders";

/** The last twelve months. Follows the location, but not the period or the table's filters. */
export function EndingsHistory({
  email,
  siteId,
  ready,
}: {
  email: string;
  siteId: number | undefined;
  ready: boolean;
}) {
  const history = useQuery({ ...historyOptions(email, siteId), enabled: ready });
  return (
    <Section
      title="Associate endings by month"
      subtitle="Last 12 months, whatever period is chosen. Each month counts an associate once, so the months can add up to more than a period total."
    >
      <Loaded query={history}>{({ months }) => <Months months={months} />}</Loaded>
    </Section>
  );
}

function Months({ months }: { months: EndingsMonth[] }) {
  const [open, setOpen] = useState<{ month: EndingsMonth; type: EndingType } | null>(null);
  const name = (m: EndingsMonth) => `${monthLabel(m.month)}${m.partial ? " (partial)" : ""}`;
  return (
    <>
      <div className="chart-wrap endings-chart">
        <ResponsiveContainer width="100%" height={230}>
          <BarChart
            data={months.map((m) => ({ name: name(m), ...m.types }))}
            maxBarSize={30}
            margin={{ top: 10, right: 8, bottom: 0, left: -24 }}
          >
            <CartesianGrid {...gridProps} />
            <XAxis
              dataKey="name"
              tick={axisTick}
              axisLine={false}
              tickLine={false}
              tickFormatter={(label: string) => label.slice(0, 3)}
            />
            <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipProps} />
            {TYPE_CODES.map((type) => (
              <Bar
                key={type}
                {...chartMotion()}
                name={ENDING_TYPES[type][0]}
                dataKey={type}
                stackId="endings"
                fill={ENDING_TYPES[type][1]}
                onClick={(_bar: unknown, index: number) => setOpen({ month: months[index]!, type })}
              />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <div className="chart-legend">
        {TYPE_CODES.map((type) => (
          <span key={type}>
            <i style={{ background: ENDING_TYPES[type][1] }} />
            {ENDING_TYPES[type][0]}
          </span>
        ))}
      </div>
      <details className="chart-data">
        <summary>View history data and reasons</summary>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Month</th>
                {TYPE_CODES.map((type) => (
                  <th key={type}>{ENDING_TYPES[type][0]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {months.map((m) => (
                <tr key={m.month}>
                  <th scope="row">{name(m)}</th>
                  {TYPE_CODES.map((type) => (
                    <td key={type}>
                      {m.types[type] > 0 ? (
                        <button
                          type="button"
                          className="text-link"
                          aria-label={`${name(m)}, ${ENDING_TYPES[type][0]}: ${m.types[type]}. View reasons`}
                          onClick={() => setOpen({ month: m, type })}
                        >
                          {m.types[type]}
                        </button>
                      ) : (
                        0
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      {open && (
        <Modal
          open
          onClose={() => setOpen(null)}
          title={`${monthLabel(open.month.month, "long")} — ${ENDING_TYPES[open.type][0]}`}
        >
          <table className="data-table">
            <thead>
              <tr>
                <th>End reason</th>
                <th>Associates</th>
              </tr>
            </thead>
            <tbody>
              {open.month.reasons[open.type].map((r) => (
                <tr key={r.reason}>
                  <td>{r.reason}</td>
                  <td>{r.count}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Total</th>
                <td>{open.month.types[open.type]}</td>
              </tr>
            </tfoot>
          </table>
        </Modal>
      )}
    </>
  );
}
