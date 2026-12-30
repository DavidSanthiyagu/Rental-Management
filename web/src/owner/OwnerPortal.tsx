import React, { useState } from 'react';
import {
  BarChart3,
  Boxes,
  Building2,
  ClipboardCheck,
  LayoutDashboard,
  PackagePlus,
  ShieldCheck,
  Tags,
} from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { getOwnerStrings } from './ownerI18n';
import { OwnerOverviewTab } from './OwnerOverviewTab';
import { OwnerBranchesTab } from './OwnerBranchesTab';
import { OwnerItemsTab } from './OwnerItemsTab';
import { OwnerStockTab } from './OwnerStockTab';
import { OwnerPricingTab } from './OwnerPricingTab';
import { OwnerStaffTab } from './OwnerStaffTab';
import { OwnerCorrectionsTab } from './OwnerCorrectionsTab';
import { OwnerReportsTab } from './OwnerReportsTab';

type OwnerTab =
  | 'overview'
  | 'reports'
  | 'branches'
  | 'items'
  | 'stock'
  | 'pricing'
  | 'staff'
  | 'corrections';

export const OwnerPortal: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang);
  const [activeTab, setActiveTab] = useState<OwnerTab>('overview');

  const tabs: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: s.tabs.overview, icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'reports', label: s.tabs.reports, icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'branches', label: s.tabs.branches, icon: <Building2 className="w-4 h-4" /> },
    { id: 'items', label: s.tabs.items, icon: <PackagePlus className="w-4 h-4" /> },
    { id: 'stock', label: s.tabs.stock, icon: <Boxes className="w-4 h-4" /> },
    { id: 'pricing', label: s.tabs.pricing, icon: <Tags className="w-4 h-4" /> },
    { id: 'staff', label: s.tabs.staff, icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'corrections', label: s.tabs.corrections, icon: <ClipboardCheck className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-4 p-3 sm:p-4 pb-10">
      <div className="no-scrollbar flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`snap-start inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3.5 py-2.5 min-h-[40px] text-xs font-bold transition-colors active:scale-95 ${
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

      {activeTab === 'overview' && <OwnerOverviewTab />}
      {activeTab === 'reports' && <OwnerReportsTab />}
      {activeTab === 'branches' && <OwnerBranchesTab />}
      {activeTab === 'items' && <OwnerItemsTab />}
      {activeTab === 'stock' && <OwnerStockTab />}
      {activeTab === 'pricing' && <OwnerPricingTab />}
      {activeTab === 'staff' && <OwnerStaffTab />}
      {activeTab === 'corrections' && <OwnerCorrectionsTab />}
    </div>
  );
};
