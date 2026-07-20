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
4. **Email** (master PIN) — preview pending invoice → send (CSV + mailto if no `/api/send-invoice`)  
5. **Settings** (master PIN) — Invoice / People / Device tabs  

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

Open the new deployment URL (hard refresh). Default PINs: system `1234`, master `9999`.

## Barcode scanner (USB / Bluetooth)

Most handheld scanners work as a **keyboard**: they type the code then press Enter.

1. Open **Sales**
2. Click / tap the **Barcode** field (it auto-focuses)
3. Scan — the code appears, then focus moves to **Price**
4. Enter price on the keypad → **Add item**

Works even if focus is on the keypad/buttons (HID burst capture). Use keyboard (HID) mode on the scanner — not serial/COM-only mode.

