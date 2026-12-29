import type { CachedEntitlement, EntitlementDecision } from './types';

const CLOCK_ROLLBACK_TOLERANCE_MS = 5 * 60 * 1000; // 5 minutes
const MS_PER_HOUR = 60 * 60 * 1000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

/**
 * Pure, non-destructive offline subscription evaluator (`SUB-13`–`SUB-18`).
 *
 * Guarantees:
 * - Never blocks returns, viewing records, data export, or syncing prior transactions.
 * - Uses configurable `gracePeriodDays`, `offlineAllowanceHours`, and
 *   `offlineAllowanceExceededAction` from the server-issued entitlement (never hard-coded).
 * - Persists `maxSeenDeviceTime` to flag suspicious backward clock jumps on the web.
 */
export function evaluateEntitlement(
  entitlement: CachedEntitlement,
  now: Date = new Date()
): { decision: EntitlementDecision; nextMaxSeenIso: string; clockSuspect: boolean } {
  const nowMs = now.getTime();
  const maxSeenMs = Date.parse(entitlement.maxSeenDeviceTime) || nowMs;
  const lastVerifiedMs = Date.parse(entitlement.lastVerifiedAt) || nowMs;
  const validUntilMs = Date.parse(entitlement.validUntil) || nowMs;

  const clockSuspect = nowMs + CLOCK_ROLLBACK_TOLERANCE_MS < maxSeenMs;
  const referenceMs = clockSuspect ? maxSeenMs : nowMs;
  const nextMaxSeenIso = clockSuspect
    ? entitlement.maxSeenDeviceTime
    : new Date(Math.max(maxSeenMs, nowMs)).toISOString();

  const offlineHours = (referenceMs - lastVerifiedMs) / MS_PER_HOUR;
  const offlineAllowanceExceeded = offlineHours > entitlement.offlineAllowanceHours;

  const alwaysAllowed = {
    canProcessReturns: true as const,
    canSyncExistingData: true as const,
    canViewRecords: true as const,
    canExportData: true as const,
  };

  // Explicit server pause / suspension blocks new rentals only.
  if (
    entitlement.serverStatus === 'paused' ||
    entitlement.serverStatus === 'suspended'
  ) {
    return {
      clockSuspect,
      nextMaxSeenIso,
      decision: {
        ...alwaysAllowed,
        effectiveState: entitlement.serverStatus,
        canCreateNewRental: false,
        showGraceWarning: true,
        showOfflineAllowanceWarning: offlineAllowanceExceeded,
        clockSuspect,
        offlineAllowanceExceeded,
        graceDaysRemaining: 0,
        blockReason: entitlement.serverStatus,
      },
    };
  }

  const graceUntilMs = validUntilMs + entitlement.gracePeriodDays * MS_PER_DAY;
  const blockedByOfflineAllowance =
    offlineAllowanceExceeded &&
    entitlement.offlineAllowanceExceededAction === 'block_new_rentals';

  // Active or trial
  if (referenceMs <= validUntilMs) {
    return {
      clockSuspect,
      nextMaxSeenIso,
      decision: {
        ...alwaysAllowed,
        effectiveState: entitlement.serverStatus === 'trial' ? 'trial' : 'active',
        canCreateNewRental: !blockedByOfflineAllowance,
        showGraceWarning: false,
        showOfflineAllowanceWarning: offlineAllowanceExceeded,
        clockSuspect,
        offlineAllowanceExceeded,
        graceDaysRemaining: null,
        blockReason: blockedByOfflineAllowance
          ? 'offline_allowance_exceeded'
          : undefined,
      },
    };
  }

  // Within configurable grace period
  if (referenceMs <= graceUntilMs) {
    const remaining = Math.max(
      1,
      Math.ceil((graceUntilMs - referenceMs) / MS_PER_DAY)
    );
    return {
      clockSuspect,
      nextMaxSeenIso,
      decision: {
        ...alwaysAllowed,
        effectiveState: 'grace',
        canCreateNewRental: !blockedByOfflineAllowance,
        showGraceWarning: true,
        showOfflineAllowanceWarning: offlineAllowanceExceeded,
        clockSuspect,
        offlineAllowanceExceeded,
        graceDaysRemaining: Math.min(remaining, entitlement.gracePeriodDays),
        blockReason: blockedByOfflineAllowance
          ? 'offline_allowance_exceeded'
          : undefined,
      },
    };
  }

  // Past grace expiry — block new rentals only, never erase/lock existing data
  return {
    clockSuspect,
    nextMaxSeenIso,
    decision: {
      ...alwaysAllowed,
      effectiveState: 'expired',
      canCreateNewRental: false,
      showGraceWarning: true,
      showOfflineAllowanceWarning: offlineAllowanceExceeded,
      clockSuspect,
      offlineAllowanceExceeded,
      graceDaysRemaining: 0,
      blockReason: 'expired',
    },
  };
}
