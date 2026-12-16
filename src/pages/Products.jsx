import { useMemo, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, qty, num } from "../lib/format";

const BLANK = { name: "", department: "", size: "", color: "", cost_price: "", retail_price: "", commission: "", barcode: "", active: true };

export default function Products() {
  const { shop } = useApp();
  const toast = useToast();
  const q = useAsync(() => pos.productsOf(shop.catalog), [shop.catalog]);
  const items = q.data || [];
  const [query, setQuery] = useState("");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  const CAP = 500;
  const matched = useMemo(() => {
    const s = query.trim().toLowerCase();
    return s ? items.filter((p) => p.name.toLowerCase().includes(s) || String(p.barcode).includes(s)) : items;
  }, [query, items]);
  const shown = matched.slice(0, CAP);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    if (!form.name.trim()) return toast({ type: "error", text: "Name is required" });
    if (num(form.retail_price) <= 0) return toast({ type: "error", text: "Sale price is required" });
    setBusy(true);
    try {
      const payload = {
        id: form.id,
        catalog: shop.catalog,
        barcode: form.barcode?.trim() || undefined,
        name: form.name.trim(),
        department: form.department?.trim() || undefined,
        size: form.size?.trim() || undefined,
        color: form.color?.trim() || undefined,
        cost_price: num(form.cost_price),
        retail_price: num(form.retail_price),
        commission: num(form.commission),
        active: form.active,
      };
      await pos.saveProduct(payload);
      toast({ type: "ok", text: `${form.id ? "Updated" : "Added"} ${payload.name}` });
      setForm(null);
      q.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Products" subtitle={`${shop.name} · list ${shop.catalog}`}>
        <button onClick={() => setForm({ ...BLANK })} className="btn-primary focus-ring h-10">
          <Icon name="plus" className="h-4 w-4" /> New product
        </button>
      </PageHead>

      <div className="relative mb-3">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input className="field pl-10" placeholder="Search name or barcode" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {!q.loading && !q.error && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <Pill tone="signal">{items.length.toLocaleString("en-PK")} products in {shop.catalog}</Pill>
          {query && <Pill tone="plain">{matched.length.toLocaleString("en-PK")} match “{query}”</Pill>}
          {matched.length > CAP && <span className="text-xs text-mist">Showing first {CAP} — search by name or barcode to find the rest.</span>}
        </div>
      )}

      {q.error ? (
        <ErrorNote error={q.error} onRetry={q.reload} />
      ) : q.loading ? (
        <Skeleton className="h-64" />
      ) : shown.length === 0 ? (
        <Card>
          <Empty icon="tag" title="No products" hint="Add the first product for this shop list." />
        </Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="px-4 py-3 font-semibold">Barcode</th>
                  <th className="px-4 py-3 text-right font-semibold">Cost</th>
                  <th className="px-4 py-3 text-right font-semibold">Sale</th>
                  <th className="px-4 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id} className="border-b border-line/70 last:border-0 hover:bg-paper/60">
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-2">
                        <span className="font-semibold text-ink">{p.name}</span>
                        {!p.active && <Pill tone="plain">Hidden</Pill>}
                      </span>
                      <span className="text-xs text-mist">{[p.department, p.size, p.color].filter(Boolean).join(" · ") || "—"}</span>
                    </td>
                    <td className="px-4 py-3 tnum text-mist">{p.barcode}</td>
                    <td className="px-4 py-3 text-right tnum text-mist">{rs(p.cost_price)}</td>
                    <td className="px-4 py-3 text-right font-semibold tnum text-ink">{rs(p.retail_price)}</td>
                    <td className="px-4 py-3 text-right">
                      <button onClick={() => setForm({ ...p, cost_price: String(p.cost_price), retail_price: String(p.retail_price), commission: String(p.commission) })} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                        <Icon name="edit" className="inline h-3.5 w-3.5" /> Edit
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
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.id ? "Edit product" : "New product"}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save product"}</button>}
      >
        {form && (
          <div className="space-y-3">
            <div>
              <label className="label">Name</label>
              <input className="field" value={form.name} onChange={(e) => set("name", e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="label">Department</label>
                <input className="field" value={form.department} onChange={(e) => set("department", e.target.value)} />
              </div>
              <div>
                <label className="label">Barcode</label>
                <input className="field" value={form.barcode || ""} onChange={(e) => set("barcode", e.target.value)} placeholder={form.id ? "" : "Auto"} disabled={!!form.id} />
              </div>
              <div>
                <label className="label">Size</label>
                <input className="field" value={form.size} onChange={(e) => set("size", e.target.value)} />
              </div>
              <div>
                <label className="label">Colour</label>
                <input className="field" value={form.color} onChange={(e) => set("color", e.target.value)} />
              </div>
              <div>
                <label className="label">Cost price</label>
                <input className="field" inputMode="numeric" value={form.cost_price} onChange={(e) => set("cost_price", e.target.value)} />
              </div>
              <div>
                <label className="label">Sale price</label>
                <input className="field" inputMode="numeric" value={form.retail_price} onChange={(e) => set("retail_price", e.target.value)} />
              </div>
              <div>
                <label className="label">Commission</label>
                <input className="field" inputMode="numeric" value={form.commission} onChange={(e) => set("commission", e.target.value)} />
              </div>
              <label className="flex items-end gap-2 pb-2.5">
                <input type="checkbox" className="h-4 w-4 accent-[#D9480F]" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
                <span className="text-base text-ink">Active (shown on till)</span>
              </label>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
