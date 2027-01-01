import React, { useState } from 'react';
import { ArrowLeft, KeyRound, Lock, LogIn, Phone } from 'lucide-react';
import { getApiBaseUrl, resetOwnerPin } from '../../core/apiClient';
import { useAuth } from '../../core/authContext';
import { useLanguage } from '../../core/i18n';

export const LoginScreen: React.FC = () => {
  const { login } = useAuth();
  const { lang, toggleLang, setLang } = useLanguage();
  const [phone, setPhone] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [mode, setMode] = useState<'login' | 'reset'>('login');
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');

  const isTa = lang === 'ta';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    if (!phone.trim() || !pin.trim()) {
      setError(
        isTa
          ? 'போன் எண் / பயனர்பெயர் மற்றும் PIN உள்ளிடவும்.'
          : 'Please enter your phone / username and PIN.'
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
            ? 'தவறான போன் எண் / பயனர்பெயர் அல்லது PIN.'
            : 'Invalid phone / username or PIN.'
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

  const handleResetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    const username = phone.trim();
    const pinVal = newPin.trim();
    if (!username) {
      setError(
        isTa
          ? 'உரிமையாளர் போன் எண் / பயனர்பெயரை உள்ளிடவும்.'
          : 'Please enter the owner phone / username.'
      );
      return;
    }
    if (pinVal.length < 4 || pinVal.length > 12) {
      setError(
        isTa
          ? 'புதிய PIN 4 முதல் 12 இலக்கங்களாக இருக்க வேண்டும்.'
          : 'New PIN must be 4 to 12 characters.'
      );
      return;
    }
    if (pinVal !== confirmPin.trim()) {
      setError(
        isTa
          ? 'இரண்டு PIN எண்களும் பொருந்தவில்லை.'
          : 'New PIN and Confirm PIN do not match.'
      );
      return;
    }

    const baseUrl = getApiBaseUrl();
    if (!baseUrl) {
      setError(
        isTa
          ? 'சர்வர் முகவரி அமைக்கப்படவில்லை.'
          : 'API server URL is not configured.'
      );
      return;
    }

    setLoading(true);
    try {
      await resetOwnerPin(baseUrl, username, pinVal);
      setPin('');
      setNewPin('');
      setConfirmPin('');
      setMode('login');
      setNotice(
        isTa
          ? 'PIN வெற்றிகரமாக மாற்றப்பட்டது. புதிய PIN மூலம் உள்நுழையவும்.'
          : 'PIN reset successfully. Sign in with your new PIN.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'OWNER_ONLY_RESET') {
        setError(
          isTa
            ? 'உரிமையாளர் கணக்குகளுக்கு மட்டுமே இங்கே PIN மாற்ற முடியும். ஊழியர்கள் உரிமையாளரை அணுகவும்.'
            : 'Only owner accounts can reset PIN here. Staff should ask the owner.'
        );
      } else if (msg === 'OWNER_NOT_FOUND') {
        setError(
          isTa
            ? 'இந்த பயனர்பெயரில் செயல்பாட்டில் உள்ள உரிமையாளர் கணக்கு கிடைக்கவில்லை.'
            : 'No active owner account found for that username.'
        );
      } else {
        setError(
          isTa
            ? 'PIN மாற்ற முடியவில்லை. இணையத்தைச் சரிபார்த்து மீண்டும் முயலவும்.'
            : 'Unable to reset PIN. Please check your connection and try again.'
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
            <h1 className="text-xl font-extrabold leading-tight">
              மகிழ் - வாடகை
            </h1>
            <div className="text-sm font-semibold text-emerald-100 leading-tight mt-0.5">
              Makizh - Vadakai
            </div>
            <p className="text-xs text-emerald-100 mt-0.5">
              {mode === 'reset'
                ? isTa
                  ? 'உரிமையாளர் PIN மீட்டமைப்பு'
                  : 'Owner PIN Reset'
                : isTa
                ? 'போன் எண் / பயனர்பெயர் & PIN மூலம் உள்நுழையவும்'
                : 'Sign in with Phone / Username & PIN'}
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

        {mode === 'reset' ? (
          <form onSubmit={(e) => void handleResetPin(e)} className="p-6 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isTa ? 'உரிமையாளர் போன் / பயனர்பெயர்' : 'Owner Phone / Username'}
              </span>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  autoComplete="username"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder={isTa ? '9000000002 அல்லது username' : '9000000002 or username'}
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2.5 text-sm font-semibold focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isTa ? 'புதிய PIN (4+ இலக்கங்கள்)' : 'New PIN (4+ digits)'}
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  value={newPin}
                  onChange={(e) => setNewPin(e.target.value)}
                  placeholder="••••"
                  className="w-full rounded-xl border border-slate-300 pl-10 pr-3 py-2.5 text-sm font-semibold tracking-widest focus:border-emerald-600 focus:outline-none"
                />
              </div>
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isTa ? 'புதிய PIN உறுதிப்படுத்தவும்' : 'Confirm New PIN'}
              </span>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  inputMode="numeric"
                  autoComplete="new-password"
                  value={confirmPin}
                  onChange={(e) => setConfirmPin(e.target.value)}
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
              <KeyRound className="w-4 h-4" />
              <span>
                {loading
                  ? isTa
                    ? 'மாற்றுகிறது...'
                    : 'Resetting...'
                  : isTa
                  ? 'PIN மாற்று'
                  : 'Reset PIN'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 text-xs font-bold text-slate-600 hover:text-emerald-700"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{isTa ? 'உள்நுழைவுக்குத் திரும்பு' : 'Back to Login'}</span>
            </button>
          </form>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-bold text-slate-700">
                {isTa ? 'போன் எண் / பயனர்பெயர்' : 'Phone / Username'}
              </span>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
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

            {notice && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-800">
                {notice}
              </div>
            )}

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

            <button
              type="button"
              onClick={() => {
                setMode('reset');
                setError(null);
                setNotice(null);
              }}
              className="w-full flex items-center justify-center gap-1.5 py-1 text-xs font-bold text-emerald-700 hover:underline"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>
                {isTa
                  ? 'PIN மறந்துவிட்டதா? (உரிமையாளர்கள் மட்டும்)'
                  : 'Forgot PIN? (Owners only)'}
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
        )}
      </div>
    </div>
  );
};
