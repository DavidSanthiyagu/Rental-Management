import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  CreditCard,
  Eye,
  History,
  KeyRound,
  Layers,
  OctagonX,
  Pencil,
  Percent,
  Plus,
  QrCode,
  RotateCcw,
} from 'lucide-react';
import {
  checkUsernameAvailability,
  createAdminBusiness,
  fetchAdminBusinessOverview,
  getApiBaseUrl,
  getApiToken,
  listAdminBusinesses,
  resetAdminBusiness,
  resetAdminOwnerCredentials,
  sendAdminBusinessControl,
  updateAdminBusiness,
  type AdminBusinessApiItem,
  type AdminBusinessOverviewResponse,
} from '../core/apiClient';
import type { SubscriptionState } from '../core/types';
import {
  INITIAL_AUDIT,
  INITIAL_BUSINESSES,
  INITIAL_PAYMENTS,
  INITIAL_PLANS,
  INITIAL_PROMOTIONS,
  type AdminAuditEntry,
  type AdminBusiness,
  type AdminInvoicePayment,
  type AdminPlan,
  type AdminPromotion,
} from './adminData';

export type AdminTab = 'home' | 'plans' | 'businesses' | 'promotions' | 'payments' | 'reports' | 'audit';

interface AdminPortalProps {
  activeTab: AdminTab;
  onChangeTab: (tab: AdminTab) => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({ activeTab, onChangeTab }) => {
  const [plans, setPlans] = useState<AdminPlan[]>(INITIAL_PLANS);
  const [businesses, setBusinesses] = useState<AdminBusiness[]>(INITIAL_BUSINESSES);
  const [promotions, setPromotions] = useState<AdminPromotion[]>(INITIAL_PROMOTIONS);
  const [payments, setPayments] = useState<AdminInvoicePayment[]>(INITIAL_PAYMENTS);
  const [auditLogs, setAuditLogs] = useState<AdminAuditEntry[]>(INITIAL_AUDIT);

  // Plans form
  const [planName, setPlanName] = useState('');
  const [planCycle, setPlanCycle] = useState<AdminPlan['billingCycle']>('monthly');
  const [planPrice, setPlanPrice] = useState('499');
  const [planGraceDays, setPlanGraceDays] = useState('7');
  const [planTrialDays, setPlanTrialDays] = useState('30');
  const [planOfflineHours, setPlanOfflineHours] = useState('72');
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [showPlanForm, setShowPlanForm] = useState(false);
  const [planMaxBranches, setPlanMaxBranches] = useState('5');
  const [planMaxStaff, setPlanMaxStaff] = useState('15');
  const [planMaxDevices, setPlanMaxDevices] = useState('10');
  const [planMaxProducts, setPlanMaxProducts] = useState('1000');

  // Business search / extend trial / onboard / edit / reset
  const [bizSearch, setBizSearch] = useState('');
  const [overrideReason, setOverrideReason] = useState('');
  const [editingBizId, setEditingBizId] = useState<string | null>(null);
  const [editBizName, setEditBizName] = useState('');
  const [editBizPlanId, setEditBizPlanId] = useState('');
  const [editBizStatus, setEditBizStatus] = useState<SubscriptionState>('active');
  const [editBizValidUntil, setEditBizValidUntil] = useState('');
  const [editBizComp, setEditBizComp] = useState(false);
  const [editBizLifetime, setEditBizLifetime] = useState(false);
  const [resettingBizId, setResettingBizId] = useState<string | null>(null);
  const [resetScope, setResetScope] = useState<'transactions' | 'all'>('transactions');
  const [resetReason, setResetReason] = useState('');
  const [newBizName, setNewBizName] = useState('');
  const [newOwnerName, setNewOwnerName] = useState('');
  const [newOwnerPhone, setNewOwnerPhone] = useState('');
  const [ownerPhoneStatus, setOwnerPhoneStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [newOwnerPin, setNewOwnerPin] = useState('');
  const [newBizPlanId, setNewBizPlanId] = useState(INITIAL_PLANS[0].id);
  const [newBizTrialDays, setNewBizTrialDays] = useState('30');
  const [bizSaving, setBizSaving] = useState(false);
  const [bizNotice, setBizNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const [selectedBizId, setSelectedBizId] = useState<string | null>(null);
  const [notifyMsg, setNotifyMsg] = useState('');
  const [qrAmount, setQrAmount] = useState('999');
  const [qrUpiId, setQrUpiId] = useState('');
  const [qrMessage, setQrMessage] = useState('Renewal payment due. Please scan QR and pay to continue.');
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [stopReason, setStopReason] = useState('');
  const [resetOwnerPhone, setResetOwnerPhone] = useState('');
  const [resetOwnerPin, setResetOwnerPin] = useState('');
  const [ownerPreview, setOwnerPreview] = useState<AdminBusinessOverviewResponse | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);

  const apiBaseUrl = getApiBaseUrl();
  const apiToken = getApiToken();
  const canSyncCloud = Boolean(apiBaseUrl && apiToken);

  const mapApiBiz = (b: AdminBusinessApiItem): AdminBusiness => ({
    id: b.id,
    name: b.name,
    branchCount: Number(b.branch_count) || 0,
    deviceCount: Number(b.device_count) || 0,
    activeUsers: Number(b.active_users) || 1,
    ownerPhone: b.owner_phone ?? undefined,
    planId: b.plan_id ?? 'plan_trial',
    subscriptionStatus: (b.subscription_status as SubscriptionState | null) ?? 'trial',
    validUntil: b.valid_until ?? new Date(Date.now() + 30 * 86400_000).toISOString(),
    isComplimentary: Boolean(b.is_complimentary),
    isLifetime: Boolean(b.is_lifetime),
    lastSyncAt: b.last_sync_at ?? new Date().toISOString(),
    syncFailures: 0,
    appVersion: '0.1.0-pwa',
    createdAt: b.created_at,
    billingCycle: b.billing_cycle ?? 'monthly',
    notice: b.entitlements_override_json?.__notice ?? null,
    paymentQr: b.entitlements_override_json?.__paymentQr ?? null,
  });

  const loadBusinesses = async () => {
    if (!canSyncCloud || !apiBaseUrl || !apiToken) {
      setBizNotice({
        kind: 'warn',
        text: 'Showing sample data. Sign in as Platform Admin to manage live businesses.',
      });
      return;
    }
    try {
      const remote = await listAdminBusinesses(apiBaseUrl, apiToken);
      if (remote.length > 0) {
        setBusinesses(remote.map(mapApiBiz));
        setBizNotice(null);
      } else {
        setBusinesses([]);
        setBizNotice({ kind: 'warn', text: 'No businesses added yet.' });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
      setBizNotice({
        kind: 'err',
        text:
          msg === 'API_ERROR_401'
            ? 'Session expired (401). Please sign out and sign in again as Platform Admin.'
            : 'Could not load businesses right now. Showing saved list.',
      });
    }
  };

  useEffect(() => {
    void loadBusinesses();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSyncCloud, apiBaseUrl, apiToken]);

  // Live debounced owner username/phone availability check during onboarding
  useEffect(() => {
    const val = newOwnerPhone.trim();
    if (val.length < 2 || !canSyncCloud || !apiBaseUrl) {
      setOwnerPhoneStatus('idle');
      return;
    }
    let cancelled = false;
    setOwnerPhoneStatus('checking');
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(apiBaseUrl, val)
        .then((available) => {
          if (!cancelled) setOwnerPhoneStatus(available ? 'available' : 'taken');
        })
        .catch(() => {
          if (!cancelled) setOwnerPhoneStatus('idle');
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [newOwnerPhone, canSyncCloud, apiBaseUrl]);

  const handleOnboardBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setBizNotice(null);
    if (!newBizName.trim() || !newOwnerName.trim() || !newOwnerPhone.trim() || newOwnerPin.trim().length < 4) {
      setBizNotice({
        kind: 'err',
        text: 'Enter shop name, owner name, phone, and at least a 4-digit owner PIN.',
      });
      return;
    }

    const chosenPlan = plans.find((p) => p.id === newBizPlanId);
    const trialDays = Math.max(1, Number(newBizTrialDays) || 30);

    setBizSaving(true);
    try {
      if (canSyncCloud && apiBaseUrl && apiToken) {
        const res = await createAdminBusiness(apiBaseUrl, apiToken, {
          name: newBizName.trim(),
          ownerName: newOwnerName.trim(),
          ownerPhone: newOwnerPhone.trim(),
          ownerPin: newOwnerPin.trim(),
          planId: newBizPlanId,
          planName: chosenPlan?.name,
          trialDays,
        });
        const mapped = mapApiBiz(res.business);
        setBusinesses((prev) => [mapped, ...prev.filter((b) => b.id !== mapped.id)]);
        logAudit({
          entityType: 'business',
          entityId: mapped.id,
          action: 'create_business',
          oldValue: '—',
          newValue: `${mapped.name} (owner: ${res.owner.phone})`,
          reason: 'Onboarded live business in cloud DB',
        });
        setBizNotice({
          kind: 'ok',
          text: `Saved to cloud DB. Owner "${res.owner.name}" can now log in with ${res.owner.phone}.`,
        });
      } else {
        const localBiz: AdminBusiness = {
          id: `biz_${Date.now().toString().slice(-6)}`,
          name: newBizName.trim(),
          branchCount: 1,
          deviceCount: 0,
          activeUsers: 1,
          planId: newBizPlanId,
          subscriptionStatus: 'trial',
          validUntil: new Date(Date.now() + trialDays * 86400_000).toISOString(),
          isComplimentary: false,
          isLifetime: false,
          lastSyncAt: new Date().toISOString(),
          syncFailures: 0,
          appVersion: '0.1.0-pwa',
        };
        setBusinesses((prev) => [localBiz, ...prev]);
        logAudit({
          entityType: 'business',
          entityId: localBiz.id,
          action: 'create_business',
          oldValue: '—',
          newValue: `${localBiz.name} (owner: ${newOwnerPhone.trim()})`,
          reason: 'Onboarded business locally (demo mode)',
        });
        setBizNotice({
          kind: 'warn',
          text: 'Saved locally only.',
        });
      }

      setNewBizName('');
      setNewOwnerName('');
      setNewOwnerPhone('');
      setNewOwnerPin('');
      setNewBizTrialDays('30');
    } catch {
      setBizNotice({
        kind: 'err',
        text: 'Could not create business. Please check your connection and try again.',
      });
    } finally {
      setBizSaving(false);
    }
  };

  // Promo form
  const [promoCode, setPromoCode] = useState('');
  const [promoName, setPromoName] = useState('');
  const [promoValue, setPromoValue] = useState('15');

  const logAudit = (entry: Omit<AdminAuditEntry, 'id' | 'createdAt' | 'actor' | 'role'>) => {
    setAuditLogs((prev) => [
      {
        id: `aud_${Date.now()}`,
        actor: 'platform_admin',
        role: 'platform_admin',
        createdAt: new Date().toISOString(),
        ...entry,
      },
      ...prev,
    ]);
  };

  const resetPlanForm = () => {
    setEditingPlanId(null);
    setShowPlanForm(false);
    setPlanName('');
    setPlanCycle('monthly');
    setPlanPrice('499');
    setPlanTrialDays('30');
    setPlanGraceDays('7');
    setPlanOfflineHours('72');
    setPlanMaxBranches('5');
    setPlanMaxStaff('15');
    setPlanMaxDevices('10');
    setPlanMaxProducts('1000');
  };

  const startEditPlan = (p: AdminPlan) => {
    setEditingPlanId(p.id);
    setShowPlanForm(true);
    setPlanName(p.name);
    setPlanCycle(p.billingCycle);
    setPlanPrice(String(p.price));
    setPlanTrialDays(String(p.defaultTrialDays));
    setPlanGraceDays(String(p.defaultGracePeriodDays));
    setPlanOfflineHours(String(p.defaultOfflineAllowanceHours));
    setPlanMaxBranches(String(p.maxBranches));
    setPlanMaxStaff(String(p.maxStaff));
    setPlanMaxDevices(String(p.maxDevices));
    setPlanMaxProducts(String(p.maxProducts));
  };

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;

    if (editingPlanId) {
      const existing = plans.find((p) => p.id === editingPlanId);
      const updated: AdminPlan = {
        ...(existing as AdminPlan),
        id: editingPlanId,
        name: planName.trim(),
        billingCycle: planCycle,
        price: Number(planPrice) || 0,
        currency: existing?.currency ?? 'INR',
        taxTreatment: existing?.taxTreatment ?? 'exclusive',
        defaultTrialDays: Number(planTrialDays) || 0,
        defaultGracePeriodDays: Number(planGraceDays) || 0,
        defaultOfflineAllowanceHours: Number(planOfflineHours) || 72,
        offlineAllowanceExceededAction: existing?.offlineAllowanceExceededAction ?? 'warn_only',
        maxBranches: Math.max(1, Number(planMaxBranches) || 1),
        maxStaff: Math.max(1, Number(planMaxStaff) || 1),
        maxDevices: Math.max(1, Number(planMaxDevices) || 1),
        maxProducts: Math.max(1, Number(planMaxProducts) || 1),
        isArchived: existing?.isArchived ?? false,
      };
      setPlans((prev) => prev.map((p) => (p.id === editingPlanId ? updated : p)));
      logAudit({
        entityType: 'subscription_plan',
        entityId: updated.id,
        action: 'update_plan',
        oldValue: existing ? `${existing.name} (₹${existing.price}/${existing.billingCycle})` : '—',
        newValue: `${updated.name} (₹${updated.price}/${updated.billingCycle}, grace ${updated.defaultGracePeriodDays}d)`,
        reason: 'Updated configurable plan',
      });
      resetPlanForm();
      return;
    }

    const newPlan: AdminPlan = {
      id: `plan_${Date.now()}`,
      name: planName.trim(),
      billingCycle: planCycle,
      price: Number(planPrice) || 0,
      currency: 'INR',
      taxTreatment: 'exclusive',
      defaultTrialDays: Number(planTrialDays) || 0,
      defaultGracePeriodDays: Number(planGraceDays) || 0,
      defaultOfflineAllowanceHours: Number(planOfflineHours) || 72,
      offlineAllowanceExceededAction: 'warn_only',
      maxBranches: Math.max(1, Number(planMaxBranches) || 5),
      maxStaff: Math.max(1, Number(planMaxStaff) || 15),
      maxDevices: Math.max(1, Number(planMaxDevices) || 10),
      maxProducts: Math.max(1, Number(planMaxProducts) || 1000),
      isArchived: false,
    };
    setPlans((prev) => [newPlan, ...prev]);
    logAudit({
      entityType: 'subscription_plan',
      entityId: newPlan.id,
      action: 'create_plan',
      oldValue: '—',
      newValue: `${newPlan.name} (₹${newPlan.price}/${newPlan.billingCycle}, grace ${newPlan.defaultGracePeriodDays}d)`,
      reason: 'Created configurable plan',
    });
    resetPlanForm();
  };

  const startEditBusiness = (biz: AdminBusiness) => {
    setResettingBizId(null);
    setEditingBizId(biz.id);
    setEditBizName(biz.name);
    setEditBizPlanId(biz.planId);
    setEditBizStatus(biz.subscriptionStatus);
    setEditBizValidUntil(biz.validUntil.slice(0, 10));
    setEditBizComp(biz.isComplimentary);
    setEditBizLifetime(biz.isLifetime);
    setBizNotice(null);
  };

  const handleSaveEditBusiness = async (biz: AdminBusiness) => {
    const reason = overrideReason.trim() || 'Modified business settings from Admin Portal';
    const chosenPlan = plans.find((p) => p.id === editBizPlanId);
    const isoValidUntil = editBizValidUntil
      ? new Date(`${editBizValidUntil}T23:59:59.000Z`).toISOString()
      : biz.validUntil;

    setBizSaving(true);
    setBizNotice(null);
    try {
      if (canSyncCloud && apiBaseUrl && apiToken) {
        const updated = await updateAdminBusiness(apiBaseUrl, apiToken, biz.id, {
          name: editBizName.trim() || biz.name,
          planId: editBizPlanId || biz.planId,
          planName: chosenPlan?.name,
          subscriptionStatus: editBizStatus,
          validUntil: isoValidUntil,
          isComplimentary: editBizComp,
          isLifetime: editBizLifetime,
          reason,
        });
        setBusinesses((prev) => prev.map((b) => (b.id === biz.id ? mapApiBiz(updated) : b)));
        setBizNotice({ kind: 'ok', text: `Updated "${updated.name}" in cloud DB.` });
      } else {
        setBusinesses((prev) =>
          prev.map((b) =>
            b.id === biz.id
              ? {
                  ...b,
                  name: editBizName.trim() || b.name,
                  planId: editBizPlanId || b.planId,
                  subscriptionStatus: editBizStatus,
                  validUntil: isoValidUntil,
                  isComplimentary: editBizComp,
                  isLifetime: editBizLifetime,
                }
              : b
          )
        );
        setBizNotice({ kind: 'warn', text: `Updated "${editBizName.trim() || biz.name}" locally.` });
      }

      logAudit({
        entityType: 'business',
        entityId: biz.id,
        action: 'update_business',
        oldValue: `${biz.name} (${biz.subscriptionStatus}, ${biz.validUntil.slice(0, 10)})`,
        newValue: `${editBizName.trim() || biz.name} (${editBizStatus}, ${isoValidUntil.slice(0, 10)})`,
        reason,
      });
      setEditingBizId(null);
      setOverrideReason('');
    } catch {
      setBizNotice({ kind: 'err', text: 'Failed to update business in cloud DB.' });
    } finally {
      setBizSaving(false);
    }
  };

  const handleConfirmResetBusiness = async (biz: AdminBusiness) => {
    const cleanReason = resetReason.trim();
    if (cleanReason.length < 5) {
      setBizNotice({ kind: 'err', text: 'Enter a reason (at least 5 characters) before resetting.' });
      return;
    }

    setBizSaving(true);
    setBizNotice(null);
    try {
      if (canSyncCloud && apiBaseUrl && apiToken) {
        await resetAdminBusiness(apiBaseUrl, apiToken, biz.id, resetScope, cleanReason);
        setBizNotice({
          kind: 'ok',
          text:
            resetScope === 'all'
              ? `Full reset completed for "${biz.name}". Owner login is preserved.`
              : `Transaction data cleared for "${biz.name}".`,
        });
      } else {
        setBizNotice({
          kind: 'warn',
          text: 'Reset saved locally only.',
        });
      }

      if (resetScope === 'all') {
        setBusinesses((prev) =>
          prev.map((b) => (b.id === biz.id ? { ...b, activeUsers: 1, syncFailures: 0 } : b))
        );
      } else {
        setBusinesses((prev) =>
          prev.map((b) => (b.id === biz.id ? { ...b, syncFailures: 0 } : b))
        );
      }

      logAudit({
        entityType: 'business',
        entityId: biz.id,
        action: 'reset_business',
        oldValue: `scope=${resetScope}`,
        newValue: 'cleared',
        reason: cleanReason,
      });
      setResettingBizId(null);
      setResetReason('');
    } catch {
      setBizNotice({ kind: 'err', text: 'Failed to reset business data in cloud DB.' });
    } finally {
      setBizSaving(false);
    }
  };

  const handleExtendTrial = (biz: AdminBusiness, days: number) => {
    const reason = overrideReason.trim() || `Extended trial by ${days} days`;
    const nextDate = new Date(Date.parse(biz.validUntil) + days * 86400_000).toISOString();
    setBusinesses((prev) =>
      prev.map((b) =>
        b.id === biz.id
          ? {
              ...b,
              validUntil: nextDate,
              trialDaysOverride: (b.trialDaysOverride ?? 0) + days,
            }
          : b
      )
    );
    logAudit({
      entityType: 'business_subscription',
      entityId: biz.id,
      action: 'extend_trial',
      oldValue: biz.validUntil.slice(0, 10),
      newValue: nextDate.slice(0, 10),
      reason,
    });
    setOverrideReason('');
  };

  const handleToggleComplimentary = (biz: AdminBusiness) => {
    const next = !biz.isComplimentary;
    setBusinesses((prev) =>
      prev.map((b) =>
        b.id === biz.id
          ? {
              ...b,
              isComplimentary: next,
              subscriptionStatus: next ? 'active' : b.subscriptionStatus,
            }
          : b
      )
    );
    logAudit({
      entityType: 'business_subscription',
      entityId: biz.id,
      action: 'complimentary_override',
      oldValue: String(biz.isComplimentary),
      newValue: String(next),
      reason: overrideReason.trim() || 'Platform owner special grant',
    });
    setOverrideReason('');
  };

  const handleMarkPaid = (inv: AdminInvoicePayment) => {
    const total = inv.amountBilled + inv.taxAmount;
    const receiptId = `RCPT-${Math.floor(10000 + Math.random() * 90000)}`;
    setPayments((prev) =>
      prev.map((p) =>
        p.id === inv.id
          ? { ...p, amountPaid: total, status: 'paid', receiptId }
          : p
      )
    );
    logAudit({
      entityType: 'subscription_invoice',
      entityId: inv.invoiceNumber,
      action: 'manual_payment_recorded',
      oldValue: `unpaid (₹${inv.amountPaid})`,
      newValue: `paid (₹${total}, ${receiptId})`,
      reason: 'Manual payment verified by platform admin',
    });
  };

  const handleCreatePromo = (e: React.FormEvent) => {
    e.preventDefault();
    if (!promoCode.trim()) return;
    const promo: AdminPromotion = {
      id: `promo_${Date.now()}`,
      code: promoCode.trim().toUpperCase(),
      name: promoName.trim() || promoCode.trim().toUpperCase(),
      discountType: 'percent',
      discountValue: Number(promoValue) || 10,
      firstPeriodOnly: true,
      validFrom: new Date().toISOString().slice(0, 10),
      validTo: '2027-12-31',
      isActive: true,
    };
    setPromotions((prev) => [promo, ...prev]);
    logAudit({
      entityType: 'promotion',
      entityId: promo.code,
      action: 'create_promo',
      oldValue: '—',
      newValue: `${promo.discountValue}% off`,
      reason: 'New promotional offer',
    });
    setPromoCode('');
    setPromoName('');
  };

  const filteredBusinesses = businesses.filter((b) =>
    b.name.toLowerCase().includes(bizSearch.trim().toLowerCase()) ||
    b.id.toLowerCase().includes(bizSearch.trim().toLowerCase())
  );

  const totalBilled = payments.reduce((s, p) => s + p.amountBilled + p.taxAmount, 0);
  const totalCollected = payments.reduce((s, p) => s + p.amountPaid - p.amountRefunded, 0);

  const homeTiles: Array<{
    tab: AdminTab;
    label: string;
    iconBg: string;
    badgeBg: string;
    icon: React.ReactNode;
    badge?: string;
  }> = [
    {
      tab: 'plans',
      label: 'Plans',
      iconBg: 'bg-indigo-600',
      badgeBg: 'bg-indigo-500',
      icon: <Layers className="w-7 h-7" />,
      badge: `${plans.length}`,
    },
    {
      tab: 'businesses',
      label: 'Businesses',
      iconBg: 'bg-emerald-700',
      badgeBg: 'bg-emerald-600',
      icon: <Building2 className="w-7 h-7" />,
      badge: `${businesses.length}`,
    },
    {
      tab: 'promotions',
      label: 'Promotions',
      iconBg: 'bg-amber-600',
      badgeBg: 'bg-amber-500',
      icon: <Percent className="w-7 h-7" />,
      badge: `${promotions.length}`,
    },
    {
      tab: 'payments',
      label: 'Payments',
      iconBg: 'bg-blue-600',
      badgeBg: 'bg-blue-500',
      icon: <CreditCard className="w-7 h-7" />,
      badge: `${payments.length}`,
    },
    {
      tab: 'reports',
      label: 'Reports',
      iconBg: 'bg-teal-700',
      badgeBg: 'bg-teal-600',
      icon: <BarChart3 className="w-7 h-7" />,
    },
    {
      tab: 'audit',
      label: 'Audit',
      iconBg: 'bg-slate-600',
      badgeBg: 'bg-slate-500',
      icon: <History className="w-7 h-7" />,
      badge: `${auditLogs.length}`,
    },
  ];

  return (
    <div className="space-y-3 p-3 pb-8">
      {/* Admin Home: Box Grid matching Staff & Owner modules */}
      {activeTab === 'home' && (
        <div className="grid grid-cols-2 gap-2.5 pt-1">
          {homeTiles.map((tile) => (
            <button
              key={tile.tab}
              type="button"
              onClick={() => onChangeTab(tile.tab)}
              className="relative flex flex-col items-center justify-center rounded-2xl bg-white border border-slate-100 p-3.5 min-h-[124px] text-slate-900 shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
            >
              {tile.badge && (
                <span
                  className={`${tile.badgeBg} absolute top-2.5 right-2.5 rounded-full px-2 py-0.5 text-[10px] font-bold text-white shadow-sm`}
                >
                  {tile.badge}
                </span>
              )}
              <div className={`${tile.iconBg} mb-2.5 rounded-xl p-2.5 text-white shadow-sm`}>
                {tile.icon}
              </div>
              <span className="text-center text-sm font-extrabold leading-snug text-slate-900">
                {tile.label}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* 1. PLANS */}
      {activeTab === 'plans' && (
        <div className="space-y-4">
          {!showPlanForm && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => {
                  resetPlanForm();
                  setShowPlanForm(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 shadow-sm"
              >
                <Plus className="w-4 h-4" />
                <span>New Plan</span>
              </button>
            </div>
          )}

          {showPlanForm && (
          <form
            onSubmit={handleCreatePlan}
            className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              {editingPlanId ? (
                <Pencil className="w-4 h-4 text-indigo-700" />
              ) : (
                <Plus className="w-4 h-4 text-indigo-700" />
              )}
              {editingPlanId
                ? 'Edit Configurable Plan'
                : 'Create Plan'}
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Plan Name *</span>
                <input
                  type="text"
                  value={planName}
                  onChange={(e) => setPlanName(e.target.value)}
                  placeholder="Plan name"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Billing Cycle</span>
                <select
                  value={planCycle}
                  onChange={(e) => setPlanCycle(e.target.value as AdminPlan['billingCycle'])}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                >
                  <option value="monthly">monthly</option>
                  <option value="yearly">yearly</option>
                  <option value="trial">trial</option>
                  <option value="free">free</option>
                  <option value="custom">custom</option>
                </select>
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Price (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={planPrice}
                  onChange={(e) => setPlanPrice(e.target.value)}
                  placeholder="Price (₹)"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Trial Days</span>
                <input
                  type="number"
                  min="0"
                  value={planTrialDays}
                  onChange={(e) => setPlanTrialDays(e.target.value)}
                  placeholder="Trial days"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Grace Period (Days)</span>
                <input
                  type="number"
                  min="0"
                  value={planGraceDays}
                  onChange={(e) => setPlanGraceDays(e.target.value)}
                  placeholder="Grace days"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Offline Allowance (Hrs)</span>
                <input
                  type="number"
                  min="0"
                  value={planOfflineHours}
                  onChange={(e) => setPlanOfflineHours(e.target.value)}
                  placeholder="Offline hrs"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Max Branches</span>
                <input
                  type="number"
                  min="1"
                  value={planMaxBranches}
                  onChange={(e) => setPlanMaxBranches(e.target.value)}
                  placeholder="Max branches"
                  aria-label="Max branches"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Max Staff</span>
                <input
                  type="number"
                  min="1"
                  value={planMaxStaff}
                  onChange={(e) => setPlanMaxStaff(e.target.value)}
                  placeholder="Max staff"
                  aria-label="Max staff"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Max Devices</span>
                <input
                  type="number"
                  min="1"
                  value={planMaxDevices}
                  onChange={(e) => setPlanMaxDevices(e.target.value)}
                  placeholder="Max devices"
                  aria-label="Max devices"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
              <label className="text-xs text-slate-600 space-y-1">
                <span className="font-semibold">Max Products</span>
                <input
                  type="number"
                  min="1"
                  value={planMaxProducts}
                  onChange={(e) => setPlanMaxProducts(e.target.value)}
                  placeholder="Max products"
                  aria-label="Max products"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="submit"
                className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800"
              >
                {editingPlanId ? 'Save Plan Changes' : 'Create Plan'}
              </button>
              <button
                type="button"
                onClick={resetPlanForm}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
              >
                Cancel
              </button>
            </div>
          </form>
          )}

          <div className="grid grid-cols-1 gap-2.5">
            {plans.map((p) => (
              <div
                key={p.id}
                className={`rounded-2xl border p-4 bg-white shadow-sm space-y-2 ${
                  p.isArchived ? 'opacity-60 border-slate-200' : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{p.name}</div>
                    <div className="text-xs text-slate-500 capitalize">
                      {p.billingCycle} · ₹{p.price} {p.currency} ({p.taxTreatment})
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => startEditPlan(p)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Edit plan"
                      aria-label={`Edit ${p.name}`}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPlans((prev) =>
                          prev.map((x) =>
                            x.id === p.id ? { ...x, isArchived: !x.isArchived } : x
                          )
                        )
                      }
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100"
                      title="Archive / Restore plan"
                    >
                      <Archive className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="text-[11px] text-slate-600">
                  Trial: <strong>{p.defaultTrialDays}d</strong> · Grace:{' '}
                  <strong>{p.defaultGracePeriodDays}d</strong> · Offline allowance:{' '}
                  <strong>{p.defaultOfflineAllowanceHours}h</strong>
                </div>
                <div className="text-[11px] text-slate-500">
                  Limits: {p.maxBranches} branches · {p.maxStaff} staff · {p.maxDevices} devices ·{' '}
                  {p.maxProducts} products
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 2. BUSINESSES */}
      {activeTab === 'businesses' && selectedBizId && (() => {
        const biz = businesses.find((b) => b.id === selectedBizId);
        if (!biz) return null;
        const plan = plans.find((p) => p.id === biz.planId);
        const isStopped = biz.subscriptionStatus === 'suspended';

        const handlePushRenewalNotice = async () => {
          const msg =
            notifyMsg.trim() ||
            `Reminder: Your ${plan?.name ?? 'plan'} renewal is due on ${biz.validUntil.slice(0, 10)}. Please renew to avoid interruption.`;
          setBizSaving(true);
          setBizNotice(null);
          try {
            if (canSyncCloud && apiBaseUrl && apiToken) {
              const res = await sendAdminBusinessControl(apiBaseUrl, apiToken, biz.id, {
                kind: 'renewal_notice',
                message: msg,
              });
              setBusinesses((prev) =>
                prev.map((x) => (x.id === biz.id ? { ...x, notice: res.notice } : x))
              );
              setBizNotice({ kind: 'ok', text: 'Renewal notification pushed to customer app.' });
            } else {
              setBusinesses((prev) =>
                prev.map((x) =>
                  x.id === biz.id
                    ? { ...x, notice: { message: msg, sentAt: new Date().toISOString() } }
                    : x
                )
              );
              setBizNotice({ kind: 'warn', text: 'Notification saved locally.' });
            }
            logAudit({
              entityType: 'business_control',
              entityId: biz.id,
              action: 'renewal_notice',
              oldValue: '—',
              newValue: msg,
              reason: 'Pushed renewal reminder',
            });
            setNotifyMsg('');
          } catch {
            setBizNotice({ kind: 'err', text: 'Failed to push renewal notification.' });
          } finally {
            setBizSaving(false);
          }
        };

        const handlePushPaymentQr = async (clear = false) => {
          setBizSaving(true);
          setBizNotice(null);
          try {
            if (clear) {
              if (canSyncCloud && apiBaseUrl && apiToken) {
                await sendAdminBusinessControl(apiBaseUrl, apiToken, biz.id, {
                  kind: 'clear_payment_qr',
                });
              }
              setBusinesses((prev) =>
                prev.map((x) => (x.id === biz.id ? { ...x, paymentQr: null } : x))
              );
              logAudit({
                entityType: 'business_control',
                entityId: biz.id,
                action: 'clear_payment_qr',
                oldValue: 'locked',
                newValue: 'unlocked',
                reason: 'Admin cleared payment QR lock',
              });
              setBizNotice({ kind: 'ok', text: 'Payment QR lock cleared. Customer app unlocked.' });
              return;
            }

            const amt = Math.max(0, Number(qrAmount) || 0);
            const payload = {
              kind: 'payment_qr' as const,
              amount: amt,
              upiId: qrUpiId.trim(),
              qrImageUrl,
              message: qrMessage.trim(),
            };
            if (canSyncCloud && apiBaseUrl && apiToken) {
              const res = await sendAdminBusinessControl(apiBaseUrl, apiToken, biz.id, payload);
              setBusinesses((prev) =>
                prev.map((x) => (x.id === biz.id ? { ...x, paymentQr: res.paymentQr } : x))
              );
              setBizNotice({
                kind: 'ok',
                text: 'Payment QR pushed! Customer UI is locked until payment is cleared.',
              });
            } else {
              setBusinesses((prev) =>
                prev.map((x) =>
                  x.id === biz.id
                    ? {
                        ...x,
                        paymentQr: {
                          active: true,
                          amount: amt,
                          upiId: qrUpiId.trim(),
                          qrImageUrl,
                          message: qrMessage.trim(),
                          sentAt: new Date().toISOString(),
                        },
                      }
                    : x
                )
              );
              setBizNotice({ kind: 'warn', text: 'Payment QR lock saved locally.' });
            }
            logAudit({
              entityType: 'business_control',
              entityId: biz.id,
              action: 'payment_qr',
              oldValue: 'unlocked',
              newValue: `₹${amt} QR lock`,
              reason: qrMessage.trim() || 'Renewal payment due',
            });
          } catch {
            setBizNotice({ kind: 'err', text: 'Failed to push payment QR lock.' });
          } finally {
            setBizSaving(false);
          }
        };

        const handleToggleStopApp = async () => {
          const nextStatus = isStopped ? 'active' : 'suspended';
          const reason = stopReason.trim() || (isStopped ? 'Restored by admin' : 'Force stopped by admin');
          setBizSaving(true);
          setBizNotice(null);
          try {
            if (canSyncCloud && apiBaseUrl && apiToken) {
              const updated = await updateAdminBusiness(apiBaseUrl, apiToken, biz.id, {
                status: nextStatus,
                subscriptionStatus: nextStatus,
                reason,
              });
              setBusinesses((prev) => prev.map((x) => (x.id === biz.id ? mapApiBiz(updated) : x)));
            } else {
              setBusinesses((prev) =>
                prev.map((x) => (x.id === biz.id ? { ...x, subscriptionStatus: nextStatus } : x))
              );
            }
            logAudit({
              entityType: 'business',
              entityId: biz.id,
              action: isStopped ? 'restore_app' : 'force_stop_app',
              oldValue: biz.subscriptionStatus,
              newValue: nextStatus,
              reason,
            });
            setBizNotice({
              kind: isStopped ? 'ok' : 'err',
              text: isStopped
                ? 'App access restored for this business.'
                : 'App access STOPPED. Users will see: "Please connect with administrator".',
            });
            setStopReason('');
          } catch {
            setBizNotice({ kind: 'err', text: 'Failed to update app access status.' });
          } finally {
            setBizSaving(false);
          }
        };

        const handleResetOwnerCredentials = async (e: React.FormEvent) => {
          e.preventDefault();
          const nextPhone = resetOwnerPhone.trim();
          const nextPin = resetOwnerPin.trim();
          if (!nextPhone && !nextPin) {
            setBizNotice({
              kind: 'err',
              text: 'Enter a new owner username/phone, a new PIN, or both.',
            });
            return;
          }
          if (nextPin && (nextPin.length < 4 || nextPin.length > 12)) {
            setBizNotice({
              kind: 'err',
              text: 'New owner PIN must be 4 to 12 characters.',
            });
            return;
          }

          setBizSaving(true);
          setBizNotice(null);
          try {
            if (canSyncCloud && apiBaseUrl && apiToken) {
              const res = await resetAdminOwnerCredentials(apiBaseUrl, apiToken, biz.id, {
                ...(nextPhone ? { ownerPhone: nextPhone } : {}),
                ...(nextPin ? { ownerPin: nextPin } : {}),
              });
              setBusinesses((prev) =>
                prev.map((x) => (x.id === biz.id ? { ...x, ownerPhone: res.ownerPhone } : x))
              );
              setBizNotice({
                kind: 'ok',
                text: `Owner credentials updated in cloud DB. Username: "${res.ownerPhone}"${
                  nextPin ? ' (PIN reset).' : '.'
                }`,
              });
            } else {
              if (nextPhone) {
                setBusinesses((prev) =>
                  prev.map((x) => (x.id === biz.id ? { ...x, ownerPhone: nextPhone } : x))
                );
              }
              setBizNotice({
                kind: 'warn',
                text: 'Updated locally only.',
              });
            }

            logAudit({
              entityType: 'owner_credentials',
              entityId: biz.id,
              action: 'reset_owner_credentials',
              oldValue: biz.ownerPhone ?? '—',
              newValue: `${nextPhone || biz.ownerPhone || 'unchanged'}${nextPin ? ' + PIN reset' : ''}`,
              reason: 'Admin reset owner login credentials',
            });
            setResetOwnerPhone('');
            setResetOwnerPin('');
          } catch (err) {
            const msg = err instanceof Error ? err.message : '';
            setBizNotice({
              kind: 'err',
              text:
                msg === 'USERNAME_TAKEN'
                  ? 'That username/phone is already used by another account.'
                  : msg === 'OWNER_NOT_FOUND'
                  ? 'No owner account found for this business.'
                  : 'Failed to reset owner credentials in cloud DB.',
            });
          } finally {
            setBizSaving(false);
          }
        };

        return (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => {
                setSelectedBizId(null);
                setOwnerPreview(null);
                setBizNotice(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Businesses
            </button>

            <button
              type="button"
              disabled={loadingPreview}
              onClick={() => {
                if (ownerPreview) {
                  setOwnerPreview(null);
                  return;
                }
                if (!canSyncCloud || !apiBaseUrl || !apiToken) {
                  setBizNotice({
                    kind: 'warn',
                    text: 'Log in with real Platform Admin credentials to load live Owner Portal data.',
                  });
                  return;
                }
                setLoadingPreview(true);
                setBizNotice(null);
                void fetchAdminBusinessOverview(apiBaseUrl, apiToken, biz.id)
                  .then((data) => {
                    setOwnerPreview(data);
                    logAudit({
                      entityType: 'business_overview',
                      entityId: biz.id,
                      action: 'view_owner_overview',
                      oldValue: '—',
                      newValue: 'read_only',
                      reason: 'Inspected Owner Portal snapshot',
                    });
                  })
                  .catch(() => {
                    setBizNotice({ kind: 'err', text: 'Failed to load Owner Portal snapshot.' });
                  })
                  .finally(() => setLoadingPreview(false));
              }}
              className="ml-2 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Eye className="w-3.5 h-3.5" />
              {loadingPreview
                ? 'Loading...'
                : ownerPreview
                ? 'Hide Owner Portal View'
                : 'View Owner Portal (Read-Only)'}
            </button>

            {ownerPreview && (() => {
              const netEarned = ownerPreview.payments.reduce(
                (sum, p) => sum + (p.direction === 'refund' ? -p.amount : p.amount),
                0
              );
              const pendingRentals = ownerPreview.rentals.filter(
                (r) => r.status !== 'returned' && r.status !== 'cancelled'
              );
              const pendingDue = pendingRentals.reduce(
                (sum, r) =>
                  sum +
                  Math.max(
                    0,
                    r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee - r.totalPaid
                  ),
                0
              );
              const branchName = (id: string) =>
                ownerPreview.branches.find((b) => b.id === id)?.name ?? 'Main Branch';

              return (
                <div className="rounded-2xl border-2 border-amber-300 bg-white p-4 space-y-4 shadow-sm">
                  <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-bold text-amber-900">
                    READ-ONLY SUPPORT VIEW — Editing is disabled by default. Use this snapshot to analyze business growth &amp; offer guidance.
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-200 p-3">
                      <div className="text-[11px] text-slate-500">Earned (Net)</div>
                      <div className="text-lg font-extrabold text-emerald-700">₹{netEarned.toFixed(0)}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <div className="text-[11px] text-slate-500">Pending Due</div>
                      <div className="text-lg font-extrabold text-amber-700">₹{pendingDue.toFixed(0)}</div>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <div className="text-[11px] text-slate-500">Rentals / Returns</div>
                      <div className="text-lg font-extrabold text-slate-900">
                        {ownerPreview.rentals.length} / {ownerPreview.returnsCount}
                      </div>
                    </div>
                    <div className="rounded-xl border border-slate-200 p-3">
                      <div className="text-[11px] text-slate-500">Branches / Staff / Items</div>
                      <div className="text-lg font-extrabold text-slate-900">
                        {ownerPreview.branches.length} / {ownerPreview.staff.length} /{' '}
                        {ownerPreview.products.length}
                      </div>
                    </div>
                  </div>

                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs text-left border-collapse">
                      <thead className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                        <tr>
                          <th className="px-3 py-2 border-r border-slate-200">Branch</th>
                          <th className="px-3 py-2 border-r border-slate-200">Customer</th>
                          <th className="px-3 py-2 border-r border-slate-200">Date</th>
                          <th className="px-3 py-2 border-r border-slate-200">Status</th>
                          <th className="px-3 py-2 text-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {ownerPreview.rentals.slice(0, 25).map((r) => (
                          <tr key={r.id}>
                            <td className="px-3 py-2 border-r border-slate-200 font-semibold whitespace-nowrap">
                              {branchName(r.branchId)}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-200 whitespace-nowrap">
                              {r.customerName}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-200 text-slate-500 whitespace-nowrap">
                              {new Date(r.startAt).toLocaleString()}
                            </td>
                            <td className="px-3 py-2 border-r border-slate-200 uppercase text-[10px] font-bold">
                              {r.status}
                            </td>
                            <td className="px-3 py-2 text-right font-bold">
                              ₹{(r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee).toFixed(0)}
                            </td>
                          </tr>
                        ))}
                        {ownerPreview.rentals.length === 0 && (
                          <tr>
                            <td colSpan={5} className="px-3 py-4 text-center text-slate-500">
                              No rentals yet for this business.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })()}

            {bizNotice && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-medium border ${
                  bizNotice.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : bizNotice.kind === 'err'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {bizNotice.text}
              </div>
            )}

            {/* Business Summary */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-extrabold text-slate-900">
                    {biz.name} <span className="text-xs font-normal text-slate-400">({biz.id})</span>
                  </h2>
                  <div className="text-xs text-slate-600 mt-1 space-y-0.5">
                    <div>
                      Customer since:{' '}
                      <strong>
                        {biz.createdAt ? new Date(biz.createdAt).toLocaleDateString() : '—'}
                      </strong>
                    </div>
                    <div>
                      Plan: <strong>{plan?.name ?? biz.planId}</strong> · Renewal cycle:{' '}
                      <strong className="uppercase">{biz.billingCycle ?? plan?.billingCycle ?? 'monthly'}</strong> ·
                      Valid until: <strong>{biz.validUntil.slice(0, 10)}</strong>
                    </div>
                    <div>
                      {biz.branchCount} branches · {biz.deviceCount} devices · {biz.activeUsers} users
                    </div>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold uppercase ${
                    isStopped ? 'bg-red-100 text-red-800' : 'bg-indigo-50 text-indigo-800'
                  }`}
                >
                  {isStopped ? 'STOPPED' : biz.isComplimentary ? 'Complimentary' : biz.subscriptionStatus}
                </span>
              </div>
            </div>

            {/* Reset Owner Username & PIN */}
            <form
              onSubmit={(e) => void handleResetOwnerCredentials(e)}
              className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
            >
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-indigo-700" />
                Reset Owner Login (Username &amp; PIN)
              </h3>
              <div className="text-xs text-slate-600">
                Current owner username:{' '}
                <strong className="font-mono text-slate-900">{biz.ownerPhone || '—'}</strong>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <label className="text-xs text-slate-600 space-y-1">
                  <span className="font-semibold">New Username / Phone (optional)</span>
                  <input
                    type="text"
                    autoComplete="off"
                    value={resetOwnerPhone}
                    onChange={(e) => setResetOwnerPhone(e.target.value)}
                    placeholder={biz.ownerPhone || 'e.g. makizhtest or 9876543210'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  <span className="font-semibold">New PIN (4+ digits, optional)</span>
                  <input
                    type="password"
                    inputMode="numeric"
                    autoComplete="new-password"
                    value={resetOwnerPin}
                    onChange={(e) => setResetOwnerPin(e.target.value)}
                    placeholder="••••"
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900 tracking-widest"
                  />
                </label>
              </div>
              <button
                type="submit"
                disabled={bizSaving}
                className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Reset Owner Credentials
              </button>
            </form>

            {/* Push Renewal Notification */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <Bell className="w-4 h-4 text-indigo-700" />
                Push Renewal Notification
              </h3>
              {biz.notice?.message && (
                <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-xs text-indigo-900">
                  Active notice: <strong>{biz.notice.message}</strong>
                </div>
              )}
              <textarea
                rows={2}
                value={notifyMsg}
                onChange={(e) => setNotifyMsg(e.target.value)}
                placeholder="Write a custom renewal reminder message..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={bizSaving}
                onClick={() => void handlePushRenewalNotice()}
                className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
              >
                Send Notification
              </button>
            </div>

            {/* Push Payment QR Code (Lock Until Paid) */}
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
              <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
                <QrCode className="w-4 h-4 text-emerald-700" />
                Push Payment QR Code (Lock UI Until Paid)
              </h3>
              {biz.paymentQr?.active && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 px-3 py-2 text-xs font-bold text-amber-900">
                  UI LOCKED — Waiting for ₹{biz.paymentQr.amount} payment
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="number"
                  min="0"
                  value={qrAmount}
                  onChange={(e) => setQrAmount(e.target.value)}
                  placeholder="Amount (₹)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={qrUpiId}
                  onChange={(e) => setQrUpiId(e.target.value)}
                  placeholder="UPI ID (e.g., shop@upi)"
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <input
                type="text"
                value={qrMessage}
                onChange={(e) => setQrMessage(e.target.value)}
                placeholder="Message shown on payment lock screen"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <label className="block text-xs text-slate-600">
                Upload QR Code Image (optional):
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => setQrImageUrl(String(reader.result ?? ''));
                    reader.readAsDataURL(file);
                  }}
                  className="mt-1 block text-xs"
                />
              </label>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={bizSaving}
                  onClick={() => void handlePushPaymentQr(false)}
                  className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Push QR &amp; Lock UI
                </button>
                {biz.paymentQr?.active && (
                  <button
                    type="button"
                    disabled={bizSaving}
                    onClick={() => void handlePushPaymentQr(true)}
                    className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-800"
                  >
                    Mark Paid &amp; Unlock UI
                  </button>
                )}
              </div>
            </div>

            {/* Enforce Stop Using App */}
            <div className="rounded-2xl bg-red-50/70 border border-red-200 p-4 space-y-3">
              <h3 className="font-bold text-sm text-red-900 flex items-center gap-2">
                <OctagonX className="w-4 h-4 text-red-700" />
                Enforce Stop Using App
              </h3>
              <p className="text-xs text-red-800">
                Blocks all Owner &amp; Staff logins with the message:{' '}
                <strong>&ldquo;Please connect with administrator to restore access.&rdquo;</strong>
              </p>
              <input
                type="text"
                value={stopReason}
                onChange={(e) => setStopReason(e.target.value)}
                placeholder="Reason (optional)..."
                className="w-full rounded-xl border border-red-200 bg-white px-3 py-2 text-sm"
              />
              <button
                type="button"
                disabled={bizSaving}
                onClick={() => void handleToggleStopApp()}
                className={`rounded-xl px-4 py-2 text-xs font-bold text-white disabled:opacity-50 ${
                  isStopped ? 'bg-emerald-700 hover:bg-emerald-800' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {isStopped ? 'Restore App Access' : 'Stop App Access Now'}
              </button>
            </div>
          </div>
        );
      })()}

      {activeTab === 'businesses' && !selectedBizId && (
        <div className="space-y-3">
          <form
            onSubmit={(e) => void handleOnboardBusiness(e)}
            className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-700" />
              Onboard New Business
            </h3>
            {bizNotice && (
              <div
                className={`rounded-xl px-3 py-2 text-xs font-medium border ${
                  bizNotice.kind === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : bizNotice.kind === 'err'
                    ? 'bg-red-50 border-red-200 text-red-700'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {bizNotice.text}
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                value={newBizName}
                onChange={(e) => setNewBizName(e.target.value)}
                placeholder="Business / Shop name *"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                value={newOwnerName}
                onChange={(e) => setNewOwnerName(e.target.value)}
                placeholder="Owner name *"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="space-y-0.5">
                <input
                  type="text"
                  autoComplete="off"
                  value={newOwnerPhone}
                  onChange={(e) => setNewOwnerPhone(e.target.value)}
                  placeholder="Phone number / Username *"
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${
                    ownerPhoneStatus === 'taken'
                      ? 'border-red-500'
                      : ownerPhoneStatus === 'available'
                      ? 'border-emerald-500'
                      : 'border-slate-300'
                  }`}
                />
                {ownerPhoneStatus === 'checking' && (
                  <div className="text-[10px] text-slate-400">Checking availability...</div>
                )}
                {ownerPhoneStatus === 'available' && (
                  <div className="text-[10px] font-semibold text-emerald-600">✓ Available</div>
                )}
                {ownerPhoneStatus === 'taken' && (
                  <div className="text-[10px] font-semibold text-red-600">
                    ✕ Already taken — choose another username
                  </div>
                )}
              </div>
              <input
                type="password"
                inputMode="numeric"
                value={newOwnerPin}
                onChange={(e) => setNewOwnerPin(e.target.value)}
                placeholder="Owner 4+ digit PIN *"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newBizPlanId}
                onChange={(e) => setNewBizPlanId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={newBizTrialDays}
                onChange={(e) => setNewBizTrialDays(e.target.value)}
                placeholder="Trial days"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              disabled={bizSaving || ownerPhoneStatus === 'taken'}
              className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              {bizSaving ? 'Onboarding...' : 'Create Business'}
            </button>
          </form>

          <div className="rounded-2xl bg-white border border-slate-200 p-2.5 grid grid-cols-2 gap-1.5">
            <input
              type="text"
              value={bizSearch}
              onChange={(e) => setBizSearch(e.target.value)}
              placeholder="Search business..."
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Audit reason (optional)"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>

          <div className="space-y-2">
          {filteredBusinesses.map((biz) => {
            const plan = plans.find((p) => p.id === biz.planId);
            return (
              <div
                key={biz.id}
                className="rounded-2xl bg-white border border-slate-200 p-2.5 shadow-sm space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-xs text-slate-900 truncate">{biz.name}</div>
                  <span className="shrink-0 rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-bold text-indigo-800 uppercase">
                    {biz.isComplimentary ? 'COMP' : biz.subscriptionStatus}
                  </span>
                </div>

                <div className="text-[10px] text-slate-500 truncate">
                  {plan?.name ?? biz.planId} · Until {biz.validUntil.slice(0, 10)} · {biz.branchCount} br · {biz.activeUsers} users
                </div>

                <div className="flex items-center gap-1.5 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBizId(biz.id);
                      setBizNotice(null);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-indigo-700"
                  >
                    <Eye className="w-3 h-3" />
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExtendTrial(biz, 7)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                    title="Extend trial by 7 days"
                  >
                    +7d
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleComplimentary(biz)}
                    className="rounded-lg border border-indigo-300 bg-indigo-50 px-2 py-1 text-[11px] font-bold text-indigo-800"
                    title={biz.isComplimentary ? 'Revoke Complimentary' : 'Grant Complimentary'}
                  >
                    {biz.isComplimentary ? 'Revoke' : 'Comp'}
                  </button>
                  <button
                    type="button"
                    onClick={() => startEditBusiness(biz)}
                    aria-label={`Edit ${biz.name}`}
                    title="Edit"
                    className="ml-auto rounded-lg border border-slate-300 bg-white p-1 text-slate-700 hover:bg-slate-100"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBizId(null);
                      setResettingBizId(resettingBizId === biz.id ? null : biz.id);
                      setResetScope('transactions');
                      setResetReason('');
                    }}
                    aria-label={`Reset Data for ${biz.name}`}
                    title="Reset Data"
                    className="rounded-lg border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>

                {editingBizId === biz.id && (
                  <div className="mt-2 rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 space-y-2">
                    <div className="text-xs font-bold text-indigo-900">Edit Business &amp; Plan</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={editBizName}
                        onChange={(e) => setEditBizName(e.target.value)}
                        placeholder="Business name"
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <select
                        value={editBizPlanId}
                        onChange={(e) => setEditBizPlanId(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      >
                        {plans.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={editBizStatus}
                        onChange={(e) => setEditBizStatus(e.target.value as SubscriptionState)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      >
                        {(['trial', 'active', 'grace', 'expired', 'paused', 'suspended'] as const).map(
                          (st) => (
                            <option key={st} value={st}>
                              {st}
                            </option>
                          )
                        )}
                      </select>
                      <input
                        type="date"
                        value={editBizValidUntil}
                        onChange={(e) => setEditBizValidUntil(e.target.value)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-4 text-xs text-slate-700">
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editBizComp}
                          onChange={(e) => setEditBizComp(e.target.checked)}
                        />
                        Complimentary
                      </label>
                      <label className="inline-flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={editBizLifetime}
                          onChange={(e) => setEditBizLifetime(e.target.checked)}
                        />
                        Lifetime
                      </label>
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={bizSaving}
                        onClick={() => void handleSaveEditBusiness(biz)}
                        className="rounded-lg bg-indigo-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-800 disabled:opacity-50"
                      >
                        Save Changes
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingBizId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {resettingBizId === biz.id && (
                  <div className="mt-2 rounded-xl border border-red-200 bg-red-50/70 p-3 space-y-2">
                    <div className="text-xs font-bold text-red-900">
                      Reset Data for {biz.name}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <select
                        value={resetScope}
                        onChange={(e) => setResetScope(e.target.value as 'transactions' | 'all')}
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs"
                      >
                        <option value="transactions">
                          Transactions only (rentals, returns, payments, customers)
                        </option>
                        <option value="all">
                          Full reset (also products &amp; staff; keep Owner login)
                        </option>
                      </select>
                      <input
                        type="text"
                        value={resetReason}
                        onChange={(e) => setResetReason(e.target.value)}
                        placeholder="Mandatory reason (min 5 chars)..."
                        className="rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs"
                      />
                    </div>
                    <div className="flex gap-2 pt-1">
                      <button
                        type="button"
                        disabled={bizSaving}
                        onClick={() => void handleConfirmResetBusiness(biz)}
                        className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-red-700 disabled:opacity-50"
                      >
                        Confirm Reset
                      </button>
                      <button
                        type="button"
                        onClick={() => setResettingBizId(null)}
                        className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-600"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          </div>
        </div>
      )}

      {/* 3. PROMOTIONS */}
      {activeTab === 'promotions' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreatePromo}
            className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm grid grid-cols-1 sm:grid-cols-4 gap-2"
          >
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value)}
              placeholder="CODE (e.g. NEW25)"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
            />
            <input
              type="text"
              value={promoName}
              onChange={(e) => setPromoName(e.target.value)}
              placeholder="Offer description"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              min="1"
              max="100"
              value={promoValue}
              onChange={(e) => setPromoValue(e.target.value)}
              placeholder="% off"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white"
            >
              Add Promo
            </button>
          </form>

          <div className="space-y-2">
            {promotions.map((pr) => (
              <div
                key={pr.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 flex items-center justify-between"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {pr.code} — <span className="font-normal text-slate-600">{pr.name}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    {pr.discountValue}% off · {pr.validFrom} to {pr.validTo}
                  </div>
                </div>
                <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-800">
                  {pr.isActive ? 'Active' : 'Inactive'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. PAYMENTS */}
      {activeTab === 'payments' && (
        <div className="space-y-3">
          {payments.map((inv) => {
            const total = inv.amountBilled + inv.taxAmount;
            return (
              <div
                key={inv.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {inv.invoiceNumber} — {inv.businessName}
                  </div>
                  <div className="text-xs text-slate-500">
                    Billed ₹{inv.amountBilled} + Tax ₹{inv.taxAmount} = <strong>₹{total}</strong> ·
                    Paid ₹{inv.amountPaid} {inv.receiptId ? `· ${inv.receiptId}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-xs font-bold uppercase ${
                      inv.status === 'paid'
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {inv.status}
                  </span>
                  {inv.status !== 'paid' && (
                    <button
                      type="button"
                      onClick={() => handleMarkPaid(inv)}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Record Paid
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 5. REPORTS */}
      {activeTab === 'reports' && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">Total Businesses</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">{businesses.length}</div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">Active Trials</div>
            <div className="mt-1 text-2xl font-extrabold text-indigo-700">
              {businesses.filter((b) => b.subscriptionStatus === 'trial').length}
            </div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">Total Billed</div>
            <div className="mt-1 text-2xl font-extrabold text-slate-900">₹{totalBilled}</div>
          </div>
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
            <div className="text-xs text-slate-500">Collected Revenue</div>
            <div className="mt-1 text-2xl font-extrabold text-emerald-700">₹{totalCollected}</div>
          </div>
        </div>
      )}

      {/* 6. AUDIT */}
      {activeTab === 'audit' && (
        <div className="space-y-2">
          {auditLogs.map((a) => (
            <div
              key={a.id}
              className="rounded-2xl bg-white border border-slate-200 p-3.5 text-xs space-y-1 shadow-sm"
            >
              <div className="flex items-center justify-between font-bold text-slate-900">
                <span>
                  {a.action} · {a.entityType} ({a.entityId})
                </span>
                <span className="text-slate-400 font-normal">
                  {new Date(a.createdAt).toLocaleString()}
                </span>
              </div>
              <div className="text-slate-700">
                <span className="line-through text-red-600">{a.oldValue}</span> →{' '}
                <span className="font-bold text-emerald-700">{a.newValue}</span>
              </div>
              <div className="text-slate-500">
                Actor: {a.actor} ({a.role}) · Reason: <em>{a.reason}</em>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
