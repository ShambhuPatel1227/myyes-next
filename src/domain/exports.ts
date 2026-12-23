export async function exportWorkbook(
  type: string,
  rows: Record<string, string | number>[],
  client = "Northwind Packaging Co.",
) {
  const XLSX = await import("xlsx-js-style");
  const sheet = XLSX.utils.json_to_sheet(rows);
  sheet["!cols"] = Object.keys(rows[0] ?? {}).map(() => ({ wch: 24 }));
  Object.keys(rows[0] ?? {}).forEach((_, i) => {
    const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: i })];
    if (cell)
      cell.s = {
        fill: { fgColor: { rgb: "1E3A5F" } },
        font: { bold: true, color: { rgb: "FFFFFF" } },
      };
  });
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, type.slice(0, 31));
  XLSX.writeFile(book, `${client.replaceAll(" ", "_")}_${type}_20261210_0900.xlsx`);
}
export async function exportPDF(
  client: string,
  metrics: { title: string; value: string | number }[],
) {
  const { jsPDF } = await import("jspdf");
  const pdf = new jsPDF();
  pdf.setFillColor(30, 58, 95);
  pdf.rect(0, 0, 210, 38, "F");
  pdf.setTextColor(255);
  pdf.setFontSize(21);
  pdf.text("Staffing Dashboard Summary", 16, 23);
  pdf.setTextColor(30, 58, 95);
  pdf.setFontSize(12);
  pdf.text(client, 16, 52);
  pdf.setFontSize(10);
  pdf.text("Dec 1, 2026 – Dec 10, 2026 (partial) · America/Denver", 16, 62);
  metrics.forEach((m, i) => {
    const x = 16 + (i % 2) * 95,
      y = 85 + Math.floor(i / 2) * 46;
    pdf.setDrawColor(220);
    pdf.roundedRect(x, y, 87, 37, 3, 3);
    pdf.setFontSize(10);
    pdf.text(m.title, x + 7, y + 11);
    pdf.setFontSize(22);
    pdf.text(String(m.value), x + 7, y + 28);
  });
  pdf.setFontSize(10);
  pdf.text("Account manager: Marcus Bell", 16, 244);
  pdf.text("Demo data. Source refresh may lag. Turnover excludes conversions.", 16, 255);
  pdf.save(`${client.replaceAll(" ", "_")}_Dashboard_20261210_0900.pdf`);
}
export async function exportReport(client: string, period: string) {
  const { default: PptxGenJS } = await import("pptxgenjs");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_WIDE";
  [
    "Monthly Business Review",
    "Workforce at a glance",
    "Workforce movement",
    "Associate endings",
    "Tenure at departure",
    "Performance over time",
    "How to read this report",
  ].forEach((title, i) => {
    const slide = pptx.addSlide();
    slide.addShape(pptx.ShapeType.rect, {
      x: 0,
      y: 0,
      w: 13.33,
      h: 0.1,
      fill: { color: "003C71" },
      line: { color: "003C71" },
    });
    slide.addText(title, {
      x: 0.6,
      y: 0.6,
      w: 12,
      h: 0.6,
      fontSize: 30,
      color: "003C71",
      bold: true,
    });
    slide.addText(
      i === 0
        ? `${client}\n${period}\nCompany-wide · Fictional demo data`
        : i === 1
          ? "Closing headcount: 164\nStarts: 21\nAssociate endings: 8\nConversions: 2\nTurnover: 3.7%"
          : "Data available in the myYES demo workspace.\nReporting time zone: America/Denver.\nThis sample report is not live staffing data.",
      { x: 0.7, y: 1.7, w: 11.8, h: 3.6, fontSize: 22, color: "334155" },
    );
    slide.addText(`myYES | ${client} | ${period}`, {
      x: 0.6,
      y: 7,
      w: 12,
      h: 0.3,
      fontSize: 10,
      color: "64748B",
    });
  });
  await pptx.writeFile({ fileName: `${client.replaceAll(" ", "_")}_MBR_20261210.pptx` });
}
