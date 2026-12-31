import crypto from 'node:crypto';
import type { MiddlewareHandler } from 'hono';
import type { AppVariables, AuthSession, Env } from './types';

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(pin, salt, 32).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPin(pin: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(pin, salt, 32);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

export function signSessionToken(
  session: Omit<AuthSession, 'exp'>,
  jwtSecret: string,
  ttlSeconds = 86400
): string {
  const full: AuthSession = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payload = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', jwtSecret).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string, jwtSecret: string): AuthSession | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto.createHmac('sha256', jwtSecret).update(payload).digest('base64url');
  if (sig.length !== expected.length) return null;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as AuthSession;
    if (decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export const requireAuth: MiddlewareHandler<{ Bindings: Env; Variables: AppVariables }> = async (
  c,
  next
) => {
  const header = c.req.header('Authorization');
  if (!header?.startsWith('Bearer ')) {
    return c.json({ error: 'MISSING_AUTH_TOKEN' }, 401);
  }
  const session = verifySessionToken(header.slice(7), c.env.JWT_SECRET || 'dev-only-secret');
  if (!session) {
    return c.json({ error: 'INVALID_OR_EXPIRED_TOKEN' }, 401);
  }
  c.set('session', session);
  await next();
};

export function resolveBranchScope(
  role: string | undefined,
  branchId: string | undefined
): string | null {
  if (role === 'staff' && branchId) return branchId;
  return null;
}
