import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import LineBuilder from "../components/LineBuilder";
import SupplierSelect from "../components/SupplierSelect";
import { Card, PageHead, Empty, ErrorNote } from "../components/ui";
import { Skeleton, Spinner } from "../components/Loader";
import { rs, qty, longDate, timeOf } from "../lib/format";

/** Return to vendor (RTV): stock goes out, and the supplier's balance drops by its cost. */
export default function SupplierReturns() {
  const { shop } = useApp();
  const toast = useToast();
  const sups = useAsync(() => pos.suppliers(shop.branch_id), [shop.branch_id]);
  const cat = useAsync(() => pos.catalogFast(shop.branch_id), [shop.branch_id]);
  const list = useAsync(() => pos.supplierReturns(shop.branch_id), [shop.branch_id]);
  const [sup, setSup] = useState(null);
  const [lines, setLines] = useState([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  async function post() {
    if (!sup) return toast({ type: "error", text: "Choose the supplier from the list" });
    if (!lines.length) return toast({ type: "error", text: "Add the items going back" });
    if (!note.trim()) return toast({ type: "error", text: "Write why the goods are going back" });
    if (!window.confirm(`Send ${qty(lines.reduce((t, l) => t + l.qty, 0))} pieces back to ${sup.name}? Stock will go down.`)) return;
    setBusy(true);
    try {
      const r = await pos.supplierReturn({ branch_id: shop.branch_id, supplier_id: sup.id, note: note.trim(), lines: lines.map((l) => ({ product_id: l.id, qty: l.qty })) });
      toast({ type: "ok", text: `${r.rtv_no} · ${rs(r.total_cost)} off ${sup.name}'s balance (now ${rs(r.balance)})` });
      setSup(null); setLines([]); setNote("");
      list.reload(); cat.reload(); sups.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Return to supplier" subtitle={`${shop.name} · damaged, expired or wrong goods`} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="space-y-3">
          {!shop.own_stock ? (
            <p className="rounded-control bg-tint-amber/60 p-4 text-sm text-[#8a5a12]">This shop gets its stock from Head Office. Send the goods to Head Office, and return them to the supplier from there.</p>
          ) : (
            <>
              <SupplierSelect suppliers={sups.data || []} value={sup} onChange={(s) => setSup(s)} />
              {cat.loading ? <Spinner /> : <LineBuilder products={cat.data || []} lines={lines} setLines={setLines} variant="send" />}
              <p className="text-xs text-mist">Each item is valued at its current cost price.</p>
              <input className="field" placeholder="Reason (required), e.g. expired" value={note} onChange={(e) => setNote(e.target.value)} />
              <button onClick={post} disabled={busy || !lines.length} className="btn-primary focus-ring w-full">{busy ? "Posting…" : "Post return"}</button>
            </>
          )}
        </Card>
        <div>
          <h3 className="mb-2 text-md font-bold text-ink">Past returns</h3>
          {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading ? <Skeleton className="h-32" /> : !(list.data || []).length ? (
            <Card><Empty icon="return" title="No returns yet" hint="Goods sent back to suppliers will show here." /></Card>
          ) : (
            <Card className="!p-0">
              <ul className="divide-y divide-line">
                {list.data.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-x-3 px-4 py-3">
                    <span className="font-bold text-ink">{r.rtv_no}</span>
                    <span className="min-w-0 flex-1 truncate">{r.supplier}</span>
                    <span className="text-sm tnum">{qty(r.total_qty)} pcs · <b>{rs(r.total_cost)}</b></span>
                    <span className="w-full text-xs text-mist">{longDate(r.created_at)}, {timeOf(r.created_at)} · {r.created_name}{r.note ? ` · ${r.note}` : ""}</span>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
