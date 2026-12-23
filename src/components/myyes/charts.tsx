"use client";

import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { programStats } from "@/api/program-stats";
import { useDemo } from "./context";
import { ChartData } from "./primitives";
/** Shared chart styling: semantic tokens only, so both themes follow the palette. */
export const axisTick = {
  fontSize: 12,
  fill: "var(--muted-foreground)",
  fontFamily: "var(--font-sans)",
};
export const gridProps = {
  vertical: false,
  stroke: "var(--border)",
  strokeDasharray: "2 4",
} as const;
export const tooltipProps = {
  contentStyle: {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 6,
    boxShadow: "var(--shadow-raised)",
    fontSize: 13,
    padding: "10px 12px",
    color: "var(--foreground)",
  },
  labelStyle: { fontWeight: 600, marginBottom: 4, color: "var(--foreground)" },
  itemStyle: { padding: "1px 0" },
  cursor: { fill: "var(--muted)", stroke: "var(--border-strong)", strokeWidth: 1 },
};
/** Series draw in once (600ms); nothing moves under reduced motion or on the server. */
export function chartMotion() {
  const still =
    typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    isAnimationActive: !still,
    animationDuration: 600,
    animationEasing: "ease-out" as const,
  };
}

/** The open client's headcount and endings history. */
export const useProgram = () => programStats(useDemo().company);

export function WorkforceChart() {
  const { headcount, axis } = useProgram();
  return (
    <>
      <div className="chart-wrap">
        <ResponsiveContainer width="100%" height={215}>
          <AreaChart data={headcount} margin={{ top: 10, right: 12, bottom: 0, left: -24 }}>
            <defs>
              <linearGradient id="headcountFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="var(--chart-green)" stopOpacity={0.2} />
                <stop offset="100%" stopColor="var(--chart-green)" stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="name" tick={axisTick} axisLine={false} tickLine={false} interval={4} />
            <YAxis
              domain={[axis[0]!, axis[axis.length - 1]!]}
              ticks={axis}
              tick={axisTick}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip {...tooltipProps} />
            <Area
              {...chartMotion()}
              name="Active associates"
              type="monotone"
              dataKey="value"
              stroke="var(--chart-green)"
              strokeWidth={2.5}
              fill="url(#headcountFill)"
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
      <ChartData rows={headcount} />
    </>
  );
}
export function EndingsChart() {
  const { endings } = useProgram();
  return (
    <>
      <div className="chart-wrap">
        <ResponsiveContainer width="100%" height={215}>
          <BarChart
            data={endings}
            barSize={27}
            margin={{ top: 10, right: 2, bottom: 0, left: -28 }}
          >
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="name" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={axisTick} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipProps} />
            <Bar
              {...chartMotion()}
              name="Voluntary"
              dataKey="voluntary"
              stackId="a"
              fill="var(--chart-green)"
            />
            <Bar
              {...chartMotion()}
              name="Involuntary"
              dataKey="involuntary"
              stackId="a"
              fill="var(--chart-sage)"
            />
            <Bar
              {...chartMotion()}
              name="Assignment complete"
              dataKey="complete"
              stackId="a"
              fill="var(--chart-pale)"
            />
            <Bar
              {...chartMotion()}
              name="Converted"
              dataKey="converted"
              stackId="a"
              fill="var(--chart-lime)"
              radius={[3, 3, 0, 0]}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ChartData
        rows={endings.map((r) => ({
          name: r.name,
          value: r.voluntary + r.involuntary + r.complete + r.converted,
        }))}
      />
    </>
  );
}
export function SimpleBar({
  data,
  color = "var(--chart-green)",
}: {
  data: { name: string; value: number }[];
  color?: string;
}) {
  return (
    <>
      <div className="chart-wrap">
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={data} margin={{ left: -20, right: 15, top: 15 }}>
            <CartesianGrid {...gridProps} />
            <XAxis dataKey="name" tick={axisTick} axisLine={false} tickLine={false} />
            <YAxis tick={axisTick} axisLine={false} tickLine={false} />
            <Tooltip {...tooltipProps} />
            <Bar
              {...chartMotion()}
              dataKey="value"
              fill={color}
              radius={[4, 4, 0, 0]}
              maxBarSize={45}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ChartData rows={data} />
    </>
  );
}
