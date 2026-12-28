import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useApp } from "../../lib/appContext";
import { useAsync } from "../../lib/useAsync";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import Icon from "../../components/Icon";
import { Card, PageHead, ErrorNote, Pill } from "../../components/ui";
import { Skeleton } from "../../components/Loader";

const ACTION_TONE = { View: "plain", Save: "ok", Update: "signal", Delete: "danger", Print: "plain", Export: "plain", Special: "warn", Figures: "plain" };

/**
 * Security → Group rights, like Nimbus: pick a group, then tick what it may do —
 * module on the left, each screen's View / Save / Update / Delete / Print / Export
 * and special rights on the right. Saved with Update (F7).
 */
export default function GroupRights() {
  const { has, group: myGroup, isAdmin } = useApp();
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const groups = useAsync(() => pos.groupsList(), []);
  const catalog = useAsync(() => pos.rightsCatalog(), []);
  const [groupId, setGroupId] = useState(params.get("group") || "");
  const [module, setModule] = useState("");
  const [picked, setPicked] = useState(new Set());
  const [openScreens, setOpenScreens] = useState(new Set());
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);

  const g = (groups.data || []).find((x) => String(x.id) === String(groupId));
  const isAdminGroup = g?.type === "admin";
  const own = myGroup && g && myGroup.id === g.id && !isAdmin;
  const canEdit = has("rights.update") && g && !isAdminGroup && !own;

  const modules = useMemo(() => {
    const m = new Map();
    for (const r of catalog.data || []) {
      if (!m.has(r.module)) m.set(r.module, new Map());
      const screens = m.get(r.module);
      if (!screens.has(r.screen)) screens.set(r.screen, []);
      screens.get(r.screen).push(r);
    }
    return m;
  }, [catalog.data]);

  useEffect(() => { if (!module && modules.size) setModule([...modules.keys()][0]); }, [modules, module]);
  useEffect(() => {
    setPicked(new Set(g?.rights || []));
    setDirty(false);
  }, [g?.id, g?.updated_at]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setOpenScreens(new Set(modules.get(module)?.keys() || [])); }, [module, modules]);

  // F7 saves, like Nimbus.
  useEffect(() => {
    const k = (e) => { if (e.key === "F7") { e.preventDefault(); if (canEdit && dirty) save(); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  function pickGroup(id) {
    if (dirty && !window.confirm("You have changes that are not saved. Leave them?")) return;
    setGroupId(id);
    setParams(id ? { group: id } : {}, { replace: true });
  }
  function toggle(key, on) {
    if (!canEdit) return;
    setPicked((s) => { const n = new Set(s); on ? n.add(key) : n.delete(key); return n; });
    setDirty(true);
  }
  function setMany(keys, on) {
    if (!canEdit) return;
    setPicked((s) => { const n = new Set(s); keys.forEach((k) => (on ? n.add(k) : n.delete(k))); return n; });
    setDirty(true);
  }
  async function save() {
    setBusy(true);
    try {
      await pos.groupRightsSave(g.id, [...picked]);
      toast({ type: "ok", text: `Rights saved for ${g.name}. Users in this group get them on their next page load.` });
      setDirty(false);
      groups.reload();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  const screens = modules.get(module) || new Map();
  const moduleKeys = [...screens.values()].flat().map((r) => r.key);
  const countIn = (mod) => [...(modules.get(mod)?.values() || [])].flat().filter((r) => isAdminGroup || picked.has(r.key)).length;
  const totalIn = (mod) => [...(modules.get(mod)?.values() || [])].flat().length;

  if (groups.error || catalog.error) return <ErrorNote error={groups.error || catalog.error} onRetry={() => { groups.reload(); catalog.reload(); }} />;

  return (
    <>
      <PageHead title="Group rights" subtitle="Tick what each group may do. Changes reach users on their next page load.">
        {g && canEdit && (
          <button onClick={save} disabled={busy || !dirty} className="btn-primary focus-ring h-10 px-4">
            <Icon name="check" className="h-4 w-4" /> {busy ? "Saving…" : "Update (F7)"}
          </button>
        )}
      </PageHead>

      <Card className="mb-4">
        <label className="label">User group</label>
        <select className="field max-w-md" value={groupId} onChange={(e) => pickGroup(e.target.value)}>
          <option value="">Select user group</option>
          {(groups.data || []).map((x) => <option key={x.id} value={x.id}>{x.name}{x.type === "admin" ? " (Admin)" : ""}</option>)}
        </select>
        {isAdminGroup && <p className="mt-2 text-sm text-mist">Admin groups always have every right. Make a Non-Admin group to choose rights one by one.</p>}
        {own && <p className="mt-2 text-sm text-mist">This is your own group. Someone else must change its rights.</p>}
        {g && !has("rights.update") && <p className="mt-2 text-sm text-mist">You can look at the rights but not change them.</p>}
        {dirty && <p className="mt-2 text-sm font-semibold text-signal">Changes not saved yet.</p>}
      </Card>

      {!g ? null : catalog.loading && !catalog.data ? (
        <Skeleton className="h-80" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
          <Card className="!p-2">
            <nav className="flex gap-1 overflow-x-auto lg:flex-col">
              {[...modules.keys()].map((m) => (
                <button key={m} onClick={() => setModule(m)}
                  className={`flex shrink-0 items-center justify-between gap-2 rounded-control px-3 py-2.5 text-left text-sm font-semibold ${module === m ? "bg-signal text-snow" : "text-ink hover:bg-paper"}`}>
                  <span>{m}</span>
                  <span className={`text-xs tnum ${module === m ? "text-snow/80" : "text-mist"}`}>{countIn(m)}/{totalIn(m)}</span>
                </button>
              ))}
            </nav>
          </Card>

          <Card className="!p-3 sm:!p-4">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-ink">{module}</h2>
              <div className="flex flex-wrap gap-3 text-sm font-semibold text-signal">
                <button onClick={() => setOpenScreens(new Set())}>Collapse all</button>
                <button onClick={() => setOpenScreens(new Set(screens.keys()))}>Expand all</button>
                {canEdit && <button onClick={() => setMany(moduleKeys, true)}>Select all</button>}
                {canEdit && <button onClick={() => setMany(moduleKeys, false)}>Unselect all</button>}
              </div>
            </div>
            <div className="space-y-2">
              {[...screens.entries()].map(([screen, rows]) => {
                const open = openScreens.has(screen);
                const on = rows.filter((r) => isAdminGroup || picked.has(r.key)).length;
                return (
                  <div key={screen} className="overflow-hidden rounded-control border border-line">
                    <button onClick={() => setOpenScreens((s) => { const n = new Set(s); open ? n.delete(screen) : n.add(screen); return n; })}
                      className="flex w-full items-center gap-3 bg-paper px-3 py-2.5 text-left">
                      <span className={`flex h-6 w-6 items-center justify-center rounded-full ${open ? "bg-signal text-snow" : "bg-white text-signal"}`}>
                        <Icon name={open ? "minus" : "plus"} className="h-4 w-4" />
                      </span>
                      <span className="flex-1 font-semibold text-ink">{screen}</span>
                      <span className="text-xs text-mist tnum">{on}/{rows.length}</span>
                    </button>
                    {open && (
                      <div className="divide-y divide-line/70">
                        {rows.map((r) => (
                          <label key={r.key} className={`flex items-center gap-3 px-4 py-2.5 ${canEdit ? "cursor-pointer hover:bg-paper/60" : ""}`}>
                            <span className="min-w-0 flex-1 text-sm text-ink">{r.label}</span>
                            <Pill tone={ACTION_TONE[r.action] || "plain"}>{r.action}</Pill>
                            <input type="checkbox" className="h-5 w-5 accent-[rgb(var(--c-signal))]" checked={isAdminGroup || picked.has(r.key)} disabled={!canEdit}
                              onChange={(e) => toggle(r.key, e.target.checked)} />
                          </label>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
