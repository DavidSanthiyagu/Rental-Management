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
});
