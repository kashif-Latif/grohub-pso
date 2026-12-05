import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import { useState } from "react";
import * as pos from "../lib/pos";
import { Card, PageHead, Empty, ErrorNote, Pill } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { qty, timeOf } from "../lib/format";

function statusPill(s) {
  if (s === "sent") return <Pill tone="warn">On the way</Pill>;
  if (s === "received") return <Pill tone="ok">Received</Pill>;
  return <Pill tone="plain">{s}</Pill>;
}

export default function Transfers() {
  const { shop } = useApp();
  const toast = useToast();
  const tr = useAsync(() => pos.transfersFor(shop.branch_id), [shop.branch_id]);
  const list = tr.data || [];
  const [busy, setBusy] = useState(null);

  async function receive(t) {
    setBusy(t.id);
    try {
      await pos.receiveTransfer(t.id);
      toast({ type: "ok", text: `${t.transfer_no} received` });
      tr.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <PageHead title="Transfers" subtitle={`${shop.name} · in and out`} />
      {tr.error ? (
        <ErrorNote error={tr.error} onRetry={tr.reload} />
      ) : tr.loading ? (
        <Skeleton className="h-64" />
      ) : list.length === 0 ? (
        <Card>
          <Empty icon="truck" title="No transfers yet" hint="Stock sent to or from this shop will show here." />
        </Card>
      ) : (
        <div className="space-y-2">
          {list.map((t) => {
            const incoming = Number(t.to_branch) === Number(shop.branch_id);
            return (
              <Card key={t.id} className="!p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-ink">{t.transfer_no}</span>
                      {statusPill(t.status)}
                      <Pill tone="plain">{incoming ? "Incoming" : "Outgoing"}</Pill>
                    </div>
                    <p className="mt-0.5 text-sm text-mist">
                      {t.from_name} → {t.to_name} · {qty(t.total_sent)} pieces · {timeOf(t.sent_at)}
                    </p>
                  </div>
                  {incoming && t.status === "sent" && (
                    <button onClick={() => receive(t)} disabled={busy === t.id} className="btn-primary focus-ring h-9 px-4 text-sm">
                      {busy === t.id ? "…" : "Receive"}
                    </button>
                  )}
                </div>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {(t.lines || []).slice(0, 8).map((l) => (
                    <span key={l.id} className="rounded-lg bg-paper px-2 py-1 text-xs text-ink">
                      {l.name} ×{qty(l.qty_sent)}
                    </span>
                  ))}
                  {(t.lines || []).length > 8 && <span className="px-2 py-1 text-xs text-mist">+{t.lines.length - 8} more</span>}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </>
  );
}
