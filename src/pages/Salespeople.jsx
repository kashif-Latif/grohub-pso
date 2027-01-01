import { useState } from "react";
import DateRangeCalendar, { rangeDates } from "../components/DateRangeCalendar";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, qty, today } from "../lib/format";

const monthStart = () => today().slice(0, 8) + "01";

/** Salespeople for this shop, and how much each one sold (Nimbus C-02 Salesperson Report). */
export default function Salespeople() {
  const { shop, has } = useApp();
  const isAdmin = has("salespeople.save");
  const toast = useToast();
  const people = useAsync(() => pos.salespeople(shop.branch_id, true), [shop.branch_id]);
  const [preset, setPreset] = useState("month");
  const [cf, setCf] = useState(monthStart());
  const [ct, setCt] = useState(today());
  const [tf, setTf] = useState("");
  const [tt, setTt] = useState("");
  const [from, to] = rangeDates(preset, cf, ct);
  const rep = useAsync(() => pos.salespersonReport(shop.branch_id, from, to, tf, tt), [shop.branch_id, from, to, tf, tt]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(p) {
    setBusy(true);
    try {
      await pos.saveSalesperson({ branch_id: shop.branch_id, ...p });
      toast({ type: "ok", text: "Saved" });
      setName("");
      people.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  function rename(p) {
    const n = window.prompt("New name", p.name);
    if (n && n.trim() && n.trim() !== p.name) save({ id: p.id, name: n.trim() });
  }

  const rows = rep.data || [];
  const tot = rows.reduce((t, r) => ({ net: t.net + +r.net, bills: t.bills + +r.bills }), { net: 0, bills: 0 });

  return (
    <>
      <PageHead title="Salespeople" subtitle={`${shop.name} · who sold what`} />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_1fr]">
        <Card className="space-y-3">
          <h3 className="text-md font-bold text-ink">People in this shop</h3>
          {isAdmin && (
            <div className="flex gap-2">
              <input className="field" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
              <button onClick={() => name.trim() && save({ name: name.trim() })} disabled={busy || !name.trim()} className="btn-primary focus-ring px-4"><Icon name="plus" className="h-4 w-4" /></button>
            </div>
          )}
          {people.error ? <ErrorNote error={people.error} onRetry={people.reload} /> : people.loading ? <Skeleton className="h-24" /> : !(people.data || []).length ? (
            <Empty icon="user" title="No salespeople" hint="Add the people who sell in this shop." />
          ) : (
            <ul className="divide-y divide-line">
              {people.data.map((p) => (
                <li key={p.id} className="flex items-center gap-2 py-2">
                  <span className={`min-w-0 flex-1 truncate font-semibold ${p.active ? "text-ink" : "text-mist line-through"}`}>{p.name}</span>
                  {isAdmin && (
                    <>
                      <button onClick={() => rename(p)} className="text-mist hover:text-ink" aria-label="Rename"><Icon name="edit" className="h-4 w-4" /></button>
                      <button onClick={() => save({ id: p.id, name: p.name, active: !p.active })} className="text-xs font-semibold text-signal hover:underline">{p.active ? "Disable" : "Enable"}</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-mist">The cashier picks the salesperson on New sale; the choice stays until changed.</p>
        </Card>

        <Card className="!p-0">
          <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
            <h3 className="mr-auto text-md font-bold text-ink">Sales by salesperson</h3>
            <DateRangeCalendar preset={preset} setPreset={setPreset} cf={cf} setCf={setCf} ct={ct} setCt={setCt} tf={tf} setTf={setTf} tt={tt} setTt={setTt} />
          </div>
          {rep.error ? <div className="p-4"><ErrorNote error={rep.error} onRetry={rep.reload} /></div> : rep.loading ? <div className="p-4"><Skeleton className="h-32" /></div> : !rows.length ? (
            <Empty icon="chart" title="No sales in these dates" />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-paper text-left text-xs uppercase tracking-wide text-mist">
                  <tr><th className="px-4 py-2">Salesperson</th><th className="px-3 py-2 text-right">Bills</th><th className="px-3 py-2 text-right">Items</th><th className="px-3 py-2 text-right">Sales</th><th className="px-3 py-2 text-right">Returns</th><th className="px-3 py-2 text-right">Net</th><th className="px-3 py-2 text-right">Avg bill</th><th className="px-3 py-2 text-right">Share</th></tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.name} className="border-t border-line/70">
                      <td className="px-4 py-2 font-semibold text-ink">{r.name === "Not selected" ? <Pill>Not selected</Pill> : r.name}</td>
                      <td className="px-3 py-2 text-right tnum">{qty(r.bills)}</td>
                      <td className="px-3 py-2 text-right tnum">{qty(r.items)}</td>
                      <td className="px-3 py-2 text-right tnum">{rs(r.sales)}</td>
                      <td className="px-3 py-2 text-right tnum text-danger">{+r.returned ? `−${rs(r.returned)}` : "—"}</td>
                      <td className="px-3 py-2 text-right font-bold tnum">{rs(r.net)}</td>
                      <td className="px-3 py-2 text-right tnum">{rs(r.avg_bill)}</td>
                      <td className="px-3 py-2 text-right tnum">{tot.net ? Math.round((+r.net / tot.net) * 100) : 0}%</td>
                    </tr>
                  ))}
                  <tr className="border-t-2 border-line font-bold"><td className="px-4 py-2">Total</td><td className="px-3 py-2 text-right tnum">{qty(tot.bills)}</td><td colSpan={3} /><td className="px-3 py-2 text-right tnum">{rs(tot.net)}</td><td colSpan={2} /></tr>
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
