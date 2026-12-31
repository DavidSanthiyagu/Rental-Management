import React, { useEffect, useState } from 'react';
import { Pencil, Phone, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import {
  deactivateStaffAccount,
  getApiBaseUrl,
  getApiToken,
  listStaffAccounts,
  upsertStaffAccount,
} from '../core/apiClient';
import { useLanguage } from '../core/i18n';
import { DEMO_BRANCH_ID, useRentalStore } from '../core/rentalStore';
import { makeTamilInputHandlers } from '../core/tamilTransliterate';
import { getOwnerStrings } from './ownerI18n';
import type { UserPermission } from '../core/types';

export const OwnerStaffTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).staff;
  const { branches, userPermissions, upsertStaffPermission, deleteStaffPermission } =
    useRentalStore();

  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [role, setRole] = useState<UserPermission['role']>('staff');
  const [branchId, setBranchId] = useState<string>(branches[0]?.id ?? DEMO_BRANCH_ID);
  const [maxAmt, setMaxAmt] = useState('0');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const apiBaseUrl = getApiBaseUrl();
  const apiToken = getApiToken();
  const canSyncCloud = Boolean(apiBaseUrl && apiToken);

  // Pull real staff accounts from the backend when logged in with a cloud session token.
  useEffect(() => {
    if (!canSyncCloud || !apiBaseUrl || !apiToken) return;
    let cancelled = false;
    void (async () => {
      try {
        const remoteStaff = await listStaffAccounts(apiBaseUrl, apiToken);
        if (cancelled) return;
        for (const item of remoteStaff) {
          if (item.status === 'inactive') continue;
          await upsertStaffPermission({
            userId: item.userId,
            name: item.name,
            phone: item.phone,
            role: item.role,
            branchId: item.branchId,
            canGiveRent: item.canGiveRent,
            canReturn: item.canReturn,
            canCorrectOrder: item.canCorrectOrder,
            maxCorrectionAmount: item.maxCorrectionAmount,
            isActive: true,
          });
        }
      } catch {
        // Offline or expired token — keep local Dexie list visible.
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [canSyncCloud, apiBaseUrl, apiToken]);

  const resetForm = () => {
    setEditingUserId(null);
    setName('');
    setPhone('');
    setPin('');
    setRole('staff');
    setBranchId(branches[0]?.id ?? DEMO_BRANCH_ID);
    setMaxAmt('0');
  };

  const startEdit = (perm: UserPermission) => {
    setEditingUserId(perm.userId);
    setName(perm.name);
    setPhone(perm.phone ?? '');
    setPin('');
    setRole(perm.role);
    setBranchId(perm.branchId);
    setMaxAmt(String(perm.maxCorrectionAmount));
    setNotice(null);
  };

  const syncStaffToCloud = async (perm: UserPermission, nextPin?: string) => {
    if (!canSyncCloud || !apiBaseUrl || !apiToken || !perm.phone?.trim()) {
      return 'local' as const;
    }
    const branchName =
      branches.find((b) => b.id === perm.branchId)?.name ??
      (perm.branchId === 'br_main_001'
        ? lang === 'ta'
          ? 'முதன்மை கிளை'
          : 'Main Branch'
        : perm.branchId);
    await upsertStaffAccount(apiBaseUrl, apiToken, {
      userId: perm.userId,
      name: perm.name,
      phone: perm.phone.trim(),
      pin: nextPin?.trim() ? nextPin.trim() : undefined,
      role: perm.role === 'owner' ? 'owner' : 'staff',
      branchId: perm.branchId,
      branchName,
      preferredLang: lang,
      canGiveRent: perm.canGiveRent,
      canReturn: perm.canReturn,
      canCorrectOrder: perm.canCorrectOrder,
      maxCorrectionAmount: perm.maxCorrectionAmount,
    });
    return 'cloud' as const;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    if (!name.trim()) return;

    const cleanPhone = phone.trim();
    const cleanPin = pin.trim();
    if (!editingUserId && canSyncCloud && (!cleanPhone || cleanPin.length < 4)) {
      setNotice({ kind: 'err', text: s.pinRequiredError });
      return;
    }
    if (cleanPin && cleanPin.length < 4) {
      setNotice({ kind: 'err', text: s.pinRequiredError });
      return;
    }

    const existing = editingUserId
      ? userPermissions.find((p) => p.userId === editingUserId)
      : undefined;

    const nextPerm: UserPermission = {
      userId: editingUserId ?? `usr_${Date.now()}`,
      businessId: existing?.businessId ?? '',
      name: name.trim(),
      phone: cleanPhone || existing?.phone,
      role,
      branchId: branchId || DEMO_BRANCH_ID,
      canGiveRent: existing?.canGiveRent ?? true,
      canReturn: existing?.canReturn ?? true,
      canCorrectOrder: existing?.canCorrectOrder ?? role === 'owner',
      maxCorrectionAmount: Number(maxAmt) || 0,
      isActive: existing?.isActive ?? true,
    };

    setSaving(true);
    try {
      await upsertStaffPermission({
        userId: nextPerm.userId,
        name: nextPerm.name,
        phone: nextPerm.phone,
        role: nextPerm.role,
        branchId: nextPerm.branchId,
        canGiveRent: nextPerm.canGiveRent,
        canReturn: nextPerm.canReturn,
        canCorrectOrder: nextPerm.canCorrectOrder,
        maxCorrectionAmount: nextPerm.maxCorrectionAmount,
        isActive: nextPerm.isActive,
      });

      if (canSyncCloud && nextPerm.phone) {
        try {
          await syncStaffToCloud(nextPerm, cleanPin || undefined);
          setNotice({ kind: 'ok', text: s.savedCloudNotice });
        } catch {
          setNotice({ kind: 'warn', text: s.cloudErrorNotice });
        }
      } else {
        setNotice({ kind: 'warn', text: s.savedLocalNotice });
      }
      resetForm();
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (
    perm: UserPermission,
    field: 'canGiveRent' | 'canReturn' | 'canCorrectOrder'
  ) => {
    const updated: UserPermission = {
      ...perm,
      [field]: !perm[field],
    };
    await upsertStaffPermission({
      userId: updated.userId,
      name: updated.name,
      phone: updated.phone,
      role: updated.role,
      branchId: updated.branchId,
      canGiveRent: updated.canGiveRent,
      canReturn: updated.canReturn,
      canCorrectOrder: updated.canCorrectOrder,
      maxCorrectionAmount: updated.maxCorrectionAmount,
      isActive: updated.isActive,
    });
    if (canSyncCloud && updated.phone) {
      try {
        await syncStaffToCloud(updated);
      } catch {
        // Keep local toggle even if offline.
      }
    }
  };

  const handleDelete = async (userId: string) => {
    await deleteStaffPermission(userId);
    if (editingUserId === userId) resetForm();
    if (canSyncCloud && apiBaseUrl && apiToken) {
      try {
        await deactivateStaffAccount(apiBaseUrl, apiToken, userId);
      } catch {
        // Offline — local record already removed.
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3">
        <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-emerald-700" />
          {s.title}
        </h3>
        <p className="text-xs text-slate-500">{s.desc}</p>

        <div className="space-y-2.5">
          {userPermissions.map((perm) => {
            const brName =
              branches.find((b) => b.id === perm.branchId)?.name ??
              (perm.branchId === 'br_main_001'
                ? lang === 'ta'
                  ? 'முதன்மை கிளை'
                  : 'Main Branch'
                : perm.branchId);
            return (
              <div
                key={perm.userId}
                className="rounded-xl border border-slate-200 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      <span>{perm.name}</span>
                      {perm.phone && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <Phone className="w-3 h-3" />
                          {perm.phone}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500">
                      {s.role}: <strong className="uppercase">{perm.role}</strong> · {s.branch}:{' '}
                      <strong>{brName}</strong>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                      {s.maxAdj}: ₹{perm.maxCorrectionAmount}
                    </span>
                    <button
                      type="button"
                      onClick={() => startEdit(perm)}
                      className="rounded-lg border border-slate-300 bg-white p-1.5 text-slate-700 hover:bg-slate-100"
                      title={s.editMemberTitle}
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(perm.userId)}
                      className="rounded-lg border border-red-200 bg-red-50 p-1.5 text-red-700 hover:bg-red-100"
                      title="Delete staff"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => void toggle(perm, 'canGiveRent')}
                    className={`rounded-lg px-2.5 py-1 font-bold border ${
                      perm.canGiveRent
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {s.giveRent}: {perm.canGiveRent ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(perm, 'canReturn')}
                    className={`rounded-lg px-2.5 py-1 font-bold border ${
                      perm.canReturn
                        ? 'bg-blue-50 border-blue-300 text-blue-800'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {s.returnItem}: {perm.canReturn ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(perm, 'canCorrectOrder')}
                    className={`rounded-lg px-2.5 py-1 font-bold border ${
                      perm.canCorrectOrder
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {s.correctOrder}: {perm.canCorrectOrder ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
      >
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
            <UserPlus className="w-4 h-4 text-emerald-700" />
            {editingUserId ? s.editMemberTitle : s.addMemberTitle}
          </h4>
          {editingUserId && (
            <button
              type="button"
              onClick={resetForm}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800"
            >
              {s.cancelEdit}
            </button>
          )}
        </div>

        {notice && (
          <div
            className={`rounded-xl px-3 py-2 text-xs font-medium border ${
              notice.kind === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : notice.kind === 'err'
                ? 'bg-red-50 border-red-200 text-red-700'
                : 'bg-amber-50 border-amber-200 text-amber-800'
            }`}
          >
            {notice.text}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="text-xs text-slate-600 space-y-1">
            <span className="font-semibold">{s.staffNamePlaceholder} *</span>
            <input
              type="text"
              value={name}
              {...makeTamilInputHandlers(lang === 'ta', name, setName)}
              placeholder={s.staffNamePlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span className="font-semibold">
              {lang === 'ta' ? 'போன் எண் / பயனர்பெயர் *' : 'Phone / Username *'}
            </span>
            <input
              type="text"
              autoComplete="off"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder={s.phonePlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span className="font-semibold">
              {lang === 'ta' ? 'PIN (4+ இலக்கங்கள்)' : 'PIN (4+ digits)'}
            </span>
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder={editingUserId ? s.pinEditPlaceholder : s.pinPlaceholder}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
            />
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span className="font-semibold">{s.branch}</span>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-slate-600 space-y-1">
            <span className="font-semibold">{s.role}</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserPermission['role'])}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
            >
              <option value="staff">staff</option>
              <option value="owner">owner</option>
            </select>
          </label>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {editingUserId ? s.saveMemberBtn : s.addMemberBtn}
        </button>
      </form>
    </div>
  );
};
