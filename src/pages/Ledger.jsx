import { useMemo, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { qty, timeOf, longDate } from "../lib/format";

const KIND = {
  grn: { label: "GRN in", tone: "ok" },
  sale: { label: "Sale", tone: "signal" },
  return: { label: "Return", tone: "warn" },
  transfer_out: { label: "Sent out", tone: "warn" },
  transfer_in: { label: "Received", tone: "ok" },
  adjust: { label: "Adjust", tone: "plain" },
};

export default function Ledger() {
  const { shop } = useApp();
  const moves = useAsync(() => pos.ledger(shop.branch_id, 300), [shop.branch_id]);
  const cat = useAsync(() => pos.catalog(shop.branch_id), [shop.branch_id]);
  const [query, setQuery] = useState("");

  const names = useMemo(() => {
    const m = new Map();
    (cat.data || []).forEach((p) => m.set(p.id, { n: p.n, b: p.b }));
    return m;
  }, [cat.data]);

  const rows = useMemo(() => {
    const list = (moves.data || []).map((r) => ({ ...r, prod: names.get(r.product_id) }));
    const q = query.trim().toLowerCase();
    return q ? list.filter((r) => (r.prod?.n || "").toLowerCase().includes(q) || String(r.prod?.b || "").includes(q) || (r.ref || "").toLowerCase().includes(q)) : list;
  }, [moves.data, names, query]);

  return (
    <>
      <PageHead title="Stock ledger" subtitle={`${shop.name} · last 300 movements`}>
        <button onClick={moves.reload} className="btn-quiet focus-ring h-10">
          <Icon name="refresh" className="h-4 w-4" /> Refresh
        </button>
      </PageHead>

      <div className="relative mb-3">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input className="field pl-10" placeholder="Search article, barcode or reference" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {moves.error ? (
        <ErrorNote error={moves.error} onRetry={moves.reload} />
      ) : moves.loading ? (
        <Skeleton className="h-64" />
      ) : rows.length === 0 ? (
        <Card>
          <Empty icon="grid" title="No movements" hint="Stock in, sales, transfers and corrections will appear here." />
        </Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">When</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Article</th>
                  <th className="px-4 py-3 text-right font-semibold">Qty</th>
                  <th className="px-4 py-3 font-semibold">Ref</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const k = KIND[r.kind] || { label: r.kind, tone: "plain" };
                  return (
                    <tr key={r.id} className="border-b border-line/70 last:border-0 hover:bg-paper/60">
                      <td className="whitespace-nowrap px-4 py-3 text-mist">{longDate(r.created_at.slice(0, 10))}<span className="ml-1 text-xs">{timeOf(r.created_at)}</span></td>
                      <td className="px-4 py-3"><Pill tone={k.tone}>{k.label}</Pill></td>
                      <td className="px-4 py-3">
                        <span className="block font-semibold text-ink">{r.prod?.n || `#${r.product_id}`}</span>
                        <span className="text-xs text-mist">{r.prod?.b}</span>
                      </td>
                      <td className={`px-4 py-3 text-right font-bold tnum ${r.qty < 0 ? "text-danger" : "text-ok"}`}>{r.qty > 0 ? "+" : ""}{qty(r.qty)}</td>
                      <td className="px-4 py-3 text-mist">{r.ref || r.note || "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  );
}
