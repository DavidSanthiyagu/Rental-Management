import React, { useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, Clock, Minus, Plus } from 'lucide-react';
import { useAuth } from '../../core/authContext';
import { useLanguage } from '../../core/i18n';
import { useRentalStore } from '../../core/rentalStore';
import { calculateReturnAmount } from '../../core/returnCalculator';
import type { PaymentMethod } from '../../core/types';

interface Props {
  initialRentalId?: string | null;
  onDone: () => void;
}

export const ReturnScreen: React.FC<Props> = ({ initialRentalId, onDone }) => {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const { pendingRentals: allPendingRentals, products, processReturn } = useRentalStore();
  const pendingRentals = useMemo(
    () =>
      user?.role === 'staff' && user.branchId
        ? allPendingRentals.filter((r) => r.branchId === user.branchId)
        : allPendingRentals,
    [allPendingRentals, user]
  );
  const canReturn = user?.role !== 'staff' || user.permissions?.canReturn !== false;
  const [selectedId, setSelectedId] = useState<string>(
    initialRentalId || pendingRentals[0]?.id || ''
  );
  const [returnNow] = useState(() => new Date());

  const activeRental = useMemo(
    () => pendingRentals.find((r) => r.id === selectedId) ?? pendingRentals[0],
    [pendingRentals, selectedId]
  );

  const [returnQty, setReturnQty] = useState<Record<string, number>>({});
  const [damageQty, setDamageQty] = useState<Record<string, number>>({});
  const [overdueFee, setOverdueFee] = useState('');
  const [damageFee, setDamageFee] = useState('');
  const [collectedNow, setCollectedNow] = useState('');
  const [manuallyEditedCollect, setManuallyEditedCollect] = useState(false);
  const [refundNow, setRefundNow] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [damagePhoto, setDamagePhoto] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const locale = lang === 'ta' ? 'ta-IN' : 'en-IN';

  // Auto-calculate elapsed duration and rent based on startAt -> returnNow using snapshotted rates
  const autoCalc = useMemo(() => {
    if (!activeRental) {
      return {
        elapsedHours: 0,
        elapsedDays: 0,
        autoRent: 0,
        balanceDue: 0,
        overpaidAmount: 0,
      };
    }

    return calculateReturnAmount({
      startAtIso: activeRental.startAt,
      returnNow,
      items: activeRental.items,
      returnQtyByItemId: returnQty,
      overdueFee: Number(overdueFee) || 0,
      damageFee: Number(damageFee) || 0,
      alreadyPaid: activeRental.totalPaid,
    });
  }, [activeRental, returnNow, returnQty, overdueFee, damageFee]);

  // Partial vs Full return summary
  const returnSummary = useMemo(() => {
    if (!activeRental) return { returningTotal: 0, remainingAfter: 0 };
    let returningTotal = 0;
    let remainingAfter = 0;
    for (const item of activeRental.items) {
      const rem = Math.max(0, item.qtyRented - item.qtyReturned);
      if (rem <= 0) continue;
      const retNow = Math.max(0, Math.min(rem, returnQty[item.id] ?? rem));
      returningTotal += retNow;
      remainingAfter += rem - retNow;
    }
    return { returningTotal, remainingAfter };
  }, [activeRental, returnQty]);

  // Keep Collect Now pre-filled with the auto-calculated balance until staff manually edits it
  useEffect(() => {
    if (!manuallyEditedCollect && activeRental) {
      setCollectedNow(String(autoCalc.balanceDue));
    }
  }, [autoCalc.balanceDue, manuallyEditedCollect, activeRental]);

  if (!canReturn) {
    return (
      <div className="p-6 text-center space-y-2">
        <div className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm font-bold text-amber-900">
          {lang === 'ta'
            ? 'திரும்பப் பெறுவதற்கான அனுமதி உங்களுக்கு இல்லை. உரிமையாளரைத் தொடர்பு கொள்ளவும்.'
            : 'You do not have permission to process returns. Please contact the owner.'}
        </div>
      </div>
    );
  }

  if (!activeRental) {
    return (
      <div className="p-8 text-center text-slate-500 font-semibold">
        {t.noPending}
      </div>
    );
  }

  const handleSelectRental = (id: string) => {
    setSelectedId(id);
    setReturnQty({});
    setDamageQty({});
    setOverdueFee('');
    setDamageFee('');
    setError(null);
    setManuallyEditedCollect(false);
  };

  const adjustReturnQty = (itemId: string, remaining: number, delta: number) => {
    const current = returnQty[itemId] ?? remaining;
    const next = Math.max(0, Math.min(remaining, current + delta));
    setReturnQty((prev) => ({ ...prev, [itemId]: next }));
    setDamageQty((prev) => ({
      ...prev,
      [itemId]: Math.min(prev[itemId] ?? 0, next),
    }));
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (returnSummary.returningTotal <= 0) {
      setError(
        lang === 'ta'
          ? 'குறைந்தது ஒரு பொருளையாவது திரும்பப் பெற தேர்ந்தெடுக்கவும்.'
          : 'Select at least 1 unit to return.'
      );
      return;
    }

    setSaving(true);
    try {
      const retMap: Record<string, number> = {};
      for (const item of activeRental.items) {
        const remaining = item.qtyRented - item.qtyReturned;
        retMap[item.id] = Math.max(0, Math.min(remaining, returnQty[item.id] ?? remaining));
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

  const isPartial = returnSummary.remainingAfter > 0;

  return (
    <form onSubmit={handleSubmit} className="p-4 pb-28 space-y-4">
      <div className="space-y-2">
        <label className="text-sm font-bold text-slate-800">{t.pickRental}</label>
        <select
          value={activeRental.id}
          onChange={(e) => handleSelectRental(e.target.value)}
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold"
        >
          {pendingRentals.map((r) => (
            <option key={r.id} value={r.id}>
              {r.customerName} — {r.customerPhone || 'No phone'}
            </option>
          ))}
        </select>
      </div>

      {/* Time & Auto-calculation Summary */}
      <div className="rounded-2xl bg-blue-50 border border-blue-200 p-3.5 space-y-1.5 text-xs">
        <div className="flex items-center justify-between text-blue-900">
          <span className="inline-flex items-center gap-1 font-semibold">
            <Clock className="w-3.5 h-3.5" />
            {t.givenAt}
          </span>
          <span className="font-bold">
            {new Date(activeRental.startAt).toLocaleString(locale)}
          </span>
        </div>
        <div className="flex items-center justify-between text-blue-900">
          <span className="font-semibold">{t.returnAt}</span>
          <span className="font-bold">{returnNow.toLocaleString(locale)}</span>
        </div>
        <div className="pt-1.5 mt-1 border-t border-blue-200 flex items-center justify-between text-blue-950">
          <span>
            {t.autoRentCalc} ({autoCalc.elapsedDays} {t.modeDaily} / {autoCalc.elapsedHours}{' '}
            {t.modeHourly})
          </span>
          <span className="font-extrabold text-sm">₹{autoCalc.autoRent}</span>
        </div>
        <div className="flex items-center justify-between text-slate-700">
          <span>{t.alreadyPaid}</span>
          <span className="font-bold">₹{activeRental.totalPaid.toFixed(0)}</span>
        </div>
        <div className="flex items-center justify-between text-emerald-800 font-bold text-sm">
          <span>{t.balanceDue}</span>
          <span>₹{autoCalc.balanceDue}</span>
        </div>
      </div>

      {/* Full vs Partial return indicator */}
      <div
        className={`rounded-xl px-3 py-2 text-xs font-bold border ${
          isPartial
            ? 'bg-amber-50 border-amber-200 text-amber-900'
            : 'bg-emerald-50 border-emerald-200 text-emerald-900'
        }`}
      >
        {isPartial
          ? lang === 'ta'
            ? `பாதி திரும்புதல் — ${returnSummary.returningTotal} திரும்புகிறது, ${returnSummary.remainingAfter} பாக்கியில் இருக்கும்.`
            : `Partial Return — returning ${returnSummary.returningTotal}, ${returnSummary.remainingAfter} will stay pending.`
          : lang === 'ta'
          ? `முழு திரும்புதல் — ${returnSummary.returningTotal} திரும்புகிறது, ஆர்டர் முடியும்.`
          : `Full Return — returning all ${returnSummary.returningTotal} unit(s), order will close.`}
      </div>

      <div className="space-y-3">
        {activeRental.items.map((item) => {
          const remaining = item.qtyRented - item.qtyReturned;
          if (remaining <= 0) return null;
          const rVal = returnQty[item.id] ?? remaining;
          const dVal = damageQty[item.id] ?? 0;
          const leftAfter = remaining - rVal;
          const productMeta = products.find((p) => p.id === item.productId);
          const units =
            item.snapshot.mode === 'hourly' ? autoCalc.elapsedHours : autoCalc.elapsedDays;
          const lineAuto =
            rVal > 0
              ? Math.max(item.snapshot.minCharge, item.snapshot.unitRate * rVal * units)
              : 0;

          return (
            <div
              key={item.id}
              className="rounded-2xl bg-white border border-slate-200 p-3.5 space-y-2.5 shadow-sm"
            >
              <div className="flex justify-between items-start gap-2">
                <div>
                  <span className="font-bold text-slate-900">
                    {lang === 'ta' ? item.productNameTa : (productMeta?.nameEn ?? item.productNameTa)}
                  </span>
                  <div className="text-[11px] text-slate-500">
                    ₹{item.snapshot.unitRate}/{item.snapshot.mode === 'hourly' ? t.modeHourly : t.modeDaily}{' '}
                    × {rVal} × {units} = <strong>₹{lineAuto.toFixed(0)}</strong>
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <span className="text-xs font-semibold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">
                    {t.remainingItems(remaining)}
                  </span>
                  {leftAfter > 0 && (
                    <div className="text-[10px] font-bold text-amber-700 mt-1">
                      {lang === 'ta' ? `மீதி இருக்கும்: ${leftAfter}` : `Left after: ${leftAfter}`}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 items-end">
                <div className="text-xs text-slate-600 space-y-1">
                  <span>{t.returnQty}</span>
                  <div className="flex items-center justify-between rounded-xl border border-slate-300 bg-slate-50 p-1">
                    <button
                      type="button"
                      onClick={() => adjustReturnQty(item.id, remaining, -1)}
                      className="w-8 h-8 rounded-lg bg-white flex items-center justify-center shadow-sm active:bg-slate-100"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="text-sm font-extrabold text-slate-900">{rVal}</span>
                    <button
                      type="button"
                      onClick={() => adjustReturnQty(item.id, remaining, 1)}
                      className="w-8 h-8 rounded-lg bg-blue-700 text-white flex items-center justify-center shadow-sm active:bg-blue-800"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <label className="text-xs text-slate-600 space-y-1">
                  <span>{t.damageQty}</span>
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
        <span>{damagePhoto ? damagePhoto.name : t.damagePhoto}</span>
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
          <span>{t.overdueFee}</span>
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
          <span>{t.damageFee}</span>
          <input
            type="number"
            min="0"
            value={damageFee}
            onChange={(e) => setDamageFee(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold"
            placeholder="0"
          />
        </label>
        <div className="text-xs text-slate-600 space-y-1">
          <div className="flex items-center justify-between">
            <label htmlFor="collect-now-input" className="font-semibold text-slate-800">
              {t.collectNow}
            </label>
            {manuallyEditedCollect && (
              <button
                type="button"
                onClick={() => {
                  setManuallyEditedCollect(false);
                  setCollectedNow(String(autoCalc.balanceDue));
                }}
                className="text-[10px] font-bold text-blue-700 underline"
              >
                {t.useAutoAmount}
              </button>
            )}
          </div>
          <input
            id="collect-now-input"
            type="number"
            min="0"
            value={collectedNow}
            onChange={(e) => {
              setManuallyEditedCollect(true);
              setCollectedNow(e.target.value);
            }}
            className="w-full rounded-xl border border-blue-400 bg-blue-50/40 px-3 py-2 text-sm font-extrabold text-slate-900"
            placeholder="0"
          />
        </div>
        <label className="text-xs text-slate-600 space-y-1">
          <span>{t.refundNow}</span>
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
          {t.cash}
        </button>
        <button
          type="button"
          onClick={() => setPaymentMethod('upi')}
          className={`py-2 rounded-lg ${
            paymentMethod === 'upi' ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-600'
          }`}
        >
          {t.upi}
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        disabled={saving}
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-blue-700 py-3.5 text-base font-bold text-white shadow-md active:bg-blue-800 disabled:opacity-60"
      >
        <CheckCircle2 className="w-5 h-5" />
        <span>{t.completeReturn}</span>
      </button>

      <button
        type="button"
        onClick={onDone}
        className="w-full rounded-2xl border border-slate-300 bg-white py-3 text-sm font-bold text-slate-700 active:bg-slate-100"
      >
        {t.cancel}
      </button>
    </form>
  );
};
