# Configurable Policies & Section 9 Defaults

Per Requirements v6 (Section 9), subscription timings, pricing, and billing behaviors **must be configurable in platform admin settings—never hard-coded in app or backend logic**.

## 1. Configurable Subscription Parameters
All values below live in database configuration tables (`platform_config`, `plans`, `business_subscription_overrides`) and are delivered to devices inside the versioned entitlement payload.

| Policy Key | Scope | Example Initial Value | Notes |
|---|---|---|---|
| `default_currency` | Platform / Plan | Configurable (e.g., `INR`) | Supports multi-currency plans (`SUB-01`) |
| `default_trial_days` | Platform / Plan / Promo / Business | Configurable (e.g., `30` days) | Can be extended per business with reason & audit log |
| `grace_period_days` | Platform / Plan / Business | **Configurable** (no hard-coded constant) | Post-expiry window before new rentals are restricted |
| `offline_allowance_hours` | Platform / Plan / Business | Configurable (e.g., `72` hours) | Max time PWA trusts cached entitlement without sync |
| `offline_allowance_exceeded_action` | Platform / Plan | `warn_only` or `block_new_rentals` | Never blocks returns, history, export, or sync |
| `expiry_reminder_days` | Platform / Plan | Configurable list (e.g., `[7, 3, 1]`) | Controls simple Tamil reminders before expiry |
| `late_payment_policy` | Platform / Plan | Configurable (e.g., `grace_then_suspend`) | Governs overdue subscription invoices (`SUB-06`) |
| `suspension_reactivation_policy` | Platform / Plan | `auto_on_payment` / `manual_admin` | Always preserves data (`SUB-06`, `SUB-15`) |
| `upgrade_policy` | Platform / Plan | `immediate` or `next_cycle` | Preview impact before applying |
| `downgrade_policy` | Platform / Plan | `next_cycle` or `immediate` | Never deletes historical records |
| `proration_policy` | Platform / Plan | `none` / `daily_prorated` | Applied on upgrade/downgrade preview & invoice |
| `cancellation_policy` | Platform / Plan | `end_of_cycle` / `immediate` | Retains returns, export, sync |
| `refund_policy` | Platform / Plan | `manual_review` / `prorated` | Always recorded with receipt & immutable ledger |
| `tax_treatment` | Plan / Business | `exclusive` / `inclusive` / `exempt` | Finalize GST/tax invoice workflow before prod billing |
| `payment_gateway_mode` | Platform | `manual_only` (initial) | Gateway adapter interface for future Razorpay/Stripe |

## 2. Subscription Lifecycle States
- `trial` — Active free trial (per plan, promotion, or business override)
- `active` — Paid / complimentary / lifetime / negotiated active plan
- `grace` — Past `valid_until`, within configured `grace_period_days` (simple warning; operations allowed)
- `expired` — Past grace period (new rentals restricted; returns, history, backup, and sync remain open)
- `paused` — Temporarily paused by platform admin with reason & audit record
- `suspended` — Manually suspended by platform admin (non-destructive; data preserved)

## 3. Audit Requirements
Every policy, plan, override, or correction change creates an **immutable audit record** containing:
- `old_value` / `new_value` (JSON snapshot)
- `reason`
- `actor_id` and role
- `approved_by` (when delegation/override applies)
- `timestamp`
- `adjustment_ledger_id` (when financial values change)
