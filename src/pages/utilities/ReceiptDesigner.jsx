import { useEffect, useRef, useState } from "react";
import { useApp } from "../../lib/appContext";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import { receiptHtml, mergeTemplate, RECEIPT_DEFAULT } from "../../lib/receipt";
import Icon from "../../components/Icon";
import { Card, PageHead, Toggle, Field } from "../../components/ui";

/** A made-up bill so the design can be seen before any real sale. */
function sampleBill(shop) {
  return {
    invoice_no: "000123", kind: "sale", sold_at: new Date().toISOString(), cashier_name: "Cashier", salesperson_name: "Ali",
    customer_name: "Abid Ali", customer_id: 1, customer_balance: 0, branch: shop?.name,
    shop: { receipt_title: shop?.receipt_title || shop?.name, receipt_address: shop?.receipt_address, receipt_phone: shop?.receipt_phone, ntn: shop?.ntn, strn: shop?.strn, receipt_footer: shop?.receipt_footer },
    lines: [
      { name: "HAIRBRUSH", barcode: "6400060", qty: 1, price: 365, discount: 0, net: 365 },
      { name: "DOVE SOAP", barcode: "6400061", qty: 2, price: 195, discount: 20, net: 370 },
    ],
    items: 3, gross: 755, discount: 0, net: 735, paid_cash: 735, cash_received: 1000,
  };
}

/** Shrink an uploaded logo so it stays small enough to print fast and save with the shop. */
function shrinkLogo(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 480 / img.width, 240 / img.height);
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      const g = c.getContext("2d");
      g.fillStyle = "#fff";
      g.fillRect(0, 0, c.width, c.height);
      g.drawImage(img, 0, 0, c.width, c.height);
      let q = 0.9, url = c.toDataURL("image/jpeg", q);
      while (url.length > 130000 && q > 0.4) { q -= 0.1; url = c.toDataURL("image/jpeg", q); }
      url.length > 130000 ? reject(new Error("The logo is too big. Use a smaller image.")) : resolve(url);
      URL.revokeObjectURL(img.src);
    };
    img.onerror = () => reject(new Error("That file is not a picture"));
    img.src = URL.createObjectURL(file);
  });
}

