import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db.js';
import { hashPin, requireAuth } from '../services/authTokens.js';

const supportGrantSchema = z.object({
  businessId: z.string().min(1),
  reason: z.string().min(5),
  durationMinutes: z.number().int().min(5).max(240).default(30),
});

const createBusinessSchema = z.object({
  name: z.string().min(2),
  ownerName: z.string().min(2),
  ownerPhone: z.string().min(4),
  ownerPin: z.string().min(4).max(12),
  planId: z.string().min(1).default('plan_trial'),
  planName: z.string().optional(),
  trialDays: z.number().int().min(1).max(3650).default(30),
  branchName: z.string().min(1).default('Main Branch'),
  preferredLang: z.enum(['ta', 'en']).default('ta'),
});

const updateBusinessSchema = z.object({
  name: z.string().min(2).optional(),
  status: z.enum(['active', 'paused', 'suspended']).optional(),
  planId: z.string().min(1).optional(),
  planName: z.string().optional(),
  subscriptionStatus: z
    .enum(['trial', 'active', 'grace', 'expired', 'paused', 'suspended'])
    .optional(),
  validUntil: z.string().min(4).optional(),
  isComplimentary: z.boolean().optional(),
  isLifetime: z.boolean().optional(),
  reason: z.string().min(3).default('Updated by platform admin'),
});

const resetBusinessSchema = z.object({
  scope: z.enum(['transactions', 'all']).default('transactions'),
  reason: z.string().min(5),
});

const businessNoticeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('renewal_notice'),
    message: z.string().min(2).max(500),
  }),
  z.object({
    kind: z.literal('clear_notice'),
  }),
  z.object({
    kind: z.literal('payment_qr'),
    amount: z.number().min(0),
    upiId: z.string().optional(),
    qrImageUrl: z.string().optional(),
    message: z.string().max(500).optional(),
  }),
  z.object({
    kind: z.literal('clear_payment_qr'),
  }),
]);

