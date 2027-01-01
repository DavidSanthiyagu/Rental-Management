import type { CachedEntitlement, RentalProduct, SyncOutboxEntry } from './types';

const TOKEN_STORAGE_KEY = 'rental_pwa_api_token';

export function getApiBaseUrl(): string {
  return (import.meta.env.VITE_API_BASE_URL as string | undefined)?.trim().replace(/\/+$/, '') ?? '';
}

export function getApiToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function setApiToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else localStorage.removeItem(TOKEN_STORAGE_KEY);
  } catch {
    // Ignore storage errors in restricted browsing contexts
  }
}

export interface SyncPushResultItem {
  operationId: string;
  status: 'applied' | 'duplicate' | 'conflict';
  conflictId?: string;
}

export interface SyncPushResponse {
  syncedAt: string;
  results: SyncPushResultItem[];
}

export interface TenantNotice {
  message: string;
  sentAt: string;
}

export interface TenantPaymentQr {
  active: boolean;
  amount: number;
  upiId?: string;
  qrImageUrl?: string;
  message?: string;
  sentAt: string;
}

export interface TenantControlState {
  status: string;
  notice: TenantNotice | null;
  paymentQr: TenantPaymentQr | null;
}

export interface SyncPullResponse {
  serverTime: string;
  serverSeq: number;
  rentals: Array<Record<string, unknown>>;
  rentalItems?: Array<Record<string, unknown>>;
  rentalReturns?: Array<Record<string, unknown>>;
  payments?: Array<Record<string, unknown>>;
  products: Array<Record<string, unknown>>;
  openConflicts: Array<Record<string, unknown>>;
  tenantControl?: TenantControlState;
}

export interface EntitlementApiResponse {
  signedToken: string;
  entitlement: {
    planName: string;
    planVersion: number;
    serverSeq: number;
    status: CachedEntitlement['serverStatus'];
    validUntil: string;
    gracePeriodDays: number;
    offlineAllowanceHours: number;
    offlineAllowanceExceededAction: CachedEntitlement['offlineAllowanceExceededAction'];
    issuedAt: string;
  };
  serverTime: string;
}

async function fetchJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, init);
  if (!res.ok) {
    throw new Error(`API_ERROR_${res.status}`);
  }
  return (await res.json()) as T;
}

export interface UserPermissionsSummary {
  canGiveRent: boolean;
  canReturn: boolean;
  canCorrectOrder: boolean;
  maxCorrectionAmount: number;
}

export interface LoginApiResponse {
  token: string;
  user: {
    id: string;
    businessId: string | null;
    businessName?: string;
    branchId?: string;
    role: 'platform_admin' | 'owner' | 'staff';
    name: string;
    preferredLang: 'ta' | 'en';
    permissions?: UserPermissionsSummary;
  };
}

export interface StaffAccountPayload {
  userId?: string;
  name: string;
  phone: string;
  pin?: string;
  role: 'owner' | 'staff';
  branchId: string;
  branchName?: string;
  preferredLang?: 'ta' | 'en';
  canGiveRent: boolean;
  canReturn: boolean;
  canCorrectOrder: boolean;
  maxCorrectionAmount: number;
}

export interface StaffAccountResponse {
  userId: string;
  name: string;
  phone: string;
  role: 'owner' | 'staff';
  branchId: string;
  preferredLang?: 'ta' | 'en';
  status?: string;
  canGiveRent: boolean;
  canReturn: boolean;
  canCorrectOrder: boolean;
  maxCorrectionAmount: number;
}

export async function loginWithPin(
  baseUrl: string,
  phone: string,
  pin: string
): Promise<LoginApiResponse> {
  return fetchJson<LoginApiResponse>(`${baseUrl}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phone.trim(), pin: pin.trim() }),
  });
}

export async function resetOwnerPin(
  baseUrl: string,
  phone: string,
  newPin: string
): Promise<{ ok: true }> {
  const res = await fetch(`${baseUrl}/auth/reset-owner-pin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: phone.trim(), newPin: newPin.trim() }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (body?.error) {
      throw new Error(body.error);
    }
    throw new Error(`API_ERROR_${res.status}`);
  }
  return (await res.json()) as { ok: true };
}

export async function checkUsernameAvailability(
  baseUrl: string,
  phone: string,
  excludeUserId?: string
): Promise<boolean> {
  const params = new URLSearchParams({ phone: phone.trim() });
  if (excludeUserId) params.set('excludeUserId', excludeUserId);
  const data = await fetchJson<{ available: boolean }>(
    `${baseUrl}/auth/check-username?${params.toString()}`
  );
  return data.available;
}

