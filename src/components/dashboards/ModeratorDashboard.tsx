// এই ফাইলটি মডারেটর/হিসাবরক্ষকের ড্যাশবোর্ড (ফি আদায়, বকেয়া, আয়-ব্যয় ও ভর্তি ব্যবস্থাপনা) দেখায়।
import {
  Banknote,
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
    madrasaTitle,
    metrics,
    outstandingDues,
    previewBanner,
    props,
    renderDecemberResultCommandCard,
    todayCal,
  } = ctx;
  const bn = props.lang === 'bn';

  return (
    <div className="space-y-6">
      {previewBanner}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <Receipt className="h-4 w-4" />
              <span>
                {bn ? 'হিসাবরক্ষক ও অফিস ড্যাশবোর্ড' : 'Accountant & Office Dashboard'}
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
              onClick={() => props.onOpenFeesTab()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-emerald-800 cursor-pointer"
            >
              <Banknote className="h-4 w-4" />
              <span>{bn ? 'ফি আদায়' : 'Collect Fee'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onQuickAddStudent()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
            >
              <UserPlus className="h-4 w-4" />
              <span>{bn ? 'নতুন ভর্তি' : 'New Admission'}</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Users className="h-4 w-4 text-[#092C44]" />
            <span>{bn ? 'মোট শিক্ষার্থী' : 'Students'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(ctx.scopedStudents.length, props.lang)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Banknote className="h-4 w-4 text-emerald-700" />
            <span>{bn ? 'চলতি মাসে আদায়' : 'Collected This Month'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-emerald-700 tabular-nums">
            ৳{formatNumber(metrics.currentMonthPaid, props.lang)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <Receipt className="h-4 w-4 text-red-700" />
            <span>{bn ? 'মোট বকেয়া' : 'Total Due'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            ৳{formatNumber(outstandingDues.totalDue, props.lang)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-500">
            <FileText className="h-4 w-4 text-amber-600" />
            <span>{bn ? 'অসম্পূর্ণ ডকুমেন্ট' : 'Missing Docs'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(metrics.docsMissingCount, props.lang)}
          </p>
        </div>
      </div>

      {renderDecemberResultCommandCard('moderator')}

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => props.onOpenAccountsTab()}
          className="min-h-[68px] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm hover:border-[#092C44]/40 cursor-pointer"
        >
          <Receipt className="h-5 w-5 text-[#092C44] shrink-0" />
          <div>
            <p className="text-sm font-bold text-[#092C44]">
              {bn ? 'আয়-ব্যয় হিসাব' : 'Income & Expense'}
            </p>
            <p className="text-xs text-slate-500">
              {bn ? 'দৈনিক ক্যাশবুক ও ভাউচার' : 'Daily cashbook'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenReportsTab()}
          className="min-h-[68px] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm hover:border-[#092C44]/40 cursor-pointer"
        >
          <FileText className="h-5 w-5 text-emerald-700 shrink-0" />
          <div>
            <p className="text-sm font-bold text-[#092C44]">
              {bn ? 'আর্থিক রিপোর্ট' : 'Financial Reports'}
            </p>
            <p className="text-xs text-slate-500">
              {bn ? 'মাসিক ও বার্ষিক সারাংশ' : 'Monthly & annual summary'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenMessagesTab()}
          className="min-h-[68px] flex items-center gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 text-left shadow-sm hover:border-[#092C44]/40 cursor-pointer"
        >
          <Mail className="h-5 w-5 text-sky-700 shrink-0" />
          <div>
            <p className="text-sm font-bold text-[#092C44]">
              {bn ? 'বকেয়া তাগাদা বার্তা' : 'Due Reminders'}
            </p>
            <p className="text-xs text-slate-500">
              {bn ? 'অভিভাবকদের বার্তা পাঠান' : 'Message guardians'}
            </p>
          </div>
        </button>
      </div>
    </div>
  );
}
