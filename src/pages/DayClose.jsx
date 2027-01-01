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
  // null = the shop's current day (it runs from the last closing until the next one, like Nimbus).
  const [date, setDate] = useState(null);
  const q = useAsync(() => pos.day(shop.branch_id, date), [shop.branch_id, date]);
  const v = q.data || {};
  const closed = v.closed;
  const isCurrent = !date || (v.biz_date && v.date === v.biz_date);
  const canMove = has("closing.cash_move");
  const mv = useAsync(() => pos.cashMoves(shop.branch_id, date).catch(() => []), [shop.branch_id, date, q.data]);
  const [move, setMove] = useState({ direction: "out", kind: "ho", amount: "", note: "" });
  const [moveBusy, setMoveBusy] = useState(false);
  const m = v.cash_moves || {};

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
  const inflow = num(v.cash_sales) + num(v.customer_receipts) + num(v.misc_income) + num(m.in_total);
  const outflow = num(v.cash_refunds) + num(v.expenses) + num(v.supplier_payments) + num(m.out_total);
  async function addMove(e) {
    e.preventDefault();
    if (num(move.amount) <= 0) return toast({ type: "error", text: "Enter the amount" });
    setMoveBusy(true);
    try {
      await pos.cashMoveAdd({ branch_id: shop.branch_id, ...move, amount: num(move.amount) });
      toast({ type: "ok", text: `${move.direction === "in" ? "Cash in" : "Cash out"} ${rs(move.amount)} saved` });
      setMove((x) => ({ ...x, amount: "", note: "" }));
      q.reload();
    } catch (err) { toast({ type: "error", text: err.message }); } finally { setMoveBusy(false); }
  }
  async function voidMove(id) {
    if (!window.confirm("Remove this cash entry?")) return;
    try { await pos.cashMoveVoid(id); q.reload(); } catch (err) { toast({ type: "error", text: err.message }); }
  }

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
      <PageHead title="End of day" subtitle={shop.name}>
        {date && <button onClick={() => setDate(null)} className="btn-quiet focus-ring h-10 px-3 text-sm">Current day</button>}
        <input type="date" className="field h-10 w-auto" max={today()} value={date || v.date || ""} onChange={(e) => setDate(e.target.value || null)} aria-label="Pick a day" />
      </PageHead>

      {q.error ? (
        <ErrorNote error={q.error} onRetry={q.reload} />
      ) : q.loading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_minmax(0,360px)]">
          <div>
            <Card className="rise mirror mb-3 flex flex-wrap items-center gap-4">
              <span className={`facet reflect flex h-14 w-24 items-center justify-center rounded-xl text-lg font-extrabold text-snow ${closed ? "bg-gradient-to-br from-[#64748b] to-[#334155]" : "bg-gradient-to-br from-[#22c55e] to-[#15803d]"}`}>{closed ? "CLOSED" : "OPEN"}</span>
              <div className="min-w-0">
                <p className="text-md font-bold text-ink">{longDate(v.date || date)}</p>
                <p className="text-sm text-mist">
                  {v.opened_at ? `Day opened ${new Date(v.opened_at).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })} (last closing)` : "First day in the POS"}
                  {closed?.closed_at ? ` · closed ${new Date(closed.closed_at).toLocaleString("en-PK", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}` : ""}
                </p>
                {isCurrent && v.calendar_date && v.date !== v.calendar_date && (
                  <p className="text-xs font-semibold text-signal">{v.date > v.calendar_date ? "Today was closed, so new sales go into this next day." : "Still open from yesterday — close it to start the new day."}</p>
                )}
              </div>
            </Card>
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
                <Row k="From Head Office" v={rs(m.in_ho)} />
                <Row k="From bank" v={rs(m.in_bank)} />
                <Row k="From wallet / card" v={rs(m.in_wallet)} />
                <Row k="Misc. income" v={rs(v.misc_income)} />
                <Row k="Other" v={rs(m.in_other)} />
              </div>
              <div className="space-y-1 text-sm">
                <p className="mb-1 font-bold text-ink">Cash out (−) <span className="float-right tnum text-danger">{rs(outflow)}</span></p>
                <Row k="Cash refunds" v={rs(v.cash_refunds)} />
                <Row k="Supplier payments" v={rs(v.supplier_payments)} />
                <Row k="Cash to Head Office" v={rs(m.out_ho)} />
                <Row k="Cash to bank" v={rs(m.out_bank)} />
                <Row k="Cash to wallet / card" v={rs(m.out_wallet)} />
                <Row k="Expenses" v={rs(v.expenses)} />
                <Row k="Other" v={rs(m.out_other)} />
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
            <Card className="mt-3">
              <h3 className="mb-2 text-md font-bold text-ink">Cash in / out <span className="text-sm font-normal text-mist">— Head Office, bank, wallet or other</span></h3>
              {(mv.data || []).length > 0 && (
                <ul className="mb-3 divide-y divide-line rounded-control border border-line">
                  {(mv.data || []).map((x) => (
                    <li key={x.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                      <span className={`pill ${x.direction === "in" ? "bg-ok-soft text-ok" : "bg-danger/10 text-danger"}`}>{x.direction === "in" ? "In" : "Out"}</span>
                      <span className="min-w-0 flex-1 truncate text-ink">{{ ho: "Head Office", bank: "Bank", wallet: "Wallet / card", other: "Other" }[x.kind]}{x.note ? ` · ${x.note}` : ""}<span className="block text-xs text-mist">{x.created_name} · {new Date(x.created_at).toLocaleTimeString("en-PK", { hour: "numeric", minute: "2-digit" })}</span></span>
                      <span className="font-bold tnum text-ink">{rs(x.amount)}</span>
                      {canMove && !closed && <button onClick={() => voidMove(x.id)} className="focus-ring rounded p-1 text-mist hover:text-danger" aria-label="Remove entry">✕</button>}
                    </li>
                  ))}
                </ul>
              )}
              {canMove && !closed ? (
                <form onSubmit={addMove} className="grid gap-2 sm:grid-cols-[auto_1fr_120px]">
                  <div className="flex rounded-control border border-line p-1">
                    {[["out", "Cash out"], ["in", "Cash in"]].map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setMove((x) => ({ ...x, direction: k }))} className={`h-9 flex-1 whitespace-nowrap rounded-lg px-3 text-sm font-bold ${move.direction === k ? (k === "in" ? "bg-ok text-snow" : "bg-danger text-snow") : "text-ink"}`}>{l}</button>
                    ))}
                  </div>
                  <select className="field" value={move.kind} onChange={(e) => setMove((x) => ({ ...x, kind: e.target.value }))} aria-label="To or from">
                    <option value="ho">{move.direction === "in" ? "From Head Office" : "To Head Office"}</option>
                    <option value="bank">{move.direction === "in" ? "From bank" : "To bank (deposit)"}</option>
                    <option value="wallet">{move.direction === "in" ? "From wallet / card" : "To wallet / card"}</option>
                    <option value="other">Other</option>
                  </select>
                  <input className="field" inputMode="numeric" placeholder="Amount" value={move.amount} onChange={(e) => setMove((x) => ({ ...x, amount: e.target.value.replace(/[^0-9.]/g, "") }))} aria-label="Amount" />
                  <input className="field sm:col-span-2" placeholder={move.kind === "other" ? "What was it for? (required)" : "Note (optional) — e.g. given to Shahzad"} value={move.note} onChange={(e) => setMove((x) => ({ ...x, note: e.target.value }))} aria-label="Note" />
                  <button className="btn-primary focus-ring" disabled={moveBusy} type="submit">{moveBusy ? "Saving…" : "Save"}</button>
                </form>
              ) : !((mv.data || []).length) ? <p className="text-sm text-mist">No cash moved in or out.</p> : null}
            </Card>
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
            ) : isCurrent ? (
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
                <p className="text-sm text-mist">This day isn't closed. Open "Current day" to close the day that is running now.</p>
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
