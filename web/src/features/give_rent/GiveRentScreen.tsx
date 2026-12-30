import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Minus,
  Plus,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { useLanguage } from '../../core/i18n';
import { ProductIcon } from '../../core/ProductIcon';
import { pricingEngine, useRentalStore } from '../../core/rentalStore';
import {
  transliterateLastWordOnSpace,
  transliterateWordToTamil,
} from '../../core/tamilTransliterate';
import type { PaymentMethod, RentalMode } from '../../core/types';

interface Props {
  onDone: () => void;
}

export const GiveRentScreen: React.FC<Props> = ({ onDone }) => {
  const { t, lang } = useLanguage();
  const { products, entitlementDecision, createRental, toggleFavoriteProduct } = useRentalStore();
  const activeProducts = useMemo(() => {
    return products
      .filter((p) => p.isActive !== false)
      .sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)));
  }, [products]);

  const [step, setStep] = useState<'form' | 'summary'>('form');
  const [selectedQty, setSelectedQty] = useState<Record<string, number>>({});
  const [mode, setMode] = useState<RentalMode>('daily');
  const [duration, setDuration] = useState(1);
  const [checkoutTime] = useState(() => new Date());
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerPhoto, setCustomerPhoto] = useState<File | null>(null);
  const [includeDeposit, setIncludeDeposit] = useState(false);
  const [depositOverride, setDepositOverride] = useState<string>('');
  const [depositEdited, setDepositEdited] = useState(false);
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

  const handleReset = () => {
    setSelectedQty({});
    setMode('daily');
    setDuration(1);
    setCustomerName('');
    setCustomerPhone('');
    setCustomerPhoto(null);
    setIncludeDeposit(false);
    setDepositOverride('');
    setDepositEdited(false);
    setShowOptionalPayment(false);
    setPaidNow('');
    setPaymentMethod('cash');
    setError(null);
  };

  const handleNext = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (totals.count === 0) {
      setError(t.noItemsSelected);
      return;
    }
    if (!customerName.trim()) {
      setError(t.customerNameRequired);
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
        includeDeposit,
        depositOverride:
          includeDeposit && depositEdited ? Math.max(0, Number(depositOverride) || 0) : undefined,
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
            <div className="space-y-2 pt-0.5">
              <label className="flex items-center justify-between text-xs text-slate-700 cursor-pointer">
                <span className="inline-flex items-center gap-2 font-semibold">
                  <input
                    type="checkbox"
                    checked={includeDeposit}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setIncludeDeposit(checked);
                      if (checked && !depositEdited) {
                        setDepositOverride(String(Math.round(totals.deposit)));
                      }
                    }}
                    className="w-4 h-4 accent-emerald-700"
                  />
                  {t.optionalDeposit}
                </span>
                {!includeDeposit && (
                  <span className="font-bold text-slate-400">
                    ₹0{totals.deposit > 0 ? ` (₹${totals.deposit.toFixed(0)})` : ''}
                  </span>
                )}
              </label>

              {includeDeposit && (
                <div className="flex items-center gap-2">
                  <input
                    type="number"
                    inputMode="numeric"
                    min="0"
                    value={depositEdited ? depositOverride : String(Math.round(totals.deposit))}
                    onChange={(e) => {
                      setDepositEdited(true);
                      setDepositOverride(e.target.value);
                    }}
                    aria-label={t.depositTotal}
                    className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                  />
                  {depositEdited && (
                    <button
                      type="button"
                      onClick={() => {
                        setDepositEdited(false);
                        setDepositOverride(String(Math.round(totals.deposit)));
                      }}
                      className="text-[11px] font-bold text-emerald-700 underline shrink-0"
                    >
                      {t.useAutoAmount}
                    </button>
                  )}
                </div>
              )}
            </div>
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

        <button
          type="button"
          onClick={() => {
            handleReset();
            setStep('form');
          }}
          className="w-full rounded-2xl border border-slate-300 bg-white py-3 text-sm font-bold text-slate-700 active:bg-slate-100"
        >
          {t.cancel}
        </button>
      </div>
    );
  }

  // Step 1: Select items + customer details (no payment inputs here)
  return (
    <form onSubmit={handleNext} className="p-4 pb-28 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-slate-900">{t.selectItems}</h2>
        <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5 text-xs font-bold shadow-sm">
          <button
            type="button"
            onClick={() => setMode('daily')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              mode === 'daily' ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.modeDaily}
          </button>
          <button
            type="button"
            onClick={() => setMode('hourly')}
            className={`px-3 py-1.5 rounded-lg transition-colors ${
              mode === 'hourly' ? 'bg-emerald-700 text-white shadow-sm' : 'text-slate-600'
            }`}
          >
            {t.modeHourly}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-2.5">
        {activeProducts.map((product) => {
          const avail = product.preallocatedQty - product.usedQty;
          const qty = selectedQty[product.id] ?? 0;
          const snap = pricingEngine.snapshotFor(product, mode);
          return (
            <div
              key={product.id}
              className={`rounded-2xl border bg-white p-3 shadow-sm transition-all flex items-center gap-3 ${
                qty > 0 ? 'border-emerald-600 ring-1 ring-emerald-600' : 'border-slate-200'
              }`}
            >
              <div
                className="w-11 h-11 rounded-xl text-white flex items-center justify-center shrink-0 shadow-sm"
                style={{ backgroundColor: product.tileColor }}
              >
                <ProductIcon iconKey={product.iconKey} className="w-5 h-5" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <div className="font-extrabold text-sm text-slate-900 leading-snug break-words">
                    {lang === 'ta' ? product.nameTa : product.nameEn}
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleFavoriteProduct(product.id)}
                    aria-label={product.isFavorite ? 'Remove favorite' : 'Mark favorite'}
                    title={product.isFavorite ? 'Remove from front' : 'Pin to front'}
                    className="p-0.5 rounded-full hover:bg-slate-100 shrink-0"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        product.isFavorite
                          ? 'fill-amber-400 text-amber-500'
                          : 'text-slate-300'
                      }`}
                    />
                  </button>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                    ₹{snap.unitRate}/{mode === 'daily' ? t.modeDaily : t.modeHourly}
                  </span>
                  <span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600 whitespace-nowrap">
                    {t.availableQty(avail)}
                  </span>
                </div>
              </div>

              <div className="inline-flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => adjustQty(product.id, -1, avail)}
                  className="w-8 h-8 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center active:bg-slate-200"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-extrabold text-slate-900">
                  {qty}
                </span>
                <button
                  type="button"
                  onClick={() => adjustQty(product.id, 1, avail)}
                  className="w-8 h-8 rounded-lg bg-emerald-700 text-white flex items-center justify-center shadow-sm active:bg-emerald-800"
                >
                  <Plus className="w-3.5 h-3.5" />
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
          required
          value={customerName}
          onChange={(e) => {
            const next = e.target.value;
            setCustomerName(next);
            if (lang === 'ta' && next.endsWith(' ')) {
              void transliterateLastWordOnSpace(next).then((converted) => {
                if (converted) {
                  setCustomerName((curr) => (curr === next ? converted : curr));
                }
              });
            }
          }}
          onBlur={() => {
            if (lang !== 'ta' || !customerName.trim()) return;
            const match = customerName.match(/^(.*?)([a-zA-Z]+)$/);
            if (!match) return;
            const [, prefix, word] = match;
            const snapshot = customerName;
            void transliterateWordToTamil(word).then((converted) => {
              if (converted !== word) {
                setCustomerName((curr) => (curr === snapshot ? `${prefix}${converted}` : curr));
              }
            });
          }}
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

      <button
        type="button"
        onClick={handleReset}
        className="w-full rounded-2xl border border-slate-300 bg-white py-3 text-sm font-bold text-slate-700 active:bg-slate-100"
      >
        {lang === 'ta' ? 'மீட்டமை' : 'Reset'}
      </button>
    </form>
  );
};
