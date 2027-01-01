import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Fastify from 'fastify';
import { adminRoutes } from './admin.js';
import { signSessionToken } from '../services/authTokens.js';

describe('adminRoutes RBAC & validation guards', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const app = Fastify();
    await app.register(adminRoutes);

    const res = await app.inject({ method: 'GET', url: '/admin/businesses' });
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error, 'MISSING_AUTH_TOKEN');
    await app.close();
  });

  it('rejects owner and staff roles with 403 PLATFORM_ADMIN_ONLY', async () => {
    const app = Fastify();
    await app.register(adminRoutes);

    for (const role of ['owner', 'staff'] as const) {
      const token = signSessionToken({
        userId: `usr_${role}`,
        businessId: 'biz_1',
        role,
      });

      const getRes = await app.inject({
        method: 'GET',
        url: '/admin/businesses',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(getRes.statusCode, 403);
      assert.equal(getRes.json().error, 'PLATFORM_ADMIN_ONLY');

      const postRes = await app.inject({
        method: 'POST',
        url: '/admin/businesses',
        headers: { Authorization: `Bearer ${token}` },
        payload: {
          name: 'Test Shop',
          ownerName: 'Owner Name',
          ownerPhone: '9876543210',
          ownerPin: '1234',
        },
      });
      assert.equal(postRes.statusCode, 403);
      assert.equal(postRes.json().error, 'PLATFORM_ADMIN_ONLY');
    }

    await app.close();
  });

  it('validates onboarding payload for platform_admin and rejects short PIN with 400', async () => {
    const app = Fastify();
    await app.register(adminRoutes);

    const adminToken = signSessionToken({
      userId: 'usr_admin_1',
      businessId: null,
      role: 'platform_admin',
    });

    const res = await app.inject({
      method: 'POST',
      url: '/admin/businesses',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {
        name: 'New Shop',
        ownerName: 'Kumar',
        ownerPhone: '9876543210',
        ownerPin: '12',
      },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, 'INVALID_BUSINESS_PAYLOAD');
    await app.close();
  });

  it('guards PATCH and POST reset endpoints for platform_admin and validates reset reason', async () => {
    const app = Fastify();
    await app.register(adminRoutes);

    const ownerToken = signSessionToken({
      userId: 'usr_owner_1',
      businessId: 'biz_1',
      role: 'owner',
    });

    const patchForbidden = await app.inject({
      method: 'PATCH',
      url: '/admin/businesses/biz_1',
      headers: { Authorization: `Bearer ${ownerToken}` },
      payload: { name: 'Hacked' },
    });
    assert.equal(patchForbidden.statusCode, 403);

    const resetForbidden = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/reset',
      headers: { Authorization: `Bearer ${ownerToken}` },
      payload: { scope: 'transactions', reason: 'should fail' },
    });
    assert.equal(resetForbidden.statusCode, 403);

    const adminToken = signSessionToken({
      userId: 'usr_admin_1',
      businessId: null,
      role: 'platform_admin',
    });
    const resetBadReason = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/reset',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { scope: 'all', reason: 'no' },
    });
    assert.equal(resetBadReason.statusCode, 400);
    assert.equal(resetBadReason.json().error, 'INVALID_RESET_PAYLOAD');

    await app.close();
  });

  it('guards POST /admin/businesses/:id/control and validates payload', async () => {
    const app = Fastify();
    await app.register(adminRoutes);

    const staffToken = signSessionToken({
      userId: 'usr_staff_1',
      businessId: 'biz_1',
      role: 'staff',
    });

    const forbidden = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/control',
      headers: { Authorization: `Bearer ${staffToken}` },
      payload: { kind: 'renewal_notice', message: 'Pay now' },
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().error, 'PLATFORM_ADMIN_ONLY');

    const adminToken = signSessionToken({
      userId: 'usr_admin_1',
      businessId: null,
      role: 'platform_admin',
    });
    const badMsg = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/control',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { kind: 'renewal_notice', message: '' },
    });
    assert.equal(badMsg.statusCode, 400);
    assert.equal(badMsg.json().error, 'INVALID_CONTROL_PAYLOAD');

    const badKind = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/control',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { kind: 'unknown_action' },
    });
    assert.equal(badKind.statusCode, 400);
    assert.equal(badKind.json().error, 'INVALID_CONTROL_PAYLOAD');

    await app.close();
  });

  it('guards GET /admin/businesses/:id/overview strictly for platform_admin', async () => {
    const app = Fastify();
    await app.register(adminRoutes);

    const unauth = await app.inject({
      method: 'GET',
      url: '/admin/businesses/biz_1/overview',
    });
    assert.equal(unauth.statusCode, 401);

    for (const role of ['owner', 'staff'] as const) {
      const token = signSessionToken({
        userId: `usr_${role}`,
        businessId: 'biz_1',
        role,
      });
      const res = await app.inject({
        method: 'GET',
        url: '/admin/businesses/biz_1/overview',
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(res.statusCode, 403);
      assert.equal(res.json().error, 'PLATFORM_ADMIN_ONLY');
    }

    await app.close();
  });

  it('guards POST /admin/businesses/:id/owner-credentials and validates payload', async () => {
    const app = Fastify();
    await app.register(adminRoutes);

    const unauth = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/owner-credentials',
      payload: { ownerPin: '5678' },
    });
    assert.equal(unauth.statusCode, 401);

    for (const role of ['owner', 'staff'] as const) {
      const token = signSessionToken({
        userId: `usr_${role}`,
        businessId: 'biz_1',
        role,
      });
      const res = await app.inject({
        method: 'POST',
        url: '/admin/businesses/biz_1/owner-credentials',
        headers: { Authorization: `Bearer ${token}` },
        payload: { ownerPin: '5678' },
      });
      assert.equal(res.statusCode, 403);
      assert.equal(res.json().error, 'PLATFORM_ADMIN_ONLY');
    }

    const adminToken = signSessionToken({
      userId: 'usr_admin_1',
      businessId: null,
      role: 'platform_admin',
    });

    const emptyRes = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/owner-credentials',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: {},
    });
    assert.equal(emptyRes.statusCode, 400);
    assert.equal(emptyRes.json().error, 'INVALID_CREDENTIALS_PAYLOAD');

    const shortPinRes = await app.inject({
      method: 'POST',
      url: '/admin/businesses/biz_1/owner-credentials',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { ownerPin: '12' },
    });
    assert.equal(shortPinRes.statusCode, 400);
    assert.equal(shortPinRes.json().error, 'INVALID_CREDENTIALS_PAYLOAD');

    await app.close();
  });
});
