// এই ফাইলটি বিষয় শিক্ষক ড্যাশবোর্ডের ৪টি প্রধান KPI কার্ড এবং দ্রুত এক-ট্যাপ একাডেমিক কাজগুলো দেখায়।
import {
  Activity,
  Award,
  CalendarDays,
  ClipboardCheck,
  Clock,
  FileWarning,
  Mail,
  Users,
} from 'lucide-react';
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

export interface SubjectTeacherKpisProps {
  ctx: RoleDashboardCtx;
  teacherSubjects: Set<string>;
  totalPublishedCount: number;
  totalPassedCount: number;
  totalEvaluatedPct: number;
  overallPassPct: number;
  activeClassRow: any;
}

export function SubjectTeacherKpis({ ctx, teacherSubjects, totalPublishedCount, totalPassedCount, totalEvaluatedPct, overallPassPct, activeClassRow }: SubjectTeacherKpisProps) {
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
        {/* 4-Card Bento KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onOpenRoutineTab}
            className="min-w-0 overflow-hidden bg-white border border-indigo-200/80 rounded-2xl p-3 sm:p-4 text-left hover:border-indigo-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'সাপ্তাহিক পাঠদান ও পিরিয়ড' : 'Weekly Teaching Load'}
              </p>
              <Clock className="w-4 h-4 text-indigo-700 shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-[#15205C] break-words">
              {formatNumber(teacherMatchedRoutines.length || roleDayRoutines.length, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 break-words">
              {teacherSubjects.size > 0
                ? lang === 'bn'
                  ? `${formatNumber(teacherSubjects.size, 'bn')}টি বিষয় · আজ ${formatNumber(roleDayRoutines.length, 'bn')}টি`
                  : `${teacherSubjects.size} subjects · ${roleDayRoutines.length} today`
                : lang === 'bn'
                  ? `নির্বাচিত দিনে ${formatNumber(roleDayRoutines.length, 'bn')}টি পিরিয়ড`
                  : `${roleDayRoutines.length} periods on selected day`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-indigo-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'নম্বর ও মূল্যায়ন অগ্রগতি' : 'Marks Evaluation'}
              </p>
              <ClipboardCheck className="w-4 h-4 text-[#136F46] shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-slate-900 break-words">
              {formatNumber(metrics.evaluatedCount, lang)}/{formatNumber(metrics.totalStudents, lang)}
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#15205C] to-[#136F46]"
                style={{ width: `${totalEvaluatedPct}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] sm:text-xs text-[#136F46] font-semibold font-mono-tabular break-words">
              {lang === 'bn'
                ? metrics.partialEvaluatedCount > 0
                  ? `${formatNumber(totalEvaluatedPct, 'bn')}% · আংশিক ${formatNumber(metrics.partialEvaluatedCount, 'bn')} জন`
                  : `${formatNumber(totalEvaluatedPct, 'bn')}% মূল্যায়ন সম্পন্ন`
                : metrics.partialEvaluatedCount > 0
                  ? `${totalEvaluatedPct}% · Partial ${metrics.partialEvaluatedCount}`
                  : `${totalEvaluatedPct}% evaluated`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-[#B45309] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'পাস হার ও প্রকাশিত ফলাফল' : 'Pass Rate & Published'}
              </p>
              <Award className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-[#136F46] break-words">
              {formatNumber(overallPassPct, lang)}%
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 font-mono-tabular break-words">
              {lang === 'bn'
                ? `প্রকাশিত: ${formatNumber(totalPublishedCount, 'bn')} · উত্তীর্ণ: ${formatNumber(totalPassedCount, 'bn')}`
                : `Published: ${totalPublishedCount} · Passed: ${totalPassedCount}`}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenDailyLog}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-indigo-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'অ্যাক্টিভিটি লগ ও বার্তা' : 'Activity & Messages'}
              </p>
              <Activity className="w-4 h-4 text-indigo-700 shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-indigo-950 break-words">
              {formatNumber(activityLogs.length, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-indigo-800 font-medium truncate">
              {lang === 'bn'
                ? `বার্তা প্রেরিত: ${formatNumber(guardianMessages.length, 'bn')} · পূর্ণ লগ →`
                : `${guardianMessages.length} msgs · Full log →`}
            </p>
          </button>
        </section>

        {renderDecemberResultCommandCard('subject_teacher')}

        {/* Quick 1-Tap Academic Workflows */}
        <section className="bg-white border border-indigo-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#15205C]">
              {lang === 'bn' ? 'শিক্ষকের দ্রুত কার্যপ্রবাহ (১-ক্লিকে প্রবেশ)' : 'Teacher Instant Workflows'}
            </h2>
            <span className="text-xs text-slate-500">
              {lang === 'bn' ? 'একাডেমিক পূর্ণ নিয়ন্ত্রণ' : 'Full academic access'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <button
              type="button"
              onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Award className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'নম্বর এন্ট্রি' : 'Marks Entry'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenRoutineTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'দৈনিক ক্লাস রুটিন' : 'Class Routine'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectClassForStudents(activeClassRow?.cls.id || scopedClasses[0]?.id || 'all', false)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'শিক্ষার্থী তালিকা' : 'Students'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectClassForStudents(activeClassRow?.cls.id || scopedClasses[0]?.id || 'all', true)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <FileWarning className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'বাকি কাগজপত্র' : 'Missing Docs'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenDailyLog}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
            </button>
            {onOpenMessagesTab ? (
              <button
                type="button"
                onClick={onOpenMessagesTab}
                className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'অভিভাবক বার্তা' : 'Messages'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenHolidaysTab}
                className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
              >
                <CalendarDays className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'ছুটি ও নোটিশ' : 'Notices'}</span>
              </button>
            )}
          </div>
        </section>
    </>
  );
}

