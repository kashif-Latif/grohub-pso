import { useState } from "react";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Modal from "../../components/Modal";
import { Card, PageHead, ErrorNote, Pill, Field, RowButton, Toggle } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

/** Configurations → Store definition: each shop's bill details, return days and discount limit. */
export default function Stores() {
  const { has, isAdmin, reloadShops } = useApp();
  const toast = useToast();
  const list = useAsync(() => pos.storesList(), []);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function save() {
    setBusy(true);
    try {
      await pos.storeSave({ ...form, max_discount_pct: Number(form.max_discount_pct), return_days: Number(form.return_days) });
      toast({ type: "ok", text: `${form.name} saved` });
      setForm(null);
      list.reload();
      reloadShops();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Store definition" subtitle="Each shop's name on the bill, address, tax numbers, return days and discount limit" />
      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Skeleton className="h-40" /> : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">Shop</th>
                  <th className="hidden px-4 py-3 font-semibold md:table-cell">Address</th>
                  <th className="px-4 py-3 text-right font-semibold">Discount limit</th>
                  <th className="hidden px-4 py-3 text-right font-semibold sm:table-cell">Return days</th>
                  <th className="hidden px-4 py-3 text-right font-semibold lg:table-cell">Users</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {(list.data || []).map((s) => (
                  <tr key={s.branch_id} className="border-b border-line/70 last:border-0">
                    <td className="px-4 py-3">
                      <span className="font-semibold text-ink">{s.name}</span>
                      <span className="ml-2">{s.kind === "ho" ? <Pill tone="signal">Head Office</Pill> : !s.enabled ? <Pill tone="plain">Off</Pill> : null}</span>
                      <span className="block text-xs text-mist">{s.catalog}{s.ntn ? ` · NTN ${s.ntn}` : ""}</span>
                    </td>
                    <td className="hidden px-4 py-3 text-mist md:table-cell">{s.receipt_address || "—"}</td>
                    <td className="px-4 py-3 text-right tnum">{Number(s.max_discount_pct)}%</td>
                    <td className="hidden px-4 py-3 text-right tnum sm:table-cell">{s.return_days}</td>
                    <td className="hidden px-4 py-3 text-right tnum lg:table-cell">{s.users}</td>
                    <td className="px-4 py-3 text-right">{has("stores.update") && <RowButton onClick={() => setForm({ ...s, receipt_footer: s.receipt_footer || "" })}>Edit</RowButton>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!form} onClose={() => setForm(null)} title={form ? `Edit — ${form.name}` : ""} wide
        footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save shop"}</button>}>
        {form && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Name on the bill"><input className="field" value={form.receipt_title || ""} onChange={set("receipt_title")} /></Field>
            <Field label="Phone on the bill"><input className="field" value={form.receipt_phone || ""} onChange={set("receipt_phone")} /></Field>
            <Field label="Address" className="sm:col-span-2"><input className="field" value={form.receipt_address || ""} onChange={set("receipt_address")} /></Field>
            <Field label="NTN"><input className="field" value={form.ntn || ""} onChange={set("ntn")} /></Field>
            <Field label="STRN"><input className="field" value={form.strn || ""} onChange={set("strn")} /></Field>
            <Field label="Discount limit (%)" hint="Cashiers can't give more than this on one bill."><input className="field" type="number" min="0" max="100" value={form.max_discount_pct} onChange={set("max_discount_pct")} /></Field>
            <Field label="Return days" hint="Bills older than this can't be returned without the right."><input className="field" type="number" min="0" max="365" value={form.return_days} onChange={set("return_days")} /></Field>
            <Field label="Bill footer" className="sm:col-span-2" hint="Exchange policy and thank-you line. One rule per line.">
              <textarea rows={5} className="field h-auto py-2" value={form.receipt_footer} onChange={set("receipt_footer")} />
            </Field>
            {isAdmin && form.kind !== "ho" && (
              <div className="sm:col-span-2"><Toggle checked={form.enabled} onChange={(v) => setForm((f) => ({ ...f, enabled: v }))} label="Shop is open on the POS" hint="Off: hidden from shop lists and logins." /></div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
