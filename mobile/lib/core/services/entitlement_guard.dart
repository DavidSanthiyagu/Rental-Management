import '../models/rental_models.dart';

/// Offline-safe subscription evaluation result.
/// Always non-destructive: existing returns, pending history, backup,
/// and sync are ALWAYS permitted regardless of subscription state.
class EntitlementDecision {
  final SubscriptionState effectiveState;
  final bool canCreateNewRental;
  final bool showGraceWarning;
  final bool clockSuspect;
  final bool offlineAllowanceExceeded;
  final int graceDaysRemaining;

  const EntitlementDecision({
    required this.effectiveState,
    required this.canCreateNewRental,
    required this.showGraceWarning,
    required this.clockSuspect,
    required this.offlineAllowanceExceeded,
    required this.graceDaysRemaining,
  });

  /// Returns, viewing pending rentals, history, export, and sync are NEVER blocked.
  bool get canProcessReturns => true;
  bool get canSyncExistingData => true;
  bool get canViewRecords => true;
}

class EntitlementGuard {
  /// Tolerate minor clock drift (5 minutes) before flagging clock tampering.
  static const Duration _clockRollbackTolerance = Duration(minutes: 5);

  static EntitlementDecision evaluate({
    required CachedEntitlement entitlement,
    required DateTime now,
  }) {
    final clockSuspect = now
        .add(_clockRollbackTolerance)
        .isBefore(entitlement.maxSeenDeviceTime);

    final referenceTime =
        clockSuspect ? entitlement.maxSeenDeviceTime : now;

    if (!clockSuspect && now.isAfter(entitlement.maxSeenDeviceTime)) {
      entitlement.maxSeenDeviceTime = now;
    }

    final offlineAllowanceExceeded = referenceTime
        .difference(entitlement.lastVerifiedAt)
        .inHours >
        entitlement.offlineAllowanceHours;

    // Explicit server pause/suspension blocks new rentals only (never returns/data).
    if (entitlement.serverStatus == SubscriptionState.paused ||
        entitlement.serverStatus == SubscriptionState.suspended) {
      return EntitlementDecision(
        effectiveState: entitlement.serverStatus,
        canCreateNewRental: false,
        showGraceWarning: true,
        clockSuspect: clockSuspect,
        offlineAllowanceExceeded: offlineAllowanceExceeded,
        graceDaysRemaining: 0,
      );
    }

    // Configurable grace window — comes entirely from entitlement.gracePeriodDays.
    final graceUntil = entitlement.validUntil
        .add(Duration(days: entitlement.gracePeriodDays));

    if (!referenceTime.isAfter(entitlement.validUntil)) {
      return EntitlementDecision(
        effectiveState: entitlement.serverStatus == SubscriptionState.trial
            ? SubscriptionState.trial
            : SubscriptionState.active,
        canCreateNewRental: true,
        showGraceWarning: false,
        clockSuspect: clockSuspect,
        offlineAllowanceExceeded: offlineAllowanceExceeded,
        graceDaysRemaining: entitlement.gracePeriodDays,
      );
    }

    if (!referenceTime.isAfter(graceUntil)) {
      final remaining = graceUntil.difference(referenceTime).inDays + 1;
      return EntitlementDecision(
        effectiveState: SubscriptionState.grace,
        canCreateNewRental: true,
        showGraceWarning: true,
        clockSuspect: clockSuspect,
        offlineAllowanceExceeded: offlineAllowanceExceeded,
        graceDaysRemaining: remaining.clamp(0, entitlement.gracePeriodDays),
      );
    }

    return EntitlementDecision(
      effectiveState: SubscriptionState.expired,
      canCreateNewRental: false,
      showGraceWarning: true,
      clockSuspect: clockSuspect,
      offlineAllowanceExceeded: offlineAllowanceExceeded,
      graceDaysRemaining: 0,
    );
  }
}
