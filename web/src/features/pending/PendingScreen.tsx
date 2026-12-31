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
    <div className="p-3 pb-24">
      <div className="rounded-2xl border border-slate-200 bg-white shadow-sm overflow-hidden divide-y divide-slate-200">
        {visiblePending.map((r) => {
          const isOverdue = Date.parse(r.expectedReturnAt) < Date.now();
          const remainingQty = r.items.reduce(
            (sum, i) => sum + (i.qtyRented - i.qtyReturned),
            0
          );
          const itemSummary = r.items
            .filter((i) => i.qtyRented - i.qtyReturned > 0)
            .map((item) => {
              const rem = item.qtyRented - item.qtyReturned;
              const prodMeta = products.find((p) => p.id === item.productId);
              return `${lang === 'ta' ? item.productNameTa : (prodMeta?.nameEn ?? item.productNameTa)} ×${rem}`;
            })
            .join(', ');

          return (
            <div
              key={r.id}
              className={`px-3 py-2 flex items-center gap-2.5 ${
                isOverdue ? 'bg-red-50/40' : ''
              }`}
            >
              <div className="shrink-0" title={r.syncStatus === 'synced' ? t.synced : t.pendingSync}>
                {r.syncStatus === 'synced' ? (
                  <Cloud className="w-3.5 h-3.5 text-emerald-600" />
                ) : (
                  <CloudOff className="w-3.5 h-3.5 text-amber-600" />
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-xs text-slate-900 truncate">
                    {r.customerName}
                  </span>
                  <span
                    className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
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
                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                  {itemSummary || t.remainingItems(remainingQty)}
                </div>
              </div>

              {canReturn && (
                <button
                  type="button"
                  onClick={() => onSelectReturn(r.id)}
                  className="shrink-0 inline-flex items-center gap-1 rounded-lg bg-blue-700 px-2.5 py-1.5 text-[11px] font-bold text-white active:bg-blue-800"
                >
                  <ArrowDownLeft className="w-3 h-3" />
                  <span>{t.returnItem}</span>
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
