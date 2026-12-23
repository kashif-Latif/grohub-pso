/**
 * Excel (.xlsx) and PDF export for any table: { columns: [{k, l, t}], rows: [...] }.
 * t = text | date | qty | money | rate (a unit price: shown as money, never totalled) | pct. The heavy libraries load only when a
 * file is actually exported, so they never slow down the till.
 */
const fmtMoney = (v) => (v == null || v === "" ? "" : Number(v).toLocaleString("en-PK", { maximumFractionDigits: 2 }));
const fmtDate = (v) => {
  if (!v) return "";
  const d = new Date(String(v).length === 10 ? `${v}T00:00:00` : v);
  return isNaN(d) ? String(v) : d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const isNum = (t) => t === "money" || t === "qty" || t === "pct" || t === "rate";

export function totalsOf(columns, rows) {
  const t = {};
  for (const c of columns) if (c.t === "money" || c.t === "qty") t[c.k] = rows.reduce((s, r) => s + (Number(r[c.k]) || 0), 0);
  return t;
}

const safeName = (s) => String(s).replace(/[^A-Za-z0-9 ._-]+/g, " ").replace(/\s+/g, " ").trim();

export async function exportXlsx({ title, subtitle, columns, rows, file }) {
  const XLSX = await import("xlsx");
  const head = [[title], ...(subtitle ? [[subtitle]] : []), [], columns.map((c) => c.l)];
  const body = rows.map((r) =>
    columns.map((c) => {
      const v = r[c.k];
      if (v == null || v === "") return "";
      if (isNum(c.t)) return Number(v);
      if (c.t === "date") return fmtDate(v);
      return String(v);
    }),
  );
  const tot = totalsOf(columns, rows);
  const totalRow = columns.map((c, i) => (i === 0 ? "Total" : c.k in tot ? tot[c.k] : ""));
  const ws = XLSX.utils.aoa_to_sheet([...head, ...body, totalRow]);
  ws["!cols"] = columns.map((c) => ({ wch: Math.min(40, Math.max(c.l.length + 2, isNum(c.t) ? 12 : 16)) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, safeName(title).slice(0, 31) || "Report");
  XLSX.writeFile(wb, `${safeName(file || title)}.xlsx`);
}

export async function exportPdf({ title, subtitle, columns, rows, file }) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const wide = columns.length > 7;
  const doc = new jsPDF({ orientation: wide ? "landscape" : "portrait", unit: "pt", format: "a4" });
  doc.setFontSize(14);
  doc.text(title, 40, 40);
  if (subtitle) { doc.setFontSize(9); doc.setTextColor(110); doc.text(subtitle, 40, 56); doc.setTextColor(0); }
  const cell = (c, v) => (v == null || v === "" ? "" : c.t === "money" || c.t === "rate" ? fmtMoney(v) : c.t === "qty" ? fmtMoney(v) : c.t === "pct" ? `${v}%` : c.t === "date" ? fmtDate(v) : String(v));
  const tot = totalsOf(columns, rows);
  autoTable(doc, {
    startY: subtitle ? 66 : 52,
    head: [columns.map((c) => c.l)],
    body: rows.map((r) => columns.map((c) => cell(c, r[c.k]))),
    foot: Object.keys(tot).length ? [columns.map((c, i) => (i === 0 ? "Total" : c.k in tot ? fmtMoney(tot[c.k]) : ""))] : undefined,
    styles: { fontSize: wide ? 7 : 8, cellPadding: 3 },
    headStyles: { fillColor: [217, 72, 15] },
    footStyles: { fillColor: [245, 240, 235], textColor: 20, fontStyle: "bold" },
    columnStyles: Object.fromEntries(columns.map((c, i) => [i, isNum(c.t) ? { halign: "right" } : {}])),
    didDrawPage: () => {
      doc.setFontSize(8);
      doc.setTextColor(140);
      doc.text(`Grohub POS · ${new Date().toLocaleString("en-GB")}`, 40, doc.internal.pageSize.getHeight() - 20);
      doc.setTextColor(0);
    },
  });
  doc.save(`${safeName(file || title)}.pdf`);
}

/** Read the first sheet of an .xlsx / .xls / .csv file into rows of arrays. */
export async function readSheet(fileObj) {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await fileObj.arrayBuffer(), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
}
