# Rental Management Platform

Tamil-first, photo-led, offline-first rental management **Progressive Web App (PWA)** — installable on Android, iOS, and desktop browsers from a single codebase.

## Structure
- [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) — PWA system architecture, pricing precedence, IndexedDB offline sync protocol, Web Crypto signed entitlements, and non-destructive subscription enforcement.
- [`docs/DATABASE_SCHEMA.md`](docs/DATABASE_SCHEMA.md) — Shared PostgreSQL (cloud) & IndexedDB (`Dexie`) (on-device) schema blueprint.
- [`docs/POLICIES_AND_CONFIG.md`](docs/POLICIES_AND_CONFIG.md) — Configurable Section 9 policy parameters (including configurable grace period and offline allowance action, never hard-coded).
- `web/` — *(Target)* Unified React + TypeScript + Vite PWA hosting the Tamil-first staff interface, owner portal, and platform admin console (role-gated routes, installable manifest, Workbox service worker):
  - **வாடகை கொடுத்தல்** (Give Rent)
  - **திரும்ப பெறுதல்** (Return)
  - **பாக்கி** (Pending)
  - **இன்றைய பணம்** (Today Money)
- `backend/` — *(Next phase)* Node.js + TypeScript (Fastify) + PostgreSQL sync & subscription API with Row-Level Security (RLS).
- [`mobile/`](mobile/) — *(Legacy prototype)* Earlier Flutter prototype kept temporarily for reference; superseded by the PWA.

## Planned Local Dev Setup (PWA)
```powershell
cd web
npm install
npm run dev
```
> Install the PWA on Android Chrome ("Add to Home Screen") or test offline mode in Chrome DevTools → Application → Service Workers / IndexedDB.
