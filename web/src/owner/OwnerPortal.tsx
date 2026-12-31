import React, { useState } from 'react';
import {
  Boxes,
  Building2,
  History,
  LayoutDashboard,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react';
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

type OwnerTab = 'overview' | 'stock' | 'stock_history' | 'configuration' | 'settings';
type ConfigSubTab = 'branches' | 'pricing' | 'staff' | 'corrections';

export const OwnerPortal: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang);
  const { branches } = useRentalStore();
  const [activeTab, setActiveTab] = useState<OwnerTab>('overview');
  const [configTab, setConfigTab] = useState<ConfigSubTab>('branches');
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const [selectedBranchId, setSelectedBranchId] = useState<string>('ALL');

  const tabs: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: s.tabs.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'stock', label: s.tabs.stock, icon: <Boxes className="w-4 h-4" /> },
    {
      id: 'stock_history',
      label: lang === 'ta' ? 'விற்பனைகள்' : 'Orders',
      icon: <History className="w-4 h-4" />,
    },
    { id: 'configuration', label: s.tabs.configuration, icon: <Settings className="w-4 h-4" /> },
    { id: 'settings', label: s.tabs.settings, icon: <SlidersHorizontal className="w-4 h-4" /> },
  ];

  const configSubTabs: Array<{ id: ConfigSubTab; label: string; icon: React.ReactNode }> = [
    { id: 'branches', label: s.tabs.branches, icon: <Building2 className="w-3.5 h-3.5" /> },
    { id: 'staff', label: s.tabs.staff, icon: <ShieldCheck className="w-3.5 h-3.5" /> },
    // Hidden for now — re-enable when needed:
    // { id: 'pricing', label: s.tabs.pricing, icon: <Tags className="w-3.5 h-3.5" /> },
    // { id: 'corrections', label: s.tabs.corrections, icon: <ClipboardCheck className="w-3.5 h-3.5" /> },
  ];

  return (
    <div className="space-y-3 p-2.5 sm:p-3 pb-8">
      {/* Main Owner Menu */}
      <div className="no-scrollbar flex gap-1.5 overflow-x-auto snap-x snap-mandatory pb-1.5 border-b border-slate-200 -mx-2.5 px-2.5 sm:mx-0 sm:px-0">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`snap-start inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 min-h-[34px] text-xs font-bold transition-colors active:scale-95 ${
                active
                  ? 'bg-slate-900 text-white shadow-sm'
                  : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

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
