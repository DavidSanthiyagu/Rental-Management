import React from 'react';
import { RefreshCw, CheckCircle2, Clock } from 'lucide-react';
import { useLanguage } from '../../core/i18n';
import { useRentalStore } from '../../core/rentalStore';

export const TodayMoneyScreen: React.FC = () => {
  const { t, lang } = useLanguage();
  const {
    todayCashIn,
    todayUpiIn,
    todayRefundsOut,
    todayNetMoney,
    todayRentalsCount,
    todayReturnsCount,
    queuedSyncCount,
    lastSyncError,
    lastSuccessfulSyncAt,
    isOnline,
    rentals,
    outbox,
    syncing,
    syncNow,
  } = useRentalStore();

  const hasSyncError =
    rentals.some((r) => r.syncStatus === 'conflict_pending_review') ||
    outbox.some((o) => o.status === 'failed' || o.status === 'conflict');
  const syncBtnClass = hasSyncError
    ? 'bg-red-600 active:bg-red-700 text-white'
    : queuedSyncCount > 0 || !isOnline || syncing
    ? 'bg-amber-500 active:bg-amber-600 text-slate-950'
    : 'bg-emerald-600 active:bg-emerald-700 text-white';

  return (
    <div className="p-3 pb-20 space-y-2.5">
      <div className="rounded-2xl bg-teal-700 px-4 py-3.5 text-white shadow-sm flex items-center justify-between">
        <div className="text-xs font-semibold text-teal-100">{t.netToday}</div>
        <div className="text-2xl font-extrabold">₹{todayNetMoney.toFixed(0)}</div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-xl bg-white border border-slate-200 p-2.5 text-center shadow-sm">
          <div className="text-[11px] text-slate-500">{t.cashIn}</div>
          <div className="mt-0.5 text-base font-bold text-emerald-700">₹{todayCashIn.toFixed(0)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-2.5 text-center shadow-sm">
          <div className="text-[11px] text-slate-500">{t.upiIn}</div>
          <div className="mt-0.5 text-base font-bold text-blue-700">₹{todayUpiIn.toFixed(0)}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 p-2.5 text-center shadow-sm">
          <div className="text-[11px] text-slate-500">{t.refundOut}</div>
          <div className="mt-0.5 text-base font-bold text-red-600">₹{todayRefundsOut.toFixed(0)}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div className="rounded-xl bg-white border border-slate-200 px-3 py-2.5 shadow-sm flex items-center justify-between">
          <div className="text-xs text-slate-500">{t.todayRentals}</div>
          <div className="text-xl font-bold text-slate-900">{todayRentalsCount}</div>
        </div>
        <div className="rounded-xl bg-white border border-slate-200 px-3 py-2.5 shadow-sm flex items-center justify-between">
          <div className="text-xs text-slate-500">{t.todayReturns}</div>
          <div className="text-xl font-bold text-slate-900">{todayReturnsCount}</div>
        </div>
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-3 space-y-2 shadow-sm">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
            {queuedSyncCount > 0 ? (
              <Clock className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>{t.outboxQueue}</span>
          </div>
          <span className="text-[11px] font-semibold text-slate-600">
            {queuedSyncCount > 0 ? t.syncQueued(queuedSyncCount) : t.allSynced}
          </span>
        </div>

        {lastSuccessfulSyncAt && (
          <div className="text-[11px] text-slate-500">
            {t.lastSync}: {new Date(lastSuccessfulSyncAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
          </div>
        )}

        {lastSyncError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-2.5 py-1.5 text-[11px] font-semibold text-red-700">
            {lang === 'ta' ? 'ஒத்திசைவு பிழை' : 'Sync error'}: {lastSyncError}
          </div>
        )}

        <button
          type="button"
          disabled={syncing}
          onClick={() => void syncNow()}
          className={`w-full flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-bold shadow-sm transition-colors disabled:opacity-60 ${syncBtnClass}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? t.syncing : t.syncNow}</span>
        </button>
      </div>
    </div>
  );
};
