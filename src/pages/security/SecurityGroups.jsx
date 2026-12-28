import { useState } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import Modal from "../../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill, Field, RowButton } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

/** Security → Security group: create, rename and delete groups (Admin or Non-Admin). Rights are set in Group rights. */
export default function SecurityGroups() {
  const { has, isAdmin } = useApp();
  const toast = useToast();
  const list = useAsync(() => pos.groupsList(), []);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      const g = await pos.groupSave(form);
      toast({ type: "ok", text: form.id ? `Group "${g.name}" saved` : `Group "${g.name}" made. Now set its rights.` });
      setForm(null);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function remove(g) {
    if (!window.confirm(`Delete the group "${g.name}"? This cannot be undone.`)) return;
    try {
      await pos.groupDelete(g.id);
      toast({ type: "ok", text: `Group "${g.name}" deleted` });
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  return (
    <>
      <PageHead title="Security groups" subtitle="Each user belongs to one group. The group decides which screens and buttons they get.">
        {has("groups.save") && (
          <button onClick={() => setForm({ name: "", type: "non_admin", comments: "", copy_from: "" })} className="btn-primary focus-ring h-10 px-4">
            <Icon name="plus" className="h-4 w-4" /> New group
          </button>
        )}
      </PageHead>

      {list.error ? (
        <ErrorNote error={list.error} onRetry={list.reload} />
      ) : list.loading && !list.data ? (
        <Skeleton className="h-40" />
      ) : !(list.data || []).length ? (
        <Card><Empty icon="user" title="No groups yet" /></Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">Group name</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="hidden px-4 py-3 font-semibold md:table-cell">Comments</th>
                  <th className="px-4 py-3 text-right font-semibold">Users</th>
                  <th className="hidden px-4 py-3 text-right font-semibold sm:table-cell">Rights</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {list.data.map((g) => (
                  <tr key={g.id} className="border-b border-line/70 last:border-0">
                    <td className="px-4 py-3 font-semibold text-ink">{g.name}{g.system && <span className="ml-1.5 text-xs font-normal text-mist">built-in</span>}</td>
                    <td className="px-4 py-3">{g.type === "admin" ? <Pill tone="signal">Admin</Pill> : <Pill tone="plain">Non-Admin</Pill>}</td>
                    <td className="hidden px-4 py-3 text-mist md:table-cell">{g.comments || "—"}</td>
                    <td className="px-4 py-3 text-right tnum">{g.users}</td>
                    <td className="hidden px-4 py-3 text-right tnum text-mist sm:table-cell">{g.type === "admin" ? "All" : (g.rights || []).length}</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        {has("rights.view") && g.type !== "admin" && <Link to={`/till/security/rights?group=${g.id}`} className="press rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-signal hover:bg-paper">Rights</Link>}
                        {has("groups.update") && (g.type !== "admin" || isAdmin) && <RowButton onClick={() => setForm({ id: g.id, name: g.name, type: g.type, comments: g.comments || "", system: g.system })}>Edit</RowButton>}
                        {has("groups.delete") && !g.system && <RowButton tone="danger" onClick={() => remove(g)}>Delete</RowButton>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit group" : "New group"}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : form?.id ? "Save group" : "Make group"}</button>}>
        {form && (
          <div className="space-y-3">
            <Field label="Group name">
              <input className="field" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Senior cashier" autoFocus />
            </Field>
            <Field label="Group type" hint={form.system ? "Built-in groups keep their type." : "Admin groups have every right and see every shop."}>
              <div className="grid grid-cols-2 gap-2">
                {[["non_admin", "Non-Admin", "Only the rights you tick"], ["admin", "Admin", "Every right, every shop"]].map(([k, l, d]) => (
                  <button key={k} type="button" disabled={form.system || (k === "admin" && !isAdmin)} onClick={() => setForm((f) => ({ ...f, type: k }))}
                    className={`rounded-control border px-3 py-2 text-left text-sm disabled:opacity-50 ${form.type === k ? "border-signal bg-signal-soft" : "border-line bg-white"}`}>
                    <b className="block text-ink">{l}</b><span className="text-mist">{d}</span>
                  </button>
                ))}
              </div>
            </Field>
            {!form.id && form.type === "non_admin" && (
              <Field label="Start with the rights of" hint="Optional. You can change every right afterwards.">
                <select className="field" value={form.copy_from} onChange={(e) => setForm((f) => ({ ...f, copy_from: e.target.value }))}>
                  <option value="">No rights (start empty)</option>
                  {(list.data || []).filter((g) => g.type !== "admin").map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Comments">
              <input className="field" value={form.comments} onChange={(e) => setForm((f) => ({ ...f, comments: e.target.value }))} />
            </Field>
          </div>
        )}
      </Modal>
    </>
  );
}
