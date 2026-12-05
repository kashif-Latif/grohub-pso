import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "../lib/auth";
import { lastShop, rememberShop } from "../lib/session";
import { businessOf, findShop } from "../config/shops";
import { fetchProfile } from "../lib/profile";
import { ShopContext } from "../lib/shopContext";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

const HEAD_OFFICE_ID = 13;

/** True while the browser has a network connection. Tills lose internet; show it. */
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

/**
 * The frame every signed-in screen sits in: menu on the left, bar on top, the
 * screen itself as `children`. Holds the shop context: a cashier is fixed to
 * the shop they signed in to; an admin can switch it from the sidebar.
 */
export default function AppShell({ session, children }) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const online = useOnline();
  const [profile, setProfile] = useState(null);
  const [shopId, setShopId] = useState(() => lastShop()?.id ?? null);
  const userId = session?.user?.id;

  useEffect(() => {
    let alive = true;
    fetchProfile(userId).then((p) => alive && setProfile(p));
    return () => {
      alive = false;
    };
  }, [userId]);

  // An admin who signed in without a shop lands on Head Office; they can switch.
  useEffect(() => {
    if (profile?.isSuperAdmin && shopId == null) {
      rememberShop(HEAD_OFFICE_ID);
      setShopId(HEAD_OFFICE_ID);
    }
  }, [profile, shopId]);

  const isSuperAdmin = profile?.isSuperAdmin === true;
  const shop = findShop(shopId);

  function setShop(id) {
    rememberShop(id);
    setShopId(Number(id));
  }

  async function handleSignOut() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <ShopContext.Provider value={{ shop, setShop }}>
      <div className="min-h-full">
        <Sidebar
          open={menuOpen}
          onClose={() => setMenuOpen(false)}
          shopName={shop?.name ?? "Your shop"}
          business={shop ? businessOf(shop.id) : null}
          isAdmin={isSuperAdmin}
          shopId={shopId}
          onShopChange={setShop}
        />
        <div className="lg:pl-[248px]">
          <Topbar
            onMenu={() => setMenuOpen(true)}
            email={session?.user?.email}
            name={profile?.name}
            role={isSuperAdmin ? "Super admin" : "Cashier"}
            onSignOut={handleSignOut}
            online={online}
          />
          <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
        </div>
      </div>
    </ShopContext.Provider>
  );
}
