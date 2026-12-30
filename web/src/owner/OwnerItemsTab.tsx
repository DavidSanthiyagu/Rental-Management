import React, { useState } from 'react';
import { PackagePlus, Pencil, RotateCcw, Trash2 } from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { ProductIcon } from '../core/ProductIcon';
import { useRentalStore } from '../core/rentalStore';
import { transliterateLastWordOnSpace } from '../core/tamilTransliterate';
import { db } from '../core/db';
import { getOwnerStrings } from './ownerI18n';
import { PREDEFINED_CATALOG_TEMPLATES } from './predefinedCatalog';
import type { RentalMode, RentalProduct } from '../core/types';

const ICON_OPTIONS: Array<{ key: RentalProduct['iconKey']; label: string }> = [
  { key: 'chair', label: 'Chair' },
  { key: 'table', label: 'Table' },
  { key: 'vessel', label: 'Vessel' },
  { key: 'speaker', label: 'Speaker' },
  { key: 'tent', label: 'Tent' },
  { key: 'drill', label: 'Tool' },
];

const COLOR_OPTIONS = ['#15803d', '#1d4ed8', '#b45309', '#7e22ce', '#0f766e', '#334155', '#be123c'];

export const OwnerItemsTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).items;
  const { products, upsertProduct, deleteProduct, reload } = useRentalStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [nameTa, setNameTa] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [categoryTa, setCategoryTa] = useState('மற்றவை');
  const [unitTa, setUnitTa] = useState('எண்');
  const [iconKey, setIconKey] = useState<RentalProduct['iconKey']>('chair');
  const [tileColor, setTileColor] = useState(COLOR_OPTIONS[0]);
  const [defaultMode, setDefaultMode] = useState<RentalMode>('daily');
  const [dailyRate, setDailyRate] = useState('50');
  const [hourlyRate, setHourlyRate] = useState('15');
  const [defaultDeposit, setDefaultDeposit] = useState('100');
  const [overdueRatePerUnit, setOverdueRatePerUnit] = useState('10');
  const [preallocatedQty, setPreallocatedQty] = useState('10');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resetForm = () => {
    setEditingId(null);
    setSelectedTemplateId('');
    setNameTa('');
    setNameEn('');
    setCategoryTa('மற்றவை');
    setUnitTa('எண்');
    setIconKey('chair');
    setTileColor(COLOR_OPTIONS[0]);
    setDefaultMode('daily');
    setDailyRate('50');
    setHourlyRate('15');
    setDefaultDeposit('100');
    setOverdueRatePerUnit('10');
    setPreallocatedQty('10');
  };

  const applyTemplate = (templateId: string) => {
    setSelectedTemplateId(templateId);
    const tpl = PREDEFINED_CATALOG_TEMPLATES.find((t) => t.templateId === templateId);
    if (!tpl) return;
    setEditingId(null);
    setNameTa(tpl.nameTa);
    setNameEn(tpl.nameEn);
    setCategoryTa(tpl.categoryTa);
    setUnitTa(tpl.unitTa);
    setIconKey(tpl.iconKey);
    setTileColor(tpl.tileColor);
    setDefaultMode(tpl.defaultMode);
    setDailyRate(String(tpl.dailyRate));
    setHourlyRate(String(tpl.hourlyRate));
    setDefaultDeposit(String(tpl.defaultDeposit));
    setOverdueRatePerUnit(String(tpl.overdueRatePerUnit));
    setPreallocatedQty(String(tpl.preallocatedQty));
    setNotice(null);
    setError(null);
  };

  const startEdit = (p: RentalProduct) => {
    setEditingId(p.id);
    setNameTa(p.nameTa);
    setNameEn(p.nameEn);
    setCategoryTa(p.categoryTa);
    setUnitTa(p.unitTa);
    setIconKey(p.iconKey);
    setTileColor(p.tileColor);
    setDefaultMode(p.defaultMode);
    setDailyRate(String(p.globalOverride?.dailyRate ?? 0));
    setHourlyRate(String(p.globalOverride?.hourlyRate ?? 0));
    setDefaultDeposit(String(p.globalOverride?.depositPerUnit ?? p.defaultDeposit));
    setOverdueRatePerUnit(String(p.globalOverride?.overdueRatePerUnit ?? p.overdueRatePerUnit));
    setPreallocatedQty(String(p.preallocatedQty));
    setNotice(null);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!nameTa.trim()) {
      setError('Tamil item name is required.');
      return;
    }
    try {
      await upsertProduct({
        id: editingId ?? undefined,
        nameTa,
        nameEn,
        categoryTa,
        unitTa,
        iconKey,
        tileColor,
        defaultMode,
        dailyRate: Number(dailyRate) || 0,
        hourlyRate: Number(hourlyRate) || 0,
        defaultDeposit: Number(defaultDeposit) || 0,
        overdueRatePerUnit: Number(overdueRatePerUnit) || 0,
        preallocatedQty: Number(preallocatedQty) || 0,
      });
      setNotice(editingId ? 'Item updated.' : 'New item added to catalog.');
      resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save item');
    }
  };

  const handleDelete = async (p: RentalProduct) => {
    setError(null);
    setNotice(null);
    try {
      const outcome = await deleteProduct(p.id);
      if (outcome === 'archived') {
        setNotice(`"${p.nameTa}" has rental history, so it was archived (hidden from new rentals) instead of deleted.`);
      } else {
        setNotice(`"${p.nameTa}" deleted.`);
      }
      if (editingId === p.id) resetForm();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete item');
    }
  };

  const handleRestore = async (p: RentalProduct) => {
    await db.products.update(p.id, { isActive: true });
    await reload();
    setNotice(`"${p.nameTa}" restored.`);
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-emerald-700" />
            {editingId ? s.editItem : s.addNewItem}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {s.cancelEdit}
            </button>
          )}
        </div>

        {!editingId && (
          <label className="block text-xs text-emerald-900 space-y-1 rounded-xl bg-emerald-50 border border-emerald-200 p-3">
            <span className="font-bold">
              {lang === 'ta'
                ? 'தயார்நிலை பொருளைத் தேர்ந்தெடுக்கவும் (விருப்பம்)'
                : 'Pick from Predefined Items (45 templates)'}
            </span>
            <select
              value={selectedTemplateId}
              onChange={(e) => applyTemplate(e.target.value)}
              className="w-full rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
            >
              <option value="">
                {lang === 'ta'
                  ? '— பட்டியலிலிருந்து தேர்ந்தெடுக்கவும் —'
                  : '— Select a predefined item to auto-fill —'}
              </option>
              {Array.from(new Set(PREDEFINED_CATALOG_TEMPLATES.map((t) => t.categoryTa))).map(
                (cat) => (
                  <optgroup key={cat} label={cat}>
                    {PREDEFINED_CATALOG_TEMPLATES.filter((t) => t.categoryTa === cat).map(
                      (tpl) => (
                        <option key={tpl.templateId} value={tpl.templateId}>
                          {lang === 'ta'
                            ? `${tpl.nameTa} (${tpl.nameEn})`
                            : `${tpl.nameEn} (${tpl.nameTa})`}{' '}
                          — ₹{tpl.dailyRate}/d
                        </option>
                      )
                    )}
                  </optgroup>
                )
              )}
            </select>
          </label>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.tamilName}</span>
            <input
              type="text"
              value={nameTa}
              onChange={(e) => {
                const next = e.target.value;
                setNameTa(next);
                if (next.endsWith(' ')) {
                  void transliterateLastWordOnSpace(next).then((converted) => {
                    if (converted) {
                      setNameTa((curr) => (curr === next ? converted : curr));
                    }
                  });
                }
              }}
              placeholder="e.g., plastic chair → பிளாஸ்டிக் சேர்"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.englishName}</span>
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g., Plastic Chair"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.categoryTa}</span>
            <input
              type="text"
              value={categoryTa}
              onChange={(e) => setCategoryTa(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.unitTa}</span>
            <input
              type="text"
              value={unitTa}
              onChange={(e) => setUnitTa(e.target.value)}
              placeholder="எண் / செட்"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.mode}</span>
            <select
              value={defaultMode}
              onChange={(e) => setDefaultMode(e.target.value as RentalMode)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
            >
              <option value="daily">daily</option>
              <option value="hourly">hourly</option>
            </select>
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.daily}</span>
            <input
              type="number"
              min="0"
              value={dailyRate}
              onChange={(e) => setDailyRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.hourly}</span>
            <input
              type="number"
              min="0"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.deposit}</span>
            <input
              type="number"
              min="0"
              value={defaultDeposit}
              onChange={(e) => setDefaultDeposit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.overdue}</span>
            <input
              type="number"
              min="0"
              value={overdueRatePerUnit}
              onChange={(e) => setOverdueRatePerUnit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.initialQuota}</span>
            <input
              type="number"
              min="0"
              value={preallocatedQty}
              onChange={(e) => setPreallocatedQty(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-sm"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span>{s.icon}</span>
            <select
              value={iconKey}
              onChange={(e) => setIconKey(e.target.value as RentalProduct['iconKey'])}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm"
            >
              {ICON_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
          <div className="space-y-1">
            <span className="text-xs text-slate-600 block">{s.tileColor}</span>
            <div className="flex items-center gap-1.5 py-1">
              {COLOR_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setTileColor(c)}
                  className={`w-6 h-6 rounded-full border-2 ${
                    tileColor === c ? 'border-slate-900 scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
        </div>

        {error && <div className="text-xs font-semibold text-red-600">{error}</div>}
        {notice && <div className="text-xs font-semibold text-emerald-700">{notice}</div>}

        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          {editingId ? s.saveChanges : s.addBtn}
        </button>
      </form>

      {/* Catalog List */}
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-2.5">
        <h3 className="font-bold text-sm text-slate-900">
          {s.catalogItems} ({products.length})
        </h3>
        <div className="space-y-2">
          {products.map((p) => {
            const archived = p.isActive === false;
            return (
              <div
                key={p.id}
                className={`rounded-xl border p-3 flex items-center justify-between gap-3 ${
                  archived ? 'border-slate-200 bg-slate-50 opacity-70' : 'border-slate-200 bg-white'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl text-white flex items-center justify-center shrink-0"
                    style={{ backgroundColor: p.tileColor }}
                  >
                    <ProductIcon iconKey={p.iconKey} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-slate-900 truncate">
                      {p.nameTa}{' '}
                      <span className="text-slate-400 font-normal">({p.nameEn})</span>
                      {archived && (
                        <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {s.archived}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {p.categoryTa} · ₹{p.globalOverride?.dailyRate ?? 0}/day · ₹
                      {p.globalOverride?.hourlyRate ?? 0}/hr · {s.quota} {p.preallocatedQty} ({s.used}{' '}
                      {p.usedQty})
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {archived ? (
                    <button
                      type="button"
                      onClick={() => void handleRestore(p)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-xs font-bold text-emerald-800"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{s.restore}</span>
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        onClick={() => startEdit(p)}
                        className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                        title="Edit item"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p)}
                        className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                        title="Delete or archive item"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
