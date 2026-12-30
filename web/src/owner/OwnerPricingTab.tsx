import React, { useEffect, useState } from 'react';
import { Save, Tags } from 'lucide-react';
import { pricingEngine, useRentalStore } from '../core/rentalStore';
import type { RentalMode, RentalProduct } from '../core/types';

export const OwnerPricingTab: React.FC = () => {
  const { products, updateProductOverride } = useRentalStore();
  const [selectedId, setSelectedId] = useState<string>(products[0]?.id ?? '');
  const [scope, setScope] = useState<'branch' | 'global'>('branch');
  const [saved, setSaved] = useState(false);

  const product: RentalProduct | undefined = products.find((p) => p.id === selectedId) ?? products[0];

  const [rentalMode, setRentalMode] = useState<string>('');
  const [dailyRate, setDailyRate] = useState<string>('');
  const [hourlyRate, setHourlyRate] = useState<string>('');
  const [minCharge, setMinCharge] = useState<string>('');
  const [depositPerUnit, setDepositPerUnit] = useState<string>('');
  const [overdueRatePerUnit, setOverdueRatePerUnit] = useState<string>('');

  const loadDraft = (p: RentalProduct, targetScope: 'branch' | 'global') => {
    const ov = targetScope === 'branch' ? p.branchOverride : p.globalOverride;
    setRentalMode(ov?.rentalMode ?? '');
    setDailyRate(ov?.dailyRate !== undefined ? String(ov.dailyRate) : '');
    setHourlyRate(ov?.hourlyRate !== undefined ? String(ov.hourlyRate) : '');
    setMinCharge(ov?.minCharge !== undefined ? String(ov.minCharge) : '');
    setDepositPerUnit(ov?.depositPerUnit !== undefined ? String(ov.depositPerUnit) : '');
    setOverdueRatePerUnit(
      ov?.overdueRatePerUnit !== undefined ? String(ov.overdueRatePerUnit) : ''
    );
  };

  useEffect(() => {
    if (product) {
      loadDraft(product, scope);
    }
  }, [product?.id, scope]);

  if (!product) return null;

  const effectiveDaily = pricingEngine.snapshotFor(product, 'daily');
  const effectiveHourly = pricingEngine.snapshotFor(product, 'hourly');

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await updateProductOverride({
      productId: product.id,
      scope,
      override: {
        rentalMode: rentalMode ? (rentalMode as RentalMode) : undefined,
        dailyRate: dailyRate !== '' ? Number(dailyRate) : undefined,
        hourlyRate: hourlyRate !== '' ? Number(hourlyRate) : undefined,
        minCharge: minCharge !== '' ? Number(minCharge) : undefined,
        depositPerUnit: depositPerUnit !== '' ? Number(depositPerUnit) : undefined,
        overdueRatePerUnit:
          overdueRatePerUnit !== '' ? Number(overdueRatePerUnit) : undefined,
      },
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <Tags className="w-4 h-4 text-emerald-700" />
          Pricing Override Rules
        </h3>
        <p className="text-xs text-slate-500">
          Precedence: <strong>branch_product_override</strong> &gt;{' '}
          <strong>global_product_override</strong> &gt; <strong>branch_default</strong> &gt;{' '}
          <strong>business_default</strong>. Changes apply only to new checkouts (past rentals stay snapshotted).
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={product.id}
            onChange={(e) => {
              const next = products.find((p) => p.id === e.target.value);
              setSelectedId(e.target.value);
              if (next) loadDraft(next, scope);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
          >
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nameTa} ({p.nameEn})
              </option>
            ))}
          </select>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setScope('branch');
                loadDraft(product, 'branch');
              }}
              className={`rounded-lg py-1.5 ${
                scope === 'branch' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Branch Override
            </button>
            <button
              type="button"
              onClick={() => {
                setScope('global');
                loadDraft(product, 'global');
              }}
              className={`rounded-lg py-1.5 ${
                scope === 'global' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'
              }`}
            >
              Global Override
            </button>
          </div>
        </div>

        {/* Live Effective Preview */}
        <div className="grid grid-cols-2 gap-2 rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs">
          <div>
            <div className="text-emerald-800 font-bold">Effective Daily</div>
            <div className="text-base font-extrabold text-slate-900">₹{effectiveDaily.unitRate}</div>
            <div className="text-[11px] text-emerald-700">{effectiveDaily.source}</div>
          </div>
          <div>
            <div className="text-emerald-800 font-bold">Effective Hourly</div>
            <div className="text-base font-extrabold text-slate-900">₹{effectiveHourly.unitRate}</div>
            <div className="text-[11px] text-emerald-700">{effectiveHourly.source}</div>
          </div>
        </div>

        <form onSubmit={(e) => void handleSave(e)} className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <label className="text-xs text-slate-600 space-y-1">
            <span>Rental Mode</span>
            <select
              value={rentalMode}
              onChange={(e) => setRentalMode(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
            >
              <option value="">(Inherit)</option>
              <option value="daily">daily</option>
              <option value="hourly">hourly</option>
            </select>
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>Daily Rate (₹)</span>
            <input
              type="number"
              min="0"
              value={dailyRate}
              onChange={(e) => setDailyRate(e.target.value)}
              placeholder="(Inherit)"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>Hourly Rate (₹)</span>
            <input
              type="number"
              min="0"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              placeholder="(Inherit)"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>Min Charge (₹)</span>
            <input
              type="number"
              min="0"
              value={minCharge}
              onChange={(e) => setMinCharge(e.target.value)}
              placeholder="(Inherit)"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>Deposit / Unit (₹)</span>
            <input
              type="number"
              min="0"
              value={depositPerUnit}
              onChange={(e) => setDepositPerUnit(e.target.value)}
              placeholder="(Inherit)"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>Overdue Rate (₹)</span>
            <input
              type="number"
              min="0"
              value={overdueRatePerUnit}
              onChange={(e) => setOverdueRatePerUnit(e.target.value)}
              placeholder="(Inherit)"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>

          <button
            type="submit"
            className="col-span-2 sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5 text-sm font-bold text-white hover:bg-slate-800"
          >
            <Save className="w-4 h-4" />
            <span>{saved ? 'Saved Override!' : `Save ${scope === 'branch' ? 'Branch' : 'Global'} Override`}</span>
          </button>
        </form>
      </div>
    </div>
  );
};
