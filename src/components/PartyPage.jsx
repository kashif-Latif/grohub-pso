import { useMemo, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "./Toast";
import Icon from "./Icon";
import Modal from "./Modal";
import { Card, PageHead, Empty, ErrorNote, Stat, Pill } from "./ui";
import { Skeleton } from "./Loader";
import { rs, num, longDate, timeOf } from "../lib/format";

/**
 * One screen for both kinds of account, like Nimbus "Parties":
 *  - customers: what each customer owes the shop (credit / udhaar)
 *  - suppliers: what the shop owes each supplier
 * Balances are the sum of a ledger kept in the database; this page only reads
 * it and records payments, opening balances and corrections.
 */
export default function PartyPage({ cfg }) {
  const { shop, has } = useApp();
  const canAdd = has(cfg.rights.save);
  const canPay = has(cfg.rights.pay);
  const isAdmin = has(cfg.rights.opening); // opening balance, credit limit and corrections
  const toast = useToast();
  const [q, setQ] = useState("");
  const list = useAsync(() => cfg.list(shop.branch_id), [shop.branch_id]);
  const rows = useMemo(() => {
    const t = q.trim().toLowerCase();
    const all = list.data || [];
    return t ? all.filter((r) => r.name.toLowerCase().includes(t) || String(r.phone || "").includes(t.replace(/\D/g, "") || "~")) : all;
  }, [list.data, q]);
  const total = (list.data || []).reduce((t, r) => t + num(r.balance), 0);
  const open = (list.data || []).filter((r) => Math.abs(num(r.balance)) >= 1).length;

  const [edit, setEdit] = useState(null); // {} for new, row for edit
  const [stmt, setStmt] = useState(null);
  const [busy, setBusy] = useState(false);
  const [pay, setPay] = useState({ amount: "", method: cfg.methods[0].key, ref: "", note: "" });
  const [adj, setAdj] = useState({ amount: "", note: "" });

  async function openStatement(id) {
    try {
      setStmt(await cfg.statement(id, shop.branch_id));
      setPay({ amount: "", method: cfg.methods[0].key, ref: "", note: "" });
      setAdj({ amount: "", note: "" });
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  async function save() {
    if (!String(edit.name || "").trim()) return toast({ type: "error", text: "Write the name" });
    setBusy(true);
    try {
      const r = await cfg.save({ ...edit, branch_id: shop.branch_id });
      toast({ type: "ok", text: `${r.name} saved` });
      setEdit(null);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function recordPayment() {
    if (num(pay.amount) <= 0) return toast({ type: "error", text: "Enter the amount" });
    setBusy(true);
    try {
      const r = await cfg.pay({ branch_id: shop.branch_id, [cfg.idKey]: stmt.id, amount: num(pay.amount), method: pay.method, ref: pay.ref, note: pay.note });
      toast({ type: "ok", text: `${r.receipt_no || r.payment_no} · ${rs(r.amount)} · balance ${rs(r.balance)}` });
      await openStatement(stmt.id);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  async function correct() {
    if (!num(adj.amount)) return toast({ type: "error", text: "Enter the amount (minus to reduce)" });
    if (!adj.note.trim()) return toast({ type: "error", text: "Write the reason" });
    setBusy(true);
    try {
      await cfg.adjust(stmt.id, shop.branch_id, num(adj.amount), adj.note.trim());
      toast({ type: "ok", text: "Balance corrected" });
      await openStatement(stmt.id);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title={cfg.title} subtitle={`${shop.name} · ${cfg.subtitle}`}>
        {canAdd && (
          <button onClick={() => setEdit({})} className="btn-primary focus-ring h-10 px-4"><Icon name="plus" className="h-4 w-4" /> {cfg.addLabel}</button>
        )}
      </PageHead>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat label={cfg.totalLabel} value={rs(total)} icon={cfg.icon} tone="signal" />
        <Stat label="With a balance" value={open} icon="user" />
        <Stat label={`All ${cfg.plural}`} value={(list.data || []).length} icon="ledger" />
      </div>

      <Card className="!p-0">
        <div className="border-b border-line px-4 py-3">
          <div className="relative max-w-md">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
            <input className="field pl-10" placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        </div>
        {list.error ? (
          <div className="p-4"><ErrorNote error={list.error} onRetry={list.reload} /></div>
        ) : list.loading ? (
          <div className="p-4"><Skeleton className="h-40" /></div>
        ) : rows.length === 0 ? (
          <Empty icon={cfg.icon} title={`No ${cfg.plural}`} hint={q ? "Nothing matches the search." : `Add your first ${cfg.singular}.`} />
        ) : (
          <ul className="divide-y divide-line">
            {rows.slice(0, 300).map((r) => (
              <li key={r.id}>
                <button onClick={() => openStatement(r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-paper/60">
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-semibold text-ink">{r.name} {!r.active && <Pill>inactive</Pill>}</p>
                    <p className="truncate text-xs text-mist">{[r.phone, r.address].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                  <span className={`shrink-0 text-base font-bold tnum ${num(r.balance) > 0 ? cfg.owedTone : num(r.balance) < 0 ? "text-ok" : "text-mist"}`}>{rs(r.balance)}</span>
                </button>
              </li>
            ))}
            {rows.length > 300 && <li className="px-4 py-2 text-xs text-mist">Showing 300 of {rows.length}. Search to find the rest.</li>}
          </ul>
        )}
      </Card>

      {/* add / edit */}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit?.id ? `Edit ${edit.name}` : cfg.addLabel}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save"}</button>}>
        {edit && (
          <div className="space-y-3">
            {cfg.fields.filter((f) => !(f.newOnly && edit.id) && !(f.admin && !isAdmin)).map((f) => (
              <div key={f.key}>
                <label className="label">{f.label}</label>
                <input className="field" inputMode={f.numeric ? "numeric" : undefined} value={edit[f.key] ?? ""} placeholder={f.placeholder || ""}
                  onChange={(e) => setEdit((x) => ({ ...x, [f.key]: e.target.value }))} />
                {f.hint && <p className="mt-1 text-xs text-mist">{f.hint}</p>}
              </div>
            ))}
            {edit.id && (
              <label className="flex items-center gap-2 text-sm font-semibold text-ink">
                <input type="checkbox" className="h-5 w-5" checked={edit.active !== false} onChange={(e) => setEdit((x) => ({ ...x, active: e.target.checked }))} /> Active
              </label>
            )}
          </div>
        )}
      </Modal>

      {/* statement */}
      <Modal open={!!stmt} onClose={() => setStmt(null)} title={stmt ? stmt.name : ""} wide>
        {stmt && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <div className="rounded-control bg-signal-soft/60 px-4 py-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-mist">{cfg.balanceLabel}</p>
                <p className="text-2xl font-extrabold tnum text-ink">{rs(stmt.balance)}</p>
              </div>
              <p className="text-sm text-mist">{[stmt.phone, stmt.address, stmt.ntn && `NTN ${stmt.ntn}`].filter(Boolean).join(" · ")}</p>
              {canAdd && (
                <button onClick={() => { setEdit({ ...stmt }); setStmt(null); }} className="btn-quiet focus-ring ml-auto h-9 px-3 text-sm"><Icon name="edit" className="h-4 w-4" /> Edit</button>
              )}
            </div>

            {canPay && <Card className="space-y-2 !p-3">
              <h4 className="font-bold text-ink">{cfg.payTitle}</h4>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <input className="field" inputMode="numeric" placeholder="Amount (Rs)" value={pay.amount} onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))} />
                <select className="field" value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value }))}>
                  {cfg.methods.map((m) => <option key={m.key} value={m.key}>{m.label}</option>)}
                </select>
                {cfg.payRef && <input className="field" placeholder="Cheque / ref (optional)" value={pay.ref} onChange={(e) => setPay((p) => ({ ...p, ref: e.target.value }))} />}
                <input className="field" placeholder="Note (optional)" value={pay.note} onChange={(e) => setPay((p) => ({ ...p, note: e.target.value }))} />
              </div>
              {pay.method === "cash" && <p className="text-xs text-mist">{cfg.cashHint}</p>}
              <button onClick={recordPayment} disabled={busy} className="btn-primary focus-ring">{busy ? "Saving…" : cfg.payButton}</button>
            </Card>}

            <div className="max-h-[45vh] overflow-auto rounded-control border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-paper text-left text-xs uppercase tracking-wide text-mist">
                  <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Entry</th><th className="px-3 py-2 text-right">Amount</th><th className="px-3 py-2 text-right">Balance</th></tr>
                </thead>
                <tbody>
                  {(stmt.entries || []).length === 0 && <tr><td colSpan={4} className="px-3 py-4 text-center text-mist">No entries yet.</td></tr>}
                  {[...(stmt.entries || [])].reverse().map((e) => (
                    <tr key={e.id} className="border-t border-line/70 align-top">
                      <td className="whitespace-nowrap px-3 py-1.5 text-mist">{longDate(e.date)}<br /><span className="text-xs">{timeOf(e.at)}</span></td>
                      <td className="px-3 py-1.5">
                        <span className="font-semibold text-ink">{cfg.kinds[e.kind] || e.kind}</span> <span className="text-mist">{e.ref}</span>
                        <span className="block text-xs text-mist">{[e.method && e.method !== "credit" && e.method, e.note, e.shop, e.by].filter(Boolean).join(" · ")}</span>
                      </td>
                      <td className={`whitespace-nowrap px-3 py-1.5 text-right font-semibold tnum ${num(e.amount) > 0 ? "text-ink" : "text-ok"}`}>{num(e.amount) > 0 ? "+" : ""}{rs(e.amount)}</td>
                      <td className="whitespace-nowrap px-3 py-1.5 text-right font-bold tnum">{rs(e.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {isAdmin && (
              <details className="rounded-control border border-line p-3">
                <summary className="cursor-pointer text-sm font-semibold text-ink">Correct the balance</summary>
                <div className="mt-2 grid gap-2 sm:grid-cols-[140px_1fr_auto]">
                  <input className="field" inputMode="numeric" placeholder="+ or − Rs" value={adj.amount} onChange={(e) => setAdj((a) => ({ ...a, amount: e.target.value }))} />
                  <input className="field" placeholder="Reason" value={adj.note} onChange={(e) => setAdj((a) => ({ ...a, note: e.target.value }))} />
                  <button onClick={correct} disabled={busy} className="btn-quiet focus-ring">Save correction</button>
                </div>
                <p className="mt-1 text-xs text-mist">{cfg.adjustHint}</p>
              </details>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
