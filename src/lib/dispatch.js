/**
 * Head Office dispatch sheet: helpers shared by the Dispatch screen.
 * - expandCode: "44-373" -> "4400373" (2-digit department + 5-digit number)
 * - branch labels on the paper (R-R, P-G, FORTS ...) -> shops
 * - reading Excel / photo / PDF into the review grid
 * - printing, PDF and Excel in the Nimbus "Good Receipt Note" layout
 */
import { supabase } from "./supabase";

/* ---------------- codes ---------------- */
export function expandCode(raw) {
  const s = String(raw ?? "").trim().toUpperCase().replace(/[OQ]/g, "0").replace(/\s+/g, "");
  if (!s) return "";
  if (/^\d{7,}$/.test(s)) return s; // already a full barcode
  const m = s.match(/^(\d{2})[^\d]+(\d{1,5})$/) || s.match(/^(\d{2})(\d{1,5})$/);
  if (m) return m[1] + m[2].padStart(5, "0");
  return s.replace(/[^\dA-Z]/g, "");
}

/* ---------------- branches ---------------- */
// Short labels written on the paper, and how to find that shop by its name.
const ALIASES = [
  { label: "R-R", keys: ["RR", "RAVI", "RAVIROAD"], find: /ravi/i },
  { label: "P-G", keys: ["PG", "PARAGON", "PARAGONCITY"], find: /paragon/i },
  { label: "FORTS", keys: ["FORT", "FORTS", "FORTRESS", "FTS"], find: /fort/i },
  { label: "MOD", keys: ["MOD", "MODELTOWN"], find: /\bmod\b|model/i },
  { label: "DHA", keys: ["DHA"], find: /dha/i },
  { label: "THOKAR", keys: ["THOKAR", "THOKER", "TOKAR", "THK"], find: /thokar/i },
  { label: "AVENUE", keys: ["AVENUE", "AVM", "AVENUEMALL"], find: /avenue/i },
];
const norm = (s) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const shopText = (s) => `${s.name || ""} ${s.title || ""}`;

/** Which shop does a column label on the paper mean? Returns branch_id or null. */
export function matchBranch(label, shops) {
  const n = norm(label);
  if (!n) return null;
  const a = ALIASES.find((x) => x.keys.includes(n));
  if (a) {
    const s = shops.find((x) => a.find.test(shopText(x)));
    if (s) return s.branch_id;
  }
  const direct = shops.find((x) => norm(x.name).includes(n) || norm(x.title).includes(n) || n.includes(norm(x.name)));
  return direct ? direct.branch_id : null;
}

/** Shops in the order the paper lists them (R-R, P-G, FORTS, MOD, DHA, THOKAR), others after. */
export function sortLikePaper(shops) {
  const at = (s) => { const i = ALIASES.findIndex((a) => a.find.test(shopText(s))); return i < 0 ? 99 : i; };
  return [...shops].sort((a, b) => at(a) - at(b) || Number(a.branch_id) - Number(b.branch_id));
}

/** The short column label to show for a shop (same as the paper where known). */
export function shortLabel(shop, brand = "") {
  const a = ALIASES.find((x) => x.find.test(shopText(shop)));
  if (a) return a.label;
  const t = String(shop.title || shop.name || "");
  return (brand && t.toLowerCase().startsWith(brand.toLowerCase()) ? t.slice(brand.length) : t).trim().toUpperCase() || t;
}

/** "Top Shop" from "Top Shop Fortress", "Top Shop DHA" ... (words every shop title starts with). */
export function brandOf(shops) {
  const lists = shops.map((s) => String(s.title || s.name || "").split(/\s+/)).filter((w) => w.length);
  if (!lists.length) return "";
  const out = [];
  for (let i = 0; i < lists[0].length; i++) {
    const w = lists[0][i];
    if (lists.every((l) => l[i] && l[i].toLowerCase() === w.toLowerCase())) out.push(w); else break;
  }
  return out.join(" ") || lists[0][0];
}

