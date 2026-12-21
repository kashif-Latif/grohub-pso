import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../lib/appContext";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import { printReceipt } from "../lib/receipt";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead, Empty } from "../components/ui";
import { Spinner } from "../components/Loader";
import { rs, qty, num } from "../lib/format";
import { searchProducts } from "../lib/search";
import { buildOfflineReceipt } from "../lib/offline";

const PAY_METHODS = [
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
  { key: "jazzcash", label: "JazzCash" },
  { key: "credit", label: "Credit" },
  { key: "split", label: "Split" },
];

export default function Sale() {
  const { shop, isAdmin } = useApp();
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

  const byBarcode = useMemo(() => {
    const m = new Map();
    products.forEach((p) => m.set(String(p.b), p));
    return m;
  }, [products]);
  const byId = useMemo(() => {
    const m = new Map();
    products.forEach((p) => m.set(String(p.id), p));
    return m;
  }, [products]);

  const [mode, setMode] = useState("sale");
  const [cart, setCart] = useState([]); // {id,b,n,p,qty}
  const [term, setTerm] = useState(""); // one bar: scan OR search
  const [refInvoice, setRefInvoice] = useState("");
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [discount, setDiscount] = useState("");
  const [reason, setReason] = useState("");
  const [method, setMethod] = useState("cash");
  const [split, setSplit] = useState({ cash: "", card: "", jazzcash: "", credit: "" });
  const [received, setReceived] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const scanRef = useRef(null);

  // F1 product grid
  const [gridOpen, setGridOpen] = useState(false);
  const [gridTerm, setGridTerm] = useState("");
  const [gridQty, setGridQty] = useState({}); // {id: qty}

  useEffect(() => { setCart([]); setMode("sale"); }, [shop.branch_id]);

  // F1 opens the product grid; Esc closes it.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "F1") { e.preventDefault(); setGridOpen((v) => !v); }
      else if (e.key === "Escape") setGridOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const gross = cart.reduce((t, l) => t + l.p * l.qty, 0);
  const disc = mode === "sale" ? Math.min(num(discount), gross) : 0;
  const total = gross - disc;

  function addProductQty(p, n = 1) {
    if (!p || n <= 0) return;
    setCart((c) => {
      const i = c.findIndex((l) => l.id === p.id);
      if (i >= 0) { const nc = [...c]; nc[i] = { ...nc[i], qty: nc[i].qty + n }; return nc; }
      return [...c, { id: p.id, b: p.b, n: p.n, p: num(p.p), qty: n }];
    });
  }
  const addProduct = (p) => addProductQty(p, 1);

  function onEnter(e) {
    e.preventDefault();
    const code = term.trim();
    if (!code) return;
    const exact = byBarcode.get(code);
    if (exact) {
      addProduct(exact);
      setTerm("");
    } else if (results.length === 1) {
      addProduct(results[0]);
      setTerm("");
    } else if (results.length === 0) {
      toast({ type: "error", text: `No item matching "${code}"` });
    }
    scanRef.current?.focus();
  }
  function pick(p) {
    addProduct(p);
    setTerm("");
    scanRef.current?.focus();
  }
  const setLineQty = (id, q) => setCart((c) => c.map((l) => (l.id === id ? { ...l, qty: Math.max(0, q) } : l)).filter((l) => l.qty > 0));
  const remove = (id) => setCart((c) => c.filter((l) => l.id !== id));

  const results = useMemo(() => (term.trim() ? searchProducts(products, term, { limit: 24 }) : []), [term, products]);

  // ---- F1 grid ----
  const gridRows = useMemo(() => {
    if (gridTerm.trim()) return searchProducts(products, gridTerm, { limit: 200 });
    return products.slice(0, 200);
  }, [gridTerm, products]);
  const bumpGrid = (id, d) => setGridQty((g) => ({ ...g, [id]: Math.max(0, (g[id] || 0) + d) }));
  const setGrid = (id, v) => setGridQty((g) => ({ ...g, [id]: Math.max(0, num(v)) }));
  const gridCount = Object.values(gridQty).reduce((t, n) => t + n, 0);
  function addGridSelection() {
    const picked = Object.entries(gridQty).filter(([, n]) => n > 0);
    if (!picked.length) return toast({ type: "error", text: "Set a quantity on at least one item (use + / −)" });
    picked.forEach(([id, n]) => { const p = byId.get(String(id)); if (p) addProductQty(p, n); });
    toast({ type: "ok", text: `Added ${gridCount} item${gridCount === 1 ? "" : "s"} to cart` });
    setGridQty({});
    setGridOpen(false);
    setTimeout(() => scanRef.current?.focus(), 50);
  }

  async function submit() {
    if (cart.length === 0) return toast({ type: "error", text: "Scan at least one item" });
    if (mode === "return") {
      if (!refInvoice.trim()) return toast({ type: "error", text: "Enter the original bill number" });
      if (!reason.trim()) return toast({ type: "error", text: "Write the reason for the return" });
    } else {
      if (disc > 0 && !reason.trim()) return toast({ type: "error", text: "Write the reason for the discount" });
      if (method === "credit" && !customer.trim()) return toast({ type: "error", text: "Credit needs the customer name" });
    }

    let pay = {};
    if (mode === "sale") {
      if (method === "split") pay = { cash: num(split.cash), card: num(split.card), jazzcash: num(split.jazzcash), credit: num(split.credit) };
      else pay = { [method]: total };
      if (method === "credit" && !customer.trim()) return;
    }

    const payload = {
      branch_id: shop.branch_id,
      kind: mode,
      ref_invoice: mode === "return" ? refInvoice.trim() : undefined,
      discount: mode === "sale" ? num(discount) : 0,
      discount_reason: reason.trim() || undefined,
      customer_name: customer.trim() || undefined,
      customer_phone: phone.trim() || undefined,
      client_id: (crypto.randomUUID && crypto.randomUUID()) || String(Date.now()),
      cash_received: method === "cash" && received ? num(received) : undefined,
      pay,
      lines: cart.map((l) => ({ product_id: l.id, qty: l.qty, discount: 0 })),
    };

    const offlineReceipt = buildOfflineReceipt({ payload, cart, shop, gross, disc, total });

    setBusy(true);
    try {
      const r = await pos.completeSale(payload, offlineReceipt);
      setReceipt(r);
      toast({ type: "ok", text: `${mode === "return" ? "Return" : "Sale"} saved · ${r.invoice_no}` });
      resetCart();
      loadCatalog();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  function resetCart() {
    setCart([]);
    setDiscount("");
    setReason("");
    setCustomer("");
    setPhone("");
    setReceived("");
    setSplit({ cash: "", card: "", jazzcash: "", credit: "" });
    setRefInvoice("");
    setMethod("cash");
    setTimeout(() => scanRef.current?.focus(), 50);
  }

  return (
    <>
      <PageHead title={mode === "return" ? "Return / refund" : "New sale"} subtitle={`${shop.name} · scan, search, or press F1 for all products`}>
        <div className="inline-flex rounded-control bg-paper p-1 ring-1 ring-line">
          {["sale", "return"].map((m) => (
            <button
              key={m}
              onClick={() => setMode(m)}
              className={`focus-ring h-11 rounded-[8px] px-5 text-base font-semibold capitalize transition-colors ${mode === m ? "bg-white text-ink shadow-card" : "text-mist"}`}
            >
              {m === "sale" ? "Sale" : "Return"}
            </button>
          ))}
        </div>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[1fr_minmax(360px,420px)]">
        {/* Left: one scan+search bar */}
        <div className="space-y-4">
          {mode === "return" && (
            <Card>
              <label className="label">Original bill number</label>
              <input className="field" placeholder="e.g. 000123" value={refInvoice} onChange={(e) => setRefInvoice(e.target.value)} />
            </Card>
          )}
          <Card>
            <form onSubmit={onEnter} className="flex gap-2">
              <div className="relative flex-1">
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
                className="btn-quiet focus-ring h-14 shrink-0 px-4 text-base font-semibold"
                title="All products (F1)"
              >
                <Icon name="grid" className="h-5 w-5" />
                <span className="hidden sm:inline">Products</span>
                <kbd className="ml-1 rounded bg-paper px-1.5 py-0.5 text-xs font-bold text-mist">F1</kbd>
              </button>
              <button className="btn-primary focus-ring h-14 px-6 text-lg" type="submit">Add</button>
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
                      <span className="block truncate text-xs text-mist">{p.b} · stock {qty(p.q)}</span>
                    </span>
                    <span className="shrink-0 text-base font-bold text-signal">{rs(p.p)}</span>
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>

        {/* Right: cart + pay */}
        <div className="space-y-4 lg:sticky lg:top-20 lg:self-start">
          <Card className="!p-0">
            <div className="flex items-center justify-between border-b border-line px-4 py-3">
              <h3 className="text-md font-bold text-ink">Cart</h3>
              {cart.length > 0 && <button onClick={resetCart} className="text-sm font-semibold text-danger hover:underline">Clear</button>}
            </div>
            {cart.length === 0 ? (
              <Empty icon="cart" title="No items yet" hint="Scan a barcode or press F1" />
            ) : (
              <ul className="max-h-[42vh] divide-y divide-line overflow-y-auto">
                {cart.map((l) => (
                  <li key={l.id} className="flex items-center gap-3 px-4 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-md font-semibold text-ink">{l.n}</p>
                      <p className="truncate text-xs text-mist">{rs(l.p)} · {l.b}</p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button onClick={() => setLineQty(l.id, l.qty - 1)} className="press flex h-11 w-11 items-center justify-center rounded-lg border border-line text-ink hover:bg-paper"><Icon name="minus" className="h-6 w-6" /></button>
                      <input className="h-11 w-14 rounded-lg border border-line text-center text-lg font-bold tnum" value={l.qty} onChange={(e) => setLineQty(l.id, num(e.target.value))} inputMode="numeric" />
                      <button onClick={() => setLineQty(l.id, l.qty + 1)} className="press flex h-11 w-11 items-center justify-center rounded-lg border border-line text-ink hover:bg-paper"><Icon name="plus" className="h-6 w-6" /></button>
                    </div>
                    <span className="w-20 shrink-0 text-right text-md font-bold tnum text-ink">{rs(l.p * l.qty)}</span>
                    <button onClick={() => remove(l.id)} className="flex h-9 w-9 items-center justify-center text-mist hover:text-danger"><Icon name="trash" className="h-5 w-5" /></button>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="space-y-3">
            {mode === "sale" && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="label">Discount (Rs)</label>
                  <input className="field" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value)} placeholder="0" />
                </div>
                <div>
                  <label className="label">Customer</label>
                  <input className="field" value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Optional" />
                </div>
              </div>
            )}
            {(mode === "return" || disc > 0) && (
              <div>
                <label className="label">{mode === "return" ? "Reason for return" : "Reason for discount"}</label>
                <input className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Required" />
              </div>
            )}

            {mode === "sale" && (
              <>
                <div className="flex flex-wrap gap-2">
                  {PAY_METHODS.map((m) => (
                    <button key={m.key} onClick={() => setMethod(m.key)} className={`h-12 rounded-control px-4 text-base font-bold focus-ring ${method === m.key ? "bg-signal text-white shadow-[0_6px_16px_-8px_rgba(217,72,15,.7)]" : "border border-line bg-white text-ink hover:bg-paper"}`}>{m.label}</button>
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
                    {["cash", "card", "jazzcash", "credit"].map((k) => (
                      <div key={k}>
                        <label className="label capitalize">{k}</label>
                        <input className="field" inputMode="numeric" value={split[k]} onChange={(e) => setSplit((s) => ({ ...s, [k]: e.target.value }))} placeholder="0" />
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

            <div className="space-y-1 border-t border-line pt-3 text-base">
              <div className="flex justify-between text-mist"><span>Gross</span><span className="tnum">{rs(gross)}</span></div>
              {disc > 0 && <div className="flex justify-between text-mist"><span>Discount</span><span className="tnum">-{rs(disc)}</span></div>}
              <div className="flex justify-between text-xl font-extrabold text-ink"><span>{mode === "return" ? "Refund" : "Total"}</span><span className="tnum">{rs(total)}</span></div>
            </div>

            <button onClick={submit} disabled={busy || cart.length === 0} className={`focus-ring h-16 w-full text-xl font-extrabold ${mode === "return" ? "btn bg-danger text-white hover:brightness-110" : "btn-primary"}`}>
              {busy ? "Saving…" : mode === "return" ? `Refund ${rs(total)}` : `Charge ${rs(total)}`}
            </button>
          </Card>
        </div>
      </div>

      {/* F1 product grid */}
      <Modal
        open={gridOpen}
        onClose={() => setGridOpen(false)}
        title="All products (F1)"
        wide
        footer={
          <div className="flex items-center gap-2">
            <span className="text-sm text-mist">{gridCount > 0 ? `${gridCount} item${gridCount === 1 ? "" : "s"} selected` : "Set + / − quantities, then add"}</span>
            <button onClick={addGridSelection} disabled={gridCount === 0} className="btn-primary focus-ring ml-auto">Add {gridCount > 0 ? gridCount : ""} to cart</button>
          </div>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
            <input autoFocus className="field pl-10" placeholder="Search name or barcode" value={gridTerm} onChange={(e) => setGridTerm(e.target.value)} />
          </div>
          <div className="max-h-[52vh] overflow-auto rounded-control border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper">
                <tr className="text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-3 py-2 font-semibold">Item</th>
                  <th className="px-3 py-2 text-right font-semibold">Stock</th>
                  {isAdmin && <th className="px-3 py-2 text-right font-semibold">Cost</th>}
                  <th className="px-3 py-2 text-right font-semibold">Price</th>
                  <th className="px-3 py-2 text-center font-semibold">Qty</th>
                </tr>
              </thead>
              <tbody>
                {gridRows.map((p) => (
                  <tr key={p.id} className={`border-t border-line/70 ${(gridQty[p.id] || 0) > 0 ? "bg-signal-soft/40" : "hover:bg-paper/60"}`}>
                    <td className="px-3 py-2">
                      <span className="block font-semibold text-ink">{p.n}</span>
                      <span className="block text-xs text-mist">{p.b}</span>
                    </td>
                    <td className="px-3 py-2 text-right tnum text-mist">{qty(p.q)}</td>
                    {isAdmin && <td className="px-3 py-2 text-right tnum text-mist">{rs(p.cp)}</td>}
                    <td className="px-3 py-2 text-right tnum font-semibold text-ink">{rs(p.p)}</td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1">
                        <button onClick={() => bumpGrid(p.id, -1)} className="press flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-paper"><Icon name="minus" className="h-4 w-4" /></button>
                        <input className="h-8 w-12 rounded-lg border border-line text-center tnum" value={gridQty[p.id] || 0} onChange={(e) => setGrid(p.id, e.target.value)} inputMode="numeric" />
                        <button onClick={() => bumpGrid(p.id, 1)} className="press flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-paper"><Icon name="plus" className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!gridTerm.trim() && products.length > 200 && (
            <p className="text-xs text-mist">Showing first 200 — search to find any of {products.length.toLocaleString("en-PK")} products.</p>
          )}
        </div>
      </Modal>

      <Modal
        open={!!receipt}
        onClose={() => setReceipt(null)}
        title={`${receipt?.kind === "return" ? "Return" : "Sale"} ${receipt?.invoice_no || ""}`}
        footer={
          <div className="flex gap-2">
            <button onClick={() => printReceipt(receipt)} className="btn-quiet focus-ring flex-1"><Icon name="print" className="h-4 w-4" /> Print</button>
            <button onClick={() => setReceipt(null)} className="btn-primary focus-ring flex-1">New sale</button>
          </div>
        }
      >
        {receipt && (
          <div className="text-base">
            <ul className="divide-y divide-line">
              {(receipt.lines || []).map((l) => (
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
              <span>{receipt.kind === "return" ? "Refund" : "Total"}</span>
              <span className="tnum">{rs(receipt.net)}</span>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
