import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { describe, it } from 'node:test';
import { getPublicKeyJwk, signEntitlementPayload } from './entitlementSigner.js';

describe('entitlementSigner (ECDSA P-256)', () => {
  it('signs a token that verifies with the exported public JWK and rejects tampering', async () => {
    const payload = {
      planId: 'plan_std_m',
      planName: 'Standard Monthly',
      planVersion: 1,
      serverSeq: 42,
      status: 'active' as const,
      businessId: 'biz_demo_001',
      validUntil: new Date(Date.now() + 30 * 86400_000).toISOString(),
      gracePeriodDays: 7,
      offlineAllowanceHours: 72,
      offlineAllowanceExceededAction: 'warn_only' as const,
      issuedAt: new Date().toISOString(),
      limits: { maxBranches: 3 },
    };

    const token = signEntitlementPayload(payload);
    const [payloadB64, signatureB64] = token.split('.');
    assert.ok(payloadB64 && signatureB64, 'Token must have payload.signature format');

    const jwk = getPublicKeyJwk();
    const pubKey = await crypto.webcrypto.subtle.importKey(
      'jwk',
      jwk,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['verify']
    );

    const enc = new TextEncoder();
    const sigBytes = Buffer.from(signatureB64, 'base64url');
    const valid = await crypto.webcrypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      sigBytes,
      enc.encode(payloadB64)
    );
    assert.equal(valid, true);

    const tampered = `${payloadB64}x`;
    const tamperedValid = await crypto.webcrypto.subtle.verify(
      { name: 'ECDSA', hash: 'SHA-256' },
      pubKey,
      sigBytes,
      enc.encode(tampered)
    );
    assert.equal(tamperedValid, false);
  });
});
