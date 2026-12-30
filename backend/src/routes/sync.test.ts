import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import Fastify from 'fastify';
import { resolveBranchScope, syncRoutes } from './sync.js';
import { signSessionToken } from '../services/authTokens.js';

describe('syncRoutes auth & payload validation guards', () => {
  it('rejects unauthenticated push/pull with 401', async () => {
    const app = Fastify();
    await app.register(syncRoutes);

    const pushRes = await app.inject({ method: 'POST', url: '/sync/push', payload: {} });
    assert.equal(pushRes.statusCode, 401);

    const pullRes = await app.inject({ method: 'GET', url: '/sync/pull' });
    assert.equal(pullRes.statusCode, 401);
    await app.close();
  });

  it('rejects platform_admin without tenant context with 403 TENANT_CONTEXT_REQUIRED', async () => {
    const app = Fastify();
    await app.register(syncRoutes);

    const adminToken = signSessionToken({
      userId: 'usr_admin',
      businessId: null,
      role: 'platform_admin',
    });

    const pushRes = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: { Authorization: `Bearer ${adminToken}` },
      payload: { deviceId: 'dev_1', operations: [] },
    });
    assert.equal(pushRes.statusCode, 403);
    assert.equal(pushRes.json().error, 'TENANT_CONTEXT_REQUIRED');

    const pullRes = await app.inject({
      method: 'GET',
      url: '/sync/pull',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    assert.equal(pullRes.statusCode, 403);
    assert.equal(pullRes.json().error, 'TENANT_CONTEXT_REQUIRED');
    await app.close();
  });

  it('validates /sync/push schema and rejects invalid entityType with 400', async () => {
    const app = Fastify();
    await app.register(syncRoutes);

    const staffToken = signSessionToken({
      userId: 'usr_staff_1',
      businessId: 'biz_1',
      branchId: 'br_main_001',
      role: 'staff',
    });

    const badPayload = await app.inject({
      method: 'POST',
      url: '/sync/push',
      headers: { Authorization: `Bearer ${staffToken}` },
      payload: {
        deviceId: 'dev_1',
        operations: [
          {
            operationId: 'op_1',
            entityType: 'unknown_entity',
            entityId: 'ent_1',
            action: 'create',
            payload: {},
          },
        ],
      },
    });
    assert.equal(badPayload.statusCode, 400);
    assert.equal(badPayload.json().error, 'INVALID_SYNC_PAYLOAD');
    await app.close();
  });

  it('scopes /sync/pull strictly to branchId for staff while allowing all branches for owner', () => {
    assert.equal(resolveBranchScope('staff', 'br_north'), 'br_north');
    assert.equal(resolveBranchScope('staff', undefined), null);
    assert.equal(resolveBranchScope('owner', 'br_main_001'), null);
    assert.equal(resolveBranchScope('platform_admin', undefined), null);
  });
});
