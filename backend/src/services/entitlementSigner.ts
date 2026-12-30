import crypto from 'node:crypto';
import { config } from '../config.js';

export interface EntitlementPayload {
  planId: string;
  planName: string;
  planVersion: number;
  serverSeq: number;
  status: 'trial' | 'active' | 'grace' | 'expired' | 'paused' | 'suspended';
  businessId: string;
  validUntil: string;
  gracePeriodDays: number;
  offlineAllowanceHours: number;
  offlineAllowanceExceededAction: 'warn_only' | 'block_new_rentals';
  issuedAt: string;
  limits: Record<string, unknown>;
}

let cachedPrivateKey: crypto.KeyObject | null = null;
let cachedPublicKey: crypto.KeyObject | null = null;

function ensureKeys(): { privateKey: crypto.KeyObject; publicKey: crypto.KeyObject } {
  if (cachedPrivateKey && cachedPublicKey) {
    return { privateKey: cachedPrivateKey, publicKey: cachedPublicKey };
  }

  if (config.entitlementPrivateKeyPem && config.entitlementPublicKeyPem) {
    cachedPrivateKey = crypto.createPrivateKey(config.entitlementPrivateKeyPem);
    cachedPublicKey = crypto.createPublicKey(config.entitlementPublicKeyPem);
  } else {
    // Ephemeral dev keypair so local server boots immediately without PEM setup.
    const pair = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    cachedPrivateKey = pair.privateKey;
    cachedPublicKey = pair.publicKey;
  }

  return { privateKey: cachedPrivateKey, publicKey: cachedPublicKey };
}

/**
 * Signs an entitlement payload using ECDSA P-256 + SHA-256 in IEEE-P1363 format,
 * matching `web/src/core/cryptoVerifier.ts` (`crypto.subtle.verify`).
 */
export function signEntitlementPayload(payload: EntitlementPayload): string {
  const { privateKey } = ensureKeys();
  const payloadB64 = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const signature = crypto.sign('sha256', Buffer.from(payloadB64, 'utf8'), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${payloadB64}.${signature.toString('base64url')}`;
}

export function getPublicKeyJwk(): JsonWebKey {
  const { publicKey } = ensureKeys();
  return publicKey.export({ format: 'jwk' }) as JsonWebKey;
}
