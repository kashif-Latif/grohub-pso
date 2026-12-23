import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { longDate, timeOf } from "../lib/format";

/**
 * Head Office: logins for each shop. A login signs in with its name and
 * password only and opens straight into its own shop.
 *  - Cashier: sale, shop sales, stock check, stock count, customers, expenses, day closing.
 *  - Manager: all of that plus GRN, purchase orders, returns to supplier, suppliers,
 *    products, stock corrections, stock ledger, count approval and reports.
 * Head Office keeps everything else (bill edits, reopening days, FBR, logins).
 */
const TYPES = { cashier: "Cashier", manager: "Manager" };
export default function ShopLogins() {
  const { shops } = useApp();
  const toast = useToast();
  const list = useAsync(() => pos.shopLogins(), []);
  const [form, setForm] = useState(null); // {branch_id, name, password} or {user, password} for reset
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const tillShops = (shops || []).filter((s) => s.kind !== "ho");

  async function save() {
    setBusy(true);
    try {
      if (form.user) {
        await pos.shopLoginPassword(form.user.user_id, form.password);
        toast({ type: "ok", text: `Password changed for "${form.user.login}"` });
      } else {
        if (!form.branch_id) throw new Error("Choose the shop");
        const r = await pos.shopLoginCreate(Number(form.branch_id), form.name, form.password, form.type);
        toast({ type: "ok", text: `${TYPES[r.type]} login "${r.login}" made for ${r.shop}` });
      }
      setForm(null);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function changeType(u) {
    const to = u.type === "manager" ? "cashier" : "manager";
    if (!window.confirm(`Make "${u.login}" a ${TYPES[to].toLowerCase()}?`)) return;
    try {
      await pos.shopLoginType(u.user_id, to);
      toast({ type: "ok", text: `"${u.login}" is now a ${TYPES[to].toLowerCase()}. It takes effect on its next sign-in or page reload.` });
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }
  async function toggle(u) {
    if (u.active && !window.confirm(`Switch off "${u.login}"? The shop is signed out and can't sign in until you switch it back on.`)) return;
    try {
      await pos.shopLoginActive(u.user_id, !u.active);
      toast({ type: "ok", text: `"${u.login}" ${u.active ? "switched off" : "switched on"}` });
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  return (
    <>
      <PageHead title="Shop logins" subtitle="Cashier and manager logins — each signs in with its own name and password and sees only its own shop">
        <button onClick={() => { setShow(false); setForm({ branch_id: "", name: "", password: "", type: "cashier" }); }} className="btn-primary focus-ring h-10 px-4">
          <Icon name="plus" className="h-4 w-4" /> New shop login
        </button>
      </PageHead>

      {list.error ? (
        <ErrorNote error={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <Skeleton className="h-40" />
      ) : !(list.data || []).length ? (
        <Card><Empty icon="lock" title="No shop logins yet" hint="Make one for each shop." /></Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Shop</th>
                  <th className="px-4 py-3 font-semibold">Login name</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Type</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Status</th>
                  <th className="hidden px-4 py-3 font-semibold md:table-cell">Last signed in</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {list.data.map((u) => (
                  <tr key={u.user_id} className="border-b border-line/70 last:border-0">
                    <td className="hidden px-4 py-3 font-semibold text-ink sm:table-cell">{u.shop || "—"}</td>
                    <td className="px-4 py-3 text-ink">
                      {u.login}
                      <span className="block text-xs text-mist sm:hidden">{u.shop}</span>
                      <span className="mt-1 flex gap-1 sm:hidden">
                        {u.type === "manager" ? <Pill tone="signal">Manager</Pill> : <Pill tone="plain">Cashier</Pill>}
                        {u.active ? <Pill tone="ok">On</Pill> : <Pill tone="plain">Off</Pill>}
                      </span>
                    </td>
                    <td className="hidden px-4 py-3 sm:table-cell">{u.type === "manager" ? <Pill tone="signal">Manager</Pill> : <Pill tone="plain">Cashier</Pill>}</td>
                    <td className="hidden px-4 py-3 sm:table-cell">{u.active ? <Pill tone="ok">On</Pill> : <Pill tone="plain">Off</Pill>}</td>
                    <td className="hidden px-4 py-3 text-mist md:table-cell">{u.last_sign_in ? `${longDate(u.last_sign_in)}, ${timeOf(u.last_sign_in)}` : "Never"}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex flex-col items-end gap-1.5 sm:inline-flex sm:flex-row sm:flex-wrap sm:justify-end">
                        <button onClick={() => changeType(u)} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">{u.type === "manager" ? "Make cashier" : "Make manager"}</button>
                        <button onClick={() => { setShow(false); setForm({ user: u, password: "" }); }} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper">Change password</button>
                        <button onClick={() => toggle(u)} className={`press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold hover:bg-paper ${u.active ? "text-danger" : "text-ok"}`}>{u.active ? "Switch off" : "Switch on"}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.user ? `Change password — ${form.user.login}` : "New shop login"}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : form?.user ? "Save new password" : "Make login"}</button>}>
        {form && (
          <div className="space-y-3">
            {!form.user && (
              <>
                <div>
                  <label className="label">Shop</label>
                  <select className="field" value={form.branch_id} onChange={(e) => setForm((f) => ({ ...f, branch_id: e.target.value }))}>
                    <option value="">Choose the shop</option>
                    {tillShops.map((s) => <option key={s.branch_id} value={s.branch_id}>{s.name}</option>)}
                  </select>
                </div>
                <div>
                  <span className="label">Type</span>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(TYPES).map(([k, l]) => (
                      <button key={k} type="button" onClick={() => setForm((f) => ({ ...f, type: k }))}
                        className={`rounded-control border px-3 py-2 text-left text-sm ${form.type === k ? "border-signal bg-signal-soft text-ink" : "border-line bg-white text-mist"}`}>
                        <b className="block text-ink">{l}</b>
                        {k === "cashier" ? "Sale, shop sales, stock check, count, customers, expenses, closing" : "Cashier + GRN, purchase orders, suppliers, products, stock, reports"}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="label">Login name</label>
                  <input className="field" autoCapitalize="none" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder={form.type === "manager" ? "e.g. fashion dha manager" : "e.g. fashion paragon"} />
                  <p className="mt-1 text-xs text-mist">The shop types this on the Shop sign-in screen. Capital letters don't matter.</p>
                </div>
              </>
            )}
            <div>
              <label className="label">{form.user ? "New password" : "Password"}</label>
              <div className="relative">
                <input className="field pr-16" type={show ? "text" : "password"} autoComplete="new-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
                <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 rounded-lg px-2.5 text-sm font-semibold text-signal hover:bg-signal-soft">{show ? "Hide" : "Show"}</button>
              </div>
              <p className="mt-1 text-xs text-mist">At least 6 characters. Mix letters and numbers so it can't be guessed.</p>
            </div>
          </div>
        )}
      </Modal>
    </>
  );
}
