import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import { Card, PageHead, ErrorNote } from "../../components/ui";
import { Skeleton } from "../../components/Loader";
import { rs } from "../../lib/format";

const FIX = {
  negative: ["Count these items", "/till/count"],
  no_dept: ["Set departments", "/till/items-update"],
  no_cost: ["Set cost prices", "/till/prices"],
  cost_over: ["Check prices", "/till/prices"],
  hidden_stock: ["Open products", "/till/products"],
  dup_names: ["Open products", "/till/products"],
  fbr: ["Open FBR", "/till/fbr"],
  open_days: ["Day closing", "/till/closing"],
};

/** Utilities → System maintenance: a health check of this shop's data, with the items behind each problem. */
export default function Maintenance() {
  const { shop } = useApp();
  const check = useAsync(() => pos.healthCheck(shop.branch_id), [shop.branch_id]);
  const [open, setOpen] = useState(null);
  const rows = useAsync(() => (open && open !== "fbr" && open !== "open_days" ? pos.healthRows(shop.branch_id, open) : Promise.resolve(null)), [open, shop.branch_id]);

  return (
    <>
      <PageHead title="System maintenance" subtitle={`Data health check for ${shop?.name}`}>
        <button onClick={check.reload} className="btn-quiet focus-ring h-10"><Icon name="refresh" className="h-4 w-4" /> Check again</button>
      </PageHead>
      {check.error ? <ErrorNote error={check.error} onRetry={check.reload} /> : check.loading && !check.data ? <Skeleton className="h-60" /> : (
        <div className="grid gap-3 sm:grid-cols-2">
          {(check.data || []).map((c) => (
            <Card key={c.key} className={`!p-4 ${open === c.key ? "ring-2 ring-signal" : ""}`}>
              <div className="flex items-start gap-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${c.count ? "bg-danger/10 text-danger" : "bg-ok-soft text-ok"}`}>
                  <Icon name={c.count ? "alert" : "check"} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-ink">{c.label}</p>
                  <p className={`text-2xl font-extrabold tnum ${c.count ? "text-danger" : "text-ok"}`}>{Number(c.count).toLocaleString()}</p>
                </div>
              </div>
              {c.count > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {c.key !== "fbr" && c.key !== "open_days" && <button onClick={() => setOpen(open === c.key ? null : c.key)} className="btn-quiet focus-ring h-9 text-sm">{open === c.key ? "Hide items" : "See items"}</button>}
                  <Link to={FIX[c.key][1]} className="btn-quiet focus-ring h-9 text-sm text-signal">{FIX[c.key][0]}</Link>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
      {open && rows.data && (
        <Card className="mt-4 !p-0">
          <div className="max-h-[420px] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper"><tr className="text-left text-xs uppercase text-mist">
                <th className="px-3 py-2">Code</th><th className="px-3 py-2">Item</th><th className="hidden px-3 py-2 sm:table-cell">Department</th><th className="px-3 py-2 text-right">Cost</th><th className="px-3 py-2 text-right">Price</th><th className="px-3 py-2 text-right">Stock</th>
              </tr></thead>
              <tbody>{rows.data.map((r) => (
                <tr key={r.id} className="border-t border-line/70">
                  <td className="px-3 py-1.5 text-mist">{r.barcode}</td><td className="px-3 py-1.5 text-ink">{r.name}</td><td className="hidden px-3 py-1.5 text-mist sm:table-cell">{r.department || "—"}</td>
                  <td className="px-3 py-1.5 text-right tnum">{rs(r.cost_price)}</td><td className="px-3 py-1.5 text-right tnum">{rs(r.retail_price)}</td><td className="px-3 py-1.5 text-right tnum">{r.qty}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {rows.data.length >= 500 && <p className="px-3 py-2 text-xs text-mist">Showing the first 500.</p>}
        </Card>
      )}
    </>
  );
}
