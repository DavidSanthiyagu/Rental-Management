import crypto from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { config } from '../config.js';

export type UserRole = 'platform_admin' | 'owner' | 'staff';

export interface AuthSession {
  userId: string;
  businessId: string | null;
  branchId?: string;
  role: UserRole;
  exp: number;
}

declare module 'fastify' {
  interface FastifyRequest {
    session?: AuthSession;
  }
}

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

export function signSessionToken(session: Omit<AuthSession, 'exp'>, ttlSeconds = 86400): string {
  const full: AuthSession = {
    ...session,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const payload = Buffer.from(JSON.stringify(full), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): AuthSession | null {
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac('sha256', config.jwtSecret)
    .update(payload)
    .digest('base64url');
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

export async function requireAuth(request: FastifyRequest, reply: FastifyReply) {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return reply.code(401).send({ error: 'MISSING_AUTH_TOKEN' });
  }
  const session = verifySessionToken(header.slice(7));
  if (!session) {
    return reply.code(401).send({ error: 'INVALID_OR_EXPIRED_TOKEN' });
  }
  request.session = session;
}

export function requireTenant(request: FastifyRequest, reply: FastifyReply): string | null {
  const bizId = request.session?.businessId;
  if (!bizId) {
    void reply.code(403).send({ error: 'TENANT_CONTEXT_REQUIRED' });
    return null;
  }
  return bizId;
}
