# Database Schema Blueprint (PostgreSQL + IndexedDB / Dexie)

This document maps the shared data model between **PostgreSQL** (cloud source of truth) and **IndexedDB via `Dexie`** (on-device offline cache for the PWA).

## 1. Multi-Tenant & Identity Tables
- `businesses`: `id`, `name`, `default_currency`, `default_language` (`ta`), `default_hourly_rate`, `default_daily_rate`, `status`, `created_at`
- `branches`: `id`, `business_id`, `name`, `address`, `default_hourly_rate`, `default_daily_rate`, `status`
- `users`: `id`, `business_id`, `role` (`platform_admin` | `owner` | `staff`), `name`, `phone`, `pin_hash`, `preferred_lang` (`ta`), `status`
- `user_permissions`: `user_id`, `branch_id`, `can_give_rent`, `can_return`, `can_correct_order`, `max_correction_amount`, `overrides_json`
- `devices`: `id`, `business_id`, `branch_id`, `device_label`, `app_version`, `last_sync_at`, `last_seen_at`, `is_active`

## 2. Catalog, Pricing & Preallocated Offline Inventory
- `categories`: `id`, `business_id`, `name_ta`, `name_en`, `icon_key`, `photo_url`, `sort_order`
- `products`: `id`, `business_id`, `category_id`, `name_ta`, `name_en`, `unit_ta`, `photo_url`, `default_deposit`, `default_rental_mode` (`hourly` | `daily`), `global_hourly_rate`, `global_daily_rate`, `overdue_rate_per_unit`, `is_active`
- `branch_product_overrides`: `id`, `business_id`, `branch_id`, `product_id`, `rental_mode`, `hourly_rate`, `daily_rate`, `min_charge`, `deposit`, `overdue_rate_per_unit`
- `branch_stock`: `id`, `business_id`, `branch_id`, `product_id`, `total_qty`, `damaged_qty`, `updated_at`
- `device_stock_allocations`: `id`, `business_id`, `branch_id`, `device_id`, `product_id`, `allocated_qty`, `used_qty`, `allocation_version`, `updated_at`
  - **Invariant**: Sum of `allocated_qty` across active devices in a branch ≤ available `branch_stock.total_qty - damaged_qty`.

## 3. Core Rental Transactions & Adjustment Ledger
- `customers`: `id`, `business_id`, `name`, `phone`, `photo_url`, `created_at`
- `rentals`:
  - `id` (client UUID), `business_id`, `branch_id`, `device_id`, `staff_id`, `customer_id`
  - `status` (`active` | `partial_return` | `returned` | `overdue` | `cancelled`)
  - `rental_mode_default` (`hourly` | `daily`)
  - `start_at`, `expected_return_at`, `closed_at`
  - `total_deposit`, `total_expected_amount`, `total_paid`, `total_refunded`, `total_overdue_fee`, `total_damage_fee`
  - `sync_status` (`synced` | `pending` | `conflict_pending_review`)
  - `version`, `created_at`, `updated_at`
- `rental_items`:
  - `id`, `rental_id`, `product_id`, `qty_rented`, `qty_returned`, `qty_damaged`
  - **Price Snapshot**: `snapshot_mode`, `snapshot_unit_rate`, `snapshot_deposit_per_unit`, `snapshot_overdue_rate`, `snapshot_price_source` (`branch_product_override` | `global_product_override` | `branch_default` | `business_default`)
- `rental_returns`: `id`, `rental_id`, `rental_item_id`, `qty_returned`, `qty_damaged`, `damage_note`, `damage_photo_url`, `overdue_fee`, `damage_fee`, `refund_amount`, `returned_at`, `staff_id`, `device_id`
- `payments`: `id`, `business_id`, `branch_id`, `rental_id`, `direction` (`in` | `refund`), `method` (`cash` | `upi` | `other`), `amount`, `paid_at`, `staff_id`, `device_id`, `operation_id`
- `order_adjustments` (immutable): `id`, `business_id`, `rental_id`, `field_changed`, `old_value_json`, `new_value_json`, `reason`, `operator_id`, `approved_by`, `created_at`
- `stock_movements`: `id`, `business_id`, `branch_id`, `product_id`, `device_id`, `rental_id`, `delta_qty`, `reason` (`rent_out` | `return_in` | `damage` | `restock` | `allocation`), `created_at`

## 4. Subscriptions, Billing & Audit (`SUB-01`–`SUB-18`)
- `subscription_plans`: `id`, `name`, `billing_cycle` (`monthly` | `yearly` | `free` | `trial` | `custom`), `custom_duration_days`, `price`, `currency`, `tax_treatment`, `default_trial_days`, `default_grace_period_days`, `default_offline_allowance_hours`, `entitlements_json`, `effective_from`, `effective_to`, `is_archived`
- `promotions`: `id`, `code`, `name`, `discount_type` (`percent` | `fixed` | `trial_days`), `discount_value`, `first_period_only`, `valid_from`, `valid_to`, `plan_ids_json`, `is_active`
- `business_subscriptions`: `id`, `business_id`, `plan_id`, `status` (`trial` | `active` | `grace` | `expired` | `paused` | `suspended`), `price_override`, `trial_days_override`, `grace_period_days_override`, `offline_allowance_hours_override`, `entitlements_override_json`, `is_complimentary`, `is_lifetime`, `start_at`, `valid_until`, `grace_until`, `version`, `server_seq`
- `subscription_invoices`: `id`, `business_id`, `subscription_id`, `invoice_number`, `amount_billed`, `tax_amount`, `amount_paid`, `amount_refunded`, `status` (`unpaid` | `partial` | `paid` | `refunded`), `due_at`, `gateway_ref`, `receipt_id`
- `subscription_history` (immutable): `id`, `business_id`, `subscription_id`, `action`, `old_snapshot_json`, `new_snapshot_json`, `reason`, `actor_id`, `billing_adjustment`, `created_at`
- `audit_logs` (immutable): `id`, `business_id`, `actor_id`, `actor_role`, `entity_type`, `entity_id`, `action`, `old_value_json`, `new_value_json`, `reason`, `created_at`
- `support_access_grants`: `id`, `business_id`, `platform_admin_id`, `reason`, `granted_at`, `expires_at`, `revoked_at`

## 5. On-Device Sync & PWA Stores (IndexedDB / `Dexie` Only)
- `sync_outbox`: `id`, `operation_id` (unique UUID), `entity_type`, `entity_id`, `action`, `payload_json`, `status` (`queued` | `syncing` | `synced` | `failed` | `conflict`), `retry_count`, `last_error`, `created_at`
- `media_blobs`: `id` (UUID), `entity_type` (`product` | `customer` | `damage`), `entity_id`, `mime_type`, `blob`, `upload_status` (`queued` | `uploading` | `uploaded` | `failed`), `remote_url`, `created_at`
- `cached_entitlement`: `id`, `signed_token`, `plan_name`, `plan_version`, `server_seq`, `status`, `valid_until`, `grace_period_days`, `offline_allowance_hours`, `offline_allowance_exceeded_action`, `entitlements_json`, `last_verified_at`, `max_seen_device_time`, `clock_suspect`
- `sync_metadata`: `key`, `value` (e.g., `last_successful_sync_at`, `current_device_id`, `current_branch_id`, `current_business_id`, `storage_persisted`)
