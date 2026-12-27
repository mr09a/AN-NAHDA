// এই ফাইলটি নতুন শিক্ষাবর্ষের মডারেটর/হিসাবরক্ষক ড্যাশবোর্ড (ফি আদায়, বকেয়া, ভর্তি, আয়-ব্যয় ও রুটিন) দেখায়।
import {
  Banknote,
  Calendar,
  FileText,
  Mail,
  Receipt,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function ModeratorDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
  const {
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

  return (
    <div className="space-y-5">
      {previewBanner}

      <section className="rounded-2xl bg-gradient-to-br from-[#092C44] via-[#0E3D5E] to-[#136F46] p-5 sm:p-6 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-emerald-100">
              {bn
                ? `হিসাবরক্ষক ও অফিস ড্যাশবোর্ড · শিক্ষাবর্ষ ${props.academicYear}`
                : `Accountant & Office Dashboard · Session ${props.academicYear}`}
            </p>
            <h2 className="text-xl sm:text-2xl font-bold leading-snug text-white">
              {madrasaTitle}
            </h2>
            <p className="text-xs sm:text-sm text-white/85">
              {bn
                ? `${todayCal.gregorian.weekdayBn} · ${todayCal.hijri.fullBn} · ${season.titleBn}`
                : `${todayCal.gregorian.weekdayEn} · ${todayCal.hijri.fullEn} · ${season.titleEn}`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => props.onOpenFeesTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Banknote className="h-4 w-4 text-[#136F46]" />
              <span>{bn ? 'ফি আদায়' : 'Collect Fee'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onQuickAddStudent()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#136F46] border border-white/25 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0F5A38] transition-colors cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>{bn ? 'নতুন ভর্তি' : 'New Admission'}</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', false)}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-[#092C44]/40 cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Users className="h-4 w-4 text-[#092C44] shrink-0" />
            <span className="truncate">{bn ? 'মোট শিক্ষার্থী' : 'Students'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(ctx.scopedStudents.length, props.lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenFeesTab()}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-[#136F46]/40 cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Banknote className="h-4 w-4 text-[#136F46] shrink-0" />
            <span className="truncate">
              {bn ? `${currentMonthLabel} আদায়` : `${currentMonthLabel} Paid`}
            </span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#136F46] tabular-nums">
            ৳{formatNumber(metrics.currentMonthPaid, props.lang)}
          </p>
          <p className="mt-1 text-xs text-slate-500 tabular-nums">
            {bn ? `লক্ষ্যমাত্রা ${formatNumber(feePct, 'bn')}%` : `${feePct}% of target`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenReportsTab?.()}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-red-300 cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Receipt className="h-4 w-4 text-red-700 shrink-0" />
            <span className="truncate">{bn ? 'মোট বকেয়া' : 'Total Due'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            ৳{formatNumber(outstandingDues.totalDue, props.lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', true)}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-300 cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <FileText className="h-4 w-4 text-amber-600 shrink-0" />
            <span className="truncate">{bn ? 'অসম্পূর্ণ ডকুমেন্ট' : 'Missing Docs'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(metrics.docsMissingCount, props.lang)}
          </p>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => props.onOpenAccountsTab()}
          className="min-h-[68px] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-[#092C44]/40 transition-colors cursor-pointer"
        >
          <Receipt className="h-5 w-5 text-[#092C44] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#092C44] truncate">
              {bn ? 'আয়-ব্যয় হিসাব' : 'Income & Expense'}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {bn ? 'দৈনিক ক্যাশবুক ও ভাউচার' : 'Daily cashbook'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenReportsTab()}
          className="min-h-[68px] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-[#136F46]/40 transition-colors cursor-pointer"
        >
          <FileText className="h-5 w-5 text-[#136F46] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#092C44] truncate">
              {bn ? 'আর্থিক রিপোর্ট' : 'Financial Reports'}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {bn ? 'মাসিক ও বার্ষিক সারাংশ' : 'Monthly & annual summary'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenMessagesTab()}
          className="min-h-[68px] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-[#092C44]/40 transition-colors cursor-pointer"
        >
          <Mail className="h-5 w-5 text-[#092C44] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#092C44] truncate">
              {bn ? 'বকেয়া তাগাদা বার্তা' : 'Due Reminders'}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {bn ? 'অভিভাবকদের বার্তা পাঠান' : 'Message guardians'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenRoutineTab()}
          className="min-h-[68px] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left hover:border-[#136F46]/40 transition-colors cursor-pointer"
        >
          <Calendar className="h-5 w-5 text-[#136F46] shrink-0" />
          <div className="min-w-0">
            <p className="text-sm font-bold text-[#092C44] truncate">
              {bn ? 'রুটিন ও নোটিশ' : 'Routine & Notices'}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {bn ? 'ক্লাস সূচি ও ছুটি দেখুন' : 'Daily schedule & holidays'}
            </p>
          </div>
        </button>
      </div>

      {renderDecemberResultCommandCard('moderator')}
    </div>
  );
}
