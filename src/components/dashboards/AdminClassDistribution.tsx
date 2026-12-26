// এই ফাইলটি অ্যাডমিন ড্যাশবোর্ডের দৈনিক লগ/কার্যক্রম এবং বিভাগ ও শ্রেণিভিত্তিক শিক্ষার্থী বণ্টন সারসংক্ষেপ দেখায়।
import { ArrowRight, GraduationCap } from 'lucide-react';
import { formatNumber, LEVEL_LABELS } from '../../lib/i18n';
import type {
  AcademicClass,
  AccountEntry,
  ActivePortalRole,
  ActivityLog,
  ClassLevel,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  FeePayment,
  GuardianMessage,
  HolidayEntry,
  LangMode,
  NoticeEntry,
  RoutineEntry,
  StudentAdmission,
  StudentEnrollmentHistory,
  WeekdayKey,
  WorkspaceMember,
} from '../../types/madrasa';
import type { RoleDashboardCtx } from "./useRoleDashboardData";

export interface AdminClassDistributionProps {
  ctx: RoleDashboardCtx;

}

export function AdminClassDistribution({ ctx }: AdminClassDistributionProps) {
  const {
    sortedClasses, classMap, sortedDocs, todayDate, todayCal, todayKey,
    currentMonthPrefix, routineConflictCount, currentMonthNumKey, currentMonthPeriodKey,
    outstandingDues, totalRecordedDues, currentMonthLabel, todayWeekday, season, roleMeta,
    effectiveGuardianStudents, effectiveEditableClassIds,
    routineDay, setRoutineDay, teacherAllSchedule, setTeacherAllSchedule,
    selectedTeacherClassId, setSelectedTeacherClassId,
    selectedChildId, setSelectedChildId,
    showGuardianReportCard, setShowGuardianReportCard,
    activeChild, siblingPlan, scopedStudents, scopedClasses,
    activeHolidayToday, upcomingHolidays, nextHoliday, nextHolidayDays,
    roleFilteredNotices, metrics, classOrderMap, teacherMatchedRoutines,
    closedToday, closedTodayLabel, roleDayRoutines, dayTotalPeriodsCount, dayActiveTeachersCount,
    madrasaTitle, levelGroups, studentsByClass, routineConflictsMap,
    teacherLiveRadar, teacherRecentActivity, subjectsByClass, annualResultBoard,
    renderDecemberResultCommandCard, previewBanner,
    props,
  } = ctx;
  const {
    portalRole, activeMember, verifiedEmail, madrasaNameBn, madrasaNameEn,
    academicYear, classes, docTypes, students, guardianStudents,
    enrollmentHistory = [], feePayments, accountEntries = [], examSubjects = [],
    examResults, guardianMessages = [], dailyLogs, activityLogs = [],
    routines, holidays, notices, hijriOffsetDays, editableClassIds,
    isPreviewMode = false, lang,
    onSelectClassForStudents, onOpenClassesTab, onOpenDailyLog, onOpenRoutineTab,
    onOpenHolidaysTab, onOpenResultsTab, onOpenFeesTab, onOpenAccountsTab,
    onOpenReportsTab, onOpenMessagesTab, onOpenSettingsTab, onOpenApprovalsTab,
    pendingAccessCount = 0, pendingGuardianLinkCount = 0,
    onQuickAddStudent, onOpenBatchPrevModal, onOpenAndroidGuide, onOpenLoginModal,
    onSwitchRolePreview,
  } = props;
  return (
    <>
      {/* Department & Class Distribution Summary (Admin Executive View) */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#136F46]" />
              <span>
                {lang === 'bn'
                  ? 'বিভাগ ও শ্রেণিভিত্তিক শিক্ষার্থী অবস্থান'
                  : 'Department & Class Overview'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'প্লে থেকে দাখিল ১০ম শ্রেণি পর্যন্ত শ্রেণিভিত্তিক শিক্ষার্থীর সংখ্যা ও পরবর্তী রোল'
                : 'Verified class-wise student count and next roll from Play to Class 10'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenClassesTab}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{lang === 'bn' ? 'শ্রেণি ও রোল ব্যবস্থাপনা' : 'Classes & Rolls'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 border-b border-slate-100">
          {levelGroups.map((lvl) => {
            const lvlClasses = sortedClasses.filter((c) => c.level === lvl);
            if (lvlClasses.length === 0) return null;
            let lvlPrev = 0;
            let lvlNew = 0;
            for (const c of lvlClasses) {
              const list = studentsByClass.get(c.id) || [];
              lvlPrev += list.filter((s) => s.studentType === 'existing').length;
              lvlNew += list.filter((s) => s.studentType !== 'existing').length;
            }
            const lvlTotal = lvlPrev + lvlNew;

            return (
              <button
                key={lvl}
                type="button"
                onClick={onOpenClassesTab}
                className="p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#092C44]">
                    {LEVEL_LABELS[lvl][lang]}
                  </span>
                  <span className="text-xs font-mono-tabular text-slate-500">
                    {formatNumber(lvlClasses.length, lang)}{' '}
                    {lang === 'bn' ? 'শ্রেণি' : 'classes'}
                  </span>
                </div>
                <p className="font-mono-tabular text-2xl font-bold text-slate-900">
                  {formatNumber(lvlTotal, lang)}{' '}
                  <span className="text-xs font-sans font-medium text-slate-500">
                    {lang === 'bn' ? 'জন শিক্ষার্থী' : 'students'}
                  </span>
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  {lang === 'bn'
                    ? `নিয়মিত ${formatNumber(lvlPrev, 'bn')} · নতুন ${formatNumber(lvlNew, 'bn')}`
                    : `Continuing ${lvlPrev} · New ${lvlNew}`}
                </p>
              </button>
            );
          })}
        </div>

        <div className="px-5 sm:px-6 py-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5">
            {sortedClasses.map((cls) => {
              const list = studentsByClass.get(cls.id) || [];
              const prevCount = list.filter((s) => s.studentType === 'existing').length;
              const newCount = list.filter((s) => s.studentType !== 'existing').length;
              const total = prevCount + newCount;
              const scaleMax = Math.max(cls.targetSeats || 40, total, 1);
              const prevPct = Math.round((prevCount / scaleMax) * 100);
              const newPct = Math.round((newCount / scaleMax) * 100);

              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => onSelectClassForStudents(cls.id, false)}
                  className="text-left py-1.5 group cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-semibold text-slate-800 group-hover:text-[#092C44] truncate">
                      {lang === 'bn' ? cls.nameBn : cls.nameEn}
                    </span>
                    <span className="font-mono-tabular text-xs font-bold text-slate-700 shrink-0">
                      {formatNumber(total, lang)} {lang === 'bn' ? 'জন' : ''}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
                    {prevPct > 0 && (
                      <div
                        className="h-full bg-[#092C44]"
                        style={{ width: `${Math.min(100, prevPct)}%` }}
                      />
                    )}
                    {newPct > 0 && (
                      <div
                        className="h-full bg-[#136F46]"
                        style={{ width: `${Math.min(100 - prevPct, newPct)}%` }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}


