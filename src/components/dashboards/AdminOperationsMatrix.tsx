// এই ফাইলটি অ্যাডমিন ড্যাশবোর্ডের মাসিক লক্ষ্য, দ্রুত কার্যক্রম, অপারেশনাল ম্যাট্রিক্স ও বিভাগভিত্তিক সারসংক্ষেপ দেখায়।
import {
  Award,
  Banknote,
  Bell,
  Calendar,
  CalendarDays,
  Clock,
  Plus,
  FileText,
  GraduationCap,
  Layers,
  Scale,
  Smartphone,
} from 'lucide-react';
import { WEEKDAY_OPTIONS, formatNumber, HOLIDAY_CATEGORY_LABELS } from '../../lib/i18n';
import { formatMonthHeading, partitionHolidaysByScope } from '../../lib/holidayFilters';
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

export interface AdminOperationsMatrixProps {
  ctx: RoleDashboardCtx;
  feePct: number;
  resultPct: number;
}

export function AdminOperationsMatrix({ ctx, feePct, resultPct }: AdminOperationsMatrixProps) {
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
      {/* Executive Monthly Targets + Quick Operations */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-3 border-b border-slate-100">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#092C44]">
                {lang === 'bn' ? `${currentMonthLabel} বেতন লক্ষ্যমাত্রা ও আদায়` : `${currentMonthLabel} Tuition Progress`}
              </span>
              <span className="font-mono-tabular font-bold text-[#136F46]">
                {formatNumber(feePct, lang)}%
              </span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-[#136F46] rounded-full transition-all" style={{ width: `${feePct}%` }} />
            </div>
            <p className="text-xs text-slate-600 font-mono-tabular">
              {lang === 'bn'
                ? `আদায় ৳${formatNumber(metrics.monthlyCollected, 'bn')} / প্রত্যাশিত ৳${formatNumber(metrics.monthlyExpected, 'bn')}`
                : `Collected ৳${metrics.monthlyCollected} / Target ৳${metrics.monthlyExpected}`}
            </p>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#092C44]">
                {lang === 'bn' ? 'বার্ষিক মূল্যায়ন ও ফলাফল প্রস্তুতি' : 'Exam Result Readiness'}
              </span>
              <span className="font-mono-tabular font-bold text-[#092C44]">
                {formatNumber(resultPct, lang)}%
              </span>
            </div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
              <div className="h-full bg-[#092C44] rounded-full transition-all" style={{ width: `${resultPct}%` }} />
            </div>
            <p className="text-xs text-slate-600 font-mono-tabular break-words">
              {lang === 'bn'
                ? `সম্পূর্ণ: ${formatNumber(metrics.evaluatedCount, 'bn')} / ${formatNumber(metrics.totalStudents, 'bn')} জন · আংশিক: ${formatNumber(metrics.partialEvaluatedCount, 'bn')} জন`
                : `Complete: ${metrics.evaluatedCount} / ${metrics.totalStudents} · Partial: ${metrics.partialEvaluatedCount}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold text-[#092C44]">
            {lang === 'bn' ? 'অ্যাডমিন দ্রুত নিয়ন্ত্রণ' : 'Admin Command Actions'}
          </span>
          <button
            type="button"
            onClick={onOpenAndroidGuide}
            className="min-h-[36px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'মোবাইল অ্যাপ ও আপডেট' : 'Mobile APK & Sync'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Banknote className="w-4 h-4 text-[#136F46] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'বেতন ও রসিদ' : 'Tuition & Fees'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenRoutineTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Clock className="w-4 h-4 text-[#092C44] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'ক্লাস রুটিন' : 'Class Routine'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenResultsTab()}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Award className="w-4 h-4 text-[#B45309] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'পরীক্ষা ও রেজাল্ট' : 'Exam Results'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHolidaysTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <CalendarDays className="w-4 h-4 text-[#B45309] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'ছুটি ও নোটিশ' : 'Holidays & Notices'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenClassesTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <GraduationCap className="w-4 h-4 text-[#092C44] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'শ্রেণি ও রোল' : 'Classes & Rolls'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenBatchPrevModal}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 text-[#136F46] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'একসাথে রোল এন্ট্রি' : 'Batch Roster'}</span>
          </button>

          {onOpenAccountsTab && (
            <button
              type="button"
              onClick={onOpenAccountsTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <Scale className="w-4 h-4 text-[#136F46] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'আয়-ব্যয় হিসাব' : 'Income & Expense'}</span>
            </button>
          )}

          {onOpenReportsTab && (
            <button
              type="button"
              onClick={onOpenReportsTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#092C44] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'রিপোর্ট ও বকেয়া' : 'Reports & Dues'}</span>
            </button>
          )}
        </div>
      </section>

      {/* 2-Column Operational Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-[#136F46] shrink-0" />
                  <span>{lang === 'bn' ? 'আর্থিক, ছুটি ও নোটিশ সারসংক্ষেপ' : 'Tuition, Holidays & Notices'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {todayWeekday === 'fri'
                    ? lang === 'bn'
                      ? 'আজ শুক্রবার — সাপ্তাহিক ছুটি'
                      : 'Friday — Weekly Off'
                    : activeHolidayToday
                      ? lang === 'bn'
                        ? `আজ ছুটি: ${activeHolidayToday.titleBn}`
                        : `Holiday Today: ${activeHolidayToday.titleEn}`
                      : lang === 'bn'
                        ? 'আজ মাদ্রাসা খোলা · সাপ্তাহিক ছুটি শুক্রবার'
                        : 'Madrasa Open Today · Friday Off'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenHolidaysTab}
                className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer shrink-0"
              >
                {lang === 'bn' ? 'ক্যালেন্ডার →' : 'Calendar →'}
              </button>
            </div>

            <div className="px-5 py-3.5 border-b border-slate-100 grid grid-cols-2 gap-3 text-xs bg-slate-50/50">
              <div>
                <p className="text-xs text-slate-500">
                  {lang === 'bn' ? `${currentMonthLabel} বেতন অগ্রগতি` : `${currentMonthLabel} Tuition`}
                </p>
                <p className="font-mono-tabular font-bold text-[#092C44] mt-0.5">
                  ৳{formatNumber(metrics.monthlyCollected, lang)}{' '}
                  <span className="font-normal text-slate-500">
                    / ৳{formatNumber(metrics.monthlyExpected, lang)}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  {lang === 'bn' ? 'আজকের নগদ আদায়' : "Today's Cash"}
                </p>
                <p className="font-mono-tabular font-bold text-[#136F46] mt-0.5">
                  ৳{formatNumber(metrics.todayCollectedTotal, lang)} (
                  {formatNumber(metrics.todayReceiptsCount, lang)}{' '}
                  {lang === 'bn' ? 'রসিদ' : 'rec'})
                </p>
              </div>
            </div>

            <div className="px-5 pt-3.5 pb-2">
              {(() => {
                const monthPart = partitionHolidaysByScope(holidays, {
                  todayKey,
                  timeScope: 'current_month',
                  categoryFilter: 'all',
                });
                const monthHeading = formatMonthHeading(todayKey, lang);
                return (
                  <>
                    <div className="flex items-center justify-between mb-1.5 gap-2">
                      <h3 className="text-xs font-bold text-slate-700">
                        {lang === 'bn'
                          ? `${monthHeading}-এর ছুটি`
                          : `${monthHeading} Holidays`}
                      </h3>
                      {monthPart.pastInCurrentMonth.length > 0 ? (
                        <span className="text-xs text-slate-500 tabular-nums">
                          {lang === 'bn'
                            ? `শেষ ${formatNumber(monthPart.pastInCurrentMonth.length, 'bn')}টি লুকানো`
                            : `${monthPart.pastInCurrentMonth.length} ended hidden`}
                        </span>
                      ) : nextHolidayDays !== null && nextHolidayDays > 0 ? (
                        <span className="text-xs font-mono-tabular font-semibold text-[#136F46]">
                          {lang === 'bn'
                            ? `${formatNumber(nextHolidayDays, 'bn')} দিন পর`
                            : `In ${nextHolidayDays}d`}
                        </span>
                      ) : null}
                    </div>
                    {monthPart.activeHolidays.length === 0 ? (
                      <p className="py-2 text-xs text-slate-500">
                        {lang === 'bn'
                          ? `${monthHeading} মাসে সামনে কোনো ছুটি নেই।`
                          : `No remaining holidays in ${monthHeading}.`}
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {monthPart.activeHolidays.slice(0, 3).map((h) => (
                          <div key={h.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium text-slate-800 truncate">
                              {lang === 'bn' ? h.titleBn : h.titleEn || h.titleBn}{' '}
                              <span className="text-xs text-slate-500">
                                · {HOLIDAY_CATEGORY_LABELS[h.category][lang]}
                              </span>
                            </span>
                            <span className="font-mono-tabular text-xs font-semibold text-[#092C44] shrink-0">
                              {h.startDate}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#092C44]" />
                  <span>{lang === 'bn' ? 'সাম্প্রতিক নোটিশ' : 'Latest Notices'}</span>
                </h3>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'নোটিশ বোর্ড →' : 'Notice Board →'}
                </button>
              </div>
              {roleFilteredNotices.slice(0, 2).map((n) => (
                <div key={n.id} className="py-2 border-t border-slate-100 first:border-t-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900">
                    {n.isPinned ? '📌 ' : ''}
                    {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                </div>
              ))}
              {roleFilteredNotices.length === 0 && (
                <p className="text-xs text-slate-500">
                  {lang === 'bn' ? 'কোনো নোটিশ প্রকাশিত হয়নি।' : 'No notices posted.'}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#136F46]" />
                  <span>{lang === 'bn' ? 'দৈনিক ক্লাস রুটিন' : 'Daily Class Schedule'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {lang === 'bn'
                    ? `${formatNumber(dayTotalPeriodsCount, 'bn')}টি পিরিয়ড · ${formatNumber(dayActiveTeachersCount, 'bn')} জন শিক্ষক`
                    : `${dayTotalPeriodsCount} periods · ${dayActiveTeachersCount} teachers`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={routineDay}
                  onChange={(e) => setRoutineDay(e.target.value as WeekdayKey)}
                  className="min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => (
                    <option key={w.key} value={w.key}>
                      {lang === 'bn' ? w.bn : w.en}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {lang === 'bn' ? 'পূর্ণ রুটিন →' : 'Full Routine →'}
                </button>
              </div>
            </div>

            {roleDayRoutines.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-slate-600">
                  {routines.length === 0
                    ? lang === 'bn'
                      ? 'ক্লাস রুটিন পাতা থেকে ১ ক্লিকেই আদর্শ আলিয়া রুটিন তৈরি করতে পারবেন।'
                      : 'Create your daily class routine in one click from Class Routine.'
                    : lang === 'bn'
                      ? 'নির্বাচিত দিনে কোনো ক্লাস নির্ধারিত নেই।'
                      : 'No classes scheduled on this day.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'রুটিন পরিচালনা করুন' : 'Manage Routine'}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {roleDayRoutines.slice(0, 6).map((r) => {
                  const cls = classMap.get(r.classId);
                  return (
                    <div
                      key={r.id}
                      className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId} ·{' '}
                          <span className="font-normal text-slate-700">
                            {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                          </span>
                        </p>
                        <p className="text-xs text-[#092C44] font-medium truncate">
                          {r.teacherName} {r.room ? `(${r.room})` : ''}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-600 shrink-0">
                        {r.startTime} – {r.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>
    </>
  );
}



