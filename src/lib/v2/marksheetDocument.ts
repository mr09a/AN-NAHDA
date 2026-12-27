import {
  buildCanonicalExamSubjectsForClass,
  getCurriculumMetaForClass,
  getGradeFromGpa,
  getGradeFromPercentage,
  type CurriculumMeta,
} from '../curriculum';
import {
  averagePercent as calcAveragePercent,
  dedupeExamResults,
  effectiveFullMarks,
  effectivePassMarks,
  normalizeExamYear,
  resultTerm,
} from '../reportCard';
import { resolveCohortForClassYear } from '../promotionLifecycle';
import { buildVerificationCode, buildVerificationPayload } from './qrVerify';
import type {
  AcademicClass,
  ExamResult,
  ExamSubject,
  ExamTerm,
  LetterGrade,
  StudentAdmission,
  StudentEnrollmentHistory,
} from '../../types/madrasa';

export type MarksheetScope = 'student' | 'class' | 'all_classes';
export type MarksheetSortMode = 'roll' | 'merit';

export interface GradingScaleRow {
  range: string;
  grade: LetterGrade;
  gpa: string;
  labelBn: string;
  labelEn: string;
}

export const MADRASAH_GRADING_SCALE: GradingScaleRow[] = [
  { range: '80–100', grade: 'A+', gpa: '5.00', labelBn: 'অসাধারণ', labelEn: 'Outstanding' },
  { range: '70–79', grade: 'A', gpa: '4.00', labelBn: 'অতি উত্তম', labelEn: 'Very Good' },
  { range: '60–69', grade: 'A-', gpa: '3.50', labelBn: 'উত্তম', labelEn: 'Good' },
  { range: '50–59', grade: 'B', gpa: '3.00', labelBn: 'সন্তোষজনক', labelEn: 'Satisfactory' },
  { range: '40–49', grade: 'C', gpa: '2.00', labelBn: 'গ্রহণযোগ্য', labelEn: 'Acceptable' },
  { range: '33–39', grade: 'D', gpa: '1.00', labelBn: 'ন্যূনতম পাস', labelEn: 'Pass' },
  { range: '0–32', grade: 'F', gpa: '0.00', labelBn: 'অকৃতকার্য', labelEn: 'Fail' },
];

export interface MarksheetSubjectRow {
  subjectId: string;
  code: string;
  nameBn: string;
  nameEn: string;
  fullMarks: number;
  passMarks: number;
  written: number;
  mcq: number;
  oral: number;
  directTotal: boolean;
  /** False when no mark was entered for this subject (absent / not yet entered).
   * Such a row must never print as 0 / Fail. */
  entered: boolean;
  total: number;
  percent: number;
  highestInClass: number | null;
  grade: LetterGrade;
  gpa: number;
  passed: boolean;
  isOptional: boolean;
}

export interface DetailedMarksheetItem {
  student: StudentAdmission;
  classObj: AcademicClass;
  result: ExamResult;
  subjects: MarksheetSubjectRow[];
  /** Strictly the subjects that have marks entered (1 entered -> 1 row, all entered -> all rows). */
  enteredSubjects: MarksheetSubjectRow[];
  hasPartBreakdown: boolean;
  /** Subjects with an entered mark / without one. */
  enteredCount: number;
  missingCount: number;
  failedSubjectCount: number;
  isComplete: boolean;
  liveTotalObtained: number;
  totalFullMarks: number;
  totalPassMarks: number;
  /** Totals & grade/GPA computed strictly from enteredSubjects when at least one subject is entered. */
  displayTotalFullMarks: number;
  displayTotalPassMarks: number;
  displayPassed: boolean;
  displayGpa: number;
  displayLetterGrade: LetterGrade;
  resultStatusEn: 'Passed' | 'Failed' | 'Incomplete';
  hasResultTotalMismatch: boolean;
  curriculumMeta: CurriculumMeta;
  averagePercent: number;
  classAveragePercent: number | null;
  classTopTotal: number | null;
  meritPosition: number | null;
  totalEvaluatedInClass: number;
  verificationCode: string;
  qrPayload: string;
  remarkBn: string;
  remarkEn: string;
}

