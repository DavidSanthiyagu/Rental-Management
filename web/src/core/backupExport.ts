import { db } from './db';

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Exports a full local IndexedDB snapshot as JSON (`SUB-16`).
 * Always permitted offline and even after subscription expiry.
 */
export async function exportFullBackupJson(): Promise<void> {
  const [
    products,
    customers,
    rentals,
    rentalItems,
    rentalReturns,
    payments,
    orderAdjustments,
    stockMovements,
    userPermissions,
    syncOutbox,
    cachedEntitlements,
    syncMetadata,
  ] = await Promise.all([
    db.products.toArray(),
    db.customers.toArray(),
    db.rentals.toArray(),
    db.rentalItems.toArray(),
    db.rentalReturns.toArray(),
    db.payments.toArray(),
    db.orderAdjustments.toArray(),
    db.stockMovements.toArray(),
    db.userPermissions.toArray(),
    db.syncOutbox.toArray(),
    db.cachedEntitlements.toArray(),
    db.syncMetadata.toArray(),
  ]);

  const payload = {
    exportedAt: new Date().toISOString(),
    schemaVersion: 1,
    tables: {
      products,
      customers,
      rentals,
      rentalItems,
      rentalReturns,
      payments,
      orderAdjustments,
      stockMovements,
      userPermissions,
      syncOutbox,
      cachedEntitlements,
      syncMetadata,
    },
  };

  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(
    `rental-backup-${stamp}.json`,
    JSON.stringify(payload, null, 2),
    'application/json'
  );
}

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/** Exports rentals summary as CSV for spreadsheet accounting (`SUB-16`). */
export async function exportRentalsCsv(): Promise<void> {
  const rentals = await db.rentals.orderBy('startAt').reverse().toArray();
  const headers = [
    'id',
    'customerName',
    'customerPhone',
    'status',
    'startAt',
    'expectedReturnAt',
    'closedAt',
    'totalDeposit',
    'totalExpectedAmount',
    'totalPaid',
    'totalRefunded',
    'totalOverdueFee',
    'totalDamageFee',
    'syncStatus',
  ];

  const rows = rentals.map((r) =>
    headers.map((h) => csvCell((r as unknown as Record<string, unknown>)[h])).join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const stamp = new Date().toISOString().slice(0, 10);
  triggerDownload(`rentals-export-${stamp}.csv`, csv, 'text/csv;charset=utf-8');
}
