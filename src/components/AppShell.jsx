import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { NAV_GROUPS, GUARDED, allowed } from "../config/nav";
import { signOut } from "../lib/auth";
import { lastShop, rememberShop } from "../lib/session";
import { fetchProfile } from "../lib/profile";
import { myShops, syncSales, myAccess, configGet, templates as fetchTemplates, notifications as fetchNotes, catalogFresh } from "../lib/pos";
import { onPendingChange, pendingCount } from "../lib/offline";
import { setReceiptTemplate } from "../lib/receipt";
import { AppContext } from "../lib/appContext";
import { PrefsContext, savedTheme, savedLang, applyTheme, applyLang, translate } from "../lib/prefs";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import FeedbackModal from "./FeedbackModal";
import { useToast } from "./Toast";
import { Splash, Spinner } from "./Loader";
import { ErrorNote } from "./ui";

function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener("online", on);
    window.addEventListener("offline", off);
    return () => {
      window.removeEventListener("online", on);
      window.removeEventListener("offline", off);
    };
  }, []);
  return online;
}

// With no internet and nothing cached, a till can still sell and close the day.
const OFFLINE_RIGHTS = ["dashboard.view", "sale.view", "sale.discount", "sale.return", "sales.view", "sales.print", "closing.view",
  "closing.save", "closing.system_cash", "stock.view", "count.view", "expenses.view", "expenses.save", "customers.view", "password.update"];

const TEMPLATE_KEY = "grohub-pos-templates:";

/** Layout + data context for every signed-in screen. Loads the profile, rights and the
 *  shops this login may use, then renders the menu, bar and the active page. */
