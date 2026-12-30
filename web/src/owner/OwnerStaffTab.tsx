import React, { useState } from 'react';
import { Pencil, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { useLanguage } from '../core/i18n';
import { DEMO_BRANCH_ID, useRentalStore } from '../core/rentalStore';
import { getOwnerStrings } from './ownerI18n';
import type { UserPermission } from '../core/types';

export const OwnerStaffTab: React.FC = () => {
  const { lang } = useLanguage();
  const s = getOwnerStrings(lang).staff;
  const { branches, userPermissions, upsertStaffPermission, deleteStaffPermission } =
    useRentalStore();

  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserPermission['role']>('staff');
  const [branchId, setBranchId] = useState<string>(branches[0]?.id ?? DEMO_BRANCH_ID);
  const [maxAmt, setMaxAmt] = useState('0');

  const resetForm = () => {
    setEditingUserId(null);
    setName('');
    setRole('staff');
    setBranchId(branches[0]?.id ?? DEMO_BRANCH_ID);
    setMaxAmt('0');
  };

  const startEdit = (perm: UserPermission) => {
    setEditingUserId(perm.userId);
    setName(perm.name);
    setRole(perm.role);
    setBranchId(perm.branchId);
    setMaxAmt(String(perm.maxCorrectionAmount));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const existing = editingUserId
      ? userPermissions.find((p) => p.userId === editingUserId)
      : undefined;

    await upsertStaffPermission({
      userId: editingUserId ?? `usr_${Date.now()}`,
      name: name.trim(),
      role,
      branchId: branchId || DEMO_BRANCH_ID,
      canGiveRent: existing?.canGiveRent ?? true,
      canReturn: existing?.canReturn ?? true,
      canCorrectOrder: existing?.canCorrectOrder ?? role === 'owner',
      maxCorrectionAmount: Number(maxAmt) || 0,
      isActive: existing?.isActive ?? true,
    });
    resetForm();
  };

  const toggle = async (
    perm: UserPermission,
    field: 'canGiveRent' | 'canReturn' | 'canCorrectOrder'
  ) => {
    await upsertStaffPermission({
      ...perm,
      [field]: !perm[field],
    });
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
            const brName = branches.find((b) => b.id === perm.branchId)?.name ?? perm.branchId;
            return (
              <div
                key={perm.userId}
                className="rounded-xl border border-slate-200 p-3 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900">{perm.name}</div>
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
                      onClick={() => {
                        void deleteStaffPermission(perm.userId);
                        if (editingUserId === perm.userId) resetForm();
                      }}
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
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={s.staffNamePlaceholder}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            value={branchId}
            onChange={(e) => setBranchId(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as UserPermission['role'])}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="staff">staff</option>
            <option value="owner">owner</option>
          </select>
          <input
            type="number"
            min="0"
            value={maxAmt}
            onChange={(e) => setMaxAmt(e.target.value)}
            placeholder={s.maxCorrectionPlaceholder}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          {editingUserId ? s.saveMemberBtn : s.addMemberBtn}
        </button>
      </form>
    </div>
  );
};