function Section({ title, children, open, onToggle }) {
  return (
    <Card className="!p-0">
      <button onClick={onToggle} className="flex w-full items-center justify-between px-4 py-3 text-left">
        <span className="text-md font-bold text-ink">{title}</span>
        <Icon name="chevron" className={`h-4 w-4 text-mist transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="border-t border-line px-4 py-3">{children}</div>}
    </Card>
  );
}

/** Utilities → Receipt template designer, like Nimbus: size and margins, logo, header, bill data, customer and footer, with a live preview. */
export default function ReceiptDesigner() {
  const { shop, templates, reloadTemplates, isAdmin } = useApp();
  const toast = useToast();
  const [t, setT] = useState(() => mergeTemplate(templates?.receipt));
  const [open, setOpen] = useState(new Set(["size"]));
  const [html, setHtml] = useState("");
  const [busy, setBusy] = useState(false);
  const frame = useRef(null);

  useEffect(() => { setT(mergeTemplate(templates?.receipt)); }, [templates?.receipt]);
  useEffect(() => {
    let live = true;
    receiptHtml(sampleBill(shop), t).then((h) => live && setHtml(h));
    return () => { live = false; };
  }, [t, shop]);

  // F8 saves, like Nimbus.
  useEffect(() => {
    const k = (e) => { if (e.key === "F8") { e.preventDefault(); if (!busy) save(false); } };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const sec = (k, f, v) => setT((x) => ({ ...x, [k]: { ...x[k], [f]: v } }));
  const top = (f, v) => setT((x) => ({ ...x, [f]: v }));
  const tog = (k) => setOpen((s) => { const n = new Set(s); n.has(k) ? n.delete(k) : n.add(k); return n; });

  async function onLogo(e) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    try { top("logo", await shrinkLogo(f)); } catch (err) { toast({ type: "error", text: err.message }); }
  }
  async function save(all) {
    if (all && !window.confirm("Use this receipt design in every shop?")) return;
    setBusy(true);
    try {
      await pos.receiptTemplateSave(shop.branch_id, t, all);
      toast({ type: "ok", text: all ? "Receipt design saved for every shop" : `Receipt design saved for ${shop.name}` });
      reloadTemplates();
    } catch (err) {
      toast({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }
  function reset() {
    if (!window.confirm("Go back to the standard receipt?")) return;
    setT(mergeTemplate(null));
  }
  function onLoad(e) {
    const doc = e.target.contentDocument;
    if (doc?.body) e.target.style.height = `${doc.documentElement.scrollHeight + 4}px`;
  }

  return (
    <>
      <PageHead title="Receipt designer" subtitle={`Design the printed bill for ${shop?.name}. Shop name, address and footer text come from Store definition.`}>
        <button onClick={reset} className="btn-quiet focus-ring h-10">Standard design</button>
        {isAdmin && <button onClick={() => save(true)} disabled={busy} className="btn-quiet focus-ring h-10">Save for every shop</button>}
        <button onClick={() => save(false)} disabled={busy} className="btn-primary focus-ring h-10 px-4"><Icon name="check" className="h-4 w-4" /> {busy ? "Saving…" : "Save (F8)"}</button>
      </PageHead>

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <div className="space-y-3">
          <Section title="Receipt size / margins" open={open.has("size")} onToggle={() => tog("size")}>
            <div className="grid gap-3 sm:grid-cols-4">
              <Field label="Receipt size">
                <select className="field" value={t.size} onChange={(e) => top("size", e.target.value)}>
                  <option value="2in">2 inch (58 mm)</option><option value="3in">3 inch (80 mm)</option><option value="4in">4 inch</option><option value="a4">A4 page</option>
                </select>
              </Field>
              <Field label="Margin top (mm)"><input className="field" type="number" min="0" max="30" value={t.marginTop} onChange={(e) => top("marginTop", Number(e.target.value))} /></Field>
              <Field label="Margin left (mm)"><input className="field" type="number" min="0" max="30" value={t.marginLeft} onChange={(e) => top("marginLeft", Number(e.target.value))} /></Field>
              <Field label="Font">
                <select className="field" value={t.font} onChange={(e) => top("font", e.target.value)}>
                  <option value="sans">Clean (Arial)</option><option value="serif">Classic (Times)</option><option value="mono">Typewriter (Courier)</option>
                </select>
              </Field>
            </div>
          </Section>

          <Section title="Receipt logo" open={open.has("logo")} onToggle={() => tog("logo")}>
            <p className="mb-2 text-sm text-mist">JPEG, PNG or GIF. Large pictures are shrunk automatically.</p>
            <div className="flex flex-wrap items-center gap-3">
              <label className="btn-quiet focus-ring cursor-pointer"><Icon name="image" className="h-4 w-4" /> Choose logo<input type="file" accept="image/*" className="hidden" onChange={onLogo} /></label>
              {t.logo && <button onClick={() => top("logo", null)} className="btn-quiet focus-ring text-danger">Remove logo</button>}
              {t.logo && <img src={t.logo} alt="Logo" className="keep-light h-12 rounded border border-line bg-white object-contain p-1" />}
            </div>
            {t.logo && (
              <Field label={`Logo width: ${t.logoWidth}%`} className="mt-3">
                <input type="range" min="20" max="100" value={t.logoWidth} onChange={(e) => top("logoWidth", Number(e.target.value))} className="w-full accent-[rgb(var(--c-signal))]" />
              </Field>
            )}
          </Section>

          <Section title="Receipt header" open={open.has("header")} onToggle={() => tog("header")}>
            <div className="grid gap-x-6 sm:grid-cols-2">
              <Toggle checked={t.header.title} onChange={(v) => sec("header", "title", v)} label="Shop name" />
              <Toggle checked={t.header.address} onChange={(v) => sec("header", "address", v)} label="Address" />
              <Toggle checked={t.header.phone} onChange={(v) => sec("header", "phone", v)} label="Phone" />
              <Toggle checked={t.header.taxIds} onChange={(v) => sec("header", "taxIds", v)} label="NTN / STRN" />
            </div>
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              <Field label="Name to print instead" hint="Empty: the shop's name from Store definition."><input className="field" value={t.header.title_text} onChange={(e) => sec("header", "title_text", e.target.value)} /></Field>
              <Field label={`Name size: ${t.header.titleSize}px`}><input type="range" min="12" max="28" value={t.header.titleSize} onChange={(e) => sec("header", "titleSize", Number(e.target.value))} className="mt-3 w-full accent-[rgb(var(--c-signal))]" /></Field>
            </div>
            <h3 className="mb-1 mt-3 text-sm font-bold text-ink">General info</h3>
            <div className="grid gap-x-6 sm:grid-cols-2">
              <Toggle checked={t.general.dateTime} onChange={(v) => sec("general", "dateTime", v)} label="Date and time" />
              <Toggle checked={t.general.cashier} onChange={(v) => sec("general", "cashier", v)} label="Cashier" />
              <Toggle checked={t.general.salesperson} onChange={(v) => sec("general", "salesperson", v)} label="Salesperson" />
              <Toggle checked={t.general.customer} onChange={(v) => sec("general", "customer", v)} label="Customer name" />
            </div>
            <Field label="Receipt title" hint="Empty: Invoice (or Sales Tax Invoice when FBR is on)." className="mt-2"><input className="field" value={t.general.invoiceTitle} onChange={(e) => sec("general", "invoiceTitle", e.target.value)} placeholder="Invoice" /></Field>
          </Section>

          <Section title="Receipt data" open={open.has("data")} onToggle={() => tog("data")}>
            <div className="grid gap-x-6 sm:grid-cols-2">
              <Toggle checked={t.data.serial} onChange={(v) => sec("data", "serial", v)} label="Serial # (item counter)" />
              <Toggle checked={t.data.barcode} onChange={(v) => sec("data", "barcode", v)} label="Item code" />
              <Toggle checked={t.data.rate} onChange={(v) => sec("data", "rate", v)} label="Rate" />
              <Toggle checked={t.data.discount} onChange={(v) => sec("data", "discount", v)} label="Item discount" />
            </div>
            <Field label={`Text size: ${t.data.fontSize}px`} className="mt-2"><input type="range" min="9" max="15" value={t.data.fontSize} onChange={(e) => sec("data", "fontSize", Number(e.target.value))} className="w-full accent-[rgb(var(--c-signal))]" /></Field>
          </Section>

          <Section title="Customer ledger information" open={open.has("customer")} onToggle={() => tog("customer")}>
            <Toggle checked={t.customer.balance} onChange={(v) => sec("customer", "balance", v)} label="Account balance after a credit sale or return" />
          </Section>

          <Section title="Receipt footer" open={open.has("footer")} onToggle={() => tog("footer")}>
            <Field label="Footer text" hint="Empty: the footer from Store definition.">
              <textarea rows={4} className="field h-auto py-2" value={t.footer.text} onChange={(e) => sec("footer", "text", e.target.value)} />
            </Field>
            <Field label={`Text size: ${t.footer.fontSize}px`} className="mt-2"><input type="range" min="9" max="15" value={t.footer.fontSize} onChange={(e) => sec("footer", "fontSize", Number(e.target.value))} className="w-full accent-[rgb(var(--c-signal))]" /></Field>
            <Toggle checked={t.footer.poweredBy} onChange={(v) => sec("footer", "poweredBy", v)} label="Print “Grohub Solutions POS” at the bottom" />
          </Section>
        </div>

        <div className="lg:sticky lg:top-20 lg:self-start">
          <Card className="!p-3">
            <p className="eyebrow mb-2">Preview</p>
            {html && <iframe ref={frame} title="Receipt preview" srcDoc={html} onLoad={onLoad} className="mx-auto block w-full max-w-[400px] rounded-control border border-line bg-white" style={{ height: 520 }} />}
          </Card>
        </div>
      </div>
    </>
  );
}

export { RECEIPT_DEFAULT };
