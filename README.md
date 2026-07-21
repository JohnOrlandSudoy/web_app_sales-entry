# Sales Entry — Web App

Responsive React web app mirroring the JC3248 (`platformio_jc3248`) daily sales desk flow: PIN lock, sales entry, cash reconcile, weekly history, settings, and invoice CSV/email.

## Run

```bash
cd webapp_salesEntry
npm install
npm run dev
```

Open **http://localhost:5174**

## Build

```bash
npm run build
npm run preview
```

## Defaults

| Item | Value |
|------|--------|
| System PIN | `1234` |
| Master PIN | `9999` |
| Sample staff | John, Howard |

Data is stored in **browser localStorage** (`se_web_v1_*`).

## Flow (same as device)

1. Unlock with system PIN  
2. **Sales** — barcode → price → add items → review & close (manual total must match)  
3. **Dash** — cash reconcile per salesman  
4. **Email** (master PIN) — preview pending → SMTP + CSV attachment (same as device)  
5. **Settings** (master PIN) — Invoice / People / Device tabs  

## Invoice email (device parity)

Same as JC3248: Settings hold **sender**, **recipient**, and **Gmail App Password**; Send attaches `daily_sales.csv` over SMTP (free Gmail — no paid mail API).

- **Local:** `npm run dev` — Vite serves `/api/send-invoice` (no separate `npm run server` needed)
- **Production (Vercel):** serverless `api/send-invoice.js` on the same deploy

After code changes, **redeploy** so the live site gets the API route.

## Deploy on Vercel

The app lives in **`webapp_salesEntry/`** (not the repo root). A 404 usually means Vercel built the wrong folder.

### Option A — Root Directory (recommended)

1. Vercel → Project → **Settings → General → Root Directory**
2. Set to: `webapp_salesEntry`
3. Framework: **Vite**
4. Build Command: `npm run build`
5. Output Directory: `dist`
6. **Redeploy**

### Option B — Deploy whole repo

Root `vercel.json` already points install/build/output to `webapp_salesEntry`. Push and redeploy.

### After deploy

1. Push/redeploy so **`/api/send-invoice`** exists (test: open `https://YOUR-APP.vercel.app/api/send-invoice` — should return JSON `ok: true`)
2. Vercel → Project → **Settings → Environment Variables**: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
3. Prefer **Root Directory** = `webapp_salesEntry` (Option A) so the API routes deploy with the app
4. Hard refresh the live URL

Default PINs after seed: system `1234`, master `9999`.

## Supabase setup (multi-store, manager sign-in)

Device keeps data on **SD card**. This web app keeps data on **Supabase** (secured with Auth + RLS).

### Locked decisions

| Item | Choice |
|------|--------|
| Stores | Multi-store |
| Login | Manager only — **sign-in**, no sign-up UI |
| Desk locks | System + master PIN kept (hashed in DB) |
| Invoice | SMTP + CSV via Vercel `/api` + Gmail App Password (free) |

### 1. Create project

1. New Supabase project  
2. **Authentication → Providers → Email** enabled  
3. Disable public sign-ups if available (or just never expose a sign-up page — we already don’t)  
4. **Authentication → Users → Add user** (manager email + password)

### 2. Run SQL

Open **SQL Editor** → paste and run:

`webapp_salesEntry/supabase/schema.sql`

If unlock shows `function crypt(text, text) does not exist`, run also:

`webapp_salesEntry/supabase/fix_pgcrypto.sql`

For per-promo codes on existing DBs, also run:

`webapp_salesEntry/supabase/migrate_employee_promo_code.sql`

For SMTP App Password (device-parity email), also run:

`webapp_salesEntry/supabase/migrate_smtp_app_password.sql`

**Codes:** Store code = general (Invoice). Promo code = per salesman (People). CSV columns: `StoreCode`, `PromoCode`.

### 3. Seed a store (edit UUID)

After creating the Auth user, copy their **User UID**, then run the commented `do $$ ... $$` block at the bottom of `schema.sql` (replace `USER_UUID_HERE`).

Default PINs after seed: system `1234`, master `9999`.

### 4. Env

```bash
cp .env.example .env
```

Fill from **Project Settings → API**:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY` (anon/public — never service role)

### 5. Run

```bash
npm install
npm run dev
```

Sign in → pick store → system PIN → desk app.

### Security notes

- RLS: managers only see stores in `store_members`  
- PIN verify / change via `verify_store_pin` / `set_store_pins` (bcrypt)  
- No service role key in the frontend  
- Add more stores/managers with SQL inserts into `stores` + `store_members` + `store_settings` + `employees`

## Barcode scanner (USB / Bluetooth)

Scanner acts like a **keyboard** on phone and PC — no on-screen keypad, no GM65 programming for the web app.

1. **Sales** — scan barcode → type price → pick **0% / 10% / 20%** discount → Add item  
2. **Dash** — scan jumps to Sales; type cash amount on keyboard for reconcile  

## Discount

Same as JC3248 desk: **0%**, **10%**, or **20%** per line. Line total = price × (1 − discount/100).



