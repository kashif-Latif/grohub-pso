import { useEffect, useState } from "react";
import { useApp } from "../../lib/appContext";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import { Card, PageHead, Tabs, Toggle, Field } from "../../components/ui";

const ATTRS = [["category", "Category"], ["sub_category", "Sub category"], ["season", "Calendar season"], ["gender", "Gender"], ["brand", "Brand"], ["group", "Item group"]];

/** Configurations → System configuration, tabbed like Nimbus (General, Item, Sale, Purchase). */
export default function SystemConfig() {
  const { config, reloadConfig, has } = useApp();
  const toast = useToast();
  const [tab, setTab] = useState("general");
  const [c, setC] = useState(config || {});
  const [busy, setBusy] = useState(false);
  const canEdit = has("config.update");
  useEffect(() => { setC(config || {}); }, [config]);

  const sec = (k) => c[k] || {};
  const set = (k, field, v) => setC((x) => ({ ...x, [k]: { ...(x[k] || {}), [field]: v } }));
  const setAttr = (key, v) => setC((x) => ({ ...x, item: { ...(x.item || {}), attr_names: { ...((x.item || {}).attr_names || {}), [key]: v } } }));

  async function save() {
    setBusy(true);
    try {
      await pos.configSave("system", c);
      toast({ type: "ok", text: "Settings saved. Tills pick them up on their next page load." });
      reloadConfig();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const g = sec("general"), it = sec("item"), s = sec("sale"), p = sec("purchase");
  const input = (k, field, props = {}) => (
    <input className="field" disabled={!canEdit} value={sec(k)[field] ?? ""} onChange={(e) => set(k, field, props.type === "number" ? (e.target.value === "" ? "" : Number(e.target.value)) : e.target.value)} {...props} />
  );

  return (
    <>
      <PageHead title="System configuration" subtitle="Settings for every shop. Shop details (address, receipt footer, discount limit) are in Store definition.">
        {canEdit && <button onClick={save} disabled={busy} className="btn-primary focus-ring h-10 px-4"><Icon name="check" className="h-4 w-4" /> {busy ? "Saving…" : "Update"}</button>}
      </PageHead>
      <Tabs tabs={[["general", "General"], ["item", "Item"], ["sale", "Sale"], ["purchase", "Purchase"]]} value={tab} onChange={setTab} />

      {tab === "general" && (
        <Card className="space-y-4">
          <h2 className="text-md font-bold text-ink">Company info</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Company name">{input("general", "company")}</Field>
            <Field label="Barcode label" hint="Printed at the top of every barcode label.">{input("general", "barcode_label")}</Field>
            <Field label="NTN">{input("general", "ntn", { placeholder: "National Tax Number" })}</Field>
            <Field label="STRN">{input("general", "strn", { placeholder: "Sales Tax Registration Number" })}</Field>
            <Field label="Address" className="sm:col-span-2">{input("general", "address")}</Field>
          </div>
          <h2 className="pt-2 text-md font-bold text-ink">Misc</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Data view limitation (days)" hint="How far back lists open by default.">{input("general", "data_view_limit", { type: "number", min: 1 })}</Field>
          </div>
          <Toggle disabled={!canEdit} checked={g.allow_duplicate_mobile} onChange={(v) => set("general", "allow_duplicate_mobile", v)} label="Allow duplicate mobile numbers" hint="Off: two customers can't share a phone number." />
        </Card>
      )}

      {tab === "item" && (
        <Card className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Decimal places in prices">{input("item", "decimal_value", { type: "number", min: 0, max: 2 })}</Field>
            <Field label="Decimal places in quantity" hint="Use 2 or 3 for items sold by weight.">{input("item", "decimal_qty", { type: "number", min: 0, max: 3 })}</Field>
            <Field label="Item code prefix" hint="Optional letters before new item codes.">{input("item", "code_prefix")}</Field>
            <Field label="Item code length" hint="Digits in a new item code (Nimbus: 7).">{input("item", "code_length", { type: "number", min: 4, max: 13 })}</Field>
          </div>
          <Toggle disabled={!canEdit} checked={it.unique_item_name} onChange={(v) => set("item", "unique_item_name", v)} label="Unique item names" hint="Warn when a new item has the same name as another." />
          <h2 className="pt-2 text-md font-bold text-ink">Item attribute names</h2>
          <p className="-mt-2 text-sm text-mist">What each attribute is called on Item attributes and in reports.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            {ATTRS.map(([k, d]) => (
              <Field key={k} label={d}>
                <input className="field" disabled={!canEdit} value={(it.attr_names || {})[k] ?? d} onChange={(e) => setAttr(k, e.target.value)} />
              </Field>
            ))}
          </div>
        </Card>
      )}

      {tab === "sale" && (
        <Card className="space-y-1">
          <Toggle disabled={!canEdit} checked={s.salesperson_enabled !== false} onChange={(v) => set("sale", "salesperson_enabled", v)} label="Salesperson field on the till" />
          <Toggle disabled={!canEdit} checked={s.salesperson_mandatory} onChange={(v) => set("sale", "salesperson_mandatory", v)} label="Salesperson must be chosen" hint="The bill can't be saved without a salesperson." />
          <Toggle disabled={!canEdit} checked={s.clear_salesperson} onChange={(v) => set("sale", "clear_salesperson", v)} label="Clear the salesperson after each bill" />
          <Toggle disabled={!canEdit} checked={s.save_confirmation} onChange={(v) => set("sale", "save_confirmation", v)} label="Ask before saving a bill" hint="Shows 'Save this bill?' before the payment is posted." />
          <Toggle disabled={!canEdit} checked={s.price_includes_vat !== false} onChange={(v) => set("sale", "price_includes_vat", v)} label="Prices include sales tax" hint="FBR tax is worked out inside the price (as now)." />
          <div className="grid gap-3 pt-3 sm:grid-cols-2">
            <Field label="Receipt number on return">
              <select className="field" disabled={!canEdit} value={s.receipt_required_on_return || "optional"} onChange={(e) => set("sale", "receipt_required_on_return", e.target.value)}>
                <option value="optional">Optional (old bills allowed)</option>
                <option value="mandatory">Mandatory (must find the bill)</option>
              </select>
            </Field>
            <Field label="Cash notes for day closing" hint="Comma separated, largest first.">
              <input className="field" disabled={!canEdit} value={(s.cash_notes || []).join(", ")}
                onChange={(e) => set("sale", "cash_notes", e.target.value.split(",").map((x) => Number(x.trim())).filter((x) => x > 0))} />
            </Field>
          </div>
        </Card>
      )}

      {tab === "purchase" && (
        <Card>
          <Toggle disabled={!canEdit} checked={p.allow_received_qty_difference !== false} onChange={(v) => set("purchase", "allow_received_qty_difference", v)}
            label="Allow a received quantity different from what was sent" hint="On a transfer, the shop may receive less or more than sent (with a note)." />
        </Card>
      )}
    </>
  );
}
