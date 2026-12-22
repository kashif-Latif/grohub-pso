import { useState } from "react";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import { Card, PageHead, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";

const MODES = [
  { key: "off", label: "Off" },
  { key: "test", label: "Test" },
  { key: "live", label: "Live" },
];

function ShopFbr({ row, onSaved }) {
  const toast = useToast();
  const [f, setF] = useState(row);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value.trim() }));

  async function save() {
    if (f.mode === "live" && row.mode !== "live" &&
      !window.confirm(`Go LIVE for ${row.shop}?\n\nEvery new bill will be reported to FBR as a real tax invoice. Stop billing in Nimbus at this shop first.`)) return;
    if (row.mode === "live" && f.mode !== "live" &&
      !window.confirm(`Stop reporting ${row.shop} to FBR?\n\nNew bills will no longer be sent.`)) return;
    setBusy(true);
    try {
      await pos.saveFbr(f);
      toast({ type: "ok", text: `${row.shop}: FBR is ${f.mode}` });
      onSaved();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-md font-bold text-ink">{row.shop}</h3>
        <span className="flex flex-wrap gap-1.5">
          {row.waiting > 0 && <Pill tone="danger">{row.waiting} not sent</Pill>}
          {row.unknown > 0 && <Pill tone="warn">{row.unknown} to check</Pill>}
          <Pill tone={row.mode === "live" ? "ok" : row.mode === "test" ? "warn" : "plain"}>{row.mode === "live" ? "Live" : row.mode === "test" ? "Test" : "Off"}</Pill>
        </span>
      </div>
      <div className="flex gap-2">
        {MODES.map((m) => (
          <button key={m.key} onClick={() => setF((s) => ({ ...s, mode: m.key }))} aria-pressed={f.mode === m.key}
            className={`h-11 flex-1 rounded-control text-base font-bold focus-ring ${f.mode === m.key ? "bg-signal text-white" : "border border-line bg-white text-ink hover:bg-paper"}`}>
            {m.label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label><span className="label">FBR POS ID</span><input className="field" inputMode="numeric" value={f.pos_id || ""} onChange={set("pos_id")} /></label>
        <label><span className="label">Test POS ID</span><input className="field" inputMode="numeric" value={f.test_pos_id || ""} onChange={set("test_pos_id")} /></label>
        <label><span className="label">Sales tax %</span><input className="field" inputMode="decimal" value={f.tax_rate} onChange={set("tax_rate")} /></label>
        <label><span className="label">Backup PCT code</span><input className="field" inputMode="numeric" value={f.pct_code || ""} onChange={set("pct_code")} /></label>
      </div>
      <button onClick={save} disabled={busy} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Save"}</button>
    </Card>
  );
}

export default function Fbr() {
  const q = useAsync(() => pos.fbrSettings(), []);
  return (
    <>
      <PageHead title="FBR" subtitle="Turn FBR on shop by shop. Prices already include the sales tax. Each product sends its own FBR code; the backup is used only if a product has none." />
      {q.error ? (
        <ErrorNote error={q.error} onRetry={q.reload} />
      ) : q.loading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {q.data.map((r) => <ShopFbr key={`${r.branch_id}-${r.updated_at}`} row={r} onSaved={q.reload} />)}
        </div>
      )}
    </>
  );
}
