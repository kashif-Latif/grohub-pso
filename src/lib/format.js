/** Shared formatting helpers. PKR, no decimals. */
export const num = (v) => (Number.isFinite(+v) ? +v : 0);

export const rs = (v) => "Rs " + Math.round(num(v)).toLocaleString("en-PK");

/** Compact money for tiles: Rs 1.2k / 3.4L. */
export function rsShort(v) {
  const n = Math.round(num(v));
  const a = Math.abs(n);
  if (a >= 100000) return (n < 0 ? "-" : "") + "Rs " + (a / 100000).toFixed(a % 100000 ? 1 : 0) + "L";
  if (a >= 1000) return (n < 0 ? "-" : "") + "Rs " + (a / 1000).toFixed(a % 1000 ? 1 : 0) + "k";
  return "Rs " + n.toLocaleString("en-PK");
}

export const qty = (v) => {
  const n = num(v);
  return Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/\.?0+$/, "");
};

export const today = () => new Date().toLocaleDateString("en-CA"); // YYYY-MM-DD, local

export const longDate = (d) =>
  new Date(d + (String(d).length === 10 ? "T00:00:00" : "")).toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric",
  });

export const timeOf = (ts) =>
  ts ? new Date(ts).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }) : "—";

export const dayMonth = (d) =>
  new Date(d + "T00:00:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" });

/** Rupees off a whole sale line. `l.d` is what the cashier typed: "50" = Rs 50 off each piece, "10%" = 10 percent. */
export function lineDiscount(l) {
  if (!l.d || l.qty <= 0) return 0;
  const v = Math.max(0, num(String(l.d).replace(/[%,\s]/g, "")));
  const off = String(l.d).includes("%") ? Math.round((l.p * l.qty * v) / 100) : v * l.qty;
  return Math.min(off, l.p * l.qty);
}
