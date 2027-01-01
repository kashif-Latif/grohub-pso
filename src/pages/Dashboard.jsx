import { Link } from "react-router-dom";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import * as pos from "../lib/pos";
import { QUICK_ACTIONS, allowed } from "../config/nav";
import Icon from "../components/Icon";
import { Card, Stat, Pill, ErrorNote } from "../components/ui";
import { Donut, TrendBars, useCountUp } from "../components/Charts";
import { Skeleton } from "../components/Loader";
import { rs, rsShort, qty, longDate } from "../lib/format";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

/** Nimbus dashboard tile, in glass: icon on a glossy chip with its reflection underneath. */
function QuickTile({ a, i }) {
  return (
    <Link to={a.to} className="card mirror mirror-once lift press group flex flex-col items-center justify-center gap-2 px-2 pb-4 pt-5 text-center focus-ring" style={{ "--d": `${0.15 + i * 0.05}s` }}>
      <span className={`facet reflect flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br text-snow shadow-card transition-transform duration-300 group-hover:scale-110 ${a.chip}`}>
        <Icon name={a.icon} className="h-6 w-6" />
      </span>
      <span className="mt-2 block text-sm font-bold leading-tight text-ink">{a.title}</span>
      <span className="block text-xs leading-tight text-mist">{a.hint}</span>
    </Link>
  );
}

/** KPI card like Nimbus (icon, big number, caption) with a count-up and a coloured base line. */
function Kpi({ label, value, money = false, icon, color, sub }) {
  const n = useCountUp(value);
  return (
    <div className="card mirror lift relative flex min-w-0 flex-col items-center overflow-hidden px-2 pb-4 pt-4 text-center">
      <span className="facet reflect flex h-10 w-10 items-center justify-center rounded-xl text-snow" style={{ background: color }}>
        <Icon name={icon} className="h-5 w-5" />
      </span>
      <span className="mt-4 block max-w-full truncate text-lg font-extrabold tnum text-ink">{money ? rs(n) : Math.round(n).toLocaleString("en-PK")}</span>
      <span className="block text-xs font-semibold text-mist">{label}</span>
      {sub && <span className="block text-xs text-mist">{sub}</span>}
      <span className="absolute inset-x-0 bottom-0 h-1" style={{ background: color }} />
    </div>
  );
}

