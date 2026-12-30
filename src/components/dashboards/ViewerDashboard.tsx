// এই ফাইলটি সাধারণ দর্শকের (লগইনবিহীন) জন্য মাদ্রাসার পরিচিতি, নোটিশ, ছুটি ও লগইন প্রবেশদ্বার দেখায়।
import { Calendar, LogIn, Megaphone, Smartphone } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { formatNumber } from '../../lib/i18n';
import {
  MadrasaFeaturesSection,
  PosterFeeStructureSection,
  PublicAdmissionInfoSection,
} from '../MadrasaInfoSections';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function ViewerDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
  const { madrasaTitle, previewBanner, props, roleFilteredNotices, todayCal, upcomingHolidays } = ctx;
  const bn = props.lang === 'bn';

  return (
    <div className="space-y-6">
      {previewBanner}

      {/* Welcome hero */}
      <section className="rounded-2xl bg-gradient-to-br from-[#092C44] via-[#0E3D5E] to-[#136F46] p-6 sm:p-8 text-white">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <img
              src={getAssetUrl('assets/madrasa-logo.png')}
              alt={madrasaTitle}
              className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-white object-contain p-1 ring-2 ring-white/40 shrink-0"
            />
            <div className="space-y-1">
              <h2 className="text-xl sm:text-3xl font-bold leading-tight">
                {madrasaTitle}
              </h2>
              <p className="text-xs sm:text-sm text-emerald-100">
                {bn
                  ? `${todayCal.gregorian.weekdayBn} · ${todayCal.hijri.fullBn} · শিক্ষাবর্ষ ${props.academicYear}`
                  : `${todayCal.gregorian.weekdayEn} · ${todayCal.hijri.fullEn} · Session ${props.academicYear}`}
              </p>
              <p className="text-xs sm:text-sm text-white/80 max-w-2xl pt-1">
                {bn
                  ? 'সন্তানের ফলাফল, বেতন রসিদ ও নোটিশ দেখতে মোবাইল নম্বর দিয়ে অভিভাবক লগইন করুন, অথবা শিক্ষক/অ্যাডমিন অ্যাকাউন্ট দিয়ে প্রবেশ করুন।'
                  : 'Sign in with your mobile number as a guardian, or with your staff account to access records.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => props.onOpenLoginModal()}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-amber-400 px-5 py-2.5 text-sm font-bold text-[#092C44] hover:bg-amber-300 cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>{bn ? 'লগইন করুন' : 'Sign In'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenAndroidGuide()}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/20 cursor-pointer"
            >
              <Smartphone className="h-4 w-4" />
              <span>{bn ? 'অ্যাপ ইনস্টল' : 'Get App'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Public notices & upcoming holidays */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-[#092C44]">
              <Megaphone className="h-4 w-4 text-amber-600" />
              <span>{bn ? 'সাম্প্রতিক নোটিশ' : 'Latest Notices'}</span>
            </h3>
            <button
              type="button"
              onClick={() => props.onOpenHolidaysTab()}
              className="text-xs font-bold text-[#092C44] hover:underline cursor-pointer"
            >
              {bn ? 'সব দেখুন' : 'View All'}
            </button>
          </div>
          {roleFilteredNotices.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {bn ? 'কোনো প্রকাশিত নোটিশ নেই।' : 'No public notices right now.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {roleFilteredNotices.slice(0, 4).map((notice) => (
                <div
                  key={notice.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <p className="text-sm font-bold text-slate-900">
                    {bn ? notice.titleBn : notice.titleEn || notice.titleBn}
                  </p>
                  <p className="text-xs text-slate-600 mt-1 line-clamp-2">{notice.bodyBn}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-[#092C44]">
              <Calendar className="h-4 w-4 text-emerald-700" />
              <span>{bn ? 'আসন্ন ছুটি' : 'Upcoming Holidays'}</span>
            </h3>
            <span className="text-xs font-semibold text-slate-500">
              {formatNumber(upcomingHolidays.length, props.lang)}
            </span>
          </div>
          {upcomingHolidays.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {bn ? 'আসন্ন কোনো ছুটি তালিকাভুক্ত নেই।' : 'No upcoming holidays listed.'}
            </p>
          ) : (
            <div className="space-y-2">
              {upcomingHolidays.slice(0, 5).map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs"
                >
                  <span className="font-semibold text-slate-900">
                    {bn ? h.titleBn : h.titleEn || h.titleBn}
                  </span>
                  <span className="tabular-nums text-slate-600 shrink-0">{h.startDate}</span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <MadrasaFeaturesSection lang={props.lang} />
      <PosterFeeStructureSection classes={props.classes} lang={props.lang} />
      <PublicAdmissionInfoSection lang={props.lang} />
    </div>
  );
}
