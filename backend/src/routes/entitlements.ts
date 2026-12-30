import type { FastifyInstance } from 'fastify';
import { pool } from '../db.js';
import { requireAuth, requireTenant } from '../services/authTokens.js';
import {
  getPublicKeyJwk,
  signEntitlementPayload,
  type EntitlementPayload,
} from '../services/entitlementSigner.js';

export async function entitlementRoutes(app: FastifyInstance) {
  /** Public ECDSA P-256 JWK used by the PWA Web Crypto verifier. */
  app.get('/entitlements/public-key', async () => {
    return {
      algorithm: 'ECDSA',
      namedCurve: 'P-256',
      hash: 'SHA-256',
      jwk: getPublicKeyJwk(),
    };
  });

  /**
   * Returns the authoritative server-issued signed entitlement token (`SUB-13`–`SUB-18`).
   * Devices cache this in IndexedDB for temporary offline enforcement.
   */
  app.get('/entitlements/current', { preHandler: requireAuth }, async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;

    const res = await pool.query<{
      plan_id: string;
      plan_name: string;
      version: number;
      server_seq: string;
      status: EntitlementPayload['status'];
      valid_until: Date;
      grace_period_days: number;
      offline_allowance_hours: number;
      offline_allowance_exceeded_action: 'warn_only' | 'block_new_rentals';
      entitlements_json: Record<string, unknown>;
    }>(
      `SELECT
        bs.plan_id,
        sp.name AS plan_name,
        bs.version,
        bs.server_seq,
        bs.status,
        bs.valid_until,
        COALESCE(bs.grace_period_days_override, sp.default_grace_period_days) AS grace_period_days,
        COALESCE(bs.offline_allowance_hours_override, sp.default_offline_allowance_hours) AS offline_allowance_hours,
        COALESCE(bs.offline_allowance_exceeded_action_override, sp.offline_allowance_exceeded_action) AS offline_allowance_exceeded_action,
        COALESCE(bs.entitlements_override_json, sp.entitlements_json) AS entitlements_json
      FROM business_subscriptions bs
      JOIN subscription_plans sp ON sp.id = bs.plan_id
      WHERE bs.business_id = $1
      ORDER BY bs.updated_at DESC
      LIMIT 1`,
      [businessId]
    );

    const row = res.rows[0];
    if (!row) {
      return reply.code(404).send({ error: 'NO_ACTIVE_SUBSCRIPTION' });
    }

    const payload: EntitlementPayload = {
      planId: row.plan_id,
      planName: row.plan_name,
      planVersion: row.version,
      serverSeq: Number(row.server_seq),
      status: row.status,
      businessId,
      validUntil: row.valid_until.toISOString(),
      gracePeriodDays: row.grace_period_days,
      offlineAllowanceHours: row.offline_allowance_hours,
      offlineAllowanceExceededAction: row.offline_allowance_exceeded_action,
      issuedAt: new Date().toISOString(),
      limits: row.entitlements_json,
    };

    const signedToken = signEntitlementPayload(payload);

    return {
      signedToken,
      entitlement: payload,
      serverTime: payload.issuedAt,
    };
  });
}
