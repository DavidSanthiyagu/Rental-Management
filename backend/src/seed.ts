import { pool } from './db.js';
import { hashPin } from './services/authTokens.js';

/**
 * Seeds initial subscription plans, Platform Admin, and a sample Business/Owner/Staff
 * in PostgreSQL using `scrypt`-hashed PINs.
 *
 * Safe to re-run (uses ON CONFLICT DO NOTHING).
 * Override default PINs via env vars in production:
 *   SEED_ADMIN_PHONE, SEED_ADMIN_PIN
 *   SEED_OWNER_PHONE, SEED_OWNER_PIN
 *   SEED_STAFF_PHONE, SEED_STAFF_PIN
 */
async function seed() {
  const adminPhone = process.env.SEED_ADMIN_PHONE ?? '9000000001';
  const adminPin = process.env.SEED_ADMIN_PIN ?? '1234';
  const ownerPhone = process.env.SEED_OWNER_PHONE ?? '9000000002';
  const ownerPin = process.env.SEED_OWNER_PIN ?? '1234';
  const staffPhone = process.env.SEED_STAFF_PHONE ?? '9000000003';
  const staffPin = process.env.SEED_STAFF_PIN ?? '1234';

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // 1. Default plans
    await client.query(
      `INSERT INTO subscription_plans (
        id, name, billing_cycle, custom_duration_days, price, currency,
        tax_treatment, default_trial_days, default_grace_period_days,
        default_offline_allowance_hours, offline_allowance_exceeded_action, entitlements_json
      ) VALUES
        ('plan_trial', '30-Day Free Trial', 'trial', 30, 0, 'INR', 'exempt', 30, 7, 72, 'warn_only', '{"maxBranches":1,"maxStaff":3,"maxDevices":2,"maxProducts":50}'::jsonb),
        ('plan_std_m', 'Standard Monthly', 'monthly', NULL, 999, 'INR', 'exclusive', 30, 7, 72, 'warn_only', '{"maxBranches":3,"maxStaff":10,"maxDevices":6,"maxProducts":500}'::jsonb),
        ('plan_pro_y', 'Pro Yearly', 'yearly', NULL, 9999, 'INR', 'exclusive', 30, 14, 120, 'warn_only', '{"maxBranches":15,"maxStaff":50,"maxDevices":30,"maxProducts":5000}'::jsonb)
      ON CONFLICT (id) DO NOTHING`
    );

    // 2. Demo business & main branch
    await client.query(
      `INSERT INTO businesses (id, name, default_currency, default_language, default_hourly_rate, default_daily_rate, status)
       VALUES ('biz_demo_001', 'Sri Murugan Rentals', 'INR', 'ta', 40, 150, 'active')
       ON CONFLICT (id) DO NOTHING`
    );

    await client.query(`SELECT set_config('app.current_business_id', 'biz_demo_001', true)`);

    await client.query(
      `INSERT INTO branches (id, business_id, name, address, default_hourly_rate, default_daily_rate, status)
       VALUES ('br_main_001', 'biz_demo_001', 'Main Branch', 'Primary Shop', 50, 180, 'active')
       ON CONFLICT (id) DO NOTHING`
    );

    // 3. Initial subscription for demo business
    const validUntil = new Date(Date.now() + 30 * 86400_000).toISOString();
    await client.query(
      `INSERT INTO business_subscriptions (
        id, business_id, plan_id, status, valid_until
      ) VALUES ('sub_demo_001', 'biz_demo_001', 'plan_std_m', 'active', $1)
      ON CONFLICT (id) DO NOTHING`,
      [validUntil]
    );

    // 4. Platform Admin, Business Owner, and Staff users
    await client.query(
      `INSERT INTO users (id, business_id, role, name, phone, pin_hash, preferred_lang, status)
       VALUES
         ('usr_admin_001', NULL, 'platform_admin', 'Platform Admin', $1, $2, 'en', 'active'),
         ('usr_owner_001', 'biz_demo_001', 'owner', 'Shop Owner', $3, $4, 'ta', 'active'),
         ('usr_staff_001', 'biz_demo_001', 'staff', 'Shop Staff', $5, $6, 'ta', 'active')
       ON CONFLICT (id) DO NOTHING`,
      [
        adminPhone,
        hashPin(adminPin),
        ownerPhone,
        hashPin(ownerPin),
        staffPhone,
        hashPin(staffPin),
      ]
    );

    await client.query(
      `INSERT INTO user_permissions (user_id, branch_id, can_give_rent, can_return, can_correct_order, max_correction_amount)
       VALUES
         ('usr_owner_001', 'br_main_001', true, true, true, 100000),
         ('usr_staff_001', 'br_main_001', true, true, false, 0)
       ON CONFLICT (user_id, branch_id) DO NOTHING`
    );

    // 5. Register default device
    await client.query(
      `INSERT INTO devices (id, business_id, branch_id, device_label, app_version, is_active)
       VALUES ('dev_pwa_a', 'biz_demo_001', 'br_main_001', 'Primary Shop Phone', '0.1.0-pwa', true)
       ON CONFLICT (id) DO NOTHING`
    );

    await client.query('COMMIT');
    console.log('Seed complete:');
    console.log(`  Platform Admin : phone=${adminPhone}  pin=${adminPin}`);
    console.log(`  Business Owner : phone=${ownerPhone}  pin=${ownerPin}`);
    console.log(`  Shop Staff     : phone=${staffPhone}  pin=${staffPin}`);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