export interface ClassMarksheetSummary {
  classObj: AcademicClass;
  /** Every student enrolled in the class (পরীক্ষার্থী). */
  studentCount: number;
  /** Students with at least one subject mark entered. */
  evaluatedCount: number;
  /** Students with every subject mark entered. */
  completeCount: number;
  partialCount: number;
  incompleteCount: number;
  passedCount: number;
  failedCount: number;
  aPlusCount: number;
  passRatePercent: number;
  averagePercent: number;
  topperNameBn: string | null;
  topperNameEn: string | null;
  topperGpa: number | null;
  topperTotal: number | null;
}

export interface MarksheetBatchBundle {
  items: DetailedMarksheetItem[];
  classSummaries: ClassMarksheetSummary[];
  /** Sheets/students in this bundle (পরীক্ষার্থী). */
  totalStudents: number;
  /** Students with every subject entered. */
  totalComplete: number;
  /** Students with at least one subject entered. */
  totalEvaluated: number;
  totalPartial: number;
  totalIncomplete: number;
  totalPassed: number;
  totalFailed: number;
  totalAPlus: number;
}

function buildFallbackSubjectsForResult(result: ExamResult): ExamSubject[] {
  const keys = Object.keys(result.marksBySubject || {});
  return keys.map((key, idx) => ({
    id: key,
    classId: result.classId,
    // Never fabricate numeric board codes (101, 102, ...) when class subjects are missing.
    code: '',
    nameBn: key,
    nameEn: key,
    fullMarks: 0,
    writtenMarks: 0,
    mcqMarks: 0,
    oralPracticalMarks: 0,
    passMarks: 33,
    order: idx + 1,
    updatedAt: null,
  }));
}

