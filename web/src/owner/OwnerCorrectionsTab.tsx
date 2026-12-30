import React, { useState } from 'react';
import { ClipboardCheck } from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
import { getOwnerStrings } from './ownerI18n';

export const OwnerCorrectionsTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).corrections;
  const { rentals, orderAdjustments, correctRentalOrder } = useRentalStore();
  const [rentalId, setRentalId] = useState<string>(rentals[0]?.id ?? '');
  const [fieldChanged, setFieldChanged] = useState<
    'totalExpectedAmount' | 'totalDeposit' | 'status'
  >('totalExpectedAmount');
  const [newValue, setNewValue] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const selectedRental = rentals.find((r) => r.id === rentalId) ?? rentals[0];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(false);
    if (!selectedRental) return;
    if (!reason.trim()) {
      setError(s.reasonRequired);
      return;
    }
    try {
      await correctRentalOrder({
        rentalId: selectedRental.id,
        fieldChanged,
        newValue: fieldChanged === 'status' ? newValue : Number(newValue),
        reason,
      });
      setNewValue('');
      setReason('');
      setSuccess(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Correction failed');
    }
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
      >
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <ClipboardCheck className="w-4 h-4 text-emerald-700" />
          {s.title}
        </h3>
        <p className="text-xs text-slate-500">{s.desc}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={selectedRental?.id ?? ''}
            onChange={(e) => setRentalId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-semibold"
          >
            {rentals.map((r) => (
              <option key={r.id} value={r.id}>
                {r.customerName} ({r.id}) — ₹{r.totalExpectedAmount}
              </option>
            ))}
          </select>

          <select
            value={fieldChanged}
            onChange={(e) =>
              setFieldChanged(e.target.value as 'totalExpectedAmount' | 'totalDeposit' | 'status')
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="totalExpectedAmount">totalExpectedAmount</option>
            <option value="totalDeposit">totalDeposit</option>
            <option value="status">status</option>
          </select>
        </div>

        {fieldChanged === 'status' ? (
          <select
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">Select new status...</option>
            <option value="active">active</option>
            <option value="partial_return">partial_return</option>
            <option value="returned">returned</option>
            <option value="overdue">overdue</option>
            <option value="cancelled">cancelled</option>
          </select>
        ) : (
          <input
            type="number"
            min="0"
            value={newValue}
            onChange={(e) => setNewValue(e.target.value)}
            placeholder={`New ${fieldChanged} value`}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        )}

        <input
          type="text"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={s.reasonPlaceholder}
          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
        />

        {error && <div className="text-xs font-semibold text-red-600">{error}</div>}
        {success && (
          <div className="text-xs font-semibold text-emerald-700">
            {s.savedNotice}
          </div>
        )}

        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          {s.applyBtn}
        </button>
      </form>

      {/* Immutable Adjustment Ledger */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2">
        <h3 className="font-bold text-sm text-slate-900">
          {s.ledgerTitle} ({orderAdjustments.length})
        </h3>
        {orderAdjustments.length === 0 ? (
          <p className="text-xs text-slate-500">{s.emptyLedger}</p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto">
            {orderAdjustments.map((adj) => (
              <div
                key={adj.id}
                className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between font-bold text-slate-900">
                  <span>
                    {adj.rentalId} · {adj.fieldChanged}
                  </span>
                  <span className="text-slate-400 font-normal">
                    {new Date(adj.createdAt).toLocaleString()}
                  </span>
                </div>
                <div className="text-slate-700">
                  <span className="line-through text-red-600">{adj.oldValueJson}</span> →{' '}
                  <span className="font-bold text-emerald-700">{adj.newValueJson}</span>
                </div>
                <div className="text-slate-600">
                  {s.reason}: <em>{adj.reason}</em> · {s.operator}: {adj.operatorId}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
