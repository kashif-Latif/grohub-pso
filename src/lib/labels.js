import JsBarcode from "jsbarcode";

/*
 * Barcode labels for a thermal label printer (Zebra GK420D / TSC, 203 dpi) printed
 * through its Windows driver from the browser.
 *
 * Same method as Nimbus, made stricter: every label is drawn as one picture on the
 * printer's own dot grid (203 dots per inch), so each bar of the Code 128 barcode is
 * a whole number of dots wide. Printed at 100% scale, one picture pixel = one printer
 * dot, which is what keeps the barcode sharp and scannable. On top of Nimbus:
 *  - the widest bar size that still fits the label is picked per item, and an item
 *    whose code can't fit is flagged before anything is printed;
 *  - right / down nudges and a test page to line the print up with the label stock;
 *  - settings are saved on the till, so the next print uses the same layout.
 */

export const PRESETS = [
  // Matches Nimbus template "Customized 1" (what Fashion Collection DHA prints today).
  { id: "nimbus", name: "Same as Nimbus — 2 across, 47 × 23 mm", pageW: 102.1, pageH: 23.6, cols: 2, labelW: 46.35, labelH: 23, left: 9.4, top: 2 },
  { id: "2x50x25", name: "2 across — 50 × 25 mm", pageW: 104, pageH: 25, cols: 2, labelW: 50, labelH: 25, left: 2, top: 1 },
  { id: "1x38x25", name: "Single — 38 × 25 mm", pageW: 38, pageH: 25, cols: 1, labelW: 38, labelH: 25, left: 0, top: 1 },
  { id: "1x38x28", name: "Single — 38 × 28 mm", pageW: 38, pageH: 28, cols: 1, labelW: 38, labelH: 28, left: 0, top: 1 },
  { id: "1x61x25", name: "Single — 61 × 25 mm", pageW: 61, pageH: 25, cols: 1, labelW: 61, labelH: 25, left: 0, top: 1 },
  { id: "1x75x50", name: "Single — 75 × 50 mm", pageW: 75, pageH: 50, cols: 1, labelW: 75, labelH: 50, left: 0, top: 2 },
  { id: "3x25x25", name: "3 across — 25 × 25 mm", pageW: 81, pageH: 25, cols: 3, labelW: 25, labelH: 25, left: 1.5, top: 1 },
  { id: "3x28x19", name: "3 across — 28 × 19 mm", pageW: 90, pageH: 19, cols: 3, labelW: 28, labelH: 19, left: 1.5, top: 1 },
];

export const DEFAULTS = {
  preset: "nimbus",
  ...PRESETS[0],
  dpi: 203,
  company: "Fashion collection",
  show: { company: true, code: true, price: true, colorSize: true, name: true },
  currency: "", // Nimbus prints the price with no "Rs"
  font: "arial", // "times" = the serif letters Nimbus prints on TopShop labels
  barMm: 8.4, // bar height (Nimbus: 67 dots ≈ 8.4 mm)
  nudgeX: 0, // mm, + moves the print right
  nudgeY: 0, // mm, + moves the print down
};

const KEY = "grohub-pos-labels";
export function loadSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "null");
    return s ? { ...DEFAULTS, ...s, show: { ...DEFAULTS.show, ...(s.show || {}) } } : { ...DEFAULTS };
  } catch {
    return { ...DEFAULTS };
  }
}
export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* private mode */ }
}

const dots = (mm, dpi) => Math.round((mm / 25.4) * dpi);

/** Code 128 bars at a whole-dot module width, or null if it can't be encoded. */
function barcodeCanvas(code, module, heightDots) {
  const c = document.createElement("canvas");
  try {
    JsBarcode(c, String(code), { format: "CODE128", width: module, height: heightDots, margin: 0, displayValue: false, background: "#ffffff", lineColor: "#000000" });
    return c;
  } catch {
    return null;
  }
}

/** Will this code fit the label, and at which bar size? -> { ok, module, widthMm, reason } */
export function checkFit(code, s) {
  const dpi = s.dpi || 203;
  const maxW = dots(s.labelW, dpi) - dots(2, dpi); // 1 mm quiet room each side
  if (!code || !String(code).trim()) return { ok: false, reason: "No barcode" };
  for (const m of [3, 2, 1]) {
    const c = barcodeCanvas(code, m, 4);
    if (!c) return { ok: false, reason: "Can't make a barcode from this code" };
    if (c.width <= maxW) return { ok: true, module: m, widthMm: +(c.width / dpi * 25.4).toFixed(1) };
  }
  const c1 = barcodeCanvas(code, 1, 4);
  return { ok: false, reason: `Code too long for a ${s.labelW} mm label (${(c1.width / dpi * 25.4).toFixed(0)} mm)` };
}

