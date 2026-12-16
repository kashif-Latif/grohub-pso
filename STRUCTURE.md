# Grohub Solutions POS — Project Structure

Upload these files so `package.json` sits at the top of the repo, with no extra folder around them.

```
grohub-pos  (repo root)
├── .env.example          Template for the 2 Supabase env variables (copy values into Vercel)
├── .gitignore            Keeps node_modules, dist and .env out of GitHub
├── README.md             Deploy steps
├── STRUCTURE.md          This file
├── index.html            Page shell, loads the Plus Jakarta Sans font
├── package.json          Dependencies and scripts (dev, build, preview)
├── package-lock.json     Exact dependency versions
├── postcss.config.js     Tailwind + autoprefixer
├── tailwind.config.js    The theme: colours, type scale, radius, shadows
├── vercel.json           SPA rewrite so refreshing /till does not 404
├── vite.config.js        Vite + React plugin
├── public/
│   └── favicon.svg       Barcode mark (orange gradient)
└── src/
    ├── main.jsx          App entry, wraps App in the router
    ├── App.jsx           Routes (/login, /till) and session handling
    ├── components/
    │   ├── AppShell.jsx     Frame for every signed-in screen: Sidebar + Topbar + content
    │   ├── Sidebar.jsx      Left menu (drawer on phones), shop badge at the bottom
    │   ├── Topbar.jsx       Date, online status, cashier, sign out
    │   ├── QuickAction.jsx  One tile on the home screen
    │   ├── BrandPanel.jsx   Sign-in brand panel: mirrored name + scanner beam + shards
    │   ├── ShopSelect.jsx   Shop dropdown grouped by TopShop / Fashion Collection / Office
    │   ├── Logo.jsx         Barcode mark + "Grohub POS"
    │   └── Icon.jsx         Inline stroke icons (no icon library)
    ├── config/
    │   ├── shops.js         The 9 shops and their branch ids — edit here to add or rename
    │   └── nav.js           Menu items and quick actions, with a `ready` flag per screen
    ├── lib/
    │   ├── supabase.js      Supabase client (reads the env variables)
    │   ├── auth.js          Sign in + shop access check (pos_user_shops), sign out
    │   ├── profile.js       Name and super-admin flag from app_users
    │   └── session.js       Remembers the last shop on this till
    ├── pages/
    │   ├── Login.jsx        Sign-in page — Shop mode and Admin mode
    │   └── Till.jsx         Home screen after sign-in
    └── styles/
        └── index.css        Shared classes: .card .field .label .btn-primary .btn-quiet .pill .eyebrow
```

## Theme ("Ember" — warm orange, liquid glass)

All in `tailwind.config.js`. Screens use these names, never raw hex or pixel sizes.

| Token | Value | Use |
|---|---|---|
| `counter` | `#1A1210` | Warm near-black: sign-in brand panel, sidebar badge, avatar |
| `signal` / `signal-bright` / `signal-soft` | `#D9480F` / `#F97316` / `#FDEBDD` | Orange: primary buttons, active menu item, tints |
| `marigold` | `#FFA63D` | Warm highlight on dark (the "POS" accent, scanner beam) |
| `paper` | `#F7F5F2` | Warm near-white page background |
| `ink` / `mist` / `line` | `#1D1613` / `#6B625C` / `#E8E2DB` | Text, secondary text, borders |
| `ok` / `ok-soft` | `#15803D` / `#E3F4EA` | Online and Ready tags |
| `danger` | `#B42318` | Voids, errors |
| `tint-*` | mint, amber, sky, rose, violet, sand | Quick-action tiles |

Surfaces are **liquid glass**: `.card` is translucent + frosted (`backdrop-blur`)
with a glossy top edge, floating over a warm **aurora** (`.aurora` in `AppShell`
drifts three orange/amber `.blob`s). `.facet` adds a sheen to coloured chips; the
sign-in wordmark uses a warm gradient with a `.shards` light behind it. All CSS,
GPU-only, frozen under `prefers-reduced-motion`.

