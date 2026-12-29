import 'package:flutter/material.dart';
import 'package:uuid/uuid.dart';

import '../models/rental_models.dart';
import '../services/entitlement_guard.dart';
import '../services/pricing_engine.dart';

/// App-level offline-first store combining:
/// - Exclusive preallocated inventory per phone
/// - Pricing precedence snapshot at checkout
/// - Partial returns, damage photos, overdue/damage fees & refunds
/// - Durable idempotent sync outbox queue
/// - Configurable, offline-safe subscription entitlement guard
///
/// Uses in-memory state backed by the same entity contracts as `local_database.dart`
/// so the UI runs out-of-the-box for demos before running Drift codegen + API hookup.
class OfflineRentalStore extends ChangeNotifier {
  static const String businessId = 'biz_demo_001';
  static const String branchId = 'br_main_001';
  static const String deviceId = 'dev_phone_a';

  final Uuid _uuid = const Uuid();

  final PricingEngine pricingEngine = const PricingEngine(
    businessDefaultHourlyRate: 40,
    businessDefaultDailyRate: 150,
    branchDefaultHourlyRate: 50,
    branchDefaultDailyRate: 180,
  );

  bool isOnline = false;
  DateTime? lastSuccessfulSyncAt;

  /// Configurable entitlement — gracePeriodDays comes from plan/business config.
  late CachedEntitlement entitlement;

  late List<RentalProduct> products;
  final List<RentalOrder> rentals = [];
  final List<ReturnRecord> returns = [];
  final List<PaymentRecord> payments = [];
  final List<SyncOutboxEntry> syncOutbox = [];

  OfflineRentalStore() {
    final now = DateTime.now();
    lastSuccessfulSyncAt = now.subtract(const Duration(hours: 2));

    entitlement = CachedEntitlement(
      planName: 'Standard',
      planVersion: 1,
      serverSeq: 12,
      serverStatus: SubscriptionState.active,
      validUntil: now.add(const Duration(days: 20)),
      // Configurable value supplied by server entitlement (never hard-coded in guard logic).
      gracePeriodDays: 7,
      offlineAllowanceHours: 72,
      lastVerifiedAt: now.subtract(const Duration(hours: 2)),
      maxSeenDeviceTime: now,
    );

    products = [
      RentalProduct(
        id: 'prod_chair',
        categoryTa: 'நாற்காலிகள்',
        nameTa: 'பிளாஸ்டிக் சேர்',
        nameEn: 'Plastic Chair',
        unitTa: 'எண்',
        icon: Icons.chair_rounded,
        tileColor: const Color(0xFF2E7D32),
        defaultMode: RentalMode.daily,
        globalDailyRate: 10,
        globalHourlyRate: 3,
        branchDailyRate: 12, // Branch override beats global override
        defaultDeposit: 20,
        overdueRatePerUnit: 5,
        preallocatedQty: 100,
        usedQty: 20,
      ),
      RentalProduct(
        id: 'prod_table',
        categoryTa: 'மேசைகள்',
        nameTa: 'மடக்கும் மேசை',
        nameEn: 'Folding Table',
        unitTa: 'எண்',
        icon: Icons.table_restaurant_rounded,
        tileColor: const Color(0xFF1565C0),
        defaultMode: RentalMode.daily,
        globalDailyRate: 60,
        globalHourlyRate: 15,
        defaultDeposit: 100,
        overdueRatePerUnit: 20,
        preallocatedQty: 25,
        usedQty: 3,
      ),
      RentalProduct(
        id: 'prod_vessel',
        categoryTa: 'பாத்திரங்கள்',
        nameTa: 'பிரியாணி டெக்ஸா',
        nameEn: 'Biryani Vessel',
        unitTa: 'செட்',
        icon: Icons.soup_kitchen_rounded,
        tileColor: const Color(0xFFB45309),
        defaultMode: RentalMode.daily,
        globalDailyRate: 250,
        globalHourlyRate: 50,
        defaultDeposit: 500,
        overdueRatePerUnit: 80,
        preallocatedQty: 12,
        usedQty: 1,
      ),
      RentalProduct(
        id: 'prod_speaker',
        categoryTa: 'சவுண்ட்',
        nameTa: 'மைக் & ஸ்பீக்கர்',
        nameEn: 'Mic & Speaker',
        unitTa: 'செட்',
        icon: Icons.speaker_rounded,
        tileColor: const Color(0xFF6A1B9A),
        defaultMode: RentalMode.hourly,
        globalHourlyRate: 150,
        globalDailyRate: 700,
        defaultDeposit: 1000,
        overdueRatePerUnit: 100,
        preallocatedQty: 6,
        usedQty: 1,
      ),
      RentalProduct(
        id: 'prod_tent',
        categoryTa: 'பந்தல்',
        nameTa: 'ஷாமியானா பந்தல்',
        nameEn: 'Shamiana Tent',
        unitTa: 'செட்',
        icon: Icons.festival_rounded,
        tileColor: const Color(0xFF0F766E),
        defaultMode: RentalMode.daily,
        globalDailyRate: 800,
        globalHourlyRate: 200,
        defaultDeposit: 1500,
        overdueRatePerUnit: 250,
        preallocatedQty: 8,
        usedQty: 0,
      ),
      RentalProduct(
        id: 'prod_drill',
        categoryTa: 'கருவிகள்',
        nameTa: 'டிரில் மெஷின்',
        nameEn: 'Drill Machine',
        unitTa: 'எண்',
        icon: Icons.construction_rounded,
        tileColor: const Color(0xFF455A64),
        defaultMode: RentalMode.hourly,
        globalHourlyRate: 60,
        globalDailyRate: 280,
        defaultDeposit: 400,
        overdueRatePerUnit: 40,
        preallocatedQty: 10,
        usedQty: 0,
      ),
    ];

    _seedSampleRentals(now);
  }

