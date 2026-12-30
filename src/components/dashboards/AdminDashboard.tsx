// এই ফাইলটি অ্যাডমিন ড্যাশবোর্ডের পরিপাটি ও পলিশকৃত কার্ড-গ্রিড লেআউট (হিরো, KPI, টিচার প্যানেল, শ্রেণি বণ্টন ও অপারেশনাল ম্যাট্রিক্স) প্রদর্শন করে।
import {
  AlertCircle,
  Banknote,
  BookOpen,
  FileWarning,
  ShieldCheck,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { formatNumber } from '../../lib/i18n';
import { AdminClassDistribution } from './AdminClassDistribution';
import { AdminOperationsMatrix } from './AdminOperationsMatrix';
import { TeacherPanelSection } from './TeacherPanelSection';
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
    scopedStudents,
    sortedClasses,
    todayCal,
  } = ctx;
  const bn = props.lang === 'bn';
  const feePct =
    metrics.currentMonthExpected > 0
      ? Math.round((metrics.currentMonthPaid / metrics.currentMonthExpected) * 100)
      : 0;
  const resultPct = Math.round(annualResultBoard.overallPct || 0);
  const pendingApprovals =
    (props.pendingAccessCount || 0) + (props.pendingGuardianLinkCount || 0);

  return (
    <div className="space-y-5 animate-crest-fade-up">
      {previewBanner}

      {/* Executive Navy-Emerald-Gold Hero */}
      <section className="relative rounded-2xl bg-gradient-to-br from-[#072236] via-[#092C44] to-[#136F46] text-white border border-[#E5A913]/30 shadow-md overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(600px circle at 92% 0%, rgba(229,169,19,0.22), transparent 55%), radial-gradient(480px circle at 8% 100%, rgba(19,111,70,0.24), transparent 60%)',
          }}
        />
        <div className="relative p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0 shadow-sm ring-2 ring-[#E5A913]/50">
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={madrasaTitle}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-amber-200">
                {bn ? 'প্রধান অ্যাডমিন ড্যাশবোর্ড · বিষয় শিক্ষক বিভাগ' : 'Principal Admin Dashboard'}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold text-white leading-snug truncate">
                {madrasaTitle}
              </h2>
              <p className="text-xs sm:text-sm text-emerald-50/90 mt-0.5">
                {bn
                  ? `${todayCal.gregorian.weekdayBn} · ${todayCal.hijri.fullBn} · শিক্ষাবর্ষ ${formatNumber(props.academicYear, 'bn')}`
                  : `${todayCal.gregorian.weekdayEn} · ${todayCal.hijri.fullEn} · Session ${props.academicYear}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => props.onQuickAddStudent()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E5A913] px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] shadow-sm hover:bg-[#F2BA2E] whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4" />
              <span>{bn ? 'নতুন ভর্তি' : 'New Admission'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenFeesTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] shadow-sm hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              <Banknote className="w-4 h-4 text-[#136F46]" />
              <span>{bn ? 'ফি আদায়' : 'Collect Fee'}</span>
            </button>
            {props.onOpenApprovalsTab && (
              <button
                type="button"
                onClick={() => props.onOpenApprovalsTab?.()}
                className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-white/22 whitespace-nowrap cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-amber-200" />
                <span>
                  {bn ? 'অনুমোদন' : 'Approvals'}
                  {pendingApprovals > 0 ? ` (${formatNumber(pendingApprovals, props.lang)})` : ''}
                </span>
              </button>
            )}
          </div>
        </div>
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-r from-[#E5A913] via-[#FDE68A] to-[#136F46]"
        />
      </section>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', false)}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#092C44]/40 crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? 'মোট সক্রিয় শিক্ষার্থী' : 'Active Students'}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#092C44]/10 text-[#092C44] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-[1.7rem] font-bold text-[#092C44] tabular-nums">
            {formatNumber(scopedStudents.length, props.lang)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {bn
              ? `${formatNumber(sortedClasses.length, 'bn')}টি শ্রেণি সক্রিয়`
              : `${sortedClasses.length} active classes`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenFeesTab()}
          className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#136F46] crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? `${currentMonthLabel} আদায়` : `${currentMonthLabel} Collected`}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#136F46]/10 text-[#136F46] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-[1.7rem] font-bold text-[#136F46] tabular-nums">
            ৳{formatNumber(metrics.monthlyCollected, props.lang)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {bn ? `লক্ষ্যমাত্রার ${formatNumber(feePct, 'bn')}%` : `${feePct}% of target`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenFeesTab()}
          className={`rounded-2xl border bg-white p-4 sm:p-5 text-left shadow-sm crest-card-hover cursor-pointer ${
            outstandingDues.totalDue > 0
              ? 'border-red-200 hover:border-red-400'
              : 'border-emerald-200 hover:border-[#136F46]'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? 'মোট বকেয়া ফি' : 'Outstanding Dues'}
            </p>
            <span
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                outstandingDues.totalDue > 0
                  ? 'bg-red-50 text-red-700'
                  : 'bg-[#136F46]/10 text-[#136F46]'
              }`}
            >
              <AlertCircle className="w-4 h-4" />
            </span>
          </div>
          <p
            className={`mt-2 text-2xl sm:text-[1.7rem] font-bold tabular-nums ${
              outstandingDues.totalDue > 0 ? 'text-red-700' : 'text-[#136F46]'
            }`}
          >
            ৳{formatNumber(outstandingDues.totalDue, props.lang)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {bn
              ? `${formatNumber(outstandingDues.dueCount, 'bn')} জন শিক্ষার্থীর বকেয়া`
              : `${outstandingDues.dueCount} students with dues`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', true)}
          className="rounded-2xl border border-amber-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#E5A913] crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? 'অসম্পূর্ণ কাগজপত্র' : 'Missing Documents'}
            </p>
            <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <FileWarning className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-[1.7rem] font-bold text-amber-800 tabular-nums">
            {formatNumber(metrics.docsMissingCount, props.lang)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 inline-flex items-center gap-1 tabular-nums">
            <BookOpen className="w-3.5 h-3.5 text-[#092C44]" />
            <span>
              {bn
                ? `ফলাফল প্রস্তুতি: ${formatNumber(resultPct, 'bn')}%`
                : `Result readiness: ${resultPct}%`}
            </span>
          </p>
        </button>
      </div>

      {/* Inline Teacher Panel & Round Meeting Board */}
      <TeacherPanelSection
        lang={props.lang}
        workspaceId={props.workspaceId}
        portalRole={props.portalRole}
        currentUserUid={props.currentUserUid}
        currentUserName={props.currentUserName}
        isPreviewMode={props.isPreviewMode}
        onNotify={props.onNotify}
      />

      {renderDecemberResultCommandCard('admin')}

      <AdminOperationsMatrix ctx={ctx} feePct={feePct} resultPct={resultPct} />

      <AdminClassDistribution ctx={ctx} />
    </div>
  );
}
