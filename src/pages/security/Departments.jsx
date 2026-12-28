import { useEffect, useMemo, useState } from "react";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import { Card, PageHead, ErrorNote } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

/**
 * Two Nimbus screens in one:
 *  - mode "link":  Link departments to group — a group sees and sells only the ticked departments (none ticked = all).
 *  - mode "block": Block departments at store — ticked departments can't be sold in that shop by anyone.
 */
export default function Departments({ mode }) {
  const { has, shops, shop } = useApp();
  const toast = useToast();
  const link = mode === "link";
  const depts = useAsync(() => pos.departments(), []);
  const groups = useAsync(() => (link ? pos.groupsList() : Promise.resolve([])), [link]);
  const [target, setTarget] = useState(link ? "" : String(shop?.branch_id || ""));
  const blocks = useAsync(() => (!link && target ? pos.storeBlocks(Number(target)) : Promise.resolve([])), [link, target]);
  const [picked, setPicked] = useState(new Set());
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const canEdit = has("departments.update");
  const g = link ? (groups.data || []).find((x) => String(x.id) === target) : null;

  useEffect(() => {
    if (link) setPicked(new Set(g?.departments || []));
    else setPicked(new Set(blocks.data || []));
  }, [link, g?.id, g?.updated_at, blocks.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const list = useMemo(() => (depts.data || []).filter((d) => !q.trim() || d.toLowerCase().includes(q.trim().toLowerCase())), [depts.data, q]);

  async function save() {
    setBusy(true);
    try {
      if (link) {
        await pos.groupDepartmentsSave(g.id, [...picked]);
        toast({ type: "ok", text: picked.size ? `${g.name} now sees ${picked.size} department(s)` : `${g.name} now sees every department` });
        groups.reload();
      } else {
        await pos.storeBlocksSave(Number(target), [...picked]);
        toast({ type: "ok", text: picked.size ? `${picked.size} department(s) blocked at this shop` : "Nothing is blocked at this shop" });
        blocks.reload();
      }
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }
  const flip = (d) => canEdit && setPicked((s) => { const n = new Set(s); n.has(d) ? n.delete(d) : n.add(d); return n; });

  const err = depts.error || groups.error || blocks.error;
  return (
    <>
      <PageHead
        title={link ? "Link departments to group" : "Block departments at store"}
        subtitle={link ? "Tick the departments a group may see and sell. Leave all unticked to allow every department." : "Ticked departments are hidden from the till in that shop and can't be sold there."}
      >
        {canEdit && (link ? g : target) && (
          <button onClick={save} disabled={busy} className="btn-primary focus-ring h-10 px-4"><Icon name="check" className="h-4 w-4" /> {busy ? "Saving…" : "Save"}</button>
        )}
      </PageHead>

      {err ? <ErrorNote error={err} onRetry={() => { depts.reload(); groups.reload(); blocks.reload(); }} /> : (
        <>
          <Card className="mb-4 grid gap-3 sm:grid-cols-2">
            <div>
              <label className="label">{link ? "Group" : "Shop"}</label>
              <select className="field" value={target} onChange={(e) => setTarget(e.target.value)}>
                <option value="">{link ? "Select a group" : "Select a shop"}</option>
                {link
                  ? (groups.data || []).filter((x) => x.type !== "admin").map((x) => <option key={x.id} value={x.id}>{x.name}</option>)
                  : (shops || []).map((s) => <option key={s.branch_id} value={s.branch_id}>{s.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Find a department</label>
              <input className="field" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type to filter" />
            </div>
          </Card>

          {(link ? g : target) && (depts.loading && !depts.data ? <Skeleton className="h-60" /> : (
            <Card>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-mist">
                  {link ? (picked.size ? `${picked.size} of ${(depts.data || []).length} departments ticked` : "Every department allowed") : `${picked.size} blocked`}
                </p>
                {canEdit && (
                  <div className="flex gap-3 text-sm font-semibold text-signal">
                    <button onClick={() => setPicked(new Set([...picked, ...list]))}>Tick all shown</button>
                    <button onClick={() => setPicked(new Set([...picked].filter((d) => !list.includes(d))))}>Untick all shown</button>
                  </div>
                )}
              </div>
              <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                {list.map((d) => (
                  <label key={d} className={`flex items-center gap-2.5 rounded-control border px-3 py-2 text-sm ${picked.has(d) ? (link ? "border-signal bg-signal-soft" : "border-danger/40 bg-danger/5") : "border-line bg-white"} ${canEdit ? "cursor-pointer" : ""}`}>
                    <input type="checkbox" className="h-4 w-4 accent-[rgb(var(--c-signal))]" checked={picked.has(d)} disabled={!canEdit} onChange={() => flip(d)} />
                    <span className="truncate text-ink">{d}</span>
                  </label>
                ))}
              </div>
            </Card>
          ))}
        </>
      )}
    </>
  );
}
