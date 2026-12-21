import { rs, qty, timeOf } from "./format";

/** Open a clean printable receipt in a new window. Works on any till printer. */
export function printReceipt(r) {
  if (!r) return;
  const shop = r.shop || {};
  const lines = (r.lines || [])
    .map(
      (l) =>
        `<tr><td>${esc(l.name)}<div class="b">${esc(l.barcode)}</div></td><td class="r">${qty(l.qty)}</td><td class="r">${rs(l.price)}</td><td class="r">${rs(l.net)}</td></tr>`,
    )
    .join("");
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.invoice_no)}</title>
  <style>
    *{font-family:'Courier New',monospace;color:#000}
    body{width:280px;margin:0 auto;padding:10px}
    h1{font-size:15px;text-align:center;margin:0}
    .c{text-align:center;font-size:11px;margin:2px 0}
    table{width:100%;border-collapse:collapse;font-size:11px;margin-top:8px}
    td,th{padding:2px 0;vertical-align:top}
    .r{text-align:right;white-space:nowrap;padding-left:10px}
    td:first-child,th:first-child{width:100%}
    .b{font-size:9px;color:#555}
    .tot{border-top:1px dashed #000;margin-top:6px;padding-top:6px;font-size:12px}
    .tot div{display:flex;justify-content:space-between}
    .big{font-size:14px;font-weight:bold}
    .f{text-align:center;font-size:10px;margin-top:10px;border-top:1px dashed #000;padding-top:6px}
  </style></head><body>
  <h1>${esc(shop.receipt_title || r.branch || "Grohub Solutions")}</h1>
  ${shop.receipt_address ? `<div class="c">${esc(shop.receipt_address)}</div>` : ""}
  ${shop.receipt_phone ? `<div class="c">${esc(shop.receipt_phone)}</div>` : ""}
  <div class="c">${r.kind === "return" ? "RETURN " : ""}Bill ${esc(r.invoice_no)} · ${timeOf(r.sold_at)}</div>
  ${r.customer_name ? `<div class="c">Customer: ${esc(r.customer_name)}</div>` : ""}
  <table><thead><tr><th style="text-align:left">Item</th><th class="r">Qty</th><th class="r">Rate</th><th class="r">Amt</th></tr></thead><tbody>${lines}</tbody></table>
  <div class="tot">
    <div><span>Items</span><span>${qty(Math.abs(r.items))}</span></div>
    <div><span>Gross</span><span>${rs(r.gross)}</span></div>
    ${+r.discount ? `<div><span>Discount</span><span>-${rs(r.discount)}</span></div>` : ""}
    <div class="big"><span>${r.kind === "return" ? "Refund" : "Total"}</span><span>${rs(r.net)}</span></div>
    ${+r.paid_cash ? `<div><span>Cash</span><span>${rs(r.paid_cash)}</span></div>` : ""}
    ${+r.paid_card ? `<div><span>Card</span><span>${rs(r.paid_card)}</span></div>` : ""}
    ${+r.paid_jazzcash ? `<div><span>JazzCash</span><span>${rs(r.paid_jazzcash)}</span></div>` : ""}
    ${+r.paid_credit ? `<div><span>Credit</span><span>${rs(r.paid_credit)}</span></div>` : ""}
    ${+r.cash_received ? `<div><span>Received</span><span>${rs(r.cash_received)}</span></div><div><span>Change</span><span>${rs(r.cash_received - r.net)}</span></div>` : ""}
  </div>
  <div class="f">${esc(shop.receipt_footer || "Thank you!")}</div>
  <script>window.onload=function(){window.print();setTimeout(function(){window.close()},300)}</script>
  </body></html>`;
  const w = window.open("", "_blank", "width=340,height=600");
  if (w) {
    w.document.write(html);
    w.document.close();
  }
}
const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