/* ---------------- Excel ---------------- */
const HEAD = { code: ["CODE", "BARCODE", "ITEMCODE"], desc: ["ITEMDESCRIPTION", "DESCRIPTION", "ITEM", "ITEMNAME", "NAME"], cp: ["CP", "COST", "COSTPRICE", "RATE"], sp: ["SP", "SALE", "SALEPRICE", "RETAIL", "RETAILPRICE", "PRICE"] };

/** Read the dispatch sheet from .xlsx / .xls / .csv into { branches:[{label, ref}], rows:[...] }. */
export async function readDispatchExcel(file) {
  const XLSX = await import("xlsx");
  const wb = XLSX.read(await file.arrayBuffer(), { type: "array" });
  const ws = wb.Sheets[wb.SheetNames[0]];
  const grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: "" }).filter((r) => r.some((c) => String(c).trim() !== ""));
  const hi = grid.findIndex((r) => r.some((c) => HEAD.code.includes(norm(c))));
  if (hi < 0) throw new Error("No CODE column found. Use the template (Download template).");
  const head = grid[hi].map((c) => String(c).trim());
  const col = (names) => head.findIndex((h) => names.includes(norm(h)));
  const ci = { code: col(HEAD.code), desc: col(HEAD.desc), cp: col(HEAD.cp), sp: col(HEAD.sp) };
  const used = new Set(Object.values(ci));
  const branchCols = head.map((h, i) => ({ label: h, i })).filter((x) => x.label && !used.has(x.i) && !/^(TOTAL|QTY|TOTALQTY|NOTE|NOTES)$/.test(norm(x.label)));
  const branches = branchCols.map((b) => ({ label: b.label, ref: "" }));
  const rows = [];
  for (const r of grid.slice(hi + 1)) {
    const code = String(r[ci.code] ?? "").trim();
    if (/^(GRN|GRNNO|REF|REFNO)$/.test(norm(code))) { // the row of GRN numbers under the headers
      branchCols.forEach((b, k) => { branches[k].ref = String(r[b.i] ?? "").trim(); });
      continue;
    }
    if (!code || /^TOTAL/.test(norm(code))) continue;
    const qty = {};
    branchCols.forEach((b) => { const v = toNum(r[b.i]); if (v) qty[b.label] = v; });
    rows.push({ code, description: String(r[ci.desc] ?? "").trim(), cp: toNum(r[ci.cp]), sp: toNum(r[ci.sp]), qty, doubt: [] });
  }
  return { branches, rows };
}
const toNum = (v) => {
  const s = String(v ?? "").replace(/[,\s]/g, "");
  if (!s || s === "-") return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
};

export async function downloadDispatchTemplate(labels) {
  const XLSX = await import("xlsx");
  const aoa = [
    ["CODE", "ITEM DESCRIPTION", "C.P", "S.P", ...labels],
    ["GRN NO", "", "", "", ...labels.map(() => "")],
    ["44-373", "LAST MAN SHIRT", 250, 499, ...labels.map((_, i) => (i === 0 ? 14 : ""))],
  ];
  const ws = XLSX.utils.aoa_to_sheet(aoa);
  ws["!cols"] = [{ wch: 12 }, { wch: 28 }, { wch: 8 }, { wch: 8 }, ...labels.map(() => ({ wch: 9 }))];
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Dispatch");
  XLSX.writeFile(wb, "Head Office dispatch template.xlsx");
}

