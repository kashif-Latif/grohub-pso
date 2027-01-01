import { useEffect, useRef, useState } from "react";
import { rs, rsShort, qty } from "../lib/format";

/** Animates a number from 0 to its value (skipped when the device asks for less motion). */
export function useCountUp(value, ms = 900) {
  const target = Number(value) || 0;
  const [v, setV] = useState(0);
  const raf = useRef(0);
  useEffect(() => {
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || !target) { setV(target); return undefined; }
    const t0 = performance.now();
    const step = (t) => {
      const p = Math.min(1, (t - t0) / ms);
      setV(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, ms]);
  return v;
}

// Category colours: distinct in light and dark, "Other" is always grey.
export const PALETTE = ["#f97316", "#3b82f6", "#10b981", "#a855f7", "#f43f5e", "#eab308", "#14b8a6", "#6366f1"];
const OTHER = "#a8a29e";

/** Top n slices, the rest folded into "Other". */
export function topSlices(rows, n = 6) {
  const list = (rows || []).filter((r) => Number(r.value) > 0).sort((a, b) => b.value - a.value);
  const top = list.slice(0, n).map((r, i) => ({ ...r, color: PALETTE[i % PALETTE.length] }));
  const rest = list.slice(n);
  if (rest.length) top.push({ name: `Other (${rest.length})`, value: rest.reduce((t, r) => t + Number(r.value), 0), qty: rest.reduce((t, r) => t + Number(r.qty || 0), 0), color: OTHER });
  return top;
}

/** Donut chart with a legend; hovering a slice or legend row highlights it. */
export function Donut({ rows, title, centerLabel, emptyText = "Nothing to show yet" }) {
  const slices = topSlices(rows);
  const total = slices.reduce((t, s) => t + Number(s.value), 0);
  const [hot, setHot] = useState(null);
  const R = 70, C = 2 * Math.PI * R;
  let acc = 0;
  const shown = hot != null ? slices[hot] : null;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-center">
      <div className="relative shrink-0">
        <svg viewBox="0 0 180 180" className="donut-in h-44 w-44 -rotate-90" role="img" aria-label={title}>
          <circle cx="90" cy="90" r={R} fill="none" stroke="rgb(var(--c-line))" strokeWidth="22" />
          {total > 0 && slices.map((s, i) => {
            const len = (Number(s.value) / total) * C;
            const el = (
              <circle key={s.name} cx="90" cy="90" r={R} fill="none" stroke={s.color} strokeWidth={hot === i ? 28 : 22}
                strokeDasharray={`${Math.max(len - 1.5, 0.5)} ${C}`} strokeDashoffset={-acc} className="cursor-pointer transition-[stroke-width] duration-200"
                onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)}>
                <title>{`${s.name}: ${rs(s.value)}`}</title>
              </circle>
            );
            acc += len;
            return el;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="max-w-[92px] truncate text-xs font-semibold text-mist">{shown ? shown.name : centerLabel}</span>
          <span className="text-lg font-extrabold tnum text-ink">{rsShort(shown ? shown.value : total)}</span>
          {shown && total > 0 && <span className="text-xs font-bold text-signal">{Math.round((shown.value / total) * 100)}%</span>}
        </div>
      </div>
      {total > 0 ? (
        <ul className="w-full min-w-0 space-y-1">
          {slices.map((s, i) => (
            <li key={s.name} onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)}
              className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm transition-colors ${hot === i ? "bg-paper" : ""}`}>
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate text-ink">{s.name}</span>
              <span className="tnum font-semibold text-ink">{rsShort(s.value)}</span>
              <span className="w-9 text-right text-xs tnum text-mist">{Math.round((s.value / total) * 100)}%</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-mist">{emptyText}</p>
      )}
    </div>
  );
}

/** Daily bars with the value on hover; today's bar is highlighted. */
export function TrendBars({ rows = [], label = "Net sale" }) {
  const max = Math.max(1, ...rows.map((r) => Number(r.net) || 0));
  const [hot, setHot] = useState(null);
  const shown = hot != null ? rows[hot] : rows[rows.length - 1];
  const day = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  return (
    <div>
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <span className="text-sm text-mist">{shown ? `${day(shown.date)} · ${qty(shown.receipts)} bills` : ""}</span>
        <span className="text-lg font-extrabold tnum text-ink">{shown ? rs(shown.net) : ""}</span>
      </div>
      <div className="flex h-36 items-end gap-1.5" role="img" aria-label={`${label}, last ${rows.length} days`}>
        {rows.map((r, i) => {
          const h = Math.max(2, (Math.max(0, Number(r.net)) / max) * 100);
          const last = i === rows.length - 1;
          return (
            <button key={r.date} type="button" onMouseEnter={() => setHot(i)} onMouseLeave={() => setHot(null)} onFocus={() => setHot(i)} onBlur={() => setHot(null)}
              aria-label={`${day(r.date)}: ${rs(r.net)}`} className="group flex h-full flex-1 items-end focus-ring rounded-md">
              <span className={`grow-y block w-full rounded-t-md transition-[filter] duration-150 group-hover:brightness-110 ${last ? "bg-gradient-to-t from-signal to-signal-bright" : hot === i ? "bg-signal/70" : "bg-signal/25"}`}
                style={{ height: `${h}%`, animationDelay: `${i * 0.03}s` }} />
            </button>
          );
        })}
      </div>
      <div className="mt-1.5 flex justify-between text-xs text-mist">
        <span>{rows[0] ? day(rows[0].date) : ""}</span>
        <span>Today</span>
      </div>
    </div>
  );
}
