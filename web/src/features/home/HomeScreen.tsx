import React from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Clock,
  Wallet,
} from 'lucide-react';
import { useLanguage } from '../../core/i18n';
import { useRentalStore } from '../../core/rentalStore';
import type { StaffTab } from '../../core/types';

interface Props {
  onNavigate: (tab: StaffTab) => void;
}

export const HomeScreen: React.FC<Props> = ({ onNavigate }) => {
  const { t, lang } = useLanguage();
  const { pendingRentals, todayNetMoney, entitlementDecision } = useRentalStore();
  const overdueCount = pendingRentals.filter(
    (r) => Date.parse(r.expectedReturnAt) < Date.now()
  ).length;

  const giveRentBlocked = entitlementDecision ? !entitlementDecision.canCreateNewRental : false;

  const tiles: Array<{
    tab: StaffTab;
    label: string;
    bg: string;
    icon: React.ReactNode;
    badge?: string;
    disabled?: boolean;
  }> = [
    {
      tab: 'give_rent',
      label: t.giveRent,
      bg: giveRentBlocked ? 'bg-slate-400' : 'bg-emerald-700 active:bg-emerald-800',
      icon: <ArrowUpRight className="w-10 h-10" />,
      badge: giveRentBlocked ? (lang === 'ta' ? 'நிறுத்தம்' : 'Paused') : undefined,
    },
    {
      tab: 'return',
      label: t.returnItem,
      bg: 'bg-blue-700 active:bg-blue-800',
      icon: <ArrowDownLeft className="w-10 h-10" />,
      badge: pendingRentals.length > 0 ? `${pendingRentals.length}` : undefined,
    },
    {
      tab: 'pending',
      label: t.pending,
      bg: overdueCount > 0 ? 'bg-red-600 active:bg-red-700' : 'bg-amber-600 active:bg-amber-700',
      icon: <Clock className="w-10 h-10" />,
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
      bg: 'bg-teal-700 active:bg-teal-800',
      icon: <Wallet className="w-10 h-10" />,
      badge: `₹${todayNetMoney.toFixed(0)}`,
    },
  ];

  return (
    <div className="p-4 space-y-4">
      <div className="grid grid-cols-2 gap-4">
        {tiles.map((tile) => (
          <button
            key={tile.tab}
            type="button"
            onClick={() => onNavigate(tile.tab)}
            className={`${tile.bg} relative flex flex-col items-center justify-center rounded-3xl p-5 min-h-[168px] text-white shadow-md transition-transform active:scale-[0.98]`}
          >
            {tile.badge && (
              <span className="absolute top-3 right-3 rounded-full bg-white/25 px-2.5 py-0.5 text-xs font-bold backdrop-blur-sm">
                {tile.badge}
              </span>
            )}
            <div className="mb-3 rounded-2xl bg-white/20 p-3">{tile.icon}</div>
            <span className="text-center text-base font-bold leading-snug">
              {tile.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
};
