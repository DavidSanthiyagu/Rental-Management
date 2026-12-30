import { describe, expect, it } from 'vitest';
import { calculateReturnAmount } from './returnCalculator';
import type { RentalItem } from './types';

const makeItem = (overrides: Partial<RentalItem> = {}): RentalItem => ({
  id: 'li_1',
  rentalId: 'rnt_1',
  productId: 'prod_1',
  productNameTa: 'சேர்',
  unitTa: 'எண்',
  iconKey: 'chair',
  tileColor: '#15803d',
  qtyRented: 5,
  qtyReturned: 0,
  qtyDamaged: 0,
  snapshot: {
    mode: 'daily',
    unitRate: 100,
    minCharge: 50,
    depositPerUnit: 20,
    overdueRatePerUnit: 10,
    source: 'global_product_override',
    modeSource: 'global_product_override',
    depositSource: 'global_product_override',
    overdueSource: 'global_product_override',
    minChargeSource: 'business_default',
  },
  ...overrides,
});

describe('calculateReturnAmount (edge & corner cases)', () => {
  const startAt = '2026-12-30T10:00:00.000Z';

  it('charges minimum 1 unit when elapsed time is 0ms', () => {
    const res = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(startAt),
      items: [makeItem({ qtyRented: 2 })],
      returnQtyByItemId: {},
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 0,
    });
    expect(res.elapsedHours).toBe(1);
    expect(res.elapsedDays).toBe(1);
    expect(res.autoRent).toBe(200);
    expect(res.balanceDue).toBe(200);
  });

  it('rounds hourly and daily boundaries up accurately (60m -> 1h, 61m -> 2h, 24h -> 1d, 24h+1s -> 2d)', () => {
    const hourlyItem = makeItem({
      qtyRented: 1,
      snapshot: { ...makeItem().snapshot, mode: 'hourly', unitRate: 150, minCharge: 0 },
    });

    const at60m = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(Date.parse(startAt) + 60 * 60_000),
      items: [hourlyItem],
      returnQtyByItemId: {},
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 0,
    });
    expect(at60m.elapsedHours).toBe(1);
    expect(at60m.autoRent).toBe(150);

    const at61m = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(Date.parse(startAt) + 61 * 60_000),
      items: [hourlyItem],
      returnQtyByItemId: {},
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 0,
    });
    expect(at61m.elapsedHours).toBe(2);
    expect(at61m.autoRent).toBe(300);

    const at24h = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(Date.parse(startAt) + 24 * 3600_000),
      items: [makeItem({ qtyRented: 1 })],
      returnQtyByItemId: {},
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 0,
    });
    expect(at24h.elapsedDays).toBe(1);

    const at24h1s = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(Date.parse(startAt) + 24 * 3600_000 + 1000),
      items: [makeItem({ qtyRented: 1 })],
      returnQtyByItemId: {},
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 0,
    });
    expect(at24h1s.elapsedDays).toBe(2);
  });

  it('enforces minCharge floor when unitRate * qty * units is lower', () => {
    const cheapItem = makeItem({
      qtyRented: 1,
      snapshot: { ...makeItem().snapshot, mode: 'hourly', unitRate: 10, minCharge: 50 },
    });
    const res = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(Date.parse(startAt) + 2 * 3600_000),
      items: [cheapItem],
      returnQtyByItemId: {},
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 0,
    });
    expect(res.autoRent).toBe(50);
  });

  it('handles mixed hourly and daily items, partial returns, and skips fully returned items', () => {
    const daily = makeItem({ id: 'li_daily', qtyRented: 4, qtyReturned: 2 }); // 2 remaining
    const hourly = makeItem({
      id: 'li_hourly',
      qtyRented: 1,
      snapshot: { ...makeItem().snapshot, mode: 'hourly', unitRate: 100, minCharge: 0 },
    });
    const done = makeItem({ id: 'li_done', qtyRented: 3, qtyReturned: 3 });

    const res = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(Date.parse(startAt) + 5 * 3600_000), // 1 day, 5 hours
      items: [daily, hourly, done],
      returnQtyByItemId: { li_daily: 1, li_hourly: 1 }, // returning only 1 of 2 remaining daily
      overdueFee: 50,
      damageFee: 25,
      alreadyPaid: 100,
    });
    // daily: 1 * 100 * 1 = 100; hourly: 1 * 100 * 5 = 500; done: 0 => autoRent 600
    expect(res.autoRent).toBe(600);
    // balance: 600 + 50 + 25 - 100 = 575
    expect(res.balanceDue).toBe(575);
    expect(res.overpaidAmount).toBe(0);
  });

  it('clamps return qty to remaining and clamps negative balance to 0 with overpaidAmount', () => {
    const res = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(startAt),
      items: [makeItem({ qtyRented: 2, qtyReturned: 1 })], // only 1 remaining
      returnQtyByItemId: { li_1: 10 }, // over-entered qty should clamp to 1
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 500,
    });
    expect(res.autoRent).toBe(100);
    expect(res.balanceDue).toBe(0);
    expect(res.overpaidAmount).toBe(400);
  });

  it('handles backward device clock safely without negative rent', () => {
    const res = calculateReturnAmount({
      startAtIso: startAt,
      returnNow: new Date(Date.parse(startAt) - 48 * 3600_000),
      items: [makeItem({ qtyRented: 1 })],
      returnQtyByItemId: {},
      overdueFee: 0,
      damageFee: 0,
      alreadyPaid: 0,
    });
    expect(res.elapsedHours).toBe(1);
    expect(res.elapsedDays).toBe(1);
    expect(res.autoRent).toBe(100);
  });
});
