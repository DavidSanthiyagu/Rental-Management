import crypto from 'node:crypto';
import { neon } from '@neondatabase/serverless';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { z } from 'zod';
import { hashPin, requireAuth, resolveBranchScope, signSessionToken, verifyPin } from './auth';
import type { AppVariables, Env } from './types';

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

function isOriginAllowed(origin: string | undefined, patterns: string[]): boolean {
  if (!origin) return true;
  if (patterns.includes('*')) return true;
  return patterns.some((pattern) => {
    if (pattern === origin) return true;
    if (pattern.includes('*.')) {
      const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace('\\*', '[a-z0-9-]+');
      return new RegExp(`^${escaped}$`, 'i').test(origin);
    }
    return false;
  });
}

app.use('*', async (c, next) => {
  const allowed = (c.env.CORS_ORIGIN || '*')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return cors({
    origin: (origin) => (isOriginAllowed(origin, allowed) ? origin || '*' : allowed[0] ?? '*'),
    allowMethods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  })(c, next);
});

const getSql = (env: Env) => neon(env.DATABASE_URL);

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get('/health', async (c) => {
  let dbOk = false;
  try {
    const sql = getSql(c.env);
    await sql`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  return c.json({
    status: dbOk ? 'ok' : 'degraded',
    db: dbOk ? 'connected' : 'disconnected',
    runtime: 'cloudflare-workers',
    environment: c.env.ENVIRONMENT ?? 'production',
    serverTime: new Date().toISOString(),
  });
});

// ---------------------------------------------------------------------------
// Auth
// ---------------------------------------------------------------------------
const loginSchema = z.object({
  phone: z.string().min(2),
  pin: z.string().min(4).max(12),
});

app.post('/auth/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'INVALID_LOGIN_PAYLOAD' }, 400);

  const sql = getSql(c.env);
  const rows = await sql(
    `SELECT u.id, u.business_id, b.name AS business_name, up.branch_id,
            u.role, u.name, u.pin_hash, u.preferred_lang, u.status,
            up.can_give_rent, up.can_return, up.can_correct_order, up.max_correction_amount
     FROM users u
     LEFT JOIN businesses b ON b.id = u.business_id
     LEFT JOIN user_permissions up ON up.user_id = u.id
     WHERE u.phone = $1
     LIMIT 1`,
    [parsed.data.phone.trim()]
  );

  const user = rows[0] as Record<string, unknown> | undefined;
  if (!user || user.status !== 'active' || !verifyPin(parsed.data.pin, String(user.pin_hash))) {
    return c.json({ error: 'INVALID_CREDENTIALS' }, 401);
  }

  const token = signSessionToken(
    {
      userId: String(user.id),
      businessId: user.business_id ? String(user.business_id) : null,
      branchId: user.branch_id ? String(user.branch_id) : undefined,
      role: user.role as 'platform_admin' | 'owner' | 'staff',
    },
    c.env.JWT_SECRET || 'dev-only-secret'
  );

  return c.json({
    token,
    user: {
      id: user.id,
      businessId: user.business_id,
      businessName: user.business_name ?? undefined,
      branchId: user.branch_id ?? undefined,
      role: user.role,
      name: user.name,
      preferredLang: user.preferred_lang,
      permissions: {
        canGiveRent: (user.can_give_rent as boolean | null) ?? true,
        canReturn: (user.can_return as boolean | null) ?? true,
        canCorrectOrder: (user.can_correct_order as boolean | null) ?? user.role === 'owner',
        maxCorrectionAmount: Number(user.max_correction_amount ?? 0),
      },
    },
  });
});

const resetOwnerPinSchema = z.object({
  phone: z.string().min(2),
  newPin: z.string().min(4).max(12),
});

app.post('/auth/reset-owner-pin', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = resetOwnerPinSchema.safeParse(body);
  if (!parsed.success) return c.json({ error: 'INVALID_RESET_PAYLOAD' }, 400);

  const username = parsed.data.phone.trim();
  const sql = getSql(c.env);
  const rows = await sql(
    `SELECT id, role, status FROM users WHERE phone = $1 LIMIT 1`,
    [username]
  );
  const user = rows[0] as { id: string; role: string; status: string } | undefined;
  if (!user || user.status !== 'active') {
    return c.json({ error: 'OWNER_NOT_FOUND' }, 404);
  }
  if (user.role !== 'owner') {
    return c.json({ error: 'OWNER_ONLY_RESET' }, 403);
  }

  await sql(
    `UPDATE users SET pin_hash = $2 WHERE id = $1 AND role = 'owner'`,
    [user.id, hashPin(parsed.data.newPin.trim())]
  );
  return c.json({ ok: true });
});

app.get('/auth/check-username', async (c) => {
  const phone = (c.req.query('phone') ?? '').trim();
  const excludeUserId = (c.req.query('excludeUserId') ?? '').trim();
  if (phone.length < 2) return c.json({ available: true });

  const sql = getSql(c.env);
  const rows = excludeUserId
    ? await sql(`SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1`, [phone, excludeUserId])
    : await sql(`SELECT id FROM users WHERE phone = $1 LIMIT 1`, [phone]);
  return c.json({ available: rows.length === 0 });
});

// ---------------------------------------------------------------------------
// Owner Routes (Branches, Products, Staff)
// ---------------------------------------------------------------------------
app.use('/owner/*', requireAuth);

app.get('/owner/branches', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  const sql = getSql(c.env);
  const rows = await sql(
    `SELECT id, business_id AS "businessId", name, COALESCE(address, '') AS address,
            COALESCE(default_hourly_rate, 50)::float AS "defaultHourlyRate",
            COALESCE(default_daily_rate, 180)::float AS "defaultDailyRate",
            (status = 'active') AS "isActive"
     FROM branches WHERE business_id = $1 ORDER BY created_at ASC`,
    [session.businessId]
  );
  return c.json({ branches: rows });
});

const upsertBranchSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  address: z.string().optional(),
  defaultHourlyRate: z.number().min(0).default(50),
  defaultDailyRate: z.number().min(0).default(180),
  isActive: z.boolean().default(true),
});

app.post('/owner/branches', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  if (session.role !== 'owner' && session.role !== 'platform_admin') {
    return c.json({ error: 'OWNER_ONLY' }, 403);
  }
  const parsed = upsertBranchSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_BRANCH_PAYLOAD' }, 400);

  const d = parsed.data;
  const id = d.id ?? `br_${crypto.randomUUID().slice(0, 8)}`;
  const sql = getSql(c.env);
  await sql(
    `INSERT INTO branches (id, business_id, name, address, default_hourly_rate, default_daily_rate, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     ON CONFLICT (id) DO UPDATE SET
       name = EXCLUDED.name, address = EXCLUDED.address,
       default_hourly_rate = EXCLUDED.default_hourly_rate,
       default_daily_rate = EXCLUDED.default_daily_rate,
       status = EXCLUDED.status
     WHERE branches.business_id = $2`,
    [id, session.businessId, d.name.trim(), d.address?.trim() ?? null, d.defaultHourlyRate, d.defaultDailyRate, d.isActive ? 'active' : 'inactive']
  );
  return c.json({
    branch: {
      id,
      businessId: session.businessId,
      name: d.name.trim(),
      address: d.address?.trim() ?? '',
      defaultHourlyRate: d.defaultHourlyRate,
      defaultDailyRate: d.defaultDailyRate,
      isActive: d.isActive,
    },
  });
});

app.patch('/owner/branches/:branchId/toggle', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  if (session.role !== 'owner' && session.role !== 'platform_admin') {
    return c.json({ error: 'OWNER_ONLY' }, 403);
  }
  const branchId = c.req.param('branchId');
  const sql = getSql(c.env);
  const rows = await sql(
    `UPDATE branches SET status = CASE WHEN status = 'active' THEN 'inactive' ELSE 'active' END
     WHERE id = $1 AND business_id = $2 RETURNING status`,
    [branchId, session.businessId]
  );
  if (rows.length === 0) return c.json({ error: 'BRANCH_NOT_FOUND' }, 404);
  return c.json({ ok: true, branchId, isActive: rows[0].status === 'active' });
});

app.get('/owner/products', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  const sql = getSql(c.env);
  const rows = await sql(
    `SELECT id, business_id, category_ta, name_ta, name_en, unit_ta,
            default_rental_mode, global_override_json, branch_override_json,
            default_deposit, overdue_rate_per_unit, is_active
     FROM products WHERE business_id = $1 ORDER BY updated_at DESC`,
    [session.businessId]
  );
  const products = rows.map((row) => {
    const go = (row.global_override_json as Record<string, unknown> | null) ?? {};
    const meta = (go.__meta as Record<string, unknown> | undefined) ?? {};
    const cleanGo = { ...go };
    delete cleanGo.__meta;
    return {
      id: row.id,
      businessId: row.business_id,
      categoryTa: row.category_ta,
      nameTa: row.name_ta,
      nameEn: row.name_en,
      unitTa: row.unit_ta,
      iconKey: (meta.iconKey as string) || 'chair',
      tileColor: (meta.tileColor as string) || '#15803d',
      defaultMode: row.default_rental_mode,
      globalOverride: cleanGo,
      branchOverride: row.branch_override_json ?? undefined,
      defaultDeposit: Number(row.default_deposit) || 0,
      overdueRatePerUnit: Number(row.overdue_rate_per_unit) || 0,
      preallocatedQty: Number(meta.preallocatedQty) || 0,
      usedQty: Number(meta.usedQty) || 0,
      isActive: row.is_active,
      isFavorite: Boolean(meta.isFavorite),
    };
  });
  return c.json({ products });
});

const upsertProductSchema = z.object({
  id: z.string().min(1),
  categoryTa: z.string().default('மற்றவை'),
  nameTa: z.string().min(1),
  nameEn: z.string().default(''),
  unitTa: z.string().default('எண்'),
  iconKey: z.enum(['chair', 'table', 'vessel', 'speaker', 'tent', 'drill']).default('chair'),
  tileColor: z.string().default('#15803d'),
  defaultMode: z.enum(['hourly', 'daily']).default('daily'),
  globalOverride: z.record(z.unknown()).optional(),
  branchOverride: z.record(z.unknown()).optional(),
  defaultDeposit: z.number().min(0).default(0),
  overdueRatePerUnit: z.number().min(0).default(0),
  preallocatedQty: z.number().int().min(0).default(0),
  usedQty: z.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  isFavorite: z.boolean().default(false),
});

app.post('/owner/products', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  if (session.role !== 'owner' && session.role !== 'platform_admin') {
    return c.json({ error: 'OWNER_ONLY' }, 403);
  }
  const parsed = upsertProductSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_PRODUCT_PAYLOAD' }, 400);
  const p = parsed.data;
  const globalWithMeta = {
    ...(p.globalOverride ?? {}),
    __meta: {
      iconKey: p.iconKey,
      tileColor: p.tileColor,
      preallocatedQty: p.preallocatedQty,
      usedQty: p.usedQty,
      isFavorite: p.isFavorite,
    },
  };
  const sql = getSql(c.env);
  await sql(
    `INSERT INTO products (
      id, business_id, category_ta, name_ta, name_en, unit_ta,
      default_rental_mode, global_override_json, branch_override_json,
      default_deposit, overdue_rate_per_unit, is_active, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12, now())
    ON CONFLICT (id) DO UPDATE SET
      category_ta = EXCLUDED.category_ta, name_ta = EXCLUDED.name_ta,
      name_en = EXCLUDED.name_en, unit_ta = EXCLUDED.unit_ta,
      default_rental_mode = EXCLUDED.default_rental_mode,
      global_override_json = EXCLUDED.global_override_json,
      branch_override_json = EXCLUDED.branch_override_json,
      default_deposit = EXCLUDED.default_deposit,
      overdue_rate_per_unit = EXCLUDED.overdue_rate_per_unit,
      is_active = EXCLUDED.is_active, updated_at = now()
    WHERE products.business_id = $2`,
    [
      p.id,
      session.businessId,
      p.categoryTa.trim() || 'மற்றவை',
      p.nameTa.trim(),
      p.nameEn.trim() || p.nameTa.trim(),
      p.unitTa.trim() || 'எண்',
      p.defaultMode,
      JSON.stringify(globalWithMeta),
      p.branchOverride ? JSON.stringify(p.branchOverride) : null,
      p.defaultDeposit,
      p.overdueRatePerUnit,
      p.isActive,
    ]
  );
  return c.json({ ok: true, id: p.id });
});

app.delete('/owner/products/:productId', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  if (session.role !== 'owner' && session.role !== 'platform_admin') {
    return c.json({ error: 'OWNER_ONLY' }, 403);
  }
  const productId = c.req.param('productId');
  const sql = getSql(c.env);
  const refs = await sql(`SELECT COUNT(*)::text AS cnt FROM rental_items WHERE product_id = $1`, [productId]);
  if (Number(refs[0]?.cnt ?? 0) > 0) {
    await sql(`UPDATE products SET is_active = false, updated_at = now() WHERE id = $1 AND business_id = $2`, [productId, session.businessId]);
    return c.json({ ok: true, status: 'archived' });
  }
  await sql(`DELETE FROM products WHERE id = $1 AND business_id = $2`, [productId, session.businessId]);
  return c.json({ ok: true, status: 'deleted' });
});

app.get('/owner/staff', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  if (session.role !== 'owner' && session.role !== 'platform_admin') {
    return c.json({ error: 'OWNER_ONLY' }, 403);
  }
  const sql = getSql(c.env);
  const rows = await sql(
    `SELECT u.id AS "userId", u.name, u.phone, u.role, u.preferred_lang AS "preferredLang", u.status,
            COALESCE(up.branch_id, 'br_main_001') AS "branchId",
            COALESCE(up.can_give_rent, true) AS "canGiveRent",
            COALESCE(up.can_return, true) AS "canReturn",
            COALESCE(up.can_correct_order, false) AS "canCorrectOrder",
            COALESCE(up.max_correction_amount, 0)::float AS "maxCorrectionAmount"
     FROM users u LEFT JOIN user_permissions up ON up.user_id = u.id
     WHERE u.business_id = $1 ORDER BY u.created_at DESC`,
    [session.businessId]
  );
  return c.json({ staff: rows });
});

const upsertStaffSchema = z.object({
  userId: z.string().min(1).optional(),
  name: z.string().min(1),
  phone: z.string().min(2),
  pin: z.string().min(4).max(12).optional(),
  role: z.enum(['owner', 'staff']).default('staff'),
  branchId: z.string().min(1),
  branchName: z.string().optional(),
  preferredLang: z.enum(['ta', 'en']).default('ta'),
  canGiveRent: z.boolean().default(true),
  canReturn: z.boolean().default(true),
  canCorrectOrder: z.boolean().default(false),
  maxCorrectionAmount: z.number().min(0).default(0),
});

app.post('/owner/staff', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  if (session.role !== 'owner' && session.role !== 'platform_admin') {
    return c.json({ error: 'OWNER_ONLY' }, 403);
  }
  const parsed = upsertStaffSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_STAFF_PAYLOAD' }, 400);

  const d = parsed.data;
  const cleanPhone = d.phone.trim();
  const sql = getSql(c.env);

  // Ensure staff belongs to a branch owned by THIS business (never attach to another tenant's br_main_001).
  let resolvedBranchId = d.branchId;
  const ownedBranch = await sql(
    `SELECT id FROM branches WHERE id = $1 AND business_id = $2 LIMIT 1`,
    [d.branchId, session.businessId]
  );
  if (ownedBranch.length === 0) {
    const firstBranch = await sql(
      `SELECT id FROM branches WHERE business_id = $1 ORDER BY created_at ASC LIMIT 1`,
      [session.businessId]
    );
    if (firstBranch.length > 0) {
      resolvedBranchId = String(firstBranch[0].id);
    } else {
      await sql(
        `INSERT INTO branches (id, business_id, name, status) VALUES ($1, $2, $3, 'active') ON CONFLICT (id) DO NOTHING`,
        [d.branchId, session.businessId, d.branchName ?? 'Main Branch']
      );
    }
  }

  let userId = d.userId ?? `usr_${crypto.randomUUID().slice(0, 8)}`;

  // Check if phone/username is already used so we return a clean 409 or re-activate same-tenant user instead of 500.
  const phoneRows = await sql(
    `SELECT id, business_id, pin_hash FROM users WHERE phone = $1 LIMIT 1`,
    [cleanPhone]
  );
  if (phoneRows.length > 0) {
    const ownerBiz = phoneRows[0].business_id ? String(phoneRows[0].business_id) : null;
    const phoneUserId = String(phoneRows[0].id);
    if (ownerBiz !== session.businessId) {
      return c.json({ error: 'USERNAME_TAKEN' }, 409);
    }
    if (d.userId && phoneUserId !== d.userId) {
      return c.json({ error: 'USERNAME_TAKEN' }, 409);
    }
    userId = phoneUserId;
  }

  const existing = await sql(
    `SELECT id, pin_hash FROM users WHERE id = $1 AND business_id = $2`,
    [userId, session.businessId]
  );
  if (existing.length === 0) {
    if (!d.pin) return c.json({ error: 'PIN_REQUIRED_FOR_NEW_STAFF' }, 400);
    await sql(
      `INSERT INTO users (id, business_id, role, name, phone, pin_hash, preferred_lang, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')`,
      [userId, session.businessId, d.role, d.name.trim(), cleanPhone, hashPin(d.pin), d.preferredLang]
    );
  } else {
    const nextPin = d.pin ? hashPin(d.pin) : String(existing[0].pin_hash);
    await sql(
      `UPDATE users SET name = $2, phone = $3, role = $4, pin_hash = $5, preferred_lang = $6, status = 'active'
       WHERE id = $1 AND business_id = $7`,
      [userId, d.name.trim(), cleanPhone, d.role, nextPin, d.preferredLang, session.businessId]
    );
  }

  await sql(`DELETE FROM user_permissions WHERE user_id = $1`, [userId]);
  await sql(
    `INSERT INTO user_permissions (user_id, branch_id, can_give_rent, can_return, can_correct_order, max_correction_amount)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [userId, resolvedBranchId, d.canGiveRent, d.canReturn, d.canCorrectOrder, d.maxCorrectionAmount]
  );

  return c.json({
    staff: {
      userId,
      name: d.name.trim(),
      phone: cleanPhone,
      role: d.role,
      branchId: resolvedBranchId,
      canGiveRent: d.canGiveRent,
      canReturn: d.canReturn,
      canCorrectOrder: d.canCorrectOrder,
      maxCorrectionAmount: d.maxCorrectionAmount,
    },
  });
});

app.delete('/owner/staff/:userId', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  if (session.role !== 'owner' && session.role !== 'platform_admin') {
    return c.json({ error: 'OWNER_ONLY' }, 403);
  }
  const sql = getSql(c.env);
  await sql(`UPDATE users SET status = 'inactive' WHERE id = $1 AND business_id = $2`, [c.req.param('userId'), session.businessId]);
  return c.json({ ok: true, userId: c.req.param('userId') });
});

// ---------------------------------------------------------------------------
// Sync Routes
// ---------------------------------------------------------------------------
app.use('/sync/*', requireAuth);

const syncOpSchema = z.object({
  operationId: z.string().min(1),
  entityType: z.enum(['rental', 'rental_return', 'payment', 'customer', 'stock_movement']),
  entityId: z.string().min(1),
  action: z.enum(['create', 'return', 'update']),
  payload: z.record(z.unknown()),
});

const pushSchema = z.object({
  deviceId: z.string().min(1),
  appVersion: z.string().optional(),
  operations: z.array(syncOpSchema).max(200),
});

app.post('/sync/push', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  const parsed = pushSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_SYNC_PAYLOAD' }, 400);

  const sql = getSql(c.env);
  const businessId = session.businessId;
  const { deviceId, operations } = parsed.data;
  const results: Array<{ operationId: string; status: 'applied' | 'duplicate' | 'conflict' }> = [];

  for (const op of operations) {
    const existing = await sql(
      `SELECT status FROM processed_sync_ops WHERE business_id = $1 AND operation_id = $2`,
      [businessId, op.operationId]
    );
    if (existing.length > 0) {
      results.push({ operationId: op.operationId, status: 'duplicate' });
      continue;
    }

    if (op.entityType === 'rental' && op.action === 'create') {
      const order = (op.payload.order ?? op.payload) as Record<string, unknown>;
      const items = Array.isArray(op.payload.items) ? (op.payload.items as Array<Record<string, unknown>>) : [];
      const rentalId = String(order.id ?? op.entityId);
      const branchId = String(order.branchId ?? 'br_main_001');

      await sql(
        `INSERT INTO branches (id, business_id, name, status) VALUES ($1, $2, $3, 'active') ON CONFLICT (id) DO NOTHING`,
        [branchId, businessId, branchId]
      );

      await sql(
        `INSERT INTO rentals (
          id, business_id, branch_id, device_id, staff_id, customer_id,
          customer_name, customer_phone, status, start_at, expected_return_at,
          total_deposit, total_expected_amount, total_paid, total_refunded,
          total_overdue_fee, total_damage_fee, version
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
        ON CONFLICT (id) DO UPDATE SET
          status = EXCLUDED.status, total_paid = EXCLUDED.total_paid,
          total_refunded = EXCLUDED.total_refunded,
          total_overdue_fee = EXCLUDED.total_overdue_fee,
          total_damage_fee = EXCLUDED.total_damage_fee,
          version = GREATEST(rentals.version, EXCLUDED.version), updated_at = now()`,
        [
          rentalId, businessId, branchId, order.deviceId ?? deviceId,
          order.staffId ?? session.userId, order.customerId ?? null,
          order.customerName ?? 'Walk-in', order.customerPhone ?? null,
          order.status ?? 'active', order.startAt ?? new Date().toISOString(),
          order.expectedReturnAt ?? new Date().toISOString(),
          Number(order.totalDeposit ?? 0), Number(order.totalExpectedAmount ?? 0),
          Number(order.totalPaid ?? 0), Number(order.totalRefunded ?? 0),
          Number(order.totalOverdueFee ?? 0), Number(order.totalDamageFee ?? 0),
          Number(order.version ?? 1),
        ]
      );

      for (const item of items) {
        const snapshotObj = {
          ...(typeof item.snapshot === 'object' && item.snapshot !== null ? (item.snapshot as Record<string, unknown>) : {}),
          productNameTa: String(item.productNameTa ?? ''),
          unitTa: String(item.unitTa ?? 'எண்'),
          iconKey: String(item.iconKey ?? 'chair'),
          tileColor: String(item.tileColor ?? '#15803d'),
        };
        await sql(
          `INSERT INTO rental_items (id, business_id, rental_id, product_id, qty_rented, qty_returned, qty_damaged, snapshot_json)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8::jsonb)
           ON CONFLICT (id) DO UPDATE SET
             qty_returned = GREATEST(rental_items.qty_returned, EXCLUDED.qty_returned),
             qty_damaged = GREATEST(rental_items.qty_damaged, EXCLUDED.qty_damaged)`,
          [
            String(item.id ?? crypto.randomUUID()), businessId, rentalId,
            String(item.productId ?? 'unknown'), Number(item.qtyRented ?? 0),
            Number(item.qtyReturned ?? 0), Number(item.qtyDamaged ?? 0),
            JSON.stringify(snapshotObj),
          ]
        );
      }
    } else if (op.entityType === 'payment' && op.action === 'create') {
      const p = op.payload;
      const branchId = String(p.branchId ?? 'br_main_001');
      await sql(`INSERT INTO branches (id, business_id, name, status) VALUES ($1,$2,$3,'active') ON CONFLICT (id) DO NOTHING`, [branchId, businessId, branchId]);
      await sql(
        `INSERT INTO payments (id, operation_id, business_id, branch_id, rental_id, direction, method, amount, paid_at, staff_id, device_id)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) ON CONFLICT (operation_id) DO NOTHING`,
        [p.id ?? crypto.randomUUID(), op.operationId, businessId, branchId, p.rentalId, p.direction ?? 'in', p.method ?? 'cash', Number(p.amount ?? 0), p.paidAt ?? new Date().toISOString(), p.staffId ?? session.userId, p.deviceId ?? deviceId]
      );
      if (p.direction === 'refund') {
        await sql(`UPDATE rentals SET total_refunded = total_refunded + $2, updated_at = now() WHERE id = $1 AND business_id = $3`, [p.rentalId, Number(p.amount ?? 0), businessId]);
      } else {
        await sql(`UPDATE rentals SET total_paid = total_paid + $2, updated_at = now() WHERE id = $1 AND business_id = $3`, [p.rentalId, Number(p.amount ?? 0), businessId]);
      }
    } else if (op.entityType === 'rental_return' && op.action === 'return') {
      const r = op.payload;
      const itemExists = await sql(`SELECT id FROM rental_items WHERE id = $1`, [r.rentalItemId]);
      if (itemExists.length > 0) {
        await sql(
          `INSERT INTO rental_returns (id, operation_id, business_id, rental_id, rental_item_id, qty_returned, qty_damaged, damage_note, overdue_fee, damage_fee, refund_amount, returned_at, staff_id, device_id)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) ON CONFLICT (operation_id) DO NOTHING`,
          [r.id ?? crypto.randomUUID(), op.operationId, businessId, r.rentalId, r.rentalItemId, Number(r.qtyReturned ?? 0), Number(r.qtyDamaged ?? 0), r.damageNote ?? null, Number(r.overdueFee ?? 0), Number(r.damageFee ?? 0), Number(r.refundAmount ?? 0), r.returnedAt ?? new Date().toISOString(), r.staffId ?? session.userId, r.deviceId ?? deviceId]
        );
        await sql(`UPDATE rental_items SET qty_returned = LEAST(qty_rented, qty_returned + $2), qty_damaged = qty_damaged + $3 WHERE id = $1`, [r.rentalItemId, Number(r.qtyReturned ?? 0), Number(r.qtyDamaged ?? 0)]);
        await sql(
          `UPDATE rentals SET total_overdue_fee = total_overdue_fee + $2, total_damage_fee = total_damage_fee + $3,
             status = CASE WHEN NOT EXISTS (SELECT 1 FROM rental_items WHERE rental_id = $1 AND qty_returned < qty_rented) THEN 'returned' ELSE 'partial_return' END,
             updated_at = now()
           WHERE id = $1 AND business_id = $4`,
          [r.rentalId, Number(r.overdueFee ?? 0), Number(r.damageFee ?? 0), businessId]
        );
      }
    }

    await sql(
      `INSERT INTO processed_sync_ops (business_id, operation_id, entity_type, entity_id, status) VALUES ($1,$2,$3,$4,'applied') ON CONFLICT DO NOTHING`,
      [businessId, op.operationId, op.entityType, op.entityId]
    );
    results.push({ operationId: op.operationId, status: 'applied' });
  }

  return c.json({ syncedAt: new Date().toISOString(), results });
});

app.get('/sync/pull', async (c) => {
  const session = c.get('session');
  if (!session.businessId) return c.json({ error: 'TENANT_CONTEXT_REQUIRED' }, 403);
  const sinceSeq = Number(c.req.query('sinceSeq') ?? 0) || 0;
  const branchScope = resolveBranchScope(session.role, session.branchId);
  const businessId = session.businessId;
  const sql = getSql(c.env);

  const [rentals, rentalItems, rentalReturns, payments, products, openConflicts, subRows] =
    await Promise.all([
      branchScope
        ? sql(`SELECT * FROM rentals WHERE business_id = $1 AND server_seq > $2 AND branch_id = $3 ORDER BY server_seq ASC LIMIT 500`, [businessId, sinceSeq, branchScope])
        : sql(`SELECT * FROM rentals WHERE business_id = $1 AND server_seq > $2 ORDER BY server_seq ASC LIMIT 500`, [businessId, sinceSeq]),
      branchScope
        ? sql(`SELECT * FROM rental_items WHERE business_id = $1 AND rental_id IN (SELECT id FROM rentals WHERE business_id = $1 AND branch_id = $2) LIMIT 2000`, [businessId, branchScope])
        : sql(`SELECT * FROM rental_items WHERE business_id = $1 LIMIT 2000`, [businessId]),
      branchScope
        ? sql(`SELECT * FROM rental_returns WHERE business_id = $1 AND rental_id IN (SELECT id FROM rentals WHERE business_id = $1 AND branch_id = $2) ORDER BY returned_at DESC LIMIT 2000`, [businessId, branchScope])
        : sql(`SELECT * FROM rental_returns WHERE business_id = $1 ORDER BY returned_at DESC LIMIT 2000`, [businessId]),
      branchScope
        ? sql(`SELECT * FROM payments WHERE business_id = $1 AND branch_id = $2 ORDER BY paid_at DESC LIMIT 2000`, [businessId, branchScope])
        : sql(`SELECT * FROM payments WHERE business_id = $1 ORDER BY paid_at DESC LIMIT 2000`, [businessId]),
      sql(`SELECT * FROM products WHERE business_id = $1 ORDER BY name_en ASC`, [businessId]),
      sql(`SELECT * FROM sync_conflicts WHERE business_id = $1 AND status = 'open' ORDER BY created_at DESC LIMIT 100`, [businessId]),
      sql(
        `SELECT b.status AS biz_status, bs.status AS sub_status, bs.entitlements_override_json
         FROM businesses b LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
         WHERE b.id = $1 LIMIT 1`,
        [businessId]
      ),
    ]);

  const subRow = subRows[0] as Record<string, unknown> | undefined;
  const overrideMeta = (subRow?.entitlements_override_json as Record<string, unknown> | null) ?? {};
  const maxSeq = rentals.reduce((max, row) => Math.max(max, Number(row.server_seq ?? 0)), sinceSeq);

  return c.json({
    serverTime: new Date().toISOString(),
    serverSeq: maxSeq,
    rentals,
    rentalItems,
    rentalReturns,
    payments,
    products,
    openConflicts,
    tenantControl: {
      status:
        subRow?.biz_status === 'suspended' || subRow?.sub_status === 'suspended'
          ? 'suspended'
          : (subRow?.sub_status as string | null) ?? 'active',
      notice: (overrideMeta.__notice as Record<string, unknown> | undefined) ?? null,
      paymentQr: (overrideMeta.__paymentQr as Record<string, unknown> | undefined) ?? null,
    },
  });
});

// ---------------------------------------------------------------------------
// Admin Routes
// ---------------------------------------------------------------------------
app.use('/admin/*', requireAuth);

app.get('/admin/businesses', async (c) => {
  const session = c.get('session');
  if (session.role !== 'platform_admin') return c.json({ error: 'PLATFORM_ADMIN_ONLY' }, 403);
  const sql = getSql(c.env);
  const rows = await sql(
    `SELECT b.id, b.name, b.status, b.created_at,
            (SELECT COUNT(*)::int FROM branches br WHERE br.business_id = b.id) AS branch_count,
            (SELECT COUNT(*)::int FROM devices d WHERE d.business_id = b.id AND d.is_active) AS device_count,
            (SELECT COUNT(*)::int FROM users u WHERE u.business_id = b.id AND u.status = 'active') AS active_users,
            (SELECT u.phone FROM users u WHERE u.business_id = b.id AND u.role = 'owner' ORDER BY u.created_at ASC LIMIT 1) AS owner_phone,
            (SELECT MAX(d.last_sync_at) FROM devices d WHERE d.business_id = b.id) AS last_sync_at,
            bs.plan_id, sp.name AS plan_name, sp.billing_cycle,
            bs.status AS subscription_status, bs.is_complimentary, bs.is_lifetime,
            bs.valid_until, bs.entitlements_override_json
     FROM businesses b
     LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
     LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
     ORDER BY b.created_at DESC`
  );
  return c.json({ businesses: rows });
});

app.post('/admin/businesses', async (c) => {
  const session = c.get('session');
  if (session.role !== 'platform_admin') return c.json({ error: 'PLATFORM_ADMIN_ONLY' }, 403);
  const schema = z.object({
    name: z.string().min(2),
    ownerName: z.string().min(2),
    ownerPhone: z.string().min(2),
    ownerPin: z.string().min(4).max(12),
    planId: z.string().min(1).default('plan_trial'),
    planName: z.string().optional(),
    trialDays: z.number().int().min(1).max(3650).default(30),
    branchName: z.string().min(1).default('Main Branch'),
    preferredLang: z.enum(['ta', 'en']).default('ta'),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_BUSINESS_PAYLOAD' }, 400);

  const d = parsed.data;
  const shortId = crypto.randomUUID().slice(0, 8);
  const businessId = `biz_${shortId}`;
  const branchId = `br_${shortId}`;
  const ownerId = `usr_owner_${shortId}`;
  const subId = `sub_${shortId}`;
  const validUntil = new Date(Date.now() + d.trialDays * 86400_000).toISOString();
  const sql = getSql(c.env);

  await sql(`INSERT INTO businesses (id, name, default_currency, default_language, status) VALUES ($1,$2,'INR',$3,'active')`, [businessId, d.name.trim(), d.preferredLang]);
  await sql(`INSERT INTO branches (id, business_id, name, status) VALUES ($1,$2,$3,'active')`, [branchId, businessId, d.branchName.trim()]);
  await sql(`INSERT INTO users (id, business_id, role, name, phone, pin_hash, preferred_lang, status) VALUES ($1,$2,'owner',$3,$4,$5,$6,'active')`, [ownerId, businessId, d.ownerName.trim(), d.ownerPhone.trim(), hashPin(d.ownerPin), d.preferredLang]);
  await sql(`INSERT INTO user_permissions (user_id, branch_id, can_give_rent, can_return, can_correct_order, max_correction_amount) VALUES ($1,$2,true,true,true,999999)`, [ownerId, branchId]);
  await sql(`INSERT INTO subscription_plans (id, name, billing_cycle, custom_duration_days, price, default_trial_days) VALUES ($1,$2,'trial',$3,0,$3) ON CONFLICT (id) DO NOTHING`, [d.planId, d.planName ?? '30-Day Free Trial', d.trialDays]);
  await sql(`INSERT INTO business_subscriptions (id, business_id, plan_id, status, valid_until) VALUES ($1,$2,$3,'trial',$4)`, [subId, businessId, d.planId, validUntil]);

  return c.json(
    {
      business: {
        id: businessId, name: d.name.trim(), status: 'active', branch_count: 1,
        device_count: 0, active_users: 1, last_sync_at: null, plan_id: d.planId,
        plan_name: d.planName ?? '30-Day Free Trial', subscription_status: 'trial',
        is_complimentary: false, is_lifetime: false, valid_until: validUntil,
      },
      owner: { id: ownerId, name: d.ownerName.trim(), phone: d.ownerPhone.trim(), branchId },
    },
    201
  );
});

app.patch('/admin/businesses/:businessId', async (c) => {
  const session = c.get('session');
  if (session.role !== 'platform_admin') return c.json({ error: 'PLATFORM_ADMIN_ONLY' }, 403);
  const businessId = c.req.param('businessId');
  const d = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const sql = getSql(c.env);

  if (d.name !== undefined || d.status !== undefined) {
    await sql(`UPDATE businesses SET name = COALESCE($2, name), status = COALESCE($3, status) WHERE id = $1`, [businessId, d.name ? String(d.name).trim() : null, d.status ? String(d.status) : null]);
  }
  await sql(
    `UPDATE business_subscriptions SET
       plan_id = COALESCE($2, plan_id), status = COALESCE($3, status),
       valid_until = COALESCE($4::timestamptz, valid_until),
       is_complimentary = COALESCE($5, is_complimentary),
       is_lifetime = COALESCE($6, is_lifetime), version = version + 1, updated_at = now()
     WHERE business_id = $1`,
    [businessId, d.planId ?? null, d.subscriptionStatus ?? null, d.validUntil ?? null, d.isComplimentary ?? null, d.isLifetime ?? null]
  );

  const rows = await sql(
    `SELECT b.id, b.name, b.status, b.created_at,
            (SELECT COUNT(*)::int FROM branches br WHERE br.business_id = b.id) AS branch_count,
            (SELECT COUNT(*)::int FROM devices d WHERE d.business_id = b.id AND d.is_active) AS device_count,
            (SELECT COUNT(*)::int FROM users u WHERE u.business_id = b.id AND u.status = 'active') AS active_users,
            (SELECT u.phone FROM users u WHERE u.business_id = b.id AND u.role = 'owner' ORDER BY u.created_at ASC LIMIT 1) AS owner_phone,
            (SELECT MAX(d.last_sync_at) FROM devices d WHERE d.business_id = b.id) AS last_sync_at,
            bs.plan_id, sp.name AS plan_name, sp.billing_cycle, bs.status AS subscription_status,
            bs.is_complimentary, bs.is_lifetime, bs.valid_until, bs.entitlements_override_json
     FROM businesses b
     LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
     LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
     WHERE b.id = $1`,
    [businessId]
  );
  if (rows.length === 0) return c.json({ error: 'BUSINESS_NOT_FOUND' }, 404);
  return c.json({ business: rows[0] });
});

app.post('/admin/businesses/:businessId/reset', async (c) => {
  const session = c.get('session');
  if (session.role !== 'platform_admin') return c.json({ error: 'PLATFORM_ADMIN_ONLY' }, 403);
  const businessId = c.req.param('businessId');
  const d = (await c.req.json().catch(() => ({}))) as { scope?: string; reason?: string };
  if (!d.reason || d.reason.trim().length < 5) return c.json({ error: 'INVALID_RESET_PAYLOAD' }, 400);
  const sql = getSql(c.env);

  await sql(`DELETE FROM rental_returns WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM rental_items WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM order_adjustments WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM payments WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM stock_movements WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM rentals WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM customers WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM sync_conflicts WHERE business_id = $1`, [businessId]);
  await sql(`DELETE FROM processed_sync_ops WHERE business_id = $1`, [businessId]);
  if (d.scope === 'all') {
    await sql(`DELETE FROM device_stock_allocations WHERE business_id = $1`, [businessId]);
    await sql(`DELETE FROM products WHERE business_id = $1`, [businessId]);
    await sql(`DELETE FROM user_permissions WHERE user_id IN (SELECT id FROM users WHERE business_id = $1 AND role = 'staff')`, [businessId]);
    await sql(`DELETE FROM users WHERE business_id = $1 AND role = 'staff'`, [businessId]);
  }
  return c.json({ ok: true, businessId, scope: d.scope ?? 'transactions' });
});

app.post('/admin/businesses/:businessId/control', async (c) => {
  const session = c.get('session');
  if (session.role !== 'platform_admin') return c.json({ error: 'PLATFORM_ADMIN_ONLY' }, 403);
  const businessId = c.req.param('businessId');
  const data = (await c.req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!data || !data.kind) return c.json({ error: 'INVALID_CONTROL_PAYLOAD' }, 400);

  const sql = getSql(c.env);
  const rows = await sql(`SELECT entitlements_override_json FROM business_subscriptions WHERE business_id = $1 LIMIT 1`, [businessId]);
  if (rows.length === 0) return c.json({ error: 'SUBSCRIPTION_NOT_FOUND' }, 404);
  const current = { ...((rows[0].entitlements_override_json as Record<string, unknown> | null) ?? {}) };
  const nowIso = new Date().toISOString();

  if (data.kind === 'renewal_notice') current.__notice = { message: String(data.message ?? '').trim(), sentAt: nowIso };
  else if (data.kind === 'clear_notice') delete current.__notice;
  else if (data.kind === 'payment_qr') current.__paymentQr = { active: true, amount: Number(data.amount ?? 0), upiId: String(data.upiId ?? '').trim(), qrImageUrl: String(data.qrImageUrl ?? ''), message: String(data.message ?? '').trim(), sentAt: nowIso };
  else if (data.kind === 'clear_payment_qr') delete current.__paymentQr;

  await sql(`UPDATE business_subscriptions SET entitlements_override_json = $2::jsonb, version = version + 1, updated_at = now() WHERE business_id = $1`, [businessId, JSON.stringify(current)]);
  return c.json({ ok: true, businessId, notice: current.__notice ?? null, paymentQr: current.__paymentQr ?? null });
});

app.post('/admin/businesses/:businessId/owner-credentials', async (c) => {
  const session = c.get('session');
  if (session.role !== 'platform_admin') return c.json({ error: 'PLATFORM_ADMIN_ONLY' }, 403);
  const businessId = c.req.param('businessId');
  const schema = z.object({
    ownerPhone: z.string().min(2).max(60).optional(),
    ownerPin: z.string().min(4).max(12).optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'INVALID_CREDENTIALS_PAYLOAD' }, 400);

  const nextPhone = parsed.data.ownerPhone?.trim() || null;
  const nextPin = parsed.data.ownerPin?.trim() || null;
  if (!nextPhone && !nextPin) return c.json({ error: 'INVALID_CREDENTIALS_PAYLOAD' }, 400);

  const sql = getSql(c.env);
  const ownerRows = await sql(
    `SELECT id, phone FROM users WHERE business_id = $1 AND role = 'owner' ORDER BY created_at ASC LIMIT 1`,
    [businessId]
  );
  if (ownerRows.length === 0) return c.json({ error: 'OWNER_NOT_FOUND' }, 404);
  const ownerId = String(ownerRows[0].id);

  if (nextPhone) {
    const conflict = await sql(
      `SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1`,
      [nextPhone, ownerId]
    );
    if (conflict.length > 0) return c.json({ error: 'USERNAME_TAKEN' }, 409);
  }

  await sql(
    `UPDATE users SET
       phone = COALESCE($2, phone),
       pin_hash = COALESCE($3, pin_hash)
     WHERE id = $1 AND business_id = $4 AND role = 'owner'`,
    [ownerId, nextPhone, nextPin ? hashPin(nextPin) : null, businessId]
  );

  return c.json({
    ok: true,
    businessId,
    ownerId,
    ownerPhone: nextPhone ?? String(ownerRows[0].phone),
  });
});

app.get('/admin/businesses/:businessId/overview', async (c) => {
  const session = c.get('session');
  if (session.role !== 'platform_admin') return c.json({ error: 'PLATFORM_ADMIN_ONLY' }, 403);
  const businessId = c.req.param('businessId');
  const sql = getSql(c.env);

  const [branches, staff, products, rentals, payments, retCount] = await Promise.all([
    sql(`SELECT id, name, COALESCE(address, '') AS address, status FROM branches WHERE business_id = $1 ORDER BY created_at ASC`, [businessId]),
    sql(`SELECT u.id, u.name, u.phone, u.role, u.status, COALESCE(up.branch_id, '') AS "branchId" FROM users u LEFT JOIN user_permissions up ON up.user_id = u.id WHERE u.business_id = $1 ORDER BY u.created_at DESC`, [businessId]),
    sql(`SELECT id, name_ta AS "nameTa", name_en AS "nameEn", is_active AS "isActive", global_override_json FROM products WHERE business_id = $1 ORDER BY name_en ASC`, [businessId]),
    sql(`SELECT id, branch_id AS "branchId", staff_id AS "staffId", customer_name AS "customerName", status, start_at AS "startAt", expected_return_at AS "expectedReturnAt", total_expected_amount::float AS "totalExpectedAmount", total_paid::float AS "totalPaid", total_refunded::float AS "totalRefunded", total_overdue_fee::float AS "totalOverdueFee", total_damage_fee::float AS "totalDamageFee" FROM rentals WHERE business_id = $1 ORDER BY start_at DESC LIMIT 200`, [businessId]),
    sql(`SELECT direction, method, amount::float AS amount FROM payments WHERE business_id = $1`, [businessId]),
    sql(`SELECT COUNT(*)::int AS cnt FROM rental_returns WHERE business_id = $1`, [businessId]),
  ]);

  return c.json({
    readOnly: true,
    businessId,
    branches,
    staff,
    products: products.map((p) => {
      const meta = (((p.global_override_json as Record<string, unknown> | null)?.__meta) as Record<string, unknown> | undefined) ?? {};
      return { id: p.id, nameTa: p.nameTa, nameEn: p.nameEn, isActive: p.isActive, preallocatedQty: Number(meta.preallocatedQty ?? 0), usedQty: Number(meta.usedQty ?? 0) };
    }),
    rentals,
    payments,
    returnsCount: Number(retCount[0]?.cnt ?? 0),
  });
});

// ---------------------------------------------------------------------------
// Entitlements (graceful defaults so sync is never blocked)
// ---------------------------------------------------------------------------
app.get('/entitlements/public-key', (c) => c.json({ jwk: null }));
app.get('/entitlements/current', requireAuth, (c) => c.json({ signedToken: '', entitlement: null, serverTime: new Date().toISOString() }));

export default app;
