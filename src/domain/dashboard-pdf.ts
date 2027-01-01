import { changeNote, type DashboardReport } from "./client-dashboard";
import { periodLabel } from "./dashboard-layout";
import { dateLabel } from "./myyes";

/** The dashboard summary as one US Letter page: six numbers, their period and their scope. */

const NONE = "Unavailable";
/** The same six numbers as the page. One that is missing says so instead of showing zero. */
export function reportTiles({ kpis }: DashboardReport) {
  const { headcount, starts, endings, turnover, openOrders, fills } = kpis;
  const tile = (title: string, kpi: typeof headcount, unit = "") => ({
    title,
    value: !kpi ? NONE : kpi.value === null ? "N/A" : `${kpi.value}${unit}`,
    note: kpi ? changeNote(kpi) : "",
  });
  return [
    tile("Active associates", headcount),
    tile("Associate starts", starts),
    tile("Associate endings", endings),
    tile("Turnover", turnover, "%"),
    {
      title: "Open orders",
      value: openOrders ? String(openOrders.value) : NONE,
      note: openOrders ? `${openOrders.filled} of ${openOrders.requested} positions filled` : "",
    },
    tile("Fills this period", fills),
  ];
}

export const reportName = ({ client, scope, period }: DashboardReport) => {
  const word = (value: string) => value.replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "");
  const site = scope === "All locations" ? "" : `_${word(scope)}`;
  return `YES_Dashboard_${word(client)}${site}_${period.code}_${period.start}_to_${period.end}.pdf`;
};

const at = (moment: string) =>
  new Intl.DateTimeFormat("en-US", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "America/Denver",
  }).format(new Date(moment));

const NAVY = [0, 47, 108] as const;
const BLUE = [38, 116, 185] as const;
const GREY = [90, 100, 115] as const;
// The built-in PDF fonts have no arrows.
const plain = (text: string) =>
  text.replace("▲", "Up").replace("▼", "Down").replaceAll("·", "|").replaceAll("–", "-");

async function logo(): Promise<string | null> {
  try {
    const response = await fetch("/images/yes-mark.png");
    if (!response.ok) return null;
    const file = await response.blob();
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error ?? new Error("The logo could not be read."));
      reader.readAsDataURL(file);
    });
  } catch {
    // The numbers matter more than the logo.
    return null;
  }
}

export async function drawReport(report: DashboardReport, mark: string | null) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF({ unit: "pt", format: "letter" });
  const { period, previous, freshness } = report;
  const write = (
    text: string,
    x: number,
    y: number,
    size: number,
    color: readonly [number, number, number] = GREY,
    bold = false,
  ) => {
    pdf.setFont("helvetica", bold ? "bold" : "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    pdf.text(plain(text), x, y);
  };
  const white = [255, 255, 255] as const;
  pdf.setFillColor(...NAVY);
  pdf.rect(0, 0, 612, 92, "F");
  // The mark is white, made for the navy band.
  if (mark) pdf.addImage(mark, "PNG", 475, 30, 97, 32);
  write("Staffing dashboard", 40, 46, 22, white, true);
  write(pdf.splitTextToSize(report.client, 380)[0] as string, 40, 68, 12, white);

  write(
    `${periodLabel(period.code)}: ${dateLabel(period.start)} - ${dateLabel(period.end)}${period.partial ? " (partial)" : ""}`,
    40,
    124,
    12,
    NAVY,
    true,
  );
  write(pdf.splitTextToSize(report.scope, 530)[0] as string, 40, 142, 11);
  write(
    `Compared with ${dateLabel(previous.start)} - ${dateLabel(previous.end)}. Dates in Mountain Time.`,
    40,
    158,
    9,
  );
  reportTiles(report).forEach((tile, i) => {
    const x = 40 + (i % 2) * 272;
    const y = 180 + Math.floor(i / 2) * 124;
    pdf.setDrawColor(215, 222, 232);
    pdf.roundedRect(x, y, 260, 110, 5, 5);
    pdf.setFillColor(...BLUE);
    pdf.rect(x + 16, y + 16, 24, 3, "F");
    write(tile.title, x + 16, y + 38, 11);
    write(tile.value, x + 16, y + 72, tile.value === NONE ? 18 : 30, NAVY, true);
    write(tile.note, x + 16, y + 94, 9);
  });
  const notes = [
    "Active associates and open orders are current snapshots. The other numbers cover the period.",
    "Turnover leaves out conversions and uses the average daily number of active associates.",
    freshness.headcount?.lastUpdated
      ? `Headcount last updated ${at(freshness.headcount.lastUpdated)} MT.`
      : "",
    freshness.orders?.lastUpdated
      ? `Recruiting data last updated ${at(freshness.orders.lastUpdated)} MT.`
      : "",
    freshness.headcount?.updateFailed || freshness.orders?.updateFailed
      ? "The latest update did not finish, so these are the last complete numbers."
      : "",
  ].filter(Boolean);
  notes.forEach((note, i) => write(note, 40, 578 + i * 15, 9));
  write(
    report.accountManager ? `Your YES partner: ${report.accountManager}` : "Your YES team",
    40,
    700,
    11,
    NAVY,
    true,
  );
  write(`Created ${at(report.generatedAt)} MT | myYES`, 40, 740, 9);
  return pdf;
}

export async function savePdf(report: DashboardReport) {
  const pdf = await drawReport(report, await logo());
  pdf.save(reportName(report));
}
