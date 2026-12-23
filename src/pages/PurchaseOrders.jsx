import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import LineBuilder from "../components/LineBuilder";
import SupplierSelect from "../components/SupplierSelect";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton, Spinner } from "../components/Loader";
import { rs, qty, num, longDate, today } from "../lib/format";

const STATUS = { open: ["signal", "Open"], partial: ["warn", "Part received"], received: ["ok", "Received"], cancelled: ["plain", "Cancelled"] };
const PAY = [["cash", "Cash (from drawer)"], ["bank", "Bank transfer"], ["cheque", "Cheque"], ["jazzcash", "JazzCash"]];

/** Purchase orders: order from a supplier, then receive all or part of it as a GRN. */
export default function PurchaseOrders() {
  const { shop } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState("pending");
  const list = useAsync(() => pos.poList(shop.branch_id, tab === "pending" ? "pending" : null), [shop.branch_id, tab]);
  const sups = useAsync(() => pos.suppliers(shop.branch_id), [shop.branch_id]);
  const cat = useAsync(() => pos.catalogFast(shop.branch_id), [shop.branch_id]);
  const [busy, setBusy] = useState(false);

  // new order
  const [creating, setCreating] = useState(false);
  const [sup, setSup] = useState(null);
  const [lines, setLines] = useState([]);
  const [expected, setExpected] = useState("");
  const [note, setNote] = useState("");
  // open order + receiving
  const [po, setPo] = useState(null);
  const [recv, setRecv] = useState(null);

  async function create() {
    if (!sup) return toast({ type: "error", text: "Choose the supplier from the list" });
    if (!lines.length) return toast({ type: "error", text: "Add at least one item" });
    setBusy(true);
    try {
      const r = await pos.createPo({
        branch_id: shop.branch_id, supplier_id: sup.id, expected_date: expected || null, note: note.trim() || null,
        lines: lines.map((l) => ({ product_id: l.id, qty: l.qty, cost_price: l.cost === "" ? undefined : num(l.cost) })),
      });
      toast({ type: "ok", text: `${r.po_no} saved · ${qty(r.total_qty)} pieces · ${rs(r.total_cost)}` });
      setCreating(false); setSup(null); setLines([]); setExpected(""); setNote("");
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function openPo(id) {
    try {
      setRecv(null);
      setPo(await pos.poGet(id));
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  async function receive() {
    const ls = po.lines.filter((l) => num(recv.qty[l.product_id]) > 0)
      .map((l) => ({ product_id: l.product_id, qty: num(recv.qty[l.product_id]), cost_price: num(recv.cost[l.product_id] ?? l.cost_price), retail_price: l.retail_price }));
    if (!ls.length) return toast({ type: "error", text: "Enter what arrived" });
    setBusy(true);
    try {
      const r = await pos.postGrn({
        branch_id: shop.branch_id, po_id: po.id, supplier_id: po.supplier_id, invoice_ref: recv.invoice.trim() || undefined,
        paid_amount: num(recv.paid) || undefined, paid_method: recv.method, lines: ls,
      });
      toast({ type: "ok", text: `${r.grn_no} · ${qty(r.total_qty)} pieces in · supplier balance ${rs(r.balance)}` });
      await openPo(po.id);
      list.reload(); cat.reload(); sups.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function close() {
    const partial = po.status === "partial";
    if (!window.confirm(partial ? "Close this order? What hasn't arrived will not be expected any more." : "Cancel this order?")) return;
    try {
      await pos.poClose(po.id);
      toast({ type: "ok", text: partial ? "Order closed" : "Order cancelled" });
      setPo(null);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  const recvTotal = po && recv ? po.lines.reduce((t, l) => t + num(recv.qty[l.product_id]) * num(recv.cost[l.product_id] ?? l.cost_price), 0) : 0;

  return (
    <>
      <PageHead title="Purchase orders" subtitle={`${shop.name} · order from suppliers, then receive`}>
        <button onClick={() => setCreating(true)} className="btn-primary focus-ring h-10 px-4"><Icon name="plus" className="h-4 w-4" /> New order</button>
      </PageHead>

      <div className="mb-3 inline-flex rounded-control bg-paper p-1 ring-1 ring-line">
        {[["pending", "Waiting"], ["all", "All orders"]].map(([k, t]) => (
          <button key={k} onClick={() => setTab(k)} className={`h-9 rounded-[8px] px-4 text-sm font-semibold ${tab === k ? "bg-white text-ink shadow-card" : "text-mist"}`}>{t}</button>
        ))}
      </div>

      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading ? <Skeleton className="h-40" /> : !(list.data || []).length ? (
        <Card><Empty icon="truck" title={tab === "pending" ? "No orders waiting" : "No orders yet"} hint="Create a purchase order for a supplier." /></Card>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-line">
            {list.data.map((o) => (
              <li key={o.id}>
                <button onClick={() => openPo(o.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-paper/60">
                  <span className="font-bold text-ink">{o.po_no}</span>
                  <Pill tone={STATUS[o.status]?.[0]}>{STATUS[o.status]?.[1] || o.status}</Pill>
                  <span className="min-w-0 flex-1 truncate text-ink">{o.supplier}</span>
                  <span className="text-sm text-mist">{longDate(o.created_at)}{o.expected_date ? ` · due ${longDate(o.expected_date)}` : ""}</span>
                  <span className="text-sm tnum">{qty(o.received_qty)}/{qty(o.total_qty)} pcs · <b>{rs(o.total_cost)}</b></span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* new order */}
      <Modal open={creating} onClose={() => setCreating(false)} title="New purchase order" wide
        footer={<button onClick={create} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : `Save order · ${qty(lines.reduce((t, l) => t + l.qty, 0))} pieces`}</button>}>
        <div className="space-y-3">
          <div className="grid gap-2 sm:grid-cols-[1fr_180px]">
            <SupplierSelect suppliers={sups.data || []} value={sup} onChange={(s) => setSup(s)} />
            <input type="date" className="field" min={today()} value={expected} onChange={(e) => setExpected(e.target.value)} title="Expected date" />
          </div>
          {cat.loading ? <Spinner /> : <LineBuilder products={cat.data || []} lines={lines} setLines={setLines} variant="grn" />}
          <p className="text-xs text-mist">Cost left blank uses the item's current cost. The sale price box is not used on an order.</p>
          <input className="field" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </Modal>

      {/* open order */}
      <Modal open={!!po} onClose={() => setPo(null)} title={po ? `${po.po_no} · ${po.supplier}` : ""} wide
        footer={po && ["open", "partial"].includes(po.status) ? (
          recv ? (
            <div className="flex gap-2">
              <button onClick={() => setRecv(null)} className="btn-quiet focus-ring flex-1">Back</button>
              <button onClick={receive} disabled={busy} className="btn-primary focus-ring flex-1">{busy ? "Posting…" : `Post GRN · ${rs(recvTotal)}`}</button>
            </div>
          ) : (
            <div className="flex gap-2">
              <button onClick={close} className="btn-quiet focus-ring flex-1 text-danger">{po.status === "partial" ? "Close order" : "Cancel order"}</button>
              <button disabled={!shop.own_stock} onClick={() => setRecv({ qty: Object.fromEntries(po.lines.map((l) => [l.product_id, l.remaining])), cost: {}, invoice: "", paid: "", method: "cash" })}
                className="btn-primary focus-ring flex-1">Receive goods</button>
            </div>
          )) : null}>
        {po && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <Pill tone={STATUS[po.status]?.[0]}>{STATUS[po.status]?.[1]}</Pill>
              <span className="text-mist">by {po.created_name} · {longDate(po.created_at)}{po.expected_date ? ` · due ${longDate(po.expected_date)}` : ""}</span>
              {po.note && <span className="text-mist">· {po.note}</span>}
            </div>
            {!shop.own_stock && <p className="rounded-control bg-tint-amber/60 p-3 text-sm text-[#8a5a12]">This shop gets stock from Head Office, so goods are received there.</p>}
            {recv && (
              <div className="grid gap-2 sm:grid-cols-3">
                <input className="field" placeholder="Supplier invoice no." value={recv.invoice} onChange={(e) => setRecv((r) => ({ ...r, invoice: e.target.value }))} />
                <input className="field" inputMode="numeric" placeholder="Paid now (Rs, optional)" value={recv.paid} onChange={(e) => setRecv((r) => ({ ...r, paid: e.target.value }))} />
                <select className="field" value={recv.method} onChange={(e) => setRecv((r) => ({ ...r, method: e.target.value }))}>
                  {PAY.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </div>
            )}
            <div className="max-h-[50vh] overflow-auto rounded-control border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-paper text-left text-xs uppercase tracking-wide text-mist">
                  <tr><th className="px-3 py-2">Item</th><th className="px-3 py-2 text-right">Ordered</th><th className="px-3 py-2 text-right">Received</th><th className="px-3 py-2 text-right">Cost</th>{recv && <th className="px-3 py-2 text-right">Arrived now</th>}</tr>
                </thead>
                <tbody>
                  {po.lines.map((l) => (
                    <tr key={l.product_id} className="border-t border-line/70">
                      <td className="px-3 py-1.5"><span className="block font-semibold text-ink">{l.name}</span><span className="text-xs text-mist">{l.barcode}</span></td>
                      <td className="px-3 py-1.5 text-right tnum">{qty(l.qty)}</td>
                      <td className={`px-3 py-1.5 text-right tnum ${num(l.remaining) ? "text-mist" : "text-ok font-semibold"}`}>{qty(l.received)}</td>
                      <td className="px-3 py-1.5 text-right tnum">
                        {recv ? <input className="h-8 w-20 rounded-lg border border-line text-right tnum" inputMode="numeric" value={recv.cost[l.product_id] ?? l.cost_price}
                          onChange={(e) => setRecv((r) => ({ ...r, cost: { ...r.cost, [l.product_id]: e.target.value } }))} /> : rs(l.cost_price)}
                      </td>
                      {recv && (
                        <td className="px-3 py-1.5 text-right">
                          <input className="h-8 w-16 rounded-lg border border-line text-center font-bold tnum" inputMode="numeric" value={recv.qty[l.product_id] ?? 0}
                            onChange={(e) => setRecv((r) => ({ ...r, qty: { ...r.qty, [l.product_id]: e.target.value } }))} />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!!(po.grns || []).length && (
              <p className="text-sm text-mist">Received on: {po.grns.map((g) => `${g.grn_no} (${qty(g.qty)} pcs, ${rs(g.cost)})`).join(" · ")}</p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
