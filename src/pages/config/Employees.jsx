import { useState } from "react";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import Modal from "../../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill, Field, RowButton, Toggle } from "../../components/ui";
import { Skeleton } from "../../components/Loader";
import { longDate } from "../../lib/format";

/** Configurations → Store employees: who works in each shop and as what. */
export default function Employees() {
  const { has, shops, shop } = useApp();
  const toast = useToast();
  const [branch, setBranch] = useState("");
  const list = useAsync(() => pos.employeesList(branch ? Number(branch) : null), [branch]);
  const types = useAsync(() => pos.mastersList("employee_type"), []);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save() {
    setBusy(true);
    try {
      await pos.employeeSave({ ...form, branch_id: Number(form.branch_id), employee_type_id: form.employee_type_id ? Number(form.employee_type_id) : null });
      toast({ type: "ok", text: `${form.name} saved` });
      setForm(null);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Store employees" subtitle="Staff in each shop. Salespeople who earn commission are also set up in Parties → Salespeople.">
        {has("employees.update") && <button onClick={() => setForm({ name: "", phone: "", branch_id: shop?.branch_id || "", employee_type_id: "", joined_on: "", note: "", active: true })} className="btn-primary focus-ring h-10 px-4"><Icon name="plus" className="h-4 w-4" /> Add employee</button>}
      </PageHead>
      <select className="field mb-3 max-w-xs" value={branch} onChange={(e) => setBranch(e.target.value)}>
        <option value="">All shops</option>{(shops || []).map((s) => <option key={s.branch_id} value={s.branch_id}>{s.name}</option>)}
      </select>
      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Skeleton className="h-40" /> : !(list.data || []).length ? (
        <Card><Empty icon="user" title="No employees yet" /></Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                <th className="px-4 py-3 font-semibold">Name</th><th className="px-4 py-3 font-semibold">Type</th><th className="hidden px-4 py-3 font-semibold sm:table-cell">Shop</th>
                <th className="hidden px-4 py-3 font-semibold md:table-cell">Phone</th><th className="hidden px-4 py-3 font-semibold lg:table-cell">Joined</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3" />
              </tr></thead>
              <tbody>
                {list.data.map((r) => (
                  <tr key={r.id} className="border-b border-line/70 last:border-0">
                    <td className="px-4 py-2.5 font-semibold text-ink">{r.name}</td>
                    <td className="px-4 py-2.5 text-ink">{r.type || "—"}</td>
                    <td className="hidden px-4 py-2.5 text-ink sm:table-cell">{r.shop}</td>
                    <td className="hidden px-4 py-2.5 text-mist md:table-cell">{r.phone || "—"}</td>
                    <td className="hidden px-4 py-2.5 text-mist lg:table-cell">{r.joined_on ? longDate(r.joined_on) : "—"}</td>
                    <td className="px-4 py-2.5">{r.active ? <Pill tone="ok">Working</Pill> : <Pill tone="plain">Left</Pill>}</td>
                    <td className="px-4 py-2.5 text-right">{has("employees.update") && <RowButton onClick={() => setForm({ ...r, employee_type_id: r.employee_type_id || "", joined_on: r.joined_on || "", phone: r.phone || "", note: r.note || "" })}>Edit</RowButton>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit employee" : "Add employee"}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save"}</button>}>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name" className="sm:col-span-2"><input className="field" value={form.name} onChange={set("name")} /></Field>
            <Field label="Shop"><select className="field" value={form.branch_id} onChange={set("branch_id")}>
              <option value="">Choose</option>{(shops || []).map((s) => <option key={s.branch_id} value={s.branch_id}>{s.name}</option>)}
            </select></Field>
            <Field label="Type"><select className="field" value={form.employee_type_id} onChange={set("employee_type_id")}>
              <option value="">Choose</option>{(types.data || []).filter((t) => t.active).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select></Field>
            <Field label="Phone"><input className="field" inputMode="tel" value={form.phone} onChange={set("phone")} /></Field>
            <Field label="Joined on"><input className="field" type="date" value={form.joined_on} onChange={set("joined_on")} /></Field>
            <Field label="Note" className="sm:col-span-2"><input className="field" value={form.note} onChange={set("note")} /></Field>
            <div className="sm:col-span-2"><Toggle checked={form.active} onChange={(v) => setForm((f) => ({ ...f, active: v }))} label="Still working here" /></div>
          </div>
        )}
      </Modal>
    </>
  );
}
