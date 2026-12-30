import React, { useState } from 'react';
import { Archive, Building2, Pencil, RotateCcw } from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { useRentalStore } from '../core/rentalStore';
import { makeTamilInputHandlers } from '../core/tamilTransliterate';
import type { BranchRecord } from '../core/types';
import { getOwnerStrings } from './ownerI18n';

export const OwnerBranchesTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).branches;
  const { branches, upsertBranch, toggleBranchActive } = useRentalStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [defaultDailyRate, setDefaultDailyRate] = useState('180');
  const [defaultHourlyRate, setDefaultHourlyRate] = useState('50');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const reset = () => {
    setEditingId(null);
    setName('');
    setAddress('');
    setDefaultDailyRate('180');
    setDefaultHourlyRate('50');
  };

  const startEdit = (b: BranchRecord) => {
    setEditingId(b.id);
    setName(b.name);
    setAddress(b.address ?? '');
    setDefaultDailyRate(String(b.defaultDailyRate));
    setDefaultHourlyRate(String(b.defaultHourlyRate));
    setNotice(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    if (!name.trim()) {
      setError(s.nameRequired);
      return;
    }
    await upsertBranch({
      id: editingId ?? undefined,
      name,
      address,
      defaultDailyRate: Number(defaultDailyRate) || 0,
      defaultHourlyRate: Number(defaultHourlyRate) || 0,
    });
    setNotice(s.saved);
    reset();
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <Building2 className="w-4 h-4 text-emerald-700" />
            {editingId ? s.editTitle : s.addTitle}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={reset}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {s.cancelEdit}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.name}</span>
            <input
              type="text"
              value={name}
              {...makeTamilInputHandlers(lang === 'ta', name, setName)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.address}</span>
            <input
              type="text"
              value={address}
              {...makeTamilInputHandlers(lang === 'ta', address, setAddress)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.defaultDaily}</span>
            <input
              type="number"
              min="0"
              value={defaultDailyRate}
              onChange={(e) => setDefaultDailyRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.defaultHourly}</span>
            <input
              type="number"
              min="0"
              value={defaultHourlyRate}
              onChange={(e) => setDefaultHourlyRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        {error && <div className="text-xs font-semibold text-red-600">{error}</div>}
        {notice && <div className="text-xs font-semibold text-emerald-700">{notice}</div>}

        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          {editingId ? s.saveBtn : s.addBtn}
        </button>
      </form>

      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2.5">
        <h3 className="font-bold text-sm text-slate-900">
          {s.listTitle} ({branches.length})
        </h3>
        <div className="space-y-2">
          {branches.map((b) => (
            <div
              key={b.id}
              className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                b.isActive ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-50 opacity-70'
              }`}
            >
              <div className="min-w-0">
                <div className="font-bold text-sm text-slate-900 truncate">
                  {b.name}{' '}
                  <span className="text-xs text-slate-400 font-normal">({b.id})</span>
                  {!b.isActive && (
                    <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                      {s.archived}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-500">
                  {b.address ? `${b.address} · ` : ''}₹{b.defaultDailyRate}/day · ₹
                  {b.defaultHourlyRate}/hr
                </div>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => startEdit(b)}
                  className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                  title={s.editTitle}
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void toggleBranchActive(b.id)}
                  className={`rounded-lg border p-1.5 ${
                    b.isActive
                      ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                  title={b.isActive ? s.archive : s.restore}
                >
                  {b.isActive ? (
                    <Archive className="w-3.5 h-3.5" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