  void _seedSampleRentals(DateTime now) {
    final chair = products[0];
    final table = products[1];
    final vessel = products[2];
    final speaker = products[3];

    rentals.addAll([
      RentalOrder(
        id: 'rnt_1001',
        businessId: businessId,
        branchId: branchId,
        deviceId: deviceId,
        customerName: 'முருகன்',
        customerPhone: '98401 11223',
        items: [
          RentalLineItem(
            id: 'li_1',
            productId: chair.id,
            productNameTa: chair.nameTa,
            unitTa: chair.unitTa,
            icon: chair.icon,
            tileColor: chair.tileColor,
            qtyRented: 20,
            priceSnapshot: pricingEngine.snapshotFor(
              product: chair,
              mode: RentalMode.daily,
            ),
          ),
          RentalLineItem(
            id: 'li_2',
            productId: table.id,
            productNameTa: table.nameTa,
            unitTa: table.unitTa,
            icon: table.icon,
            tileColor: table.tileColor,
            qtyRented: 3,
            priceSnapshot: pricingEngine.snapshotFor(
              product: table,
              mode: RentalMode.daily,
            ),
          ),
        ],
        startAt: now.subtract(const Duration(hours: 6)),
        expectedReturnAt: now.add(const Duration(hours: 18)),
        totalDeposit: 700,
        totalExpectedAmount: 420,
        totalPaid: 500,
        syncStatus: SyncStatus.synced,
      ),
      RentalOrder(
        id: 'rnt_1002',
        businessId: businessId,
        branchId: branchId,
        deviceId: deviceId,
        customerName: 'கவிதா',
        customerPhone: '94430 55667',
        items: [
          RentalLineItem(
            id: 'li_3',
            productId: vessel.id,
            productNameTa: vessel.nameTa,
            unitTa: vessel.unitTa,
            icon: vessel.icon,
            tileColor: vessel.tileColor,
            qtyRented: 1,
            priceSnapshot: pricingEngine.snapshotFor(
              product: vessel,
              mode: RentalMode.daily,
            ),
          ),
          RentalLineItem(
            id: 'li_4',
            productId: speaker.id,
            productNameTa: speaker.nameTa,
            unitTa: speaker.unitTa,
            icon: speaker.icon,
            tileColor: speaker.tileColor,
            qtyRented: 1,
            priceSnapshot: pricingEngine.snapshotFor(
              product: speaker,
              mode: RentalMode.hourly,
            ),
          ),
        ],
        startAt: now.subtract(const Duration(days: 2)),
        expectedReturnAt: now.subtract(const Duration(hours: 5)),
        status: RentalStatus.overdue,
        totalDeposit: 1500,
        totalExpectedAmount: 400,
        totalPaid: 300,
        syncStatus: SyncStatus.pending,
      ),
    ]);

    payments.addAll([
      PaymentRecord(
        id: 'pay_1',
        operationId: _uuid.v4(),
        rentalId: 'rnt_1001',
        direction: PaymentDirection.received,
        method: PaymentMethod.cash,
        amount: 500,
        paidAt: now.subtract(const Duration(hours: 2)),
      ),
      PaymentRecord(
        id: 'pay_2',
        operationId: _uuid.v4(),
        rentalId: 'rnt_1002',
        direction: PaymentDirection.received,
        method: PaymentMethod.upi,
        amount: 300,
        paidAt: now.subtract(const Duration(hours: 1)),
      ),
    ]);

    syncOutbox.add(
      SyncOutboxEntry(
        operationId: _uuid.v4(),
        entityType: 'rental',
        entityId: 'rnt_1002',
        action: 'create',
        payload: {'id': 'rnt_1002', 'status': 'overdue'},
        createdAt: now.subtract(const Duration(minutes: 45)),
      ),
    );
  }

