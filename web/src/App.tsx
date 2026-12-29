import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Home,
  RefreshCw,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useRentalStore } from './core/rentalStore';
import { ta } from './core/tamil';
import type { StaffTab } from './core/types';
import { HomeScreen } from './features/home/HomeScreen';
import { GiveRentScreen } from './features/give_rent/GiveRentScreen';
import { ReturnScreen } from './features/returns/ReturnScreen';
import { PendingScreen } from './features/pending/PendingScreen';
import { TodayMoneyScreen } from './features/today_money/TodayMoneyScreen';

export default function App() {
  const {
    ready,
    isOnline,
    syncing,
    queuedSyncCount,
    entitlementDecision,
    syncNow,
  } = useRentalStore();
  const [tab, setTab] = useState<StaffTab>('home');
  const [returnRentalId, setReturnRentalId] = useState<string | null>(null);

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 font-semibold">
        {ta.appName}...
      </div>
    );
  }

  const navItems: Array<{ id: StaffTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: ta.home, icon: <Home className="w-5 h-5" /> },
    { id: 'give_rent', label: ta.giveRent, icon: <ArrowUpRight className="w-5 h-5" /> },
    { id: 'return', label: ta.returnItem, icon: <ArrowDownLeft className="w-5 h-5" /> },
    { id: 'pending', label: ta.pending, icon: <Clock className="w-5 h-5" /> },
    { id: 'today_money', label: ta.todayMoney, icon: <Wallet className="w-5 h-5" /> },
  ];

  const handleOpenReturn = (rentalId: string) => {
    setReturnRentalId(rentalId);
    setTab('return');
  };

  return (
    <div className="mx-auto min-h-screen max-w-md bg-slate-50 flex flex-col shadow-sm">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-emerald-700 text-white px-4 py-3 flex items-center justify-between shadow-sm">
        <button
          type="button"
          onClick={() => setTab('home')}
          className="text-left"
        >
          <div className="text-base font-extrabold leading-tight">{ta.appName}</div>
          <div className="flex items-center gap-1.5 text-[11px] text-emerald-100">
            {isOnline ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
            <span>{isOnline ? ta.online : ta.offline}</span>
            {queuedSyncCount > 0 && <span>• {ta.syncQueued(queuedSyncCount)}</span>}
          </div>
        </button>

        <button
          type="button"
          disabled={syncing}
          onClick={() => void syncNow()}
          className="inline-flex items-center gap-1 rounded-xl bg-white/20 px-2.5 py-1.5 text-xs font-bold backdrop-blur-sm active:bg-white/30"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{queuedSyncCount > 0 ? queuedSyncCount : ta.syncNow}</span>
        </button>
      </header>

      {/* Non-technical entitlement / offline warnings */}
      {entitlementDecision?.showGraceWarning && (
        <div className="bg-amber-100 border-b border-amber-200 px-4 py-2 text-xs font-semibold text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {entitlementDecision.effectiveState === 'grace' &&
            entitlementDecision.graceDaysRemaining !== null
              ? ta.graceWarning(entitlementDecision.graceDaysRemaining)
              : ta.expiredBlockedNew}
          </span>
        </div>
      )}
      {entitlementDecision?.showOfflineAllowanceWarning && (
        <div className="bg-orange-100 border-b border-orange-200 px-4 py-1.5 text-xs font-semibold text-orange-900">
          {ta.offlineAllowanceWarning}
        </div>
      )}
      {entitlementDecision?.clockSuspect && (
        <div className="bg-red-100 border-b border-red-200 px-4 py-1.5 text-xs font-semibold text-red-900">
          {ta.clockSuspectWarning}
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto pb-20">
        {tab === 'home' && <HomeScreen onNavigate={setTab} />}
        {tab === 'give_rent' && <GiveRentScreen onDone={() => setTab('pending')} />}
        {tab === 'return' && (
          <ReturnScreen
            initialRentalId={returnRentalId}
            onDone={() => {
              setReturnRentalId(null);
              setTab('pending');
            }}
          />
        )}
        {tab === 'pending' && <PendingScreen onSelectReturn={handleOpenReturn} />}
        {tab === 'today_money' && <TodayMoneyScreen />}
      </main>

      {/* Bottom Navigation */}
      <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-20 bg-white border-t border-slate-200 grid grid-cols-5 px-1 py-1.5 shadow-lg">
        {navItems.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`flex flex-col items-center justify-center rounded-xl py-1 px-0.5 text-[10px] font-bold transition-colors ${
                active ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
              }`}
            >
              {item.icon}
              <span className="mt-0.5 truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