function buildAcademicRemarks(
  result: ExamResult,
  rows: MarksheetSubjectRow[],
  meritPosition: number | null
): { remarkBn: string; remarkEn: string } {
  const missingRows = rows.filter((r) => !r.entered);
  if (missingRows.length > 0) {
    const bnNames = missingRows.map((r) => r.nameBn).join(', ');
    const enNames = missingRows.map((r) => r.nameEn || r.nameBn).join(', ');
    return {
      remarkBn: `ফলাফল অসম্পূর্ণ — ${bnNames} বিষয়ে নম্বর এখনো বসানো হয়নি। সব বিষয়ের নম্বর বসলে চূড়ান্ত ফলাফল জানানো হবে।`,
      remarkEn: `Result incomplete — marks not yet entered for ${enNames}. Final result will follow once all subjects are entered.`,
    };
  }
  if (!result.passed) {
    const failedRows = rows.filter((r) => r.entered && !r.passed && !r.isOptional);
    const bnNames = failedRows
      .slice(0, 3)
      .map((r) => r.nameBn)
      .join(', ');
    const enNames = failedRows
      .slice(0, 3)
      .map((r) => r.nameEn || r.nameBn)
      .join(', ');
    const extraBn = failedRows.length > 3 ? ` ও আরও ${failedRows.length - 3}টি বিষয়ে` : '';
    const extraEn = failedRows.length > 3 ? ` and ${failedRows.length - 3} more` : '';
    return {
      remarkBn: bnNames
        ? `${bnNames}${extraBn} বিশেষ অনুশীলন ও শিক্ষকের নিবিড় তত্ত্বাবধান প্রয়োজন।`
        : 'অকৃতকার্য বিষয়সমূহে বাড়তি অনুশীলন প্রয়োজন।',
      remarkEn: enNames
        ? `Focused revision and extra practice needed in ${enNames}${extraEn}.`
        : 'Focused revision needed in failed subjects.',
    };
  }

  const bestRow = [...rows].sort((a, b) => b.percent - a.percent)[0];
  const weakestRow = [...rows].sort((a, b) => a.percent - b.percent)[0];

  if (result.letterGrade === 'A+' || result.gpa >= 4.75) {
    return {
      remarkBn:
        meritPosition && meritPosition <= 3
          ? `অসাধারণ কৃতিত্ব! শ্রেণিতে #${meritPosition} স্থান অর্জন করেছে — এই ধারাবাহিকতা বজায় থাকুক।`
          : bestRow
            ? `অত্যন্ত প্রশংসনীয় ফলাফল! বিশেষত ${bestRow.nameBn}-এ চমৎকার দক্ষতা প্রদর্শিত হয়েছে।`
            : 'অত্যন্ত প্রশংসনীয় ও কৃতিত্বপূর্ণ ফলাফল।',
      remarkEn:
        meritPosition && meritPosition <= 3
          ? `Outstanding achievement securing merit rank #${meritPosition}. Keep up the excellence.`
          : bestRow
            ? `Excellent performance across subjects, especially in ${bestRow.nameEn || bestRow.nameBn}.`
            : 'Outstanding academic performance.',
    };
  }

  if (result.gpa >= 3.5) {
    return {
      remarkBn:
        weakestRow && weakestRow.percent < 75
          ? `ভালো ফলাফল। ${weakestRow.nameBn}-এ আরেকটু মনোযোগ দিলে A+ অর্জন সম্ভব।`
          : 'উত্তম ফলাফল। নিয়মিত অধ্যবসায় ধরে রাখলে আরও ভালো করবে।',
      remarkEn:
        weakestRow && weakestRow.percent < 75
          ? `Good result. Slightly more attention to ${weakestRow.nameEn || weakestRow.nameBn} can lift to A+.`
          : 'Good academic progress. Keep consistent effort.',
    };
  }

  return {
    remarkBn: weakestRow
      ? `উত্তীর্ণ হয়েছে; তবে ${weakestRow.nameBn}-এ নিয়মিত চর্চা ও অভিভাবকের তদারকি বাড়ালে ফলাফল আরও উন্নত হবে।`
      : 'উত্তীর্ণ হয়েছে; নিয়মিত পড়াশোনা ও চর্চা অব্যাহত রাখা প্রয়োজন।',
    remarkEn: weakestRow
      ? `Passed; regular practice in ${weakestRow.nameEn || weakestRow.nameBn} will further improve overall results.`
      : 'Passed; consistent daily study is recommended to improve grades.',
  };
}


interface SubjectEvaluation {
  rows: MarksheetSubjectRow[];
  hasPartBreakdown: boolean;
  enteredCount: number;
  missingCount: number;
  /** Failed compulsory subjects (a failed optional subject never fails the student). */
  failedSubjectCount: number;
  isComplete: boolean;
  liveTotalObtained: number;
  totalFullMarks: number;
  totalPassMarks: number;
  displayTotalFullMarks: number;
  displayTotalPassMarks: number;
  displayPassed: boolean;
  displayGpa: number;
  displayLetterGrade: LetterGrade;
  averagePercent: number;
}

/**
 * Recompute one student's sheet from the actual entered marks.
 * Stored result totals/GPA/passed can be stale (e.g. after a subject's
 * full/pass marks were corrected), so the printed sheet and every
 * summary count derive from these rows, never from the stored summary.
 * Full/pass marks are normalised (see effectiveFullMarks /
 * effectivePassMarks) so a 50-mark subject never prints pass 33.
 * An incomplete result has no GPA and is never "passed".
 */
