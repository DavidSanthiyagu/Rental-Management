import React, { useState } from 'react';
import {
  Archive,
  BarChart3,
  Building2,
  CheckCircle2,
  CreditCard,
  History,
  Layers,
  Percent,
  Plus,
} from 'lucide-react';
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

type AdminTab = 'plans' | 'businesses' | 'promotions' | 'payments' | 'reports' | 'audit';

export const AdminPortal: React.FC = () => {
  const [activeTab, setActiveTab] = useState<AdminTab>('plans');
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

  // Business search / extend trial
  const [bizSearch, setBizSearch] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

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

  const handleCreatePlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planName.trim()) return;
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
      maxBranches: 5,
      maxStaff: 15,
      maxDevices: 10,
      maxProducts: 1000,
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
    setPlanName('');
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

  const tabs: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'plans', label: 'Plans', icon: <Layers className="w-4 h-4" /> },
    { id: 'businesses', label: 'Businesses', icon: <Building2 className="w-4 h-4" /> },
    { id: 'promotions', label: 'Promotions', icon: <Percent className="w-4 h-4" /> },
    { id: 'payments', label: 'Payments', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'reports', label: 'Reports', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'audit', label: 'Audit', icon: <History className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-4 p-3 sm:p-4 pb-10">
      <div className="no-scrollbar flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`snap-start inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 min-h-[40px] text-xs font-bold transition-transform active:scale-95 ${
                active
                  ? 'bg-indigo-700 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1. PLANS */}
      {activeTab === 'plans' && (
        <div className="space-y-4">
          <form
            onSubmit={handleCreatePlan}
            className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
          >
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
              <Plus className="w-4 h-4 text-indigo-700" />
              Create Configurable Plan (SUB-01 – SUB-03)
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <input
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="Plan name"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={planCycle}
                onChange={(e) => setPlanCycle(e.target.value as AdminPlan['billingCycle'])}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="monthly">monthly</option>
                <option value="yearly">yearly</option>
                <option value="trial">trial</option>
                <option value="free">free</option>
                <option value="custom">custom</option>
              </select>
              <input
                type="number"
                min="0"
                value={planPrice}
                onChange={(e) => setPlanPrice(e.target.value)}
                placeholder="Price (₹)"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                value={planTrialDays}
                onChange={(e) => setPlanTrialDays(e.target.value)}
                placeholder="Trial days"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                value={planGraceDays}
                onChange={(e) => setPlanGraceDays(e.target.value)}
                placeholder="Grace days"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                min="0"
                value={planOfflineHours}
                onChange={(e) => setPlanOfflineHours(e.target.value)}
                placeholder="Offline hrs"
                className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-indigo-700 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-800"
            >
              Create Plan
            </button>
          </form>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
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
      {activeTab === 'businesses' && (
        <div className="space-y-3">
          <div className="rounded-2xl bg-white border border-slate-200 p-3 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={bizSearch}
              onChange={(e) => setBizSearch(e.target.value)}
              placeholder="Search business name or ID..."
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="text"
              value={overrideReason}
              onChange={(e) => setOverrideReason(e.target.value)}
              placeholder="Reason for trial / override audit"
              className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <p className="text-[11px] text-slate-500 px-1">
            Operational metadata only (Sec 4). Customer &amp; transaction details remain hidden from platform admins.
          </p>

          {filteredBusinesses.map((biz) => {
            const plan = plans.find((p) => p.id === biz.planId);
            return (
              <div
                key={biz.id}
                className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">
                      {biz.name}{' '}
                      <span className="text-xs text-slate-400 font-normal">({biz.id})</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      Plan: <strong>{plan?.name ?? biz.planId}</strong> · Valid until:{' '}
                      <strong>{biz.validUntil.slice(0, 10)}</strong> · App: {biz.appVersion}
                    </div>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-xs font-bold text-indigo-800 uppercase">
                    {biz.isComplimentary ? 'Complimentary' : biz.subscriptionStatus}
                  </span>
                </div>

                <div className="text-xs text-slate-600 flex flex-wrap gap-3">
                  <span>{biz.branchCount} branches</span>
                  <span>{biz.deviceCount} devices</span>
                  <span>{biz.activeUsers} users</span>
                  <span>Last sync: {new Date(biz.lastSyncAt).toLocaleString()}</span>
                  <span className={biz.syncFailures > 0 ? 'text-red-600 font-bold' : ''}>
                    Sync failures: {biz.syncFailures}
                  </span>
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleExtendTrial(biz, 7)}
                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    +7d Trial / Extend
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleComplimentary(biz)}
                    className="rounded-lg border border-indigo-300 bg-indigo-50 px-2.5 py-1.5 text-xs font-bold text-indigo-800"
                  >
                    {biz.isComplimentary ? 'Revoke Complimentary' : 'Grant Complimentary'}
                  </button>
                </div>
              </div>
            );
          })}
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
