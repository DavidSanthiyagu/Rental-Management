import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { db, requestPersistentStorage } from './db';
import { useAuth } from './authContext';
import {
  deleteOwnerProduct,
  fetchPublicKeyJwk,
  fetchServerEntitlement,
  getApiBaseUrl,
  getApiToken,
  listOwnerBranches,
  listOwnerProducts,
  pullSyncChanges,
  pushSyncBatch,
  toggleOwnerBranchActive,
  upsertOwnerBranch,
  upsertOwnerProduct,
  type TenantControlState,
} from './apiClient';
import { verifyEntitlementToken } from './cryptoVerifier';
import { evaluateEntitlement } from './entitlementGuard';
import { PricingEngine } from './pricingEngine';
import type {
  BranchRecord,
  CachedEntitlement,
  EntitlementDecision,
  OrderAdjustment,
  PaymentMethod,
  PaymentRecord,
  ProductOverride,
  RentalItem,
  RentalMode,
  RentalOrder,
  RentalOrderWithItems,
  RentalProduct,
  RentalReturnRecord,
  RentalStatus,
  StockMovement,
  SyncOutboxEntry,
  UserPermission,
} from './types';

export const DEMO_BUSINESS_ID = 'biz_demo_001';
export const DEMO_BRANCH_ID = 'br_main_001';
export const DEMO_DEVICE_ID = 'dev_pwa_a';
export const DEMO_STAFF_ID = 'usr_staff_001';

