import { useEffect, useState } from "react";
import { useApp } from "../../lib/appContext";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import { unsyncedSales } from "../../lib/offline";
import Icon from "../../components/Icon";
import { Card, PageHead, Pill } from "../../components/ui";
import { rs, longDate, timeOf } from "../../lib/format";

/**
 * Utilities → Sync: Nimbus's "Sync master data / inventory" and "Sync missing sales" in one place.
 *  - Send bills that were saved on this device with no internet.
 *  - Reload items, prices and stock for this shop from the server.
 *  - Reload settings, rights and receipt design.
 */
export default function SyncData() {
  const { shop, reloadShops, reloadTemplates } = useApp();
  const toast = useToast();
  const [held, setHeld] = useState([]);
  const [busy, setBusy] = useState("");
  const [items, setItems] = useState(null);

  const loadHeld = () => unsyncedSales().then(setHeld);
  useEffect(() => { loadHeld(); pos.cachedCatalog(shop.branch_id).then((c) => setItems(c.length)); }, [shop.branch_id]);

  async function act(kind, fn) {
    setBusy(kind);
    try { await fn(); } catch (e) { toast({ type: "error", text: e.message }); } finally { setBusy(""); }
  }
  const sendSales = () => act("sales", async () => {
    const r = await pos.syncSales();
    toast({ type: r.failed ? "error" : "ok", text: r.synced || r.failed ? `${r.synced} sent${r.failed ? `, ${r.failed} need attention` : ""}` : "No bills waiting on this device" });
    loadHeld();
  });
  const reloadItems = () => act("items", async () => {
    const c = await pos.catalogFresh(shop.branch_id);
    setItems(c.length);
    toast({ type: "ok", text: `${c.length.toLocaleString()} items, prices and stock reloaded for ${shop.name}` });
  });
  const reloadSettings = () => act("settings", async () => {
    await Promise.all([reloadShops(), reloadTemplates()]);
    toast({ type: "ok", text: "Settings, rights and receipt design reloaded" });
  });

  const Row = ({ icon, title, hint, k, onClick, label }) => (
    <Card className="flex flex-col gap-3 sm:flex-row sm:items-center">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-signal-soft text-signal"><Icon name={icon} className="h-5 w-5" /></span>
      <div className="min-w-0 flex-1"><p className="font-bold text-ink">{title}</p><p className="text-sm text-mist">{hint}</p></div>
      <button onClick={onClick} disabled={!!busy} className="btn-primary focus-ring shrink-0">{busy === k ? "Working…" : label}</button>
    </Card>
  );

  return (
    <>
      <PageHead title="Sync data" subtitle={`This device and ${shop?.name}`} />
      <div className="space-y-3">
        <Row icon="upload" k="sales" title="Sync missing sales" label="Send now"
          hint={held.length ? `${held.length} bill(s) saved on this device are waiting to reach the server.` : "Every bill made on this device has reached the server."} onClick={sendSales} />
        <Row icon="download" k="items" title="Sync master data / inventory" label="Reload items"
          hint={`Items saved on this device: ${items == null ? "…" : items.toLocaleString()}. Reload after price changes or a new GRN at another till.`} onClick={reloadItems} />
        <Row icon="refresh" k="settings" title="Settings and rights" label="Reload" hint="Picks up new group rights, shop details and the receipt design straight away." onClick={reloadSettings} />
      </div>

      {held.length > 0 && (
        <Card className="mt-4 !p-0">
          <p className="px-4 py-3 font-bold text-ink">Bills waiting on this device</p>
          <table className="w-full text-sm">
            <tbody>
              {held.map((h) => (
                <tr key={h.client_id} className="border-t border-line/70">
                  <td className="px-4 py-2 text-mist">{h.created_at ? `${longDate(h.created_at)}, ${timeOf(h.created_at)}` : "—"}</td>
                  <td className="px-4 py-2 text-right tnum text-ink">{rs(h.local_receipt?.net ?? 0)}</td>
                  <td className="px-4 py-2 text-right">{h.status === "error" ? <Pill tone="danger">{h.last_error || "Needs attention"}</Pill> : <Pill tone="warn">Waiting</Pill>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </>
  );
}
