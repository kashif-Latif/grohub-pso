/**
 * A sales record as a PNG picture, to send on WhatsApp or to a group: the shop, the dates (and times),
 * every payment type on its own (cash, card, JazzCash, credit), discount, returns, and the bills.
 * Drawn straight onto a canvas so it looks the same on every phone.
 */
const money = (v) => `Rs ${Math.round(Number(v) || 0).toLocaleString("en-PK")}`;

export async function salesPng({ shop, period, totals: t, rows, file }) {
  const S = 2; // sharp on phones
  const W = 900, pad = 36, rowH = 30, maxRows = 400;
  const list = rows.slice(0, maxRows);
  const cards = [
    ["Net sales", money(t.net), "#e8590c"], ["Bills", `${Number(t.bills || 0)}`, "#1f1a17"],
    ["Cash", money(t.cash), "#2b8a3e"], ["Card", money(t.card), "#1864ab"],
    ["JazzCash", money(t.jazzcash), "#c2255c"], ["Credit", money(t.credit), "#5f3dc4"],
    ["Discount", money(t.discount), "#868e96"], ["Returns", `${Number(t.returns || 0)}`, "#c92a2a"],
  ];
  const headerH = 150, cardsH = 2 * 96 + 16, tableTop = headerH + cardsH + 40;
  const H = tableTop + 40 + list.length * rowH + (rows.length > maxRows ? 30 : 0) + 70;
  const c = document.createElement("canvas");
  c.width = W * S; c.height = H * S;
  const g = c.getContext("2d");
  g.scale(S, S);
  g.fillStyle = "#faf7f3"; g.fillRect(0, 0, W, H);
  const font = (w, px) => { g.font = `${w} ${px}px "Plus Jakarta Sans", "Segoe UI", Arial, sans-serif`; };

  // header band
  const grad = g.createLinearGradient(0, 0, W, 0); grad.addColorStop(0, "#f76707"); grad.addColorStop(1, "#d9480f");
  g.fillStyle = grad; g.fillRect(0, 0, W, 120);
  g.fillStyle = "#fff"; font(800, 30); g.fillText(shop, pad, 56);
  font(600, 17); g.fillText(`Sales record · ${period}`, pad, 88);
  g.textAlign = "right"; font(500, 13); g.fillText(`Made ${new Date().toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}`, W - pad, 88); g.textAlign = "left";

  // payment cards, each on its own
  const cw = (W - 2 * pad - 3 * 16) / 4;
  cards.forEach(([label, value, color], i) => {
    const x = pad + (i % 4) * (cw + 16), y = headerH + Math.floor(i / 4) * 112;
    g.fillStyle = "#fff"; roundRect(g, x, y, cw, 96, 16); g.fill();
    g.strokeStyle = "#ece6df"; g.lineWidth = 1; roundRect(g, x + 0.5, y + 0.5, cw - 1, 95, 16); g.stroke();
    g.fillStyle = color; roundRect(g, x + 14, y + 16, 6, 64, 3); g.fill();
    g.fillStyle = "#7a7069"; font(700, 13); g.fillText(label.toUpperCase(), x + 32, y + 38);
    g.fillStyle = "#1f1a17"; font(800, 24); g.fillText(fit(g, value, cw - 44), x + 32, y + 72);
  });

  // bills
  const cols = [["Time", pad, "left"], ["Bill", pad + 150, "left"], ["Type", pad + 280, "left"], ["Paid by", pad + 380, "left"], ["Items", pad + 610, "right"], ["Net", W - pad, "right"]];
  g.fillStyle = "#1f1a17"; font(800, 18); g.fillText(`Bills (${rows.length})`, pad, tableTop);
  let y = tableTop + 30;
  g.fillStyle = "#f1ece6"; g.fillRect(pad - 8, y - 20, W - 2 * pad + 16, 28);
  font(700, 12); g.fillStyle = "#7a7069";
  cols.forEach(([h, x, a]) => { g.textAlign = a; g.fillText(h.toUpperCase(), x, y); });
  y += rowH;
  font(500, 14);
  for (const r of list) {
    const paid = [+r.paid_cash && "Cash", +r.paid_card && "Card", +r.paid_jazzcash && "JazzCash", +r.paid_credit && "Credit"].filter(Boolean).join(" + ") || "—";
    const when = new Date(r.sold_at);
    const cells = [
      period.includes("–") || period.includes(" to ") ? when.toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : when.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }),
      r.invoice_no, r.kind === "return" ? "Return" : r.kind === "exchange" ? "Exchange" : "Sale", paid, String(r.items ?? ""), money(r.net),
    ];
    g.fillStyle = r.kind === "return" ? "#c92a2a" : "#1f1a17";
    cells.forEach((v, k) => { g.textAlign = cols[k][2]; g.fillText(fit(g, String(v), k === 3 ? 220 : 140), cols[k][1], y); });
    g.strokeStyle = "#efe9e3"; g.beginPath(); g.moveTo(pad - 8, y + 10); g.lineTo(W - pad + 8, y + 10); g.stroke();
    y += rowH;
  }
  g.textAlign = "left";
  if (rows.length > maxRows) { g.fillStyle = "#7a7069"; font(600, 13); g.fillText(`… and ${rows.length - maxRows} more bills (see the Excel file)`, pad, y); y += 30; }
  g.fillStyle = "#1f1a17"; font(800, 18); g.textAlign = "right"; g.fillText(`Net total ${money(t.net)}`, W - pad, y + 20);
  g.textAlign = "left"; g.fillStyle = "#a39990"; font(500, 11); g.fillText("Grohub POS", pad, H - 18);

  const blob = await new Promise((res) => c.toBlob(res, "image/png"));
  const name = `${file}.png`;
  // On a phone, open the share sheet (WhatsApp etc.); on a computer, download the picture.
  const shareFile = typeof File !== "undefined" ? new File([blob], name, { type: "image/png" }) : null;
  if (shareFile && navigator.canShare?.({ files: [shareFile] }) && /Android|iPhone|iPad/i.test(navigator.userAgent)) {
    try { await navigator.share({ files: [shareFile], title: `${shop} sales` }); return; } catch (e) { if (e?.name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

function fit(g, text, max) {
  if (g.measureText(text).width <= max) return text;
  let t = text;
  while (t.length > 1 && g.measureText(t + "…").width > max) t = t.slice(0, -1);
  return t + "…";
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
