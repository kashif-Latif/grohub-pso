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

## Deploy on Vercel (first time)
1. Put this folder in a **new GitHub repo**, e.g. `grohub-pos`.
2. Vercel → **Add New → Project** → import that repo.
   Framework is detected as **Vite**; leave build settings as they are.
3. Before clicking Deploy, open **Environment Variables** and add:
   | Name | Value |
   |---|---|
   | `VITE_SUPABASE_URL` | `https://ozkhkhlwjblzgwmjbdde.supabase.co` |
   | `VITE_SUPABASE_ANON_KEY` | the same value as `NEXT_PUBLIC_SUPABASE_ANON_KEY` in the Karkhana Vercel project (or Supabase → Project Settings → API → anon public) |
4. Click **Deploy**.
5. Optional: Settings → Domains → add e.g. `pos.yourdomain.com`.

The anon key is meant to be public. The database rules (RLS) protect the data.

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
