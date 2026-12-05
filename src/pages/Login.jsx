import { useState } from "react";
import { useNavigate } from "react-router-dom";
import BrandPanel from "../components/BrandPanel";
import ShopSelect from "../components/ShopSelect";
import { isConfigured } from "../lib/supabase";
import { signInToShop } from "../lib/auth";
import { lastShop, rememberShop } from "../lib/session";

export default function Login() {
  const navigate = useNavigate();
  const [shopId, setShopId] = useState(() => lastShop()?.id?.toString() ?? "");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");
    if (!shopId) return setError("Choose your shop first.");
    if (!email.trim()) return setError("Enter your email.");
    if (!password) return setError("Enter your password.");

    setBusy(true);
    const result = await signInToShop({ email, password, shopId });
    setBusy(false);

    if (!result.ok) return setError(result.message);
    rememberShop(shopId);
    navigate("/till", { replace: true });
  }

  return (
    <main className="grid min-h-full lg:grid-cols-[minmax(0,1.35fr)_minmax(420px,1fr)]">
      <BrandPanel />

      <section className="flex items-center justify-center px-6 py-10 sm:px-10 lg:px-14">
        <div className="w-full max-w-[400px]">
          <h2 className="text-[28px] font-extrabold leading-tight tracking-[-0.02em] text-ink">Sign in to your shop</h2>
          <p className="mt-2 text-[15px] leading-relaxed text-mist">Use the email and password Head Office gave you.</p>

          {!isConfigured && (
            <div role="alert" className="mt-6 rounded-[10px] border border-danger/30 bg-danger/5 px-4 py-3 text-[14px] leading-relaxed text-danger">
              This site isn't connected to the database yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Vercel, then redeploy.
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="shop" className="mb-2 block text-[14px] font-semibold text-ink">
                Shop
              </label>
              <ShopSelect value={shopId} onChange={setShopId} disabled={busy} />
            </div>

            <div>
              <label htmlFor="email" className="mb-2 block text-[14px] font-semibold text-ink">
                Email
              </label>
              <input
                id="email"
                type="email"
                inputMode="email"
                autoComplete="username"
                placeholder="name@grohubsolutions.com"
                className="field"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={busy}
                required
              />
            </div>

            <div>
              <label htmlFor="password" className="mb-2 block text-[14px] font-semibold text-ink">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="field pr-20"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="focus-ring absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-3 py-1.5 text-[13px] font-semibold text-signal hover:bg-signal/10"
                  aria-pressed={showPassword}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-[10px] bg-danger/[0.07] px-4 py-3 text-[14px] leading-relaxed text-danger">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy || !isConfigured}
              className="focus-ring w-full rounded-[12px] bg-marigold px-5 py-4 text-[16px] font-extrabold text-counter transition-[transform,filter] hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="mt-8 text-[14px] leading-relaxed text-mist">
            Forgot your password? Ask Head Office to reset it.
          </p>
        </div>
      </section>
    </main>
  );
}
