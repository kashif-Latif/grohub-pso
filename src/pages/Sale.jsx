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
  const [method, setMethod] = useState("cash");
  const [split, setSplit] = useState({ cash: "", card: "", jazzcash: "", credit: "" });
  const [received, setReceived] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const [fbrBusy, setFbrBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const scanRef = useRef(null);
  const [last, setLast] = useState(null); // article just added, highlighted on the bill
  const focusScan = () => scanRef.current?.focus();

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
    if (gridOpen || receipt || preview) return;
    const t = setTimeout(() => scanRef.current?.focus(), 60);
    return () => clearTimeout(t);
  }, [gridOpen, receipt, preview]);

  // Every time the product list opens it starts blank.
  useEffect(() => { if (gridOpen) return; setGridKw(""); setGridBc(""); setGridPrice(""); }, [gridOpen]);

  // F1 opens/closes the product grid; Esc closes it.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "F1") { e.preventDefault(); setGridOpen((v) => !v); }
      else if (e.key === "Escape") setGridOpen(false);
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
  const disc = Math.min(Math.max(0, num(discount)), gross - itemOff); // adjustment on the whole bill
  // Never below cost: the catalog gives each item's lowest price (m) to logins without "Sell below cost price".
  const lowLines = cart.filter((l) => l.qty > 0 && l.m > 0 && l.p * l.qty - lineDiscount(l) < l.m * l.qty - 0.005);
  const costFloor = cart.reduce((t, l) => t + (l.qty > 0 && l.m > 0 ? l.m * l.qty : 0), 0);
  const billLow = !lowLines.length && disc > 0 && costFloor > 0 && gross - itemOff - disc < costFloor - 0.5;
  const belowCost = lowLines.length > 0 || billLow;
  const total = gross - itemOff - disc - refund; // below zero: money goes back to the customer

  function addProduct(p) {
    if (!p) return;
    setLast({ id: p.id });
    // Scanned again, now or later: the quantity goes up on the line it already has.
    setCart((c) => {
      const i = c.findIndex((l) => l.id === p.id);
      if (i >= 0) { const nc = [...c]; nc[i] = { ...nc[i], qty: nc[i].qty + 1 }; return nc; }
      return [...c, { id: p.id, b: p.b, n: p.n, p: num(p.p), m: num(p.m), qty: 1 }];
    });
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

  async function submit() {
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
    clientId.current = null;
    setMethod("cash");
    setTimeout(() => scanRef.current?.focus(), 50);
  }

  return (
    <>
      <PageHead title="New sale" subtitle={`${shop.name} · scan, search, or press F1 for all products. Minus below 0 is a return.`} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(400px,460px)] lg:grid-rows-[auto_1fr]">
        {/* Left: one scan+search bar */}
        <div className="space-y-4">
          <Card>
            <form onSubmit={onEnter} className="flex gap-2">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist">
                  <Icon name="barcode" className="h-7 w-7" />
                </span>
                <input
                  ref={scanRef}
                  autoFocus
                  className="field h-14 pl-12 text-lg"
                  placeholder="Scan barcode or type a name — e.g. nail polish"
                  value={term}
                  onChange={(e) => setTerm(e.target.value)}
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
              <button className="btn-primary focus-ring h-14 px-4 text-lg sm:px-6" type="submit">Add</button>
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
              adjust={discount} onAdjust={(v) => setDiscount(num(v) > 0 ? v : "")} onRound={round} onDiscount={setLineDiscount} onPrice={(id, v) => { setLinePrice(id, v); if (String(v).trim() && !reason.trim()) setReason("Price changed on bill"); }}
              onQty={setLineQty} onRemove={remove} onScan={scanCode} onDone={focusScan} onClear={resetCart} canDiscount={canDisc} canReturn={canReturn}
              lowIds={new Set(lowLines.map((l) => l.id))} />
            <div className="p-4 pt-3 [@media(max-height:760px)]:lg:pb-3 [@media(max-height:760px)]:lg:pt-1.5">
              {belowCost && (
                <p role="alert" className="mb-2 rounded-control bg-danger/10 px-3 py-2 text-sm font-bold text-danger">
                  {lowLines.length ? `Below cost price: ${lowLines.map((l) => l.n).join(", ")}.` : "This bill is below the cost price of its items."} The bill can't be saved or printed — give less discount, or ask the manager.
                </p>
              )}
              <button onClick={submit} disabled={busy || belowCost || (!hasSale && !hasReturn)} className={`focus-ring h-14 w-full text-xl font-extrabold disabled:opacity-50 [@media(max-height:760px)]:lg:h-12 ${total < 0 ? "btn bg-danger text-snow hover:brightness-110" : "btn-primary"}`}>
                {busy ? "Saving…" : total < 0 && toAccount ? `Refund ${rs(-total)} to account` : total < 0 ? `Give back ${rs(-total)}` : hasReturn && total === 0 ? "Save exchange" : `Charge ${rs(total)} · ${PAY_METHODS.find((m) => m.key === method).label}`}
              </button>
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
                <input className="field" value={customer} placeholder={method === "credit" ? "Pick or type name / phone (required for credit)" : "Optional — pick from the list or type name / phone"}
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
              ) : customer.trim() && (method === "credit" || method === "split") ? (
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

            {total < 0 ? (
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
                    <button key={m.key} onClick={() => { setMethod(m.key); focusScan(); }} className={`h-12 rounded-control px-4 text-base font-bold focus-ring ${method === m.key ? "bg-signal text-snow shadow-[0_6px_16px_-8px_rgba(217,72,15,.7)]" : "border border-line bg-white text-ink hover:bg-paper"}`}>{m.label}</button>
                  ))}
                </div>
                {method === "cash" && (
                  <div>
                    <label className="label">Cash received</label>
                    <input className="field" inputMode="numeric" value={received} onChange={(e) => setReceived(e.target.value)} placeholder={rs(total)} />
                    {num(received) > total && <p className="mt-1 text-sm font-semibold text-ok">Change {rs(num(received) - total)}</p>}
                  </div>
                )}
                {method === "split" && (
                  <div className="grid grid-cols-2 gap-2">
                    {["cash", "card", "jazzcash", ...(canCredit ? ["credit"] : [])].map((k) => (
                      <div key={k}>
                        <label className="label capitalize">{k}</label>
                        <input className="field" inputMode="numeric" value={split[k]} onChange={(e) => setSplit((s) => ({ ...s, [k]: e.target.value }))} placeholder="0" />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
        </Card>
        </div>
      </div>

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
