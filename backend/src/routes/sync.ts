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

/**
 * Resolves the branch filter for `/sync/pull`:
 * - `staff` is strictly scoped to their assigned `branchId`.
 * - `owner` / `platform_admin` receive all branches (`null` = unrestricted).
 */
export function resolveBranchScope(role: string | undefined, branchId: string | undefined): string | null {
  if (role === 'staff' && branchId) return branchId;
  return null;
}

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
          const items = Array.isArray(op.payload.items)
            ? (op.payload.items as Array<Record<string, unknown>>)
            : [];
          const rentalId = String(order.id ?? op.entityId);
          const branchId = String(order.branchId ?? 'br_main_001');

          // Ensure branch exists so FK never fails for offline-created branches
          await client.query(
            `INSERT INTO branches (id, business_id, name, status)
             VALUES ($1, $2, $3, 'active')
             ON CONFLICT (id) DO NOTHING`,
            [branchId, businessId, branchId]
          );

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
            ) ON CONFLICT (id) DO UPDATE SET
              status = EXCLUDED.status,
              total_paid = EXCLUDED.total_paid,
              total_refunded = EXCLUDED.total_refunded,
              total_overdue_fee = EXCLUDED.total_overdue_fee,
              total_damage_fee = EXCLUDED.total_damage_fee,
              version = GREATEST(rentals.version, EXCLUDED.version),
              updated_at = now()`,
            [
              rentalId,
              businessId,
              branchId,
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

          // Persist every rental item using the real schema column `snapshot_json`
          for (const item of items) {
            const snapshotObj = {
              ...(typeof item.snapshot === 'object' && item.snapshot !== null
                ? (item.snapshot as Record<string, unknown>)
                : {}),
              productNameTa: String(item.productNameTa ?? ''),
              unitTa: String(item.unitTa ?? 'எண்'),
              iconKey: String(item.iconKey ?? 'chair'),
              tileColor: String(item.tileColor ?? '#15803d'),
            };
            await client.query(
              `INSERT INTO rental_items (
                id, business_id, rental_id, product_id,
                qty_rented, qty_returned, qty_damaged, snapshot_json
              ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb)
              ON CONFLICT (id) DO UPDATE SET
                qty_returned = GREATEST(rental_items.qty_returned, EXCLUDED.qty_returned),
                qty_damaged = GREATEST(rental_items.qty_damaged, EXCLUDED.qty_damaged)`,
              [
                String(item.id ?? crypto.randomUUID()),
                businessId,
                rentalId,
                String(item.productId ?? 'unknown'),
                Number(item.qtyRented ?? 0),
                Number(item.qtyReturned ?? 0),
                Number(item.qtyDamaged ?? 0),
                JSON.stringify(snapshotObj),
              ]
            );
          }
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
          const branchId = String(p.branchId ?? 'br_main_001');
          await client.query(
            `INSERT INTO branches (id, business_id, name, status)
             VALUES ($1, $2, $3, 'active')
             ON CONFLICT (id) DO NOTHING`,
            [branchId, businessId, branchId]
          );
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
              branchId,
              p.rentalId,
              p.direction ?? 'in',
              p.method ?? 'cash',
              Number(p.amount ?? 0),
              p.paidAt ?? new Date().toISOString(),
              p.staffId ?? request.session!.userId,
              p.deviceId ?? deviceId,
            ]
          );
          // Keep parent rental totals in sync on the server
          if (p.direction === 'refund') {
            await client.query(
              `UPDATE rentals SET total_refunded = total_refunded + $2, updated_at = now()
               WHERE id = $1 AND business_id = $3`,
              [p.rentalId, Number(p.amount ?? 0), businessId]
            );
          } else {
            await client.query(
              `UPDATE rentals SET total_paid = total_paid + $2, updated_at = now()
               WHERE id = $1 AND business_id = $3`,
              [p.rentalId, Number(p.amount ?? 0), businessId]
            );
          }
        } else if (op.entityType === 'rental_return' && op.action === 'return') {
          const r = op.payload;
          // Ensure parent rental_item exists before inserting return (handles legacy outbox entries safely)
          const itemExists = await client.query<{ id: string }>(
            `SELECT id FROM rental_items WHERE id = $1`,
            [r.rentalItemId]
          );
          if (itemExists.rowCount && itemExists.rowCount > 0) {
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
            await client.query(
              `UPDATE rental_items SET
                qty_returned = LEAST(qty_rented, qty_returned + $2),
                qty_damaged = qty_damaged + $3
               WHERE id = $1`,
              [r.rentalItemId, Number(r.qtyReturned ?? 0), Number(r.qtyDamaged ?? 0)]
            );
            await client.query(
              `UPDATE rentals SET
                total_overdue_fee = total_overdue_fee + $2,
                total_damage_fee = total_damage_fee + $3,
                status = CASE
                  WHEN NOT EXISTS (
                    SELECT 1 FROM rental_items WHERE rental_id = $1 AND qty_returned < qty_rented
                  ) THEN 'returned'
                  ELSE 'partial_return'
                END,
                updated_at = now()
               WHERE id = $1 AND business_id = $4`,
              [r.rentalId, Number(r.overdueFee ?? 0), Number(r.damageFee ?? 0), businessId]
            );
          }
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
    const branchScope = resolveBranchScope(request.session?.role, request.session?.branchId);

    const data = await withTenant(businessId, async (client) => {
      const rentalsRes = branchScope
        ? await client.query(
            `SELECT * FROM rentals WHERE server_seq > $1 AND branch_id = $2 ORDER BY server_seq ASC LIMIT 500`,
            [sinceSeq, branchScope]
          )
        : await client.query(
            `SELECT * FROM rentals WHERE server_seq > $1 ORDER BY server_seq ASC LIMIT 500`,
            [sinceSeq]
          );
      const rentalItemsRes = branchScope
        ? await client.query(
            `SELECT * FROM rental_items WHERE rental_id IN (SELECT id FROM rentals WHERE branch_id = $1) LIMIT 2000`,
            [branchScope]
          )
        : await client.query(`SELECT * FROM rental_items LIMIT 2000`);
      const rentalReturnsRes = branchScope
        ? await client.query(
            `SELECT * FROM rental_returns WHERE rental_id IN (SELECT id FROM rentals WHERE branch_id = $1) ORDER BY returned_at DESC LIMIT 2000`,
            [branchScope]
          )
        : await client.query(
            `SELECT * FROM rental_returns ORDER BY returned_at DESC LIMIT 2000`
          );
      const paymentsRes = branchScope
        ? await client.query(
            `SELECT * FROM payments WHERE branch_id = $1 ORDER BY paid_at DESC LIMIT 2000`,
            [branchScope]
          )
        : await client.query(`SELECT * FROM payments ORDER BY paid_at DESC LIMIT 2000`);
      const productsRes = await client.query(`SELECT * FROM products ORDER BY name_en ASC`);
      const conflictsRes = await client.query(
        `SELECT * FROM sync_conflicts WHERE status = 'open' ORDER BY created_at DESC LIMIT 100`
      );
      const subRes = await client.query<{
        biz_status: string;
        sub_status: string | null;
        entitlements_override_json: Record<string, unknown> | null;
      }>(
        `SELECT b.status AS biz_status, bs.status AS sub_status, bs.entitlements_override_json
         FROM businesses b
         LEFT JOIN business_subscriptions bs ON bs.business_id = b.id
         WHERE b.id = $1
         LIMIT 1`,
        [businessId]
      );
      const subRow = subRes.rows[0];
      const overrideMeta = subRow?.entitlements_override_json ?? {};
      const maxSeq = rentalsRes.rows.reduce(
        (max: number, row: { server_seq?: string | number }) =>
          Math.max(max, Number(row.server_seq ?? 0)),
        sinceSeq
      );

      return {
        serverTime: new Date().toISOString(),
        serverSeq: maxSeq,
        rentals: rentalsRes.rows,
        rentalItems: rentalItemsRes.rows,
        rentalReturns: rentalReturnsRes.rows,
        payments: paymentsRes.rows,
        products: productsRes.rows,
        openConflicts: conflictsRes.rows,
        tenantControl: {
          status:
            subRow?.biz_status === 'suspended' || subRow?.sub_status === 'suspended'
              ? 'suspended'
              : subRow?.sub_status ?? 'active',
          notice: (overrideMeta.__notice as Record<string, unknown> | undefined) ?? null,
          paymentQr: (overrideMeta.__paymentQr as Record<string, unknown> | undefined) ?? null,
        },
      };
    });

    return data;
  });
}
