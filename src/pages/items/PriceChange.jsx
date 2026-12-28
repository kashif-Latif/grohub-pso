import { useEffect, useMemo, useState } from "react";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useDebounced } from "../../lib/useDebounced";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import Modal from "../../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Tabs } from "../../components/ui";
import { Skeleton } from "../../components/Loader";
import { rs, longDate, timeOf } from "../../lib/format";

const roundTo = (v, step) => (step ? Math.round(v / step) * step : Math.round(v * 100) / 100);

/**
 * Items → Change item retail price / cost price (Nimbus has both). Filter by department or search,
 * type new prices or change them all by a percentage, then save. Every change is kept in the price history.
 */
export default function PriceChange() {
  const { shop, has } = useApp();
  const toast = useToast();
  const kinds = [["retail", "Retail (sale) price"], ["cost", "Cost price"]].filter(([k]) => has(k === "retail" ? "price.retail" : "price.cost"));
  const [kind, setKind] = useState(kinds[0]?.[0] || "retail");
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 300);
  const [dept, setDept] = useState("");
  const depts = useAsync(() => pos.mastersList("department"), []);
  const list = useAsync(() => pos.priceList(shop.catalog, dq, dept, 0, 1000), [shop.catalog, dq, dept]);
  const [edits, setEdits] = useState({});
  const [pct, setPct] = useState("");
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(null);
  const field = kind === "retail" ? "retail_price" : "cost_price";
  const rows = list.data?.rows || [];
  useEffect(() => setEdits({}), [kind]);

  const changed = useMemo(() => Object.entries(edits).filter(([id, v]) => {
    const r = rows.find((x) => String(x.id) === id);
    return r && v !== "" && Number(v) !== Number(r[field]);
  }), [edits, rows, field]);

  function applyPct() {
    const p = Number(pct);
    if (!p) return;
    const next = {};
    for (const r of rows) next[r.id] = String(roundTo(Number(r[field] || 0) * (1 + p / 100), step));
    setEdits(next);
  }
  async function save() {
    if (!window.confirm(`Change the ${kind === "retail" ? "sale" : "cost"} price of ${changed.length} item(s)?`)) return;
    setBusy(true);
    try {
      const n = await pos.priceChange(kind, changed.map(([id, v]) => ({ id: Number(id), price: Number(v) })));
      toast({ type: "ok", text: `${n} price(s) changed. Tills get them on their next item reload.` });
      setEdits({});
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function showHistory(r) {
    setHistory({ item: r, rows: null });
    try { setHistory({ item: r, rows: await pos.priceHistory(r.id) }); } catch (e) { toast({ type: "error", text: e.message }); setHistory(null); }
  }

  return (
    <>
      <PageHead title="Change prices" subtitle={`Change prices in ${shop?.catalog} one by one or all at once. Every change is kept in the price history.`}>
        {changed.length > 0 && <button onClick={save} disabled={busy} className="btn-primary focus-ring h-10 px-4"><Icon name="check" className="h-4 w-4" /> {busy ? "Saving…" : `Save ${changed.length} change(s)`}</button>}
      </PageHead>
      {kinds.length > 1 && <Tabs tabs={kinds} value={kind} onChange={setKind} />}

      <Card className="mb-3 grid gap-3 md:grid-cols-[1fr_220px]">
        <div className="relative">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
          <input className="field pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by name or code" />
        </div>
        <select className="field" value={dept} onChange={(e) => setDept(e.target.value)}>
          <option value="">All departments</option>
          {(depts.data || []).map((d) => <option key={d.id} value={d.name}>{d.name}</option>)}
        </select>
        <div className="flex flex-wrap items-end gap-2 md:col-span-2">
          <div><span className="label">Change all shown by %</span><input className="field w-32" type="number" value={pct} onChange={(e) => setPct(e.target.value)} placeholder="e.g. 10 or -5" /></div>
          <div><span className="label">Round to</span>
            <select className="field w-36" value={step} onChange={(e) => setStep(Number(e.target.value))}>
              <option value={0}>No rounding</option><option value={1}>Rs 1</option><option value={5}>Rs 5</option><option value={10}>Rs 10</option><option value={50}>Rs 50</option>
            </select>
          </div>
          <button onClick={applyPct} disabled={!Number(pct) || !rows.length} className="btn-quiet focus-ring">Apply to {rows.length} item(s)</button>
          {Object.keys(edits).length > 0 && <button onClick={() => setEdits({})} className="btn-quiet focus-ring text-danger">Undo all</button>}
        </div>
      </Card>

      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Skeleton className="h-60" /> : !rows.length ? (
        <Card><Empty icon="search" title="No items found" /></Card>
      ) : (
        <Card className="!p-0">
          <div className="max-h-[600px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-[1] bg-paper"><tr className="text-left text-xs uppercase text-mist">
                <th className="px-3 py-2">Item</th><th className="hidden px-3 py-2 md:table-cell">Department</th>
                {kind === "retail" && rows[0]?.cost_price != null && <th className="hidden px-3 py-2 text-right sm:table-cell">Cost</th>}
                <th className="px-3 py-2 text-right">Now</th><th className="px-3 py-2 text-right">New</th><th className="w-10 px-2 py-2" />
              </tr></thead>
              <tbody>{rows.map((r) => {
                const v = edits[r.id] ?? "";
                const diff = v !== "" && Number(v) !== Number(r[field]);
                return (
                  <tr key={r.id} className={`border-t border-line/70 ${diff ? "bg-signal-soft/50" : ""}`}>
                    <td className="px-3 py-1.5"><span className="text-ink">{r.name}</span><span className="block text-xs text-mist">{r.barcode}{r.size ? ` · ${r.size}` : ""}{r.color ? ` · ${r.color}` : ""}</span></td>
                    <td className="hidden px-3 py-1.5 text-mist md:table-cell">{r.department || "—"}</td>
                    {kind === "retail" && r.cost_price != null && <td className="hidden px-3 py-1.5 text-right tnum text-mist sm:table-cell">{rs(r.cost_price)}</td>}
                    <td className="px-3 py-1.5 text-right tnum">{rs(r[field])}</td>
                    <td className="px-3 py-1.5 text-right">
                      <input className={`field h-9 w-24 text-right tnum ${diff ? "border-signal" : ""}`} inputMode="decimal" value={v} placeholder={String(Number(r[field] || 0))}
                        onChange={(e) => setEdits((x) => ({ ...x, [r.id]: e.target.value.replace(/[^0-9.]/g, "") }))} />
                    </td>
                    <td className="px-2 py-1.5"><button onClick={() => showHistory(r)} title="Price history" className="rounded-lg p-1.5 text-mist hover:bg-paper hover:text-ink"><Icon name="clock" className="h-4 w-4" /></button></td>
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {list.data?.total > rows.length && <p className="px-3 py-2 text-xs text-mist">Showing {rows.length.toLocaleString()} of {list.data.total.toLocaleString()}. Search or choose a department to narrow it.</p>}
        </Card>
      )}

      <Modal open={!!history} onClose={() => setHistory(null)} title={history ? `Price history — ${history.item.name}` : ""}>
        {history && (history.rows == null ? <Skeleton className="h-24" /> : !history.rows.length ? <p className="text-sm text-mist">No price changes recorded yet.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-mist"><th className="py-1.5">When</th><th>Price</th><th className="text-right">From</th><th className="text-right">To</th></tr></thead>
            <tbody>{history.rows.map((h) => (
              <tr key={h.id} className="border-t border-line/70">
                <td className="py-1.5 text-mist">{longDate(h.changed_at)}, {timeOf(h.changed_at)}<span className="block text-xs">{h.changed_name}</span></td>
                <td>{h.kind === "retail" ? "Sale" : "Cost"}</td>
                <td className="text-right tnum">{rs(h.old_price)}</td><td className="text-right tnum font-semibold">{rs(h.new_price)}</td>
              </tr>
            ))}</tbody>
          </table>
        ))}
      </Modal>
    </>
  );
}
