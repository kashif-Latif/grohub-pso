import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon";

/* THE DATE RANGE AS A CALENDAR, the same as the Hub Department's in Karkhana (the Shopify way):
   one button, and behind it the quick ranges on the left and two months on the right.
   A quick range applies at once. Days picked on the calendar wait for Apply, because the first click
   is only half of a range. All dates are YYYY-MM-DD, worked out in UTC so the browser's own timezone
   never moves a day; "today" is Pakistan's. */

const GROUPS = [
  [{ key: "today", label: "Today" }, { key: "yesterday", label: "Yesterday" }],
  [{ key: "5d", label: "Last 5 days" }, { key: "7d", label: "Last 7 days" }, { key: "30d", label: "Last 30 days" }, { key: "60d", label: "Last 60 days" }, { key: "90d", label: "Last 90 days" }],
  [{ key: "month", label: "This month" }, { key: "lastmonth", label: "Last month" }, { key: "quarter", label: "This quarter" }, { key: "year", label: "This year" }],
];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const KARACHI = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Karachi", year: "numeric", month: "2-digit", day: "2-digit" });
const iso = (d) => { const p = {}; for (const x of KARACHI.formatToParts(d)) p[x.type] = x.value; return `${p.year}-${p.month}-${p.day}`; };
export const todayPk = () => iso(new Date());
const pad = (n) => String(n).padStart(2, "0");
const addDays = (day, n) => new Date(Date.parse(day + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const addMonths = (ym, n) => { const i = Number(ym.slice(0, 4)) * 12 + Number(ym.slice(5, 7)) - 1 + n; return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`; };
const longDate = (d) => (d ? `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1]} ${d.slice(0, 4)}` : "");
const shortDate = (d) => `${Number(d.slice(8))} ${MONTHS[Number(d.slice(5, 7)) - 1].slice(0, 3)} ${d.slice(0, 4)}`;

/** [from, to] for a quick range ("custom" uses cf / ct). */
export function rangeDates(preset, cf, ct) {
  const today = todayPk();
  const back = (n) => addDays(today, -n);
  switch (preset) {
    case "today": return [today, today];
    case "yesterday": return [back(1), back(1)];
    case "5d": return [back(4), today];
    case "7d": return [back(6), today];
    case "30d": return [back(29), today];
    case "60d": return [back(59), today];
    case "90d": return [back(89), today];
    case "month": return [today.slice(0, 8) + "01", today];
    case "lastmonth": { const end = addDays(today.slice(0, 8) + "01", -1); return [end.slice(0, 8) + "01", end]; }
    case "quarter": { const first = Math.floor((Number(today.slice(5, 7)) - 1) / 3) * 3 + 1; return [`${today.slice(0, 5)}${pad(first)}-01`, today]; }
    case "year": return [today.slice(0, 5) + "01-01", today];
    case "all": return ["", ""];
    default: return [cf || today, ct || cf || today];
  }
}

/* What someone may type: 21 December 2026, 21 dec 2026, 21/12/2026, 2026-12-21. */
function parseDay(text) {
  const t = text.trim().toLowerCase();
  let y = 0, m = 0, d = 0, x = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (x) [y, m, d] = [Number(x[1]), Number(x[2]), Number(x[3])];
  else if ((x = t.match(/^(\d{1,2})[\s/.-]+(\d{1,2}|[a-z]{3,9})[\s,/.-]+(\d{4})$/))) {
    m = /^\d/.test(x[2]) ? Number(x[2]) : MONTHS.findIndex((n) => n.toLowerCase().startsWith(x[2])) + 1;
    y = Number(x[3]); d = Number(x[1]);
  }
  if (!y || m < 1 || m > 12 || d < 1) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCMonth() === m - 1 ? date.toISOString().slice(0, 10) : null;
}

function DayInput({ label, value, max, onPick }) {
  const shown = longDate(value);
  const [text, setText] = useState(shown);
  useEffect(() => setText(shown), [shown]);
  const commit = () => { const day = parseDay(text); if (day && day <= max) { setText(longDate(day)); if (day !== value) onPick(day); } else setText(shown); };
  return (
    <input aria-label={label} placeholder={label} value={text} autoComplete="off" onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") commit(); }}
      className="h-10 w-0 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-ink outline-none focus:border-signal" />
  );
}

function Month({ ym, from, to, today, onPick, onHover }) {
  const [y, m] = [Number(ym.slice(0, 4)), Number(ym.slice(5, 7))];
  const blanks = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return (
    <div className="grid grid-cols-7 gap-y-0.5 text-center" onMouseLeave={() => onHover("")}>
      {WEEKDAYS.map((w) => <div key={w} className="pb-1.5 text-[11px] font-medium text-mist">{w}</div>)}
      {Array.from({ length: blanks }, (_, i) => <div key={`b${i}`} />)}
      {Array.from({ length: count }, (_, i) => {
        const day = `${ym}-${pad(i + 1)}`;
        const start = day === from, end = day === to;
        const inside = !!from && !!to && day >= from && day <= to;
        const band = inside && from !== to ? `bg-signal-soft ${start ? "rounded-l-[10px]" : ""} ${end ? "rounded-r-[10px]" : ""}` : "";
        return (
          <div key={day} className={band}>
            <button type="button" data-day={day} disabled={day > today} aria-label={longDate(day)} aria-pressed={inside || start} aria-current={day === today ? "date" : undefined}
              onClick={() => onPick(day)} onMouseEnter={() => onHover(day)}
              className={`h-10 w-full rounded-[10px] text-[13px] font-medium tnum sm:h-8 ${start || end ? "bg-ink font-bold text-snow"
                : day > today ? "text-mist opacity-40" : `text-ink hover:bg-ink/10 ${day === today ? "ring-1 ring-inset ring-line" : ""}`}`}>
              {i + 1}
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** "10:00" -> "10:00 AM" */
export const clock = (t) => { if (!t) return ""; const [h, m] = t.split(":").map(Number); return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`; };

