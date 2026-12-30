import React, { useState } from 'react';
import { ShieldCheck, UserPlus } from 'lucide-react';
import { DEMO_BRANCH_ID, useRentalStore } from '../core/rentalStore';
import type { UserPermission } from '../core/types';

export const OwnerStaffTab: React.FC = () => {
  const { userPermissions, upsertStaffPermission } = useRentalStore();
  const [name, setName] = useState('');
  const [role, setRole] = useState<UserPermission['role']>('staff');
  const [maxAmt, setMaxAmt] = useState('0');

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    await upsertStaffPermission({
      userId: `usr_${Date.now()}`,
      name: name.trim(),
      role,
      branchId: DEMO_BRANCH_ID,
      canGiveRent: true,
      canReturn: true,
      canCorrectOrder: role === 'owner',
      maxCorrectionAmount: Number(maxAmt) || 0,
    });
    setName('');
    setMaxAmt('0');
  };

  const toggle = async (perm: UserPermission, field: 'canGiveRent' | 'canReturn' | 'canCorrectOrder') => {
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
          Staff & RBAC Permissions
        </h3>
        <p className="text-xs text-slate-500">
          Control branch scope, per-employee permission overrides, and delegated order correction limits.
        </p>

        <div className="space-y-2.5">
          {userPermissions.map((perm) => (
            <div
              key={perm.userId}
              className="rounded-xl border border-slate-200 p-3 space-y-2"
            >
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-bold text-sm text-slate-900">{perm.name}</div>
                  <div className="text-xs text-slate-500">
                    Role: <strong className="uppercase">{perm.role}</strong> · Branch: {perm.branchId}
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700">
                  Max adj: ₹{perm.maxCorrectionAmount}
                </span>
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
                  Give Rent: {perm.canGiveRent ? 'ON' : 'OFF'}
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
                  Return: {perm.canReturn ? 'ON' : 'OFF'}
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
                  Correct Order: {perm.canCorrectOrder ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <form
        onSubmit={(e) => void handleAdd(e)}
        className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm space-y-3"
      >
        <h4 className="font-bold text-sm text-slate-900 flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-emerald-700" />
          Add Staff Member
        </h4>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Staff name"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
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
            placeholder="Max correction ₹"
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <button
          type="submit"
          className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-bold text-white hover:bg-slate-800"
        >
          Add Member
        </button>
      </form>
    </div>
  );
};
