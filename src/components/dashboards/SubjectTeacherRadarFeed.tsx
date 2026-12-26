// এই ফাইলটি বিষয় শিক্ষকের করণীয় রাডার, লাইভ অ্যাক্টিভিটি ফিড ও নোটিশ তালিকা দেখায়।
import {
  Activity,
  CheckCircle2,
  ListChecks,
  Pin,
} from 'lucide-react';
import { ACTIVITY_ACTION_LABELS, ACTIVITY_ROLE_LABELS } from '../../lib/activityLog';
import { formatNumber, NOTICE_AUDIENCE_LABELS } from '../../lib/i18n';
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

export interface SubjectTeacherRadarFeedProps {
  ctx: RoleDashboardCtx;
  teacherPriorities: any[];
}

export function SubjectTeacherRadarFeed({ ctx, teacherPriorities }: SubjectTeacherRadarFeedProps) {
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
          {/* Right Column: Action Priorities + Live Activity Feed + Notices */}
          <div className="lg:col-span-5 space-y-5">
            {/* Teacher Action Priorities Radar */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#15205C] flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-[#B45309]" />
                  <span>
                    {lang === 'bn' ? 'আজকের করণীয় ও অগ্রাধিকার' : "Today's Action Radar"}
                  </span>
                </h2>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {formatNumber(teacherPriorities.length, lang)}
                </span>
              </div>
              {teacherPriorities.length === 0 ? (
                <div className="p-5 flex items-center gap-2.5 text-xs text-[#136F46] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'সব শ্রেণির বিষয় ও মূল্যায়ন হালনাগাদ আছে।'
                      : 'All assigned subjects and assessments are up to date.'}
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {teacherPriorities.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{item.title}</p>
                        <p className="text-slate-500 mt-0.5 truncate">{item.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={item.onAction}
                        className="shrink-0 px-2.5 py-1.5 font-bold rounded-lg bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
                      >
                        {item.actionLabel}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Real-Time Multi-User Activity Feed */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#15205C] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#136F46]" />
                  <span>
                    {lang === 'bn'
                      ? 'স্থায়ী অ্যাক্টিভিটি লগ (কে, কখন, কোথায়, কি)'
                      : 'Permanent Activity Log (Who, When, Where, What)'}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={onOpenDailyLog}
                  className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer shrink-0"
                >
                  {lang === 'bn' ? 'সব অ্যাক্টিভিটি ও CSV →' : 'Full Log & CSV →'}
                </button>
              </div>
              {teacherRecentActivity.length === 0 ? (
                <p className="p-5 text-xs text-slate-500 text-center">
                  {lang === 'bn'
                    ? 'সিস্টেম অ্যাক্টিভিটি রেকর্ড শুরু হলে এখানে সরাসরি দেখাবে।'
                    : 'Live workspace activity will appear here automatically.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {teacherRecentActivity.slice(0, 5).map((log) => (
                    <div key={log.id} className="px-5 py-2.5 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-bold text-slate-800 truncate">
                          {log.actorName} · {ACTIVITY_ROLE_LABELS[log.actorRole]?.[lang] || log.actorRole}
                        </span>
                        <span className="font-mono-tabular shrink-0">
                          {log.dateKey.slice(5)} · {log.time24.slice(0, 5)}
                        </span>
                      </div>
                      <p className="font-semibold text-[#136F46] truncate">
                        {lang === 'bn' ? log.locationBn : log.locationEn || log.locationBn} —{' '}
                        {ACTIVITY_ACTION_LABELS[log.actionType]?.[lang] || log.actionType}
                      </p>
                      <p className="text-slate-600 line-clamp-1">
                        {lang === 'bn' ? log.summaryBn : log.summaryEn || log.summaryBn}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Academic Notices & Holidays */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#15205C]">
                  {lang === 'bn' ? 'একাডেমিক নোটিশ ও ছুটি' : 'Notices & Holidays'}
                </h2>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {roleFilteredNotices.slice(0, 3).map((n) => (
                  <div key={n.id} className="px-5 py-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      {n.isPinned && <Pin className="w-3 h-3 text-[#B45309]" />}
                      <span className="font-mono-tabular">{n.dateKey}</span>
                      <span>·</span>
                      <span className="text-indigo-700 font-medium">
                        {NOTICE_AUDIENCE_LABELS[n.audience][lang]}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900">
                      {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                  </div>
                ))}
                {roleFilteredNotices.length === 0 && (
                  <p className="p-5 text-xs text-slate-500 text-center">
                    {lang === 'bn' ? 'কোনো একাডেমিক নোটিশ নেই।' : 'No notices posted.'}
                  </p>
                )}
              </div>
            </section>
          </div>
    </>
  );
}