Type scale: `text-xs` 12, `text-sm` 13, `text-base` 14, `text-md` 16, `text-lg` 18,
`text-xl` 22, `text-2xl` 26, `text-3xl` 32. Controls are 44px high (`.field`, `.btn-*`).

The sign-in wordmark is the one exception: `.wordmark` in `index.css` sizes itself
from the panel width (`clamp(2.25rem, 12.5cqw, 5.5rem)`), so it scales with the
screen and never overflows. Its animations (word rise, mirror, scanner beam) are
also in `index.css` and switch off for people who ask for reduced motion.

## Two sign-in modes

The login screen has a **Shop sign-in / Admin** toggle (`src/pages/Login.jsx`):

- **Shop sign-in** — pick the shop, then email + password. `signInToShop` checks
  the account may open that shop (`pos_user_shops`), unless it's a super admin.
- **Admin** — email + password only, no shop. `signInAsAdmin` requires
  `is_super_admin`; anyone else is signed straight back out.

After sign-in a cashier is fixed to their shop; a super admin lands on Head
Office and gets a **shop switcher** in the sidebar footer to view any shop. The
current shop lives in `src/lib/shopContext.js` and is provided by `AppShell`.

## Who is a super admin

Same accounts as Karkhana. `src/lib/profile.js` reads the signed-in person's own
`app_users` row; `is_super_admin = true` may open any shop and shows as
"Super admin" in the top bar. Nothing is stored in the POS itself.

## Adding a screen

1. Create `src/pages/Sale.jsx` and wrap its content in `<AppShell session={session}>`.
2. Add the route in `src/App.jsx` (e.g. `/till/sale`).
3. In `src/config/nav.js` set `ready: true` on that item (menu and quick action).

Parts shared between screens go in `src/components/`, database calls in `src/lib/`.

## Vercel settings

- Framework Preset: Vite
- Root Directory: leave empty (files are at the repo root)
- Environment Variables: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
- Never upload a real `.env` file to GitHub


---

## v5 — full POS (data-driven)

Backend is RPC-first: every `pos_*` table is read-only to the signed-in user and
every change goes through a SECURITY DEFINER function. `src/lib/pos.js` is the one
place that calls them.

New lib:
- `lib/pos.js` — every backend call (sale, GRN, transfer, expense, close, reports, catalog…).
- `lib/appContext.js` — `useApp()`: session, profile, current shop, shop list, isAdmin.
- `lib/useAsync.js` — load/loading/error/reload, ignores stale shop switches.
- `lib/format.js` — Rs / short Rs / qty / dates.  `lib/receipt.js` — printable receipt.

New components:
- `AppShell` loads the shops (`pos_my_shops`) and renders the menu, bar and the active
  page via `<Outlet/>`.  `Loader` (branded splash + skeletons), `Toast`, `Modal`,
  `LineBuilder` (scan/search item picker), `ui.jsx` (Card, Stat, Pill, PageHead…).

Pages (`src/pages/`): Dashboard, Sale, Sales, Stock, Receive, SendStock, Transfers,
Products, Ledger, Expenses, DayClose, Reports — plus Login.

Add a screen: create the page (use `useApp()` + `lib/pos.js`), add its `<Route>` in
`App.jsx`, and a menu item in `src/config/nav.js`.

---

## v8 — liquid glass + smart search

**Liquid glass.** `.card` is now frosted translucent glass (`backdrop-blur`, glossy
top edge). Behind every signed-in screen an **aurora** (`AppShell` renders
`.aurora` with three drifting `.blob`s) gives the glass real colour to refract.
Sidebar, top bar and modals are translucent too. All GPU-only, no libraries;
frozen under `prefers-reduced-motion`.

**Smart till search** (`src/lib/search.js`). Typo-tolerant search by barcode
**number** or **name**: a trigram inverted index (built once per catalog) plus a
Dice-similarity score, so "libngli" finds "LIANGLI 100" and "devloper" finds the
developer items. `searchProducts(index, query)` powers the search box in `Sale.jsx`
and `LineBuilder.jsx`; `suggest(index, code)` drives the **"Did you mean…"** row
shown when a scanned/typed code isn't an exact barcode. No backend change — it runs
over the catalog the till already loads.