function fitText(ctx, text, maxW, sizeDots, weight, fam = "Arial, Helvetica, sans-serif") {
  let size = sizeDots;
  do {
    ctx.font = `${weight} ${size}px ${fam}`;
    if (ctx.measureText(text).width <= maxW) return size;
    size -= 1;
  } while (size > 10);
  return size;
}
function clip(ctx, text, maxW) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

/**
 * One label as a canvas on the printer's dot grid.
 * item: { b (barcode), n (name), p (price), s (size), c (colour) }
 */
export function drawLabel(item, s) {
  const fam = s.font === "times" ? '"Times New Roman", Times, serif' : "Arial, Helvetica, sans-serif";
  const dpi = s.dpi || 203;
  const W = dots(s.labelW, dpi);
  const H = dots(s.labelH, dpi);
  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#000";
  ctx.textBaseline = "top";
  const pad = dots(1, dpi);
  const inner = W - pad * 2;
  const pt = (p) => Math.round((p / 72) * dpi); // font points -> dots
  // Small labels get smaller text so everything still fits.
  const k = Math.min(1, s.labelH / 23, s.labelW / 46);
  let y = 0;

  if (s.show.company && s.company) {
    const size = fitText(ctx, s.company, inner, Math.round(pt(9) * k), "bold", fam);
    ctx.font = `bold ${size}px ${fam}`;
    ctx.textAlign = "center";
    ctx.fillText(clip(ctx, s.company, inner), W / 2, y);
    y += size + Math.round(dots(0.6, dpi) * k);
  }

  if (s.show.code || s.show.price) {
    const size = Math.round(pt(8) * k);
    const price = s.show.price && item.p != null ? `${s.currency ? s.currency + " " : ""}${Number(item.p).toLocaleString("en-PK")}` : "";
    ctx.font = `bold ${size}px ${fam}`;
    const pw = price ? ctx.measureText(price).width : 0;
    if (s.show.code) {
      ctx.font = `${size}px ${fam}`;
      ctx.textAlign = price ? "left" : "center";
      const codeMax = price ? inner - pw - dots(1.5, dpi) : inner;
      ctx.fillText(clip(ctx, String(item.b || ""), codeMax), price ? pad : W / 2, y);
    }
    if (price) {
      ctx.font = `bold ${size}px ${fam}`;
      ctx.textAlign = s.show.code ? "right" : "center";
      ctx.fillText(price, s.show.code ? W - pad : W / 2, y);
    }
    y += size + Math.round(dots(0.5, dpi) * k);
  }

  // Bottom block: colour / size line and the item name, measured first so the bars use the rest.
  const nameSize = Math.round(pt(8.5) * k);
  const csSize = Math.round(pt(7.5) * k);
  const cs = s.show.colorSize ? [item.c, item.s].filter(Boolean) : [];
  const bottom = (s.show.name && item.n ? nameSize + 2 : 0) + (cs.length ? csSize + 2 : 0);

  const fit = checkFit(item.b, s);
  const barH = Math.max(dots(4, dpi), Math.min(dots(s.barMm || 8.4, dpi), H - y - bottom - dots(1, dpi)));
  if (fit.ok) {
    const bc = barcodeCanvas(item.b, fit.module, barH);
    ctx.drawImage(bc, Math.round((W - bc.width) / 2), y); // whole-dot position, no scaling
  } else {
    ctx.font = `bold ${pt(7)}px ${fam}`;
    ctx.textAlign = "center";
    ctx.fillText("CODE DOES NOT FIT", W / 2, y + barH / 2 - pt(4));
  }
  y += barH + Math.round(dots(0.6, dpi) * k);

  if (cs.length) {
    ctx.font = `bold ${csSize}px ${fam}`;
    if (cs.length === 2) {
      ctx.textAlign = "left";
      ctx.fillText(clip(ctx, String(cs[0]), inner / 2 - pad), pad, y);
      ctx.textAlign = "right";
      ctx.fillText(clip(ctx, String(cs[1]), inner / 2 - pad), W - pad, y);
    } else {
      ctx.textAlign = "center";
      ctx.fillText(clip(ctx, String(cs[0]), inner), W / 2, y);
    }
    y += csSize + 2;
  }
  if (s.show.name && item.n) {
    ctx.font = `${nameSize}px ${fam}`;
    ctx.textAlign = "center";
    ctx.fillText(clip(ctx, String(item.n), inner), W / 2, y);
  }
  return cv;
}

