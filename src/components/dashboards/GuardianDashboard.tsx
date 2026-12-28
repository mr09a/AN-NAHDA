// এই ফাইলটি অভিভাবক পোর্টাল ড্যাশবোর্ডের মূল অংশ ও সন্তানদের ফলাফল প্রদর্শন করে।
import { useRef, useState } from 'react';
import { GuardianDetailsSection } from './GuardianDetailsSection';
import { Award, Receipt, Sparkles } from 'lucide-react';
import { filterPaymentsForAcademicYear } from '../../lib/feeLedger';
import { latestPublishedResult, studentMonthlyDueNet } from '../../lib/guardianMessages';
import { summarizeOutstandingDues } from '../../lib/dues';
import {
  findPriorAnnualResultForPromotedStudent,
  isPromotedStudent,
  summarizePriorYearDues,
} from '../../lib/promotionLifecycle';
import { PromotionSlipModal } from '../v2/PromotionSlipModal';
import { formatNumber, getClassFeeRates, getMissingDocs } from '../../lib/i18n';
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

export function GuardianDashboard({ ctx }: { ctx: RoleDashboardCtx }) {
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
  const [slipModalOpen, setSlipModalOpen] = useState(false);
  const [generatingSlipPdf, setGeneratingSlipPdf] = useState(false);
  const slipSheetRef = useRef<HTMLDivElement | null>(null);
    if (!activeChild) {
      return (
        <div className="space-y-4">
          {previewBanner}
          <div className="bg-white border border-emerald-200 rounded-2xl p-8 text-center space-y-4">
          <p className="text-base sm:text-lg font-bold text-[#092C44] leading-relaxed">
            {lang === 'bn'
              ? 'আপনার মোবাইল নম্বরের সঙ্গে এখনো কোনো সন্তানের তথ্য যুক্ত হয়নি'
              : 'No student is linked to your mobile number yet'}
          </p>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl mx-auto">
            {lang === 'bn'
              ? 'অভিভাবক লগইনে শুধু অফিসে দেওয়া মোবাইল নম্বর দিয়ে ঢুকুন — রোল, ইমেইল বা পাসওয়ার্ড লাগবে না। ঢুকতে না পারলে অফিসে মোবাইল নম্বরটা ঠিক আছে কিনা যাচাই করুন।'
              : 'Use guardian sign-in with only your mobile number — no roll, email or password needed. If it fails, ask the office to check the mobile number on record.'}
          </p>
          <button
            type="button"
            onClick={() => onOpenLoginModal()}
            className="min-h-[52px] px-6 py-3 text-base font-bold text-white bg-[#136F46] rounded-xl cursor-pointer"
          >
            {lang === 'bn' ? 'মোবাইল নম্বর দিয়ে লগইন' : 'Sign in with Mobile Number'}
          </button>
          </div>
        </div>
      );
    }

    const childClass = classMap.get(activeChild.classId);
    const childRates = getClassFeeRates(childClass);
    const childSibling = siblingPlan.byStudentId.get(activeChild.id);
    const childMonthlyExpected = childSibling
      ? Math.round(childRates.monthlyFee * childSibling.feeFactor)
      : childRates.monthlyFee;
    const childPayments = filterPaymentsForAcademicYear(
      feePayments.filter((p) => p.studentId === activeChild.id),
      academicYear
    );
    const childMonthDue = studentMonthlyDueNet(
      activeChild.id,
      feePayments,
      currentMonthPeriodKey,
      childMonthlyExpected,
      academicYear
    );
    const childSessionPaid = childPayments.reduce((acc, p) => acc + (p.paidAmount || 0), 0);
    const childMissing = getMissingDocs(activeChild, sortedDocs);
    // Latest published report only; unpublished marks never reach guardians.
    const childResult = latestPublishedResult(activeChild.id, examResults);
    const childIsPromoted = isPromotedStudent(activeChild);
    const childFromClass = activeChild.promotedFromClassId
      ? classMap.get(activeChild.promotedFromClassId)
      : undefined;
    const childPriorAnnualResult = childIsPromoted
      ? findPriorAnnualResultForPromotedStudent(activeChild, examResults)
      : null;
    const childPriorDues = childIsPromoted
      ? summarizePriorYearDues({
          studentId: activeChild.id,
          feePayments,
          currentAcademicYear: activeChild.promotedToYear || academicYear,
        })
      : null;
    const openGuardianReportCard = (classId?: string) => {
      if (isPreviewMode) {
        setShowGuardianReportCard((v) => !v);
      } else {
        onOpenResultsTab(classId);
      }
    };

    return (
      <div className="space-y-5 animate-crest-fade-up">
        {previewBanner}
        {/* 1. Guardian: Official Emerald-Navy Family Portal */}
        <section className="rounded-2xl bg-gradient-to-br from-[#092C44] via-[#0E3D5E] to-[#136F46] text-white px-5 py-5 sm:px-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 text-white flex items-center justify-center font-display font-bold text-xl shrink-0">
                {(activeChild.nameBn || activeChild.nameEn || 'S').trim().charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-emerald-100">
                  {roleMeta.label} · {madrasaTitle}
                </p>
                <h1 className="font-display text-lg sm:text-xl font-bold text-white leading-snug mt-0.5 truncate">
                  {activeChild.nameBn}
                </h1>
                <p className="text-xs sm:text-sm text-white/85 font-medium mt-0.5 tabular-nums">
                  {childClass ? (lang === 'bn' ? childClass.nameBn : childClass.nameEn) : activeChild.classId}{' '}
                  · {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                  {formatNumber(activeChild.classRoll ?? activeChild.admissionNo, lang)} ·{' '}
                  {lang === 'bn' ? 'ভর্তি নং' : 'Adm.'} {activeChild.admissionNo}
                </p>
                {childIsPromoted && (
                  <div className="mt-2 inline-flex flex-wrap items-center gap-x-2 gap-y-0.5 px-2.5 py-1 rounded-lg bg-[#E5A913]/20 border border-[#E5A913]/50 text-[11px] sm:text-xs font-bold text-amber-100">
                    <Sparkles className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? `উত্তীর্ণ শিক্ষার্থী (${formatNumber(activeChild.promotedToYear || academicYear, 'bn')})`
                        : `Promoted Student (${activeChild.promotedToYear || academicYear})`}
                    </span>
                    <span className="font-medium text-white/90">
                      {childFromClass
                        ? `${lang === 'bn' ? childFromClass.nameBn : childFromClass.nameEn} (${lang === 'bn' ? 'রোল' : 'Roll'} ${formatNumber(activeChild.promotedFromRoll ?? '-', lang)}) → `
                        : ''}
                      {childClass ? (lang === 'bn' ? childClass.nameBn : childClass.nameEn) : activeChild.classId} ({lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(activeChild.classRoll ?? '-', lang)})
                    </span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {childIsPromoted && (
                <button
                  type="button"
                  onClick={() => setSlipModalOpen(true)}
                  className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] bg-[#E8C97A] rounded-xl hover:bg-[#E5A913] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-[#092C44]" />
                  <span>{lang === 'bn' ? 'উত্তীর্ণ স্লিপ দেখুন / ডাউনলোড' : 'Promotion Slip'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenFeesTab}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] bg-white rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                <Receipt className="w-4 h-4 text-[#136F46]" />
                <span>{lang === 'bn' ? 'বেতন ও রসিদ' : 'Fee Receipts'}</span>
              </button>
              <button
                type="button"
                onClick={() => openGuardianReportCard()}
                className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] border border-white/25 rounded-xl hover:bg-[#0F5A38] cursor-pointer"
              >
                <Award className="w-4 h-4" />
                <span>{lang === 'bn' ? 'রিপোর্ট কার্ড' : 'Report Card'}</span>
              </button>
            </div>
          </div>

          {effectiveGuardianStudents.length > 1 && (
            <div className="mt-3.5 pt-3 border-t border-white/20 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-emerald-100 mr-1">
                {lang === 'bn' ? 'আপনার সন্তান নির্বাচন করুন:' : 'Switch Child:'}
              </span>
              {effectiveGuardianStudents.map((child) => {
                const cCls = classMap.get(child.classId);
                const cSib = siblingPlan.byStudentId.get(child.id);
                const selected = child.id === activeChild.id;
                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => setSelectedChildId(child.id)}
                    className={`min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-white text-[#092C44] border-white'
                        : 'bg-white/12 text-white border-white/25 hover:bg-white/20'
                    }`}
                  >
                    <span>{child.nameBn}</span>
                    <span className={`ml-1.5 text-xs ${selected ? 'text-[#136F46]' : 'text-emerald-100'}`}>
                      ({cCls ? (lang === 'bn' ? cCls.nameBn : cCls.nameEn) : child.classId}
                      {cSib?.isLinked
                        ? cSib.effectiveRole === 'half'
                          ? lang === 'bn'
                            ? ' · ৫০% ছাড়'
                            : ' · 50% Off'
                          : lang === 'bn'
                            ? ' · পূর্ণ ফি'
                            : ' · Full'
                        : ''}
                      )
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {isPreviewMode && showGuardianReportCard && (
          <section className="bg-white border border-[#C59B38]/60 rounded-2xl p-4 sm:p-5 space-y-2" aria-label={lang === 'bn' ? 'রিপোর্ট কার্ড' : 'Report Card'}>
            <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#B45309]" />
              <span>
                {lang === 'bn'
                  ? `${activeChild.nameBn} — রিপোর্ট কার্ড`
                  : `${activeChild.nameEn || activeChild.nameBn} — Report Card`}
              </span>
            </h2>
            {childResult ? (
              <p className="text-sm text-slate-700 tabular-nums">
                {lang === 'bn'
                  ? `গ্রেড: ${childResult.letterGrade} · GPA ${formatNumber(childResult.gpa.toFixed(2), 'bn')} · প্রাপ্ত নম্বর: ${formatNumber(childResult.totalObtained, 'bn')} / ${formatNumber(childResult.totalFullMarks, 'bn')}`
                  : `Grade: ${childResult.letterGrade} · GPA ${childResult.gpa.toFixed(2)} · Marks: ${childResult.totalObtained} / ${childResult.totalFullMarks}`}
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                {lang === 'bn'
                  ? 'ফলাফল এখনো প্রকাশ হয়নি / অসম্পূর্ণ — প্রকাশ হলে নিজের সন্তানের রিপোর্ট কার্ড এখানেই দেখা যাবে।'
                  : 'Result not published yet / incomplete — your child’s report card will appear here once published.'}
              </p>
            )}
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'প্রিভিউতে শুধু নিজের সন্তানের কার্ড দেখানো হয়; পুরো Admin রেজাল্ট পেজ খোলে না।'
                : 'Preview shows only your own child’s card; the full Admin results page does not open.'}
            </p>
          </section>
        )}

        {/* All Siblings Together Overview (for families with 2+ children) */}
        {effectiveGuardianStudents.length > 1 && (() => {
          const familyYearPayments = filterPaymentsForAcademicYear(feePayments, academicYear);
          const familyDues = summarizeOutstandingDues({
            students: effectiveGuardianStudents,
            classes: sortedClasses,
            feePayments,
            periodKey: currentMonthPeriodKey,
            academicYear,
          });
          const familyTotalDue = familyDues.totalDue;
          const familyTotalPaid = effectiveGuardianStudents.reduce(
            (sum, c) =>
              sum +
              familyYearPayments
                .filter((p) => p.studentId === c.id)
                .reduce((acc, p) => acc + (p.paidAmount || 0), 0),
            0
          );
          return (
            <section className="bg-white border border-emerald-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
                    {lang === 'bn'
                      ? `সকল সন্তান একসাথে (${formatNumber(effectiveGuardianStudents.length, 'bn')} জন)`
                      : `All Siblings Together (${effectiveGuardianStudents.length})`}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {lang === 'bn'
                      ? `পারিবারিক সর্বমোট পরিশোধ: ৳${formatNumber(familyTotalPaid, 'bn')} · সর্বমোট বকেয়া: ৳${formatNumber(familyTotalDue, 'bn')}`
                      : `Family Paid: ৳${familyTotalPaid} · Total Due: ৳${familyTotalDue}`}
                  </p>
                </div>
                {onOpenMessagesTab && (
                  <button
                    type="button"
                    onClick={onOpenMessagesTab}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-bold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                  >
                    {lang === 'bn' ? 'মাদ্রাসার বার্তা দেখুন →' : 'Messages →'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {effectiveGuardianStudents.map((child) => {
                  const cCls = classMap.get(child.classId);
                  const cDue = familyDues.byStudentId.get(child.id) || 0;
                  const cPaid = familyYearPayments
                    .filter((p) => p.studentId === child.id)
                    .reduce((acc, p) => acc + (p.paidAmount || 0), 0);
                  const cRes = latestPublishedResult(child.id, examResults);
                  const cTodayCount = routines.filter(
                    (r) => r.classId === child.classId && r.dayOfWeek === routineDay
                  ).length;
                  const selected = child.id === activeChild.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => setSelectedChildId(child.id)}
                      className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer crest-press ${
                        selected
                          ? 'bg-emerald-50/70 border-[#136F46] shadow-xs'
                          : 'bg-slate-50/70 border-slate-200 hover:border-[#092C44]/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-bold text-sm text-[#092C44] truncate">{child.nameBn}</p>
                            {isPromotedStudent(child) && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 rounded px-1.5 py-0.5 shrink-0">
                                {lang === 'bn' ? 'উত্তীর্ণ' : 'Promoted'}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                            {cCls ? (lang === 'bn' ? cCls.nameBn : cCls.nameEn) : child.classId} ·{' '}
                            {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                            {formatNumber(child.classRoll ?? child.admissionNo, lang)}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#136F46] shrink-0">
                          {selected ? (lang === 'bn' ? 'নির্বাচিত' : 'Active') : lang === 'bn' ? 'দেখুন' : 'Open'}
                        </span>
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <p className="text-slate-500">{lang === 'bn' ? 'বকেয়া' : 'Due'}</p>
                          <p className={`font-bold ${cDue > 0 ? 'text-amber-700' : 'text-[#136F46]'}`}>
                            {cDue > 0 ? `৳${formatNumber(cDue, lang)}` : lang === 'bn' ? 'নেই' : 'None'}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</p>
                          <p className="font-bold text-[#092C44]">৳{formatNumber(cPaid, lang)}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">{lang === 'bn' ? 'ফলাফল' : 'Result'}</p>
                          <p className="font-bold text-slate-900">
                            {cRes ? cRes.letterGrade : lang === 'bn' ? `${formatNumber(cTodayCount, 'bn')} ক্লাস` : `${cTodayCount} cls`}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })()}

        <GuardianDetailsSection
          ctx={ctx}
          activeChild={activeChild}
          childClass={childClass}
          childSibling={childSibling}
          childMonthlyExpected={childMonthlyExpected}
          childPayments={childPayments}
          childMonthDue={childMonthDue}
          childSessionPaid={childSessionPaid}
          childMissing={childMissing}
          childResult={childResult}
          childIsPromoted={childIsPromoted}
          childPriorAnnualResult={childPriorAnnualResult}
          childPriorDues={childPriorDues}
          onOpenPromotionSlip={() => setSlipModalOpen(true)}
          openGuardianReportCard={openGuardianReportCard}
        />

        {slipModalOpen && (
          <PromotionSlipModal
            lang={lang}
            students={[activeChild]}
            slipSheetRef={slipSheetRef}
            onClose={() => setSlipModalOpen(false)}
            madrasaNameBn={madrasaNameBn}
            madrasaNameEn={madrasaNameEn}
            academicYear={academicYear}
            classes={classes}
            examResults={examResults}
            generatingPdf={generatingSlipPdf}
            setGeneratingPdf={setGeneratingSlipPdf}
          />
        )}
      </div>
    );
}

