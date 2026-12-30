import { describe, expect, it } from 'vitest';
import { PricingEngine } from './pricingEngine';
import type { RentalProduct } from './types';

const makeProduct = (overrides: Partial<RentalProduct> = {}): RentalProduct => ({
  id: 'prod_test',
  businessId: 'biz_1',
  categoryTa: 'சோதனை',
  nameTa: 'சேர்',
  nameEn: 'Chair',
  unitTa: 'எண்',
  iconKey: 'chair',
  tileColor: '#15803d',
  defaultMode: 'daily',
  defaultDeposit: 20,
  overdueRatePerUnit: 5,
  preallocatedQty: 10,
  usedQty: 0,
  ...overrides,
});

describe('PricingEngine (Requirements v6 Sec 2)', () => {
  const engine = new PricingEngine(
    {
      rentalMode: 'daily',
      hourlyRate: 40,
      dailyRate: 150,
      minCharge: 20,
      depositPerUnit: 50,
      overdueRatePerUnit: 10,
    },
    {
      hourlyRate: 50,
      dailyRate: 180,
      minCharge: 25,
    }
  );

  it('prefers branch_product_override over all lower levels', () => {
    const p = makeProduct({
      globalOverride: { dailyRate: 10, depositPerUnit: 30, overdueRatePerUnit: 8, minCharge: 15 },
      branchOverride: { dailyRate: 12, depositPerUnit: 40, overdueRatePerUnit: 9, minCharge: 18 },
    });

    const snap = engine.snapshotFor(p, 'daily');
    expect(snap.unitRate).toBe(12);
    expect(snap.source).toBe('branch_product_override');
    expect(snap.depositPerUnit).toBe(40);
    expect(snap.depositSource).toBe('branch_product_override');
    expect(snap.overdueRatePerUnit).toBe(9);
    expect(snap.minCharge).toBe(18);
  });

  it('falls back to global_product_override when branch override is absent', () => {
    const p = makeProduct({
      globalOverride: { dailyRate: 10, hourlyRate: 3, rentalMode: 'hourly' },
    });

    const snap = engine.snapshotFor(p);
    expect(snap.mode).toBe('hourly');
    expect(snap.modeSource).toBe('global_product_override');
    expect(snap.unitRate).toBe(3);
    expect(snap.source).toBe('global_product_override');
  });

  it('falls back to branch_default then business_default', () => {
    const p = makeProduct();
    const snap = engine.snapshotFor(p, 'daily');
    expect(snap.unitRate).toBe(180);
    expect(snap.source).toBe('branch_default');
    expect(snap.minCharge).toBe(25);
    expect(snap.minChargeSource).toBe('branch_default');
    expect(snap.depositPerUnit).toBe(50);
    expect(snap.depositSource).toBe('business_default');
  });

  it('respects explicit zero (0) overrides as free instead of treating as missing', () => {
    const p = makeProduct({
      branchOverride: { dailyRate: 0, depositPerUnit: 0, overdueRatePerUnit: 0, minCharge: 0 },
    });
    const snap = engine.snapshotFor(p, 'daily');
    expect(snap.unitRate).toBe(0);
    expect(snap.depositPerUnit).toBe(0);
    expect(snap.overdueRatePerUnit).toBe(0);
    expect(snap.minCharge).toBe(0);
    expect(snap.source).toBe('branch_product_override');
  });

  it('allows explicit requestedMode to override product mode and resolve each mode independently', () => {
    const p = makeProduct({
      globalOverride: { rentalMode: 'hourly', hourlyRate: 100 },
      branchOverride: { dailyRate: 350 },
    });
    const dailySnap = engine.snapshotFor(p, 'daily');
    const hourlySnap = engine.snapshotFor(p, 'hourly');

    expect(dailySnap.mode).toBe('daily');
    expect(dailySnap.unitRate).toBe(350);
    expect(dailySnap.source).toBe('branch_product_override');

    expect(hourlySnap.mode).toBe('hourly');
    expect(hourlySnap.unitRate).toBe(100);
    expect(hourlySnap.source).toBe('global_product_override');
  });
});
