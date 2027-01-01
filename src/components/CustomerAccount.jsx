import { useEffect, useMemo, useState } from "react";
import Modal from "./Modal";
import Icon from "./Icon";
import { Pill } from "./ui";
import { Spinner } from "./Loader";
import * as pos from "../lib/pos";
import { rs, num, longDate, timeOf } from "../lib/format";

/**
 * Customer accounts (udhaar) right inside Shop sales: pick the customer from the list, then record
 *  - Received from customer (cash, card, JazzCash, bank): what he owes goes down
 *  - Took goods on credit: what he owes goes up (write what he took)
 *  - Took cash from us: what he owes goes up, and Day closing takes the cash out of the drawer
 * Every entry goes into the customer's ledger at once, with the running balance.
 */
const ACTIONS = [
  { key: "received", label: "Received from customer", hint: "He paid us. What he owes goes down.", tone: "text-ok" },
  { key: "goods", label: "Took goods on credit", hint: "He bought on udhaar. What he owes goes up.", tone: "text-danger" },
  { key: "given", label: "Took cash from us", hint: "We gave him cash. What he owes goes up; the cash leaves today's drawer.", tone: "text-danger" },
];
const entryName = (e) => (String(e.ref || "").startsWith("CP-") ? "Cash given" : String(e.ref || "").startsWith("CG-") ? "Goods on credit"
  : ({ opening: "Opening balance", sale: "Credit sale", return: "Return", payment: "Payment received", adjust: "Correction" })[e.kind] || e.kind);

