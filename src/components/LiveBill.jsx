import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import { rs, num, longDate, today, lineDiscount } from "../lib/format";

/** Small number box. Commits on Enter or leaving it, so clearing it to retype changes nothing by itself. */
function MiniBox({ value, label, className, onCommit, onScan, onDone, ...rest }) {
  const [draft, setDraft] = useState(null);
  const typed = useRef(null); // a ref, so Enter followed by losing focus commits only once
  const type = (v) => { typed.current = v; setDraft(v); };
  function commit() {
    if (typed.current === null) return;
    const v = typed.current.trim();
    type(null);
    if (/^[0-9A-Za-z]{6,}$/.test(v)) onScan(v); // a barcode scanned while this box was selected
    else onCommit(v);
  }
  return (
    <input
      aria-label={label}
      className={`rounded-lg border border-line bg-white tnum focus-ring ${className}`}
      inputMode="numeric"
      value={draft ?? value}
      onFocus={(e) => e.target.select()}
      onChange={(e) => type(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); onDone(); } }}
      {...rest}
    />
  );
}

/** The bill as it builds up while the cashier scans. One line per article, in the order first scanned.
 *  A plus quantity is a sale, a minus quantity is a return. `amountOf` gives a line's signed amount. */
export default function LiveBill({ shop, cart, last, amountOf, gross, disc, refund, total, adjust, onAdjust, onRound, onDiscount, onPrice, onQty, onRemove, onScan, onDone, onClear, canDiscount = true, canReturn = true, lowIds = null, hideAdjust = false, adjustPct = null }) {
  const lastRow = useRef(null);
  const [discFor, setDiscFor] = useState(null); // line whose discount box is open
  const [priceFor, setPriceFor] = useState(null); // line whose sale-price box is open
  // Bring the article just scanned into view, also when it is an older line higher up.
  useEffect(() => { lastRow.current?.scrollIntoView({ block: "nearest" }); }, [last]);

  const sold = cart.reduce((t, l) => t + Math.max(l.qty, 0), 0);
  const back = cart.reduce((t, l) => t + Math.max(-l.qty, 0), 0);
  const itemOff = cart.reduce((t, l) => t + lineDiscount(l), 0);
  const rate = num(shop.tax_rate);
  const tax = total - total / (1 + rate / 100);
  const step = "press flex h-9 w-9 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-paper focus-ring";

  return (
    <section aria-label="Bill preview" className="flex min-h-0 flex-1 flex-col">
      <div className="relative border-b-2 border-ink px-4 pb-3 pt-4 text-center [@media(max-height:760px)]:lg:pb-1.5 [@media(max-height:760px)]:lg:pt-2">
        <p className="text-lg font-extrabold text-ink">{shop.receipt_title || shop.name}</p>
        {shop.receipt_address && <p className="text-xs text-mist [@media(max-height:760px)]:lg:hidden">{shop.receipt_address}</p>}
        <p className="mt-1 text-xs font-semibold [@media(max-height:760px)]:lg:mt-0 text-mist">{back && sold ? "Exchange" : back ? "Return" : "New bill"} · {longDate(today())}</p>
        {cart.length > 0 && <button onClick={onClear} className="focus-ring absolute right-3 top-3 rounded-lg px-2 py-1 text-sm font-semibold text-danger hover:bg-danger/5">Clear</button>}
      </div>

      <div className="grid grid-cols-[1fr_124px_72px_28px] gap-2 border-b border-line px-4 py-2 text-xs font-bold uppercase tracking-wide text-mist [@media(max-height:760px)]:lg:py-1">
        <span>Item</span><span className="text-center">Qty</span><span className="text-right">Amount</span><span />
      </div>
      <ul className="min-h-[160px] flex-1 lg:min-h-[72px] divide-y divide-line overflow-y-auto">
        {cart.length === 0 && <li className="px-4 py-12 text-center text-base text-mist">Scan an item and it appears here</li>}
        {cart.map((l) => (
          <li key={l.id} ref={l.id === last?.id ? lastRow : null}
            className={`grid grid-cols-[1fr_124px_72px_28px] items-center gap-2 px-4 py-2 ${l.id === last?.id ? "bg-signal-soft" : ""}`}>
            <span className="min-w-0">
              <span className="block break-words text-base font-semibold text-ink">{l.n}</span>
              {lowIds?.has(l.id) && <span className="mt-0.5 inline-block rounded bg-danger px-1.5 text-xs font-bold text-snow">Below cost</span>}
              {(() => {
                // The price for this bill only: typing 2500 on a 2,948 article sells it at 2,500 on this bill.
                // It is saved as a discount on the line; the article's price in the POS does not change.
                const each = l.qty > 0 ? l.p - lineDiscount(l) / l.qty : l.p;
                const cut = l.qty > 0 && each < l.p;
                if (priceFor === l.id) return (
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-mist">
                    {l.b} · Sale price
                    <MiniBox autoFocus label={`Sale price of ${l.n} on this bill`} className="h-8 w-20 px-2 text-sm font-bold" placeholder={String(l.p)} value={cut ? String(Math.round(each * 100) / 100) : ""}
                      onCommit={(v) => { onPrice?.(l.id, v); setPriceFor(null); }} onScan={onScan} onDone={() => { setPriceFor(null); onDone(); }} />
                    <span>of {rs(l.p)}</span>
                  </span>
                );
                return (
                  <span className="block text-xs text-mist">
                    {l.b} ·{" "}
                    {l.qty > 0 && canDiscount && onPrice ? (
                      <button onClick={() => setPriceFor(l.id)} title="Change the price for this bill only" className="focus-ring rounded px-0.5 font-semibold text-signal underline decoration-dotted underline-offset-2 hover:decoration-solid">
                        {cut ? <><s className="text-mist">{rs(l.p)}</s> {rs(each)}</> : rs(l.p)}
                      </button>
                    ) : rs(l.p)}
                  </span>
                );
              })()}
              {l.qty > 0 && canDiscount && (discFor === l.id || l.d ? (
                <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-semibold text-mist">
                  Less
                  <MiniBox autoFocus={discFor === l.id} label={`Discount on ${l.n}`} className="h-8 w-16 px-2 text-sm font-bold" placeholder="Rs or %" value={l.d || ""}
                    onCommit={(v) => { onDiscount(l.id, v); setDiscFor(null); }} onScan={onScan} onDone={() => { setDiscFor(null); onDone(); }} />
                  {lineDiscount(l) > 0 ? <span className="text-ok">- {rs(lineDiscount(l))}</span> : "each"}
                </span>
              ) : (
                <button onClick={() => setDiscFor(l.id)} className="focus-ring -ml-1 rounded px-1 py-0.5 text-xs font-bold text-signal hover:underline">+ Discount</button>
              ))}
              {l.qty < 0 && <span className="text-xs font-bold text-danger">Return</span>}
              {l.qty === 0 && <span className="text-xs font-semibold text-mist">Not on the bill. Minus again to return it.</span>}
            </span>
            <span className="flex items-center justify-between">
              <button aria-label={`One less ${l.n}`} disabled={!canReturn && l.qty <= 1} onClick={() => { onQty(l.id, l.qty - 1); onDone(); }} className={`${step} disabled:opacity-40`}><Icon name="minus" className="h-5 w-5" /></button>
              <MiniBox label={`Quantity of ${l.n}`} className="h-9 w-10 text-center text-md font-bold" value={l.qty} onScan={onScan} onDone={onDone}
                onCommit={(v) => { if (v !== "" && Number.isFinite(Number(v))) onQty(l.id, canReturn ? Math.trunc(Number(v)) : Math.max(1, Math.trunc(Number(v)))); }} />
              <button aria-label={`One more ${l.n}`} onClick={() => { onQty(l.id, l.qty + 1); onDone(); }} className={step}><Icon name="plus" className="h-5 w-5" /></button>
            </span>
            <span className={`text-right text-base font-bold tnum ${l.qty < 0 ? "text-danger" : l.qty ? "text-ink" : "text-mist"}`}>{rs(amountOf(l))}</span>
            <button aria-label={`Remove ${l.n}`} onClick={() => { onRemove(l.id); onDone(); }} className="focus-ring flex h-9 w-7 items-center justify-center rounded-lg text-mist hover:text-danger"><Icon name="trash" className="h-5 w-5" /></button>
          </li>
        ))}
      </ul>

      <div className="space-y-0.5 border-t-2 border-ink px-4 pt-3 text-base [@media(max-height:760px)]:lg:space-y-0 [@media(max-height:760px)]:lg:pt-1.5 [@media(max-height:760px)]:lg:text-sm">
        <div className="flex justify-between text-mist"><span>Items</span><span className="tnum">{sold}{back > 0 && ` sold, ${back} returned`}</span></div>
        {(disc > 0 || itemOff > 0 || (back > 0 && sold > 0)) && <div className="flex justify-between text-mist"><span>Sub-total</span><span className="tnum">{rs(gross)}</span></div>}
        {itemOff > 0 && <div className="flex justify-between text-mist"><span>Item discount</span><span className="tnum">- {rs(itemOff)}</span></div>}
        {sold > 0 && canDiscount && !hideAdjust && (
          <div className="flex items-center justify-between gap-2 text-mist">
            <span>Bill adjustment</span>
            <span className="flex items-center gap-1.5">
              <button onClick={() => { onRound(); onDone(); }} className="focus-ring h-8 rounded-lg border border-line bg-white px-2 text-xs font-bold text-ink hover:bg-paper" title="Drop the total to the nearest 10">Round</button>
              <span className="font-semibold">-</span>
              <MiniBox id="bill-adjust" label="Bill adjustment in rupees or percent" title="Rupees (e.g. 200) or percent (e.g. 10%)" inputMode="text" className="h-8 w-20 px-2 text-right text-base font-bold text-ink" placeholder="Rs / %" value={adjust} onCommit={onAdjust} onScan={onScan} onDone={onDone} />
              {adjustPct != null && <span className="text-xs font-semibold tnum text-ink">= {rs(adjustPct)}</span>}
            </span>
          </div>
        )}
        {back > 0 && sold > 0 && <div className="flex justify-between text-danger"><span>Returned</span><span className="tnum">- {rs(refund)}</span></div>}
        {rate > 0 && total > 0 && <div className="flex justify-between text-mist"><span>Sales tax {rate}% (included)</span><span className="tnum">{rs(tax)}</span></div>}
        <div className="flex items-baseline justify-between pt-1 text-3xl font-extrabold text-ink [@media(max-height:760px)]:lg:pt-0 [@media(max-height:760px)]:lg:text-2xl" aria-live="polite"><span>{total < 0 ? "Give back" : "Total"}</span><span className={`tnum ${total < 0 ? "text-danger" : ""}`}>{rs(Math.abs(total))}</span></div>
      </div>
    </section>
  );
}
