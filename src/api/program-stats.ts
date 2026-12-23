/** Fictional history per client: headcount by week, endings by month and period totals. */
const headcountData = Array.from({ length: 26 }, (_, i) => ({
  name:
    [
      "Jun 14",
      "Jun 21",
      "Jun 28",
      "Jul 5",
      "Jul 12",
      "Jul 19",
      "Jul 26",
      "Aug 2",
      "Aug 9",
      "Aug 16",
      "Aug 23",
      "Aug 30",
      "Sep 6",
      "Sep 13",
      "Sep 20",
      "Sep 27",
      "Oct 4",
      "Oct 11",
      "Oct 18",
      "Oct 25",
      "Nov 1",
      "Nov 8",
      "Nov 15",
      "Nov 22",
      "Nov 29",
      "Dec 6",
    ][i] ?? "",
  value: 115 + Math.floor(i * 1.8) + [0, 4, 2, -1, 3, 7, 4, -2, 3][i % 9]!,
}));
const endingData = ["Jul", "Aug", "Sep", "Oct", "Nov", "Dec"].map((name, i) => ({
  name,
  voluntary: [8, 6, 9, 7, 8, 3][i] ?? 0,
  involuntary: [4, 6, 5, 4, 6, 2][i] ?? 0,
  complete: [3, 4, 3, 5, 4, 1][i] ?? 0,
  converted: [2, 3, 2, 4, 3, 2][i] ?? 0,
}));

export interface ProgramStats {
  headcount: { name: string; value: number }[];
  /** Headcount chart ticks, lowest to highest. */
  axis: number[];
  endings: typeof endingData;
  weeklyFills: number;
  /** Endings and fills this period, with the comparison line under each number. */
  period: {
    headcount: string;
    priorStarts: number;
    endings: number;
    endingsNote: string;
    turnover: string;
    turnoverNote: string;
    fills: number;
    fillsNote: string;
  };
  reasons: [string, number, number][];
  unrated: number;
}
const shared: ProgramStats = {
  headcount: headcountData,
  axis: [80, 100, 120, 140, 160, 180],
  endings: endingData,
  weeklyFills: 5,
  period: {
    headcount: "▲ 4.5% · Prior: 157",
    priorStarts: 18,
    endings: 8,
    endingsNote: "▼ 20.0% · Prior: 10",
    turnover: "3.7%",
    turnoverNote: "▼ 1.2 pts · Prior: 4.9%",
    fills: 19,
    fillsNote: "▲ 26.7% · Prior: 15",
  },
  reasons: [
    ["Attendance", 3, 38],
    ["Assignment complete", 2, 25],
    ["Converted to client payroll", 2, 25],
    ["Personal reasons", 1, 12],
  ],
  unrated: 142,
};
const weekly = [
  9, 9, 8, 9, 10, 10, 9, 9, 8, 8, 8, 7, 7, 9, 10, 11, 11, 10, 11, 11, 10, 10, 9, 10, 9, 10,
];
const futureComp: ProgramStats = {
  headcount: headcountData.map((d, i) => ({ name: d.name, value: weekly[i] ?? 10 })),
  axis: [0, 4, 8, 12, 16],
  endings: endingData.map((d, i) => ({
    name: d.name,
    voluntary: [1, 1, 0, 1, 1, 0][i] ?? 0,
    involuntary: [0, 1, 1, 0, 0, 1][i] ?? 0,
    complete: [1, 0, 1, 0, 1, 0][i] ?? 0,
    converted: [0, 0, 0, 1, 0, 0][i] ?? 0,
  })),
  weeklyFills: 2,
  period: {
    headcount: "▲ 11.1% · Prior: 9",
    priorStarts: 1,
    endings: 1,
    endingsNote: "▼ 50.0% · Prior: 2",
    turnover: "10.0%",
    turnoverNote: "▼ 12.2 pts · Prior: 22.2%",
    fills: 3,
    fillsNote: "▲ 50.0% · Prior: 2",
  },
  reasons: [["Attendance", 1, 100]],
  unrated: 7,
};
export const programStats = (company: string): ProgramStats =>
  company === "Future Comp" ? futureComp : shared;
