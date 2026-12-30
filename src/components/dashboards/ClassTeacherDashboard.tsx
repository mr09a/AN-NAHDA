// এই ফাইলটি শ্রেণি শিক্ষকের পরিপাটি ও পলিশকৃত কার্ড-গ্রিড ড্যাশবোর্ড (টিচার প্যানেল, KPI, ফলাফল বোর্ড ও নির্ধারিত শ্রেণি কার্ড) দেখায়।
import { Award, Calendar, Mail, Megaphone, Users } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { formatNumber } from '../../lib/i18n';
import { TeacherPanelSection } from './TeacherPanelSection';
import type { RoleDashboardCtx } from './useRoleDashboardData';

export function ClassTeacherDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
  const {
    madrasaTitle,
    previewBanner,
    props,
    renderDecemberResultCommandCard,
    roleFilteredNotices,
    scopedClasses,
    scopedStudents,
    season,
    teacherLiveRadar,
    todayCal,
  } = ctx;
  const bn = props.lang === 'bn';

  return (
    <div className="space-y-5 animate-crest-fade-up">
      {previewBanner}

      <section className="relative rounded-2xl bg-gradient-to-br from-[#072236] via-[#092C44] to-[#136F46] text-white border border-[#E5A913]/30 shadow-md overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{
            backgroundImage:
              'radial-gradient(600px circle at 92% 0%, rgba(229,169,19,0.22), transparent 55%)',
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
            <div className="space-y-0.5 min-w-0">
              <p className="text-xs font-semibold text-amber-200">
                {bn
                  ? `শ্রেণি শিক্ষক ড্যাশবোর্ড · ${formatNumber(scopedClasses.length, 'bn')}টি শ্রেণি`
                  : `Class Teacher Dashboard · ${scopedClasses.length} classes`}
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-bold leading-snug text-white truncate">
                {madrasaTitle}
              </h2>
              <p className="text-xs sm:text-sm text-emerald-50/90">
                {bn
                  ? `${todayCal.gregorian.weekdayBn} · ${todayCal.hijri.fullBn} · ${season.titleBn}`
                  : `${todayCal.gregorian.weekdayEn} · ${todayCal.hijri.fullEn} · ${season.titleEn}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => props.onOpenRoutineTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] shadow-sm hover:bg-slate-100 transition-colors whitespace-nowrap cursor-pointer"
            >
              <Calendar className="h-4 w-4 text-[#136F46]" />
              <span>{bn ? 'আজকের রুটিন' : "Today's Routine"}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenResultsTab(scopedClasses[0]?.id)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#E5A913] px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] shadow-sm hover:bg-[#F2BA2E] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Award className="h-4 w-4" />
              <span>{bn ? 'নম্বর এন্ট্রি' : 'Enter Marks'}</span>
            </button>
          </div>
        </div>
        <div
          aria-hidden="true"
          className="h-[3px] w-full bg-gradient-to-r from-[#E5A913] via-[#FDE68A] to-[#136F46]"
        />
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => props.onSelectClassForStudents(scopedClasses[0]?.id || 'all', false)}
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#092C44]/40 crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? 'নির্ধারিত শিক্ষার্থী' : 'Assigned Students'}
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
          onClick={() => props.onOpenRoutineTab()}
          className="rounded-2xl border border-emerald-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#136F46] crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? 'আজকের পিরিয়ড' : "Today's Periods"}
            </p>
            <span className="w-9 h-9 rounded-xl bg-[#136F46]/10 text-[#136F46] flex items-center justify-center shrink-0">
              <Calendar className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-[1.7rem] font-bold text-[#136F46] tabular-nums">
            {formatNumber(teacherLiveRadar.todaySlots.length, props.lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenHolidaysTab()}
          className="col-span-2 lg:col-span-1 rounded-2xl border border-amber-200 bg-white p-4 sm:p-5 text-left shadow-sm hover:border-[#E5A913] crest-card-hover cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-slate-600">
              {bn ? 'সাম্প্রতিক নোটিশ' : 'Recent Notices'}
            </p>
            <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
              <Megaphone className="w-4 h-4" />
            </span>
          </div>
          <p className="mt-2 text-2xl sm:text-[1.7rem] font-bold text-amber-800 tabular-nums">
            {formatNumber(roleFilteredNotices.length, props.lang)}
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

      {renderDecemberResultCommandCard('class_teacher')}

      {/* Class cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {scopedClasses.map((cls) => {
          const count = scopedStudents.filter((s) => s.classId === cls.id).length;
          return (
            <div
              key={cls.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-sm flex flex-col justify-between gap-3.5"
            >
              <div>
                <h3 className="text-base font-bold text-[#092C44] flex items-center gap-2">
                  <span className="w-8 h-8 rounded-lg bg-[#136F46]/10 text-[#136F46] flex items-center justify-center shrink-0">
                    <Users className="h-4 w-4" />
                  </span>
                  <span className="truncate">{bn ? cls.nameBn : cls.nameEn}</span>
                </h3>
                <p className="text-xs text-slate-600 mt-1.5 tabular-nums">
                  {bn
                    ? `মোট শিক্ষার্থী: ${formatNumber(count, 'bn')} জন`
                    : `${count} students`}
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => props.onSelectClassForStudents(cls.id)}
                  className="flex-1 min-h-[44px] rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  {bn ? 'শিক্ষার্থী তালিকা' : 'Students'}
                </button>
                <button
                  type="button"
                  onClick={() => props.onOpenResultsTab(cls.id)}
                  className="flex-1 min-h-[44px] rounded-xl bg-[#092C44] px-3 text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
                >
                  {bn ? 'নম্বর এন্ট্রি' : 'Marks'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => props.onOpenMessagesTab()}
        className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-xs sm:text-sm font-bold text-[#092C44] shadow-sm hover:bg-slate-50 cursor-pointer"
      >
        <Mail className="h-4 w-4 text-[#136F46]" />
        <span>{bn ? 'অভিভাবকদের বার্তা পাঠান' : 'Message Guardians'}</span>
      </button>
    </div>
  );
}