function evaluateSubjects(
  subjectsForSheet: ExamSubject[],
  res: ExamResult,
  highestBySubject: Map<string, number> | null
): SubjectEvaluation {
  let hasPartBreakdown = false;
  let totalFullMarks = 0;
  let totalPassMarks = 0;

  const rows: MarksheetSubjectRow[] = subjectsForSheet.map((subj) => {
    const fullMarks = effectiveFullMarks(subj);
    const passMarks = effectivePassMarks(fullMarks, subj.passMarks);
    const entry = res.marksBySubject?.[subj.id];
    const total = entry ? Math.max(0, Math.min(fullMarks, Number(entry.total) || 0)) : 0;
    const written = entry ? Math.max(0, Number(entry.written) || 0) : 0;
    const mcq = entry ? Math.max(0, Number(entry.mcq) || 0) : 0;
    const oral = entry ? Math.max(0, Number(entry.oral) || 0) : 0;
    const directTotal =
      Boolean(entry?.directTotal) || (written === 0 && mcq === 0 && oral === 0 && total > 0);
    if (!directTotal && (written > 0 || mcq > 0 || oral > 0)) {
      hasPartBreakdown = true;
    }
    const pct = fullMarks > 0 ? Math.round((total / fullMarks) * 1000) / 10 : 0;
    const entered = Boolean(entry);
    const passed = entered && total >= passMarks;
    const gradeInfo = passed
      ? getGradeFromPercentage(pct)
      : { grade: 'F' as LetterGrade, gpa: 0 };
    totalFullMarks += fullMarks;
    totalPassMarks += passMarks;

    return {
      subjectId: subj.id,
      code: subj.code,
      nameBn: subj.nameBn,
      nameEn: subj.nameEn || subj.nameBn,
      fullMarks,
      passMarks,
      written,
      mcq,
      oral,
      directTotal,
      entered,
      total,
      percent: pct,
      highestInClass: highestBySubject ? (highestBySubject.get(subj.id) ?? null) : null,
      grade: gradeInfo.grade,
      gpa: gradeInfo.gpa,
      passed,
      isOptional: Boolean(subj.isOptional),
    };
  });

  const enteredRows = rows.filter((r) => r.entered);
  const enteredCount = enteredRows.length;
  const missingCount = rows.length - enteredCount;
  const isComplete = rows.length > 0 && missingCount === 0;
  const hasCompulsory = rows.some((r) => !r.isOptional);
  const compulsoryRows = hasCompulsory ? rows.filter((r) => !r.isOptional) : rows;
  const optionalRows = hasCompulsory ? rows.filter((r) => r.isOptional) : [];
  const failedSubjectCount = compulsoryRows.filter((r) => r.entered && !r.passed).length;
  const liveTotalObtained = enteredRows.reduce((acc, r) => acc + r.total, 0);
  const displayTotalFullMarks =
    enteredCount > 0 ? enteredRows.reduce((acc, r) => acc + r.fullMarks, 0) : totalFullMarks;
  const displayTotalPassMarks =
    enteredCount > 0 ? enteredRows.reduce((acc, r) => acc + r.passMarks, 0) : totalPassMarks;

  const displayPassed = isComplete && failedSubjectCount === 0;
  let displayGpa = 0;
  if (displayPassed && compulsoryRows.length > 0) {
    const compulsoryGpaSum = compulsoryRows.reduce((acc, r) => acc + r.gpa, 0);
    const optionalBonus = optionalRows.reduce(
      (acc, r) => acc + (r.passed && r.gpa > 2.0 ? r.gpa - 2.0 : 0),
      0
    );
    displayGpa =
      Math.round(
        Math.min(5.0, (compulsoryGpaSum + optionalBonus) / compulsoryRows.length) * 100
      ) / 100;
  }
  const displayLetterGrade: LetterGrade = isComplete
    ? getGradeFromGpa(displayGpa, displayPassed)
    : 'F';

  return {
    rows,
    hasPartBreakdown,
    enteredCount,
    missingCount,
    failedSubjectCount,
    isComplete,
    liveTotalObtained,
    totalFullMarks,
    totalPassMarks,
    displayTotalFullMarks,
    displayTotalPassMarks,
    displayPassed,
    displayGpa,
    displayLetterGrade,
    averagePercent:
      displayTotalFullMarks > 0
        ? Math.round((liveTotalObtained / displayTotalFullMarks) * 1000) / 10
        : 0,
  };
}

