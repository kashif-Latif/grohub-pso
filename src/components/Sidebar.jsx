import { NavLink } from "react-router-dom";
import { NAV_GROUPS } from "../config/nav";
import { SHOP_GROUPS } from "../config/shops";
import Icon from "./Icon";
import Logo from "./Logo";

function Item({ item, onNavigate }) {
  const base = "flex h-10 items-center gap-3 rounded-control px-3 text-base font-medium";

  if (!item.ready) {
    return (
      <span className={`${base} cursor-not-allowed text-mist/70`} aria-disabled="true" title="Coming soon">
        <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
        <span className="min-w-0 flex-1 truncate">{item.label}</span>
        <span className="pill bg-paper text-mist">Soon</span>
      </span>
    );
  }

  return (
    <NavLink
      to={item.to}
      end
      onClick={onNavigate}
      className={({ isActive }) =>
        `${base} focus-ring transition-colors ${
          isActive
            ? "bg-gradient-to-r from-signal-bright to-signal font-semibold text-white shadow-[0_6px_16px_-8px_rgba(217,72,15,.7)]"
            : "text-ink hover:bg-paper"
        }`
      }
    >
      <Icon name={item.icon} className="h-[18px] w-[18px] shrink-0" />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
    </NavLink>
  );
}

/** The shop the admin is viewing. Only shown to super admins. */
function ShopSwitcher({ shopId, onShopChange }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 flex items-center gap-1.5 px-1">
        <Icon name="store" className="h-3.5 w-3.5" /> Viewing shop
      </span>
      <div className="relative">
        <select
          value={shopId ?? ""}
          onChange={(e) => onShopChange(e.target.value)}
          className="field h-10 appearance-none pr-9 text-sm font-semibold"
          aria-label="Switch shop"
        >
          {SHOP_GROUPS.map((g) => (
            <optgroup key={g.business} label={g.business}>
              {g.shops.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="chevron" className="h-4 w-4" />
        </span>
      </div>
    </label>
  );
}

/**
 * The POS menu. Fixed on the left on a till laptop; slides in as a drawer on a
 * phone or small tablet (`open` + `onClose` come from AppShell). The footer
 * shows the fixed shop for a cashier, or a shop switcher for an admin.
 */
export default function Sidebar({ open, onClose, shopName, business, isAdmin, shopId, onShopChange }) {
  return (
    <>
      {open && <button type="button" aria-label="Close menu" onClick={onClose} className="fixed inset-0 z-30 bg-ink/40 lg:hidden" />}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-[248px] flex-col border-r border-line bg-white transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-line px-4">
          <Logo />
          <button type="button" onClick={onClose} aria-label="Close menu" className="focus-ring rounded-lg p-1.5 text-mist hover:bg-paper lg:hidden">
            <Icon name="close" />
          </button>
        </div>

        <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4" aria-label="POS menu">
          {NAV_GROUPS.map((group) => (
            <div key={group.label}>
              <p className="eyebrow mb-1.5 px-3">{group.label}</p>
              <div className="space-y-0.5">
                {group.items.map((item) => (
                  <Item key={item.key} item={item} onNavigate={onClose} />
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-line p-3">
          {isAdmin ? (
            <ShopSwitcher shopId={shopId} onShopChange={onShopChange} />
          ) : (
            <div className="flex items-center gap-3 rounded-control bg-signal-soft px-3 py-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-signal text-white">
                <Icon name="store" className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-ink">{shopName}</span>
                {business && <span className="block truncate text-xs text-mist">{business}</span>}
              </span>
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
