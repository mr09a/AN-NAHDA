// এই ফাইলটি সাধারণ দর্শকের (লগইনবিহীন) জন্য পলিশকৃত মাদ্রাসার পরিচিতি, নোটিশ, চলতি মাসের ছুটি ও লগইন প্রবেশদ্বার দেখায়।
import { useMemo, useState } from 'react';
import { Calendar, LogIn, Megaphone, Smartphone } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { formatMonthHeading, partitionHolidaysByScope } from '../../lib/holidayFilters';
import { formatNumber } from '../../lib/i18n';
import {
  MadrasaFeaturesSection,
  PosterFeeStructureSection,
  PublicAdmissionInfoSection,
} from '../MadrasaInfoSections';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function ViewerDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
  const { madrasaTitle, previewBanner, props, roleFilteredNotices, todayCal, todayKey } = ctx;
  const bn = props.lang === 'bn';
  const [showPastInMonth, setShowPastInMonth] = useState(false);

  const monthPartition = useMemo(
    () =>
      partitionHolidaysByScope(props.holidays, {
        todayKey,
        timeScope: 'current_month',
        categoryFilter: 'all',
      }),
    [props.holidays, todayKey]
  );
  const currentMonthLabel = formatMonthHeading(todayKey, props.lang);

  return (
    <div className="space-y-6 animate-crest-fade-up">
      {previewBanner}

      {/* Welcome hero */}
      <section className="relative rounded-2xl bg-gradient-to-br from-[#072236] via-[#092C44] to-[#136F46] text-white border border-[#E5A913]/30 shadow-md overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(600px circle at 92% 0%, rgba(229,169,19,0.22), transparent 55%)',
          }}
        />
        <div className="relative p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-5">
          <div className="flex items-start gap-4">
            <img
              src={getAssetUrl('assets/madrasa-logo.png')}
              alt={madrasaTitle}
              referrerPolicy="no-referrer"
              className="h-14 w-14 sm:h-16 sm:w-16 rounded-full bg-white object-contain p-1 ring-2 ring-[#E5A913]/60 shadow-sm shrink-0"
            />
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-3xl font-bold leading-tight">
                {madrasaTitle}
              </h2>
              <p className="text-xs sm:text-sm text-amber-200 font-medium">
                {bn
                  ? `${todayCal.gregorian.weekdayBn} · ${todayCal.hijri.fullBn} · শিক্ষাবর্ষ ${formatNumber(props.academicYear, 'bn')}`
                  : `${todayCal.gregorian.weekdayEn} · ${todayCal.hijri.fullEn} · Session ${props.academicYear}`}
              </p>
              <p className="text-xs sm:text-sm text-emerald-50/90 max-w-2xl pt-1">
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
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl bg-[#E5A913] px-5 py-2.5 text-sm font-bold text-[#092C44] shadow-sm hover:bg-[#F2BA2E] whitespace-nowrap cursor-pointer"
            >
              <LogIn className="h-4 w-4" />
              <span>{bn ? 'লগইন করুন' : 'Sign In'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenAndroidGuide()}
              className="min-h-[46px] inline-flex items-center gap-2 rounded-xl border border-white/30 bg-white/12 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/22 whitespace-nowrap cursor-pointer"
            >
              <Smartphone className="h-4 w-4" />
              <span>{bn ? 'অ্যাপ ইনস্টল' : 'Get App'}</span>
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-r from-[#E5A913] via-[#FDE68A] to-[#136F46]"
        />
      </section>

      {/* Public notices & current-month holidays */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="inline-flex items-center gap-2 text-sm sm:text-base font-bold text-[#092C44]">
              <Megaphone className="h-4 w-4 text-[#B45309]" />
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
              <Calendar className="h-4 w-4 text-[#136F46]" />
              <span>
                {bn ? `${currentMonthLabel}-এর ছুটি` : `${currentMonthLabel} Holidays`}
              </span>
            </h3>
            <button
              type="button"
              onClick={() => props.onOpenHolidaysTab()}
              className="text-xs font-bold text-[#136F46] hover:underline cursor-pointer"
            >
              {bn ? 'পূর্ণ ক্যালেন্ডার →' : 'Full Calendar →'}
            </button>
          </div>

          {monthPartition.activeHolidays.length === 0 ? (
            <p className="text-xs text-slate-500 py-3">
              {bn
                ? `${currentMonthLabel} মাসে সামনে আর কোনো ছুটি নেই।`
                : `No remaining holidays in ${currentMonthLabel}.`}
            </p>
          ) : (
            <div className="space-y-2">
              {monthPartition.activeHolidays.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5 text-xs"
                >
                  <span className="font-semibold text-slate-900">
                    {bn ? h.titleBn : h.titleEn || h.titleBn}
                  </span>
                  <span className="tabular-nums text-[#092C44] font-semibold shrink-0">
                    {h.startDate}
                  </span>
                </div>
              ))}
            </div>
          )}

          {monthPartition.pastInCurrentMonth.length > 0 && (
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setShowPastInMonth((v) => !v)}
                className="text-xs font-semibold text-slate-600 hover:text-[#092C44] cursor-pointer"
              >
                {showPastInMonth
                  ? bn
                    ? 'শেষ হওয়া ছুটি লুকান'
                    : 'Hide ended holidays'
                  : bn
                    ? `শেষ হওয়া ছুটি দেখুন (${formatNumber(monthPartition.pastInCurrentMonth.length, 'bn')}টি)`
                    : `Show ended holidays (${monthPartition.pastInCurrentMonth.length})`}
              </button>
              {showPastInMonth && (
                <div className="mt-2 space-y-1.5">
                  {monthPartition.pastInCurrentMonth.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50/60 px-3 py-2 text-xs text-slate-500"
                    >
                      <span>{bn ? h.titleBn : h.titleEn || h.titleBn}</span>
                      <span className="tabular-nums shrink-0">{h.startDate}</span>
                    </div>
                  ))}
                </div>
              )}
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
