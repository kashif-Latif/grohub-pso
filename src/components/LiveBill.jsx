import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { rs, qty, num, longDate, today } from "../lib/format";

/** Quantity box. Commits on Enter or leaving it, so clearing it to retype never drops the item. */
function QtyBox({ line, onQty, onScan, onDone }) {
  const [draft, setDraft] = useState(null);
  const typed = useRef(null); // a ref, so Enter followed by losing focus commits only once
  const type = (v) => { typed.current = v; setDraft(v); };
  function commit() {
    if (typed.current === null) return;
    const v = typed.current.trim();
    type(null);
    if (v.length >= 5) onScan(v); // a barcode scanned while this box was selected, not a quantity
    else if (num(v) > 0) onQty(line.id, num(v));
  }
  return (
    <input
      aria-label={`Quantity of ${line.n}`}
      className="h-9 w-10 rounded-lg border border-line bg-white text-center text-md font-bold tnum focus-ring"
      inputMode="numeric"
      value={draft ?? line.qty}
      onFocus={(e) => e.target.select()}
      onChange={(e) => type(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); onDone(); } }}
    />
  );
}

/** The bill as it builds up while the cashier scans. One line per article, in the order first scanned. */
export default function LiveBill({ shop, cart, last, isReturn, gross, disc, total, onQty, onRemove, onScan, onDone, onClear }) {
  const lastRow = useRef(null);
  // Bring the article just scanned into view, also when it is an older line higher up.
  useEffect(() => { lastRow.current?.scrollIntoView({ block: "nearest" }); }, [last]);

  const pieces = cart.reduce((t, l) => t + l.qty, 0);
  const rate = num(shop.tax_rate);
  const tax = total - total / (1 + rate / 100);
  const step = "press flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-paper focus-ring";

  return (
    <section aria-label="Bill preview" className="flex min-h-0 flex-1 flex-col">
      <div className="relative border-b-2 border-ink px-4 pb-3 pt-4 text-center">
        <p className="text-lg font-extrabold text-ink">{shop.receipt_title || shop.name}</p>
        {shop.receipt_address && <p className="text-xs text-mist">{shop.receipt_address}</p>}
        <p className="mt-1 text-xs font-semibold text-mist">{isReturn ? "Return" : "New bill"} · {longDate(today())}</p>
        {cart.length > 0 && <button onClick={onClear} className="focus-ring absolute right-3 top-3 rounded-lg px-2 py-1 text-sm font-semibold text-danger hover:bg-danger/5">Clear</button>}
      </div>

      <div className="grid grid-cols-[1fr_124px_72px_28px] gap-2 border-b border-line px-4 py-2 text-xs font-bold uppercase tracking-wide text-mist">
        <span>Item</span><span className="text-center">Qty</span><span className="text-right">Amount</span><span />
      </div>
      <ul className="min-h-[160px] flex-1 divide-y divide-line overflow-y-auto">
        {cart.length === 0 && <li className="px-4 py-12 text-center text-base text-mist">Scan an item and it appears here</li>}
        {cart.map((l) => (
          <li key={l.id} ref={l.id === last?.id ? lastRow : null}
            className={`grid grid-cols-[1fr_124px_72px_28px] items-center gap-2 px-4 py-2 ${l.id === last?.id ? "bg-signal-soft" : ""}`}>
            <span className="min-w-0">
              <span className="block break-words text-base font-semibold text-ink">{l.n}</span>
              <span className="block text-xs text-mist">{l.b} · {rs(l.p)}</span>
            </span>
            <span className="flex items-center justify-between">
              <button aria-label={`One less ${l.n}`} onClick={() => { onQty(l.id, l.qty - 1); onDone(); }} className={step}><Icon name="minus" className="h-5 w-5" /></button>
              <QtyBox line={l} onQty={onQty} onScan={onScan} onDone={onDone} />
              <button aria-label={`One more ${l.n}`} onClick={() => { onQty(l.id, l.qty + 1); onDone(); }} className={step}><Icon name="plus" className="h-5 w-5" /></button>
            </span>
            <span className="text-right text-base font-bold tnum text-ink">{rs(l.p * l.qty)}</span>
            <button aria-label={`Remove ${l.n}`} onClick={() => { onRemove(l.id); onDone(); }} className="focus-ring flex h-9 w-7 items-center justify-center rounded-lg text-mist hover:text-danger"><Icon name="trash" className="h-5 w-5" /></button>
          </li>
        ))}
      </ul>

      <div className="space-y-0.5 border-t-2 border-ink px-4 pt-3 text-base">
        <div className="flex justify-between text-mist"><span>Items</span><span className="tnum">{qty(pieces)}</span></div>
        {disc > 0 && (
          <>
            <div className="flex justify-between text-mist"><span>Sub-total</span><span className="tnum">{rs(gross)}</span></div>
            <div className="flex justify-between text-mist"><span>Discount</span><span className="tnum">- {rs(disc)}</span></div>
          </>
        )}
        {rate > 0 && <div className="flex justify-between text-mist"><span>Sales tax {rate}% (included)</span><span className="tnum">{rs(tax)}</span></div>}
        <div className="flex items-baseline justify-between pt-1 text-3xl font-extrabold text-ink" aria-live="polite"><span>{isReturn ? "Refund" : "Total"}</span><span className="tnum">{rs(total)}</span></div>
      </div>
    </section>
  );
}
