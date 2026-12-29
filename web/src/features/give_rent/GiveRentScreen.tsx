import React, { useMemo, useState } from 'react';
import { Camera, CheckCircle2, Minus, Plus, ShieldAlert } from 'lucide-react';
import { ProductIcon } from '../../core/ProductIcon';
import { pricingEngine, useRentalStore } from '../../core/rentalStore';
import { ta } from '../../core/tamil';
import type { PaymentMethod, RentalMode } from '../../core/types';

interface Props {
  onDone: () => void;
}

export const GiveRentScreen: React.FC<Props> = ({ onDone }) => {
  const { products, entitlementDecision, createRental } = useRentalStore();
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<RentalMode>('daily');
  const [duration, setDuration] = useState(1);
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerPhoto, setCustomerPhoto] = useState<File | null>(null);
  const [paidNow, setPaidNow] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const blocked = entitlementDecision ? !entitlementDecision.canCreateNewRental : false;

  const totals = useMemo(() => {
    let rent = 0;
    let deposit = 0;
    let count = 0;
    for (const p of products) {
      const qty = selectedQty[p.id] ?? 0;
      if (qty <= 0) continue;
      const snap = pricingEngine.snapshotFor(p, mode);
      rent += Math.max(snap.minCharge, snap.unitRate * qty * duration);
      deposit += snap.depositPerUnit * qty;
      count += qty;
    }
    return { rent, deposit, count };
  }, [products, selectedQty, mode, duration]);

  const adjustQty = (productId: string, delta: number, maxAvail: number) => {
    setSelectedQty((prev) => {
      const next = Math.max(0, Math.min(maxAvail, (prev[productId] ?? 0) + delta));
      return { ...prev, [productId]: next };
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (totals.count === 0) {
      setError(ta.noItemsSelected);
      return;
    }
    setSaving(true);
    try {
      await createRental({
        customerName,
        customerPhone,
        customerPhoto,
        selectedQtyByProductId: selectedQty,
        mode,
        durationUnits: duration,
        paidNow: Number(paidNow) || 0,
        paymentMethod,
      });
      onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  if (blocked) {
    return (
      <div className="p-6 text-center space-y-4">
        <div className="mx-auto w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <p className="text-base font-semibold text-slate-800">{ta.expiredBlockedNew}</p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="p-4 pb-28 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">{ta.selectItems}</h2>
        <div className="inline-flex rounded-xl bg-slate-200 p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setMode('daily')}
            className={`px-3 py-1 rounded-lg ${
              mode === 'daily' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            {ta.modeDaily}
          </button>
          <button
            type="button"
            onClick={() => setMode('hourly')}
            className={`px-3 py-1 rounded-lg ${
              mode === 'hourly' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            {ta.modeHourly}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {products.map((product) => {
          const avail = product.preallocatedQty - product.usedQty;
          const qty = selectedQty[product.id] ?? 0;
          const snap = pricingEngine.snapshotFor(product, mode);
          return (
            <div
              key={product.id}
              className={`rounded-2xl border bg-white p-3 shadow-sm ${
                qty > 0 ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-slate-200'
              }`}
            >
              <div className="flex items-center gap-2 mb-2">
                <div
                  className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0"
                  style={{ backgroundColor: product.tileColor }}
                >
                  <ProductIcon iconKey={product.iconKey} className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="font-bold text-sm text-slate-900 truncate">{product.nameTa}</div>
                  <div className="text-xs text-slate-500">
                    ₹{snap.unitRate}/{mode === 'daily' ? ta.modeDaily : ta.modeHourly}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                <span>{ta.availableQty(avail)}</span>
                <span className="truncate max-w-[85px]" title={ta.priceSourceLabels[snap.source]}>
                  {ta.priceSourceLabels[snap.source]}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => adjustQty(product.id, -1, avail)}
                  className="w-9 h-9 rounded-lg bg-white flex items-center justify-center shadow-sm active:bg-slate-50"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <span className="text-base font-bold text-slate-900">{qty}</span>
                <button
                  type="button"
                  onClick={() => adjustQty(product.id, 1, avail)}
                  className="w-9 h-9 rounded-lg bg-emerald-700 text-white flex items-center justify-center shadow-sm active:bg-emerald-800"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Duration & Customer */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-3 shadow-sm">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-700">
            {mode === 'daily' ? ta.durationDays : ta.durationHours}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setDuration((d) => Math.max(1, d - 1))}
              className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center font-bold"
            >
              -
            </button>
            <span className="w-8 text-center font-bold">{duration}</span>
            <button
              type="button"
              onClick={() => setDuration((d) => d + 1)}
              className="w-9 h-9 rounded-lg bg-slate-100 flex items-center justify-center font-bold"
            >
              +
            </button>
          </div>
        </div>

        <input
          type="text"
          value={customerName}
          onChange={(e) => setCustomerName(e.target.value)}
          placeholder={ta.customerName}
          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
        <input
          type="tel"
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value)}
          placeholder={ta.customerPhone}
          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
        <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2.5 text-sm font-medium text-slate-700 cursor-pointer">
          <Camera className="w-4 h-4 text-emerald-700" />
          <span>{customerPhoto ? customerPhoto.name : ta.customerPhoto}</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => setCustomerPhoto(e.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      {/* Summary & Payment */}
      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
        <div className="flex justify-between text-sm">
          <span className="text-slate-700">{ta.rentTotal}</span>
          <span className="font-bold text-slate-900">₹{totals.rent.toFixed(0)}</span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-slate-700">{ta.depositTotal}</span>
          <span className="font-bold text-slate-900">₹{totals.deposit.toFixed(0)}</span>
        </div>
        <p className="text-[11px] text-emerald-800">{ta.priceSnapshotNote}</p>

        <div className="grid grid-cols-2 gap-2 pt-1">
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={paidNow}
            onChange={(e) => setPaidNow(e.target.value)}
            placeholder={ta.paidNow}
            className="rounded-xl border border-emerald-300 bg-white px-3 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-white border border-emerald-200 p-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setPaymentMethod('cash')}
              className={`rounded-lg ${
                paymentMethod === 'cash' ? 'bg-emerald-700 text-white' : 'text-slate-600'
              }`}
            >
              {ta.cash}
            </button>
            <button
              type="button"
              onClick={() => setPaymentMethod('upi')}
              className={`rounded-lg ${
                paymentMethod === 'upi' ? 'bg-emerald-700 text-white' : 'text-slate-600'
              }`}
            >
              {ta.upi}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3.5 text-base font-bold text-white shadow-md active:bg-emerald-800 disabled:opacity-60"
      >
        <CheckCircle2 className="w-5 h-5" />
        <span>{ta.saveOffline}</span>
      </button>
    </form>
  );
};
