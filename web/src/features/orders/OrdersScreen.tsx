import React, { useEffect, useMemo, useState } from 'react';
import {
  Cloud,
  CloudOff,
} from 'lucide-react';
import { useAuth } from '../../core/authContext';
import { useLanguage } from '../../core/i18n';
import { DEMO_BRANCH_ID, useRentalStore } from '../../core/rentalStore';
import { calculateReturnAmount } from '../../core/returnCalculator';

type OrderPeriod = 'today' | 'weekly' | 'monthly' | 'custom';
type ColumnKey = 'customer' | 'phone' | 'item' | 'date' | 'status' | 'amount' | 'paid' | 'action';

const DEFAULT_COLUMNS: ColumnKey[] = ['customer', 'item', 'date', 'status', 'amount', 'paid', 'action'];
const COLS_STORAGE_KEY = 'rental_pwa_orders_cols';

interface Props {
  onSelectReturn: (rentalId: string) => void;
}

const MS_PER_DAY = 24 * 3600_000;

function todayInputValue(): string {
  return new Date().toISOString().slice(0, 10);
}

function loadSavedColumns(): ColumnKey[] {
  try {
    const raw = localStorage.getItem(COLS_STORAGE_KEY);
    if (!raw) return DEFAULT_COLUMNS;
    const parsed = JSON.parse(raw) as ColumnKey[];
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : DEFAULT_COLUMNS;
  } catch {
    return DEFAULT_COLUMNS;
  }
}