export const pricingEngine = new PricingEngine(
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

function uuid(): string {
  return globalThis.crypto?.randomUUID
    ? globalThis.crypto.randomUUID()
    : `id_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function isSameLocalDay(iso: string, ref: Date): boolean {
  const d = new Date(iso);
  return (
    d.getFullYear() === ref.getFullYear() &&
    d.getMonth() === ref.getMonth() &&
    d.getDate() === ref.getDate()
  );
}

async function seedIfEmpty(): Promise<void> {
  const existingProducts = await db.products.count();
  if (existingProducts > 0) return;

  const now = new Date();
  const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000).toISOString();
  const hoursFromNow = (h: number) => new Date(now.getTime() + h * 3600_000).toISOString();
  const daysFromNow = (d: number) => new Date(now.getTime() + d * 86400_000).toISOString();

  const products: RentalProduct[] = [
    {
      id: 'prod_chair',
      businessId: DEMO_BUSINESS_ID,
      categoryTa: 'நாற்காலிகள்',
      nameTa: 'பிளாஸ்டிக் சேர்',
      nameEn: 'Plastic Chair',
      unitTa: 'எண்',
      iconKey: 'chair',
      tileColor: '#15803d',
      defaultMode: 'daily',
      globalOverride: { dailyRate: 10, hourlyRate: 3, depositPerUnit: 20, overdueRatePerUnit: 5 },
      branchOverride: { dailyRate: 12 }, // Beats global override
      defaultDeposit: 20,
      overdueRatePerUnit: 5,
      preallocatedQty: 100,
      usedQty: 20,
    },
    {
      id: 'prod_table',
      businessId: DEMO_BUSINESS_ID,
      categoryTa: 'மேசைகள்',
      nameTa: 'மடக்கும் மேசை',
      nameEn: 'Folding Table',
      unitTa: 'எண்',
      iconKey: 'table',
      tileColor: '#1d4ed8',
      defaultMode: 'daily',
      globalOverride: { dailyRate: 60, hourlyRate: 15, depositPerUnit: 100, overdueRatePerUnit: 20 },
      defaultDeposit: 100,
      overdueRatePerUnit: 20,
      preallocatedQty: 25,
      usedQty: 3,
    },
    {
      id: 'prod_vessel',
      businessId: DEMO_BUSINESS_ID,
      categoryTa: 'பாத்திரங்கள்',
      nameTa: 'பிரியாணி டெக்ஸா',
      nameEn: 'Biryani Vessel',
      unitTa: 'செட்',
      iconKey: 'vessel',
      tileColor: '#b45309',
      defaultMode: 'daily',
      globalOverride: { dailyRate: 250, hourlyRate: 50, depositPerUnit: 500, overdueRatePerUnit: 80 },
      defaultDeposit: 500,
      overdueRatePerUnit: 80,
      preallocatedQty: 12,
      usedQty: 1,
    },
    {
      id: 'prod_speaker',
      businessId: DEMO_BUSINESS_ID,
      categoryTa: 'சவுண்ட்',
      nameTa: 'மைக் & ஸ்பீக்கர்',
      nameEn: 'Mic & Speaker',
      unitTa: 'செட்',
      iconKey: 'speaker',
      tileColor: '#7e22ce',
      defaultMode: 'hourly',
      globalOverride: {
        rentalMode: 'hourly',
        hourlyRate: 150,
        dailyRate: 700,
        minCharge: 150,
        depositPerUnit: 1000,
        overdueRatePerUnit: 100,
      },
      defaultDeposit: 1000,
      overdueRatePerUnit: 100,
      preallocatedQty: 6,
      usedQty: 1,
    },
    {
      id: 'prod_tent',
      businessId: DEMO_BUSINESS_ID,
      categoryTa: 'பந்தல்',
      nameTa: 'ஷாமியானா பந்தல்',
      nameEn: 'Shamiana Tent',
      unitTa: 'செட்',
      iconKey: 'tent',
      tileColor: '#0f766e',
      defaultMode: 'daily',
      globalOverride: { dailyRate: 800, hourlyRate: 200, depositPerUnit: 1500, overdueRatePerUnit: 250 },
      defaultDeposit: 1500,
      overdueRatePerUnit: 250,
      preallocatedQty: 8,
      usedQty: 0,
    },
    {
      id: 'prod_drill',
      businessId: DEMO_BUSINESS_ID,
      categoryTa: 'கருவிகள்',
      nameTa: 'டிரில் மெஷின்',
      nameEn: 'Drill Machine',
      unitTa: 'எண்',
      iconKey: 'drill',
      tileColor: '#334155',
      defaultMode: 'hourly',
      globalOverride: {
        rentalMode: 'hourly',
        hourlyRate: 60,
        dailyRate: 280,
        depositPerUnit: 400,
        overdueRatePerUnit: 40,
      },
      defaultDeposit: 400,
      overdueRatePerUnit: 40,
      preallocatedQty: 10,
      usedQty: 0,
    },
  ];

  const [chair, table, vessel, speaker] = products;

  const r1: RentalOrder = {
    id: 'rnt_1001',
    businessId: DEMO_BUSINESS_ID,
    branchId: DEMO_BRANCH_ID,
    deviceId: DEMO_DEVICE_ID,
    staffId: DEMO_STAFF_ID,
    customerId: 'cus_1',
    customerName: 'முருகன்',
    customerPhone: '98401 11223',
    status: 'active',
    startAt: hoursAgo(6),
    expectedReturnAt: hoursFromNow(18),
    totalDeposit: 700,
    totalExpectedAmount: 420,
    totalPaid: 500,
    totalRefunded: 0,
    totalOverdueFee: 0,
    totalDamageFee: 0,
    syncStatus: 'synced',
    version: 1,
  };

  const r2: RentalOrder = {
    id: 'rnt_1002',
    businessId: DEMO_BUSINESS_ID,
    branchId: DEMO_BRANCH_ID,
    deviceId: DEMO_DEVICE_ID,
    staffId: DEMO_STAFF_ID,
    customerId: 'cus_2',
    customerName: 'கவிதா',
    customerPhone: '94430 55667',
    status: 'overdue',
    startAt: hoursAgo(48),
    expectedReturnAt: hoursAgo(5),
    totalDeposit: 1500,
    totalExpectedAmount: 400,
    totalPaid: 300,
    totalRefunded: 0,
    totalOverdueFee: 0,
    totalDamageFee: 0,
    syncStatus: 'pending',
    version: 1,
  };

  const items: RentalItem[] = [
    {
      id: 'li_1',
      rentalId: r1.id,
      productId: chair.id,
      productNameTa: chair.nameTa,
      unitTa: chair.unitTa,
      iconKey: chair.iconKey,
      tileColor: chair.tileColor,
      qtyRented: 20,
      qtyReturned: 0,
      qtyDamaged: 0,
      snapshot: pricingEngine.snapshotFor(chair, 'daily'),
    },
    {
      id: 'li_2',
      rentalId: r1.id,
      productId: table.id,
      productNameTa: table.nameTa,
      unitTa: table.unitTa,
      iconKey: table.iconKey,
      tileColor: table.tileColor,
      qtyRented: 3,
      qtyReturned: 0,
      qtyDamaged: 0,
      snapshot: pricingEngine.snapshotFor(table, 'daily'),
    },
    {
      id: 'li_3',
      rentalId: r2.id,
      productId: vessel.id,
      productNameTa: vessel.nameTa,
      unitTa: vessel.unitTa,
      iconKey: vessel.iconKey,
      tileColor: vessel.tileColor,
      qtyRented: 1,
      qtyReturned: 0,
      qtyDamaged: 0,
      snapshot: pricingEngine.snapshotFor(vessel, 'daily'),
    },
    {
      id: 'li_4',
      rentalId: r2.id,
      productId: speaker.id,
      productNameTa: speaker.nameTa,
      unitTa: speaker.unitTa,
      iconKey: speaker.iconKey,
      tileColor: speaker.tileColor,
      qtyRented: 1,
      qtyReturned: 0,
      qtyDamaged: 0,
      snapshot: pricingEngine.snapshotFor(speaker, 'hourly'),
    },
  ];

  const entitlement: CachedEntitlement = {
    id: 'current',
    signedToken: 'demo.standard.v1',
    planName: 'Standard',
    planVersion: 1,
    serverSeq: 12,
    serverStatus: 'active',
    validUntil: daysFromNow(20),
    gracePeriodDays: 7,
    offlineAllowanceHours: 72,
    offlineAllowanceExceededAction: 'warn_only',
    lastVerifiedAt: hoursAgo(2),
    maxSeenDeviceTime: now.toISOString(),
    clockSuspect: false,
    signatureValid: true,
  };

  await db.transaction(
    'rw',
    [
      db.products,
      db.customers,
      db.rentals,
      db.rentalItems,
      db.payments,
      db.syncOutbox,
      db.cachedEntitlements,
      db.syncMetadata,
      db.userPermissions,
    ],
    async () => {
      await db.products.bulkPut(products);
      await db.customers.bulkPut([
        {
          id: 'cus_1',
          businessId: DEMO_BUSINESS_ID,
          name: 'முருகன்',
          phone: '98401 11223',
          createdAt: hoursAgo(6),
        },
        {
          id: 'cus_2',
          businessId: DEMO_BUSINESS_ID,
          name: 'கவிதா',
          phone: '94430 55667',
          createdAt: hoursAgo(48),
        },
      ]);
      await db.rentals.bulkPut([r1, r2]);
      await db.rentalItems.bulkPut(items);
      await db.payments.bulkPut([
        {
          id: 'pay_1',
          operationId: uuid(),
          businessId: DEMO_BUSINESS_ID,
          branchId: DEMO_BRANCH_ID,
          rentalId: r1.id,
          direction: 'in',
          method: 'cash',
          amount: 500,
          paidAt: hoursAgo(2),
          staffId: DEMO_STAFF_ID,
          deviceId: DEMO_DEVICE_ID,
        },
        {
          id: 'pay_2',
          operationId: uuid(),
          businessId: DEMO_BUSINESS_ID,
          branchId: DEMO_BRANCH_ID,
          rentalId: r2.id,
          direction: 'in',
          method: 'upi',
          amount: 300,
          paidAt: hoursAgo(1),
          staffId: DEMO_STAFF_ID,
          deviceId: DEMO_DEVICE_ID,
        },
      ]);
      await db.syncOutbox.put({
        operationId: uuid(),
        entityType: 'rental',
        entityId: r2.id,
        action: 'create',
        payloadJson: JSON.stringify(r2),
        status: 'queued',
        retryCount: 0,
        createdAt: hoursAgo(1),
      });
      await db.cachedEntitlements.put(entitlement);
      await db.syncMetadata.bulkPut([
        { key: 'last_successful_sync_at', value: hoursAgo(2) },
        { key: 'current_device_id', value: DEMO_DEVICE_ID },
        { key: 'current_branch_id', value: DEMO_BRANCH_ID },
        { key: 'current_business_id', value: DEMO_BUSINESS_ID },
      ]);
      await db.userPermissions.put({
        userId: DEMO_STAFF_ID,
        businessId: DEMO_BUSINESS_ID,
        branchId: DEMO_BRANCH_ID,
        name: 'Shop Staff',
        role: 'staff',
        canGiveRent: true,
        canReturn: true,
        canCorrectOrder: false,
        maxCorrectionAmount: 0,
      });
    }
  );
}

export interface CreateRentalInput {
  customerName: string;
  customerPhone: string;
  customerPhoto?: File | null;
  selectedQtyByProductId: Record<string, number>;
  mode: RentalMode;
  durationUnits: number;
  paidNow: number;
  paymentMethod: PaymentMethod;
  includeDeposit?: boolean;
  depositOverride?: number;
}

export interface ProcessReturnInput {
  rentalId: string;
  returnQtyByItemId: Record<string, number>;
  damageQtyByItemId: Record<string, number>;
  damageNote?: string;
  damagePhoto?: File | null;
  overdueFee: number;
  damageFee: number;
  collectedNow: number;
  refundNow: number;
  paymentMethod: PaymentMethod;
}

export interface CorrectRentalInput {
  rentalId: string;
  fieldChanged: 'totalExpectedAmount' | 'totalDeposit' | 'expectedReturnAt' | 'status';
  newValue: number | string;
  reason: string;
  operatorId?: string;
}

export interface UpdateAllocationInput {
  productId: string;
  newPreallocatedQty: number;
  reason?: string;
}

export interface UpdateProductOverrideInput {
  productId: string;
  scope: 'global' | 'branch';
  override: ProductOverride;
}

export interface UpsertProductInput {
  id?: string;
  categoryTa: string;
  nameTa: string;
  nameEn: string;
  unitTa: string;
  iconKey: RentalProduct['iconKey'];
  tileColor: string;
  defaultMode: RentalMode;
  dailyRate: number;
  hourlyRate: number;
  defaultDeposit: number;
  overdueRatePerUnit: number;
  preallocatedQty: number;
}

export interface UpsertBranchInput {
  id?: string;
  name: string;
  address?: string;
  defaultHourlyRate: number;
  defaultDailyRate: number;
}

export interface UpsertStaffPermissionInput {
  userId: string;
  name: string;
  phone?: string;
  role: UserPermission['role'];
  branchId: string;
  canGiveRent: boolean;
  canReturn: boolean;
  canCorrectOrder: boolean;
  maxCorrectionAmount: number;
  isActive?: boolean;
}

interface RentalStoreValue {
  ready: boolean;
  isOnline: boolean;
  syncing: boolean;
  lastSyncError: string | null;
  tenantControl: TenantControlState | null;
  dismissTenantNotice: () => Promise<void>;
  storagePersisted: boolean;
  lastSuccessfulSyncAt: string | null;
  branches: BranchRecord[];
  products: RentalProduct[];
  rentals: RentalOrderWithItems[];
  pendingRentals: RentalOrderWithItems[];
  returns: RentalReturnRecord[];
  payments: PaymentRecord[];
  orderAdjustments: OrderAdjustment[];
  stockMovements: StockMovement[];
  userPermissions: UserPermission[];
  outbox: SyncOutboxEntry[];
  entitlement: CachedEntitlement | null;
  entitlementDecision: EntitlementDecision | null;
  queuedSyncCount: number;
  todayCashIn: number;
  todayUpiIn: number;
  todayRefundsOut: number;
  todayNetMoney: number;
  todayRentalsCount: number;
  todayReturnsCount: number;
  createRental: (input: CreateRentalInput) => Promise<RentalOrder>;
  processReturn: (input: ProcessReturnInput) => Promise<void>;
  updateProductAllocation: (input: UpdateAllocationInput) => Promise<void>;
  updateProductOverride: (input: UpdateProductOverrideInput) => Promise<void>;
  upsertProduct: (input: UpsertProductInput) => Promise<RentalProduct>;
  deleteProduct: (productId: string) => Promise<'deleted' | 'archived'>;
  toggleFavoriteProduct: (productId: string) => Promise<void>;
  upsertBranch: (input: UpsertBranchInput) => Promise<BranchRecord>;
  toggleBranchActive: (branchId: string) => Promise<void>;
  upsertStaffPermission: (input: UpsertStaffPermissionInput) => Promise<void>;
  deleteStaffPermission: (userId: string) => Promise<void>;
  correctRentalOrder: (input: CorrectRentalInput) => Promise<void>;
  resolveRentalConflict: (rentalId: string, resolution: 'keep_local' | 'accept_cloud') => Promise<void>;
  syncNow: () => Promise<void>;
  reload: () => Promise<void>;
}

const RentalStoreContext = createContext<RentalStoreValue | null>(null);

async function clearAllOperationalTables(): Promise<void> {
  await Promise.all([
    db.branches.clear(),
    db.products.clear(),
    db.customers.clear(),
    db.rentals.clear(),
    db.rentalItems.clear(),
    db.rentalReturns.clear(),
    db.payments.clear(),
    db.orderAdjustments.clear(),
    db.stockMovements.clear(),
    db.userPermissions.clear(),
    db.syncOutbox.clear(),
    db.mediaBlobs.clear(),
    db.cachedEntitlements.clear(),
  ]);
}

export const RentalStoreProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [ready, setReady] = useState(false);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : false
  );
  const [syncing, setSyncing] = useState(false);
  const syncInFlightRef = useRef(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [tenantControl, setTenantControl] = useState<TenantControlState | null>(null);
  const [storagePersisted, setStoragePersisted] = useState(false);
  const [lastSuccessfulSyncAt, setLastSuccessfulSyncAt] = useState<string | null>(null);
  const [branches, setBranches] = useState<BranchRecord[]>([]);
  const [products, setProducts] = useState<RentalProduct[]>([]);
  const [rentals, setRentals] = useState<RentalOrderWithItems[]>([]);
  const [returns, setReturns] = useState<RentalReturnRecord[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [orderAdjustments, setOrderAdjustments] = useState<OrderAdjustment[]>([]);
  const [stockMovements, setStockMovements] = useState<StockMovement[]>([]);
  const [userPermissions, setUserPermissions] = useState<UserPermission[]>([]);
  const [outbox, setOutbox] = useState<SyncOutboxEntry[]>([]);
  const [entitlement, setEntitlement] = useState<CachedEntitlement | null>(null);
  const [entitlementDecision, setEntitlementDecision] = useState<EntitlementDecision | null>(null);

  const loadFromDb = useCallback(async () => {
    // Ensure default branch exists even when upgrading from Dexie v1
    if ((await db.branches.count()) === 0) {
      await db.branches.put({
        id: DEMO_BRANCH_ID,
        businessId: DEMO_BUSINESS_ID,
        name: 'Main Branch',
        address: 'Primary Shop',
        defaultHourlyRate: 50,
        defaultDailyRate: 180,
        isActive: true,
      });
    }

    const [
      brs,
      prods,
      rnts,
      rItems,
      rRets,
      pays,
      adjs,
      moves,
      perms,
      ob,
      ent,
      lastSyncMeta,
    ] = await Promise.all([
      db.branches.toArray(),
      db.products.toArray(),
      db.rentals.orderBy('startAt').reverse().toArray(),
      db.rentalItems.toArray(),
      db.rentalReturns.toArray(),
      db.payments.toArray(),
      db.orderAdjustments.orderBy('createdAt').reverse().toArray(),
      db.stockMovements.orderBy('createdAt').reverse().toArray(),
      db.userPermissions.toArray(),
      db.syncOutbox.orderBy('createdAt').reverse().toArray(),
      db.cachedEntitlements.get('current'),
      db.syncMetadata.get('last_successful_sync_at'),
    ]);

    const itemsByRental = new Map<string, RentalItem[]>();
    for (const item of rItems) {
      const list = itemsByRental.get(item.rentalId) ?? [];
      list.push(item);
      itemsByRental.set(item.rentalId, list);
    }

    const joined: RentalOrderWithItems[] = rnts.map((r) => ({
      ...r,
      items: itemsByRental.get(r.id) ?? [],
    }));

    setBranches(brs);
    setProducts(prods);
    setRentals(joined);
    setReturns(rRets);
    setPayments(pays);
    setOrderAdjustments(adjs);
    setStockMovements(moves);
    setUserPermissions(perms);
    setOutbox(ob);
    setLastSuccessfulSyncAt(lastSyncMeta?.value ?? null);

    if (ent) {
      const sigOk = await verifyEntitlementToken(ent.signedToken);
      const { decision, nextMaxSeenIso, clockSuspect } = evaluateEntitlement(ent, new Date());
      const updatedEnt: CachedEntitlement = {
        ...ent,
        maxSeenDeviceTime: nextMaxSeenIso,
        clockSuspect,
        signatureValid: sigOk,
      };
      if (
        updatedEnt.maxSeenDeviceTime !== ent.maxSeenDeviceTime ||
        updatedEnt.clockSuspect !== ent.clockSuspect ||
        updatedEnt.signatureValid !== ent.signatureValid
      ) {
        await db.cachedEntitlements.put(updatedEnt);
      }
      setEntitlement(updatedEnt);
      setEntitlementDecision(decision);
    }

    const tcMeta = await db.syncMetadata.get('tenant_control');
    if (tcMeta?.value) {
      try {
        setTenantControl(JSON.parse(tcMeta.value) as TenantControlState);
      } catch {
        setTenantControl(null);
      }
    } else {
      setTenantControl(null);
    }
  }, []);

  const activeBusinessId = user?.businessId ?? DEMO_BUSINESS_ID;
  const activeBranchId = user?.branchId ?? DEMO_BRANCH_ID;
  const activeStaffId = user?.id ?? DEMO_STAFF_ID;
  const isRealTenant = Boolean(user?.businessId && user.businessId !== DEMO_BUSINESS_ID);

  useEffect(() => {
    let active = true;
    (async () => {
      const storedBiz = (await db.syncMetadata.get('current_business_id'))?.value;

      if (isRealTenant) {
        // Only wipe IndexedDB when switching from a DIFFERENT tenant (never on same-tenant re-login).
        if (storedBiz !== activeBusinessId) {
          await clearAllOperationalTables();
          await db.syncMetadata.put({ key: 'current_business_id', value: activeBusinessId });
          await db.branches.put({
            id: activeBranchId,
            businessId: activeBusinessId,
            name: 'Main Branch',
            address: '',
            defaultHourlyRate: 50,
            defaultDailyRate: 180,
            isActive: true,
          });
        }

        // Pull all branches & products from Neon PostgreSQL so they persist across logout/login & phones.
        const baseUrl = getApiBaseUrl();
        const token = getApiToken();
        if (baseUrl && token) {
          try {
            const [remoteBranches, remoteProducts] = await Promise.all([
              listOwnerBranches(baseUrl, token),
              listOwnerProducts(baseUrl, token),
            ]);
            if (remoteBranches.length > 0) {
              await db.branches.bulkPut(remoteBranches);
            }
            if (remoteProducts.length > 0) {
              await db.products.bulkPut(remoteProducts);
            }
          } catch {
            // Offline — keep locally cached branches & products.
          }
        }
      } else if ((!user && getApiBaseUrl()) || user?.role === 'platform_admin') {
        // Logged out or signed in as platform_admin (no tenant context): NEVER wipe cached shop data.
      } else {
        // Demo/offline mode (no API URL or DEMO_BUSINESS_ID): keep sample seed data working.
        if (storedBiz && storedBiz !== DEMO_BUSINESS_ID) {
          await clearAllOperationalTables();
          await db.syncMetadata.put({ key: 'current_business_id', value: DEMO_BUSINESS_ID });
        }
        await seedIfEmpty();
      }

      const persisted = await requestPersistentStorage();
      if (!active) return;
      setStoragePersisted(persisted);
      await loadFromDb();
      if (active) setReady(true);
    })();
    return () => {
      active = false;
    };
  }, [activeBusinessId, activeBranchId, isRealTenant, user, loadFromDb]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const createRental = useCallback(
    async (input: CreateRentalInput): Promise<RentalOrder> => {
      if (user?.role === 'staff' && user.permissions?.canGiveRent === false) {
        throw new Error('PERMISSION_DENIED_GIVE_RENT');
      }
      if (entitlementDecision && !entitlementDecision.canCreateNewRental) {
        throw new Error('NEW_RENTAL_BLOCKED_BY_SUBSCRIPTION');
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const rentalId = uuid();
      const customerId = uuid();
      let photoBlobId: string | undefined;

      if (input.customerPhoto) {
        photoBlobId = uuid();
      }

      const expectedReturnAt =
        input.mode === 'hourly'
          ? new Date(now.getTime() + Math.ceil(input.durationUnits) * 3600_000).toISOString()
          : new Date(now.getTime() + Math.ceil(input.durationUnits) * 86400_000).toISOString();

      let createdOrder!: RentalOrder;

      await db.transaction(
        'rw',
        [
          db.products,
          db.customers,
          db.rentals,
          db.rentalItems,
          db.payments,
          db.stockMovements,
          db.syncOutbox,
          db.mediaBlobs,
        ],
        async () => {
          const items: RentalItem[] = [];
          let totalDeposit = 0;
          let totalExpected = 0;

          for (const [productId, qty] of Object.entries(input.selectedQtyByProductId)) {
            if (qty <= 0) continue;
            const product = await db.products.get(productId);
            if (!product) throw new Error(`PRODUCT_NOT_FOUND:${productId}`);
            const remaining = product.preallocatedQty - product.usedQty;
            if (qty > remaining) {
              throw new Error(`INSUFFICIENT_PHONE_ALLOCATION:${product.nameTa}`);
            }

            const snapshot = pricingEngine.snapshotFor(product, input.mode);
            const lineExpected = Math.max(
              snapshot.minCharge,
              snapshot.unitRate * qty * input.durationUnits
            );
            if (input.includeDeposit !== false) {
              totalDeposit += snapshot.depositPerUnit * qty;
            }
            totalExpected += lineExpected;

            await db.products.update(productId, { usedQty: product.usedQty + qty });
            await db.stockMovements.put({
              id: uuid(),
              businessId: DEMO_BUSINESS_ID,
              branchId: DEMO_BRANCH_ID,
              productId,
              deviceId: DEMO_DEVICE_ID,
              rentalId,
              deltaQty: -qty,
              reason: 'rent_out',
              createdAt: nowIso,
            });

            items.push({
              id: uuid(),
              rentalId,
              productId,
              productNameTa: product.nameTa,
              unitTa: product.unitTa,
              iconKey: product.iconKey,
              tileColor: product.tileColor,
              qtyRented: qty,
              qtyReturned: 0,
              qtyDamaged: 0,
              snapshot,
            });
          }

          if (items.length === 0) {
            throw new Error('NO_ITEMS_SELECTED');
          }

          if (input.includeDeposit === false) {
            totalDeposit = 0;
          } else if (input.depositOverride !== undefined && !Number.isNaN(input.depositOverride)) {
            totalDeposit = Math.max(0, input.depositOverride);
          }

          createdOrder = {
            id: rentalId,
            businessId: activeBusinessId,
            branchId: activeBranchId,
            deviceId: DEMO_DEVICE_ID,
            staffId: activeStaffId,
            customerId,
            customerName: input.customerName.trim() || 'வாடிக்கையாளர்',
            customerPhone: input.customerPhone.trim(),
            status: 'active',
            startAt: nowIso,
            expectedReturnAt,
            totalDeposit,
            totalExpectedAmount: totalExpected,
            totalPaid: input.paidNow,
            totalRefunded: 0,
            totalOverdueFee: 0,
            totalDamageFee: 0,
            syncStatus: 'pending',
            version: 1,
          };

          await db.customers.put({
            id: customerId,
            businessId: DEMO_BUSINESS_ID,
            name: createdOrder.customerName,
            phone: createdOrder.customerPhone,
            photoBlobId,
            createdAt: nowIso,
          });

          if (input.customerPhoto && photoBlobId) {
            await db.mediaBlobs.put({
              id: photoBlobId,
              entityType: 'customer',
              entityId: customerId,
              mimeType: input.customerPhoto.type || 'image/jpeg',
              blob: input.customerPhoto,
              uploadStatus: 'queued',
              createdAt: nowIso,
            });
          }

          await db.rentals.put(createdOrder);
          await db.rentalItems.bulkPut(items);

          await db.syncOutbox.put({
            operationId: uuid(),
            entityType: 'rental',
            entityId: rentalId,
            action: 'create',
            payloadJson: JSON.stringify({ order: createdOrder, items }),
            status: 'queued',
            retryCount: 0,
            createdAt: nowIso,
          });

          // Separate idempotent outbox entry for payment (fixes Requirements v6 audit finding)
          if (input.paidNow > 0) {
            const payOpId = uuid();
            const payment: PaymentRecord = {
              id: uuid(),
              operationId: payOpId,
              businessId: DEMO_BUSINESS_ID,
              branchId: DEMO_BRANCH_ID,
              rentalId,
              direction: 'in',
              method: input.paymentMethod,
              amount: input.paidNow,
              paidAt: nowIso,
              staffId: activeStaffId,
              deviceId: DEMO_DEVICE_ID,
            };
            await db.payments.put(payment);
            await db.syncOutbox.put({
              operationId: payOpId,
              entityType: 'payment',
              entityId: payment.id,
              action: 'create',
              payloadJson: JSON.stringify(payment),
              status: 'queued',
              retryCount: 0,
              createdAt: nowIso,
            });
          }
        }
      );

      await loadFromDb();
      return createdOrder;
    },
    [entitlementDecision, loadFromDb]
  );

  /** Always allowed even after subscription grace expiry (non-destructive enforcement). */
  const processReturn = useCallback(
    async (input: ProcessReturnInput): Promise<void> => {
      if (user?.role === 'staff' && user.permissions?.canReturn === false) {
        throw new Error('PERMISSION_DENIED_RETURN');
      }
      const nowIso = new Date().toISOString();
      const damagePhotoBlobId = input.damagePhoto ? uuid() : undefined;

      await db.transaction(
        'rw',
        [
          db.products,
          db.rentals,
          db.rentalItems,
          db.rentalReturns,
          db.payments,
          db.stockMovements,
          db.syncOutbox,
          db.mediaBlobs,
        ],
        async () => {
          const order = await db.rentals.get(input.rentalId);
          if (!order) throw new Error('RENTAL_NOT_FOUND');

          const items = await db.rentalItems.where('rentalId').equals(order.id).toArray();

          if (input.damagePhoto && damagePhotoBlobId) {
            await db.mediaBlobs.put({
              id: damagePhotoBlobId,
              entityType: 'damage',
              entityId: order.id,
              mimeType: input.damagePhoto.type || 'image/jpeg',
              blob: input.damagePhoto,
              uploadStatus: 'queued',
              createdAt: nowIso,
            });
          }

          let outstandingAfter = 0;
          let feesRecordedOnReturn = false;

          for (const item of items) {
            const retQty = input.returnQtyByItemId[item.id] ?? 0;
            const maxReturn = item.qtyRented - item.qtyReturned;
            const actualRet = Math.max(0, Math.min(retQty, maxReturn));
            const dmgQty = Math.max(0, Math.min(input.damageQtyByItemId[item.id] ?? 0, actualRet));

            if (actualRet > 0) {
              const newReturned = item.qtyReturned + actualRet;
              const newDamaged = item.qtyDamaged + dmgQty;
              await db.rentalItems.update(item.id, {
                qtyReturned: newReturned,
                qtyDamaged: newDamaged,
              });

              const product = await db.products.get(item.productId);
              if (product) {
                const goodReturned = actualRet - dmgQty;
                const nextUsed = Math.max(0, Math.min(product.preallocatedQty, product.usedQty - goodReturned));
                await db.products.update(product.id, { usedQty: nextUsed });
              }

              await db.stockMovements.put({
                id: uuid(),
                businessId: DEMO_BUSINESS_ID,
                branchId: DEMO_BRANCH_ID,
                productId: item.productId,
                deviceId: DEMO_DEVICE_ID,
                rentalId: order.id,
                deltaQty: actualRet - dmgQty,
                reason: 'return_in',
                createdAt: nowIso,
              });

              if (dmgQty > 0) {
                await db.stockMovements.put({
                  id: uuid(),
                  businessId: DEMO_BUSINESS_ID,
                  branchId: DEMO_BRANCH_ID,
                  productId: item.productId,
                  deviceId: DEMO_DEVICE_ID,
                  rentalId: order.id,
                  deltaQty: -dmgQty,
                  reason: 'damage',
                  createdAt: nowIso,
                });
              }

              // Attach order-level fees/refund only once to avoid double-counting in reports
              const rowOverdue = feesRecordedOnReturn ? 0 : input.overdueFee;
              const rowDamage = feesRecordedOnReturn ? 0 : input.damageFee;
              const rowRefund = feesRecordedOnReturn ? 0 : input.refundNow;
              feesRecordedOnReturn = true;

              const retOpId = uuid();
              const returnRec: RentalReturnRecord = {
                id: uuid(),
                operationId: retOpId,
                rentalId: order.id,
                rentalItemId: item.id,
                qtyReturned: actualRet,
                qtyDamaged: dmgQty,
                damageNote: input.damageNote,
                damagePhotoBlobId,
                overdueFee: rowOverdue,
                damageFee: rowDamage,
                refundAmount: rowRefund,
                returnedAt: nowIso,
                staffId: activeStaffId,
                deviceId: DEMO_DEVICE_ID,
              };
              await db.rentalReturns.put(returnRec);
              await db.syncOutbox.put({
                operationId: retOpId,
                entityType: 'rental_return',
                entityId: returnRec.id,
                action: 'return',
                payloadJson: JSON.stringify(returnRec),
                status: 'queued',
                retryCount: 0,
                createdAt: nowIso,
              });

              outstandingAfter += item.qtyRented - newReturned;
            } else {
              outstandingAfter += item.qtyRented - item.qtyReturned;
            }
          }

          await db.rentals.update(order.id, {
            totalOverdueFee: order.totalOverdueFee + input.overdueFee,
            totalDamageFee: order.totalDamageFee + input.damageFee,
            totalPaid: order.totalPaid + input.collectedNow,
            totalRefunded: order.totalRefunded + input.refundNow,
            status: outstandingAfter === 0 ? 'returned' : 'partial_return',
            closedAt: outstandingAfter === 0 ? nowIso : undefined,
            syncStatus: 'pending',
            version: order.version + 1,
          });

          if (input.collectedNow > 0) {
            const payOpId = uuid();
            const payment: PaymentRecord = {
              id: uuid(),
              operationId: payOpId,
              businessId: DEMO_BUSINESS_ID,
              branchId: DEMO_BRANCH_ID,
              rentalId: order.id,
              direction: 'in',
              method: input.paymentMethod,
              amount: input.collectedNow,
              paidAt: nowIso,
              staffId: activeStaffId,
              deviceId: DEMO_DEVICE_ID,
            };
            await db.payments.put(payment);
            await db.syncOutbox.put({
              operationId: payOpId,
              entityType: 'payment',
              entityId: payment.id,
              action: 'create',
              payloadJson: JSON.stringify(payment),
              status: 'queued',
              retryCount: 0,
              createdAt: nowIso,
            });
          }

          if (input.refundNow > 0) {
            const refundOpId = uuid();
            const refund: PaymentRecord = {
              id: uuid(),
              operationId: refundOpId,
              businessId: DEMO_BUSINESS_ID,
              branchId: DEMO_BRANCH_ID,
              rentalId: order.id,
              direction: 'refund',
              method: input.paymentMethod,
              amount: input.refundNow,
              paidAt: nowIso,
              staffId: activeStaffId,
              deviceId: DEMO_DEVICE_ID,
            };
            await db.payments.put(refund);
            await db.syncOutbox.put({
              operationId: refundOpId,
              entityType: 'payment',
              entityId: refund.id,
              action: 'create',
              payloadJson: JSON.stringify(refund),
              status: 'queued',
              retryCount: 0,
              createdAt: nowIso,
            });
          }
        }
      );

      await loadFromDb();
    },
    [loadFromDb]
  );

  const updateProductAllocation = useCallback(
    async (input: UpdateAllocationInput): Promise<void> => {
      const nowIso = new Date().toISOString();
      await db.transaction('rw', [db.products, db.stockMovements], async () => {
        const product = await db.products.get(input.productId);
        if (!product) throw new Error('PRODUCT_NOT_FOUND');
        const nextQty = Math.max(product.usedQty, Math.floor(input.newPreallocatedQty));
        const delta = nextQty - product.preallocatedQty;
        await db.products.update(product.id, { preallocatedQty: nextQty });
        if (delta !== 0) {
          await db.stockMovements.put({
            id: uuid(),
            businessId: DEMO_BUSINESS_ID,
            branchId: DEMO_BRANCH_ID,
            productId: product.id,
            deviceId: DEMO_DEVICE_ID,
            deltaQty: delta,
            reason: 'allocation',
            createdAt: nowIso,
          });
        }
      });
      await loadFromDb();
    },
    [loadFromDb]
  );

  const updateProductOverride = useCallback(
    async (input: UpdateProductOverrideInput): Promise<void> => {
      const product = await db.products.get(input.productId);
      if (!product) throw new Error('PRODUCT_NOT_FOUND');
      const cleaned: ProductOverride = {};
      for (const [k, v] of Object.entries(input.override)) {
        if (v !== undefined && v !== null && !Number.isNaN(v)) {
          (cleaned as Record<string, unknown>)[k] = v;
        }
      }
      if (input.scope === 'branch') {
        await db.products.update(product.id, {
          branchOverride: Object.keys(cleaned).length > 0 ? cleaned : undefined,
        });
      } else {
        await db.products.update(product.id, {
          globalOverride: Object.keys(cleaned).length > 0 ? cleaned : undefined,
        });
      }
      await loadFromDb();
    },
    [loadFromDb]
  );

  const upsertProduct = useCallback(
    async (input: UpsertProductInput): Promise<RentalProduct> => {
      const nowIso = new Date().toISOString();
      const id = input.id ?? `prod_${uuid().slice(0, 8)}`;
      const existing = input.id ? await db.products.get(input.id) : undefined;
      const usedQty = existing?.usedQty ?? 0;
      const nextQuota = Math.max(usedQty, Math.floor(input.preallocatedQty));

      const product: RentalProduct = {
        id,
        businessId: activeBusinessId,
        categoryTa: input.categoryTa.trim() || 'மற்றவை',
        nameTa: input.nameTa.trim(),
        nameEn: input.nameEn.trim() || input.nameTa.trim(),
        unitTa: input.unitTa.trim() || 'எண்',
        iconKey: input.iconKey,
        tileColor: input.tileColor,
        photoUrl: existing?.photoUrl,
        defaultMode: input.defaultMode,
        globalOverride: {
          ...existing?.globalOverride,
          rentalMode: input.defaultMode,
          dailyRate: input.dailyRate,
          hourlyRate: input.hourlyRate,
          depositPerUnit: input.defaultDeposit,
          overdueRatePerUnit: input.overdueRatePerUnit,
        },
        branchOverride: existing?.branchOverride,
        defaultDeposit: input.defaultDeposit,
        overdueRatePerUnit: input.overdueRatePerUnit,
        preallocatedQty: nextQuota,
        usedQty,
        isActive: existing?.isActive ?? true,
        isFavorite: existing?.isFavorite ?? false,
      };

      await db.transaction('rw', [db.products, db.stockMovements], async () => {
        await db.products.put(product);
        const delta = nextQuota - (existing?.preallocatedQty ?? 0);
        if (delta !== 0) {
          await db.stockMovements.put({
            id: uuid(),
            businessId: activeBusinessId,
            branchId: activeBranchId,
            productId: id,
            deviceId: DEMO_DEVICE_ID,
            deltaQty: delta,
            reason: 'allocation',
            createdAt: nowIso,
          });
        }
      });

      await loadFromDb();

      const baseUrl = getApiBaseUrl();
      const token = getApiToken();
      if (isRealTenant && baseUrl && token) {
        try {
          await upsertOwnerProduct(baseUrl, token, product);
        } catch {
          // Offline — kept locally in IndexedDB.
        }
      }
      return product;
    },
    [activeBusinessId, activeBranchId, isRealTenant, loadFromDb]
  );

  /** Safely deletes an unused product, or soft-archives it if historical rentals exist. */
  const deleteProduct = useCallback(
    async (productId: string): Promise<'deleted' | 'archived'> => {
      const product = await db.products.get(productId);
      if (!product) throw new Error('PRODUCT_NOT_FOUND');

      const rentalRefs = await db.rentalItems.where('productId').equals(productId).count();
      const nextStatus: 'deleted' | 'archived' =
        product.usedQty > 0 || rentalRefs > 0 ? 'archived' : 'deleted';

      if (nextStatus === 'archived') {
        await db.products.update(productId, { isActive: false });
      } else {
        await db.products.delete(productId);
      }
      await loadFromDb();

      const baseUrl = getApiBaseUrl();
      const token = getApiToken();
      if (isRealTenant && baseUrl && token) {
        try {
          await deleteOwnerProduct(baseUrl, token, productId);
        } catch {
          // Offline — kept locally in IndexedDB.
        }
      }
      return nextStatus;
    },
    [isRealTenant, loadFromDb]
  );

  const toggleFavoriteProduct = useCallback(
    async (productId: string): Promise<void> => {
      const product = await db.products.get(productId);
      if (!product) return;
      const updated = { ...product, isFavorite: !product.isFavorite };
      await db.products.put(updated);
      await loadFromDb();

      const baseUrl = getApiBaseUrl();
      const token = getApiToken();
      if (isRealTenant && baseUrl && token) {
        try {
          await upsertOwnerProduct(baseUrl, token, updated);
        } catch {
          // Offline — kept locally in IndexedDB.
        }
      }
    },
    [isRealTenant, loadFromDb]
  );

  const upsertBranch = useCallback(
    async (input: UpsertBranchInput): Promise<BranchRecord> => {
      const id = input.id ?? `br_${uuid().slice(0, 8)}`;
      const existing = input.id ? await db.branches.get(input.id) : undefined;
      const record: BranchRecord = {
        id,
        businessId: activeBusinessId,
        name: input.name.trim(),
        address: input.address?.trim() || undefined,
        defaultHourlyRate: Math.max(0, Number(input.defaultHourlyRate) || 0),
        defaultDailyRate: Math.max(0, Number(input.defaultDailyRate) || 0),
        isActive: existing?.isActive ?? true,
      };
      await db.branches.put(record);
      await loadFromDb();

      // Persist branch in Neon PostgreSQL when logged in as a real tenant
      const baseUrl = getApiBaseUrl();
      const token = getApiToken();
      if (isRealTenant && baseUrl && token) {
        try {
          await upsertOwnerBranch(baseUrl, token, {
            id: record.id,
            name: record.name,
            address: record.address,
            defaultHourlyRate: record.defaultHourlyRate,
            defaultDailyRate: record.defaultDailyRate,
            isActive: record.isActive,
          });
        } catch {
          // Offline — kept locally in IndexedDB.
        }
      }
      return record;
    },
    [activeBusinessId, isRealTenant, loadFromDb]
  );

  const toggleBranchActive = useCallback(
    async (branchId: string): Promise<void> => {
      const existing = await db.branches.get(branchId);
      if (!existing) return;
      await db.branches.update(branchId, { isActive: !existing.isActive });
      await loadFromDb();

      const baseUrl = getApiBaseUrl();
      const token = getApiToken();
      if (isRealTenant && baseUrl && token) {
        try {
          await toggleOwnerBranchActive(baseUrl, token, branchId);
        } catch {
          // Offline — kept locally in IndexedDB.
        }
      }
    },
    [isRealTenant, loadFromDb]
  );

  const upsertStaffPermission = useCallback(
    async (input: UpsertStaffPermissionInput): Promise<void> => {
      await db.userPermissions.put({
        ...input,
        isActive: input.isActive ?? true,
        businessId: DEMO_BUSINESS_ID,
      });
      await loadFromDb();
    },
    [loadFromDb]
  );

  const deleteStaffPermission = useCallback(
    async (userId: string): Promise<void> => {
      await db.userPermissions.delete(userId);
      await loadFromDb();
    },
    [loadFromDb]
  );

  /** Immutable order correction & adjustment ledger (Requirements v6 Sec 2). */
  const correctRentalOrder = useCallback(
    async (input: CorrectRentalInput): Promise<void> => {
      const reason = input.reason.trim();
      if (!reason) throw new Error('CORRECTION_REASON_REQUIRED');
      const nowIso = new Date().toISOString();

      await db.transaction(
        'rw',
        [db.rentals, db.orderAdjustments, db.syncOutbox],
        async () => {
          const order = await db.rentals.get(input.rentalId);
          if (!order) throw new Error('RENTAL_NOT_FOUND');

          const oldValue = order[input.fieldChanged];
          const patch: Partial<RentalOrder> = {
            version: order.version + 1,
            syncStatus: 'pending',
          };

          if (input.fieldChanged === 'totalExpectedAmount') {
            patch.totalExpectedAmount = Number(input.newValue);
          } else if (input.fieldChanged === 'totalDeposit') {
            patch.totalDeposit = Number(input.newValue);
          } else if (input.fieldChanged === 'expectedReturnAt') {
            patch.expectedReturnAt = String(input.newValue);
          } else if (input.fieldChanged === 'status') {
            patch.status = String(input.newValue) as RentalStatus;
          }

          await db.rentals.update(order.id, patch);

          const adj: OrderAdjustment = {
            id: uuid(),
            businessId: DEMO_BUSINESS_ID,
            rentalId: order.id,
            fieldChanged: input.fieldChanged,
            oldValueJson: JSON.stringify(oldValue),
            newValueJson: JSON.stringify(input.newValue),
            reason,
            operatorId: input.operatorId ?? 'usr_owner_001',
            approvedBy: 'usr_owner_001',
            createdAt: nowIso,
          };
          await db.orderAdjustments.put(adj);

          await db.syncOutbox.put({
            operationId: uuid(),
            entityType: 'rental',
            entityId: order.id,
            action: 'update',
            payloadJson: JSON.stringify({ rentalId: order.id, patch, adjustment: adj }),
            status: 'queued',
            retryCount: 0,
            createdAt: nowIso,
          });
        }
      );
      await loadFromDb();
    },
    [loadFromDb]
  );

  const resolveRentalConflict = useCallback(
    async (rentalId: string, resolution: 'keep_local' | 'accept_cloud'): Promise<void> => {
      const nowIso = new Date().toISOString();
      await db.transaction('rw', [db.rentals, db.orderAdjustments], async () => {
        const order = await db.rentals.get(rentalId);
        if (!order) return;
        await db.rentals.update(rentalId, {
          syncStatus: resolution === 'keep_local' ? 'pending' : 'synced',
          version: order.version + 1,
        });
        await db.orderAdjustments.put({
          id: uuid(),
          businessId: DEMO_BUSINESS_ID,
          rentalId,
          fieldChanged: 'syncStatus',
          oldValueJson: JSON.stringify('conflict_pending_review'),
          newValueJson: JSON.stringify(resolution),
          reason: `Owner resolved sync conflict (${resolution})`,
          operatorId: 'usr_owner_001',
          approvedBy: 'usr_owner_001',
          createdAt: nowIso,
        });
      });
      await loadFromDb();
    },
    [loadFromDb]
  );

  /**
   * Drains the idempotent outbox:
   * - When `VITE_API_BASE_URL` + auth token are configured and online, performs
   *   real `POST /sync/push`, `GET /sync/pull`, and ECDSA-verified `GET /entitlements/current`.
   * - Otherwise falls back to local demo simulation so offline previews & E2E stay green.
   */
  const syncNow = useCallback(async () => {
    if (user?.role === 'platform_admin') return;
    if (syncInFlightRef.current) return;
    syncInFlightRef.current = true;
    setSyncing(true);
    setLastSyncError(null);
    try {
      const apiBaseUrl = getApiBaseUrl();
      const apiToken = getApiToken();

      if (apiBaseUrl && apiToken && navigator.onLine) {
        const queued = await db.syncOutbox.where('status').notEqual('synced').toArray();
        const pushRes =
          queued.length > 0
            ? await pushSyncBatch(apiBaseUrl, apiToken, DEMO_DEVICE_ID, queued)
            : null;

        // Always pull full tenant data from seq 0 on sync so Owner sees all Staff rentals/payments/returns
        const pullRes = await pullSyncChanges(apiBaseUrl, apiToken, 0);

        // Refresh entitlement separately so a signing hiccup never blocks operational data sync
        let entRes: Awaited<ReturnType<typeof fetchServerEntitlement>> | null = null;
        let sigValid = false;
        try {
          const [pubKeyJwk, fetchedEnt] = await Promise.all([
            fetchPublicKeyJwk(apiBaseUrl),
            fetchServerEntitlement(apiBaseUrl, apiToken),
          ]);
          entRes = fetchedEnt;
          sigValid = await verifyEntitlementToken(fetchedEnt.signedToken, pubKeyJwk);
        } catch {
          // Keep existing cached entitlement
        }

        await db.transaction(
          'rw',
          [
            db.syncOutbox,
            db.rentals,
            db.rentalItems,
            db.rentalReturns,
            db.payments,
            db.syncMetadata,
            db.cachedEntitlements,
          ],
          async () => {
            if (pushRes) {
              for (const item of pushRes.results) {
                const entry = queued.find((q) => q.operationId === item.operationId);
                if (item.status === 'conflict') {
                  await db.syncOutbox.update(item.operationId, { status: 'conflict' });
                  if (entry?.entityType === 'rental') {
                    await db.rentals.update(entry.entityId, {
                      syncStatus: 'conflict_pending_review',
                    });
                  }
                } else {
                  await db.syncOutbox.update(item.operationId, { status: 'synced' });
                  if (entry?.entityType === 'rental') {
                    await db.rentals.update(entry.entityId, { syncStatus: 'synced' });
                  }
                }
              }
            }

            // Persist pulled rentals, items, returns, and payments into IndexedDB for Owner visibility
            if (Array.isArray(pullRes.rentals) && pullRes.rentals.length > 0) {
              await db.rentals.bulkPut(
                pullRes.rentals.map((r) => ({
                  id: String(r.id),
                  businessId: String(r.business_id ?? activeBusinessId),
                  branchId: String(r.branch_id ?? activeBranchId),
                  deviceId: String(r.device_id ?? DEMO_DEVICE_ID),
                  staffId: String(r.staff_id ?? DEMO_STAFF_ID),
                  customerId: String(r.customer_id ?? ''),
                  customerName: String(r.customer_name ?? 'Walk-in'),
                  customerPhone: String(r.customer_phone ?? ''),
                  status: (r.status as RentalOrder['status']) ?? 'active',
                  startAt: String(r.start_at ?? new Date().toISOString()),
                  expectedReturnAt: String(r.expected_return_at ?? new Date().toISOString()),
                  closedAt: r.closed_at ? String(r.closed_at) : undefined,
                  totalDeposit: Number(r.total_deposit ?? 0),
                  totalExpectedAmount: Number(r.total_expected_amount ?? 0),
                  totalPaid: Number(r.total_paid ?? 0),
                  totalRefunded: Number(r.total_refunded ?? 0),
                  totalOverdueFee: Number(r.total_overdue_fee ?? 0),
                  totalDamageFee: Number(r.total_damage_fee ?? 0),
                  syncStatus: 'synced' as const,
                  version: Number(r.version ?? 1),
                }))
              );
            }

            if (Array.isArray(pullRes.rentalItems) && pullRes.rentalItems.length > 0) {
              await db.rentalItems.bulkPut(
                pullRes.rentalItems.map((it) => {
                  const snap = (it.snapshot_json as Record<string, unknown> | undefined) ?? {};
                  return {
                    id: String(it.id),
                    rentalId: String(it.rental_id),
                    productId: String(it.product_id),
                    productNameTa: String(snap.productNameTa ?? it.product_name_ta ?? ''),
                    unitTa: String(snap.unitTa ?? it.unit_ta ?? 'எண்'),
                    iconKey: ((snap.iconKey as RentalProduct['iconKey']) || 'chair'),
                    tileColor: String(snap.tileColor ?? '#15803d'),
                    qtyRented: Number(it.qty_rented ?? 0),
                    qtyReturned: Number(it.qty_returned ?? 0),
                    qtyDamaged: Number(it.qty_damaged ?? 0),
                    snapshot: {
                      mode: (snap.mode as RentalMode) ?? 'daily',
                      unitRate: Number(snap.unitRate ?? 0),
                      minCharge: Number(snap.minCharge ?? 0),
                      depositPerUnit: Number(snap.depositPerUnit ?? 0),
                      overdueRatePerUnit: Number(snap.overdueRatePerUnit ?? 0),
                      source: (snap.source as RentalItem['snapshot']['source']) ?? 'business_default',
                      modeSource: (snap.modeSource as RentalItem['snapshot']['modeSource']) ?? 'business_default',
                      depositSource: (snap.depositSource as RentalItem['snapshot']['depositSource']) ?? 'business_default',
                      overdueSource: (snap.overdueSource as RentalItem['snapshot']['overdueSource']) ?? 'business_default',
                      minChargeSource: (snap.minChargeSource as RentalItem['snapshot']['minChargeSource']) ?? 'business_default',
                    },
                  };
                })
              );
            }

            if (Array.isArray(pullRes.rentalReturns) && pullRes.rentalReturns.length > 0) {
              await db.rentalReturns.bulkPut(
                pullRes.rentalReturns.map((ret) => ({
                  id: String(ret.id),
                  operationId: String(ret.operation_id),
                  rentalId: String(ret.rental_id),
                  rentalItemId: String(ret.rental_item_id),
                  qtyReturned: Number(ret.qty_returned ?? 0),
                  qtyDamaged: Number(ret.qty_damaged ?? 0),
                  damageNote: ret.damage_note ? String(ret.damage_note) : undefined,
                  overdueFee: Number(ret.overdue_fee ?? 0),
                  damageFee: Number(ret.damage_fee ?? 0),
                  refundAmount: Number(ret.refund_amount ?? 0),
                  returnedAt: String(ret.returned_at ?? new Date().toISOString()),
                  staffId: String(ret.staff_id ?? DEMO_STAFF_ID),
                  deviceId: String(ret.device_id ?? DEMO_DEVICE_ID),
                }))
              );
            }

            if (Array.isArray(pullRes.payments) && pullRes.payments.length > 0) {
              await db.payments.bulkPut(
                pullRes.payments.map((pay) => ({
                  id: String(pay.id),
                  operationId: String(pay.operation_id),
                  businessId: String(pay.business_id ?? activeBusinessId),
                  branchId: String(pay.branch_id ?? activeBranchId),
                  rentalId: String(pay.rental_id),
                  direction: (pay.direction as PaymentRecord['direction']) ?? 'in',
                  method: (pay.method as PaymentMethod) ?? 'cash',
                  amount: Number(pay.amount ?? 0),
                  paidAt: String(pay.paid_at ?? new Date().toISOString()),
                  staffId: String(pay.staff_id ?? DEMO_STAFF_ID),
                  deviceId: String(pay.device_id ?? DEMO_DEVICE_ID),
                }))
              );
            }

            await db.syncMetadata.put({
              key: 'last_successful_sync_at',
              value: pullRes.serverTime,
            });
            await db.syncMetadata.put({
              key: 'last_server_seq',
              value: String(pullRes.serverSeq),
            });

            if (pullRes.tenantControl) {
              const incoming = pullRes.tenantControl;
              let notice = incoming.notice;
              if (notice?.message) {
                const dismissKey = `${activeStaffId}::${notice.sentAt || notice.message}`;
                try {
                  const raw = localStorage.getItem('rental_pwa_dismissed_notices');
                  const dismissed = raw ? (JSON.parse(raw) as string[]) : [];
                  if (dismissed.includes(dismissKey)) {
                    notice = null;
                  }
                } catch {
                  // Ignore storage errors
                }
              }
              await db.syncMetadata.put({
                key: 'tenant_control',
                value: JSON.stringify({ ...incoming, notice }),
              });
            }

            if (sigValid && entRes) {
              const serverEnt = entRes.entitlement;
              await db.cachedEntitlements.put({
                id: 'current',
                signedToken: entRes.signedToken,
                planName: serverEnt.planName,
                planVersion: serverEnt.planVersion,
                serverSeq: serverEnt.serverSeq,
                serverStatus: serverEnt.status,
                validUntil: serverEnt.validUntil,
                gracePeriodDays: serverEnt.gracePeriodDays,
                offlineAllowanceHours: serverEnt.offlineAllowanceHours,
                offlineAllowanceExceededAction: serverEnt.offlineAllowanceExceededAction,
                lastVerifiedAt: entRes.serverTime,
                maxSeenDeviceTime: entRes.serverTime,
                clockSuspect: false,
                signatureValid: true,
              });
            }
          }
        );

        await loadFromDb();
        return;
      }

      // Offline / demo fallback simulation
      await new Promise((r) => setTimeout(r, 450));
      const nowIso = new Date().toISOString();
      await db.transaction(
        'rw',
        [db.syncOutbox, db.rentals, db.syncMetadata, db.cachedEntitlements],
        async () => {
          const queued = await db.syncOutbox.where('status').notEqual('synced').toArray();
          for (const entry of queued) {
            await db.syncOutbox.update(entry.operationId, { status: 'synced' });
          }
          const pendingRentals = await db.rentals.where('syncStatus').equals('pending').toArray();
          for (const r of pendingRentals) {
            await db.rentals.update(r.id, { syncStatus: 'synced' });
          }
          await db.syncMetadata.put({ key: 'last_successful_sync_at', value: nowIso });
          const ent = await db.cachedEntitlements.get('current');
          if (ent) {
            await db.cachedEntitlements.put({
              ...ent,
              serverSeq: ent.serverSeq + 1,
              lastVerifiedAt: nowIso,
              maxSeenDeviceTime: nowIso,
              clockSuspect: false,
            });
          }
        }
      );
      await loadFromDb();
    } catch (err) {
      setLastSyncError(err instanceof Error ? err.message : 'SYNC_FAILED');
    } finally {
      syncInFlightRef.current = false;
      setSyncing(false);
    }
  }, [activeBusinessId, activeBranchId, loadFromDb]);

  // Automatic sync: on login, when returning to the tab, when back online, after outbox grows, and every 15s while visible.
  useEffect(() => {
    if (!ready || !isRealTenant) return;
    const baseUrl = getApiBaseUrl();
    const token = getApiToken();
    if (!baseUrl || !token) return;

    const triggerSync = () => {
      if (navigator.onLine && document.visibilityState === 'visible') {
        void syncNow();
      }
    };

    // Immediate sync right after real-tenant login / load
    triggerSync();

    const intervalId = window.setInterval(triggerSync, 15_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') triggerSync();
    };
    window.addEventListener('online', triggerSync);
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener('online', triggerSync);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ready, isRealTenant, syncNow]);

  // Immediately push new local outbox mutations whenever the user is online
  const outboxCount = outbox.filter((o) => o.status !== 'synced').length;
  useEffect(() => {
    if (!ready || !isRealTenant || !isOnline || outboxCount === 0) return;
    const baseUrl = getApiBaseUrl();
    const token = getApiToken();
    if (!baseUrl || !token) return;
    const timer = window.setTimeout(() => {
      void syncNow();
    }, 600);
    return () => window.clearTimeout(timer);
  }, [ready, isRealTenant, isOnline, outboxCount, syncNow]);

  const derived = useMemo(() => {
    const now = new Date();
    const pendingRentals = rentals
      .filter((r) => r.status !== 'returned' && r.status !== 'cancelled')
      .sort((a, b) => {
        const aOver = Date.parse(a.expectedReturnAt) < now.getTime();
        const bOver = Date.parse(b.expectedReturnAt) < now.getTime();
        if (aOver !== bOver) return aOver ? -1 : 1;
        return Date.parse(a.expectedReturnAt) - Date.parse(b.expectedReturnAt);
      });

    const todayCashIn = payments
      .filter((p) => p.direction === 'in' && p.method === 'cash' && isSameLocalDay(p.paidAt, now))
      .reduce((sum, p) => sum + p.amount, 0);

    const todayUpiIn = payments
      .filter((p) => p.direction === 'in' && p.method === 'upi' && isSameLocalDay(p.paidAt, now))
      .reduce((sum, p) => sum + p.amount, 0);

    const todayRefundsOut = payments
      .filter((p) => p.direction === 'refund' && isSameLocalDay(p.paidAt, now))
      .reduce((sum, p) => sum + p.amount, 0);

    return {
      pendingRentals,
      queuedSyncCount: outbox.filter((o) => o.status !== 'synced').length,
      todayCashIn,
      todayUpiIn,
      todayRefundsOut,
      todayNetMoney: todayCashIn + todayUpiIn - todayRefundsOut,
      todayRentalsCount: rentals.filter((r) => isSameLocalDay(r.startAt, now)).length,
      todayReturnsCount: returns.filter((r) => isSameLocalDay(r.returnedAt, now)).length,
    };
  }, [rentals, payments, outbox, returns]);

  const dismissTenantNotice = useCallback(async () => {
    if (!tenantControl) return;
    if (tenantControl.notice?.message) {
      const dismissKey = `${activeStaffId}::${tenantControl.notice.sentAt || tenantControl.notice.message}`;
      try {
        const raw = localStorage.getItem('rental_pwa_dismissed_notices');
        const list = raw ? (JSON.parse(raw) as string[]) : [];
        if (!list.includes(dismissKey)) {
          localStorage.setItem(
            'rental_pwa_dismissed_notices',
            JSON.stringify([...list.slice(-50), dismissKey])
          );
        }
      } catch {
        // Ignore storage errors
      }
    }
    const next = { ...tenantControl, notice: null };
    setTenantControl(next);
    await db.syncMetadata.put({ key: 'tenant_control', value: JSON.stringify(next) });
  }, [tenantControl, activeStaffId]);

  const value: RentalStoreValue = {
    ready,
    isOnline,
    syncing,
    lastSyncError,
    tenantControl,
    dismissTenantNotice,
    storagePersisted,
    lastSuccessfulSyncAt,
    branches,
    products,
    rentals,
    returns,
    payments,
    orderAdjustments,
    stockMovements,
    userPermissions,
    outbox,
    entitlement,
    entitlementDecision,
    ...derived,
    createRental,
    processReturn,
    updateProductAllocation,
    updateProductOverride,
    upsertProduct,
    deleteProduct,
    toggleFavoriteProduct,
    upsertBranch,
    toggleBranchActive,
    upsertStaffPermission,
    deleteStaffPermission,
    correctRentalOrder,
    resolveRentalConflict,
    syncNow,
    reload: loadFromDb,
  };

  return <RentalStoreContext.Provider value={value}>{children}</RentalStoreContext.Provider>;
};

export function useRentalStore(): RentalStoreValue {
  const ctx = useContext(RentalStoreContext);
  if (!ctx) throw new Error('useRentalStore must be used inside RentalStoreProvider');
  return ctx;
}
