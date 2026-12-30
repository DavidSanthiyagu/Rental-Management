import React from 'react';
import { ArrowDownLeft, Cloud, CloudOff } from 'lucide-react';
import { useAuth } from '../../core/authContext';
import { useLanguage } from '../../core/i18n';
import { useRentalStore } from '../../core/rentalStore';

interface Props {
  onSelectReturn: (rentalId: string) => void;
}

export const PendingScreen: React.FC<Props> = ({ onSelectReturn }) => {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const { pendingRentals, products } = useRentalStore();
  const canReturn = user?.role !== 'staff' || user.permissions?.canReturn !== false;

  // Strictly scope staff view to their assigned branch so other branches' orders are never visible
  const visiblePending =
    user?.role === 'staff' && user.branchId
      ? pendingRentals.filter((r) => r.branchId === user.branchId)
      : pendingRentals;

  if (visiblePending.length === 0) {
    return (
      <div className="p-8 text-center text-slate-500 font-semibold">
        {t.noPending}
      </div>
    );
  }

  return (
    <div className="p-4 pb-24 space-y-3">
      {visiblePending.map((r) => {
        const isOverdue = Date.parse(r.expectedReturnAt) < Date.now();
        const remainingQty = r.items.reduce(
          (sum, i) => sum + (i.qtyRented - i.qtyReturned),
          0
        );
        return (
          <div
            key={r.id}
            className={`rounded-2xl border bg-white p-4 shadow-sm space-y-2 ${
              isOverdue ? 'border-red-300' : 'border-amber-200'
            }`}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900">{r.customerName}</div>
                <div className="text-xs text-slate-500">{r.customerPhone}</div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  isOverdue
                    ? 'bg-red-100 text-red-700'
                    : r.status === 'partial_return'
                    ? 'bg-blue-100 text-blue-700'
                    : 'bg-amber-100 text-amber-800'
                }`}
              >
                {isOverdue
                  ? t.overdueBadge
                  : r.status === 'partial_return'
                  ? t.partialBadge
                  : t.activeBadge}
              </span>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {r.items.map((item) => {
                const rem = item.qtyRented - item.qtyReturned;
                if (rem <= 0) return null;
                const prodMeta = products.find((p) => p.id === item.productId);
                return (
                  <span
                    key={item.id}
                    className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-medium text-slate-700"
                  >
                    {lang === 'ta' ? item.productNameTa : (prodMeta?.nameEn ?? item.productNameTa)} × {rem}
                  </span>
                );
              })}
            </div>

            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                {r.syncStatus === 'synced' ? (
                  <>
                    <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                    <span>{t.synced}</span>
                  </>
                ) : (
                  <>
                    <CloudOff className="w-3.5 h-3.5 text-amber-600" />
                    <span>{r.syncStatus === 'conflict_pending_review' ? t.conflictReview : t.pendingSync}</span>
                  </>
                )}
                <span>• {t.remainingItems(remainingQty)}</span>
              </div>
              {canReturn && (
                <button
                  type="button"
                  onClick={() => onSelectReturn(r.id)}
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-3 py-1.5 text-xs font-bold text-white active:bg-blue-800"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>{t.returnItem}</span>
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
