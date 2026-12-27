// এই ফাইলটি ড্যাশবোর্ডের মাসিক ফি, ফলাফল অগ্রগতি, উপস্থিতি ও বার্ষিক রেজাল্ট বোর্ডের বিশুদ্ধ গণনা করে।
import { summarizeCurrentMonthDues } from '../../lib/dues';
import { resolveCohortForClassYear } from '../../lib/promotionLifecycle';
import { aggregateClassResultProgress, computeClassResultProgress } from '../../lib/resultProgress';
import { getMissingDocs } from '../../lib/i18n';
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

export function computeDashboardCoreMetrics(input: {
  scopedStudents: StudentAdmission[];
  sortedDocs: DocumentType[];
  feePayments: FeePayment[];
  currentMonthPeriodKey: string;
  sortedClasses: AcademicClass[];
  scopedClasses: AcademicClass[];
  examSubjects: ExamSubject[];
  todayKey: string;
  currentMonthPrefix: string;
  academicYear: string;
  todayDate: Date;
  examResults: ExamResult[];
  dailyLogs: DailyLog[];
  todayCalDateKey: string;
  enrollmentHistory?: StudentEnrollmentHistory[];
}) {
  const {
    scopedStudents, sortedDocs, feePayments, currentMonthPeriodKey,
    sortedClasses, scopedClasses, examSubjects, todayKey, currentMonthPrefix,
    academicYear, todayDate, examResults, dailyLogs, todayCalDateKey: _todayCalDateKey,
    enrollmentHistory = [],
  } = input;
  const todayCal = { dateKey: _todayCalDateKey };
    let docsMissingCount = 0;
    const missingList: Array<{ student: StudentAdmission; missingCount: number }> = [];

    for (const s of scopedStudents) {
      if (s.studentType === 'existing') continue;
      const { missingRequired } = getMissingDocs(s, sortedDocs);
      if (missingRequired.length > 0) {
        docsMissingCount += 1;
        missingList.push({ student: s, missingCount: missingRequired.length });
      }
    }

    // Current-month dues netted per student (fee - waiver - cash -
    // earlier advance); one student's advance never hides another's due.
    const currentMonthDues = summarizeCurrentMonthDues({
      students: scopedStudents,
      classes: sortedClasses,
      feePayments,
      periodKey: currentMonthPeriodKey,
      academicYear,
    });
    const monthlyExpected = currentMonthDues.expectedTotal;
    const monthlyCollected = currentMonthDues.collectedTotal;
    const monthlyPaidStudents = currentMonthDues.paidCount;

    const todayReceipts = feePayments.filter((p) => p.dateKey === todayKey);
    const todayCollectedTotal = todayReceipts.reduce((acc, p) => acc + (p.paidAmount || 0), 0);

    const monthReceipts = feePayments.filter((p) => p.dateKey.startsWith(currentMonthPrefix));
    const monthTotalAllFees = monthReceipts.reduce((acc, p) => acc + (p.paidAmount || 0), 0);

    const currentYearStr = academicYear || String(todayDate.getFullYear());
    const classProgressRows = scopedClasses.map((cls) =>
      computeClassResultProgress({
        classId: cls.id,
        students: resolveCohortForClassYear({
          classId: cls.id,
          academicYear: currentYearStr,
          students: scopedStudents,
          enrollmentHistory,
        }),
        configuredSubjects: examSubjects.filter((sub) => sub.classId === cls.id),
        examResults,
        examYear: currentYearStr,
        term: 'annual',
      })
    );
    const resultAgg = aggregateClassResultProgress(classProgressRows);
    const evaluatedCount = resultAgg.totalComplete;
    const partialEvaluatedCount = resultAgg.totalPartial;
    const passedCount = resultAgg.totalPassed;
    const overallResultPct = resultAgg.overallCompletionPct;
    const todayLogs = dailyLogs.filter((l) => l.dateKey === todayCal.dateKey);

    return {
      totalStudents: scopedStudents.length,
      docsMissingCount,
      missingList: missingList.slice(0, 5),
      monthlyExpected,
      monthlyCollected,
      currentMonthExpected: monthlyExpected,
      currentMonthPaid: monthlyCollected,
      monthlyDue: currentMonthDues.totalDue,
      monthlyPaidStudents,
      monthlyDueStudents: currentMonthDues.dueCount,
      todayReceiptsCount: todayReceipts.length,
      todayCollectedTotal,
      monthReceiptsCount: monthReceipts.length,
      monthTotalAllFees,
      evaluatedCount,
      partialEvaluatedCount,
      passedCount,
      overallResultPct,
      todayLogs,
    };
}

export function computeAnnualResultBoard(input: {
  academicYear: string;
  todayDate: Date;
  scopedClasses: AcademicClass[];
  studentsByClass: Map<string, StudentAdmission[]>;
  subjectsByClass: Map<string, ExamSubject[]>;
  examResults: ExamResult[];
}) {
  const { academicYear, todayDate, scopedClasses, studentsByClass, subjectsByClass, examResults } = input;
    const yearKey = academicYear || String(todayDate.getFullYear());
    const rows = scopedClasses
      .map((cls) => {
        const clsStudents = studentsByClass.get(cls.id) || [];
        const clsSubjects = subjectsByClass.get(cls.id) || [];
        const progress = computeClassResultProgress({
          classId: cls.id,
          students: clsStudents,
          configuredSubjects: clsSubjects,
          examResults,
          examYear: yearKey,
          term: 'annual',
        });
        return {
          classObj: cls,
          classId: cls.id,
          classNameBn: cls.nameBn,
          classNameEn: cls.nameEn,
          progress,
          studentCount: progress.studentCount,
          totalStudents: progress.studentCount,
          subjectCount: progress.totalSubjects,
          completedSubjectsCount: progress.completedSubjectsCount,
          partialSubjectsCount: progress.partialSubjectsCount,
          remainingSubjectsCount: progress.remainingSubjectsCount,
          evaluatedCount: progress.completeCount,
          completeCount: progress.completeCount,
          partialCount: progress.partialCount,
          passedCount: progress.passedCount,
          publishedCount: progress.publishedCount,
          draftCount: progress.draftCompleteCount,
          remainingCount: progress.remainingCount,
          completionPct: progress.completionPct,
          publishPct:
            progress.studentCount > 0
              ? Math.min(100, Math.round((progress.publishedCount / progress.studentCount) * 100))
              : 0,
        };
      })
      .filter((r) => r.studentCount > 0 || r.evaluatedCount > 0 || r.partialCount > 0);

    const agg = aggregateClassResultProgress(rows.map((r) => r.progress));
    const firstIncompleteClassId =
      rows.find((r) => r.remainingCount > 0 || r.draftCount > 0)?.classObj.id ||
      rows[0]?.classObj.id ||
      scopedClasses[0]?.id;

    return {
      rows,
      totalStudents: agg.totalStudents,
      totalEvaluated: agg.totalComplete,
      totalComplete: agg.totalComplete,
      totalPartial: agg.totalPartial,
      totalPublished: agg.totalPublished,
      totalDraft: agg.totalDraftComplete,
      totalRemaining: agg.totalRemaining,
      overallEvalPct: agg.overallCompletionPct,
      overallPct: agg.overallCompletionPct,
      totalCompletedSubjects: agg.totalCompletedSubjects,
      totalSubjects: agg.totalSubjects,
      totalRemainingSubjects: agg.totalRemainingSubjects,
      firstIncompleteClassId,
    };
}

