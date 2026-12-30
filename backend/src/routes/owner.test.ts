import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Fastify from 'fastify';
import { ownerRoutes } from './owner.js';
import { signSessionToken } from '../services/authTokens.js';

describe('ownerRoutes RBAC & validation guards', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const app = Fastify();
    await app.register(ownerRoutes);

    const res = await app.inject({ method: 'GET', url: '/owner/staff' });
    assert.equal(res.statusCode, 401);
    assert.equal(res.json().error, 'MISSING_AUTH_TOKEN');
    await app.close();
  });

  it('rejects staff role on /owner/staff with 403 OWNER_ONLY', async () => {
    const app = Fastify();
    await app.register(ownerRoutes);

    const staffToken = signSessionToken({
      userId: 'usr_staff_1',
      businessId: 'biz_1',
      branchId: 'br_main_001',
      role: 'staff',
    });

    const getRes = await app.inject({
      method: 'GET',
      url: '/owner/staff',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(getRes.statusCode, 403);
    assert.equal(getRes.json().error, 'OWNER_ONLY');

    const postRes = await app.inject({
      method: 'POST',
      url: '/owner/staff',
      headers: { Authorization: `Bearer ${staffToken}` },
      payload: { name: 'Test', phone: '9876543210', pin: '1234', branchId: 'br_main_001' },
    });
    assert.equal(postRes.statusCode, 403);

    const delRes = await app.inject({
      method: 'DELETE',
      url: '/owner/staff/usr_9',
      headers: { Authorization: `Bearer ${staffToken}` },
    });
    assert.equal(delRes.statusCode, 403);
    await app.close();
  });

  it('validates staff payload for owner role and rejects short PIN with 400', async () => {
    const app = Fastify();
    await app.register(ownerRoutes);

    const ownerToken = signSessionToken({
      userId: 'usr_owner_1',
      businessId: 'biz_1',
      branchId: 'br_main_001',
      role: 'owner',
    });

    const res = await app.inject({
      method: 'POST',
      url: '/owner/staff',
      headers: { Authorization: `Bearer ${ownerToken}` },
      payload: { name: 'Ravi', phone: '9876543210', pin: '12', branchId: 'br_main_001' },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, 'INVALID_STAFF_PAYLOAD');
    await app.close();
  });

  it('guards /owner/branches mutations for owner role and validates branch name', async () => {
    const app = Fastify();
    await app.register(ownerRoutes);

    const staffToken = signSessionToken({
      userId: 'usr_staff_1',
      businessId: 'biz_1',
      branchId: 'br_main_001',
      role: 'staff',
    });

    const forbidden = await app.inject({
      method: 'POST',
      url: '/owner/branches',
      headers: { Authorization: `Bearer ${staffToken}` },
      payload: { name: 'Branch 2' },
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().error, 'OWNER_ONLY');

    const ownerToken = signSessionToken({
      userId: 'usr_owner_1',
      businessId: 'biz_1',
      branchId: 'br_main_001',
      role: 'owner',
    });
    const invalid = await app.inject({
      method: 'POST',
      url: '/owner/branches',
      headers: { Authorization: `Bearer ${ownerToken}` },
      payload: { name: '' },
    });
    assert.equal(invalid.statusCode, 400);
    assert.equal(invalid.json().error, 'INVALID_BRANCH_PAYLOAD');

    await app.close();
  });

  it('guards /owner/products mutations for owner role and validates product name', async () => {
    const app = Fastify();
    await app.register(ownerRoutes);

    const staffToken = signSessionToken({
      userId: 'usr_staff_1',
      businessId: 'biz_1',
      branchId: 'br_main_001',
      role: 'staff',
    });

    const forbidden = await app.inject({
      method: 'POST',
      url: '/owner/products',
      headers: { Authorization: `Bearer ${staffToken}` },
      payload: { id: 'prod_1', nameTa: 'சேர்' },
    });
    assert.equal(forbidden.statusCode, 403);
    assert.equal(forbidden.json().error, 'OWNER_ONLY');

    const ownerToken = signSessionToken({
      userId: 'usr_owner_1',
      businessId: 'biz_1',
      branchId: 'br_main_001',
      role: 'owner',
    });
    const invalid = await app.inject({
      method: 'POST',
      url: '/owner/products',
      headers: { Authorization: `Bearer ${ownerToken}` },
      payload: { id: 'prod_1', nameTa: '' },
    });
    assert.equal(invalid.statusCode, 400);
    assert.equal(invalid.json().error, 'INVALID_PRODUCT_PAYLOAD');

    await app.close();
  });
});
