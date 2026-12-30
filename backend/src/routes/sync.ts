import crypto from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { withTenant } from '../db.js';
import { requireAuth, requireTenant } from '../services/authTokens.js';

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

export async function syncRoutes(app: FastifyInstance) {
  app.addHook('preHandler', requireAuth);

  /**
   * Idempotent batch sync push (`Sec 3`):
   * - Duplicate `operationId`s are safely acknowledged without re-applying.
   * - Conflicting rental version updates are recorded in `sync_conflicts`
   *   and NEVER silently overwritten.
   */
  app.post('/sync/push', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;

    const parsed = pushSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_SYNC_PAYLOAD', details: parsed.error.flatten() });
    }

    const { deviceId, appVersion, operations } = parsed.data;
    const results: Array<{
      operationId: string;
      status: 'applied' | 'duplicate' | 'conflict';
      conflictId?: string;
    }> = [];

    await withTenant(businessId, async (client) => {
      for (const op of operations) {
        // 1. Idempotency check
        const existing = await client.query<{ status: string }>(
          `SELECT status FROM processed_sync_ops WHERE business_id = $1 AND operation_id = $2`,
          [businessId, op.operationId]
        );
        if (existing.rowCount && existing.rowCount > 0) {
          results.push({ operationId: op.operationId, status: 'duplicate' });
          continue;
        }

        let opStatus: 'applied' | 'conflict' = 'applied';
        let conflictId: string | undefined;

        if (op.entityType === 'rental' && op.action === 'create') {
          const order = (op.payload.order ?? op.payload) as Record<string, unknown>;
          await client.query(
            `INSERT INTO rentals (
              id, business_id, branch_id, device_id, staff_id, customer_id,
              customer_name, customer_phone, status, start_at, expected_return_at,
              total_deposit, total_expected_amount, total_paid, total_refunded,
              total_overdue_fee, total_damage_fee, version
            ) VALUES (
              $1, $2, $3, $4, $5, $6,
              $7, $8, $9, $10, $11,
              $12, $13, $14, $15,
              $16, $17, $18
            ) ON CONFLICT (id) DO NOTHING`,
            [
              order.id ?? op.entityId,
              businessId,
              order.branchId ?? 'br_main_001',
              order.deviceId ?? deviceId,
              order.staffId ?? request.session!.userId,
              order.customerId ?? null,
              order.customerName ?? 'Walk-in',
              order.customerPhone ?? null,
              order.status ?? 'active',
              order.startAt ?? new Date().toISOString(),
              order.expectedReturnAt ?? new Date().toISOString(),
              Number(order.totalDeposit ?? 0),
              Number(order.totalExpectedAmount ?? 0),
              Number(order.totalPaid ?? 0),
              Number(order.totalRefunded ?? 0),
              Number(order.totalOverdueFee ?? 0),
              Number(order.totalDamageFee ?? 0),
              Number(order.version ?? 1),
            ]
          );
        } else if (op.entityType === 'rental' && op.action === 'update') {
          const serverRes = await client.query<{ version: number }>(
            `SELECT version FROM rentals WHERE id = $1`,
            [op.entityId]
          );
          const serverRow = serverRes.rows[0];
          const clientPatch = (op.payload.patch ?? op.payload) as Record<string, unknown>;
          const incomingVersion = Number(clientPatch.version ?? 1);

          // Conflict detected if server is already at or ahead of the incoming version
          if (serverRow && serverRow.version >= incomingVersion) {
            opStatus = 'conflict';
            conflictId = crypto.randomUUID();
            await client.query(
              `INSERT INTO sync_conflicts (
                id, business_id, operation_id, entity_type, entity_id,
                client_payload_json, server_snapshot_json
              ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
              [
                conflictId,
                businessId,
                op.operationId,
                op.entityType,
                op.entityId,
                JSON.stringify(op.payload),
                JSON.stringify(serverRow),
              ]
            );
          } else if (serverRow) {
            await client.query(
              `UPDATE rentals SET
                status = COALESCE($2, status),
                total_expected_amount = COALESCE($3, total_expected_amount),
                total_deposit = COALESCE($4, total_deposit),
                version = $5,
                updated_at = now()
               WHERE id = $1`,
              [
                op.entityId,
                clientPatch.status ?? null,
                clientPatch.totalExpectedAmount ?? null,
                clientPatch.totalDeposit ?? null,
                incomingVersion,
              ]
            );
          }
        } else if (op.entityType === 'payment' && op.action === 'create') {
          const p = op.payload;
          await client.query(
            `INSERT INTO payments (
              id, operation_id, business_id, branch_id, rental_id,
              direction, method, amount, paid_at, staff_id, device_id
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
            ON CONFLICT (operation_id) DO NOTHING`,
            [
              p.id ?? crypto.randomUUID(),
              op.operationId,
              businessId,
              p.branchId ?? 'br_main_001',
              p.rentalId,
              p.direction ?? 'in',
              p.method ?? 'cash',
              Number(p.amount ?? 0),
              p.paidAt ?? new Date().toISOString(),
              p.staffId ?? request.session!.userId,
              p.deviceId ?? deviceId,
            ]
          );
        } else if (op.entityType === 'rental_return' && op.action === 'return') {
          const r = op.payload;
          await client.query(
            `INSERT INTO rental_returns (
              id, operation_id, business_id, rental_id, rental_item_id,
              qty_returned, qty_damaged, damage_note, overdue_fee,
              damage_fee, refund_amount, returned_at, staff_id, device_id
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14)
            ON CONFLICT (operation_id) DO NOTHING`,
            [
              r.id ?? crypto.randomUUID(),
              op.operationId,
              businessId,
              r.rentalId,
              r.rentalItemId,
              Number(r.qtyReturned ?? 0),
              Number(r.qtyDamaged ?? 0),
              r.damageNote ?? null,
              Number(r.overdueFee ?? 0),
              Number(r.damageFee ?? 0),
              Number(r.refundAmount ?? 0),
              r.returnedAt ?? new Date().toISOString(),
              r.staffId ?? request.session!.userId,
              r.deviceId ?? deviceId,
            ]
          );
        }

        await client.query(
          `INSERT INTO processed_sync_ops (business_id, operation_id, entity_type, entity_id, status)
           VALUES ($1, $2, $3, $4, $5)`,
          [businessId, op.operationId, op.entityType, op.entityId, opStatus]
        );

        results.push({ operationId: op.operationId, status: opStatus, conflictId });
      }

      await client.query(
        `UPDATE devices SET last_sync_at = now(), last_seen_at = now(), app_version = COALESCE($2, app_version)
         WHERE id = $1 AND business_id = $3`,
        [deviceId, appVersion ?? null, businessId]
      );
    });

    return {
      syncedAt: new Date().toISOString(),
      results,
    };
  });

  app.get('/sync/pull', async (request, reply) => {
    const businessId = requireTenant(request, reply);
    if (!businessId) return;

    const query = request.query as { sinceSeq?: string };
    const sinceSeq = Number(query.sinceSeq ?? 0) || 0;

    const data = await withTenant(businessId, async (client) => {
      const rentalsRes = await client.query(
        `SELECT * FROM rentals WHERE server_seq > $1 ORDER BY server_seq ASC LIMIT 500`,
        [sinceSeq]
      );
      const productsRes = await client.query(
        `SELECT * FROM products ORDER BY name_en ASC`
      );
      const conflictsRes = await client.query(
        `SELECT * FROM sync_conflicts WHERE status = 'open' ORDER BY created_at DESC LIMIT 100`
      );
      const maxSeq = rentalsRes.rows.reduce(
        (max: number, row: { server_seq?: string | number }) =>
          Math.max(max, Number(row.server_seq ?? 0)),
        sinceSeq
      );

      return {
        serverTime: new Date().toISOString(),
        serverSeq: maxSeq,
        rentals: rentalsRes.rows,
        products: productsRes.rows,
        openConflicts: conflictsRes.rows,
      };
    });

    return data;
  });
}
