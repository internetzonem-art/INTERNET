import React, { useState } from 'react';
import { Eye, EyeOff, LogIn, MessageCircle, Phone, X } from 'lucide-react';
import { APP_LOGO_PATH, CONTACT_PHONE, PLAN_DAYS, PLAN_PRICE } from '../lib/firebase';
import { useAuth } from '../contexts/AuthContext';

export function CustomerLoginModal() {
  const { customerLoginOpen, setCustomerLoginOpen, loginCustomerWithPhone, authLoading } = useAuth();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  if (!customerLoginOpen) return null;

  const waUrl = `https://wa.me/91${CONTACT_PHONE}?text=${encodeURIComponent(
    `নমস্কার, আমি Internetzone-এ কাস্টমার আইডি ও পাসওয়ার্ড নিতে চাই (₹${PLAN_PRICE} / ${PLAN_DAYS} দিন)।`
  )}`;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 10) {
      setErrorMsg('আপনার ১০ সংখ্যার মোবাইল নম্বর দিন।');
      return;
    }
    if (!password) {
      setErrorMsg('অ্যাডমিনের দেওয়া পাসওয়ার্ড দিন।');
      return;
    }
    try {
      await loginCustomerWithPhone(phone, password);
      setPhone('');
      setPassword('');
    } catch (err) {
      setErrorMsg(
        err instanceof Error && err.message
          ? err.message
          : 'লগইন করা যায়নি। নম্বর, পাসওয়ার্ড ও ইন্টারনেট চেক করুন।'
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-4 no-print">
      <div className="bg-white border border-green-200 rounded-2xl w-full max-w-sm shadow-xl overflow-hidden">
        {/* Top Accent Strip */}
        <div className="bg-gradient-to-r from-green-700 via-yellow-400 to-green-700 h-1.5 w-full" />

        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl overflow-hidden border border-green-200 bg-black shrink-0 flex items-center justify-center">
                <img src={APP_LOGO_PATH} alt="Internetzone" className="w-full h-full object-contain" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900 leading-tight">কাস্টমার লগইন</h2>
                <p className="text-xs text-slate-500">মোবাইল নম্বর ও পাসওয়ার্ড দিয়ে ঢুকুন</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setCustomerLoginOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-900 rounded-lg"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                মোবাইল নম্বর
              </label>
              <input
                type="tel"
                inputMode="numeric"
                autoComplete="username"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="যেমন: 9876543210"
                className="w-full px-3 py-2.5 text-sm font-mono border border-slate-200 rounded-lg focus:border-green-600 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                পাসওয়ার্ড
              </label>
              <div className="relative">
                <input
                  type={showPwd ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="অ্যাডমিনের দেওয়া পাসওয়ার্ড"
                  className="w-full pl-3 pr-10 py-2.5 text-sm border border-slate-200 rounded-lg focus:border-green-600 outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPwd((v) => !v)}
                  aria-label={showPwd ? 'লুকান' : 'দেখুন'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
                >
                  {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {errorMsg}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 text-sm font-bold bg-green-600 hover:bg-green-700 text-white rounded-lg transition-colors disabled:bg-slate-300"
            >
              <LogIn className="w-4 h-4" />
              {authLoading ? 'লগইন হচ্ছে...' : 'লগইন করুন'}
            </button>
          </form>

          <div className="bg-green-50 border border-green-200 rounded-xl p-3 space-y-2 text-center">
            <div className="text-xs font-medium text-green-950">
              আইডি ও পাসওয়ার্ড নিতে যোগাযোগ করুন · ₹30 (১ মাস) · ₹150 (৬ মাস) · ₹250 (১ বছর)
            </div>
            <div className="flex items-center justify-center gap-2">
              <a
                href={`tel:${CONTACT_PHONE}`}
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-white border border-green-300 text-green-900 rounded-lg hover:bg-green-100"
              >
                <Phone className="w-3.5 h-3.5" />
                {CONTACT_PHONE}
              </a>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-green-700 text-white rounded-lg hover:bg-green-800"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                WhatsApp
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
