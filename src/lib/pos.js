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
  if (error) {
    // This login was signed in on another device: tell the app, which signs this device out.
    if (String(error.message).includes("SIGNED_OUT_ELSEWHERE")) {
      try { window.dispatchEvent(new Event("grohub-kicked")); } catch { /* not in a browser */ }
      const e = new Error("This login is now used on another device. Sign in again to use it here.");
      e.kicked = true;
      throw e;
    }
    throw new Error(cleanMessage(error.message));
  }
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
export const dashboard = (branch) => rpc("pos_dashboard", { p_branch: branch });
export const day = (branch, date = null) => rpc("pos_day", { p_branch: branch, p_date: date });
export const report = (branch, from, to, fromTime, toTime) =>
  rpc("pos_report", { p_branch: branch, p_from: from, p_to: to, ...(fromTime || toTime ? { p_from_time: fromTime || null, p_to_time: toTime || null } : {}) });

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

/** Catalog for item pickers: the saved copy straight away (refreshed in the
 *  background), so screens open instantly instead of waiting for 19k rows. */
export async function catalogFast(branch) {
  const cached = (await getCatalog(branch))?.products;
  if (cached?.length) {
    catalogFresh(branch).catch(() => {});
    return cached;
  }
  return catalog(branch);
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
/** FBR (PCT) code suggested from an item's description. */
export const suggestPct = (catalog, name, department, barcode) =>
  rpc("pos_pct_suggest", { p_catalog: catalog, p_name: name, p_dept: department || null, p_barcode: barcode || null });
export const adjustStock = (branch, product, newQty, reason) =>
  rpc("pos_adjust_stock", { p_branch: branch, p_product: product, p_new_qty: newQty, p_reason: reason });
export const stockEverywhere = (product) => rpc("pos_stock_everywhere", { p_product: product });

/* ---- selling ---- */
// Never block the cashier. If the server can't be reached, the sale is held in
// the local outbox and the locally-built receipt is returned so the bill still
// prints. syncSales() sends it later; pos_complete_sale is idempotent on
// client_id, so a held sale is posted exactly once.
export async function completeSale(payload, offlineReceipt) {
  // A bill with returned items needs the server to check the old bill, so it is never held offline.
  if (payload.kind === "exchange") return rpc("pos_exchange", { p: payload });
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

/* ---- FBR ---- */
// FBR refuses connections from the database's Mumbai region, so the server
// function must run in Singapore.
const FBR_REGION = "ap-southeast-1";

/** Report a saved bill to FBR and return it with its FBR number and status.
 *  Never throws: the sale is already saved, and Head Office can resend it from
 *  Shop sales. The server decides whether a bill may be sent, so calling twice
 *  can't report it twice. */
export async function sendToFbr(r) {
  // An exchange is two FBR invoices: the sale and the return.
  if (r?.exchange) {
    const { exchange, ...sale } = r;
    return { ...(await sendToFbr(sale)), exchange: await sendToFbr(exchange) };
  }
  if (!r?.id || !r.fbr_mode || r.fbr_mode === "off" || r.fbr_invoice_no) return r;
  try {
    const { data, error } = await supabase.functions.invoke("pos-fbr", { body: { sale_id: r.id }, region: FBR_REGION });
    if (error) throw error;
    if (data.mode === "test") return { ...r, fbr_test: data };
    if (data.status === "sent") return { ...r, fbr_status: "sent", fbr_invoice_no: data.fbr_invoice_no, fbr_qr: data.fbr_invoice_no };
    return { ...r, fbr_status: data.status, fbr_error: data.detail };
  } catch {
    return { ...r, fbr_status: "unknown", fbr_error: "Could not reach the FBR service" };
  }
}
export const fbrOverview = () => rpc("pos_fbr_overview");
/** How many bills FBR has not accepted, for the menu badge. */
export const fbrAlerts = () => rpc("pos_fbr_alerts");
/** Which FBR tokens are saved on the server (yes/no only, never the token). */
export async function fbrTokens() {
  const { data, error } = await supabase.functions.invoke("pos-fbr", { body: { check: true }, region: FBR_REGION });
  if (error) throw error;
  return data;
}
export async function saveFbr(s) {
  await rpc("pos_bill_details_save", {
    p_branch: s.branch_id, p_address: s.receipt_address || null, p_phone: s.receipt_phone || null,
    p_ntn: s.ntn || null, p_strn: s.strn || null, p_footer: s.receipt_footer || null,
  });
  return rpc("pos_fbr_save", {
    p_branch: s.branch_id, p_mode: s.mode, p_pos_id: s.pos_id || null, p_test_pos_id: s.test_pos_id || null,
    p_tax_rate: Number(s.tax_rate), p_pct_code: s.pct_code || null,
  });
}
/** Settle a bill FBR never answered for: pass its FBR number, or null to allow resending. */
export const resolveFbr = (saleId, number) => rpc("pos_fbr_resolve", { p_sale: saleId, p_number: number });

/** Replay every sale held offline. Safe to call any time; dedupes on client_id.
 *  After posting, flag the sale as offline so the portal can show it. */
export const syncSales = () =>
  runSync(async (payload) => {
    const r = await sendToFbr(await rpc("pos_complete_sale", { p: payload }));
    try { await supabase.rpc("pos_set_offline", { p_client_id: payload.client_id }); } catch { /* flag is cosmetic */ }
    return r;
  });
export const receipt = (saleId) => rpc("pos_receipt", { p_sale: saleId });
export const findBill = (branch, invoice) => rpc("pos_find_bill", { p_branch: branch, p_invoice: invoice });

export const salesOfDay = (branch, date) =>
  read(
    supabase
      .from("pos_sales")
      .select("id,invoice_no,kind,sale_date,sold_at,customer_name,items,gross,discount,net,paid_cash,paid_card,paid_jazzcash,paid_credit,cashier_name,was_offline,fbr_status,fbr_invoice_no")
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
export const addExpense = (branch, category, amount, description = null, { kind = "expense", employee = null, person = null } = {}) =>
  rpc("pos_add_expense", { p_branch: branch, p_category: category, p_amount: amount, p_description: description, p_kind: kind, p_employee: employee, p_person: person });
export const dayCashOut = (branch, date) => rpc("pos_day_cash_out", { p_branch: branch, p_date: date });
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
export const cashMoves = (branch, date = null) => rpc("pos_cash_moves_of", { p_branch: branch, p_date: date });
export const cashMoveAdd = (p) => rpc("pos_cash_move_add", { p });
export const cashMoveVoid = (id) => rpc("pos_cash_move_void", { p_id: id });
export const closeDay = (branch, counted, note = null, notes = null) =>
  rpc("pos_close_day", { p_branch: branch, p_counted: counted, p_note: note, p_notes: notes });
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
        .select("id,catalog,barcode,name,department,size,color,cost_price,retail_price,commission,active,pct_code,pct_label,pct_source")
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

/* ---- stock count (physical audit) ---- */
export const countCurrent = (branch) => rpc("pos_count_current", { p_branch: branch });
export const countOpen = (branch, note = null) => rpc("pos_count_open", { p_branch: branch, p_note: note });
export const countScan = (count, product, qty = 1, set = false) =>
  rpc("pos_count_scan", { p_count: count, p_product: product, p_qty: qty, p_set: set });
export const countSubmit = (count) => rpc("pos_count_submit", { p_count: count });
export const countReview = (count) => rpc("pos_count_review", { p_count: count });
export const countApprove = (count) => rpc("pos_count_approve", { p_count: count });
export const countCancel = (count) => rpc("pos_count_cancel", { p_count: count });
export const countHistory = (branch) => rpc("pos_count_history", { p_branch: branch });

/* ---- salespeople ---- */
export const salespeople = (branch, all = false) => rpc("pos_salespeople_list", { p_branch: branch, p_all: all });
export const saveSalesperson = (p) => rpc("pos_salesperson_save", { p });
export const salespersonReport = (branch, from, to, fromTime, toTime) =>
  rpc("pos_salesperson_report", { p_branch: branch, p_from: from, p_to: to, ...(fromTime || toTime ? { p_from_time: fromTime || null, p_to_time: toTime || null } : {}) });

/* ---- customers (udhaar accounts) ---- */
export const customers = (branch, q = null, limit = 200) => rpc("pos_customers_list", { p_branch: branch, p_q: q, p_limit: limit });
export const saveCustomer = (p) => rpc("pos_customer_save", { p });
export const customerStatement = (id, branch) => rpc("pos_customer_statement", { p_customer: id, p_branch: branch });
export const customerPayment = (p) => rpc("pos_customer_payment", { p });
export const customerEntry = (p) => rpc("pos_customer_entry", { p });
export const customerAdjust = (id, branch, amount, note) =>
  rpc("pos_customer_adjust", { p_customer: id, p_branch: branch, p_amount: amount, p_note: note });

/* ---- suppliers ---- */
export const suppliers = (branch, q = null) => rpc("pos_suppliers_list", { p_branch: branch, p_q: q });
export const saveSupplier = (p) => rpc("pos_supplier_save", { p });
export const supplierStatement = (id, branch) => rpc("pos_supplier_statement", { p_supplier: id, p_branch: branch });
export const supplierPayment = (p) => rpc("pos_supplier_payment", { p });
export const supplierAdjust = (id, branch, amount, note) =>
  rpc("pos_supplier_adjust", { p_supplier: id, p_branch: branch, p_amount: amount, p_note: note });

/* ---- purchase orders + returns to supplier ---- */
export const createPo = (p) => rpc("pos_po_create", { p });
export const poList = (branch, status = null) => rpc("pos_po_list", { p_branch: branch, p_status: status });
export const poGet = (id) => rpc("pos_po_get", { p_po: id });
export const poClose = (id) => rpc("pos_po_cancel", { p_po: id });
export const supplierReturn = (p) => rpc("pos_supplier_return", { p });
export const supplierReturns = (branch) => rpc("pos_supplier_returns_list", { p_branch: branch });

/* ---- paged lists (server does the searching, the page only holds what is shown) ---- */
export const stockPage = (branch, q, filter, offset, limit) =>
  rpc("pos_stock_page", { p_branch: branch, p_q: q || null, p_filter: filter || "all", p_offset: offset, p_limit: limit });
/** Products list. `q` is the old single search; { name, barcode, price } are the three search boxes (all must match). */
export const productsPage = (catalog, q, filter, offset, limit, { name, barcode, price } = {}) =>
  rpc("pos_products_page", {
    p_catalog: catalog, p_q: q || null, p_filter: filter || "all", p_offset: offset, p_limit: limit,
    p_name: name?.trim() || null, p_barcode: barcode?.trim() || null, p_price: price?.trim() || null,
  });
export const ledgerPage = (branch, { q, kind, from, to } = {}, offset = 0, limit = 100) =>
  rpc("pos_ledger_page", { p_branch: branch, p_q: q || null, p_kind: kind || null, p_from: from || null, p_to: to || null, p_offset: offset, p_limit: limit });
export const salesPage = (branch, { from, to, fromTime, toTime, q, kind, pay } = {}, offset = 0, limit = 100) =>
  rpc("pos_sales_page", { p_branch: branch, p_from: from, p_to: to, p_q: q || null, p_kind: kind || null, p_pay: pay || null, p_offset: offset, p_limit: limit,
    ...(fromTime || toTime ? { p_from_time: fromTime || null, p_to_time: toTime || null } : {}) });
/* ---- bill edit (Head Office) ---- */
export const editSale = (p) => rpc("pos_sale_edit", { p });
export const saleEdits = (id) => rpc("pos_sale_edits_of", { p_sale: id });
/* ---- reports ---- */
export const reportData = (branch, code, from, to, opts = {}) =>
  rpc("pos_report_data", { p_branch: branch, p_code: code, p_from: from, p_to: to, p_opts: opts });
/* ---- shop logins (Head Office) ---- */
export const shopLogins = () => rpc("pos_shop_logins");
export const shopLoginCreate = (branch, name, password, type = "cashier") => rpc("pos_shop_login_create", { p_branch: branch, p_name: name, p_password: password, p_type: type });
export const shopLoginPassword = (user, password) => rpc("pos_shop_login_password", { p_user: user, p_password: password });
export const shopLoginActive = (user, active) => rpc("pos_shop_login_active", { p_user: user, p_active: active });
/** What this login may do ({ sell, stock, reports, manage, super }); cached so an offline reload keeps the menu. */
export async function myAccess(userId) {
  const key = `grohub-pos-access:${userId}`;
  try {
    const a = await rpc("pos_my_access");
    try { localStorage.setItem(key, JSON.stringify(a)); } catch { /* private mode */ }
    return a;
  } catch (e) {
    try { const r = localStorage.getItem(key); if (r) return JSON.parse(r); } catch { /* ignore */ }
    if (isNetworkError(e)) return { sell: true };
    throw e;
  }
}
export const shopLoginType = (user, type) => rpc("pos_shop_login_type", { p_user: user, p_type: type });
export const grnsRecent = (branch) => rpc("pos_grns_recent", { p_branch: branch, p_limit: 30 });

/* ---- security: groups, rights, users, departments ---- */
export const rightsCatalog = () => rpc("pos_rights_catalog");
export const groupsList = () => rpc("pos_groups_list");
export const groupSave = (p) => rpc("pos_group_save", { p });
export const groupDelete = (id) => rpc("pos_group_delete", { p_id: id });
export const groupRightsSave = (id, rights) => rpc("pos_group_rights_save", { p_id: id, p_rights: rights });
export const groupDepartmentsSave = (id, depts) => rpc("pos_group_departments_save", { p_id: id, p_departments: depts });
export const departments = () => rpc("pos_departments");
export const storeBlocks = (branch) => rpc("pos_store_blocks", { p_branch: branch });
export const storeBlocksSave = (branch, depts) => rpc("pos_store_blocks_save", { p_branch: branch, p_departments: depts });
export const securityUsers = () => rpc("pos_security_users");
export const securityUserSave = (p) => rpc("pos_security_user_save", { p });
export const securityUserPassword = (user, password) => rpc("pos_security_user_password", { p_user: user, p_password: password });
export const securityUserActive = (user, active) => rpc("pos_security_user_active", { p_user: user, p_active: active });
export const changePassword = (current, next) => rpc("pos_change_password", { p_current: current, p_new: next });

/* ---- feedback and notifications ---- */
export const feedbackAdd = (kind, message, branch, page) => rpc("pos_feedback_add", { p_kind: kind, p_message: message, p_branch: branch, p_page: page });
export const feedbackList = () => rpc("pos_feedback_list");
export const feedbackReply = (id, status, reply) => rpc("pos_feedback_reply", { p_id: id, p_status: status, p_reply: reply });
export const notifications = (branch) => rpc("pos_notifications", { p_branch: branch });

/* ---- configuration ---- */
const CONFIG_KEY = "grohub-pos-config:";
/** System settings; cached so the till still follows them with no internet. */
export async function configGet(key) {
  try {
    const v = await rpc("pos_config_get", { p_key: key });
    try { localStorage.setItem(CONFIG_KEY + key, JSON.stringify(v)); } catch { /* private mode */ }
    return v;
  } catch (e) {
    try { const r = localStorage.getItem(CONFIG_KEY + key); if (r) return JSON.parse(r); } catch { /* ignore */ }
    if (isNetworkError(e)) return {};
    throw e;
  }
}
export const configSave = (key, value) => rpc("pos_config_save", { p_key: key, p_value: value });
export const mastersList = (kind) => rpc("pos_masters_list", { p_kind: kind });
export const masterSave = (p) => rpc("pos_master_save", { p });
export const masterDelete = (id) => rpc("pos_master_delete", { p_id: id });
export const storesList = () => rpc("pos_stores_list");
export const storeSave = (p) => rpc("pos_store_save", { p });
export const registersList = (branch = null) => rpc("pos_registers_list", { p_branch: branch });
export const registerSave = (p) => rpc("pos_register_save", { p });
export const employeesList = (branch = null) => rpc("pos_employees_list", { p_branch: branch });
export const employeeSave = (p) => rpc("pos_employee_save", { p });

/* ---- utilities ---- */
export const templates = (branch) => rpc("pos_templates", { p_branch: branch });
export const receiptTemplateSave = (branch, template, all = false) => rpc("pos_receipt_template_save", { p_branch: branch, p_template: template, p_all: all });
export const labelTemplateSave = (branch, template) => rpc("pos_label_template_save", { p_branch: branch, p_template: template });
export const itemsBulkUpdate = (catalog, rows) => rpc("pos_items_bulk_update", { p_catalog: catalog, p_rows: rows });
export const customersImport = (catalog, rows) => rpc("pos_customers_import", { p_catalog: catalog, p_rows: rows });
export const healthCheck = (branch) => rpc("pos_health_check", { p_branch: branch });
export const healthRows = (branch, key) => rpc("pos_health_rows", { p_branch: branch, p_key: key });
export const unusedItems = (catalog, days) => rpc("pos_unused_items", { p_catalog: catalog, p_days: days });
export const itemsDeactivate = (ids) => rpc("pos_items_deactivate", { p_ids: ids });

/* ---- items: prices and attributes ---- */
export const priceList = (catalog, q, dept, offset = 0, limit = 100) =>
  rpc("pos_price_list", { p_catalog: catalog, p_q: q || null, p_dept: dept || null, p_offset: offset, p_limit: limit });
export const priceChange = (kind, rows) => rpc("pos_price_change", { p_kind: kind, p_rows: rows });
export const priceHistory = (product) => rpc("pos_price_history", { p_product: product });
export const attributesSave = (rows) => rpc("pos_attributes_save", { p_rows: rows });

/* ---- one device per login ---- */
export const claimSession = (device) => rpc("pos_claim_session", { p_device: device, p_user_agent: navigator.userAgent });
export const sessionCheck = () => rpc("pos_session_check");
export const sessionRevoke = (user) => rpc("pos_session_revoke", { p_user: user });
export const loginHistory = (user) => rpc("pos_login_history", { p_user: user });

/* ---- Head Office dispatch sheet -> GRNs (admins only) ---- */
export const dispatchSetup = (branch) => rpc("pos_dispatch_setup", { p_branch: branch });
export const dispatchLookup = (branch, codes) => rpc("pos_dispatch_lookup", { p_branch: branch, p_codes: codes });
export const postDispatch = (payload) => rpc("pos_post_dispatch", { p: payload });
export const dispatchGet = (id) => rpc("pos_dispatch_get", { p_id: id });
export const dispatchList = (branch, limit = 50) => rpc("pos_dispatch_list", { p_branch: branch, p_limit: limit });

/* ---- barcode series (2 characters + 5-digit number) and Carrefour labels ---- */
export const barcodeSeries = (catalog) => rpc("pos_barcode_series", { p_catalog: catalog });
export const nextBarcode = (catalog, prefix) => rpc("pos_next_barcode", { p_catalog: catalog, p_prefix: prefix || null });
export const carrefourFind = (q) => rpc("pos_carrefour_find", { p_q: q });
