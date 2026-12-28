// এই ফাইলটি অভিভাবক ড্যাশবোর্ডের বার্ষিক পরীক্ষার হাইলাইট, ৪টি KPI কার্ড, রসিদ, রুটিন ও নোটিশ অংশ দেখায়।
import {
  ArrowRight,
  Award,
  Banknote,
  Bell,
  CheckCircle2,
  Clock,
  FileSpreadsheet,
  FileWarning,
  Receipt,
  Sparkles,
} from 'lucide-react';
import { getFeeHeadLabel } from '../../lib/feeLedger';
import { formatReceiptNo } from '../../lib/accounts';
import { EnrollmentTimeline } from '../EnrollmentTimeline';
import { formatNumber, WEEKDAY_OPTIONS } from '../../lib/i18n';
import type { StudentPriorDuesSummary } from '../../lib/promotionLifecycle';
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
import type { RoleDashboardCtx } from './useRoleDashboardData';

export interface GuardianDetailsSectionProps {
  ctx: RoleDashboardCtx;
  activeChild: StudentAdmission;
  childClass?: AcademicClass;
  childSibling?: { isLinked: boolean; effectiveRole: 'full' | 'half'; feeFactor: number };
  childMonthlyExpected: number;
  childPayments: FeePayment[];
  childMonthDue: number;
  childSessionPaid: number;
  childMissing: { missingRequired: DocumentType[] };
  childResult: ExamResult | null;
  childIsPromoted?: boolean;
  childPriorAnnualResult?: ExamResult | null;
  childPriorDues?: StudentPriorDuesSummary | null;
  onOpenPromotionSlip?: () => void;
  openGuardianReportCard: (classId?: string) => void;
}

