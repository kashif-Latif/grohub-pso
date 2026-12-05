import { useMemo, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead, Stat, Empty, ErrorNote } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, rsShort, qty, num } from "../lib/format";

export default function Stock() {
  const { shop } = useApp();
  const toast = useToast();
  const cat = useAsync(() => pos.catalog(shop.branch_id), [shop.branch_id]);
  const items = cat.data || [];
  const [query, setQuery] = useState("");
  const [edit, setEdit] = useState(null); // product
  const [newQty, setNewQty] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const totals = useMemo(() => {
    let pieces = 0, value = 0, minus = 0;
    for (const p of items) {
      if (p.q > 0) {
        pieces += num(p.q);
        value += num(p.q) * num(p.p);
      } else if (p.q < 0) minus++;
    }
    return { pieces, value, minus, count: items.length };
  }, [items]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = q ? items.filter((p) => p.n.toLowerCase().includes(q) || String(p.b).includes(q)) : items;
    return list.slice(0, 300);
  }, [query, items]);

  function openAdjust(p) {
    setEdit(p);
    setNewQty(String(p.q));
    setReason("");
  }
  async function saveAdjust() {
    if (!reason.trim()) return toast({ type: "error", text: "Write the reason for the correction" });
    setBusy(true);
    try {
      await pos.adjustStock(shop.branch_id, edit.id, num(newQty), reason.trim());
      toast({ type: "ok", text: `${edit.n} set to ${qty(num(newQty))}` });
      setEdit(null);
      cat.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Shop stock" subtitle={shop.name}>
        <button onClick={cat.reload} className="btn-quiet focus-ring h-10">
          <Icon name="refresh" className="h-4 w-4" /> Refresh
        </button>
      </PageHead>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Articles" value={qty(totals.count)} icon="tag" tone="ink" />
        <Stat label="Pieces" value={qty(totals.pieces)} icon="box" tone="signal" />
        <Stat label="Stock value" value={rsShort(totals.value)} sub="at sale price" icon="coins" tone="soft" />
        <Stat label="Minus stock" value={qty(totals.minus)} icon="alert" tone={totals.minus ? "plain" : "plain"} />
      </div>

      <div className="relative mb-3">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input className="field pl-10" placeholder="Search article or barcode" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {cat.error ? (
        <ErrorNote error={cat.error} onRetry={cat.reload} />
      ) : cat.loading ? (
        <Skeleton className="h-64" />
      ) : shown.length === 0 ? (
        <Card>
          <Empty icon="box" title="No articles" hint="This shop's product list is empty." />
        </Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">Article</th>
                  <th className="px-4 py-3 font-semibold">Barcode</th>
                  <th className="px-4 py-3 text-right font-semibold">Price</th>
                  <th className="px-4 py-3 text-right font-semibold">Stock</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className="border-b border-line/70 last:border-0 hover:bg-paper/60">
                    <td className="px-4 py-3">
                      <span className="block font-semibold text-ink">{p.n}</span>
                      <span className="text-xs text-mist">{[p.d, p.s, p.c].filter(Boolean).join(" · ") || "—"}</span>
                    </td>
                    <td className="px-4 py-3 tnum text-mist">{p.b}</td>
                    <td className="px-4 py-3 text-right tnum">{rs(p.p)}</td>
                    <td className={`px-4 py-3 text-right font-bold tnum ${p.q < 0 ? "text-danger" : p.q === 0 ? "text-mist" : "text-ink"}`}>{qty(p.q)}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => openAdjust(p)} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                        Adjust
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={!!edit}
        onClose={() => setEdit(null)}
        title={edit ? `Adjust — ${edit.n}` : ""}
        footer={
          <button onClick={saveAdjust} disabled={busy} className="btn-primary focus-ring w-full">
            {busy ? "Saving…" : "Save correction"}
          </button>
        }
      >
        {edit && (
          <div className="space-y-3">
            <p className="text-sm text-mist">
              Current stock <b className="text-ink">{qty(edit.q)}</b>. Enter the counted quantity; the difference is logged in the ledger.
            </p>
            <div>
              <label className="label">Counted quantity</label>
              <input className="field" inputMode="numeric" value={newQty} onChange={(e) => setNewQty(e.target.value)} />
            </div>
            <div>
              <label className="label">Reason</label>
              <input className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. stock count correction" />
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
