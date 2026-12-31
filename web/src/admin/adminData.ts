import type { OfflineAllowanceAction, SubscriptionState } from '../core/types';

export interface AdminPlan {
  id: string;
  name: string;
  billingCycle: 'monthly' | 'yearly' | 'free' | 'trial' | 'custom';
  customDurationDays?: number;
  price: number;
  currency: string;
  taxTreatment: 'exclusive' | 'inclusive' | 'exempt';
  defaultTrialDays: number;
  defaultGracePeriodDays: number;
  defaultOfflineAllowanceHours: number;
  offlineAllowanceExceededAction: OfflineAllowanceAction;
  maxBranches: number;
  maxStaff: number;
  maxDevices: number;
  maxProducts: number;
  isArchived: boolean;
}

export interface AdminBusiness {
  id: string;
  name: string;
  branchCount: number;
  deviceCount: number;
  activeUsers: number;
  ownerPhone?: string;
  planId: string;
  subscriptionStatus: SubscriptionState;
  validUntil: string;
  trialDaysOverride?: number;
  gracePeriodDaysOverride?: number;
  priceOverride?: number;
  isComplimentary: boolean;
  isLifetime: boolean;
  lastSyncAt: string;
  syncFailures: number;
  appVersion: string;
  createdAt?: string;
  billingCycle?: string;
  notice?: { message: string; sentAt: string } | null;
  paymentQr?: {
    active: boolean;
    amount: number;
    upiId?: string;
    qrImageUrl?: string;
    message?: string;
    sentAt: string;
  } | null;
}

export interface AdminPromotion {
  id: string;
  code: string;
  name: string;
  discountType: 'percent' | 'fixed' | 'trial_days';
  discountValue: number;
  firstPeriodOnly: boolean;
  validFrom: string;
  validTo: string;
  isActive: boolean;
}

export interface AdminInvoicePayment {
  id: string;
  invoiceNumber: string;
  businessId: string;
  businessName: string;
  amountBilled: number;
  taxAmount: number;
  amountPaid: number;
  amountRefunded: number;
  status: 'unpaid' | 'partial' | 'paid' | 'refunded';
  dueAt: string;
  receiptId?: string;
}

export interface AdminAuditEntry {
  id: string;
  actor: string;
  role: string;
  entityType: string;
  entityId: string;
  action: string;
  oldValue: string;
  newValue: string;
  reason: string;
  createdAt: string;
}

export const INITIAL_PLANS: AdminPlan[] = [
  {
    id: 'plan_trial',
    name: '30-Day Free Trial',
    billingCycle: 'trial',
    customDurationDays: 30,
    price: 0,
    currency: 'INR',
    taxTreatment: 'exempt',
    defaultTrialDays: 30,
    defaultGracePeriodDays: 7,
    defaultOfflineAllowanceHours: 72,
    offlineAllowanceExceededAction: 'warn_only',
    maxBranches: 1,
    maxStaff: 3,
    maxDevices: 2,
    maxProducts: 50,
    isArchived: false,
  },
  {
    id: 'plan_std_m',
    name: 'Standard Monthly',
    billingCycle: 'monthly',
    price: 999,
    currency: 'INR',
    taxTreatment: 'exclusive',
    defaultTrialDays: 30,
    defaultGracePeriodDays: 7,
    defaultOfflineAllowanceHours: 72,
    offlineAllowanceExceededAction: 'warn_only',
    maxBranches: 3,
    maxStaff: 10,
    maxDevices: 6,
    maxProducts: 500,
    isArchived: false,
  },
  {
    id: 'plan_pro_y',
    name: 'Pro Yearly',
    billingCycle: 'yearly',
    price: 9999,
    currency: 'INR',
    taxTreatment: 'exclusive',
    defaultTrialDays: 30,
    defaultGracePeriodDays: 14,
    defaultOfflineAllowanceHours: 120,
    offlineAllowanceExceededAction: 'warn_only',
    maxBranches: 15,
    maxStaff: 50,
    maxDevices: 30,
    maxProducts: 5000,
    isArchived: false,
  },
];

export const INITIAL_BUSINESSES: AdminBusiness[] = [
  {
    id: 'biz_demo_001',
    name: 'Sri Murugan Rentals',
    branchCount: 2,
    deviceCount: 3,
    activeUsers: 5,
    planId: 'plan_std_m',
    subscriptionStatus: 'active',
    validUntil: new Date(Date.now() + 20 * 86400_000).toISOString(),
    isComplimentary: false,
    isLifetime: false,
    lastSyncAt: new Date(Date.now() - 2 * 3600_000).toISOString(),
    syncFailures: 0,
    appVersion: '0.1.0-pwa',
  },
  {
    id: 'biz_demo_002',
    name: 'Kaveri Event Needs',
    branchCount: 1,
    deviceCount: 2,
    activeUsers: 3,
    planId: 'plan_trial',
    subscriptionStatus: 'trial',
    validUntil: new Date(Date.now() + 9 * 86400_000).toISOString(),
    isComplimentary: false,
    isLifetime: false,
    lastSyncAt: new Date(Date.now() - 26 * 3600_000).toISOString(),
    syncFailures: 1,
    appVersion: '0.1.0-pwa',
  },
];

export const INITIAL_PROMOTIONS: AdminPromotion[] = [
  {
    id: 'promo_launch',
    code: 'PONGAL20',
    name: 'Festival 20% First-Period Offer',
    discountType: 'percent',
    discountValue: 20,
    firstPeriodOnly: true,
    validFrom: '2026-01-01',
    validTo: '2027-01-31',
    isActive: true,
  },
];

export const INITIAL_PAYMENTS: AdminInvoicePayment[] = [
  {
    id: 'inv_1',
    invoiceNumber: 'INV-2026-0001',
    businessId: 'biz_demo_001',
    businessName: 'Sri Murugan Rentals',
    amountBilled: 999,
    taxAmount: 180,
    amountPaid: 1179,
    amountRefunded: 0,
    status: 'paid',
    dueAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
    receiptId: 'RCPT-88412',
  },
  {
    id: 'inv_2',
    invoiceNumber: 'INV-2026-0002',
    businessId: 'biz_demo_002',
    businessName: 'Kaveri Event Needs',
    amountBilled: 999,
    taxAmount: 180,
    amountPaid: 0,
    amountRefunded: 0,
    status: 'unpaid',
    dueAt: new Date(Date.now() + 9 * 86400_000).toISOString(),
  },
];

export const INITIAL_AUDIT: AdminAuditEntry[] = [
  {
    id: 'aud_1',
    actor: 'platform_admin',
    role: 'platform_admin',
    entityType: 'business_subscription',
    entityId: 'biz_demo_001',
    action: 'assign_plan',
    oldValue: 'trial',
    newValue: 'Standard Monthly (grace: 7d)',
    reason: 'Initial paid onboarding',
    createdAt: new Date(Date.now() - 10 * 86400_000).toISOString(),
  },
];
