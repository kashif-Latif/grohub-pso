import { useEffect, useMemo, useRef, useState } from "react";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, Pill } from "../components/ui";
import { Spinner } from "../components/Loader";
import { CF_PRESETS, CF_DEFAULTS, loadCfSettings, saveCfSettings, checkFitCf, drawCarrefourLabel, printLabels, eanFrom, eanFromItem } from "../lib/labels";

const Num = ({ label, value, onChange, step = 0.1 }) => (
  <label className="block">
    <span className="mb-1 block text-xs font-semibold text-mist">{label}</span>
    <input className="field tnum" type="number" inputMode="decimal" step={step} value={value} onChange={(e) => onChange(e.target.value === "" ? "" : Number(e.target.value))} />
  </label>
);

/**
 * Carrefour / Hyperstar labels: the 13-digit barcode Carrefour gives each article, printed the way
 * the Carrefour machine prints it ("Carrefour", the name in bold, the bars, the digits).
 * The barcode is always taken from the article saved in Karkhana's Carrefour section first,
 * because in some seasons Carrefour's barcode is not made from the item code.
 */
export default function CarrefourLabels({ modeTabs }) {
  const toast = useToast();
  const [s, setS] = useState(loadCfSettings);
  useEffect(() => saveCfSettings(s), [s]);
  const set = (k, v) => setS((x) => ({ ...x, [k]: v }));

  const [q, setQ] = useState("");
  const [hits, setHits] = useState([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef(null);
  useEffect(() => {
    const t = q.trim();
    if (!t) { setHits([]); return; }
    let live = true;
    setBusy(true);
    const h = setTimeout(async () => {
      try { const r = await pos.carrefourFind(t); if (live) setHits(r || []); }
      catch (e) { if (live) toast({ type: "error", text: e.message }); }
      finally { if (live) setBusy(false); }
    }, 300);
    return () => { live = false; clearTimeout(h); };
  }, [q, toast]);

  const [items, setItems] = useState([]); // { b, n, p, item, saved, qty }
  const add = (it) => {
    setItems((l) => (l.some((x) => x.b === it.b) ? l.map((x) => (x.b === it.b ? { ...x, qty: x.qty + 1 } : x)) : [...l, { qty: 1, ...it }]));
    setQ("");
    inputRef.current?.focus();
  };

  // Not in Karkhana: a barcode typed from Carrefour's paper, or (last resort) made from the item code.
  const typed = q.trim().replace(/\s/g, "");
  const digits = /^\d+$/.test(typed);
  const exact = hits.find((h) => h.barcode === typed || h.item_no === typed);
  const typedEan = digits && (typed.length === 12 || typed.length === 13) ? eanFrom(typed) : "";
  const fromItem = digits && typed.length >= 5 && typed.length <= 7 && !exact ? eanFromItem(typed) : "";

  function onEnter(e) {
    e.preventDefault();
    if (exact) return add({ b: exact.barcode, n: exact.name, p: exact.sp, item: exact.item_no, saved: true });
    if (hits.length === 1) return add({ b: hits[0].barcode, n: hits[0].name, p: hits[0].sp, item: hits[0].item_no, saved: true });
    if (typedEan) return add({ b: typedEan, n: "", saved: false });
    if (digits && typed.length === 13) return toast({ type: "error", text: "That 13-digit barcode's last digit is wrong. Check it on Carrefour's paper." });
  }

  const checked = useMemo(() => items.map((x) => ({ ...x, fit: checkFitCf(x.b, s) })), [items, s]);
  const ready = checked.filter((x) => x.fit.ok);
  const total = ready.reduce((t, x) => t + (Number(x.qty) || 0), 0);
  const sample = ready[0] || { b: "2000003127702", n: "FS CHILD FLEECE STGR SHIRT 6-1" };
  const preview = useMemo(() => { try { return drawCarrefourLabel(sample, s).toDataURL("image/png"); } catch { return ""; } },
    [sample.b, sample.n, sample.p, s]); // eslint-disable-line react-hooks/exhaustive-deps

  function doPrint(test = false) {
    try {
      if (!test && !total) return toast({ type: "error", text: "Add articles to print" });
      const missing = ready.filter((x) => !String(x.n || "").trim());
      if (!test && missing.length && !confirm(`${missing.length} label(s) have no article name. Print them anyway?`)) return;
      const r = printLabels(test ? [{ b: sample.b, n: "TEST LABEL", qty: s.cols }] : ready, s);
      toast({ type: "ok", text: test ? "Test labels sent to the print window" : `${r.printed} Carrefour labels sent to the print window — choose the label printer` });
    } catch (e) { toast({ type: "error", text: e.message }); }
  }

  return (
    <>
      <PageHead title="Barcode labels" subtitle="Carrefour / Hyperstar · 13-digit barcode · label printer (203 dpi)">
        <button onClick={() => doPrint(true)} className="btn-quiet focus-ring h-10"><Icon name="grid" className="h-4 w-4" /> Test print</button>
        <button onClick={() => doPrint(false)} disabled={!total} className="btn-primary focus-ring h-10 px-4"><Icon name="print" className="h-4 w-4" /> Print {total || ""} label{total === 1 ? "" : "s"}</button>
      </PageHead>
      {modeTabs}
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-4">
          <Card className="space-y-2">
            <form onSubmit={onEnter} className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="barcode" className="h-5 w-5" /></span>
              <input ref={inputRef} autoFocus className="field h-12 pl-11 pr-10" placeholder="Carrefour barcode, item code (e.g. 312771) or name"
                value={q} onChange={(e) => setQ(e.target.value)} />
              {busy && <span className="absolute right-3 top-1/2 -translate-y-1/2"><Spinner /></span>}
            </form>
            {q.trim() && (
              <ul className="divide-y divide-line overflow-hidden rounded-control border border-line">
                {hits.map((h) => (
                  <li key={h.barcode}>
                    <button type="button" onClick={() => add({ b: h.barcode, n: h.name, p: h.sp, item: h.item_no, saved: true })} className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-paper">
                      <span className="min-w-0"><b className="block truncate text-ink">{h.name}</b>
                        <span className="text-xs text-mist tnum">{h.barcode} · item {h.item_no || "—"} · section {h.section || "—"}{h.active === false ? " · inactive" : ""}</span></span>
                      <span className="shrink-0 text-xs font-semibold text-signal">Add</span>
                    </button>
                  </li>
                ))}
                {!busy && !hits.length && !typedEan && !fromItem && <li className="px-3 py-2 text-sm text-mist">Not found in Karkhana's Carrefour articles.</li>}
                {typedEan && !exact && (
                  <li><button type="button" onClick={() => add({ b: typedEan, n: "", saved: false })} className="w-full px-3 py-2 text-left text-sm hover:bg-paper">
                    Use barcode <b className="tnum">{typedEan}</b> <span className="text-mist">(not saved in Karkhana — type the name below)</span></button></li>
                )}
                {fromItem && (
                  <li><button type="button" onClick={() => add({ b: fromItem, n: "", item: typed, saved: false })} className="w-full px-3 py-2 text-left text-sm hover:bg-paper">
                    Make from item code: <b className="tnum">{fromItem}</b>
                    <span className="block text-xs text-[#8a5a12]">Only if Carrefour gave no barcode: in some seasons Carrefour's barcode is not made from the item code (e.g. item 312771 = 2000003127702).</span></button></li>
                )}
              </ul>
            )}
          </Card>

          <Card className="!p-0">
            {checked.length === 0 ? (
              <Empty icon="barcode" title="No articles yet" hint="Type a Carrefour barcode, item code or name. Saved articles come from Karkhana's Carrefour section." />
            ) : (
              <table className="w-full text-sm">
                <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-2.5">Article</th><th className="px-3 py-2.5 text-center">Labels</th><th className="px-2 py-2.5" />
                </tr></thead>
                <tbody>
                  {checked.map((x) => (
                    <tr key={x.b} className="border-b border-line/70 align-top last:border-0">
                      <td className="px-4 py-2">
                        {x.saved ? <span className="block font-semibold text-ink">{x.n}</span>
                          : <input className="field h-9 text-sm" placeholder="Article name for the label" value={x.n} onChange={(e) => setItems((l) => l.map((y) => (y.b === x.b ? { ...y, n: e.target.value } : y)))} />}
                        <span className="text-xs text-mist tnum">{x.b}{x.item ? ` · item ${x.item}` : ""} </span>
                        {!x.saved && <Pill tone="warn">Not in Karkhana</Pill>}
                        {!x.fit.ok && <span className="block text-xs font-semibold text-danger">{x.fit.reason}</span>}
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input className="h-9 w-16 rounded-lg border border-line text-center font-bold tnum" inputMode="numeric" value={x.qty}
                          onChange={(e) => setItems((l) => l.map((y) => (y.b === x.b ? { ...y, qty: Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0) } : y)))} />
                      </td>
                      <td className="px-2 py-2 text-right">
                        <button onClick={() => setItems((l) => l.filter((y) => y.b !== x.b))} className="p-1.5 text-mist hover:text-danger" aria-label="Remove"><Icon name="trash" className="h-4 w-4" /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {checked.length > 0 && <p className="border-t border-line px-4 py-2 text-sm text-mist"><b className="text-ink">{total}</b> labels · {Math.ceil(total / s.cols) || 0} rows
              <button onClick={() => setItems([])} className="float-right text-xs font-semibold text-danger hover:underline">Clear list</button></p>}
          </Card>
        </div>

        <div className="space-y-4">
          <Card className="space-y-3">
            <div className="flex items-center justify-between"><h3 className="font-bold text-ink">Preview</h3><span className="text-xs text-mist">{s.labelW} × {s.labelH} mm · {s.cols} across</span></div>
            <div className="flex justify-center rounded-control bg-paper p-3">
              {preview && <img src={preview} alt="Carrefour label preview" className="max-w-full border border-line bg-white shadow-sm" style={{ width: `${Math.min(300, s.labelW * 6)}px`, imageRendering: "pixelated" }} />}
            </div>
          </Card>
          <Card className="space-y-3">
            <h3 className="font-bold text-ink">Label stock</h3>
            <select className="field" value={s.preset} onChange={(e) => { const p = CF_PRESETS.find((x) => x.id === e.target.value); if (p) setS((x) => ({ ...x, ...p, preset: p.id })); }}>
              {CF_PRESETS.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
            <label className="block"><span className="mb-1 block text-xs font-semibold text-mist">Name on top</span>
              <input className="field" value={s.company} onChange={(e) => set("company", e.target.value)} /></label>
            <label className="flex items-center gap-2 text-sm font-semibold text-ink"><input type="checkbox" className="h-5 w-5" checked={!!s.showPrice} onChange={(e) => set("showPrice", e.target.checked)} /> Print Carrefour's sale price</label>
            <div className="grid grid-cols-2 gap-2">
              <Num label="Move right (− left) mm" value={s.nudgeX} onChange={(v) => set("nudgeX", v)} />
              <Num label="Move down (− up) mm" value={s.nudgeY} onChange={(v) => set("nudgeY", v)} />
              {s.cols > 1 && <Num label="Gap between labels mm" value={s.gap || 0} onChange={(v) => set("gap", v)} />}
            </div>
            <button onClick={() => setS({ ...CF_DEFAULTS })} className="text-xs font-semibold text-signal hover:underline">Reset Carrefour layout</button>
          </Card>
          <Card className="space-y-1.5 text-xs text-mist">
            <h3 className="text-sm font-bold text-ink">In the print window</h3>
            <p>1. Printer: the label printer (ZDesigner GK420d).</p>
            <p>2. More settings → Margins: <b>None</b>, Scale: <b>100</b>, Headers and footers: off.</p>
            <p>3. Paper size from the driver: {(s.pageW / 25.4).toFixed(2)}″ × {(s.pageH / 25.4).toFixed(2)}″.</p>
          </Card>
        </div>
      </div>
    </>
  );
}
