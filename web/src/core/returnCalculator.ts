import type { RentalItem } from './types';

const MS_PER_HOUR = 3600_000;
const MS_PER_DAY = 24 * MS_PER_HOUR;

export interface ReturnCalculationInput {
  startAtIso: string;
  returnNow: Date;
  items: RentalItem[];
  returnQtyByItemId: Record<string, number>;
  overdueFee: number;
  damageFee: number;
  alreadyPaid: number;
}

export interface ReturnCalculationResult {
  elapsedHours: number;
  elapsedDays: number;
  autoRent: number;
  balanceDue: number;
  overpaidAmount: number;
}

/**
 * Calculates elapsed rental duration and rent due using each item's
 * snapshotted checkout rate, mode (`hourly` | `daily`), and `minCharge`.
 */
export function calculateReturnAmount(input: ReturnCalculationInput): ReturnCalculationResult {
  const startMs = Date.parse(input.startAtIso);
  const diffMs = Number.isNaN(startMs) ? 0 : Math.max(0, input.returnNow.getTime() - startMs);
  const elapsedHours = Math.max(1, Math.ceil(diffMs / MS_PER_HOUR));
  const elapsedDays = Math.max(1, Math.ceil(diffMs / MS_PER_DAY));

  let autoRent = 0;
  for (const item of input.items) {
    const remaining = item.qtyRented - item.qtyReturned;
    if (remaining <= 0) continue;

    const rawQty = input.returnQtyByItemId[item.id] ?? remaining;
    const qty = Math.max(0, Math.min(remaining, rawQty));
    if (qty <= 0) continue;

    const units = item.snapshot.mode === 'hourly' ? elapsedHours : elapsedDays;
    const lineRent = Math.max(
      item.snapshot.minCharge,
      item.snapshot.unitRate * qty * units
    );
    autoRent += lineRent;
  }

  const roundedAutoRent = Math.round(autoRent);
  const safeFees = Math.max(0, input.overdueFee || 0) + Math.max(0, input.damageFee || 0);
  const rawBalance = Math.round(roundedAutoRent + safeFees - Math.max(0, input.alreadyPaid || 0));

  return {
    elapsedHours,
    elapsedDays,
    autoRent: roundedAutoRent,
    balanceDue: Math.max(0, rawBalance),
    overpaidAmount: rawBalance < 0 ? Math.abs(rawBalance) : 0,
  };
}
