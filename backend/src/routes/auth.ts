import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { pool } from '../db.js';
import { hashPin, signSessionToken, verifyPin } from '../services/authTokens.js';

const loginSchema = z.object({
  phone: z.string().min(4),
  pin: z.string().min(4).max(12),
});

export async function authRoutes(app: FastifyInstance) {
  app.post('/auth/login', async (request, reply) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_LOGIN_PAYLOAD' });
    }

    const { phone, pin } = parsed.data;
    const res = await pool.query<{
      id: string;
      business_id: string | null;
      business_name: string | null;
      branch_id: string | null;
      role: 'platform_admin' | 'owner' | 'staff';
      name: string;
      pin_hash: string;
      preferred_lang: string;
      status: string;
      can_give_rent: boolean | null;
      can_return: boolean | null;
      can_correct_order: boolean | null;
      max_correction_amount: string | null;
    }>(
      `SELECT u.id, u.business_id, b.name AS business_name, up.branch_id,
              u.role, u.name, u.pin_hash, u.preferred_lang, u.status,
              up.can_give_rent, up.can_return, up.can_correct_order, up.max_correction_amount
       FROM users u
       LEFT JOIN businesses b ON b.id = u.business_id
       LEFT JOIN user_permissions up ON up.user_id = u.id
       WHERE u.phone = $1
       LIMIT 1`,
      [phone.trim()]
    );

    const user = res.rows[0];
    if (!user || user.status !== 'active' || !verifyPin(pin, user.pin_hash)) {
      return reply.code(401).send({ error: 'INVALID_CREDENTIALS' });
    }

    const token = signSessionToken({
      userId: user.id,
      businessId: user.business_id,
      branchId: user.branch_id ?? undefined,
      role: user.role,
    });

    return {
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
          canGiveRent: user.can_give_rent ?? true,
          canReturn: user.can_return ?? true,
          canCorrectOrder: user.can_correct_order ?? user.role === 'owner',
          maxCorrectionAmount: Number(user.max_correction_amount ?? 0),
        },
      },
    };
  });

  const resetOwnerPinSchema = z.object({
    phone: z.string().min(2),
    newPin: z.string().min(4).max(12),
  });

  app.post('/auth/reset-owner-pin', async (request, reply) => {
    const parsed = resetOwnerPinSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'INVALID_RESET_PAYLOAD' });
    }

    const username = parsed.data.phone.trim();
    const res = await pool.query<{ id: string; role: string; status: string }>(
      `SELECT id, role, status FROM users WHERE phone = $1 LIMIT 1`,
      [username]
    );
    const user = res.rows[0];
    if (!user || user.status !== 'active') {
      return reply.code(404).send({ error: 'OWNER_NOT_FOUND' });
    }
    if (user.role !== 'owner') {
      return reply.code(403).send({ error: 'OWNER_ONLY_RESET' });
    }

    await pool.query(
      `UPDATE users SET pin_hash = $2 WHERE id = $1 AND role = 'owner'`,
      [user.id, hashPin(parsed.data.newPin.trim())]
    );
    return { ok: true };
  });

  app.get('/auth/check-username', async (request) => {
    const query = request.query as { phone?: string; excludeUserId?: string };
    const phone = (query.phone ?? '').trim();
    const excludeUserId = (query.excludeUserId ?? '').trim();
    if (phone.length < 2) return { available: true };

    const res = excludeUserId
      ? await pool.query(`SELECT id FROM users WHERE phone = $1 AND id <> $2 LIMIT 1`, [
          phone,
          excludeUserId,
        ])
      : await pool.query(`SELECT id FROM users WHERE phone = $1 LIMIT 1`, [phone]);
    return { available: (res.rowCount ?? 0) === 0 };
  });
}
