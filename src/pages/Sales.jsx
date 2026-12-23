import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import ReceiptPreview from "../components/ReceiptPreview";
import FbrNote, { FbrPill } from "../components/FbrNote";
import { Spinner, Skeleton } from "../components/Loader";
import { billLines, billNet } from "../lib/receipt";
import { rs, qty, timeOf, today } from "../lib/format";

function payLabel(s) {
  if (+s.paid_credit) return <Pill tone="warn">Credit</Pill>;
  if (+s.paid_card) return <Pill tone="signal">Card</Pill>;
  if (+s.paid_jazzcash) return <Pill tone="signal">JazzCash</Pill>;
  return <Pill tone="plain">Cash</Pill>;
}

export default function Sales() {
  const { shop, isAdmin } = useApp();
  const [date, setDate] = useState(today());
  const [open, setOpen] = useState(null);
  const q = useAsync(() => pos.salesOfDay(shop.branch_id, date), [shop.branch_id, date]);
  const rows = q.data || [];
  const net = rows.reduce((t, r) => t + +r.net, 0);
  const bills = rows.filter((r) => r.kind === "sale").length;

  const [fbrBusy, setFbrBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  async function fbrAction(fn) {
    setFbrBusy(true);
    try {
      setOpen(await fn());
    } catch (e) {
      setOpen((cur) => ({ ...cur, fbr_error: e.message }));
    } finally {
      setFbrBusy(false);
      q.reload();
    }
  }

  async function openBill(id) {
    setOpen({ loading: true });
    try {
      const r = await pos.receipt(id);
      setOpen(r);
    } catch (e) {
      setOpen(null);
    }
  }

  return (
    <>
      <PageHead title="Shop sales" subtitle={shop.name}>
        <input type="date" className="field h-10 w-auto" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
      </PageHead>

      <div className="mb-4 flex flex-wrap gap-2">
        <Pill tone="signal">{bills} bills</Pill>
        <Pill tone="plain">{rows.length - bills} returns</Pill>
        <Pill tone="ok">Net {rs(net)}</Pill>
      </div>

      {q.error ? (
        <ErrorNote error={q.error} onRetry={q.reload} />
      ) : q.loading ? (
        <Skeleton className="h-64" />
      ) : rows.length === 0 ? (
        <Card>
          <Empty icon="ledger" title="No sales on this day" hint="Pick another date, or make the first sale." />
        </Card>
      ) : (
        <Card className="!p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                  <th className="px-4 py-3 font-semibold">Bill</th>
                  <th className="px-4 py-3 font-semibold">Time</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 text-right font-semibold">Items</th>
                  <th className="px-4 py-3 text-right font-semibold">Net</th>
                  <th className="px-4 py-3 text-right font-semibold">Pay</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} onClick={() => openBill(r.id)} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-paper/60">
                    <td className="px-4 py-3 font-semibold text-ink">
                      {r.kind === "return" ? <span className="text-danger">↩ {r.invoice_no}</span> : r.invoice_no}
                      {r.was_offline && <span className="ml-2 align-middle"><Pill tone="warn">Offline</Pill></span>}
                      <FbrPill bill={r} />
                    </td>
                    <td className="px-4 py-3 text-mist">{timeOf(r.sold_at)}</td>
                    <td className="px-4 py-3 text-mist">{r.customer_name || "—"}</td>
                    <td className={`px-4 py-3 text-right tnum ${+r.items < 0 ? "text-danger" : "text-ink"}`}>{qty(r.items)}</td>
                    <td className={`px-4 py-3 text-right font-semibold tnum ${+r.net < 0 ? "text-danger" : "text-ink"}`}>{rs(r.net)}</td>
                    <td className="px-4 py-3 text-right">{payLabel(r)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={!!open && !preview}
        onClose={() => setOpen(null)}
        title={open?.invoice_no ? `Bill ${open.invoice_no}` : "Bill"}
        footer={open?.id && <button onClick={() => setPreview(open)} className="btn-quiet focus-ring w-full"><Icon name="print" className="h-4 w-4" /> Print preview</button>}
      >
        {!open || open.loading ? (
          <Spinner />
        ) : (
          <div className="text-base">
            <p className="mb-2 text-sm text-mist">
              {open.cashier_name} · {timeOf(open.sold_at)} {open.customer_name ? `· ${open.customer_name}` : ""}
            </p>
            <ul className="divide-y divide-line">
              {billLines(open).map((l) => (
                <li key={l.id} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{l.name}</span>
                    <span className="text-xs text-mist">{qty(l.qty)} × {rs(l.price)}</span>
                  </span>
                  <span className="shrink-0 font-bold tnum text-ink">{rs(l.net)}</span>
                </li>
              ))}
            </ul>
            <div className="mt-3 flex justify-between border-t border-line pt-3 text-lg font-extrabold text-ink">
              <span>{billNet(open) < 0 ? "Given back" : "Total"}</span>
              <span className="tnum">{rs(Math.abs(billNet(open)))}</span>
            </div>
            {open.kind === "return" && <p className="mt-1 text-sm text-mist">Return of bill {open.ref_invoice}{open.ref_old ? " (old Nimbus bill)" : ""}{open.exchange_no ? `, exchanged on bill ${open.exchange_no}` : ""}</p>}
            {open.exchange && <p className="mt-1 text-sm text-mist">Exchange: the returned items are saved as {open.exchange.invoice_no}, from bill {open.exchange.ref_invoice}.</p>}
            <FbrNote
              bill={open}
              busy={fbrBusy}
              isAdmin={isAdmin}
              onSend={() => fbrAction(() => pos.sendToFbr(open))}
              onResolve={(number) => fbrAction(() => pos.resolveFbr(open.id, number))}
            />
          </div>
        )}
      </Modal>

      <ReceiptPreview bill={preview} onClose={() => setPreview(null)} />
    </>
  );
}
