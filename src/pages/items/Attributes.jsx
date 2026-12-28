import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useDebounced } from "../../lib/useDebounced";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import { Card, PageHead, Empty, ErrorNote } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

const KEYS = ["category", "sub_category", "season", "gender", "brand", "group"];
const DEFAULT_NAMES = { category: "Category", sub_category: "Sub category", season: "Calendar season", gender: "Gender", brand: "Brand", group: "Item group" };

/**
 * Items → Department / item based attributes (Nimbus: Category, Sub category, Calendar season, Gender,
 * Brand, Item group). Set them per item, or tick many items and set one value for all.
 */
export default function Attributes() {
  const { shop, config, has } = useApp();
  const toast = useToast();
  const names = { ...DEFAULT_NAMES, ...(config?.item?.attr_names || {}) };
  const [q, setQ] = useState("");
  const dq = useDebounced(q, 300);
  const [dept, setDept] = useState("");
  const depts = useAsync(() => pos.mastersList("department"), []);
  const lists = useAsync(async () => Object.fromEntries(await Promise.all(KEYS.map(async (k) => [k, (await pos.mastersList(k)).filter((m) => m.active)]))), []);
  const list = useAsync(() => pos.priceList(shop.catalog, dq, dept, 0, 500), [shop.catalog, dq, dept]);
  const [edits, setEdits] = useState({});
  const [picked, setPicked] = useState(new Set());
  const [bulk, setBulk] = useState({ key: "category", value: "" });
  const [busy, setBusy] = useState(false);
  const rows = list.data?.rows || [];

  const attrsOf = (r) => ({ ...(r.attrs || {}), ...(edits[r.id] || {}) });
  const setOne = (id, k, v) => setEdits((e) => ({ ...e, [id]: { ...(rows.find((r) => r.id === id)?.attrs || {}), ...(e[id] || {}), [k]: v } }));
  const dirty = useMemo(() => Object.keys(edits).length, [edits]);

  function applyBulk() {
    if (!picked.size) return;
    setEdits((e) => {
      const n = { ...e };
      for (const id of picked) n[id] = { ...(rows.find((r) => r.id === id)?.attrs || {}), ...(n[id] || {}), [bulk.key]: bulk.value };
      return n;
    });
  }
  async function save() {
    setBusy(true);
    try {
      const n = await pos.attributesSave(Object.entries(edits).map(([id, attrs]) => ({ id: Number(id), attrs })));
      toast({ type: "ok", text: `${n} item(s) saved` });
      setEdits({});
      setPicked(new Set());
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const options = (k) => lists.data?.[k] || [];
  return (
    <>
      <PageHead title="Item attributes" subtitle="Category, brand, season and the other attributes Nimbus keeps per item">
        {dirty > 0 && <button onClick={save} disabled={busy} className="btn-primary focus-ring h-10 px-4"><Icon name="check" className="h-4 w-4" /> {busy ? "Saving…" : `Save ${dirty} item(s)`}</button>}
      </PageHead>

      {has("masters.view") && (
        <div className="mb-3 flex flex-wrap gap-2 text-sm">
          <span className="text-mist">Edit the lists:</span>
          {KEYS.map((k) => <Link key={k} to={`/till/lists/${k}`} className="font-semibold text-signal">{names[k]}</Link>)}
        </div>
      )}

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
          <div><span className="label">For the {picked.size} ticked item(s), set</span>
            <select className="field w-44" value={bulk.key} onChange={(e) => setBulk({ key: e.target.value, value: "" })}>{KEYS.map((k) => <option key={k} value={k}>{names[k]}</option>)}</select>
          </div>
          <div><span className="label">to</span>
            <select className="field w-52" value={bulk.value} onChange={(e) => setBulk((b) => ({ ...b, value: e.target.value }))}>
              <option value="">(empty)</option>{options(bulk.key).map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
            </select>
          </div>
          <button onClick={applyBulk} disabled={!picked.size} className="btn-quiet focus-ring">Apply</button>
        </div>
      </Card>

      {list.error || lists.error ? <ErrorNote error={list.error || lists.error} onRetry={() => { list.reload(); lists.reload(); }} /> : (list.loading && !list.data) || !lists.data ? <Skeleton className="h-60" /> : !rows.length ? (
        <Card><Empty icon="search" title="No items found" /></Card>
      ) : (
        <Card className="!p-0">
          <div className="max-h-[620px] overflow-auto">
            <table className="w-full whitespace-nowrap text-sm">
              <thead className="sticky top-0 z-[1] bg-paper"><tr className="text-left text-xs uppercase text-mist">
                <th className="px-3 py-2"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--c-signal))]" checked={picked.size === rows.length} onChange={(e) => setPicked(e.target.checked ? new Set(rows.map((r) => r.id)) : new Set())} /></th>
                <th className="px-3 py-2">Item</th>
                {KEYS.map((k) => <th key={k} className="px-2 py-2">{names[k]}</th>)}
              </tr></thead>
              <tbody>{rows.map((r) => {
                const a = attrsOf(r);
                return (
                  <tr key={r.id} className={`border-t border-line/70 ${edits[r.id] ? "bg-signal-soft/40" : ""}`}>
                    <td className="px-3 py-1.5"><input type="checkbox" className="h-4 w-4 accent-[rgb(var(--c-signal))]" checked={picked.has(r.id)} onChange={() => setPicked((s) => { const n = new Set(s); n.has(r.id) ? n.delete(r.id) : n.add(r.id); return n; })} /></td>
                    <td className="max-w-[240px] px-3 py-1.5"><span className="block truncate text-ink">{r.name}</span><span className="block text-xs text-mist">{r.barcode} · {r.department || "no department"}</span></td>
                    {KEYS.map((k) => (
                      <td key={k} className="px-2 py-1.5">
                        <select className="field h-9 w-36 text-sm" value={a[k] || ""} onChange={(e) => setOne(r.id, k, e.target.value)}>
                          <option value="">—</option>
                          {options(k).map((m) => <option key={m.id} value={m.name}>{m.name}</option>)}
                          {a[k] && !options(k).some((m) => m.name === a[k]) && <option value={a[k]}>{a[k]}</option>}
                        </select>
                      </td>
                    ))}
                  </tr>
                );
              })}</tbody>
            </table>
          </div>
          {list.data?.total > rows.length && <p className="px-3 py-2 text-xs text-mist">Showing {rows.length} of {list.data.total.toLocaleString()}. Search or pick a department to narrow it.</p>}
        </Card>
      )}
    </>
  );
}
