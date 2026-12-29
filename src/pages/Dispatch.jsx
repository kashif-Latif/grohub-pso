import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, ErrorNote, Pill, Tabs } from "../components/ui";
import { Spinner, Skeleton } from "../components/Loader";
import { rs, qty, num, today, timeOf } from "../lib/format";
import {
  expandCode, matchBranch, shortLabel, brandOf, sortLikePaper, readDispatchExcel, downloadDispatchTemplate,
  readDispatchPhoto, printGrns, grnsPdf, grnsXlsx, nimbusDate,
} from "../lib/dispatch";

/**
 * Head Office dispatch sheet -> GRNs.
 * The handwritten (or Excel) sheet lists each item once with a quantity for every branch.
 * This screen turns it into Nimbus-style Good Receipt Notes: one per branch, one per barcode,
 * or custom groups, for all branches or only the ticked ones. Stock goes straight into each
 * shop. Item prices are never changed: a sheet S.P that differs from the POS is only flagged.
 */
const DRAFT_KEY = "grohub-pos-dispatch-draft";
const GROUPS = ["A", "B", "C", "D", "E", "F"];
let seq = 0;
const newRow = (r = {}) => ({
  key: `r${Date.now()}${seq++}`, code: "", description: "", cp: null, sp: null, qty: {}, include: true, group: "A", note: "", doubt: [], ...r,
});
const norm = (x) => String(x ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`.replace(/[^0-9a-f-]/g, "0"));
const cellBase = "w-full min-w-0 rounded-md border border-line bg-white px-1.5 py-1 text-sm tnum text-ink outline-none focus:border-signal";
const cell = `${cellBase} text-right`;
const cellL = `${cellBase} text-left`;

function loadDraft() {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY) || "null"); } catch { return null; }
}

export default function Dispatch() {
  const { shop } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState("new");
  const setup = useAsync(() => pos.dispatchSetup(shop.branch_id), [shop.branch_id]);
  const shops = useMemo(() => sortLikePaper(setup.data?.shops || []), [setup.data]);
  const brand = useMemo(() => brandOf(shops), [shops]);

  return (
    <>
      <PageHead title="Head Office dispatch" subtitle="Turn the dispatch sheet into a GRN for each branch, in the Nimbus format" />
      <Tabs tabs={[["new", "New dispatch"], ["history", "Posted dispatches"]]} value={tab} onChange={setTab} />
      {setup.error ? (
        <ErrorNote error={setup.error} onRetry={setup.reload} />
      ) : setup.loading && !setup.data ? (
        <Skeleton className="h-64" />
      ) : shops.length === 0 ? (
        <Empty icon="store" title="No branches" hint="This catalog has no shops to send stock to." />
      ) : tab === "new" ? (
        <NewDispatch shop={shop} shops={shops} brand={brand} toast={toast} />
      ) : (
        <History shop={shop} brand={brand} toast={toast} />
      )}
    </>
  );
}

/* ====================================================================== */
function NewDispatch({ shop, shops, brand, toast }) {
  const draft = useRef(loadDraft()).current;
  const fresh = draft && draft.catalog === shop.catalog ? draft : null;
  const [rows, setRows] = useState(fresh?.rows || []);
  const [refs, setRefs] = useState(fresh?.refs || {});
  const [comments, setComments] = useState(fresh?.comments || {});
  const [picked, setPicked] = useState(fresh?.picked || shops.map((s) => s.branch_id));
  const [mode, setMode] = useState(fresh?.mode || "branch");
  const [sheetDate, setSheetDate] = useState(fresh?.sheetDate || today());
  const [source, setSource] = useState(fresh?.source || "manual");
  const [clientKey, setClientKey] = useState(fresh?.clientKey || uuid());
  const [provider, setProvider] = useState("gemini");
  const [reading, setReading] = useState("");
  const [readNote, setReadNote] = useState(fresh?.readNote || "");
  const [items, setItems] = useState({}); // barcode -> POS item (null = not found)
  const [seenPrices, setSeenPrices] = useState(false);
  const [busy, setBusy] = useState(false);
  const [posted, setPosted] = useState(null);
  const photoRef = useRef(null);
  const xlsRef = useRef(null);

  const labels = useMemo(() => Object.fromEntries(shops.map((s) => [s.branch_id, shortLabel(s, brand)])), [shops, brand]);
  const defaultComment = (s) => String(s.title || s.name).toUpperCase().replace(/^TOP SHOP\b/, "TOPSHOP");

  // Keep the work if the page is refreshed.
  useEffect(() => {
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ catalog: shop.catalog, rows, refs, comments, picked, mode, sheetDate, source, clientKey, readNote }));
    } catch { /* storage full or private mode */ }
  }, [shop.catalog, rows, refs, comments, picked, mode, sheetDate, source, clientKey, readNote]);

  // Look up every new barcode in the POS.
  const barcodes = useMemo(() => [...new Set(rows.map((r) => expandCode(r.code)).filter(Boolean))], [rows]);
  useEffect(() => {
    const missing = barcodes.filter((b) => !(b in items));
    if (!missing.length) return;
    let live = true;
    const t = setTimeout(async () => {
      try {
        const found = await pos.dispatchLookup(shop.branch_id, missing);
        if (!live) return;
        const map = Object.fromEntries(missing.map((b) => [b, null]));
        for (const it of found || []) map[it.barcode] = it;
        setItems((m) => ({ ...m, ...map }));
      } catch (e) { if (live) toast({ type: "error", text: e.message }); }
    }, 350);
    return () => { live = false; clearTimeout(t); };
  }, [barcodes, items, shop.branch_id, toast]);

  /* ---------- bringing the sheet in ---------- */
  function applySheet(sheet, src, note = "") {
    const map = {}; // paper label -> branch_id
    const unknown = [];
    const newRefs = {};
    for (const b of sheet.branches || []) {
      const id = matchBranch(b.label, shops);
      if (id) { map[b.label] = id; if (b.ref) newRefs[id] = String(b.ref); } else unknown.push(b.label);
    }
    // labels that appear only inside rows
    for (const r of sheet.rows || []) for (const k of Object.keys(r.qty || {})) if (!(k in map) && !unknown.includes(k)) {
      const id = matchBranch(k, shops);
      if (id) map[k] = id; else unknown.push(k);
    }
    const out = (sheet.rows || []).map((r) => {
      const q = {};
      for (const [k, v] of Object.entries(r.qty || {})) if (map[k] && num(v) > 0) q[map[k]] = num(q[map[k]]) + num(v);
      return newRow({ code: String(r.code ?? "").trim(), description: String(r.description ?? "").trim(), cp: r.cp ?? null, sp: r.sp ?? null, qty: q, doubt: Array.isArray(r.doubt) ? r.doubt : [] });
    }).filter((r) => r.code || r.description);
    if (!out.length) throw new Error("No item rows were found in the sheet");
    setRows(out);
    setRefs(newRefs);
    setComments({});
    setPicked(shops.map((s) => s.branch_id));
    setSource(src);
    setClientKey(uuid());
    setPosted(null);
    setSeenPrices(false);
    if (sheet.date && /^\d{4}-\d{2}-\d{2}$/.test(sheet.date)) setSheetDate(sheet.date);
    setReadNote([note, unknown.length ? `Columns not matched to a branch and left out: ${unknown.join(", ")}` : ""].filter(Boolean).join(" · "));
  }

  async function onPhoto(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setReading(`Reading ${f.name}…`);
    try {
      const r = await readDispatchPhoto(f, provider);
      applySheet(r.sheet, /\.pdf$/i.test(f.name) || f.type === "application/pdf" ? "pdf" : "photo", `Read by ${r.provider}. Check every row against the paper before posting.`);
      toast({ type: "ok", text: `${r.sheet.rows.length} rows read` });
    } catch (err) {
      toast({ type: "error", text: err.message });
    } finally { setReading(""); }
  }
  async function onExcel(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setReading(`Reading ${f.name}…`);
    try {
      const sheet = await readDispatchExcel(f);
      applySheet(sheet, "excel");
      toast({ type: "ok", text: `${sheet.rows.length} rows imported` });
    } catch (err) {
      toast({ type: "error", text: err.message });
    } finally { setReading(""); }
  }
  function startTyping() {
    if (rows.length && !confirm("Clear the current sheet and start a new one?")) return;
    setRows([newRow(), newRow(), newRow()]);
    setRefs({}); setComments({}); setPicked(shops.map((s) => s.branch_id));
    setSource("manual"); setClientKey(uuid()); setPosted(null); setReadNote(""); setSeenPrices(false); setSheetDate(today());
  }
  function clearAll() {
    if (!confirm("Clear this sheet?")) return;
    setRows([]); setRefs({}); setComments({}); setReadNote(""); setPosted(null); setClientKey(uuid()); setSeenPrices(false);
  }

  /* ---------- grid edits ---------- */
  // Editing a cell the reader was unsure about counts as checking it.
  const upd = (key, patch) => setRows((rs_) => rs_.map((r) => (r.key === key ? { ...r, ...patch, doubt: (r.doubt || []).filter((d) => !(d in patch)) } : r)));
  const setQty = (key, bid, v) => setRows((rs_) => rs_.map((r) => (r.key === key
    ? { ...r, qty: { ...r.qty, [bid]: v === "" ? null : num(v) }, doubt: (r.doubt || []).filter((d) => norm(d) !== norm(labels[bid])) } : r)));
  const togglePick = (bid) => setPicked((p) => (p.includes(bid) ? p.filter((x) => x !== bid) : [...p, bid]));
  function fillCpFromPos() {
    setRows((rs_) => rs_.map((r) => {
      const it = items[expandCode(r.code)];
      return r.cp == null || r.cp === "" ? (it ? { ...r, cp: Number(it.cost_price) } : r) : r;
    }));
  }

  /* ---------- checks ---------- */
  const view = rows.map((r) => {
    const barcode = expandCode(r.code);
    const it = barcode ? items[barcode] : undefined;
    const tot = picked.reduce((t, b) => t + num(r.qty[b]), 0);
    const totAll = shops.reduce((t, s) => t + num(r.qty[s.branch_id]), 0);
    const issues = [];
    const live = r.include && tot > 0;
    if (!barcode) issues.push({ t: "danger", m: "No code" });
    else if (it === undefined) issues.push({ t: "plain", m: "Checking…" });
    else if (it === null) issues.push({ t: "danger", m: "Not in POS" });
    else if (it.grn_locked) issues.push({ t: "danger", m: "Discontinued" });
    if (r.cp == null || r.cp === "") issues.push({ t: "danger", m: "C.P missing" });
    const spDiff = it && r.sp != null && r.sp !== "" && Number(r.sp) !== Number(it.retail_price);
    if (spDiff) issues.push({ t: "warn", m: `S.P differs: POS ${qty(it.retail_price)}` });
    if (r.doubt?.length) issues.push({ t: "warn", m: `Check: ${r.doubt.join(", ")}` });
    const blocking = live && issues.some((x) => x.t === "danger" || x.m === "Checking…");
    return { r, barcode, it, tot, totAll, issues, live, blocking, spDiff };
  });
  const colTotal = (bid) => view.reduce((t, v) => t + (v.r.include ? num(v.r.qty[bid]) : 0), 0);
  const blockers = view.filter((v) => v.blocking);
  const spDiffs = view.filter((v) => v.live && v.spDiff);

  /* ---------- the GRNs this will make ---------- */
  const grns = useMemo(() => {
    const out = [];
    for (const s of shops) {
      if (!picked.includes(s.branch_id)) continue;
      const lines = view.filter((v) => v.r.include && v.it && num(v.r.qty[s.branch_id]) > 0);
      if (!lines.length) continue;
      const groups = mode === "branch" ? [["", lines]]
        : mode === "barcode" ? lines.map((v) => [v.barcode, [v]])
          : GROUPS.map((g) => [g, lines.filter((v) => (v.r.group || "A") === g)]).filter(([, l]) => l.length);
      groups.forEach(([gk, ls], i) => {
        const ref = refs[s.branch_id] ? (groups.length > 1 ? `${refs[s.branch_id]}-${i + 1}` : refs[s.branch_id]) : "";
        const ln = ls.map((v) => ({
          product_id: v.it.id, barcode: v.it.barcode, name: v.it.name, retail_price: v.it.retail_price,
          qty: num(v.r.qty[s.branch_id]), cost_price: v.r.cp === "" || v.r.cp == null ? null : num(v.r.cp),
          sheet_price: v.r.sp === "" || v.r.sp == null ? null : num(v.r.sp), note: v.r.note || "",
        }));
        out.push({
          key: `${s.branch_id}-${gk}`, branch_id: s.branch_id, branch: s.name, ref, group: gk,
          comments: comments[s.branch_id] ?? defaultComment(s),
          lines: ln, total_qty: ln.reduce((t, l) => t + l.qty, 0), total_cost: ln.reduce((t, l) => t + l.qty * num(l.cost_price), 0),
        });
      });
    }
    return out;
  }, [view, shops, picked, mode, refs, comments]); // eslint-disable-line react-hooks/exhaustive-deps
  const grand = grns.reduce((t, g) => ({ q: t.q + g.total_qty, c: t.c + g.total_cost }), { q: 0, c: 0 });

  async function post() {
    if (!grns.length) return toast({ type: "error", text: "Nothing to post: tick at least one branch with quantities" });
    if (blockers.length) return toast({ type: "error", text: "Fix the red rows first (or untick them)" });
    if (spDiffs.length && !seenPrices) return toast({ type: "error", text: "Tick the box to confirm you have seen the S.P differences" });
    if (!confirm(`Post ${grns.length} GRN${grns.length > 1 ? "s" : ""} · ${qty(grand.q)} pieces · ${rs(grand.c)}?\nStock goes straight into each branch.`)) return;
    setBusy(true);
    try {
      const r = await pos.postDispatch({
        branch_id: shop.branch_id, client_key: clientKey, sheet_date: sheetDate, source, split_mode: mode,
        grid: rows.map(({ code, description, cp, sp, qty: q, include, group, note }) => ({ code, barcode: expandCode(code), description, cp, sp, qty: q, include, group, note })),
        grns: grns.map((g) => ({ branch_id: g.branch_id, ref: g.ref, comments: g.comments,
          lines: g.lines.map((l) => ({ product_id: l.product_id, qty: l.qty, cost_price: l.cost_price, sheet_price: l.sheet_price, note: l.note })) })),
      });
      setPosted(r);
      toast({ type: "ok", text: `${r.dispatch_no}: ${r.grn_count} GRNs posted · ${qty(r.total_qty)} pieces` });
      try { localStorage.removeItem(DRAFT_KEY); } catch { /* ignore */ }
      setRows([]); setRefs({}); setComments({}); setReadNote(""); setClientKey(uuid()); setSeenPrices(false);
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally { setBusy(false); }
  }

  const docOpts = (d) => ({ brand, location: "WareHouse", file: `${d.dispatch_no} GRNs` });
  const forPrint = (d) => (d.grns || []).map((g) => ({ ...g, dispatch_no: d.dispatch_no }));

  return (
    <div className="space-y-4">
      {posted && (
        <Card className="border-ok/40">
          <div className="flex flex-wrap items-center gap-3">
            <Icon name="check" className="h-6 w-6 text-ok" />
            <div className="min-w-0 flex-1">
              <p className="font-bold text-ink">{posted.dispatch_no} posted · {posted.grn_count} GRNs · {qty(posted.total_qty)} pieces · {rs(posted.total_cost)}</p>
              <p className="text-sm text-mist">{(posted.grns || []).map((g) => `${g.ref || g.grn_no} ${g.branch}`).join(" · ")}</p>
            </div>
            <PrintButtons d={posted} opts={docOpts(posted)} list={forPrint(posted)} toast={toast} />
          </div>
        </Card>
      )}

      <Card>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="text-md font-bold text-ink">1 · Bring in the sheet</h3>
            <p className="text-sm text-mist">A photo or PDF of the handwritten sheet, the Excel template, or type it in.</p>
          </div>
          <button onClick={() => downloadDispatchTemplate(shops.map((s) => labels[s.branch_id]))} className="btn-quiet focus-ring h-10 px-3 text-sm">
            <Icon name="download" className="h-4 w-4" /> Excel template
          </button>
        </div>
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <button onClick={() => photoRef.current?.click()} disabled={!!reading} className="btn-primary focus-ring">
            <Icon name="image" className="h-5 w-5" /> Photo or PDF
          </button>
          <button onClick={() => xlsRef.current?.click()} disabled={!!reading} className="btn-quiet focus-ring">
            <Icon name="upload" className="h-5 w-5" /> Excel file
          </button>
          <button onClick={startTyping} disabled={!!reading} className="btn-quiet focus-ring">
            <Icon name="edit" className="h-5 w-5" /> Type it in
          </button>
        </div>
        <input ref={photoRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf" className="hidden" onChange={onPhoto} />
        <input ref={xlsRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onExcel} />
        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-mist">
          <span>Photo reader:</span>
          <select className="rounded-md border border-line bg-white px-2 py-1 text-xs text-ink" value={provider} onChange={(e) => setProvider(e.target.value)}>
            <option value="gemini">Gemini first, Groq if it fails</option>
            <option value="groq">Groq first, Gemini if it fails</option>
          </select>
          <span>· Groq reads photos only; PDFs go to Gemini.</span>
        </div>
        {reading && <div className="mt-3 flex items-center gap-2 text-sm text-ink"><Spinner /> {reading}</div>}
        {readNote && <p className="mt-3 rounded-control bg-tint-amber/60 px-3 py-2 text-sm text-[#8a5a12]">{readNote}</p>}
      </Card>

      {rows.length > 0 && (
        <Card className="p-0 sm:p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 p-4 pb-2">
            <div>
              <h3 className="text-md font-bold text-ink">2 · Check the sheet</h3>
              <p className="text-sm text-mist">Code is the short code from the paper (44-373 = 4400373). Untick a branch to leave it out. Item prices in the POS are not changed.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-sm text-mist">Date <input type="date" className="ml-1 rounded-md border border-line bg-white px-2 py-1 text-sm text-ink" value={sheetDate} onChange={(e) => setSheetDate(e.target.value)} /></label>
              <button onClick={fillCpFromPos} className="btn-quiet focus-ring h-9 px-3 text-xs" title="Only blank C.P cells; uses the cost saved in the POS">Fill blank C.P from POS</button>
              <button onClick={clearAll} className="btn-quiet focus-ring h-9 px-3 text-xs text-danger">Clear</button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="sticky-first w-full min-w-[980px] text-sm">
              <thead className="bg-paper text-xs uppercase text-mist">
                <tr className="text-left">
                  <th className="w-8 px-2 py-2" />
                  <th className="w-28 px-2 py-2">Code</th>
                  <th className="min-w-[200px] px-2 py-2">Item</th>
                  <th className="w-20 px-2 py-2 text-right">C.P</th>
                  <th className="w-20 px-2 py-2 text-right">S.P</th>
                  {shops.map((s) => (
                    <th key={s.branch_id} className={`w-[76px] px-1 py-1 text-center ${picked.includes(s.branch_id) ? "" : "opacity-40"}`}>
                      <label className="flex cursor-pointer items-center justify-center gap-1" title={s.name}>
                        <input type="checkbox" checked={picked.includes(s.branch_id)} onChange={() => togglePick(s.branch_id)} />
                        <span className="text-ink">{labels[s.branch_id]}</span>
                      </label>
                      <input className={`${cellBase} mt-1 text-center text-xs`} placeholder="GRN no" value={refs[s.branch_id] || ""}
                        onChange={(e) => setRefs((m) => ({ ...m, [s.branch_id]: e.target.value }))} />
                    </th>
                  ))}
                  <th className="w-14 px-2 py-2 text-right">Total</th>
                  {mode === "custom" && <th className="w-16 px-2 py-2">Group</th>}
                  <th className="w-8 px-1 py-2" />
                </tr>
              </thead>
              <tbody>
                {view.map(({ r, it, totAll, issues }) => (
                  <tr key={r.key} className={`border-t border-line align-top ${r.include ? "" : "opacity-45"}`}>
                    <td className="px-2 py-2"><input type="checkbox" checked={r.include} onChange={(e) => upd(r.key, { include: e.target.checked })} title="Include this row" /></td>
                    <td className="px-2 py-1.5">
                      <input className={`${cellL}`} value={r.code} onChange={(e) => upd(r.key, { code: e.target.value })} placeholder="44-373" />
                      <span className="mt-0.5 block text-[11px] text-mist tnum">{expandCode(r.code) || "—"}</span>
                    </td>
                    <td className="px-2 py-1.5">
                      <span className="block font-medium text-ink">{it ? it.name : r.description || "—"}</span>
                      {it && r.description && <span className="block text-xs text-mist">Sheet: {r.description}</span>}
                      <div className="mt-1 flex flex-wrap gap-1">{issues.map((x, i) => <Pill key={i} tone={x.t}>{x.m}</Pill>)}</div>
                      {(issues.some((x) => x.m.startsWith("S.P")) || r.note) && (
                        <input className={`${cellL} mt-1 text-xs`} placeholder="Reason for the S.P difference (optional)" value={r.note} onChange={(e) => upd(r.key, { note: e.target.value })} />
                      )}
                    </td>
                    <td className="px-2 py-1.5"><input className={cell} inputMode="decimal" value={r.cp ?? ""} onChange={(e) => upd(r.key, { cp: e.target.value === "" ? null : e.target.value })} /></td>
                    <td className="px-2 py-1.5">
                      <input className={cell} inputMode="decimal" value={r.sp ?? ""} onChange={(e) => upd(r.key, { sp: e.target.value === "" ? null : e.target.value })} />
                      {it && <span className="mt-0.5 block text-right text-[11px] text-mist tnum">POS {qty(it.retail_price)}</span>}
                    </td>
                    {shops.map((s) => (
                      <td key={s.branch_id} className={`px-1 py-1.5 ${picked.includes(s.branch_id) ? "" : "opacity-40"}`}>
                        <input className={`${cell} ${r.doubt?.some((d) => norm(d) === norm(labels[s.branch_id])) ? "border-[#d39a2a] bg-tint-amber/40" : ""}`} inputMode="numeric"
                          value={r.qty[s.branch_id] ?? ""} onChange={(e) => setQty(r.key, s.branch_id, e.target.value)} />
                      </td>
                    ))}
                    <td className="px-2 py-2 text-right font-semibold tnum text-ink">{qty(totAll)}</td>
                    {mode === "custom" && (
                      <td className="px-2 py-1.5">
                        <select className={`${cellL}`} value={r.group || "A"} onChange={(e) => upd(r.key, { group: e.target.value })}>
                          {GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
                        </select>
                      </td>
                    )}
                    <td className="px-1 py-2">
                      <button onClick={() => setRows((x) => x.filter((y) => y.key !== r.key))} className="text-mist hover:text-danger" aria-label="Remove row"><Icon name="trash" className="h-4 w-4" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot className="border-t-2 border-line bg-paper font-semibold text-ink">
                <tr>
                  <td colSpan={5} className="px-2 py-2">
                    <button onClick={() => setRows((x) => [...x, newRow()])} className="text-sm text-signal hover:underline">+ Add row</button>
                    <span className="float-right text-xs uppercase text-mist">Pieces</span>
                  </td>
                  {shops.map((s) => <td key={s.branch_id} className={`px-1 py-2 text-right tnum ${picked.includes(s.branch_id) ? "" : "opacity-40"}`}>{qty(colTotal(s.branch_id))}</td>)}
                  <td className="px-2 py-2 text-right tnum">{qty(shops.reduce((t, s) => t + colTotal(s.branch_id), 0))}</td>
                  {mode === "custom" && <td />}
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </Card>
      )}

      {rows.length > 0 && (
        <Card>
          <h3 className="text-md font-bold text-ink">3 · How to split the GRNs</h3>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {[["branch", "One GRN per branch", "Like Nimbus: each branch gets one GRN with all its items."],
              ["barcode", "One GRN per barcode", "Each item for each branch is its own GRN."],
              ["custom", "Custom groups", "Give rows a group (A, B, C…). One GRN per group per branch."]].map(([k, t, h]) => (
              <label key={k} className={`cursor-pointer rounded-control border p-3 ${mode === k ? "border-signal bg-signal-soft" : "border-line"}`}>
                <input type="radio" name="split" className="mr-2" checked={mode === k} onChange={() => setMode(k)} />
                <span className="font-semibold text-ink">{t}</span>
                <span className="mt-0.5 block text-xs text-mist">{h}</span>
              </label>
            ))}
          </div>
          <p className="mt-2 text-xs text-mist">Only the ticked branches above get GRNs. Branch: {picked.length} of {shops.length} ticked.</p>

          <h4 className="mt-4 text-sm font-bold text-ink">These GRNs will be made ({grns.length})</h4>
          {grns.length === 0 ? (
            <p className="mt-1 text-sm text-mist">None yet: ticked branches have no quantities, or rows still need fixing.</p>
          ) : (
            <div className="mt-2 overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead className="text-left text-xs uppercase text-mist"><tr>
                  <th className="px-2 py-1">GRN no</th><th className="px-2 py-1">Branch</th><th className="px-2 py-1">Items</th>
                  <th className="px-2 py-1 text-right">Pieces</th><th className="px-2 py-1 text-right">Net total</th><th className="px-2 py-1">Comments</th>
                </tr></thead>
                <tbody>
                  {grns.map((g) => (
                    <tr key={g.key} className="border-t border-line">
                      <td className="px-2 py-1.5 tnum">{g.ref || <span className="text-mist">new</span>}</td>
                      <td className="px-2 py-1.5 text-ink">{g.branch}{g.group && mode === "custom" ? ` · ${g.group}` : ""}</td>
                      <td className="px-2 py-1.5 text-mist">{g.lines.length === 1 ? g.lines[0].barcode : `${g.lines.length} items`}</td>
                      <td className="px-2 py-1.5 text-right tnum">{qty(g.total_qty)}</td>
                      <td className="px-2 py-1.5 text-right tnum">{rs(g.total_cost)}</td>
                      <td className="px-2 py-1.5">
                        <input className={`${cellL}`} value={g.comments}
                          onChange={(e) => setComments((m) => ({ ...m, [g.branch_id]: e.target.value }))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr className="border-t-2 border-line font-semibold text-ink">
                  <td className="px-2 py-1.5" colSpan={3}>Total</td>
                  <td className="px-2 py-1.5 text-right tnum">{qty(grand.q)}</td>
                  <td className="px-2 py-1.5 text-right tnum">{rs(grand.c)}</td><td />
                </tr></tfoot>
              </table>
            </div>
          )}

          {blockers.length > 0 && (
            <p className="mt-3 rounded-control bg-danger/10 px-3 py-2 text-sm text-danger">
              {blockers.length} row{blockers.length > 1 ? "s need" : " needs"} fixing before posting: {blockers.map((v) => v.r.code || "(no code)").join(", ")}. Correct the code or C.P, or untick the row.
            </p>
          )}
          {spDiffs.length > 0 && (
            <label className="mt-3 flex items-start gap-2 rounded-control bg-tint-amber/60 px-3 py-2 text-sm text-[#8a5a12]">
              <input type="checkbox" className="mt-1" checked={seenPrices} onChange={(e) => setSeenPrices(e.target.checked)} />
              <span>
                <b>S.P on the sheet is different from the POS for {spDiffs.length} item{spDiffs.length > 1 ? "s" : ""}:</b>{" "}
                {spDiffs.map((v) => `${v.barcode} sheet ${qty(v.r.sp)} / POS ${qty(v.it.retail_price)}`).join(" · ")}.
                The POS price stays as it is and prints on the GRN. Change it in Change prices if the sheet is right. Tick to confirm you have seen this.
              </span>
            </label>
          )}
          <button onClick={post} disabled={busy || !grns.length || blockers.length > 0} className="btn-primary focus-ring mt-4 w-full">
            {busy ? "Posting…" : `Post ${grns.length} GRN${grns.length === 1 ? "" : "s"} · ${qty(grand.q)} pieces · ${rs(grand.c)}`}
          </button>
          <p className="mt-1 text-center text-xs text-mist">Supplier HEAD OFFICE · Payment mode Credit · stock goes straight into each branch.</p>
        </Card>
      )}
    </div>
  );
}

/* ====================================================================== */
function PrintButtons({ d, opts, list, toast }) {
  const run = async (fn) => { try { await fn(); } catch (e) { toast({ type: "error", text: e.message }); } };
  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={() => run(() => printGrns(list, opts))} className="btn-primary focus-ring h-10 px-3 text-sm"><Icon name="print" className="h-4 w-4" /> Print all</button>
      <button onClick={() => run(() => grnsPdf(list, opts))} className="btn-quiet focus-ring h-10 px-3 text-sm"><Icon name="download" className="h-4 w-4" /> PDF</button>
      <button onClick={() => run(() => grnsXlsx(list, { file: opts.file, brand: opts.brand }))} className="btn-quiet focus-ring h-10 px-3 text-sm"><Icon name="download" className="h-4 w-4" /> Excel</button>
    </div>
  );
}

function History({ shop, brand, toast }) {
  const list = useAsync(() => pos.dispatchList(shop.branch_id, 100), [shop.branch_id]);
  const [open, setOpen] = useState(null);
  const [loading, setLoading] = useState(null);
  async function show(id) {
    if (open?.id === id) return setOpen(null);
    setLoading(id);
    try { setOpen(await pos.dispatchGet(id)); } catch (e) { toast({ type: "error", text: e.message }); } finally { setLoading(null); }
  }
  if (list.error) return <ErrorNote error={list.error} onRetry={list.reload} />;
  if (list.loading) return <Skeleton className="h-40" />;
  if (!list.data?.length) return <Empty icon="truck" title="No dispatches yet" hint="Posted dispatch sheets show here, ready to reprint." />;
  return (
    <div className="space-y-2">
      {list.data.map((d) => (
        <Card key={d.id}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-bold text-ink">{d.dispatch_no} · {nimbusDate(d.sheet_date)} · {d.grn_count} GRNs · {qty(d.total_qty)} pieces · {rs(d.total_cost)}</p>
              <p className="text-xs text-mist">{d.branches} · {d.source || "manual"} · split {d.split_mode} · {d.created_name || ""} {timeOf(d.created_at)}</p>
            </div>
            <button onClick={() => show(d.id)} className="btn-quiet focus-ring h-10 px-3 text-sm">{loading === d.id ? "…" : open?.id === d.id ? "Hide" : "Open"}</button>
          </div>
          {open?.id === d.id && (
            <div className="mt-3 border-t border-line pt-3">
              <PrintButtons d={open} opts={{ brand, location: "WareHouse", file: `${open.dispatch_no} GRNs` }} list={(open.grns || []).map((g) => ({ ...g, dispatch_no: open.dispatch_no }))} toast={toast} />
              <ul className="mt-3 divide-y divide-line text-sm">
                {(open.grns || []).map((g) => (
                  <li key={g.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="min-w-0 flex-1 text-ink"><b>{g.ref || g.grn_no}</b> · {g.branch} · {(g.lines || []).length} items · {qty(g.total_qty)} pcs · {rs(g.total_cost)} <span className="text-xs text-mist">({g.grn_no})</span></span>
                    <button onClick={() => { try { printGrns([{ ...g, dispatch_no: open.dispatch_no }], { brand, location: "WareHouse" }); } catch (e) { toast({ type: "error", text: e.message }); } }}
                      className="text-sm font-semibold text-signal hover:underline">Print</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Card>
      ))}
    </div>
  );
}
