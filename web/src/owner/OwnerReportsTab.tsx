import React, { useMemo, useState } from 'react';
import {
  TrendingUp,
  X,
} from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
import { calculateReturnAmount } from '../core/returnCalculator';
import { getOwnerStrings } from './ownerI18n';

export type ReportPeriod = 'daily' | 'weekly' | 'monthly';
type BreakdownView = 'branch' | 'staff' | 'item' | 'insights';
type KpiDetailKey = 'rented' | 'returned' | 'earned' | 'pending' | null;

const MS_PER_DAY = 24 * 3600_000;

function periodStartMs(period: ReportPeriod, now: Date): number {
  if (period === 'daily') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  const days = period === 'weekly' ? 7 : 30;
  return now.getTime() - days * MS_PER_DAY;
}

interface Props {
  period: ReportPeriod;
  branchFilter: string;
  staffFilterProp?: string;
  itemFilterProp?: string;
  section?: 'overview' | 'orders';
}

export const OwnerReportsTab: React.FC<Props> = ({
  period,
  branchFilter,
  staffFilterProp,
  itemFilterProp,
  section = 'overview',
}) => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).reports;
  const { branches, products, rentals, returns, payments, userPermissions } = useRentalStore();

  const resolveBranchName = (branchId: string): string => {
    const found = branches.find((b) => b.id === branchId)?.name;
    if (found) return found;
    return lang === 'ta' ? 'முதன்மை கிளை' : 'Main Branch';
  };

  const resolveStaffName = (staffId: string): string => {
    const found = userPermissions.find((u) => u.userId === staffId)?.name;
    if (found) return found;
    if (staffId === 'usr_owner_001') return lang === 'ta' ? 'உரிமையாளர்' : 'Owner';
    return lang === 'ta' ? 'பணியாளர்' : 'Shop Staff';
  };

  const [view] = useState<BreakdownView>('branch');
  const [detailKey, setDetailKey] = useState<KpiDetailKey>(null);
  const [internalStaffFilter, setInternalStaffFilter] = useState<string>('ALL');
  const [internalItemFilter, setInternalItemFilter] = useState<string>('ALL');
  const staffFilter = staffFilterProp ?? internalStaffFilter;
  const itemFilter = itemFilterProp ?? internalItemFilter;
  const setStaffFilter = setInternalStaffFilter;
  const setItemFilter = setInternalItemFilter;

  const report = useMemo(() => {
    const now = new Date();
    const startMs = periodStartMs(period, now);
    const inBranch = (bId: string) => branchFilter === 'ALL' || bId === branchFilter;
    const inStaff = (sId: string) => staffFilter === 'ALL' || sId === staffFilter;
    const inItem = (rItems: typeof rentals[number]['items']) =>
      itemFilter === 'ALL' || rItems.some((it) => it.productId === itemFilter);

    const pRentals = rentals.filter(
      (r) =>
        inBranch(r.branchId) &&
        inStaff(r.staffId) &&
        inItem(r.items) &&
        Date.parse(r.startAt) >= startMs
    );
    const rentalBranchById = new Map(rentals.map((r) => [r.id, r.branchId]));
    const pReturns = returns.filter((r) => {
      const bId = rentalBranchById.get(r.rentalId);
      return (!bId || inBranch(bId)) && Date.parse(r.returnedAt) >= startMs;
    });
    const pPayments = payments.filter(
      (p) => inBranch(p.branchId) && Date.parse(p.paidAt) >= startMs
    );

    const cashIn = pPayments
      .filter((p) => p.direction === 'in' && p.method === 'cash')
      .reduce((sum, p) => sum + p.amount, 0);
    const upiIn = pPayments
      .filter((p) => p.direction === 'in' && p.method === 'upi')
      .reduce((sum, p) => sum + p.amount, 0);
    const refunds = pPayments
      .filter((p) => p.direction === 'refund')
      .reduce((sum, p) => sum + p.amount, 0);
    const netEarned = cashIn + upiIn - refunds;

    // Live Pending to Return & Pending Due calculated from borrowed time (`startAt`) to NOW
    const pendingRows = pRentals
      .filter((r) => r.status !== 'returned' && r.status !== 'cancelled')
      .map((r) => {
        const calc = calculateReturnAmount({
          startAtIso: r.startAt,
          returnNow: now,
          items: r.items,
          returnQtyByItemId: {},
          overdueFee: r.totalOverdueFee,
          damageFee: r.totalDamageFee,
          alreadyPaid: r.totalPaid,
        });
        const remainingUnits = r.items.reduce(
          (s, item) => s + Math.max(0, item.qtyRented - item.qtyReturned),
          0
        );
        return {
          rental: r,
          due: calc.balanceDue,
          autoRent: calc.autoRent,
          elapsedDays: calc.elapsedDays,
          elapsedHours: calc.elapsedHours,
          remainingUnits,
          isOverdue: Date.parse(r.expectedReturnAt) < now.getTime(),
        };
      })
      .sort((a, b) => b.due - a.due);

    const pendingBalance = pendingRows.reduce((sum, row) => sum + row.due, 0);
    const pendingReturnOrders = pendingRows.length;
    const pendingReturnUnits = pendingRows.reduce((sum, row) => sum + row.remainingUnits, 0);

    const overdueCount = pRentals.filter(
      (r) =>
        r.status !== 'returned' &&
        r.status !== 'cancelled' &&
        Date.parse(r.expectedReturnAt) < now.getTime()
    ).length;

    const totalExpected = pRentals.reduce((sum, r) => sum + r.totalExpectedAmount, 0);
    const avgOrder = pRentals.length > 0 ? Math.round(totalExpected / pRentals.length) : 0;

    // Branch-wise breakdown
    const branchMap = new Map<
      string,
      { id: string; name: string; rented: number; returned: number; earned: number; overdue: number }
    >();
    const ensureBranch = (branchId: string) => {
      if (!branchMap.has(branchId)) {
        branchMap.set(branchId, {
          id: branchId,
          name: resolveBranchName(branchId),
          rented: 0,
          returned: 0,
          earned: 0,
          overdue: 0,
        });
      }
      return branchMap.get(branchId)!;
    };

    for (const r of pRentals) {
      const row = ensureBranch(r.branchId);
      row.rented += 1;
      if (r.status === 'returned') row.returned += 1;
      if (
        r.status !== 'returned' &&
        r.status !== 'cancelled' &&
        Date.parse(r.expectedReturnAt) < now.getTime()
      ) {
        row.overdue += 1;
      }
    }
    for (const p of pPayments) {
      const row = ensureBranch(p.branchId);
      row.earned += p.direction === 'in' ? p.amount : -p.amount;
    }

    // Staff-wise breakdown
    const staffMap = new Map<
      string,
      { id: string; name: string; rented: number; returned: number; earned: number }
    >();
    const ensureStaff = (staffId: string) => {
      if (!staffMap.has(staffId)) {
        staffMap.set(staffId, {
          id: staffId,
          name: resolveStaffName(staffId),
          rented: 0,
          returned: 0,
          earned: 0,
        });
      }
      return staffMap.get(staffId)!;
    };

    for (const r of pRentals) {
      const row = ensureStaff(r.staffId);
      row.rented += 1;
      if (r.status === 'returned') row.returned += 1;
    }
    for (const p of pPayments) {
      const row = ensureStaff(p.staffId);
      row.earned += p.direction === 'in' ? p.amount : -p.amount;
    }

    // Item-wise breakdown
    const itemMap = new Map<
      string,
      { id: string; name: string; rentedQty: number; returnedQty: number; damagedQty: number }
    >();
    for (const r of pRentals) {
      for (const item of r.items) {
        if (!itemMap.has(item.productId)) {
          const meta = products.find((p) => p.id === item.productId);
          itemMap.set(item.productId, {
            id: item.productId,
            name: lang === 'ta' ? item.productNameTa : (meta?.nameEn ?? item.productNameTa),
            rentedQty: 0,
            returnedQty: 0,
            damagedQty: 0,
          });
        }
        const row = itemMap.get(item.productId)!;
        row.rentedQty += item.qtyRented;
        row.returnedQty += item.qtyReturned;
        row.damagedQty += item.qtyDamaged;
      }
    }

    const branchRows = Array.from(branchMap.values()).sort((a, b) => b.earned - a.earned);
    const staffRows = Array.from(staffMap.values()).sort((a, b) => b.earned - a.earned);
    const itemRows = Array.from(itemMap.values()).sort((a, b) => b.rentedQty - a.rentedQty);

    const totalIn = cashIn + upiIn;
    const cashPct = totalIn > 0 ? Math.round((cashIn / totalIn) * 100) : 0;
    const upiPct = totalIn > 0 ? 100 - cashPct : 0;
    const totalReturnedUnits = itemRows.reduce((s, x) => s + x.returnedQty, 0);
    const totalDamagedUnits = itemRows.reduce((s, x) => s + x.damagedQty, 0);
    const damagePct =
      totalReturnedUnits > 0 ? Math.round((totalDamagedUnits / totalReturnedUnits) * 100) : 0;

    const topUtilized = products
      .filter((p) => p.preallocatedQty > 0)
      .map((p) => ({
        name: lang === 'ta' ? p.nameTa : p.nameEn,
        pct: Math.round((p.usedQty / p.preallocatedQty) * 100),
      }))
      .sort((a, b) => b.pct - a.pct)[0];

    const activeRentalsAll = rentals.filter(
      (r) => inBranch(r.branchId) && r.status !== 'returned' && r.status !== 'cancelled'
    );
    const activeCount = activeRentalsAll.length;
    const totalAllocatedUnits = products
      .filter((p) => p.isActive !== false)
      .reduce((sum, p) => sum + p.preallocatedQty, 0);
    const totalProductUsedUnits = products
      .filter((p) => p.isActive !== false)
      .reduce((sum, p) => sum + p.usedQty, 0);
    // Use live unreturned units when synced rentals are ahead of local product.usedQty
    const totalUsedUnits = Math.max(totalProductUsedUnits, pendingReturnUnits);
    const utilizationPct =
      totalAllocatedUnits > 0 ? Math.round((totalUsedUnits / totalAllocatedUnits) * 100) : 0;

    return {
      pRentals,
      pReturns,
      pPayments,
      activeCount,
      pendingReturnOrders,
      pendingReturnUnits,
      totalAllocatedUnits,
      totalUsedUnits,
      utilizationPct,
      pendingRows,
      rentedCount: pRentals.length,
      returnedCount: pReturns.length,
      cashIn,
      upiIn,
      refunds,
      netEarned,
      pendingBalance,
      overdueCount,
      avgOrder,
      branchRows,
      staffRows,
      itemRows,
      cashPct,
      upiPct,
      damagePct,
      topUtilized,
    };
  }, [period, branchFilter, staffFilter, itemFilter, branches, products, rentals, returns, payments, userPermissions, lang]);

  return (
    <div className="space-y-2.5">
      {/* Compact 2-column 6-card Owner KPI grid (Overview only) */}
      {section === 'overview' && (
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setDetailKey('earned')}
          className="min-w-0 text-left rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm hover:border-emerald-400 active:scale-[0.98] transition-all cursor-pointer select-none"
        >
          <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">{s.earned}</div>
          <div className="mt-0.5 text-lg font-extrabold text-emerald-700 leading-tight">
            ₹{report.netEarned.toFixed(0)}
          </div>
          <div className="text-[10px] text-slate-500 truncate mt-0.5">
            {s.cash} ₹{report.cashIn.toFixed(0)} · {s.upi} ₹{report.upiIn.toFixed(0)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDetailKey('pending')}
          className="min-w-0 text-left rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm hover:border-amber-400 active:scale-[0.98] transition-all cursor-pointer select-none"
        >
          <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">{s.pendingBalance}</div>
          <div className="mt-0.5 text-lg font-extrabold text-amber-700 leading-tight">
            ₹{report.pendingBalance.toFixed(0)}
          </div>
          <div className="text-[10px] text-red-600 font-semibold truncate mt-0.5">
            {report.overdueCount} {s.overdue}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDetailKey('rented')}
          className="min-w-0 text-left rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm hover:border-slate-400 active:scale-[0.98] transition-all cursor-pointer select-none"
        >
          <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">{s.rented}</div>
          <div className="mt-0.5 text-lg font-extrabold text-slate-900 leading-tight">{report.rentedCount}</div>
          <div className="text-[10px] text-slate-500 truncate mt-0.5">
            {s.avgOrder}: ₹{report.avgOrder}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDetailKey('returned')}
          className="min-w-0 text-left rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm hover:border-blue-400 active:scale-[0.98] transition-all cursor-pointer select-none"
        >
          <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">{s.returned}</div>
          <div className="mt-0.5 text-lg font-extrabold text-blue-700 leading-tight">{report.returnedCount}</div>
          <div className="text-[10px] text-slate-500 truncate mt-0.5">
            {lang === 'ta' ? `நடப்பில்: ${report.activeCount}` : `Active out: ${report.activeCount}`}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setDetailKey('pending')}
          className="min-w-0 text-left rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm hover:border-indigo-400 active:scale-[0.98] transition-all cursor-pointer select-none"
        >
          <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">
            {lang === 'ta' ? 'திரும்ப வர வேண்டியவை' : 'Pending to Return'}
          </div>
          <div className="mt-0.5 text-lg font-extrabold text-indigo-700 leading-tight">
            {report.pendingReturnOrders}
          </div>
          <div className="text-[10px] text-slate-500 truncate mt-0.5">
            {report.pendingReturnUnits} {s.itemsSold}
          </div>
        </button>

        <div className="min-w-0 rounded-xl bg-white border border-slate-200 p-2.5 shadow-sm">
          <div className="text-[11px] font-medium text-slate-500 leading-tight truncate">
            {lang === 'ta' ? 'கையிருப்பு பயன்பாடு' : 'Stock In Use'}
          </div>
          <div className="mt-0.5 text-lg font-extrabold text-teal-700 leading-tight">
            {report.utilizationPct}%
          </div>
          <div className="text-[10px] text-slate-500 truncate mt-0.5">
            {report.totalUsedUnits} / {report.totalAllocatedUnits} {s.itemsSold}
          </div>
        </div>
      </div>
      )}

      {/* KPI Drill-down Details Modal */}
      {detailKey && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-3"
          onClick={() => setDetailKey(null)}
        >
          <div
            className="w-full max-w-[420px] max-h-[82vh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-3.5 py-2.5 bg-slate-900 text-white flex items-center justify-between">
              <div className="font-bold text-sm">
                {detailKey === 'rented' && `${s.rented} (${report.rentedCount})`}
                {detailKey === 'returned' && `${s.returned} (${report.returnedCount})`}
                {detailKey === 'earned' && `${s.earned} (₹${report.netEarned.toFixed(0)})`}
                {detailKey === 'pending' && `${s.pendingBalance} (₹${report.pendingBalance.toFixed(0)})`}
              </div>
              <button
                type="button"
                onClick={() => setDetailKey(null)}
                className="rounded-lg p-1 hover:bg-white/20"
                aria-label="Close details"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 overflow-y-auto space-y-2 text-xs">
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-1 text-slate-700">
                {detailKey === 'rented' && (
                  <>
                    <div className="font-bold text-slate-900">
                      {lang === 'ta' ? 'இது என்ன?' : 'What is this?'}
                    </div>
                    <p>
                      {lang === 'ta'
                        ? 'தேர்ந்தெடுத்த காலத்தில் வழங்கப்பட்ட மொத்த வாடகை ஆர்டர்கள்.'
                        : 'Total rental orders created in the selected period.'}
                    </p>
                    <p className="text-slate-500">
                      {lang === 'ta'
                        ? `ஏன் முக்கியம்: சராசரி ஆர்டர் மதிப்பு ₹${report.avgOrder}.`
                        : `Why it matters: Shows demand trend. Average order value is ₹${report.avgOrder}.`}
                    </p>
                  </>
                )}
                {detailKey === 'returned' && (
                  <>
                    <div className="font-bold text-slate-900">
                      {lang === 'ta' ? 'இது என்ன?' : 'What is this?'}
                    </div>
                    <p>
                      {lang === 'ta'
                        ? 'தேர்ந்தெடுத்த காலத்தில் பதிவு செய்யப்பட்ட திரும்பப் பெறுதல் (முழு / பாதி) நிகழ்வுகள்.'
                        : 'All return events (full or partial) recorded during the selected period.'}
                    </p>
                    <p className="text-slate-500">
                      {lang === 'ta'
                        ? `ஏன் முக்கியம்: ${report.overdueCount} வாடகைகள் தாமதமாக உள்ளன.`
                        : `Why it matters: Helps track stock turnover and spot delays (${report.overdueCount} overdue).`}
                    </p>
                  </>
                )}
                {detailKey === 'earned' && (
                  <>
                    <div className="font-bold text-slate-900">
                      {lang === 'ta' ? 'இது என்ன?' : 'What is this?'}
                    </div>
                    <p>
                      {lang === 'ta'
                        ? `நிகர வருமானம் = ரொக்கம் (₹${report.cashIn.toFixed(0)}) + UPI (₹${report.upiIn.toFixed(0)}) − திரும்பக் கொடுத்த பணம் (₹${report.refunds.toFixed(0)}).`
                        : `Net Earned = Cash (₹${report.cashIn.toFixed(0)}) + UPI (₹${report.upiIn.toFixed(0)}) − Refunds (₹${report.refunds.toFixed(0)}).`}
                    </p>
                    <p className="text-slate-500">
                      {lang === 'ta'
                        ? 'ஏன் முக்கியம்: உங்கள் கையில் உண்மையாக வந்த பண வரவைக் காட்டுகிறது.'
                        : 'Why it matters: Actual cash/UPI collected (excludes unpaid credit).'}
                    </p>
                  </>
                )}
                {detailKey === 'pending' && (
                  <>
                    <div className="font-bold text-slate-900">
                      {lang === 'ta' ? 'இது என்ன?' : 'What is this?'}
                    </div>
                    <p>
                      {lang === 'ta'
                        ? 'பாக்கி தொகை = வாடகை வாங்கிய நேரத்திலிருந்து இப்போது வரை கணக்கிட்ட வாடகை + தாமதம் + சேதம் − ஏற்கனவே செலுத்திய பணம்.'
                        : 'Pending Due = live accrued rent (from borrowed time to now) + Overdue + Damage Fees − Already Paid.'}
                    </p>
                    <p className="text-slate-500">
                      {lang === 'ta'
                        ? 'ஏன் முக்கியம்: வாடிக்கையாளர்களிடம் இருந்து வசூலிக்க வேண்டிய பணம்.'
                        : 'Why it matters: Revenue waiting to be collected when items return.'}
                    </p>
                  </>
                )}
              </div>

              {/* Record-level breakdown */}
              {detailKey === 'rented' && (
                <div className="space-y-2">
                  {report.pRentals.length === 0 ? (
                    <p className="text-slate-500">{s.noData}</p>
                  ) : (
                    report.pRentals.map((r) => (
                      <div key={r.id} className="rounded-xl border border-slate-200 p-2.5 flex justify-between gap-2">
                        <div>
                          <div className="font-bold text-slate-900">{r.customerName}</div>
                          <div className="text-slate-500">
                            {new Date(r.startAt).toLocaleString()} · {r.status}
                          </div>
                        </div>
                        <div className="font-bold text-slate-900">₹{r.totalExpectedAmount.toFixed(0)}</div>
                      </div>
                    ))
                  )}
                </div>
              )}

              {detailKey === 'returned' && (
                <div className="space-y-2">
                  {report.pReturns.length === 0 ? (
                    <p className="text-slate-500">{s.noData}</p>
                  ) : (
                    report.pReturns.map((ret) => {
                      const ord = rentals.find((x) => x.id === ret.rentalId);
                      return (
                        <div key={ret.id} className="rounded-xl border border-slate-200 p-2.5 flex justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">
                              {ord?.customerName ?? ret.rentalId}
                            </div>
                            <div className="text-slate-500">
                              Qty: {ret.qtyReturned} · {s.damaged}: {ret.qtyDamaged} ·{' '}
                              {new Date(ret.returnedAt).toLocaleString()}
                            </div>
                          </div>
                          <div className="font-bold text-blue-700">
                            Fees ₹{(ret.overdueFee + ret.damageFee).toFixed(0)}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {detailKey === 'earned' && (
                <div className="space-y-2">
                  {report.pPayments.length === 0 ? (
                    <p className="text-slate-500">{s.noData}</p>
                  ) : (
                    report.pPayments.map((pay) => {
                      const ord = rentals.find((x) => x.id === pay.rentalId);
                      return (
                        <div key={pay.id} className="rounded-xl border border-slate-200 p-2.5 flex justify-between gap-2">
                          <div>
                            <div className="font-bold text-slate-900">
                              {ord?.customerName ?? pay.rentalId} ({pay.method.toUpperCase()})
                            </div>
                            <div className="text-slate-500">
                              {pay.direction === 'in' ? 'Received' : 'Refund'} ·{' '}
                              {new Date(pay.paidAt).toLocaleString()}
                            </div>
                          </div>
                          <div
                            className={`font-bold ${
                              pay.direction === 'in' ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {pay.direction === 'in' ? '+' : '-'}₹{pay.amount.toFixed(0)}
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {detailKey === 'pending' && (
                <div className="space-y-2">
                  {report.pendingRows.length === 0 ? (
                    <p className="text-slate-500">{s.noData}</p>
                  ) : (
                    report.pendingRows.map(({ rental: r, due, autoRent, elapsedDays, elapsedHours, remainingUnits, isOverdue }) => (
                      <div
                        key={r.id}
                        className={`rounded-xl border p-2.5 flex justify-between gap-2 ${
                          isOverdue ? 'border-red-200 bg-red-50' : 'border-slate-200'
                        }`}
                      >
                        <div>
                          <div className="font-bold text-slate-900">
                            {r.customerName}
                            {isOverdue && (
                              <span className="ml-1.5 text-[10px] font-bold text-red-700 uppercase">
                                {s.overdue}
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500">
                            {remainingUnits} {s.itemsSold} · {elapsedDays}d / {elapsedHours}h · Rent ₹{autoRent} · Paid ₹{r.totalPaid.toFixed(0)}
                          </div>
                        </div>
                        <div className="font-extrabold text-amber-800">₹{due.toFixed(0)}</div>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Breakdown tables (Orders tab only) — controlled by the top filter dropdowns */}
      {section === 'orders' && (
      <>

      {/* Branch-wise (Excel-like table) */}
      {view === 'branch' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="text-xs font-bold text-slate-700">
            {s.viewBranch} ({report.pRentals.length})
          </div>

          {report.pRentals.length === 0 ? (
            <p className="text-xs text-slate-500">{s.noData}</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[680px] border-collapse text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase tracking-wide text-[11px]">
                  <tr>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'கிளை பெயர்' : 'Branch Name'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'பொருள்' : 'Item'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer Name'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'தேதி / நேரம்' : 'Date Time'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'நிலை' : 'Status'}
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2 font-bold text-right">
                      {lang === 'ta' ? 'தொகை' : 'Amount'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {report.pRentals
                    .filter((r) => branchFilter === 'ALL' || r.branchId === branchFilter)
                    .map((r, idx) => {
                      const branchName = resolveBranchName(r.branchId);
                      const itemsLabel = r.items
                        .map((item) => {
                          const meta = products.find((p) => p.id === item.productId);
                          const name =
                            lang === 'ta' ? item.productNameTa : (meta?.nameEn ?? item.productNameTa);
                          return `${name} × ${item.qtyRented}`;
                        })
                        .join(', ');
                      const isOverdue =
                        r.status !== 'returned' &&
                        r.status !== 'cancelled' &&
                        Date.parse(r.expectedReturnAt) < Date.now();
                      const displayStatus = isOverdue ? 'overdue' : r.status;
                      const amount =
                        r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee;

                      return (
                        <tr
                          key={r.id}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                        >
                          <td className="border-r border-slate-200 px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">
                            {branchName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-700">
                            {itemsLabel || '—'}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                            {r.customerName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-600 whitespace-nowrap">
                            {new Date(r.startAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                displayStatus === 'overdue'
                                  ? 'bg-red-100 text-red-700'
                                  : displayStatus === 'returned'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : displayStatus === 'partial_return'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {displayStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-900 text-right whitespace-nowrap">
                            ₹{amount.toFixed(0)}
                          </td>
                        </tr>
                      );
                    })}
                </tbody>
                <tfoot className="bg-slate-100 font-extrabold text-slate-900 border-t border-slate-300">
                  <tr>
                    <td colSpan={5} className="px-3 py-2 text-right">
                      {lang === 'ta' ? 'மொத்தம்' : 'Total'}
                    </td>
                    <td className="px-3 py-2 text-right text-emerald-800 whitespace-nowrap">
                      ₹
                      {report.pRentals
                        .filter((r) => branchFilter === 'ALL' || r.branchId === branchFilter)
                        .reduce(
                          (sum, r) =>
                            sum + r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee,
                          0
                        )
                        .toFixed(0)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Staff-wise (Excel-like table) */}
      {view === 'staff' && (() => {
        const filtered = report.pRentals.filter(
          (r) => staffFilter === 'ALL' || r.staffId === staffFilter
        );
        const totalAmt = filtered.reduce(
          (sum, r) => sum + r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee,
          0
        );
        return (
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-700">
                {s.viewStaff} ({filtered.length})
              </div>
              <select
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">{lang === 'ta' ? 'அனைத்து பணியாளர்கள்' : 'All Staff'}</option>
                {userPermissions.map((u) => (
                  <option key={u.userId} value={u.userId}>
                    {u.name}
                  </option>
                ))}
              </select>
            </div>

            {filtered.length === 0 ? (
              <p className="text-xs text-slate-500">{s.noData}</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[740px] border-collapse text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 uppercase tracking-wide text-[11px]">
                    <tr>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'பணியாளர்' : 'Staff Name'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'கிளை' : 'Branch'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'பொருள்' : 'Item'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer Name'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'தேதி / நேரம்' : 'Date Time'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'நிலை' : 'Status'}
                      </th>
                      <th className="border-b border-slate-200 px-3 py-2 font-bold text-right">
                        {lang === 'ta' ? 'தொகை' : 'Amount'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {filtered.map((r, idx) => {
                      const staffName = resolveStaffName(r.staffId);
                      const branchName = resolveBranchName(r.branchId);
                      const itemsLabel = r.items
                        .map((item) => {
                          const meta = products.find((p) => p.id === item.productId);
                          const name =
                            lang === 'ta' ? item.productNameTa : (meta?.nameEn ?? item.productNameTa);
                          return `${name} × ${item.qtyRented}`;
                        })
                        .join(', ');
                      const isOverdue =
                        r.status !== 'returned' &&
                        r.status !== 'cancelled' &&
                        Date.parse(r.expectedReturnAt) < Date.now();
                      const displayStatus = isOverdue ? 'overdue' : r.status;
                      const amount =
                        r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee;

                      return (
                        <tr key={r.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                          <td className="border-r border-slate-200 px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">
                            {staffName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-700 whitespace-nowrap">
                            {branchName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-700">
                            {itemsLabel || '—'}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                            {r.customerName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-600 whitespace-nowrap">
                            {new Date(r.startAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                displayStatus === 'overdue'
                                  ? 'bg-red-100 text-red-700'
                                  : displayStatus === 'returned'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : displayStatus === 'partial_return'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {displayStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2 font-bold text-slate-900 text-right whitespace-nowrap">
                            ₹{amount.toFixed(0)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100 font-extrabold text-slate-900 border-t border-slate-300">
                    <tr>
                      <td colSpan={6} className="px-3 py-2 text-right">
                        {lang === 'ta' ? 'மொத்தம்' : 'Total'}
                      </td>
                      <td className="px-3 py-2 text-right text-emerald-800 whitespace-nowrap">
                        ₹{totalAmt.toFixed(0)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* Item-wise (Excel-like table) */}
      {view === 'item' && (() => {
        const flatRows = report.pRentals.flatMap((r) =>
          r.items
            .filter((item) => itemFilter === 'ALL' || item.productId === itemFilter)
            .map((item) => ({ rental: r, item }))
        );
        const totalQty = flatRows.reduce((sum, x) => sum + x.item.qtyRented, 0);
        const totalReturned = flatRows.reduce((sum, x) => sum + x.item.qtyReturned, 0);
        const totalDamaged = flatRows.reduce((sum, x) => sum + x.item.qtyDamaged, 0);

        return (
          <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-700">
                {s.viewItem} ({flatRows.length})
              </div>
              <select
                value={itemFilter}
                onChange={(e) => setItemFilter(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
              >
                <option value="ALL">{lang === 'ta' ? 'அனைத்து பொருட்கள்' : 'All Items'}</option>
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {lang === 'ta' ? p.nameTa : p.nameEn}
                  </option>
                ))}
              </select>
            </div>

            {flatRows.length === 0 ? (
              <p className="text-xs text-slate-500">{s.noData}</p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[780px] border-collapse text-xs text-left">
                  <thead className="bg-slate-100 text-slate-700 uppercase tracking-wide text-[11px]">
                    <tr>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'பொருள்' : 'Item'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'கிளை' : 'Branch'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer Name'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold text-right">
                        {lang === 'ta' ? 'வாடகை' : 'Rented'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold text-right">
                        {lang === 'ta' ? 'திரும்பியது' : 'Returned'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold text-right">
                        {lang === 'ta' ? 'சேதம்' : 'Damaged'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'தேதி / நேரம்' : 'Date Time'}
                      </th>
                      <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                        {lang === 'ta' ? 'நிலை' : 'Status'}
                      </th>
                      <th className="border-b border-slate-200 px-3 py-2 font-bold text-right">
                        {lang === 'ta' ? 'விகிதம்' : 'Rate'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {flatRows.map(({ rental: r, item }, idx) => {
                      const meta = products.find((p) => p.id === item.productId);
                      const itemName =
                        lang === 'ta' ? item.productNameTa : (meta?.nameEn ?? item.productNameTa);
                      const branchName = resolveBranchName(r.branchId);
                      const isOverdue =
                        r.status !== 'returned' &&
                        r.status !== 'cancelled' &&
                        Date.parse(r.expectedReturnAt) < Date.now();
                      const displayStatus = isOverdue ? 'overdue' : r.status;

                      return (
                        <tr
                          key={`${r.id}_${item.id}`}
                          className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}
                        >
                          <td className="border-r border-slate-200 px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">
                            {itemName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-700 whitespace-nowrap">
                            {branchName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                            {r.customerName}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-right font-bold text-slate-900">
                            {item.qtyRented}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-right font-semibold text-blue-700">
                            {item.qtyReturned}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-right font-semibold text-red-600">
                            {item.qtyDamaged}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 text-slate-600 whitespace-nowrap">
                            {new Date(r.startAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
                          </td>
                          <td className="border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                            <span
                              className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                displayStatus === 'overdue'
                                  ? 'bg-red-100 text-red-700'
                                  : displayStatus === 'returned'
                                  ? 'bg-emerald-100 text-emerald-800'
                                  : displayStatus === 'partial_return'
                                  ? 'bg-blue-100 text-blue-700'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {displayStatus}
                            </span>
                          </td>
                          <td className="px-3 py-2 text-right font-semibold text-slate-800 whitespace-nowrap">
                            ₹{item.snapshot.unitRate}/{item.snapshot.mode === 'hourly' ? 'hr' : 'd'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot className="bg-slate-100 font-extrabold text-slate-900 border-t border-slate-300">
                    <tr>
                      <td colSpan={3} className="px-3 py-2 text-right">
                        {lang === 'ta' ? 'மொத்தம்' : 'Total'}
                      </td>
                      <td className="px-3 py-2 text-right">{totalQty}</td>
                      <td className="px-3 py-2 text-right text-blue-700">{totalReturned}</td>
                      <td className="px-3 py-2 text-right text-red-600">{totalDamaged}</td>
                      <td colSpan={3} />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </div>
        );
      })()}

      {/* Business Insights */}
      </>
      )}

      {/* Insights (Overview tab only) */}
      {section === 'overview' && (
        <div className="grid grid-cols-2 gap-2">
          <div className="min-w-0 rounded-xl bg-emerald-50 border border-emerald-200 p-2.5 text-[11px] space-y-1">
            <div className="font-bold text-emerald-900 flex items-center gap-1 leading-tight">
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">{s.topItem}</span>
            </div>
            <div className="text-xs font-extrabold text-slate-900 leading-snug">
              {report.itemRows[0]
                ? `${report.itemRows[0].name} (${report.itemRows[0].rentedQty} ${s.itemsSold})`
                : '—'}
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-blue-50 border border-blue-200 p-2.5 text-[11px] space-y-1">
            <div className="font-bold text-blue-900 truncate leading-tight">{s.paymentSplit}</div>
            <div className="text-xs font-extrabold text-slate-900 leading-snug">
              {s.cash} {report.cashPct}% · {s.upi} {report.upiPct}%
            </div>
            <div className="w-full h-1.5 rounded-full bg-blue-200 overflow-hidden flex">
              <div className="bg-emerald-600 h-full" style={{ width: `${report.cashPct}%` }} />
              <div className="bg-blue-700 h-full" style={{ width: `${report.upiPct}%` }} />
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-white border border-slate-200 p-2.5 text-[11px] space-y-1">
            <div className="font-bold text-slate-700 truncate leading-tight">{s.topBranch}</div>
            <div className="text-xs font-extrabold text-slate-900 leading-snug">
              {report.branchRows[0]
                ? `${report.branchRows[0].name} (₹${report.branchRows[0].earned.toFixed(0)})`
                : '—'}
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-white border border-slate-200 p-2.5 text-[11px] space-y-1">
            <div className="font-bold text-slate-700 truncate leading-tight">{s.topStaff}</div>
            <div className="text-xs font-extrabold text-slate-900 leading-snug">
              {report.staffRows[0]
                ? `${report.staffRows[0].name} (₹${report.staffRows[0].earned.toFixed(0)})`
                : '—'}
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] space-y-1">
            <div className="font-bold text-amber-900 truncate leading-tight">{s.overdueAlert}</div>
            <div className="text-xs font-extrabold text-amber-900 leading-snug">
              {report.overdueCount} {s.overdue}
            </div>
          </div>

          <div className="min-w-0 rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px] space-y-1">
            <div className="font-bold text-slate-700 truncate leading-tight">
              {s.damageAlert} / {s.utilizationAlert}
            </div>
            <div className="text-xs font-extrabold text-slate-900 leading-snug">
              {s.damaged}: {report.damagePct}% ·{' '}
              {report.topUtilized ? `${report.topUtilized.name} (${report.topUtilized.pct}%)` : '—'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
