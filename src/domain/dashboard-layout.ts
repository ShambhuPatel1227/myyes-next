/**
 * Client dashboard widgets. The platform API decides who may use each one, keeps the saved layout
 * and checks it (`src/dashboard/dashboard-layout.ts` there, with the same ids and smallest sizes).
 * Widget titles are the inventory's words in sentence case.
 */

export interface WidgetDef {
  id: string;
  title: string;
  category: "KPI cards" | "Charts" | "Tables" | "Other";
  feature: string;
  w: number;
  h: number;
  minW: number;
  minH: number;
}
export interface LayoutItem {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

const kpi = (id: string, title: string, feature: string): WidgetDef => ({
  id,
  title,
  category: "KPI cards",
  feature,
  w: 2,
  h: 3,
  minW: 2,
  minH: 1,
});
const def = (
  id: string,
  title: string,
  category: WidgetDef["category"],
  feature: string,
  [w, h]: [number, number],
  [minW, minH]: [number, number],
): WidgetDef => ({ id, title, category, feature, w, h, minW, minH });

export const WIDGETS: WidgetDef[] = [
  kpi("headcount-card", "Current active associates", "headcount"),
  kpi("starts-card", "Starts", "headcount"),
  kpi("terms-card", "Terms", "terms"),
  kpi("turnover-card", "Turnover %", "terms"),
  kpi("orders-card", "Currently open orders", "orders"),
  kpi("ttf-card", "Fills (period)", "ttf"),
  kpi("ar-card", "Unpaid AR", "invoices"),
  def("headcount-trend", "Headcount by week", "Charts", "headcount", [6, 3], [4, 2]),
  def("terms-by-month", "Associate endings by month", "Charts", "terms", [6, 3], [4, 2]),
  def("terms-by-reason", "Reasons for associate endings", "Charts", "terms", [4, 3], [3, 2]),
  def("shifts-breakdown", "Shifts breakdown", "Charts", "headcount", [4, 3], [3, 2]),
  def("ttf-trend", "Weekly fill activity (associates)", "Charts", "ttf", [6, 3], [4, 2]),
  def("ar-aging", "AR aging", "Charts", "invoices", [6, 3], [4, 2]),
  def("hours-by-dept", "Hours by department", "Charts", "headcount", [6, 3], [4, 3]),
  def("tenure-dist", "Tenure distribution", "Charts", "headcount", [4, 3], [3, 2]),
  def("weekly-cost-hrs", "Weekly cost & hours", "Charts", "invoices", [6, 3], [4, 3]),
  def("recent-starts", "Recent starts", "Tables", "headcount", [6, 4], [4, 3]),
  def("recent-terms", "Recent terms", "Tables", "terms", [6, 4], [4, 3]),
  def("open-orders-list", "Open orders", "Tables", "orders", [6, 4], [4, 3]),
  def("conversion-tracker", "Conversion tracker", "Other", "terms", [6, 3], [4, 3]),
  def("shift-coverage", "Shift coverage", "Other", "orders", [6, 3], [4, 3]),
  def("order-expirations", "Order alerts", "Other", "orders", [4, 3], [3, 3]),
  def("nps-score", "NPS score", "Other", "nps", [3, 3], [2, 2]),
];
export const WIDGET_CATEGORIES: WidgetDef["category"][] = [
  "KPI cards",
  "Charts",
  "Tables",
  "Other",
];
export const widgetDef = (id: string) => WIDGETS.find((w) => w.id === id);

export const LAYOUT_TEXT = {
  edit: "Drag or resize widgets, then save or cancel.",
  saved: "Layout saved.",
  saveFailed: "Layout could not be saved. Your changes are still available; retry or cancel.",
  reset: "Default layout restored.",
  resetFailed: "Layout could not be reset. Your saved arrangement is unchanged.",
  invalid:
    "Your saved layout could not be read, so this is the default one. Reset it to start again.",
  confirmReset: "Reset to the new default layout? Your saved widget arrangement will be replaced.",
  already: "Already on dashboard",
};

/** Adds a widget at its default size below everything else. */
export function addWidget(layout: LayoutItem[], id: string): LayoutItem[] | null {
  const d = widgetDef(id);
  if (!d || layout.some((l) => l.id === id)) return null;
  const y = layout.reduce((m, l) => Math.max(m, l.y + l.h), 0);
  return [...layout, { id, x: 0, y, w: d.w, h: d.h }];
}
export const removeWidget = (layout: LayoutItem[], id: string) => layout.filter((l) => l.id !== id);

/** Reading order for the static view: top to bottom, then left to right. */
export const ordered = (layout: LayoutItem[]) => [...layout].sort((a, b) => a.y - b.y || a.x - b.x);

/** Activity period codes, as kept in `?period=`; older label values still read. */
export const PERIODS: [string, string][] = [
  ["wtd", "Week to date"],
  ["last_week", "Last week"],
  ["mtd", "Month to date"],
  ["last_month", "Last month"],
  ["qtd", "Quarter to date"],
  ["last_quarter", "Last quarter"],
  ["ytd", "Year to date"],
  ["custom", "Custom dates"],
];
export function periodCode(period: string | undefined) {
  if (!period) return "mtd";
  const hit = PERIODS.find(([code, label]) => code === period || label === period);
  return hit ? hit[0] : "mtd";
}
export const periodLabel = (period: string | undefined) =>
  PERIODS.find(([c]) => c === periodCode(period))?.[1] ?? "Month to date";

const ISO = /^\d{4}-\d{2}-\d{2}$/;
/** A custom range needs both dates, in order. */
export function customRange(start: string | undefined, end: string | undefined) {
  if (!start || !end || !ISO.test(start) || !ISO.test(end) || start > end) return null;
  return { start, end };
}

/** Why Export PDF is unavailable, or null when it is allowed. */
export function exportBlock(ctx: { preview: boolean; allowed: boolean | null }) {
  if (ctx.preview) return "Exports are unavailable in read-only preview.";
  if (ctx.allowed === null)
    return "Export availability could not be verified. Refresh the page and try again.";
  if (!ctx.allowed) return "Exporting is not available with your current access.";
  return null;
}
