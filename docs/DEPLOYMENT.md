# CI/CD & Cloud Deployment Guide

## 1. CI Pipeline (Already Enabled)
[`.github/workflows/ci.yml`](../.github/workflows/ci.yml) runs automatically on every push/PR to `Master` and `Test`:
- **`web/` job:** `npm ci` → `typecheck` → `vitest` unit tests (20 tests) → `vite build` → Playwright E2E (7 tests)
- **`backend/` job:** `npm install` → `typecheck` → `node:test` unit tests (3 tests)

---

## 2. Deploy Frontend PWA (`web/`) — Vercel (Recommended, Free HTTPS)
> Service Workers, Web Crypto, camera capture, and Android/iOS Home Screen install require **HTTPS**.

1. Go to https://vercel.com and sign in with GitHub.
2. Click **Add New → Project** and select **`DavidSanthiyagu/Rental-Management`**.
3. Configure:
   - **Root Directory:** `web`
   - **Framework Preset:** `Vite`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
4. Optional Environment Variable (once your backend is live):
   - `VITE_API_BASE_URL` = `https://your-backend-url.onrender.com`
5. Click **Deploy**.
   - Every push to **`Master`** will automatically deploy to production.
   - `web/vercel.json` is already configured for SPA routing and Service Worker cache headers.

*(Alternative: **Cloudflare Pages** — `Root Directory: web`, `Build command: npm run build`, `Output: dist`. `web/public/_headers` and `web/public/_redirects` are already included.)*

---

## 3. Deploy Backend API (`backend/`) + PostgreSQL
1. **Database:** Create a free PostgreSQL database on **Supabase** or **Neon** (copy the `DATABASE_URL`).
2. **Run migration once:**
   ```powershell
   cd backend
   Copy-Item .env.example .env
   # Paste your cloud DATABASE_URL into .env
   npm run db:migrate
   ```
3. **API Hosting (Render / Railway):**
   - **Root Directory:** `backend`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Environment Variables:**
     - `DATABASE_URL` = your PostgreSQL URL
     - `CORS_ORIGIN` = your deployed Vercel PWA URL (e.g., `https://rental-management.vercel.app`)
     - `JWT_SECRET` = strong random 32+ char string
     - `ENTITLEMENT_PRIVATE_KEY_PEM` / `ENTITLEMENT_PUBLIC_KEY_PEM` *(optional in dev; recommended fixed ECDSA P-256 keypair in prod)*
4. **Connect PWA to Backend:** Add `VITE_API_BASE_URL` in Vercel env vars and redeploy.

---

## 4. Install on Android / iOS
1. Open your deployed HTTPS URL in **Chrome (Android)** or **Safari (iOS)**.
2. Tap **Add to Home Screen / Install app**.
3. Test offline mode by enabling Airplane Mode — rentals, returns, reports, and backups continue working offline!
