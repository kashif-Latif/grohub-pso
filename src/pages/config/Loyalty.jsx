import { useEffect, useState } from "react";
import { useToast } from "../../components/Toast";
import { useAsync } from "../../lib/useAsync";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import { Card, PageHead, Toggle, Field, ErrorNote } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

/** Configurations → Loyalty club: how customers earn and spend points. */
export default function Loyalty() {
  const toast = useToast();
  const cfg = useAsync(() => pos.configGet("loyalty"), []);
  const [v, setV] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (cfg.data) setV(cfg.data); }, [cfg.data]);
  const set = (k, val) => setV((x) => ({ ...x, [k]: val }));

  async function save() {
    setBusy(true);
    try {
      await pos.configSave("loyalty", v);
      toast({ type: "ok", text: "Loyalty club saved" });
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  if (cfg.error) return <ErrorNote error={cfg.error} onRetry={cfg.reload} />;
  if (!v) return <Skeleton className="h-60" />;
  return (
    <>
      <PageHead title="Loyalty club" subtitle="Reward regular customers with points">
        <button onClick={save} disabled={busy} className="btn-primary focus-ring h-10 px-4"><Icon name="check" className="h-4 w-4" /> {busy ? "Saving…" : "Save"}</button>
      </PageHead>
      <Card className="max-w-2xl space-y-3">
        <Toggle checked={v.enabled} onChange={(x) => set("enabled", x)} label="Loyalty club is on" />
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Points for every Rs 100"><input className="field" type="number" min="0" step="0.5" value={v.points_per_100} onChange={(e) => set("points_per_100", Number(e.target.value))} /></Field>
          <Field label="Value of 1 point (Rs)"><input className="field" type="number" min="0" step="0.5" value={v.point_value} onChange={(e) => set("point_value", Number(e.target.value))} /></Field>
          <Field label="Points needed to spend"><input className="field" type="number" min="0" value={v.min_redeem} onChange={(e) => set("min_redeem", Number(e.target.value))} /></Field>
        </div>
        <p className="rounded-control bg-tint-amber px-3 py-2 text-sm text-ink">
          Example: a Rs {(1000).toLocaleString()} bill earns {(10 * (v.points_per_100 || 0)).toLocaleString()} points, worth Rs {(10 * (v.points_per_100 || 0) * (v.point_value || 0)).toLocaleString()}.
          Points are not yet added on the till; this saves the rules ready for that step.
        </p>
      </Card>
    </>
  );
}