export function GuardianDetailsSection({
  ctx, activeChild, childClass, childSibling, childMonthlyExpected, childPayments,
  childMonthDue, childSessionPaid, childMissing, childResult,
  childIsPromoted = false, childPriorAnnualResult = null, childPriorDues = null,
  onOpenPromotionSlip, openGuardianReportCard,
}: GuardianDetailsSectionProps) {
  const {
    sortedClasses, classMap, sortedDocs, todayDate, todayCal, todayKey,
    currentMonthPrefix, routineConflictCount, currentMonthNumKey, currentMonthPeriodKey,
    outstandingDues, totalRecordedDues, currentMonthLabel, todayWeekday, season, roleMeta,
    effectiveGuardianStudents, effectiveEditableClassIds,
    routineDay, setRoutineDay, teacherAllSchedule, setTeacherAllSchedule,
    selectedTeacherClassId, setSelectedTeacherClassId,
    selectedChildId, setSelectedChildId,
    showGuardianReportCard, setShowGuardianReportCard,
    siblingPlan, scopedStudents, scopedClasses,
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
        {/* Promoted Student Summary Card (prior annual result + isolated prior-year dues) */}
        {childIsPromoted && (
          <section className="rounded-2xl border border-emerald-300 bg-gradient-to-r from-emerald-50 via-white to-sky-50 p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-[#136F46] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? `বার্ষিক উত্তীর্ণ তথ্য · ${formatNumber(activeChild.promotedToYear || academicYear, 'bn')} শিক্ষাবর্ষ`
                      : `Promotion Summary · Session ${activeChild.promotedToYear || academicYear}`}
                  </span>
                </p>
                {childPriorAnnualResult ? (
                  <p className="text-sm font-bold text-[#092C44] tabular-nums">
                    {lang === 'bn'
                      ? `${formatNumber(childPriorAnnualResult.examYear, 'bn')} বার্ষিক ফলাফল: ${childPriorAnnualResult.letterGrade} (GPA ${formatNumber(childPriorAnnualResult.gpa.toFixed(2), 'bn')})${childPriorAnnualResult.meritPosition ? ` · মেধাক্রম #${formatNumber(childPriorAnnualResult.meritPosition, 'bn')}` : ''}`
                      : `${childPriorAnnualResult.examYear} Annual Result: ${childPriorAnnualResult.letterGrade} (GPA ${childPriorAnnualResult.gpa.toFixed(2)})${childPriorAnnualResult.meritPosition ? ` · Merit #${childPriorAnnualResult.meritPosition}` : ''}`}
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm font-medium text-slate-700">
                    {lang === 'bn'
                      ? 'পূর্ববর্তী শ্রেণি থেকে সফলভাবে নতুন শ্রেণিতে উত্তীর্ণ হয়েছে।'
                      : 'Successfully promoted to the new class.'}
                  </p>
                )}
              </div>
              {onOpenPromotionSlip && (
                <button
                  type="button"
                  onClick={onOpenPromotionSlip}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] cursor-pointer shrink-0"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'উত্তীর্ণ স্লিপ ও PDF' : 'Promotion Slip & PDF'}</span>
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs pt-2 border-t border-emerald-200/70">
              <div className="bg-white/80 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <p className="text-slate-500 font-semibold">
                  {lang === 'bn' ? 'নতুন শিক্ষাবর্ষের হিসাব' : 'New Year Accounting'}
                </p>
                <p className="font-bold text-[#136F46] mt-0.5 tabular-nums">
                  {lang === 'bn'
                    ? `${formatNumber(activeChild.promotedToYear || academicYear, 'bn')} শিক্ষাবর্ষের বেতন ও সেশন ফি ৳০ থেকে শুরু`
                    : `${activeChild.promotedToYear || academicYear} tuition & session fee starts at ৳0`}
                </p>
              </div>
              <div className="bg-white/80 border border-slate-200 rounded-xl px-3.5 py-2.5">
                <p className="text-slate-500 font-semibold">
                  {lang === 'bn' ? 'পূর্ববর্তী বছরের আলাদা বকেয়া' : 'Separate Prior-Year Dues'}
                </p>
                <p className={`font-bold mt-0.5 tabular-nums ${childPriorDues && childPriorDues.totalPriorDue > 0 ? 'text-amber-700' : 'text-[#136F46]'}`}>
                  {childPriorDues && childPriorDues.totalPriorDue > 0
                    ? lang === 'bn'
                      ? `৳${formatNumber(childPriorDues.totalPriorDue, 'bn')} (${childPriorDues.byYear.map((y) => `${formatNumber(y.year, 'bn')}: ৳${formatNumber(y.dueAmount, 'bn')}`).join(', ')})`
                      : `৳${childPriorDues.totalPriorDue} (${childPriorDues.byYear.map((y) => `${y.year}: ৳${y.dueAmount}`).join(', ')})`
                    : lang === 'bn'
                      ? 'কোনো পূর্ববর্তী বকেয়া নেই (৳০)'
                      : 'No prior-year dues (৳0)'}
                </p>
              </div>
            </div>
          </section>
        )}

        {/* December Annual Exam Guardian Highlight */}
        {season.key === 'annual_exam' && (
          <section className="rounded-2xl border border-[#D4AF37]/70 bg-gradient-to-r from-[#FFFDF5] via-white to-[#ECFDF5] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9A6B16] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#B45309] shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'ডিসেম্বর বার্ষিক পরীক্ষা ও একাডেমিক ট্রান্সক্রিপ্ট'
                    : 'December Annual Exam & Transcript'}
                </span>
              </p>
              <p className="text-sm sm:text-base font-bold text-[#092C44] mt-1">
                {childResult
                  ? lang === 'bn'
                    ? `${activeChild.nameBn}-এর ফলাফল: ${childResult.letterGrade} (GPA ${childResult.gpa.toFixed(2)}) · ${formatNumber(childResult.totalObtained, 'bn')}/${formatNumber(childResult.totalFullMarks, 'bn')}`
                    : `${activeChild.nameEn || activeChild.nameBn}: ${childResult.letterGrade} (GPA ${childResult.gpa.toFixed(2)})`
                  : lang === 'bn'
                    ? `${activeChild.nameBn}-এর বার্ষিক ফলাফল প্রকাশের অপেক্ষায় রয়েছে`
                    : `${activeChild.nameEn || activeChild.nameBn} annual exam result is being finalized`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openGuardianReportCard(activeChild.classId)}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#E8C97A]" />
              <span>
                {lang === 'bn' ? 'একক মার্কশীট ও ফলাফল দেখুন' : 'View Marksheet & Results'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>
        )}

        {/* 4 Child KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-w-0 overflow-hidden bg-white border border-emerald-200/80 rounded-2xl p-3 sm:p-4 text-left hover:border-[#136F46] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? `${currentMonthLabel} মাসের বেতন` : `${currentMonthLabel} Tuition`}
              </p>
              <Banknote className="w-4 h-4 text-[#136F46] shrink-0" />
            </div>
            <p
              className={`mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold break-words ${
                childMonthDue === 0 ? 'text-[#136F46]' : 'text-[#B45309]'
              }`}
            >
              {childMonthDue === 0
                ? lang === 'bn'
                  ? 'পরিশোধিত'
                  : 'Paid'
                : `৳${formatNumber(childMonthDue, lang)} ${lang === 'bn' ? 'বাকি' : 'Due'}`}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums break-words">
              {lang === 'bn'
                ? `মাসিক নির্ধারিত: ৳${formatNumber(childMonthlyExpected, 'bn')}`
                : `Monthly Rate: ৳${childMonthlyExpected}`}
              {childSibling?.isLinked && childSibling.effectiveRole === 'half'
                ? lang === 'bn'
                  ? ' (৫০% সহোদর ছাড়)'
                  : ' (50% Sibling Off)'
                : ''}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-[#092C44] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'শিক্ষাবর্ষে মোট পরিশোধিত' : 'Total Paid (Session)'}
              </p>
              <Receipt className="w-4 h-4 text-[#092C44] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold text-[#092C44] break-words">
              ৳{formatNumber(childSessionPaid, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums break-words">
              {lang === 'bn'
                ? `মোট ${formatNumber(childPayments.length, 'bn')}টি রসিদ সংরক্ষিত`
                : `${childPayments.length} receipts recorded`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => openGuardianReportCard()}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-[#136F46] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'পরীক্ষার ফলাফল' : 'Exam Result'}
              </p>
              <Award className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold text-slate-900 break-words">
              {childResult
                ? `${childResult.letterGrade} (${formatNumber(childResult.gpa.toFixed(2), lang)})`
                : lang === 'bn'
                  ? 'অপেক্ষমাণ'
                  : 'Pending'}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums break-words">
              {childResult
                ? lang === 'bn'
                  ? `প্রাপ্ত নম্বর: ${formatNumber(childResult.totalObtained, 'bn')} / ${formatNumber(childResult.totalFullMarks, 'bn')}`
                  : `Marks: ${childResult.totalObtained} / ${childResult.totalFullMarks}`
                : lang === 'bn'
                  ? 'ফলাফল প্রকাশ হলে এখানে দেখা যাবে'
                  : 'Will appear once published'}
            </p>
          </button>

          <div className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left">
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'অফিসে কাগজপত্র' : 'Office Documents'}
              </p>
              {childMissing.missingRequired.length === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-[#136F46] shrink-0" />
              ) : (
                <FileWarning className="w-4 h-4 text-[#B45309] shrink-0" />
              )}
            </div>
            <p
              className={`mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold break-words ${
                childMissing.missingRequired.length === 0 ? 'text-[#136F46]' : 'text-[#B45309]'
              }`}
            >
              {childMissing.missingRequired.length === 0
                ? lang === 'bn'
                  ? 'সম্পূর্ণ জমা'
                  : 'Complete'
                : lang === 'bn'
                  ? `${formatNumber(childMissing.missingRequired.length, 'bn')}টি বাকি`
                  : `${childMissing.missingRequired.length} Pending`}
            </p>
            <p className="mt-1 text-xs text-slate-500 truncate">
              {childMissing.missingRequired.length === 0
                ? lang === 'bn'
                  ? 'সব আবশ্যিক কাগজপত্র জমা হয়েছে'
                  : 'All required docs received'
                : childMissing.missingRequired.map((d) => d.nameBn).join(', ')}
            </p>
          </div>
        </section>

        {/* Child Receipts + Family Profile & Routine + Guardian Notices */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#136F46]" />
                <span>{lang === 'bn' ? 'সর্বশেষ বেতন রসিদসমূহ' : 'Recent Fee Receipts'}</span>
              </h2>
              <button
                type="button"
                onClick={onOpenFeesTab}
                className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব রসিদ ও প্রিন্ট →' : 'All & Print →'}
              </button>
            </div>
            {childPayments.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">
                {lang === 'bn'
                  ? 'এখনো কোনো বেতন বা ফি রসিদ এন্ট্রি হয়নি।'
                  : 'No fee receipts recorded yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {childPayments.slice(0, 5).map((p) => (
                  <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {getFeeHeadLabel(p, lang)} ·{' '}
                        <span className="text-[#092C44]">
                          {lang === 'bn' ? p.periodLabelBn : p.periodLabelEn}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        {p.dateKey} · {formatReceiptNo(p)}
                      </p>
                    </div>
                    <span className="font-mono-tabular font-bold text-[#136F46] shrink-0">
                      ৳{formatNumber(p.paidAmount, lang)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="px-5 py-4 border-t border-slate-100">
              <EnrollmentTimeline
                history={enrollmentHistory.filter((row) => row.studentId === activeChild.id)}
                classes={classes}
                lang={lang}
              />
            </div>
            <div className="px-5 py-4 border-t border-slate-100 bg-emerald-50/40 space-y-1.5 text-xs">
              <p className="font-bold text-[#092C44]">
                {lang === 'bn' ? 'পারিবারিক ও যোগাযোগ তথ্য' : 'Student & Family Details'}
              </p>
              <p className="text-slate-600">
                {lang === 'bn' ? 'পিতা:' : 'Father:'}{' '}
                <strong className="text-slate-800">{activeChild.fatherName || '—'}</strong> ·{' '}
                {lang === 'bn' ? 'মাতা:' : 'Mother:'}{' '}
                <strong className="text-slate-800">{activeChild.motherName || '—'}</strong>
              </p>
              <p className="text-slate-600">
                {lang === 'bn' ? 'মোবাইল:' : 'Phone:'}{' '}
                <strong className="font-mono-tabular text-slate-800">{activeChild.guardianPhone}</strong> ·{' '}
                {activeChild.address || '—'}
              </p>
            </div>
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#136F46]" />
                  <span>
                    {lang === 'bn'
                      ? `${childClass?.nameBn || ''} — দৈনিক রুটিন`
                      : `${childClass?.nameEn || ''} — Class Routine`}
                  </span>
                </h2>
                <select
                  value={routineDay}
                  onChange={(e) => setRoutineDay(e.target.value as WeekdayKey)}
                  className="min-h-[32px] px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => (
                    <option key={w.key} value={w.key}>
                      {lang === 'bn' ? w.bn : w.en}
                    </option>
                  ))}
                </select>
              </div>
              {roleDayRoutines.length === 0 ? (
                <p className="p-5 text-xs text-slate-500 text-center">
                  {lang === 'bn' ? 'নির্বাচিত দিনে কোনো ক্লাস নির্ধারিত নেই।' : 'No classes scheduled on this day.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {roleDayRoutines.map((r) => (
                    <div key={r.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {r.teacherName} {r.room ? `(${r.room})` : ''}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-[#092C44] shrink-0">
                        {r.startTime} – {r.endTime}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#136F46]" />
                  <span>{lang === 'bn' ? 'অভিভাবক নোটিশ ও ছুটি' : 'Guardian Notices & Holidays'}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
                </button>
              </div>
              {roleFilteredNotices.slice(0, 2).map((n) => (
                <div key={n.id} className="py-1.5 border-t border-slate-100 first:border-t-0">
                  <p className="text-xs font-semibold text-slate-900">
                    {n.isPinned ? '📌 ' : ''}
                    {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                </div>
              ))}
              {nextHoliday && (
                <p className="text-xs font-medium text-[#136F46] pt-1">
                  {lang === 'bn'
                    ? `আসন্ন ছুটি: ${nextHoliday.titleBn} (${nextHoliday.startDate})`
                    : `Next Holiday: ${nextHoliday.titleEn || nextHoliday.titleBn} (${nextHoliday.startDate})`}
                </p>
              )}
            </div>
          </section>
        </div>
    </>
  );
}

