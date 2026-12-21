import JsBarcode from "jsbarcode";

/*
 * Barcode label printing for a Zebra GK420D (or any label printer installed via
 * its Windows driver). We render each label as HTML with a Code 128 barcode
 * (JsBarcode -> SVG) and open the browser's print dialog; the cashier picks the
 * Zebra printer. No extra client software needed beyond the printer driver.
 *
 * Label size (width/height mm) and columns are adjustable to match the physical
 * label stock set in the Zebra driver. Code 128 is used because it encodes any
 * of the shop's barcodes (long EAN-style and short internal codes alike).
 */

const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

function barcodeSVG(code, heightPx) {
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  try {
    JsBarcode(svg, String(code || ""), {
      format: "CODE128",
      displayValue: true,
      fontSize: 11,
      textMargin: 0,
      height: heightPx || 32,
      width: 1.4,
      margin: 2,
    });
  } catch {
    return `<div style="font:9pt monospace">${esc(code)}</div>`;
  }
  return svg.outerHTML;
}

/**
 * items: [{ barcode, name, price, qty }]
 * opts:  { widthMm, heightMm, columns, shopName, showName, showPrice }
 */
export function printLabels(items, opts = {}) {
  const w = Number(opts.widthMm) || 38;
  const h = Number(opts.heightMm) || 25;
  const cols = Math.max(1, Number(opts.columns) || 1);
  const showName = opts.showName !== false;
  const showPrice = opts.showPrice !== false;
  const shopName = opts.shopName || "";
  const bcH = Math.max(18, Math.round((h - 8) * 2.6)); // barcode height scales with label

  const cells = [];
  for (const it of items) {
    const svg = barcodeSVG(it.barcode || it.name, bcH);
    const body = `<div class="lbl">
      ${shopName ? `<div class="sh">${esc(shopName)}</div>` : ""}
      ${showName ? `<div class="nm">${esc(it.name)}</div>` : ""}
      ${showPrice ? `<div class="pr">Rs ${Number(it.price || 0).toLocaleString("en-PK")}</div>` : ""}
      <div class="bc">${svg}</div>
    </div>`;
    const n = Math.max(1, Number(it.qty) || 1);
    for (let i = 0; i < n; i++) cells.push(body);
  }

  const pageW = w * cols;
  const doc = `<!doctype html><html><head><meta charset="utf-8"><title>Labels</title>
  <style>
    @page { size: ${pageW}mm ${h}mm; margin: 0; }
    * { box-sizing: border-box; }
    html,body { margin: 0; padding: 0; font-family: Arial, Helvetica, sans-serif; }
    .sheet { width: ${pageW}mm; }
    .lbl { display: inline-block; vertical-align: top; width: ${w}mm; height: ${h}mm;
           padding: 1mm 1.5mm; overflow: hidden; text-align: center; page-break-inside: avoid; }
    .sh { font-size: 6.5pt; font-weight: 700; line-height: 1.1; }
    .nm { font-size: 7pt; line-height: 1.05; max-height: 2.2em; overflow: hidden; }
    .pr { font-size: 9.5pt; font-weight: 800; margin: 0.3mm 0; }
    .bc { line-height: 0; }
    .bc svg { max-width: 100%; height: auto; }
  </style></head><body>
  <div class="sheet">${cells.join("")}</div>
  <script>window.onload=function(){window.print();setTimeout(function(){window.close()},500)}</script>
  </body></html>`;

  const win = window.open("", "_blank", "width=460,height=680");
  if (win) { win.document.write(doc); win.document.close(); }
  else alert("Allow pop-ups to print labels.");
}
