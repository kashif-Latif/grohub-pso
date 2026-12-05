/** The barcode mark plus the product name. `tone="light"` is for dark backgrounds. */
export default function Logo({ tone = "dark" }) {
  const light = tone === "light";
  return (
    <span className="flex items-center gap-2.5">
      <img src="/favicon.svg" alt="" className={`h-8 w-8 rounded-[9px] ${light ? "ring-1 ring-white/15" : ""}`} />
      <span className="leading-none">
        <span className={`block text-md font-extrabold tracking-[-0.01em] ${light ? "text-white" : "text-ink"}`}>
          Grohub <span className={light ? "text-marigold" : "text-signal"}>POS</span>
        </span>
        <span className={`mt-1 block text-xs font-medium ${light ? "text-white/60" : "text-mist"}`}>Grohub Solutions</span>
      </span>
    </span>
  );
}
