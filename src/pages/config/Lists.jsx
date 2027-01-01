import { useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import Modal from "../../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill, Field, RowButton, Toggle } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

/** One screen for every simple list Nimbus keeps under Configurations and Items. */
export const LISTS = {
  department: { title: "Departments", one: "department", hint: "Renaming a department renames it on every item.", usedLabel: "Items" },
  city: { title: "Cities", one: "city" },
  city_area: { title: "City areas", one: "city area", parent: "city", parentLabel: "City" },
  expense_category: { title: "Expense categories", one: "expense category" },
  income_category: { title: "Income categories", one: "income category" },
  wallet_card: { title: "Wallet / Card", one: "payment method", extra: [{ k: "type", l: "Type", options: [["card", "Card"], ["wallet", "Mobile wallet"], ["bank", "Bank transfer"]] }, { k: "charges", l: "Charges (%)", type: "number" }] },
  size: { title: "Item sizes", one: "size", hint: "Renaming a size renames it on every item.", usedLabel: "Items" },
  customer_type: { title: "Customer types", one: "customer type" },
  employee_type: { title: "Employee types", one: "employee type", usedLabel: "Employees" },
  category: { title: "Categories", one: "category" },
  sub_category: { title: "Sub categories", one: "sub category", parent: "category", parentLabel: "Category" },
  season: { title: "Calendar seasons", one: "season" },
  gender: { title: "Genders", one: "gender" },
  brand: { title: "Brands", one: "brand" },
  group: { title: "Item groups", one: "item group" },
};

export default function Lists({ kind: fixedKind }) {
  const params = useParams();
  const kind = fixedKind || params.kind;
  const cfg = LISTS[kind];
  const { has } = useApp();
  const toast = useToast();
  const list = useAsync(() => (cfg ? pos.mastersList(kind) : Promise.resolve([])), [kind]);
  const parents = useAsync(() => (cfg?.parent ? pos.mastersList(cfg.parent) : Promise.resolve([])), [kind]);
  const [form, setForm] = useState(null);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const rows = useMemo(() => (list.data || []).filter((r) => !q.trim() || r.name.toLowerCase().includes(q.trim().toLowerCase())), [list.data, q]);

  if (!cfg) return <ErrorNote error="This list does not exist." />;

  async function save() {
    setBusy(true);
    try {
      await pos.masterSave({ ...form, kind });
      toast({ type: "ok", text: `${form.name} saved` });
      setForm(null);
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  async function remove(r) {
    if (!window.confirm(`Remove "${r.name}" from ${cfg.title.toLowerCase()}?`)) return;
    try {
      await pos.masterDelete(r.id);
      toast({ type: "ok", text: `${r.name} removed` });
      list.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  return (
    <>
      <PageHead title={cfg.title} subtitle={cfg.hint}>
        {has("masters.save") && (
          <button onClick={() => setForm({ name: "", code: "", parent_id: "", extra: {}, active: true })} className="btn-primary focus-ring h-10 px-4">
            <Icon name="plus" className="h-4 w-4" /> Add {cfg.one}
          </button>
        )}
      </PageHead>
      <div className="relative mb-3">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
        <input className="field pl-9" value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${cfg.title.toLowerCase()}`} />
      </div>

      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Skeleton className="h-40" /> : !rows.length ? (
        <Card><Empty icon="tag" title={`No ${cfg.title.toLowerCase()} yet`} /></Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">Name</th>
                  {cfg.parent && <th className="px-4 py-3 font-semibold">{cfg.parentLabel}</th>}
                  {(cfg.extra || []).map((x) => <th key={x.k} className="hidden px-4 py-3 font-semibold sm:table-cell">{x.l}</th>)}
                  <th className="hidden px-4 py-3 font-semibold sm:table-cell">Code</th>
                  {cfg.usedLabel && <th className="px-4 py-3 text-right font-semibold">{cfg.usedLabel}</th>}
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-b border-line/70 last:border-0">
                    <td className="px-4 py-2.5 font-semibold text-ink">{r.name}</td>
                    {cfg.parent && <td className="px-4 py-2.5 text-mist">{r.parent || "—"}</td>}
                    {(cfg.extra || []).map((x) => <td key={x.k} className="hidden px-4 py-2.5 text-mist sm:table-cell">{x.options ? (x.options.find((o) => o[0] === r.extra?.[x.k])?.[1] || "—") : (r.extra?.[x.k] ?? "—")}</td>)}
                    <td className="hidden px-4 py-2.5 text-mist sm:table-cell">{r.code || "—"}</td>
                    {cfg.usedLabel && <td className="px-4 py-2.5 text-right tnum">{r.used}</td>}
                    <td className="px-4 py-2.5">{r.active ? <Pill tone="ok">On</Pill> : <Pill tone="plain">Off</Pill>}</td>
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1.5">
                        {has("masters.update") && <RowButton onClick={() => setForm({ ...r, parent_id: r.parent_id || "", extra: r.extra || {} })}>Edit</RowButton>}
                        {has("masters.delete") && <RowButton tone="danger" onClick={() => remove(r)}>Remove</RowButton>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? `Edit ${cfg.one}` : `Add ${cfg.one}`}
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save"}</button>}>
        {form && (
          <div className="space-y-3">
            <Field label="Name"><input className="field" autoFocus value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></Field>
            {cfg.parent && (
              <Field label={cfg.parentLabel}>
                <select className="field" value={form.parent_id} onChange={(e) => setForm((f) => ({ ...f, parent_id: e.target.value }))}>
                  <option value="">Choose</option>
                  {(parents.data || []).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
            )}
            {(cfg.extra || []).map((x) => (
              <Field key={x.k} label={x.l}>
                {x.options ? (
                  <select className="field" value={form.extra?.[x.k] || ""} onChange={(e) => setForm((f) => ({ ...f, extra: { ...f.extra, [x.k]: e.target.value } }))}>
                    <option value="">Choose</option>
                    {x.options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                ) : (
                  <input className="field" type={x.type || "text"} value={form.extra?.[x.k] ?? ""} onChange={(e) => setForm((f) => ({ ...f, extra: { ...f.extra, [x.k]: x.type === "number" ? Number(e.target.value) : e.target.value } }))} />
                )}
              </Field>
            ))}
            <Field label="Code" hint="Optional short code."><input className="field" value={form.code || ""} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} /></Field>
            <Toggle checked={form.active} onChange={(v) => setForm((f) => ({ ...f, active: v }))} label="In use" hint="Off: kept for old records but not offered for new ones." />
          </div>
        )}
      </Modal>
    </>
  );
}
