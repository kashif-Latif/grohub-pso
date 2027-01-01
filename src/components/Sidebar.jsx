import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { NAV_GROUPS, allowed } from "../config/nav";
import { usePrefs } from "../lib/prefs";
import Icon from "./Icon";
import Logo from "./Logo";

function Item({ item, badge, onNavigate, t }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === "/till"}
      onClick={onNavigate}
      className={({ isActive }) =>
        `press flex h-10 items-center gap-3 rounded-control px-3 text-base font-medium focus-ring ${
          isActive
            ? "nav-active mirror bg-gradient-to-r from-signal-bright to-signal font-semibold text-snow shadow-[0_6px_16px_-8px_rgba(217,72,15,.7)]"
            : "text-ink hover:bg-paper"
        }`
      }
    >
      <Icon name={item.icon} className="h-5 w-5 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{t(item.label)}</span>
      {badge > 0 && <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-snow">{badge}</span>}
    </NavLink>
  );
}

function ShopSwitcher({ shops, branchId, onShopChange, t }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 flex items-center gap-1.5 px-1">
        <Icon name="store" className="h-3.5 w-3.5" /> {t("Viewing shop")}
      </span>
      <div className="relative">
        <select value={branchId ?? ""} onChange={(e) => onShopChange(e.target.value)} className="field h-10 appearance-none pr-9 text-sm font-semibold" aria-label="Switch shop">
          {shops.map((s) => <option key={s.branch_id} value={s.branch_id}>{s.name}</option>)}
        </select>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="chevron" className="h-4 w-4" />
        </span>
      </div>
    </label>
  );
}

const OPEN_KEY = "grohub-pos-menu-open";

/** Left menu: sections open and close like Nimbus; the section of the open screen stays open. */
export default function Sidebar({ open, onClose, shops, branchId, canSwitch, onShopChange, has, notes = [] }) {
  const { t } = usePrefs();
  const { pathname } = useLocation();
  const current = shops.find((s) => Number(s.branch_id) === Number(branchId));
  const fbrCount = notes.find((n) => n.key === "fbr")?.count || 0;
  const groups = NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => allowed(i, has)) })).filter((g) => g.items.length);
  const activeGroup = groups.find((g) => g.items.some((i) => (i.to === "/till" ? pathname === "/till" : pathname.startsWith(i.to))))?.label;

  const [openSet, setOpenSet] = useState(() => {
    try { return new Set(JSON.parse(localStorage.getItem(OPEN_KEY) || '["Sale"]')); } catch { return new Set(["Sale"]); }
  });
  useEffect(() => {
    if (activeGroup && !openSet.has(activeGroup)) setOpenSet((s) => new Set(s).add(activeGroup));
  }, [activeGroup]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    try { localStorage.setItem(OPEN_KEY, JSON.stringify([...openSet])); } catch { /* private mode */ }
  }, [openSet]);
  const toggle = (label) => setOpenSet((s) => { const n = new Set(s); n.has(label) ? n.delete(label) : n.add(label); return n; });

  return (
    <>
      {open && <button aria-label="Close menu" onClick={onClose} className="fixed inset-0 z-30 bg-black/50 lg:hidden" />}
      <aside
        className={`chrome fixed inset-y-0 left-0 z-40 flex w-[min(280px,86vw)] flex-col border-r border-white/50 bg-white/70 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] backdrop-blur-xl transition-transform duration-200 lg:w-[264px] lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <Logo />
          <button onClick={onClose} aria-label="Close menu" className="focus-ring rounded-lg p-1.5 text-mist hover:bg-paper lg:hidden">
            <Icon name="close" />
          </button>
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-3" aria-label="POS menu">
          {groups.map((group) =>
            group.items.length === 1 && group.label === group.items[0].label ? (
              <Item key={group.label} item={group.items[0]} onNavigate={onClose} t={t} />
            ) : (
              <div key={group.label}>
                <button
                  type="button"
                  onClick={() => toggle(group.label)}
                  aria-expanded={openSet.has(group.label)}
                  className={`press flex h-10 w-full items-center gap-3 rounded-control px-3 text-left text-base font-semibold focus-ring hover:bg-paper ${activeGroup === group.label ? "text-signal" : "text-ink"}`}
                >
                  <Icon name={group.icon} className="h-5 w-5 shrink-0" />
                  <span className="min-w-0 flex-1 truncate">{t(group.label)}</span>
                  {group.label === "Reports" && fbrCount > 0 && !openSet.has(group.label) && (
                    <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-snow">{fbrCount}</span>
                  )}
                  <Icon name="chevron" className={`h-4 w-4 shrink-0 text-mist transition-transform ${openSet.has(group.label) ? "rotate-180" : ""}`} />
                </button>
                {openSet.has(group.label) && (
                  <div className="nav-group-open mb-1 ml-3 space-y-0.5 border-l border-line pl-2">
                    {group.items.map((item) => (
                      <Item key={item.key} item={item} badge={item.key === "fbr" ? fbrCount : 0} onNavigate={onClose} t={t} />
                    ))}
                  </div>
                )}
              </div>
            ),
          )}
        </nav>

        <div className="shrink-0 border-t border-line p-3">
          {canSwitch ? (
            <ShopSwitcher shops={shops} branchId={branchId} onShopChange={onShopChange} t={t} />
          ) : (
            <div className="flex items-center gap-3 rounded-control bg-signal-soft px-3 py-2.5">
              <span className="facet flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-signal-bright to-signal text-snow">
                <Icon name="store" className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{current?.name ?? "Your shop"}</span>
                <span className="block truncate text-xs text-mist">{current?.catalog}</span>
              </span>
            </div>
          )}
          <p className="mt-2 px-1 text-xs text-mist">Version 2.1 · Updated 1 Jan 2027</p>
        </div>
      </aside>
    </>
  );
}
