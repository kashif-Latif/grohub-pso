import { useNavigate } from "react-router-dom";
import { signOut } from "../lib/auth";
import { lastShop } from "../lib/session";

/** Placeholder after sign-in. The sale, expense and closing screens come next. */
export default function Till({ session }) {
  const navigate = useNavigate();
  const shop = lastShop();

  async function handleSignOut() {
    await signOut();
    navigate("/login", { replace: true });
  }

  return (
    <main className="flex min-h-full items-center justify-center bg-paper px-6">
      <div className="w-full max-w-[460px] rounded-[16px] border border-line bg-white p-8">
        <p className="text-[14px] text-mist">Signed in to</p>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-[-0.02em] text-ink">{shop?.name ?? "your shop"}</h1>
        <p className="mt-1 text-[15px] text-mist">{session?.user?.email}</p>
        <p className="mt-6 text-[15px] leading-relaxed text-ink">
          The sale, expense and closing screens are being built. This page will open the till once they're ready.
        </p>
        <button
          type="button"
          onClick={handleSignOut}
          className="focus-ring mt-8 rounded-[10px] border border-line px-5 py-3 text-[15px] font-semibold text-ink hover:bg-paper"
        >
          Sign out
        </button>
      </div>
    </main>
  );
}
