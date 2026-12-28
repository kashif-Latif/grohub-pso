import { useState } from "react";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import Modal from "../../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill, Field, RowButton, Toggle } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

/** Configurations → Sales register: the tills (counters) in each shop. */
export default function Registers() {
  const { has, shops, shop } = useApp();
  const toast = useToast();
  const list = useAsync(() => pos.registersList(null), []);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);

  async function save() {
    setBusy(true);
    try {
      await pos.registerSave({ ...form, branch_id: Number(form.branch_id) });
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
      <PageHead title="Sales registers" subtitle="The counters (tills) in each shop">
        {has("registers.update") && <button onClick={() => setForm({ name: "", code: "", branch_id: shop?.branch_id || "", active: true })} className="btn-primary focus-ring h-10 px-4"><Icon name="plus" className="h-4 w-4" /> Add register</button>}
      </PageHead>
      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Skeleton className="h-40" /> : !(list.data || []).length ? (
        <Card><Empty icon="cart" title="No registers yet" hint="Add one for each counter, e.g. Counter 1." /></Card>
      ) : (
        <Card className="!p-0">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
              <th className="px-4 py-3 font-semibold">Register</th><th className="px-4 py-3 font-semibold">Shop</th><th className="hidden px-4 py-3 font-semibold sm:table-cell">Code</th><th className="px-4 py-3 font-semibold">Status</th><th className="px-4 py-3" />
            </tr></thead>
            <tbody>
              {list.data.map((r) => (
                <tr key={r.id} className="border-b border-line/70 last:border-0">
                  <td className="px-4 py-2.5 font-semibold text-ink">{r.name}</td>
                  <td className="px-4 py-2.5 text-ink">{r.shop}</td>
                  <td className="hidden px-4 py-2.5 text-mist sm:table-cell">{r.code || "—"}</td>
                  <td className="px-4 py-2.5">{r.active ? <Pill tone="ok">On</Pill> : <Pill tone="plain">Off</Pill>}</td>
                  <td className="px-4 py-2.5 text-right">{has("registers.update") && <RowButton onClick={() => setForm({ ...r })}>Edit</RowButton>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit register" : "Add register"}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save"}</button>}>
        {form && (
          <div className="space-y-3">
            <Field label="Shop"><select className="field" value={form.branch_id} onChange={(e) => setForm((f) => ({ ...f, branch_id: e.target.value }))}>
              <option value="">Choose the shop</option>{(shops || []).map((s) => <option key={s.branch_id} value={s.branch_id}>{s.name}</option>)}
            </select></Field>
            <Field label="Register name"><input className="field" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} placeholder="e.g. Counter 1" /></Field>
            <Field label="Code"><input className="field" value={form.code || ""} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} /></Field>
            <Toggle checked={form.active} onChange={(v) => setForm((f) => ({ ...f, active: v }))} label="In use" />
          </div>
        )}
      </Modal>
    </>
  );
}
