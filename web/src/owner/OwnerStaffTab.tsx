import React, { useEffect, useState } from 'react';
import { Pencil, Phone, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import {
  checkUsernameAvailability,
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
  const [phoneStatus, setPhoneStatus] = useState<'idle' | 'checking' | 'available' | 'taken'>('idle');
  const [notice, setNotice] = useState<{ kind: 'ok' | 'warn' | 'err'; text: string } | null>(null);

  const apiBaseUrl = getApiBaseUrl();
  const apiToken = getApiToken();
  const canSyncCloud = Boolean(apiBaseUrl && apiToken);

  // Keep selected branchId aligned with the shop's real loaded branches.
  useEffect(() => {
    if (branches.length > 0 && !branches.some((b) => b.id === branchId)) {
      setBranchId(branches[0].id);
    }
  }, [branches, branchId]);

  // Live debounced username/phone availability check
  useEffect(() => {
    const val = phone.trim();
    if (val.length < 2) {
      setPhoneStatus('idle');
      return;
    }
    const localTaken = userPermissions.some(
      (p) => p.phone?.trim().toLowerCase() === val.toLowerCase() && p.userId !== editingUserId
    );
    if (localTaken) {
      setPhoneStatus('taken');
      return;
    }
    if (!canSyncCloud || !apiBaseUrl) {
      setPhoneStatus('idle');
      return;
    }
    let cancelled = false;
    setPhoneStatus('checking');
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(apiBaseUrl, val, editingUserId ?? undefined)
        .then((available) => {
          if (!cancelled) setPhoneStatus(available ? 'available' : 'taken');
        })
        .catch(() => {
          if (!cancelled) setPhoneStatus('idle');
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [phone, editingUserId, userPermissions, canSyncCloud, apiBaseUrl]);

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
      (lang === 'ta' ? 'முதன்மை கிளை' : 'Main Branch');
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
        } catch (err) {
          const code = err instanceof Error ? err.message : '';
          setNotice({
            kind: 'err',
            text:
              code === 'USERNAME_TAKEN'
                ? lang === 'ta'
                  ? 'இந்த போன் எண் / பயனர்பெயர் ஏற்கனவே வேறொரு கணக்கில் உள்ளது. வேறு பெயரைப் பயன்படுத்தவும்.'
                  : 'That phone / username is already used by another account. Please pick a unique username.'
                : `${s.cloudErrorNotice}${code ? ` (${code})` : ''}`,
          });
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
    <div className="space-y-2.5">
      <div className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm space-y-2">
        <h3 className="font-bold text-xs uppercase tracking-wide text-slate-600 flex items-center gap-1.5">
          <ShieldCheck className="w-3.5 h-3.5 text-emerald-700" />
          {s.title} ({userPermissions.length})
        </h3>

        <div className="space-y-1.5">
          {userPermissions.map((perm) => {
            const brName =
              branches.find((b) => b.id === perm.branchId)?.name ??
              (lang === 'ta' ? 'முதன்மை கிளை' : 'Main Branch');
            return (
              <div
                key={perm.userId}
                className="rounded-xl border border-slate-200 p-2 space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-xs text-slate-900 flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{perm.name}</span>
                      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-600">
                        {perm.role}
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-500 truncate flex items-center gap-1">
                      <span>{brName}</span>
                      {perm.phone && (
                        <>
                          <span>·</span>
                          <Phone className="w-2.5 h-2.5 inline shrink-0 text-emerald-600" />
                          <span className="truncate">{perm.phone}</span>
                        </>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEdit(perm)}
                      className="rounded-lg border border-slate-300 bg-white p-1 text-slate-700 hover:bg-slate-100"
                      title={s.editMemberTitle}
                    >
                      <Pencil className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(perm.userId)}
                      className="rounded-lg border border-red-200 bg-red-50 p-1 text-red-700 hover:bg-red-100"
                      title="Delete staff"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1 text-[10px]">
                  <button
                    type="button"
                    onClick={() => void toggle(perm, 'canGiveRent')}
                    className={`rounded-md py-1 px-1 font-bold border truncate ${
                      perm.canGiveRent
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {lang === 'ta' ? 'வாடகை' : 'Rent'} {perm.canGiveRent ? '✓' : '✕'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(perm, 'canReturn')}
                    className={`rounded-md py-1 px-1 font-bold border truncate ${
                      perm.canReturn
                        ? 'bg-blue-50 border-blue-300 text-blue-800'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {lang === 'ta' ? 'திரும்ப' : 'Return'} {perm.canReturn ? '✓' : '✕'}
                  </button>
                  <button
                    type="button"
                    onClick={() => void toggle(perm, 'canCorrectOrder')}
                    className={`rounded-md py-1 px-1 font-bold border truncate ${
                      perm.canCorrectOrder
                        ? 'bg-amber-50 border-amber-300 text-amber-800'
                        : 'bg-slate-50 border-slate-200 text-slate-400'
                    }`}
                  >
                    {lang === 'ta' ? 'திருத்தம்' : 'Edit'} {perm.canCorrectOrder ? '✓' : '✕'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="rounded-2xl bg-white border border-slate-200 p-3 shadow-sm space-y-2.5"
      >
        <div className="flex items-center justify-between">
          <h4 className="font-bold text-sm text-slate-900 flex items-center gap-1.5">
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
            className={`rounded-xl px-2.5 py-1.5 text-xs font-medium border ${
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

        <div className="grid grid-cols-2 gap-2 items-end">
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="font-semibold truncate">{s.staffNamePlaceholder} *</span>
            <input
              type="text"
              value={name}
              {...makeTamilInputHandlers(lang === 'ta', name, setName)}
              placeholder={lang === 'ta' ? 'பெயர்' : 'Name'}
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="font-semibold truncate">
              {lang === 'ta' ? 'போன் / பயனர்பெயர் *' : 'Phone / Username *'}
            </span>
            <input
              type="text"
              autoComplete="off"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="9876543210"
              className={`w-full rounded-lg border px-2.5 py-1.5 text-xs text-slate-900 ${
                phoneStatus === 'taken'
                  ? 'border-red-500'
                  : phoneStatus === 'available'
                  ? 'border-emerald-500'
                  : 'border-slate-300'
              }`}
            />
            {phoneStatus === 'checking' && (
              <span className="text-[10px] text-slate-400">
                {lang === 'ta' ? 'சரிபார்க்கிறது...' : 'Checking...'}
              </span>
            )}
            {phoneStatus === 'available' && (
              <span className="text-[10px] font-semibold text-emerald-600">
                {lang === 'ta' ? '✓ பயன்படுத்தலாம்' : '✓ Available'}
              </span>
            )}
            {phoneStatus === 'taken' && (
              <span className="text-[10px] font-semibold text-red-600">
                {lang === 'ta' ? '✕ ஏற்கனவே உள்ளது' : '✕ Already taken'}
              </span>
            )}
          </label>
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="font-semibold truncate">
              {lang === 'ta' ? 'PIN (4+ இலக்கம்)' : 'PIN (4+ digits)'}
            </span>
            <input
              type="password"
              inputMode="numeric"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="••••"
              className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-slate-900"
            />
          </label>
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="font-semibold truncate">{s.branch}</span>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-[11px] text-slate-600 flex flex-col gap-0.5">
            <span className="font-semibold truncate">{s.role}</span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserPermission['role'])}
              className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-slate-900"
            >
              <option value="staff">staff</option>
              <option value="owner">owner</option>
            </select>
          </label>
          <button
            type="submit"
            disabled={saving || phoneStatus === 'taken'}
            className="w-full rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {editingUserId ? s.saveMemberBtn : s.addMemberBtn}
          </button>
        </div>
      </form>
    </div>
  );
};
