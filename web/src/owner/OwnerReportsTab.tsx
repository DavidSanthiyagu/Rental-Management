import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Building2,
  Lightbulb,
  Package,
  TrendingUp,
  Users,
} from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
import { getOwnerStrings } from './ownerI18n';

type Period = 'daily' | 'weekly' | 'monthly';
type BreakdownView = 'branch' | 'staff' | 'item' | 'insights';

const MS_PER_DAY = 24 * 3600_000;

function periodStartMs(period: Period, now: Date): number {
  if (period === 'daily') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  const days = period === 'weekly' ? 7 : 30;
  return now.getTime() - days * MS_PER_DAY;
}

export const OwnerReportsTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).reports;
  const { branches, products, rentals, returns, payments, userPermissions } = useRentalStore();

  const [period, setPeriod] = useState<Period>('monthly');
  const [view, setView] = useState<BreakdownView>('branch');

  const report = useMemo(() => {
    const now = new Date();
    const startMs = periodStartMs(period, now);

    const pRentals = rentals.filter((r) => Date.parse(r.startAt) >= startMs);
    const pReturns = returns.filter((r) => Date.parse(r.returnedAt) >= startMs);
    const pPayments = payments.filter((p) => Date.parse(p.paidAt) >= startMs);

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

    const pendingBalance = pRentals
      .filter((r) => r.status !== 'returned' && r.status !== 'cancelled')
      .reduce(
        (sum, r) =>
          sum + Math.max(0, r.totalExpectedAmount + r.totalOverdueFee + r.totalDamageFee - r.totalPaid),
        0
      );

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
        const b = branches.find((x) => x.id === branchId);
        branchMap.set(branchId, {
          id: branchId,
          name: b?.name ?? branchId,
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
        const u = userPermissions.find((x) => x.userId === staffId);
        staffMap.set(staffId, {
          id: staffId,
          name: u?.name ?? staffId,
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

    return {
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
  }, [period, branches, products, rentals, returns, payments, userPermissions, lang]);

  return (
    <div className="space-y-4">
      {/* Header + Period Switcher */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <BarChart3 className="w-4 h-4 text-emerald-700" />
          {s.title}
        </h3>
        <div className="inline-flex rounded-xl bg-slate-100 p-1 text-xs font-bold">
          {(['daily', 'weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`px-3 py-1.5 rounded-lg ${
                period === p ? 'bg-slate-900 text-white shadow-sm' : 'text-slate-600'
              }`}
            >
              {s[p]}
            </button>
          ))}
        </div>
      </div>

      {/* Period KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">{s.rented}</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">{report.rentedCount}</div>
          <div className="text-[11px] text-slate-500">
            {s.avgOrder}: ₹{report.avgOrder}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">{s.returned}</div>
          <div className="mt-1 text-2xl font-extrabold text-blue-700">{report.returnedCount}</div>
          <div className="text-[11px] text-red-600 font-semibold">
            {report.overdueCount} {s.overdue}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">{s.earned}</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">
            ₹{report.netEarned.toFixed(0)}
          </div>
          <div className="text-[11px] text-slate-500">
            {s.cash} ₹{report.cashIn.toFixed(0)} · {s.upi} ₹{report.upiIn.toFixed(0)}
          </div>
        </div>
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs text-slate-500">{s.pendingBalance}</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">
            ₹{report.pendingBalance.toFixed(0)}
          </div>
          <div className="text-[11px] text-slate-500">
            {s.refunds}: ₹{report.refunds.toFixed(0)}
          </div>
        </div>
      </div>

      {/* Breakdown View Switcher */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: 'branch', label: s.viewBranch, icon: <Building2 className="w-3.5 h-3.5" /> },
            { id: 'staff', label: s.viewStaff, icon: <Users className="w-3.5 h-3.5" /> },
            { id: 'item', label: s.viewItem, icon: <Package className="w-3.5 h-3.5" /> },
            { id: 'insights', label: s.viewInsights, icon: <Lightbulb className="w-3.5 h-3.5" /> },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setView(tab.id)}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-1.5 text-xs font-bold border ${
              view === tab.id
                ? 'bg-emerald-700 border-emerald-700 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {/* Branch-wise */}
      {view === 'branch' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
          {report.branchRows.length === 0 ? (
            <p className="text-xs text-slate-500">{s.noData}</p>
          ) : (
            report.branchRows.map((row) => (
              <div
                key={row.id}
                className="rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">{row.name}</div>
                  <div className="text-slate-500">
                    {s.rented}: {row.rented} · {s.returned}: {row.returned} · {s.overdue}:{' '}
                    <span className={row.overdue > 0 ? 'text-red-600 font-bold' : ''}>
                      {row.overdue}
                    </span>
                  </div>
                </div>
                <div className="font-extrabold text-sm text-emerald-700">
                  ₹{row.earned.toFixed(0)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Staff-wise */}
      {view === 'staff' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
          {report.staffRows.length === 0 ? (
            <p className="text-xs text-slate-500">{s.noData}</p>
          ) : (
            report.staffRows.map((row) => (
              <div
                key={row.id}
                className="rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">{row.name}</div>
                  <div className="text-slate-500">
                    {s.rented}: {row.rented} · {s.returned}: {row.returned}
                  </div>
                </div>
                <div className="font-extrabold text-sm text-emerald-700">
                  ₹{row.earned.toFixed(0)}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Item-wise */}
      {view === 'item' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
          {report.itemRows.length === 0 ? (
            <p className="text-xs text-slate-500">{s.noData}</p>
          ) : (
            report.itemRows.map((row) => (
              <div
                key={row.id}
                className="rounded-xl border border-slate-200 p-3 flex items-center justify-between text-xs"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">{row.name}</div>
                  <div className="text-slate-500">
                    {s.returned}: {row.returnedQty} · {s.damaged}: {row.damagedQty}
                  </div>
                </div>
                <div className="font-extrabold text-sm text-slate-900">
                  {row.rentedQty} {s.itemsSold}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Business Insights */}
      {view === 'insights' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 text-xs space-y-1">
            <div className="font-bold text-emerald-900 flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4" /> {s.topItem}
            </div>
            <div className="text-base font-extrabold text-slate-900">
              {report.itemRows[0]
                ? `${report.itemRows[0].name} (${report.itemRows[0].rentedQty} ${s.itemsSold})`
                : '—'}
            </div>
          </div>

          <div className="rounded-2xl bg-blue-50 border border-blue-200 p-4 text-xs space-y-1">
            <div className="font-bold text-blue-900">{s.paymentSplit}</div>
            <div className="text-base font-extrabold text-slate-900">
              {s.cash} {report.cashPct}% · {s.upi} {report.upiPct}%
            </div>
            <div className="w-full h-2 rounded-full bg-blue-200 overflow-hidden flex">
              <div className="bg-emerald-600 h-full" style={{ width: `${report.cashPct}%` }} />
              <div className="bg-blue-700 h-full" style={{ width: `${report.upiPct}%` }} />
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs space-y-1">
            <div className="font-bold text-slate-700">{s.topBranch}</div>
            <div className="text-base font-extrabold text-slate-900">
              {report.branchRows[0]
                ? `${report.branchRows[0].name} (₹${report.branchRows[0].earned.toFixed(0)})`
                : '—'}
            </div>
          </div>

          <div className="rounded-2xl bg-white border border-slate-200 p-4 text-xs space-y-1">
            <div className="font-bold text-slate-700">{s.topStaff}</div>
            <div className="text-base font-extrabold text-slate-900">
              {report.staffRows[0]
                ? `${report.staffRows[0].name} (₹${report.staffRows[0].earned.toFixed(0)})`
                : '—'}
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200 p-4 text-xs space-y-1">
            <div className="font-bold text-amber-900">{s.overdueAlert}</div>
            <div className="text-base font-extrabold text-amber-900">
              {report.overdueCount} {s.overdue}
            </div>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 text-xs space-y-1">
            <div className="font-bold text-slate-700">
              {s.damageAlert} / {s.utilizationAlert}
            </div>
            <div className="text-sm font-extrabold text-slate-900">
              {s.damaged}: {report.damagePct}% ·{' '}
              {report.topUtilized ? `${report.topUtilized.name} (${report.topUtilized.pct}%)` : '—'}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
