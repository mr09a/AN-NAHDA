// এই ফাইলটি বিষয় শিক্ষকের শ্রেণিভিত্তিক প্রস্তুতি ম্যাট্রিক্স, সাপ্তাহিক রুটিন গ্রিড ও নোটিশ অংশ দেখায়।
import { SubjectTeacherRadarFeed } from './SubjectTeacherRadarFeed';
import { formatNumber } from '../../lib/i18n';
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

export interface SubjectTeacherScheduleGridProps {
  ctx: RoleDashboardCtx;
  classAnalytics: any[];
  activeClassRow: any;
  teacherNameDisplay: string;
  weekdayTabs: any[];
  teacherPriorities: any[];
}

export function SubjectTeacherScheduleGrid({ ctx, classAnalytics, activeClassRow, teacherNameDisplay, weekdayTabs, teacherPriorities }: SubjectTeacherScheduleGridProps) {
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
        {/* Interactive Class Academic Readiness & Assessment Matrix */}
        {classAnalytics.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#15205C]">
                  {lang === 'bn'
                    ? 'শ্রেণিভিত্তিক মূল্যায়ন ও একাডেমিক প্রস্তুতি ম্যাট্রিক্স'
                    : 'Class Assessment Readiness Matrix'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'যেকোনো শ্রেণি নির্বাচন করে বিষয় সংখ্যা, নম্বর অগ্রগতি ও পাসের হার যাচাই করুন।'
                    : 'Select a class tab to inspect subject setup, marks progress, and pass rate.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenClassesTab}
                className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব শ্রেণি ও রোল দেখুন →' : 'All classes →'}
              </button>
            </div>

            {/* Interactive Class Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {classAnalytics.map((row) => {
                const isSelected = activeClassRow?.cls.id === row.cls.id;
                return (
                  <button
                    key={row.cls.id}
                    type="button"
                    onClick={() => setSelectedTeacherClassId(row.cls.id)}
                    className={`min-h-[34px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#15205C] text-white border-[#15205C]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300'
                    }`}
                  >
                    <span>{lang === 'bn' ? row.cls.nameBn : row.cls.nameEn}</span>
                    <span className="ml-1.5 font-mono-tabular opacity-80">
                      ({formatNumber(row.studentCount, lang)})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Class Detailed Spotlight */}
            {activeClassRow && (
              <div className="rounded-xl border border-indigo-200 bg-gradient-to-br from-[#F7F8FF] to-white p-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#15205C]">
                      {lang === 'bn' ? activeClassRow.cls.nameBn : activeClassRow.cls.nameEn}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                      {lang === 'bn'
                        ? `শিক্ষার্থী: ${formatNumber(activeClassRow.studentCount, 'bn')} জন · পরীক্ষার বিষয়: ${formatNumber(activeClassRow.subjectCount, 'bn')}টি · সাপ্তাহিক পিরিয়ড: ${formatNumber(activeClassRow.weeklyPeriods, 'bn')}টি`
                        : `${activeClassRow.studentCount} students · ${activeClassRow.subjectCount} exam subjects · ${activeClassRow.weeklyPeriods} weekly periods`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenResultsTab(activeClassRow.cls.id)}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold text-white bg-[#15205C] rounded-xl hover:bg-[#232D7D] cursor-pointer"
                    >
                      {activeClassRow.subjectCount === 0
                        ? lang === 'bn'
                          ? 'বিষয় যুক্ত করুন'
                          : 'Setup Subjects'
                        : lang === 'bn'
                          ? 'নম্বর এন্ট্রি ও মার্কশিট'
                          : 'Marks & Marksheet'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectClassForStudents(activeClassRow.cls.id, false)}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'শিক্ষার্থী তালিকা' : 'Roster'}
                    </button>
                    {onOpenMessagesTab && (
                      <button
                        type="button"
                        onClick={onOpenMessagesTab}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 cursor-pointer"
                      >
                        {lang === 'bn' ? 'অভিভাবক বার্তা' : 'Message'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-indigo-100 text-xs">
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'সম্পূর্ণ শিক্ষার্থী' : 'Complete'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-[#15205C]">
                      {formatNumber(activeClassRow.evaluatedCount, lang)}/{formatNumber(activeClassRow.studentCount, lang)}
                    </p>
                    {activeClassRow.partialCount > 0 && (
                      <p className="text-[10.5px] font-mono-tabular text-[#B45309] mt-0.5">
                        {lang === 'bn'
                          ? `আংশিক: ${formatNumber(activeClassRow.partialCount, 'bn')} জন`
                          : `Partial: ${activeClassRow.partialCount}`}
                      </p>
                    )}
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'বিষয় সম্পন্ন / বাকি' : 'Subjects Done / Left'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-[#092C44]">
                      {formatNumber(activeClassRow.completedSubjectsCount, lang)}/{formatNumber(activeClassRow.subjectCount, lang)}
                    </p>
                    <p className="text-[10.5px] font-mono-tabular text-slate-600 mt-0.5">
                      {lang === 'bn'
                        ? `বাকি: ${formatNumber(activeClassRow.remainingSubjectsCount, 'bn')}টি`
                        : `${activeClassRow.remainingSubjectsCount} left`}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'প্রকাশিত / ড্রাফট' : 'Published / Draft'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-[#136F46]">
                      {formatNumber(activeClassRow.publishedCount, lang)} / {formatNumber(activeClassRow.draftCount, lang)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'পাসের হার' : 'Pass Rate'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-slate-900">
                      {formatNumber(activeClassRow.passRatePct, lang)}%
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Main Split Command Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Smart Teaching Routine */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#15205C]">
                  {teacherMatchedRoutines.length > 0 && !teacherAllSchedule
                    ? lang === 'bn'
                      ? 'আমার পাঠদান রুটিন'
                      : 'My Teaching Schedule'
                    : lang === 'bn'
                      ? 'মাদ্রাসার দৈনিক ক্লাস রুটিন'
                      : 'Daily Class Schedule'}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTeacherAllSchedule((v) => !v)}
                    className="px-2.5 py-1 text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 cursor-pointer"
                  >
                    {teacherAllSchedule
                      ? lang === 'bn'
                        ? 'শুধু আমার ক্লাস'
                        : 'My Classes Only'
                      : lang === 'bn'
                        ? 'সব ক্লাস / সব শিক্ষক'
                        : 'Show All'}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRoutineTab}
                    className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'পূর্ণ রুটিন →' : 'Full →'}
                  </button>
                </div>
              </div>

              {/* Quick Weekday Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {weekdayTabs.map((w: any) => (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setRoutineDay(w.key)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      routineDay === w.key
                        ? 'bg-[#15205C] text-white border-[#15205C]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? w.bn : w.en}
                    {w.key === todayWeekday ? (lang === 'bn' ? ' (আজ)' : ' (Today)') : ''}
                  </button>
                ))}
              </div>
            </div>

            {teacherMatchedRoutines.length === 0 && routines.length > 0 && (
              <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
                {lang === 'bn'
                  ? 'রুটিনে আপনার নাম বা ইমেইল যুক্ত না থাকায় আপাতত সব ক্লাস দেখানো হচ্ছে। অফিস রুটিনে আপনার ইমেইল যোগ করলে শুধু আপনার পিরিয়ড আলাদা হয়ে দেখাবে।'
                  : 'Your name or email is not linked in routine slots yet, so all classes are shown.'}
              </div>
            )}

            {roleDayRoutines.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {closedToday && routineDay === todayWeekday
                  ? closedTodayLabel
                  : lang === 'bn'
                    ? 'নির্বাচিত দিনে কোনো পিরিয়ড নির্ধারিত নেই।'
                    : 'No periods scheduled on this day.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {roleDayRoutines.map((r) => {
                  const cls = classMap.get(r.classId);
                  const isLiveNow = teacherLiveRadar.currentSlot?.id === r.id;
                  const isNextUp = !isLiveNow && teacherLiveRadar.nextSlot?.id === r.id;
                  const conflictInfo = routineConflictsMap.get(r.id);
                  return (
                    <div
                      key={r.id}
                      className={`px-5 py-3 flex items-center justify-between gap-3 text-xs transition-colors ${
                        isLiveNow
                          ? 'bg-emerald-50/80'
                          : isNextUp
                            ? 'bg-indigo-50/75'
                            : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg border font-mono-tabular font-bold flex items-center justify-center shrink-0 ${
                            isLiveNow
                              ? 'bg-[#136F46] border-[#136F46] text-white'
                              : isNextUp
                                ? 'bg-[#15205C] border-[#15205C] text-white'
                                : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                          }`}
                        >
                          {formatNumber(r.periodOrder, lang)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId} ·{' '}
                            <span className="text-indigo-800 font-bold">
                              {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                            </span>
                            {isLiveNow && (
                              <span className="ml-2 font-bold text-[#136F46]">
                                · {lang === 'bn' ? 'এখন চলছে' : 'Live'}
                              </span>
                            )}
                            {isNextUp && (
                              <span className="ml-2 font-bold text-indigo-800">
                                · {lang === 'bn' ? 'পরবর্তী ক্লাস' : 'Next'}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {r.teacherName}
                            {r.room ? ` · ${r.room}` : ''}
                            {conflictInfo ? (
                              <span className="ml-1.5 font-semibold text-amber-700">
                                · {lang === 'bn' ? 'সময় সংঘাত' : 'Time conflict'}
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-[#15205C] shrink-0">
                        {r.startTime} – {r.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

      <SubjectTeacherRadarFeed ctx={ctx} teacherPriorities={teacherPriorities} />
        </div>
    </>
  );
}


