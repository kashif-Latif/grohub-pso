import { useEffect, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import { Card, PageHead, Stat, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, num, today, longDate } from "../lib/format";

export default function DayClose() {
  const { shop, isAdmin } = useApp();
  const toast = useToast();
  const [date, setDate] = useState(today());
  const q = useAsync(() => pos.day(shop.branch_id, date), [shop.branch_id, date]);
  const v = q.data || {};
  const closed = v.closed;
  const isToday = date === today();

  const [counted, setCounted] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    setCounted("");
    setNote("");
  }, [date, shop.branch_id]);

  const diff = counted === "" ? null : num(counted) - num(v.expected_cash);

  async function close() {
    if (counted === "") return toast({ type: "error", text: "Count the cash and enter it" });
    setBusy(true);
    try {
      await pos.closeDay(shop.branch_id, num(counted), note.trim() || null);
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
            <Card className="mt-3 flex items-center justify-between">
              <span className="text-md font-bold text-ink">Cash that should be in the drawer</span>
              <span className="text-xl font-extrabold tnum text-signal">{rs(v.expected_cash)}</span>
            </Card>
          </div>

          <div>
            {closed ? (
              <Card className="space-y-3">
                <div className="flex items-center gap-2">
                  <Pill tone={Math.abs(closed.difference) < 1 ? "ok" : "warn"}>Closed</Pill>
                  <span className="text-sm text-mist">by {closed.closed_name}</span>
                </div>
                <div className="space-y-1.5 text-base">
                  <Row k="Counted cash" v={rs(closed.counted_cash)} />
                  <Row k="Expected" v={rs(closed.expected_cash)} />
                  <Row k="Difference" v={`${closed.difference >= 0 ? "+" : ""}${rs(closed.difference)}`} strong tone={Math.abs(closed.difference) < 1 ? "ok" : "danger"} />
                </div>
                {closed.note && <p className="rounded-control bg-paper p-3 text-sm text-mist">{closed.note}</p>}
                {isAdmin && (
                  <button onClick={reopen} disabled={busy} className="btn-quiet focus-ring w-full">
                    {busy ? "…" : "Reopen day"}
                  </button>
                )}
              </Card>
            ) : isToday ? (
              <Card className="space-y-3">
                <h3 className="text-md font-bold text-ink">Close the day</h3>
                <div>
                  <label className="label">Cash counted in drawer</label>
                  <input className="field" inputMode="numeric" value={counted} onChange={(e) => setCounted(e.target.value)} placeholder={rs(v.expected_cash)} />
                </div>
                {diff !== null && (
                  <p className={`text-base font-semibold ${Math.abs(diff) < 1 ? "text-ok" : "text-danger"}`}>
                    {Math.abs(diff) < 1 ? "Tallies exactly" : diff < 0 ? `Short by ${rs(-diff)}` : `Over by ${rs(diff)}`}
                  </p>
                )}
                <div>
                  <label className="label">Reason (needed if short/over)</label>
                  <input className="field" value={note} onChange={(e) => setNote(e.target.value)} />
                </div>
                <button onClick={close} disabled={busy} className="btn-primary focus-ring w-full">
                  {busy ? "Closing…" : "Close day"}
                </button>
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
