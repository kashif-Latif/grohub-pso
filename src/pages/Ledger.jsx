import { useEffect, useState } from "react";
import DateRangeCalendar, { rangeDates } from "../components/DateRangeCalendar";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Pager, { ExportButtons } from "../components/Pager";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { qty, timeOf, longDate, today } from "../lib/format";
import { useDebounced } from "../lib/useDebounced";
import { exportXlsx, exportPdf } from "../lib/exportFile";

const KIND = {
  opening: { label: "Opening", tone: "plain" },
  grn: { label: "GRN in", tone: "ok" },
  sale: { label: "Sale", tone: "signal" },
  return: { label: "Return", tone: "warn" },
  transfer_out: { label: "Sent out", tone: "warn" },
  transfer_in: { label: "Received", tone: "ok" },
  adjust: { label: "Adjust", tone: "plain" },
  count: { label: "Stock count", tone: "plain" },
  rtv: { label: "To supplier", tone: "warn" },
  edit: { label: "Bill edit", tone: "plain" },
};
const COLS = [
  { k: "date", l: "Date", t: "date" }, { k: "time", l: "Time", t: "text" }, { k: "type", l: "Type", t: "text" },
  { k: "barcode", l: "Barcode", t: "text" }, { k: "name", l: "Article", t: "text" }, { k: "qty", l: "Qty", t: "qty" },
  { k: "ref", l: "Ref", t: "text" }, { k: "note", l: "Note", t: "text" },
];
const asRow = (r) => ({ ...r, date: r.at, time: timeOf(r.at), type: KIND[r.kind]?.label || r.kind });

/** Every stock movement with its article, paged on the server (no 19k product download). */
export default function Ledger() {
  const { shop, has } = useApp();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [kind, setKind] = useState("");
  const [preset, setPreset] = useState("all");
  const [cf, setCf] = useState(today());
  const [ct, setCt] = useState(today());
  const [from, to] = rangeDates(preset, cf, ct);
  const [page, setPage] = useState({ offset: 0, limit: 100 });
  const filters = { q, kind, from, to };
  useEffect(() => setPage((p) => ({ ...p, offset: 0 })), [q, kind, from, to, shop.branch_id]);
  const data = useAsync(() => pos.ledgerPage(shop.branch_id, filters, page.offset, page.limit), [shop.branch_id, q, kind, from, to, page.offset, page.limit]); // eslint-disable-line react-hooks/exhaustive-deps
  const d = data.data;
  const rows = d?.rows || [];
  const [exporting, setExporting] = useState(false);

  async function doExport(type) {
    setExporting(true);
    try {
      const all = [];
      for (let off = 0; ; off += 5000) {
        const r = await pos.ledgerPage(shop.branch_id, filters, off, 5000);
        all.push(...r.rows.map(asRow));
        if (all.length >= r.total || !r.rows.length) break;
      }
      const meta = { title: `Stock ledger — ${shop.name}`, subtitle: `${from || "start"} to ${to || today()} · ${all.length} movements`, columns: COLS, rows: all, file: `Stock ledger ${shop.name} ${today()}` };
      await (type === "pdf" ? exportPdf(meta) : exportXlsx(meta));
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <PageHead title="Stock ledger" subtitle={`${shop.name} · every stock in and out`}>
        <div className="flex gap-2">
          {has("ledger.export") && <ExportButtons busy={exporting} onExcel={() => doExport("xlsx")} onPdf={() => doExport("pdf")} />}
          <button onClick={data.reload} className="btn-quiet focus-ring h-10"><Icon name="refresh" className="h-4 w-4" /> Refresh</button>
        </div>
      </PageHead>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
          <input className="field pl-10" placeholder="Search article, barcode or reference (bill / GRN no.)" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className="field h-10 w-auto" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">All types</option>
          {Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </select>
        <DateRangeCalendar allowAll preset={preset} setPreset={setPreset} cf={cf} setCf={setCf} ct={ct} setCt={setCt} />
      </div>

      {data.error ? (
        <ErrorNote error={data.error} onRetry={data.reload} />
      ) : !d ? (
        <Skeleton className="h-64" />
      ) : (
        <Card className="!p-0">
          <div className="border-b border-line px-4 py-2.5">
            <Pager total={d.total} offset={page.offset} limit={page.limit} busy={data.loading} onChange={(offset, limit) => setPage({ offset, limit })} />
          </div>
          {rows.length === 0 ? (
            <Empty icon="grid" title="No movements" hint="Stock in, sales, transfers and corrections will appear here." />
          ) : (
            <div className="max-h-[65vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                    <th className="hidden px-4 py-2.5 font-semibold sm:table-cell">When</th>
                    <th className="px-4 py-2.5 font-semibold">Type</th>
                    <th className="px-4 py-2.5 font-semibold">Article</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Qty</th>
                    <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Ref</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const k = KIND[r.kind] || { label: r.kind, tone: "plain" };
                    return (
                      <tr key={r.id} className="border-b border-line/70 last:border-0 hover:bg-paper/60">
                        <td className="hidden whitespace-nowrap px-4 py-2 text-mist sm:table-cell">{longDate(r.at)}<span className="ml-1 text-xs">{timeOf(r.at)}</span></td>
                        <td className="px-4 py-2"><Pill tone={k.tone}>{k.label}</Pill></td>
                        <td className="px-4 py-2">
                          <span className="block font-semibold text-ink">{r.name}</span>
                          <span className="text-xs text-mist">{r.barcode}</span>
                          <span className="block text-xs text-mist md:hidden">{[r.ref, longDate(r.at).replace(/^\w+, /, "")].filter(Boolean).join(" · ")}</span>
                        </td>
                        <td className={`px-4 py-2 text-right font-bold tnum ${r.qty < 0 ? "text-danger" : "text-ok"}`}>{r.qty > 0 ? "+" : ""}{qty(r.qty)}</td>
                        <td className="hidden px-4 py-2 text-mist md:table-cell">
                          {r.ref || "—"}
                          {r.note && <span className="block text-xs">{r.note}</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}
      <p className="mt-2 text-xs text-mist">“NIMBUS-SYNC” rows are the stock corrections made when this shop's stock was matched to Nimbus.</p>
    </>
  );
}
