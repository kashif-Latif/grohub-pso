import { useState } from "react";
import { Pill } from "./ui";
import { explainFbr } from "../lib/fbrHelp";

/** Small FBR marker for the bills list. Silent for shops not on FBR. */
export function FbrPill({ bill }) {
  const pill = {
    sent: <Pill tone="ok">FBR</Pill>,
    failed: <Pill tone="danger">FBR failed</Pill>,
    unknown: <Pill tone="warn">FBR check</Pill>,
    sending: <Pill tone="warn">FBR check</Pill>,
  }[bill.fbr_status];
  return pill ? <span className="ml-2 align-middle">{pill}</span> : null;
}

/** FBR state of one bill, with the resend / settle actions where they apply. */
export default function FbrNote({ bill, busy, isAdmin, onSend, onResolve }) {
  const [number, setNumber] = useState("");
  if (busy) return <p className="mt-3 text-sm font-semibold text-mist">Getting the FBR number…</p>;
  if (bill.fbr_invoice_no) return <p className="mt-3 text-sm font-semibold text-ok">FBR invoice {bill.fbr_invoice_no}</p>;
  if (!bill.fbr_mode || bill.fbr_mode === "off") return null;

  if (bill.fbr_test) {
    const ok = bill.fbr_test.status === "sent";
    return (
      <p className={`mt-3 text-sm font-semibold ${ok ? "text-ok" : "text-danger"}`}>
        {ok ? `FBR test passed · ${bill.fbr_test.fbr_invoice_no}` : `FBR test failed · ${explainFbr(bill.fbr_test.detail)}`}
      </p>
    );
  }

  if (bill.fbr_status === "before_go_live")
    return <p className="mt-3 text-sm font-semibold text-mist">Made before this shop went live, so it is not sent to FBR.</p>;

  const stuck = bill.fbr_status === "unknown" || bill.fbr_status === "sending";
  return (
    <div className="mt-3 space-y-2 rounded-control bg-tint-amber px-3 py-2.5 text-sm">
      <p className="font-semibold text-ink">
        {stuck
          ? "FBR did not answer, so this bill may or may not be recorded. Head Office must check it."
          : bill.fbr_status === "failed" ? "FBR did not accept this bill." : "This bill is not reported to FBR yet."}
      </p>
      {bill.fbr_error && <p className="break-words text-xs text-mist">{explainFbr(bill.fbr_error)}</p>}
      {!stuck && onSend && <button onClick={onSend} className="btn-primary focus-ring h-10 px-4 text-sm">Send to FBR</button>}
      {stuck && isAdmin && onResolve && (
        <div className="space-y-2">
          <p className="text-xs text-mist">In IRIS → IRMS → POS → POS Fiscal Report, search USIN <b>{bill.branch_id}-{bill.invoice_no}</b>.</p>
          <div className="flex flex-wrap gap-2">
            <input className="field h-10 min-w-0 flex-1" placeholder="FBR number, if it is there" value={number} onChange={(e) => setNumber(e.target.value)} />
            <button onClick={() => onResolve(number.trim())} disabled={!number.trim()} className="btn-primary focus-ring h-10 px-4 text-sm">Save number</button>
          </div>
          <button onClick={() => onResolve(null)} className="btn-quiet focus-ring h-10 px-4 text-sm">It is not in IRIS, allow resend</button>
        </div>
      )}
    </div>
  );
}
