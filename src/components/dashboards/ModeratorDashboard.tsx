// এই ফাইলটি হিসাবরক্ষক (মডারেটর) ড্যাশবোর্ডের পরিপাটি কার্ড-গ্রিড লেআউট (ফি, বকেয়া, ক্যাশবুক, রিপোর্ট ও অফিস কাজ) দেখায়।
import {
  AlertCircle,
  Banknote,
  Calendar,
  CalendarDays,
  FileText,
  FileWarning,
  Mail,
  Receipt,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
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
    scopedStudents,
    todayCal,
  } = ctx;
  const bn = props.lang === 'bn';
  const feePct =
    metrics.currentMonthExpected > 0
      ? Math.round((metrics.currentMonthPaid / metrics.currentMonthExpected) * 100)
      : 0;

  const quickActions = [
    {
      id: 'fees',
      label: bn ? 'ফি আদায় ও রসিদ' : 'Fees & Receipts',
      desc: bn ? 'বেতন সংগ্রহ ও বকেয়া তালিকা' : 'Collect tuition & check dues',
      icon: Receipt,
      onClick: () => props.onOpenFeesTab(),
    },
    {
      id: 'accounts',
      label: bn ? 'আয়-ব্যয় হিসাব' : 'Accounts',
      desc: bn ? 'দৈনিক ক্যাশবুক ও ভাউচার' : 'Daily cashbook & vouchers',
      icon: Banknote,
      onClick: () => props.onOpenAccountsTab(),
    },
    {
      id: 'reports',
      label: bn ? 'আর্থিক রিপোর্ট' : 'Financial Reports',
      desc: bn ? 'মাসিক ও বার্ষিক সারাংশ' : 'Monthly & annual summary',
      icon: FileText,
      onClick: () => props.onOpenReportsTab(),
    },
    {
      id: 'students',
      label: bn ? 'শিক্ষার্থী তালিকা' : 'Students',
      desc: bn ? 'সকল সক্রিয় শিক্ষার্থীর তথ্য' : 'All active student records',
      icon: Users,
      onClick: () => props.onSelectClassForStudents('all', false),
    },
    {
      id: 'messages',
      label: bn ? 'বকেয়া তাগাদা বার্তা' : 'Due Reminders',
      desc: bn ? 'অভিভাবকদের সাথে যোগাযোগ' : 'Send guardian notices',
      icon: Mail,
      onClick: () => props.onOpenMessagesTab(),
    },
    {
      id: 'routine',
      label: bn ? 'ক্লাস রুটিন' : 'Class Routine',
      desc: bn ? 'দৈনিক ও সাপ্তাহিক সময়সূচি' : 'Daily class schedule',
      icon: Calendar,
      onClick: () => props.onOpenRoutineTab(),
    },
    {
      id: 'holidays',
      label: bn ? 'ছুটি ও নোটিশ' : 'Holidays & Notices',
      desc: bn ? 'চলতি মাসের ছুটি ও ঘোষণা' : 'Current month holidays',
      icon: CalendarDays,
      onClick: () => props.onOpenHolidaysTab(),
    },
    {
      id: 'missing_docs',
      label: bn ? 'অসম্পূর্ণ কাগজপত্র' : 'Missing Docs',
      desc: bn ? 'বাকি থাকা নথি যাচাই করুন' : 'Review pending documents',
      icon: FileWarning,
      onClick: () => props.onSelectClassForStudents('all', true),
    },
  ];

  return (
    <div className="space-y-5 animate-crest-fade-up">
      {previewBanner}

      {/* Hero Banner */}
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
                {bn ? 'হিসাবরক্ষক ও অফিস ডেস্ক' : 'Accounts & Office Desk'}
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
              onClick={() => props.onOpenFeesTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E5A913] px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] shadow-sm hover:bg-[#F2BA2E] whitespace-nowrap cursor-pointer"
            >
              <Banknote className="w-4 h-4" />
              <span>{bn ? 'ফি আদায়' : 'Collect Fee'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onQuickAddStudent()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] shadow-sm hover:bg-slate-100 whitespace-nowrap cursor-pointer"
            >
              <UserPlus className="w-4 h-4 text-[#136F46]" />
              <span>{bn ? 'নতুন ভর্তি' : 'New Admission'}</span>
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-r from-[#E5A913] via-[#FDE68A] to-[#136F46]"
        />
      </section>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => props.onSelectClassForStudents('all', false)}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#092C44]/40 crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? 'সক্রিয় শিক্ষার্থী' : 'Active Students'}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#092C44]/10 text-[#092C44] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-[1.7rem] font-bold text-[#092C44] tabular-nums">
            {formatNumber(scopedStudents.length, props.lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenFeesTab()}
          className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#136F46] crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? `${currentMonthLabel} আদায়` : `${currentMonthLabel} Paid`}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#136F46]/10 text-[#136F46] flex items-center justify-center shrink-0">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-[1.7rem] font-bold text-[#136F46] tabular-nums">
            ৳{formatNumber(metrics.currentMonthPaid, props.lang)}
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
              {bn ? 'মোট বকেয়া' : 'Total Due'}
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
        </button>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {quickActions.map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={item.onClick}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm hover:border-[#092C44]/40 crest-card-hover cursor-pointer flex items-start gap-3"
            >
              <span className="w-10 h-10 rounded-xl bg-[#092C44]/8 text-[#136F46] flex items-center justify-center shrink-0">
                <Icon className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-bold text-[#092C44] truncate">{item.label}</p>
                <p className="text-xs text-slate-500 mt-0.5 line-clamp-2">{item.desc}</p>
              </div>
            </button>
          );
        })}
      </div>

      {renderDecemberResultCommandCard('moderator')}
    </div>
  );
}
