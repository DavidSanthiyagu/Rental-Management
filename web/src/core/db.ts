import Dexie, { type Table } from 'dexie';
import type {
  BranchRecord,
  CachedEntitlement,
  CustomerRecord,
  MediaBlobRecord,
  OrderAdjustment,
  PaymentRecord,
  RentalItem,
  RentalOrder,
  RentalProduct,
  RentalReturnRecord,
  StockMovement,
  SyncMetadataEntry,
  SyncOutboxEntry,
  UserPermission,
} from './types';

/**
 * Complete IndexedDB schema via Dexie, mirroring `docs/DATABASE_SCHEMA.md`.
 * Stores all offline operational data, immutable adjustment ledger, RBAC
 * permissions, durable sync outbox, compressed photo blobs, and cached entitlements.
 */
export class RentalDatabase extends Dexie {
  branches!: Table<BranchRecord, string>;
  products!: Table<RentalProduct, string>;
  customers!: Table<CustomerRecord, string>;
  rentals!: Table<RentalOrder, string>;
  rentalItems!: Table<RentalItem, string>;
  rentalReturns!: Table<RentalReturnRecord, string>;
  payments!: Table<PaymentRecord, string>;
  orderAdjustments!: Table<OrderAdjustment, string>;
  stockMovements!: Table<StockMovement, string>;
  userPermissions!: Table<UserPermission, string>;
  syncOutbox!: Table<SyncOutboxEntry, string>;
  mediaBlobs!: Table<MediaBlobRecord, string>;
  cachedEntitlements!: Table<CachedEntitlement, string>;
  syncMetadata!: Table<SyncMetadataEntry, string>;

  constructor() {
    super('rental_management_pwa_v1');

    this.version(1).stores({
      products: 'id, businessId, categoryTa',
      customers: 'id, businessId, phone',
      rentals: 'id, businessId, branchId, status, syncStatus, expectedReturnAt, startAt',
      rentalItems: 'id, rentalId, productId',
      rentalReturns: 'id, operationId, rentalId, rentalItemId, returnedAt',
      payments: 'id, &operationId, rentalId, direction, method, paidAt',
      orderAdjustments: 'id, businessId, rentalId, createdAt',
      stockMovements: 'id, businessId, branchId, productId, rentalId, createdAt',
      userPermissions: 'userId, businessId, branchId, role',
      syncOutbox: 'operationId, entityType, entityId, status, createdAt',
      mediaBlobs: 'id, entityType, entityId, uploadStatus, createdAt',
      cachedEntitlements: 'id',
      syncMetadata: 'key',
    });

    this.version(2).stores({
      branches: 'id, businessId, isActive',
    });
  }
}

export const db = new RentalDatabase();

/** Request persistent browser storage so IndexedDB is not evicted under pressure. */
export async function requestPersistentStorage(): Promise<boolean> {
  if (!navigator.storage?.persist) return false;
  try {
    const already = await navigator.storage.persisted();
    if (already) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
