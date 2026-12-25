import type { ExamResult, ExamSubject, ExamTerm, StudentAdmission } from '../types/madrasa';
import {
  buildCanonicalExamSubjectsForClass,
  recomputeExamResultWithSubjects,
} from './curriculum';
import { isPublishedResult, normalizeExamYear, resultTerm } from './reportCard';

export interface SubjectProgressItem {
  subjectId: string;
  nameBn: string;
  nameEn: string;
  enteredStudents: number;
  totalStudents: number;
  status: 'done' | 'partial' | 'pending';
}

export interface ClassResultProgress {
  classId: string;
  studentCount: number;
  totalSubjects: number;
  usingCanonicalFallback: boolean;
  /** Students with marks entered in ALL configured subjects for the class. */
  completeCount: number;
  /** Students with marks entered in some, but NOT all, subjects. */
  partialCount: number;
  /** Students with zero marks entered for this exam term/year. */
  unstartedCount: number;
  /** Students whose full result is still incomplete (`partialCount + unstartedCount`). */
  remainingCount: number;
  /** Students who have a complete result AND passed every subject. */
  passedCount: number;
  /** Students whose result document is published. */
  publishedCount: number;
  /** Complete results that are not yet published. */
  draftCompleteCount: number;
  /** Subjects where every student in the class has marks entered. */
  completedSubjectsCount: number;
  /** Subjects where at least one, but not all, students have marks entered. */
  partialSubjectsCount: number;
  /** Subjects where no student has marks entered yet. */
  unstartedSubjectsCount: number;
  /** Subjects still not finished for the full class (`totalSubjects - completedSubjectsCount`). */
  remainingSubjectsCount: number;
  /** Subjects with at least one student mark entered (`completed + partial`). */
  startedSubjectsCount: number;
  /** Total individual student×subject mark cells filled. */
  enteredMarkCells: number;
  /** Total individual student×subject mark cells required (`studentCount × totalSubjects`). */
  totalMarkCells: number;
  /**
   * Honest mark-cell completion percentage (0..100).
   * Never reports 100% if any student is still missing any subject mark.
   */
  completionPct: number;
  /** True only when all students have all subjects entered AND all are published. */
  allCompleteAndPublished: boolean;
  subjectBreakdown: SubjectProgressItem[];
}

export interface AggregateResultProgress {
  totalStudents: number;
  totalComplete: number;
  totalPartial: number;
  totalUnstarted: number;
  totalRemaining: number;
  totalPassed: number;
  totalPublished: number;
  totalDraftComplete: number;
  totalEnteredMarkCells: number;
  totalMarkCells: number;
  overallCompletionPct: number;
  totalClassesWithSubjects: number;
  totalSubjects: number;
  totalCompletedSubjects: number;
  totalRemainingSubjects: number;
}

