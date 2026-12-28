/**
 * Read an uploaded .xlsx / .xls / .csv into rows of { header: value } with lower-case,
 * trimmed headers. The Excel library loads only when a file is actually read.
 */
export async function readTable(file) {
  let grid;
  if (/\.csv$/i.test(file.name)) {
    grid = parseCsv(await file.text());
  } else {
    const XLSX = await import("xlsx");
    const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" });
  }
  grid = grid.filter((r) => r.some((c) => String(c ?? "").trim() !== ""));
  if (grid.length < 2) return { headers: [], rows: [] };
  const headers = grid[0].map((h) => String(h ?? "").trim().toLowerCase().replace(/\s+/g, "_"));
  const rows = grid.slice(1).map((r) => Object.fromEntries(headers.map((h, i) => [h, String(r[i] ?? "").trim()])));
  return { headers, rows };
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') { cur += '"'; i++; } else q = false;
      } else cur += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(cur); cur = ""; }
    else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
    else if (c !== "\r") cur += c;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  return rows;
}

/** Download a blank template so people know the column names. */
export async function downloadTemplate(name, headers, sample = []) {
  const XLSX = await import("xlsx");
  const ws = XLSX.utils.aoa_to_sheet([headers, ...sample]);
  ws["!cols"] = headers.map((h) => ({ wch: Math.max(14, h.length + 2) }));
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
  XLSX.writeFile(wb, `${name}.xlsx`);
}
