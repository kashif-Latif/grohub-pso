import { useEffect, useMemo, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { signOut } from "../lib/auth";
import { lastShop, rememberShop } from "../lib/session";
import { fetchProfile } from "../lib/profile";
import { myShops } from "../lib/pos";
import { AppContext } from "../lib/appContext";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";
import { Splash } from "./Loader";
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

/** Layout + data context for every signed-in screen. Loads the profile and the
 *  shops this login may use, then renders the menu, bar and the active page. */
export default function AppShell({ session }) {
  const navigate = useNavigate();
  const location = useLocation();
  const online = useOnline();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profile, setProfile] = useState(null);
  const [shops, setShops] = useState(null); // null = loading
  const [error, setError] = useState("");
  const [branchId, setBranchId] = useState(() => lastShop()?.id ?? null);
  const userId = session?.user?.id;

  async function load() {
    setError("");
    try {
      const [p, s] = await Promise.all([fetchProfile(userId), myShops()]);
      setProfile(p);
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

  const isAdmin = profile?.isSuperAdmin === true;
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

  const ctx = { session, profile, isAdmin, shop, shops, setShop, canSwitch, reloadShops: load };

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
        />
        <div className="relative z-10 lg:pl-[248px]">
          <Topbar
            onMenu={() => setMenuOpen(true)}
            email={session?.user?.email}
            name={profile?.name}
            role={isAdmin ? "Super admin" : "Cashier"}
            shopName={shop?.name}
            online={online}
            onSignOut={handleSignOut}
          />
          <main className="mx-auto w-full max-w-[1200px] px-4 py-5 sm:px-6 lg:py-7">
            {error && !shops.length ? (
              <ErrorNote error={error} onRetry={load} />
            ) : shops.length === 0 ? (
              <div className="card p-8 text-center text-mist">This login has no shop access yet. Ask Head Office to assign a shop.</div>
            ) : (
              <div key={location.pathname} className="page-enter">
                <Outlet context={ctx} />
              </div>
            )}
          </main>
        </div>
      </div>
    </AppContext.Provider>
  );
}
