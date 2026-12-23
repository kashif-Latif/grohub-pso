import Icon from "./Icon";

/** Top bar: menu button on small screens, today's date, who is signed in, sign out. */
export default function Topbar({ onMenu, email, name, role, shopName, onSignOut, online, pending = 0 }) {
  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const initial = (name || email || "?").charAt(0).toUpperCase();

  return (
    <header className="chrome sticky top-0 z-20 flex h-[calc(4rem+env(safe-area-inset-top))] items-center gap-2 border-b border-white/50 bg-white/60 pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur-xl sm:gap-3 sm:px-6">
      <button type="button" onClick={onMenu} aria-label="Open menu" className="focus-ring rounded-lg p-2 text-ink hover:bg-paper lg:hidden">
        <Icon name="menu" />
      </button>

      <div className="hidden items-center gap-2 text-sm text-mist sm:flex">
        <Icon name="clock" className="h-4 w-4" />
        <span>{today}</span>
      </div>
      {shopName && (
        <span className="ml-0.5 inline-flex min-w-0 max-w-[42vw] items-center gap-1.5 rounded-full bg-signal-soft px-2.5 py-1 text-sm font-semibold text-signal sm:max-w-none">
          <Icon name="store" className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{shopName}</span>
        </span>
      )}

      <span
        className={`pill ml-auto gap-1.5 sm:ml-3 ${online ? "bg-ok-soft text-ok" : "bg-danger/10 text-danger"}`}
        role="status"
      >
        <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-ok" : "bg-danger"}`} />
        {online ? "Online" : "No internet"}
      </span>

      {pending > 0 && (
        <span className="pill gap-1.5 bg-signal-soft text-signal" role="status" title="Offline bills waiting to sync">
          <Icon name="clock" className="h-3.5 w-3.5" /> {pending} to sync
        </span>
      )}

      <div className="flex items-center gap-3 sm:ml-auto">
        <div className="hidden min-w-0 text-right md:block">
          <p className="max-w-[220px] truncate text-sm font-semibold text-ink">{name || email}</p>
          <p className="text-xs text-mist">{role}</p>
        </div>
        <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-counter text-sm font-bold text-white sm:flex" aria-hidden="true">
          {initial}
        </span>
        <button type="button" onClick={onSignOut} className="btn-quiet focus-ring h-9 px-3 text-sm">
          <Icon name="logout" className="h-4 w-4" />
          <span className="hidden sm:inline">Sign out</span>
        </button>
      </div>
    </header>
  );
}
