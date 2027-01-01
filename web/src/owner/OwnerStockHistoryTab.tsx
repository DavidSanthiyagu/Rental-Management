import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Pencil, SlidersHorizontal } from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
import type { RentalStatus, StockMovement } from '../core/types';
import { getOwnerStrings } from './ownerI18n';

function reasonLabel(reason: StockMovement['reason'], lang: 'ta' | 'en'): string {
  if (lang === 'ta') {
    switch (reason) {
      case 'rent_out':
        return 'வாடகைக்கு கொடுத்தது';
      case 'return_in':
        return 'திரும்பப் பெற்றது';
      case 'damage':
        return 'சேதம்';
      case 'restock':
        return 'மீண்டும் நிரப்பியது';
      case 'allocation':
        return 'கையிருப்பு சேர்ப்பு';
    }
  }
  switch (reason) {
    case 'rent_out':
      return 'Rented Out';
    case 'return_in':
      return 'Returned';
    case 'damage':
      return 'Damaged';
    case 'restock':
      return 'Restocked';
    case 'allocation':
      return 'Stock Added/Updated';
  }
}

function reasonBadgeClass(reason: StockMovement['reason']): string {
  switch (reason) {
    case 'rent_out':
      return 'bg-amber-100 text-amber-800';
    case 'return_in':
      return 'bg-emerald-100 text-emerald-800';
    case 'damage':
      return 'bg-red-100 text-red-700';
    case 'restock':
      return 'bg-blue-100 text-blue-700';
    case 'allocation':
      return 'bg-indigo-100 text-indigo-800';
  }
}

import { filterOrderMovements, type OrdersFilterPeriod } from './orderFilters';

type OrderFilterKey = 'period' | 'item' | 'action' | 'staff' | 'branch';
const DEFAULT_ORDER_FILTERS: OrderFilterKey[] = ['period', 'item', 'action', 'staff', 'branch'];
const OWNER_FILTERS_STORAGE_KEY = 'rental_pwa_owner_orders_filters';

function loadSavedOrderFilters(): OrderFilterKey[] {
  try {
    const raw = localStorage.getItem(OWNER_FILTERS_STORAGE_KEY);
    if (!raw) return DEFAULT_ORDER_FILTERS;
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? (parsed as OrderFilterKey[]).filter((k) => DEFAULT_ORDER_FILTERS.includes(k))
      : DEFAULT_ORDER_FILTERS;
  } catch {
    return DEFAULT_ORDER_FILTERS;
  }
}

