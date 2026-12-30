import React, { useState } from 'react';
import { Lock, LogIn, Phone } from 'lucide-react';
import { useAuth } from '../../core/authContext';
import { useLanguage } from '../../core/i18n';

export const LoginScreen: React.FC = () => {
  const { login } = useAuth();
  const { lang, toggleLang, setLang } = useLanguage();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isTa = lang === 'ta';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!phone.trim() || !pin.trim()) {
      setError(
        isTa
          ? 'போன் எண் மற்றும் PIN உள்ளிடவும்.'
          : 'Please enter your phone number and PIN.'
      );
      return;
    }

    setLoading(true);
    try {
      const user = await login(phone, pin);
      setLang(user.preferredLang);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'API_ERROR_401') {
        setError(
          isTa
            ? 'தவறான போன் எண் அல்லது PIN.'
            : 'Invalid phone number or PIN.'
        );
      } else {
        setError(
          isTa
            ? 'சர்வர் இணைப்பு தோல்வி. இணையத்தைச் சரிபார்க்கவும்.'
            : 'Unable to reach server. Please check your connection.'
        );
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white border border-slate-200 shadow-lg overflow-hidden">
        <div className="bg-emerald-700 text-white px-6 py-5 flex items-center justify-between">
          <div>
            <h1 className="text-xl font-extrabold">
              {isTa ? 'வாடகை மேலாண்மை' : 'Rental Manager'}
            </h1>
            <p className="text-xs text-emerald-100 mt-0.5">
              {isTa ? 'போன் எண் & PIN மூலம் உள்நுழையவும்' : 'Sign in with Phone & PIN'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleLang}
            className="rounded-xl bg-white/20 px-2.5 py-1 text-xs font-bold active:bg-white/30"
          >
            {isTa ? 'EN' : 'தமிழ்'}
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-700">
              {isTa ? 'போன் எண்' : 'Phone Number'}
            </span>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="tel"
                inputMode="tel"
                autoComplete="username"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="9000000001"
                className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </label>

          <label className="block space-y-1.5">
            <span className="text-xs font-bold text-slate-700">
              {isTa ? 'ரகசிய PIN' : 'PIN'}
            </span>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                inputMode="numeric"
                autoComplete="current-password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="••••"
                className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2.5 text-sm font-semibold tracking-widest focus:border-emerald-600 focus:outline-none"
              />
            </div>
          </label>

          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3 py-2 text-xs font-semibold text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 py-3 text-sm font-bold text-white shadow-md active:bg-emerald-800 disabled:opacity-60"
          >
            <LogIn className="w-4 h-4" />
            <span>
              {loading
                ? isTa
                  ? 'உள்நுழைகிறது...'
                  : 'Signing in...'
                : isTa
                ? 'உள்நுழை'
                : 'Sign In'}
            </span>
          </button>

          <p className="text-[11px] text-center text-slate-400 pt-1">
            {isTa
              ? 'முதல் முறை இணையம் தேவை. பின்னர் ஆஃப்லைனில் இயங்கும்.'
              : 'Internet required on first sign-in. Works offline afterward.'}
          </p>

          {/* TEMPORARY test helper — remove before production launch */}
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2 text-[11px]">
            <div className="font-bold text-slate-600 text-center">
              {isTa ? 'சோதனை உள்நுழைவுகள் (PIN: 1234)' : 'Test Logins (PIN: 1234)'}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[
                { label: 'Staff', phone: '9000000003', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
                { label: 'Owner', phone: '9000000002', cls: 'bg-slate-100 text-slate-900 border-slate-300' },
                { label: 'Admin', phone: '9000000001', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
              ].map((u) => (
                <button
                  key={u.phone}
                  type="button"
                  onClick={() => {
                    setPhone(u.phone);
                    setPin('1234');
                    setError(null);
                  }}
                  className={`rounded-lg border py-1.5 font-bold active:scale-95 ${u.cls}`}
                >
                  {u.label}
                </button>
              ))}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
