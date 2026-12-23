import { useEffect, useRef, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, num, today } from "../lib/format";
import { printLabels } from "../lib/labels";
import Pager, { ExportButtons } from "../components/Pager";
import { useDebounced } from "../lib/useDebounced";
import { exportXlsx, exportPdf, readSheet } from "../lib/exportFile";

const BLANK = { name: "", department: "", size: "", color: "", cost_price: "", retail_price: "", commission: "", barcode: "", active: true, pct_code: "", pct_label: "", pct_source: "" };

export default function Products() {
  const { shop } = useApp();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const dq = useDebounced(query);
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState({ offset: 0, limit: 100 });
  useEffect(() => setPage((p) => ({ ...p, offset: 0 })), [dq, filter, shop.catalog]);
  // Only one page is loaded; the server searches all products.
  const q = useAsync(() => pos.productsPage(shop.catalog, dq, filter, page.offset, page.limit), [shop.catalog, dq, filter, page.offset, page.limit]);
  const items = q.data?.rows || [];
  const [exporting, setExporting] = useState(false);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const fileRef = useRef(null);

  const COLS = ["barcode", "name", "department", "size", "color", "cost_price", "retail_price", "commission", "active", "pct_code", "pct_label"];

  // Export every product that matches the search (same columns the import reads back).
  async function doExport(kind) {
    setExporting(true);
    try {
      const all = [];
      for (let off = 0; ; off += 5000) {
        const r = await pos.productsPage(shop.catalog, dq, filter, off, 5000);
        all.push(...r.rows);
        if (all.length >= r.total || !r.rows.length) break;
      }
      const columns = COLS.map((c) => ({ k: c, l: c, t: ["cost_price", "retail_price", "commission"].includes(c) ? "money" : "text" }));
      const meta = { title: `Products ${shop.catalog}`, subtitle: `${all.length} products · ${today()}`, columns, rows: all, file: `${shop.catalog} products ${today()}` };
      await (kind === "pdf" ? exportPdf({ ...meta, columns: columns.filter((c) => !["active", "pct_label", "commission"].includes(c.k)) }) : exportXlsx(meta));
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setExporting(false);
    }
  }

  function parseCsv(text) {
    const rows = []; let row = []; let cur = ""; let q = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
        else cur += c;
      } else if (c === '"') q = true;
      else if (c === ",") { row.push(cur); cur = ""; }
      else if (c === "\n") { row.push(cur); rows.push(row); row = []; cur = ""; }
      else if (c !== "\r") cur += c;
    }
    if (cur.length || row.length) { row.push(cur); rows.push(row); }
    return rows;
  }

  async function onImportFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setImporting(true);
    try {
      const isCsv = /\.csv$/i.test(file.name);
      const rows = (isCsv ? parseCsv(await file.text()) : await readSheet(file)).filter((r) => r.some((c) => String(c).trim() !== ""));
      if (rows.length < 2) return toast({ type: "error", text: "CSV has no rows. Keep the header line (export one first to see the format)." });
      const header = rows[0].map((h) => h.trim().toLowerCase());
      const at = (names) => { for (const n of names) { const i = header.indexOf(n); if (i >= 0) return i; } return -1; };
      const iB = at(["barcode"]), iN = at(["name"]), iD = at(["department"]), iS = at(["size"]), iC = at(["color"]),
        iCost = at(["cost_price", "cost"]), iRet = at(["retail_price", "sale", "sale_price"]), iCom = at(["commission"]), iPct = at(["pct_code", "fbr_code"]);
      let ok = 0, fail = 0;
      for (const r of rows.slice(1)) {
        const name = (r[iN] || "").trim();
        const retail = num(r[iRet]);
        if (!name || retail <= 0) { fail++; continue; }
        try {
          await pos.saveProduct({
            catalog: shop.catalog,
            barcode: (r[iB] || "").trim() || undefined,
            name,
            department: (r[iD] || "").trim() || undefined,
            size: (r[iS] || "").trim() || undefined,
            color: (r[iC] || "").trim() || undefined,
            cost_price: num(r[iCost]),
            retail_price: retail,
            commission: num(r[iCom]),
            active: true,
            pct_code: (r[iPct] || "").replace(/\D/g, "") || undefined, // blank: the server suggests one
          });
          ok++;
        } catch { fail++; }
      }
      toast({ type: ok ? "ok" : "error", text: `Imported ${ok}${fail ? ` · ${fail} skipped` : ""}` });
      q.reload();
    } catch {
      toast({ type: "error", text: "Could not read that file." });
    } finally {
      setImporting(false);
    }
  }

  // --- barcode label printing (Zebra GK420D) ---
  const [labelOpen, setLabelOpen] = useState(false);
  const [labelItems, setLabelItems] = useState([]);
  const [labelQuery, setLabelQuery] = useState("");
  const [labelSize, setLabelSize] = useState({ w: 38, h: 25, cols: 1 });
  const addLabel = (p) =>
    setLabelItems((l) => (l.some((x) => x.id === p.id)
      ? l.map((x) => (x.id === p.id ? { ...x, qty: x.qty + 1 } : x))
      : [...l, { id: p.id, barcode: p.barcode, name: p.name, price: p.retail_price, qty: 1 }]));
  const setLabelQty = (id, q) => setLabelItems((l) => l.map((x) => (x.id === id ? { ...x, qty: Math.max(1, q) } : x)));
  const removeLabel = (id) => setLabelItems((l) => l.filter((x) => x.id !== id));
  const lq = useDebounced(labelQuery);
  const [labelMatches, setLabelMatches] = useState([]);
  useEffect(() => {
    if (!lq.trim()) return setLabelMatches([]);
    let live = true;
    pos.productsPage(shop.catalog, lq, "active", 0, 20).then((r) => live && setLabelMatches(r.rows)).catch(() => {});
    return () => { live = false; };
  }, [lq, shop.catalog]);
  function doPrintLabels() {
    if (!labelItems.length) return toast({ type: "error", text: "Add at least one product" });
    printLabels(labelItems, { widthMm: labelSize.w, heightMm: labelSize.h, columns: labelSize.cols, shopName: shop.name });
  }

  const shown = items;

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  // Suggest the FBR code while the name is typed, unless someone chose one by hand.
  const pctFor = form && form.pct_source !== "manual" ? `${form.name}|${form.department || ""}|${form.barcode || ""}` : null;
  useEffect(() => {
    if (!pctFor || form.name.trim().length < 3) return;
    let live = true;
    const t = setTimeout(() => {
      pos.suggestPct(shop.catalog, form.name.trim(), form.department, form.barcode)
        .then((s) => live && s && setForm((f) => (f && f.pct_source !== "manual" ? { ...f, ...s } : f)))
        .catch(() => {}); // no suggestion: the server fills it in later
    }, 500);
    return () => { live = false; clearTimeout(t); };
  }, [pctFor]); // eslint-disable-line react-hooks/exhaustive-deps

  async function save() {
    if (form.pct_code && !/^\d{4,8}$/.test(form.pct_code)) return toast({ type: "error", text: "FBR code must be 4 to 8 digits" });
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
        pct_code: form.pct_code || undefined,
        pct_label: form.pct_label || undefined,
        pct_source: form.pct_source || undefined,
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
        <div className="flex flex-wrap gap-2">
          <ExportButtons busy={exporting} onExcel={() => doExport("xlsx")} onPdf={() => doExport("pdf")} />
          <button onClick={() => fileRef.current?.click()} disabled={importing} className="btn-quiet focus-ring h-10" title="Import products / barcodes from Excel or CSV">
            <Icon name="receive" className="h-4 w-4" /> {importing ? "Importing…" : "Import"}
          </button>
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={onImportFile} className="hidden" />
          <button onClick={() => setLabelOpen(true)} className="btn-quiet focus-ring h-10" title="Print barcode labels">
            <Icon name="tag" className="h-4 w-4" /> Labels
          </button>
          <button onClick={() => setForm({ ...BLANK })} className="btn-primary focus-ring h-10">
            <Icon name="plus" className="h-4 w-4" /> New product
          </button>
        </div>
      </PageHead>

      <div className="relative mb-3">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input className="field pl-10" placeholder="Search name, barcode or FBR code (type “check” for codes to review)" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>

      {q.data && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <Pill tone="signal">{Number(q.data.all).toLocaleString("en-PK")} products in {shop.catalog}</Pill>
          {dq && <Pill tone="plain">{Number(q.data.total).toLocaleString("en-PK")} match “{dq}”</Pill>}
          <div className="ml-auto inline-flex rounded-control bg-paper p-1 ring-1 ring-line">
            {[["all", "All"], ["active", "Active"], ["hidden", "Hidden"]].map(([k, l]) => (
              <button key={k} onClick={() => setFilter(k)} className={`h-8 rounded-[8px] px-3 text-sm font-semibold ${filter === k ? "bg-white text-ink shadow-card" : "text-mist"}`}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {q.error ? (
        <ErrorNote error={q.error} onRetry={q.reload} />
      ) : !q.data ? (
        <Skeleton className="h-64" />
      ) : (
        <Card className="!p-0">
          <div className="border-b border-line px-4 py-2.5">
            <Pager total={Number(q.data.total)} offset={page.offset} limit={page.limit} busy={q.loading} onChange={(offset, limit) => setPage({ offset, limit })} />
          </div>
          {shown.length === 0 ? (
            <Empty icon="tag" title="No products" hint={dq ? "Nothing matches the search." : "Add the first product for this shop list."} />
          ) : (
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-sm">
              <thead className="sticky top-0 z-10 bg-white">
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">Name</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Barcode</th>
                  <th className="hidden px-4 py-3 font-semibold lg:table-cell">FBR code</th>
                  <th className="hidden px-4 py-3 text-right font-semibold md:table-cell">Cost</th>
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
                      <span className="text-xs text-mist"><span className="tnum sm:hidden">{p.barcode} · </span>{[p.department, p.size, p.color].filter(Boolean).join(" · ") || "—"}</span>
                    </td>
                    <td className="hidden px-4 py-3 tnum text-mist sm:table-cell">{p.barcode}</td>
                    <td className="hidden px-4 py-3 lg:table-cell">
                      <span className="block tnum text-ink">{p.pct_code || "—"}</span>
                      <span className="flex items-center gap-1.5 text-xs text-mist">{p.pct_label}{p.pct_source === "department" && <Pill tone="warn">Check</Pill>}</span>
                    </td>
                    <td className="hidden px-4 py-3 text-right tnum text-mist md:table-cell">{rs(p.cost_price)}</td>
                    <td className="px-4 py-3 text-right font-semibold tnum text-ink">{rs(p.retail_price)}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1.5">
                        <button onClick={() => { addLabel(p); setLabelOpen(true); }} title="Print label" className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                          <Icon name="tag" className="inline h-3.5 w-3.5" /> Label
                        </button>
                        <button onClick={() => setForm({ ...p, cost_price: String(p.cost_price), retail_price: String(p.retail_price), commission: String(p.commission) })} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                          <Icon name="edit" className="inline h-3.5 w-3.5" /> Edit
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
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
              <div>
                <label className="label">FBR code</label>
                <input
                  className="field"
                  inputMode="numeric"
                  placeholder="Suggested from the name"
                  value={form.pct_code || ""}
                  onChange={(e) => {
                    const v = e.target.value.replace(/\D/g, "").slice(0, 8);
                    setForm((f) => ({ ...f, pct_code: v, pct_label: v ? "Set by hand" : "", pct_source: v ? "manual" : "" }));
                  }}
                />
                {form.pct_label && <p className="mt-1 text-xs text-mist">{form.pct_label}{form.pct_source === "department" ? " · please check" : ""}</p>}
              </div>
              <label className="flex items-end gap-2 pb-2.5">
                <input type="checkbox" className="h-4 w-4 accent-[#D9480F]" checked={form.active} onChange={(e) => set("active", e.target.checked)} />
                <span className="text-base text-ink">Active (shown on till)</span>
              </label>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={labelOpen}
        onClose={() => setLabelOpen(false)}
        title="Print barcode labels"
        footer={
          <button onClick={doPrintLabels} disabled={!labelItems.length} className="btn-primary focus-ring w-full">
            <Icon name="print" className="h-4 w-4" /> Print {labelItems.reduce((t, x) => t + x.qty, 0)} label{labelItems.reduce((t, x) => t + x.qty, 0) === 1 ? "" : "s"}
          </button>
        }
      >
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            <div><label className="label">Width (mm)</label><input className="field" inputMode="numeric" value={labelSize.w} onChange={(e) => setLabelSize((s) => ({ ...s, w: num(e.target.value) || 38 }))} /></div>
            <div><label className="label">Height (mm)</label><input className="field" inputMode="numeric" value={labelSize.h} onChange={(e) => setLabelSize((s) => ({ ...s, h: num(e.target.value) || 25 }))} /></div>
            <div><label className="label">Columns</label><input className="field" inputMode="numeric" value={labelSize.cols} onChange={(e) => setLabelSize((s) => ({ ...s, cols: Math.max(1, num(e.target.value) || 1) }))} /></div>
          </div>
          <div>
            <label className="label">Add product</label>
            <input className="field" placeholder="Search name or barcode" value={labelQuery} onChange={(e) => setLabelQuery(e.target.value)} />
            {labelMatches.length > 0 && (
              <div className="mt-1 max-h-40 overflow-y-auto rounded-control border border-line">
                {labelMatches.map((p) => (
                  <button key={p.id} onClick={() => addLabel(p)} className="flex w-full items-center justify-between gap-2 border-b border-line/60 px-3 py-2 text-left text-sm last:border-0 hover:bg-paper">
                    <span className="min-w-0"><span className="block truncate font-semibold text-ink">{p.name}</span><span className="block truncate text-xs text-mist">{p.barcode}</span></span>
                    <span className="shrink-0 font-bold text-signal">{rs(p.retail_price)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          {labelItems.length === 0 ? (
            <p className="py-3 text-center text-sm text-mist">No products added yet — search above to add.</p>
          ) : (
            <ul className="divide-y divide-line rounded-control border border-line">
              {labelItems.map((x) => (
                <li key={x.id} className="flex items-center gap-2 px-3 py-2">
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-ink">{x.name}</span><span className="block truncate text-xs text-mist">{x.barcode}</span></span>
                  <input className="h-9 w-14 rounded-lg border border-line text-center text-sm font-bold tnum" value={x.qty} inputMode="numeric" onChange={(e) => setLabelQty(x.id, num(e.target.value))} />
                  <button onClick={() => removeLabel(x.id)} className="text-mist hover:text-danger"><Icon name="trash" className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-mist">Set Width/Height to match the label stock set in your Zebra GK420D driver. Prints Code 128 barcodes via the browser to the Zebra printer.</p>
        </div>
      </Modal>
    </>
  );
}