export function computeClassResultProgress(params: {
  classId: string;
  students: StudentAdmission[];
  configuredSubjects: ExamSubject[];
  examResults: ExamResult[];
  examYear: string;
  term?: ExamTerm;
}): ClassResultProgress {
  const {
    classId,
    students,
    configuredSubjects,
    examResults,
    examYear,
    term = 'annual',
  } = params;

  const yearKey = normalizeExamYear(examYear);
  const usingCanonicalFallback = configuredSubjects.length === 0;
  const effectiveSubjects = usingCanonicalFallback
    ? buildCanonicalExamSubjectsForClass(classId)
    : [...configuredSubjects].sort((a, b) => a.order - b.order);

  const studentIdSet = new Set(students.map((s) => s.id));
  const resultByStudentId = new Map<string, ExamResult>();

  for (const res of examResults) {
    if (res.classId !== classId) continue;
    if (studentIdSet.size > 0 && !studentIdSet.has(res.studentId)) continue;
    if (normalizeExamYear(res.examYear || yearKey) !== yearKey) continue;
    if (resultTerm(res) !== term) continue;
    resultByStudentId.set(res.studentId, res);
  }

  const studentCount = students.length;
  const totalSubjects = effectiveSubjects.length;

  let completeCount = 0;
  let partialCount = 0;
  let unstartedCount = 0;
  let passedCount = 0;
  let publishedCount = 0;
  let draftCompleteCount = 0;
  let enteredMarkCells = 0;

  const subjectEnteredCounts = new Array<number>(totalSubjects).fill(0);

  for (const student of students) {
    const res = resultByStudentId.get(student.id);
    if (!res) {
      unstartedCount += 1;
      continue;
    }

    const marks = res.marksBySubject || {};
    let enteredForStudent = 0;
    for (let i = 0; i < totalSubjects; i += 1) {
      const subj = effectiveSubjects[i];
      if (Boolean(marks[subj.id])) {
        enteredForStudent += 1;
        subjectEnteredCounts[i] += 1;
      }
    }

    enteredMarkCells += enteredForStudent;
    const isPublished = isPublishedResult(res);
    if (isPublished) publishedCount += 1;

    if (totalSubjects > 0 && enteredForStudent === totalSubjects) {
      completeCount += 1;
      if (!isPublished) draftCompleteCount += 1;
      const live = recomputeExamResultWithSubjects(res, effectiveSubjects);
      if (live.passed) passedCount += 1;
    } else if (enteredForStudent > 0) {
      partialCount += 1;
    } else {
      unstartedCount += 1;
    }
  }

  const subjectBreakdown: SubjectProgressItem[] = effectiveSubjects.map((subj, idx) => {
    const enteredStudents = subjectEnteredCounts[idx];
    const status: 'done' | 'partial' | 'pending' =
      studentCount > 0 && enteredStudents >= studentCount
        ? 'done'
        : enteredStudents > 0
          ? 'partial'
          : 'pending';
    return {
      subjectId: subj.id,
      nameBn: subj.nameBn,
      nameEn: subj.nameEn,
      enteredStudents,
      totalStudents: studentCount,
      status,
    };
  });

  const completedSubjectsCount = subjectBreakdown.filter((s) => s.status === 'done').length;
  const partialSubjectsCount = subjectBreakdown.filter((s) => s.status === 'partial').length;
  const unstartedSubjectsCount = subjectBreakdown.filter((s) => s.status === 'pending').length;
  const remainingSubjectsCount = Math.max(0, totalSubjects - completedSubjectsCount);
  const startedSubjectsCount = completedSubjectsCount + partialSubjectsCount;

  const remainingCount = Math.max(0, studentCount - completeCount);
  const totalMarkCells = studentCount * totalSubjects;

  let completionPct = 0;
  if (totalMarkCells > 0) {
    const rawPct = Math.round((enteredMarkCells / totalMarkCells) * 100);
    completionPct = Math.min(100, Math.max(0, rawPct));
    if (remainingCount > 0 && completionPct === 100) {
      completionPct = 99;
    }
  }

  const allCompleteAndPublished =
    studentCount > 0 &&
    totalSubjects > 0 &&
    completeCount === studentCount &&
    draftCompleteCount === 0 &&
    publishedCount >= completeCount;

  return {
    classId,
    studentCount,
    totalSubjects,
    usingCanonicalFallback,
    completeCount,
    partialCount,
    unstartedCount,
    remainingCount,
    passedCount,
    publishedCount,
    draftCompleteCount,
    completedSubjectsCount,
    partialSubjectsCount,
    unstartedSubjectsCount,
    remainingSubjectsCount,
    startedSubjectsCount,
    enteredMarkCells,
    totalMarkCells,
    completionPct,
    allCompleteAndPublished,
    subjectBreakdown,
  };
}

export function aggregateClassResultProgress(
  rows: ClassResultProgress[]
): AggregateResultProgress {
  let totalStudents = 0;
  let totalComplete = 0;
  let totalPartial = 0;
  let totalUnstarted = 0;
  let totalRemaining = 0;
  let totalPassed = 0;
  let totalPublished = 0;
  let totalDraftComplete = 0;
  let totalEnteredMarkCells = 0;
  let totalMarkCells = 0;
  let totalClassesWithSubjects = 0;
  let totalSubjects = 0;
  let totalCompletedSubjects = 0;
  let totalRemainingSubjects = 0;

  for (const row of rows) {
    totalStudents += row.studentCount;
    totalComplete += row.completeCount;
    totalPartial += row.partialCount;
    totalUnstarted += row.unstartedCount;
    totalRemaining += row.remainingCount;
    totalPassed += row.passedCount;
    totalPublished += row.publishedCount;
    totalDraftComplete += row.draftCompleteCount;
    totalEnteredMarkCells += row.enteredMarkCells;
    totalMarkCells += row.totalMarkCells;
    if (row.totalSubjects > 0) {
      totalClassesWithSubjects += 1;
      totalSubjects += row.totalSubjects;
      totalCompletedSubjects += row.completedSubjectsCount;
      totalRemainingSubjects += row.remainingSubjectsCount;
    }
  }

  let overallCompletionPct = 0;
  if (totalMarkCells > 0) {
    const rawPct = Math.round((totalEnteredMarkCells / totalMarkCells) * 100);
    overallCompletionPct = Math.min(100, Math.max(0, rawPct));
    if (totalRemaining > 0 && overallCompletionPct === 100) {
      overallCompletionPct = 99;
    }
  }

  return {
    totalStudents,
    totalComplete,
    totalPartial,
    totalUnstarted,
    totalRemaining,
    totalPassed,
    totalPublished,
    totalDraftComplete,
    totalEnteredMarkCells,
    totalMarkCells,
    overallCompletionPct,
    totalClassesWithSubjects,
    totalSubjects,
    totalCompletedSubjects,
    totalRemainingSubjects,
  };
}
