import { useMemo, useRef, useState } from "react";
import Icon from "./Icon";
import { useToast } from "./Toast";
import { rs, qty, num } from "../lib/format";
import { Empty } from "./ui";
import { buildIndex, searchProducts, suggest } from "../lib/search";

/**
 * Pick products into a line list by scanning or searching. `variant`:
 *  - "send": shows available stock and flags over-send.
 *  - "grn": adds editable cost/retail per line.
 */
export default function LineBuilder({ products, lines, setLines, variant = "send" }) {
  const toast = useToast();
  const [scan, setScan] = useState("");
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState([]);
  const scanRef = useRef(null);
  const byBarcode = useMemo(() => {
    const m = new Map();
    products.forEach((p) => m.set(String(p.b), p));
    return m;
  }, [products]);
  const index = useMemo(() => buildIndex(products), [products]);

  function add(p) {
    if (!p) return;
    setSuggestions([]);
    setLines((ls) => {
      const i = ls.findIndex((l) => l.id === p.id);
      if (i >= 0) {
        const n = [...ls];
        n[i] = { ...n[i], qty: n[i].qty + 1 };
        return n;
      }
      return [...ls, { id: p.id, b: p.b, n: p.n, p: num(p.p), q: num(p.q), qty: 1, cost: "", retail: "" }];
    });
  }
  function onScan(e) {
    e.preventDefault();
    const code = scan.trim();
    if (!code) return;
    const p = byBarcode.get(code);
    if (p) {
      add(p);
      setScan("");
    } else {
      const sugg = suggest(index, code, 4);
      setSuggestions(sugg);
      if (sugg.length === 0) toast({ type: "error", text: `No item matching "${code}"` });
    }
    scanRef.current?.focus();
  }
  const setField = (id, k, v) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, [k]: v } : l)));
  const setQ = (id, q) => setLines((ls) => ls.map((l) => (l.id === id ? { ...l, qty: Math.max(0, q) } : l)).filter((l) => l.qty > 0));
  const remove = (id) => setLines((ls) => ls.filter((l) => l.id !== id));

  const results = useMemo(() => {
    if (!query.trim()) return [];
    return searchProducts(index, query, { limit: 16 });
  }, [query, index]);

  return (
    <div className="space-y-3">
      <form onSubmit={onScan} className="flex gap-2">
        <div className="relative flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist">
            <Icon name="barcode" />
          </span>
          <input ref={scanRef} className="field pl-10" placeholder="Scan barcode, then Enter" value={scan} onChange={(e) => setScan(e.target.value)} inputMode="numeric" />
        </div>
        <button className="btn-primary focus-ring px-4" type="submit">Add</button>
      </form>
      {suggestions.length > 0 && (
        <div className="rounded-control border border-signal/30 bg-signal-soft/60 p-2.5">
          <p className="mb-1.5 flex items-center gap-1.5 px-1 text-xs font-bold uppercase tracking-wide text-signal">
            <Icon name="search" className="h-3.5 w-3.5" /> Did you mean…
          </p>
          <div className="flex flex-col gap-1.5">
            {suggestions.map((p) => (
              <button
                key={p.id}
                onClick={() => {
                  add(p);
                  setScan("");
                  scanRef.current?.focus();
                }}
                className="press flex items-center justify-between gap-2 rounded-lg border border-line bg-white px-3 py-2 text-left hover:border-signal/50 focus-ring"
              >
                <span className="min-w-0">
                  <span className="block truncate text-base font-semibold text-ink">{p.n}</span>
                  <span className="block truncate text-xs text-mist">{p.b} · stock {qty(p.q)}</span>
                </span>
                <Icon name="plus" className="h-4 w-4 shrink-0 text-signal" />
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist">
          <Icon name="search" className="h-4 w-4" />
        </span>
        <input className="field pl-10" placeholder="Search by name or number — typos OK" value={query} onChange={(e) => setQuery(e.target.value)} />
      </div>
      {results.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {results.map((p) => (
            <button key={p.id} onClick={() => add(p)} className="press flex items-center justify-between gap-2 rounded-control border border-line bg-white px-3 py-2 text-left hover:border-signal/50 focus-ring">
              <span className="min-w-0">
                <span className="block truncate text-base font-semibold text-ink">{p.n}</span>
                <span className="block truncate text-xs text-mist">{p.b} · stock {qty(p.q)}</span>
              </span>
              <Icon name="plus" className="h-4 w-4 shrink-0 text-signal" />
            </button>
          ))}
        </div>
      )}

      {lines.length === 0 ? (
        <Empty icon="box" title="No items added" hint="Scan or search to add items." />
      ) : (
        <ul className="divide-y divide-line rounded-control border border-line">
          {lines.map((l) => {
            const over = variant === "send" && l.qty > l.q;
            return (
              <li key={l.id} className="px-3 py-2.5">
                <div className="flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-semibold text-ink">{l.n}</p>
                    <p className="truncate text-xs text-mist">
                      {l.b}
                      {variant === "send" && <> · in stock {qty(l.q)}</>}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button onClick={() => setQ(l.id, l.qty - 1)} className="press flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-paper">
                      <Icon name="minus" className="h-4 w-4" />
                    </button>
                    <input className="h-8 w-12 rounded-lg border border-line text-center text-base tnum" value={l.qty} onChange={(e) => setQ(l.id, num(e.target.value))} inputMode="numeric" />
                    <button onClick={() => setQ(l.id, l.qty + 1)} className="press flex h-8 w-8 items-center justify-center rounded-lg border border-line hover:bg-paper">
                      <Icon name="plus" className="h-4 w-4" />
                    </button>
                  </div>
                  <button onClick={() => remove(l.id)} className="text-mist hover:text-danger">
                    <Icon name="trash" className="h-4 w-4" />
                  </button>
                </div>
                {over && <p className="mt-1 text-xs font-semibold text-danger">Only {qty(l.q)} in stock here</p>}
                {variant === "grn" && (
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <input className="field h-9 text-sm" inputMode="numeric" placeholder={`Cost ${rs(0)}`} value={l.cost} onChange={(e) => setField(l.id, "cost", e.target.value)} />
                    <input className="field h-9 text-sm" inputMode="numeric" placeholder={`Sale ${rs(l.p)}`} value={l.retail} onChange={(e) => setField(l.id, "retail", e.target.value)} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
