import 'package:flutter/material.dart';

/// Rental billing mode supported per product and per order.
enum RentalMode { hourly, daily }

/// Pricing source recorded in the checkout snapshot for auditability.
enum PriceSource {
  branchProductOverride,
  globalProductOverride,
  branchDefault,
  businessDefault,
}

/// Rental lifecycle status.
enum RentalStatus { active, partialReturn, returned, overdue, cancelled }

/// Payment direction & method.
enum PaymentDirection { received, refund }

enum PaymentMethod { cash, upi }

/// Sync state for every local entity and outbox item.
enum SyncStatus { synced, pending, conflictPendingReview }

/// Server-driven subscription state (configurable on backend/admin).
enum SubscriptionState { trial, active, grace, expired, paused, suspended }

/// Product catalog item with exclusive offline preallocated inventory for this phone.
class RentalProduct {
  final String id;
  final String categoryTa;
  final String nameTa;
  final String nameEn;
  final String unitTa;
  final IconData icon;
  final Color tileColor;
  final String? photoPath;
  final RentalMode defaultMode;
  final double? globalHourlyRate;
  final double? globalDailyRate;
  final double? branchHourlyRate;
  final double? branchDailyRate;
  final double defaultDeposit;
  final double overdueRatePerUnit;
  final int preallocatedQty;
  int usedQty;

  RentalProduct({
    required this.id,
    required this.categoryTa,
    required this.nameTa,
    required this.nameEn,
    required this.unitTa,
    required this.icon,
    required this.tileColor,
    this.photoPath,
    required this.defaultMode,
    this.globalHourlyRate,
    this.globalDailyRate,
    this.branchHourlyRate,
    this.branchDailyRate,
    required this.defaultDeposit,
    required this.overdueRatePerUnit,
    required this.preallocatedQty,
    this.usedQty = 0,
  });

  /// Exclusive remaining inventory available on *this* phone while offline.
  int get availableOfflineQty => (preallocatedQty - usedQty).clamp(0, preallocatedQty);
}

/// Immutable pricing snapshot created at checkout time.
class PriceSnapshot {
  final RentalMode mode;
  final double unitRate;
  final double depositPerUnit;
  final double overdueRatePerUnit;
  final PriceSource source;

  const PriceSnapshot({
    required this.mode,
    required this.unitRate,
    required this.depositPerUnit,
    required this.overdueRatePerUnit,
    required this.source,
  });
}

/// Line item inside a rental order.
class RentalLineItem {
  final String id;
  final String productId;
  final String productNameTa;
  final String unitTa;
  final IconData icon;
  final Color tileColor;
  final int qtyRented;
  int qtyReturned;
  int qtyDamaged;
  final PriceSnapshot priceSnapshot;

  RentalLineItem({
    required this.id,
    required this.productId,
    required this.productNameTa,
    required this.unitTa,
    required this.icon,
    required this.tileColor,
    required this.qtyRented,
    this.qtyReturned = 0,
    this.qtyDamaged = 0,
    required this.priceSnapshot,
  });

  int get qtyOutstanding => (qtyRented - qtyReturned).clamp(0, qtyRented);
}

/// Core rental order record.
class RentalOrder {
  final String id;
  final String businessId;
  final String branchId;
  final String deviceId;
  final String customerName;
  final String customerPhone;
  final List<RentalLineItem> items;
  final DateTime startAt;
  final DateTime expectedReturnAt;
  DateTime? closedAt;
  RentalStatus status;
  double totalDeposit;
  double totalExpectedAmount;
  double totalPaid;
  double totalRefunded;
  double totalOverdueFee;
  double totalDamageFee;
  SyncStatus syncStatus;
  int version;

  RentalOrder({
    required this.id,
    required this.businessId,
    required this.branchId,
    required this.deviceId,
    required this.customerName,
    required this.customerPhone,
    required this.items,
    required this.startAt,
    required this.expectedReturnAt,
    this.closedAt,
    this.status = RentalStatus.active,
    required this.totalDeposit,
    required this.totalExpectedAmount,
    required this.totalPaid,
    this.totalRefunded = 0,
    this.totalOverdueFee = 0,
    this.totalDamageFee = 0,
    this.syncStatus = SyncStatus.pending,
    this.version = 1,
  });

  bool get isOverdue =>
      status != RentalStatus.returned &&
      status != RentalStatus.cancelled &&
      DateTime.now().isAfter(expectedReturnAt);

  double get balanceDue {
    final grandTotal = totalExpectedAmount + totalOverdueFee + totalDamageFee;
    final netPaid = totalPaid - totalRefunded;
    final due = grandTotal - netPaid;
    return due > 0 ? due : 0;
  }

  int get totalOutstandingQty =>
      items.fold<int>(0, (sum, item) => sum + item.qtyOutstanding);
}

/// Return event supporting partial return, damage tracking & optional photo.
class ReturnRecord {
  final String id;
  final String rentalId;
  final String rentalItemId;
  final int qtyReturned;
  final int qtyDamaged;
  final String? damagePhotoPath;
  final double overdueFee;
  final double damageFee;
  final double refundAmount;
  final DateTime returnedAt;

  ReturnRecord({
    required this.id,
    required this.rentalId,
    required this.rentalItemId,
    required this.qtyReturned,
    required this.qtyDamaged,
    this.damagePhotoPath,
    required this.overdueFee,
    required this.damageFee,
    required this.refundAmount,
    required this.returnedAt,
  });
}

/// Payment / refund ledger entry.
class PaymentRecord {
  final String id;
  final String operationId;
  final String rentalId;
  final PaymentDirection direction;
  final PaymentMethod method;
  final double amount;
  final DateTime paidAt;

  PaymentRecord({
    required this.id,
    required this.operationId,
    required this.rentalId,
    required this.direction,
    required this.method,
    required this.amount,
    required this.paidAt,
  });
}

/// Durable idempotent sync queue item (matches `sync_outbox` in SQLite/drift).
class SyncOutboxEntry {
  final String operationId;
  final String entityType;
  final String entityId;
  final String action;
  final Map<String, dynamic> payload;
  final DateTime createdAt;
  String status; // queued | syncing | synced | failed | conflict
  int retryCount;

  SyncOutboxEntry({
    required this.operationId,
    required this.entityType,
    required this.entityId,
    required this.action,
    required this.payload,
    required this.createdAt,
    this.status = 'queued',
    this.retryCount = 0,
  });
}

/// Cached, server-signed subscription entitlement.
/// Notice `gracePeriodDays` and `offlineAllowanceHours` are always
/// supplied by server config — never hard-coded.
class CachedEntitlement {
  final String planName;
  final int planVersion;
  final int serverSeq;
  final SubscriptionState serverStatus;
  final DateTime validUntil;
  final int gracePeriodDays;
  final int offlineAllowanceHours;
  final DateTime lastVerifiedAt;
  DateTime maxSeenDeviceTime;

  CachedEntitlement({
    required this.planName,
    required this.planVersion,
    required this.serverSeq,
    required this.serverStatus,
    required this.validUntil,
    required this.gracePeriodDays,
    required this.offlineAllowanceHours,
    required this.lastVerifiedAt,
    required this.maxSeenDeviceTime,
  });
}
