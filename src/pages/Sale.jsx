import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../lib/appContext";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead } from "../components/ui";
import LiveBill from "../components/LiveBill";
import FbrNote from "../components/FbrNote";
import ReceiptPreview from "../components/ReceiptPreview";
import { Spinner } from "../components/Loader";
import { rs, qty, num, longDate, lineDiscount } from "../lib/format";
import { billLines, billNet } from "../lib/receipt";
import { searchProducts, filterProducts } from "../lib/search";
import { buildOfflineReceipt } from "../lib/offline";

const PAY_METHODS = [
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
  { key: "jazzcash", label: "JazzCash" },
  { key: "credit", label: "Credit" },
  { key: "split", label: "Split" },
];

const DISCOUNT_REASONS = ["Round off", "Regular customer", "Small fault", "Sale offer"];
// Nimbus "Sale Configuration": per-browser switches to hide parts of the sale screen.
const UI_KEY = "grohub-pos-sale-ui";
const UI_DEFAULT = { hideComment: false, hideAdjust: false, hideCode: false, deptFirst: false, hideTiles: false };
const SHORTCUTS = [
  ["Qty box, then Enter", "Type the quantity first, press Enter, then scan the item"],
  ["+ (after a scan)", "Change the quantity of the item just scanned"],
  ["F1", "All products list"],
  ["F2", "Back to the quantity box"],
  ["F7", "Payment screen (Enter saves)"],
  ["F8", "Save on cash straight away"],
  ["Alt + H", "Hold this bill"],
  ["Alt + S", "Salesperson"],
  ["Alt + C", "Customer"],
  ["Alt + M", "Comment"],
  ["Alt + A", "Bill adjustment (Rs or %)"],
  ["Alt + P", "Print the last bill again"],
  ["Esc", "Close the open window"],
];
const TILE_PAGE = 16;
const RETURN_REASONS = ["Size change", "Faulty", "Colour change", "Other"];

