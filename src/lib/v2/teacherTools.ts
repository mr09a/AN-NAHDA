import { calculateStudentExamSummary } from '../curriculum';
import { effectiveFullMarks, effectivePassMarks } from '../reportCard';
import type {
  AcademicClass,
  ExamResult,
  ExamSubject,
  ExamTerm,
  StudentAdmission,
  SubjectMarkEntry,
} from '../../types/madrasa';

function csvCell(value: string | number): string {
  const s = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export interface SubjectAnalyticsRow {
  subject: ExamSubject;
  totalStudents: number;
  enteredCount: number;
  missingCount: number;
  passedCount: number;
  failedCount: number;
  passRatePercent: number;
  averageMark: number | null;
  highestMark: number | null;
  lowestMark: number | null;
  failedStudents: Array<{ id: string; roll: number | null; nameBn: string; mark: number }>;
}

/**
 * Safely merges a single subject's mark into a student's existing ExamResult,
 * preserving marks from all other subjects and recomputing totals, GPA, and grade.
 */
export function mergeSubjectMarkIntoResult(input: {
  student: StudentAdmission;
  classId: string;
  examYear: string;
  term: ExamTerm;
  examTitle: string;
  classSubjects: ExamSubject[];
  existingResult?: ExamResult;
  subjectId: string;
  entry: SubjectMarkEntry | null;
}): Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'> {
  const {
    student,
    classId,
    examYear,
    term,
    examTitle,
    classSubjects,
    existingResult,
    subjectId,
    entry,
  } = input;

  const nextMarks: Record<string, SubjectMarkEntry> = {
    ...(existingResult?.marksBySubject || {}),
  };

  if (entry === null) {
    delete nextMarks[subjectId];
  } else {
    nextMarks[subjectId] = entry;
  }

  const summary = calculateStudentExamSummary(classSubjects, nextMarks);

  return {
    studentId: student.id,
    classId,
    examYear,
    term,
    examTitle,
    marksBySubject: nextMarks,
    totalObtained: summary.totalObtained,
    totalFullMarks: summary.totalFullMarks,
    gpa: summary.gpa,
    letterGrade: summary.letterGrade,
    passed: summary.passed,
    published: existingResult?.published ?? false,
    meritPosition: existingResult?.meritPosition ?? null,
  };
}

/**
 * Computes per-subject evaluation analytics across a class so teachers can
 * identify missing marks, weakest subjects, and students needing extra revision.
 */
export function buildSubjectAnalyticsRows(input: {
  classSubjects: ExamSubject[];
  classStudents: StudentAdmission[];
  resultsByStudentId: Map<string, ExamResult>;
}): SubjectAnalyticsRow[] {
  const { classSubjects, classStudents, resultsByStudentId } = input;
  const sortedSubjects = [...classSubjects].sort((a, b) => a.order - b.order);

  return sortedSubjects.map((subject) => {
    const full = effectiveFullMarks(subject);
    const pass = effectivePassMarks(full, subject.passMarks);
    const marks: number[] = [];
    let passedCount = 0;
    let failedCount = 0;
    const failedStudents: SubjectAnalyticsRow['failedStudents'] = [];

    for (const student of classStudents) {
      const res = resultsByStudentId.get(student.id);
      const rawEntry = res?.marksBySubject?.[subject.id];
      if (!rawEntry) continue;

      const total = Math.max(
        0,
        Math.min(full, Number(rawEntry.total) || 0)
      );
      marks.push(total);

      if (total >= pass) {
        passedCount += 1;
      } else {
        failedCount += 1;
        failedStudents.push({
          id: student.id,
          roll: student.classRoll ?? null,
          nameBn: student.nameBn,
          mark: total,
        });
      }
    }

    const enteredCount = marks.length;
    const missingCount = Math.max(0, classStudents.length - enteredCount);
    const passRatePercent =
      enteredCount > 0 ? Math.round((passedCount / enteredCount) * 1000) / 10 : 0;
    const averageMark =
      enteredCount > 0
        ? Math.round((marks.reduce((s, n) => s + n, 0) / enteredCount) * 10) / 10
        : null;
    const highestMark = enteredCount > 0 ? Math.max(...marks) : null;
    const lowestMark = enteredCount > 0 ? Math.min(...marks) : null;

    failedStudents.sort((a, b) => a.mark - b.mark || (a.roll ?? 9999) - (b.roll ?? 9999));

    return {
      subject,
      totalStudents: classStudents.length,
      enteredCount,
      missingCount,
      passedCount,
      failedCount,
      passRatePercent,
      averageMark,
      highestMark,
      lowestMark,
      failedStudents,
    };
  });
}

