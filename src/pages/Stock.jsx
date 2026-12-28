import { useEffect, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import Pager, { ExportButtons } from "../components/Pager";
import { Card, PageHead, Stat, Empty, ErrorNote } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, rsShort, qty, num, today } from "../lib/format";
import { exportXlsx, exportPdf } from "../lib/exportFile";
import { useDebounced } from "../lib/useDebounced";

const FILTERS = [["all", "All"], ["instock", "In stock"], ["zero", "Zero"], ["minus", "Minus"]];
const COLS = [
  { k: "b", l: "Barcode", t: "text" }, { k: "n", l: "Article", t: "text" }, { k: "d", l: "Department", t: "text" },
  { k: "s", l: "Size", t: "text" }, { k: "c", l: "Colour", t: "text" }, { k: "cost", l: "Cost", t: "rate" },
  { k: "p", l: "Price", t: "rate" }, { k: "q", l: "Stock", t: "qty" },
];

/** Shop stock: only one page of articles is loaded (100 by default); the server searches all 19k. */
export default function Stock() {
  const { shop, has } = useApp();
  const isAdmin = has("stock.cost"); // cost price and cost value
  const canAdjust = has("stock.adjust");
  const toast = useToast();
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState({ offset: 0, limit: 100 });
  useEffect(() => setPage((p) => ({ ...p, offset: 0 })), [q, filter, shop.branch_id]);
  const data = useAsync(() => pos.stockPage(shop.branch_id, q, filter, page.offset, page.limit), [shop.branch_id, q, filter, page.offset, page.limit]);
  const d = data.data;
  const t = d?.totals || {};
  const rows = d?.rows || [];

  const [edit, setEdit] = useState(null);
  const [newQty, setNewQty] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);

  async function saveAdjust() {
    if (!reason.trim()) return toast({ type: "error", text: "Write the reason for the correction" });
    setBusy(true);
    try {
      await pos.adjustStock(shop.branch_id, edit.id, num(newQty), reason.trim());
      toast({ type: "ok", text: `${edit.n} set to ${qty(num(newQty))}` });
      setEdit(null);
      data.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  // Export everything that matches the search and filter, not just this page.
  async function doExport(kind) {
    setExporting(true);
    try {
      const all = [];
      for (let off = 0; ; off += 5000) {
        const r = await pos.stockPage(shop.branch_id, q, filter, off, 5000);
        all.push(...r.rows);
        if (all.length >= r.total || !r.rows.length) break;
      }
      const columns = isAdmin ? COLS : COLS.filter((c) => c.k !== "cost");
      const meta = { title: `Stock — ${shop.name}`, subtitle: `${all.length} articles · ${today()}${q ? ` · search "${q}"` : ""}`, columns, rows: all, file: `Stock ${shop.name} ${today()}` };
      await (kind === "pdf" ? exportPdf(meta) : exportXlsx(meta));
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHead title="Shop stock" subtitle={shop.name}>
        <div className="flex gap-2">
          {has("stock.export") && <ExportButtons busy={exporting} onExcel={() => doExport("xlsx")} onPdf={() => doExport("pdf")} />}
          <button onClick={data.reload} className="btn-quiet focus-ring h-10"><Icon name="refresh" className="h-4 w-4" /> Refresh</button>
        </div>
      </PageHead>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Articles" value={qty(t.articles || 0)} sub={`${qty(t.in_stock || 0)} in stock`} icon="tag" tone="ink" />
        <Stat label="Pieces" value={qty(t.pieces || 0)} icon="box" tone="signal" />
        <Stat label="Stock value" value={rsShort(t.value || 0)} sub={isAdmin ? `cost ${rsShort(t.cost_value || 0)}` : "at sale price"} icon="coins" tone="soft" />
        <Stat label="Minus stock" value={qty(t.minus || 0)} icon="alert" tone="plain" />
      </div>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[240px] flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
          <input className="field pl-10" placeholder="Search article or barcode (searches all articles)" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <div className="inline-flex rounded-control bg-paper p-1 ring-1 ring-line">
          {FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} className={`h-9 rounded-[8px] px-3 text-sm font-semibold ${filter === k ? "bg-white text-ink shadow-card" : "text-mist"}`}>{l}</button>
          ))}
        </div>
      </div>

      {data.error ? (
        <ErrorNote error={data.error} onRetry={data.reload} />
      ) : !d ? (
        <Skeleton className="h-64" />
      ) : (
        <Card className="!p-0">
          <div className="border-b border-line px-4 py-2.5">
            <Pager total={d.total} offset={page.offset} limit={page.limit} busy={data.loading} onChange={(offset, limit) => setPage({ offset, limit })} />
          </div>
          {rows.length === 0 ? (
            <Empty icon="box" title="No articles" hint={q ? "Nothing matches the search." : "Nothing in this filter."} />
          ) : (
            <div className="max-h-[65vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                    <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">#</th>
                    <th className="px-3 py-2.5 font-semibold">Article</th>
                    <th className="hidden px-3 py-2.5 font-semibold sm:table-cell">Barcode</th>
                    {isAdmin && <th className="hidden px-3 py-2.5 text-right font-semibold md:table-cell">Cost</th>}
                    <th className="px-3 py-2.5 text-right font-semibold">Price</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Stock</th>
                    <th className="px-3 py-2.5"></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p, i) => (
                    <tr key={p.id} className="border-b border-line/70 last:border-0 hover:bg-paper/60">
                      <td className="hidden px-3 py-2 text-xs text-mist tnum sm:table-cell">{page.offset + i + 1}</td>
                      <td className="px-3 py-2">
                        <span className="block font-semibold text-ink">{p.n}</span>
                        <span className="text-xs text-mist"><span className="tnum sm:hidden">{p.b} · </span>{[p.d, p.s, p.c].filter(Boolean).join(" · ") || "—"}</span>
                      </td>
                      <td className="hidden px-3 py-2 tnum text-mist sm:table-cell">{p.b}</td>
                      {isAdmin && <td className="hidden px-3 py-2 text-right tnum text-mist md:table-cell">{rs(p.cost)}</td>}
                      <td className="px-3 py-2 text-right tnum">{rs(p.p)}</td>
                      <td className={`px-3 py-2 text-right font-bold tnum ${p.q < 0 ? "text-danger" : +p.q === 0 ? "text-mist" : "text-ink"}`}>{qty(p.q)}</td>
                      <td className="px-3 py-2 text-right">
                        {canAdjust && (
                          <button onClick={() => { setEdit(p); setNewQty(String(p.q)); setReason(""); }} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">Adjust</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? `Adjust — ${edit.n}` : ""}
        footer={<button onClick={saveAdjust} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save correction"}</button>}>
        {edit && (
          <div className="space-y-3">
            <p className="text-sm text-mist">Current stock <b className="text-ink">{qty(edit.q)}</b>. Enter the counted quantity; the difference is logged in the ledger.</p>
            <div><label className="label">Counted quantity</label><input className="field" inputMode="numeric" value={newQty} onChange={(e) => setNewQty(e.target.value)} /></div>
            <div><label className="label">Reason</label><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. stock count correction" /></div>
          </div>
        )}
      </Modal>
    </>
  );
}
