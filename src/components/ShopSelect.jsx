import { SHOP_GROUPS } from "../config/shops";
import Icon from "./Icon";

/** Shop picker, grouped by business. Native select so it works on any till. */
export default function ShopSelect({ value, onChange, id = "shop", disabled }) {
  return (
    <div className="relative">
      <select
        id={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={`field appearance-none pr-10 ${value ? "" : "text-mist"}`}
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
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-mist">
        <Icon name="chevron" className="h-4 w-4" />
      </span>
    </div>
  );
}
