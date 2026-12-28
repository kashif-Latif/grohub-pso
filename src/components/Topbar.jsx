import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { usePrefs } from "../lib/prefs";
import Icon from "./Icon";

/** A small dropdown that closes on an outside click or Escape. */
function Menu({ button, children, label, align = "right" }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!open) return;
    const off = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => e.key === "Escape" && setOpen(false);
    document.addEventListener("pointerdown", off);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", off); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div ref={box} className="relative">
      <button type="button" aria-label={label} title={label} aria-expanded={open} onClick={() => setOpen((v) => !v)} className="focus-ring relative flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-paper">
        {button}
      </button>
      {open && (
        <div className={`card absolute top-11 z-50 w-[min(320px,92vw)] !p-2 shadow-lift ${align === "right" ? "right-0" : "left-0"}`} onClick={(e) => e.target.closest("a,button[data-close]") && setOpen(false)}>
          {children}
        </div>
      )}
    </div>
  );
}

function IconButton({ icon, label, onClick, spin }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label} className="focus-ring flex h-9 w-9 items-center justify-center rounded-full text-ink hover:bg-paper">
      <Icon name={icon} className={`h-[18px] w-[18px] ${spin ? "animate-spin" : ""}`} />
    </button>
  );
}

/** Top bar: menu (phones), date, shop, status, language, theme, feedback, sync, settings, bell and the profile menu. */
export default function Topbar({ onMenu, email, name, role, shopName, onSignOut, online, pending = 0, notes = [], onSync, onFeedback, canPassword, canSettings }) {
  const { t, theme, setTheme, lang, setLang } = usePrefs();
  const navigate = useNavigate();
  const [syncing, setSyncing] = useState(false);
  const today = new Date().toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const initial = (name || email || "?").charAt(0).toUpperCase();
  const count = notes.reduce((s, n) => s + (Number(n.count) || 0), 0);

  async function sync() {
    setSyncing(true);
    try { await onSync?.(); } finally { setSyncing(false); }
  }

  return (
    <header className="chrome sticky top-0 z-20 flex h-[calc(4rem+env(safe-area-inset-top))] items-center gap-1.5 border-b border-white/50 bg-white/60 pl-[max(0.75rem,env(safe-area-inset-left))] pr-[max(0.75rem,env(safe-area-inset-right))] pt-[env(safe-area-inset-top)] backdrop-blur-xl sm:gap-2 sm:px-5">
      <button type="button" onClick={onMenu} aria-label="Open menu" className="focus-ring rounded-lg p-2 text-ink hover:bg-paper lg:hidden">
        <Icon name="menu" />
      </button>

      <div className="hidden items-center gap-2 text-sm text-mist xl:flex">
        <Icon name="clock" className="h-4 w-4" />
        <span>{today}</span>
      </div>
      {shopName && (
        <span className="ml-0.5 inline-flex min-w-0 max-w-[34vw] items-center gap-1.5 rounded-full bg-signal-soft px-2.5 py-1 text-sm font-semibold text-signal sm:max-w-[220px]">
          <Icon name="store" className="h-3.5 w-3.5 shrink-0" /> <span className="truncate">{shopName}</span>
        </span>
      )}
      <span className={`pill hidden gap-1.5 sm:inline-flex ${online ? "bg-ok-soft text-ok" : "bg-danger/10 text-danger"}`} role="status">
        <span className={`h-1.5 w-1.5 rounded-full ${online ? "bg-ok" : "bg-danger"}`} />
        {online ? t("Online") : t("No internet")}
      </span>
      {!online && <span className="h-2 w-2 rounded-full bg-danger sm:hidden" role="status" aria-label="No internet" />}

      <div className="ml-auto flex items-center gap-0.5 sm:gap-1">
        <select
          value={lang}
          onChange={(e) => setLang(e.target.value)}
          aria-label={t("Language")}
          className="focus-ring hidden h-9 rounded-full border border-line bg-white px-2.5 text-sm font-semibold text-ink md:block"
        >
          <option value="en">English</option>
          <option value="ur">اردو</option>
        </select>
        <button type="button" onClick={onFeedback} className="focus-ring hidden h-9 items-center gap-1.5 rounded-full border border-signal/30 bg-signal-soft px-3 text-sm font-semibold text-signal hover:brightness-105 lg:flex">
          <Icon name="chat" className="h-4 w-4" /> {t("Share feedback")}
        </button>
        <IconButton icon={theme === "dark" ? "sun" : "moon"} label={theme === "dark" ? t("Light mode") : t("Dark mode")} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} />
        <button type="button" onClick={sync} disabled={syncing} title="Send offline bills and reload items, prices, stock, settings and rights"
          className="focus-ring flex h-9 items-center gap-1.5 rounded-full bg-gradient-to-b from-signal-bright to-signal px-3 text-sm font-bold text-snow shadow-[0_6px_16px_-8px_rgba(217,72,15,.7)] hover:brightness-105 disabled:opacity-80">
          <Icon name="refresh" className={`h-4 w-4 ${syncing ? "animate-spin" : ""}`} />
          <span className="hidden sm:inline">{syncing ? t("Syncing…") : t("Sync")}</span>
          {pending > 0 && <span className="rounded-full bg-snow px-1.5 text-xs font-extrabold text-signal">{pending}</span>}
        </button>
        {canSettings && <span className="hidden sm:block"><IconButton icon="gear" label={t("Settings")} onClick={() => navigate("/till/config")} /></span>}

        <Menu label={t("Notifications")} button={<>
          <Icon name="bell" className="h-[18px] w-[18px]" />
          {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-snow">{count > 99 ? "99+" : count}</span>}
        </>}>
          <p className="eyebrow px-2 pb-1.5 pt-1">{t("Notifications")}</p>
          {notes.length === 0 ? (
            <p className="px-2 py-3 text-sm text-mist">{t("Nothing new")}</p>
          ) : (
            notes.map((n) => (
              <Link key={n.key} to={n.to} className="flex items-start gap-2.5 rounded-control px-2 py-2 text-sm text-ink hover:bg-paper">
                <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-signal" />
                <span>{n.text}</span>
              </Link>
            ))
          )}
        </Menu>

        <Menu label="Profile" button={<span className="flex h-9 w-9 items-center justify-center rounded-full bg-counter text-sm font-bold text-snow">{initial}</span>}>
          <div className="border-b border-line px-2 pb-2 pt-1">
            <p className="truncate text-sm font-bold text-ink">{name || email}</p>
            <p className="truncate text-xs text-mist">{role}</p>
          </div>
          <div className="py-1">
            <Link to="/till/settings" className="flex items-center gap-2.5 rounded-control px-2 py-2 text-sm text-ink hover:bg-paper"><Icon name="user" className="h-4 w-4" /> {t("Profile settings")}</Link>
            {canPassword && <Link to="/till/security/password" className="flex items-center gap-2.5 rounded-control px-2 py-2 text-sm text-ink hover:bg-paper"><Icon name="lock" className="h-4 w-4" /> {t("Change password")}</Link>}
            <button type="button" data-close onClick={onFeedback} className="flex w-full items-center gap-2.5 rounded-control px-2 py-2 text-sm text-ink hover:bg-paper lg:hidden"><Icon name="chat" className="h-4 w-4" /> {t("Share feedback")}</button>
            <div className="flex items-center gap-2.5 px-2 py-2 text-sm text-ink md:hidden">
              <Icon name="globe" className="h-4 w-4" />
              <select value={lang} onChange={(e) => setLang(e.target.value)} className="field h-9 text-sm" aria-label={t("Language")}>
                <option value="en">English</option>
                <option value="ur">اردو</option>
              </select>
            </div>
          </div>
          <button type="button" data-close onClick={onSignOut} className="flex w-full items-center gap-2.5 rounded-control border-t border-line px-2 py-2 text-sm font-semibold text-danger hover:bg-paper">
            <Icon name="logout" className="h-4 w-4" /> {t("Sign out")}
          </button>
        </Menu>
      </div>
    </header>
  );
}
