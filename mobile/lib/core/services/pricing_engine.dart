import '../models/rental_models.dart';

/// Implements the Requirements v6 pricing precedence rule:
///   branch_product_override
///     > global_product_override
///     > branch_default
///     > business_default
class PricingEngine {
  final double businessDefaultHourlyRate;
  final double businessDefaultDailyRate;
  final double branchDefaultHourlyRate;
  final double branchDefaultDailyRate;

  const PricingEngine({
    required this.businessDefaultHourlyRate,
    required this.businessDefaultDailyRate,
    required this.branchDefaultHourlyRate,
    required this.branchDefaultDailyRate,
  });

  PriceSnapshot snapshotFor({
    required RentalProduct product,
    required RentalMode mode,
  }) {
    final isHourly = mode == RentalMode.hourly;

    final branchProductRate =
        isHourly ? product.branchHourlyRate : product.branchDailyRate;
    if (branchProductRate != null) {
      return PriceSnapshot(
        mode: mode,
        unitRate: branchProductRate,
        depositPerUnit: product.defaultDeposit,
        overdueRatePerUnit: product.overdueRatePerUnit,
        source: PriceSource.branchProductOverride,
      );
    }

    final globalProductRate =
        isHourly ? product.globalHourlyRate : product.globalDailyRate;
    if (globalProductRate != null) {
      return PriceSnapshot(
        mode: mode,
        unitRate: globalProductRate,
        depositPerUnit: product.defaultDeposit,
        overdueRatePerUnit: product.overdueRatePerUnit,
        source: PriceSource.globalProductOverride,
      );
    }

    final branchRate =
        isHourly ? branchDefaultHourlyRate : branchDefaultDailyRate;
    if (branchRate > 0) {
      return PriceSnapshot(
        mode: mode,
        unitRate: branchRate,
        depositPerUnit: product.defaultDeposit,
        overdueRatePerUnit: product.overdueRatePerUnit,
        source: PriceSource.branchDefault,
      );
    }

    final businessRate =
        isHourly ? businessDefaultHourlyRate : businessDefaultDailyRate;
    return PriceSnapshot(
      mode: mode,
      unitRate: businessRate,
      depositPerUnit: product.defaultDeposit,
      overdueRatePerUnit: product.overdueRatePerUnit,
      source: PriceSource.businessDefault,
    );
  }
}
