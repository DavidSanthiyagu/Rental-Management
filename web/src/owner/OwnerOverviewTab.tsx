import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  RefreshCw,
} from 'lucide-react';
import { DEMO_BRANCH_ID, DEMO_DEVICE_ID, useRentalStore } from '../core/rentalStore';

export const OwnerOverviewTab: React.FC = () => {
  const {
    rentals,
    pendingRentals,
    todayCashIn,
    todayUpiIn,
    todayRefundsOut,
    todayNetMoney,
    queuedSyncCount,
    lastSuccessfulSyncAt,
    storagePersisted,
    entitlement,
    entitlementDecision,
    syncing,
    syncNow,
    resolveRentalConflict,
  } = useRentalStore();

  const overdueCount = pendingRentals.filter(
    (r) => Date.parse(r.expectedReturnAt) < Date.now()
  ).length;

  const conflicts = rentals.filter((r) => r.syncStatus === 'conflict_pending_review');
  const staleHours = lastSuccessfulSyncAt
    ? (Date.now() - Date.parse(lastSuccessfulSyncAt)) / 3600_000
    : Infinity;
  const isStale = staleHours > 1 || queuedSyncCount > 0;

  return (
    <div className="space-y-4">
      {/* KPI cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Today Net</div>
          <div className="mt-1 text-2xl font-extrabold text-emerald-700">
            ₹{todayNetMoney.toFixed(0)}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Cash ₹{todayCashIn.toFixed(0)} · UPI ₹{todayUpiIn.toFixed(0)} · Ref ₹{todayRefundsOut.toFixed(0)}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Pending Rentals</div>
          <div className="mt-1 text-2xl font-extrabold text-slate-900">
            {pendingRentals.length}
          </div>
          <div className="mt-1 text-[11px] font-semibold text-red-600">
            {overdueCount} overdue
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Queued Sync Ops</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">
            {queuedSyncCount}
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Device: {DEMO_DEVICE_ID}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">Plan Status</div>
          <div className="mt-1 text-lg font-extrabold text-slate-900 capitalize">
            {entitlement?.planName ?? '—'} ({entitlementDecision?.effectiveState ?? '—'})
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            Grace: {entitlement?.gracePeriodDays ?? 0}d · Offline: {entitlement?.offlineAllowanceHours ?? 0}h
          </div>
        </div>
      </div>

      {/* Sync health & stale data banner */}
      <div
        className={`rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
          isStale ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'
        }`}
      >
        <div className="space-y-1">
          <div className="flex items-center gap-2 font-bold text-sm text-slate-900">
            {isStale ? (
              <CloudOff className="w-4 h-4 text-amber-700" />
            ) : (
              <Cloud className="w-4 h-4 text-emerald-700" />
            )}
            <span>
              {isStale
                ? 'Stale cloud data — pending local changes not yet synced'
                : 'Cloud data up to date'}
            </span>
          </div>
          <div className="text-xs text-slate-600">
            Branch: <strong>{DEMO_BRANCH_ID}</strong> · Last successful sync:{' '}
            <strong>
              {lastSuccessfulSyncAt
                ? new Date(lastSuccessfulSyncAt).toLocaleString()
                : 'Never'}
            </strong>{' '}
            · Persistent storage:{' '}
            <strong>{storagePersisted ? 'Enabled' : 'Browser default'}</strong>
          </div>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void syncNow()}
          className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-60 shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
        </button>
      </div>

      {/* Sync conflicts review */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            {conflicts.length > 0 ? (
              <AlertTriangle className="w-4 h-4 text-red-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
            Sync Conflict Exceptions ({conflicts.length})
          </h3>
        </div>
        {conflicts.length === 0 ? (
          <p className="text-xs text-slate-500">
            No conflicting records pending review. Conflicting offline updates are never silently overwritten.
          </p>
        ) : (
          <div className="space-y-2">
            {conflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-red-200 bg-red-50 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
              >
                <div className="text-xs">
                  <div className="font-bold text-slate-900">
                    {c.customerName} ({c.id})
                  </div>
                  <div className="text-slate-600">
                    Version {c.version} · Expected ₹{c.totalExpectedAmount}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void resolveRentalConflict(c.id, 'keep_local')}
                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    Keep Local
                  </button>
                  <button
                    type="button"
                    onClick={() => void resolveRentalConflict(c.id, 'accept_cloud')}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
                  >
                    Accept Cloud
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
