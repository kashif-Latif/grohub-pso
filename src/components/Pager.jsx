import { useState } from "react";
import Icon from "./Icon";

export const PAGE_SIZES = [100, 500, 1000, 5000];

/**
 * Rows X–Y of N, with page size (100 / 500 / 1000 / 5000), previous / next,
 * and a "go to row" box so any range (e.g. 1000–5000) loads straight away.
 */
export default function Pager({ total = 0, offset, limit, onChange, busy }) {
  const [jump, setJump] = useState("");
  const from = total ? offset + 1 : 0;
  const to = Math.min(offset + limit, total);
  const go = (o, l = limit) => onChange(Math.max(0, Math.min(o, Math.max(0, total - 1))), l);
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-semibold text-ink tnum">
        {from.toLocaleString("en-PK")}–{to.toLocaleString("en-PK")} <span className="font-normal text-mist">of {total.toLocaleString("en-PK")}</span>
      </span>
      {busy && <span className="h-3 w-3 animate-spin rounded-full border-2 border-signal border-t-transparent" />}
      <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
        <select className="field h-9 w-auto py-0 pr-7" value={limit} onChange={(e) => go(0, Number(e.target.value))} title="Rows per page">
          {PAGE_SIZES.map((n) => <option key={n} value={n}>{n.toLocaleString("en-PK")} rows</option>)}
        </select>
        <form onSubmit={(e) => { e.preventDefault(); const n = Number(jump.replace(/\D/g, "")); if (n) go(n - 1); setJump(""); }} className="flex">
          <input className="field h-9 w-[5.5rem] py-0" inputMode="numeric" placeholder="Go to row" value={jump} onChange={(e) => setJump(e.target.value)} />
        </form>
        <button type="button" disabled={offset <= 0 || busy} onClick={() => go(offset - limit)} className="btn-quiet focus-ring h-9 px-2.5" aria-label="Previous">
          <Icon name="return" className="h-4 w-4" />
        </button>
        <button type="button" disabled={to >= total || busy} onClick={() => go(offset + limit)} className="btn-quiet focus-ring h-9 px-3 text-sm font-semibold">Next</button>
      </div>
    </div>
  );
}

/** Export buttons used on every list and report. */
export function ExportButtons({ onExcel, onPdf, busy }) {
  return (
    <div className="flex gap-1.5">
      <button type="button" onClick={onExcel} disabled={busy} className="btn-quiet focus-ring h-10 px-3 text-sm font-semibold" title="Download as Excel (.xlsx)">
        <Icon name="grid" className="h-4 w-4" /> Excel
      </button>
      <button type="button" onClick={onPdf} disabled={busy} className="btn-quiet focus-ring h-10 px-3 text-sm font-semibold" title="Download as PDF">
        <Icon name="print" className="h-4 w-4" /> PDF
      </button>
    </div>
  );
}
