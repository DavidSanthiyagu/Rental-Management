import React, { useState } from 'react';
import { ChevronDown, ChevronUp, PackagePlus, Pencil, RotateCcw, Star, Trash2 } from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { ProductIcon } from '../core/ProductIcon';
import { useRentalStore } from '../core/rentalStore';
import {
  makeTamilInputHandlers,
  transliterateLastWordOnSpace,
} from '../core/tamilTransliterate';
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
const FAV_TEMPLATES_STORAGE_KEY = 'rental_pwa_fav_templates';

function loadFavoriteTemplates(): string[] {
  try {
    const raw = localStorage.getItem(FAV_TEMPLATES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const OwnerItemsTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).items;
  const { products, upsertProduct, deleteProduct, toggleFavoriteProduct, reload } =
    useRentalStore();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('');
  const [showPredefined, setShowPredefined] = useState(false);
  const [showMoreOptions, setShowMoreOptions] = useState(false);
  const [templateCategory, setTemplateCategory] = useState<string>('ALL');
  const [favTemplateIds, setFavTemplateIds] = useState<string[]>(() => loadFavoriteTemplates());

  const toggleTemplateFavorite = (templateId: string) => {
    setFavTemplateIds((prev) => {
      const next = prev.includes(templateId)
        ? prev.filter((id) => id !== templateId)
        : [...prev, templateId];
      try {
        localStorage.setItem(FAV_TEMPLATES_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };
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
    setTemplateCategory('ALL');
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
    <div className="space-y-2.5">
      {/* Catalog List (First) */}
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm space-y-2">
        <h3 className="font-bold text-xs uppercase tracking-wide text-slate-600">
          {s.catalogItems} ({products.length})
        </h3>
        <div className="space-y-1.5 max-h-[340px] overflow-y-auto pr-0.5">
          {[...products]
            .sort((a, b) => Number(Boolean(b.isFavorite)) - Number(Boolean(a.isFavorite)))
            .map((p) => {
              const archived = p.isActive === false;
              return (
                <div
                  key={p.id}
                  className={`rounded-xl border p-2 flex items-center justify-between gap-2 ${
                    archived ? 'border-slate-200 bg-slate-50 opacity-70' : 'border-slate-200 bg-white'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0"
                      style={{ backgroundColor: p.tileColor }}
                    >
                      <ProductIcon iconKey={p.iconKey} className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[11px] text-slate-900 truncate">
                        {p.nameTa}{' '}
                        <span className="text-slate-400 font-normal text-[10px]">({p.nameEn})</span>
                        {archived && (
                          <span className="ml-1.5 rounded-full bg-slate-200 px-1.5 py-0.5 text-[9px] font-bold text-slate-600">
                            {s.archived}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        ₹{p.globalOverride?.dailyRate ?? 0}/d · ₹{p.globalOverride?.hourlyRate ?? 0}/h · {s.quota} {p.preallocatedQty} ({s.used} {p.usedQty})
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {archived ? (
                      <button
                        type="button"
                        onClick={() => void handleRestore(p)}
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-800"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>{s.restore}</span>
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => void toggleFavoriteProduct(p.id)}
                          className="rounded-lg border border-slate-200 bg-white p-1.5 hover:bg-slate-100"
                          title={p.isFavorite ? 'Remove favorite' : 'Pin to top'}
                          aria-label={p.isFavorite ? 'Remove favorite' : 'Mark favorite'}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${
                              p.isFavorite ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                            }`}
                          />
                        </button>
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

      {/* Add / Edit Item Form (Second) */}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <h3 className="font-bold text-xs text-slate-900 flex items-center gap-1.5">
            <PackagePlus className="w-3.5 h-3.5 text-emerald-700" />
            {editingId ? s.editItem : s.addNewItem}
          </h3>
        </div>

        {!editingId && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-2 space-y-2">
            <label className="flex items-center gap-2 text-[11px] font-bold text-emerald-900 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={showPredefined}
                onChange={(e) => setShowPredefined(e.target.checked)}
                className="w-3.5 h-3.5 accent-emerald-700"
              />
              <span>
                {lang === 'ta'
                  ? `தயார்நிலை பொருட்களிலிருந்து தேர்ந்தெடு (${PREDEFINED_CATALOG_TEMPLATES.length})`
                  : `Pick from Predefined Items (${PREDEFINED_CATALOG_TEMPLATES.length})`}
              </span>
            </label>

            {showPredefined && (
              <div className="space-y-2 pt-1">
                <div className="no-scrollbar flex gap-1.5 overflow-x-auto pb-1">
                  {[
                    'ALL',
                    'FAV',
                    ...Array.from(new Set(PREDEFINED_CATALOG_TEMPLATES.map((t) => t.categoryTa))),
                  ].map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setTemplateCategory(cat)}
                      className={`whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold border transition-colors inline-flex items-center gap-1 ${
                        templateCategory === cat
                          ? 'bg-emerald-700 border-emerald-700 text-white'
                          : 'bg-white border-emerald-200 text-slate-600'
                      }`}
                    >
                      {cat === 'FAV' && (
                        <Star
                          className={`w-3 h-3 ${
                            templateCategory === 'FAV'
                              ? 'fill-amber-300 text-amber-300'
                              : 'fill-amber-400 text-amber-400'
                          }`}
                        />
                      )}
                      <span>
                        {cat === 'ALL'
                          ? lang === 'ta'
                            ? 'அனைத்தும்'
                            : 'All'
                          : cat === 'FAV'
                          ? `${lang === 'ta' ? 'பிடித்தவை' : 'Favourites'} (${favTemplateIds.length})`
                          : cat}
                      </span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-1.5 max-h-56 overflow-y-auto pr-1">
                  {PREDEFINED_CATALOG_TEMPLATES.filter((t) => {
                    if (templateCategory === 'ALL') return true;
                    if (templateCategory === 'FAV') return favTemplateIds.includes(t.templateId);
                    return t.categoryTa === templateCategory;
                  })
                    .sort((a, b) => {
                      const af = favTemplateIds.includes(a.templateId) ? 0 : 1;
                      const bf = favTemplateIds.includes(b.templateId) ? 0 : 1;
                      return af - bf;
                    })
                    .map((tpl) => {
                      const selected = selectedTemplateId === tpl.templateId;
                      const isFav = favTemplateIds.includes(tpl.templateId);
                      return (
                        <div
                          key={tpl.templateId}
                          className={`rounded-xl border p-1.5 flex items-center gap-1 transition-all ${
                            selected
                              ? 'bg-white border-emerald-600 ring-2 ring-emerald-600'
                              : 'bg-white border-slate-200 hover:border-emerald-400'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => applyTemplate(tpl.templateId)}
                            className="flex items-center gap-1.5 min-w-0 flex-1 text-left active:scale-[0.98]"
                          >
                            <div
                              className="w-7 h-7 rounded-lg text-white flex items-center justify-center shrink-0"
                              style={{ backgroundColor: tpl.tileColor }}
                            >
                              <ProductIcon iconKey={tpl.iconKey} className="w-3.5 h-3.5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="font-bold text-[11px] text-slate-900 truncate">
                                {lang === 'ta' ? tpl.nameTa : tpl.nameEn}
                              </div>
                              <div className="text-[10px] text-slate-500">
                                ₹{tpl.dailyRate}/d · ₹{tpl.hourlyRate}/h
                              </div>
                            </div>
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleTemplateFavorite(tpl.templateId)}
                            aria-label={isFav ? 'Remove template favorite' : 'Mark template favorite'}
                            title={isFav ? 'Remove favorite' : 'Mark favorite'}
                            className="p-1 rounded-md hover:bg-slate-100 shrink-0"
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isFav
                                  ? 'fill-amber-400 text-amber-400'
                                  : 'text-slate-300 hover:text-amber-400'
                              }`}
                            />
                          </button>
                        </div>
                      );
                    })}
                  {templateCategory === 'FAV' && favTemplateIds.length === 0 && (
                    <div className="col-span-full py-4 text-center text-xs text-slate-500">
                      {lang === 'ta'
                        ? 'இதுவரை பிடித்தவை இல்லை. நட்சத்திர ஐகானை அழுத்திச் சேர்க்கவும்.'
                        : 'No favourites yet. Tap the star icon on any item to pin it to the top.'}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2 items-end">
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="truncate font-semibold">{s.tamilName}</span>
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
              placeholder="e.g., plastic chair"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </label>
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="truncate font-semibold">{s.englishName}</span>
            <input
              type="text"
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              placeholder="e.g., Plastic Chair"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2 items-end">
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="truncate font-semibold">{s.daily}</span>
            <input
              type="number"
              min="0"
              value={dailyRate}
              onChange={(e) => setDailyRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </label>
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="truncate font-semibold">{s.hourly}</span>
            <input
              type="number"
              min="0"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </label>
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="truncate font-semibold">{s.deposit}</span>
            <input
              type="number"
              min="0"
              value={defaultDeposit}
              onChange={(e) => setDefaultDeposit(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </label>
        </div>

        <button
          type="button"
          onClick={() => setShowMoreOptions((v) => !v)}
          className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 hover:text-slate-800"
        >
          {showMoreOptions || editingId ? (
            <ChevronUp className="w-3.5 h-3.5" />
          ) : (
            <ChevronDown className="w-3.5 h-3.5" />
          )}
          <span>{lang === 'ta' ? 'கூடுதல் விவரங்கள் (வகை, அலகு, நிறம்...)' : 'More options (Category, Unit, Quota, Icon)'}</span>
        </button>

        {(showMoreOptions || Boolean(editingId)) && (
          <div className="space-y-2.5 rounded-xl bg-slate-50 border border-slate-200 p-2.5">
            <div className="grid grid-cols-2 gap-2 items-end">
              <label className="text-xs text-slate-600 flex flex-col gap-1">
                <span className="truncate">{s.categoryTa}</span>
                <input
                  type="text"
                  value={categoryTa}
                  {...makeTamilInputHandlers(true, categoryTa, setCategoryTa)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-slate-600 flex flex-col gap-1">
                <span className="truncate">{s.unitTa}</span>
                <input
                  type="text"
                  value={unitTa}
                  {...makeTamilInputHandlers(true, unitTa, setUnitTa)}
                  placeholder="எண் / செட்"
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-3 gap-2 items-end">
              <label className="text-xs text-slate-600 flex flex-col gap-1">
                <span className="truncate">{s.mode}</span>
                <select
                  value={defaultMode}
                  onChange={(e) => setDefaultMode(e.target.value as RentalMode)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                >
                  <option value="daily">daily</option>
                  <option value="hourly">hourly</option>
                </select>
              </label>
              <label className="text-xs text-slate-600 flex flex-col gap-1">
                <span className="truncate">{s.overdue}</span>
                <input
                  type="number"
                  min="0"
                  value={overdueRatePerUnit}
                  onChange={(e) => setOverdueRatePerUnit(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
              </label>
              <label className="text-xs text-slate-600 flex flex-col gap-1">
                <span className="truncate">{lang === 'ta' ? 'ஒதுக்கீடு' : 'Quota'}</span>
                <input
                  type="number"
                  min="0"
                  value={preallocatedQty}
                  onChange={(e) => setPreallocatedQty(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2 items-end">
              <label className="text-xs text-slate-600 flex flex-col gap-1">
                <span className="truncate">{s.icon}</span>
                <select
                  value={iconKey}
                  onChange={(e) => setIconKey(e.target.value as RentalProduct['iconKey'])}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-sm"
                >
                  {ICON_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
              <div className="flex flex-col gap-1">
                <span className="text-xs text-slate-600 truncate">{s.tileColor}</span>
                <div className="flex flex-wrap items-center gap-1.5 py-1.5">
                  {COLOR_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setTileColor(c)}
                      className={`w-5 h-5 shrink-0 rounded-full border-2 ${
                        tileColor === c ? 'border-white ring-1 ring-slate-900 scale-110' : 'border-transparent'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {error && <div className="text-xs font-semibold text-red-600">{error}</div>}
        {notice && <div className="text-xs font-semibold text-emerald-700">{notice}</div>}

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="submit"
            className="rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700"
          >
            {editingId ? s.saveChanges : s.addBtn}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100"
            >
              {s.cancelEdit}
            </button>
          )}
        </div>
      </form>
    </div>
  );
};
