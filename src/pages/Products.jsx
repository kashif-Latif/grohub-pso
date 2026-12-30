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
import { queueLabels } from "../lib/labelQueue";
import { useNavigate } from "react-router-dom";
import Pager, { ExportButtons } from "../components/Pager";
import { useDebounced } from "../lib/useDebounced";
import { exportXlsx, exportPdf, readSheet } from "../lib/exportFile";

const BLANK = { name: "", department: "", size: "", color: "", cost_price: "", retail_price: "", commission: "", barcode: "", active: true, pct_code: "", pct_label: "", pct_source: "" };

export default function Products() {
  const { shop, has } = useApp();
  const navigate = useNavigate();
  const toast = useToast();
  // Three search boxes, like the F1 grid on the till: every filled box must match.
  const [find, setFind] = useState({ name: "", barcode: "", price: "" });
  const dfind = useDebounced(find);
  const setF = (k) => (e) => setFind((f) => ({ ...f, [k]: k === "price" ? e.target.value.replace(/[^0-9.<>=\-\s]/g, "") : e.target.value }));
  const searching = !!(find.name || find.barcode || find.price);
  const [filter, setFilter] = useState("all");
  const [page, setPage] = useState({ offset: 0, limit: 100 });
  useEffect(() => setPage((p) => ({ ...p, offset: 0 })), [dfind, filter, shop.catalog]);
  // Only one page is loaded; the server searches all products.
  const q = useAsync(() => pos.productsPage(shop.catalog, null, filter, page.offset, page.limit, dfind), [shop.catalog, dfind, filter, page.offset, page.limit]);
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
        const r = await pos.productsPage(shop.catalog, null, filter, off, 5000, dfind);
        all.push(...r.rows);
        if (all.length >= r.total || !r.rows.length) break;
      }
      const columns = COLS.map((c) => ({ k: c, l: c, t: ["cost_price", "retail_price", "commission"].includes(c) ? "rate" : "text" }));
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

  // --- barcode labels: handed to the Barcode labels screen ---
  const toLabels = (p) => {
    if (p) queueLabels([{ id: p.id, b: p.barcode, n: p.name, p: p.retail_price, s: p.size, c: p.color, qty: 1 }]);
    navigate("/till/labels");
  };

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

  const series = useAsync(() => (form && !form.id ? pos.barcodeSeries(shop.catalog) : Promise.resolve(null)), [!!form && !form?.id, shop.catalog]);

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
        prefix: !form.id && !form.barcode?.trim() ? form.prefix || undefined : undefined,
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
          {has("products.export") && <ExportButtons busy={exporting} onExcel={() => doExport("xlsx")} onPdf={() => doExport("pdf")} />}
          {has("products.import") && <button onClick={() => fileRef.current?.click()} disabled={importing} className="btn-quiet focus-ring h-10" title="Import products / barcodes from Excel or CSV">
            <Icon name="receive" className="h-4 w-4" /> {importing ? "Importing…" : "Import"}
          </button>}
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" onChange={onImportFile} className="hidden" />
          {has("labels.view") && <button onClick={() => toLabels()} className="btn-quiet focus-ring h-10" title="Print barcode labels">
            <Icon name="tag" className="h-4 w-4" /> Labels
          </button>}
          {has("products.save") && <button onClick={() => setForm({ ...BLANK })} className="btn-primary focus-ring h-10">
            <Icon name="plus" className="h-4 w-4" /> New product
          </button>}
        </div>
      </PageHead>

      <div className="mb-3 grid gap-2 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.8fr)_auto]">
        <label className="relative block">
          <span className="sr-only">Search by name</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
          <input className="field pl-10" placeholder="Name (any words, any order)" value={find.name} onChange={setF("name")} autoFocus />
        </label>
        <label className="relative block">
          <span className="sr-only">Search by barcode</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="barcode" className="h-4 w-4" /></span>
          <input className="field pl-10 tnum" inputMode="text" placeholder="Barcode (scan or type)" value={find.barcode} onChange={setF("barcode")} />
        </label>
        <label className="relative block">
          <span className="sr-only">Search by price</span>
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm font-semibold text-mist">Rs</span>
          <input className="field pl-10 tnum" inputMode="decimal" placeholder="Price, e.g. 450 or 400-500" value={find.price} onChange={setF("price")} />
        </label>
        {searching && (
          <button onClick={() => setFind({ name: "", barcode: "", price: "" })} className="btn-quiet focus-ring h-11 px-3" aria-label="Clear search">
            <Icon name="close" className="h-4 w-4" /> <span className="sm:hidden">Clear search</span>
          </button>
        )}
      </div>
      <p className="-mt-1 mb-3 text-xs text-mist">Every box you fill must match. Price takes 450, 400-500, &gt;500 or &lt;200. Type “check” in Name for FBR codes to review.</p>

      {q.data && (
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <Pill tone="signal">{Number(q.data.all).toLocaleString("en-PK")} products in {shop.catalog}</Pill>
          {searching && <Pill tone="plain">{Number(q.data.total).toLocaleString("en-PK")} match {[dfind.name && `name “${dfind.name}”`, dfind.barcode && `barcode “${dfind.barcode}”`, dfind.price && `price ${dfind.price}`].filter(Boolean).join(" + ")}</Pill>}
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
            <Empty icon="tag" title="No products" hint={searching ? "Nothing matches the search. Clear a box to widen it." : "Add the first product for this shop list."} />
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
                        {has("labels.view") && <button onClick={() => toLabels(p)} title="Print label" className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                          <Icon name="tag" className="inline h-3.5 w-3.5" /> Label
                        </button>}
                        {has("products.update") && <button onClick={() => setForm({ ...p, cost_price: String(p.cost_price), retail_price: String(p.retail_price), commission: String(p.commission) })} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">
                          <Icon name="edit" className="inline h-3.5 w-3.5" /> Edit
                        </button>}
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
                <input className="field" value={form.barcode || ""} onChange={(e) => set("barcode", e.target.value)}
                  placeholder={form.id ? "" : (series.data || []).find((x) => x.prefix === form.prefix)?.next || "Auto"} disabled={!!form.id} />
              </div>
              {!form.id && !form.barcode?.trim() && (
                <div className="col-span-2">
                  <label className="label">New barcode series (section)</label>
                  <select className="field" value={form.prefix || ""} onChange={(e) => { const v = e.target.value; set("prefix", v); const d = (series.data || []).find((x) => x.prefix === v)?.department; if (d && !form.department?.trim()) set("department", d); }}>
                    <option value="">{series.loading ? "Loading…" : "Default"}</option>
                    {(series.data || []).map((x) => <option key={x.prefix} value={x.prefix}>{x.prefix} · {x.department || "—"} · next {x.next}</option>)}
                  </select>
                  <p className="mt-1 text-xs text-mist">Leave the barcode empty and the next free number in this series is given when you save.</p>
                </div>
              )}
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

    </>
  );
}
