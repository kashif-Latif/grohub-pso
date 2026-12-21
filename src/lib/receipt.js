import { rs, qty, timeOf } from "./format";
import QRCode from "qrcode";

const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

/**
 * Open a clean, professional printable receipt in a new window. Works on any
 * till printer (the browser rasterises it). When the sale carries FBR digital-
 * invoicing data (fbr_invoice_no + fbr_qr), an FBR section with the invoice
 * number and a scannable QR is printed — this lights up automatically once FBR
 * integration is live; it stays off until then so we never imply compliance we
 * don't have yet.
 */
export async function printReceipt(r) {
  if (!r) return;
  const shop = r.shop || {};
  const isReturn = r.kind === "return";
  const hasFbr = !!r.fbr_invoice_no;

  let qrImg = "";
  if (hasFbr) {
    try {
      const data = r.fbr_qr || "https://e.fbr.gov.pk/#/Verification?invoice=" + encodeURIComponent(r.fbr_invoice_no);
      const url = await QRCode.toDataURL(data, { margin: 0, width: 180, errorCorrectionLevel: "M" });
      qrImg = `<img src="${url}" alt="FBR QR" style="width:25mm;height:25mm" />`;
    } catch { /* ignore */ }
  }

  const rows = (r.lines || [])
    .map(
      (l) => `<tr>
      <td class="i">${esc(l.name)}<div class="b">${esc(l.barcode || "")}</div></td>
      <td class="n">${qty(l.qty)}</td>
      <td class="n">${rs(l.price)}</td>
      <td class="n">${rs(l.net)}</td>
    </tr>`,
    )
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.invoice_no)}</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:-apple-system,"Segoe UI",Arial,sans-serif;color:#000;width:300px;margin:0 auto;padding:12px 10px}
    .tnum{font-variant-numeric:tabular-nums}
    .head{text-align:center;padding-bottom:8px;border-bottom:2px solid #000}
    .shop{font-size:17px;font-weight:800;letter-spacing:.02em}
    .sub{font-size:11px;color:#222;margin-top:2px}
    .title{text-align:center;font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;margin:7px 0}
    .meta{font-size:11px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 10px;padding-bottom:6px;border-bottom:1px dashed #999}
    table{width:100%;border-collapse:collapse;font-size:11px;margin-top:6px;border:1.5px solid #000}
    th,td{border:1px solid #999;padding:3px 5px;vertical-align:top}
    thead th{font-size:9px;font-weight:800;text-transform:uppercase;letter-spacing:.03em;text-align:right;border-bottom:1.5px solid #000}
    thead th:first-child{text-align:left}
    td.i{text-align:left}
    td.n{text-align:right;white-space:nowrap}
    .b{font-size:9px;color:#777}
    .tot{margin-top:6px;font-size:12px}
    .tot .row{display:flex;justify-content:space-between;padding:2px 0}
    .tot .grand{font-size:16px;font-weight:800;border-top:2px solid #000;border-bottom:2px solid #000;padding:6px 0;margin-top:4px}
    .pay{font-size:11px;margin-top:6px;border-top:1px dashed #999;padding-top:5px}
    .pay .row{display:flex;justify-content:space-between;padding:1px 0}
    .fbr{margin-top:10px;border:1px solid #000;border-radius:6px;padding:8px;display:flex;gap:9px;align-items:center}
    .fbr .badge{flex:0 0 auto;text-align:center;border:1.5px solid #000;border-radius:5px;padding:4px 7px}
    .fbr .badge .f{font-size:15px;font-weight:900;letter-spacing:.04em}
    .fbr .badge .d{font-size:6.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}
    .fbr .info{font-size:9.5px;line-height:1.4}
    .fbr .info .no{font-size:11px;font-weight:800}
    .fbr .qr{margin-left:auto}
    .foot{text-align:center;font-size:10px;color:#333;margin-top:10px;border-top:1px dashed #999;padding-top:7px}
    @media print{body{width:auto}}
  </style></head><body>
  <div class="head">
    <div class="shop">${esc(shop.receipt_title || r.branch || "Grohub Solutions")}</div>
    ${shop.receipt_address ? `<div class="sub">${esc(shop.receipt_address)}</div>` : ""}
    ${shop.receipt_phone ? `<div class="sub">${esc(shop.receipt_phone)}</div>` : ""}
    ${shop.strn ? `<div class="sub">STRN ${esc(shop.strn)}${shop.ntn ? " · NTN " + esc(shop.ntn) : ""}</div>` : ""}
  </div>
  <div class="title">${isReturn ? "Return / Refund" : "Sales Tax Invoice"}</div>
  <div class="meta">
    <span>Invoice <b>${esc(r.invoice_no)}</b></span>
    <span>${esc(timeOf(r.sold_at))}</span>
    ${r.cashier_name ? `<span>Cashier: ${esc(r.cashier_name)}</span>` : ""}
    ${r.customer_name ? `<span>Customer: ${esc(r.customer_name)}</span>` : ""}
  </div>
  <table>
    <thead><tr><th>Item</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="tot tnum">
    <div class="row"><span>Items</span><span>${qty(Math.abs(r.items))}</span></div>
    <div class="row"><span>Sub-total</span><span>${rs(r.gross)}</span></div>
    ${+r.discount ? `<div class="row"><span>Discount</span><span>- ${rs(r.discount)}</span></div>` : ""}
    <div class="row grand"><span>${isReturn ? "Refund" : "Total"}</span><span>${rs(r.net)}</span></div>
  </div>
  <div class="pay tnum">
    ${+r.paid_cash ? `<div class="row"><span>Cash</span><span>${rs(r.paid_cash)}</span></div>` : ""}
    ${+r.paid_card ? `<div class="row"><span>Card</span><span>${rs(r.paid_card)}</span></div>` : ""}
    ${+r.paid_jazzcash ? `<div class="row"><span>JazzCash</span><span>${rs(r.paid_jazzcash)}</span></div>` : ""}
    ${+r.paid_credit ? `<div class="row"><span>Credit</span><span>${rs(r.paid_credit)}</span></div>` : ""}
    ${+r.cash_received ? `<div class="row"><span>Received</span><span>${rs(r.cash_received)}</span></div><div class="row"><span>Change</span><span>${rs(r.cash_received - r.net)}</span></div>` : ""}
  </div>
  ${hasFbr ? `<div class="fbr">
    <div class="badge"><div class="f">FBR</div><div class="d">Digital Invoice</div></div>
    <div class="info"><div>FBR Invoice No.</div><div class="no">${esc(r.fbr_invoice_no)}</div><div>Verify at e.fbr.gov.pk</div></div>
    <div class="qr">${qrImg}</div>
  </div>` : ""}
  <div class="foot">${esc(shop.receipt_footer || "Exchange or refund within 7 days with this bill. Thank you!")}</div>
  <script>window.onload=function(){window.print();setTimeout(function(){window.close()},400)}</script>
  </body></html>`;

  const w = window.open("", "_blank", "width=360,height=680");
  if (w) { w.document.write(html); w.document.close(); }
}
