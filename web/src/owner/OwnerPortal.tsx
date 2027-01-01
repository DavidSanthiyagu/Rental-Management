import React, { useState } from 'react';
import {
  Boxes,
  Building2,
  History,
  LayoutDashboard,
  ShieldCheck,
  SlidersHorizontal,
  Store,
} from 'lucide-react';
import { useAuth } from '../core/authContext';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
import { getOwnerStrings } from './ownerI18n';
import { OwnerOverviewTab } from './OwnerOverviewTab';
import { OwnerBranchesTab } from './OwnerBranchesTab';
import { OwnerItemsTab } from './OwnerItemsTab';
import { OwnerStockHistoryTab } from './OwnerStockHistoryTab';
import type { ReportPeriod } from './OwnerReportsTab';
import { OwnerPricingTab } from './OwnerPricingTab';
import { OwnerStaffTab } from './OwnerStaffTab';
import { OwnerCorrectionsTab } from './OwnerCorrectionsTab';
import { OwnerSettingsTab } from './OwnerSettingsTab';

export type OwnerTab = 'home' | 'overview' | 'stock' | 'stock_history' | 'configuration' | 'settings';
type ConfigSubTab = 'branches' | 'pricing' | 'staff' | 'corrections';

interface Props {
  activeTab: OwnerTab;
  onChangeTab: (tab: OwnerTab) => void;
}

