import { useState } from "react";
import { useToast } from "../../components/Toast";
import * as pos from "../../lib/pos";
import { Card, PageHead, Field } from "../../components/ui";

/** Security → Change password: the signed-in person changes their own password (current one checked first). */
export default function ChangePassword() {
  const toast = useToast();
  const [f, setF] = useState({ current: "", next: "", again: "" });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));

  async function save(e) {
    e.preventDefault();
    if (f.next !== f.again) return toast({ type: "error", text: "The two new passwords are not the same" });
    setBusy(true);
    try {
      await pos.changePassword(f.current, f.next);
      toast({ type: "ok", text: "Password changed. Use the new one next time you sign in." });
      setF({ current: "", next: "", again: "" });
    } catch (err) {
      toast({ type: "error", text: err.message });
    } finally {
      setBusy(false);
    }
  }

  const type = show ? "text" : "password";
  return (
    <>
      <PageHead title="Change password" subtitle="Change the password of the login you are using now" />
      <Card className="max-w-md">
        <form onSubmit={save} className="space-y-3">
          <Field label="Current password"><input className="field" type={type} autoComplete="current-password" value={f.current} onChange={set("current")} /></Field>
          <Field label="New password" hint="At least 6 characters. Mix letters and numbers."><input className="field" type={type} autoComplete="new-password" value={f.next} onChange={set("next")} /></Field>
          <Field label="New password again"><input className="field" type={type} autoComplete="new-password" value={f.again} onChange={set("again")} /></Field>
          <label className="flex items-center gap-2 text-sm text-mist"><input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} /> Show passwords</label>
          <button disabled={busy || !f.current || !f.next} className="btn-primary focus-ring w-full">{busy ? "Saving…" : "Change password"}</button>
        </form>
      </Card>
    </>
  );
}
