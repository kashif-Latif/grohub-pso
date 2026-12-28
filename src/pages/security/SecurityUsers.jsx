import { useMemo, useState } from "react";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import Modal from "../../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill, Field, RowButton } from "../../components/ui";
import { Skeleton } from "../../components/Loader";
import { longDate, timeOf } from "../../lib/format";

/**
 * Security → Security users: every POS login, its group and its shop. A shop login signs in
 * with its name and password and sees only its own shop and the rights of its group.
 */
export default function SecurityUsers() {
  const { shops, has, isAdmin, session } = useApp();
  const toast = useToast();
  const list = useAsync(() => pos.securityUsers(), []);
  const groups = useAsync(() => pos.groupsList(), []);
  const [form, setForm] = useState(null);
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [history, setHistory] = useState(null); // { user, rows }
  const tillShops = (shops || []).filter((s) => s.kind !== "ho");
  const groupList = (groups.data || []).filter((g) => g.type !== "admin" || isAdmin);
  const pickedGroup = (groups.data || []).find((g) => String(g.id) === String(form?.group_id));

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list.data || []).filter((u) => !s || [u.login, u.name, u.group, u.shop].some((v) => String(v || "").toLowerCase().includes(s)));
  }, [list.data, q]);

  async function save() {
    setBusy(true);
    try {
      if (form.mode === "password") {
        await pos.securityUserPassword(form.user_id, form.password);
        toast({ type: "ok", text: `Password changed for "${form.login}"` });
      } else {
        const r = await pos.securityUserSave({
          user_id: form.user_id || null, login: form.login, name: form.name, password: form.password,
          group_id: form.group_id ? Number(form.group_id) : null, branch_id: form.branch_id ? Number(form.branch_id) : null,
        });
        toast({ type: "ok", text: form.user_id ? `Saved. "${form.login}" is in ${r.group}${r.shop ? ` at ${r.shop}` : ""}.` : `Login "${form.login}" made in ${r.group}${r.shop ? ` for ${r.shop}` : ""}.` });
      }
      setForm(null);
      list.reload();
      groups.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function signOutDevice(u) {
    if (!window.confirm(`Sign "${u.login}" out of ${u.device || "its device"}? They can sign in again with the password.`)) return;
    try {
      await pos.sessionRevoke(u.user_id);
      toast({ type: "ok", text: `"${u.login}" is signed out of ${u.device || "its device"} within 20 seconds` });
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }
  async function showHistory(u) {
    setHistory({ user: u, rows: null });
    try { setHistory({ user: u, rows: await pos.loginHistory(u.user_id) }); } catch (e) { toast({ type: "error", text: e.message }); setHistory(null); }
  }
  async function toggle(u) {
    if (u.active && !window.confirm(`Switch off "${u.login}"? They are signed out and can't sign in until switched back on.`)) return;
    try {
      await pos.securityUserActive(u.user_id, !u.active);
      toast({ type: "ok", text: `"${u.login}" ${u.active ? "switched off" : "switched on"}` });
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  const blank = { mode: "new", login: "", name: "", password: "", group_id: groupList.find((g) => g.name === "Sales Store")?.id || "", branch_id: "" };

  return (
    <>
      <PageHead title="Security users" subtitle="Every login, its group, its shop and the one device it is signed in on. Signing in on a new device signs the old one out.">
        {has("users.save") && (
          <button onClick={() => { setShow(false); setForm(blank); }} className="btn-primary focus-ring h-10 px-4">
            <Icon name="plus" className="h-4 w-4" /> New user
          </button>
        )}
      </PageHead>

      <div className="relative mb-3">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
        <input className="field pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search by login, group or shop" />
      </div>

      {list.error ? (
        <ErrorNote error={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <Skeleton className="h-40" />
      ) : !rows.length ? (
        <Card><Empty icon="lock" title="No users" hint="Make a login for each cashier and manager." /></Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">User name</th>
                  <th className="px-4 py-3 font-semibold">Group</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Shop</th>
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Status</th>
                  <th className="hidden px-4 py-3 font-semibold lg:table-cell">Signed in on</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((u) => {
                  const me = u.user_id === session?.user?.id;
                  return (
                    <tr key={u.user_id} className="border-b border-line/70 last:border-0">
                      <td className="px-4 py-3">
                        <span className="font-semibold text-ink">{u.login}</span>{me && <span className="ml-1 text-xs text-mist">(you)</span>}
                        {u.name && u.name !== u.login && <span className="block text-xs text-mist">{u.name}</span>}
                        <span className="block text-xs text-mist sm:hidden">{u.shop}</span>
                      </td>
                      <td className="px-4 py-3">{u.group ? <Pill tone={u.group_type === "admin" ? "signal" : "plain"}>{u.group}</Pill> : <span className="text-mist">No group</span>}</td>
                      <td className="hidden px-4 py-3 text-ink sm:table-cell">{u.shop || (u.group_type === "admin" ? "All shops" : "—")}</td>
                      <td className="hidden px-4 py-3 sm:table-cell">{u.active ? <Pill tone="ok">Active</Pill> : <Pill tone="plain">Off</Pill>}</td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        {u.device ? (
                          <>
                            <span className="block font-semibold text-ink">{u.device}</span>
                            <span className="block text-xs text-mist">{u.device_ip ? `IP ${u.device_ip} · ` : ""}since {longDate(u.device_since)}, {timeOf(u.device_since)}</span>
                          </>
                        ) : <span className="text-mist">{u.last_sign_in ? `Not signed in · last ${longDate(u.last_sign_in)}` : "Never signed in"}</span>}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          {has("users.update") && !me && (u.group_type !== "admin" || isAdmin) && (
                            <RowButton onClick={() => { setShow(false); setForm({ mode: "edit", user_id: u.user_id, login: u.login, name: u.name || "", group_id: u.group_id || "", branch_id: u.branch_id || "" }); }}>Edit</RowButton>
                          )}
                          {has("users.update") && u.kind === "shop" && (u.group_type !== "admin" || isAdmin) && (
                            <RowButton onClick={() => { setShow(false); setForm({ mode: "password", user_id: u.user_id, login: u.login, password: "" }); }}>Password</RowButton>
                          )}
                          <RowButton onClick={() => showHistory(u)}>History</RowButton>
                          {has("users.update") && u.device && !me && (u.group_type !== "admin" || isAdmin) && (
                            <RowButton tone="danger" onClick={() => signOutDevice(u)}>Sign out device</RowButton>
                          )}
                          {has("users.delete") && u.kind === "shop" && !me && (u.group_type !== "admin" || isAdmin) && (
                            <RowButton tone={u.active ? "danger" : "ok"} onClick={() => toggle(u)}>{u.active ? "Switch off" : "Switch on"}</RowButton>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!history} onClose={() => setHistory(null)} title={history ? `Sign-ins — ${history.user.login}` : ""} wide>
        {history && (history.rows == null ? <Skeleton className="h-24" /> : !history.rows.length ? <p className="text-sm text-mist">No sign-ins recorded yet. Sign-ins are recorded from today.</p> : (
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs uppercase text-mist"><th className="py-1.5">When</th><th>What</th><th>Device</th><th>IP address</th></tr></thead>
            <tbody>{history.rows.map((h) => (
              <tr key={h.id} className="border-t border-line/70">
                <td className="py-1.5 text-mist">{longDate(h.at)}, {timeOf(h.at)}</td>
                <td className={h.kind === "sign_in" ? "text-ok" : "text-danger"}>{h.kind === "sign_in" ? "Signed in" : h.kind === "replaced" ? "Signed out (used on another device)" : `Signed out by ${h.by_name || "Head Office"}`}</td>
                <td className="text-ink">{h.device_name || "—"}</td>
                <td className="tnum text-ink">{h.ip || "—"}</td>
              </tr>
            ))}</tbody>
          </table>
        ))}
      </Modal>

      <Modal open={!!form} onClose={() => setForm(null)}
        title={form?.mode === "password" ? `Change password — ${form.login}` : form?.mode === "edit" ? `Edit — ${form.login}` : "New user"}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : form?.mode === "new" ? "Make login" : "Save"}</button>}>
        {form && (
          <div className="space-y-3">
            {form.mode !== "password" && (
              <>
                <Field label="Group" hint={pickedGroup ? (pickedGroup.type === "admin" ? "Admin: every right in every shop." : `${(pickedGroup.rights || []).length} rights. Change them in Group rights.`) : ""}>
                  <select className="field" value={form.group_id} onChange={(e) => setForm((f) => ({ ...f, group_id: e.target.value }))}>
                    <option value="">Select a group</option>
                    {groupList.map((g) => <option key={g.id} value={g.id}>{g.name}{g.type === "admin" ? " (Admin)" : ""}</option>)}
                  </select>
                </Field>
                <Field label="Shop" hint={pickedGroup?.type === "admin" ? "Optional for admins." : "The login sees only this shop."}>
                  <select className="field" value={form.branch_id} onChange={(e) => setForm((f) => ({ ...f, branch_id: e.target.value }))}>
                    <option value="">{pickedGroup?.type === "admin" ? "All shops" : "Choose the shop"}</option>
                    {(isAdmin ? shops : tillShops).map((s) => <option key={s.branch_id} value={s.branch_id}>{s.name}</option>)}
                  </select>
                </Field>
                {form.mode === "new" && (
                  <Field label="Login name" hint="They type this on the Shop sign-in screen. Capital letters don't matter.">
                    <input className="field" autoCapitalize="none" value={form.login} onChange={(e) => setForm((f) => ({ ...f, login: e.target.value }))} placeholder="e.g. fashion dha cashier 2" />
                  </Field>
                )}
                <Field label="Display name" hint="Shown on bills as the cashier. Optional.">
                  <input className="field" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Ali (cashier)" />
                </Field>
              </>
            )}
            {(form.mode === "new" || form.mode === "password") && (
              <Field label={form.mode === "password" ? "New password" : "Password"} hint="At least 6 characters. Mix letters and numbers.">
                <div className="relative">
                  <input className="field pr-16" type={show ? "text" : "password"} autoComplete="new-password" value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} />
                  <button type="button" onClick={() => setShow((v) => !v)} className="absolute right-1.5 top-1/2 h-8 -translate-y-1/2 rounded-lg px-2.5 text-sm font-semibold text-signal hover:bg-signal-soft">{show ? "Hide" : "Show"}</button>
                </div>
              </Field>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