export default function AppShell({ session }) {
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnline();
  const toast = useToast();
  const [pending, setPending] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [theme, setThemeState] = useState(savedTheme);
  const [lang, setLangState] = useState(savedLang);

  const setTheme = useCallback((t) => { applyTheme(t); setThemeState(t); }, []);
  const setLang = useCallback((l) => { applyLang(l); setLangState(l); }, []);
  const prefs = useMemo(() => ({ theme, lang, setTheme, setLang, t: (s) => translate(lang, s) }), [theme, lang, setTheme, setLang]);

  // Once the till is open and idle, quietly load the screens shops use most, so they open instantly.
  useEffect(() => {
    const warm = () => ["Sales", "Stock", "StockCount", "DayClose", "Expenses", "Customers"].forEach((n) => {
      import(`../pages/${n}.jsx`).catch(() => {});
    });
    const id = "requestIdleCallback" in window ? window.requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2500);
    return () => ("cancelIdleCallback" in window ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, []);

  useEffect(() => {
    pendingCount().then(setPending);
    return onPendingChange(setPending);
  }, []);

  const runSync = useCallback(async (quiet = true) => {
    try {
      const r = await syncSales();
      if (r.synced > 0) toast({ type: "ok", text: `Synced ${r.synced} offline ${r.synced === 1 ? "bill" : "bills"} to the database` });
      if (r.failed > 0) toast({ type: "error", text: `${r.failed} offline ${r.failed === 1 ? "bill needs" : "bills need"} attention` });
      if (!quiet && !r.synced && !r.failed) toast({ type: "ok", text: "Everything is synced" });
      return r;
    } catch (e) {
      if (!quiet) toast({ type: "error", text: e.message || "Could not sync. Try again when online." });
      return null;
    }
  }, [toast]);

  // Drain the outbox whenever we're online — on load, on reconnect, every 30s.
  useEffect(() => {
    if (!online) return;
    runSync(true);
    const id = setInterval(() => runSync(true), 30000);
    return () => clearInterval(id);
  }, [online, runSync]);

  const [profile, setProfile] = useState(null);
  const [can, setCan] = useState(null);
  const [config, setConfig] = useState({});
  const [shops, setShops] = useState(null); // null = loading
  const [error, setError] = useState("");
  const [branchId, setBranchId] = useState(() => lastShop()?.id ?? null);
  const userId = session?.user?.id;

  async function load() {
    setError("");
    try {
      const [p, s, a, c] = await Promise.all([fetchProfile(userId), myShops(), myAccess(userId), configGet("system").catch(() => ({}))]);
      setProfile(p);
      setCan(a || {});
      setConfig(c || {});
      setShops(Array.isArray(s) ? s : []);
    } catch (e) {
      setError(e.message || "Could not load your shops.");
      setShops([]);
    }
  }
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId]);

  useEffect(() => {
    if (!shops || shops.length === 0) return;
    const has = (id) => shops.some((s) => Number(s.branch_id) === Number(id));
    if (branchId && has(branchId)) return;
    const ho = shops.find((s) => s.kind === "ho");
    const pick = (lastShop()?.id && has(lastShop().id) && lastShop().id) || ho?.branch_id || shops[0].branch_id;
    setBranchId(Number(pick));
    rememberShop(pick);
  }, [shops]); // eslint-disable-line react-hooks/exhaustive-deps

  // Receipt and label templates of the active shop (cached for offline printing).
  const [tpl, setTpl] = useState({});
  const loadTemplates = useCallback(async () => {
    if (!branchId) return;
    const key = TEMPLATE_KEY + branchId;
    try {
      const t = (await fetchTemplates(branchId)) || {};
      try { localStorage.setItem(key, JSON.stringify(t)); } catch { /* private mode */ }
      setTpl(t);
      setReceiptTemplate(t.receipt || null);
    } catch {
      try { const t = JSON.parse(localStorage.getItem(key) || "{}"); setTpl(t); setReceiptTemplate(t.receipt || null); } catch { /* ignore */ }
    }
  }, [branchId]);
  useEffect(() => { loadTemplates(); }, [loadTemplates]);

  const isAdmin = profile?.isSuperAdmin === true || can?.admin === true || can?.manage === true;
  const rights = useMemo(() => new Set(Array.isArray(can?.rights) ? can.rights : OFFLINE_RIGHTS), [can]);
  const has = useCallback((key) => isAdmin || rights.has(key), [isAdmin, rights]);
  const isManager = !isAdmin && (rights.has("receive.save") || rights.has("count.approve"));
  const shop = useMemo(() => shops?.find((s) => Number(s.branch_id) === Number(branchId)) ?? null, [shops, branchId]);
  const canSwitch = isAdmin || (shops?.length ?? 0) > 1;

  // Bell: what needs attention for this login and shop. Checked on screen changes and every 2 minutes.
  const [notes, setNotes] = useState([]);
  const loadNotes = useCallback(() => {
    if (!branchId || !navigator.onLine) return;
    fetchNotes(branchId).then((n) => setNotes(Array.isArray(n) ? n : [])).catch(() => {});
  }, [branchId]);
  useEffect(() => {
    loadNotes();
    const t = setInterval(loadNotes, 120000);
    return () => clearInterval(t);
  }, [loadNotes, location.pathname]);

  function setShop(id) {
    rememberShop(id);
    setBranchId(Number(id));
    setMenuOpen(false);
  }

  async function handleSignOut() {
    await signOut();
    navigate("/login", { replace: true });
  }

  // The Sync button: sends bills held on this device, then reloads items/prices/stock, settings, rights,
  // receipt design and notifications — everything, in one press.
  async function syncAll() {
    if (!navigator.onLine) {
      toast({ type: "error", text: "No internet. Bills stay saved on this device and are sent when the internet is back." });
      return;
    }
    const done = [];
    const failed = [];
    const r = await runSync(true);
    if (r) {
      if (r.synced) done.push(`${r.synced} offline ${r.synced === 1 ? "bill" : "bills"} sent`);
      if (r.failed) failed.push(`${r.failed} offline ${r.failed === 1 ? "bill needs" : "bills need"} attention`);
    } else failed.push("offline bills not sent");
    const [items] = await Promise.allSettled([branchId ? catalogFresh(branchId) : Promise.resolve([]), load(), loadTemplates()]);
    if (items.status === "fulfilled") done.push(`${(items.value || []).length.toLocaleString()} items, prices and stock`);
    else failed.push("items not reloaded");
    done.push("settings and rights");
    loadNotes();
    // Open screens (the till) take the fresh items without downloading them again.
    window.dispatchEvent(new CustomEvent("grohub-synced", { detail: { branchId, items: items.status === "fulfilled" ? items.value : null } }));
    toast(failed.length
      ? { type: "error", text: `Synced ${done.join(", ")}. Problem: ${failed.join(", ")}.` }
      : { type: "ok", text: `All synced: ${done.join(", ")}.` });
  }

  if (shops === null || (shops.length > 0 && !shop)) return <Splash label="Opening your till" />;

  const role = profile?.isSuperAdmin ? "Super admin" : can?.group?.name || (isAdmin ? "Head Office" : isManager ? "Shop manager" : "Cashier");
  const ctx = {
    session, profile, isAdmin, isManager, can: can || {}, has, rights, group: can?.group || null, config, reloadConfig: load,
    templates: tpl, reloadTemplates: loadTemplates, shop, shops, setShop, canSwitch, reloadShops: load,
    openFeedback: () => setFeedbackOpen(true), reloadNotes: loadNotes,
  };

  // A login can't open a screen it has no right to, even by typing the address.
  const path = location.pathname.replace(/\/$/, "");
  const guard = GUARDED.find((i) => i.to === path) || (path.startsWith("/till/lists/") ? { right: "masters.view" } : null);
  if (guard && !allowed(guard, has)) {
    const first = NAV_GROUPS.flatMap((g) => g.items).find((i) => allowed(i, has));
    return <Navigate to={first && first.to !== path ? first.to : "/till/settings"} replace />;
  }

  return (
    <PrefsContext.Provider value={prefs}>
      <AppContext.Provider value={ctx}>
        <div className="relative min-h-full">
          <div className="aurora" aria-hidden="true">
            <span className="blob blob-a" />
            <span className="blob blob-b" />
            <span className="blob blob-c" />
          </div>
          <Sidebar
            open={menuOpen}
            onClose={() => setMenuOpen(false)}
            shops={shops}
            branchId={branchId}
            canSwitch={canSwitch}
            onShopChange={setShop}
            has={has}
            notes={notes}
          />
          <div className="relative z-10 lg:pl-[264px]">
            <Topbar
              onMenu={() => setMenuOpen(true)}
              email={session?.user?.email}
              name={profile?.name}
              role={role}
              shopName={shop?.name}
              online={online}
              pending={pending}
              notes={notes}
              onSync={syncAll}
              onFeedback={() => setFeedbackOpen(true)}
              onSignOut={handleSignOut}
              canPassword={has("password.update")}
              canSettings={has("config.view")}
            />
            <main className="mx-auto w-full max-w-[1200px] px-[max(0.75rem,env(safe-area-inset-left))] pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-4 sm:px-6 sm:py-5 lg:py-7">
              {error && !shops.length ? (
                <ErrorNote error={error} onRetry={load} />
              ) : shops.length === 0 ? (
                <div className="card p-8 text-center text-mist">This login has no shop access yet. Ask Head Office to assign a shop.</div>
              ) : (
                <div key={location.pathname} className="page-enter">
                  <Suspense fallback={<Spinner label="Opening" />}>
                    <Outlet context={ctx} />
                  </Suspense>
                </div>
              )}
            </main>
          </div>
          <FeedbackModal open={feedbackOpen} onClose={() => setFeedbackOpen(false)} branchId={branchId} page={location.pathname} />
        </div>
      </AppContext.Provider>
    </PrefsContext.Provider>
  );
}
