// এই ফাইলটি প্রধান শিক্ষকের ড্যাশবোর্ড (একাডেমিক তদারকি, ফলাফল বোর্ড, ফি, হিসাব ও দ্রুত অ্যাকশনসহ) দেখায়।
import {
  Activity,
  Award,
  Banknote,
  BookOpen,
  Calendar,
  FileText,
  GraduationCap,
  Mail,
  Settings,
  Users,
} from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { HeadTeacherExamBoard } from './HeadTeacherExamBoard';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function HeadTeacherDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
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

  const quickActions = [
    {
      id: 'results',
      label: bn ? 'পরীক্ষা ও ফলাফল' : 'Exams & Results',
      icon: Award,
      tone: 'bg-[#092C44] text-white',
      onClick: () => props.onOpenResultsTab(),
    },
    {
      id: 'fees',
      label: bn ? 'ফি আদায় ও বকেয়া' : 'Fees & Dues',
      icon: Banknote,
      tone: 'bg-emerald-700 text-white',
      onClick: () => props.onOpenFeesTab(),
    },
    {
      id: 'accounts',
      label: bn ? 'আয়-ব্যয় হিসাব' : 'Accounts',
      icon: FileText,
      tone: 'bg-amber-600 text-white',
      onClick: () => props.onOpenAccountsTab(),
    },
    {
      id: 'routine',
      label: bn ? 'ক্লাস রুটিন' : 'Class Routine',
      icon: Calendar,
      tone: 'bg-sky-700 text-white',
      onClick: () => props.onOpenRoutineTab(),
    },
    {
      id: 'messages',
      label: bn ? 'অভিভাবক বার্তা' : 'Guardian Messages',
      icon: Mail,
      tone: 'bg-teal-700 text-white',
      onClick: () => props.onOpenMessagesTab(),
    },
    {
      id: 'settings',
      label: bn ? 'একাডেমিক সেটিংস' : 'Academic Settings',
      icon: Settings,
      tone: 'bg-slate-800 text-white',
      onClick: () => props.onOpenSettingsTab(),
    },
  ];

  return (
    <div className="space-y-6">
      {previewBanner}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D553C]">
              <GraduationCap className="h-4 w-4" />
              <span>
                {bn ? 'প্রধান শিক্ষক ড্যাশবোর্ড' : 'Head Teacher Dashboard'}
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
              onClick={() => props.onOpenClassesTab()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <BookOpen className="h-4 w-4" />
              <span>{bn ? 'শ্রেণি তালিকা' : 'Classes'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenDailyLog()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
            >
              <Activity className="h-4 w-4" />
              <span>{bn ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI cards */}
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
            <Award className="h-4 w-4 text-amber-600" />
            <span>{bn ? 'ফলাফল প্রস্তুতি' : 'Results Ready'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700 tabular-nums">
            {formatNumber(Math.round(annualResultBoard.overallPct || 0), props.lang)}%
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
            <FileText className="h-4 w-4 text-sky-700" />
            <span>{bn ? 'অসম্পূর্ণ ডকুমেন্ট' : 'Missing Docs'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
            {formatNumber(metrics.docsMissingCount, props.lang)}
          </p>
        </div>
      </div>

      {renderDecemberResultCommandCard('head_teacher')}

      <HeadTeacherExamBoard ctx={ctx} />

      {/* Quick actions */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {quickActions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              type="button"
              onClick={act.onClick}
              className={`min-h-[84px] flex flex-col items-center justify-center gap-2 rounded-2xl p-3 text-center shadow-sm hover:opacity-95 transition cursor-pointer ${act.tone}`}
            >
              <Icon className="h-5 w-5" />
              <span className="text-xs font-bold leading-snug">{act.label}</span>
            </button>
          );
        })}
      </section>
    </div>
  );
}
