import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  Download,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { exportFullBackupJson, exportRentalsCsv } from '../core/backupExport';
import { useLanguage } from '../core/i18n';
import { DEMO_BRANCH_ID, DEMO_DEVICE_ID, useRentalStore } from '../core/rentalStore';
import { useTheme } from '../core/themeContext';
import { getOwnerStrings } from './ownerI18n';

export const OwnerSettingsTab: React.FC = () => {
  const { lang } = useLanguage();
  const { theme, setTheme } = useTheme();
  const s = getOwnerStrings(lang).overview;
  const {
    rentals,
    queuedSyncCount,
    lastSuccessfulSyncAt,
    storagePersisted,
    entitlement,
    entitlementDecision,
    isOnline,
    outbox,
    syncing,
    syncNow,
    resolveRentalConflict,
  } = useRentalStore();

  const hasSyncError =
    rentals.some((r) => r.syncStatus === 'conflict_pending_review') ||
    outbox.some((o) => o.status === 'failed' || o.status === 'conflict');
  const syncBtnClass = hasSyncError
    ? 'bg-red-600 hover:bg-red-700 text-white'
    : queuedSyncCount > 0 || !isOnline || syncing
    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
    : 'bg-emerald-600 hover:bg-emerald-700 text-white';

  const conflicts = rentals.filter((r) => r.syncStatus === 'conflict_pending_review');
  const staleHours = lastSuccessfulSyncAt
    ? (Date.now() - Date.parse(lastSuccessfulSyncAt)) / 3600_000
    : Infinity;
  const isStale = staleHours > 1 || queuedSyncCount > 0;

  return (
    <div className="space-y-4">
      {/* Appearance / Theme Switcher */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">
            {lang === 'ta' ? 'தோற்றம் (தீம்)' : 'Appearance (Theme)'}
          </h3>
          <p className="text-xs text-slate-500">
            {lang === 'ta'
              ? 'ஒளி அல்லது இருள் பயன்முறையைத் தேர்ந்தெடுக்கவும்.'
              : 'Switch between Light and Dark mode across the whole app.'}
          </p>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 border border-slate-200 p-1 text-xs font-bold">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            <Sun className="w-3.5 h-3.5" />
            <span>{lang === 'ta' ? 'ஒளி' : 'Light'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
              theme === 'dark'
                ? 'bg-slate-900 text-white shadow-sm'
                : 'text-slate-500'
            }`}
          >
            <Moon className="w-3.5 h-3.5" />
            <span>{lang === 'ta' ? 'இருள்' : 'Dark'}</span>
          </button>
        </div>
      </div>

      {/* Sync Queue & Plan Status */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">{s.queuedSyncOps}</div>
          <div className="mt-1 text-2xl font-extrabold text-amber-700">{queuedSyncCount}</div>
          <div className="mt-1 text-[11px] text-slate-500">
            {s.device}: {DEMO_DEVICE_ID}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
          <div className="text-xs font-medium text-slate-500">{s.planStatus}</div>
          <div className="mt-1 text-lg font-extrabold text-slate-900 capitalize">
            {entitlement?.planName ?? '—'} ({entitlementDecision?.effectiveState ?? '—'})
          </div>
          <div className="mt-1 text-[11px] text-slate-500">
            {s.grace}: {entitlement?.gracePeriodDays ?? 0}d · {s.offline}:{' '}
            {entitlement?.offlineAllowanceHours ?? 0}h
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
            <span>{isStale ? s.staleCloud : s.cloudUpToDate}</span>
          </div>
          <div className="text-xs text-slate-600">
            {s.branch}: <strong>{DEMO_BRANCH_ID}</strong> · {s.lastSync}:{' '}
            <strong>
              {lastSuccessfulSyncAt
                ? new Date(lastSuccessfulSyncAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')
                : s.never}
            </strong>{' '}
            · {s.persistentStorage}:{' '}
            <strong>{storagePersisted ? s.enabled : s.browserDefault}</strong>
          </div>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void syncNow()}
          className={`inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition-colors disabled:opacity-60 shrink-0 ${syncBtnClass}`}
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? s.syncing : s.syncNow}</span>
        </button>
      </div>

      {/* Offline Backup & Export (SUB-16: always available, even post-expiry) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="font-bold text-sm text-slate-900">{s.dataExportTitle}</h3>
          <p className="text-xs text-slate-500">{s.dataExportDesc}</p>
        </div>
        <div className="flex gap-2 shrink-0">
          <button
            type="button"
            onClick={() => void exportFullBackupJson()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{s.backupJson}</span>
          </button>
          <button
            type="button"
            onClick={() => void exportRentalsCsv()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:bg-slate-100"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{s.exportCsv}</span>
          </button>
        </div>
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
            {s.conflictsTitle} ({conflicts.length})
          </h3>
        </div>
        {conflicts.length === 0 ? (
          <p className="text-xs text-slate-500">{s.noConflicts}</p>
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
                    v{c.version} · ₹{c.totalExpectedAmount}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void resolveRentalConflict(c.id, 'keep_local')}
                    className="rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white"
                  >
                    {s.keepLocal}
                  </button>
                  <button
                    type="button"
                    onClick={() => void resolveRentalConflict(c.id, 'accept_cloud')}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-slate-700"
                  >
                    {s.acceptCloud}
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
