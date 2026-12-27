// এই ফাইলটি শ্রেণি শিক্ষকের ড্যাশবোর্ড (নির্ধারিত শ্রেণির শিক্ষার্থী, নম্বর এন্ট্রি, রুটিন ও নোটিশ) দেখায়।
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
    teacherLiveRadar,
    todayCal,
  } = ctx;
  const bn = props.lang === 'bn';

  return (
    <div className="space-y-6">
      {previewBanner}

      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0D553C]">
              <Users className="h-4 w-4" />
              <span>{bn ? 'শ্রেণি শিক্ষক ড্যাশবোর্ড' : 'Class Teacher Dashboard'}</span>
            </p>
            <h2 className="text-xl sm:text-2xl font-bold text-[#092C44]">
              {madrasaTitle}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              {bn
                ? `${todayCal.gregorian.weekdayBn} • ${todayCal.hijri.fullBn} • ${formatNumber(scopedClasses.length, 'bn')}টি শ্রেণি`
                : `${todayCal.gregorian.weekdayEn} • ${todayCal.hijri.fullEn} • ${scopedClasses.length} classes`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => props.onOpenResultsTab(scopedClasses[0]?.id)}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-3.5 py-2 text-xs sm:text-sm font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
            >
              <Award className="h-4 w-4" />
              <span>{bn ? 'নম্বর এন্ট্রি' : 'Enter Marks'}</span>
            </button>
            <button
              type="button"
              onClick={() => props.onOpenRoutineTab()}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
            >
              <Calendar className="h-4 w-4" />
              <span>{bn ? 'আজকের রুটিন' : "Today's Routine"}</span>
            </button>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">
            {bn ? 'নির্ধারিত শিক্ষার্থী' : 'Assigned Students'}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-[#092C44] tabular-nums">
            {formatNumber(scopedStudents.length, props.lang)}
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">
            {bn ? 'আজকের পিরিয়ড' : "Today's Periods"}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-emerald-700 tabular-nums">
            {formatNumber(teacherLiveRadar.todaySlots.length, props.lang)}
          </p>
        </div>

        <div className="col-span-2 lg:col-span-1 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-slate-500">
            {bn ? 'সাম্প্রতিক নোটিশ' : 'Recent Notices'}
          </p>
          <p className="mt-1.5 text-2xl font-bold text-amber-700 tabular-nums">
            {formatNumber(roleFilteredNotices.length, props.lang)}
          </p>
        </div>
      </div>

      {renderDecemberResultCommandCard('class_teacher')}

      {/* Class cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
        {scopedClasses.map((cls) => {
          const count = scopedStudents.filter((s) => s.classId === cls.id).length;
          return (
            <div
              key={cls.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm flex flex-col justify-between gap-3"
            >
              <div>
                <h3 className="text-base font-bold text-[#092C44]">
                  {bn ? cls.nameBn : cls.nameEn}
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {bn
                    ? `শিক্ষার্থী: ${formatNumber(count, 'bn')} জন`
                    : `${count} students`}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => props.onSelectClassForStudents(cls.id)}
                  className="flex-1 min-h-[38px] rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 cursor-pointer"
                >
                  {bn ? 'শিক্ষার্থী তালিকা' : 'Students'}
                </button>
                <button
                  type="button"
                  onClick={() => props.onOpenResultsTab(cls.id)}
                  className="flex-1 min-h-[38px] rounded-lg bg-[#092C44] px-2.5 text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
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
        className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-[#092C44] hover:bg-slate-50 cursor-pointer"
      >
        <Mail className="h-4 w-4" />
        <span>{bn ? 'অভিভাবকদের বার্তা পাঠান' : 'Message Guardians'}</span>
      </button>
    </div>
  );
}
