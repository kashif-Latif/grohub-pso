import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import LineBuilder from "../components/LineBuilder";
import SupplierSelect from "../components/SupplierSelect";
import { queueLabels } from "../lib/labelQueue";
import { useNavigate } from "react-router-dom";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Spinner, Skeleton } from "../components/Loader";
import { rs, qty, num, timeOf } from "../lib/format";

export default function Receive() {
  const { shop, has } = useApp();
  const toast = useToast();
  const cat = useAsync(() => pos.catalogFast(shop.branch_id), [shop.branch_id]);
  const sups = useAsync(() => pos.suppliers(shop.branch_id), [shop.branch_id]);
  const tr = useAsync(() => pos.transfersFor(shop.branch_id), [shop.branch_id]);
  const incoming = (tr.data || []).filter((t) => Number(t.to_branch) === Number(shop.branch_id) && t.status === "sent");

  const [lines, setLines] = useState([]);
  const [supplier, setSupplier] = useState("");
  const [sup, setSup] = useState(null);
  const [paid, setPaid] = useState("");
  const [paidMethod, setPaidMethod] = useState("cash");
  const [invoiceRef, setInvoiceRef] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [receiving, setReceiving] = useState(null);
  const [lastGrn, setLastGrn] = useState(null); // just posted: offer its barcode labels
  const navigate = useNavigate();

  async function postGrn() {
    if (lines.length === 0) return toast({ type: "error", text: "Add at least one item" });
    if (num(paid) > 0 && !sup) return toast({ type: "error", text: "Choose the supplier from the list to record a payment" });
    setBusy(true);
    try {
      const r = await pos.postGrn({
        branch_id: shop.branch_id,
        supplier_id: sup?.id || undefined,
        supplier: sup ? undefined : supplier.trim() || undefined,
        paid_amount: num(paid) > 0 ? num(paid) : undefined,
        paid_method: num(paid) > 0 ? paidMethod : undefined,
        invoice_ref: invoiceRef.trim() || undefined,
        note: note.trim() || undefined,
        lines: lines.map((l) => ({ product_id: l.id, qty: l.qty, cost_price: l.cost === "" ? undefined : num(l.cost), retail_price: l.retail === "" ? undefined : num(l.retail) })),
      });
      toast({ type: "ok", text: `${r.grn_no} · ${qty(r.total_qty)} pieces in${r.supplier ? ` · ${r.supplier} balance ${rs(r.balance)}` : ""}` });
      setLastGrn({ no: r.grn_no, lines: lines.map((l) => ({ id: l.id, b: l.b, n: l.n, p: l.retail === "" || l.retail == null ? l.p : num(l.retail), qty: l.qty })) });
      setLines([]);
      setSupplier("");
      setSup(null);
      setPaid("");
      sups.reload();
      setInvoiceRef("");
      setNote("");
      cat.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function receive(t) {
    setReceiving(t.id);
    try {
      await pos.receiveTransfer(t.id);
      toast({ type: "ok", text: `${t.transfer_no} received` });
      tr.reload();
      cat.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setReceiving(null);
    }
  }

  return (
    <>
      <PageHead title="Receive stock" subtitle={shop.name} />
      {has?.("dispatch.admin") && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-card border border-line bg-white/90 px-4 py-3">
          <Icon name="truck" className="h-5 w-5 text-signal" />
          <span className="min-w-0 flex-1 text-sm text-ink">Have a Head Office dispatch sheet for the branches? Make all the GRNs from it in one go.</span>
          <button onClick={() => navigate("/till/dispatch")} className="btn-quiet focus-ring h-10 px-4 text-sm">Head Office dispatch</button>
        </div>
      )}
      {lastGrn && (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-card border border-line bg-white/90 px-4 py-3">
          <Icon name="barcode" className="h-5 w-5 text-signal" />
          <span className="min-w-0 flex-1 text-sm text-ink"><b>{lastGrn.no}</b> posted · {lastGrn.lines.reduce((t, l) => t + Number(l.qty || 0), 0)} pieces. Print a barcode label for each piece?</span>
          <button onClick={() => { queueLabels(lastGrn.lines); navigate("/till/labels"); }} className="btn-primary focus-ring h-10 px-4 text-sm">Print labels</button>
          <button onClick={() => setLastGrn(null)} className="btn-quiet focus-ring h-10 px-3 text-sm">Not now</button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h3 className="mb-1 text-md font-bold text-ink">Incoming transfers</h3>
          <p className="mb-3 text-sm text-mist">Stock sent here from another shop. Receive it to add it to this shop.</p>
          {tr.error ? (
            <ErrorNote error={tr.error} onRetry={tr.reload} />
          ) : tr.loading ? (
            <Skeleton className="h-24" />
          ) : incoming.length === 0 ? (
            <Empty icon="truck" title="Nothing incoming" hint="No transfers waiting to be received." />
          ) : (
            <ul className="space-y-2">
              {incoming.map((t) => (
                <li key={t.id} className="rounded-control border border-line p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-ink">{t.transfer_no}</p>
                      <p className="text-xs text-mist">From {t.from_name} · {qty(t.total_sent)} pieces · {timeOf(t.sent_at)}</p>
                    </div>
                    <button onClick={() => receive(t)} disabled={receiving === t.id} className="btn-primary focus-ring h-9 px-3 text-sm">
                      {receiving === t.id ? "…" : "Receive"}
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <h3 className="mb-1 text-md font-bold text-ink">New GRN (stock in)</h3>
          {!shop.own_stock ? (
            <div className="rounded-control bg-tint-amber/60 p-4 text-sm text-[#8a5a12]">
              This shop gets its stock from Head Office. Receive incoming transfers on the left — direct GRN is only for shops that hold their own stock.
            </div>
          ) : (
            <>
              <p className="mb-3 text-sm text-mist">Receive new stock from a supplier. Cost/sale left blank keeps the current price.</p>
              <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <SupplierSelect suppliers={sups.data || []} value={sup} placeholder="Supplier (pick from list)" onChange={(s, t) => { setSup(s); setSupplier(t); }} />
                <input className="field" placeholder="Invoice ref (optional)" value={invoiceRef} onChange={(e) => setInvoiceRef(e.target.value)} />
              </div>
              {cat.loading ? <Spinner /> : <LineBuilder products={cat.data || []} lines={lines} setLines={setLines} variant="grn" />}
              <input className="field mt-3" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              {sup && (
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <input className="field" inputMode="numeric" placeholder="Paid now (Rs, optional)" value={paid} onChange={(e) => setPaid(e.target.value)} />
                  <select className="field" value={paidMethod} onChange={(e) => setPaidMethod(e.target.value)}>
                    <option value="cash">Cash (from drawer)</option>
                    <option value="bank">Bank transfer</option>
                    <option value="cheque">Cheque</option>
                    <option value="jazzcash">JazzCash</option>
                  </select>
                </div>
              )}
              {sup && <p className="mt-1 text-xs text-mist">The GRN value is added to {sup.name}'s balance; a payment here takes it off. Ordered goods? Receive them from Purchase orders.</p>}
              <button onClick={postGrn} disabled={busy || lines.length === 0} className="btn-primary focus-ring mt-3 w-full">
                {busy ? "Posting…" : `Post GRN · ${qty(lines.reduce((t, l) => t + l.qty, 0))} pieces`}
              </button>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
