import Icon from "./Icon";

/** Full-screen branded splash: crystal barcode mark with a prism scan line. */
export function Splash({ label = "Loading" }) {
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-5 bg-counter text-white">
      <div className="brand-splash facet relative flex h-20 w-20 items-center justify-center rounded-[20px] bg-gradient-to-br from-signal-bright to-signal shadow-lift">
        <Icon name="barcode" className="h-10 w-10 text-white" />
        <span className="splash-scan" />
      </div>
      <div className="text-center">
        <p className="text-md font-extrabold tracking-tight">
          Grohub <span className="text-marigold">POS</span>
        </p>
        <p className="mt-1 text-sm text-white/55">{label}…</p>
      </div>
    </div>
  );
}

/** Small inline spinner for panels. */
export function Spinner({ label }) {
  return (
    <div className="flex items-center justify-center gap-3 py-14 text-mist">
      <span className="h-5 w-5 animate-spin rounded-full border-2 border-line border-t-signal" />
      {label && <span className="text-sm">{label}</span>}
    </div>
  );
}

/** Shimmer block for skeleton states. */
export function Skeleton({ className = "" }) {
  return <span className={`skeleton block rounded-lg ${className}`} />;
}
