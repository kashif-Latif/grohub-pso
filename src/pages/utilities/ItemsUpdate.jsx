import { useState } from "react";
import { useApp } from "../../lib/appContext";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import { readTable, downloadTemplate } from "../../lib/sheet";
import Icon from "../../components/Icon";
import { Card, PageHead, Pill } from "../../components/ui";

const COLS = ["barcode", "name", "department", "size", "color", "retail_price", "cost_price", "active", "category", "sub_category", "season", "gender", "brand", "group"];
const ATTRS = ["category", "sub_category", "season", "gender", "brand", "group"];

/**
 * Utilities → Update items information: change many items at once from an Excel file.
 * Items are found by barcode; only the columns in the file are changed, empty cells are left alone.
 */
export default function ItemsUpdate() {
  const { shop, has } = useApp();
  const toast = useToast();
  const [file, setFile] = useState(null); // { name, headers, rows }
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setResult(null);
    try {
      const t = await readTable(f);
      if (!t.headers.includes("barcode")) throw new Error("The file needs a 'barcode' column");
      const used = t.headers.filter((h) => COLS.includes(h) && h !== "barcode");
      if (!used.length) throw new Error(`Add at least one column to change: ${COLS.slice(1).join(", ")}`);
      if (used.includes("retail_price") && !has("price.retail")) throw new Error("Your group can't change sale prices. Remove the retail_price column.");
      if (used.includes("cost_price") && !has("price.cost")) throw new Error("Your group can't change cost prices. Remove the cost_price column.");
      setFile({ name: f.name, used, rows: t.rows.filter((r) => r.barcode) });
    } catch (err) {
      toast({ type: "error", text: err.message });
    }
  }

  function payload() {
    return file.rows.map((r) => {
      const x = { barcode: r.barcode };
      const attrs = {};
      for (const c of file.used) {
        const v = r[c];
        if (v === "" || v == null) continue;
        if (ATTRS.includes(c)) attrs[c] = v;
        else if (c === "retail_price" || c === "cost_price") x[c] = Number(String(v).replace(/,/g, ""));
        else if (c === "active") x[c] = /^(1|yes|y|true|on|active)$/i.test(v);
        else x[c] = v;
      }
      if (Object.keys(attrs).length) x.attrs = attrs;
      return x;
    });
  }

  async function run() {
    if (!window.confirm(`Update ${file.rows.length} item(s) in ${shop.catalog}? Prices changed here are kept in the price history.`)) return;
    setBusy(true);
    try {
      const rows = payload();
      let total = { updated: 0, not_found: [], not_found_count: 0, bad_price: [] };
      for (let i = 0; i < rows.length; i += 2000) {
        const r = await pos.itemsBulkUpdate(shop.catalog, rows.slice(i, i + 2000));
        total = { updated: total.updated + r.updated, not_found: [...total.not_found, ...(r.not_found || [])], not_found_count: total.not_found_count + r.not_found_count, bad_price: [...total.bad_price, ...(r.bad_price || [])] };
      }
      setResult(total);
      toast({ type: "ok", text: `${total.updated} item(s) updated` });
    } catch (err) {
      toast({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Update items information" subtitle={`Change many items in ${shop?.catalog} at once from an Excel file. Items are matched by barcode.`}>
        <button onClick={() => downloadTemplate("Update items template", COLS, [["7501056349288", "DOVE SOAP 100G", "Skin Items", "", "", "390", "300", "yes", "", "", "", "", "Dove", ""]])} className="btn-quiet focus-ring h-10">
          <Icon name="download" className="h-4 w-4" /> Template
        </button>
        <label className="btn-primary focus-ring h-10 cursor-pointer px-4"><Icon name="upload" className="h-4 w-4" /> Choose file<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onFile} /></label>
      </PageHead>

      <Card className="mb-4 text-sm text-mist">
        Keep only the columns you want to change. <b className="text-ink">barcode</b> is required. Empty cells are left as they are. New items are added on Products, not here.
      </Card>

      {file && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-bold text-ink">{file.name}</p>
              <p className="text-sm text-mist">{file.rows.length} rows · will change: {file.used.map((c) => <Pill key={c} tone="signal">{c}</Pill>)}</p>
            </div>
            <button onClick={run} disabled={busy || !file.rows.length} className="btn-primary focus-ring">{busy ? "Updating…" : `Update ${file.rows.length} items`}</button>
          </div>
          <div className="max-h-[360px] overflow-auto rounded-control border border-line">
            <table className="w-full whitespace-nowrap text-sm">
              <thead className="sticky top-0 bg-paper"><tr>{["barcode", ...file.used].map((c) => <th key={c} className="px-3 py-2 text-left text-xs uppercase text-mist">{c}</th>)}</tr></thead>
              <tbody>{file.rows.slice(0, 200).map((r, i) => <tr key={i} className="border-t border-line/70">{["barcode", ...file.used].map((c) => <td key={c} className="px-3 py-1.5 text-ink">{r[c]}</td>)}</tr>)}</tbody>
            </table>
          </div>
          {file.rows.length > 200 && <p className="mt-2 text-xs text-mist">Showing the first 200 rows.</p>}
        </Card>
      )}

      {result && (
        <Card className="mt-4">
          <p className="text-md font-bold text-ink">{result.updated} item(s) updated</p>
          {result.not_found_count > 0 && <p className="mt-1 text-sm text-danger">{result.not_found_count} barcode(s) not found: {result.not_found.slice(0, 40).join(", ")}{result.not_found_count > 40 ? " …" : ""}</p>}
          {result.bad_price.length > 0 && <p className="mt-1 text-sm text-danger">Skipped (sale price 0 or below): {result.bad_price.slice(0, 40).join(", ")}</p>}
        </Card>
      )}
    </>
  );
}