  EntitlementDecision get entitlementDecision => EntitlementGuard.evaluate(
        entitlement: entitlement,
        now: DateTime.now(),
      );

  int get queuedSyncCount =>
      syncOutbox.where((e) => e.status != 'synced').length;

  List<RentalOrder> get pendingRentals => rentals
      .where((r) =>
          r.status != RentalStatus.returned &&
          r.status != RentalStatus.cancelled)
      .toList()
    ..sort((a, b) {
      if (a.isOverdue != b.isOverdue) return a.isOverdue ? -1 : 1;
      return a.expectedReturnAt.compareTo(b.expectedReturnAt);
    });

  int get pendingCount => pendingRentals.length;

  int get overdueCount => pendingRentals.where((r) => r.isOverdue).length;

  double get todayCashIn => _sumPaymentsToday(
        direction: PaymentDirection.received,
        method: PaymentMethod.cash,
      );

  double get todayUpiIn => _sumPaymentsToday(
        direction: PaymentDirection.received,
        method: PaymentMethod.upi,
      );

  double get todayRefundsOut {
    final now = DateTime.now();
    return payments
        .where((p) =>
            p.direction == PaymentDirection.refund && _isSameDay(p.paidAt, now))
        .fold<double>(0, (sum, p) => sum + p.amount);
  }

  double get todayNetMoney => (todayCashIn + todayUpiIn) - todayRefundsOut;

  int get todayRentalsCount {
    final now = DateTime.now();
    return rentals.where((r) => _isSameDay(r.startAt, now)).length;
  }

  int get todayReturnsCount {
    final now = DateTime.now();
    return returns.where((r) => _isSameDay(r.returnedAt, now)).length;
  }

  double _sumPaymentsToday({
    required PaymentDirection direction,
    required PaymentMethod method,
  }) {
    final now = DateTime.now();
    return payments
        .where((p) =>
            p.direction == direction &&
            p.method == method &&
            _isSameDay(p.paidAt, now))
        .fold<double>(0, (sum, p) => sum + p.amount);
  }

  bool _isSameDay(DateTime a, DateTime b) =>
      a.year == b.year && a.month == b.month && a.day == b.day;

  /// Creates a rental offline, reserves exclusive phone inventory,
  /// snapshots pricing, records payment, and queues idempotent sync.
  RentalOrder createRental({
    required String customerName,
    required String customerPhone,
    required Map<String, int> selectedQtyByProductId,
    required RentalMode mode,
    required double durationUnits,
    required double paidNow,
    required PaymentMethod paymentMethod,
  }) {
    final decision = entitlementDecision;
    if (!decision.canCreateNewRental) {
      throw StateError('NEW_RENTAL_BLOCKED_BY_SUBSCRIPTION');
    }

    final now = DateTime.now();
    final rentalId = _uuid.v4();
    final items = <RentalLineItem>[];
    double totalDeposit = 0;
    double totalExpected = 0;

    for (final entry in selectedQtyByProductId.entries) {
      if (entry.value <= 0) continue;
      final product = products.firstWhere((p) => p.id == entry.key);
      if (entry.value > product.availableOfflineQty) {
        throw StateError('INSUFFICIENT_PHONE_ALLOCATION:${product.nameTa}');
      }

      final snapshot = pricingEngine.snapshotFor(product: product, mode: mode);
      product.usedQty += entry.value;

      totalDeposit += snapshot.depositPerUnit * entry.value;
      totalExpected += snapshot.unitRate * entry.value * durationUnits;

      items.add(
        RentalLineItem(
          id: _uuid.v4(),
          productId: product.id,
          productNameTa: product.nameTa,
          unitTa: product.unitTa,
          icon: product.icon,
          tileColor: product.tileColor,
          qtyRented: entry.value,
          priceSnapshot: snapshot,
        ),
      );
    }

    final expectedReturnAt = mode == RentalMode.hourly
        ? now.add(Duration(hours: durationUnits.ceil()))
        : now.add(Duration(days: durationUnits.ceil()));

    final order = RentalOrder(
      id: rentalId,
      businessId: businessId,
      branchId: branchId,
      deviceId: deviceId,
      customerName: customerName.trim().isEmpty ? 'வாடிக்கையாளர்' : customerName.trim(),
      customerPhone: customerPhone.trim(),
      items: items,
      startAt: now,
      expectedReturnAt: expectedReturnAt,
      totalDeposit: totalDeposit,
      totalExpectedAmount: totalExpected,
      totalPaid: paidNow,
      syncStatus: SyncStatus.pending,
    );

    rentals.insert(0, order);

    if (paidNow > 0) {
      final opId = _uuid.v4();
      payments.add(
        PaymentRecord(
          id: _uuid.v4(),
          operationId: opId,
          rentalId: rentalId,
          direction: PaymentDirection.received,
          method: paymentMethod,
          amount: paidNow,
          paidAt: now,
        ),
      );
    }

    syncOutbox.add(
      SyncOutboxEntry(
        operationId: _uuid.v4(),
        entityType: 'rental',
        entityId: rentalId,
        action: 'create',
        payload: {
          'id': rentalId,
          'customer_phone': order.customerPhone,
          'total_expected': totalExpected,
          'total_deposit': totalDeposit,
          'paid_now': paidNow,
        },
        createdAt: now,
      ),
    );

    notifyListeners();
    return order;
  }

