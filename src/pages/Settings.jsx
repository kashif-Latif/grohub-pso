import { useState } from "react";
import { Link } from "react-router-dom";
import { deviceName, setDeviceName, autoDeviceName } from "../lib/device";
import * as pos from "../lib/pos";
import { useToast } from "../components/Toast";
import { longDate, timeOf } from "../lib/format";
import { useApp } from "../lib/appContext";
import { usePrefs } from "../lib/prefs";
import Icon from "../components/Icon";
import { Card, PageHead, Toggle, Pill } from "../components/ui";

/** Profile settings: who is signed in, their group and rights count, and this device's theme and language. */
export default function Settings() {
  const { profile, session, group, rights, isAdmin, shop, has, device } = useApp();
  const { theme, setTheme, lang, setLang } = usePrefs();
  const toast = useToast();
  const [name, setName] = useState(deviceName());
  async function saveName() {
    setDeviceName(name);
    try {
      await pos.claimSession(deviceName());
      toast({ type: "ok", text: `This device is now called "${deviceName()}"` });
    } catch (e) {
      toast({ type: "error", text: e.message });
    }
  }
  return (
    <>
      <PageHead title="Settings" subtitle="Your login and this device" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <h2 className="mb-3 text-md font-bold text-ink">Your login</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-mist">Name</dt><dd className="font-semibold text-ink">{profile?.name || "—"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-mist">Login</dt><dd className="truncate text-ink">{String(session?.user?.email || "").replace("@shops.grohub.local", "").replace(/\./g, " ")}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-mist">Group</dt><dd>{profile?.isSuperAdmin ? <Pill tone="signal">Super admin</Pill> : group ? <Pill tone={group.type === "admin" ? "signal" : "plain"}>{group.name}</Pill> : isAdmin ? "Head Office" : "—"}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-mist">Rights</dt><dd className="text-ink">{isAdmin ? "Every right" : `${rights.size} rights`}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-mist">Shop</dt><dd className="text-ink">{shop?.name}</dd></div>
          </dl>
          {has("password.update") && (
            <Link to="/till/security/password" className="btn-quiet focus-ring mt-4 w-full"><Icon name="lock" className="h-4 w-4" /> Change password</Link>
          )}
        </Card>
        <Card>
          <h2 className="mb-1 text-md font-bold text-ink">This device</h2>
          <p className="mb-2 text-sm text-mist">Saved on this computer or phone only.</p>
          <div className="mb-3 rounded-control border border-line bg-white p-3">
            <p className="text-sm font-semibold text-ink">This login is signed in here only</p>
            <p className="text-xs text-mist">
              {device ? `${device.device || deviceName()}${device.ip ? ` · IP ${device.ip}` : ""}${device.since ? ` · since ${longDate(device.since)}, ${timeOf(device.since)}` : ""}` : deviceName()}.
              Signing in on another device signs this one out.
            </p>
            <label className="label mt-3">Name of this device</label>
            <div className="flex gap-2">
              <input className="field" value={name} onChange={(e) => setName(e.target.value)} placeholder={autoDeviceName()} maxLength={60} />
              <button onClick={saveName} className="btn-quiet focus-ring shrink-0">Save</button>
            </div>
            <p className="mt-1 text-xs text-mist">e.g. "DHA counter 1". Head Office sees it in Security users.</p>
          </div>
          <Toggle checked={theme === "dark"} onChange={(v) => setTheme(v ? "dark" : "light")} label="Dark mode" hint="Easier on the eyes at night. Receipts still print white." />
          <div className="mt-2">
            <span className="label">Menu language</span>
            <div className="grid grid-cols-2 gap-2">
              {[["en", "English"], ["ur", "اردو"]].map(([k, l]) => (
                <button key={k} onClick={() => setLang(k)} className={`rounded-control border px-3 py-2.5 text-sm font-semibold ${lang === k ? "border-signal bg-signal-soft text-signal" : "border-line bg-white text-ink"}`}>{l}</button>
              ))}
            </div>
            <p className="mt-1 text-xs text-mist">Urdu changes the menu, the top bar and common buttons. Screens keep English names for items and reports.</p>
          </div>
        </Card>
      </div>
    </>
  );
}
