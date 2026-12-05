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
    <main className="grid min-h-full lg:grid-cols-[minmax(0,1.15fr)_minmax(440px,1fr)]">
      <BrandPanel />

      <section className="flex items-center justify-center px-5 py-8 sm:px-10 lg:py-10">
        <div className="w-full max-w-[380px]">
          <h2 className="rise text-xl font-extrabold tracking-[-0.01em] text-ink sm:text-2xl" style={{ "--i": 2 }}>
            Sign in to your shop
          </h2>
          <p className="rise mt-1.5 text-base text-mist" style={{ "--i": 3 }}>
            Use the email and password Head Office gave you.
          </p>

          {!isConfigured && (
            <div role="alert" className="mt-5 rounded-control border border-danger/25 bg-danger/5 px-3.5 py-3 text-sm text-danger">
              This site isn't connected to the database yet. Add <b className="font-semibold">VITE_SUPABASE_URL</b> and{" "}
              <b className="font-semibold">VITE_SUPABASE_ANON_KEY</b> in Vercel, then redeploy.
            </div>
          )}

          <form onSubmit={handleSubmit} className="rise mt-6 space-y-4" style={{ "--i": 5 }} noValidate>
            <div>
              <label htmlFor="shop" className="label">
                Shop
              </label>
              <ShopSelect value={shopId} onChange={setShopId} disabled={busy} />
            </div>

            <div>
              <label htmlFor="email" className="label">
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
              <label htmlFor="password" className="label">
                Password
              </label>
              <div className="relative">
                <input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  className="field pr-16"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={busy}
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="focus-ring absolute right-1.5 top-1/2 h-8 -translate-y-1/2 rounded-lg px-2.5 text-sm font-semibold text-signal hover:bg-signal-soft"
                  aria-pressed={showPassword}
                >
                  {showPassword ? "Hide" : "Show"}
                </button>
              </div>
            </div>

            {error && (
              <p role="alert" className="rounded-control bg-danger/[0.07] px-3.5 py-2.5 text-sm text-danger">
                {error}
              </p>
            )}

            <button type="submit" disabled={busy || !isConfigured} className="btn-primary focus-ring w-full">
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="rise mt-6 text-sm text-mist" style={{ "--i": 7 }}>
            Forgot your password? Ask Head Office to reset it.
          </p>
        </div>
      </section>
    </main>
  );
}