/**
 * Generates a formula-safe UTF-8 CSV tabulation sheet for Excel/archiving.
 */
export function buildTabulationCsv(input: {
  classObj?: AcademicClass;
  classStudents: StudentAdmission[];
  classSubjects: ExamSubject[];
  resultsByStudentId: Map<string, ExamResult>;
  meritRankByStudentId: Map<string, number>;
}): string {
  const {
    classObj,
    classStudents,
    classSubjects,
    resultsByStudentId,
    meritRankByStudentId,
  } = input;
  const sortedSubjects = [...classSubjects].sort((a, b) => a.order - b.order);
  const fullMarksTotal = sortedSubjects.reduce((sum, s) => sum + effectiveFullMarks(s), 0);

  const header = [
    'Roll',
    'Admission No',
    'Student Name',
    'Class',
    ...sortedSubjects.map((s) => (s.code ? `${s.nameBn} (${s.code})` : s.nameBn)),
    'Total Obtained',
    'Full Marks',
    'Percentage',
    'Grade',
    'GPA',
    'Merit Rank',
    'Status',
  ];

  const lines = [header.map(csvCell).join(',')];

  for (const stu of classStudents) {
    const res = resultsByStudentId.get(stu.id);
    const enteredCount = sortedSubjects.filter((s) =>
      Boolean(res?.marksBySubject?.[s.id])
    ).length;
    const isComplete = sortedSubjects.length > 0 && enteredCount === sortedSubjects.length;
    const summary = res
      ? calculateStudentExamSummary(sortedSubjects, res.marksBySubject || {})
      : null;
    const totalObtained = summary?.totalObtained ?? 0;
    const pct =
      isComplete && fullMarksTotal > 0
        ? `${(Math.round((totalObtained / fullMarksTotal) * 1000) / 10).toFixed(1)}%`
        : '';
    const merit = isComplete ? meritRankByStudentId.get(stu.id) : undefined;
    const status = !res || enteredCount === 0
      ? 'No Marks'
      : !isComplete
        ? `Incomplete (${sortedSubjects.length - enteredCount} missing)`
        : summary?.passed
          ? 'Passed'
          : 'Failed';

    const row: Array<string | number> = [
      stu.classRoll ?? '',
      stu.admissionNo || '',
      stu.nameBn,
      classObj?.nameBn || stu.classId,
      ...sortedSubjects.map((s) => {
        const entry = res?.marksBySubject?.[s.id];
        if (!entry) return '';
        return Math.max(0, Math.min(effectiveFullMarks(s), Number(entry.total) || 0));
      }),
      enteredCount > 0 ? totalObtained : '',
      fullMarksTotal,
      pct,
      isComplete && summary ? summary.letterGrade : '',
      isComplete && summary ? summary.gpa.toFixed(2) : '',
      merit ?? '',
      status,
    ];

    lines.push(row.map(csvCell).join(','));
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function isAssignedTeacherName(value: string | undefined | null): boolean {
  const clean = (value || '').trim();
  return (
    Boolean(clean) &&
    clean !== 'নির্ধারিত নয়' &&
    clean !== 'নির্ধারিত নয়' &&
    clean !== 'Unassigned'
  );
}
