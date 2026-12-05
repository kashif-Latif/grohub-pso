import AppShell from "../components/AppShell";
import Icon from "../components/Icon";
import QuickAction from "../components/QuickAction";
import { QUICK_ACTIONS } from "../config/nav";
import { businessOf } from "../config/shops";
import { useShop } from "../lib/shopContext";

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function Row({ icon, label, value }) {
  return (
    <div className="flex items-center gap-3 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-paper text-mist">
        <Icon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <div className="min-w-0">
        <p className="text-xs text-mist">{label}</p>
        <p className="truncate text-base font-semibold text-ink">{value}</p>
      </div>
    </div>
  );
}

/**
 * Home screen after sign-in. Shows the shop, the quick actions and what is
 * built so far. No sales figures are shown until the sale screen writes real ones.
 */
function Home({ session }) {
  const { shop } = useShop();
  const signedInAt = session?.user?.last_sign_in_at
    ? new Date(session.user.last_sign_in_at).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })
    : "—";

  return (
    <>
      <div className="rise">
        <p className="text-sm font-semibold text-signal">{greeting()}</p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-[-0.02em] text-ink">{shop?.name ?? "Your shop"}</h1>
      </div>

      <section className="mt-7" aria-labelledby="quick-actions">
        <h2 id="quick-actions" className="text-lg font-bold text-ink">
          Quick actions
        </h2>
        <p className="text-sm text-mist">Jump straight to what the counter needs.</p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-6">
          {QUICK_ACTIONS.map((a) => (
            <QuickAction key={a.key} action={a} />
          ))}
        </div>
      </section>

      <div className="mt-7 grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="card p-5 sm:p-6" aria-labelledby="build-status">
          <h2 id="build-status" className="text-lg font-bold text-ink">
            Setting up this till
          </h2>
          <p className="mt-1 text-sm text-mist">Sign-in works. The counter screens are being built and will open from here.</p>
          <ul className="mt-4 divide-y divide-line">
            <li className="flex items-center justify-between gap-3 py-3">
              <span className="text-base font-medium text-ink">Sign in and shop access</span>
              <span className="pill bg-ok-soft text-ok">Ready</span>
            </li>
            {QUICK_ACTIONS.map((a) => (
              <li key={a.key} className="flex items-center justify-between gap-3 py-3">
                <span className="text-base font-medium text-ink">{a.title}</span>
                <span className={`pill ${a.ready ? "bg-ok-soft text-ok" : "bg-paper text-mist"}`}>{a.ready ? "Ready" : "Soon"}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card h-fit p-5 sm:p-6" aria-labelledby="this-till">
          <h2 id="this-till" className="text-lg font-bold text-ink">
            This till
          </h2>
          <div className="mt-2 divide-y divide-line">
            <Row icon="store" label="Shop" value={shop?.name ?? "Not chosen"} />
            <Row icon="box" label="Business" value={(shop && businessOf(shop.id)) ?? "—"} />
            <Row icon="user" label="Cashier" value={session?.user?.email ?? "—"} />
            <Row icon="clock" label="Signed in at" value={signedInAt} />
          </div>
        </section>
      </div>
    </>
  );
}

export default function Till({ session }) {
  return (
    <AppShell session={session}>
      <Home session={session} />
    </AppShell>
  );
}
