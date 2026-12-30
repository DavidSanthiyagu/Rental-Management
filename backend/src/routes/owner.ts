import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db.js';
import { hashPin, requireAuth, requireTenant } from '../services/authTokens.js';

const upsertStaffSchema = z.object({
  userId: z.string().min(1).optional(),
  name: z.string().min(1),
  phone: z.string().min(4),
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

const upsertBranchSchema = z.object({
  id: z.string().min(1).optional(),
  name: z.string().min(1),
  address: z.string().optional(),
  defaultHourlyRate: z.number().min(0).default(50),
  defaultDailyRate: z.number().min(0).default(180),
  isActive: z.boolean().default(true),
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

export async function ownerRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  /** Lists all products for the owner's business (includes UI metadata stored in JSON). */
  app.get('/owner/products', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;

    const res = await pool.query<{
      id: string;
      business_id: string;
      category_ta: string;
      name_ta: string;
      name_en: string;
      unit_ta: string;
      default_rental_mode: 'hourly' | 'daily';
      global_override_json: Record<string, unknown> | null;
      branch_override_json: Record<string, unknown> | null;
      default_deposit: string;
      overdue_rate_per_unit: string;
      is_active: boolean;
    }>(
      `SELECT id, business_id, category_ta, name_ta, name_en, unit_ta,
              default_rental_mode, global_override_json, branch_override_json,
              default_deposit, overdue_rate_per_unit, is_active
       FROM products
       WHERE business_id = $1
       ORDER BY updated_at DESC`,
      [businessId]
    );

    const products = res.rows.map((row) => {
      const meta = (row.global_override_json?.__meta as Record<string, unknown> | undefined) ?? {};
      const globalOverride = { ...(row.global_override_json ?? {}) };
      delete globalOverride.__meta;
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
        globalOverride,
        branchOverride: row.branch_override_json ?? undefined,
        defaultDeposit: Number(row.default_deposit) || 0,
        overdueRatePerUnit: Number(row.overdue_rate_per_unit) || 0,
        preallocatedQty: Number(meta.preallocatedQty) || 0,
        usedQty: Number(meta.usedQty) || 0,
        isActive: row.is_active,
        isFavorite: Boolean(meta.isFavorite),
      };
    });

    return { products };
  });

  /** Creates or updates a catalog product for the owner's business. */
  app.post('/owner/products', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;
    if (request.session?.role !== 'owner' && request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'OWNER_ONLY' });
    }

    const parsed = upsertProductSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'INVALID_PRODUCT_PAYLOAD', details: parsed.error.flatten() });
    }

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

    await pool.query(
      `INSERT INTO products (
        id, business_id, category_ta, name_ta, name_en, unit_ta,
        default_rental_mode, global_override_json, branch_override_json,
        default_deposit, overdue_rate_per_unit, is_active, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12, now())
      ON CONFLICT (id) DO UPDATE SET
        category_ta = EXCLUDED.category_ta,
        name_ta = EXCLUDED.name_ta,
        name_en = EXCLUDED.name_en,
        unit_ta = EXCLUDED.unit_ta,
        default_rental_mode = EXCLUDED.default_rental_mode,
        global_override_json = EXCLUDED.global_override_json,
        branch_override_json = EXCLUDED.branch_override_json,
        default_deposit = EXCLUDED.default_deposit,
        overdue_rate_per_unit = EXCLUDED.overdue_rate_per_unit,
        is_active = EXCLUDED.is_active,
        updated_at = now()
      WHERE products.business_id = $2`,
      [
        p.id,
        businessId,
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

    return { ok: true, id: p.id };
  });

  /** Deletes an unused product, or soft-archives it when rental history references it. */
  app.delete('/owner/products/:productId', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;
    if (request.session?.role !== 'owner' && request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'OWNER_ONLY' });
    }

    const { productId } = request.params as { productId: string };
    const refs = await pool.query<{ cnt: string }>(
      `SELECT COUNT(*)::text AS cnt FROM rental_items WHERE product_id = $1`,
      [productId]
    );
    if (Number(refs.rows[0]?.cnt ?? 0) > 0) {
      await pool.query(
        `UPDATE products SET is_active = false, updated_at = now() WHERE id = $1 AND business_id = $2`,
        [productId, businessId]
      );
      return { ok: true, status: 'archived' };
    }
    await pool.query(`DELETE FROM products WHERE id = $1 AND business_id = $2`, [
      productId,
      businessId,
    ]);
    return { ok: true, status: 'deleted' };
  });

  /** Lists all branches for the owner's business. */
  app.get('/owner/branches', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;

    const res = await pool.query(
      `SELECT
        id,
        business_id AS "businessId",
        name,
        COALESCE(address, '') AS address,
        COALESCE(default_hourly_rate, 50)::float AS "defaultHourlyRate",
        COALESCE(default_daily_rate, 180)::float AS "defaultDailyRate",
        (status = 'active') AS "isActive"
      FROM branches
      WHERE business_id = $1
      ORDER BY created_at ASC`,
      [businessId]
    );
    return { branches: res.rows };
  });

  /** Creates or updates a branch for the owner's business. */
  app.post('/owner/branches', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;
    if (request.session?.role !== 'owner' && request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'OWNER_ONLY' });
    }

    const parsed = upsertBranchSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'INVALID_BRANCH_PAYLOAD', details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const id = data.id ?? `br_${crypto.randomUUID().slice(0, 8)}`;
    const status = data.isActive ? 'active' : 'inactive';

    await pool.query(
      `INSERT INTO branches (id, business_id, name, address, default_hourly_rate, default_daily_rate, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (id) DO UPDATE SET
         name = EXCLUDED.name,
         address = EXCLUDED.address,
         default_hourly_rate = EXCLUDED.default_hourly_rate,
         default_daily_rate = EXCLUDED.default_daily_rate,
         status = EXCLUDED.status
       WHERE branches.business_id = $2`,
      [
        id,
        businessId,
        data.name.trim(),
        data.address?.trim() ?? null,
        data.defaultHourlyRate,
        data.defaultDailyRate,
        status,
      ]
    );

    return {
      branch: {
        id,
        businessId,
        name: data.name.trim(),
        address: data.address?.trim() ?? '',
        defaultHourlyRate: data.defaultHourlyRate,
        defaultDailyRate: data.defaultDailyRate,
        isActive: data.isActive,
      },
    };
  });

  /** Toggles a branch active/inactive status. */
  app.patch('/owner/branches/:branchId/toggle', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;
    if (request.session?.role !== 'owner' && request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'OWNER_ONLY' });
    }

    const { branchId } = request.params as { branchId: string };
    const res = await pool.query<{ status: string }>(
      `UPDATE branches
       SET status = CASE WHEN status = 'active' THEN 'inactive' ELSE 'active' END
       WHERE id = $1 AND business_id = $2
       RETURNING status`,
      [branchId, businessId]
    );
    if (res.rowCount === 0) {
      return reply.code(404).send({ error: 'BRANCH_NOT_FOUND' });
    }
    return { ok: true, branchId, isActive: res.rows[0].status === 'active' };
  });

  /** Lists active/inactive staff for the owner's business (never exposes pin_hash). */
  app.get('/owner/staff', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;
    if (request.session?.role !== 'owner' && request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'OWNER_ONLY' });
    }

    const res = await pool.query(
      `SELECT
        u.id AS "userId",
        u.name,
        u.phone,
        u.role,
        u.preferred_lang AS "preferredLang",
        u.status,
        COALESCE(up.branch_id, 'br_main_001') AS "branchId",
        COALESCE(up.can_give_rent, true) AS "canGiveRent",
        COALESCE(up.can_return, true) AS "canReturn",
        COALESCE(up.can_correct_order, false) AS "canCorrectOrder",
        COALESCE(up.max_correction_amount, 0)::float AS "maxCorrectionAmount"
      FROM users u
      LEFT JOIN user_permissions up ON up.user_id = u.id
      WHERE u.business_id = $1
      ORDER BY u.created_at DESC`,
      [businessId]
    );

    return { staff: res.rows };
  });

  /** Creates or updates a staff account with scrypt-hashed PIN and branch permissions. */
  app.post('/owner/staff', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;
    if (request.session?.role !== 'owner' && request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'OWNER_ONLY' });
    }

    const parsed = upsertStaffSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_STAFF_PAYLOAD', details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const userId = data.userId ?? `usr_${crypto.randomUUID().slice(0, 8)}`;

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [businessId]);

      // Ensure branch exists in this tenant so FK never fails for newly created local branches
      await client.query(
        `INSERT INTO branches (id, business_id, name, status)
         VALUES ($1, $2, $3, 'active')
         ON CONFLICT (id) DO NOTHING`,
        [data.branchId, businessId, data.branchName ?? data.branchId]
      );

      const existing = await client.query<{ id: string; pin_hash: string }>(
        `SELECT id, pin_hash FROM users WHERE id = $1 AND business_id = $2`,
        [userId, businessId]
      );

      if (existing.rowCount === 0) {
        if (!data.pin) {
          await client.query('ROLLBACK');
          return reply.code(400).send({ error: 'PIN_REQUIRED_FOR_NEW_STAFF' });
        }
        await client.query(
          `INSERT INTO users (id, business_id, role, name, phone, pin_hash, preferred_lang, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'active')`,
          [
            userId,
            businessId,
            data.role,
            data.name.trim(),
            data.phone.trim(),
            hashPin(data.pin),
            data.preferredLang,
          ]
        );
      } else {
        const nextPinHash = data.pin ? hashPin(data.pin) : existing.rows[0].pin_hash;
        await client.query(
          `UPDATE users SET
             name = $2,
             phone = $3,
             role = $4,
             pin_hash = $5,
             preferred_lang = $6,
             status = 'active'
           WHERE id = $1 AND business_id = $7`,
          [
            userId,
            data.name.trim(),
            data.phone.trim(),
            data.role,
            nextPinHash,
            data.preferredLang,
            businessId,
          ]
        );
      }

      // Replace permissions for this branch assignment
      await client.query(`DELETE FROM user_permissions WHERE user_id = $1`, [userId]);
      await client.query(
        `INSERT INTO user_permissions (
          user_id, branch_id, can_give_rent, can_return, can_correct_order, max_correction_amount
        ) VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          userId,
          data.branchId,
          data.canGiveRent,
          data.canReturn,
          data.canCorrectOrder,
          data.maxCorrectionAmount,
        ]
      );

      await client.query('COMMIT');
      return {
        staff: {
          userId,
          name: data.name.trim(),
          phone: data.phone.trim(),
          role: data.role,
          branchId: data.branchId,
          canGiveRent: data.canGiveRent,
          canReturn: data.canReturn,
          canCorrectOrder: data.canCorrectOrder,
          maxCorrectionAmount: data.maxCorrectionAmount,
        },
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  /** Soft-deactivates a staff account so past rental history stays intact. */
  app.delete('/owner/staff/:userId', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;
    if (request.session?.role !== 'owner' && request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'OWNER_ONLY' });
    }

    const { userId } = request.params as { userId: string };
    await pool.query(
      `UPDATE users SET status = 'inactive' WHERE id = $1 AND business_id = $2`,
      [userId, businessId]
    );
    return { ok: true, userId };
  });
}
