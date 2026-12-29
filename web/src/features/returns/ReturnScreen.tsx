import React, { useMemo, useState } from 'react';
import { Camera, CheckCircle2 } from 'lucide-react';
import { useRentalStore } from '../../core/rentalStore';
import { ta } from '../../core/tamil';
import type { PaymentMethod } from '../../core/types';

interface Props {
  initialRentalId?: string | null;
  onDone: () => void;
}

export const ReturnScreen: React.FC<Props> = ({ initialRentalId, onDone }) => {
  const { pendingRentals, processReturn } = useRentalStore();
  const [selectedId, setSelectedId] = useState<string>(
    initialRentalId || pendingRentals[0]?.id || ''
  );
  const activeRental = useMemo(
    () => pendingRentals.find((r) => r.id === selectedId) ?? pendingRentals[0],
    [pendingRentals, selectedId]
  );

  const [returnQty, setReturnQty] = useState<Record<string, number>>({});
  const [damageQty, setDamageQty] = useState<Record<string, number>>({});
  const [overdueFee, setOverdueFee] = useState('');
  const [damageFee, setDamageFee] = useState('');
  const [collectedNow, setCollectedNow] = useState('');
  const [refundNow, setRefundNow] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [damagePhoto, setDamagePhoto] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  if (!activeRental) {
    return (
      <div className="p-8 text-center text-slate-500 font-semibold">
        {ta.noPending}
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const retMap: Record<string, number> = {};
      for (const item of activeRental.items) {
        const remaining = item.qtyRented - item.qtyReturned;
        retMap[item.id] = returnQty[item.id] ?? remaining;
      }
      await processReturn({
        rentalId: activeRental.id,
        returnQtyByItemId: retMap,
        damageQtyByItemId: damageQty,
        damagePhoto,
        overdueFee: Number(overdueFee) || 0,
        damageFee: Number(damageFee) || 0,
        collectedNow: Number(collectedNow) || 0,
        refundNow: Number(refundNow) || 0,
        paymentMethod,
      });
      onDone();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-4 pb-28 space-y-4">
      <div className="space-y-2">
        <label className="text-sm font-bold text-slate-800">{ta.pickRental}</label>
        <select
          value={activeRental.id}
          onChange={(e) => {
            setSelectedId(e.target.value);
            setReturnQty({});
            setDamageQty({});
          }}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
        >
          {pendingRentals.map((r) => (
            <option key={r.id} value={r.id}>
              {r.customerName} — {r.customerPhone || 'No phone'}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3">
        {activeRental.items.map((item) => {
          const remaining = item.qtyRented - item.qtyReturned;
          if (remaining <= 0) return null;
          const rVal = returnQty[item.id] ?? remaining;
          const dVal = damageQty[item.id] ?? 0;
          return (
            <div
              key={item.id}
              className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2 shadow-sm"
            >
              <div className="flex justify-between items-center">
                <span className="font-bold text-slate-900">{item.productNameTa}</span>
                <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                  {ta.remainingItems(remaining)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-slate-600 space-y-1">
                  <span>{ta.returnQty}</span>
                  <input
                    type="number"
                    min="0"
                    max={remaining}
                    value={rVal}
                    onChange={(e) =>
                      setReturnQty((prev) => ({
                        ...prev,
                        [item.id]: Math.max(0, Math.min(remaining, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  <span>{ta.damageQty}</span>
                  <input
                    type="number"
                    min="0"
                    max={rVal}
                    value={dVal}
                    onChange={(e) =>
                      setDamageQty((prev) => ({
                        ...prev,
                        [item.id]: Math.max(0, Math.min(rVal, Number(e.target.value) || 0)),
                      }))
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-bold"
                  />
                </label>
              </div>
            </div>
          );
        })}
      </div>

      <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-blue-300 bg-blue-50 py-2.5 text-sm font-semibold text-blue-800 cursor-pointer">
        <Camera className="w-4 h-4" />
        <span>{damagePhoto ? damagePhoto.name : ta.damagePhoto}</span>
        <input
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => setDamagePhoto(e.target.files?.[0] ?? null)}
        />
      </label>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 grid grid-cols-2 gap-3 shadow-sm">
        <label className="text-xs text-slate-600 space-y-1">
          <span>{ta.overdueFee}</span>
          <input
            type="number"
            min="0"
            value={overdueFee}
            onChange={(e) => setOverdueFee(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            placeholder="0"
          />
        </label>
        <label className="text-xs text-slate-600 space-y-1">
          <span>{ta.damageFee}</span>
          <input
            type="number"
            min="0"
            value={damageFee}
            onChange={(e) => setDamageFee(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            placeholder="0"
          />
        </label>
        <label className="text-xs text-slate-600 space-y-1">
          <span>{ta.collectNow}</span>
          <input
            type="number"
            min="0"
            value={collectedNow}
            onChange={(e) => setCollectedNow(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            placeholder="0"
          />
        </label>
        <label className="text-xs text-slate-600 space-y-1">
          <span>{ta.refundNow}</span>
          <input
            type="number"
            min="0"
            value={refundNow}
            onChange={(e) => setRefundNow(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            placeholder="0"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-200 p-1 text-sm font-bold">
        <button
          type="button"
          onClick={() => setPaymentMethod('cash')}
          className={`py-2 rounded-lg ${
            paymentMethod === 'cash' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          {ta.cash}
        </button>
        <button
          type="button"
          onClick={() => setPaymentMethod('upi')}
          className={`py-2 rounded-lg ${
            paymentMethod === 'upi' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          {ta.upi}
        </button>
      </div>

      <button
        type="submit"
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-blue-700 py-3.5 text-base font-bold text-white shadow-md active:bg-blue-800 disabled:opacity-60"
      >
        <CheckCircle2 className="w-5 h-5" />
        <span>{ta.completeReturn}</span>
      </button>
    </form>
  );
};
