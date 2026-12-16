/**
 * Typo-tolerant product search for the till.
 *
 * A cashier can type a barcode NUMBER or a product NAME, and small mistakes
 * (a swapped or missing letter) still find the item. Works fully client-side
 * over the loaded catalog — no extra backend calls, no DB changes.
 *
 * How it stays fast on thousands of items:
 *  - buildIndex() runs once per catalog load. It builds an inverted trigram
 *    index (3-letter chunk -> which products contain it), so a query only
 *    scores the handful of products that share letter-chunks with it.
 *  - Ranking combines exact/prefix/contains hits with a trigram Dice score,
 *    which is what makes a typo like "libngli" still surface "LIANGLI 100".
 *
 * Product shape used here: { id, b: barcode, n: name, p: price, q: qty }.
 */

function norm(s) {
  return String(s ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function trigrams(s) {
  const padded = ` ${s} `;
  const set = new Set();
  for (let i = 0; i < padded.length - 2; i++) set.add(padded.slice(i, i + 3));
  return set;
}

function dice(a, b) {
  if (a.size === 0 || b.size === 0) return 0;
  let inter = 0;
  const [small, big] = a.size < b.size ? [a, b] : [b, a];
  small.forEach((g) => {
    if (big.has(g)) inter++;
  });
  return (2 * inter) / (a.size + b.size);
}

function isSubsequence(q, text) {
  if (!q) return false;
  let i = 0;
  for (let j = 0; j < text.length && i < q.length; j++) {
    if (text[j] === q[i]) i++;
  }
  return i === q.length;
}

/** Build the search index once, when the catalog loads. */
export function buildIndex(products) {
  const items = (products || []).map((p) => {
    const name = norm(p.n);
    return {
      p,
      name,
      compact: name.replace(/\s+/g, ""),
      barcode: String(p.b ?? ""),
      tg: trigrams(name),
    };
  });
  const inv = new Map(); // trigram -> [item index, ...]
  items.forEach((it, idx) => {
    it.tg.forEach((g) => {
      let arr = inv.get(g);
      if (!arr) inv.set(g, (arr = []));
      arr.push(idx);
    });
  });
  return { items, inv };
}

function scoreItem(it, q, qCompact, qDigits, qtg) {
  let s = 0;

  // Barcode (number) match — dominant when the query looks like a code.
  if (qDigits) {
    const bc = it.barcode;
    if (bc === qDigits) s += 1000;
    else if (bc.startsWith(qDigits)) s += 420;
    else if (bc.includes(qDigits)) s += 190;
  }

  // Name match.
  if (q) {
    const name = it.name;
    if (name === q) s += 640;
    else if (name.startsWith(q)) s += 340;
    else if (name.includes(q)) s += 200;
    else if (name.split(" ").some((w) => w.startsWith(q))) s += 170;

    // Fuzzy core: trigram similarity catches typos.
    const d = dice(qtg, it.tg);
    s += d * 260;

    // Letters-in-order fallback (handles missing letters) when fuzzy is weak.
    if (d < 0.34 && qCompact.length >= 3 && isSubsequence(qCompact, it.compact)) s += 90;
  }
  return s;
}

/**
 * Search the index. Returns the matching PRODUCT objects, best first.
 * `minScore` filters out weak noise (raise it for "did you mean" suggestions).
 */
export function searchProducts(index, query, { limit = 24, minScore = 45 } = {}) {
  if (!index) return [];
  const { items, inv } = index;
  const raw = String(query ?? "").trim();
  if (!raw) return [];

  const q = norm(raw);
  const qCompact = q.replace(/\s+/g, "");
  const qDigits = raw.replace(/\D/g, "");
  const qtg = trigrams(q);

  // Candidate gathering — only score products that share something with the query.
  const cand = new Set();
  qtg.forEach((g) => {
    const a = inv.get(g);
    if (a) a.forEach((i) => cand.add(i));
  });
  if (qDigits) {
    for (let i = 0; i < items.length; i++) {
      if (items[i].barcode.includes(qDigits)) cand.add(i);
    }
  }
  // Very short / no-trigram queries: fall back to a plain contains sweep.
  if (cand.size === 0) {
    for (let i = 0; i < items.length; i++) {
      if (items[i].name.includes(q) || (qDigits && items[i].barcode.includes(qDigits))) cand.add(i);
    }
  }

  const scored = [];
  cand.forEach((i) => {
    const s = scoreItem(items[i], q, qCompact, qDigits, qtg);
    if (s >= minScore) scored.push([s, i]);
  });

  scored.sort((a, b) => b[0] - a[0] || items[a[1]].name.length - items[b[1]].name.length);
  return scored.slice(0, limit).map(([, i]) => items[i].p);
}

/** Top suggestions for a failed/partial scan — "did you mean …?". */
export function suggest(index, query, n = 3) {
  return searchProducts(index, query, { limit: n, minScore: 70 });
}