/* ---------------- photo / PDF ---------------- */
async function fileToBase64(file) {
  const buf = new Uint8Array(await file.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return btoa(s);
}
/** Photos are turned the right way up and shrunk to at most 2400 px so they upload quickly. */
async function photoToJpeg(file) {
  const bmp = await window.createImageBitmap(file, { imageOrientation: "from-image" });
  const k = Math.min(1, 2400 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  const blob = await new Promise((res) => c.toBlob(res, "image/jpeg", 0.9));
  return { mime: "image/jpeg", data: await fileToBase64(blob) };
}

/** Send a photo or PDF to the reader. Returns { provider, sheet: { date, branches, rows } }. */
export async function readDispatchPhoto(file, provider = "gemini") {
  const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
  if (file.size > 10 * 1024 * 1024) throw new Error("The file is bigger than 10 MB");
  const payload = isPdf ? { mime: "application/pdf", data: await fileToBase64(file) } : await photoToJpeg(file);
  const { data, error } = await supabase.functions.invoke("pos-dispatch-read", { body: { ...payload, provider } });
  if (error) {
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch { /* keep the first message */ }
    throw new Error(msg || "The sheet could not be read");
  }
  if (data?.error) throw new Error(data.error);
  return data;
}

/* ---------------- printing (Nimbus layout) ---------------- */
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
export const n1 = (v) => Number(v || 0).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 2 });
export function nimbusDate(d) {
  if (!d) return "";
  const x = new Date(String(d).length === 10 ? `${d}T00:00:00` : d);
  if (isNaN(x)) return String(d);
  const m = x.toLocaleString("en-GB", { month: "short" });
  return `${String(x.getDate()).padStart(2, "0")}/${m}/${x.getFullYear()}`;
}

function grnPage(g, brand, location) {
  const rows = (g.lines || []).map((l, i) => `
    <tr><td class="c">${i + 1}</td>
      <td>${esc(l.name)} (${esc(l.barcode)})<br><b>Retail Price: ${n1(l.retail_price)}</b></td>
      <td class="r">${n1(l.qty)}</td><td class="r">${n1(l.cost_price)}</td><td class="r">${n1(Number(l.qty) * Number(l.cost_price))}</td></tr>`).join("");
  return `<section class="page">
    <h1>Good Receipt Note</h1>
    <div class="brand">${esc(brand)}<br>${esc(location)}</div>
    <hr>
    <table class="hd"><tr>
      <td><table>
        <tr><th>GRN No:</th><td>${esc(g.ref || g.grn_no)}</td></tr>
        <tr><th>Supplier :</th><td>${esc(g.supplier || "HEAD OFFICE")}</td></tr>
        <tr><th>Payment Mode :</th><td>${esc(g.payment_mode || "Credit")}</td></tr>
      </table></td>
      <td class="rt"><table>
        <tr><th>Date:</th><td><u>${nimbusDate(g.date)}</u></td></tr>
        <tr><th>Bill Date:</th><td><u>${nimbusDate(g.date)}</u></td></tr>
        <tr><th>Due Date:</th><td><u>${nimbusDate(g.due_date || g.date)}</u></td></tr>
      </table></td></tr></table>
    <table class="items">
      <thead><tr><th style="width:8%">Sr#</th><th>Item Detail</th><th style="width:10%">Qty</th><th style="width:11%">Rate</th><th style="width:14%">Amount</th></tr></thead>
      <tbody>${rows}
        <tr class="tot"><td></td><td>Total</td><td class="r">${n1(g.total_qty)}</td><td></td><td class="r">${n1(g.total_cost)}</td></tr>
      </tbody></table>
    <div class="net"><span>Net Total:</span><span>${n1(g.total_cost)}</span></div>
    <p class="cm"><b>Comments:</b> ${esc(g.comments || "")}</p>
    <div class="sig"><span>Quality Checked By</span><span>Received By</span><span>Verified By</span><span>Approved By</span></div>
    <p class="foot">POS ${esc(g.grn_no || "")}${g.dispatch_no ? ` · ${esc(g.dispatch_no)}` : ""}${g.branch ? ` · ${esc(g.branch)}` : ""}</p>
  </section>`;
}

