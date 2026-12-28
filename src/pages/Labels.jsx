import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, Pill } from "../components/ui";
import { searchProducts } from "../lib/search";
import { PRESETS, DEFAULTS, loadSettings, saveSettings, checkFit, drawLabel, printLabels } from "../lib/labels";
import { takeQueuedLabels } from "../lib/labelQueue";


const Num = ({ label, value, onChange, step = 0.1, suffix = "mm" }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-semibold text-mist">{label}</span>
    <span className="relative block">
      <input className="field pr-10 tnum" type="number" inputMode="decimal" step={step} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
      {suffix && <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-mist">{suffix}</span>}
    </span>
  </label>
);

/**
 * Barcode labels for the label printer — the same method Nimbus uses (Code 128 of the
 * item code, drawn on the printer's 203-dpi dot grid, one row of labels per page),
 * with a fit check per item, alignment nudges and a test page.
 */
export default function Labels() {
  const { shop, has, templates, reloadTemplates, config } = useApp();
  const toast = useToast();
  // The shop's saved template (Utilities → Barcode template) is the starting point; this browser keeps its own tweaks.
  const [s, setS] = useState(() => {
    const local = loadSettings();
    const shopT = templates?.label;
    const base = shopT && !localStorage.getItem("grohub-pos-labels") ? { ...local, ...shopT, show: { ...local.show, ...(shopT.show || {}) } } : local;
    return config?.general?.barcode_label && !shopT && !localStorage.getItem("grohub-pos-labels") ? { ...base, company: config.general.barcode_label } : base;
  });
  useEffect(() => saveSettings(s), [s]);
  const [savingT, setSavingT] = useState(false);
  async function saveShopTemplate() {
    setSavingT(true);
    try {
      await pos.labelTemplateSave(shop.branch_id, s);
      toast({ type: "ok", text: `Label template saved for ${shop.name}. Every till in this shop starts from it.` });
      reloadTemplates();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setSavingT(false);
    }
  }
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }));
  const setShow = (k, v) => setS((x) => ({ ...x, show: { ...x.show, [k]: v } }));
  function pickPreset(id) {
    const p = PRESETS.find((x) => x.id === id);
    setS((x) => (p ? { ...x, ...p, preset: id } : { ...x, preset: "custom" }));
  }

  const cat = useAsync(() => pos.catalogFast(shop.branch_id), [shop.branch_id]);
  const grns = useAsync(() => pos.grnsRecent(shop.branch_id).catch(() => []), [shop.branch_id]);
  const byId = useMemo(() => new Map((cat.data || []).map((p) => [p.id, p])), [cat.data]);

  const [items, setItems] = useState([]); // { id, b, n, p, s, c, q, qty }
  const add = (p, qty = 1) =>
    setItems((l) => {
      const full = { ...(byId.get(p.id) || {}), ...p };
      const i = l.findIndex((x) => x.id === full.id);
      if (i >= 0) return l.map((x, j) => (j === i ? { ...x, qty: x.qty + qty } : x));
      return [...l, { ...full, qty }];
    });

  // Items sent from Products or a GRN.
  useEffect(() => {
    if (!cat.data) return;
    takeQueuedLabels().forEach((p) => add(p, Number(p.qty) || 1));
  }, [cat.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const [find, setFind] = useState("");
  const scanRef = useRef(null);
  const hits = useMemo(() => (find.trim() ? searchProducts(cat.data || [], find, { limit: 8 }) : []), [find, cat.data]);
  function onScan(e) {
    e.preventDefault();
    const t = find.trim();
    if (!t) return;
    const exact = (cat.data || []).find((p) => String(p.b) === t);
    const pick = exact || hits[0];
    if (!pick) return toast({ type: "error", text: `No article with code ${t}` });
    add(pick);
    setFind("");
  }
  function loadGrn(id) {
    const g = (grns.data || []).find((x) => String(x.id) === String(id));
    if (!g) return;
    (g.lines || []).forEach((l) => add(l, Number(l.qty) || 1));
    toast({ type: "ok", text: `${g.grn_no}: ${g.lines?.length || 0} articles added, one label per piece received` });
  }

  const checked = useMemo(() => items.map((it) => ({ ...it, fit: checkFit(it.b, s) })), [items, s]);
  const ready = checked.filter((x) => x.fit.ok);
  const total = ready.reduce((t, x) => t + (Number(x.qty) || 0), 0);
  const sample = ready[0] || { b: "7501056349288", n: "SAMPLE ARTICLE", p: 390, c: "Black", s: "M" };
  const preview = useMemo(() => {
    try { return drawLabel(sample, s).toDataURL("image/png"); } catch { return ""; }
  }, [sample.b, sample.n, sample.p, sample.c, sample.s, s]); // eslint-disable-line react-hooks/exhaustive-deps

  function doPrint(test = false) {
    try {
      if (!test && !total) return toast({ type: "error", text: "Add articles to print" });
      const r = printLabels(ready, s, { test });
      toast({ type: "ok", text: test ? "Test page sent to the print window" : `${r.printed} labels sent to the print window — choose the label printer` });
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  const custom = s.preset === "custom";
  return (
    <>
      <PageHead title="Barcode labels" subtitle={`${shop.name} · label printer (203 dpi)`}>
        <button onClick={() => doPrint(true)} className="btn-quiet focus-ring h-10"><Icon name="grid" className="h-4 w-4" /> Test print</button>
        <button onClick={() => doPrint(false)} disabled={!total} className="btn-primary focus-ring h-10 px-4"><Icon name="print" className="h-4 w-4" /> Print {total || ""} label{total === 1 ? "" : "s"}</button>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <Card className="space-y-3">
            <form onSubmit={onScan} className="relative flex gap-2">
              <div className="relative min-w-0 flex-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="barcode" className="h-5 w-5" /></span>
                <input ref={scanRef} autoFocus className="field h-12 pl-11" placeholder={cat.loading ? "Loading articles…" : "Scan or type a barcode / name, then Enter"} value={find} onChange={(e) => setFind(e.target.value)} />
                {hits.length > 0 && (
                  <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-control border border-line bg-white shadow-card">
                    {hits.map((p) => (
                      <li key={p.id}>
                        <button type="button" onClick={() => { add(p); setFind(""); scanRef.current?.focus(); }} className="flex w-full justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-paper">
                          <span className="min-w-0 truncate"><b>{p.n}</b> <span className="text-mist">{p.b}</span></span>
                          <span className="shrink-0 font-bold text-signal tnum">{Number(p.p).toLocaleString("en-PK")}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <button type="submit" className="btn-primary focus-ring h-12 px-4">Add</button>
            </form>
            <div className="flex flex-wrap items-center gap-2">
              <select className="field h-10 w-auto max-w-full" value="" onChange={(e) => loadGrn(e.target.value)} disabled={!grns.data?.length}>
                <option value="">{grns.data?.length ? "Add a GRN (one label per piece)…" : "No GRNs yet"}</option>
                {(grns.data || []).map((g) => (
                  <option key={g.id} value={g.id}>{g.grn_no} · {g.supplier || "—"} · {Number(g.total_qty)} pcs · {new Date(g.created_at).toLocaleDateString("en-GB")}</option>
                ))}
              </select>
              {items.length > 0 && (
                <>
                  <button onClick={() => setItems((l) => l.map((x) => ({ ...x, qty: Math.max(1, Number(byId.get(x.id)?.q) || 1) })))} className="btn-quiet focus-ring h-10 text-sm">Qty = stock</button>
                  <button onClick={() => setItems([])} className="btn-quiet focus-ring h-10 text-sm text-danger">Clear list</button>
                </>
              )}
            </div>
          </Card>

          <Card className="!p-0">
            {checked.length === 0 ? (
              <Empty icon="barcode" title="No articles yet" hint="Scan barcodes, search by name, or add a whole GRN. You can also press Label on any product." />
            ) : (
              <div className="max-h-[52vh] overflow-auto">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 z-10 bg-white">
                    <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                      <th className="px-4 py-2.5">Article</th>
                      <th className="hidden px-3 py-2.5 text-right sm:table-cell">Price</th>
                      <th className="px-3 py-2.5 text-center">Labels</th>
                      <th className="hidden px-3 py-2.5 md:table-cell">Status</th>
                      <th className="px-2 py-2.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {checked.map((x) => (
                      <tr key={x.id} className="border-b border-line/70 last:border-0">
                        <td className="px-4 py-2">
                          <span className="block font-semibold text-ink">{x.n}</span>
                          <span className="text-xs text-mist tnum">{x.b}{[x.c, x.s].filter(Boolean).length ? ` · ${[x.c, x.s].filter(Boolean).join(" · ")}` : ""}</span>
                          <span className="block md:hidden">{x.fit.ok ? null : <span className="text-xs font-semibold text-danger">{x.fit.reason}</span>}</span>
                        </td>
                        <td className="hidden px-3 py-2 text-right tnum sm:table-cell">{Number(x.p).toLocaleString("en-PK")}</td>
                        <td className="px-3 py-2 text-center">
                          <input className="h-9 w-16 rounded-lg border border-line text-center font-bold tnum" inputMode="numeric" value={x.qty}
                            onChange={(e) => setItems((l) => l.map((y) => (y.id === x.id ? { ...y, qty: Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0) } : y)))} />
                        </td>
                        <td className="hidden px-3 py-2 md:table-cell">{x.fit.ok ? <Pill tone="ok">Ready</Pill> : <span className="text-xs font-semibold text-danger">{x.fit.reason}</span>}</td>
                        <td className="px-2 py-2 text-right">
                          <button onClick={() => setItems((l) => l.filter((y) => y.id !== x.id))} className="p-1.5 text-mist hover:text-danger" aria-label="Remove"><Icon name="trash" className="h-4 w-4" /></button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {checked.length > 0 && (
              <p className="border-t border-line px-4 py-2 text-sm text-mist">
                {ready.length} of {checked.length} ready · <b className="text-ink">{total}</b> labels · {Math.ceil(total / s.cols) || 0} rows
                {checked.length > ready.length && <span className="text-danger"> · items that don't fit are skipped</span>}
              </p>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-ink">Preview</h3>
              <span className="text-xs text-mist">{s.labelW} × {s.labelH} mm · {s.cols} across</span>
            </div>
            <div className="flex justify-center overflow-hidden rounded-control bg-paper p-3">
              {preview && <img src={preview} alt="Label preview" className="max-w-full border border-line bg-white shadow-sm" style={{ width: `${Math.min(300, s.labelW * 6)}px`, imageRendering: "pixelated" }} />}
            </div>
          </Card>

          <Card className="space-y-3">
            <h3 className="font-bold text-ink">Label stock</h3>
            <select className="field" value={s.preset} onChange={(e) => pickPreset(e.target.value)}>
              {PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              <option value="custom">Custom size…</option>
            </select>
            {custom && (
              <div className="grid grid-cols-2 gap-2">
                <Num label="Label width" value={s.labelW} onChange={(v) => set("labelW", v)} />
                <Num label="Label height" value={s.labelH} onChange={(v) => set("labelH", v)} />
                <Num label="Labels across" value={s.cols} step={1} suffix="" onChange={(v) => set("cols", Math.max(1, Math.min(4, Number(v) || 1)))} />
                <Num label="Left margin" value={s.left} onChange={(v) => set("left", v)} />
                <Num label="Page width" value={s.pageW} onChange={(v) => set("pageW", v)} />
                <Num label="Page height" value={s.pageH} onChange={(v) => set("pageH", v)} />
                <Num label="Top margin" value={s.top} onChange={(v) => set("top", v)} />
              </div>
            )}
            <p className="text-xs text-mist">Printer page: {s.pageW} × {s.pageH} mm ({(s.pageW / 25.4).toFixed(2)}″ × {(s.pageH / 25.4).toFixed(2)}″) — same as set in the printer driver.</p>
          </Card>

          <Card className="space-y-2.5">
            <h3 className="font-bold text-ink">On the label</h3>
            {[["company", "Company name"], ["code", "Item code"], ["price", "Price"], ["colorSize", "Colour and size"], ["name", "Item name"]].map(([k, l]) => (
              <label key={k} className="flex items-center gap-2 text-sm font-semibold text-ink">
                <input type="checkbox" className="h-5 w-5" checked={!!s.show[k]} onChange={(e) => setShow(k, e.target.checked)} /> {l}
              </label>
            ))}
            {s.show.company && <input className="field" value={s.company} onChange={(e) => set("company", e.target.value)} placeholder="Company name on the label" />}
            <div className="grid grid-cols-2 gap-2">
              <label className="block">
                <span className="mb-1 block text-xs font-semibold text-mist">Before price</span>
                <select className="field" value={s.currency} onChange={(e) => set("currency", e.target.value)}>
                  <option value="">Nothing</option><option value="Rs">Rs</option><option value="PKR">PKR</option>
                </select>
              </label>
              <Num label="Bar height" value={s.barMm} onChange={(v) => set("barMm", v)} />
            </div>
          </Card>

          <Card className="space-y-2.5">
            <h3 className="font-bold text-ink">Line up the print</h3>
            <p className="text-xs text-mist">Print a test page. If the box isn't inside the label, move it here and test again.</p>
            <div className="grid grid-cols-2 gap-2">
              <Num label="Move right (− left)" value={s.nudgeX} onChange={(v) => set("nudgeX", v)} />
              <Num label="Move down (− up)" value={s.nudgeY} onChange={(v) => set("nudgeY", v)} />
            </div>
            <button onClick={() => setS({ ...DEFAULTS })} className="text-xs font-semibold text-signal hover:underline">Reset to the Nimbus layout</button>
            {templates?.label && <button onClick={() => setS({ ...DEFAULTS, ...templates.label, show: { ...DEFAULTS.show, ...(templates.label.show || {}) } })} className="ml-3 text-xs font-semibold text-signal hover:underline">Use the shop template</button>}
            {has("labels.setup") && <button onClick={saveShopTemplate} disabled={savingT} className="ml-3 text-xs font-semibold text-signal hover:underline">{savingT ? "Saving…" : "Save as the shop template"}</button>}
          </Card>

          <Card className="space-y-1.5 text-xs text-mist">
            <h3 className="text-sm font-bold text-ink">In the print window</h3>
            <p>1. Printer: the label printer (e.g. ZDesigner GK420d).</p>
            <p>2. More settings → Margins: <b>None</b>, Scale: <b>100</b> (not "Fit"), Headers and footers: off.</p>
            <p>3. Paper size comes from the driver: {(s.pageW / 25.4).toFixed(2)}″ × {(s.pageH / 25.4).toFixed(2)}″.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
