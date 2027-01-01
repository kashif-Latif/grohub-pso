import { useEffect, useMemo, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import Pager, { ExportButtons } from "../components/Pager";
import { Card, PageHead, Empty, ErrorNote, Pill, Stat } from "../components/ui";
import ReceiptPreview from "../components/ReceiptPreview";
import FbrNote, { FbrPill } from "../components/FbrNote";
import { Spinner, Skeleton } from "../components/Loader";
import { billLines, billNet } from "../lib/receipt";
import { rs, qty, num, timeOf, today, longDate } from "../lib/format";
import { useDebounced } from "../lib/useDebounced";
import { searchProducts } from "../lib/search";
import { exportXlsx, exportPdf } from "../lib/exportFile";
import DateRangeCalendar, { rangeDates, clock } from "../components/DateRangeCalendar";
import { salesPng } from "../lib/reportPng";
import CustomerAccount from "../components/CustomerAccount";

function payLabel(s) {
  const n = [+s.paid_cash && "Cash", +s.paid_card && "Card", +s.paid_jazzcash && "JazzCash", +s.paid_credit && "Credit"].filter(Boolean);
  if (n.length > 1) return <Pill tone="signal">Split</Pill>;
  if (+s.paid_credit) return <Pill tone="warn">Credit</Pill>;
  if (+s.paid_card) return <Pill tone="signal">Card</Pill>;
  if (+s.paid_jazzcash) return <Pill tone="signal">JazzCash</Pill>;
  return <Pill tone="plain">Cash</Pill>;
}
const monthStart = () => today().slice(0, 8) + "01";
const COLS = [
  { k: "sale_date", l: "Date", t: "date" }, { k: "time", l: "Time", t: "text" }, { k: "invoice_no", l: "Bill", t: "text" },
  { k: "type", l: "Type", t: "text" }, { k: "customer_name", l: "Customer", t: "text" }, { k: "salesperson_name", l: "Salesperson", t: "text" },
  { k: "items", l: "Qty", t: "qty" }, { k: "gross", l: "Gross", t: "money" }, { k: "discount", l: "Discount", t: "money" },
  { k: "net", l: "Net", t: "money" }, { k: "paid_cash", l: "Cash", t: "money" }, { k: "paid_card", l: "Card", t: "money" },
  { k: "paid_jazzcash", l: "JazzCash", t: "money" }, { k: "paid_credit", l: "Credit", t: "money" }, { k: "cashier_name", l: "Cashier", t: "text" },
];
const asRow = (r) => ({ ...r, time: timeOf(r.sold_at), type: r.kind === "return" ? "Return" : "Sale", gross: r.kind === "return" ? r.net : r.gross });

export default function Sales() {
  const { shop, isAdmin, has } = useApp();
  const toast = useToast();
  // Date range like the Hub calendar, with optional times (e.g. 10:00 AM to 6:00 PM).
  const [preset, setPreset] = useState("today");
  const [cf, setCf] = useState(monthStart());
  const [ct, setCt] = useState(today());
  const [tf, setTf] = useState("");
  const [tt, setTt] = useState("");
  const [from, to] = rangeDates(preset, cf, ct);
  const tab = preset === "today" && !tf && !tt ? "today" : "history";
  const [query, setQuery] = useState("");
  const q = useDebounced(query);
  const [kind, setKind] = useState("");
  const [pay, setPay] = useState("");
  const [page, setPage] = useState({ offset: 0, limit: 100 });
  const range = { from, to };
  const filters = { ...range, fromTime: tf, toTime: tt, q, kind, pay };
  useEffect(() => setPage((p) => ({ ...p, offset: 0 })), [tab, from, to, tf, tt, q, kind, pay, shop.branch_id]);
  const data = useAsync(
    () => pos.salesPage(shop.branch_id, filters, page.offset, tab === "today" ? 5000 : page.limit),
    [shop.branch_id, tab, from, to, tf, tt, q, kind, pay, page.offset, page.limit], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const d = data.data;
  const rows = d?.rows || [];
  const t = d?.totals || {};

  const [open, setOpen] = useState(null);
  const [fbrBusy, setFbrBusy] = useState(false);
  const [preview, setPreview] = useState(null);
  const [editing, setEditing] = useState(null);
  const [exporting, setExporting] = useState(false);
  const [custOpen, setCustOpen] = useState(false);

  async function fbrAction(fn) {
    setFbrBusy(true);
    try {
      setOpen(await fn());
    } catch (e) {
      setOpen((cur) => ({ ...cur, fbr_error: e.message }));
    } finally {
      setFbrBusy(false);
      data.reload();
    }
  }
  async function openBill(id) {
    setOpen({ loading: true });
    try {
      const r = await pos.receipt(id);
      if (r.edited_at) r.edits = await pos.saleEdits(id).catch(() => []);
      setOpen(r);
    } catch (e) {
      setOpen(null);
      toast({ type: "error", text: e.message });
    }
  }
  const periodLabel = (range.from === range.to ? longDate(range.from) : `${longDate(range.from)} to ${longDate(range.to)}`)
    + (tf || tt ? `, ${tf ? clock(tf) : "start"} to ${tt ? clock(tt) : "end"}` : "");
  async function doExport(type) {
    setExporting(true);
    try {
      const all = [];
      for (let off = 0; ; off += 5000) {
        const r = await pos.salesPage(shop.branch_id, filters, off, 5000);
        all.push(...r.rows.map(asRow));
        if (all.length >= r.total || !r.rows.length) break;
      }
      const file = `Sales ${shop.name} ${range.from} to ${range.to}${tf || tt ? ` ${(tf || "0000").replace(":", "")}-${(tt || "2359").replace(":", "")}` : ""}`;
      if (type === "png") return await salesPng({ shop: shop.name, period: periodLabel, totals: t, rows: all, file });
      const meta = { title: `Sales — ${shop.name}`, subtitle: `${periodLabel} · ${all.length} bills · net ${rs(t.net)}`, columns: COLS, rows: all, file };
      await (type === "pdf" ? exportPdf(meta) : exportXlsx(meta));
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setExporting(false);
    }
  }

  return (
    <>
      <CustomerAccount open={custOpen} onClose={() => setCustOpen(false)} shop={shop} has={has} toast={toast} />
      <PageHead title="Shop sales" subtitle={shop.name}>
        {has("customers.view") && (
          <button type="button" onClick={() => setCustOpen(true)} className="btn-quiet focus-ring h-10 px-3 text-sm font-semibold" title="Customer accounts (udhaar): money received, goods on credit, cash given">
            <Icon name="user" className="h-4 w-4" /> Customers
          </button>
        )}
        {has("sales.export") && (
          <div className="flex gap-1.5">
            <ExportButtons busy={exporting} onExcel={() => doExport("xlsx")} onPdf={() => doExport("pdf")} />
            <button type="button" onClick={() => doExport("png")} disabled={exporting} className="btn-quiet focus-ring h-10 px-3 text-sm font-semibold" title="Save as a picture (PNG) to send on WhatsApp">
              <Icon name="image" className="h-4 w-4" /> Picture
            </button>
          </div>
        )}
      </PageHead>

      <div className="mb-3 flex flex-wrap items-center gap-2">
        <DateRangeCalendar preset={preset} setPreset={setPreset} cf={cf} setCf={setCf} ct={ct} setCt={setCt} tf={tf} setTf={setTf} tt={tt} setTt={setTt} />
        <div className="relative min-w-[200px] flex-1">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mist"><Icon name="search" className="h-4 w-4" /></span>
          <input className="field pl-10" placeholder="Bill no., customer, phone, salesperson or item" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <select className="field h-10 w-auto" value={kind} onChange={(e) => setKind(e.target.value)}>
          <option value="">Sales + returns</option><option value="sale">Sales only</option><option value="return">Returns only</option>
        </select>
        <select className="field h-10 w-auto" value={pay} onChange={(e) => setPay(e.target.value)}>
          <option value="">All payments</option><option value="cash">Cash</option><option value="card">Card</option>
          <option value="jazzcash">JazzCash</option><option value="credit">Credit</option>
        </select>
      </div>

      {d && (
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4 2xl:grid-cols-7">
          <Stat label="Net sales" value={rs(t.net)} sub={`gross ${rs(t.gross)}`} icon="coins" tone="signal" />
          <Stat label="Bills" value={qty(t.bills)} sub={`${qty(t.returns)} returns · ${qty(t.items)} pcs`} icon="cart" tone="ink" />
          <Stat label="Cash" value={rs(t.cash)} icon="wallet" tone="plain" />
          <Stat label="Card" value={rs(t.card)} icon="tag" tone="plain" />
          <Stat label="JazzCash" value={rs(t.jazzcash)} icon="wifi" tone="plain" />
          <Stat label="Credit" value={rs(t.credit)} icon="user" tone="plain" />
          <Stat label="Discount" value={rs(t.discount)} icon="percent" tone="plain" />
        </div>
      )}

      {data.error ? (
        <ErrorNote error={data.error} onRetry={data.reload} />
      ) : !d ? (
        <Skeleton className="h-64" />
      ) : (
        <Card className="!p-0">
          {tab === "history" && (
            <div className="border-b border-line px-4 py-2.5">
              <Pager total={d.total} offset={page.offset} limit={page.limit} busy={data.loading} onChange={(offset, limit) => setPage({ offset, limit })} />
            </div>
          )}
          {rows.length === 0 ? (
            <Empty icon="ledger" title="No bills" hint={tab === "today" ? "No sales yet today." : "Nothing in these dates or filters."} />
          ) : (
            <div className="max-h-[62vh] overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-mist">
                    <th className="px-4 py-2.5 font-semibold">Bill</th>
                    <th className="px-4 py-2.5 font-semibold">{tab === "today" ? "Time" : "Date"}</th>
                    <th className="hidden px-4 py-2.5 font-semibold md:table-cell">Customer</th>
                    <th className="hidden px-4 py-2.5 font-semibold lg:table-cell">Salesperson</th>
                    <th className="hidden px-4 py-2.5 text-right font-semibold sm:table-cell">Qty</th>
                    <th className="hidden px-4 py-2.5 text-right font-semibold md:table-cell">Discount</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Net</th>
                    <th className="px-4 py-2.5 text-right font-semibold">Pay</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id} onClick={() => openBill(r.id)} className="cursor-pointer border-b border-line/70 last:border-0 hover:bg-paper/60">
                      <td className="px-4 py-2.5 font-semibold text-ink">
                        {r.kind === "return" ? <span className="text-danger">↩ {r.invoice_no}</span> : r.invoice_no}
                        {r.was_offline && <span className="ml-2 align-middle"><Pill tone="warn">Offline</Pill></span>}
                        {r.edited_at && <span className="ml-2 align-middle"><Pill tone="plain">Edited</Pill></span>}
                        <FbrPill bill={r} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 text-mist">{tab === "today" ? timeOf(r.sold_at) : <>{longDate(r.sale_date)} <span className="text-xs">{timeOf(r.sold_at)}</span></>}{r.customer_name && <span className="block text-xs md:hidden">{r.customer_name}</span>}</td>
                      <td className="hidden px-4 py-2.5 text-mist md:table-cell">{r.customer_name || "—"}</td>
                      <td className="hidden px-4 py-2.5 text-mist lg:table-cell">{r.salesperson_name || "—"}</td>
                      <td className={`hidden px-4 py-2.5 text-right tnum sm:table-cell ${+r.items < 0 ? "text-danger" : "text-ink"}`}>{qty(r.items)}</td>
                      <td className="hidden px-4 py-2.5 text-right tnum text-mist md:table-cell">{+r.discount ? rs(r.discount) : "—"}</td>
                      <td className={`px-4 py-2.5 text-right font-semibold tnum ${+r.net < 0 ? "text-danger" : "text-ink"}`}>{rs(r.net)}</td>
                      <td className="px-4 py-2.5 text-right">{payLabel(r)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      <Modal
        open={!!open && !preview && !editing}
        onClose={() => setOpen(null)}
        title={open?.invoice_no ? `Bill ${open.invoice_no}` : "Bill"}
        footer={open?.id && (
          <div className="flex gap-2">
            {has("sales.print") && <button onClick={() => setPreview(open)} className="btn-quiet focus-ring flex-1"><Icon name="print" className="h-4 w-4" /> Reprint<span className="hidden sm:inline"> / preview</span></button>}
            {has("sales.update") && open.kind === "sale" && <button onClick={() => setEditing(open)} className="btn-primary focus-ring flex-1"><Icon name="edit" className="h-4 w-4" /> Edit bill</button>}
          </div>
        )}
      >
        {!open || open.loading ? (
          <Spinner />
        ) : (
          <div className="text-base">
            <p className="mb-2 text-sm text-mist">
              {longDate(open.sale_date)} · {timeOf(open.sold_at)} · cashier {open.cashier_name}
              {open.salesperson_name ? ` · salesperson ${open.salesperson_name}` : ""}{open.customer_name ? ` · ${open.customer_name}` : ""}
            </p>
            <ul className="divide-y divide-line">
              {billLines(open).map((l) => (
                <li key={l.id} className="flex justify-between gap-3 py-2">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-ink">{l.name}</span>
                    <span className="text-xs text-mist">{l.barcode} · {qty(l.qty)} × {rs(l.price)}{+l.discount ? ` − ${rs(l.discount)}` : ""}</span>
                  </span>
                  <span className="shrink-0 font-bold tnum text-ink">{rs(l.net)}</span>
                </li>
              ))}
            </ul>
            {+open.discount > 0 && <div className="mt-2 flex justify-between text-sm text-mist"><span>Bill discount{open.discount_reason ? ` (${open.discount_reason})` : ""}</span><span className="tnum">− {rs(open.discount)}</span></div>}
            <div className="mt-3 flex justify-between border-t border-line pt-3 text-lg font-extrabold text-ink">
              <span>{billNet(open) < 0 ? "Given back" : "Total"}</span>
              <span className="tnum">{rs(Math.abs(billNet(open)))}</span>
            </div>
            <p className="mt-1 text-sm text-mist">
              {[+open.paid_cash && `Cash ${rs(open.paid_cash)}`, +open.paid_card && `Card ${rs(open.paid_card)}`, +open.paid_jazzcash && `JazzCash ${rs(open.paid_jazzcash)}`, +open.paid_credit && `Credit ${rs(open.paid_credit)}`].filter(Boolean).join(" · ")}
            </p>
            {open.kind === "return" && <p className="mt-1 text-sm text-mist">Return of bill {open.ref_invoice}{open.ref_old ? " (old Nimbus bill)" : ""}{open.exchange_no ? `, exchanged on bill ${open.exchange_no}` : ""}</p>}
            {open.exchange && <p className="mt-1 text-sm text-mist">Exchange: the returned items are saved as {open.exchange.invoice_no}, from bill {open.exchange.ref_invoice}.</p>}
            {(open.edits || []).length > 0 && (
              <div className="mt-3 rounded-control bg-paper p-3 text-sm">
                <p className="font-semibold text-ink">Edit history</p>
                {open.edits.map((e, i) => (
                  <p key={i} className="text-mist">{longDate(e.at)} {timeOf(e.at)} · {e.by}: {e.reason} ({rs(e.before_net)} → {rs(e.after_net)})</p>
                ))}
              </div>
            )}
            <FbrNote bill={open} busy={fbrBusy} isAdmin={has("fbr.update")}
              onSend={() => fbrAction(() => pos.sendToFbr(open))}
              onResolve={(number) => fbrAction(() => pos.resolveFbr(open.id, number))} />
          </div>
        )}
      </Modal>

      {editing && (
        <EditBill bill={editing} shop={shop} onClose={() => setEditing(null)}
          onSaved={(r) => { setEditing(null); setOpen(r); data.reload(); toast({ type: "ok", text: `Bill ${r.invoice_no} updated` }); }} />
      )}

      <ReceiptPreview bill={preview} onClose={() => setPreview(null)} />
    </>
  );
}

/** Head Office bill edit: customer, salesperson, items, discount and payment, with a required reason. */
function EditBill({ bill, shop, onClose, onSaved }) {
  const toast = useToast();
  const locked = ["sent", "sending", "unknown"].includes(bill.fbr_status) || !!bill.exchange_id;
  const [customer, setCustomer] = useState(bill.customer_name || "");
  const [phone, setPhone] = useState(bill.customer_phone || "");
  const [spId, setSpId] = useState(bill.salesperson_id ? String(bill.salesperson_id) : "");
  const people = useAsync(() => pos.salespeople(shop.branch_id, true), [shop.branch_id]);
  const [lines, setLines] = useState(() => (bill.lines || []).map((l) => ({ id: l.product_id, b: l.barcode, n: l.name, qty: String(l.qty), price: String(l.price), disc: String(+l.discount || "") })));
  const [discount, setDiscount] = useState(String(+bill.discount || ""));
  const [discReason, setDiscReason] = useState(bill.discount_reason || "");
  const [payCash, setPayCash] = useState(String(+bill.paid_cash || ""));
  const [payCard, setPayCard] = useState(String(+bill.paid_card || ""));
  const [payJazz, setPayJazz] = useState(String(+bill.paid_jazzcash || ""));
  const [payCredit, setPayCredit] = useState(String(+bill.paid_credit || ""));
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [find, setFind] = useState("");
  const cat = useAsync(() => (locked ? Promise.resolve([]) : pos.catalogFast(shop.branch_id)), [shop.branch_id, locked]);
  const hits = useMemo(() => (find.trim() ? searchProducts(cat.data || [], find, { limit: 8 }) : []), [find, cat.data]);

  const gross = lines.reduce((t, l) => t + num(l.qty) * num(l.price), 0);
  const lineOff = lines.reduce((t, l) => t + Math.min(num(l.disc), num(l.qty) * num(l.price)), 0);
  const total = gross - lineOff - num(discount);
  const paid = num(payCash) + num(payCard) + num(payJazz) + num(payCredit);

  const setLine = (i, k, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  function addItem(p) {
    setLines((ls) => (ls.some((l) => l.id === p.id) ? ls.map((l) => (l.id === p.id ? { ...l, qty: String(num(l.qty) + 1) } : l)) : [...ls, { id: p.id, b: p.b, n: p.n, qty: "1", price: String(p.p), disc: "" }]));
    setFind("");
  }

  async function save() {
    if (!reason.trim()) return toast({ type: "error", text: "Write the reason for the edit" });
    const p = { sale_id: bill.id, reason: reason.trim(), customer_name: customer.trim(), customer_phone: phone.trim(), salesperson_id: spId || null };
    if (!locked) {
      if (!lines.length) return toast({ type: "error", text: "A bill needs at least one item" });
      if (Math.abs(paid - total) > 0.5) return toast({ type: "error", text: `Payments add up to ${rs(paid)} but the bill is ${rs(total)}` });
      Object.assign(p, {
        lines: lines.map((l) => ({ product_id: l.id, qty: num(l.qty), price: num(l.price), discount: num(l.disc) })),
        discount: num(discount), discount_reason: discReason.trim() || undefined,
        pay: { cash: num(payCash), card: num(payCard), jazzcash: num(payJazz), credit: num(payCredit) },
      });
    }
    setBusy(true);
    try {
      onSaved(await pos.editSale(p));
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open onClose={onClose} title={`Edit bill ${bill.invoice_no}`} wide
      footer={<button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save changes"}</button>}>
      <div className="space-y-3">
        {locked && (
          <p className="rounded-control bg-tint-amber/60 p-3 text-sm text-[#8a5a12]">
            {bill.exchange_id ? "This bill is part of an exchange" : "This bill is already reported to FBR"}, so only the customer and salesperson can change. For items or amounts, make a return and a new bill.
          </p>
        )}
        <div className="grid gap-2 sm:grid-cols-3">
          <div><label className="label">Customer</label><input className="field" value={customer} onChange={(e) => setCustomer(e.target.value)} /></div>
          <div><label className="label">Phone</label><input className="field" inputMode="numeric" value={phone} onChange={(e) => setPhone(e.target.value)} /></div>
          <div>
            <label className="label">Salesperson</label>
            <select className="field" value={spId} onChange={(e) => setSpId(e.target.value)}>
              <option value="">— Not selected —</option>
              {(people.data || []).map((x) => <option key={x.id} value={x.id}>{x.name}{x.active ? "" : " (off)"}</option>)}
            </select>
          </div>
        </div>

        {!locked && (
          <>
            <div className="relative">
              <input className="field" placeholder="Add an item — scan or type a name" value={find} onChange={(e) => setFind(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter" && hits[0]) { e.preventDefault(); addItem(hits[0]); } }} />
              {hits.length > 0 && (
                <ul className="absolute z-20 mt-1 w-full overflow-hidden rounded-control border border-line bg-white shadow-card">
                  {hits.map((p) => (
                    <li key={p.id}><button type="button" onClick={() => addItem(p)} className="flex w-full justify-between gap-2 px-3 py-2 text-left text-sm hover:bg-paper">
                      <span className="truncate"><b>{p.n}</b> <span className="text-mist">{p.b}</span></span><span className="font-bold text-signal">{rs(p.p)}</span>
                    </button></li>
                  ))}
                </ul>
              )}
            </div>
            <div className="max-h-[38vh] overflow-auto rounded-control border border-line">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-paper text-left text-xs uppercase tracking-wide text-mist">
                  <tr><th className="px-3 py-2">Item</th><th className="px-2 py-2 text-right">Qty</th><th className="px-2 py-2 text-right">Price</th><th className="px-2 py-2 text-right">Disc Rs</th><th className="px-2 py-2 text-right">Net</th><th /></tr>
                </thead>
                <tbody>
                  {lines.map((l, i) => (
                    <tr key={l.id} className="border-t border-line/70">
                      <td className="px-3 py-1.5"><span className="block font-semibold text-ink">{l.n}</span><span className="text-xs text-mist">{l.b}</span></td>
                      <td className="px-2 py-1.5 text-right"><input className="h-8 w-14 rounded-lg border border-line text-center tnum" inputMode="numeric" value={l.qty} onChange={(e) => setLine(i, "qty", e.target.value)} /></td>
                      <td className="px-2 py-1.5 text-right"><input className="h-8 w-20 rounded-lg border border-line text-right tnum" inputMode="numeric" value={l.price} onChange={(e) => setLine(i, "price", e.target.value)} /></td>
                      <td className="px-2 py-1.5 text-right"><input className="h-8 w-16 rounded-lg border border-line text-right tnum" inputMode="numeric" value={l.disc} onChange={(e) => setLine(i, "disc", e.target.value)} /></td>
                      <td className="px-2 py-1.5 text-right font-semibold tnum">{rs(num(l.qty) * num(l.price) - num(l.disc))}</td>
                      <td className="px-2 py-1.5 text-right"><button onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="text-mist hover:text-danger" aria-label="Remove"><Icon name="trash" className="h-4 w-4" /></button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <div><label className="label">Bill discount (Rs)</label><input className="field" inputMode="numeric" value={discount} onChange={(e) => setDiscount(e.target.value)} /></div>
              <div><label className="label">Discount reason</label><input className="field" value={discReason} onChange={(e) => setDiscReason(e.target.value)} /></div>
            </div>
            <div className="rounded-control border border-line p-3">
              <div className="mb-2 flex items-center justify-between">
                <span className="font-bold text-ink">Bill total {rs(total)}</span>
                <button type="button" onClick={() => { setPayCash(String(Math.max(0, total - num(payCard) - num(payJazz) - num(payCredit)))); }} className="text-xs font-semibold text-signal hover:underline">Put the rest on cash</button>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[["Cash", payCash, setPayCash], ["Card", payCard, setPayCard], ["JazzCash", payJazz, setPayJazz], ["Credit", payCredit, setPayCredit]].map(([l, v, set]) => (
                  <div key={l}><label className="label">{l}</label><input className="field" inputMode="numeric" value={v} onChange={(e) => set(e.target.value)} placeholder="0" /></div>
                ))}
              </div>
              {Math.abs(paid - total) > 0.5 && <p className="mt-1 text-sm font-semibold text-danger">Payments {rs(paid)} — must equal {rs(total)}</p>}
              {num(payCredit) > 0 && <p className="mt-1 text-xs text-mist">Credit goes on the customer's account (found by phone, or opened new).</p>}
            </div>
          </>
        )}
        <div><label className="label">Reason for the edit (required)</label><input className="field" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. wrong item scanned" /></div>
        <p className="text-xs text-mist">Stock is corrected automatically, and the edit is recorded with your name. The day must be open (reopen it in Day closing if it was closed).</p>
      </div>
    </Modal>
  );
}
