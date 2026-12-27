// এই ফাইলটি নতুন শিক্ষাবর্ষের উপযোগী অ্যাডমিন ড্যাশবোর্ড (প্রশাসনিক KPI, ভর্তি-প্রোমোশন-ফি শর্টকাট, অপারেশনাল ম্যাট্রিক্স ও বিষয় শিক্ষক বিভাগ) প্রদর্শন করে।
import {
  Award,
  Banknote,
  BookOpen,
  Calendar,
  FileText,
  GraduationCap,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { AdminClassDistribution } from './AdminClassDistribution';
import { AdminOperationsMatrix } from './AdminOperationsMatrix';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function AdminDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
  const {
    annualResultBoard,
    currentMonthLabel,
    madrasaTitle,
    metrics,
    outstandingDues,
    previewBanner,
    props,
    renderDecemberResultCommandCard,
    season,
    todayCal,
  } = ctx;
  const bn = props.lang === 'bn';
  const feePct =
    metrics.currentMonthExpected > 0
      ? Math.round((metrics.currentMonthPaid / metrics.currentMonthExpected) * 100)
      : 0;
  const resultPct = Math.round(annualResultBoard.overallPct || 0);

  return (
    <div className="space-y-3.5 sm:space-y-5">
      {previewBanner}

      {/* Official Emerald-Navy Admin Hero */}
      <section className="rounded-2xl bg-gradient-to-br from-[#092C44] via-[#0E3D5E] to-[#136F46] p-4 sm:p-5 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 sm:gap-4">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-emerald-100">
              {bn
                ? `প্রশাসনিক ড্যাশবোর্ড · শিক্ষাবর্ষ ${props.academicYear}`
                : `Administrative Dashboard · Session ${props.academicYear}`}
            </p>
            <h2 className="text-lg sm:text-2xl font-bold leading-snug text-white">
              {madrasaTitle}
            </h2>
            <p className="text-xs sm:text-sm text-white/85">
              {bn
                ? `${todayCal.gregorian.weekdayBn} · ${todayCal.hijri.fullBn} · ${season.titleBn}`
                : `${todayCal.gregorian.weekdayEn} · ${todayCal.hijri.fullEn} · ${season.titleEn}`}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => props.onQuickAddStudent()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-[#092C44] hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="h-4 w-4 text-[#136F46] shrink-0" />
              <span>{bn ? 'নতুন ভর্তি' : 'Admission'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenFeesTab()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#136F46] border border-white/25 px-3 py-1.5 text-xs sm:text-sm font-bold text-white hover:bg-[#0F5A38] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Banknote className="h-4 w-4 shrink-0" />
              <span>{bn ? 'ফি আদায়' : 'Collect Fee'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenClassesTab()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/12 border border-white/25 px-3 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
            >
              <GraduationCap className="h-4 w-4 shrink-0" />
              <span>{bn ? 'রোল প্রোমোশন' : 'Promotion'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenSettingsTab()}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/12 border border-white/25 px-3 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span>{bn ? 'সেটিংস' : 'Settings'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Primary KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', false)}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-[#092C44]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Users className="h-4 w-4 text-[#092C44] shrink-0" />
            <span className="truncate">{bn ? 'সক্রিয় শিক্ষার্থী' : 'Active Students'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(ctx.scopedStudents.length, props.lang)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {bn
              ? `${formatNumber(ctx.sortedClasses.length, 'bn')}টি শ্রেণি`
              : `${ctx.sortedClasses.length} classes`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenFeesTab()}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-[#136F46]/40 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Banknote className="h-4 w-4 text-[#136F46] shrink-0" />
            <span className="truncate">
              {bn ? `${currentMonthLabel} আদায়` : `${currentMonthLabel} Paid`}
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#136F46] tabular-nums">
            ৳{formatNumber(metrics.monthlyCollected, props.lang)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {bn
              ? `লক্ষ্যমাত্রা ${formatNumber(feePct, 'bn')}%`
              : `${feePct}% of target`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenReportsTab?.()}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-red-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Banknote className="h-4 w-4 text-red-700 shrink-0" />
            <span className="truncate">{bn ? 'মোট বকেয়া ফি' : 'Total Dues'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            ৳{formatNumber(outstandingDues.totalDue, props.lang)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {bn
              ? `বকেয়া শিক্ষার্থী: ${formatNumber(outstandingDues.dueCount, 'bn')}`
              : `${outstandingDues.dueCount} students`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', true)}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <FileText className="h-4 w-4 text-amber-600 shrink-0" />
            <span className="truncate">{bn ? 'বাকি ডকুমেন্ট' : 'Missing Docs'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(metrics.docsMissingCount, props.lang)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {bn ? 'কাগজপত্র যাচাই' : 'Review files'}
          </p>
        </button>
      </div>

      {renderDecemberResultCommandCard('admin')}

      {/* Operations matrix + class distribution */}
      <AdminOperationsMatrix ctx={ctx} feePct={feePct} resultPct={resultPct} />
      <AdminClassDistribution ctx={ctx} />

      {/* Subject teacher supervision strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#092C44] shrink-0" />
            <div>
              <h3 className="text-sm sm:text-base font-bold text-[#092C44]">
                {bn ? 'বিষয় শিক্ষক বিভাগ' : 'Subject Teacher Section'}
              </h3>
              <p className="text-xs text-slate-600">
                {bn
                  ? 'ক্লাস রুটিন, নম্বর এন্ট্রি, নোটিশ ও শিক্ষকদের দৈনন্দিন কার্যক্রম দ্রুত তদারকি করুন।'
                  : 'Supervise class routines, marks entry, notices, and daily teacher activity.'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => props.onOpenRoutineTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5 text-[#136F46]" />
              <span>{bn ? 'রুটিন' : 'Routine'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenResultsTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Award className="h-3.5 w-3.5 text-[#092C44]" />
              <span>{bn ? 'ফলাফল' : 'Results'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenDailyLog()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5 text-[#092C44]" />
              <span>{bn ? 'ডেইলি লগ' : 'Activity Log'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