export default function Dashboard() {
  const { shop, isAdmin, has } = useApp();
  const d = useAsync(() => pos.day(shop.branch_id), [shop.branch_id]);
  const dash = useAsync(() => pos.dashboard(shop.branch_id), [shop.branch_id]);
  const ov = useAsync(() => (isAdmin ? pos.overview() : Promise.resolve(null)), [isAdmin]);
  const v = d.data || {};
  const g = dash.data || {};
  const refresh = () => { d.reload(); dash.reload(); if (isAdmin) ov.reload(); };

  return (
    <>
      <div className="rise mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-signal">{greeting()}</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-[-0.02em] text-ink">{shop.name}</h1>
          <p className="text-sm text-mist">{longDate(v.date || new Date().toLocaleDateString("en-CA"))}</p>
        </div>
        <button onClick={refresh} className="btn-quiet focus-ring h-10 px-3 text-sm">
          <Icon name="refresh" className={`h-4 w-4 ${dash.loading || d.loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      <div className="stagger mb-6 grid grid-cols-3 gap-2.5 sm:grid-cols-5 sm:gap-3">
        {QUICK_ACTIONS.filter((a) => allowed(a, has)).map((a, i) => <QuickTile key={a.key} a={a} i={i} />)}
      </div>

      {dash.error ? (
        <ErrorNote error={dash.error} onRetry={dash.reload} />
      ) : dash.loading && !dash.data ? (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">{Array.from({ length: 7 }).map((_, i) => <Skeleton key={i} className="h-[132px]" />)}</div>
      ) : g.figures ? (
        <>
          <div className="stagger mb-6 grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-7">
            <Kpi label="Yesterday's sale" value={g.yesterday?.net} money icon="coins" color="linear-gradient(135deg,#b45309,#78350f)" />
            <Kpi label="Receipt count" value={g.yesterday?.receipts} icon="ledger" color="linear-gradient(135deg,#a16207,#713f12)" />
            <Kpi label="Today's sale" value={g.today?.net} money icon="coins" color="linear-gradient(135deg,#38bdf8,#0284c7)" />
            <Kpi label="Receipt count" value={g.today?.receipts} icon="ledger" color="linear-gradient(135deg,#22d3ee,#0891b2)" />
            <Kpi label="Net payable" value={g.payable} money icon="truck" color="linear-gradient(135deg,#8b5cf6,#5b21b6)" sub="owed to suppliers" />
            <Kpi label="Net receivable" value={g.receivable} money icon="user" color="linear-gradient(135deg,#ec4899,#be185d)" sub="customers owe" />
            <Kpi label="Items count" value={g.items} icon="tag" color="linear-gradient(135deg,#22c55e,#15803d)" sub={`${Number(g.in_stock || 0).toLocaleString("en-PK")} in stock`} />
          </div>

          <div className="mb-6 grid gap-4 lg:grid-cols-2">
            <Card className="rise">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-md font-bold text-ink">Stock value by department</h2>
                <Pill tone="plain">{g.at_cost ? "at cost" : "at sale price"}</Pill>
              </div>
              <Donut rows={g.stock_by_dept} title="Stock value by department" centerLabel="Stock value" emptyText="No stock in this shop" />
            </Card>
            <Card className="rise">
              <div className="mb-4 flex items-center justify-between gap-2">
                <h2 className="text-md font-bold text-ink">Sale by department</h2>
                <Pill tone="plain">last 30 days</Pill>
              </div>
              <Donut rows={g.sale_by_dept} title="Sale by department, last 30 days" centerLabel="Net sale" emptyText="No sales in the last 30 days" />
            </Card>
          </div>

          <Card className="rise mb-6">
            <div className="mb-1 flex items-center justify-between gap-2">
              <h2 className="text-md font-bold text-ink">Daily sale</h2>
              <div className="flex items-center gap-2">
                {g.minus > 0 && <Link to="/till/stock" className="pill bg-danger/10 text-danger">{qty(g.minus)} items in minus</Link>}
                <Pill tone="plain">last 14 days</Pill>
              </div>
            </div>
            <TrendBars rows={g.trend || []} />
          </Card>
        </>
      ) : null}

      <h2 className="mb-3 text-lg font-bold text-ink">Today's till at {shop.name}</h2>
      {d.error ? (
        <ErrorNote error={d.error} onRetry={d.reload} />
      ) : d.loading && !d.data ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-[76px]" />)}</div>
      ) : (
        <>
          <div className="stagger grid grid-cols-2 gap-3 sm:grid-cols-3">
            <Stat label="Net sales" value={rsShort(v.net_sales)} icon="coins" tone="signal" />
            <Stat label="Bills" value={qty(v.bills)} sub={`${qty(v.items)} items`} icon="cart" tone="ink" />
            <Stat label="Cash sales" value={rsShort(v.cash_sales)} icon="wallet" tone="soft" />
            <Stat label="Expected cash" value={rsShort(v.expected_cash)} sub={`Opening ${rsShort(v.opening_cash)}`} icon="lock" tone="plain" />
            <Stat label="Expenses" value={rsShort(v.expenses)} icon="percent" tone="plain" />
            <Stat label="Returns" value={qty(v.returns)} sub={`Refund ${rsShort(v.cash_refunds)}`} icon="return" tone="plain" />
          </div>
          <div className="mt-3">
            {v.closed ? (
              <Pill tone={Math.abs(v.closed.difference) < 1 ? "ok" : "warn"}>
                Day closed · counted {rs(v.closed.counted_cash)} ({v.closed.difference >= 0 ? "+" : ""}{rs(v.closed.difference)})
              </Pill>
            ) : (
              <Pill tone="signal">Day open</Pill>
            )}
          </div>
        </>
      )}

      {isAdmin && (
        <section className="mt-8">
          <h2 className="mb-3 text-lg font-bold text-ink">All shops today</h2>
          {ov.error ? (
            <ErrorNote error={ov.error} onRetry={ov.reload} />
          ) : ov.loading && !ov.data ? (
            <Skeleton className="h-40" />
          ) : (
            <Card className="rise !p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                      <th className="px-4 py-3 font-semibold">Shop</th>
                      <th className="px-4 py-3 text-right font-semibold">Bills</th>
                      <th className="px-4 py-3 text-right font-semibold">Net</th>
                      <th className="px-4 py-3 text-right font-semibold">Expenses</th>
                      <th className="px-4 py-3 text-right font-semibold">Pieces</th>
                      <th className="px-4 py-3 text-right font-semibold">Stock value</th>
                      <th className="px-4 py-3 text-right font-semibold">Day</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(ov.data || []).map((s) => (
                      <tr key={s.branch_id} className="border-b border-line/70 transition-colors last:border-0 hover:bg-paper/60">
                        <td className="px-4 py-3 font-semibold text-ink">
                          {s.name}
                          {s.kind === "ho" && <span className="ml-1.5 text-xs font-medium text-mist">HO</span>}
                          {s.minus > 0 && <span className="ml-1.5 text-xs font-semibold text-danger">{s.minus} minus</span>}
                        </td>
                        <td className="px-4 py-3 text-right tnum">{qty(s.bills)}</td>
                        <td className="px-4 py-3 text-right font-semibold tnum text-ink">{rs(s.net)}</td>
                        <td className="px-4 py-3 text-right tnum text-mist">{rs(s.expenses)}</td>
                        <td className="px-4 py-3 text-right tnum">{qty(s.pieces)}</td>
                        <td className="px-4 py-3 text-right tnum text-mist">{rsShort(s.stock_value)}</td>
                        <td className="px-4 py-3 text-right">{s.closed ? <Pill tone="ok">Closed</Pill> : <Pill tone="plain">Open</Pill>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </section>
      )}
    </>
  );
}
