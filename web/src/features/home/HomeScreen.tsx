import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ClipboardList,
  Clock,
  Store,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../../core/authContext';
import { useLanguage } from '../../core/i18n';
import { useRentalStore } from '../../core/rentalStore';
import type { StaffTab } from '../../core/types';

interface Props {
  onNavigate: (tab: StaffTab) => void;
}

export const HomeScreen: React.FC<Props> = ({ onNavigate }) => {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const { pendingRentals, rentals, todayNetMoney, entitlementDecision } = useRentalStore();
  const overdueCount = pendingRentals.filter(
    (r) => Date.parse(r.expectedReturnAt) < Date.now()
  ).length;

  const giveRentBlocked = entitlementDecision ? !entitlementDecision.canCreateNewRental : false;

  const tiles: Array<{
    tab: StaffTab;
    label: string;
    iconBg: string;
    badgeBg: string;
    icon: React.ReactNode;
    badge?: string;
  }> = [
    {
      tab: 'give_rent',
      label: t.giveRent,
      iconBg: giveRentBlocked ? 'bg-slate-400' : 'bg-emerald-700',
      badgeBg: 'bg-emerald-700',
      icon: <ArrowUpRight className="w-8 h-8" />,
      badge: giveRentBlocked ? (lang === 'ta' ? 'நிறுத்தம்' : 'Paused') : undefined,
    },
    {
      tab: 'return',
      label: t.returnItem,
      iconBg: 'bg-blue-600',
      badgeBg: 'bg-blue-500',
      icon: <ArrowDownLeft className="w-8 h-8" />,
      badge: pendingRentals.length > 0 ? `${pendingRentals.length}` : undefined,
    },
    {
      tab: 'pending',
      label: t.pending,
      iconBg: overdueCount > 0 ? 'bg-red-600' : 'bg-orange-500',
      badgeBg: overdueCount > 0 ? 'bg-red-600' : 'bg-orange-500',
      icon: <Clock className="w-8 h-8" />,
      badge:
        overdueCount > 0
          ? `${overdueCount} ${t.overdueBadge}`
          : pendingRentals.length > 0
          ? `${pendingRentals.length}`
          : undefined,
    },
    {
      tab: 'today_money',
      label: t.todayMoney,
      iconBg: 'bg-teal-700',
      badgeBg: 'bg-teal-700',
      icon: <Wallet className="w-8 h-8" />,
      badge: `₹${todayNetMoney.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`,
    },
  ];

  return (
    <div className="p-3 space-y-2.5">
      {/* Elevated Shop Name Showcase Card */}
      <div className="rounded-2xl border border-emerald-200/80 bg-white shadow-md p-3.5 space-y-2.5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 shrink-0 rounded-2xl bg-gradient-to-br from-emerald-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
            <Store className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
              {lang === 'ta' ? 'மகிழ் - வாடகை' : 'Makizh - Vadakai'}
            </div>
            <h2 className="text-base font-extrabold text-slate-900 leading-tight break-words">
              {user?.businessName || (lang === 'ta' ? 'உங்கள் கடை' : 'Your Rental Shop')}
            </h2>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-center">
          <div>
            <div className="text-sm font-extrabold text-amber-600">{pendingRentals.length}</div>
            <div className="text-[10px] font-medium text-slate-500">
              {lang === 'ta' ? 'பாக்கி' : 'Pending'}
            </div>
          </div>
          <div>
            <div className="text-sm font-extrabold text-slate-900">{rentals.length}</div>
            <div className="text-[10px] font-medium text-slate-500">
              {lang === 'ta' ? 'ஆர்டர்கள்' : 'Orders'}
            </div>
          </div>
          <div>
            <div className="text-sm font-extrabold text-emerald-700">
              ₹{todayNetMoney.toLocaleString('en-IN', { maximumFractionDigits: 0 })}
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              {lang === 'ta' ? 'இன்று' : 'Today'}
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {tiles.map((tile) => (
          <button
            key={tile.tab}
            type="button"
            onClick={() => onNavigate(tile.tab)}
            className="relative flex flex-col items-center justify-center rounded-2xl bg-white border border-slate-100 p-3.5 min-h-[128px] text-slate-900 shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
          >
            {tile.badge && (
              <span
                className={`${tile.badgeBg} absolute top-2.5 right-2.5 rounded-full px-2 py-0.5 text-[11px] font-bold text-white shadow-sm`}
              >
                {tile.badge}
              </span>
            )}
            <div className={`${tile.iconBg} mb-2.5 rounded-xl p-2.5 text-white shadow-sm`}>
              {tile.icon}
            </div>
            <span className="text-center text-base font-extrabold leading-snug text-slate-900">
              {tile.label}
            </span>
          </button>
        ))}
      </div>

      <button
        type="button"
        onClick={() => onNavigate('orders')}
        className="w-full relative flex items-center justify-center gap-3 rounded-3xl bg-indigo-600 active:bg-indigo-700 p-4 text-white shadow-md transition-transform active:scale-[0.98]"
      >
        <div className="rounded-2xl bg-white/20 p-2.5">
          <ClipboardList className="w-6 h-6" />
        </div>
        <span className="text-base font-extrabold">{t.orders}</span>
        {rentals.length > 0 && (
          <span className="absolute top-3 right-4 rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-bold backdrop-blur-sm">
            {rentals.length}
          </span>
        )}
      </button>
    </div>
  );
};
