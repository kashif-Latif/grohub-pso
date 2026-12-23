import { useMemo, useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import LineBuilder from "../components/LineBuilder";
import { Card, PageHead, ErrorNote } from "../components/ui";
import { Spinner } from "../components/Loader";
import { qty } from "../lib/format";

export default function SendStock() {
  const { shop, shops } = useApp();
  const toast = useToast();
  const cat = useAsync(() => pos.catalogFast(shop.branch_id), [shop.branch_id]);
  const [to, setTo] = useState("");
  const [note, setNote] = useState("");
  const [lines, setLines] = useState([]);
  const [busy, setBusy] = useState(false);

  // Only shops that share this shop's product list can receive from it.
  const targets = useMemo(
    () => shops.filter((s) => Number(s.branch_id) !== Number(shop.branch_id) && s.catalog === shop.catalog),
    [shops, shop],
  );

  async function send() {
    if (!to) return toast({ type: "error", text: "Choose the shop to send to" });
    if (lines.length === 0) return toast({ type: "error", text: "Add at least one item" });
    setBusy(true);
    try {
      const r = await pos.sendTransfer({
        from_branch: shop.branch_id,
        to_branch: num(to),
        note: note.trim() || undefined,
        lines: lines.map((l) => ({ product_id: l.id, qty: l.qty })),
      });
      toast({ type: "ok", text: `${r.transfer_no} sent · ${qty(r.total_sent)} pieces` });
      setLines([]);
      setNote("");
      setTo("");
      cat.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  function num(v) {
    return Number(v) || 0;
  }

  return (
    <>
      <PageHead title="Send to shop" subtitle={`From ${shop.name}`} />
      <div className="mx-auto max-w-[680px]">
        <Card className="space-y-3">
          {targets.length === 0 ? (
            <p className="text-sm text-mist">No other shop shares this shop's product list, so there's nowhere to send from here.</p>
          ) : (
            <>
              <div>
                <label className="label">Send to</label>
                <select className="field" value={to} onChange={(e) => setTo(e.target.value)}>
                  <option value="">Choose shop…</option>
                  {targets.map((s) => (
                    <option key={s.branch_id} value={s.branch_id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
              {cat.error ? <ErrorNote error={cat.error} onRetry={cat.reload} /> : cat.loading ? <Spinner /> : <LineBuilder products={cat.data || []} lines={lines} setLines={setLines} variant="send" />}
              <input className="field" placeholder="Note (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
              <button onClick={send} disabled={busy || lines.length === 0 || !to} className="btn-primary focus-ring w-full">
                {busy ? "Sending…" : `Send ${qty(lines.reduce((t, l) => t + l.qty, 0))} pieces`}
              </button>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
