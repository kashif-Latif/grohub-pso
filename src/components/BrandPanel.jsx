/**
 * Left side of the sign-in screen: the Grohub Solutions POS name, mirrored
 * on a glossy counter, with a scanner beam passing over it.
 */
const WORDS = ["Grohub", "Solutions", "POS"];

function Name({ className = "", ariaHidden = false }) {
  return (
    <div className={className} aria-hidden={ariaHidden || undefined}>
      {WORDS.map((w) => (
        <span key={w} className="brand-word block">
          {w}
        </span>
      ))}
    </div>
  );
}

/** Quiet barcode strip along the bottom edge. */
function BarcodeStrip() {
  const bars = [2, 1, 3, 1, 1, 2, 4, 1, 2, 1, 3, 2, 1, 1, 3, 1, 2, 4, 1, 1, 2, 3, 1, 2, 1, 1, 3, 2, 1, 4, 1, 2, 1, 3, 1, 1, 2];
  return (
    <div className="flex h-9 items-stretch gap-[3px] opacity-[0.18]" aria-hidden="true">
      {bars.map((w, i) => (
        <span key={i} className="bg-paper" style={{ width: `${w * 2}px` }} />
      ))}
    </div>
  );
}

export default function BrandPanel() {
  return (
    <section className="relative flex flex-col justify-between overflow-hidden bg-counter px-7 pb-7 pt-8 text-paper sm:px-12 sm:pb-10 sm:pt-12 lg:min-h-full lg:px-16 lg:pb-12 lg:pt-14">
      {/* soft light from the top-left, like a shop's ceiling lamp */}
      <div
        className="pointer-events-none absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full opacity-40 blur-3xl"
        style={{ background: "radial-gradient(circle, #2F5FA7 0%, transparent 65%)" }}
        aria-hidden="true"
      />

      <header className="relative flex items-center gap-3">
        <img src="/favicon.svg" alt="" className="h-9 w-9" />
        <span className="text-[15px] font-semibold text-paper/80">Grohub Solutions</span>
      </header>

      <div className="relative my-10 lg:my-0">
        <h1 className="sr-only">Grohub Solutions POS</h1>
        <div className="rise relative inline-block text-[clamp(3rem,10.5vw,8.6rem)] text-paper lg:text-[clamp(4rem,7.4vw,8.6rem)]">
          <Name ariaHidden />
          {/* the counter edge the name stands on */}
          <div className="my-3 h-px w-full bg-gradient-to-r from-paper/50 via-paper/20 to-transparent" />
          <Name className="brand-reflection" ariaHidden />
          <span className="scan-glow" aria-hidden="true" />
          <span className="scan-beam" aria-hidden="true" />
        </div>
        <p className="rise mt-6 max-w-[34ch] text-[17px] leading-relaxed text-paper/75 [animation-delay:.25s]">
          Billing, stock and day closing for every TopShop and Fashion Collection counter.
        </p>
      </div>

      <footer className="relative hidden items-end justify-between gap-6 lg:flex">
        <BarcodeStrip />
        <span className="text-[13px] text-paper/45">Lahore</span>
      </footer>
    </section>
  );
}
