/*
 * Product search for the till. A scored linear scan over the catalog — fast even
 * at 20k items, and accurate for keywords: "nails" finds every nail product,
 * "nail polish" needs both words. Typo tolerance is a fallback, so a mistyped
 * word still finds something without drowning the exact matches.
 *
 * Products carry: id, b (barcode), n (name), p (retail), cp (cost), q (stock).
 */

const norm = (s) => String(s ?? "").toLowerCase();

function trigrams(s) {
  const t = "  " + norm(s).replace(/\s+/g, " ").trim() + "  ";
  const g = new Set();
  for (let i = 0; i < t.length - 2; i++) g.add(t.slice(i, i + 3));
  return g;
}
function diceAgainst(qSet, name) {
  const bSet = trigrams(name);
  let inter = 0;
  for (const g of qSet) if (bSet.has(g)) inter++;
  return (2 * inter) / (qSet.size + bSet.size || 1);
}

/** Accurate scored search. Returns the best `limit` products for `query`. */
export function searchProducts(products, query, { limit = 30 } = {}) {
  const q = norm(query).trim();
  if (!q || !products || !products.length) return [];
  const digits = /^[0-9]+$/.test(q);
  const words = q.split(/\s+/).filter(Boolean);
  const scored = [];

  for (const p of products) {
    const name = norm(p.n);
    const code = String(p.b ?? "");
    let score = 0;

    if (digits) {
      if (code === q) score = 1000;
      else if (code.startsWith(q)) score = 600;
      else if (code.includes(q)) score = 250;
      else if (name.includes(q)) score = 40;
    } else {
      let all = true;
      let s = 0;
      for (const w of words) {
        // singular/plural: "nails" also matches "nail", and "nail" matches "nails"
        const vars = w.length > 3 && w.endsWith("s") ? [w, w.slice(0, -1)] : w.length >= 3 ? [w, w + "s"] : [w];
        let idx = -1;
        let matched = "";
        for (const v of vars) { const k = name.indexOf(v); if (k >= 0 && (idx < 0 || k < idx)) { idx = k; matched = v; } }
        if (idx < 0) { all = false; break; }
        s += 120 - Math.min(idx, 60) + (idx === 0 ? 40 : 0) + Math.min(matched.length, 12);
      }
      if (all) score = s + (name.startsWith(q) ? 160 : 0) + (name === q ? 300 : 0);
      else if (code.includes(q)) score = 25;
    }
    if (score > 0) scored.push({ p, score });
  }

  scored.sort((a, b) => b.score - a.score || norm(a.p.n).length - norm(b.p.n).length);

  // Typo fallback only when the direct match is thin, so it never buries good hits.
  if (scored.length < 5 && !digits && q.length >= 3) {
    const qg = trigrams(q);
    const have = new Set(scored.map((x) => x.p.id));
    const fuzzy = [];
    for (const p of products) {
      if (have.has(p.id)) continue;
      const sim = diceAgainst(qg, p.n);
      if (sim >= 0.34) fuzzy.push({ p, score: sim });
    }
    fuzzy.sort((a, b) => b.score - a.score);
    for (const f of fuzzy.slice(0, limit)) scored.push(f);
  }

  return scored.slice(0, limit).map((x) => x.p);
}

/**
 * Three-field filter for the product grid: keyword (name), barcode, and price.
 * Any blank field is ignored; the rest combine with AND. Price matches as it is
 * typed: "39" finds 39, 390 and 399, cheapest first, so the exact price leads.
 */
export function filterProducts(products, { kw = "", barcode = "", price = "", limit = 200 } = {}) {
  if (!products || !products.length) return [];
  const words = norm(kw).trim().split(/\s+/).filter(Boolean);
  const bc = String(barcode).trim();
  const priceStr = String(price).replace(/[^0-9]/g, "");
  const out = [];
  for (const p of products) {
    if (words.length) {
      const name = norm(p.n);
      let ok = true;
      for (const w of words) {
        const vars = w.length > 3 && w.endsWith("s") ? [w, w.slice(0, -1)] : w.length >= 3 ? [w, w + "s"] : [w];
        if (!vars.some((v) => name.includes(v))) { ok = false; break; }
      }
      if (!ok) continue;
    }
    if (bc && !String(p.b ?? "").includes(bc)) continue;
    if (priceStr && !String(Math.round(Number(p.p))).startsWith(priceStr)) continue;
    out.push(p);
    // With a price, every match is needed before sorting by it.
    if (!priceStr && out.length >= limit) break;
  }
  if (priceStr) out.sort((a, b) => a.p - b.p);
  return out.slice(0, limit);
}

/** Closest matches for a scan that didn't hit an exact barcode ("did you mean"). */
export function suggest(products, code, n = 4) {
  const q = norm(code).trim();
  if (!q) return [];
  const direct = searchProducts(products, q, { limit: n });
  if (direct.length) return direct.slice(0, n);
  const qg = trigrams(q);
  return products
    .map((p) => ({ p, s: diceAgainst(qg, p.n) }))
    .filter((x) => x.s >= 0.3)
    .sort((a, b) => b.s - a.s)
    .slice(0, n)
    .map((x) => x.p);
}