export function grnDocHtml(grns, { brand = "Top Shop", location = "WareHouse", title = "Good Receipt Note" } = {}) {
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><style>
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; }
  body { font-family: "Times New Roman", Georgia, serif; color: #111; margin: 0; }
  .page { page-break-after: always; padding: 4mm 2mm; }
  .page:last-child { page-break-after: auto; }
  h1 { text-align: center; font-size: 22px; margin: 6px 0 4px; }
  .brand { text-align: center; font-weight: bold; font-size: 15px; line-height: 1.25; }
  hr { border: 0; border-top: 1.5px solid #555; margin: 10px 0 12px; }
  .hd { width: 100%; border-collapse: collapse; font-size: 12px; }
  .hd td { vertical-align: top; }
  .hd th { text-align: left; font-weight: bold; padding: 3px 18px 3px 0; white-space: nowrap; }
  .hd td td { padding: 3px 0; }
  .hd .rt { text-align: right; } .hd .rt table { margin-left: auto; } .hd .rt td { padding-left: 40px; }
  .items { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
  .items th, .items td { border: 1px solid #333; padding: 6px 8px; }
  .items th { font-weight: bold; text-align: center; }
  .items td.c { text-align: center; } .items td.r { text-align: right; }
  .items tr.tot td { padding: 10px 8px; }
  .net { display: flex; justify-content: flex-end; gap: 120px; font-weight: bold; font-size: 13px; margin-top: 10px; }
  .cm { font-size: 14px; margin: 6px 0 40px; }
  .sig { display: flex; justify-content: center; gap: 40px; font-size: 14px; }
  .sig span { border-top: 1px solid #333; padding-top: 6px; min-width: 120px; text-align: center; }
  .foot { font-size: 9px; color: #888; margin-top: 30px; font-family: Arial, sans-serif; }
  </style></head><body>${grns.map((g) => grnPage(g, brand, location)).join("")}
  <script>window.onload=function(){setTimeout(function(){window.focus();window.print();},200)}</script></body></html>`;
}

export function printGrns(grns, opts) {
  const win = window.open("", "_blank", "width=900,height=1000");
  if (!win) throw new Error("Allow pop-ups for this site to print");
  win.document.open();
  win.document.write(grnDocHtml(grns, opts));
  win.document.close();
}

export async function grnsPdf(grns, { brand = "Top Shop", location = "WareHouse", file = "GRN" } = {}) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  grns.forEach((g, gi) => {
    if (gi) doc.addPage();
    doc.setFont("times", "bold"); doc.setFontSize(18); doc.text("Good Receipt Note", W / 2, 50, { align: "center" });
    doc.setFontSize(12); doc.text(brand, W / 2, 68, { align: "center" }); doc.text(location, W / 2, 82, { align: "center" });
    doc.setDrawColor(90); doc.setLineWidth(1.2); doc.line(36, 94, W - 36, 94);
    doc.setFontSize(9);
    const left = [["GRN No:", g.ref || g.grn_no], ["Supplier :", g.supplier || "HEAD OFFICE"], ["Payment Mode :", g.payment_mode || "Credit"]];
    const right = [["Date:", nimbusDate(g.date)], ["Bill Date:", nimbusDate(g.date)], ["Due Date:", nimbusDate(g.due_date || g.date)]];
    left.forEach(([k, v], i) => { doc.setFont("times", "bold"); doc.text(k, 40, 114 + i * 15); doc.setFont("times", "normal"); doc.text(String(v ?? ""), 150, 114 + i * 15); });
    right.forEach(([k, v], i) => { doc.setFont("times", "bold"); doc.text(k, W - 190, 114 + i * 15); doc.setFont("times", "normal"); doc.text(String(v ?? ""), W - 40, 114 + i * 15, { align: "right" }); });
    autoTable(doc, {
      startY: 160,
      theme: "grid",
      styles: { font: "times", fontSize: 9, textColor: 20, lineColor: 60, lineWidth: 0.6, cellPadding: 5 },
      headStyles: { fillColor: [255, 255, 255], textColor: 20, fontStyle: "bold", halign: "center" },
      columnStyles: { 0: { halign: "center", cellWidth: 40 }, 2: { halign: "right", cellWidth: 55 }, 3: { halign: "right", cellWidth: 60 }, 4: { halign: "right", cellWidth: 75 } },
      head: [["Sr#", "Item Detail", "Qty", "Rate", "Amount"]],
      body: [
        ...(g.lines || []).map((l, i) => [String(i + 1), `${l.name} (${l.barcode})\nRetail Price: ${n1(l.retail_price)}`, n1(l.qty), n1(l.cost_price), n1(Number(l.qty) * Number(l.cost_price))]),
        ["", "Total", n1(g.total_qty), "", n1(g.total_cost)],
      ],
      margin: { left: 36, right: 36 },
    });
    let y = doc.lastAutoTable.finalY + 18;
    doc.setFont("times", "bold"); doc.setFontSize(10); doc.text("Net Total:", W / 2, y); doc.text(n1(g.total_cost), W - 40, y, { align: "right" });
    y += 18; doc.text("Comments:", 40, y); doc.setFont("times", "normal"); doc.text(String(g.comments || ""), 95, y);
    y += 60;
    const labels = ["Quality Checked By", "Received By", "Verified By", "Approved By"];
    const step = (W - 160) / 4;
    labels.forEach((t, i) => { const x = 80 + i * step; doc.line(x, y, x + step - 20, y); doc.text(t, x + (step - 20) / 2, y + 14, { align: "center" }); });
    doc.setFont("helvetica", "normal"); doc.setFontSize(7); doc.setTextColor(140);
    doc.text(`POS ${g.grn_no || ""}${g.dispatch_no ? ` · ${g.dispatch_no}` : ""}${g.branch ? ` · ${g.branch}` : ""}`, 40, y + 50);
    doc.setTextColor(0);
  });
  doc.save(`${file}.pdf`);
}

export async function grnsXlsx(grns, { file = "GRN", brand = "Top Shop" } = {}) {
  const XLSX = await import("xlsx");
  const wb = XLSX.utils.book_new();
  const sum = [["GRN No", "POS GRN", "Branch", "Date", "Items", "Qty", "Net Total", "Comments"],
    ...grns.map((g) => [g.ref || g.grn_no, g.grn_no || "", g.branch || "", nimbusDate(g.date), (g.lines || []).length, Number(g.total_qty), Number(g.total_cost), g.comments || ""])];
  const s = XLSX.utils.aoa_to_sheet(sum);
  s["!cols"] = [{ wch: 10 }, { wch: 12 }, { wch: 20 }, { wch: 12 }, { wch: 7 }, { wch: 8 }, { wch: 12 }, { wch: 24 }];
  XLSX.utils.book_append_sheet(wb, s, "Summary");
  const names = new Set();
  grns.forEach((g) => {
    const aoa = [["Good Receipt Note"], [brand], [],
      ["GRN No:", g.ref || g.grn_no, "", "Date:", nimbusDate(g.date)],
      ["Supplier :", g.supplier || "HEAD OFFICE", "", "Bill Date:", nimbusDate(g.date)],
      ["Payment Mode :", g.payment_mode || "Credit", "", "Due Date:", nimbusDate(g.due_date || g.date)], [],
      ["Sr#", "Item", "Barcode", "Retail Price", "Qty", "Rate", "Amount"],
      ...(g.lines || []).map((l, i) => [i + 1, l.name, l.barcode, Number(l.retail_price), Number(l.qty), Number(l.cost_price), Number(l.qty) * Number(l.cost_price)]),
      ["", "Total", "", "", Number(g.total_qty), "", Number(g.total_cost)], [],
      ["Comments:", g.comments || ""]];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = [{ wch: 14 }, { wch: 30 }, { wch: 11 }, { wch: 11 }, { wch: 7 }, { wch: 8 }, { wch: 11 }];
    let nm = String(`${g.ref || g.grn_no} ${g.branch || ""}`).replace(/[\\/?*[\]:]/g, " ").slice(0, 31).trim();
    while (names.has(nm)) nm = nm.slice(0, 28) + " " + names.size;
    names.add(nm);
    XLSX.utils.book_append_sheet(wb, ws, nm || `GRN ${names.size}`);
  });
  XLSX.writeFile(wb, `${file}.xlsx`);
}
