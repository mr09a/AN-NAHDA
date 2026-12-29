// এই ফাইলটি নতুন শিক্ষাবর্ষের শ্রেণি শিক্ষকের ড্যাশবোর্ড (নির্ধারিত শ্রেণি, রুটিন, নম্বর এন্ট্রি, নোটিশ ও অভিভাবক বার্তা) দেখায়।
import { TeacherPanelSection } from './TeacherPanelSection';
import { Award, Calendar, Mail, Users } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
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
                ? `শ্রেণি শিক্ষক ড্যাশবোর্ড · ${formatNumber(scopedClasses.length, 'bn')}টি শ্রেণি`
                : `Class Teacher Dashboard · ${scopedClasses.length} classes`}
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
              onClick={() => props.onOpenRoutineTab()}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <Calendar className="h-4 w-4 text-[#136F46]" />
              <span>{bn ? 'আজকের রুটিন' : "Today's Routine"}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenResultsTab(scopedClasses[0]?.id)}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-[#136F46] border border-white/25 px-4 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0F5A38] transition-colors cursor-pointer"
            >
              <Award className="h-4 w-4" />
              <span>{bn ? 'নম্বর এন্ট্রি' : 'Enter Marks'}</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => props.onSelectClassForStudents(scopedClasses[0]?.id || 'all', false)}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-[#092C44]/40 cursor-pointer"
        >
          <p className="text-xs font-semibold text-slate-600">
            {bn ? 'নির্ধারিত শিক্ষার্থী' : 'Assigned Students'}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(scopedStudents.length, props.lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenRoutineTab()}
          className="rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-[#136F46]/40 cursor-pointer"
        >
          <p className="text-xs font-semibold text-slate-600">
            {bn ? 'আজকের পিরিয়ড' : "Today's Periods"}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[#136F46] tabular-nums">
            {formatNumber(teacherLiveRadar.todaySlots.length, props.lang)}
          </p>
        </button>

        <button
          type="button"
          onClick={() => props.onOpenHolidaysTab()}
          className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-200 bg-white p-4 text-left hover:border-amber-300 cursor-pointer"
        >
          <p className="text-xs font-semibold text-slate-600">
            {bn ? 'সাম্প্রতিক নোটিশ' : 'Recent Notices'}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {formatNumber(roleFilteredNotices.length, props.lang)}
          </p>
        </button>
      </div>

      {renderDecemberResultCommandCard('class_teacher')}

      {/* Class cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {scopedClasses.map((cls) => {
          const count = scopedStudents.filter((s) => s.classId === cls.id).length;
          return (
            <div
              key={cls.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-base font-bold text-[#092C44] flex items-center gap-2">
                  <Users className="h-4 w-4 text-[#136F46] shrink-0" />
                  <span className="truncate">{bn ? cls.nameBn : cls.nameEn}</span>
                </h3>
                <p className="text-xs text-slate-600 mt-1 tabular-nums">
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
        className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-[#092C44] hover:bg-slate-50 cursor-pointer"
      >
        <Mail className="h-4 w-4 text-[#136F46]" />
        <span>{bn ? 'অভিভাবকদের বার্তা পাঠান' : 'Message Guardians'}</span>
      </button>
    </div>
  );
}