/** preset: "today" | "yesterday" | "7d" … | "custom"; cf / ct: the custom days.
 *  With setTf / setTt it also has times: from the first day at tf to the last day at tt (e.g. 10:00 to 18:00). */
export default function DateRangeCalendar({ preset, setPreset, cf, setCf, ct, setCt, tf = "", setTf, tt = "", setTt, allowAll = false }) {
  const timed = !!(setTf && setTt);
  const groups = allowAll ? [...GROUPS, [{ key: "all", label: "All time" }]] : GROUPS;
  const [ftf, setFtf] = useState(tf);
  const [ftt, setFtt] = useState(tt);
  const options = (allowAll ? [...GROUPS, [{ key: "all", label: "All time" }]] : GROUPS).flat();
  const today = todayPk();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [touched, setTouched] = useState(false);
  const [hover, setHover] = useState("");
  const [view, setView] = useState(today.slice(0, 7));
  const [phone, setPhone] = useState(() => typeof window !== "undefined" && window.innerWidth < 640);
  const trigger = useRef(null), panel = useRef(null);
  const [pos, setPos] = useState({ left: 0, top: 0 });

  const [curFrom, curTo] = rangeDates(preset, cf, ct);

  useEffect(() => { const r = () => setPhone(window.innerWidth < 640); window.addEventListener("resize", r); return () => window.removeEventListener("resize", r); }, []);
  // Place the panel under its button, inside the window.
  useLayoutEffect(() => {
    if (!open || phone || !trigger.current || !panel.current) return;
    const place = () => {
      const r = trigger.current.getBoundingClientRect(), w = panel.current.offsetWidth, h = panel.current.offsetHeight;
      const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
      const below = r.bottom + 6, top = below + h > window.innerHeight - 8 && r.top - h - 6 > 8 ? r.top - h - 6 : below;
      setPos({ left, top });
    };
    place();
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open, phone, view]);
  // Close on a click outside or Escape.
  useEffect(() => {
    if (!open) return;
    const down = (e) => { if (!panel.current?.contains(e.target) && !trigger.current?.contains(e.target)) setOpen(false); };
    const key = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", down); document.addEventListener("keydown", key);
    return () => { document.removeEventListener("mousedown", down); document.removeEventListener("keydown", key); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const show = () => { setFrom(curFrom || ""); setTo(curTo ?? ""); setFtf(tf); setFtt(tt); setTouched(false); setHover(""); setView((curTo || today).slice(0, 7)); setOpen(true); };
  const saveTimes = () => { if (timed) { setTf(ftf || ""); setTt(ftt || ""); } };
  const close = () => { setOpen(false); trigger.current?.focus(); };
  const choose = (key) => { setPreset(key); saveTimes(); close(); };
  const pick = (day) => {
    setTouched(true); setHover("");
    if (!from || to) { setFrom(day); setTo(""); } else if (day < from) { setTo(from); setFrom(day); } else setTo(day);
  };
  const typeFrom = (day) => { setTouched(true); setFrom(day); setTo(to && to >= day ? to : day); setView((to && to >= day ? to : day).slice(0, 7)); };
  const typeTo = (day) => { setTouched(true); setTo(day); setFrom(from && from <= day ? from : day); setView(day.slice(0, 7)); };
  const apply = () => {
    if (!from) { setFrom(curFrom); }
    const start = from || curFrom;
    const end = to || start;
    const named = start !== end ? null : start === today ? "today" : start === addDays(today, -1) ? "yesterday" : null;
    if (!touched) return close();
    if (from === curFrom && (to || from) === curTo && preset !== "custom") { /* only the times changed: keep the quick range */ }
    else if (named) setPreset(named); else { setCf(start); setCt(end); setPreset("custom"); }
    saveTimes();
    close();
  };
  const arrows = (e) => {
    const day = e.target?.dataset?.day;
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (!day || !step) return;
    e.preventDefault();
    const next = addDays(day, step);
    if (next > today) return;
    const ym = next.slice(0, 7), first = phone ? view : addMonths(view, -1);
    if (ym > view) setView(ym); else if (ym < first) setView(phone ? ym : addMonths(ym, 1));
    const root = e.currentTarget;
    requestAnimationFrame(() => [...root.querySelectorAll(`[data-day="${next}"]`)].find((el) => el.offsetParent)?.focus());
  };

  const previewing = !!from && !to && !!hover;
  const a = previewing && hover < from ? hover : from;
  const b = previewing ? (hover < from ? from : hover) : to;
  const active = touched ? "custom" : preset;
  const name = options.find((o) => o.key === preset)?.label;
  const span = (!curFrom ? "" : curFrom === curTo ? shortDate(curFrom) : `${shortDate(curFrom)} – ${shortDate(curTo)}`)
    + (timed && (tf || tt) ? ` · ${tf ? clock(tf) : "start"} to ${tt ? clock(tt) : "end"}` : "");
  const days = a && b ? Math.round((Date.parse(b) - Date.parse(a)) / 86400000) + 1 : 0;

  const nav = "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-ink hover:bg-paper disabled:opacity-30 sm:h-8 sm:w-8";
  const prevBtn = <button type="button" aria-label="Previous month" onClick={() => setView(addMonths(view, -1))} className={nav}><Icon name="chevronLeft" className="h-4 w-4" /></button>;
  const nextBtn = <button type="button" aria-label="Next month" disabled={view >= today.slice(0, 7)} onClick={() => setView(addMonths(view, 1))} className={nav}><Icon name="chevronRight" className="h-4 w-4" /></button>;
  const month = (ym, before, after) => (
    <div className="min-w-0 flex-1">
      <div className="mb-1.5 flex items-center justify-between">
        {before ?? <span className="w-8" />}
        <span className="text-[13px] font-bold text-ink">{MONTHS[Number(ym.slice(5)) - 1]} {ym.slice(0, 4)}</span>
        {after ?? <span className="w-8" />}
      </div>
      <Month ym={ym} from={a} to={b} today={today} onPick={pick} onHover={setHover} />
    </div>
  );
  const inputs = (
    <div className="flex items-center gap-2">
      <DayInput label="Start date" value={from} max={today} onPick={typeFrom} />
      <span className="text-mist">→</span>
      <DayInput label="End date" value={to} max={today} onPick={typeTo} />
    </div>
  );
  const timeBox = "h-10 w-0 min-w-0 flex-1 rounded-xl border border-line bg-white px-3 text-[13px] font-medium text-ink outline-none focus:border-signal";
  const times = timed && (
    <div className="mt-2">
      <div className="flex items-center gap-2">
        <input type="time" aria-label="Start time" value={ftf} onChange={(e) => { setFtf(e.target.value); setTouched(true); if (!from) { setFrom(curFrom); setTo(curTo); } }} className={timeBox} />
        <span className="text-mist">→</span>
        <input type="time" aria-label="End time" value={ftt} onChange={(e) => { setFtt(e.target.value); setTouched(true); if (!from) { setFrom(curFrom); setTo(curTo); } }} className={timeBox} />
      </div>
      <p className="mt-1 flex items-center justify-between text-[11px] text-mist">
        <span>{ftf || ftt ? `From ${ftf ? clock(ftf) : "the start"} on the first day to ${ftt ? clock(ftt) : "the end"} on the last day` : "Times: leave empty for whole days"}</span>
        {(ftf || ftt) && <button type="button" onClick={() => { setFtf(""); setFtt(""); setTouched(true); }} className="font-semibold text-signal hover:underline">Whole days</button>}
      </p>
    </div>
  );
  const footer = (
    <div className="flex items-center justify-end gap-2">
      {days > 0 && <span className="mr-auto text-[12px] font-medium text-mist max-sm:hidden">{days === 1 ? "1 day" : `${days.toLocaleString()} days`}</span>}
      <button type="button" onClick={close} className="rounded-full bg-paper px-4 py-2 text-[13px] font-semibold text-ink ring-1 ring-line max-sm:flex-1">Cancel</button>
      <button type="button" onClick={apply} disabled={!touched || !(from || curFrom)} className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-snow disabled:opacity-35 max-sm:flex-1">Apply</button>
    </div>
  );
  const quick = (o) => (
    <button key={o.key} type="button" onClick={() => choose(o.key)} aria-pressed={active === o.key}
      className={phone ? `h-10 rounded-xl px-1 text-[12px] font-semibold ${active === o.key ? "bg-ink text-snow" : "bg-paper text-ink ring-1 ring-line"}`
        : `block w-full rounded-lg px-2.5 py-1.5 text-left text-[13px] text-ink ${active === o.key ? "bg-ink/10 font-bold" : "font-medium hover:bg-ink/5"}`}>{o.label}</button>
  );

  return (
    <>
      <button ref={trigger} type="button" onClick={() => (open ? setOpen(false) : show())} aria-haspopup="dialog" aria-expanded={open}
        className="flex h-10 items-center gap-2 rounded-full border border-line bg-white px-4 text-[13px] font-semibold text-ink hover:bg-paper max-sm:w-full">
        <Icon name="calendar" className="h-4 w-4 shrink-0 text-mist" />
        <span className="shrink-0">{name ?? "Custom range"}</span>
        <span className="min-w-0 flex-1 truncate text-left font-medium text-mist">{span}</span>
        <Icon name="chevron" className="ml-1 h-4 w-4 shrink-0 text-mist" />
      </button>
      {open && createPortal(phone ? (
        <div className="fixed inset-0 z-[80] flex items-end bg-black/40" role="dialog" aria-label="Date range">
          <div ref={panel} className="max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-4 shadow-2xl">
            <p className="mb-3 text-center text-sm font-bold text-ink">Date range</p>
            <div className="grid grid-cols-3 gap-1.5">{options.map(quick)}</div>
            <div className="mt-3">{inputs}{times}</div>
            <div className="mt-2" onKeyDown={arrows}>{month(view, prevBtn, nextBtn)}</div>
            <div className="mt-3 border-t border-line pt-3">{footer}</div>
          </div>
        </div>
      ) : (
        <div ref={panel} role="dialog" aria-label="Choose a date range" style={{ left: pos.left, top: pos.top }}
          className="fixed z-[80] w-max overflow-hidden rounded-2xl border border-line bg-white shadow-2xl">
          <div className="flex">
            <div className="w-[148px] shrink-0 border-r border-line bg-paper/60 p-2">
              {groups.map((g, i) => <div key={i} className={i ? "mt-1.5 border-t border-line pt-1.5" : ""}>{g.map(quick)}</div>)}
            </div>
            <div className="flex flex-col">
              <div className="flex-1 p-4">
                {inputs}
                {times}
                <div className="mt-3 flex gap-5" onKeyDown={arrows}>
                  <div className="hidden w-[232px] lg:block">{month(addMonths(view, -1), prevBtn, null)}</div>
                  <div className="hidden w-px bg-line lg:block" />
                  <div className="w-[232px] max-lg:w-[280px]">
                    <div className="lg:hidden">{month(view, prevBtn, nextBtn)}</div>
                    <div className="hidden lg:block">{month(view, null, nextBtn)}</div>
                  </div>
                </div>
              </div>
              <div className="border-t border-line px-4 py-3">{footer}</div>
            </div>
          </div>
        </div>
      ), document.body)}
    </>
  );
}
