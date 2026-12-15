import Logo from "./Logo";

/**
 * Brand side of the sign-in screen: "Grohub Solutions POS" standing on a
 * glossy counter, mirrored below it, with a prism beam passing over.
 * Sizes follow the panel width (see .wordmark in index.css).
 */
const WORDS = [
  { text: "Grohub", accent: false },
  { text: "Solutions", accent: false },
  { text: "POS", accent: true },
];

function Name({ animated = false }) {
  return (
    <div>
      {WORDS.map((w, i) =>
        animated ? (
          <span key={w.text} className="wordmark-line" style={{ "--i": i }}>
            <span className={w.accent ? "wordmark-accent" : ""}>{w.text}</span>
          </span>
        ) : (
          <span key={w.text} className={`block ${w.accent ? "wordmark-accent" : ""}`}>
            {w.text}
          </span>
        ),
      )}
    </div>
  );
}

export default function BrandPanel() {
  return (
    <section className="brand-panel relative flex flex-col justify-between gap-8 overflow-hidden bg-counter px-6 py-6 text-white sm:px-10 sm:py-8 lg:min-h-full lg:px-14 lg:py-10">
      {/* slow crystal glow, like light refracting through a gem */}
      <div
        className="glow pointer-events-none absolute -left-32 -top-32 h-[30rem] w-[30rem] rounded-full opacity-50 blur-3xl"
        style={{ background: "radial-gradient(circle, #7C5CFF 0%, transparent 65%)" }}
        aria-hidden="true"
      />
      <div
        className="glow pointer-events-none absolute -bottom-40 right-[-10rem] h-[26rem] w-[26rem] rounded-full opacity-30 blur-3xl [animation-delay:-7s]"
        style={{ background: "radial-gradient(circle, #4DE6D0 0%, transparent 65%)" }}
        aria-hidden="true"
      />

      <header className="relative">
        <Logo tone="light" />
      </header>

      <div className="relative">
        <h1 className="sr-only">Grohub Solutions POS</h1>
        <div className="wordmark relative inline-block" aria-hidden="true">
          <div className="shards" aria-hidden="true" />
          <Name animated />
          <div className="counter-edge" />
          <div className="reflection hidden sm:block">
            <Name />
          </div>
          <span className="scan-track" />
        </div>
        <p className="rise mt-4 max-w-[38ch] text-base text-white/65 sm:text-md lg:mt-0" style={{ "--i": 9 }}>
          Billing, stock and day closing for every TopShop and Fashion Collection counter.
        </p>
      </div>

      <footer className="relative hidden items-center justify-between text-xs text-white/40 lg:flex">
        <span>Grohub Solutions</span>
        <span>Lahore</span>
      </footer>
    </section>
  );
}