export const OwnerPortal: React.FC<Props> = ({ activeTab, onChangeTab }) => {
  const { user } = useAuth();
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang);
  const { branches, products, rentals, todayNetMoney } = useRentalStore();
  const [configTab, setConfigTab] = useState<ConfigSubTab>('branches');
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');

  const ordersLabel = lang === 'ta' ? 'விற்பனைகள்' : 'Orders';

  const configSubTabs: Array<{ id: ConfigSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'branches', label: s.tabs.branches, icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'staff', label: s.tabs.staff, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    // Hidden for now — re-enable when needed:
    // { id: 'pricing', label: s.tabs.pricing, icon: <Tags className="w-3.5 h-3.5" /> },
    // { id: 'corrections', label: s.tabs.corrections, icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
  ];

  const homeTiles: Array<{
    tab: OwnerTab;
    label: string;
    iconBg: string;
    badgeBg: string;
    icon: React.ReactNode;
    badge?: string;
  }> = [
    {
      tab: 'overview',
      label: s.tabs.overview,
      iconBg: 'bg-emerald-700',
      badgeBg: 'bg-emerald-700',
      icon: <LayoutDashboard className="w-8 h-8" />,
      badge: `₹${todayNetMoney.toLocaleString('en-IN', { maximumFractionDigits: 0 })}`,
    },
    {
      tab: 'stock',
      label: s.tabs.stock,
      iconBg: 'bg-blue-600',
      badgeBg: 'bg-blue-500',
      icon: <Boxes className="w-8 h-8" />,
      badge: products.length > 0 ? `${products.length}` : undefined,
    },
    {
      tab: 'stock_history',
      label: ordersLabel,
      iconBg: 'bg-indigo-600',
      badgeBg: 'bg-indigo-500',
      icon: <History className="w-8 h-8" />,
      badge: rentals.length > 0 ? `${rentals.length}` : undefined,
    },
    {
      tab: 'configuration',
      label: s.tabs.configuration,
      iconBg: 'bg-teal-700',
      badgeBg: 'bg-teal-700',
      icon: <SlidersHorizontal className="w-8 h-8" />,
      badge: branches.length > 0 ? `${branches.length}` : undefined,
    },
  ];

  return (
    <div className="space-y-3 p-2.5 sm:p-3 pb-8">
      {/* Owner Home: Elevated Shop Card + 4 Large Boxes */}
      {activeTab === 'home' && (
        <div className="max-w-lg mx-auto pt-1 space-y-3">
          {/* Elevated Shop Name Showcase Card */}
          <div className="rounded-2xl border border-emerald-200/80 bg-white shadow-md p-4 space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 shrink-0 rounded-2xl bg-gradient-to-br from-emerald-600 to-indigo-600 text-white flex items-center justify-center shadow-md">
                <Store className="w-6 h-6" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                  {lang === 'ta' ? 'மகிழ் - வாடகை' : 'Makizh - Vadakai'}
                </div>
                <h2 className="text-lg font-extrabold text-slate-900 leading-tight break-words">
                  {user?.businessName || (lang === 'ta' ? 'உங்கள் கடை' : 'Your Rental Shop')}
                </h2>
              </div>
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200 text-center">
              <div>
                <div className="text-sm font-extrabold text-slate-900">{branches.length}</div>
                <div className="text-[10px] font-medium text-slate-500">
                  {lang === 'ta' ? 'கிளைகள்' : 'Branches'}
                </div>
              </div>
              <div>
                <div className="text-sm font-extrabold text-slate-900">{products.length}</div>
                <div className="text-[10px] font-medium text-slate-500">
                  {lang === 'ta' ? 'பொருட்கள்' : 'Items'}
                </div>
              </div>
              <div>
                <div className="text-sm font-extrabold text-emerald-700">{rentals.length}</div>
                <div className="text-[10px] font-medium text-slate-500">
                  {lang === 'ta' ? 'ஆர்டர்கள்' : 'Orders'}
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {homeTiles.map((tile) => (
              <button
                key={tile.tab}
                type="button"
                onClick={() => onChangeTab(tile.tab)}
                className="relative flex flex-col items-center justify-center rounded-2xl bg-white border border-slate-100 p-4 min-h-[140px] text-slate-900 shadow-sm hover:shadow-md transition-all active:scale-[0.98]"
              >
                {tile.badge && (
                  <span
                    className={`${tile.badgeBg} absolute top-2.5 right-2.5 rounded-full px-2 py-0.5 text-[11px] font-bold text-white shadow-sm`}
                  >
                    {tile.badge}
                  </span>
                )}
                <div className={`${tile.iconBg} mb-3 rounded-xl p-3 text-white shadow-sm`}>
                  {tile.icon}
                </div>
                <span className="text-center text-base font-extrabold leading-snug text-slate-900">
                  {tile.label}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Overview Filter bar (Orders filters live directly inside table headers) */}
      {activeTab === 'overview' && (
        <div className="no-scrollbar rounded-2xl bg-emerald-50/70 border border-emerald-200/80 px-2.5 py-2 flex items-center gap-1.5 overflow-x-auto flex-nowrap">
          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[10px] font-bold uppercase tracking-wide text-emerald-900 whitespace-nowrap">
              {lang === 'ta' ? 'வடிகட்டி' : 'Filters'}
            </span>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              aria-label="Filter by branch"
              className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 focus:border-emerald-700 focus:outline-none max-w-[160px]"
            >
              <option value="ALL">{lang === 'ta' ? 'கிளைகள்' : 'All Branches'}</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="ml-auto flex items-center gap-1.5 shrink-0">
            <select
              value={period}
              onChange={(e) => setPeriod(e.target.value as ReportPeriod)}
              aria-label="Filter by period"
              className="rounded-lg border border-emerald-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-800 focus:border-emerald-700 focus:outline-none"
            >
              <option value="daily">{s.reports.daily}</option>
              <option value="weekly">{s.reports.weekly}</option>
              <option value="monthly">{s.reports.monthly}</option>
            </select>
          </div>
        </div>
      )}

      {activeTab === 'overview' && (
        <OwnerOverviewTab period={period} branchFilter={selectedBranchId} />
      )}
      {activeTab === 'stock' && <OwnerItemsTab />}
      {activeTab === 'stock_history' && <OwnerStockHistoryTab />}
      {activeTab === 'settings' && <OwnerSettingsTab />}

      {activeTab === 'configuration' && (
        <div className="space-y-3">
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
            {configSubTabs.map((sub) => {
              const active = configTab === sub.id;
              return (
                <button
                  key={sub.id}
                  type="button"
                  onClick={() => setConfigTab(sub.id)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold border transition-colors ${
                    active
                      ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {sub.icon}
                  <span>{sub.label}</span>
                </button>
              );
            })}
          </div>

          {configTab === 'branches' && <OwnerBranchesTab />}
          {configTab === 'pricing' && <OwnerPricingTab />}
          {configTab === 'staff' && <OwnerStaffTab />}
          {configTab === 'corrections' && <OwnerCorrectionsTab />}
        </div>
      )}
    </div>
  );
};
