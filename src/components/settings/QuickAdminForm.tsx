// এই ফাইলটি দ্রুত নতুন অ্যাডমিন অ্যাকাউন্ট তৈরি বা আমন্ত্রণ জানানোর শর্টকাট ফর্ম দেখায়।
import { Eye, EyeOff, Shield } from 'lucide-react';
import type { SettingsCtx } from './useSettingsController';

export function QuickAdminForm({ ctx }: { ctx: SettingsCtx }) {
  const {
    handleQuickAdminSubmit,
    lang,
    quickAdminEmail,
    quickAdminMode,
    quickAdminName,
    quickAdminPassword,
    savingQuickAdmin,
    setQuickAdminEmail,
    setQuickAdminMode,
    setQuickAdminName,
    setQuickAdminPassword,
    setShowQuickAdminPassword,
    showQuickAdminPassword,
  } = ctx;
  const bn = lang === 'bn';

  return (
    <form onSubmit={handleQuickAdminSubmit} className="bg-slate-50 p-4 sm:p-5 space-y-3 border-t border-white/10">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <button
          type="button"
          onClick={() => setQuickAdminMode('direct')}
          className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
            quickAdminMode === 'direct'
              ? 'bg-[#092C44] text-white'
              : 'bg-white border border-slate-300 text-slate-700'
          }`}
        >
          {bn ? 'সরাসরি অ্যাকাউন্ট তৈরি' : 'Direct Create'}
        </button>
        <button
          type="button"
          onClick={() => setQuickAdminMode('invite')}
          className={`rounded-lg px-3 py-1.5 font-bold cursor-pointer ${
            quickAdminMode === 'invite'
              ? 'bg-[#092C44] text-white'
              : 'bg-white border border-slate-300 text-slate-700'
          }`}
        >
          {bn ? 'ইমেইল আমন্ত্রণ' : 'Invite'}
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        <input
          type="text"
          value={quickAdminName}
          onChange={(e) => setQuickAdminName(e.target.value)}
          placeholder={bn ? 'নাম' : 'Name'}
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
        />
        <input
          type="email"
          required
          value={quickAdminEmail}
          onChange={(e) => setQuickAdminEmail(e.target.value)}
          placeholder={bn ? 'ইমেইল ঠিকানা' : 'Email'}
          className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
        />
        {quickAdminMode === 'direct' && (
          <div className="relative">
            <input
              type={showQuickAdminPassword ? 'text' : 'password'}
              required
              minLength={6}
              value={quickAdminPassword}
              onChange={(e) => setQuickAdminPassword(e.target.value)}
              placeholder={bn ? 'পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর)' : 'Password (6+ chars)'}
              className="w-full min-h-[42px] rounded-lg border border-slate-300 bg-white pl-3 pr-9 text-sm"
            />
            <button
              type="button"
              onClick={() => setShowQuickAdminPassword((v) => !v)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 cursor-pointer"
              aria-label="Toggle password"
            >
              {showQuickAdminPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        )}
      </div>

      <button
        type="submit"
        disabled={savingQuickAdmin}
        className="min-h-[42px] inline-flex items-center gap-2 rounded-xl bg-[#092C44] px-4 py-2 text-xs font-bold text-white hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
      >
        <Shield className="h-4 w-4" />
        <span>
          {savingQuickAdmin
            ? bn ? 'তৈরি হচ্ছে...' : 'Creating...'
            : bn ? 'অ্যাডমিন সংরক্ষণ করুন' : 'Save Admin'}
        </span>
      </button>
    </form>
  );
}