export const OwnerStockHistoryTab: React.FC = () => {
  const { lang } = useLanguage();
  const stockStr = getOwnerStrings(lang).stock;
  const { products, branches, rentals, userPermissions, stockMovements, correctRentalOrder } =
    useRentalStore();
  const [period, setPeriod] = useState<OrdersFilterPeriod>('monthly');
  const [customFrom, setCustomFrom] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [customTo, setCustomTo] = useState<string>(() => new Date().toISOString().slice(0, 10));
  const [branchFilter, setBranchFilter] = useState<string>('ALL');
  const [staffFilter, setStaffFilter] = useState<string>('ALL');
  const [itemFilter, setItemFilter] = useState<string>('ALL');
  const [actionFilter, setActionFilter] = useState<string>('ALL');
  const [showFilterPicker, setShowFilterPicker] = useState(false);
  const [visibleFilters, setVisibleFilters] = useState<OrderFilterKey[]>(() =>
    loadSavedOrderFilters()
  );

  useEffect(() => {
    try {
      localStorage.setItem(OWNER_FILTERS_STORAGE_KEY, JSON.stringify(visibleFilters));
    } catch {
      // Ignore storage errors
    }
  }, [visibleFilters]);

  const hasFilter = (key: OrderFilterKey) => visibleFilters.includes(key);
  const toggleFilterVisibility = (key: OrderFilterKey) => {
    setVisibleFilters((prev) => {
      if (prev.includes(key)) {
        if (key === 'period') setPeriod('monthly');
        if (key === 'item') setItemFilter('ALL');
        if (key === 'action') setActionFilter('ALL');
        if (key === 'staff') setStaffFilter('ALL');
        if (key === 'branch') setBranchFilter('ALL');
        return prev.filter((k) => k !== key);
      }
      return [...prev, key];
    });
  };

  const filterDefs: Array<{ key: OrderFilterKey; label: string }> =
    lang === 'ta'
      ? [
          { key: 'period', label: 'காலம்' },
          { key: 'item', label: 'பொருள்' },
          { key: 'action', label: 'செயல்' },
          { key: 'staff', label: 'பணியாளர்' },
          { key: 'branch', label: 'கிளை' },
        ]
      : [
          { key: 'period', label: 'Period' },
          { key: 'item', label: 'Item' },
          { key: 'action', label: 'Action' },
          { key: 'staff', label: 'Staff' },
          { key: 'branch', label: 'Branch' },
        ];

  const [editingRentalId, setEditingRentalId] = useState<string | null>(null);
  const [editStatus, setEditStatus] = useState<RentalStatus>('active');
  const [editAmount, setEditAmount] = useState('0');
  const [editDeposit, setEditDeposit] = useState('0');
  const [editExpectedReturn, setEditExpectedReturn] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editError, setEditError] = useState<string | null>(null);
  const [editNotice, setEditNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openEditPage = (rentalId: string) => {
    const rental = rentals.find((r) => r.id === rentalId);
    if (!rental) return;
    setEditingRentalId(rental.id);
    setEditStatus(rental.status);
    setEditAmount(String(rental.totalExpectedAmount));
    setEditDeposit(String(rental.totalDeposit));
    setEditExpectedReturn(rental.expectedReturnAt.slice(0, 16));
    setEditReason('');
    setEditError(null);
    setEditNotice(null);
  };

  const filteredMovements = useMemo(
    () =>
      filterOrderMovements(stockMovements, rentals, {
        action: actionFilter,
        branchId: branchFilter,
        staffId: staffFilter,
        itemId: itemFilter,
        period,
        customFrom,
        customTo,
      }),
    [stockMovements, rentals, actionFilter, branchFilter, staffFilter, itemFilter, period, customFrom, customTo]
  );

  const ledgerTitle = lang === 'ta' ? 'விற்பனைகள்' : 'Orders';

  // Full Order Details & Edit Page
  if (editingRentalId) {
    const rental = rentals.find((r) => r.id === editingRentalId);
    if (!rental) {
      setEditingRentalId(null);
      return null;
    }
    const brName =
      branches.find((b) => b.id === rental.branchId)?.name ??
      (lang === 'ta' ? 'முதன்மை கிளை' : 'Main Branch');

    const handleSaveOrder = async (e: React.FormEvent) => {
      e.preventDefault();
      setEditError(null);
      setEditNotice(null);
      const reason = editReason.trim();
      if (!reason) {
        setEditError(
          lang === 'ta'
            ? 'திருத்தத்திற்கான காரணம் கட்டாயம்.'
            : 'Please enter a reason for editing this order.'
        );
        return;
      }

      const nextAmount = Number(editAmount);
      const nextDeposit = Number(editDeposit);
      const nextReturnIso = editExpectedReturn
        ? new Date(editExpectedReturn).toISOString()
        : rental.expectedReturnAt;

      setSaving(true);
      try {
        let changed = 0;
        if (editStatus !== rental.status) {
          await correctRentalOrder({
            rentalId: rental.id,
            fieldChanged: 'status',
            newValue: editStatus,
            reason,
          });
          changed++;
        }
        if (!Number.isNaN(nextAmount) && nextAmount !== rental.totalExpectedAmount) {
          await correctRentalOrder({
            rentalId: rental.id,
            fieldChanged: 'totalExpectedAmount',
            newValue: nextAmount,
            reason,
          });
          changed++;
        }
        if (!Number.isNaN(nextDeposit) && nextDeposit !== rental.totalDeposit) {
          await correctRentalOrder({
            rentalId: rental.id,
            fieldChanged: 'totalDeposit',
            newValue: nextDeposit,
            reason,
          });
          changed++;
        }
        if (nextReturnIso !== rental.expectedReturnAt) {
          await correctRentalOrder({
            rentalId: rental.id,
            fieldChanged: 'expectedReturnAt',
            newValue: nextReturnIso,
            reason,
          });
          changed++;
        }

        if (changed === 0) {
          setEditNotice(
            lang === 'ta' ? 'மாற்றங்கள் எதுவும் இல்லை.' : 'No fields were changed.'
          );
          return;
        }
        setEditNotice(
          lang === 'ta'
            ? 'மாற்றங்கள் பாதுகாப்பாகச் சேமிக்கப்பட்டன!'
            : 'Order updated and recorded in the audit ledger!'
        );
        setEditReason('');
      } catch (err) {
        setEditError(err instanceof Error ? err.message : 'Failed to save changes.');
      } finally {
        setSaving(false);
      }
    };

    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setEditingRentalId(null)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-100"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{lang === 'ta' ? 'விற்பனைகளுக்குத் திரும்பு' : 'Back to Orders'}</span>
        </button>

        {/* Full Order Summary */}
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-extrabold text-slate-900">{rental.customerName}</h3>
              <p className="text-xs text-slate-500">
                {rental.customerPhone || '—'} · {brName}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {lang === 'ta' ? 'கொடுத்த நேரம்' : 'Given at'}:{' '}
                <strong>{new Date(rental.startAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}</strong>
              </p>
            </div>
            <div className="text-right text-xs space-y-0.5">
              <div className="font-bold text-slate-900">
                {lang === 'ta' ? 'மொத்தம்' : 'Total'}: ₹
                {(rental.totalExpectedAmount + rental.totalOverdueFee + rental.totalDamageFee).toFixed(0)}
              </div>
              <div className="text-emerald-700 font-semibold">
                {lang === 'ta' ? 'பெற்றது' : 'Paid'}: ₹{rental.totalPaid.toFixed(0)}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-xs text-left border-collapse">
              <thead className="bg-slate-100 text-slate-600 uppercase text-[10px]">
                <tr>
                  <th className="px-3 py-2 border-r border-slate-200">
                    {lang === 'ta' ? 'பொருள்' : 'Item'}
                  </th>
                  <th className="px-3 py-2 border-r border-slate-200 text-center">
                    {lang === 'ta' ? 'வாடகை' : 'Rented'}
                  </th>
                  <th className="px-3 py-2 border-r border-slate-200 text-center">
                    {lang === 'ta' ? 'திரும்பியது' : 'Returned'}
                  </th>
                  <th className="px-3 py-2 text-right">
                    {lang === 'ta' ? 'விலை' : 'Rate'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {rental.items.map((item) => {
                  const meta = products.find((p) => p.id === item.productId);
                  return (
                    <tr key={item.id}>
                      <td className="px-3 py-2 border-r border-slate-200 font-semibold text-slate-900">
                        {lang === 'ta' ? item.productNameTa : (meta?.nameEn ?? item.productNameTa)}
                      </td>
                      <td className="px-3 py-2 border-r border-slate-200 text-center">{item.qtyRented}</td>
                      <td className="px-3 py-2 border-r border-slate-200 text-center">
                        {item.qtyReturned}
                      </td>
                      <td className="px-3 py-2 text-right">
                        ₹{item.snapshot.unitRate}/{item.snapshot.mode === 'daily' ? 'd' : 'h'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Editable Form (Audited) */}
        <form
          onSubmit={(e) => void handleSaveOrder(e)}
          className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
        >
          <h4 className="font-bold text-sm text-slate-900">
            {lang === 'ta' ? 'ஆர்டர் விவரங்களைத் திருத்து' : 'Edit Order Details'}
          </h4>

          {editError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-medium text-red-700">
              {editError}
            </div>
          )}
          {editNotice && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-medium text-emerald-800">
              {editNotice}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs text-slate-600 space-y-1">
              <span>{lang === 'ta' ? 'நிலை' : 'Status'}</span>
              <select
                value={editStatus}
                onChange={(e) => setEditStatus(e.target.value as RentalStatus)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="active">active</option>
                <option value="partial_return">partial_return</option>
                <option value="returned">returned</option>
                <option value="overdue">overdue</option>
                <option value="cancelled">cancelled</option>
              </select>
            </label>

            <label className="text-xs text-slate-600 space-y-1">
              <span>{lang === 'ta' ? 'எதிர்பார்க்கப்படும் வாடகை (₹)' : 'Expected Rent Amount (₹)'}</span>
              <input
                type="number"
                min="0"
                value={editAmount}
                onChange={(e) => setEditAmount(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="text-xs text-slate-600 space-y-1">
              <span>{lang === 'ta' ? 'டெபாசிட் (₹)' : 'Deposit (₹)'}</span>
              <input
                type="number"
                min="0"
                value={editDeposit}
                onChange={(e) => setEditDeposit(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>

            <label className="text-xs text-slate-600 space-y-1">
              <span>{lang === 'ta' ? 'திரும்பப் பெறும் தேதி' : 'Expected Return Date'}</span>
              <input
                type="datetime-local"
                value={editExpectedReturn}
                onChange={(e) => setEditExpectedReturn(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
              />
            </label>
          </div>

          <label className="block text-xs text-slate-600 space-y-1">
            <span>{lang === 'ta' ? 'திருத்தத்திற்கான காரணம் *' : 'Reason for Edit *'}</span>
            <input
              type="text"
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder={
                lang === 'ta' ? 'காரணத்தை உள்ளிடவும்...' : 'Mandatory reason for audit trail...'
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>

          <div className="flex flex-wrap gap-2 pt-1">
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-emerald-700 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              {lang === 'ta' ? 'மாற்றங்களைச் சேமி' : 'Save Changes'}
            </button>
            <button
              type="button"
              onClick={() => setEditingRentalId(null)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              {lang === 'ta' ? 'ரத்து செய்' : 'Cancel'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  const hasActiveFilter =
    branchFilter !== 'ALL' ||
    staffFilter !== 'ALL' ||
    itemFilter !== 'ALL' ||
    actionFilter !== 'ALL' ||
    period !== 'monthly';

  return (
    <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-bold text-xs uppercase tracking-wide text-slate-600">
          {ledgerTitle} ({filteredMovements.length})
        </h3>
        <div className="flex items-center gap-1.5">
          {hasActiveFilter && (
            <button
              type="button"
              onClick={() => {
                setBranchFilter('ALL');
                setStaffFilter('ALL');
                setItemFilter('ALL');
                setActionFilter('ALL');
                setPeriod('monthly');
              }}
              className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-600 hover:bg-slate-100"
            >
              {lang === 'ta' ? 'அழி' : 'Clear'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowFilterPicker((prev) => !prev)}
            aria-label="Configure filters"
            className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold transition-colors ${
              showFilterPicker
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'bg-white border-slate-300 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span>{lang === 'ta' ? 'வடிகட்டி' : 'Filters'}</span>
          </button>
        </div>
      </div>

      {/* User-Configurable Filter Picker */}
      {showFilterPicker && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 p-2 flex flex-wrap gap-1.5">
          {filterDefs.map((f) => {
            const checked = hasFilter(f.key);
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => toggleFilterVisibility(f.key)}
                className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition-colors ${
                  checked
                    ? 'bg-emerald-700 border-emerald-700 text-white'
                    : 'bg-white border-slate-300 text-slate-500'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      )}

      {/* Compact Filters (shows only user-enabled filters) */}
      {visibleFilters.length > 0 && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-1.5">
            {hasFilter('period') && (
              <select
                value={period}
                onChange={(e) => setPeriod(e.target.value as OrdersFilterPeriod)}
                aria-label="Filter by period"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-800"
              >
                <option value="today">{lang === 'ta' ? 'இன்று' : 'Today'}</option>
                <option value="yesterday">{lang === 'ta' ? 'நேற்று' : 'Yesterday'}</option>
                <option value="weekly">{lang === 'ta' ? 'வாரம்' : 'Weekly'}</option>
                <option value="monthly">{lang === 'ta' ? 'மாதம்' : 'Monthly'}</option>
                <option value="custom">{lang === 'ta' ? 'தனிப்பயன்' : 'Custom'}</option>
              </select>
            )}

            {hasFilter('item') && (
              <select
                value={itemFilter}
                onChange={(e) => setItemFilter(e.target.value)}
                aria-label="Filter by item"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-800"
              >
                <option value="ALL">{lang === 'ta' ? 'பொருள்' : 'All Items'}</option>
                {products
                  .filter((p) => p.isActive !== false)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {lang === 'ta' ? p.nameTa : p.nameEn}
                    </option>
                  ))}
              </select>
            )}

            {hasFilter('action') && (
              <select
                value={actionFilter}
                onChange={(e) => setActionFilter(e.target.value)}
                aria-label="Filter by action"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-800"
              >
                <option value="ALL">{lang === 'ta' ? 'செயல்' : 'All Actions'}</option>
                <option value="rent_out">{reasonLabel('rent_out', lang)}</option>
                <option value="return_in">{reasonLabel('return_in', lang)}</option>
                <option value="damage">{reasonLabel('damage', lang)}</option>
                <option value="allocation">{reasonLabel('allocation', lang)}</option>
              </select>
            )}

            {hasFilter('staff') && (
              <select
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                aria-label="Filter by staff"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-800"
              >
                <option value="ALL">{lang === 'ta' ? 'பணியாளர்' : 'All Staff'}</option>
                {userPermissions.map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.name}
                  </option>
                ))}
              </select>
            )}

            {hasFilter('branch') && (
              <select
                value={branchFilter}
                onChange={(e) => setBranchFilter(e.target.value)}
                aria-label="Filter by branch"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-[11px] font-bold text-slate-800"
              >
                <option value="ALL">{lang === 'ta' ? 'கிளை' : 'All Branches'}</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            )}
          </div>

          {hasFilter('period') && period === 'custom' && (
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                aria-label="From date"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
              />
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                aria-label="To date"
                className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-slate-700"
              />
            </div>
          )}
        </div>
      )}

      {/* Compact Branch-style List */}
      <div className="space-y-1.5">
        {filteredMovements.map((m) => {
          const prod = products.find((p) => p.id === m.productId);
          const branch = branches.find((b) => b.id === m.branchId);
          const branchLabel =
            branch?.name ?? (lang === 'ta' ? 'முதன்மை கிளை' : 'Main Branch');
          const rental = m.rentalId ? rentals.find((r) => r.id === m.rentalId) : undefined;
          const timeLabel = new Date(m.createdAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
          });
          const itemName = prod ? (lang === 'ta' ? prod.nameTa : prod.nameEn) : m.productId;
          const qtyStr = m.deltaQty >= 0 ? `+${m.deltaQty}` : `${m.deltaQty}`;

          return (
            <div
              key={m.id}
              className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2"
            >
              <div className="min-w-0 flex-1 space-y-0.5">
                <div className="flex items-center gap-1.5 min-w-0">
                  <span className="font-bold text-xs text-slate-900 truncate">{itemName}</span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold leading-none ${reasonBadgeClass(
                      m.reason
                    )}`}
                  >
                    {m.reason === 'allocation'
                      ? lang === 'ta'
                        ? 'சேர்ப்பு'
                        : 'Stock'
                      : reasonLabel(m.reason, lang)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">
                  {rental ? `${rental.customerName} · ` : ''}
                  {branchLabel} · {timeLabel}
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span
                  className={`text-xs font-extrabold tabular-nums ${
                    m.deltaQty >= 0 ? 'text-emerald-700' : 'text-red-500'
                  }`}
                >
                  {qtyStr}
                </span>
                {rental && (
                  <button
                    type="button"
                    onClick={() => openEditPage(rental.id)}
                    aria-label={`Edit order for ${rental.customerName}`}
                    title={lang === 'ta' ? 'திருத்து' : 'Edit'}
                    className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filteredMovements.length === 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-6 text-center text-xs text-slate-500">
            {stockStr.emptyLedger}
          </div>
        )}
      </div>
    </div>
  );
};
