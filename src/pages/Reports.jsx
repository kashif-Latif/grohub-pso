import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import * as pos from "../lib/pos";
import { Card, PageHead, Stat, ErrorNote, Empty } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, rsShort, qty, num, dayMonth, today } from "../lib/format";

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

export default function Reports() {
  const { shop } = useApp();
  const [from, setFrom] = useState(monthStart());
  const [to, setTo] = useState(today());
  const q = useAsync(() => pos.report(shop.branch_id, from, to), [shop.branch_id, from, to]);
  const r = q.data;
  const days = r?.days || [];
  const maxNet = Math.max(1, ...days.map((d) => num(d.net)));

  return (
    <>
      <PageHead title="Reports" subtitle={shop.name}>
        <div className="flex items-center gap-2">
          <input type="date" className="field h-10 w-auto" max={to} value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-mist">→</span>
          <input type="date" className="field h-10 w-auto" max={today()} value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
      </PageHead>

      {q.error ? (
        <ErrorNote error={q.error} onRetry={q.reload} />
      ) : q.loading || !r ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="space-y-5">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Stat label="Net sales" value={rsShort(r.totals.net)} icon="coins" tone="signal" />
            <Stat label="Profit" value={rsShort(r.profit)} icon="chart" tone="ok" />
            <Stat label="Bills" value={qty(r.totals.bills)} sub={`${qty(r.totals.returns)} returns`} icon="cart" tone="ink" />
            <Stat label="Discount" value={rsShort(r.totals.discount)} icon="percent" tone="plain" />
            <Stat label="Expenses" value={rsShort(r.expenses)} icon="wallet" tone="plain" />
            <Stat label="Commission" value={rsShort(r.totals.commission)} icon="tag" tone="plain" />
          </div>

          <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,340px)]">
            <Card>
              <h3 className="mb-3 text-md font-bold text-ink">Daily net sales</h3>
              {days.length === 0 ? (
                <Empty icon="chart" title="No sales in this range" />
              ) : (
                <ul className="space-y-2">
                  {days.map((d) => (
                    <li key={d.date} className="flex items-center gap-3">
                      <span className="w-14 shrink-0 text-xs text-mist">{dayMonth(d.date)}</span>
                      <span className="relative h-6 flex-1 overflow-hidden rounded-md bg-paper">
                        <span className="absolute inset-y-0 left-0 rounded-md bg-gradient-to-r from-signal-bright to-signal" style={{ width: `${(num(d.net) / maxNet) * 100}%` }} />
                      </span>
                      <span className="w-20 shrink-0 text-right text-sm font-semibold tnum text-ink">{rsShort(d.net)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card>
              <h3 className="mb-3 text-md font-bold text-ink">Payment mix</h3>
              <div className="space-y-1.5 text-base">
                <Line k="Cash" v={rs(r.totals.cash)} />
                <Line k="Card" v={rs(r.totals.card)} />
                <Line k="JazzCash" v={rs(r.totals.jazzcash)} />
                <Line k="Credit" v={rs(r.totals.credit)} />
              </div>
              <h3 className="mb-2 mt-5 text-md font-bold text-ink">Stock now</h3>
              <div className="space-y-1.5 text-base">
                <Line k="Pieces" v={qty(r.stock.pieces)} />
                <Line k="Cost value" v={rs(r.stock.cost_value)} />
                <Line k="Sale value" v={rs(r.stock.sale_value)} />
                {r.stock.negative > 0 && <Line k="Minus items" v={qty(r.stock.negative)} danger />}
              </div>
            </Card>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card className="!p-0">
              <h3 className="px-4 pt-4 text-md font-bold text-ink">By department</h3>
              <Table rows={r.departments} cols={[["name", "Department"], ["qty", "Qty", true], ["net", "Net", true, true]]} />
            </Card>
            <Card className="!p-0">
              <h3 className="px-4 pt-4 text-md font-bold text-ink">Top sellers</h3>
              <Table rows={r.top} cols={[["name", "Article"], ["qty", "Qty", true], ["net", "Net", true, true]]} />
            </Card>
          </div>
        </div>
      )}
    </>
  );
}

function Line({ k, v, danger }) {
  return (
    <div className="flex justify-between">
      <span className="text-mist">{k}</span>
      <span className={`font-semibold tnum ${danger ? "text-danger" : "text-ink"}`}>{v}</span>
    </div>
  );
}
function Table({ rows, cols }) {
  if (!rows || rows.length === 0) return <div className="px-4 pb-4 pt-2 text-sm text-mist">No data.</div>;
  return (
    <div className="mt-2 overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-y border-line text-left text-xs uppercase tracking-wide text-mist">
            {cols.map(([k, label, right]) => (
              <th key={k} className={`px-4 py-2.5 font-semibold ${right ? "text-right" : ""}`}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} className="border-b border-line/70 last:border-0">
              {cols.map(([k, , right, money]) => (
                <td key={k} className={`px-4 py-2.5 ${right ? "text-right tnum" : "font-medium text-ink"} ${money ? "font-semibold" : ""}`}>
                  {money ? rs(row[k]) : right ? qty(row[k]) : row[k]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
