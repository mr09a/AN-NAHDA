// এই ফাইলটি প্রধান শিক্ষকের নতুন শিক্ষাবর্ষের ড্যাশবোর্ড (ভর্তি, শ্রেণি-রোল, ফি, হিসাব, ফলাফল তদারকি ও দ্রুত অ্যাকশন) দেখায়।
import { TeacherPanelSection } from './TeacherPanelSection';
import {
  Activity,
  Award,
  Banknote,
  BookOpen,
  Calendar,
  FileText,
  Mail,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { HeadTeacherExamBoard } from './HeadTeacherExamBoard';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function HeadTeacherDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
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

  const quickActions = [
    {
      id: 'fees',
      label: bn ? 'ফি আদায় ও বকেয়া' : 'Fees & Dues',
      icon: Banknote,
      accent: 'text-[#136F46]',
      onClick: () => props.onOpenFeesTab(),
    },
    {
      id: 'accounts',
      label: bn ? 'আয়-ব্যয় হিসাব' : 'Accounts',
      icon: FileText,
      accent: 'text-[#092C44]',
      onClick: () => props.onOpenAccountsTab(),
    },
    {
      id: 'routine',
      label: bn ? 'ক্লাস রুটিন' : 'Class Routine',
      icon: Calendar,
      accent: 'text-[#136F46]',
      onClick: () => props.onOpenRoutineTab(),
    },
    {
      id: 'results',
      label: bn ? 'পরীক্ষা ও ফলাফল' : 'Exams & Results',
      icon: Award,
      accent: 'text-[#092C44]',
      onClick: () => props.onOpenResultsTab(),
    },
    {
      id: 'messages',
      label: bn ? 'অভিভাবক বার্তা' : 'Guardian Messages',
      icon: Mail,
      accent: 'text-[#136F46]',
      onClick: () => props.onOpenMessagesTab(),
    },
    {
      id: 'settings',
      label: bn ? 'একাডেমিক সেটিংস' : 'Academic Settings',
      icon: Settings,
      accent: 'text-[#092C44]',
      onClick: () => props.onOpenSettingsTab(),
    },
  ];

  return (
    <div className="space-y-5">
      {previewBanner}
      <TeacherPanelSection
        lang={props.lang}
        workspaceId={props.workspaceId}
        portalRole={props.portalRole}
        currentUserUid={props.currentUserUid}
        currentUserName={props.currentUserName}
        isPreviewMode={props.isPreviewMode}
        onNotify={props.onNotify}
      />

      <section className="rounded-2xl bg-gradient-to-br from-[#092C44] via-[#0E3D5E] to-[#136F46] p-5 sm:p-6 text-white">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1 min-w-0">
            <p className="text-xs font-semibold text-emerald-100">
              {bn
                ? `প্রধান শিক্ষক ড্যাশবোর্ড · শিক্ষাবর্ষ ${props.academicYear}`
                : `Head Teacher Dashboard · Session ${props.academicYear}`}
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
              onClick={() => props.onQuickAddStudent()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs sm:text-sm font-bold text-[#092C44] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <UserPlus className="h-4 w-4 text-[#136F46]" />
              <span>{bn ? 'নতুন ভর্তি' : 'Admission'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenClassesTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/20 transition-colors cursor-pointer"
            >
              <BookOpen className="h-4 w-4" />
              <span>{bn ? 'শ্রেণি ও রোল' : 'Classes'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenDailyLog()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#136F46] border border-white/25 px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0F5A38] transition-colors cursor-pointer"
            >
              <Activity className="h-4 w-4" />
              <span>{bn ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* KPI cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', false)}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-[#092C44]/40 transition-colors cursor-pointer"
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
        </button>

        <button
          type="button"
          onClick={() => props.onOpenReportsTab?.()}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-red-300 transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-600">
            <Banknote className="h-4 w-4 text-red-700 shrink-0" />
            <span className="truncate">{bn ? 'মোট বকেয়া ফি' : 'Outstanding Dues'}</span>
          </div>
          <p className="mt-2 text-2xl font-bold text-red-700 tabular-nums">
            ৳{formatNumber(outstandingDues.totalDue, props.lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', true)}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-300 transition-colors cursor-pointer"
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

      {/* Quick actions */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        {quickActions.map((act) => {
          const Icon = act.icon;
          return (
            <button
              key={act.id}
              type="button"
              onClick={act.onClick}
              className="min-h-[72px] flex flex-col items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-3 text-center hover:border-[#092C44]/40 hover:bg-slate-50 transition-colors cursor-pointer"
            >
              <Icon className={`h-5 w-5 ${act.accent}`} />
              <span className="text-xs font-bold text-[#092C44] leading-snug">{act.label}</span>
            </button>
          );
        })}
      </section>

      {renderDecemberResultCommandCard('head_teacher')}

      <HeadTeacherExamBoard ctx={ctx} />
    </div>
  );
}
