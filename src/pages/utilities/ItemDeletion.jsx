import { useState } from "react";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import { Card, PageHead, Empty, ErrorNote } from "../../components/ui";
import { Skeleton } from "../../components/Loader";
import { rs, longDate } from "../../lib/format";

/**
 * Utilities → Item deletion utility: switch off items nobody uses (no stock in any shop and nothing
 * sold, received or moved for the chosen time). Items are switched off, never erased, so old bills
 * and reports keep their names; they can be switched back on in Products.
 */
export default function ItemDeletion() {
  const { shop } = useApp();
  const toast = useToast();
  const [days, setDays] = useState(180);
  const list = useAsync(() => pos.unusedItems(shop.catalog, days), [shop.catalog, days]);
  const [picked, setPicked] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const rows = list.data || [];

  async function run() {
    if (!window.confirm(`Switch off ${picked.size} item(s)? They disappear from the till and pickers but stay on old bills. You can switch them back on in Products.`)) return;
    setBusy(true);
    try {
      const n = await pos.itemsDeactivate([...picked]);
      toast({ type: "ok", text: `${n} item(s) switched off` });
      setPicked(new Set());
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Item deletion utility" subtitle={`Unused items in ${shop?.catalog}: no stock in any shop and no movement for the time you choose`}>
        {picked.size > 0 && <button onClick={run} disabled={busy} className="btn-primary focus-ring h-10 px-4">{busy ? "Working…" : `Switch off ${picked.size}`}</button>}
      </PageHead>
      <Card className="mb-3 flex flex-wrap items-center gap-3">
        <label className="label !mb-0">No movement for</label>
        <select className="field w-auto" value={days} onChange={(e) => { setDays(Number(e.target.value)); setPicked(new Set()); }}>
          {[90, 180, 365, 730].map((d) => <option key={d} value={d}>{d >= 365 ? `${d / 365} year${d > 365 ? "s" : ""}` : `${d} days`}</option>)}
        </select>
        {rows.length > 0 && (
          <div className="ml-auto flex gap-3 text-sm font-semibold text-signal">
            <button onClick={() => setPicked(new Set(rows.map((r) => r.id)))}>Tick all {rows.length}</button>
            <button onClick={() => setPicked(new Set())}>Untick all</button>
          </div>
        )}
      </Card>
      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Skeleton className="h-60" /> : !rows.length ? (
        <Card><Empty icon="check" title="No unused items" hint="Every active item has stock or recent movement." /></Card>
      ) : (
        <Card className="!p-0">
          <div className="max-h-[560px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper"><tr className="text-left text-xs uppercase text-mist">
                <th className="w-10 px-3 py-2" /><th className="px-3 py-2">Code</th><th className="px-3 py-2">Item</th><th className="hidden px-3 py-2 sm:table-cell">Department</th><th className="px-3 py-2 text-right">Price</th><th className="hidden px-3 py-2 md:table-cell">Added</th>
              </tr></thead>
              <tbody>{rows.slice(0, 2000).map((r) => (
                <tr key={r.id} className="border-t border-line/70">
                  <td className="px-3 py-1.5"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--c-signal))]" checked={picked.has(r.id)} onChange={() => setPicked((s) => { const n = new Set(s); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} /></td>
                  <td className="px-3 py-1.5 text-mist">{r.barcode}</td><td className="px-3 py-1.5 text-ink">{r.name}</td><td className="hidden px-3 py-1.5 text-mist sm:table-cell">{r.department || "—"}</td>
                  <td className="px-3 py-1.5 text-right tnum">{rs(r.retail_price)}</td><td className="hidden px-3 py-1.5 text-mist md:table-cell">{longDate(r.created_at)}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {rows.length > 2000 && <p className="px-3 py-2 text-xs text-mist">Showing 2,000 of {rows.length.toLocaleString()}. Tick all still includes every one.</p>}
        </Card>
      )}
    </>
  );
}
