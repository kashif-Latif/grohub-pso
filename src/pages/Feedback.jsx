import { useState } from "react";
import { useApp } from "../lib/appContext";
import { useAsync } from "../lib/useAsync";
import { useToast } from "../components/Toast";
import * as pos from "../lib/pos";
import Icon from "../components/Icon";
import { Card, PageHead, Empty, ErrorNote, Pill, Tabs } from "../components/ui";
import { Skeleton } from "../components/Loader";
import { longDate, timeOf } from "../lib/format";

const STATUS = { open: ["New", "signal"], seen: ["Seen", "warn"], done: ["Done", "ok"] };

/** Help & feedback: send an issue or suggestion, see my requests; Head Office sees every shop's and answers. */
export default function Feedback() {
  const { isAdmin, openFeedback, reloadNotes } = useApp();
  const toast = useToast();
  const list = useAsync(() => pos.feedbackList(), []);
  const [tab, setTab] = useState(isAdmin ? "all" : "mine");
  const [reply, setReply] = useState({});

  async function answer(f, status) {
    try {
      await pos.feedbackReply(f.id, status, reply[f.id] || "");
      setReply((r) => ({ ...r, [f.id]: "" }));
      toast({ type: "ok", text: "Saved" });
      list.reload();
      reloadNotes?.();
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }

  const rows = (list.data || []).filter((f) => tab === "all" || (tab === "mine" ? f.mine : f.status === "open"));
  return (
    <>
      <PageHead title="Help & feedback" subtitle="Facing an issue or have a suggestion? Head Office answers here.">
        <button onClick={openFeedback} className="btn-primary focus-ring h-10 px-4"><Icon name="chat" className="h-4 w-4" /> Share feedback</button>
      </PageHead>

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Card className="!p-4"><p className="font-bold text-ink">How to use the till</p><p className="mt-1 text-sm text-mist">Scan an item on New sale, press Pay, choose cash, card or JazzCash, then print. Returns and exchanges are on the same screen.</p></Card>
        <Card className="!p-4"><p className="font-bold text-ink">No internet?</p><p className="mt-1 text-sm text-mist">Keep selling. Bills are saved on this device and sent automatically when the internet is back (see the sync button at the top).</p></Card>
        <Card className="!p-4"><p className="font-bold text-ink">About</p><p className="mt-1 text-sm text-mist">Grohub Solutions POS, version 2.0, updated 28 Dec 2026.</p></Card>
      </div>

      {isAdmin && <Tabs tabs={[["all", "All shops"], ["new", "New"], ["mine", "Mine"]]} value={tab} onChange={setTab} />}

      {list.error ? <ErrorNote error={list.error} onRetry={list.reload} /> : list.loading && !list.data ? <Skeleton className="h-40" /> : !rows.length ? (
        <Card><Empty icon="chat" title="No requests yet" hint="Use Share feedback to send one." /></Card>
      ) : (
        <div className="space-y-3">
          {rows.map((f) => (
            <Card key={f.id} className="!p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Pill tone={f.kind === "issue" ? "danger" : "ok"}>{f.kind === "issue" ? "Issue" : "Suggestion"}</Pill>
                <Pill tone={STATUS[f.status][1]}>{STATUS[f.status][0]}</Pill>
                <span className="text-xs text-mist">{f.user_name}{f.shop ? ` · ${f.shop}` : ""} · {longDate(f.created_at)}, {timeOf(f.created_at)}{f.page ? ` · ${f.page.replace("/till/", "")}` : ""}</span>
              </div>
              <p className="mt-2 whitespace-pre-line text-base text-ink">{f.message}</p>
              {f.reply && (
                <div className="mt-3 rounded-control bg-paper px-3 py-2">
                  <p className="text-xs font-semibold text-mist">Answer from {f.replied_by}</p>
                  <p className="whitespace-pre-line text-sm text-ink">{f.reply}</p>
                </div>
              )}
              {isAdmin && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input className="field flex-1" value={reply[f.id] || ""} onChange={(e) => setReply((r) => ({ ...r, [f.id]: e.target.value }))} placeholder="Write an answer (optional)" />
                  <div className="flex gap-2">
                    <button onClick={() => answer(f, "seen")} className="btn-quiet focus-ring">Seen</button>
                    <button onClick={() => answer(f, "done")} className="btn-primary focus-ring">Done</button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
