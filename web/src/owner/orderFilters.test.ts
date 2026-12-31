import { describe, expect, it } from 'vitest';
import type { StockMovement } from '../core/types';
import { filterOrderMovements } from './orderFilters';

const NOW = new Date('2026-12-31T12:00:00');
const iso = (s: string) => new Date(s).toISOString();

const RENTALS = [
  { id: 'r_ravi_main', staffId: 'usr_ravi' },
  { id: 'r_ramu_north', staffId: 'usr_ramu' },
  { id: 'r_ravi_old', staffId: 'usr_ravi' },
];

const MOVEMENTS: StockMovement[] = [
  {
    id: 'm_today_ravi_chair',
    businessId: 'biz_1',
    branchId: 'br_main',
    productId: 'prod_chair',
    deviceId: 'dev_1',
    rentalId: 'r_ravi_main',
    deltaQty: -5,
    reason: 'rent_out',
    createdAt: iso('2026-12-31T09:00:00'),
  },
  {
    id: 'm_yesterday_ramu_table',
    businessId: 'biz_1',
    branchId: 'br_north',
    productId: 'prod_table',
    deviceId: 'dev_2',
    rentalId: 'r_ramu_north',
    deltaQty: 2,
    reason: 'return_in',
    createdAt: iso('2026-12-30T15:30:00'),
  },
  {
    id: 'm_5days_alloc',
    businessId: 'biz_1',
    branchId: 'br_main',
    productId: 'prod_chair',
    deviceId: 'dev_1',
    deltaQty: 50,
    reason: 'allocation',
    createdAt: iso('2026-12-26T10:00:00'),
  },
  {
    id: 'm_20days_ravi_damage',
    businessId: 'biz_1',
    branchId: 'br_main',
    productId: 'prod_table',
    deviceId: 'dev_1',
    rentalId: 'r_ravi_old',
    deltaQty: -1,
    reason: 'damage',
    createdAt: iso('2026-12-11T10:00:00'),
  },
];

const base = {
  action: 'ALL',
  branchId: 'ALL',
  staffId: 'ALL',
  itemId: 'ALL',
  period: 'monthly' as const,
  now: NOW,
};

describe('orderFilters', () => {
  it('filters by period: today, yesterday, weekly, monthly, and custom range', () => {
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, period: 'today' }).map((m) => m.id)).toEqual([
      'm_today_ravi_chair',
    ]);
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, period: 'yesterday' }).map((m) => m.id)).toEqual([
      'm_yesterday_ramu_table',
    ]);
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, period: 'weekly' }).map((m) => m.id)).toEqual([
      'm_today_ravi_chair',
      'm_yesterday_ramu_table',
      'm_5days_alloc',
    ]);
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, period: 'monthly' })).toHaveLength(4);
    expect(
      filterOrderMovements(MOVEMENTS, RENTALS, {
        ...base,
        period: 'custom',
        customFrom: '2026-12-26',
        customTo: '2026-12-30',
      }).map((m) => m.id)
    ).toEqual(['m_yesterday_ramu_table', 'm_5days_alloc']);
  });

  it('filters by branch, staff, item, and action individually', () => {
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, branchId: 'br_north' }).map((m) => m.id)).toEqual([
      'm_yesterday_ramu_table',
    ]);
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, staffId: 'usr_ravi' }).map((m) => m.id)).toEqual([
      'm_today_ravi_chair',
      'm_20days_ravi_damage',
    ]);
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, itemId: 'prod_table' }).map((m) => m.id)).toEqual([
      'm_yesterday_ramu_table',
      'm_20days_ravi_damage',
    ]);
    expect(filterOrderMovements(MOVEMENTS, RENTALS, { ...base, action: 'damage' }).map((m) => m.id)).toEqual([
      'm_20days_ravi_damage',
    ]);
  });

  it('applies all filters combined accurately', () => {
    const res = filterOrderMovements(MOVEMENTS, RENTALS, {
      action: 'return_in',
      branchId: 'br_north',
      staffId: 'usr_ramu',
      itemId: 'prod_table',
      period: 'yesterday',
      now: NOW,
    });
    expect(res.map((m) => m.id)).toEqual(['m_yesterday_ramu_table']);

    const empty = filterOrderMovements(MOVEMENTS, RENTALS, {
      action: 'rent_out',
      branchId: 'br_north',
      staffId: 'usr_ravi',
      itemId: 'prod_chair',
      period: 'today',
      now: NOW,
    });
    expect(empty).toHaveLength(0);
  });
});
