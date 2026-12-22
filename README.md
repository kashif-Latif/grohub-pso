# Grohub Solutions POS

The shop till for TopShop and Fashion Collection (Nimbus replacement).
Its own website, separate from Karkhana, on the **same Supabase database**,
so every sale, expense and closing is visible to Head Office in Karkhana
without any syncing.

Built with React + Vite + Tailwind. Plain JavaScript.

## What's in this version
Full shop POS admin, all screens live, on the same database as Karkhana:
- **Dashboard** — today's sales for the shop + (for admins) a live all-shops table.
- **New sale** — barcode scan / search, cart, discount, split payment, cash & change, printed receipt. Return mode too.
- **Shop sales** — every bill for a day, tap to reprint.
- **Shop stock** — live stock with search, value and minus-stock, plus corrections.
- **Receive / GRN** — stock in for own-stock shops, and receiving transfers from Head Office.
- **Send to shop** / **Transfers** — move stock between shops and receive it.
- **Products** — add and edit the shop's product list.
- **Stock ledger** — every movement (in, sale, transfer, correction).
- **Expenses**, **Day closing**, **Reports** (range totals, profit, daily chart, departments, top sellers).
Two sign-in modes (Shop and Admin), a branded loading screen, animations, and a layout that fits phone, tablet and till screens.

All writes go through the database's `pos_*` functions (the tables are read-only to
the browser), so nothing can be changed except through the same rules Karkhana uses.

## Update the live site
1. Unzip this project. GitHub does not unpack zips.
2. Open the POS repo on GitHub → **Add file → Upload files**, drag in everything
   from the unzipped folder (`src`, `public`, `package.json` and the rest), then **Commit changes**.
3. Vercel builds it by itself. When it is ready, refresh the till twice.

First time on a new Vercel account: **Add New → Project** → import the repo → **Deploy**.
No environment variables are needed.

## FBR
Settings are in **FBR** (admins only), one switch per shop: Off, Test or Live.
- Bills are sent by the Supabase Edge Function `pos-fbr`. Its secrets are
  `FBR_LIVE_TOKEN_<POS ID>` for each registered POS and `FBR_TEST_TOKEN` for Test mode.
  Never put these tokens in this project or on GitHub.
- Every product carries its own FBR (PCT) code, suggested from its name. Change it in **Products → Edit**.
- Stop billing in Nimbus at a shop before switching it to Live, or sales are reported twice.

## Run on your PC
```
npm install
copy .env.example .env.local   (then fill in VITE_SUPABASE_ANON_KEY)
npm run dev
```
Open http://localhost:5173

## Who can sign in
Any account that can sign in to Karkhana (Supabase Auth).
If an account has shops assigned in `pos_user_shops`, it can only open
those shops. An account with no shops assigned yet can open any shop
(setup phase).

## Folder layout
See `STRUCTURE.md`.
