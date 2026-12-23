import { Suspense, useEffect, useMemo, useState } from "react";
import { Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { NAV_GROUPS, allowed } from "../config/nav";
import { signOut } from "../lib/auth";
import { lastShop, rememberShop } from "../lib/session";
import { fetchProfile } from "../lib/profile";
import { myShops, syncSales, myAccess } from "../lib/pos";
import { onPendingChange, pendingCount } from "../lib/offline";
import { AppContext } from "../lib/appContext";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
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

const GUARDED = new Map(NAV_GROUPS.flatMap((g) => g.items).filter((i) => i.need).map((i) => [i.to, i]));

/** Layout + data context for every signed-in screen. Loads the profile and the
 *  shops this login may use, then renders the menu, bar and the active page. */
export default function AppShell({ session }) {
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnline();
  const toast = useToast();
  const [pending, setPending] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  // Once the till is open and idle, quietly load the screens shops use most, so they open instantly.
  useEffect(() => {
    const warm = () => ["Sales", "Stock", "StockCount", "DayClose", "Expenses", "Customers"].forEach((n) => {
      import(`../pages/${n}.jsx`).catch(() => {});
    });
    const id = "requestIdleCallback" in window ? window.requestIdleCallback(warm, { timeout: 4000 }) : setTimeout(warm, 2500);
    return () => ("cancelIdleCallback" in window ? window.cancelIdleCallback(id) : clearTimeout(id));
  }, []);

  // Live count of sales still held in the local outbox.
  useEffect(() => {
    pendingCount().then(setPending);
    return onPendingChange(setPending);
  }, []);

  // Drain the outbox whenever we're online — on load, on reconnect, every 30s.
  useEffect(() => {
    if (!online) return;
    let alive = true;
    const run = async () => {
      try {
        const r = await syncSales();
        if (!alive) return;
        if (r.synced > 0) toast({ type: "ok", text: `Synced ${r.synced} offline ${r.synced === 1 ? "bill" : "bills"} to the database` });
        if (r.failed > 0) toast({ type: "error", text: `${r.failed} offline ${r.failed === 1 ? "bill needs" : "bills need"} attention` });
      } catch { /* still offline or busy — retry next tick */ }
    };
    run();
    const id = setInterval(run, 30000);
    return () => { alive = false; clearInterval(id); };
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps
  const [profile, setProfile] = useState(null);
  const [can, setCan] = useState(null);
  const [shops, setShops] = useState(null); // null = loading
  const [error, setError] = useState("");
  const [branchId, setBranchId] = useState(() => lastShop()?.id ?? null);
  const userId = session?.user?.id;

  async function load() {
    setError("");
    try {
      const [p, s, a] = await Promise.all([fetchProfile(userId), myShops(), myAccess(userId)]);
      setProfile(p);
      setCan(a || {});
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

  // Pick the active shop once shops are known.
  useEffect(() => {
    if (!shops || shops.length === 0) return;
    const has = (id) => shops.some((s) => Number(s.branch_id) === Number(id));
    if (branchId && has(branchId)) return;
    const ho = shops.find((s) => s.kind === "ho");
    const pick = (lastShop()?.id && has(lastShop().id) && lastShop().id) || ho?.branch_id || shops[0].branch_id;
    setBranchId(Number(pick));
    rememberShop(pick);
  }, [shops]); // eslint-disable-line react-hooks/exhaustive-deps

  // Head Office = super admin or a login with pos.manage. Managers get stock/inventory/reports; cashiers the till.
  const isAdmin = profile?.isSuperAdmin === true || can?.manage === true;
  const isManager = !isAdmin && can?.stock === true;
  const shop = useMemo(() => shops?.find((s) => Number(s.branch_id) === Number(branchId)) ?? null, [shops, branchId]);
  const canSwitch = isAdmin || (shops?.length ?? 0) > 1;

  function setShop(id) {
    rememberShop(id);
    setBranchId(Number(id));
    setMenuOpen(false);
  }

  async function handleSignOut() {
    await signOut();
    navigate("/login", { replace: true });
  }

  if (shops === null || (shops.length > 0 && !shop)) return <Splash label="Opening your till" />;

  const ctx = { session, profile, isAdmin, isManager, can: can || {}, shop, shops, setShop, canSwitch, reloadShops: load };
  // A login can't open a screen it has no access to, even by typing the address.
  const guard = GUARDED.get(location.pathname.replace(/\/$/, ""));
  if (guard && !isAdmin && !allowed(guard, can)) return <Navigate to="/till" replace />;

  return (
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
          isAdmin={isAdmin}
          can={can}
        />
        <div className="relative z-10 lg:pl-[248px]">
          <Topbar
            onMenu={() => setMenuOpen(true)}
            email={session?.user?.email}
            name={profile?.name}
            role={profile?.isSuperAdmin ? "Super admin" : isAdmin ? "Head Office" : isManager ? "Shop manager" : "Cashier"}
            shopName={shop?.name}
            online={online}
            pending={pending}
            onSignOut={handleSignOut}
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
      </div>
    </AppContext.Provider>
  );
}
