import { Link } from "react-router-dom";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import * as pos from "../lib/pos";
import { QUICK_ACTIONS, allowed } from "../config/nav";
import Icon from "../components/Icon";
import { Card, Stat, Pill, ErrorNote } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, rsShort, qty, longDate } from "../lib/format";

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

function QuickTile({ a }) {
  return (
    <Link to={a.to} className={`press relative block rounded-card p-5 text-left focus-ring hover:-translate-y-0.5 hover:shadow-lift ${a.tint}`}>
      <span className={`facet flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-card ${a.chip}`}>
        <Icon name={a.icon} className="h-9 w-9" />
      </span>
      <span className="mt-4 block text-lg font-bold text-ink">{a.title}</span>
      <span className="mt-0.5 block text-base text-mist">{a.hint}</span>
    </Link>
  );
}

export default function Dashboard() {
  const { shop, isAdmin, can } = useApp();
  const d = useAsync(() => pos.day(shop.branch_id), [shop.branch_id]);
  const ov = useAsync(() => (isAdmin ? pos.overview() : Promise.resolve(null)), [isAdmin]);
  const v = d.data || {};

  return (
    <>
      <div className="rise mb-5">
        <p className="text-sm font-semibold text-signal">{greeting()}</p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-[-0.02em] text-ink">{shop.name}</h1>
        <p className="text-sm text-mist">{longDate(v.date || new Date().toLocaleDateString("en-CA"))}</p>
      </div>

      <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
        {QUICK_ACTIONS.filter((a) => isAdmin || allowed(a, can)).map((a) => (
          <QuickTile key={a.key} a={a} />
        ))}
      </div>

      <h2 className="mb-3 text-lg font-bold text-ink">Today at {shop.name}</h2>
      {d.error ? (
        <ErrorNote error={d.error} onRetry={d.reload} />
      ) : d.loading ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-[76px]" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
            <Stat label="Net sales" value={rsShort(v.net_sales)} icon="coins" tone="signal" />
            <Stat label="Bills" value={qty(v.bills)} sub={`${qty(v.items)} items`} icon="cart" tone="ink" />
            <Stat label="Cash sales" value={rsShort(v.cash_sales)} icon="wallet" tone="soft" />
            <Stat label="Expected" value={rsShort(v.expected_cash)} sub={`Opening ${rsShort(v.opening_cash)}`} icon="lock" tone="plain" />
            <Stat label="Expenses" value={rsShort(v.expenses)} icon="percent" tone="plain" />
            <Stat label="Returns" value={qty(v.returns)} sub={`Refund ${rsShort(v.cash_refunds)}`} icon="return" tone="plain" />
          </div>
          <div className="mt-3">
            {v.closed ? (
              <Pill tone={Math.abs(v.closed.difference) < 1 ? "ok" : "warn"}>
                Day closed · counted {rs(v.closed.counted_cash)} ({v.closed.difference >= 0 ? "+" : ""}
                {rs(v.closed.difference)})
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
          ) : ov.loading ? (
            <Skeleton className="h-40" />
          ) : (
            <Card className="!p-0">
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
                      <tr key={s.branch_id} className="border-b border-line/70 last:border-0 hover:bg-paper/60">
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
                        <td className="px-4 py-3 text-right">
                          {s.closed ? <Pill tone="ok">Closed</Pill> : <Pill tone="plain">Open</Pill>}
                        </td>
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
