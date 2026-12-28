import { useState } from "react";
import { useApp } from "../../lib/appContext";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import { readTable, downloadTemplate } from "../../lib/sheet";
import Icon from "../../components/Icon";
import { Card, PageHead } from "../../components/ui";

/** Utilities → Customer loader: add or update customers from an Excel file (matched by phone number). */
export default function CustomerLoader() {
  const { shop } = useApp();
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);

  async function onFile(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setResult(null);
    try {
      const t = await readTable(f);
      if (!t.headers.includes("name")) throw new Error("The file needs a 'name' column");
      setFile({ name: f.name, rows: t.rows.filter((r) => r.name) });
    } catch (err) {
      toast({ type: "error", text: err.message });
    }
  }
  async function run() {
    setBusy(true);
    try {
      const rows = file.rows.map((r) => ({ name: r.name, phone: r.phone || r.mobile || "", address: r.address || "", credit_limit: r.credit_limit || "" }));
      let t = { added: 0, updated: 0, skipped: 0 };
      for (let i = 0; i < rows.length; i += 2000) {
        const r = await pos.customersImport(shop.catalog, rows.slice(i, i + 2000));
        t = { added: t.added + r.added, updated: t.updated + r.updated, skipped: t.skipped + r.skipped };
      }
      setResult(t);
      toast({ type: "ok", text: `${t.added} added, ${t.updated} updated` });
    } catch (err) {
      toast({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHead title="Customer loader" subtitle={`Load customers into ${shop?.catalog} from Excel. A phone number already on file updates that customer.`}>
        <button onClick={() => downloadTemplate("Customer loader template", ["name", "phone", "address", "credit_limit"], [["Abid Ali", "03001234567", "DHA Phase 1", "5000"]])} className="btn-quiet focus-ring h-10"><Icon name="download" className="h-4 w-4" /> Template</button>
        <label className="btn-primary focus-ring h-10 cursor-pointer px-4"><Icon name="upload" className="h-4 w-4" /> Choose file<input type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onFile} /></label>
      </PageHead>
      <Card className="mb-4 text-sm text-mist">Columns: <b className="text-ink">name</b> (required), phone, address, credit_limit. Opening balances are entered on each customer by Head Office.</Card>
      {file && (
        <Card>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <p className="font-bold text-ink">{file.name} · {file.rows.length} customers</p>
            <button onClick={run} disabled={busy || !file.rows.length} className="btn-primary focus-ring">{busy ? "Loading…" : `Load ${file.rows.length} customers`}</button>
          </div>
          <div className="max-h-[360px] overflow-auto rounded-control border border-line">
            <table className="w-full text-sm">
              <thead className="sticky top-0 bg-paper"><tr>{["name", "phone", "address", "credit_limit"].map((c) => <th key={c} className="px-3 py-2 text-left text-xs uppercase text-mist">{c}</th>)}</tr></thead>
              <tbody>{file.rows.slice(0, 200).map((r, i) => <tr key={i} className="border-t border-line/70">{["name", "phone", "address", "credit_limit"].map((c) => <td key={c} className="px-3 py-1.5 text-ink">{r[c] || (c === "phone" ? r.mobile : "")}</td>)}</tr>)}</tbody>
            </table>
          </div>
        </Card>
      )}
      {result && <Card className="mt-4"><p className="text-md font-bold text-ink">{result.added} added · {result.updated} updated{result.skipped ? ` · ${result.skipped} skipped (no name)` : ""}</p></Card>}
    </>
  );
}
