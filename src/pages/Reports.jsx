import { useEffect, useState } from "react";
import DateRangeCalendar, { rangeDates, clock } from "../components/DateRangeCalendar";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import * as pos from "../lib/pos";
import { Card, PageHead, Stat, ErrorNote, Empty } from "../components/ui";
import { useToast } from "../components/Toast";
import { ExportButtons } from "../components/Pager";
import { exportXlsx, exportPdf, totalsOf } from "../lib/exportFile";
import { Skeleton } from "../components/Loader";
import { rs, rsShort, qty, num, dayMonth, today, longDate } from "../lib/format";

function monthStart() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}

function Summary({ from, to, tf, tt }) {
  const { shop, has } = useApp();
  const q = useAsync(() => pos.report(shop.branch_id, from, to, tf, tt), [shop.branch_id, from, to, tf, tt]);
  const r = q.data;
  const days = r?.days || [];
  const maxNet = Math.max(1, ...days.map((d) => num(d.net)));

  return (
    <>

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

/* ---------------- Nimbus-style report list ---------------- */
const GROUPS = [
  { label: "Summary", items: [["summary", "Sales summary"]] },
  { label: "A · Accounts", items: [["a02_customer_ledger", "A-02 Customer ledger"], ["a03_supplier_ledger", "A-03 Supplier ledger"], ["a06_parties", "A-06 Receivable & payable"]] },
  { label: "B · Audit", items: [["b02_discount", "B-02 Discount audit"], ["g02_fbr", "G-02 FBR sync status"]] },
  { label: "C · Sales", items: [["c01_receipts", "C-01 Store sales (receipts)"], ["c01_items", "C-01 Store sales (items)"], ["c02_salesperson", "C-02 Salesperson wise"], ["c03_margin", "C-03 Profit margin (item wise)"], ["c04_stores", "C-04 Store wise summary"]] },
  { label: "D · Stock", items: [["d01_inventory", "D-01 Inventory snapshot"], ["d06_department", "D-06 Department wise stock value"], ["p04_movement", "P-04 Item movement"]] },
  { label: "F · Purchase", items: [["f01_purchase", "F-01 Purchase (GRN)"], ["f02_rtv", "F-02 Returns to supplier"]] },
  { label: "X · Cash", items: [["x01_expenses", "Expenses"], ["x02_closings", "Day closings"]] },
];
const NAME = Object.fromEntries(GROUPS.flatMap((g) => g.items));
const NO_DATES = new Set(["d01_inventory", "d06_department", "a06_parties"]);
const SHOW = 1000;

function fmt(c, v) {
  if (v == null || v === "") return "—";
  if (c.t === "money" || c.t === "rate") return rs(v);
  if (c.t === "qty") return qty(v);
  if (c.t === "pct") return `${v}%`;
  if (c.t === "date") return longDate(String(v).slice(0, 10));
  return String(v);
}

export default function Reports() {
  const { shop, has } = useApp();
  const toast = useToast();
  const [code, setCode] = useState(() => { try { return new URLSearchParams(window.location.search).get("code") || "summary"; } catch { return "summary"; } });
  // Hub-style calendar with optional times (10:00 AM to 6:00 PM, or one day 9:00 AM to another day 10:00 PM).
  const [preset, setPreset] = useState("month");
  const [cf, setCf] = useState(monthStart());
  const [ct, setCt] = useState(today());
  const [tf, setTf] = useState("");
  const [tt, setTt] = useState("");
  const [from, to] = rangeDates(preset, cf, ct);
  const [pay, setPay] = useState("");
  const [stock, setStock] = useState("nonzero");
  const [exporting, setExporting] = useState(false);
  const [filter, setFilter] = useState("");
  useEffect(() => setFilter(""), [code]);
  const q = useAsync(
    () => (code === "summary" ? Promise.resolve(null) : pos.reportData(shop.branch_id, code, from, to, { pay, stock, ...(tf || tt ? { from_time: tf || null, to_time: tt || null } : {}) })),
    [shop.branch_id, code, from, to, tf, tt, pay, stock],
  );
  const r = q.data;
  const cols = r?.columns || [];
  const all = r?.rows || [];
  const f = filter.trim().toLowerCase();
  const rows = f ? all.filter((x) => cols.some((c) => c.t === "text" && String(x[c.k] ?? "").toLowerCase().includes(f))) : all;
  const tot = totalsOf(cols, rows);

  async function doExport(kind) {
    if (!r) return;
    setExporting(true);
    try {
      const meta = {
        title: `${NAME[code]} — ${shop.name}`,
        subtitle: NO_DATES.has(code) ? `As of ${longDate(today())}` : `${longDate(from)} to ${longDate(to)}${tf || tt ? `, ${tf ? clock(tf) : "start"} to ${tt ? clock(tt) : "end"}` : ""}${pay ? ` · ${pay}` : ""}`,
        columns: cols, rows, file: `${NAME[code]} ${shop.name} ${from} to ${to}`,
      };
      await (kind === "pdf" ? exportPdf(meta) : exportXlsx(meta));
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHead title="Reports" subtitle={`${shop.name} · ${NAME[code]}`}>
        <div className="flex flex-wrap items-center gap-2">
          {!NO_DATES.has(code) && (
            <>
              <DateRangeCalendar preset={preset} setPreset={setPreset} cf={cf} setCf={setCf} ct={ct} setCt={setCt} tf={tf} setTf={setTf} tt={tt} setTt={setTt} />
            </>
          )}
          {code !== "summary" && has("reports.export") && <ExportButtons busy={exporting || !r} onExcel={() => doExport("xlsx")} onPdf={() => doExport("pdf")} />}
        </div>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)]">
        <select className="field lg:hidden" value={code} onChange={(e) => setCode(e.target.value)} aria-label="Report">
          {GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.items.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
            </optgroup>
          ))}
        </select>
        <Card className="hidden h-fit space-y-3 !p-3 lg:block">
          {GROUPS.map((g) => (
            <div key={g.label}>
              <p className="px-2 text-xs font-semibold uppercase tracking-wide text-mist">{g.label}</p>
              {g.items.map(([k, l]) => (
                <button key={k} onClick={() => setCode(k)} className={`block w-full rounded-lg px-2 py-1.5 text-left text-sm ${code === k ? "bg-signal-soft font-semibold text-signal" : "text-ink hover:bg-paper"}`}>{l}</button>
              ))}
            </div>
          ))}
        </Card>

        <div className="min-w-0">
          {code === "summary" ? (
            <Summary from={from} to={to} tf={tf} tt={tt} />
          ) : (
            <>
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <input className="field h-10 max-w-xs" placeholder="Filter rows (name, bill, barcode…)" value={filter} onChange={(e) => setFilter(e.target.value)} />
                {code === "c01_receipts" && (
                  <select className="field h-10 w-auto" value={pay} onChange={(e) => setPay(e.target.value)}>
                    <option value="">All payment types</option><option value="cash">Cash</option><option value="card">Card</option>
                    <option value="jazzcash">JazzCash</option><option value="credit">Credit</option>
                  </select>
                )}
                {code === "d01_inventory" && (
                  <select className="field h-10 w-auto" value={stock} onChange={(e) => setStock(e.target.value)}>
                    <option value="nonzero">Articles with stock (+ or −)</option><option value="all">All articles</option>
                  </select>
                )}
                <span className="text-sm text-mist">{q.loading ? "Loading…" : `${rows.length.toLocaleString("en-PK")} rows`}</span>
              </div>
              {q.error ? (
                <ErrorNote error={q.error} onRetry={q.reload} />
              ) : !r ? (
                <Skeleton className="h-64" />
              ) : rows.length === 0 ? (
                <Card><Empty icon="chart" title="Nothing to show" hint="Change the dates or filter." /></Card>
              ) : (
                <Card className="!p-0">
                  <div className="max-h-[68vh] overflow-auto">
                    <table className="sticky-first w-full whitespace-nowrap text-sm">
                      <thead className="sticky top-0 z-10 bg-white">
                        <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                          {cols.map((c) => <th key={c.k} className={`whitespace-nowrap px-3 py-2.5 font-semibold ${c.t === "text" || c.t === "date" ? "" : "text-right"}`}>{c.l}</th>)}
                        </tr>
                      </thead>
                      <tbody>
                        {rows.slice(0, SHOW).map((x, i) => (
                          <tr key={i} className="border-b border-line/70 hover:bg-paper/60">
                            {cols.map((c) => (
                              <td key={c.k} className={`px-3 py-2 ${c.t === "text" ? "text-ink" : c.t === "date" ? "whitespace-nowrap text-mist" : "text-right tnum"} ${(c.t === "money" || c.t === "rate") && num(x[c.k]) < 0 ? "text-danger" : ""}`}>{fmt(c, x[c.k])}</td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                      {Object.keys(tot).length > 0 && (
                        <tfoot className="sticky bottom-0 bg-paper font-bold">
                          <tr>{cols.map((c, i) => <td key={c.k} className={`px-3 py-2 ${c.t === "text" || c.t === "date" ? "" : "text-right tnum"}`}>{i === 0 ? "Total" : c.k in tot ? fmt(c, tot[c.k]) : ""}</td>)}</tr>
                        </tfoot>
                      )}
                    </table>
                  </div>
                  {rows.length > SHOW && <p className="border-t border-line px-4 py-2 text-xs text-mist">Showing the first {SHOW.toLocaleString("en-PK")} rows on screen. Excel and PDF include all {rows.length.toLocaleString("en-PK")}.</p>}
                </Card>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
}
