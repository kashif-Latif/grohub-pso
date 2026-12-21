import { supabase } from "./supabase";
import { putCatalog, getCatalog } from "./db";
import { queueSale, syncSales as runSync, isNetworkError } from "./offline";

/**
 * One wrapper per POS backend call. Every write goes through a SECURITY DEFINER
 * RPC (the tables are read-only to users), so this file is the whole data API.
 * Each call returns { data } or throws an Error with the message the DB raised.
 */
async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(cleanMessage(error.message));
  return data;
}
async function read(builder) {
  const { data, error } = await builder;
  if (error) throw new Error(cleanMessage(error.message));
  return data ?? [];
}
function cleanMessage(m) {
  const s = String(m || "Something went wrong");
  if (/fetch|network|Failed to fetch/i.test(s)) return "Can't reach the server. Check the internet and try again.";
  return s.replace(/^.*?:\s*/, (p) => (p.length < 40 ? "" : p)); // drop "ERROR:" style prefixes
}

/* ---- shops / overview ---- */
// Cached so the till opens on an offline reload (RPC fails with no internet).
const SHOPS_KEY = "grohub-pos-shops";
export async function myShops() {
  try {
    const data = await rpc("pos_my_shops");
    try { localStorage.setItem(SHOPS_KEY, JSON.stringify(data)); } catch { /* private mode */ }
    return data;
  } catch (e) {
    if (isNetworkError(e)) {
      try { const r = localStorage.getItem(SHOPS_KEY); if (r) return JSON.parse(r); } catch { /* ignore */ }
    }
    throw e;
  }
}
export const overview = () => rpc("pos_overview");
export const day = (branch, date = null) => rpc("pos_day", { p_branch: branch, p_date: date });
export const report = (branch, from, to) => rpc("pos_report", { p_branch: branch, p_from: from, p_to: to });

/* ---- catalog / products / stock ---- */
// Online: fetch and cache to IndexedDB. Offline: serve the last cached copy so
// the till can still scan, search and price every item.
export async function catalog(branch) {
  try {
    const data = await rpc("pos_catalog", { p_branch: branch });
    putCatalog(branch, data).catch(() => {});
    return data;
  } catch (e) {
    if (isNetworkError(e)) {
      const cached = await getCatalog(branch);
      if (cached?.products) return cached.products;
    }
    throw e;
  }
}

/** Last cached catalog for a branch — instant, and works with no internet. */
export const cachedCatalog = async (branch) => (await getCatalog(branch))?.products || [];

/** Always fetch the fresh catalog from the server and update the cache.
 *  Throws if the server can't be reached (caller keeps the cached copy). */
export async function catalogFresh(branch) {
  const data = await rpc("pos_catalog", { p_branch: branch });
  putCatalog(branch, data).catch(() => {});
  return data;
}
export const saveProduct = (p) => rpc("pos_save_product", { p });
export const adjustStock = (branch, product, newQty, reason) =>
  rpc("pos_adjust_stock", { p_branch: branch, p_product: product, p_new_qty: newQty, p_reason: reason });
export const stockEverywhere = (product) => rpc("pos_stock_everywhere", { p_product: product });

/* ---- selling ---- */
// Never block the cashier. If the server can't be reached, the sale is held in
// the local outbox and the locally-built receipt is returned so the bill still
// prints. syncSales() sends it later; pos_complete_sale is idempotent on
// client_id, so a held sale is posted exactly once.
export async function completeSale(payload, offlineReceipt) {
  if (typeof navigator !== "undefined" && navigator.onLine === false && offlineReceipt) {
    await queueSale(payload, offlineReceipt);
    return offlineReceipt;
  }
  try {
    return await rpc("pos_complete_sale", { p: payload });
  } catch (e) {
    if (offlineReceipt && isNetworkError(e)) {
      await queueSale(payload, offlineReceipt);
      return offlineReceipt;
    }
    throw e;
  }
}

/** Replay every sale held offline. Safe to call any time; dedupes on client_id.
 *  After posting, flag the sale as offline so the portal can show it. */
export const syncSales = () =>
  runSync(async (payload) => {
    const r = await rpc("pos_complete_sale", { p: payload });
    try { await supabase.rpc("pos_set_offline", { p_client_id: payload.client_id }); } catch { /* flag is cosmetic */ }
    return r;
  });
export const receipt = (saleId) => rpc("pos_receipt", { p_sale: saleId });
export const findBill = (branch, invoice) => rpc("pos_find_bill", { p_branch: branch, p_invoice: invoice });

export const salesOfDay = (branch, date) =>
  read(
    supabase
      .from("pos_sales")
      .select("id,invoice_no,kind,sale_date,sold_at,customer_name,items,gross,discount,net,paid_cash,paid_card,paid_jazzcash,paid_credit,cashier_name,was_offline")
      .eq("branch_id", branch)
      .eq("sale_date", date)
      .order("id", { ascending: false }),
  );

/* ---- stock in / out ---- */
export const postGrn = (payload) => rpc("pos_post_grn", { p: payload });
export const sendTransfer = (payload) => rpc("pos_send_transfer", { p: payload });
export const receiveTransfer = (transfer, lines = null, note = null) =>
  rpc("pos_receive_transfer", { p_transfer: transfer, p_lines: lines, p_note: note });
export const transfersFor = (branch) => rpc("pos_transfers_for", { p_branch: branch });

export const ledger = (branch, limit = 200) =>
  read(
    supabase
      .from("pos_stock_moves")
      .select("id,product_id,qty,kind,ref,note,created_at")
      .eq("branch_id", branch)
      .order("id", { ascending: false })
      .limit(limit),
  );

/* ---- money ---- */
export const addExpense = (branch, category, amount, description = null) =>
  rpc("pos_add_expense", { p_branch: branch, p_category: category, p_amount: amount, p_description: description });
export const voidExpense = (id) => rpc("pos_void_expense", { p_id: id });
export const expensesOfDay = (branch, date) =>
  read(
    supabase
      .from("pos_expenses_all")
      .select("*")
      .eq("branch_id", branch)
      .eq("expense_date", date)
      .order("id", { ascending: false }),
  );

/* ---- day closing ---- */
export const closeDay = (branch, counted, note = null) =>
  rpc("pos_close_day", { p_branch: branch, p_counted: counted, p_note: note });
export const reopenDay = (branch, date) => rpc("pos_reopen_day", { p_branch: branch, p_date: date });

/** Full product rows for the Products editor. Pages past PostgREST's 1000-row
 *  cap so the whole catalog (19k+) loads, not just the first 1000. */
export async function productsOf(catalog) {
  const page = 1000;
  let from = 0;
  let all = [];
  for (;;) {
    const rows = await read(
      supabase
        .from("pos_products")
        .select("id,catalog,barcode,name,department,size,color,cost_price,retail_price,commission,active")
        .eq("catalog", catalog)
        .order("name")
        .range(from, from + page - 1),
    );
    all = all.concat(rows);
    if (rows.length < page) break;
    from += page;
  }
  return all;
}
