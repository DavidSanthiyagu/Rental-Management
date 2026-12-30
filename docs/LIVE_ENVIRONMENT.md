# Live Cloud Environment & Deployment Reference

> **Security note:** Never commit secrets (`DATABASE_URL`, `JWT_SECRET`, or private PEM keys) to this file or Git. All secrets live only in **Render Environment Variables** and your local gitignored `backend/.env`.

---

## 1. Live Services Overview

| Layer | Provider | Project / Service Name | Live URL / Identifier | Plan |
|---|---|---|---|---|
| **Frontend PWA** | Cloudflare Pages | `vadakai-app` | https://vadakai-app.pages.dev | Free (commercial allowed, unlimited bandwidth) |
| **Backend API** | Render | `Rental-Management` | https://rental-management-hyou.onrender.com | Free (auto-sleeps after ~15 min idle) |
| **Database** | Neon PostgreSQL | `vadakai-db` | Project ID: `shy-haze-45490126`<br>Org ID: `org-square-cell-69631535` | Free (serverless Postgres + RLS) |
| **Source & CI/CD** | GitHub Actions | `DavidSanthiyagu/Rental-Management` | [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) | Free |

---

## 2. Quick Health Verification

- **Backend API & Database:**  
  https://rental-management-hyou.onrender.com/health  
  Expected response:
  ```json
  {"status":"ok","db":"connected","serverTime":"..."}
  ```
- **ECDSA P-256 Public Key (for offline entitlement verification):**  
  https://rental-management-hyou.onrender.com/entitlements/public-key
- **PWA Frontend:**  
  https://vadakai-app.pages.dev

---

## 3. Configuration Summary (No Secrets)

### Cloudflare Pages (`vadakai-app`)
- **Production branch:** `Master`
- **Root directory:** `web`
- **Framework preset:** `None`
- **Build command:** `npm run build`
- **Build output directory:** `dist`
- **Environment variable:**
  - `VITE_API_BASE_URL` = `https://rental-management-hyou.onrender.com`
- **SPA & PWA headers:** [`web/public/_headers`](../web/public/_headers), [`web/public/_redirects`](../web/public/_redirects)

### Render (`Rental-Management`)
- **Branch:** `Master`
- **Root directory:** `backend`
- **Runtime:** `Node`
- **Build command:** `npm install && npm run build`
- **Start command:** `npm start`
- **Environment variables (values stored in Render only):**
  - `DATABASE_URL` *(from Neon `vadakai-db`)*
  - `CORS_ORIGIN` = `https://vadakai-app.pages.dev`
  - `JWT_SECRET` *(44-char random Base64 secret)*
  - `ENTITLEMENT_PRIVATE_KEY_PEM` / `ENTITLEMENT_PUBLIC_KEY_PEM` *(optional in dev; recommended fixed P-256 keypair before production billing)*

### Neon PostgreSQL (`vadakai-db`)
- **Schema migration file:** [`backend/db/001_schema.sql`](../backend/db/001_schema.sql)
- **RLS isolation:** Enabled on all multi-tenant tables via `app.current_business_id`.
- **Re-run migration locally (when schema changes):**
  ```powershell
  cd "d:\Git Repos\Rental-Management\backend"
  npm run db:migrate
  ```

---

## 4. Automated Testing & CI/CD

Every push/PR to `Master` or `Test` runs:
- **`web/`:** `npm ci` → `typecheck` → Vitest unit tests (20 tests) → `vite build` → Playwright E2E (7 tests)
- **`backend/`:** `npm install` → `typecheck` → `node:test` unit tests (3 tests)

To push & merge from a feature branch:
```powershell
cd "d:\Git Repos\Rental-Management"
.\scripts\commit-and-merge.ps1 -CommitMessage "Your message"
```

---

## 5. Housekeeping Notes
- Old unused Cloudflare Worker (`rental-management`) and old Pages project (`rental-management-4p9.pages.dev`) can be deleted from the Cloudflare dashboard anytime.
- Rename/delete backup repo `Rental-Management-old` on GitHub once no longer needed.
