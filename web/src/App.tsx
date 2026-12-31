import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  Clock,
  Globe,
  Home,
  LogOut,
  RefreshCw,
  Wallet,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useAuth } from './core/authContext';
import { useLanguage } from './core/i18n';
import { useRentalStore } from './core/rentalStore';
import type { StaffTab } from './core/types';
import { LoginScreen } from './features/auth/LoginScreen';
import { HomeScreen } from './features/home/HomeScreen';
import { GiveRentScreen } from './features/give_rent/GiveRentScreen';
import { ReturnScreen } from './features/returns/ReturnScreen';
import { PendingScreen } from './features/pending/PendingScreen';
import { TodayMoneyScreen } from './features/today_money/TodayMoneyScreen';
import { OrdersScreen } from './features/orders/OrdersScreen';
import { OwnerPortal } from './owner/OwnerPortal';
import { AdminPortal } from './admin/AdminPortal';

export default function App() {
  const {
    ready,
    isOnline,
    syncing,
    queuedSyncCount,
    rentals,
    outbox,
    entitlementDecision,
    tenantControl,
    dismissTenantNotice,
    syncNow,
  } = useRentalStore();
  const hasSyncError =
    rentals.some((r) => r.syncStatus === 'conflict_pending_review') ||
    outbox.some((o) => o.status === 'failed' || o.status === 'conflict');
  const syncButtonClass = hasSyncError
    ? 'bg-red-600 hover:bg-red-700 text-white'
    : queuedSyncCount > 0 || !isOnline || syncing
    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950'
    : 'bg-emerald-500 hover:bg-emerald-600 text-white';
  const { user, isAuthRequired, logout } = useAuth();
  const { t, lang, toggleLang } = useLanguage();
  const [portal, setPortal] = useState<'staff' | 'owner' | 'admin'>('staff');
  const [tab, setTab] = useState<StaffTab>('home');
  const [returnRentalId, setReturnRentalId] = useState<string | null>(null);

  // Enforce role-locked starting portal when authenticated
  useEffect(() => {
    if (!user) return;
    if (user.role === 'platform_admin') setPortal('admin');
    else if (user.role === 'owner') setPortal('owner');
    else setPortal('staff');
  }, [user]);

  if (isAuthRequired && !user) {
    return <LoginScreen />;
  }

  const allowedPortals: Array<'staff' | 'owner' | 'admin'> = user
    ? user.role === 'platform_admin'
      ? ['admin']
      : user.role === 'owner'
      ? ['staff', 'owner']
      : ['staff']
    : ['staff', 'owner', 'admin'];

  const handleLogout = () => {
    if (queuedSyncCount > 0) {
      const msg =
        lang === 'ta'
          ? `${queuedSyncCount} பதிவுகள் இன்னும் ஒத்திசைக்கப்படவில்லை. வெளியேயா?`
          : `${queuedSyncCount} unsynced record(s) are queued locally. Sign out anyway?`;
      if (!window.confirm(msg)) return;
    }
    logout();
  };

  if (!ready) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 font-semibold">
        {t.appName}...
      </div>
    );
  }

  // Enforce Platform Admin force-stop or payment QR lock for Owner & Staff users
  const isTenantUser = user && user.role !== 'platform_admin';
  if (isTenantUser && tenantControl?.status === 'suspended') {
    return (
      <div className="min-h-dvh bg-slate-900 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-6 text-center shadow-2xl space-y-4">
          <div className="mx-auto w-14 h-14 rounded-2xl bg-red-100 text-red-700 flex items-center justify-center">
            <AlertTriangle className="w-8 h-8" />
          </div>
          <h1 className="text-xl font-extrabold text-slate-900">
            {lang === 'ta' ? 'செயலி அணுகல் நிறுத்தப்பட்டுள்ளது' : 'App Access Stopped'}
          </h1>
          <p className="text-sm text-slate-600">
            {lang === 'ta'
              ? 'தயவுசெய்து நிர்வாகியைத் தொடர்பு கொள்ளவும்.'
              : 'Please connect with administrator to restore access.'}
          </p>
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={() => void syncNow()}
              className="rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white"
            >
              {lang === 'ta' ? 'நிலையைச் சரிபார்' : 'Check Status'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-300 py-2.5 text-sm font-bold text-slate-700"
            >
              {lang === 'ta' ? 'வெளியேறு' : 'Sign Out'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (isTenantUser && tenantControl?.paymentQr?.active) {
    const qr = tenantControl.paymentQr;
    return (
      <div className="min-h-dvh bg-indigo-950 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-3xl bg-white p-6 text-center shadow-2xl space-y-4">
          <h1 className="text-xl font-extrabold text-slate-900">
            {lang === 'ta' ? 'புதுப்பித்தல் கட்டணம் செலுத்தவும்' : 'Renewal Payment Required'}
          </h1>
          <p className="text-sm text-slate-600">
            {qr.message ||
              (lang === 'ta'
                ? 'தொடர கீழே உள்ள QR குறியீட்டைப் பயன்படுத்தி கட்டணம் செலுத்தவும்.'
                : 'Please complete the payment below to continue using the app.')}
          </p>
          <div className="text-3xl font-extrabold text-indigo-700">₹{qr.amount}</div>
          {qr.qrImageUrl && (
            <img
              src={qr.qrImageUrl}
              alt="Payment QR"
              className="mx-auto w-52 h-52 object-contain rounded-2xl border border-slate-200 p-2 bg-white"
            />
          )}
          {qr.upiId && (
            <div className="rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-800">
              UPI ID: {qr.upiId}
            </div>
          )}
          <div className="flex flex-col gap-2 pt-2">
            <button
              type="button"
              onClick={() => void syncNow()}
              className="rounded-xl bg-indigo-700 py-2.5 text-sm font-bold text-white"
            >
              {lang === 'ta' ? 'கட்டணம் சரிபார்' : 'I Have Paid — Check Status'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-300 py-2.5 text-sm font-bold text-slate-700"
            >
              {lang === 'ta' ? 'வெளியேறு' : 'Sign Out'}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const navItems: Array<{ id: StaffTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t.home, icon: <Home className="w-5 h-5" /> },
    { id: 'give_rent', label: t.giveRent, icon: <ArrowUpRight className="w-5 h-5" /> },
    { id: 'return', label: t.returnItem, icon: <ArrowDownLeft className="w-5 h-5" /> },
    { id: 'pending', label: t.pending, icon: <Clock className="w-5 h-5" /> },
    { id: 'orders', label: t.orders, icon: <ClipboardList className="w-5 h-5" /> },
    { id: 'today_money', label: t.todayMoney, icon: <Wallet className="w-5 h-5" /> },
  ];

  const handleOpenReturn = (rentalId: string) => {
    setReturnRentalId(rentalId);
    setTab('return');
  };

  const isOwner = portal === 'owner';
  const isAdmin = portal === 'admin';
  const isWide = isOwner || isAdmin;

  return (
    <div
      className={`mx-auto min-h-dvh bg-slate-50 flex flex-col shadow-sm transition-all ${
        isWide ? 'max-w-4xl' : 'max-w-md'
      }`}
    >
      {/* Header */}
      <header
        className={`sticky top-0 z-20 px-3 sm:px-4 pt-[calc(0.65rem+env(safe-area-inset-top))] pb-2.5 flex items-center justify-between gap-2 ${
          isAdmin
            ? 'bg-indigo-800 text-white shadow-sm'
            : isOwner
            ? 'bg-slate-900 text-white shadow-sm'
            : 'bg-white text-slate-900 border-b border-slate-200'
        }`}
      >
        <button
          type="button"
          onClick={() => (isWide ? undefined : setTab('home'))}
          className="text-left min-w-0"
        >
          <div className="text-base font-extrabold leading-tight truncate">
            {isAdmin
              ? 'Platform Admin'
              : isOwner
              ? user?.businessName || (lang === 'ta' ? 'உரிமையாளர் தளம்' : 'Owner Portal')
              : user?.businessName || t.appName}
          </div>
          <div
            className={`flex items-center gap-1.5 text-[11px] mt-0.5 ${
              isWide ? 'text-white/80' : 'text-slate-500'
            }`}
          >
            {isWide ? (
              isOnline ? (
                <Wifi className="w-3 h-3 shrink-0" />
              ) : (
                <WifiOff className="w-3 h-3 shrink-0" />
              )
            ) : (
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${
                  isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
            )}
            <span className="truncate">
              {user ? `${user.name} · ` : ''}
              {isOnline ? t.online : t.offline}
            </span>
            {!isAdmin && queuedSyncCount > 0 && (
              <span className="shrink-0">• {t.syncQueued(queuedSyncCount)}</span>
            )}
          </div>
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1.5 text-[11px] font-bold transition-colors ${
              isWide
                ? 'bg-white/20 text-white active:bg-white/30'
                : 'bg-slate-50 border border-slate-200 text-slate-700 active:bg-slate-100'
            }`}
            title="Switch language"
          >
            <Globe className="w-3.5 h-3.5 opacity-75" />
            <span>{lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
          </button>

          {allowedPortals.length > 1 && (
            <div
              className={`inline-flex rounded-xl p-0.5 text-[11px] font-bold ${
                isWide ? 'bg-black/20' : 'bg-slate-100 border border-slate-200'
              }`}
            >
              {allowedPortals.includes('staff') && (
                <button
                  type="button"
                  onClick={() => setPortal('staff')}
                  className={`rounded-lg px-2 py-1 ${
                    portal === 'staff'
                      ? isWide
                        ? 'bg-white text-emerald-800'
                        : 'bg-white text-slate-900 shadow-sm'
                      : isWide
                      ? 'text-white/80'
                      : 'text-slate-500'
                  }`}
                >
                  Staff
                </button>
              )}
              {allowedPortals.includes('owner') && (
                <button
                  type="button"
                  onClick={() => setPortal('owner')}
                  className={`rounded-lg px-2 py-1 ${
                    isOwner
                      ? 'bg-white text-slate-900 shadow-sm'
                      : isWide
                      ? 'text-white/80'
                      : 'text-slate-500'
                  }`}
                >
                  Owner
                </button>
              )}
              {allowedPortals.includes('admin') && (
                <button
                  type="button"
                  onClick={() => setPortal('admin')}
                  className={`rounded-lg px-2 py-1 ${
                    isAdmin ? 'bg-white text-indigo-800 shadow-sm' : 'text-white/80'
                  }`}
                >
                  Admin
                </button>
              )}
            </div>
          )}

          {!isAdmin && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void syncNow()}
              aria-label={queuedSyncCount > 0 ? `Sync Now (${queuedSyncCount})` : t.syncNow}
              className={`relative inline-flex items-center justify-center rounded-full shadow-sm transition-colors disabled:opacity-70 ${
                isWide
                  ? `gap-1 px-2.5 py-1.5 text-xs font-bold ${syncButtonClass}`
                  : hasSyncError
                  ? 'w-9 h-9 bg-red-50 border border-red-200 text-red-600'
                  : queuedSyncCount > 0 || !isOnline || syncing
                  ? 'w-9 h-9 bg-amber-50 border border-amber-300 text-amber-600'
                  : 'w-9 h-9 bg-white border border-slate-200 text-emerald-600'
              }`}
              title={hasSyncError ? 'Sync issue' : queuedSyncCount > 0 || !isOnline ? 'Pending sync' : 'Synced'}
            >
              <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
              {isWide ? (
                <span>{queuedSyncCount > 0 ? queuedSyncCount : t.syncNow}</span>
              ) : (
                queuedSyncCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-amber-500 text-[9px] font-extrabold text-slate-950 flex items-center justify-center">
                    {queuedSyncCount}
                  </span>
                )
              )}
            </button>
          )}

          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className={`inline-flex items-center justify-center rounded-full transition-colors ${
                isWide
                  ? 'w-9 h-9 bg-white/15 text-white hover:bg-white/25 active:bg-white/30'
                  : 'w-9 h-9 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
              title={lang === 'ta' ? 'வெளியேறு' : 'Sign out'}
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Admin Renewal Notification Banner */}
      {isTenantUser && tenantControl?.notice?.message && (
        <div className="bg-indigo-50 border-b border-indigo-200 px-4 py-2.5 text-xs text-indigo-900 flex items-center justify-between gap-3">
          <div className="font-semibold">{tenantControl.notice.message}</div>
          <button
            type="button"
            onClick={() => void dismissTenantNotice()}
            className="shrink-0 rounded-lg bg-indigo-700 px-2 py-1 text-[11px] font-bold text-white"
          >
            {lang === 'ta' ? 'சரி' : 'OK'}
          </button>
        </div>
      )}

      {/* Non-technical entitlement / offline warnings */}
      {entitlementDecision?.showGraceWarning && (
        <div className="bg-amber-100 border-b border-amber-200 px-4 py-2 text-xs font-semibold text-amber-900 flex items-start gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            {entitlementDecision.effectiveState === 'grace' &&
            entitlementDecision.graceDaysRemaining !== null
              ? t.graceWarning(entitlementDecision.graceDaysRemaining)
              : t.expiredBlockedNew}
          </span>
        </div>
      )}
      {entitlementDecision?.showOfflineAllowanceWarning && (
        <div className="bg-orange-100 border-b border-orange-200 px-4 py-1.5 text-xs font-semibold text-orange-900">
          {t.offlineAllowanceWarning}
        </div>
      )}
      {entitlementDecision?.clockSuspect && (
        <div className="bg-red-100 border-b border-red-200 px-4 py-1.5 text-xs font-semibold text-red-900">
          {t.clockSuspectWarning}
        </div>
      )}

      {/* Main Content */}
      <main
        className={`flex-1 overflow-y-auto ${
          isWide ? 'pb-[calc(1.5rem+env(safe-area-inset-bottom))]' : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))]'
        }`}
      >
        {isAdmin ? (
          <AdminPortal />
        ) : isOwner ? (
          <OwnerPortal />
        ) : (
          <>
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
            {tab === 'orders' && <OrdersScreen onSelectReturn={handleOpenReturn} />}
            {tab === 'today_money' && <TodayMoneyScreen />}
          </>
        )}
      </main>

      {/* Staff Bottom Navigation */}
      {!isWide && (
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-20 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-6 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-lg">
          {navItems.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex flex-col items-center justify-center rounded-xl py-1.5 min-h-[48px] px-0.5 text-[10px] font-bold transition-colors active:scale-95 ${
                  active ? 'text-emerald-700 bg-emerald-50' : 'text-slate-500'
                }`}
              >
                {item.icon}
                <span className="mt-0.5 truncate max-w-full">{item.label}</span>
              </button>
            );
          })}
        </nav>
      )}
    </div>
  );
}
