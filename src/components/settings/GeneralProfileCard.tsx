// এই ফাইলটি মাদ্রাসার সাধারণ তথ্য, শিক্ষাবর্ষ ও হিজরি তারিখ সমন্বয় ফর্ম প্রদর্শন করে।
import type { FormEvent } from 'react';
import { CalendarDays, Save } from 'lucide-react';
import type { SettingsCtx } from './useSettingsController';

export function GeneralProfileCard({ ctx }: { ctx: SettingsCtx }) {
  const {
    academicYear,
    hijriOffsetDays,
    lang,
    madrasaNameBn,
    madrasaNameEn,
    onUpdateProfile,
    previewCal,
    runWithErrorHandling,
    savingProfile,
    setAcademicYear,
    setHijriOffsetDays,
    setMadrasaNameBn,
    setMadrasaNameEn,
    setSavingProfile,
  } = ctx;
  const bn = lang === 'bn';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!onUpdateProfile) return;
    setSavingProfile(true);
    try {
      await runWithErrorHandling(
        () =>
          onUpdateProfile({
            madrasaNameBn: madrasaNameBn.trim(),
            madrasaNameEn: madrasaNameEn.trim(),
            academicYear: academicYear.trim(),
            hijriOffsetDays,
          }),
        bn ? 'তথ্য সংরক্ষণ করা যায়নি' : 'Failed to save profile'
      );
    } finally {
      setSavingProfile(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="lg:col-span-6 rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-4"
    >
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <CalendarDays className="h-5 w-5 text-[#092C44]" />
        <h2 className="text-base font-bold text-[#092C44]">
          {bn ? 'মাদ্রাসার সাধারণ তথ্য ও হিজরি সমন্বয়' : 'General Profile & Hijri Offset'}
        </h2>
      </div>

      <div className="space-y-3">
        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {bn ? 'মাদ্রাসার নাম (বাংলা)' : 'Madrasa Name (Bangla)'}
          </label>
          <input
            type="text"
            required
            value={madrasaNameBn}
            onChange={(e) => setMadrasaNameBn(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            {bn ? 'মাদ্রাসার নাম (ইংরেজি)' : 'Madrasa Name (English)'}
          </label>
          <input
            type="text"
            value={madrasaNameEn}
            onChange={(e) => setMadrasaNameEn(e.target.value)}
            className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {bn ? 'শিক্ষাবর্ষ' : 'Academic Year'}
            </label>
            <input
              type="text"
              required
              value={academicYear}
              onChange={(e) => setAcademicYear(e.target.value)}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 px-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {bn ? 'হিজরি তারিখ সমন্বয়' : 'Hijri Date Offset'}
            </label>
            <select
              value={hijriOffsetDays}
              onChange={(e) => setHijriOffsetDays(Number(e.target.value))}
              className="w-full min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#092C44] focus:outline-none"
            >
              {[-2, -1, 0, 1, 2].map((d) => (
                <option key={d} value={d}>
                  {d > 0 ? `+${d}` : d} {bn ? 'দিন' : 'day(s)'}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-900">
          {bn
            ? `আজকের সমন্বিত হিজরি তারিখ: ${previewCal.hijri.fullBn} (${previewCal.gregorian.weekdayBn})`
            : `Preview Hijri Date: ${previewCal.hijri.fullEn} (${previewCal.gregorian.weekdayEn})`}
        </div>
      </div>

      <button
        type="submit"
        disabled={savingProfile}
        className="min-h-[46px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#092C44] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
      >
        <Save className="h-4 w-4" />
        <span>
          {savingProfile
            ? bn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
            : bn ? 'তথ্য সংরক্ষণ করুন' : 'Save Profile'}
        </span>
      </button>
    </form>
  );
}
