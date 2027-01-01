import React, { useMemo, useState } from 'react';
import { History, PackagePlus } from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
import type { StockMovement } from '../core/types';
import { getOwnerStrings } from './ownerI18n';
import { OwnerItemsTab } from './OwnerItemsTab';

type StockSubTab = 'manage_items' | 'ledger';

function reasonLabel(reason: StockMovement['reason'], lang: 'ta' | 'en'): string {
  if (lang === 'ta') {
    switch (reason) {
      case 'rent_out':
        return 'வாடகைக்கு கொடுத்தது';
      case 'return_in':
        return 'திரும்பப் பெற்றது';
      case 'damage':
        return 'சேதம்';
      case 'restock':
        return 'மீண்டும் நிரப்பியது';
      case 'allocation':
        return 'கையிருப்பு சேர்ப்பு';
    }
  }
  switch (reason) {
    case 'rent_out':
      return 'Rented Out';
    case 'return_in':
      return 'Returned';
    case 'damage':
      return 'Damaged';
    case 'restock':
      return 'Restocked';
    case 'allocation':
      return 'Stock Added/Updated';
  }
}

function reasonBadgeClass(reason: StockMovement['reason']): string {
  switch (reason) {
    case 'rent_out':
      return 'bg-amber-100 text-amber-800';
    case 'return_in':
      return 'bg-emerald-100 text-emerald-800';
    case 'damage':
      return 'bg-red-100 text-red-700';
    case 'restock':
      return 'bg-blue-100 text-blue-700';
    case 'allocation':
      return 'bg-indigo-100 text-indigo-800';
  }
}

export const OwnerStockTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang);
  const stockStr = s.stock;
  const { products, branches, rentals, stockMovements } = useRentalStore();
  const [subTab, setSubTab] = useState<StockSubTab>('manage_items');
  const [actionFilter, setActionFilter] = useState<string>('ALL');

  const filteredMovements = useMemo(() => {
    if (actionFilter === 'ALL') return stockMovements;
    return stockMovements.filter((m) => m.reason === actionFilter);
  }, [stockMovements, actionFilter]);

  const ledgerTabLabel = lang === 'ta' ? 'கையிருப்பு வரலாறு' : 'Stock History';

  return (
    <div className="space-y-4">
      {/* Sub-tabs inside Stock */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setSubTab('manage_items')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold border transition-colors ${
            subTab === 'manage_items'
              ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <PackagePlus className="w-3.5 h-3.5" />
          <span>{s.tabs.items}</span>
        </button>

        <button
          type="button"
          onClick={() => setSubTab('ledger')}
          className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-3 py-2 text-xs font-bold border transition-colors ${
            subTab === 'ledger'
              ? 'bg-emerald-700 border-emerald-700 text-white shadow-sm'
              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
          }`}
        >
          <History className="w-3.5 h-3.5" />
          <span>
            {ledgerTabLabel} ({stockMovements.length})
          </span>
        </button>
      </div>

      {/* Manage Items (includes Predefined Items picker, Add custom, Edit, Delete/Archive) */}
      {subTab === 'manage_items' && <OwnerItemsTab />}

      {/* Stock History Excel-like table */}
      {subTab === 'ledger' && (
        <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-bold text-sm text-slate-900">
                {ledgerTabLabel} ({filteredMovements.length})
              </h3>
              <p className="text-[11px] text-slate-500">
                {lang === 'ta'
                  ? 'ஒவ்வொரு வாடகை, திரும்பப் பெறுதல், சேதம் மற்றும் கையிருப்பு மாற்றத்தின் முழுப் பதிவு.'
                  : 'Complete log of every item rented out, returned, damaged, or added to stock.'}
              </p>
            </div>

            <select
              value={actionFilter}
              onChange={(e) => setActionFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="ALL">{lang === 'ta' ? 'அனைத்து செயல்கள்' : 'All Actions'}</option>
              <option value="rent_out">{reasonLabel('rent_out', lang)}</option>
              <option value="return_in">{reasonLabel('return_in', lang)}</option>
              <option value="damage">{reasonLabel('damage', lang)}</option>
              <option value="allocation">{reasonLabel('allocation', lang)}</option>
            </select>
          </div>

          {filteredMovements.length === 0 ? (
            <p className="text-xs text-slate-500">{stockStr.emptyLedger}</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[680px] border-collapse text-xs text-left">
                <thead className="bg-slate-100 text-slate-700 uppercase tracking-wide text-[11px]">
                  <tr>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'தேதி / நேரம்' : 'Date & Time'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'பொருள்' : 'Item'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'செயல்' : 'Action'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'வாடிக்கையாளர்' : 'Customer'}
                    </th>
                    <th className="border-b border-r border-slate-200 px-3 py-2 font-bold">
                      {lang === 'ta' ? 'கிளை' : 'Branch'}
                    </th>
                    <th className="border-b border-slate-200 px-3 py-2 font-bold text-right">
                      {lang === 'ta' ? 'மாற்றம்' : 'Qty Change'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {filteredMovements.map((m, idx) => {
                    const prod = products.find((p) => p.id === m.productId);
                    const branch = branches.find((b) => b.id === m.branchId);
                    const rental = m.rentalId
                      ? rentals.find((r) => r.id === m.rentalId)
                      : undefined;
                    return (
                      <tr key={m.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/70'}>
                        <td className="border-r border-slate-200 px-3 py-2 text-slate-600 whitespace-nowrap">
                          {new Date(m.createdAt).toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 font-semibold text-slate-900 whitespace-nowrap">
                          {prod ? (lang === 'ta' ? prod.nameTa : prod.nameEn) : m.productId}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold ${reasonBadgeClass(
                              m.reason
                            )}`}
                          >
                            {reasonLabel(m.reason, lang)}
                          </span>
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 text-slate-700 whitespace-nowrap">
                          {rental ? rental.customerName : '—'}
                        </td>
                        <td className="border-r border-slate-200 px-3 py-2 text-slate-600 whitespace-nowrap">
                          {branch ? branch.name : lang === 'ta' ? 'முதன்மை கிளை' : 'Main Branch'}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-extrabold whitespace-nowrap ${
                            m.deltaQty >= 0 ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {m.deltaQty >= 0 ? `+${m.deltaQty}` : m.deltaQty}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
