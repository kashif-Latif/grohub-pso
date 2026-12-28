import { useState } from "react";
import { Link } from "react-router-dom";
import Modal from "./Modal";
import { useToast } from "./Toast";
import * as pos from "../lib/pos";

/** "Facing an issue or have a suggestion?" — goes to Head Office, who answers in Help & feedback. */
export default function FeedbackModal({ open, onClose, branchId, page }) {
  const toast = useToast();
  const [kind, setKind] = useState("issue");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  async function send() {
    setBusy(true);
    try {
      await pos.feedbackAdd(kind, text, branchId, page);
      toast({ type: "ok", text: "Sent to Head Office. You'll see the answer in Help & feedback." });
      setText("");
      onClose();
    } catch (e) {
      toast({ type: "error", text: e.message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="Share feedback"
      footer={<button onClick={send} disabled={busy || text.trim().length < 3} className="btn-primary focus-ring w-full">{busy ? "Sending…" : "Send to Head Office"}</button>}>
      <p className="mb-3 text-sm text-mist">Facing an issue or have a suggestion? Write it here. It goes to Head Office with the screen you were on.</p>
      <div className="mb-3 grid grid-cols-2 gap-2">
        {[["issue", "Issue / problem"], ["suggestion", "Suggestion"]].map(([k, l]) => (
          <button key={k} type="button" onClick={() => setKind(k)}
            className={`rounded-control border px-3 py-2 text-sm font-semibold ${kind === k ? "border-signal bg-signal-soft text-signal" : "border-line bg-white text-ink"}`}>{l}</button>
        ))}
      </div>
      <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} className="field h-auto py-2.5" placeholder="What happened, or what would help?" />
      <Link to="/till/feedback" onClick={onClose} className="mt-2 inline-block text-sm font-semibold text-signal">See my requests</Link>
    </Modal>
  );
}
