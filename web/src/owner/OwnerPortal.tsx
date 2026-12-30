import React, { useState } from 'react';
import {
  Boxes,
  ClipboardCheck,
  LayoutDashboard,
  PackagePlus,
  ShieldCheck,
  Tags,
} from 'lucide-react';
import { OwnerOverviewTab } from './OwnerOverviewTab';
import { OwnerItemsTab } from './OwnerItemsTab';
import { OwnerStockTab } from './OwnerStockTab';
import { OwnerPricingTab } from './OwnerPricingTab';
import { OwnerStaffTab } from './OwnerStaffTab';
import { OwnerCorrectionsTab } from './OwnerCorrectionsTab';

type OwnerTab = 'overview' | 'items' | 'stock' | 'pricing' | 'staff' | 'corrections';

export const OwnerPortal: React.FC = () => {
  const [activeTab, setActiveTab] = useState<OwnerTab>('overview');

  const tabs: Array<{ id: OwnerTab; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'items', label: 'Items', icon: <PackagePlus className="w-4 h-4" /> },
    { id: 'stock', label: 'Stock', icon: <Boxes className="w-4 h-4" /> },
    { id: 'pricing', label: 'Pricing', icon: <Tags className="w-4 h-4" /> },
    { id: 'staff', label: 'Staff RBAC', icon: <ShieldCheck className="w-4 h-4" /> },
    { id: 'corrections', label: 'Corrections', icon: <ClipboardCheck className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-4 p-4 pb-10">
      <div className="flex gap-2 overflow-x-auto pb-1">
        {tabs.map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold transition-colors ${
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
      {activeTab === 'items' && <OwnerItemsTab />}
      {activeTab === 'stock' && <OwnerStockTab />}
      {activeTab === 'pricing' && <OwnerPricingTab />}
      {activeTab === 'staff' && <OwnerStaffTab />}
      {activeTab === 'corrections' && <OwnerCorrectionsTab />}
    </div>
  );
};
