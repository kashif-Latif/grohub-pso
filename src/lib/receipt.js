import { rs, qty } from "./format";
import QRCode from "qrcode";

const dateTime = (ts) => {
  if (!ts) return "—";
  const d = new Date(ts);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) +
    ", " + d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
};
const money2 = (v) => "Rs " + (Math.round(v * 100) / 100).toLocaleString("en-PK", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

/* ---- receipt template (Utilities → Receipt designer) ----
   Saved per shop. Every option has a default, so a shop with no design prints exactly as before. */
export const RECEIPT_DEFAULT = {
  size: "3in", marginTop: 0, marginLeft: 0, font: "sans",
  logo: null, logoWidth: 60,
  header: { title: true, address: true, phone: true, taxIds: true, titleSize: 17, title_text: "" },
  general: { invoiceTitle: "", dateTime: true, cashier: true, salesperson: true, customer: true },
  data: { serial: false, barcode: true, discount: true, rate: true, fontSize: 11 },
  customer: { balance: true },
  footer: { text: "", fontSize: 11, poweredBy: false },
};
let TEMPLATE = null;
/** Called by the app when the shop (or its design) changes. */
export function setReceiptTemplate(t) { TEMPLATE = t || null; }
export function mergeTemplate(t) {
  const d = RECEIPT_DEFAULT, x = t || {};
  return { ...d, ...x, header: { ...d.header, ...(x.header || {}) }, general: { ...d.general, ...(x.general || {}) },
    data: { ...d.data, ...(x.data || {}) }, customer: { ...d.customer, ...(x.customer || {}) }, footer: { ...d.footer, ...(x.footer || {}) } };
}
const WIDTH = { "2in": 190, "3in": 300, "4in": 384, a4: 720 };
const FONT = { sans: '-apple-system,"Segoe UI",Arial,sans-serif', serif: '"Times New Roman",Times,serif', mono: '"Courier New",Courier,monospace' };

/** Every line of a bill; for an exchange, the items sold and then the items returned. */
export const billLines = (r) => [...(r.lines || []), ...(r.exchange?.lines || [])];
/** What the customer paid (below zero: got back), counting both halves of an exchange. */
export const billNet = (r) => +r.net + +(r.exchange?.net || 0);

/** The FBR number and scannable QR of one reported invoice, or nothing. */
async function fbrBlock(r, label = "") {
  if (!r?.fbr_invoice_no) return "";
  let img = "";
  try {
    const data = r.fbr_qr || "https://e.fbr.gov.pk/#/Verification?invoice=" + encodeURIComponent(r.fbr_invoice_no);
    img = `<img src="${await QRCode.toDataURL(data, { margin: 0, width: 180, errorCorrectionLevel: "M" })}" alt="FBR QR" />`;
  } catch { /* the number is still printed */ }
  return `<div class="fbr">
    <div class="top">
      <div class="badge"><div class="f">FBR</div><div class="d">POS Invoicing</div></div>
      <div class="info"><div>FBR Invoice No.${label}</div><div class="no">${esc(r.fbr_invoice_no)}</div>${r.fbr_pos_id ? `<div>FBR POS ID: ${esc(r.fbr_pos_id)}</div>` : ""}</div>
    </div>
    <div class="qr">${img}</div>
    <div class="ver">Verify on the FBR Tax Asaan app, or SMS<br><b>INV &lt;your CNIC&gt; ${esc(r.fbr_invoice_no)}</b> to <b>9966</b></div>
  </div>`;
}

/**
 * Build a clean, professional printable receipt as HTML (shown in
 * ReceiptPreview, which prints it). Works on any
 * till printer (the browser rasterises it). When the sale carries FBR digital-
 * invoicing data (fbr_invoice_no + fbr_qr), an FBR section with the invoice
 * number and a scannable QR is printed — this lights up automatically once FBR
 * integration is live; it stays off until then so we never imply compliance we
 * don't have yet.
 */
export async function receiptHtml(r, template) {
  const shop = r.shop || {};
  const T = mergeTemplate(template === undefined ? TEMPLATE : template);
  const W = WIDTH[T.size] || 300;
  const isReturn = r.kind === "return";
  const back = r.exchange; // the returned half of an exchange
  const taxRate = +r.tax_rate || 0; // set only when the shop's FBR switch is Test or Live
  const total = billNet(r);
  const net = Math.abs(total);
  const exTax = taxRate ? net / (1 + taxRate / 100) : 0;

  const itemOff = back || !isReturn ? Math.round(+r.gross - +(r.discount || 0) - +r.net) : 0;
  // In an exchange the refund is counted as cash paid towards the new items, so show only the difference.
  const paid = (k) => +(r[k] || 0) + +(back?.[k] || 0);
  const fbr = (await fbrBlock(r, back ? " (sale)" : "")) + (back ? await fbrBlock({ ...back, fbr_pos_id: r.fbr_pos_id }, " (return)") : "");

  const rows = billLines(r)
    .map(
      (l, i) => `<tr>
      ${T.data.serial ? `<td class="n">${i + 1}</td>` : ""}
      <td class="i">${esc(l.name)}${T.data.barcode ? `<div class="b">${esc(l.barcode || "")}</div>` : ""}${T.data.discount && +l.discount ? `<div class="b">Discount -${rs(l.discount)}</div>` : ""}</td>
      <td class="n">${qty(l.qty)}</td>
      ${T.data.rate ? `<td class="n">${rs(l.price)}</td>` : ""}
      <td class="n">${rs(l.net)}</td>
    </tr>`,
    )
    .join("");

  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(r.invoice_no)}</title>
  <style>
    *{margin:0;padding:0;box-sizing:border-box}
    body{font-family:${FONT[T.font] || FONT.sans};color:#000;width:${W}px;margin:0 auto;padding:${12 + (+T.marginTop || 0) * 3.78}px 10px 12px ${10 + (+T.marginLeft || 0) * 3.78}px}
    .logo{text-align:center;margin-bottom:6px}.logo img{max-width:${+T.logoWidth || 60}%;max-height:90px;object-fit:contain}
    .tnum{font-variant-numeric:tabular-nums}
    .head{text-align:center;padding-bottom:8px;border-bottom:2px solid #000}
    .shop{font-size:${+T.header.titleSize || 17}px;font-weight:800;letter-spacing:.02em}
    .sub{font-size:11px;color:#222;margin-top:2px}
    .title{text-align:center;font-size:11px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;margin:7px 0}
    .meta{font-size:11px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:2px 10px;padding-bottom:6px;border-bottom:1px dashed #999}
    table{width:100%;border-collapse:collapse;font-size:${+T.data.fontSize || 11}px;margin-top:6px;border:1.5px solid #000}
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
    .fbr{margin-top:10px;border:1px solid #000;border-radius:6px;padding:8px}
    .fbr .top{display:flex;gap:8px;align-items:center}
    .fbr .badge{flex:0 0 auto;text-align:center;border:1.5px solid #000;border-radius:5px;padding:4px 7px}
    .fbr .badge .f{font-size:15px;font-weight:900;letter-spacing:.04em}
    .fbr .badge .d{font-size:6.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}
    .fbr .info{min-width:0;font-size:9.5px;line-height:1.4}
    .fbr .info .no{font-size:11px;font-weight:800;word-break:break-all}
    .fbr .qr{text-align:center;margin-top:7px}
    .fbr .qr img{width:24mm;height:24mm;max-width:100%;image-rendering:pixelated}
    .fbr .ver{text-align:center;font-size:8.5px;line-height:1.35;margin-top:5px}
    .foot{white-space:pre-line;font-size:${+T.footer.fontSize || 11}px;font-weight:600;line-height:1.45;margin-top:10px;border-top:1px dashed #999;padding-top:7px}
    @media print{body{width:auto}}
    @media (max-width:230px){body{padding:8px 4px}.shop{font-size:15px}table{font-size:9.5px}th,td{padding:2px 2px}thead th{font-size:8px}td.n{white-space:normal}}
  </style></head><body>
  <div class="head">
    ${T.logo ? `<div class="logo"><img src="${T.logo}" alt="" /></div>` : ""}
    ${T.header.title ? `<div class="shop">${esc(T.header.title_text || shop.receipt_title || r.branch || "Grohub Solutions")}</div>` : ""}
    ${T.header.address && shop.receipt_address ? `<div class="sub">${esc(shop.receipt_address)}</div>` : ""}
    ${T.header.phone && shop.receipt_phone ? `<div class="sub">${esc(shop.receipt_phone)}</div>` : ""}
    ${T.header.taxIds && (shop.ntn || shop.strn) ? `<div class="sub">${[shop.ntn ? "NTN " + esc(shop.ntn) : "", shop.strn ? "STRN " + esc(shop.strn) : ""].filter(Boolean).join(" · ")}</div>` : ""}
  </div>
  <div class="title">${isReturn ? "Return / Refund" : back ? "Exchange Invoice" : taxRate ? "Sales Tax Invoice" : esc(T.general.invoiceTitle || "Invoice")}</div>
  <div class="meta">
    <span>Invoice <b>${esc(r.invoice_no)}</b></span>
    ${T.general.dateTime ? `<span>${esc(dateTime(r.sold_at))}</span>` : ""}
    ${T.general.cashier && r.cashier_name ? `<span>Cashier: ${esc(r.cashier_name)}</span>` : ""}
    ${T.general.salesperson && r.salesperson_name ? `<span>Salesperson: ${esc(r.salesperson_name)}</span>` : ""}
    ${T.general.customer && r.customer_name ? `<span>Customer: ${esc(r.customer_name)}</span>` : ""}
  </div>
  <table>
    <thead><tr>${T.data.serial ? "<th>#</th>" : ""}<th>Item</th><th>Qty</th>${T.data.rate ? "<th>Rate</th>" : ""}<th>Amount</th></tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="tot tnum">
    <div class="row"><span>Items</span><span>${back ? `${qty(r.items)} sold, ${qty(Math.abs(back.items))} returned` : qty(Math.abs(r.items))}</span></div>
    <div class="row"><span>Sub-total</span><span>${rs(r.gross)}</span></div>
    ${itemOff > 0 ? `<div class="row"><span>Item discount</span><span>- ${rs(itemOff)}</span></div>` : ""}
    ${+r.discount ? `<div class="row"><span>Bill adjustment</span><span>- ${rs(r.discount)}</span></div>` : ""}
    ${back ? `<div class="row"><span>Returned (bill ${esc(back.ref_invoice)})</span><span>- ${rs(-back.net)}</span></div>` : ""}
    <div class="row grand"><span>${isReturn ? "Refund" : total < 0 ? "Given back" : "Total"}</span><span>${rs(isReturn ? r.net : net)}</span></div>
    ${taxRate && (isReturn || total > 0) ? `<div class="row"><span>Value excl. sales tax</span><span>${money2(exTax)}</span></div>
    <div class="row"><span>Sales tax ${taxRate}% (included)</span><span>${money2(net - exTax)}</span></div>` : ""}
  </div>
  <div class="pay tnum">
    ${paid("paid_cash") ? `<div class="row"><span>Cash</span><span>${rs(paid("paid_cash"))}</span></div>` : ""}
    ${paid("paid_card") ? `<div class="row"><span>Card</span><span>${rs(paid("paid_card"))}</span></div>` : ""}
    ${paid("paid_jazzcash") ? `<div class="row"><span>JazzCash</span><span>${rs(paid("paid_jazzcash"))}</span></div>` : ""}
    ${paid("paid_credit") ? `<div class="row"><span>Credit</span><span>${rs(paid("paid_credit"))}</span></div>` : ""}
    ${T.customer.balance && (paid("paid_credit") || r.kind === "return") && r.customer_id && r.customer_balance != null ? `<div class="row"><span>Account balance now</span><span>${rs(r.customer_balance)}</span></div>` : ""}
    ${+r.cash_received ? `<div class="row"><span>Received</span><span>${rs(r.cash_received)}</span></div><div class="row"><span>Change</span><span>${rs(r.cash_received - r.net)}</span></div>` : ""}
  </div>
  ${r.comment ? `<div style="margin-top:6px;font-size:11px;font-weight:600;white-space:pre-line">Note: ${esc(r.comment)}</div>` : ""}
  ${fbr}
  <div class="foot">${esc(T.footer.text || shop.receipt_footer || "Exchange or refund within 7 days with this bill. Thank you!")}</div>
  ${T.footer.poweredBy ? `<div style="text-align:center;font-size:10px;font-weight:700;margin-top:8px">Grohub Solutions POS</div>` : ""}
  </body></html>`;
  return html;
}
