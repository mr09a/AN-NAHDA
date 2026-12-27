// এই ফাইলটি অ্যাডমিন ড্যাশবোর্ড (প্রাতিষ্ঠানিক KPI, শ্রেণি বিন্যাস, অপারেশনাল ম্যাট্রিক্স ও বিষয় শিক্ষক বিভাগ) প্রদর্শন করে।
import {
  Activity,
  Award,
  Banknote,
  BookOpen,
  Calendar,
  FileText,
  Settings,
  ShieldCheck,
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
    madrasaTitle,
    metrics,
    outstandingDues,
    previewBanner,
    props,
    renderDecemberResultCommandCard,
    todayCal,
  } = ctx;
  const bn = props.lang === 'bn';
  const feePct =
    metrics.currentMonthExpected > 0
      ? Math.round((metrics.currentMonthPaid / metrics.currentMonthExpected) * 100)
      : 0;
  const resultPct = Math.round(annualResultBoard.overallPct || 0);

  return (
    <div className="space-y-6">
      {previewBanner}

      {/* Hero summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D553C]">
              <ShieldCheck className="h-4 w-4" />
              <span>
                {bn ? 'প্রশাসনিক ড্যাশবোর্ড' : 'Administrative Dashboard'}
              </span>
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#092C44]">
              {madrasaTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              {bn
                ? `${todayCal.gregorian.weekdayBn} • ${todayCal.hijri.fullBn} • শিক্ষাবর্ষ ${props.academicYear}`
                : `${todayCal.gregorian.weekdayEn} • ${todayCal.hijri.fullEn} • Session ${props.academicYear}`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => props.onQuickAddStudent()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>{bn ? 'নতুন ভর্তি' : 'New Admission'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenFeesTab()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <Banknote className="h-4 w-4" />
              <span>{bn ? 'ফি আদায়' : 'Collect Fee'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenSettingsTab()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Settings className="h-4 w-4" />
              <span>{bn ? 'সেটিংস' : 'Settings'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Primary KPI row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Users className="h-4 w-4 text-[#092C44]" />
            <span>{bn ? 'মোট সক্রিয় শিক্ষার্থী' : 'Active Students'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(ctx.scopedStudents.length, props.lang)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Banknote className="h-4 w-4 text-emerald-700" />
            <span>{bn ? 'মোট বকেয়া ফি' : 'Outstanding Dues'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            ৳{formatNumber(outstandingDues.totalDue, props.lang)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Award className="h-4 w-4 text-amber-600" />
            <span>{bn ? 'ফলাফল অগ্রগতি' : 'Result Readiness'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {formatNumber(resultPct, props.lang)}%
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Activity className="h-4 w-4 text-sky-700" />
            <span>{bn ? 'অপঠিত / বকেয়া ডকুমেন্ট' : 'Missing Docs'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(metrics.docsMissingCount, props.lang)}
          </p>
        </div>
      </div>

      {renderDecemberResultCommandCard('admin')}

      {/* Operations matrix + class distribution */}
      <AdminOperationsMatrix ctx={ctx} feePct={feePct} resultPct={resultPct} />
      <AdminClassDistribution ctx={ctx} />

      {/* Subject teacher supervision strip */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="h-5 w-5 text-[#092C44]" />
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
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Calendar className="h-3.5 w-3.5" />
              <span>{bn ? 'রুটিন' : 'Routine'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenResultsTab()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <Award className="h-3.5 w-3.5" />
              <span>{bn ? 'ফলাফল' : 'Results'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenDailyLog()}
              className="min-h-[38px] inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>{bn ? 'ডেইলি লগ' : 'Activity Log'}</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
