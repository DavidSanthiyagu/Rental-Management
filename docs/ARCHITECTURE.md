# Rental Management Platform — Architecture & Design (v6, PWA)

## 1. Goals
- **Ultra-simple, Tamil-first, photo-led Progressive Web App (PWA)** designed for low-literacy staff on budget Android phones (installable to home screen, works on iOS Safari & desktop browsers from a single codebase).
- **Offline-first** operation with no local router required: each device stores data locally in **IndexedDB** (via `Dexie`), caches the app shell via a **Service Worker** (`Workbox`), and pushes changes through a durable, idempotent sync queue.
- **Multi-business, multi-branch, mixed-goods** rental platform with strict tenant isolation (`business_id`).
- **Fully configurable subscriptions** (`SUB-01`–`SUB-18`), including configurable grace periods, offline entitlement allowances, and non-destructive expiry enforcement.

## 2. Repository Structure
```text
Rental-Management/
├── docs/                  # Architecture, DB schemas, sync protocol, configurable policies
├── web/                   # (Target) React + TypeScript + Vite PWA (Staff, Owner, Platform Admin)
│   ├── public/            # Web App Manifest, icons, splash assets
│   └── src/
│       ├── core/          # Theme, Tamil i18n, IndexedDB (Dexie), pricing engine, sync, entitlements, Web Crypto
│       ├── features/      # Staff PWA: Give Rent (வாடகை கொடுத்தல்), Return (திரும்ப பெறுதல்), Pending (பாக்கி), Today Money (இன்றைய பணம்)
│       ├── owner/         # Business Owner portal (branches, stock allocations, pricing, staff RBAC, corrections, conflicts, reports)
│       └── admin/         # Platform Admin portal (Plans, Businesses, Promotions, Payments, Reports, Audit)
├── backend/               # (Next phase) Node.js + TypeScript (Fastify) + PostgreSQL sync & billing API
└── mobile/                # (Legacy) Earlier Flutter prototype kept temporarily for reference
```

## 3. Core Tamil Staff Labels
| Action | Tamil Label | Color Cue | Purpose |
|---|---|---|---|
| Give Rent | **வாடகை கொடுத்தல்** | Green | Select product photo, qty, hourly/daily mode, customer phone/photo, deposit, save offline |
| Return | **திரும்ப பெறுதல்** | Blue | Pick active rental, full/partial return, optional damage photo, fee/refund settlement |
| Pending | **பாக்கி** | Amber / Red | Visual list of active & overdue rentals with color-coded due status |
| Today Money | **இன்றைய பணம்** | Teal | Today's cash/UPI collected, deposits, refunds, and remaining balance |

## 4. Pricing Precedence Rule
Agreed rates and rules are **snapshotted at checkout** so later price or plan changes never retroactively alter historical rentals.

Precedence (highest to lowest):
1. `branch_product_override` (specific product in a specific branch)
2. `global_product_override` (specific product across the business)
3. `branch_default` (default rate rule for the branch)
4. `business_default` (default rate rule for the business)

Modes (`hourly`, `daily`) and **all rate rules** (base rate, minimum charge, overdue fee, deposit rule) can be overridden at any level above—not just the unit rate.

## 5. Offline-First & Multi-Phone Sync Protocol (PWA)
- **Local DB + Durable Outbox (IndexedDB)**: Every write (rental, partial return, payment, damage, stock adjustment) commits atomically in an IndexedDB transaction alongside a `sync_outbox` record carrying a client-generated UUID `operation_id`. Payments are queued with their own unique `operation_id` so retries are individually idempotent.
- **Service Worker & Sync Triggers**: Workbox caches the app shell, fonts, and icons for instant offline launch. Sync drains on `online` events, app launch/visibility change, manual sync button, and Background Sync API where supported (falling back to in-app triggers on iOS Safari).
- **Persistent Storage**: Call `navigator.storage.persist()` on install/login so the browser does not evict IndexedDB data or unsynced outbox items under storage pressure.
- **Photo Capture & Media Queue**: Staff capture customer/damage photos via the Web Camera API (`<input type="file" accept="image/*" capture="environment">`). Images are compressed to WebP/JPEG on-device, stored as blobs in `media_blobs` (IndexedDB), and uploaded separately after sync reconnects.
- **Idempotency**: Backend records processed `operation_id`s per device/tenant so retries never create duplicate rentals or payments.
- **Exclusive Preallocated Inventory**: Each device in a branch receives an exclusive offline allocation (`allocated_qty`, `used_qty`) per product. Staff cannot allocate beyond their device's remaining offline quota without cloud acknowledgement/transfer.
- **Conflict Handling**: Conflicting updates are **never silently overwritten**. The server returns a conflict envelope, stores an exception record for owner review, and marks the local record `conflict_pending_review`.
- **Staleness Indicators**: Owner and platform dashboards display `last_successful_sync_at` and clearly label stale cloud data / offline devices. Platform totals include only confirmed synced data.

## 6. Offline-Safe Subscription Enforcement (`SUB-01`–`SUB-18`)
- **Signed Entitlement Token**: Devices cache a server-issued signed token verified locally using the **Web Crypto API** (ECDSA P-256 or Ed25519 where supported, with a server-provided public key bundled securely). Payload includes:
  - `plan_id`, `plan_version`, `status` (`trial`, `active`, `grace`, `expired`, `suspended`, `paused`)
  - `limits` (max branches, staff accounts, devices, products, reports, feature flags, support tier)
  - `valid_until`, `offline_allowance_hours`, `grace_period_days`, `issued_at`, `server_seq`
- **Clock-Tampering Guard**: Because browsers lack a persistent monotonic clock across reloads, the PWA persists `max_seen_timestamp` in IndexedDB on every launch and transaction. If the device clock jumps backward beyond tolerance, the app flags `clock_suspect` and enforces conservative checks until the next authoritative server sync.
- **Offline Allowance Handling**: When `now - last_verified_at > offline_allowance_hours`, behavior follows the configured `offline_allowance_exceeded_action` policy (e.g., `warn_only` or `block_new_rentals`)—never hard-coded.
- **Non-Destructive Expiry**:
  - During **Grace Period** (configurable per plan/business, **never hard-coded**): full usage with a simple, non-technical Tamil reminder banner.
  - After **Grace Expiry**: block **new rentals** only (`வாடகை கொடுத்தல்` shows a simple contact-owner notice). **Always allow** returns (`திரும்ப பெறுதல்`), viewing pending items/history, data export/backup, and syncing previously saved transactions.
- **Server Authority**: On reconnection, server-issued `plan_version` and `server_seq` always win; conflicts raise owner/admin alerts.

## 7. Security & Privacy Boundaries
- Strict tenant isolation by `business_id` (PostgreSQL Row-Level Security in backend).
- RBAC + per-employee overrides + branch scoping + optional monetary limits.
- Platform admins see operational metadata only (businesses, branches, devices, sync failures, app versions, subscriptions); customer/transaction details are hidden unless a time-limited, audited `support_access_grant` is active and checked by backend middleware.
- **PWA Security Hygiene**: Short-lived access tokens, refresh tokens in `HttpOnly; Secure; SameSite` cookies (avoiding sensitive secrets in `localStorage`), HTTPS-only deployment (required for Service Workers & Web Crypto), and explicit logout data-handling warning when unsynced outbox items exist.
