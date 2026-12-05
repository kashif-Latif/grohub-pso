import { SHOP_GROUPS } from "../config/shops";

/** Shop picker, grouped by business. Native select so it works on any till. */
export default function ShopSelect({ value, onChange, id = "shop", disabled }) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className="field appearance-none pr-11"
        required
      >
        <option value="" disabled>
          Choose your shop
        </option>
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
      <svg
        className="pointer-events-none absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 text-mist"
        viewBox="0 0 20 20"
        fill="currentColor"
        aria-hidden="true"
      >
        <path d="M5.3 7.3a1 1 0 0 1 1.4 0L10 10.6l3.3-3.3a1 1 0 1 1 1.4 1.4l-4 4a1 1 0 0 1-1.4 0l-4-4a1 1 0 0 1 0-1.4Z" />
      </svg>
    </div>
  );
}
