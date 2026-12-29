import 'dart:io';

import 'package:drift/drift.dart';
import 'package:drift/native.dart';
import 'package:path/path.dart' as p;
import 'package:path_provider/path_provider.dart';

/// On-device SQLite schema blueprint using Drift.
/// Mirrors `docs/DATABASE_SCHEMA.md` for offline-first operation.
///
/// To generate `local_database.g.dart` once Flutter/Dart SDK is installed:
///   dart run build_runner build --delete-conflicting-outputs
class ProductsTable extends Table {
  TextColumn get id => text()();
  TextColumn get businessId => text()();
  TextColumn get categoryTa => text()();
  TextColumn get nameTa => text()();
  TextColumn get nameEn => text()();
  TextColumn get unitTa => text()();
  TextColumn get photoPath => text().nullable()();
  TextColumn get defaultMode => text()(); // hourly | daily
  RealColumn get globalHourlyRate => real().nullable()();
  RealColumn get globalDailyRate => real().nullable()();
  RealColumn get branchHourlyRate => real().nullable()();
  RealColumn get branchDailyRate => real().nullable()();
  RealColumn get defaultDeposit => real()();
  RealColumn get overdueRatePerUnit => real()();
  IntColumn get preallocatedQty => integer()();
  IntColumn get usedQty => integer().withDefault(const Constant(0))();

  @override
  Set<Column> get primaryKey => {id};
}

class RentalsTable extends Table {
  TextColumn get id => text()();
  TextColumn get businessId => text()();
  TextColumn get branchId => text()();
  TextColumn get deviceId => text()();
  TextColumn get customerName => text()();
  TextColumn get customerPhone => text()();
  TextColumn get status => text()(); // active | partial_return | returned | overdue
  DateTimeColumn get startAt => dateTime()();
  DateTimeColumn get expectedReturnAt => dateTime()();
  DateTimeColumn get closedAt => dateTime().nullable()();
  RealColumn get totalDeposit => real()();
  RealColumn get totalExpectedAmount => real()();
  RealColumn get totalPaid => real()();
  RealColumn get totalRefunded => real().withDefault(const Constant(0))();
  RealColumn get totalOverdueFee => real().withDefault(const Constant(0))();
  RealColumn get totalDamageFee => real().withDefault(const Constant(0))();
  TextColumn get syncStatus => text().withDefault(const Constant('pending'))();
  IntColumn get version => integer().withDefault(const Constant(1))();

  @override
  Set<Column> get primaryKey => {id};
}

class RentalItemsTable extends Table {
  TextColumn get id => text()();
  TextColumn get rentalId => text()();
  TextColumn get productId => text()();
  IntColumn get qtyRented => integer()();
  IntColumn get qtyReturned => integer().withDefault(const Constant(0))();
  IntColumn get qtyDamaged => integer().withDefault(const Constant(0))();
  TextColumn get snapshotMode => text()();
  RealColumn get snapshotUnitRate => real()();
  RealColumn get snapshotDepositPerUnit => real()();
  RealColumn get snapshotOverdueRate => real()();
  TextColumn get snapshotPriceSource => text()();

  @override
  Set<Column> get primaryKey => {id};
}

class PaymentsTable extends Table {
  TextColumn get id => text()();
  TextColumn get operationId => text().unique()();
  TextColumn get rentalId => text()();
  TextColumn get direction => text()(); // in | refund
  TextColumn get method => text()(); // cash | upi
  RealColumn get amount => real()();
  DateTimeColumn get paidAt => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

class SyncOutboxTable extends Table {
  TextColumn get operationId => text()();
  TextColumn get entityType => text()();
  TextColumn get entityId => text()();
  TextColumn get action => text()();
  TextColumn get payloadJson => text()();
  TextColumn get status => text().withDefault(const Constant('queued'))();
  IntColumn get retryCount => integer().withDefault(const Constant(0))();
  TextColumn get lastError => text().nullable()();
  DateTimeColumn get createdAt => dateTime()();

  @override
  Set<Column> get primaryKey => {operationId};
}

class CachedEntitlementsTable extends Table {
  TextColumn get id => text()();
  TextColumn get signedToken => text()();
  TextColumn get planName => text()();
  IntColumn get planVersion => integer()();
  IntColumn get serverSeq => integer()();
  TextColumn get serverStatus => text()();
  DateTimeColumn get validUntil => dateTime()();
  IntColumn get gracePeriodDays => integer()();
  IntColumn get offlineAllowanceHours => integer()();
  DateTimeColumn get lastVerifiedAt => dateTime()();
  DateTimeColumn get maxSeenDeviceTime => dateTime()();

  @override
  Set<Column> get primaryKey => {id};
}

LazyDatabase openLocalConnection() {
  return LazyDatabase(() async {
    final dir = await getApplicationDocumentsDirectory();
    final file = File(p.join(dir.path, 'rental_offline_v1.sqlite'));
    return NativeDatabase.createInBackground(file);
  });
}
