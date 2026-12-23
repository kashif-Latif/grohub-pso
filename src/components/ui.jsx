import Icon from "./Icon";
import { rs } from "../lib/format";

/** Page title + optional actions on the right. */
export function PageHead({ title, subtitle, children }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div className="rise">
        <h1 className="text-xl font-extrabold tracking-[-0.02em] text-ink sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-0.5 text-sm text-mist">{subtitle}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  );
}

export function Card({ className = "", children, ...rest }) {
  return (
    <div className={`card p-4 sm:p-5 ${className}`} {...rest}>
      {children}
    </div>
  );
}

/** A KPI tile. tone sets the accent. */
export function Stat({ label, value, sub, icon, tone = "ink" }) {
  const tones = {
    ink: "bg-ink text-white",
    signal: "bg-gradient-to-br from-signal-bright to-signal text-white",
    ok: "bg-ok text-white",
    soft: "bg-signal-soft text-signal",
    plain: "bg-paper text-mist",
  };
  return (
    <div className="card rise flex min-w-0 items-center gap-2.5 p-3 sm:gap-3.5 sm:p-4">
      {icon && (
        <span className={`facet flex h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${tones[tone]}`}>
          <Icon name={icon} className="h-5 w-5 sm:h-6 sm:w-6" />
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-xs font-semibold uppercase tracking-wide text-mist">{label}</p>
        <p className="mt-0.5 truncate whitespace-nowrap text-lg font-extrabold text-ink sm:text-xl">{value}</p>
        {sub && <p className="truncate text-xs text-mist">{sub}</p>}
      </div>
    </div>
  );
}

export function Empty({ icon = "box", title, hint }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-paper text-mist">
        <Icon name={icon} className="h-7 w-7" />
      </span>
      <div>
        <p className="text-md font-bold text-ink">{title}</p>
        {hint && <p className="mt-1 text-sm text-mist">{hint}</p>}
      </div>
    </div>
  );
}

export function ErrorNote({ error, onRetry }) {
  return (
    <div role="alert" className="card flex flex-col items-start gap-3 border-danger/20 bg-danger/[0.04] p-5 text-danger sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-2.5">
        <Icon name="alert" className="mt-0.5 h-5 w-5 shrink-0" />
        <p className="text-base font-medium">{error}</p>
      </div>
      {onRetry && (
        <button onClick={onRetry} className="btn-quiet focus-ring h-9 shrink-0 px-3 text-sm">
          <Icon name="refresh" className="h-4 w-4" /> Try again
        </button>
      )}
    </div>
  );
}

export function Money({ value, className = "" }) {
  return <span className={`tabular-nums ${className}`}>{rs(value)}</span>;
}

/** Status pill. */
export function Pill({ tone = "plain", children }) {
  const t = {
    ok: "bg-ok-soft text-ok",
    warn: "bg-tint-amber text-[#9A6A12]",
    danger: "bg-danger/10 text-danger",
    signal: "bg-signal-soft text-signal",
    plain: "bg-paper text-mist",
  };
  return <span className={`pill ${t[tone]}`}>{children}</span>;
}
