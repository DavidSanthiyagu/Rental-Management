import React, { useState } from 'react';
import { Boxes, Save } from 'lucide-react';
import { DEMO_DEVICE_ID, useRentalStore } from '../core/rentalStore';

export const OwnerStockTab: React.FC = () => {
  const { products, stockMovements, updateProductAllocation } = useRentalStore();
  const [draftQty, setDraftQty] = useState<Record<string, string>>({});
  const [savedId, setSavedId] = useState<string | null>(null);

  const handleSave = async (productId: string, fallback: number) => {
    const val = Number(draftQty[productId] ?? fallback);
    if (Number.isNaN(val) || val < 0) return;
    await updateProductAllocation({ productId, newPreallocatedQty: val });
    setSavedId(productId);
    setTimeout(() => setSavedId((curr) => (curr === productId ? null : curr)), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Boxes className="w-4 h-4 text-emerald-700" />
            Exclusive Offline Allocations ({DEMO_DEVICE_ID})
          </h3>
        </div>
        <p className="text-xs text-slate-500">
          Each phone receives an exclusive offline quota per product so multiple phones in a branch cannot double-allocate while offline.
        </p>

        <div className="space-y-2.5">
          {products.map((p) => {
            const avail = p.preallocatedQty - p.usedQty;
            const inputVal = draftQty[p.id] ?? String(p.preallocatedQty);
            return (
              <div
                key={p.id}
                className="rounded-xl border border-slate-200 p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div>
                  <div className="font-bold text-sm text-slate-900">
                    {p.nameTa} <span className="text-slate-400 font-normal">({p.nameEn})</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Used: <strong>{p.usedQty}</strong> · Available offline:{' '}
                    <strong className={avail > 0 ? 'text-emerald-700' : 'text-red-600'}>
                      {avail}
                    </strong>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <label className="text-xs text-slate-600 flex items-center gap-1.5">
                    <span>Quota</span>
                    <input
                      type="number"
                      min={p.usedQty}
                      value={inputVal}
                      onChange={(e) =>
                        setDraftQty((prev) => ({ ...prev, [p.id]: e.target.value }))
                      }
                      className="w-20 rounded-lg border border-slate-300 px-2 py-1.5 text-sm font-bold text-right"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => void handleSave(p.id, p.preallocatedQty)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-bold text-white hover:bg-slate-800"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savedId === p.id ? 'Saved' : 'Update'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Recent Stock Movements */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
        <h3 className="font-bold text-sm text-slate-900">
          Stock Movements Ledger ({stockMovements.length})
        </h3>
        {stockMovements.length === 0 ? (
          <p className="text-xs text-slate-500">
            Stock changes from rentals, returns, damages, and quota updates will appear here.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
            {stockMovements.slice(0, 20).map((m) => {
              const prod = products.find((p) => p.id === m.productId);
              return (
                <div key={m.id} className="py-2 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-semibold text-slate-800">
                      {prod?.nameTa ?? m.productId}
                    </span>{' '}
                    <span className="text-slate-500">· {m.reason}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`font-bold ${
                        m.deltaQty >= 0 ? 'text-emerald-700' : 'text-red-600'
                      }`}
                    >
                      {m.deltaQty >= 0 ? `+${m.deltaQty}` : m.deltaQty}
                    </span>
                    <span className="text-slate-400">
                      {new Date(m.createdAt).toLocaleTimeString()}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
