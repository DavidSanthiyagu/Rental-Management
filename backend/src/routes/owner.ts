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

export async function ownerRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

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