export async function fetchPublicKeyJwk(baseUrl: string): Promise<JsonWebKey> {
  const data = await fetchJson<{ jwk: JsonWebKey }>(`${baseUrl}/entitlements/public-key`);
  return data.jwk;
}

export async function pushSyncBatch(
  baseUrl: string,
  token: string,
  deviceId: string,
  outboxEntries: SyncOutboxEntry[]
): Promise<SyncPushResponse> {
  return fetchJson<SyncPushResponse>(`${baseUrl}/sync/push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      deviceId,
      appVersion: '0.1.0-pwa',
      operations: outboxEntries.map((entry) => ({
        operationId: entry.operationId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        action: entry.action,
        payload: JSON.parse(entry.payloadJson) as Record<string, unknown>,
      })),
    }),
  });
}

export async function pullSyncChanges(
  baseUrl: string,
  token: string,
  sinceSeq = 0
): Promise<SyncPullResponse> {
  return fetchJson<SyncPullResponse>(`${baseUrl}/sync/pull?sinceSeq=${sinceSeq}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function fetchServerEntitlement(
  baseUrl: string,
  token: string
): Promise<EntitlementApiResponse> {
  return fetchJson<EntitlementApiResponse>(`${baseUrl}/entitlements/current`, {
    headers: { Authorization: `Bearer ${token}` },
  });
}

export async function listStaffAccounts(
  baseUrl: string,
  token: string
): Promise<StaffAccountResponse[]> {
  const data = await fetchJson<{ staff: StaffAccountResponse[] }>(`${baseUrl}/owner/staff`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.staff;
}

export async function upsertStaffAccount(
  baseUrl: string,
  token: string,
  payload: StaffAccountPayload
): Promise<StaffAccountResponse> {
  const res = await fetch(`${baseUrl}/owner/staff`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (body?.error) throw new Error(body.error);
    throw new Error(`API_ERROR_${res.status}`);
  }
  const data = (await res.json()) as { staff: StaffAccountResponse };
  return data.staff;
}

export async function deactivateStaffAccount(
  baseUrl: string,
  token: string,
  userId: string
): Promise<void> {
  await fetchJson<{ ok: boolean }>(`${baseUrl}/owner/staff/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
}

export interface AdminBusinessApiItem {
  id: string;
  name: string;
  status: string;
  created_at?: string;
  branch_count: number;
  device_count: number;
  active_users?: number;
  owner_phone?: string | null;
  last_sync_at: string | null;
  plan_id?: string | null;
  plan_name?: string | null;
  billing_cycle?: string | null;
  subscription_status?: string | null;
  is_complimentary?: boolean | null;
  is_lifetime?: boolean | null;
  valid_until?: string | null;
  entitlements_override_json?: {
    __notice?: TenantNotice;
    __paymentQr?: TenantPaymentQr;
  } | null;
}

export type AdminBusinessControlPayload =
  | { kind: 'renewal_notice'; message: string }
  | { kind: 'clear_notice' }
  | {
      kind: 'payment_qr';
      amount: number;
      upiId?: string;
      qrImageUrl?: string;
      message?: string;
    }
  | { kind: 'clear_payment_qr' };

export async function sendAdminBusinessControl(
  baseUrl: string,
  token: string,
  businessId: string,
  payload: AdminBusinessControlPayload
): Promise<{ notice: TenantNotice | null; paymentQr: TenantPaymentQr | null }> {
  return fetchJson<{ ok: boolean; notice: TenantNotice | null; paymentQr: TenantPaymentQr | null }>(
    `${baseUrl}/admin/businesses/${encodeURIComponent(businessId)}/control`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );
}

export interface AdminBusinessOverviewResponse {
  readOnly: true;
  businessId: string;
  branches: Array<{ id: string; name: string; address: string; status: string }>;
  staff: Array<{ id: string; name: string; phone: string; role: string; status: string; branchId: string }>;
  products: Array<{
    id: string;
    nameTa: string;
    nameEn: string;
    isActive: boolean;
    preallocatedQty: number;
    usedQty: number;
  }>;
  rentals: Array<{
    id: string;
    branchId: string;
    staffId: string;
    customerName: string;
    status: string;
    startAt: string;
    expectedReturnAt: string;
    totalExpectedAmount: number;
    totalPaid: number;
    totalRefunded: number;
    totalOverdueFee: number;
    totalDamageFee: number;
  }>;
  payments: Array<{ direction: string; method: string; amount: number }>;
  returnsCount: number;
}

export async function resetAdminOwnerCredentials(
  baseUrl: string,
  token: string,
  businessId: string,
  payload: { ownerPhone?: string; ownerPin?: string }
): Promise<{ ok: true; businessId: string; ownerId: string; ownerPhone: string }> {
  const res = await fetch(
    `${baseUrl}/admin/businesses/${encodeURIComponent(businessId)}/owner-credentials`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: string } | null;
    if (body?.error) throw new Error(body.error);
    throw new Error(`API_ERROR_${res.status}`);
  }
  return (await res.json()) as { ok: true; businessId: string; ownerId: string; ownerPhone: string };
}

export async function fetchAdminBusinessOverview(
  baseUrl: string,
  token: string,
  businessId: string
): Promise<AdminBusinessOverviewResponse> {
  return fetchJson<AdminBusinessOverviewResponse>(
    `${baseUrl}/admin/businesses/${encodeURIComponent(businessId)}/overview`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
}

export interface CreateAdminBusinessPayload {
  name: string;
  ownerName: string;
  ownerPhone: string;
  ownerPin: string;
  planId: string;
  planName?: string;
  trialDays: number;
  branchName?: string;
  preferredLang?: 'ta' | 'en';
}

export async function listAdminBusinesses(
  baseUrl: string,
  token: string
): Promise<AdminBusinessApiItem[]> {
  const data = await fetchJson<{ businesses: AdminBusinessApiItem[] }>(
    `${baseUrl}/admin/businesses`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return data.businesses;
}

export async function createAdminBusiness(
  baseUrl: string,
  token: string,
  payload: CreateAdminBusinessPayload
): Promise<{ business: AdminBusinessApiItem; owner: { id: string; name: string; phone: string; branchId: string } }> {
  return fetchJson<{
    business: AdminBusinessApiItem;
    owner: { id: string; name: string; phone: string; branchId: string };
  }>(`${baseUrl}/admin/businesses`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
}

export interface UpdateAdminBusinessPayload {
  name?: string;
  status?: 'active' | 'paused' | 'suspended';
  planId?: string;
  planName?: string;
  subscriptionStatus?: 'trial' | 'active' | 'grace' | 'expired' | 'paused' | 'suspended';
  validUntil?: string;
  isComplimentary?: boolean;
  isLifetime?: boolean;
  reason?: string;
}

export async function updateAdminBusiness(
  baseUrl: string,
  token: string,
  businessId: string,
  payload: UpdateAdminBusinessPayload
): Promise<AdminBusinessApiItem> {
  const data = await fetchJson<{ business: AdminBusinessApiItem }>(
    `${baseUrl}/admin/businesses/${encodeURIComponent(businessId)}`,
    {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
    }
  );
  return data.business;
}

export async function resetAdminBusiness(
  baseUrl: string,
  token: string,
  businessId: string,
  scope: 'transactions' | 'all',
  reason: string
): Promise<void> {
  await fetchJson<{ ok: boolean }>(
    `${baseUrl}/admin/businesses/${encodeURIComponent(businessId)}/reset`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ scope, reason }),
    }
  );
}

export interface BranchApiItem {
  id: string;
  businessId: string;
  name: string;
  address?: string;
  defaultHourlyRate: number;
  defaultDailyRate: number;
  isActive: boolean;
}

export async function listOwnerBranches(
  baseUrl: string,
  token: string
): Promise<BranchApiItem[]> {
  const data = await fetchJson<{ branches: BranchApiItem[] }>(`${baseUrl}/owner/branches`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.branches;
}

export async function upsertOwnerBranch(
  baseUrl: string,
  token: string,
  payload: Omit<BranchApiItem, 'businessId'>
): Promise<BranchApiItem> {
  const data = await fetchJson<{ branch: BranchApiItem }>(`${baseUrl}/owner/branches`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });
  return data.branch;
}

export async function toggleOwnerBranchActive(
  baseUrl: string,
  token: string,
  branchId: string
): Promise<{ isActive: boolean }> {
  return fetchJson<{ ok: boolean; isActive: boolean }>(
    `${baseUrl}/owner/branches/${encodeURIComponent(branchId)}/toggle`,
    {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
}

export async function listOwnerProducts(
  baseUrl: string,
  token: string
): Promise<RentalProduct[]> {
  const data = await fetchJson<{ products: RentalProduct[] }>(`${baseUrl}/owner/products`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data.products;
}

export async function upsertOwnerProduct(
  baseUrl: string,
  token: string,
  product: RentalProduct
): Promise<void> {
  await fetchJson<{ ok: boolean }>(`${baseUrl}/owner/products`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(product),
  });
}

export async function deleteOwnerProduct(
  baseUrl: string,
  token: string,
  productId: string
): Promise<'deleted' | 'archived'> {
  const data = await fetchJson<{ ok: boolean; status: 'deleted' | 'archived' }>(
    `${baseUrl}/owner/products/${encodeURIComponent(productId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  return data.status;
}