export default function CustomerAccount({ open, onClose, shop, has, toast }) {
  const [list, setList] = useState(null);
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(null); // statement of the chosen customer
  const [action, setAction] = useState("received");
  const [f, setF] = useState({ amount: "", method: "cash", note: "" });
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState(null); // { name, phone } for a new customer

  const loadList = async () => { try { setList(await pos.customers(shop.branch_id, null, 2000)); } catch (e) { toast({ type: "error", text: e.message }); setList([]); } };
  useEffect(() => { if (open) { loadList(); setPick(null); setQ(""); setAdding(null); } }, [open, shop.branch_id]); // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (list || []).filter((c) => !t || String(c.name).toLowerCase().includes(t) || String(c.phone || "").includes(t)).slice(0, 60);
  }, [list, q]);
  const owed = (list || []).reduce((s, c) => s + Math.max(0, num(c.balance)), 0);

  async function choose(id) {
    setBusy(true);
    try { setPick(await pos.customerStatement(id, shop.branch_id)); setF({ amount: "", method: "cash", note: "" }); setAction("received"); }
    catch (e) { toast({ type: "error", text: e.message }); } finally { setBusy(false); }
  }
  async function save() {
    const amount = num(f.amount);
    if (!(amount > 0)) return toast({ type: "error", text: "Enter the amount" });
    if (action === "goods" && !f.note.trim()) return toast({ type: "error", text: "Write what the customer took (e.g. 3 shirts, 2 trousers)" });
    setBusy(true);
    try {
      const r = action === "received"
        ? await pos.customerPayment({ branch_id: shop.branch_id, customer_id: pick.id, amount, method: f.method, note: f.note.trim() })
        : await pos.customerEntry({ branch_id: shop.branch_id, customer_id: pick.id, kind: action, amount, note: f.note.trim() });
      toast({ type: "ok", text: `${r.receipt_no || r.ref} · ${rs(amount)} · ${pick.name} now owes ${rs(r.balance)}` });
      setPick(await pos.customerStatement(pick.id, shop.branch_id));
      setF({ amount: "", method: f.method, note: "" });
      loadList();
    } catch (e) { toast({ type: "error", text: e.message }); } finally { setBusy(false); }
  }
  async function addCustomer() {
    if (!adding?.name?.trim()) return toast({ type: "error", text: "Write the customer's name" });
    setBusy(true);
    try {
      const c = await pos.saveCustomer({ branch_id: shop.branch_id, name: adding.name.trim(), phone: adding.phone?.trim() || null });
      toast({ type: "ok", text: `${c.name || adding.name} added` });
      setAdding(null); await loadList();
      if (c?.id) choose(c.id);
    } catch (e) { toast({ type: "error", text: e.message }); } finally { setBusy(false); }
  }

  const act = ACTIONS.find((a) => a.key === action);
  const canPay = has("customers.receipt");
  return (
    <Modal open={open} onClose={onClose} title={pick ? pick.name : "Customer accounts"} wide>
      {!pick ? (
        <div className="space-y-3">
          <p className="text-sm text-mist">Customers owe <b className="text-ink">{rs(owed)}</b> in all. Pick a customer to record money or goods.</p>
          <div className="relative">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
            <input autoFocus className="field pl-10" placeholder="Customer name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          {list === null ? <div className="flex justify-center py-6"><Spinner /></div> : (
            <ul className="max-h-[45vh] divide-y divide-line overflow-auto rounded-control border border-line">
              {shown.length === 0 && <li className="px-3 py-4 text-center text-sm text-mist">No customer found.</li>}
              {shown.map((c) => (
                <li key={c.id}>
                  <button onClick={() => choose(c.id)} disabled={busy} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left hover:bg-paper">
                    <span className="min-w-0"><b className="block truncate text-ink">{c.name}</b><span className="text-xs text-mist">{c.phone || "—"}</span></span>
                    <span className={`shrink-0 font-bold tnum ${num(c.balance) > 0 ? "text-danger" : "text-mist"}`}>{rs(c.balance)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {has("customers.save") && (adding ? (
            <div className="grid gap-2 rounded-control border border-line p-3 sm:grid-cols-[1fr_1fr_auto]">
              <input className="field" placeholder="New customer name" value={adding.name} onChange={(e) => setAdding((a) => ({ ...a, name: e.target.value }))} />
              <input className="field" inputMode="numeric" placeholder="Phone (optional)" value={adding.phone} onChange={(e) => setAdding((a) => ({ ...a, phone: e.target.value }))} />
              <button onClick={addCustomer} disabled={busy} className="btn-primary focus-ring">Add</button>
            </div>
          ) : (
            <button onClick={() => setAdding({ name: q.trim(), phone: "" })} className="text-sm font-semibold text-signal hover:underline">+ New customer</button>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <button onClick={() => setPick(null)} className="btn-quiet focus-ring h-9 px-3 text-sm"><Icon name="chevronLeft" className="h-4 w-4" /> All customers</button>
            <div className="rounded-control bg-signal-soft/60 px-4 py-2">
              <p className="text-xs font-semibold uppercase tracking-wide text-mist">Owes the shop</p>
              <p className="text-2xl font-extrabold tnum text-ink">{rs(pick.balance)}</p>
            </div>
            <p className="text-sm text-mist">{[pick.phone, pick.address, num(pick.credit_limit) > 0 && `limit ${rs(pick.credit_limit)}`].filter(Boolean).join(" · ")}</p>
          </div>

          {canPay && (
            <div className="space-y-2 rounded-control border border-line p-3">
              <div className="grid gap-1.5 sm:grid-cols-3">
                {ACTIONS.map((a) => (
                  <button key={a.key} type="button" onClick={() => setAction(a.key)} aria-pressed={action === a.key}
                    className={`h-11 rounded-control px-3 text-sm font-semibold ${action === a.key ? "bg-ink text-snow" : "border border-line bg-white text-ink hover:bg-paper"}`}>{a.label}</button>
                ))}
              </div>
              <p className={`text-xs font-semibold ${act.tone}`}>{act.hint}</p>
              <div className="grid gap-2 sm:grid-cols-[140px_1fr_auto]">
                <input className="field tnum" inputMode="numeric" placeholder="Amount (Rs)" value={f.amount} onChange={(e) => setF((x) => ({ ...x, amount: e.target.value }))} />
                <div className="flex gap-2">
                  {action === "received" && (
                    <select className="field w-36" value={f.method} onChange={(e) => setF((x) => ({ ...x, method: e.target.value }))}>
                      <option value="cash">Cash</option><option value="card">Card</option><option value="jazzcash">JazzCash</option><option value="bank">Bank transfer</option>
                    </select>
                  )}
                  <input className="field" placeholder={action === "goods" ? "What he took (e.g. 3 shirts, 2 trousers)" : "Note (optional)"} value={f.note} onChange={(e) => setF((x) => ({ ...x, note: e.target.value }))} />
                </div>
                <button onClick={save} disabled={busy} className="btn-primary focus-ring">{busy ? "Saving…" : "Save"}</button>
              </div>
            </div>
          )}

          <div className="max-h-[40vh] overflow-auto rounded-control border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper text-left text-xs uppercase tracking-wide text-mist">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Entry</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2 text-right">Balance</th></tr>
              </thead>
              <tbody>
                {(pick.entries || []).length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-mist">No entries yet.</td></tr>}
                {[...(pick.entries || [])].reverse().map((e) => (
                  <tr key={e.id} className="border-t border-line/70 align-top">
                    <td className="whitespace-nowrap px-3 py-1.5 text-mist">{longDate(e.date)}<br /><span className="text-xs">{timeOf(e.at)}</span></td>
                    <td className="px-3 py-1.5">
                      <span className="font-semibold text-ink">{entryName(e)}</span> <span className="text-mist">{e.ref}</span>
                      {num(e.amount) > 0 && e.kind === "payment" && <Pill tone="warn">cash out</Pill>}
                      <span className="block text-xs text-mist">{[e.method && e.method !== "credit" && e.method, e.note, e.shop, e.by].filter(Boolean).join(" · ")}</span>
                    </td>
                    <td className={`whitespace-nowrap px-3 py-1.5 text-right font-semibold tnum ${num(e.amount) > 0 ? "text-ink" : "text-ok"}`}>{num(e.amount) > 0 ? "+" : ""}{rs(e.amount)}</td>
                    <td className="whitespace-nowrap px-3 py-1.5 text-right font-bold tnum">{rs(e.balance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Modal>
  );
}
