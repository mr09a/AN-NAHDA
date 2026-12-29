// এই ফাইলটি বিষয় শিক্ষকের ড্যাশবোর্ড, লাইভ পিরিয়ড রাডার ও রুটিন গ্রিড প্রদর্শন করে।
import { TeacherPanelSection } from './TeacherPanelSection';
import { SubjectTeacherKpis } from './SubjectTeacherKpis';
import { SubjectTeacherScheduleGrid } from "./SubjectTeacherScheduleGrid";
import {
  Activity,
  Award,
  Calendar,
  Mail,
  Timer,
} from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { computeClassResultProgress } from '../../lib/resultProgress';
import { formatNumber, WEEKDAY_OPTIONS } from '../../lib/i18n';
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

export function SubjectTeacherDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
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
    const teacherNameDisplay =
      activeMember?.displayName || verifiedEmail || (lang === 'bn' ? 'বিষয় শিক্ষক' : 'Subject Teacher');
    const currentYearStr = academicYear || String(todayDate.getFullYear());
    const assignedCards =
      scopedClasses.length > 0
        ? scopedClasses
        : sortedClasses.filter((c) => teacherMatchedRoutines.some((r) => r.classId === c.id));
    const teacherSubjects = new Set(teacherMatchedRoutines.map((r) => r.subjectBn));

    const classAnalytics = assignedCards.map((cls) => {
      const clsStudents = studentsByClass.get(cls.id) || [];
      const clsSubjects = subjectsByClass.get(cls.id) || [];
      const progress = computeClassResultProgress({
        classId: cls.id,
        students: clsStudents,
        configuredSubjects: clsSubjects,
        examResults,
        examYear: currentYearStr,
        term: 'annual',
      });
      const passRatePct =
        progress.completeCount > 0 ? Math.round((progress.passedCount / progress.completeCount) * 100) : 0;
      const weeklyPeriods = routines.filter((r) => r.classId === cls.id).length;
      return {
        cls,
        studentCount: progress.studentCount,
        subjectCount: progress.totalSubjects,
        completedSubjectsCount: progress.completedSubjectsCount,
        remainingSubjectsCount: progress.remainingSubjectsCount,
        evaluatedCount: progress.completeCount,
        partialCount: progress.partialCount,
        passedCount: progress.passedCount,
        publishedCount: progress.publishedCount,
        draftCount: progress.draftCompleteCount,
        completionPct: progress.completionPct,
        passRatePct,
        weeklyPeriods,
      };
    });

    const activeClassRow =
      classAnalytics.find((row) => row.cls.id === selectedTeacherClassId) ||
      classAnalytics[0] ||
      null;

    const totalPublishedCount = classAnalytics.reduce((s, r) => s + r.publishedCount, 0);
    const totalPassedCount = classAnalytics.reduce((s, r) => s + r.passedCount, 0);
    const totalEvaluatedPct = metrics.overallResultPct;
    const overallPassPct =
      metrics.evaluatedCount > 0
        ? Math.round((totalPassedCount / metrics.evaluatedCount) * 100)
        : 0;

    const teacherPriorities: Array<{
      id: string;
      title: string;
      desc: string;
      actionLabel: string;
      tone: 'amber' | 'indigo' | 'emerald';
      onAction: () => void;
    }> = [];

    for (const row of classAnalytics) {
      if (row.studentCount > 0 && row.subjectCount === 0) {
        teacherPriorities.push({
          id: `sub-${row.cls.id}`,
          title:
            lang === 'bn'
              ? `${row.cls.nameBn} — পরীক্ষার বিষয় নির্ধারণ বাকি`
              : `${row.cls.nameEn} — Exam subjects not set`,
          desc:
            lang === 'bn'
              ? 'নম্বর এন্ট্রির আগে বোর্ডের বিষয় তালিকা যুক্ত করুন।'
              : 'Configure board subjects before marks entry.',
          actionLabel: lang === 'bn' ? 'বিষয় ও নম্বর' : 'Setup',
          tone: 'amber',
          onAction: () => onOpenResultsTab(row.cls.id),
        });
      } else if (row.studentCount > 0 && row.evaluatedCount < row.studentCount) {
        const remaining = row.studentCount - row.evaluatedCount;
        teacherPriorities.push({
          id: `marks-${row.cls.id}`,
          title:
            lang === 'bn'
              ? `${row.cls.nameBn} — ${formatNumber(remaining, 'bn')} জনের সম্পূর্ণ নম্বর বাকি`
              : `${row.cls.nameEn} — ${remaining} students incomplete`,
          desc:
            lang === 'bn'
              ? `সম্পূর্ণ: ${formatNumber(row.evaluatedCount, 'bn')}/${formatNumber(row.studentCount, 'bn')} জন · আংশিক: ${formatNumber(row.partialCount, 'bn')} জন · বিষয়: ${formatNumber(row.completedSubjectsCount, 'bn')}/${formatNumber(row.subjectCount, 'bn')} (বাকি ${formatNumber(row.remainingSubjectsCount, 'bn')}টি)`
              : `Complete: ${row.evaluatedCount}/${row.studentCount} · Partial: ${row.partialCount} · Subj: ${row.completedSubjectsCount}/${row.subjectCount} (${row.remainingSubjectsCount} left)`,
          actionLabel: lang === 'bn' ? 'নম্বর দিন' : 'Enter Marks',
          tone: 'indigo',
          onAction: () => onOpenResultsTab(row.cls.id),
        });
      }
      if (row.draftCount > 0) {
        teacherPriorities.push({
          id: `draft-${row.cls.id}`,
          title:
            lang === 'bn'
              ? `${row.cls.nameBn} — ${formatNumber(row.draftCount, 'bn')}টি ড্রাফট ফলাফল অপেক্ষমাণ`
              : `${row.cls.nameEn} — ${row.draftCount} draft results ready`,
          desc:
            lang === 'bn'
              ? 'যাচাই করে ফলাফল প্রকাশের জন্য প্রস্তুত।'
              : 'Ready for review and publishing.',
          actionLabel: lang === 'bn' ? 'রেজাল্ট দেখুন' : 'Review',
          tone: 'emerald',
          onAction: () => onOpenResultsTab(row.cls.id),
        });
      }
    }

    if (routineConflictCount > 0) {
      teacherPriorities.push({
        id: 'routine-conflict',
        title:
          lang === 'bn'
            ? `ক্লাস রুটিনে ${formatNumber(routineConflictCount, 'bn')}টি সময় সংঘাত পাওয়া গেছে`
            : `${routineConflictCount} routine schedule conflict(s)`,
        desc:
          lang === 'bn'
            ? 'একই সময়ে একাধিক ক্লাসে একই শিক্ষকের পিরিয়ড আছে কি না যাচাই করুন।'
            : 'Check overlapping teacher or class time slots.',
        actionLabel: lang === 'bn' ? 'রুটিন দেখুন' : 'Inspect',
        tone: 'amber',
        onAction: onOpenRoutineTab,
      });
    }

    const weekdayTabs = WEEKDAY_OPTIONS.filter((w) => !w.isWeekend);

    return (
      <div className="space-y-5 animate-crest-fade-up">
        {previewBanner}
        <TeacherPanelSection
          lang={lang}
          workspaceId={props.workspaceId}
          portalRole={portalRole}
          currentUserUid={props.currentUserUid}
          currentUserName={props.currentUserName}
          isPreviewMode={isPreviewMode}
          onNotify={props.onNotify}
        />

        {/* Official Emerald-Navy Teacher Command Hero */}
        <section className="rounded-2xl bg-gradient-to-br from-[#092C44] via-[#0E3D5E] to-[#136F46] text-white p-5 sm:p-6">
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center">
            <div className="xl:col-span-7 flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-white p-1.5 flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-100">
                  {lang === 'bn' ? 'বিষয়ভিত্তিক পাঠদান প্যানেল' : `${roleMeta.label} · Academic Desk`} ·{' '}
                  {lang === 'bn' ? season.badgeBn : season.badgeEn}
                </p>
                <h1 className="font-display text-lg sm:text-2xl font-bold text-white leading-snug mt-1 truncate">
                  {lang === 'bn'
                    ? `আসসালামু আলাইকুম, ${teacherNameDisplay}`
                    : `Assalamu Alaikum, ${teacherNameDisplay}`}
                </h1>
                <p className="text-xs sm:text-sm text-white/85 mt-1 leading-relaxed">
                  {scopedClasses.length > 0
                    ? lang === 'bn'
                      ? `নির্ধারিত শ্রেণি (${
                          scopedClasses.length > 4
                            ? `সকল ${formatNumber(scopedClasses.length, 'bn')}টি শ্রেণি`
                            : scopedClasses.map((c) => c.nameBn).join(', ')
                        }) — রুটিন, নম্বর এন্ট্রি, মূল্যায়ন অগ্রগতি ও অ্যাক্টিভিটি লগ।`
                      : `Manage ${
                          scopedClasses.length > 4
                            ? `all ${scopedClasses.length} classes`
                            : scopedClasses.map((c) => c.nameEn).join(', ')
                        } — live schedule, marks entry, analytics & activity audit.`
                    : lang === 'bn'
                      ? 'ক্লাস রুটিন, নম্বর এন্ট্রি, শিক্ষার্থী তালিকা ও অভিভাবক যোগাযোগের সমন্বিত শিক্ষক ড্যাশবোর্ড।'
                      : roleMeta.description}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenRoutineTab()}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] bg-white rounded-xl hover:bg-slate-100 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-[#136F46]" />
                    <span>{lang === 'bn' ? 'পূর্ণ রুটিন' : 'Full Routine'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] border border-white/25 rounded-xl hover:bg-[#0F5A38] cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'নম্বর এন্ট্রি' : 'Enter Marks'}</span>
                  </button>
                  {onOpenMessagesTab && (
                    <button
                      type="button"
                      onClick={onOpenMessagesTab}
                      className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/20 cursor-pointer"
                    >
                      <Mail className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'অভিভাবক বার্তা' : 'Messages'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenDailyLog}
                    className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-semibold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/20 cursor-pointer"
                  >
                    <Activity className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Period Radar Widget inside Hero */}
            <div className="xl:col-span-5 rounded-2xl bg-black/20 border border-white/15 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-emerald-100 flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'আজকের লাইভ পিরিয়ড রাডার' : 'Live Period Radar'}
                  </span>
                </span>
                <span className="font-mono-tabular text-white/85">
                  {todayCal.gregorian.weekdayBn} · {todayCal.time24}
                </span>
              </div>

              {closedToday ? (
                <div className="py-2">
                  <p className="text-sm font-bold text-white">{closedTodayLabel}</p>
                  <p className="text-xs text-white/80 mt-1">
                    {nextHoliday
                      ? lang === 'bn'
                        ? `ছুটি: ${nextHoliday.titleBn} (${nextHoliday.startDate})`
                        : `Holiday: ${nextHoliday.titleEn} (${nextHoliday.startDate})`
                      : lang === 'bn'
                        ? 'আগামীকালের পিরিয়ড ও পরীক্ষার প্রস্তুতি দেখে নিন।'
                        : 'Review upcoming schedules and assessments.'}
                  </p>
                </div>
              ) : teacherLiveRadar.currentSlot ? (
                (() => {
                  const slot = teacherLiveRadar.currentSlot;
                  const cls = classMap.get(slot.classId);
                  return (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-emerald-200">
                        {lang === 'bn'
                          ? `এখন চলছে · বাকি ${formatNumber(teacherLiveRadar.remainingMin, 'bn')} মিনিট`
                          : `In Progress · ${teacherLiveRadar.remainingMin}m left`}
                      </p>
                      <p className="text-base font-bold text-white truncate">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : slot.classId} ·{' '}
                        {lang === 'bn' ? slot.subjectBn : slot.subjectEn || slot.subjectBn}
                      </p>
                      <p className="text-xs text-white/85 font-mono-tabular">
                        {slot.startTime} – {slot.endTime}
                        {slot.room ? ` · ${slot.room}` : ''} · {slot.teacherName}
                      </p>
                    </div>
                  );
                })()
              ) : teacherLiveRadar.nextSlot ? (
                (() => {
                  const slot = teacherLiveRadar.nextSlot;
                  const cls = classMap.get(slot.classId);
                  return (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-amber-200">
                        {lang === 'bn'
                          ? `পরবর্তী ক্লাস · ${formatNumber(teacherLiveRadar.startsInMin, 'bn')} মিনিট পর`
                          : `Next Class · in ${teacherLiveRadar.startsInMin}m`}
                      </p>
                      <p className="text-base font-bold text-white truncate">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : slot.classId} ·{' '}
                        {lang === 'bn' ? slot.subjectBn : slot.subjectEn || slot.subjectBn}
                      </p>
                      <p className="text-xs text-white/85 font-mono-tabular">
                        {slot.startTime} – {slot.endTime}
                        {slot.room ? ` · ${slot.room}` : ''} · {slot.teacherName}
                      </p>
                    </div>
                  );
                })()
              ) : (
                <div className="py-1.5">
                  <p className="text-sm font-bold text-white">
                    {teacherLiveRadar.todaySlots.length > 0
                      ? lang === 'bn'
                        ? 'আজকের নির্ধারিত সব পিরিয়ড সম্পন্ন হয়েছে'
                        : 'All scheduled periods for today completed'
                      : lang === 'bn'
                        ? 'আজ কোনো পিরিয়ড রুটিনে যুক্ত নেই'
                        : 'No periods scheduled today'}
                  </p>
                  <p className="text-xs text-white/80 mt-1">
                    {lang === 'bn'
                      ? `সাপ্তাহিক মোট ${formatNumber(teacherMatchedRoutines.length || routines.length, 'bn')}টি পিরিয়ড রয়েছে।`
                      : `${teacherMatchedRoutines.length || routines.length} weekly periods tracked.`}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-white/15 flex items-center justify-between text-xs text-white/85">
                <span className="font-mono-tabular">
                  {lang === 'bn'
                    ? `আজকের ক্লাস: ${formatNumber(teacherLiveRadar.todaySlots.length, 'bn')}টি`
                    : `Today: ${teacherLiveRadar.todaySlots.length} periods`}
                </span>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="font-bold text-emerald-100 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'রুটিন বিস্তারিত →' : 'Schedule →'}
                </button>
              </div>
            </div>
          </div>
        </section>

      <SubjectTeacherKpis ctx={ctx} teacherSubjects={teacherSubjects} totalPublishedCount={totalPublishedCount} totalPassedCount={totalPassedCount} totalEvaluatedPct={totalEvaluatedPct} overallPassPct={overallPassPct} activeClassRow={activeClassRow} />

        <SubjectTeacherScheduleGrid ctx={ctx} classAnalytics={classAnalytics} activeClassRow={activeClassRow} teacherNameDisplay={teacherNameDisplay} weekdayTabs={weekdayTabs} teacherPriorities={teacherPriorities} />
      </div>
    );

  // =========================================================================
}