export function buildMarksheetBatchBundle(input: {
  scope: MarksheetScope;
  sortMode?: MarksheetSortMode;
  examYear: string;
  term: ExamTerm;
  examTitle: string;
  madrasaNameEn: string;
  madrasaNameBn: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  examSubjects: ExamSubject[];
  examResults: ExamResult[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  selectedClassId?: string;
  selectedStudentId?: string;
  readOnlyGuardian?: boolean;
}): MarksheetBatchBundle {
  const {
    scope,
    sortMode = 'roll',
    examYear,
    term,
    examTitle,
    madrasaNameEn,
    madrasaNameBn,
    classes,
    students,
    examSubjects,
    examResults,
    enrollmentHistory = [],
    selectedClassId,
    selectedStudentId,
    readOnlyGuardian = false,
  } = input;

  const year = normalizeExamYear(examYear);
  const effectiveScope: MarksheetScope =
    readOnlyGuardian && scope === 'all_classes' ? 'class' : scope;

  const sortedClasses = [...classes].sort((a, b) => a.order - b.order);
  const targetClasses =
    effectiveScope === 'all_classes'
      ? sortedClasses
      : sortedClasses.filter((c) => c.id === selectedClassId);

  const dedupedYearTerm = dedupeExamResults(examResults).filter(
    (r) => normalizeExamYear(r.examYear) === year && resultTerm(r) === term
  );

  const studentById = new Map<string, StudentAdmission>();
  for (const s of students) studentById.set(s.id, s);

  const items: DetailedMarksheetItem[] = [];
  const classSummaries: ClassMarksheetSummary[] = [];

  for (const cls of targetClasses) {
    const classResults = dedupedYearTerm.filter((r) => r.classId === cls.id);
    const classStudents = resolveCohortForClassYear({
      classId: cls.id,
      academicYear: year,
      students,
      enrollmentHistory,
    });
    const classStudentCount = classStudents.length;
    // Staff must always reach an individual marksheet, even before any mark
    // is entered (sheet then prints অসম্পূর্ণ / নম্বর নেই). Guardians only
    // ever see their own child's published result, so keep them gated.
    if (classStudentCount === 0) continue;
    if (readOnlyGuardian && classResults.length === 0) continue;

    const resultByStudentId = new Map<string, ExamResult>();
    for (const r of classResults) {
      if (studentById.has(r.studentId)) {
        resultByStudentId.set(r.studentId, r);
      }
    }
    if (readOnlyGuardian && resultByStudentId.size === 0) continue;

    const scopedResults = Array.from(resultByStudentId.values());
    const configuredSubjects = examSubjects
      .filter((s) => s.classId === cls.id)
      .sort((a, b) => a.order - b.order);

    const highestBySubject = new Map<string, number>();
    if (!readOnlyGuardian && scopedResults.length >= 1) {
      for (const res of scopedResults) {
        for (const [subjId, entry] of Object.entries(res.marksBySubject || {})) {
          if (!entry) continue;
          const val = Math.max(0, Number(entry?.total) || 0);
          const cur = highestBySubject.get(subjId) ?? -1;
          if (val > cur) highestBySubject.set(subjId, val);
        }
      }
    }
    const highestForSheet =
      !readOnlyGuardian && scopedResults.length >= 1 ? highestBySubject : null;

    // Evaluate EVERY student in the class from the actual entered marks
    // (students without a result count as incomplete, never as failed),
    // so the class summary, merit and topper cannot drift from the sheets.
    const evaluationByStudentId = new Map<string, SubjectEvaluation>();
    const defaultClassSubjects =
      configuredSubjects.length > 0
        ? configuredSubjects
        : buildCanonicalExamSubjectsForClass(cls.id);
    const defaultSubjectIds = new Set(defaultClassSubjects.map((s) => s.id));

    for (const stu of classStudents) {
      const res = resultByStudentId.get(stu.id);
      const hasLegacyUnknownKeys =
        configuredSubjects.length === 0 &&
        res &&
        Object.keys(res.marksBySubject || {}).length > 0 &&
        Object.keys(res.marksBySubject || {}).every((k) => !defaultSubjectIds.has(k));
      const subjectsForSheet =
        hasLegacyUnknownKeys && res
          ? buildFallbackSubjectsForResult(res)
          : defaultClassSubjects;
      const placeholder: ExamResult = res ?? {
        id: `unentered_${year}_${term}_${stu.id}`,
        examYear: year,
        term,
        examTitle,
        studentId: stu.id,
        classId: cls.id,
        marksBySubject: {},
        totalObtained: 0,
        totalFullMarks: 0,
        gpa: 0,
        letterGrade: 'F',
        passed: false,
        published: false,
        meritPosition: null,
        updatedBy: '',
        updatedAt: null,
      };
      evaluationByStudentId.set(
        stu.id,
        evaluateSubjects(subjectsForSheet, placeholder, highestForSheet)
      );
    }
    const evaluations = Array.from(evaluationByStudentId.values());
    const completeEvaluations = evaluations.filter((e) => e.isComplete);
    const partialCount = evaluations.filter((e) => !e.isComplete && e.enteredCount > 0).length;
    const evaluatedCount = evaluations.filter((e) => e.enteredCount > 0).length;

    // Merit from entered subjects so far (partial results still rank),
    // by total obtained in entered subjects; full marks come from the
    // configured subjects, never a guessed value.
    const liveMeritMap = new Map<string, number>();
    if (!readOnlyGuardian) {
      const ranked = classStudents
        .filter((stu) => (evaluationByStudentId.get(stu.id)?.enteredCount ?? 0) > 0)
        .sort((a, b) => {
          const ea = evaluationByStudentId.get(a.id)!;
          const eb = evaluationByStudentId.get(b.id)!;
          if (eb.liveTotalObtained !== ea.liveTotalObtained)
            return eb.liveTotalObtained - ea.liveTotalObtained;
          return eb.averagePercent - ea.averagePercent;
        });
      ranked.forEach((stu, index) => {
        const prev = ranked[index - 1];
        const ev = evaluationByStudentId.get(stu.id)!;
        const prevEv = prev ? evaluationByStudentId.get(prev.id)! : null;
        liveMeritMap.set(
          stu.id,
          prevEv && prevEv.liveTotalObtained === ev.liveTotalObtained
            ? (liveMeritMap.get(prev.id) ?? index + 1)
            : index + 1
        );
      });
    }

    const canShowClassStats = !readOnlyGuardian && completeEvaluations.length >= 2;

    const classAvgPercent = canShowClassStats
      ? Math.round(
          (completeEvaluations.reduce((acc, e) => acc + e.averagePercent, 0) /
            completeEvaluations.length) *
            10
        ) / 10
      : null;

    const classTopTotal = canShowClassStats
      ? Math.max(...completeEvaluations.map((e) => e.liveTotalObtained))
      : null;

    // Class summary, all from the evaluations above:
    // পরীক্ষার্থী = studentCount, উত্তীর্ণ/অনুত্তীর্ণ = complete only,
    // অসম্পূর্ণ = everyone not complete (partial + no marks yet).
    const passedCount = completeEvaluations.filter((e) => e.displayPassed).length;
    const failedCount = completeEvaluations.length - passedCount;
    const aPlusCount = completeEvaluations.filter(
      (e) => e.displayLetterGrade === 'A+'
    ).length;
    const passRatePercent =
      !readOnlyGuardian && completeEvaluations.length > 0
        ? Math.round((passedCount / completeEvaluations.length) * 1000) / 10
        : 0;
    const avgPctSummary =
      !readOnlyGuardian && completeEvaluations.length > 0
        ? Math.round(
            (completeEvaluations.reduce((acc, e) => acc + e.averagePercent, 0) /
              completeEvaluations.length) *
              10
          ) / 10
        : 0;

    let topperStudent: StudentAdmission | null = null;
    let topperEvaluation: SubjectEvaluation | null = null;
    if (!readOnlyGuardian) {
      for (const stu of classStudents) {
        const ev = evaluationByStudentId.get(stu.id);
        if (ev?.displayPassed && liveMeritMap.get(stu.id) === 1) {
          topperStudent = stu;
          topperEvaluation = ev;
          break;
        }
      }
    }

    classSummaries.push({
      classObj: cls,
      studentCount: classStudents.length,
      evaluatedCount,
      completeCount: completeEvaluations.length,
      partialCount,
      incompleteCount: classStudents.length - completeEvaluations.length,
      passedCount,
      failedCount,
      aPlusCount,
      passRatePercent,
      averagePercent: avgPctSummary,
      topperNameBn: topperStudent?.nameBn || null,
      topperNameEn: topperStudent?.nameEn || topperStudent?.nameBn || null,
      topperGpa: topperEvaluation ? topperEvaluation.displayGpa : null,
      topperTotal: topperEvaluation ? topperEvaluation.liveTotalObtained : null,
    });

    // Determine target students within this class
    let candidateStudents = classStudents.filter(
      (s) => !readOnlyGuardian || resultByStudentId.has(s.id)
    );

    if (effectiveScope === 'student') {
      candidateStudents = selectedStudentId
        ? candidateStudents.filter((s) => s.id === selectedStudentId)
        : candidateStudents.slice(0, 1);
    }

    candidateStudents.sort((a, b) => {
      const resA = resultByStudentId.get(a.id);
      const resB = resultByStudentId.get(b.id);
      if (sortMode === 'merit' && (!resA || !resB)) {
        if (resA && !resB) return -1;
        if (!resA && resB) return 1;
      }
      if (sortMode === 'merit') {
        const rankA = !readOnlyGuardian
          ? liveMeritMap.get(a.id) ?? 9999
          : resA?.meritPosition && resA.meritPosition > 0
            ? resA.meritPosition
            : 9999;
        const rankB = !readOnlyGuardian
          ? liveMeritMap.get(b.id) ?? 9999
          : resB?.meritPosition && resB.meritPosition > 0
            ? resB.meritPosition
            : 9999;
        if (rankA !== rankB) return rankA - rankB;
        const evA = evaluationByStudentId.get(a.id);
        const evB = evaluationByStudentId.get(b.id);
        if ((evB?.displayGpa ?? -1) !== (evA?.displayGpa ?? -1))
          return (evB?.displayGpa ?? -1) - (evA?.displayGpa ?? -1);
        if ((evB?.liveTotalObtained ?? -1) !== (evA?.liveTotalObtained ?? -1))
          return (evB?.liveTotalObtained ?? -1) - (evA?.liveTotalObtained ?? -1);
      }
      const rollDiff = (a.classRoll ?? 9999) - (b.classRoll ?? 9999);
      if (rollDiff !== 0) return rollDiff;
      return a.nameBn.localeCompare(b.nameBn, 'bn');
    });

    for (const stu of candidateStudents) {
      const existingRes = resultByStudentId.get(stu.id);
      // No result yet: synthesize an empty, unpublished placeholder so the
      // individual sheet still opens and prints নম্বর নেই / অসম্পূর্ণ.
      const res: ExamResult = existingRes ?? {
        id: `unentered_${year}_${term}_${stu.id}`,
        examYear: year,
        term,
        examTitle,
        studentId: stu.id,
        classId: cls.id,
        marksBySubject: {},
        totalObtained: 0,
        totalFullMarks: configuredSubjects.reduce((acc, x) => acc + effectiveFullMarks(x), 0),
        gpa: 0,
        letterGrade: 'F',
        passed: false,
        published: false,
        meritPosition: null,
        updatedBy: '',
        updatedAt: null,
      };

      const evaluation =
        evaluationByStudentId.get(stu.id) ??
        evaluateSubjects(defaultClassSubjects, res, highestForSheet);
      const subjectRows = evaluation.rows;
      const enteredSubjects = subjectRows.filter((r) => r.entered);
      const {
        hasPartBreakdown,
        enteredCount,
        missingCount,
        failedSubjectCount,
        isComplete,
        liveTotalObtained,
        totalFullMarks,
        totalPassMarks,
        displayTotalFullMarks,
        displayTotalPassMarks,
        displayPassed,
        displayGpa,
        displayLetterGrade,
      } = evaluation;
      const curriculumMeta = getCurriculumMetaForClass(cls.id);
      const resultStatusEn: 'Passed' | 'Failed' | 'Incomplete' =
        !isComplete ? 'Incomplete' : displayPassed ? 'Passed' : 'Failed';
      const hasResultTotalMismatch =
        isComplete &&
        configuredSubjects.length > 0 &&
        res.totalFullMarks !== totalFullMarks;
      const meritPosition = enteredCount === 0
        ? null
        : !readOnlyGuardian
          ? (liveMeritMap.get(stu.id) ?? null)
          : typeof res.meritPosition === 'number' && res.meritPosition > 0
            ? res.meritPosition
            : null;

      const verificationCode = buildVerificationCode('marksheet', stu.id, year);
      const qrPayload = buildVerificationPayload({
        kind: 'marksheet',
        madrasaName: madrasaNameEn || madrasaNameBn,
        academicYear: year,
        student: stu,
        className: cls.nameEn || cls.nameBn,
        examLabel: examTitle,
        studentName: stu.nameEn?.trim() || stu.nameBn,
        roll: stu.classRoll ?? null,
        totalMarks: enteredCount > 0 ? `${liveTotalObtained} / ${totalFullMarks}` : '—',
        gpa: isComplete ? `${displayGpa.toFixed(2)} (${displayLetterGrade})` : '—',
        merit: meritPosition !== null ? `#${meritPosition}` : '—',
        result: resultStatusEn,
      });

      const { remarkBn, remarkEn } =
        !isComplete
          ? subjectRows.length === 0
            ? {
                remarkBn: 'ফলাফল অসম্পূর্ণ — এই শ্রেণির বিষয় ও নম্বর এখনো বসানো হয়নি।',
                remarkEn: 'Result incomplete — subjects and marks are not entered yet.',
              }
            : buildAcademicRemarks(res, subjectRows, null)
          : buildAcademicRemarks(
              {
                ...res,
                gpa: displayGpa,
                letterGrade: displayLetterGrade,
                passed: displayPassed,
              },
              subjectRows,
              meritPosition
            );

      items.push({
        student: stu,
        classObj: cls,
        result: res,
        subjects: subjectRows,
        enteredSubjects,
        hasPartBreakdown,
        enteredCount,
        missingCount,
        failedSubjectCount,
        isComplete,
        liveTotalObtained,
        totalFullMarks,
        totalPassMarks,
        displayTotalFullMarks,
        displayTotalPassMarks,
        displayPassed,
        displayGpa,
        displayLetterGrade,
        resultStatusEn,
        hasResultTotalMismatch,
        curriculumMeta,
        averagePercent:
          subjectRows.length > 0 ? evaluation.averagePercent : calcAveragePercent(res),
        classAveragePercent: classAvgPercent,
        classTopTotal,
        meritPosition,
        totalEvaluatedInClass: scopedResults.length,
        verificationCode,
        qrPayload,
        remarkBn,
        remarkEn,
      });
    }
  }

  const totalComplete = items.filter((i) => i.isComplete).length;
  const totalPartial = items.filter((i) => !i.isComplete && i.enteredCount > 0).length;
  const totalIncomplete = items.filter((i) => !i.isComplete).length;

  return {
    items,
    classSummaries,
    totalStudents: items.length,
    totalComplete,
    totalEvaluated: totalComplete + totalPartial,
    totalPartial,
    totalIncomplete,
    // উত্তীর্ণ/অনুত্তীর্ণ count complete results only, recomputed from the
    // entered marks; incomplete students are in neither count.
    totalPassed: items.filter((i) => i.isComplete && i.displayPassed).length,
    totalFailed: items.filter((i) => i.isComplete && !i.displayPassed).length,
    totalAPlus: items.filter((i) => i.isComplete && i.displayLetterGrade === 'A+').length,
  };
}
