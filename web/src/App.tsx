import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Bell,
  Boxes,
  Building2,
  ClipboardList,
  Clock,
  CreditCard,
  Globe,
  History,
  Home,
  Layers,
  LayoutDashboard,
  LogOut,
  Percent,
  RefreshCw,
  Settings,
  SlidersHorizontal,
  Wallet,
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
import { OwnerPortal, type OwnerTab } from './owner/OwnerPortal';
import { getOwnerStrings } from './owner/ownerI18n';
import { AdminPortal, type AdminTab } from './admin/AdminPortal';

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
  const { user, isAuthRequired, logout } = useAuth();
  const { t, lang, toggleLang } = useLanguage();
  const [portal, setPortal] = useState<'staff' | 'owner' | 'admin'>('staff');
  const [ownerTab, setOwnerTab] = useState<OwnerTab>('home');
  const [adminTab, setAdminTab] = useState<AdminTab>('home');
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

  const ownerStrings = getOwnerStrings(lang);
  const ownerNavItems: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: t.home, icon: <Home className="w-5 h-5" /> },
    { id: 'overview', label: ownerStrings.tabs.overview, icon: <LayoutDashboard className="w-5 h-5" /> },
    { id: 'stock', label: ownerStrings.tabs.stock, icon: <Boxes className="w-5 h-5" /> },
    { id: 'stock_history', label: lang === 'ta' ? 'விற்பனைகள்' : 'Orders', icon: <History className="w-5 h-5" /> },
    { id: 'configuration', label: ownerStrings.tabs.configuration, icon: <SlidersHorizontal className="w-5 h-5" /> },
  ];

  const adminNavItems: Array<{ id: AdminTab; label: string; icon: React.ReactNode }> = [
    { id: 'home', label: 'Home', icon: <Home className="w-5 h-5" /> },
    { id: 'plans', label: 'Plans', icon: <Layers className="w-5 h-5" /> },
    { id: 'businesses', label: 'Shops', icon: <Building2 className="w-5 h-5" /> },
    { id: 'promotions', label: 'Promos', icon: <Percent className="w-5 h-5" /> },
    { id: 'payments', label: 'Pay', icon: <CreditCard className="w-5 h-5" /> },
    { id: 'audit', label: 'Audit', icon: <History className="w-5 h-5" /> },
  ];

  const isOwner = portal === 'owner';
  const isAdmin = portal === 'admin';

  return (
    <div className="mx-auto min-h-dvh bg-slate-50 flex flex-col shadow-sm transition-all max-w-md">
      {/* Header */}
      <header className="sticky top-0 z-20 px-2.5 sm:px-3 pt-[calc(0.6rem+env(safe-area-inset-top))] pb-2 flex items-center justify-between gap-1.5 bg-white text-slate-900 border-b border-slate-200">
        <button
          type="button"
          onClick={() => {
            if (isAdmin) setAdminTab('home');
            else if (isOwner) setOwnerTab('home');
            else setTab('home');
          }}
          className="flex items-center gap-1.5 text-left min-w-0 shrink-0"
        >
          <div className="w-7 h-7 shrink-0 rounded-lg bg-gradient-to-br from-emerald-500 to-indigo-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/20">
            <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 10.5L12 3l9 7.5" />
              <path d="M6 10v9a1 1 0 001 1h10a1 1 0 001-1v-9" />
              <path d="M9.5 14.5l2.5 3.5 2.5-3.5" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-sm font-extrabold leading-tight whitespace-nowrap">
              {isAdmin ? 'Admin' : lang === 'ta' ? 'வாடகை' : 'Vadakai'}
            </div>
            <div className="flex items-center gap-1 text-[9px] mt-0.5 text-slate-500">
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  isOnline ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span className="truncate max-w-[78px]">
                {isOnline ? t.online : t.offline}
              </span>
            </div>
          </div>
        </button>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={toggleLang}
            className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-[10px] font-bold transition-colors bg-slate-50 border border-slate-200 text-slate-700 active:bg-slate-100"
            title="Switch language"
          >
            <Globe className="w-3 h-3 opacity-75" />
            <span>{lang === 'ta' ? 'EN' : 'தமிழ்'}</span>
          </button>

          {allowedPortals.length > 1 && (
            <div className="inline-flex rounded-full p-0.5 text-[10px] font-bold bg-slate-100 border border-slate-200">
              {allowedPortals.includes('staff') && (
                <button
                  type="button"
                  onClick={() => setPortal('staff')}
                  className={`rounded-full px-2 py-0.5 ${
                    portal === 'staff'
                      ? 'bg-emerald-600 text-white shadow-sm'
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
                  className={`rounded-full px-2 py-0.5 ${
                    isOwner
                      ? 'bg-indigo-600 text-white shadow-sm'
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
                  className={`rounded-full px-2 py-0.5 ${
                    isAdmin ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-500'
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
                hasSyncError
                  ? 'w-8 h-8 bg-red-50 border border-red-200 text-red-600'
                  : queuedSyncCount > 0 || !isOnline || syncing
                  ? 'w-8 h-8 bg-amber-50 border border-amber-300 text-amber-600'
                  : 'w-8 h-8 bg-white border border-slate-200 text-emerald-600'
              }`}
              title={hasSyncError ? 'Sync issue' : queuedSyncCount > 0 || !isOnline ? 'Pending sync' : 'Synced'}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              {queuedSyncCount > 0 && (
                <span className="absolute -top-1 -right-1 min-w-[15px] h-[15px] px-1 rounded-full bg-amber-500 text-[9px] font-extrabold text-slate-950 flex items-center justify-center">
                  {queuedSyncCount}
                </span>
              )}
            </button>
          )}

          {isOwner && (
            <button
              type="button"
              onClick={() => setOwnerTab(ownerTab === 'settings' ? 'home' : 'settings')}
              title={ownerStrings.tabs.settings}
              aria-label={ownerStrings.tabs.settings}
              className={`inline-flex items-center justify-center w-8 h-8 rounded-full border transition-colors ${
                ownerTab === 'settings'
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          )}

          {user && (
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center justify-center rounded-full transition-colors w-8 h-8 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
              title={lang === 'ta' ? 'வெளியேறு' : 'Sign out'}
              aria-label="Sign out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Admin Notification Banner */}
      {isTenantUser && tenantControl?.notice?.message && (
        <div className="mx-3 mt-2.5 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 text-white px-3 py-2.5 shadow-md shadow-indigo-600/25 flex items-center gap-2.5">
          <div className="w-8 h-8 shrink-0 rounded-xl bg-white/20 flex items-center justify-center">
            <Bell className="w-4 h-4 text-white" />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-100 leading-none">
              {lang === 'ta' ? 'அறிவிப்பு' : 'Announcement'}
            </div>
            <div className="text-xs font-semibold leading-snug mt-0.5 break-words">
              {tenantControl.notice.message}
            </div>
          </div>
          <button
            type="button"
            onClick={() => void dismissTenantNotice()}
            className="shrink-0 rounded-full bg-white px-3.5 py-1 text-[11px] font-extrabold text-indigo-700 shadow-sm active:scale-95 transition-transform"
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
      <main className="flex-1 overflow-y-auto pb-[calc(5.25rem+env(safe-area-inset-bottom))]">
        {isAdmin ? (
          <AdminPortal activeTab={adminTab} onChangeTab={setAdminTab} />
        ) : isOwner ? (
          <OwnerPortal activeTab={ownerTab} onChangeTab={setOwnerTab} />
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

      {/* Admin Bottom Navigation */}
      {isAdmin && (
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-20 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-6 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-lg">
          {adminNavItems.map((item) => {
            const active = adminTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setAdminTab(item.id)}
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

      {/* Owner Bottom Navigation */}
      {isOwner && (
        <nav className="fixed bottom-0 left-1/2 -translate-x-1/2 w-full max-w-md z-20 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 px-1 pt-1.5 pb-[calc(0.375rem+env(safe-area-inset-bottom))] shadow-lg">
          {ownerNavItems.map((item) => {
            const active = ownerTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setOwnerTab(item.id)}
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

      {/* Staff Bottom Navigation */}
      {!isOwner && !isAdmin && (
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
