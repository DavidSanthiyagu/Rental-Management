import type { RentalOrder, StockMovement } from '../core/types';

export type OrdersFilterPeriod = 'today' | 'yesterday' | 'weekly' | 'monthly' | 'custom';

export interface OrdersFilterCriteria {
  action: string;
  branchId: string;
  staffId: string;
  itemId: string;
  period: OrdersFilterPeriod;
  customFrom?: string;
  customTo?: string;
  now?: Date;
}

const MS_PER_DAY = 24 * 3600_000;

/**
 * Computes the inclusive `[startMs, endMs]` window for a given Orders filter period.
 */
export function getOrdersPeriodWindow(
  period: OrdersFilterPeriod,
  now: Date = new Date(),
  customFrom?: string,
  customTo?: string
): { startMs: number; endMs: number } {
  const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

  switch (period) {
    case 'today':
      return { startMs: startOfTodayMs, endMs: Infinity };
    case 'yesterday':
      return { startMs: startOfTodayMs - MS_PER_DAY, endMs: startOfTodayMs - 1 };
    case 'weekly':
      return { startMs: now.getTime() - 7 * MS_PER_DAY, endMs: Infinity };
    case 'monthly':
      return { startMs: now.getTime() - 30 * MS_PER_DAY, endMs: Infinity };
    case 'custom': {
      const startMs = customFrom ? Date.parse(`${customFrom}T00:00:00`) : -Infinity;
      const endMs = customTo ? Date.parse(`${customTo}T23:59:59.999`) : Infinity;
      return { startMs, endMs };
    }
  }
}

/**
 * Filters stock movements / orders by action, branch, staff, item, and date period combined.
 */
export function filterOrderMovements(
  movements: StockMovement[],
  rentals: Array<Pick<RentalOrder, 'id' | 'staffId'>>,
  criteria: OrdersFilterCriteria
): StockMovement[] {
  const { startMs, endMs } = getOrdersPeriodWindow(
    criteria.period,
    criteria.now ?? new Date(),
    criteria.customFrom,
    criteria.customTo
  );
  const rentalById = new Map(rentals.map((r) => [r.id, r]));

  return movements.filter((m) => {
    if (criteria.action !== 'ALL' && m.reason !== criteria.action) return false;
    if (criteria.branchId !== 'ALL' && m.branchId !== criteria.branchId) return false;
    if (criteria.itemId !== 'ALL' && m.productId !== criteria.itemId) return false;
    if (criteria.staffId !== 'ALL') {
      const rental = m.rentalId ? rentalById.get(m.rentalId) : undefined;
      if (!rental || rental.staffId !== criteria.staffId) return false;
    }
    const ts = Date.parse(m.createdAt);
    if (ts < startMs || ts > endMs) return false;
    return true;
  });
}
