import { useEffect, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import { Card, PageHead, Stat, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, num, today, longDate } from "../lib/format";

// Pakistani notes and coins, counted like Nimbus "Cash Notes Entry": count × value = total.
const DEFAULT_NOTES = [5000, 1000, 500, 100, 50, 20, 10, 5, 2, 1];
const notesTotal = (n, list) => list.reduce((t, d) => t + d * num(n[d]), 0);

export default function DayClose() {
  const { shop, has, config } = useApp();
  // Notes from System configuration (Sale tab) plus the small coins; the system cash is shown only with the right.
  const cfgNotes = (config?.sale?.cash_notes || []).map(Number).filter((x) => x > 0);
  const NOTES = cfgNotes.length ? [...new Set([...cfgNotes, 5, 2, 1])].sort((a, b) => b - a) : DEFAULT_NOTES;
  const sys = has("closing.system_cash");
  const toast = useToast();
  const [date, setDate] = useState(today());
  const q = useAsync(() => pos.day(shop.branch_id, date), [shop.branch_id, date]);
  const v = q.data || {};
  const closed = v.closed;
  const isToday = date === today();

  const [notes, setNotes] = useState({});
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setNotes({});
    setNote("");
  }, [date, shop.branch_id]);

  const touched = NOTES.some((d) => notes[d] !== undefined && notes[d] !== "");
  const counted = touched ? notesTotal(notes, NOTES) : "";
  const diff = counted === "" ? null : num(counted) - num(v.expected_cash);
  const inflow = num(v.cash_sales) + num(v.customer_receipts);
  const outflow = num(v.cash_refunds) + num(v.expenses) + num(v.supplier_payments);

  async function close() {
    if (counted === "") return toast({ type: "error", text: "Count the notes in the drawer and enter how many of each" });
    setBusy(true);
    try {
      const counts = Object.fromEntries(NOTES.filter((d) => num(notes[d]) > 0).map((d) => [d, num(notes[d])]));
      await pos.closeDay(shop.branch_id, num(counted), note.trim() || null, counts);
      toast({ type: "ok", text: "Day closed" });
      q.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function reopen() {
    setBusy(true);
    try {
      await pos.reopenDay(shop.branch_id, date);
      toast({ type: "ok", text: "Day reopened" });
      q.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Day closing" subtitle={shop.name}>
        <input type="date" className="field h-10 w-auto" max={today()} value={date} onChange={(e) => setDate(e.target.value)} />
      </PageHead>

      {q.error ? (
        <ErrorNote error={q.error} onRetry={q.reload} />
      ) : q.loading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,360px)]">
          <div>
            <p className="mb-3 text-sm font-semibold text-mist">{longDate(v.date || date)}</p>
            {sys ? (<>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Stat label="Net sales" value={rs(v.net_sales)} tone="signal" icon="coins" />
              <Stat label="Opening cash" value={rs(v.opening_cash)} tone="plain" icon="wallet" />
              <Stat label="Cash sales" value={rs(v.cash_sales)} tone="soft" icon="cart" />
              <Stat label="Card / Jazz" value={rs(num(v.card_sales) + num(v.jazz_sales))} tone="plain" icon="tag" />
              <Stat label="Cash refunds" value={rs(v.cash_refunds)} tone="plain" icon="return" />
              <Stat label="Expenses" value={rs(v.expenses)} tone="plain" icon="percent" />
              {num(v.customer_receipts) + num(v.customer_receipts_other) > 0 && (
                <Stat label="Udhaar received" value={rs(num(v.customer_receipts) + num(v.customer_receipts_other))} sub={`Cash ${rs(v.customer_receipts)}`} tone="plain" icon="user" />
              )}
              {num(v.supplier_payments) > 0 && <Stat label="Paid to suppliers (cash)" value={rs(v.supplier_payments)} tone="plain" icon="truck" />}
            </div>
            <Card className="mt-3 grid gap-4 sm:grid-cols-2">
              <div className="space-y-1 text-sm">
                <p className="mb-1 font-bold text-ink">Cash in (+) <span className="float-right tnum text-ok">{rs(inflow)}</span></p>
                <Row k="Cash sales" v={rs(v.cash_sales)} />
                <Row k="Customer receipts (udhaar)" v={rs(v.customer_receipts)} />
              </div>
              <div className="space-y-1 text-sm">
                <p className="mb-1 font-bold text-ink">Cash out (−) <span className="float-right tnum text-danger">{rs(outflow)}</span></p>
                <Row k="Cash refunds" v={rs(v.cash_refunds)} />
                <Row k="Expenses" v={rs(v.expenses)} />
                <Row k="Supplier payments" v={rs(v.supplier_payments)} />
              </div>
            </Card>
            <Card className="mt-3 flex items-center justify-between">
              <span className="text-md font-bold text-ink">Cash that should be in the drawer <span className="block text-xs font-normal text-mist">opening {rs(v.opening_cash)} + in {rs(inflow)} − out {rs(outflow)}</span></span>
              <span className="text-xl font-extrabold tnum text-signal">{rs(v.expected_cash)}</span>
            </Card>
            </>) : (
              <Card>
                <p className="text-md font-bold text-ink">Blind count</p>
                <p className="mt-1 text-sm text-mist">Count every note and coin in the drawer and enter how many of each. Head Office sees the difference.</p>
              </Card>
            )}
          </div>

          <div>
            {closed ? (
              <Card className="space-y-3">
                <div className="flex items-center gap-2">
                  <Pill tone={!sys || Math.abs(closed.difference) < 1 ? "ok" : "warn"}>Closed</Pill>
                  <span className="text-sm text-mist">by {closed.closed_name}</span>
                </div>
                <div className="space-y-1.5 text-base">
                  <Row k="Counted cash" v={rs(closed.counted_cash)} />
                  {sys && <Row k="Expected" v={rs(closed.expected_cash)} />}
                  {sys && <Row k="Difference" v={`${closed.difference >= 0 ? "+" : ""}${rs(closed.difference)}`} strong tone={Math.abs(closed.difference) < 1 ? "ok" : "danger"} />}
                </div>
                {closed.cash_notes && Object.keys(closed.cash_notes).length > 0 && (
                  <div className="rounded-control border border-line p-2 text-sm">
                    {NOTES.filter((d) => closed.cash_notes[d]).map((d) => (
                      <Row key={d} k={`Rs ${d.toLocaleString("en-PK")} × ${closed.cash_notes[d]}`} v={rs(d * closed.cash_notes[d])} />
                    ))}
                  </div>
                )}
                {closed.note && <p className="rounded-control bg-paper p-3 text-sm text-mist">{closed.note}</p>}
                {has("closing.reopen") && (
                  <button onClick={reopen} disabled={busy} className="btn-quiet focus-ring w-full">
                    {busy ? "…" : "Reopen day"}
                  </button>
                )}
              </Card>
            ) : isToday ? (
              <Card className="space-y-3">
                <h3 className="text-md font-bold text-ink">Close the day</h3>
                <div className="overflow-hidden rounded-control border border-line">
                  <table className="w-full text-sm">
                    <thead className="bg-paper text-left text-xs uppercase tracking-wide text-mist">
                      <tr><th className="px-3 py-2">Note</th><th className="px-2 py-2 text-center">How many</th><th className="px-3 py-2 text-right">Total</th></tr>
                    </thead>
                    <tbody>
                      {NOTES.map((d, i) => (
                        <tr key={d} className="border-t border-line/70">
                          <td className="px-3 py-1 font-semibold text-ink tnum">{d >= 10 ? `Rs ${d.toLocaleString("en-PK")}` : `Rs ${d} coin`}</td>
                          <td className="px-2 py-1 text-center">
                            <input className="h-9 w-20 rounded-lg border border-line bg-tint-amber/30 text-center font-bold tnum focus:border-signal focus:outline-none" inputMode="numeric"
                              value={notes[d] ?? ""} placeholder="0" autoFocus={i === 0 && window.matchMedia("(min-width: 1024px)").matches}
                              onChange={(e) => setNotes((n) => ({ ...n, [d]: e.target.value.replace(/\D/g, "") }))}
                              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.closest("tr")?.nextElementSibling?.querySelector("input")?.focus(); } }} />
                          </td>
                          <td className="px-3 py-1 text-right tnum">{num(notes[d]) ? rs(d * num(notes[d])) : "—"}</td>
                        </tr>
                      ))}
                      <tr className="border-t-2 border-line bg-paper font-extrabold">
                        <td className="px-3 py-2">Cash counted</td><td />
                        <td className="px-3 py-2 text-right tnum text-ink">{rs(notesTotal(notes, NOTES))}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                {sys && diff !== null && (
                  <p className={`text-base font-semibold ${Math.abs(diff) < 1 ? "text-ok" : "text-danger"}`}>
                    {Math.abs(diff) < 1 ? "Tallies exactly" : diff < 0 ? `Short by ${rs(-diff)}` : `Over by ${rs(diff)}`}
                  </p>
                )}
                <div>
                  <label className="label">Reason (needed if short/over)</label>
                  <input className="field" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                {has("closing.save") ? (
                  <button onClick={close} disabled={busy} className="btn-primary focus-ring w-full">
                    {busy ? "Closing…" : "Close day"}
                  </button>
                ) : <p className="text-sm text-mist">Your group can't close the day.</p>}
              </Card>
            ) : (
              <Card>
                <p className="text-sm text-mist">This day isn't closed. Closing is done on the day itself.</p>
              </Card>
            )}
          </div>
        </div>
      )}
    </>
  );
}

function Row({ k, v, strong, tone }) {
  const c = tone === "ok" ? "text-ok" : tone === "danger" ? "text-danger" : "text-ink";
  return (
    <div className="flex justify-between">
      <span className="text-mist">{k}</span>
      <span className={`tnum ${strong ? `font-extrabold ${c}` : "font-semibold text-ink"}`}>{v}</span>
    </div>
  );
}
