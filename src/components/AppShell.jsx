import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { signOut } from "../lib/auth";
import { lastShop } from "../lib/session";
import { fetchProfile } from "../lib/profile";
import { businessOf } from "../config/shops";
import Sidebar from "./Sidebar";
import Topbar from "./Topbar";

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
 * The frame every signed-in screen sits in: menu on the left, bar on top,
 * the screen itself as `children`. New screens only supply their content.
 */
export default function AppShell({ session, children }) {
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const online = useOnline();
  const shop = lastShop();
  const [profile, setProfile] = useState(null);
  const userId = session?.user?.id;

  useEffect(() => {
    let alive = true;
    fetchProfile(userId).then((p) => alive && setProfile(p));
    return () => {
      alive = false;
    };
  }, [userId]);

  async function handleSignOut() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <div className="min-h-full">
      <Sidebar
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        shopName={shop?.name ?? "Your shop"}
        business={shop ? businessOf(shop.id) : null}
      />
      <div className="lg:pl-[248px]">
        <Topbar onMenu={() => setMenuOpen(true)} email={session?.user?.email}
          name={profile?.name}
          role={profile?.isSuperAdmin ? "Super admin" : "Cashier"}
          onSignOut={handleSignOut} online={online} />
        <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:py-8">{children}</main>
      </div>
    </div>
  );
}
