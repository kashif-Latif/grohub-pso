import { useEffect, useId, useState } from "react";
import { rs } from "../lib/format";

/** Type-ahead supplier picker. Calls onChange(supplier | null, typedText). */
export default function SupplierSelect({ suppliers = [], value, onChange, placeholder = "Supplier — start typing" }) {
  const [text, setText] = useState(value?.name || "");
  const id = useId();
  useEffect(() => { setText(value?.name || ""); }, [value?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div>
      <input
        list={id}
        className="field"
        value={text}
        placeholder={placeholder}
        onChange={(e) => {
          const t = e.target.value;
          setText(t);
          const s = suppliers.find((x) => x.name.toLowerCase() === t.trim().toLowerCase());
          onChange(s || null, t);
        }}
      />
      <datalist id={id}>
        {suppliers.filter((s) => s.active !== false).map((s) => <option key={s.id} value={s.name} />)}
      </datalist>
      {value && <p className="mt-1 text-xs text-mist">Shop owes {value.name}: <b className="tnum">{rs(value.balance)}</b></p>}
    </div>
  );
}