  /// Processes a full or partial return.
  /// Always allowed even if subscription grace period has expired.
  void processReturn({
    required String rentalId,
    required Map<String, int> returnQtyByItemId,
    required Map<String, int> damageQtyByItemId,
    required double overdueFee,
    required double damageFee,
    required double collectedNow,
    required double refundNow,
    required PaymentMethod paymentMethod,
    String? damagePhotoPath,
  }) {
    final now = DateTime.now();
    final order = rentals.firstWhere((r) => r.id == rentalId);

    for (final item in order.items) {
      final retQty = returnQtyByItemId[item.id] ?? 0;
      if (retQty <= 0) continue;

      final dmgQty = (damageQtyByItemId[item.id] ?? 0).clamp(0, retQty);
      item.qtyReturned = (item.qtyReturned + retQty).clamp(0, item.qtyRented);
      item.qtyDamaged = (item.qtyDamaged + dmgQty).clamp(0, item.qtyRented);

      // Return undamaged items back into this phone's exclusive offline pool
      final product = products.firstWhere((p) => p.id == item.productId);
      final goodReturned = retQty - dmgQty;
      product.usedQty = (product.usedQty - goodReturned).clamp(0, product.preallocatedQty);

      returns.add(
        ReturnRecord(
          id: _uuid.v4(),
          rentalId: order.id,
          rentalItemId: item.id,
          qtyReturned: retQty,
          qtyDamaged: dmgQty,
          damagePhotoPath: damagePhotoPath,
          overdueFee: overdueFee,
          damageFee: damageFee,
          refundAmount: refundNow,
          returnedAt: now,
        ),
      );
    }

    order.totalOverdueFee += overdueFee;
    order.totalDamageFee += damageFee;
    order.totalPaid += collectedNow;
    order.totalRefunded += refundNow;
    order.version += 1;
    order.syncStatus = SyncStatus.pending;

    if (order.totalOutstandingQty == 0) {
      order.status = RentalStatus.returned;
      order.closedAt = now;
    } else {
      order.status = RentalStatus.partialReturn;
    }

    if (collectedNow > 0) {
      payments.add(
        PaymentRecord(
          id: _uuid.v4(),
          operationId: _uuid.v4(),
          rentalId: order.id,
          direction: PaymentDirection.received,
          method: paymentMethod,
          amount: collectedNow,
          paidAt: now,
        ),
      );
    }

    if (refundNow > 0) {
      payments.add(
        PaymentRecord(
          id: _uuid.v4(),
          operationId: _uuid.v4(),
          rentalId: order.id,
          direction: PaymentDirection.refund,
          method: paymentMethod,
          amount: refundNow,
          paidAt: now,
        ),
      );
    }

    syncOutbox.add(
      SyncOutboxEntry(
        operationId: _uuid.v4(),
        entityType: 'rental_return',
        entityId: order.id,
        action: 'return',
        payload: {
          'rental_id': order.id,
          'overdue_fee': overdueFee,
          'damage_fee': damageFee,
          'collected': collectedNow,
          'refund': refundNow,
          'has_damage_photo': damagePhotoPath != null,
        },
        createdAt: now,
      ),
    );

    notifyListeners();
  }

  /// Simulates an idempotent cloud sync drain until backend API is connected.
  Future<void> syncNow() async {
    await Future<void>.delayed(const Duration(milliseconds: 450));
    final now = DateTime.now();
    for (final entry in syncOutbox) {
      if (entry.status != 'synced') {
        entry.status = 'synced';
      }
    }
    for (final rental in rentals) {
      if (rental.syncStatus == SyncStatus.pending) {
        rental.syncStatus = SyncStatus.synced;
      }
    }
    lastSuccessfulSyncAt = now;
    entitlement = CachedEntitlement(
      planName: entitlement.planName,
      planVersion: entitlement.planVersion,
      serverSeq: entitlement.serverSeq + 1,
      serverStatus: entitlement.serverStatus,
      validUntil: entitlement.validUntil,
      gracePeriodDays: entitlement.gracePeriodDays,
      offlineAllowanceHours: entitlement.offlineAllowanceHours,
      lastVerifiedAt: now,
      maxSeenDeviceTime: now,
    );
    isOnline = true;
    notifyListeners();
  }
}
