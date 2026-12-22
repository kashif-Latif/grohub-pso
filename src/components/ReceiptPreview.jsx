import { useEffect, useRef, useState } from "react";
import Icon from "./Icon";
import Modal from "./Modal";
import { Spinner } from "./Loader";
import { receiptHtml } from "../lib/receipt";

/** Shows the bill exactly as it will print; nothing goes to the printer until Print is pressed. */
export default function ReceiptPreview({ bill, onClose }) {
  const [html, setHtml] = useState("");
  const [ready, setReady] = useState(false);
  const frame = useRef(null);

  useEffect(() => {
    setHtml("");
    setReady(false);
    if (!bill) return;
    let live = true;
    receiptHtml(bill).then((h) => live && setHtml(h));
    return () => { live = false; };
  }, [bill]);

  function print() {
    frame.current?.contentWindow?.focus();
    frame.current?.contentWindow?.print();
  }
  // Fit the preview to the bill so a long bill scrolls in the dialog, not in a box inside it.
  function onLoad(e) {
    const doc = e.target.contentDocument;
    if (doc?.body) e.target.style.height = `${doc.documentElement.scrollHeight + 4}px`;
    setReady(true);
  }

  return (
    <Modal
      open={!!bill}
      onClose={onClose}
      title="Print preview"
      footer={
        <div className="flex gap-2">
          <button onClick={onClose} className="btn-quiet focus-ring flex-1">Back</button>
          <button onClick={print} disabled={!ready} autoFocus className="btn-primary focus-ring flex-1"><Icon name="print" className="h-4 w-4" /> Print</button>
        </div>
      }
    >
      {html ? (
        <iframe ref={frame} title="Bill preview" srcDoc={html} onLoad={onLoad} className="mx-auto block w-[324px] max-w-full rounded-control border border-line bg-white" style={{ height: 420 }} />
      ) : (
        <Spinner label="Preparing the bill" />
      )}
    </Modal>
  );
}
