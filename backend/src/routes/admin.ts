import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db.js';
import { requireAuth } from '../services/authTokens.js';

const supportGrantSchema = z.object({
  businessId: z.string().min(1),
  reason: z.string().min(5),
  durationMinutes: z.number().int().min(5).max(240).default(30),
});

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
        (SELECT MAX(d.last_sync_at) FROM devices d WHERE d.business_id = b.id) AS last_sync_at,
        bs.status AS subscription_status,
        bs.valid_until
      FROM businesses b
      LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
      ORDER BY b.created_at DESC`
    );

    return { businesses: res.rows };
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
