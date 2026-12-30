import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Minus,
  Plus,
  ShieldAlert,
} from 'lucide-react';
import { useLanguage } from '../../core/i18n';
import { ProductIcon } from '../../core/ProductIcon';
import { pricingEngine, useRentalStore } from '../../core/rentalStore';
import type { PaymentMethod, RentalMode } from '../../core/types';

interface Props {
  onDone: () => void;
}

export const GiveRentScreen: React.FC<Props> = ({ onDone }) => {
  const { t, lang } = useLanguage();
  const { products, entitlementDecision, createRental } = useRentalStore();
  const activeProducts = useMemo(
    () => products.filter((p) => p.isActive !== false),
    [products]
  );

  const [step, setStep] = useState<'form' | 'summary'>('form');
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<RentalMode>('daily');
  const [duration, setDuration] = useState(1);
  const [checkoutTime] = useState(() => new Date());
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerPhoto, setCustomerPhoto] = useState<File | null>(null);
  const [showOptionalPayment, setShowOptionalPayment] = useState(false);
  const [paidNow, setPaidNow] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const blocked = entitlementDecision ? !entitlementDecision.canCreateNewRental : false;

  const lineItems = useMemo(() => {
    return activeProducts
      .map((product) => {
        const qty = selectedQty[product.id] ?? 0;
        if (qty <= 0) return null;
        const snap = pricingEngine.snapshotFor(product, mode);
        const lineRent = Math.max(snap.minCharge, snap.unitRate * qty * duration);
        const lineDeposit = snap.depositPerUnit * qty;
        return { product, qty, snap, lineRent, lineDeposit };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [activeProducts, selectedQty, mode, duration]);

  const totals = useMemo(() => {
    return lineItems.reduce(
      (acc, item) => ({
        rent: acc.rent + item.lineRent,
        deposit: acc.deposit + item.lineDeposit,
        count: acc.count + item.qty,
      }),
      { rent: 0, deposit: 0, count: 0 }
    );
  }, [lineItems]);

  const adjustQty = (productId: string, delta: number, maxAvail: number) => {
    setSelectedQty((prev) => {
      const next = Math.max(0, Math.min(maxAvail, (prev[productId] ?? 0) + delta));
      return { ...prev, [productId]: next };
    });
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (totals.count === 0) {
      setError(t.noItemsSelected);
      return;
    }
    setStep('summary');
  };

  const handleSubmit = async () => {
    setError(null);
    setSaving(true);
    try {
      await createRental({
        customerName,
        customerPhone,
        customerPhoto,
        selectedQtyByProductId: selectedQty,
        mode,
        durationUnits: duration,
        paidNow: showOptionalPayment ? Number(paidNow) || 0 : 0,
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
        <p className="text-base font-semibold text-slate-800">{t.expiredBlockedNew}</p>
      </div>
    );
  }

  // Step 2: Summary + optional payment + Submit
  if (step === 'summary') {
    return (
      <div className="p-4 pb-28 space-y-4">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setStep('form')}
            className="inline-flex items-center gap-1.5 rounded-xl bg-slate-200 px-3 py-1.5 text-xs font-bold text-slate-800 active:bg-slate-300"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{t.backEdit}</span>
          </button>
          <h2 className="text-base font-extrabold text-slate-900">{t.summaryTitle}</h2>
          <div className="w-16" />
        </div>

        {/* Customer summary */}
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-1 shadow-sm">
          <div className="font-bold text-sm text-slate-900">
            {customerName.trim() || (lang === 'ta' ? 'வாடிக்கையாளர்' : 'Walk-in Customer')}
          </div>
          {customerPhone.trim() && (
            <div className="text-xs text-slate-600">{customerPhone.trim()}</div>
          )}
          <div className="text-xs text-slate-500">
            {duration} {mode === 'daily' ? t.modeDaily : t.modeHourly}
            {customerPhoto ? ` • 📷 ${customerPhoto.name}` : ''}
          </div>
          <div className="text-xs text-emerald-700 font-semibold">
            {t.givenAt}: {checkoutTime.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
          </div>
        </div>

        {/* Selected items breakdown */}
        <div className="rounded-2xl bg-white border border-slate-200 p-4 space-y-2.5 shadow-sm">
          {lineItems.map(({ product, qty, snap, lineRent }) => (
            <div
              key={product.id}
              className="flex items-center justify-between text-sm border-b border-slate-100 pb-2 last:border-b-0 last:pb-0"
            >
              <div>
                <div className="font-bold text-slate-900">
                  {lang === 'ta' ? product.nameTa : product.nameEn} × {qty}
                </div>
                <div className="text-[11px] text-slate-500">
                  ₹{snap.unitRate}/{mode === 'daily' ? t.modeDaily : t.modeHourly} × {duration} ·{' '}
                  {t.priceSourceLabels[snap.source]}
                </div>
              </div>
              <div className="font-bold text-slate-900">₹{lineRent.toFixed(0)}</div>
            </div>
          ))}

          <div className="pt-2 border-t border-slate-200 space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-slate-600">{t.rentTotal}</span>
              <span className="font-extrabold text-slate-900">₹{totals.rent.toFixed(0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-600">{t.depositTotal}</span>
              <span className="font-bold text-slate-800">₹{totals.deposit.toFixed(0)}</span>
            </div>
            <p className="text-[11px] text-emerald-800">{t.priceSnapshotNote}</p>
          </div>
        </div>

        {/* Optional payment (normally paid on return) */}
        <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-4 space-y-3">
          <label className="flex items-center gap-2 text-xs font-bold text-emerald-900 cursor-pointer">
            <input
              type="checkbox"
              checked={showOptionalPayment}
              onChange={(e) => setShowOptionalPayment(e.target.checked)}
              className="w-4 h-4 accent-emerald-700"
            />
            <span>{t.optionalPayment}</span>
          </label>

          {showOptionalPayment && (
            <div className="grid grid-cols-2 gap-2">
              <input
                type="number"
                inputMode="numeric"
                min="0"
                value={paidNow}
                onChange={(e) => setPaidNow(e.target.value)}
                placeholder={t.paidNow}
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
                  {t.cash}
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod('upi')}
                  className={`rounded-lg ${
                    paymentMethod === 'upi' ? 'bg-emerald-700 text-white' : 'text-slate-600'
                  }`}
                >
                  {t.upi}
                </button>
              </div>
            </div>
          )}
        </div>

        {error && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSubmit()}
          className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3.5 text-base font-bold text-white shadow-md active:bg-emerald-800 disabled:opacity-60"
        >
          <CheckCircle2 className="w-5 h-5" />
          <span>{t.submitRental}</span>
        </button>
      </div>
    );
  }

  // Step 1: Select items + customer details (no payment inputs here)
  return (
    <form onSubmit={handleNext} className="p-4 pb-28 space-y-4">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-slate-900">{t.selectItems}</h2>
        <div className="inline-flex rounded-xl bg-slate-200 p-1 text-sm font-semibold">
          <button
            type="button"
            onClick={() => setMode('daily')}
            className={`px-3 py-1 rounded-lg ${
              mode === 'daily' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.modeDaily}
          </button>
          <button
            type="button"
            onClick={() => setMode('hourly')}
            className={`px-3 py-1 rounded-lg ${
              mode === 'hourly' ? 'bg-white text-emerald-700 shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.modeHourly}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {activeProducts.map((product) => {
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
                  <div className="font-bold text-sm text-slate-900 truncate">
                    {lang === 'ta' ? product.nameTa : product.nameEn}
                  </div>
                  <div className="text-xs text-slate-500">
                    ₹{snap.unitRate}/{mode === 'daily' ? t.modeDaily : t.modeHourly}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 mb-2">
                <span>{t.availableQty(avail)}</span>
                <span className="truncate max-w-[85px]" title={t.priceSourceLabels[snap.source]}>
                  {t.priceSourceLabels[snap.source]}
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
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-900 flex items-center justify-between">
          <span className="font-semibold">{t.givenAt}</span>
          <span className="font-bold">
            {checkoutTime.toLocaleString(lang === 'ta' ? 'ta-IN' : 'en-IN')}
          </span>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-700">
            {mode === 'daily' ? t.durationDays : t.durationHours}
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
          placeholder={t.customerName}
          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
        <input
          type="tel"
          value={customerPhone}
          onChange={(e) => setCustomerPhone(e.target.value)}
          placeholder={t.customerPhone}
          className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
        <label className="flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 py-2.5 text-sm font-medium text-slate-700 cursor-pointer">
          <Camera className="w-4 h-4 text-emerald-700" />
          <span>{customerPhoto ? customerPhoto.name : t.customerPhoto}</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => setCustomerPhoto(e.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <button
        type="submit"
        className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3.5 text-base font-bold text-white shadow-md active:bg-emerald-800"
      >
        <span>
          {t.nextSummary}
          {totals.count > 0 ? ` (${totals.count} · ₹${totals.rent.toFixed(0)})` : ''}
        </span>
        <ArrowRight className="w-5 h-5" />
      </button>
    </form>
  );
};
