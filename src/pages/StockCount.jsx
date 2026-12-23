import { useEffect, useMemo, useRef, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Stat, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, num, qty, timeOf, longDate } from "../lib/format";
import { searchProducts } from "../lib/search";

const STATUS = {
  open: { tone: "signal", label: "Counting" },
  submitted: { tone: "warn", label: "Submitted" },
  approved: { tone: "ok", label: "Approved" },
  cancelled: { tone: "plain", label: "Cancelled" },
};
const when = (ts) => (ts ? `${longDate(ts)}, ${timeOf(ts)}` : "—");

/**
 * Physical stock count, like Nimbus "Stock Count": staff scan every article on
 * the shelves, submit, and Head Office reviews the short / extra list and
 * approves. Approval sets shop stock to the counted numbers (each difference is
 * written to the stock ledger). Sales made while the count is running are
 * allowed for by the database, so the shop does not have to close.
 */
export default function StockCount() {
  const { shop, isAdmin: headOffice, can } = useApp();
  const isAdmin = headOffice || !!can?.stock; // shop managers approve their own counts
  const toast = useToast();
  const cur = useAsync(() => pos.countCurrent(shop.branch_id), [shop.branch_id]);
  const hist = useAsync(() => pos.countHistory(shop.branch_id), [shop.branch_id]);
  const count = cur.data || null;

  // Product list from the till cache (works on weak internet).
  const [products, setProducts] = useState([]);
  useEffect(() => {
    let live = true;
    pos.cachedCatalog(shop.branch_id).then((c) => live && c.length && setProducts(c));
    pos.catalogFresh(shop.branch_id).then((c) => live && setProducts(c)).catch(() => {});
    return () => { live = false; };
  }, [shop.branch_id]);
  const byBarcode = useMemo(() => {
    const m = new Map();
    for (const p of products) if (p.b) m.set(String(p.b), p);
    return m;
  }, [products]);

  // Counted lines, kept locally so scanning is instant.
  const [lines, setLines] = useState([]);
  useEffect(() => { setLines(count?.lines || []); }, [count]);
  const pieces = lines.reduce((t, l) => t + num(l.counted), 0);

  const [note, setNote] = useState("");
  const [term, setTerm] = useState("");
  const [step, setStep] = useState("1");
  const [last, setLast] = useState(null);
  const [filter, setFilter] = useState("");
  const [busy, setBusy] = useState(false);
  const [review, setReview] = useState(null);
  const scanRef = useRef(null);

  const results = useMemo(() => {
    const t = term.trim();
    if (!t || byBarcode.has(t)) return [];
    return searchProducts(products, t, { limit: 12 });
  }, [term, products, byBarcode]);

  async function start() {
    setBusy(true);
    try {
      const r = await pos.countOpen(shop.branch_id, note.trim() || null);
      toast({ type: "ok", text: `Count ${r.count_no} started` });
      setNote("");
      cur.reload();
      hist.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function addCount(p, amount, set = false) {
    if (!count || !p) return;
    try {
      const v = await pos.countScan(count.id, p.id, amount, set);
      setLines((ls) => [{ product_id: p.id, barcode: p.b, name: p.n, counted: v }, ...ls.filter((l) => l.product_id !== p.id)]);
      setLast({ name: p.n, counted: v });
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  function onScan(e) {
    e.preventDefault();
    const t = term.trim();
    if (!t) return;
    const p = byBarcode.get(t) || (results.length === 1 ? results[0] : null);
    if (!p) {
      if (!results.length) toast({ type: "error", text: `No article matches "${t}"` });
      return;
    }
    addCount(p, Math.max(1, num(step) || 1));
    setTerm("");
    scanRef.current?.focus();
  }

  async function submit() {
    if (!window.confirm("Submit this count? Counting stops and Head Office will review it.")) return;
    setBusy(true);
    try {
      await pos.countSubmit(count.id);
      toast({ type: "ok", text: "Count submitted for approval" });
      cur.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function openReview(id) {
    try {
      setReview(await pos.countReview(id));
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  async function approve() {
    if (!window.confirm("Approve? The shop's stock will be set to the counted numbers. Anything not counted becomes 0.")) return;
    setBusy(true);
    try {
      const r = await pos.countApprove(review.id);
      toast({ type: "ok", text: `Approved. Short ${rs(r.short_value)}, extra ${rs(r.extra_value)}` });
      setReview(null);
      cur.reload();
      hist.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function cancel(id) {
    if (!window.confirm("Cancel this count? Nothing counted will be applied.")) return;
    try {
      await pos.countCancel(id);
      toast({ type: "ok", text: "Count cancelled" });
      setReview(null);
      cur.reload();
      hist.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  const shown = useMemo(() => {
    const f = filter.trim().toLowerCase();
    const ls = f ? lines.filter((l) => String(l.barcode).includes(f) || String(l.name).toLowerCase().includes(f)) : lines;
    return ls.slice(0, 150);
  }, [lines, filter]);

  const rv = review?.lines || [];
  const short = rv.filter((l) => num(l.variance) < 0);
  const extra = rv.filter((l) => num(l.variance) > 0);
  const sum = (a, k) => a.reduce((t, l) => t + num(l[k]), 0);

  return (
    <>
      <PageHead title="Stock count" subtitle={`${shop.name} · count the shelves, then the manager or Head Office approves`} />

      {cur.error ? (
        <ErrorNote error={cur.error} onRetry={cur.reload} />
      ) : cur.loading ? (
        <Skeleton className="h-48" />
      ) : !count ? (
        <Card className="max-w-2xl space-y-4">
          <div>
            <h3 className="text-md font-bold text-ink">Start a stock count</h3>
            <ol className="mt-2 list-decimal space-y-1 pl-5 text-sm text-mist">
              <li>Start the count. Selling can carry on as normal.</li>
              <li>Scan every article on the shelves. Scan again to add one more, or set a number.</li>
              <li>Submit when the whole shop is done.</li>
              <li>The manager or Head Office reviews what's short or extra and approves. Stock is then corrected.</li>
            </ol>
            <p className="mt-3 rounded-control bg-signal-soft/70 px-3 py-2 text-sm font-semibold text-signal">
              Anything not scanned is counted as 0 when the count is approved.
            </p>
          </div>
          <div>
            <label className="label">Note (optional)</label>
            <input className="field" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Month-end count" />
          </div>
          <button onClick={start} disabled={busy} className="btn-primary focus-ring w-full sm:w-auto">
            <Icon name="check" className="h-4 w-4" /> {busy ? "Starting…" : "Start count"}
          </button>
        </Card>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Stat label={count.count_no} value={STATUS[count.status]?.label || count.status} icon="check" tone="signal" sub={`Started by ${count.opened_name || "—"} · ${when(count.opened_at)}`} />
            <Stat label="Pieces counted" value={qty(pieces)} icon="box" />
            <Stat label="Articles counted" value={qty(lines.length)} icon="tag" />
          </div>

          {count.status === "open" ? (
            <Card className="space-y-3">
              <form onSubmit={onScan} className="flex gap-2">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-mist"><Icon name="barcode" className="h-6 w-6" /></span>
                  <input ref={scanRef} autoFocus className="field h-14 pl-12 text-lg" placeholder="Scan barcode or type a name" value={term} onChange={(e) => setTerm(e.target.value)} />
                </div>
                <div className="w-24">
                  <input className="field h-14 text-center text-lg tnum" inputMode="numeric" value={step} onChange={(e) => setStep(e.target.value)} title="Pieces added per scan" aria-label="Pieces per scan" />
                </div>
                <button className="btn-primary focus-ring h-14 px-6 text-lg" type="submit">Add</button>
              </form>
              <p className="text-xs text-mist">The box next to the scanner is how many pieces each scan adds (normally 1).</p>
              {results.length > 0 && (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {results.map((p) => (
                    <button key={p.id} onClick={() => { addCount(p, Math.max(1, num(step) || 1)); setTerm(""); scanRef.current?.focus(); }}
                      className="press flex items-center justify-between gap-2 rounded-control border border-line bg-white px-3 py-2 text-left hover:border-signal/50 focus-ring">
                      <span className="min-w-0"><span className="block truncate font-semibold text-ink">{p.n}</span><span className="block text-xs text-mist">{p.b}</span></span>
                      <Icon name="plus" className="h-4 w-4 shrink-0 text-signal" />
                    </button>
                  ))}
                </div>
              )}
              {last && (
                <p className="rounded-control bg-ok/10 px-3 py-2 text-sm font-semibold text-ok">
                  {last.name}: {qty(last.counted)} counted
                </p>
              )}
              <div className="flex flex-wrap gap-2 border-t border-line pt-3">
                <button onClick={submit} disabled={busy || lines.length === 0} className="btn-primary focus-ring">Submit count</button>
                {isAdmin && <button onClick={() => openReview(count.id)} className="btn-quiet focus-ring">Review differences</button>}
                {isAdmin && <button onClick={() => cancel(count.id)} className="btn-quiet focus-ring text-danger">Cancel count</button>}
              </div>
            </Card>
          ) : (
            <Card className="space-y-3">
              <p className="text-base text-ink">
                Submitted by <b>{count.submitted_name || "—"}</b> on {when(count.submitted_at)}.{" "}
                {isAdmin ? "Review the differences and approve to correct the stock." : "Waiting for the manager or Head Office to approve."}
              </p>
              {isAdmin && (
                <div className="flex flex-wrap gap-2">
                  <button onClick={() => openReview(count.id)} className="btn-primary focus-ring">Review &amp; approve</button>
                  <button onClick={() => cancel(count.id)} className="btn-quiet focus-ring text-danger">Cancel count</button>
                </div>
              )}
            </Card>
          )}

          <Card className="!p-0">
            <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
              <h3 className="text-md font-bold text-ink">Counted so far</h3>
              <input className="field h-9 max-w-xs text-sm" placeholder="Find in count" value={filter} onChange={(e) => setFilter(e.target.value)} />
            </div>
            {lines.length === 0 ? (
              <Empty icon="barcode" title="Nothing counted yet" hint="Scan the first article." />
            ) : (
              <ul className="max-h-[50vh] divide-y divide-line overflow-y-auto">
                {shown.map((l) => (
                  <li key={l.product_id} className="flex items-center gap-3 px-4 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-ink">{l.name}</p>
                      <p className="text-xs text-mist">{l.barcode}</p>
                    </div>
                    {count.status === "open" ? (
                      <div className="flex items-center gap-1.5">
                        <button onClick={() => addCount({ id: l.product_id, b: l.barcode, n: l.name }, -1)} className="press flex h-9 w-9 items-center justify-center rounded-lg border border-line hover:bg-paper" aria-label="One less"><Icon name="minus" className="h-4 w-4" /></button>
                        <input className="h-9 w-16 rounded-lg border border-line text-center font-bold tnum" defaultValue={l.counted} key={l.counted}
                          onBlur={(e) => num(e.target.value) !== num(l.counted) && addCount({ id: l.product_id, b: l.barcode, n: l.name }, num(e.target.value), true)} inputMode="numeric" />
                        <button onClick={() => addCount({ id: l.product_id, b: l.barcode, n: l.name }, 1)} className="press flex h-9 w-9 items-center justify-center rounded-lg border border-line hover:bg-paper" aria-label="One more"><Icon name="plus" className="h-4 w-4" /></button>
                      </div>
                    ) : (
                      <span className="font-bold tnum text-ink">{qty(l.counted)}</span>
                    )}
                  </li>
                ))}
                {lines.length > shown.length && <li className="px-4 py-2 text-xs text-mist">Showing {shown.length} of {lines.length}. Use "Find in count" to see the rest.</li>}
              </ul>
            )}
          </Card>
        </div>
      )}

      <div className="mt-6">
        <h3 className="mb-2 text-md font-bold text-ink">Past counts</h3>
        {hist.loading ? (
          <Skeleton className="h-24" />
        ) : !(hist.data || []).length ? (
          <Card><Empty icon="check" title="No counts yet" hint="Finished counts will show here." /></Card>
        ) : (
          <Card className="!p-0">
            <ul className="divide-y divide-line">
              {hist.data.map((c) => (
                <li key={c.id}>
                  <button onClick={() => (isAdmin || c.status === "approved") && openReview(c.id)} className="flex w-full flex-wrap items-center gap-x-4 gap-y-1 px-4 py-3 text-left hover:bg-paper/60">
                    <span className="font-bold text-ink">{c.count_no}</span>
                    <Pill tone={STATUS[c.status]?.tone}>{STATUS[c.status]?.label || c.status}</Pill>
                    <span className="text-sm text-mist">{when(c.opened_at)}</span>
                    {c.status === "approved" && (
                      <span className="ml-auto text-sm tnum">
                        {qty(c.pieces_counted)} pcs · <span className="text-danger">short {rs(c.short_value)}</span> · <span className="text-ok">extra {rs(c.extra_value)}</span>
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>

      <Modal
        open={!!review}
        onClose={() => setReview(null)}
        title={review ? `${review.count_no} · differences` : ""}
        wide
        footer={
          review && review.status !== "approved" && review.status !== "cancelled" && isAdmin ? (
            <div className="flex gap-2">
              <button onClick={() => cancel(review.id)} className="btn-quiet focus-ring flex-1 text-danger">Cancel count</button>
              <button onClick={approve} disabled={busy} className="btn-primary focus-ring flex-1">{busy ? "Approving…" : "Approve & correct stock"}</button>
            </div>
          ) : null
        }
      >
        {review && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2 text-sm">
              <div className="rounded-control bg-danger/10 px-3 py-2"><b className="text-danger">Short</b> {qty(-sum(short, "variance"))} pcs · {rs(-sum(short, "value"))}</div>
              <div className="rounded-control bg-ok/10 px-3 py-2"><b className="text-ok">Extra</b> {qty(sum(extra, "variance"))} pcs · {rs(sum(extra, "value"))}</div>
            </div>
            {rv.length === 0 ? (
              <Empty icon="check" title="No differences" hint="Counted stock matches the system." />
            ) : (
              <div className="max-h-[55vh] overflow-auto rounded-control border border-line">
                <table className="w-full text-sm">
                  <thead className="sticky top-0 bg-paper text-left text-xs uppercase tracking-wide text-mist">
                    <tr><th className="px-3 py-2">Article</th><th className="px-3 py-2 text-right">Counted</th><th className="px-3 py-2 text-right">System</th><th className="px-3 py-2 text-right">Diff</th><th className="px-3 py-2 text-right">Value</th></tr>
                  </thead>
                  <tbody>
                    {rv.slice(0, 500).map((l, i) => (
                      <tr key={i} className="border-t border-line/70">
                        <td className="px-3 py-1.5"><span className="block font-semibold text-ink">{l.name}</span><span className="text-xs text-mist">{l.barcode}</span></td>
                        <td className="px-3 py-1.5 text-right tnum">{qty(l.counted)}</td>
                        <td className="px-3 py-1.5 text-right tnum text-mist">{qty(l.expected)}</td>
                        <td className={`px-3 py-1.5 text-right font-bold tnum ${num(l.variance) < 0 ? "text-danger" : "text-ok"}`}>{num(l.variance) > 0 ? "+" : ""}{qty(l.variance)}</td>
                        <td className="px-3 py-1.5 text-right tnum">{rs(l.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {rv.length > 500 && <p className="px-3 py-2 text-xs text-mist">Showing the 500 biggest of {rv.length} differences.</p>}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
