import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  hashPin,
  signSessionToken,
  verifyPin,
  verifySessionToken,
} from './authTokens.js';

describe('authTokens (PIN hashing & session tokens)', () => {
  it('hashes PINs with unique salts and verifies matching PINs only', () => {
    const h1 = hashPin('4821');
    const h2 = hashPin('4821');
    assert.notEqual(h1, h2, 'Each hash should use a unique random salt');
    assert.equal(verifyPin('4821', h1), true);
    assert.equal(verifyPin('9999', h1), false);
    assert.equal(verifyPin('4821', 'malformed'), false);
  });

  it('round-trips valid session tokens (including branchId) and rejects tampered or expired tokens', () => {
    const token = signSessionToken(
      { userId: 'usr_1', businessId: 'biz_1', branchId: 'br_north', role: 'owner' },
      60
    );
    const verified = verifySessionToken(token);
    assert.ok(verified);
    assert.equal(verified.userId, 'usr_1');
    assert.equal(verified.businessId, 'biz_1');
    assert.equal(verified.branchId, 'br_north');
    assert.equal(verified.role, 'owner');

    assert.equal(verifySessionToken(`${token}x`), null);
    assert.equal(verifySessionToken('invalid'), null);

    const expired = signSessionToken(
      { userId: 'usr_1', businessId: 'biz_1', role: 'staff' },
      -10
    );
    assert.equal(verifySessionToken(expired), null);
  });
});