export async function adminRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  /**
   * Operational metadata only for platform admins (`Sec 4`).
   * Sensitive customer/transaction details are NOT returned here.
   */
  app.get('/admin/businesses', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const res = await pool.query(
      `SELECT
        b.id,
        b.name,
        b.status,
        b.created_at,
        (SELECT COUNT(*)::int FROM branches br WHERE br.business_id = b.id) AS branch_count,
        (SELECT COUNT(*)::int FROM devices d WHERE d.business_id = b.id AND d.is_active) AS device_count,
        (SELECT COUNT(*)::int FROM users u WHERE u.business_id = b.id AND u.status = 'active') AS active_users,
        (SELECT u.phone FROM users u WHERE u.business_id = b.id AND u.role = 'owner' ORDER BY u.created_at ASC LIMIT 1) AS owner_phone,
        (SELECT MAX(d.last_sync_at) FROM devices d WHERE d.business_id = b.id) AS last_sync_at,
        bs.plan_id,
        sp.name AS plan_name,
        bs.status AS subscription_status,
        bs.is_complimentary,
        bs.is_lifetime,
        bs.valid_until,
        bs.entitlements_override_json,
        sp.billing_cycle
      FROM businesses b
      LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
      LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
      ORDER BY b.created_at DESC`
    );

    return { businesses: res.rows };
  });

  /**
   * Onboards a new shop (business + default Main Branch + initial owner account + subscription + audit).
   */
  app.post('/admin/businesses', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const parsed = createBusinessSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'INVALID_BUSINESS_PAYLOAD', details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const shortId = crypto.randomUUID().slice(0, 8);
    const businessId = `biz_${shortId}`;
    const branchId = `br_${shortId}`;
    const ownerId = `usr_owner_${shortId}`;
    const subId = `sub_${shortId}`;
    const validUntil = new Date(Date.now() + data.trialDays * 86400_000).toISOString();

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [businessId]);

      await client.query(
        `INSERT INTO businesses (id, name, default_currency, default_language, status)
         VALUES ($1, $2, 'INR', $3, 'active')`,
        [businessId, data.name.trim(), data.preferredLang]
      );

      await client.query(
        `INSERT INTO branches (id, business_id, name, status)
         VALUES ($1, $2, $3, 'active')`,
        [branchId, businessId, data.branchName.trim()]
      );

      await client.query(
        `INSERT INTO users (id, business_id, role, name, phone, pin_hash, preferred_lang, status)
         VALUES ($1, $2, 'owner', $3, $4, $5, $6, 'active')`,
        [
          ownerId,
          businessId,
          data.ownerName.trim(),
          data.ownerPhone.trim(),
          hashPin(data.ownerPin),
          data.preferredLang,
        ]
      );

      await client.query(
        `INSERT INTO user_permissions (
          user_id, branch_id, can_give_rent, can_return, can_correct_order, max_correction_amount
        ) VALUES ($1, $2, true, true, true, 999999)`,
        [ownerId, branchId]
      );

      // Ensure referenced plan exists so FK never breaks for fresh DBs
      await client.query(
        `INSERT INTO subscription_plans (id, name, billing_cycle, custom_duration_days, price, default_trial_days)
         VALUES ($1, $2, 'trial', $3, 0, $3)
         ON CONFLICT (id) DO NOTHING`,
        [data.planId, data.planName ?? '30-Day Free Trial', data.trialDays]
      );

      await client.query(
        `INSERT INTO business_subscriptions (
          id, business_id, plan_id, status, valid_until
        ) VALUES ($1, $2, $3, 'trial', $4)`,
        [subId, businessId, data.planId, validUntil]
      );

      await client.query(
        `INSERT INTO audit_logs (id, business_id, actor_id, actor_role, entity_type, entity_id, action, reason, new_value_json)
         VALUES ($1, $2, $3, $4, 'business', $5, 'create_business', $6, $7)`,
        [
          crypto.randomUUID(),
          businessId,
          request.session.userId,
          request.session.role,
          businessId,
          'Onboarded new business',
          JSON.stringify({
            name: data.name.trim(),
            ownerPhone: data.ownerPhone.trim(),
            planId: data.planId,
            validUntil,
          }),
        ]
      );

      await client.query('COMMIT');
      return reply.code(201).send({
        business: {
          id: businessId,
          name: data.name.trim(),
          status: 'active',
          branch_count: 1,
          device_count: 0,
          active_users: 1,
          last_sync_at: null,
          plan_id: data.planId,
          plan_name: data.planName ?? '30-Day Free Trial',
          subscription_status: 'trial',
          is_complimentary: false,
          is_lifetime: false,
          valid_until: validUntil,
        },
        owner: {
          id: ownerId,
          name: data.ownerName.trim(),
          phone: data.ownerPhone.trim(),
          branchId,
        },
      });
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  /**
   * Modifies a business's profile, plan, subscription status, validity date, or flags (audited).
   */
  app.patch('/admin/businesses/:businessId', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const { businessId } = request.params as { businessId: string };
    const parsed = updateBusinessSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'INVALID_UPDATE_PAYLOAD', details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [businessId]);

      if (data.name !== undefined || data.status !== undefined) {
        await client.query(
          `UPDATE businesses SET
             name = COALESCE($2, name),
             status = COALESCE($3, status)
           WHERE id = $1`,
          [businessId, data.name?.trim() ?? null, data.status ?? null]
        );
      }

      if (data.planId) {
        await client.query(
          `INSERT INTO subscription_plans (id, name, billing_cycle, custom_duration_days, price, default_trial_days)
           VALUES ($1, $2, 'trial', 30, 0, 30)
           ON CONFLICT (id) DO NOTHING`,
          [data.planId, data.planName ?? data.planId]
        );
      }

      if (
        data.planId !== undefined ||
        data.subscriptionStatus !== undefined ||
        data.validUntil !== undefined ||
        data.isComplimentary !== undefined ||
        data.isLifetime !== undefined
      ) {
        await client.query(
          `UPDATE business_subscriptions SET
             plan_id = COALESCE($2, plan_id),
             status = COALESCE($3, status),
             valid_until = COALESCE($4::timestamptz, valid_until),
             is_complimentary = COALESCE($5, is_complimentary),
             is_lifetime = COALESCE($6, is_lifetime),
             version = version + 1,
             updated_at = now()
           WHERE business_id = $1`,
          [
            businessId,
            data.planId ?? null,
            data.subscriptionStatus ?? null,
            data.validUntil ?? null,
            data.isComplimentary ?? null,
            data.isLifetime ?? null,
          ]
        );
      }

      await client.query(
        `INSERT INTO audit_logs (id, business_id, actor_id, actor_role, entity_type, entity_id, action, reason, new_value_json)
         VALUES ($1, $2, $3, $4, 'business', $5, 'update_business', $6, $7)`,
        [
          crypto.randomUUID(),
          businessId,
          request.session.userId,
          request.session.role,
          businessId,
          data.reason,
          JSON.stringify(data),
        ]
      );

      const updated = await client.query(
        `SELECT
          b.id,
          b.name,
          b.status,
          (SELECT COUNT(*)::int FROM branches br WHERE br.business_id = b.id) AS branch_count,
          (SELECT COUNT(*)::int FROM devices d WHERE d.business_id = b.id AND d.is_active) AS device_count,
          (SELECT COUNT(*)::int FROM users u WHERE u.business_id = b.id AND u.status = 'active') AS active_users,
          (SELECT MAX(d.last_sync_at) FROM devices d WHERE d.business_id = b.id) AS last_sync_at,
          bs.plan_id,
          sp.name AS plan_name,
          bs.status AS subscription_status,
          bs.is_complimentary,
          bs.is_lifetime,
          bs.valid_until
        FROM businesses b
        LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
        LEFT JOIN subscription_plans sp ON sp.id = bs.plan_id
        WHERE b.id = $1`,
        [businessId]
      );

      await client.query('COMMIT');
      if (updated.rowCount === 0) {
        return reply.code(404).send({ error: 'BUSINESS_NOT_FOUND' });
      }
      return { business: updated.rows[0] };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  /**
   * Resets a business's operational data (transactions only, or full wipe keeping Owner login).
   * Every reset is mandatory-reason audited.
   */
  app.post('/admin/businesses/:businessId/reset', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const { businessId } = request.params as { businessId: string };
    const parsed = resetBusinessSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'INVALID_RESET_PAYLOAD', details: parsed.error.flatten() });
    }

    const { scope, reason } = parsed.data;
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [businessId]);

      // Clear transaction-level tables in FK-safe order
      await client.query(
        `DELETE FROM rental_returns WHERE rental_id IN (SELECT id FROM rentals WHERE business_id = $1)`,
        [businessId]
      );
      await client.query(
        `DELETE FROM rental_items WHERE rental_id IN (SELECT id FROM rentals WHERE business_id = $1)`,
        [businessId]
      );
      await client.query(`DELETE FROM order_adjustments WHERE business_id = $1`, [businessId]);
      await client.query(`DELETE FROM payments WHERE business_id = $1`, [businessId]);
      await client.query(`DELETE FROM stock_movements WHERE business_id = $1`, [businessId]);
      await client.query(`DELETE FROM rentals WHERE business_id = $1`, [businessId]);
      await client.query(`DELETE FROM customers WHERE business_id = $1`, [businessId]);
      await client.query(`DELETE FROM sync_conflicts WHERE business_id = $1`, [businessId]);
      await client.query(`DELETE FROM processed_sync_ops WHERE business_id = $1`, [businessId]);
      await client.query(
        `UPDATE device_stock_allocations SET used_qty = 0, updated_at = now() WHERE business_id = $1`,
        [businessId]
      );

      if (scope === 'all') {
        await client.query(`DELETE FROM device_stock_allocations WHERE business_id = $1`, [
          businessId,
        ]);
        await client.query(`DELETE FROM products WHERE business_id = $1`, [businessId]);
        // Remove non-owner staff permissions & accounts, keeping Owner login intact
        await client.query(
          `DELETE FROM user_permissions
           WHERE user_id IN (SELECT id FROM users WHERE business_id = $1 AND role = 'staff')`,
          [businessId]
        );
        await client.query(`DELETE FROM users WHERE business_id = $1 AND role = 'staff'`, [
          businessId,
        ]);
      }

      await client.query(
        `INSERT INTO audit_logs (id, business_id, actor_id, actor_role, entity_type, entity_id, action, reason, new_value_json)
         VALUES ($1, $2, $3, $4, 'business', $5, 'reset_business', $6, $7)`,
        [
          crypto.randomUUID(),
          businessId,
          request.session.userId,
          request.session.role,
          businessId,
          reason,
          JSON.stringify({ scope }),
        ]
      );

      await client.query('COMMIT');
      return { ok: true, businessId, scope };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  /**
   * Sends a custom renewal notification or pushes a payment QR lock to a business (audited).
   * Stored in `business_subscriptions.entitlements_override_json` (no migration needed).
   */
  app.post('/admin/businesses/:businessId/control', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const { businessId } = request.params as { businessId: string };
    const parsed = businessNoticeSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply
        .code(400)
        .send({ error: 'INVALID_CONTROL_PAYLOAD', details: parsed.error.flatten() });
    }

    const data = parsed.data;
    const nowIso = new Date().toISOString();
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [businessId]);

      const subRes = await client.query<{
        id: string;
        entitlements_override_json: Record<string, unknown> | null;
      }>(
        `SELECT id, entitlements_override_json FROM business_subscriptions WHERE business_id = $1 LIMIT 1`,
        [businessId]
      );
      if (subRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ error: 'SUBSCRIPTION_NOT_FOUND' });
      }

      const current = { ...(subRes.rows[0].entitlements_override_json ?? {}) };
      if (data.kind === 'renewal_notice') {
        current.__notice = { message: data.message.trim(), sentAt: nowIso };
      } else if (data.kind === 'clear_notice') {
        delete current.__notice;
      } else if (data.kind === 'payment_qr') {
        current.__paymentQr = {
          active: true,
          amount: data.amount,
          upiId: data.upiId?.trim() || '',
          qrImageUrl: data.qrImageUrl || '',
          message: data.message?.trim() || 'Renewal payment due. Please complete payment to continue.',
          sentAt: nowIso,
        };
      } else if (data.kind === 'clear_payment_qr') {
        delete current.__paymentQr;
      }

      await client.query(
        `UPDATE business_subscriptions
         SET entitlements_override_json = $2::jsonb, version = version + 1, updated_at = now()
         WHERE business_id = $1`,
        [businessId, JSON.stringify(current)]
      );

      await client.query(
        `INSERT INTO audit_logs (id, business_id, actor_id, actor_role, entity_type, entity_id, action, reason, new_value_json)
         VALUES ($1, $2, $3, $4, 'business_control', $5, $6, $7, $8)`,
        [
          crypto.randomUUID(),
          businessId,
          request.session.userId,
          request.session.role,
          businessId,
          data.kind,
          data.kind === 'renewal_notice' ? data.message : data.kind,
          JSON.stringify(data),
        ]
      );

      await client.query('COMMIT');
      return {
        ok: true,
        businessId,
        notice: current.__notice ?? null,
        paymentQr: current.__paymentQr ?? null,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  /**
   * Resets a business owner's login username/phone and/or PIN (platform admin only, audited).
   */
  app.post('/admin/businesses/:businessId/owner-credentials', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const { businessId } = request.params as { businessId: string };
    const schema = z.object({
      ownerPhone: z.string().min(2).max(60).optional(),
      ownerPin: z.string().min(4).max(12).optional(),
    });
    const parsed = schema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_CREDENTIALS_PAYLOAD' });
    }

    const nextPhone = parsed.data.ownerPhone?.trim() || null;
    const nextPin = parsed.data.ownerPin?.trim() || null;
    if (!nextPhone && !nextPin) {
      return reply.code(400).send({ error: 'INVALID_CREDENTIALS_PAYLOAD' });
    }

    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [businessId]);

      const ownerRes = await client.query<{ id: string; phone: string }>(
        `SELECT id, phone FROM users WHERE business_id = $1 AND role = 'owner' ORDER BY created_at ASC LIMIT 1`,
        [businessId]
      );
      if (ownerRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return reply.code(404).send({ error: 'OWNER_NOT_FOUND' });
      }
      const owner = ownerRes.rows[0];

      if (nextPhone) {
        const conflict = await client.query(
          `SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1`,
          [nextPhone, owner.id]
        );
        if ((conflict.rowCount ?? 0) > 0) {
          await client.query('ROLLBACK');
          return reply.code(409).send({ error: 'USERNAME_TAKEN' });
        }
      }

      await client.query(
        `UPDATE users SET
           phone = COALESCE($2, phone),
           pin_hash = COALESCE($3, pin_hash)
         WHERE id = $1 AND business_id = $4 AND role = 'owner'`,
        [owner.id, nextPhone, nextPin ? hashPin(nextPin) : null, businessId]
      );

      await client.query(
        `INSERT INTO audit_logs (id, business_id, actor_id, actor_role, entity_type, entity_id, action, reason, new_value_json)
         VALUES ($1, $2, $3, $4, 'owner_credentials', $5, 'reset_owner_credentials', $6, $7)`,
        [
          crypto.randomUUID(),
          businessId,
          request.session.userId,
          request.session.role,
          owner.id,
          'Admin reset owner login credentials',
          JSON.stringify({
            ownerPhone: nextPhone ?? owner.phone,
            pinReset: Boolean(nextPin),
          }),
        ]
      );

      await client.query('COMMIT');
      return {
        ok: true,
        businessId,
        ownerId: owner.id,
        ownerPhone: nextPhone ?? owner.phone,
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  /**
   * Read-only Owner Portal snapshot for Platform Admin analysis (audited).
   * Editing is disabled by default on the UI.
   */
  app.get('/admin/businesses/:businessId/overview', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const { businessId } = request.params as { businessId: string };
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_business_id', $1, true)`, [businessId]);

      const [branchesRes, staffRes, productsRes, rentalsRes, paymentsRes, returnsRes] =
        await Promise.all([
          client.query(
            `SELECT id, name, COALESCE(address, '') AS address, status
             FROM branches WHERE business_id = $1 ORDER BY created_at ASC`,
            [businessId]
          ),
          client.query(
            `SELECT u.id, u.name, u.phone, u.role, u.status, COALESCE(up.branch_id, '') AS "branchId"
             FROM users u
             LEFT JOIN user_permissions up ON up.user_id = u.id
             WHERE u.business_id = $1 ORDER BY u.created_at DESC`,
            [businessId]
          ),
          client.query(
            `SELECT id, name_ta AS "nameTa", name_en AS "nameEn", is_active AS "isActive", global_override_json
             FROM products WHERE business_id = $1 ORDER BY name_en ASC`,
            [businessId]
          ),
          client.query(
            `SELECT id, branch_id AS "branchId", staff_id AS "staffId", customer_name AS "customerName",
                    status, start_at AS "startAt", expected_return_at AS "expectedReturnAt",
                    total_expected_amount::float AS "totalExpectedAmount",
                    total_paid::float AS "totalPaid",
                    total_refunded::float AS "totalRefunded",
                    total_overdue_fee::float AS "totalOverdueFee",
                    total_damage_fee::float AS "totalDamageFee"
             FROM rentals WHERE business_id = $1 ORDER BY start_at DESC LIMIT 200`,
            [businessId]
          ),
          client.query(
            `SELECT direction, method, amount::float AS amount
             FROM payments WHERE business_id = $1`,
            [businessId]
          ),
          client.query(
            `SELECT COUNT(*)::int AS cnt FROM rental_returns WHERE business_id = $1`,
            [businessId]
          ),
        ]);

      await client.query(
        `INSERT INTO audit_logs (id, business_id, actor_id, actor_role, entity_type, entity_id, action, reason, new_value_json)
         VALUES ($1, $2, $3, $4, 'business_overview', $5, 'view_owner_overview', $6, $7)`,
        [
          crypto.randomUUID(),
          businessId,
          request.session.userId,
          request.session.role,
          businessId,
          'Opened read-only Owner Portal view',
          JSON.stringify({ readOnly: true }),
        ]
      );

      await client.query('COMMIT');
      return {
        readOnly: true,
        businessId,
        branches: branchesRes.rows,
        staff: staffRes.rows,
        products: productsRes.rows.map((p) => {
          const meta =
            ((p.global_override_json as Record<string, unknown> | null)?.__meta as
              | Record<string, unknown>
              | undefined) ?? {};
          return {
            id: p.id,
            nameTa: p.nameTa,
            nameEn: p.nameEn,
            isActive: p.isActive,
            preallocatedQty: Number(meta.preallocatedQty ?? 0),
            usedQty: Number(meta.usedQty ?? 0),
          };
        }),
        rentals: rentalsRes.rows,
        payments: paymentsRes.rows,
        returnsCount: Number(returnsRes.rows[0]?.cnt ?? 0),
      };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  });

  /**
   * Grants time-limited, audited support access to inspect a tenant (`Sec 4`).
   */
  app.post('/admin/support-access', async (request, reply) => {
    if (request.session?.role !== 'platform_admin') {
      return reply.code(403).send({ error: 'PLATFORM_ADMIN_ONLY' });
    }

    const parsed = supportGrantSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_SUPPORT_ACCESS_REQUEST' });
    }

    const { businessId, reason, durationMinutes } = parsed.data;
    const id = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + durationMinutes * 60_000);

    await pool.query(
      `INSERT INTO support_access_grants (id, business_id, platform_admin_id, reason, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, businessId, request.session.userId, reason, expiresAt.toISOString()]
    );

    await pool.query(
      `INSERT INTO audit_logs (id, business_id, actor_id, actor_role, entity_type, entity_id, action, reason, new_value_json)
       VALUES ($1, $2, $3, $4, 'support_access_grant', $5, 'grant', $6, $7)`,
      [
        crypto.randomUUID(),
        businessId,
        request.session.userId,
        request.session.role,
        id,
        reason,
        JSON.stringify({ expiresAt: expiresAt.toISOString(), durationMinutes }),
      ]
    );

    return { id, businessId, expiresAt: expiresAt.toISOString() };
  });
}