/** A frame with corner marks and a ruler, to line up print and labels. */
function drawTest(s) {
  const dpi = s.dpi || 203;
  const W = dots(s.labelW, dpi), H = dots(s.labelH, dpi);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "#000"; ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, W - 2, H - 2);
  ctx.fillStyle = "#000";
  for (let mm = 0; mm <= s.labelW; mm += 1) {
    const x = dots(mm, dpi);
    ctx.fillRect(x, 0, 1, mm % 5 === 0 ? dots(2, dpi) : dots(1, dpi));
  }
  ctx.font = `bold ${Math.round((8 / 72) * dpi)}px Arial`;
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.fillText(`${s.labelW} × ${s.labelH} mm`, W / 2, H / 2 - dots(2.5, dpi));
  ctx.font = `${Math.round((7 / 72) * dpi)}px Arial`;
  ctx.fillText("Box should sit inside the label", W / 2, H / 2 + dots(2, dpi));
  return cv;
}

/**
 * Print labels: items [{ b, n, p, s, c, qty }]. One printer page per row of labels,
 * exactly like Nimbus, so the printer's page size stays what it already is.
 * Returns { printed, skipped: [items that don't fit] }.
 */
export function printLabels(items, s, { test = false } = {}) {
  const left = (Number(s.left) || 0) + (Number(s.nudgeX) || 0);
  const top = (Number(s.top) || 0) + (Number(s.nudgeY) || 0);
  const gap = Number(s.gap) || 0;
  const dpi = s.dpi || 203;
  // Every label must sit fully inside the paper: when a picture runs past the edge, Chrome's print leaves out
  // the other labels on that row. The Nimbus layout does run past it (2 mm down + 23 mm label on a 23.6 mm page),
  // so the part of a label beyond the paper (blank margin) is cut off before printing.
  const snap = (mmv) => (Math.floor((mmv / 25.4) * dpi) / dpi) * 25.4; // whole printer dots, so nothing is rescaled
  const fullW = snap(s.labelW + 0.001), fullH = snap(s.labelH + 0.001);
  const visH = Math.max(1, Math.min(fullH, snap(s.pageH - Math.max(0, top) - 0.25)));
  const visW = (col) => Math.max(1, Math.min(fullW, snap(s.pageW - Math.max(0, left) - col * (s.labelW + gap) - 0.25)));
  const crop = (cv, wMm, hMm) => {
    const w = Math.min(cv.width, Math.round((wMm / 25.4) * dpi)), h = Math.min(cv.height, Math.round((hMm / 25.4) * dpi));
    if (w === cv.width && h === cv.height) return cv.toDataURL("image/png");
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    c.getContext("2d").drawImage(cv, 0, 0);
    return c.toDataURL("image/png");
  };
  const cells = []; // canvases in print order
  const skipped = [];
  if (test) {
    const t = drawTest(s);
    for (let i = 0; i < s.cols; i++) cells.push(t);
  } else {
    const cache = new Map();
    const cf = s.kind === "carrefour";
    for (const it of items) {
      if (!(cf ? checkFitCf(it.b, s) : checkFit(it.b, s)).ok) { skipped.push(it); continue; }
      const key = `${it.b}|${it.n}|${it.p}|${it.s}|${it.c}`;
      if (!cache.has(key)) cache.set(key, cf ? drawCarrefourLabel(it, s) : drawLabel(it, s));
      for (let i = 0; i < Math.max(1, Number(it.qty) || 1); i++) cells.push(cache.get(key));
    }
  }
  if (!cells.length) return { printed: 0, skipped };

  const urls = new Map(); // one picture per label and column
  const rows = [];
  for (let i = 0; i < cells.length; i += s.cols) {
    rows.push(cells.slice(i, i + s.cols).map((cv, col) => {
      const w = visW(col);
      if (!urls.has(cv)) urls.set(cv, new Map());
      const m = urls.get(cv);
      if (!m.has(col)) m.set(col, { src: crop(cv, w, visH), w });
      return m.get(col);
    }));
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>Barcode labels</title>
<style>
  @page { size: ${s.pageW}mm ${s.pageH}mm; margin: 0; }
  * { margin: 0; padding: 0; box-sizing: border-box; }
  html, body { width: ${s.pageW}mm; background: #fff; }
  .row { width: ${s.pageW}mm; height: ${s.pageH}mm; overflow: hidden; position: relative; break-after: page; page-break-after: always; }
  .row:last-child { break-after: auto; page-break-after: auto; }
  .cells { position: absolute; left: ${left}mm; top: ${top}mm; display: flex; gap: ${gap}mm; }
  img { flex: none; height: ${visH.toFixed(3)}mm; display: block; image-rendering: pixelated; image-rendering: crisp-edges; }
</style></head><body>
${rows.map((r) => `<div class="row"><div class="cells">${r.map((c) => `<img src="${c.src}" style="width:${c.w.toFixed(3)}mm" alt="">`).join("")}</div></div>`).join("\n")}
<script>
  var imgs = document.images, left = imgs.length;
  function go(){ setTimeout(function(){ window.focus(); window.print(); }, 150); }
  if (!left) go(); else for (var i = 0; i < imgs.length; i++) { if (imgs[i].complete) { if (!--left) go(); } else imgs[i].onload = function(){ if (!--left) go(); }; }
  window.onafterprint = function(){ setTimeout(function(){ window.close(); }, 300); };
</script></body></html>`;
  const win = window.open("", "_blank", "width=520,height=640");
  if (!win) throw new Error("Allow pop-ups for this site to print labels");
  win.document.open();
  win.document.write(html);
  win.document.close();
  return { printed: cells.length, skipped };
}

/* ======================================================================
 * Carrefour / Hyperstar labels (the corporate barcode): "Carrefour" on top, the article
 * name in bold (one or two lines), the 13-digit barcode (EAN-13) and its digits under it.
 * Same as the labels the Carrefour machine prints today.
 * ==================================================================== */
export const CF_PRESETS = [
  // Karkhana's Carrefour roll: two 38 × 28 mm labels side by side on 80 mm backing paper.
  // Same as Karkhana's "Roll, 2 side by side": 2 mm between the labels, centred on the 80 mm paper.
  { id: "cf2x38x28", name: "2 across — 38 × 28 mm (80 mm roll)", pageW: 80, pageH: 28, cols: 2, labelW: 38, labelH: 28, left: 1, top: 0, gap: 2 },
  { id: "cf1x38x28", name: "Single — 38 × 28 mm", pageW: 38, pageH: 28, cols: 1, labelW: 38, labelH: 28, left: 0, top: 0, gap: 0 },
  { id: "cf1x38x25", name: "Single — 38 × 25 mm", pageW: 38, pageH: 25, cols: 1, labelW: 38, labelH: 25, left: 0, top: 0, gap: 0 },
  { id: "cf1x50x25", name: "Single — 50 × 25 mm", pageW: 50.8, pageH: 25.4, cols: 1, labelW: 50.8, labelH: 25.4, left: 0, top: 0, gap: 0 },
];
export const CF_DEFAULTS = { kind: "carrefour", preset: "cf2x38x28", ...CF_PRESETS[0], dpi: 203, company: "Carrefour", showPrice: false, nudgeX: 0, nudgeY: 0 };
const CF_KEY = "grohub-pos-labels-carrefour";
export function loadCfSettings() {
  try { return { ...CF_DEFAULTS, ...(JSON.parse(localStorage.getItem(CF_KEY) || "null") || {}) }; } catch { return { ...CF_DEFAULTS }; }
}
export function saveCfSettings(s) {
  try { localStorage.setItem(CF_KEY, JSON.stringify(s)); } catch { /* private mode */ }
}

/** EAN-13 check digit for 12 digits. */
export const eanCheck = (d12) => String((10 - ([...d12].reduce((a, c, i) => a + Number(c) * (i % 2 ? 3 : 1), 0) % 10)) % 10);
/** A valid 13-digit barcode from what was typed: 13 digits (checked), 12 digits (check digit added), or "" */
export function eanFrom(typed) {
  const d = String(typed || "").replace(/\D/g, "");
  if (d.length === 12) return d + eanCheck(d);
  if (d.length === 13 && eanCheck(d.slice(0, 12)) === d[12]) return d;
  return "";
}
/** Karkhana's rule for a Carrefour item code: 2, the code on eleven places, the check digit. */
export const eanFromItem = (item) => (/^\d{1,11}$/.test(String(item || "")) ? eanFrom(`2${String(item).padStart(11, "0")}`) : "");

function eanCanvas(code, module, heightDots) {
  const c = document.createElement("canvas");
  try {
    JsBarcode(c, String(code), { format: "EAN13", flat: true, width: module, height: heightDots, margin: 0, displayValue: false, background: "#ffffff", lineColor: "#000000" });
    return c;
  } catch { return null; }
}
export function checkFitCf(code, s) {
  if (!eanFrom(code)) return { ok: false, reason: "Not a valid 13-digit barcode" };
  const dpi = s.dpi || 203;
  const room = dots(s.labelW, dpi) - dots(2, dpi);
  const m = [3, 2].find((x) => 109 * x <= room); // 95 modules + quiet zones
  return m ? { ok: true, module: m } : { ok: false, reason: `Label too narrow (${s.labelW} mm)` };
}

/** Name in bold, as big as fits, on one line or split over two. */
function nameFit(ctx, name, maxW, big, small) {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  const w = (t, sz) => { ctx.font = `bold ${sz}px Arial, Helvetica, sans-serif`; return ctx.measureText(t).width; };
  for (let sz = big; sz >= small; sz--) if (w(words.join(" "), sz) <= maxW) return { lines: [words.join(" ")], size: sz };
  if (words.length < 2) return { lines: [words.join(" ")], size: small };
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const l = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const longest = Math.max(w(l[0], 100), w(l[1], 100));
    if (!best || longest < best.longest) best = { lines: l, longest };
  }
  const size = Math.max(10, Math.min(big, Math.floor((maxW / best.longest) * 100)));
  return { lines: best.lines, size };
}

export function drawCarrefourLabel(item, s) {
  const dpi = s.dpi || 203;
  const W = dots(s.labelW, dpi), H = dots(s.labelH, dpi);
  const cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#000"; ctx.textBaseline = "top";
  const pt = (p) => Math.round((p / 72) * dpi);
  const k = Math.min(1, s.labelH / 28, s.labelW / 38);
  const side = dots(2.2, dpi);
  const code = eanFrom(item.b);
  let y = dots(1.6, dpi);

  if (s.company) {
    const size = fitText(ctx, s.company, W - 2 * side, Math.round(pt(11) * k), "normal");
    ctx.font = `${size}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(s.company, W / 2, y);
    y += size + Math.round(dots(0.8, dpi) * k);
  }
  if (item.n) {
    const nf = nameFit(ctx, item.n.toUpperCase(), W - 2 * side, Math.round(pt(7.5) * k), Math.round(pt(5.5) * k));
    ctx.font = `bold ${nf.size}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "left";
    for (const line of nf.lines) { ctx.fillText(clip(ctx, line, W - 2 * side), side, y); y += Math.round(nf.size * 1.08); }
    y += Math.round(dots(0.6, dpi) * k);
  }
  const digits = Math.round(pt(8) * k);
  const price = s.showPrice && item.p ? Math.round(pt(8) * k) : 0;
  const fit = checkFitCf(code, s);
  const barH = Math.max(dots(5, dpi), H - y - digits - price - dots(1.6, dpi));
  if (fit.ok) {
    const bc = eanCanvas(code, fit.module, barH);
    const x = Math.round((W - bc.width) / 2);
    ctx.drawImage(bc, x, y);
    y += barH + Math.round(dots(0.4, dpi));
    ctx.font = `${digits}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "left";
    ctx.fillText(code, x, y);
    y += digits + 1;
  } else {
    ctx.font = `bold ${pt(7)}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(fit.reason || "BAD BARCODE", W / 2, y + barH / 2);
    y += barH;
  }
  if (price) {
    ctx.font = `bold ${price}px Arial, Helvetica, sans-serif`;
    ctx.textAlign = "center";
    ctx.fillText(`Rs ${Math.round(item.p).toLocaleString("en-PK")}`, W / 2, y);
  }
  return cv;
}
