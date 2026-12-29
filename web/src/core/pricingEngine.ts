import type {
  PriceSnapshot,
  PriceSource,
  PricingRuleDefaults,
  RentalMode,
  RentalProduct,
} from './types';

/**
 * Implements Requirements v6 pricing precedence for EVERY rule field:
 *   branch_product_override > global_product_override > branch_default > business_default
 *
 * Overrides apply independently to:
 * - rental mode (hourly | daily)
 * - unit rate (hourly or daily)
 * - minimum charge
 * - deposit per unit
 * - overdue rate per unit
 */
export class PricingEngine {
  private readonly businessDefaults: PricingRuleDefaults;
  private readonly branchDefaults: Partial<PricingRuleDefaults>;

  constructor(
    businessDefaults: PricingRuleDefaults,
    branchDefaults: Partial<PricingRuleDefaults> = {}
  ) {
    this.businessDefaults = businessDefaults;
    this.branchDefaults = branchDefaults;
  }

  private resolveField<T>(
    branchProduct: T | undefined,
    globalProduct: T | undefined,
    branchDefault: T | undefined,
    businessDefault: T
  ): { value: T; source: PriceSource } {
    if (branchProduct !== undefined && branchProduct !== null) {
      return { value: branchProduct, source: 'branch_product_override' };
    }
    if (globalProduct !== undefined && globalProduct !== null) {
      return { value: globalProduct, source: 'global_product_override' };
    }
    if (branchDefault !== undefined && branchDefault !== null) {
      return { value: branchDefault, source: 'branch_default' };
    }
    return { value: businessDefault, source: 'business_default' };
  }

  snapshotFor(product: RentalProduct, requestedMode?: RentalMode): PriceSnapshot {
    const modeResolved = this.resolveField<RentalMode>(
      product.branchOverride?.rentalMode,
      product.globalOverride?.rentalMode,
      this.branchDefaults.rentalMode,
      this.businessDefaults.rentalMode
    );

    const effectiveMode = requestedMode ?? modeResolved.value;
    const isHourly = effectiveMode === 'hourly';

    const rateResolved = this.resolveField<number>(
      isHourly ? product.branchOverride?.hourlyRate : product.branchOverride?.dailyRate,
      isHourly ? product.globalOverride?.hourlyRate : product.globalOverride?.dailyRate,
      isHourly ? this.branchDefaults.hourlyRate : this.branchDefaults.dailyRate,
      isHourly ? this.businessDefaults.hourlyRate : this.businessDefaults.dailyRate
    );

    const minChargeResolved = this.resolveField<number>(
      product.branchOverride?.minCharge,
      product.globalOverride?.minCharge,
      this.branchDefaults.minCharge,
      this.businessDefaults.minCharge
    );

    const depositResolved = this.resolveField<number>(
      product.branchOverride?.depositPerUnit,
      product.globalOverride?.depositPerUnit,
      this.branchDefaults.depositPerUnit,
      product.defaultDeposit ?? this.businessDefaults.depositPerUnit
    );

    const overdueResolved = this.resolveField<number>(
      product.branchOverride?.overdueRatePerUnit,
      product.globalOverride?.overdueRatePerUnit,
      this.branchDefaults.overdueRatePerUnit,
      product.overdueRatePerUnit ?? this.businessDefaults.overdueRatePerUnit
    );

    return {
      mode: effectiveMode,
      unitRate: rateResolved.value,
      minCharge: minChargeResolved.value,
      depositPerUnit: depositResolved.value,
      overdueRatePerUnit: overdueResolved.value,
      source: rateResolved.source,
      modeSource: modeResolved.source,
      depositSource: depositResolved.source,
      overdueSource: overdueResolved.source,
      minChargeSource: minChargeResolved.source,
    };
  }
}
