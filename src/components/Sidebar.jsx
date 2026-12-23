import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { NAV_GROUPS, allowed } from "../config/nav";
import { fbrAlerts } from "../lib/pos";
import Icon from "./Icon";
import Logo from "./Logo";

function Item({ item, badge, onNavigate }) {
  return (
    <NavLink
      to={item.to}
      end={item.to === "/till"}
      onClick={onNavigate}
      className={({ isActive }) =>
        `press flex h-12 items-center gap-3 rounded-control px-3 text-md font-medium focus-ring ${
          isActive
            ? "bg-gradient-to-r from-signal-bright to-signal font-semibold text-white shadow-[0_6px_16px_-8px_rgba(217,72,15,.7)]"
            : "text-ink hover:bg-paper"
        }`
      }
    >
      <Icon name={item.icon} className="h-6 w-6 shrink-0" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {badge > 0 && <span className="rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">{badge}</span>}
    </NavLink>
  );
}

function ShopSwitcher({ shops, branchId, onShopChange }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 flex items-center gap-1.5 px-1">
        <Icon name="store" className="h-3.5 w-3.5" /> Viewing shop
      </span>
      <div className="relative">
        <select
          value={branchId ?? ""}
          onChange={(e) => onShopChange(e.target.value)}
          className="field h-10 appearance-none pr-9 text-sm font-semibold"
          aria-label="Switch shop"
        >
          {shops.map((s) => (
            <option key={s.branch_id} value={s.branch_id}>
              {s.name}
            </option>
          ))}
        </select>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="chevron" className="h-4 w-4" />
        </span>
      </div>
    </label>
  );
}

export default function Sidebar({ open, onClose, shops, branchId, canSwitch, onShopChange, isAdmin, can }) {
  const current = shops.find((s) => Number(s.branch_id) === Number(branchId));
  const [fbrCount, setFbrCount] = useState(0);
  const { pathname } = useLocation();
  // Bills FBR has not accepted: checked on every screen change and every 5 minutes.
  useEffect(() => {
    if (!isAdmin) return;
    const check = () => fbrAlerts().then(setFbrCount).catch(() => {});
    check();
    const t = setInterval(check, 300000);
    return () => clearInterval(t);
  }, [isAdmin, pathname]);
  return (
    <>
      {open && <button aria-label="Close menu" onClick={onClose} className="fixed inset-0 z-30 bg-ink/40 lg:hidden" />}
      <aside
        className={`chrome fixed inset-y-0 left-0 z-40 flex w-[min(272px,86vw)] flex-col border-r border-white/50 bg-white/70 pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] pt-[env(safe-area-inset-top)] backdrop-blur-xl transition-transform duration-200 lg:w-[248px] lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <Logo />
          <button onClick={onClose} aria-label="Close menu" className="focus-ring rounded-lg p-1.5 text-mist hover:bg-paper lg:hidden">
            <Icon name="close" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="POS menu">
          {NAV_GROUPS.map((g) => ({ ...g, items: g.items.filter((i) => isAdmin || allowed(i, can)) })).filter((g) => g.items.length).map((group) => (
            <div key={group.label}>
              <p className="eyebrow mb-1.5 px-3">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <Item key={item.key} item={item} badge={item.key === "fbr" ? fbrCount : 0} onNavigate={onClose} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-line p-3">
          {canSwitch ? (
            <ShopSwitcher shops={shops} branchId={branchId} onShopChange={onShopChange} />
          ) : (
            <div className="flex items-center gap-3 rounded-control bg-signal-soft px-3 py-2.5">
              <span className="facet flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-signal-bright to-signal text-white">
                <Icon name="store" className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{current?.name ?? "Your shop"}</span>
                <span className="block truncate text-xs text-mist">{current?.catalog}</span>
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
