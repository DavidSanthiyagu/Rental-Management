-- Rental Management Platform — PostgreSQL Schema + Row-Level Security (RLS)
-- Aligns with docs/DATABASE_SCHEMA.md and Requirements v6 (`SUB-01`–`SUB-18`).

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ---------------------------------------------------------------------------
-- 1. Multi-Tenant & Identity
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS businesses (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  default_currency TEXT NOT NULL DEFAULT 'INR',
  default_language TEXT NOT NULL DEFAULT 'ta',
  default_hourly_rate NUMERIC(12, 2) NOT NULL DEFAULT 0,
  default_daily_rate NUMERIC(12, 2) NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS branches (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  address TEXT,
  default_hourly_rate NUMERIC(12, 2),
  default_daily_rate NUMERIC(12, 2),
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  business_id TEXT REFERENCES businesses(id), -- NULL allowed for platform_admin
  role TEXT NOT NULL CHECK (role IN ('platform_admin', 'owner', 'staff')),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  pin_hash TEXT NOT NULL,
  preferred_lang TEXT NOT NULL DEFAULT 'ta',
  status TEXT NOT NULL DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS user_permissions (
  user_id TEXT NOT NULL REFERENCES users(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  can_give_rent BOOLEAN NOT NULL DEFAULT true,
  can_return BOOLEAN NOT NULL DEFAULT true,
  can_correct_order BOOLEAN NOT NULL DEFAULT false,
  max_correction_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  overrides_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  PRIMARY KEY (user_id, branch_id)
);

CREATE TABLE IF NOT EXISTS devices (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  device_label TEXT NOT NULL,
  app_version TEXT,
  last_sync_at TIMESTAMPTZ,
  last_seen_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true
);

-- ---------------------------------------------------------------------------
-- 2. Catalog, Pricing & Exclusive Offline Stock Allocations
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  category_ta TEXT NOT NULL,
  name_ta TEXT NOT NULL,
  name_en TEXT NOT NULL,
  unit_ta TEXT NOT NULL,
  photo_url TEXT,
  default_rental_mode TEXT NOT NULL CHECK (default_rental_mode IN ('hourly', 'daily')),
  global_override_json JSONB,
  branch_override_json JSONB,
  default_deposit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  overdue_rate_per_unit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS device_stock_allocations (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  device_id TEXT NOT NULL REFERENCES devices(id),
  product_id TEXT NOT NULL REFERENCES products(id),
  allocated_qty INTEGER NOT NULL CHECK (allocated_qty >= 0),
  used_qty INTEGER NOT NULL DEFAULT 0 CHECK (used_qty >= 0),
  allocation_version INTEGER NOT NULL DEFAULT 1,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (device_id, product_id)
);

-- ---------------------------------------------------------------------------
-- 3. Core Rental Transactions & Immutable Adjustment Ledger
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS customers (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  photo_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rentals (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  device_id TEXT NOT NULL,
  staff_id TEXT NOT NULL,
  customer_id TEXT,
  customer_name TEXT NOT NULL,
  customer_phone TEXT,
  status TEXT NOT NULL CHECK (status IN ('active', 'partial_return', 'returned', 'overdue', 'cancelled')),
  start_at TIMESTAMPTZ NOT NULL,
  expected_return_at TIMESTAMPTZ NOT NULL,
  closed_at TIMESTAMPTZ,
  total_deposit NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_expected_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_paid NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_refunded NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_overdue_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  total_damage_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  version INTEGER NOT NULL DEFAULT 1,
  server_seq BIGSERIAL NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS rental_items (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  rental_id TEXT NOT NULL REFERENCES rentals(id),
  product_id TEXT NOT NULL,
  qty_rented INTEGER NOT NULL,
  qty_returned INTEGER NOT NULL DEFAULT 0,
  qty_damaged INTEGER NOT NULL DEFAULT 0,
  snapshot_json JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS rental_returns (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  rental_id TEXT NOT NULL REFERENCES rentals(id),
  rental_item_id TEXT NOT NULL REFERENCES rental_items(id),
  qty_returned INTEGER NOT NULL,
  qty_damaged INTEGER NOT NULL DEFAULT 0,
  damage_note TEXT,
  damage_photo_url TEXT,
  overdue_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  damage_fee NUMERIC(12, 2) NOT NULL DEFAULT 0,
  refund_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  returned_at TIMESTAMPTZ NOT NULL,
  staff_id TEXT NOT NULL,
  device_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  operation_id TEXT NOT NULL UNIQUE,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  branch_id TEXT NOT NULL REFERENCES branches(id),
  rental_id TEXT NOT NULL REFERENCES rentals(id),
  direction TEXT NOT NULL CHECK (direction IN ('in', 'refund')),
  method TEXT NOT NULL CHECK (method IN ('cash', 'upi', 'other')),
  amount NUMERIC(12, 2) NOT NULL,
  paid_at TIMESTAMPTZ NOT NULL,
  staff_id TEXT NOT NULL,
  device_id TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS order_adjustments (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  rental_id TEXT NOT NULL REFERENCES rentals(id),
  field_changed TEXT NOT NULL,
  old_value_json JSONB NOT NULL,
  new_value_json JSONB NOT NULL,
  reason TEXT NOT NULL,
  operator_id TEXT NOT NULL,
  approved_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 4. Idempotent Sync Operations & Conflict Queue
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS processed_sync_ops (
  business_id TEXT NOT NULL REFERENCES businesses(id),
  operation_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('applied', 'conflict')),
  processed_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, operation_id)
);

CREATE TABLE IF NOT EXISTS sync_conflicts (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  operation_id TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  client_payload_json JSONB NOT NULL,
  server_snapshot_json JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved')),
  resolution TEXT,
  resolved_by TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  resolved_at TIMESTAMPTZ
);

-- ---------------------------------------------------------------------------
-- 5. Subscriptions, Entitlements & Privacy-Safe Support Access
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscription_plans (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  billing_cycle TEXT NOT NULL CHECK (billing_cycle IN ('monthly', 'yearly', 'free', 'trial', 'custom')),
  custom_duration_days INTEGER,
  price NUMERIC(12, 2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'INR',
  tax_treatment TEXT NOT NULL DEFAULT 'exclusive',
  default_trial_days INTEGER NOT NULL DEFAULT 30,
  default_grace_period_days INTEGER NOT NULL DEFAULT 7,
  default_offline_allowance_hours INTEGER NOT NULL DEFAULT 72,
  offline_allowance_exceeded_action TEXT NOT NULL DEFAULT 'warn_only',
  entitlements_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  is_archived BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS business_subscriptions (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  plan_id TEXT NOT NULL REFERENCES subscription_plans(id),
  status TEXT NOT NULL CHECK (status IN ('trial', 'active', 'grace', 'expired', 'paused', 'suspended')),
  price_override NUMERIC(12, 2),
  grace_period_days_override INTEGER,
  offline_allowance_hours_override INTEGER,
  offline_allowance_exceeded_action_override TEXT,
  entitlements_override_json JSONB,
  is_complimentary BOOLEAN NOT NULL DEFAULT false,
  is_lifetime BOOLEAN NOT NULL DEFAULT false,
  valid_until TIMESTAMPTZ NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  server_seq BIGSERIAL NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS support_access_grants (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  platform_admin_id TEXT NOT NULL REFERENCES users(id),
  reason TEXT NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  business_id TEXT,
  actor_id TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT NOT NULL,
  action TEXT NOT NULL,
  old_value_json JSONB,
  new_value_json JSONB,
  reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ---------------------------------------------------------------------------
-- 6. Row-Level Security (Strict Tenant Isolation by app.current_business_id)
-- ---------------------------------------------------------------------------
ALTER TABLE branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;
ALTER TABLE customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE rentals ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE rental_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE order_adjustments ENABLE ROW LEVEL SECURITY;
ALTER TABLE processed_sync_ops ENABLE ROW LEVEL SECURITY;
ALTER TABLE sync_conflicts ENABLE ROW LEVEL SECURITY;
ALTER TABLE device_stock_allocations ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'branches',
    'products',
    'customers',
    'rentals',
    'rental_items',
    'rental_returns',
    'payments',
    'order_adjustments',
    'processed_sync_ops',
    'sync_conflicts',
    'device_stock_allocations'
  ] LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I;', tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation ON %I USING (business_id = current_setting(''app.current_business_id'', true)) WITH CHECK (business_id = current_setting(''app.current_business_id'', true));',
      tbl
    );
  END LOOP;
END $$;
