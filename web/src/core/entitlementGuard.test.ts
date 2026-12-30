import { describe, expect, it } from 'vitest';
import { evaluateEntitlement } from './entitlementGuard';
import type { CachedEntitlement } from './types';

const MS_PER_HOUR = 3600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

const makeEntitlement = (overrides: Partial<CachedEntitlement> = {}): CachedEntitlement => {
  const now = new Date('2026-12-30T10:00:00.000Z');
  return {
    id: 'current',
    signedToken: 'demo.standard.v1',
    planName: 'Standard',
    planVersion: 1,
    serverSeq: 1,
    serverStatus: 'active',
    validUntil: new Date(now.getTime() + 10 * MS_PER_DAY).toISOString(),
    gracePeriodDays: 7,
    offlineAllowanceHours: 72,
    offlineAllowanceExceededAction: 'warn_only',
    lastVerifiedAt: now.toISOString(),
    maxSeenDeviceTime: now.toISOString(),
    clockSuspect: false,
    signatureValid: true,
    ...overrides,
  };
};

describe('evaluateEntitlement (SUB-13 to SUB-18)', () => {
  it('allows new rentals when active and keeps graceDaysRemaining null', () => {
    const now = new Date('2026-12-30T10:00:00.000Z');
    const { decision } = evaluateEntitlement(makeEntitlement(), now);

    expect(decision.effectiveState).toBe('active');
    expect(decision.canCreateNewRental).toBe(true);
    expect(decision.showGraceWarning).toBe(false);
    expect(decision.graceDaysRemaining).toBeNull();
  });

  it('preserves trial state before validUntil', () => {
    const now = new Date('2026-12-30T10:00:00.000Z');
    const { decision } = evaluateEntitlement(makeEntitlement({ serverStatus: 'trial' }), now);
    expect(decision.effectiveState).toBe('trial');
    expect(decision.canCreateNewRental).toBe(true);
  });

  it('shows warning and allows new rentals during configurable grace period', () => {
    const now = new Date('2026-12-30T10:00:00.000Z');
    const ent = makeEntitlement({
      validUntil: new Date(now.getTime() - 2 * MS_PER_DAY).toISOString(),
      gracePeriodDays: 7,
    });
    const { decision } = evaluateEntitlement(ent, now);

    expect(decision.effectiveState).toBe('grace');
    expect(decision.canCreateNewRental).toBe(true);
    expect(decision.showGraceWarning).toBe(true);
    expect(decision.graceDaysRemaining).toBe(5);
  });

  it('expires immediately when gracePeriodDays is 0 and now is 1ms past validUntil', () => {
    const validUntil = new Date('2026-12-30T10:00:00.000Z');
    const ent = makeEntitlement({
      validUntil: validUntil.toISOString(),
      gracePeriodDays: 0,
    });

    const exact = evaluateEntitlement(ent, validUntil);
    expect(exact.decision.effectiveState).toBe('active');

    const oneMsPast = evaluateEntitlement(ent, new Date(validUntil.getTime() + 1));
    expect(oneMsPast.decision.effectiveState).toBe('expired');
    expect(oneMsPast.decision.canCreateNewRental).toBe(false);
    expect(oneMsPast.decision.canProcessReturns).toBe(true);
  });

  it('blocks only new rentals after grace expiry while keeping returns/export/sync open (SUB-15, SUB-16)', () => {
    const now = new Date('2026-12-30T10:00:00.000Z');
    const ent = makeEntitlement({
      validUntil: new Date(now.getTime() - 10 * MS_PER_DAY).toISOString(),
      gracePeriodDays: 7,
    });
    const { decision } = evaluateEntitlement(ent, now);

    expect(decision.effectiveState).toBe('expired');
    expect(decision.canCreateNewRental).toBe(false);
    expect(decision.blockReason).toBe('expired');
    expect(decision.canProcessReturns).toBe(true);
    expect(decision.canSyncExistingData).toBe(true);
    expect(decision.canViewRecords).toBe(true);
    expect(decision.canExportData).toBe(true);
  });

  it('blocks new rentals for paused and suspended plans while keeping data accessible', () => {
    const now = new Date('2026-12-30T10:00:00.000Z');
    for (const state of ['paused', 'suspended'] as const) {
      const { decision } = evaluateEntitlement(makeEntitlement({ serverStatus: state }), now);
      expect(decision.effectiveState).toBe(state);
      expect(decision.canCreateNewRental).toBe(false);
      expect(decision.blockReason).toBe(state);
      expect(decision.canProcessReturns).toBe(true);
      expect(decision.canExportData).toBe(true);
    }
  });

  it('respects configurable offlineAllowanceExceededAction', () => {
    const now = new Date('2026-12-30T10:00:00.000Z');
    const oldVerified = new Date(now.getTime() - 100 * MS_PER_HOUR).toISOString();

    const warnOnly = evaluateEntitlement(
      makeEntitlement({ lastVerifiedAt: oldVerified, offlineAllowanceExceededAction: 'warn_only' }),
      now
    );
    expect(warnOnly.decision.offlineAllowanceExceeded).toBe(true);
    expect(warnOnly.decision.canCreateNewRental).toBe(true);

    const blockNew = evaluateEntitlement(
      makeEntitlement({ lastVerifiedAt: oldVerified, offlineAllowanceExceededAction: 'block_new_rentals' }),
      now
    );
    expect(blockNew.decision.canCreateNewRental).toBe(false);
    expect(blockNew.decision.blockReason).toBe('offline_allowance_exceeded');
    expect(blockNew.decision.canProcessReturns).toBe(true);
  });

  it('ignores minor clock drift within 5-minute tolerance and flags larger rollback (SUB-17)', () => {
    const maxSeen = '2026-12-30T12:00:00.000Z';
    const smallDrift = new Date(Date.parse(maxSeen) - 2 * 60_000);
    const smallResult = evaluateEntitlement(makeEntitlement({ maxSeenDeviceTime: maxSeen }), smallDrift);
    expect(smallResult.clockSuspect).toBe(false);

    const rolledBackNow = new Date('2026-12-20T12:00:00.000Z');
    const ent = makeEntitlement({
      maxSeenDeviceTime: maxSeen,
      validUntil: '2026-12-21T00:00:00.000Z',
      gracePeriodDays: 7,
    });

    const result = evaluateEntitlement(ent, rolledBackNow);
    expect(result.clockSuspect).toBe(true);
    expect(result.nextMaxSeenIso).toBe(maxSeen);
    expect(result.decision.effectiveState).toBe('expired');
    expect(result.decision.canCreateNewRental).toBe(false);
  });

  it('advances maxSeenDeviceTime when clock moves forward', () => {
    const future = new Date('2026-12-31T10:00:00.000Z');
    const res = evaluateEntitlement(makeEntitlement(), future);
    expect(res.clockSuspect).toBe(false);
    expect(res.nextMaxSeenIso).toBe(future.toISOString());
  });
});
