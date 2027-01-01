import React from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  Download,
  Moon,
  RefreshCw,
  Sun,
} from 'lucide-react';
import { exportFullBackupJson, exportRentalsCsv } from '../core/backupExport';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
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
    <div className="space-y-2.5 text-xs">
      {/* Appearance / Theme Switcher */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-bold text-xs text-slate-900">
            {lang === 'ta' ? 'தோற்றம் (தீம்)' : 'Appearance'}
          </h3>
          <p className="text-[11px] text-slate-500 truncate">
            {lang === 'ta' ? 'ஒளி / இருள் பயன்முறை' : 'Light or Dark mode'}
          </p>
        </div>
        <div className="inline-flex shrink-0 rounded-xl bg-slate-100 border border-slate-200 p-0.5 text-[11px] font-bold">
          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
              theme === 'light'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-500'
            }`}
          >
            <Sun className="w-3 h-3" />
            <span>{lang === 'ta' ? 'ஒளி' : 'Light'}</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
              theme === 'dark'
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'text-slate-500'
            }`}
          >
            <Moon className="w-3 h-3" />
            <span>{lang === 'ta' ? 'இருள்' : 'Dark'}</span>
          </button>
        </div>
      </div>

      {/* Plan Status */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-medium text-slate-500">{s.planStatus}</div>
          <div className="text-xs font-extrabold text-slate-900 capitalize truncate">
            {entitlement?.planName ?? '—'} ({entitlementDecision?.effectiveState ?? '—'})
          </div>
        </div>
        <div className="text-[10px] text-slate-500 shrink-0 text-right">
          {s.grace}: <strong>{entitlement?.gracePeriodDays ?? 0}d</strong>
          <br />
          {s.offline}: <strong>{entitlement?.offlineAllowanceHours ?? 0}h</strong>
        </div>
      </div>

      {/* Single Combined Sync Card */}
      <div
        className={`rounded-2xl border p-3 flex items-center justify-between gap-2 ${
          isStale ? 'bg-amber-50 border-amber-200' : 'bg-emerald-50 border-emerald-200'
        }`}
      >
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-1.5 font-bold text-xs text-slate-900">
            {isStale ? (
              <CloudOff className="w-3.5 h-3.5 shrink-0 text-amber-700" />
            ) : (
              <Cloud className="w-3.5 h-3.5 shrink-0 text-emerald-700" />
            )}
            <span className="truncate">
              {queuedSyncCount > 0
                ? lang === 'ta'
                  ? `${queuedSyncCount} பதிவுகள் காத்திருக்கின்றன`
                  : `${queuedSyncCount} pending sync`
                : isStale
                ? lang === 'ta'
                  ? 'ஒத்திசைவு தேவை'
                  : 'Sync needed'
                : lang === 'ta'
                ? 'ஒத்திசைக்கப்பட்டது'
                : 'Synced'}
            </span>
          </div>
          <div className="text-[10px] text-slate-600 truncate">
            {s.lastSync}:{' '}
            <strong>
              {lastSuccessfulSyncAt
                ? new Date(lastSuccessfulSyncAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN', {
                    day: '2-digit',
                    month: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : s.never}
            </strong>
          </div>
        </div>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void syncNow()}
          className={`inline-flex items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold shadow-sm transition-colors disabled:opacity-60 shrink-0 ${syncBtnClass}`}
        >
          <RefreshCw className={`w-3 h-3 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? s.syncing : s.syncNow}</span>
        </button>
      </div>

      {/* Offline Backup & Export */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm space-y-2">
        <div className="font-bold text-xs text-slate-900">
          {lang === 'ta' ? 'தரவு காப்பு & ஏற்றுமதி' : 'Backup & Export'}
        </div>
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            onClick={() => void exportFullBackupJson()}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
          >
            <Download className="w-3 h-3" />
            <span className="truncate">{s.backupJson}</span>
          </button>
          <button
            type="button"
            onClick={() => void exportRentalsCsv()}
            className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-100"
          >
            <Download className="w-3 h-3" />
            <span className="truncate">{s.exportCsv}</span>
          </button>
        </div>
      </div>

      {/* Sync Conflicts — shown only when conflicts exist */}
      {conflicts.length > 0 && (
        <div className="rounded-2xl bg-white border border-red-200 p-3 space-y-2 shadow-sm">
          <h3 className="font-bold text-xs text-red-700 flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            {s.conflictsTitle} ({conflicts.length})
          </h3>
          <div className="space-y-1.5">
            {conflicts.map((c) => (
              <div
                key={c.id}
                className="rounded-xl border border-red-200 bg-red-50 p-2.5 flex items-center justify-between gap-2"
              >
                <div className="text-[11px] min-w-0">
                  <div className="font-bold text-slate-900 truncate">{c.customerName}</div>
                  <div className="text-slate-600">
                    v{c.version} · ₹{c.totalExpectedAmount}
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void resolveRentalConflict(c.id, 'keep_local')}
                    className="rounded-lg bg-slate-900 px-2 py-1 text-[10px] font-bold text-white"
                  >
                    {s.keepLocal}
                  </button>
                  <button
                    type="button"
                    onClick={() => void resolveRentalConflict(c.id, 'accept_cloud')}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[10px] font-bold text-slate-700"
                  >
                    {s.acceptCloud}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