export default function Sale() {
  const { shop, has, config } = useApp();
  // System configuration (Sale tab) and this login's sale rights.
  const sc = config?.sale || {};
  const canDisc = has("sale.discount");
  const canCredit = has("sale.credit");
  const canReturn = has("sale.return");
  const spOn = sc.salesperson_enabled !== false;
  const toast = useToast();
  // Cache-first catalog: open instantly from the saved copy, refresh in background.
  const [products, setProducts] = useState([]);
  const [catState, setCatState] = useState("loading"); // loading | ready | empty
  const loadCatalog = useCallback(async () => {
    const cached = await pos.cachedCatalog(shop.branch_id);
    if (cached.length) { setProducts(cached); setCatState("ready"); }
    else { setProducts([]); setCatState("loading"); }
    try {
      const fresh = await pos.catalogFresh(shop.branch_id);
      setProducts(fresh);
      setCatState("ready");
    } catch {
      setCatState(cached.length ? "ready" : "empty");
    }
  }, [shop.branch_id]);
  useEffect(() => { loadCatalog(); }, [loadCatalog]);
  useEffect(() => {
    const onSynced = (e) => {
      const d = e.detail || {};
      if (Number(d.branchId) === Number(shop.branch_id) && Array.isArray(d.items)) { setProducts(d.items); setCatState("ready"); }
      else loadCatalog();
    };
    window.addEventListener("grohub-synced", onSynced);
    return () => window.removeEventListener("grohub-synced", onSynced);
  }, [loadCatalog, shop.branch_id]);

  const byBarcode = useMemo(() => {
    const m = new Map();
    products.forEach((p) => m.set(String(p.b), p));
    return m;
  }, [products]);

  const [cart, setCart] = useState([]); // {id,b,n,p,qty} — qty below zero is a return
  const [term, setTerm] = useState(""); // one bar: scan OR search
  const [refInvoice, setRefInvoice] = useState("");
  const [oldBill, setOldBill] = useState(false); // the returned item was sold in Nimbus
  const [returnReason, setReturnReason] = useState("");
  const [found, setFound] = useState(null); // null | "loading" | "missing" | the original bill
  const clientId = useRef(null); // kept until the bill is saved, so pressing again can never save it twice
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [custObj, setCustObj] = useState(null); // a picked credit account
  const [custHits, setCustHits] = useState([]);
  const [custAll, setCustAll] = useState(null); // every account of the shop, loaded the first time the list opens
  const [custOpen, setCustOpen] = useState(false);
  const [refundCredit, setRefundCredit] = useState(true);
  // Salesperson: remembered per shop on this till, list kept for offline use.
  const spKey = `pos.sp.${shop.branch_id}`;
  const [people, setPeople] = useState(() => { try { return JSON.parse(localStorage.getItem(spKey) || "[]"); } catch { return []; } });
  const [spId, setSpId] = useState(() => { try { return localStorage.getItem(`${spKey}.sel`) || ""; } catch { return ""; } });
  const [discount, setDiscount] = useState("");
  const [reason, setReason] = useState("");
  const [methodSel, setMethod] = useState("cash");
  const [split, setSplit] = useState({ cash: "", card: "", jazzcash: "", credit: "" });
  const [received, setReceived] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [fbrBusy, setFbrBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const scanRef = useRef(null);
  const [last, setLast] = useState(null); // article just added, highlighted on the bill
  const focusScan = () => scanRef.current?.focus();
  // Quantity box before the scan box (Nimbus): type 3, Enter, scan -> 3 pieces. "+" after a scan edits that line.
  const [qtyIn, setQtyIn] = useState("1");
  const qtyRef = useRef(null);
  const qtyVal = useRef(1);
  const [qtyForLast, setQtyForLast] = useState(false);
  const [comment, setComment] = useState("");
  const commentRef = useRef(null);
  const custRef = useRef(null);
  // Held bills (Nimbus Hold): kept on this till until resumed.
  const holdKey = `grohub-pos-held-${shop.branch_id}`;
  const [held, setHeld] = useState(() => { try { return JSON.parse(localStorage.getItem(holdKey) || "[]"); } catch { return []; } });
  const [heldOpen, setHeldOpen] = useState(false);
  useEffect(() => { try { setHeld(JSON.parse(localStorage.getItem(holdKey) || "[]")); } catch { setHeld([]); } }, [holdKey]);
  const saveHeld = (list) => { setHeld(list); try { localStorage.setItem(holdKey, JSON.stringify(list)); } catch { /* storage off */ } };
  // Search Sales: find a saved bill to print again or to return items from it.
  const [findOpen, setFindOpen] = useState(false);
  const [findQ, setFindQ] = useState("");
  const [findRows, setFindRows] = useState(null);
  const [payOpen, setPayOpen] = useState(false);
  const [keysOpen, setKeysOpen] = useState(false);
  const [uiOpen, setUiOpen] = useState(false);
  const [ui, setUi] = useState(() => { try { return { ...UI_DEFAULT, ...JSON.parse(localStorage.getItem(UI_KEY) || "{}") }; } catch { return UI_DEFAULT; } });
  const setUiKey = (k, v) => setUi((u) => { const n = { ...u, [k]: v }; try { localStorage.setItem(UI_KEY, JSON.stringify(n)); } catch { /* storage off */ } return n; });
  const [lastBill, setLastBill] = useState(null);
  // Item tiles under the scan box: Departments / Items, like the Nimbus Master / Items tabs.
  const [tileTab, setTileTab] = useState(() => (ui.deptFirst ? "depts" : "items"));
  const [tileDept, setTileDept] = useState("");
  const [tilePage, setTilePage] = useState(0);

  // F1 product grid — three filters (keyword · barcode · price), tap to add
  const [gridOpen, setGridOpen] = useState(false);
  const [gridKw, setGridKw] = useState("");
  const [gridBc, setGridBc] = useState("");
  const [gridPrice, setGridPrice] = useState("");

  useEffect(() => { resetCart(); }, [shop.branch_id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let live = true;
    try { setPeople(JSON.parse(localStorage.getItem(spKey) || "[]")); setSpId(localStorage.getItem(`${spKey}.sel`) || ""); } catch { /* storage off */ }
    pos.salespeople(shop.branch_id).then((list) => {
      if (!live) return;
      const l = list || [];
      setPeople(l);
      try { localStorage.setItem(spKey, JSON.stringify(l)); } catch { /* storage off */ }
      setSpId((cur) => (cur && !l.some((x) => String(x.id) === String(cur)) ? "" : cur));
    }).catch(() => {});
    return () => { live = false; };
  }, [spKey, shop.branch_id]);
  function chooseSp(v) {
    setSpId(v);
    try { localStorage.setItem(`${spKey}.sel`, v); } catch { /* storage off */ }
  }

  // Customer search while typing (online only); a pick links the bill to that account.
  useEffect(() => {
    const t = customer.trim();
    if (custObj || t.length < 2 || !navigator.onLine) return setCustHits([]);
    let live = true;
    const h = setTimeout(() => {
      pos.customers(shop.branch_id, t, 6).then((r) => live && setCustHits(r || [])).catch(() => live && setCustHits([]));
    }, 300);
    return () => { live = false; clearTimeout(h); };
  }, [customer, custObj, shop.branch_id]);
  function pickCustomer(c) {
    setCustObj(c);
    setCustomer(c.name);
    setPhone(c.phone || "");
    setCustHits([]);
    setCustOpen(false);
  }
  function openCustomers() {
    setCustOpen(true);
    if (custAll === null && navigator.onLine) {
      setCustAll([]);
      pos.customers(shop.branch_id, null, 2000).then((r) => setCustAll(r || [])).catch(() => setCustAll(null));
    }
  }
  useEffect(() => { setCustAll(null); }, [shop.branch_id]);
  // The dropdown: accounts matching what is typed (name or phone), people who owe money first.
  const custList = useMemo(() => {
    if (!custOpen || custObj) return [];
    const t = customer.trim().toLowerCase();
    const all = custAll || [];
    const mine = t ? all.filter((c) => (c.name || "").toLowerCase().includes(t) || (c.phone || "").includes(t)) : all;
    const seen = new Set(mine.map((c) => c.id));
    return [...mine, ...custHits.filter((c) => !seen.has(c.id))]
      .sort((a, b) => num(b.balance) - num(a.balance) || (a.name || "").localeCompare(b.name || "")).slice(0, 60);
  }, [custOpen, custObj, customer, custAll, custHits]);

  // Whenever a dialog closes, the cursor goes back to the scan box so the next scan is never lost.
  useEffect(() => {
    if (gridOpen || receipt || preview || payOpen || heldOpen || findOpen || keysOpen || uiOpen) return;
    const t = setTimeout(() => scanRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [gridOpen, receipt, preview, payOpen, heldOpen, findOpen, keysOpen, uiOpen]);

  // Every time the product list opens it starts blank.
  useEffect(() => { if (gridOpen) return; setGridKw(""); setGridBc(""); setGridPrice(""); }, [gridOpen]);

  // Keyboard like Nimbus: F1 products, F2 qty, F7 payment, F8 cash save, Alt+H/S/C/M/A/P, Esc closes.
  const keyRef = useRef({});
  keyRef.current = { submit, holdBill, lastBill };
  useEffect(() => {
    const focus = (el) => { if (el) { el.focus(); el.select?.(); } };
    const onKey = (e) => {
      if (e.key === "F1") { e.preventDefault(); setGridOpen((v) => !v); }
      else if (e.key === "F2") { e.preventDefault(); setQtyForLast(false); focus(qtyRef.current); }
      else if (e.key === "F7") { e.preventDefault(); setPayOpen(true); }
      else if (e.key === "F8") { e.preventDefault(); keyRef.current.submit({ method: "cash" }); }
      else if (e.key === "Escape") { setGridOpen(false); setPayOpen(false); setKeysOpen(false); }
      else if (e.altKey && !e.ctrlKey) {
        const k = e.code;
        if (k === "KeyH") { e.preventDefault(); keyRef.current.holdBill(); }
        else if (k === "KeyS") { e.preventDefault(); document.getElementById("sp")?.focus(); }
        else if (k === "KeyC") { e.preventDefault(); focus(custRef.current); }
        else if (k === "KeyM") { e.preventDefault(); focus(commentRef.current); }
        else if (k === "KeyA") { e.preventDefault(); focus(document.getElementById("bill-adjust")); }
        else if (k === "KeyP") { e.preventDefault(); if (keyRef.current.lastBill) setPreview(keyRef.current.lastBill); }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const returns = cart.filter((l) => l.qty < 0);
  const hasReturn = returns.length > 0;
  const hasSale = cart.some((l) => l.qty > 0);

  // Find the original bill while its number is typed: the refund is what was really paid on it.
  useEffect(() => {
    const no = refInvoice.trim();
    if (!hasReturn || !no) return setFound(null);
    setFound("loading");
    let live = true;
    const t = setTimeout(() => {
      pos.findBill(shop.branch_id, no)
        .then((b) => live && setFound(b?.kind === "sale" ? b : "missing"))
        .catch(() => live && setFound(null));
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [refInvoice, hasReturn, shop.branch_id]);
  const original = found && typeof found === "object" ? found : null;
  // A pure return of a bill that was sold on credit can go back onto that customer's account.
  const canRefundCredit = hasReturn && !hasSale && !!original?.customer_id && +original.paid_credit > 0;
  const toAccount = canRefundCredit && refundCredit;
  const onOriginal = (l) => (original?.lines || []).filter((x) => x.product_id === l.id);

  function amountOf(l) {
    if (l.qty >= 0) return l.p * l.qty - lineDiscount(l);
    if (!original) return l.p * l.qty;
    const lines = onOriginal(l);
    const n = lines.reduce((t, x) => t + +x.qty, 0);
    if (!n) return l.p * l.qty;
    const paid = lines.reduce((t, x) => t + +x.net, 0) / n;
    const before = +original.net + +original.discount;
    return -Math.round(paid * -l.qty * (before > 0 ? +original.net / before : 1));
  }
  const gross = cart.reduce((t, l) => t + (l.qty > 0 ? l.p * l.qty : 0), 0);
  const refund = -returns.reduce((t, l) => t + amountOf(l), 0);
  const itemOff = cart.reduce((t, l) => t + lineDiscount(l), 0);
  // Bill adjustment in rupees, or a percent when it ends with % (e.g. 10%).
  const adjRaw = String(discount).trim();
  const adjNum = num(adjRaw.replace(/[%,\s]/g, ""));
  const adjPct = adjRaw.endsWith("%");
  const disc = Math.min(Math.max(0, adjPct ? Math.round(((gross - itemOff) * adjNum) / 100) : adjNum), gross - itemOff); // adjustment on the whole bill
  // Never below cost: the catalog gives each item's lowest price (m) to logins without "Sell below cost price".
  const lowLines = cart.filter((l) => l.qty > 0 && l.m > 0 && l.p * l.qty - lineDiscount(l) < l.m * l.qty - 0.005);
  const costFloor = cart.reduce((t, l) => t + (l.qty > 0 && l.m > 0 ? l.m * l.qty : 0), 0);
  const billLow = !lowLines.length && disc > 0 && costFloor > 0 && gross - itemOff - disc < costFloor - 0.5;
  const belowCost = lowLines.length > 0 || billLow;
  const total = gross - itemOff - disc - refund; // below zero: money goes back to the customer

  function addProduct(p) {
    if (!p) return;
    const q = qtyVal.current || 1;
    setLast({ id: p.id });
    // Scanned again, now or later: the quantity goes up on the line it already has.
    setCart((c) => {
      const i = c.findIndex((l) => l.id === p.id);
      if (i >= 0) { const nc = [...c]; nc[i] = { ...nc[i], qty: nc[i].qty + q }; return nc; }
      return [...c, { id: p.id, b: p.b, n: p.n, p: num(p.p), m: num(p.m), qty: q }];
    });
    if (q !== 1) { qtyVal.current = 1; setQtyIn("1"); }
  }
  function onQtyChange(v) {
    const t = v.replace(/[^0-9-]/g, "").slice(0, 5);
    setQtyIn(t);
    const n = parseInt(t, 10);
    if (!qtyForLast) qtyVal.current = Number.isFinite(n) && n !== 0 ? n : 1;
  }
  function onQtyEnter(e) {
    e.preventDefault();
    const n = parseInt(qtyIn, 10);
    if (qtyForLast && last && Number.isFinite(n) && n !== 0) {
      setLineQty(last.id, n);
      setQtyForLast(false); qtyVal.current = 1; setQtyIn("1");
    }
    focusScan();
  }
  function editLastQty() {
    if (!last) return;
    const l = cart.find((x) => x.id === last.id);
    setQtyForLast(true);
    setQtyIn(String(l?.qty ?? 1));
    setTimeout(() => { qtyRef.current?.focus(); qtyRef.current?.select(); }, 0);
  }

  function onEnter(e) {
    e.preventDefault();
    const code = term.trim();
    if (!code) return;
    const exact = byBarcode.get(code);
    if (exact) { addProduct(exact); setTerm(""); }
    else if (results.length === 1) { addProduct(results[0]); setTerm(""); }
    else if (results.length === 0) { toast({ type: "error", text: `No item matching "${code}"` }); }
    scanRef.current?.focus();
  }
  function scanCode(code) {
    const p = byBarcode.get(code);
    if (p) addProduct(p);
    else toast({ type: "error", text: `No item matching "${code}"` });
  }
  function pick(p) {
    addProduct(p);
    setTerm("");
    scanRef.current?.focus();
  }
  const setLineQty = (id, q) => setCart((c) => c.map((l) => (l.id === id ? { ...l, qty: q } : l)));
  // Sale price for this bill only (e.g. 2,948 sold at 2,500): kept as a per-piece discount on the line.
  // A price that is empty, not lower than the article's price, or not a number puts the line back at full price.
  const setLinePrice = (id, v) => setCart((c) => c.map((l) => {
    if (l.id !== id) return l;
    const t = String(v).replace(/[,\s]|rs/gi, "");
    const price = Number(t);
    return { ...l, d: t !== "" && Number.isFinite(price) && price >= 0 && price < l.p ? String(Math.round((l.p - price) * 100) / 100) : "" };
  }));
  const setLineDiscount = (id, d) => setCart((c) => c.map((l) => (l.id === id ? { ...l, d: num(d.replace(/[%,\s]/g, "")) > 0 ? d : "" } : l)));
  function round() {
    const extra = total > 0 ? total % 10 : 0;
    if (!extra) return;
    setDiscount(String(disc + extra));
    if (!reason.trim()) setReason("Round off");
  }
  const remove = (id) => setCart((c) => c.filter((l) => l.id !== id));

  const results = useMemo(() => (term.trim() ? searchProducts(products, term, { limit: 24 }) : []), [term, products]);

  // F1 grid rows — combined keyword + barcode + price filter (AND)
  const gridActive = !!(gridKw.trim() || gridBc.trim() || gridPrice.trim());
  const gridRows = useMemo(
    () => filterProducts(products, { kw: gridKw, barcode: gridBc, price: gridPrice, limit: 200 }),
    [gridKw, gridBc, gridPrice, products]
  );
  function gridPick(p) {
    addProduct(p);
    toast({ type: "ok", text: `Added ${p.n}` });
  }

  async function submit(opts = {}) {
    const method = opts.method || methodSel; // F8 saves on cash whatever is selected
    const fail = (text) => toast({ type: "error", text });
    if (!hasSale && !hasReturn) return fail("Scan at least one item");
    if (hasReturn) {
      if (!navigator.onLine) return fail("Returns need internet, because the old bill must be checked");
      if (!refInvoice.trim()) return fail("Enter the original bill number");
      if (found === "loading") return fail("Checking the original bill, try again in a second");
      if (!original && !oldBill) return fail("This bill is not in the POS. If it is an old Nimbus bill, tick the box.");
      const wrong = original && returns.find((l) => onOriginal(l).length === 0);
      if (wrong) return fail(`${wrong.n} is not on bill ${original.invoice_no}`);
      if (!returnReason.trim()) return fail("Choose the reason for the return");
    }
    if (lowLines.length) return fail(`Below cost price: ${lowLines.map((l) => l.n).join(", ")}. Give less discount, or ask the manager.`);
    if (billLow) return fail("This bill is below the cost price of its items. Give less discount, or ask the manager.");
    if (disc + itemOff > 0 && !reason.trim()) return fail("Write the reason for the discount");
    const credit = total > 0 && (method === "credit" || (method === "split" && num(split.credit) > 0));
    if (credit && !customer.trim()) return fail("Credit needs the customer — pick one or type the name and phone");
    if (credit && !custObj && !phone.trim()) return fail("New credit customer: enter the phone number too");
    if (hasReturn && !canReturn) return fail("Your group can't do returns or exchanges");
    if (disc + itemOff > 0 && !canDisc) return fail("Your group can't give discounts");
    if (credit && !canCredit) return fail("Your group can't sell on credit");
    if (hasReturn && sc.receipt_required_on_return === "mandatory" && !original) return fail("Returns need a bill that is in the POS. Enter its number.");
    if (spOn && sc.salesperson_mandatory && people.length && !spId) return fail("Choose the salesperson");
    if (sc.save_confirmation && !window.confirm(total < 0 ? `Give back ${rs(-total)} and save?` : `Save this bill for ${rs(total)}?`)) return;

    let pay = {};
    if (total > 0) pay = method === "split" ? { cash: num(split.cash), card: num(split.card), jazzcash: num(split.jazzcash), credit: num(split.credit) } : { [method]: total };

    clientId.current ||= (crypto.randomUUID && crypto.randomUUID()) || String(Date.now());
    const payload = {
      branch_id: shop.branch_id,
      kind: hasReturn ? "exchange" : "sale",
      discount: disc,
      discount_reason: reason.trim() || undefined,
      customer_name: customer.trim() || undefined,
      customer_phone: phone.trim() || undefined,
      customer_id: custObj?.id || undefined,
      comment: comment.trim() || undefined,
      salesperson_id: spId ? Number(spId) : undefined,
      ...(toAccount && { refund_credit: true }),
      client_id: clientId.current,
      cash_received: method === "cash" && received ? num(received) : undefined,
      pay,
      lines: cart.filter((l) => l.qty !== 0).map((l) => ({ product_id: l.id, qty: l.qty, discount: lineDiscount(l) })),
      ...(hasReturn && { ref_invoice: refInvoice.trim(), old_bill: !original, return_reason: returnReason.trim(), due: total }),
    };

    const offlineReceipt = hasReturn ? null : buildOfflineReceipt({ payload, cart: cart.filter((l) => l.qty > 0), shop, gross, disc, total });

    setBusy(true);
    try {
      const r = await pos.completeSale(payload, offlineReceipt);
      setReceipt(r);
      setLastBill(r);
      setPayOpen(false);
      if (r.id && r.fbr_mode && r.fbr_mode !== "off") {
        // The sale is already saved; only printing waits for the FBR number.
        setFbrBusy(true);
        pos.sendToFbr(r).then((done) => {
          setReceipt((cur) => (cur?.id === done.id ? done : cur));
          setFbrBusy(false);
        });
      }
      toast({ type: "ok", text: `${r.exchange ? "Exchange" : r.kind === "return" ? "Return" : "Sale"} saved · ${r.invoice_no}` });
      resetCart();
      if (sc.clear_salesperson) chooseSp("");
      loadCatalog();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  function resetCart() {
    setCart([]);
    setLast(null);
    setDiscount("");
    setReason("");
    setCustomer("");
    setPhone("");
    setCustObj(null);
    setCustHits([]);
    setCustOpen(false);
    setRefundCredit(true);
    setReceived("");
    setSplit({ cash: "", card: "", jazzcash: "", credit: "" });
    setRefInvoice("");
    setOldBill(false);
    setReturnReason("");
    setComment("");
    setQtyForLast(false); qtyVal.current = 1; setQtyIn("1");
    clientId.current = null;
    setMethod("cash");
    setTimeout(() => scanRef.current?.focus(), 50);
  }

  /* ---- Hold / resume (kept on this till) ---- */
  function snapshot() {
    return { id: Date.now(), at: new Date().toISOString(), cart, customer, phone, custObj, spId, discount, reason, comment, method: methodSel, refInvoice, returnReason, total };
  }
  function holdBill() {
    if (!cart.length) return toast({ type: "error", text: "Nothing to hold — scan an item first" });
    saveHeld([snapshot(), ...held].slice(0, 30));
    resetCart();
    toast({ type: "ok", text: "Bill held. Open Held bills to bring it back." });
  }
  function resumeHeld(h) {
    const rest = held.filter((x) => x.id !== h.id);
    saveHeld(cart.length ? [snapshot(), ...rest].slice(0, 30) : rest);
    setCart(h.cart || []); setLast(null);
    setCustomer(h.customer || ""); setPhone(h.phone || ""); setCustObj(h.custObj || null);
    if (h.spId) chooseSp(h.spId);
    setDiscount(h.discount || ""); setReason(h.reason || ""); setComment(h.comment || "");
    setMethod(h.method || "cash"); setRefInvoice(h.refInvoice || ""); setReturnReason(h.returnReason || "");
    clientId.current = null;
    setHeldOpen(false);
    if (cart.length) toast({ type: "ok", text: "The bill you had open is now held" });
  }

  /* ---- Search Sales ---- */
  async function findSales(q = findQ) {
    setFindRows("loading");
    try {
      const d = new Date().toLocaleDateString("en-CA");
      const from = new Date(Date.now() - 6 * 864e5).toLocaleDateString("en-CA");
      const r = await pos.salesPage(shop.branch_id, { from: q.trim() ? "2000-01-01" : from, to: d, q: q.trim() || null }, 0, 60);
      setFindRows(r?.rows || []);
    } catch (e) { setFindRows([]); toast({ type: "error", text: e.message }); }
  }
  async function printBill(row) {
    try { setPreview(await pos.receipt(row.id)); } catch (e) { toast({ type: "error", text: e.message }); }
  }
  async function returnFromBill(row) {
    try {
      const b = await pos.findBill(shop.branch_id, row.invoice_no);
      if (!b || b.kind !== "sale") return toast({ type: "error", text: "Only sale bills can be returned" });
      const lines = (b.lines || []).filter((l) => +l.qty > 0);
      setCart((c) => {
        const nc = c.filter((l) => l.qty > 0);
        lines.forEach((l) => {
          const p = products.find((x) => x.id === l.product_id);
          nc.push({ id: l.product_id, b: l.barcode || p?.b, n: l.name || p?.n, p: num(l.price ?? p?.p), m: 0, qty: -Math.abs(+l.qty) });
        });
        return nc;
      });
      setRefInvoice(b.invoice_no);
      setFindOpen(false);
      toast({ type: "ok", text: `Bill ${b.invoice_no} items added as returns — remove any that are not coming back` });
    } catch (e) { toast({ type: "error", text: e.message }); }
  }
  function toggleFullscreen() {
    try {
      if (document.fullscreenElement) document.exitFullscreen();
      else document.documentElement.requestFullscreen();
    } catch { /* not allowed here */ }
  }

  const depts = useMemo(() => {
    const m = new Map();
    products.forEach((p) => { const d = p.d || "No department"; m.set(d, (m.get(d) || 0) + 1); });
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [products]);
  const tileAll = useMemo(() => (tileDept ? products.filter((p) => (p.d || "No department") === tileDept) : products), [products, tileDept]);
  const tilePages = Math.max(1, Math.ceil(tileAll.length / TILE_PAGE));
  const tiles = tileAll.slice(tilePage * TILE_PAGE, tilePage * TILE_PAGE + TILE_PAGE);

  const payBlock = total < 0 ? (
    <div className="space-y-2">
      {canRefundCredit && (
        <label className="flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" className="h-5 w-5" checked={refundCredit} onChange={(e) => setRefundCredit(e.target.checked)} />
          This bill was on credit — take the refund off {original.customer_name || "the customer"}'s account
        </label>
      )}
      <p className="text-base font-semibold text-ink">{toAccount ? `${rs(-total)} comes off the account (any part above the credit still owed on that bill is cash).` : `Give ${rs(-total)} cash back to the customer.`}</p>
    </div>
  ) : (
    <>
      <div className="flex flex-wrap gap-2">
        {PAY_METHODS.filter((m) => canCredit || m.key !== "credit").map((m) => (
          <button key={m.key} type="button" onClick={() => setMethod(m.key)} className={`h-12 rounded-control px-4 text-base font-bold focus-ring ${methodSel === m.key ? "bg-signal text-snow shadow-[0_6px_16px_-8px_rgba(217,72,15,.7)]" : "border border-line bg-white text-ink hover:bg-paper"}`}>{m.label}</button>
        ))}
      </div>
      {methodSel === "cash" && (
        <div>
          <label className="label">Cash received</label>
          <input className="field" inputMode="numeric" value={received} onChange={(e) => setReceived(e.target.value)} placeholder={rs(total)} />
          {num(received) > total && <p className="mt-1 text-sm font-semibold text-ok">Change {rs(num(received) - total)}</p>}
        </div>
      )}
      {methodSel === "split" && (
        <div className="grid grid-cols-2 gap-2">
          {["cash", "card", "jazzcash", ...(canCredit ? ["credit"] : [])].map((k) => (
            <div key={k}>
              <label className="label capitalize">{k}</label>
              <input className="field" inputMode="numeric" value={split[k]} onChange={(e) => setSplit((x) => ({ ...x, [k]: e.target.value }))} placeholder="0" />
            </div>
          ))}
          <p className="col-span-2 text-sm text-mist">Entered {rs(num(split.cash) + num(split.card) + num(split.jazzcash) + num(split.credit))} of {rs(total)}</p>
        </div>
      )}
    </>
  );
  const tool = "btn-quiet focus-ring h-10 px-3 text-sm";

  return (
    <>
      <PageHead title="Sale and return" subtitle={`${shop.name} · scan, search, or press F1 for all products. Minus below 0 is a return.`}>
        <button onClick={() => setHeldOpen(true)} className={`${tool} relative`} title="Held bills">
          <Icon name="ledger" className="h-4 w-4" /> Held bills
          {held.length > 0 && <span className="rounded-full bg-signal px-1.5 text-xs font-bold text-snow">{held.length}</span>}
        </button>
        <button onClick={holdBill} className={tool} title="Hold this bill (Alt+H)"><Icon name="plus" className="h-4 w-4" /> Hold</button>
        <button onClick={() => { setFindOpen(true); setFindQ(""); findSales(""); }} className={tool} title="Search saved sales"><Icon name="search" className="h-4 w-4" /> Search sales</button>
        <button onClick={() => setKeysOpen(true)} className={tool} title="Shortcut keys" aria-label="Shortcut keys"><Icon name="info" className="h-4 w-4" /></button>
        <button onClick={() => setUiOpen(true)} className={tool} title="Sale configuration" aria-label="Sale configuration"><Icon name="gear" className="h-4 w-4" /></button>
        <button onClick={toggleFullscreen} className={`${tool} hidden sm:inline-flex`} title="Full screen" aria-label="Full screen"><Icon name="expand" className="h-4 w-4" /></button>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(400px,460px)] lg:grid-rows-[auto_1fr]">
        {/* Left: one scan+search bar */}
        <div className="space-y-4">
          <Card>
            <form onSubmit={onEnter} className="flex gap-2">
              <label className={`relative w-[58px] shrink-0 sm:w-[74px] ${qtyForLast ? "ring-2 ring-signal rounded-control" : ""}`} title="Quantity (F2). Type it before scanning, or press + after a scan to change that item.">
                <span className="pointer-events-none absolute left-2.5 top-1.5 text-[10px] font-bold uppercase tracking-wide text-mist">{qtyForLast ? "Change" : "Qty"}</span>
                <input ref={qtyRef} aria-label="Quantity" className="field h-14 px-2.5 pt-4 text-center text-lg font-extrabold" inputMode="numeric" value={qtyIn}
                  onFocus={(e) => e.target.select()} onChange={(e) => onQtyChange(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") onQtyEnter(e); else if (e.key === "Escape") { setQtyForLast(false); qtyVal.current = 1; setQtyIn("1"); focusScan(); } }} />
              </label>
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist">
                  <Icon name="barcode" className="h-7 w-7" />
                </span>
                <input
                  ref={scanRef}
                  autoFocus
                  className="field h-14 pl-12 text-lg"
                  placeholder="Scan barcode or type a name"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
                  onKeyDown={(e) => { if ((e.key === "+" || e.code === "NumpadAdd") && !term.trim() && last) { e.preventDefault(); editLastQty(); } }}
                />
              </div>
              <button
                type="button"
                onClick={() => setGridOpen(true)}
                className="btn-quiet focus-ring h-14 shrink-0 px-3 text-base font-semibold sm:px-4"
                title="All products (F1)"
              >
                <Icon name="grid" className="h-5 w-5" />
                <span className="hidden sm:inline">Products</span>
                <kbd className="ml-1 hidden rounded bg-paper px-1.5 py-0.5 text-xs font-bold text-mist sm:inline">F1</kbd>
              </button>
              <button className="btn-primary focus-ring h-14 px-3 text-lg sm:px-6" type="submit">Add</button>
            </form>

            {catState === "empty" && (
              <p className="mt-3 rounded-control bg-signal-soft/70 px-3 py-2 text-sm font-semibold text-signal">
                Product list hasn't loaded yet — check the internet once; it then works offline too.
              </p>
            )}
            {catState === "loading" ? (
              <Spinner label="Loading products" />
            ) : term.trim() && results.length === 0 ? (
              <p className="py-6 text-center text-sm text-mist">No matching item. Press F1 to browse all products.</p>
            ) : !term.trim() && !ui.hideTiles && products.length > 0 ? (
              <div className="mt-3">
                <div className="mb-2 flex min-w-0 items-center gap-1 border-b border-line">
                  {[["depts", "Departments"], ["items", tileDept ? tileDept : "Items"]].map(([k, l]) => (
                    <button key={k} type="button" onClick={() => { setTileTab(k); if (k === "depts") setTileDept(""); setTilePage(0); }}
                      className={`-mb-px max-w-[60%] truncate border-b-2 px-3 py-2 text-sm font-bold focus-ring ${tileTab === k ? "border-signal text-signal" : "border-transparent text-mist hover:text-ink"}`}>{l}</button>
                  ))}
                  {tileTab === "items" && (
                    <span className="ml-auto flex items-center gap-1 text-xs text-mist">
                      <button type="button" disabled={tilePage === 0} onClick={() => setTilePage((p) => p - 1)} className="focus-ring rounded px-2 py-1 font-bold hover:bg-paper disabled:opacity-30" aria-label="Previous page">«</button>
                      <span className="tnum"><span className="hidden sm:inline">{qty(tileAll.length)} items · </span>{tilePage + 1}/{tilePages}</span>
                      <button type="button" disabled={tilePage >= tilePages - 1} onClick={() => setTilePage((p) => p + 1)} className="focus-ring rounded px-2 py-1 font-bold hover:bg-paper disabled:opacity-30" aria-label="Next page">»</button>
                    </span>
                  )}
                </div>
                {tileTab === "depts" ? (
                  <div className="stagger grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {depts.map(([d, n]) => (
                      <button key={d} type="button" onClick={() => { setTileDept(d); setTileTab("items"); setTilePage(0); }}
                        className="mirror lift press rounded-control border border-line bg-white px-3 py-2.5 text-left focus-ring hover:border-signal/50">
                        <span className="block truncate text-sm font-bold text-ink">{d}</span>
                        <span className="text-xs text-mist">{qty(n)} items</span>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div key={`${tileDept}-${tilePage}`} className="stagger grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
                    {tiles.map((p) => (
                      <button key={p.id} type="button" onClick={() => pick(p)}
                        className="mirror lift press flex min-h-[72px] flex-col justify-between rounded-control border border-line bg-white px-2.5 py-2 text-left focus-ring hover:border-signal/50">
                        <span className="line-clamp-2 text-xs font-bold leading-tight text-ink">{p.n}</span>
                        <span className="mt-1 flex items-end justify-between gap-1">
                          {!ui.hideCode && <span className="truncate text-[11px] text-danger/80">{p.b}</span>}
                          <span className="ml-auto shrink-0 text-xs font-extrabold text-signal">{rs(p.p)}</span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                {results.map((p) => (
                  <button
                    key={p.id}
                    onClick={() => pick(p)}
                    className="press flex items-center justify-between gap-2 rounded-control border border-line bg-white px-3 py-2.5 text-left hover:border-signal/50 focus-ring"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-base font-semibold text-ink">{p.n}</span>
                      <span className="block truncate text-xs text-mist">{p.b}</span>
                    </span>
                    <span className="shrink-0 text-base font-bold text-signal">{rs(p.p)}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right: the bill, building up as items are scanned */}
        <div className="lg:sticky lg:top-20 lg:row-span-2 lg:self-start">
          <Card className="flex flex-col overflow-hidden !p-0 lg:h-[calc(100vh-184px)] lg:min-h-[440px]">
            <LiveBill shop={shop} cart={cart} last={last} amountOf={amountOf} gross={gross} disc={disc} refund={refund} total={total}
              adjust={discount} onAdjust={(v) => setDiscount(num(String(v).replace(/[%,\s]/g, "")) > 0 ? String(v).trim() : "")} onRound={round} onDiscount={setLineDiscount} onPrice={(id, v) => { setLinePrice(id, v); if (String(v).trim() && !reason.trim()) setReason("Price changed on bill"); }}
              onQty={setLineQty} onRemove={remove} onScan={scanCode} onDone={focusScan} onClear={resetCart} canDiscount={canDisc} canReturn={canReturn}
              lowIds={new Set(lowLines.map((l) => l.id))} hideAdjust={ui.hideAdjust} adjustPct={adjPct ? disc : null} />
            <div className="p-4 pt-3 [@media(max-height:760px)]:lg:pb-3 [@media(max-height:760px)]:lg:pt-1.5">
              {belowCost && (
                <p role="alert" className="mb-2 rounded-control bg-danger/10 px-3 py-2 text-sm font-bold text-danger">
                  {lowLines.length ? `Below cost price: ${lowLines.map((l) => l.n).join(", ")}.` : "This bill is below the cost price of its items."} The bill can't be saved or printed — give less discount, or ask the manager.
                </p>
              )}
              <button onClick={submit} disabled={busy || belowCost || (!hasSale && !hasReturn)} className={`focus-ring h-14 w-full text-xl font-extrabold disabled:opacity-50 [@media(max-height:760px)]:lg:h-12 ${total < 0 ? "btn bg-danger text-snow hover:brightness-110" : "btn-primary"}`}>
                {busy ? "Saving…" : total < 0 && toAccount ? `Refund ${rs(-total)} to account` : total < 0 ? `Give back ${rs(-total)}` : hasReturn && total === 0 ? "Save exchange" : `Charge ${rs(total)} · ${PAY_METHODS.find((m) => m.key === methodSel).label}`}
              </button>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <button type="button" onClick={() => setPayOpen(true)} disabled={!hasSale && !hasReturn} className="btn-quiet focus-ring h-10 text-sm disabled:opacity-40">Payment <kbd className="rounded bg-paper px-1 text-xs text-mist">F7</kbd></button>
                <button type="button" onClick={() => submit({ method: "cash" })} disabled={busy || belowCost || (!hasSale && !hasReturn)} className="btn-quiet focus-ring h-10 text-sm disabled:opacity-40">Cash save <kbd className="rounded bg-paper px-1 text-xs text-mist">F8</kbd></button>
              </div>
            </div>
          </Card>
        </div>

        {/* Left, below the scan bar: return details, discount and payment */}
        <div className="space-y-4 lg:self-start">
        {hasReturn && (
          <Card className="space-y-3 border-danger/30">
            <h3 className="text-md font-bold text-danger">Return</h3>
            <div>
              <label className="label" htmlFor="ref-bill">Original bill number</label>
              <input id="ref-bill" className="field" placeholder="As printed, e.g. 000123" value={refInvoice} onChange={(e) => { setRefInvoice(e.target.value); setOldBill(false); }} />
              {found === "loading" && <p className="mt-1 text-sm text-mist">Finding the bill…</p>}
              {original && <p className="mt-1 text-sm font-semibold text-ok">Bill found: {longDate(original.sale_date)}, {rs(original.net)}</p>}
              {found === "missing" && sc.receipt_required_on_return !== "mandatory" && (
                <label className="mt-2 flex items-center gap-2 text-sm font-semibold text-ink">
                  <input type="checkbox" className="h-5 w-5" checked={oldBill} onChange={(e) => setOldBill(e.target.checked)} />
                  Not in the POS. This is an old Nimbus bill.
                </label>
              )}
            </div>
            <div>
              <span className="label">Reason</span>
              <div className="flex flex-wrap gap-2">
                {RETURN_REASONS.map((t) => (
                  <button key={t} type="button" aria-pressed={returnReason === t} onClick={() => setReturnReason(t)} className={`h-11 rounded-control px-4 text-base font-semibold focus-ring ${returnReason === t ? "bg-danger text-snow" : "border border-line bg-white text-ink hover:bg-paper"}`}>{t}</button>
                ))}
              </div>
            </div>
          </Card>
        )}
        <Card className="space-y-3">
            {people.length > 0 && spOn && (
              <div>
                <label className="label" htmlFor="sp">Salesperson{sc.salesperson_mandatory ? " (required)" : ""}</label>
                <select id="sp" className="field" value={spId} onChange={(e) => { chooseSp(e.target.value); focusScan(); }}>
                  <option value="">— Not selected —</option>
                  {people.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
                </select>
              </div>
            )}
            <div className="relative">
              <label className="label">Customer</label>
              <div className="flex gap-2">
                <input ref={custRef} className="field" value={customer} placeholder={methodSel === "credit" ? "Pick or type name / phone (required for credit)" : "Optional — pick from the list or type name / phone"}
                  role="combobox" aria-expanded={custList.length > 0} aria-label="Customer"
                  onFocus={openCustomers} onBlur={() => setTimeout(() => setCustOpen(false), 200)}
                  onKeyDown={(e) => { if (e.key === "Escape") setCustOpen(false); if (e.key === "Enter" && custList.length === 1) { e.preventDefault(); pickCustomer(custList[0]); } }}
                  onChange={(e) => { setCustomer(e.target.value); setCustOpen(true); if (custObj) { setCustObj(null); setPhone(""); } }} />
                {!custObj && (
                  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => (custOpen ? setCustOpen(false) : openCustomers())}
                    className="btn-quiet focus-ring px-3" aria-label="Show all customers" title="All customers"><Icon name="chevron" className="h-4 w-4" /></button>
                )}
                {(custObj || customer) && (
                  <button type="button" onClick={() => { setCustomer(""); setCustObj(null); setPhone(""); focusScan(); }} className="btn-quiet focus-ring px-3" aria-label="Clear customer"><Icon name="trash" className="h-4 w-4" /></button>
                )}
              </div>
              {custOpen && !custObj && custAll !== null && (custAll.length > 0 || customer.trim().length >= 2) && (
                <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-control border border-line bg-white shadow-card">
                  {custList.length === 0 && <li className="px-3 py-2 text-sm text-mist">{custAll.length ? "No customer matches — a new one is saved with this bill" : "Loading customers…"}</li>}
                  {custList.map((c) => (
                    <li key={c.id}>
                      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => pickCustomer(c)} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left hover:bg-paper">
                        <span className="min-w-0"><span className="block truncate font-semibold text-ink">{c.name}</span><span className="text-xs text-mist">{c.phone || "no phone"}</span></span>
                        <span className={`shrink-0 text-sm font-bold tnum ${num(c.balance) > 0 ? "text-danger" : "text-mist"}`}>{rs(c.balance)}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {custObj ? (
                <p className="mt-1 text-sm text-mist">Account balance <b className={`tnum ${num(custObj.balance) > 0 ? "text-danger" : "text-ink"}`}>{rs(custObj.balance)}</b>
                  {custObj.credit_limit ? ` · limit ${rs(custObj.credit_limit)}` : ""}{custObj.phone ? ` · ${custObj.phone}` : ""}</p>
              ) : customer.trim() && (methodSel === "credit" || methodSel === "split") ? (
                <input className="field mt-2" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone — a new credit account is opened" />
              ) : null}
            </div>
            {disc + itemOff > 0 && (
              <div>
                <label className="label" htmlFor="disc-reason">Reason for discount</label>
                <div className="mb-2 flex flex-wrap gap-2">
                  {DISCOUNT_REASONS.map((t) => (
                    <button key={t} type="button" aria-pressed={reason === t} onClick={() => { setReason(t); focusScan(); }} className={`h-10 rounded-control px-3 text-sm font-semibold focus-ring ${reason === t ? "bg-signal text-snow" : "border border-line bg-white text-ink hover:bg-paper"}`}>{t}</button>
                  ))}
                </div>
                <input id="disc-reason" className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Required" />
              </div>
            )}

            {!ui.hideComment && (
              <div>
                <label className="label" htmlFor="bill-comment">Comment <span className="font-normal text-mist">(optional, printed on the bill)</span></label>
                <input id="bill-comment" ref={commentRef} className="field" maxLength={300} value={comment} onChange={(e) => setComment(e.target.value)} placeholder="e.g. alteration on Friday" />
              </div>
            )}
            {payBlock}
        </Card>
        </div>
      </div>

      {/* Payment (F7): all payment types in one window; Enter saves */}
      <Modal open={payOpen} onClose={() => setPayOpen(false)} title="Payment"
        footer={
          <div className="flex gap-2">
            <button type="button" onClick={() => setPayOpen(false)} className="btn-quiet focus-ring flex-1">Back</button>
            <button type="submit" form="pay-form" autoFocus disabled={busy || belowCost || (!hasSale && !hasReturn)} className="btn-primary focus-ring flex-1">{busy ? "Saving…" : `Save ${rs(Math.abs(total))} (Enter)`}</button>
          </div>
        }>
        <form id="pay-form" onSubmit={(e) => { e.preventDefault(); submit(); }} className="space-y-3">
          <div className="flex items-baseline justify-between rounded-control bg-paper px-4 py-3">
            <span className="text-sm font-semibold text-mist">{total < 0 ? "Give back" : "Net total"}</span>
            <span className={`text-3xl font-extrabold tnum ${total < 0 ? "text-danger" : "text-ink"}`}>{rs(Math.abs(total))}</span>
          </div>
          {payBlock}
          <button type="submit" className="sr-only">Save</button>
        </form>
      </Modal>

      {/* Held bills */}
      <Modal open={heldOpen} onClose={() => setHeldOpen(false)} title={`Held bills (${held.length})`}>
        {held.length === 0 ? (
          <p className="py-6 text-center text-sm text-mist">No held bills on this till. Press Hold (Alt+H) to park a bill and serve the next customer.</p>
        ) : (
          <ul className="divide-y divide-line">
            {held.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{h.customer || "Walk-in"} · {rs(h.total)}</p>
                  <p className="truncate text-xs text-mist">{new Date(h.at).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit" })} · {(h.cart || []).length} items · {(h.cart || []).slice(0, 3).map((l) => l.n).join(", ")}</p>
                </div>
                <button onClick={() => resumeHeld(h)} className="btn-primary focus-ring h-9 px-3 text-sm">Open</button>
                <button onClick={() => saveHeld(held.filter((x) => x.id !== h.id))} className="btn-quiet focus-ring h-9 px-2 text-danger" aria-label="Delete held bill"><Icon name="trash" className="h-4 w-4" /></button>
              </li>
            ))}
          </ul>
        )}
      </Modal>

      {/* Search Sales */}
      <Modal open={findOpen} onClose={() => setFindOpen(false)} title="Search sales" wide>
        <form onSubmit={(e) => { e.preventDefault(); findSales(); }} className="mb-3 flex gap-2">
          <input autoFocus className="field" value={findQ} onChange={(e) => setFindQ(e.target.value)} placeholder="Bill number, customer or phone — empty shows the last 7 days" />
          <button className="btn-primary focus-ring px-4" type="submit"><Icon name="search" className="h-4 w-4" /> Search</button>
        </form>
        {findRows === "loading" ? <Spinner label="Searching" /> : !findRows || findRows.length === 0 ? (
          <p className="py-6 text-center text-sm text-mist">{findRows ? "No bill found." : ""}</p>
        ) : (
          <div className="max-h-[56vh] overflow-auto rounded-control border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper text-left text-xs uppercase tracking-wide text-mist">
                <tr><th className="px-3 py-2">Bill</th><th className="px-3 py-2">Date</th><th className="px-3 py-2">Customer</th><th className="px-3 py-2 text-right">Net</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody>
                {findRows.map((r) => (
                  <tr key={r.id} className="border-t border-line/70">
                    <td className="px-3 py-2 font-semibold text-ink">{r.invoice_no}{r.kind !== "sale" && <span className="ml-1 text-xs text-danger">{r.kind}</span>}</td>
                    <td className="px-3 py-2 text-mist">{longDate(r.sale_date)}</td>
                    <td className="max-w-[160px] truncate px-3 py-2 text-ink">{r.customer_name || "—"}</td>
                    <td className="px-3 py-2 text-right font-bold tnum text-ink">{rs(r.net)}</td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">
                      <button onClick={() => printBill(r)} className="btn-quiet focus-ring h-8 px-2 text-xs"><Icon name="print" className="h-3.5 w-3.5" /> Print</button>
                      {r.kind === "sale" && canReturn && <button onClick={() => returnFromBill(r)} className="btn-quiet focus-ring ml-1 h-8 px-2 text-xs text-danger"><Icon name="return" className="h-3.5 w-3.5" /> Return</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* Shortcut keys */}
      <Modal open={keysOpen} onClose={() => setKeysOpen(false)} title="Shortcut keys">
        <ul className="divide-y divide-line">
          {SHORTCUTS.map(([k, d]) => (
            <li key={k} className="flex items-center justify-between gap-3 py-2">
              <kbd className="shrink-0 rounded-lg border border-line bg-paper px-2 py-1 text-xs font-bold text-ink">{k}</kbd>
              <span className="text-right text-sm text-ink">{d}</span>
            </li>
          ))}
        </ul>
      </Modal>

      {/* Sale configuration (this browser only) */}
      <Modal open={uiOpen} onClose={() => setUiOpen(false)} title="Sale configuration"
        footer={<div className="flex gap-2"><button onClick={() => { setUi(UI_DEFAULT); try { localStorage.removeItem(UI_KEY); } catch { /* storage off */ } }} className="btn-quiet focus-ring flex-1">Reset</button><button onClick={() => setUiOpen(false)} className="btn-primary focus-ring flex-1">Done</button></div>}>
        <p className="mb-3 text-sm text-mist">These switches are saved on this till only.</p>
        <div className="space-y-2">
          {[["hideComment", "Hide comment box"], ["hideAdjust", "Hide bill adjustment"], ["hideCode", "Hide item code on tiles"], ["hideTiles", "Hide item tiles"], ["deptFirst", "Open Departments tab first"]].map(([k, l]) => (
            <label key={k} className="flex items-center gap-3 rounded-control border border-line px-3 py-2.5 text-base text-ink">
              <input type="checkbox" className="h-5 w-5" checked={!!ui[k]} onChange={(e) => setUiKey(k, e.target.checked)} /> {l}
            </label>
          ))}
        </div>
      </Modal>

      {/* F1 product grid — barcode · description · price, tap to add */}
      <Modal
        open={gridOpen}
        onClose={() => setGridOpen(false)}
        title="All products (F1)"
        wide
        footer={
          <div className="flex items-center justify-between">
            <span className="text-sm text-mist">Tap an item to add it to the cart</span>
            <button onClick={() => setGridOpen(false)} className="btn-primary focus-ring">Done</button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="max-h-[56vh] overflow-auto rounded-control border border-line">
            <table className="w-full table-fixed text-sm">
              <colgroup>
                <col className="w-[42%] sm:w-[28%]" />
                <col />
                <col className="w-[25%] sm:w-[22%]" />
              </colgroup>
              <thead className="sticky top-0 z-10 bg-paper">
                <tr className="text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-3 py-2 font-semibold">Barcode</th>
                  <th className="px-3 py-2 font-semibold">Description</th>
                  <th className="px-3 py-2 text-right font-semibold">Price</th>
                </tr>
                <tr>
                  <td className="px-[3px] pb-2">
                    <input aria-label="Search barcode" className="field !px-2" inputMode="numeric" placeholder="e.g. 6400059" value={gridBc} onChange={(e) => setGridBc(e.target.value)} />
                  </td>
                  <td className="px-[3px] pb-2">
                    <input autoFocus aria-label="Search description" className="field !px-2" placeholder="e.g. nails" value={gridKw} onChange={(e) => setGridKw(e.target.value)} />
                  </td>
                  <td className="px-[3px] pb-2">
                    <input aria-label="Search price" className="field !px-2 text-right" inputMode="numeric" placeholder="190" value={gridPrice} onChange={(e) => setGridPrice(e.target.value)} />
                  </td>
                </tr>
              </thead>
              <tbody>
                {gridRows.map((p) => (
                  <tr key={p.id} onClick={() => gridPick(p)} className="cursor-pointer border-t border-line/70 hover:bg-signal-soft/40">
                    <td className="px-3 py-2 tnum text-mist">{p.b}</td>
                    <td className="break-words px-3 py-2 font-semibold text-ink">{p.n}</td>
                    <td className="px-3 py-2 text-right tnum font-bold text-signal">{rs(p.p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {gridActive && gridRows.length === 0 ? (
            <p className="text-sm text-mist">No item matches these filters.</p>
          ) : gridActive && gridRows.length === 200 ? (
            <p className="text-xs text-mist">Showing the first 200 matches. Type more to narrow it down.</p>
          ) : !gridActive && products.length > 200 ? (
            <p className="text-xs text-mist">Showing first 200 — use the filters to find any of {products.length.toLocaleString("en-PK")} products.</p>
          ) : null}
        </div>
      </Modal>

      <Modal
        open={!!receipt && !preview}
        onClose={() => setReceipt(null)}
        title={`${receipt?.exchange ? "Exchange" : receipt?.kind === "return" ? "Return" : "Sale"} ${receipt?.invoice_no || ""}`}
        footer={
          <div className="flex gap-2">
            <button onClick={() => setPreview(receipt)} disabled={fbrBusy} className="btn-quiet focus-ring flex-1"><Icon name="print" className="h-4 w-4" /> {fbrBusy ? "Waiting for FBR…" : "Print preview"}</button>
            <button onClick={() => setReceipt(null)} className="btn-primary focus-ring flex-1">New sale</button>
          </div>
        }
      >
        {receipt && (
          <div className="text-base">
            <ul className="divide-y divide-line">
              {billLines(receipt).map((l) => (
                <li key={l.id} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{l.name}</span>
                    <span className="text-xs text-mist">{qty(l.qty)} × {rs(l.price)}</span>
                  </span>
                  <span className="shrink-0 font-bold tnum text-ink">{rs(l.net)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-line pt-3 text-lg font-extrabold text-ink">
              <span>{billNet(receipt) < 0 ? "Given back" : "Total"}</span>
              <span className="tnum">{rs(Math.abs(billNet(receipt)))}</span>
            </div>
            <FbrNote bill={receipt} busy={fbrBusy} />
            {receipt.exchange && !fbrBusy && <FbrNote bill={receipt.exchange} />}
          </div>
        )}
      </Modal>

      <ReceiptPreview bill={preview} onClose={() => setPreview(null)} />
    </>
  );
}
