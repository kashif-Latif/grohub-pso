import { useEffect, useRef, useState } from "react";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import Modal from "../components/Modal";
import FbrNote from "../components/FbrNote";
import { Card, PageHead, ErrorNote, Pill, Stat } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { rs, rsShort, dayMonth, timeOf } from "../lib/format";
import { explainFbr, readiness } from "../lib/fbrHelp";

const MODES = [
  { key: "off", label: "Off", hint: "Nothing goes to FBR." },
  { key: "test", label: "Test", hint: "Bills go only to FBR's test system. No tax is recorded." },
  { key: "live", label: "Live", hint: "Every new bill is a real tax invoice." },
];
const when = (ts) => `${dayMonth(new Date(ts).toLocaleDateString("en-CA"))}, ${timeOf(ts)}`;
const ModePill = ({ mode }) => <Pill tone={mode === "live" ? "ok" : mode === "test" ? "warn" : "plain"}>{MODES.find((m) => m.key === mode).label}</Pill>;

function Steps({ steps }) {
  return (
    <ul className="space-y-2">
      {steps.map((s) => (
        <li key={s.key} className="flex items-start gap-2.5">
          <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${s.done ? "bg-ok text-white" : "border border-line bg-white text-mist"}`}>
            {s.done && <Icon name="check" className="h-3.5 w-3.5" />}
          </span>
          <span className="min-w-0 text-sm">
            <span className="font-semibold text-ink">{s.label}</span>
            {s.done === null ? <span className="block text-mist">Checking…</span> : !s.done && <span className="block text-mist">{s.todo}</span>}
          </span>
        </li>
      ))}
    </ul>
  );
}

function ShopRow({ row, tokens, problems, onOpen }) {
  const steps = readiness(row, tokens);
  const done = steps.filter((s) => s.done).length;
  const next = steps.find((s) => s.done === false);
  return (
    <button onClick={onOpen} className="press focus-ring flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left last:border-0 hover:bg-paper/60 sm:px-5">
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-md font-bold text-ink">{row.shop}</span>
          <ModePill mode={row.mode} />
          {problems > 0 && <Pill tone="danger">{problems} to fix</Pill>}
        </span>
        <span className="mt-0.5 block text-sm text-mist">
          {row.mode === "live"
            ? `Today ${row.today_bills} bills, tax ${rs(row.today_tax)}${row.last_sent ? ` · last sent ${when(row.last_sent)}` : " · waiting for the first bill"}`
            : next ? `Next: ${next.label}` : "Ready to go live"}
        </span>
      </span>
      {row.mode !== "live" && (
        <span className="hidden w-32 shrink-0 sm:block">
          <span className="block text-right text-xs font-semibold text-mist">{done} of {steps.length} ready</span>
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-line">
            <span className="block h-full rounded-full bg-ok" style={{ width: `${(done / steps.length) * 100}%` }} />
          </span>
        </span>
      )}
      <Icon name="chevronRight" className="h-5 w-5 shrink-0 text-mist" />
    </button>
  );
}

function ShopSetup({ row, tokens, onClose, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(row);
  const [busy, setBusy] = useState("");
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value.trim() }));
  const setText = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const steps = readiness({ ...f, test_sale: row.test_sale, test_return: row.test_return, products: row.products, no_code: row.no_code }, tokens);
  const missing = steps.filter((s) => !s.done);
  const blocked = f.mode === "live" && row.mode !== "live" && missing.length > 0;

  async function save() {
    if (f.mode === "live" && row.mode !== "live" &&
      !window.confirm(`Go LIVE for ${row.shop}?\n\nEvery new bill will be reported to FBR as a real tax invoice. Stop billing in Nimbus at this shop first.`)) return;
    if (row.mode === "live" && f.mode !== "live" &&
      !window.confirm(`Stop reporting ${row.shop} to FBR?\n\nNew bills will no longer be sent.`)) return;
    setBusy("save");
    try {
      await pos.saveFbr(f);
      toast({ type: "ok", text: `${row.shop} saved. FBR is ${f.mode}.` });
      onSaved();
    } catch (e) {
      toast({ type: "error", text: e.message });
      setBusy("");
    }
  }

  async function test() {
    setBusy("test");
    const r = await pos.sendToFbr({ id: row.last_sale, fbr_mode: "test" });
    if (r.fbr_test?.status === "sent") toast({ type: "ok", text: "FBR accepted the test bill" });
    else toast({ type: "error", text: explainFbr(r.fbr_test?.detail || r.fbr_error) || "This bill could not be tested" });
    onSaved(true);
    setBusy("");
  }

  return (
    <Modal open wide onClose={onClose} title={row.shop}
      footer={
        <>
          {blocked && <p className="mb-2 text-sm font-semibold text-danger">Before going live: {missing.map((s) => s.label).join(", ")}.</p>}
          <button onClick={save} disabled={!!busy || blocked} className="btn-primary focus-ring w-full">{busy === "save" ? "Saving…" : "Save"}</button>
        </>
      }>
      <div className="flex gap-2">
        {MODES.map((m) => (
          <button key={m.key} onClick={() => setF((s) => ({ ...s, mode: m.key }))} aria-pressed={f.mode === m.key}
            className={`h-11 flex-1 rounded-control text-base font-bold focus-ring ${f.mode === m.key ? "bg-signal text-white" : "border border-line bg-white text-ink hover:bg-paper"}`}>
            {m.label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-sm text-mist">{MODES.find((m) => m.key === f.mode).hint}</p>

      <div className="mt-4 grid gap-5 sm:grid-cols-2">
        <div>
          <h4 className="mb-2 text-base font-bold text-ink">Ready for live</h4>
          <Steps steps={steps} />
          {row.mode === "test" && (
            <button onClick={test} disabled={!!busy || !row.last_sale} className="btn-quiet focus-ring mt-3 w-full">
              {busy === "test" ? "Asking FBR…" : row.last_sale ? "Test with the last bill" : "Make one sale to test"}
            </button>
          )}
        </div>
        <div className="grid content-start gap-2">
          <h4 className="text-base font-bold text-ink">FBR details</h4>
          <div className="grid grid-cols-2 gap-2">
            <label><span className="label">FBR POS ID</span><input className="field" inputMode="numeric" value={f.pos_id || ""} onChange={set("pos_id")} /></label>
            <label><span className="label">Test POS ID</span><input className="field" inputMode="numeric" value={f.test_pos_id || ""} onChange={set("test_pos_id")} /></label>
            <label><span className="label">Sales tax %</span><input className="field" inputMode="decimal" value={f.tax_rate} onChange={set("tax_rate")} /></label>
            <label><span className="label">Backup FBR code</span><input className="field" inputMode="numeric" value={f.pct_code || ""} onChange={set("pct_code")} /></label>
          </div>
          <h4 className="mt-2 text-base font-bold text-ink">Printed on the bill</h4>
          <label><span className="label">Shop address</span><input className="field" value={f.receipt_address || ""} onChange={setText("receipt_address")} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label><span className="label">NTN</span><input className="field" value={f.ntn || ""} onChange={set("ntn")} /></label>
            <label><span className="label">STRN</span><input className="field" value={f.strn || ""} onChange={set("strn")} /></label>
          </div>
          <label><span className="label">Phone under the address</span><input className="field" value={f.receipt_phone || ""} onChange={setText("receipt_phone")} /></label>
          <label><span className="label">Message at the bottom</span><textarea className="field h-28 py-2" value={f.receipt_footer || ""} onChange={setText("receipt_footer")} /></label>
        </div>
      </div>
    </Modal>
  );
}

function Attention({ rows, onDone }) {
  const toast = useToast();
  const [progress, setProgress] = useState(null);
  const [open, setOpen] = useState(null);
  const [busy, setBusy] = useState(false);
  const stop = useRef(false);
  useEffect(() => () => { stop.current = true; }, []);
  const ready = rows.filter((r) => r.fbr_mode === "live" && ["failed", "pending"].includes(r.fbr_status));

  // One at a time. Two failures in a row usually mean FBR itself is down or the token is wrong, so stop there.
  async function sendAll() {
    let ok = 0, bad = 0, last = "";
    for (let i = 0; i < ready.length && bad < 2 && !stop.current; i++) {
      setProgress(`Sending ${i + 1} of ${ready.length}…`);
      const r = await pos.sendToFbr(ready[i]);
      if (r.fbr_status === "sent") { ok++; bad = 0; } else { bad++; last = explainFbr(r.fbr_error); }
    }
    if (stop.current) return;
    setProgress(null);
    toast(ok === ready.length ? { type: "ok", text: `${ok} bills sent to FBR` } : { type: "error", text: `${ok} of ${ready.length} sent. ${last}` });
    onDone();
  }

  async function act(fn) {
    setBusy(true);
    try {
      const r = { ...open, ...(await fn()) };
      if (r.fbr_status === "sent") { toast({ type: "ok", text: `Bill ${r.invoice_no} is recorded` }); setOpen(null); } else setOpen(r);
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
      onDone();
    }
  }

  return (
    <Card className="mb-5 !p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 sm:px-5">
        <h2 className="flex items-center gap-2 text-lg font-bold text-ink"><Icon name="alert" className="h-5 w-5 text-danger" /> Bills to fix</h2>
        {ready.length > 0 && <button onClick={sendAll} disabled={!!progress} className="btn-primary focus-ring h-10 px-4 text-sm">{progress || `Send ${ready.length} again`}</button>}
      </div>
      <div className="max-h-80 overflow-y-auto border-t border-line">
        {rows.map((r) => (
          <button key={r.id} onClick={() => setOpen(r)} className="focus-ring flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-0 hover:bg-paper/60 sm:px-5">
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold text-ink">{r.shop} · {r.invoice_no}</span>
              <span className="block truncate text-sm text-mist">{when(r.sold_at)} · {["unknown", "sending"].includes(r.fbr_status) ? "FBR did not answer. Check it in IRIS." : explainFbr(r.fbr_error) || "Not sent yet"}</span>
            </span>
            <span className="tnum shrink-0 text-base font-bold text-ink">{rs(r.net)}</span>
          </button>
        ))}
      </div>
      <Modal open={!!open} onClose={() => setOpen(null)} title={open ? `${open.shop} · ${open.invoice_no}` : ""}>
        {open && <FbrNote bill={open} busy={busy} isAdmin onSend={() => act(() => pos.sendToFbr(open))} onResolve={(n) => act(() => pos.resolveFbr(open.id, n))} />}
      </Modal>
    </Card>
  );
}

export default function Fbr() {
  const q = useAsync(() => pos.fbrOverview(), []);
  const [data, setData] = useState(null); // keeps the page in place while it refreshes
  const [tokens, setTokens] = useState(null);
  const [openId, setOpenId] = useState(null);
  useEffect(() => { if (q.data) setData(q.data); }, [q.data]);
  useEffect(() => { pos.fbrTokens().then(setTokens).catch(() => {}); }, [q.data]);
  useEffect(() => { const t = setInterval(q.reload, 60000); return () => clearInterval(t); }, [q.reload]);

  const shops = data?.shops || [];
  const attention = data?.attention || [];
  const sum = (k) => shops.reduce((t, s) => t + +s[k], 0);
  const live = shops.filter((s) => s.mode === "live").length;
  const open = shops.find((s) => s.branch_id === openId);

  return (
    <>
      <PageHead title="FBR" subtitle="Turn FBR on shop by shop, and see every bill it did not accept.">
        <button onClick={q.reload} disabled={q.loading} className="btn-quiet focus-ring h-10 px-4 text-sm"><Icon name="refresh" className="h-4 w-4" /> Refresh</button>
      </PageHead>
      {q.error && <div className="mb-4"><ErrorNote error={q.error} onRetry={q.reload} /></div>}
      {!data ? (
        !q.error && <Skeleton className="h-64" />
      ) : (
        <>
          <div className="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
            <Stat label="Shops live" value={`${live} of ${shops.length}`} icon="store" tone={live ? "ok" : "plain"} />
            <Stat label="Sent today" value={sum("today_bills")} sub={`Tax ${rs(sum("today_tax"))}`} icon="send" tone="signal" />
            <Stat label="Tax this month" value={rsShort(sum("month_tax"))} sub={`${sum("month_bills")} bills, ${rsShort(sum("month_value"))} before tax`} icon="percent" tone="soft" />
            <Stat label="Bills to fix" value={attention.length} sub={attention.length ? "See below" : "All clear"} icon={attention.length ? "alert" : "check"} tone={attention.length ? "ink" : "ok"} />
          </div>

          {attention.length > 0 && <Attention rows={attention} onDone={q.reload} />}

          <h2 className="mb-3 text-lg font-bold text-ink">Shops</h2>
          <Card className="mb-5 overflow-hidden !p-0">
            {shops.map((s) => (
              <ShopRow key={s.branch_id} row={s} tokens={tokens} problems={attention.filter((a) => a.branch_id === s.branch_id).length} onOpen={() => setOpenId(s.branch_id)} />
            ))}
          </Card>

          <h2 className="mb-3 text-lg font-bold text-ink">Latest replies from FBR</h2>
          <Card className="overflow-hidden !p-0">
            {data.activity.length === 0 && <p className="px-5 py-4 text-sm text-mist">No bill has been sent yet.</p>}
            {data.activity.map((a) => (
              <div key={a.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-0 sm:px-5">
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-ink">{a.shop} · {a.invoice_no}</span>
                  <span className="block text-sm text-mist">{when(a.created_at)}{a.detail ? ` · ${explainFbr(a.detail)}` : ""}</span>
                </span>
                {a.mode === "test" && <Pill tone="warn">Test</Pill>}
                <Pill tone={a.outcome === "sent" ? "ok" : a.outcome === "failed" ? "danger" : "warn"}>{a.outcome === "sent" ? "Accepted" : a.outcome === "failed" ? "Refused" : "No answer"}</Pill>
              </div>
            ))}
          </Card>
        </>
      )}
      {open && (
        <ShopSetup key={`${open.branch_id}-${open.updated_at}`} row={open} tokens={tokens} onClose={() => setOpenId(null)}
          onSaved={(stay) => { q.reload(); if (!stay) setOpenId(null); }} />
      )}
    </>
  );
}
