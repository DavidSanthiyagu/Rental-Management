export type RentalMode = 'hourly' | 'daily';

export type PriceSource =
  | 'branch_product_override'
  | 'global_product_override'
  | 'branch_default'
  | 'business_default';

export type RentalStatus =
  | 'active'
  | 'partial_return'
  | 'returned'
  | 'overdue'
  | 'cancelled';

export type SyncStatus = 'synced' | 'pending' | 'conflict_pending_review';

export type OutboxStatus = 'queued' | 'syncing' | 'synced' | 'failed' | 'conflict';

export type PaymentDirection = 'in' | 'refund';

export type PaymentMethod = 'cash' | 'upi' | 'other';

export type SubscriptionState =
  | 'trial'
  | 'active'
  | 'grace'
  | 'expired'
  | 'paused'
  | 'suspended';

export type OfflineAllowanceAction = 'warn_only' | 'block_new_rentals';

export type UserRole = 'platform_admin' | 'owner' | 'staff';

export interface PricingRuleDefaults {
  rentalMode: RentalMode;
  hourlyRate: number;
  dailyRate: number;
  minCharge: number;
  depositPerUnit: number;
  overdueRatePerUnit: number;
}

export interface ProductOverride {
  rentalMode?: RentalMode;
  hourlyRate?: number;
  dailyRate?: number;
  minCharge?: number;
  depositPerUnit?: number;
  overdueRatePerUnit?: number;
}

export interface RentalProduct {
  id: string;
  businessId: string;
  categoryTa: string;
  nameTa: string;
  nameEn: string;
  unitTa: string;
  iconKey: 'chair' | 'table' | 'vessel' | 'speaker' | 'tent' | 'drill';
  tileColor: string;
  photoUrl?: string;
  defaultMode: RentalMode;
  /** Global product-level overrides (beat branch/business defaults). */
  globalOverride?: ProductOverride;
  /** Branch-specific product overrides (highest precedence). */
  branchOverride?: ProductOverride;
  /** Legacy convenience baseline used when overrides omit fields. */
  defaultDeposit: number;
  overdueRatePerUnit: number;
  preallocatedQty: number;
  usedQty: number;
  /** Soft-delete flag so historical rentals stay intact (default true). */
  isActive?: boolean;
  /** Pins frequently rented items to the front of Select Items. */
  isFavorite?: boolean;
}

export interface PriceSnapshot {
  mode: RentalMode;
  unitRate: number;
  minCharge: number;
  depositPerUnit: number;
  overdueRatePerUnit: number;
  source: PriceSource;
  modeSource: PriceSource;
  depositSource: PriceSource;
  overdueSource: PriceSource;
  minChargeSource: PriceSource;
}

export interface CustomerRecord {
  id: string;
  businessId: string;
  name: string;
  phone: string;
  photoBlobId?: string;
  createdAt: string;
}

export interface RentalOrder {
  id: string;
  businessId: string;
  branchId: string;
  deviceId: string;
  staffId: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  status: RentalStatus;
  startAt: string;
  expectedReturnAt: string;
  closedAt?: string;
  totalDeposit: number;
  totalExpectedAmount: number;
  totalPaid: number;
  totalRefunded: number;
  totalOverdueFee: number;
  totalDamageFee: number;
  syncStatus: SyncStatus;
  version: number;
}

export interface RentalItem {
  id: string;
  rentalId: string;
  productId: string;
  productNameTa: string;
  unitTa: string;
  iconKey: RentalProduct['iconKey'];
  tileColor: string;
  qtyRented: number;
  qtyReturned: number;
  qtyDamaged: number;
  snapshot: PriceSnapshot;
}

export interface RentalReturnRecord {
  id: string;
  operationId: string;
  rentalId: string;
  rentalItemId: string;
  qtyReturned: number;
  qtyDamaged: number;
  damageNote?: string;
  damagePhotoBlobId?: string;
  overdueFee: number;
  damageFee: number;
  refundAmount: number;
  returnedAt: string;
  staffId: string;
  deviceId: string;
}

export interface PaymentRecord {
  id: string;
  operationId: string;
  businessId: string;
  branchId: string;
  rentalId: string;
  direction: PaymentDirection;
  method: PaymentMethod;
  amount: number;
  paidAt: string;
  staffId: string;
  deviceId: string;
}

export interface OrderAdjustment {
  id: string;
  businessId: string;
  rentalId: string;
  fieldChanged: string;
  oldValueJson: string;
  newValueJson: string;
  reason: string;
  operatorId: string;
  approvedBy?: string;
  createdAt: string;
}

export interface StockMovement {
  id: string;
  businessId: string;
  branchId: string;
  productId: string;
  deviceId: string;
  rentalId?: string;
  deltaQty: number;
  reason: 'rent_out' | 'return_in' | 'damage' | 'restock' | 'allocation';
  createdAt: string;
}

export interface SyncOutboxEntry {
  operationId: string;
  entityType: 'rental' | 'rental_return' | 'payment' | 'customer' | 'stock_movement';
  entityId: string;
  action: 'create' | 'return' | 'update';
  payloadJson: string;
  status: OutboxStatus;
  retryCount: number;
  lastError?: string;
  createdAt: string;
}

export interface MediaBlobRecord {
  id: string;
  entityType: 'product' | 'customer' | 'damage';
  entityId: string;
  mimeType: string;
  blob: Blob;
  uploadStatus: 'queued' | 'uploading' | 'uploaded' | 'failed';
  remoteUrl?: string;
  createdAt: string;
}

export interface BranchRecord {
  id: string;
  businessId: string;
  name: string;
  address?: string;
  defaultHourlyRate: number;
  defaultDailyRate: number;
  isActive: boolean;
}

export interface UserPermission {
  userId: string;
  businessId: string;
  branchId: string;
  name: string;
  phone?: string;
  role: UserRole;
  canGiveRent: boolean;
  canReturn: boolean;
  canCorrectOrder: boolean;
  maxCorrectionAmount: number;
  isActive?: boolean;
}

export interface CachedEntitlement {
  id: string;
  signedToken: string;
  planName: string;
  planVersion: number;
  serverSeq: number;
  serverStatus: SubscriptionState;
  validUntil: string;
  gracePeriodDays: number;
  offlineAllowanceHours: number;
  offlineAllowanceExceededAction: OfflineAllowanceAction;
  lastVerifiedAt: string;
  maxSeenDeviceTime: string;
  clockSuspect: boolean;
  signatureValid: boolean;
}

export interface EntitlementDecision {
  effectiveState: SubscriptionState;
  canCreateNewRental: boolean;
  showGraceWarning: boolean;
  showOfflineAllowanceWarning: boolean;
  clockSuspect: boolean;
  offlineAllowanceExceeded: boolean;
  graceDaysRemaining: number | null;
  blockReason?: 'expired' | 'paused' | 'suspended' | 'offline_allowance_exceeded';
  /** Non-destructive guarantee: always true regardless of subscription state. */
  canProcessReturns: true;
  canSyncExistingData: true;
  canViewRecords: true;
  canExportData: true;
}

export interface SyncMetadataEntry {
  key: string;
  value: string;
}

export interface RentalOrderWithItems extends RentalOrder {
  items: RentalItem[];
}

export type StaffTab = 'home' | 'give_rent' | 'return' | 'pending' | 'today_money' | 'orders';
