/*
 * Offline sales engine. The cashier must never be blocked: if the sale can't
 * reach the server, we build the receipt locally, print it, and hold the sale
 * in the outbox (IndexedDB). When the internet/power comes back, syncSales()
 * replays each held sale through the same pos_complete_sale RPC. That RPC is
 * idempotent on client_id, so a replay can never create a duplicate bill —
 * which is what makes "store now, send later" safe.
 */

import { lineDiscount } from "./format";
import { putSale, allSales, patchSale, deleteSale } from "./db";

/* ---- a tiny pub/sub so the top bar can show the pending count live ---- */
const listeners = new Set();
export function onPendingChange(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
function emit(n) {
  listeners.forEach((cb) => {
    try { cb(n); } catch { /* ignore */ }
  });
}

export async function pendingCount() {
  try {
    const all = await allSales();
    const n = all.filter((r) => r.status === "pending" || r.status === "error").length;
    emit(n);
    return n;
  } catch {
    return 0;
  }
}

/* ---- is this failure a "can't reach the server" problem, not a real reject? ---- */
export function isNetworkError(e) {
  if (typeof navigator !== "undefined" && navigator.onLine === false) return true;
  const s = String(e?.message || e || "");
  return /reach the server|Failed to fetch|NetworkError|network|timeout|ECONN|offline/i.test(s);
}

/* ---- local provisional invoice number: <branch>-<n>, neutral for customers ---- */
function nextOfflineNo(branch) {
  const key = `grohub-pos-offno-${branch}`;
  let n = 1;
  try {
    n = (parseInt(localStorage.getItem(key) || "0", 10) || 0) + 1;
    localStorage.setItem(key, String(n));
  } catch { /* private mode */ }
  // Neutral, customer-facing number (no "offline" wording on the printed bill).
  return `${branch}-${String(n).padStart(5, "0")}`;
}

/*
 * Build the receipt object the print layout expects, entirely from the cart.
 * `cart` lines are { id, b, n, p, qty }. Mirrors what pos_complete_sale returns.
 */
export function buildOfflineReceipt({ payload, cart, shop, gross, disc, total }) {
  const pay = payload.pay || {};
  const items = cart.reduce((t, l) => t + l.qty, 0);
  return {
    offline: true,
    invoice_no: nextOfflineNo(payload.branch_id),
    kind: payload.kind,
    branch: shop?.name,
    shop: {
      receipt_title: shop?.receipt_title || shop?.name,
      receipt_address: shop?.receipt_address,
      receipt_phone: shop?.receipt_phone,
      receipt_footer: shop?.receipt_footer,
      ntn: shop?.ntn,
      strn: shop?.strn,
    },
    tax_rate: shop?.tax_rate,
    sold_at: new Date().toISOString(),
    customer_name: payload.customer_name || null,
    comment: payload.comment || null,
    items: payload.kind === "return" ? -items : items,
    gross,
    discount: disc || 0,
    net: payload.kind === "return" ? -(gross) : total,
    paid_cash: Number(pay.cash || 0),
    paid_card: Number(pay.card || 0),
    paid_jazzcash: Number(pay.jazzcash || 0),
    paid_credit: Number(pay.credit || 0),
    cash_received: payload.cash_received || 0,
    lines: cart.map((l) => ({ id: l.id, name: l.n, barcode: l.b, qty: l.qty, price: l.p, discount: lineDiscount(l), net: l.p * l.qty - lineDiscount(l) })),
  };
}

/* ---- queue a sale that couldn't be sent ---- */
export async function queueSale(payload, localReceipt) {
  await putSale({
    client_id: payload.client_id,
    payload,
    local_receipt: localReceipt,
    status: "pending",
    created_at: Date.now(),
    tries: 0,
    last_error: null,
    invoice_no: null, // the real server number, filled on sync
  });
  pendingCount();
}

/*
 * Flush the outbox. `send` is the real RPC call (payload) -> server receipt.
 * Returns a summary the UI can toast. Stops early on a network error so we
 * don't spin while still offline.
 */
export async function syncSales(send) {
  let synced = 0, failed = 0;
  let all;
  try { all = await allSales(); } catch { return { synced, failed, remaining: 0 }; }
  const queue = all.filter((r) => r.status === "pending" || r.status === "error");

  for (const rec of queue) {
    try {
      const serverReceipt = await send(rec.payload);
      // Success: keep a short-lived "synced" record with the real invoice number
      // for same-day reprints, then it can be pruned.
      await patchSale(rec.client_id, {
        status: "synced",
        synced_at: Date.now(),
        invoice_no: serverReceipt?.invoice_no || null,
        server_receipt: serverReceipt || null,
        last_error: null,
      });
      synced++;
    } catch (e) {
      if (isNetworkError(e) || e?.kicked) break; // still offline, or this device was signed out — keep the bills and try later
      // A real rejection (e.g. return failed validation). Flag for attention;
      // never silently drop it.
      await patchSale(rec.client_id, { status: "error", tries: (rec.tries || 0) + 1, last_error: String(e?.message || e) });
      failed++;
    }
  }
  // prune synced records older than 24h (kept briefly for reprints)
  try {
    const fresh = await allSales();
    for (const r of fresh) {
      if (r.status === "synced" && Date.now() - (r.synced_at || 0) > 24 * 3600 * 1000) await deleteSale(r.client_id);
    }
  } catch { /* ignore */ }

  const remaining = await pendingCount();
  return { synced, failed, remaining };
}

/* list of sales still unsynced or errored, for a "needs attention" view */
export async function unsyncedSales() {
  try {
    const all = await allSales();
    return all.filter((r) => r.status === "pending" || r.status === "error");
  } catch {
    return [];
  }
}
