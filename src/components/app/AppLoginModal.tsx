// এই ফাইলটি স্টাফ (Google ও ইমেইল/পাসওয়ার্ড) এবং অভিভাবক (মোবাইল নম্বর ও ঐচ্ছিক রোল/নাম) লগইন মডাল পরিচালনা করে।
import { useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail, Phone, Shield, X } from 'lucide-react';
import type { AppCtx } from '../../hooks/useAppController';

export function AppLoginModal({ app }: { app: AppCtx }) {
  const {
    guardianPhoneInput,
    guardianRollInput,
    guardianStudentNameInput,
    handleEmailLoginSubmit,
    handleGoogleVerifyUnlock,
    handleGuardianPhoneRollSubmit,
    handlePasswordReset,
    lang,
    loginBusy,
    loginEmail,
    loginMode,
    loginPassword,
    pinError,
    pinModalOpen,
    setGuardianPhoneInput,
    setGuardianRollInput,
    setGuardianStudentNameInput,
    setLoginEmail,
    setLoginMode,
    setLoginPassword,
    setPinError,
    setPinModalOpen,
    setUnlockModalTab,
    unlockModalTab,
  } = app;

  const [showPass, setShowPass] = useState(false);

  if (!pinModalOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'bn' ? 'অ্যাকাউন্ট লগইন' : 'Account Sign In'}
    >
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 bg-[#092C44] px-5 py-4 text-white">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-amber-300" />
            <h2 className="text-base font-bold">
              {lang === 'bn' ? 'মাদ্রাসা পোর্টাল লগইন' : 'Madrasa Portal Sign In'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setPinError(null);
              setPinModalOpen(false);
            }}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/10 cursor-pointer"
            aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-2 border-b border-slate-200 bg-slate-50 p-1.5 gap-1.5">
          <button
            type="button"
            onClick={() => {
              setUnlockModalTab('staff');
              setPinError(null);
            }}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              unlockModalTab === 'staff'
                ? 'bg-white text-[#092C44] shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'শিক্ষক / অ্যাডমিন' : 'Staff / Admin'}
          </button>
          <button
            type="button"
            onClick={() => {
              setUnlockModalTab('guardian');
              setPinError(null);
            }}
            className={`min-h-[42px] rounded-xl text-xs font-bold transition-colors cursor-pointer ${
              unlockModalTab === 'guardian'
                ? 'bg-white text-[#092C44] shadow-sm border border-slate-200'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang === 'bn' ? 'অভিভাবক (মোবাইল)' : 'Guardian (Mobile)'}
          </button>
        </div>

        <div className="p-5 space-y-4">
          {pinError && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 leading-relaxed">
              {pinError}
            </div>
          )}

          {unlockModalTab === 'staff' ? (
            <form onSubmit={handleEmailLoginSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'ইমেইল ঠিকানা' : 'Email Address'}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="teacher@annahda.edu"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}
                </label>
                <div className="relative">
                  <KeyRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-10 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                  >
                    {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full min-h-[48px] rounded-xl bg-[#092C44] text-sm font-bold text-white hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
              >
                {loginBusy
                  ? lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Signing in...'
                  : loginMode === 'register'
                    ? lang === 'bn' ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create Account'
                    : lang === 'bn' ? 'ইমেইল দিয়ে লগইন করুন' : 'Sign In with Email'}
              </button>

              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => void handlePasswordReset()}
                  className="font-semibold text-[#092C44] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                </button>
                <button
                  type="button"
                  onClick={() => setLoginMode(loginMode === 'register' ? 'sign_in' : 'register')}
                  className="font-semibold text-emerald-700 hover:underline cursor-pointer"
                >
                  {loginMode === 'register'
                    ? lang === 'bn' ? 'লগইন করুন' : 'Sign in instead'
                    : lang === 'bn' ? 'নতুন অ্যাকাউন্ট' : 'Register'}
                </button>
              </div>

              <div className="relative py-1">
                <div className="border-t border-slate-200" />
                <span className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 bg-white px-2 text-[11px] text-slate-500">
                  {lang === 'bn' ? 'অথবা' : 'OR'}
                </span>
              </div>

              <button
                type="button"
                disabled={loginBusy}
                onClick={() => void handleGoogleVerifyUnlock()}
                className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                {lang === 'bn' ? 'Google অ্যাকাউন্ট দিয়ে লগইন' : 'Continue with Google'}
              </button>
            </form>
          ) : (
            <form onSubmit={handleGuardianPhoneRollSubmit} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'অভিভাবকের মোবাইল নম্বর' : 'Guardian Mobile Number'}
                </label>
                <div className="relative">
                  <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    required
                    value={guardianPhoneInput}
                    onChange={(e) => setGuardianPhoneInput(e.target.value)}
                    placeholder="017XXXXXXXX"
                    className="w-full min-h-[46px] rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'রোল নম্বর (ঐচ্ছিক)' : 'Roll (optional)'}
                  </label>
                  <input
                    type="text"
                    value={guardianRollInput}
                    onChange={(e) => setGuardianRollInput(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: ৫' : 'e.g. 5'}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শিক্ষার্থীর নাম (ঐচ্ছিক)' : 'Student Name (opt.)'}
                  </label>
                  <input
                    type="text"
                    value={guardianStudentNameInput}
                    onChange={(e) => setGuardianStudentNameInput(e.target.value)}
                    placeholder={lang === 'bn' ? 'আংশিক নাম' : 'Name'}
                    className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full min-h-[48px] rounded-xl bg-emerald-700 text-sm font-bold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
              >
                {loginBusy
                  ? lang === 'bn' ? 'খুঁজে দেখা হচ্ছে...' : 'Checking...'
                  : lang === 'bn' ? 'সন্তানের তথ্য দেখুন' : 'View Child Profile'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