export const OrdersScreen: React.FC<Props> = ({ onSelectReturn }) => {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const { rentals, products } = useRentalStore();
  const activeBranchId = user?.branchId ?? DEMO_BRANCH_ID;
  const [period, setPeriod] = useState<OrderPeriod>('today');
  const [viewMode] = useState<'tile' | 'table'>('tile');
  const [showColPicker] = useState(false);
  const [visibleCols, setVisibleCols] = useState<ColumnKey[]>(() => loadSavedColumns());
  const [fromDate, setFromDate] = useState<string>(todayInputValue());
  const [toDate, setToDate] = useState<string>(todayInputValue());

  useEffect(() => {
    try {
      localStorage.setItem(COLS_STORAGE_KEY, JSON.stringify(visibleCols));
    } catch {
      // Ignore storage errors
    }
  }, [visibleCols]);

  const toggleColumn = (col: ColumnKey) => {
    setVisibleCols((prev) => {
      if (prev.includes(col)) {
        if (prev.length === 1) return prev; // Keep at least 1 column visible
        return prev.filter((c) => c !== col);
      }
      return [...prev, col];
    });
  };

  const hasCol = (col: ColumnKey) => visibleCols.includes(col);

  const columnDefs: Array<{ key: ColumnKey; label: string }> =
    lang === 'ta'
      ? [
          { key: 'customer', label: 'வாடிக்கையாளர்' },
          { key: 'phone', label: 'போன்' },
          { key: 'item', label: 'பொருள்' },
          { key: 'date', label: 'தேதி / நேரம்' },
          { key: 'status', label: 'நிலை' },
          { key: 'amount', label: 'தொகை' },
          { key: 'paid', label: 'பெற்றது' },
          { key: 'action', label: 'செயல்' },
        ]
      : [
          { key: 'customer', label: 'Customer' },
          { key: 'phone', label: 'Phone' },
          { key: 'item', label: 'Item' },
          { key: 'date', label: 'Date Time' },
          { key: 'status', label: 'Status' },
          { key: 'amount', label: 'Amount' },
          { key: 'paid', label: 'Paid' },
          { key: 'action', label: 'Action' },
        ];

  const filtered = useMemo(() => {
    const now = new Date();
    const startOfTodayMs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();

    return rentals
      .filter((r) => r.branchId === activeBranchId)
      .filter((r) => {
        const ts = Date.parse(r.startAt);
        if (period === 'today') return ts >= startOfTodayMs;
        if (period === 'weekly') return ts >= now.getTime() - 7 * MS_PER_DAY;
        if (period === 'monthly') return ts >= now.getTime() - 30 * MS_PER_DAY;
        const fromMs = fromDate ? Date.parse(`${fromDate}T00:00:00`) : -Infinity;
        const toMs = toDate ? Date.parse(`${toDate}T23:59:59.999`) : Infinity;
        return ts >= fromMs && ts <= toMs;
      })
      .sort((a, b) => Date.parse(b.startAt) - Date.parse(a.startAt));
  }, [rentals, activeBranchId, period, fromDate, toDate]);

  const getLiveOrderTotal = (r: (typeof rentals)[number]): { total: number; elapsedLabel?: string } => {
    const isClosed = r.status === 'returned' || r.status === 'cancelled';
    if (isClosed) {
      return {
        total: r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee,
      };
    }
    const calc = calculateReturnAmount({
      startAtIso: r.startAt,
      returnNow: new Date(),
      items: r.items,
      returnQtyByItemId: {},
      overdueFee: r.totalOverdueFee,
      damageFee: r.totalDamageFee,
      alreadyPaid: r.totalPaid,
    });
    const hasHourly = r.items.some((i) => i.snapshot.mode === 'hourly');
    const elapsedLabel = hasHourly
      ? `${calc.elapsedHours}${lang === 'ta' ? 'ம' : 'h'}`
      : `${calc.elapsedDays}${lang === 'ta' ? 'நா' : 'd'}`;
    return {
      total: Math.max(r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee, calc.autoRent + r.totalOverdueFee + r.totalDamageFee),
      elapsedLabel,
    };
  };

  const totalAmount = useMemo(
    () => filtered.reduce((sum, r) => sum + getLiveOrderTotal(r).total, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filtered, lang]
  );

  const periodLabels: Record<OrderPeriod, string> =
    lang === 'ta'
      ? { today: 'இன்று', weekly: 'வாரம்', monthly: 'மாதம்', custom: 'தனிப்பயன்' }
      : { today: 'Today', weekly: 'Weekly', monthly: 'Monthly', custom: 'Custom' };

  return (
    <div className="p-4 pb-24 space-y-3">
      {/* Period Selector */}
      <div className="grid grid-cols-4 gap-1 rounded-2xl bg-slate-200 p-1 text-xs font-bold">
        {(['today', 'weekly', 'monthly', 'custom'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPeriod(p)}
            className={`rounded-xl py-2 transition-colors ${
              period === p ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600'
            }`}
          >
            {periodLabels[p]}
          </button>
        ))}
      </div>

      {/* Custom Date Range Pickers */}
      {period === 'custom' && (
        <div className="grid grid-cols-2 gap-2 rounded-2xl bg-white border border-slate-200 p-3 shadow-sm">
          <label className="text-[11px] font-semibold text-slate-600 space-y-1">
            <span>{lang === 'ta' ? 'தொடக்க தேதி' : 'From Date'}</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
            />
          </label>
          <label className="text-[11px] font-semibold text-slate-600 space-y-1">
            <span>{lang === 'ta' ? 'முடிவு தேதி' : 'To Date'}</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold"
            />
          </label>
        </div>
      )}

      {/* Summary strip */}
      <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-3 py-2 flex items-center justify-between gap-2 text-xs font-bold text-indigo-900">
        <span>
          {t.orders}: {filtered.length}
        </span>
        <span>
          {lang === 'ta' ? 'மொத்தம்' : 'Total'}: ₹{totalAmount.toFixed(0)}
        </span>
      </div>

      {/* Column visibility picker */}
      {viewMode === 'table' && showColPicker && (
        <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm space-y-2">
          <div className="text-[11px] font-bold text-slate-600">
            {lang === 'ta' ? 'நெடுவரிசைகளைத் தேர்ந்தெடுக்கவும்' : 'Show / Hide Columns'}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {columnDefs.map((col) => {
              const checked = hasCol(col.key);
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => toggleColumn(col.key)}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition-colors ${
                    checked
                      ? 'bg-emerald-700 border-emerald-700 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-500'
                  }`}
                >
                  {col.label}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Orders List / Table */}
      {filtered.length === 0 ? (
        <div className="p-8 text-center text-sm font-semibold text-slate-500">
          {lang === 'ta'
            ? 'இந்தக் காலத்தில் ஆர்டர்கள் இல்லை.'
            : 'No orders found for this period.'}
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
          <table className="w-full border-collapse text-xs text-left">
            <thead className="bg-slate-100 text-slate-700 uppercase tracking-wide text-[10px]">
              <tr>
                {columnDefs.map((col) =>
                  hasCol(col.key) ? (
                    <th
                      key={col.key}
                      className={`border-b border-r last:border-r-0 border-slate-200 px-2.5 py-2 font-bold whitespace-nowrap ${
                        col.key === 'amount' || col.key === 'paid'
                          ? 'text-right'
                          : col.key === 'action'
                          ? 'text-center'
                          : ''
                      }`}
                    >
                      {col.label}
                    </th>
                  ) : null
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((r, idx) => {
                const isOverdue =
                  r.status !== 'returned' &&
                  r.status !== 'cancelled' &&
                  Date.parse(r.expectedReturnAt) < Date.now();
                const canReturn = r.status !== 'returned' && r.status !== 'cancelled';
                const orderTotal =
                  r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee;
                const itemsLabel = r.items
                  .map((item) => {
                    const meta = products.find((p) => p.id === item.productId);
                    const name =
                      lang === 'ta' ? item.productNameTa : (meta?.nameEn ?? item.productNameTa);
                    return `${name} × ${item.qtyRented}`;
                  })
                  .join(', ');

                return (
                  <tr key={r.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                    {hasCol('customer') && (
                      <td className="border-r last:border-r-0 border-slate-200 px-2.5 py-2 font-semibold text-slate-900 whitespace-nowrap">
                        {r.customerName}
                      </td>
                    )}
                    {hasCol('phone') && (
                      <td className="border-r last:border-r-0 border-slate-200 px-2.5 py-2 text-slate-600 whitespace-nowrap">
                        {r.customerPhone || '—'}
                      </td>
                    )}
                    {hasCol('item') && (
                      <td className="border-r last:border-r-0 border-slate-200 px-2.5 py-2 text-slate-700">
                        {itemsLabel || '—'}
                      </td>
                    )}
                    {hasCol('date') && (
                      <td className="border-r last:border-r-0 border-slate-200 px-2.5 py-2 text-slate-600 whitespace-nowrap">
                        {new Date(r.startAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
                      </td>
                    )}
                    {hasCol('status') && (
                      <td className="border-r last:border-r-0 border-slate-200 px-2.5 py-2 whitespace-nowrap">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isOverdue
                              ? 'bg-red-100 text-red-700'
                              : r.status === 'returned'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.status === 'partial_return'
                              ? 'bg-blue-100 text-blue-700'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {isOverdue ? t.overdueBadge : r.status}
                        </span>
                      </td>
                    )}
                    {hasCol('amount') && (
                      <td className="border-r last:border-r-0 border-slate-200 px-2.5 py-2 text-right font-bold text-slate-900 whitespace-nowrap">
                        ₹{orderTotal.toFixed(0)}
                      </td>
                    )}
                    {hasCol('paid') && (
                      <td className="border-r last:border-r-0 border-slate-200 px-2.5 py-2 text-right text-slate-600 whitespace-nowrap">
                        ₹{r.totalPaid.toFixed(0)}
                      </td>
                    )}
                    {hasCol('action') && (
                      <td className="px-2.5 py-2 text-center whitespace-nowrap">
                        {canReturn ? (
                          <button
                            type="button"
                            onClick={() => onSelectReturn(r.id)}
                            className="rounded-lg bg-blue-700 px-2 py-1 text-[10px] font-bold text-white active:bg-blue-800"
                          >
                            {t.returnItem}
                          </button>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden divide-y divide-slate-200">
          {filtered.map((r) => {
            const isOverdue =
              r.status !== 'returned' &&
              r.status !== 'cancelled' &&
              Date.parse(r.expectedReturnAt) < Date.now();
            const { total: orderTotal, elapsedLabel } = getLiveOrderTotal(r);
            const itemsSummary = r.items
              .map((item) => {
                const meta = products.find((p) => p.id === item.productId);
                const name =
                  lang === 'ta' ? item.productNameTa : (meta?.nameEn ?? item.productNameTa);
                return `${name} ×${item.qtyRented}`;
              })
              .join(', ');

            return (
              <div
                key={r.id}
                className={`px-3 py-2 flex items-center gap-2.5 ${
                  isOverdue ? 'bg-red-50/40' : ''
                }`}
              >
                <div className="shrink-0">
                  {r.syncStatus === 'synced' ? (
                    <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <CloudOff className="w-3.5 h-3.5 text-amber-600" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-bold text-xs text-slate-900 truncate">
                      {r.customerName}
                    </span>
                    {r.customerPhone && (
                      <span className="text-[10px] text-slate-400 truncate">
                        {r.customerPhone}
                      </span>
                    )}
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-0.5 text-[9px] font-bold uppercase leading-none ${
                        isOverdue
                          ? 'bg-red-100 text-red-700'
                          : r.status === 'returned'
                          ? 'bg-emerald-100 text-emerald-800'
                          : r.status === 'partial_return'
                          ? 'bg-blue-100 text-blue-700'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {isOverdue ? t.overdueBadge : r.status}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-500 truncate mt-0.5">
                    {itemsSummary || '—'} ·{' '}
                    {new Date(r.startAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
                      day: '2-digit',
                      month: '2-digit',
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <div className="text-xs font-extrabold text-slate-900">
                    ₹{orderTotal.toFixed(0)}
                    {elapsedLabel && (
                      <span className="ml-1 text-[10px] font-semibold text-amber-700">
                        ({elapsedLabel})
                      </span>
                    )}
                  </div>
                  {r.totalPaid > 0 && (
                    <div className="text-[10px] font-semibold text-emerald-700">
                      {lang === 'ta' ? 'பெற்றது' : 'Paid'} ₹{r.totalPaid.toFixed(0)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
