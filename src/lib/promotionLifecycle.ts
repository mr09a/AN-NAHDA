// এই ফাইলটি বার্ষিক শ্রেণি উত্তীর্ণ (প্রোমোশন), শিক্ষাবর্ষ ভিত্তিক শিক্ষার্থী কোহর্ট সংরক্ষণ,
// প্রথম সাময়িক পরীক্ষার তারিখ অনুযায়ী নম্বর লক/অটো-আনলক, পূর্বের বছরের বকেয়া পৃথকীকরণ এবং রোলব্যাক যাচাই পরিচালনা করে।
import type {
  AcademicClass,
  ExamResult,
  ExamScheduleEntry,
  ExamTerm,
  FeePayment,
  LangMode,
  StudentAdmission,
  StudentEnrollmentHistory,
} from '../types/madrasa';
import { todayLocalDateKey } from './calendar';
import { nextAcademicYear, normalizeAcademicYear } from './enrollmentHistory';
import { paymentAcademicYear } from './feeLedger';
import { studentDuesTotal } from './guardianMessages';
import { formatNumber } from './i18n';
import { isPublishedResult, normalizeExamYear, resultTerm } from './reportCard';

export function isPromotedStudent(
  student: Pick<
    StudentAdmission,
    'promotedFromClassId' | 'promotedToYear' | 'enrollmentStatus'
  >,
  targetYear?: string
): boolean {
  if (!student.promotedFromClassId || !student.promotedToYear) return false;
  if (
    student.enrollmentStatus === 'archived' ||
    student.enrollmentStatus === 'dropped' ||
    student.enrollmentStatus === 'transferred'
  ) {
    return false;
  }
  if (!targetYear) return true;
  return normalizeAcademicYear(student.promotedToYear) === normalizeAcademicYear(targetYear);
}

export function getNextPromotionYear(currentAcademicYear?: string | null): string {
  return nextAcademicYear(currentAcademicYear);
}

/**
 * Reconstructs the exact class roster for a specific (classId, academicYear) pair.
 * - Preserves students promoted OUT of `classId` in `promotedFromYear` with their prior roll & studentType.
 * - Excludes students promoted INTO `classId` for a future year when viewing an earlier academic year.
 * - Uses `enrollmentHistory` as a secondary fallback when a student was promoted across multiple years.
 */
export function resolveCohortForClassYear(input: {
  classId: string;
  academicYear?: string | null;
  students: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  includeInactivePromoted?: boolean;
}): StudentAdmission[] {
  const { classId, students, enrollmentHistory = [], includeInactivePromoted = false } = input;
  if (!classId) return [];
  const targetYear = normalizeAcademicYear(input.academicYear);
  const byId = new Map<string, StudentAdmission>();
  const studentLookup = new Map(students.map((s) => [s.id, s]));

  for (const stu of students) {
    const isArchivedOrGone =
      stu.enrollmentStatus === 'archived' ||
      stu.enrollmentStatus === 'dropped' ||
      stu.enrollmentStatus === 'transferred';

    // 1. Snapshot of student who was promoted OUT of this classId in targetYear.
    if (
      stu.promotedFromClassId === classId &&
      stu.promotedFromYear &&
      normalizeAcademicYear(stu.promotedFromYear) === targetYear
    ) {
      if (!includeInactivePromoted && isArchivedOrGone) continue;
      byId.set(stu.id, {
        ...stu,
        classId,
        classRoll: stu.promotedFromRoll ?? stu.classRoll,
        studentType: stu.promotedFromStudentType || stu.studentType,
        academicYear: targetYear,
      });
      continue;
    }

    // 2. Live student currently assigned to this classId.
    if (stu.classId === classId) {
      if (isArchivedOrGone) continue;
      const stuYear = stu.academicYear
        ? normalizeAcademicYear(stu.academicYear, stu.admissionDate)
        : '';
      // Do not leak future-year promoted (or future-admitted) students into an earlier year's roster.
      if (stu.promotedToYear && normalizeAcademicYear(stu.promotedToYear) > targetYear) {
        continue;
      }
      if (stuYear && stuYear > targetYear) {
        continue;
      }
      byId.set(stu.id, stu);
    }
  }

  // 3. Multi-year fallback from enrollmentHistory when a student has progressed more than once.
  if (enrollmentHistory.length > 0) {
    const latestHistByStudent = new Map<string, StudentEnrollmentHistory>();
    for (const h of enrollmentHistory) {
      if (h.classId !== classId) continue;
      if (normalizeAcademicYear(h.academicYear) !== targetYear) continue;
      if (h.status === 'archived' || h.status === 'dropped' || h.status === 'transferred') continue;
      if (!latestHistByStudent.has(h.studentId)) {
        latestHistByStudent.set(h.studentId, h);
      }
    }
    for (const [stuId, hist] of latestHistByStudent.entries()) {
      if (byId.has(stuId)) continue;
      const base = studentLookup.get(stuId);
      if (!base) continue;
      if (
        !includeInactivePromoted &&
        (base.enrollmentStatus === 'archived' ||
          base.enrollmentStatus === 'dropped' ||
          base.enrollmentStatus === 'transferred')
      ) {
        continue;
      }
      byId.set(stuId, {
        ...base,
        classId,
        classRoll: hist.classRoll ?? base.classRoll,
        studentType: hist.studentType || base.studentType,
        academicYear: targetYear,
      });
    }
  }

  return Array.from(byId.values()).sort(
    (a, b) =>
      (Number(a.classRoll) || 9999) - (Number(b.classRoll) || 9999) ||
      (a.nameBn || '').localeCompare(b.nameBn || '')
  );
}

/**
 * Returns the earliest valid YYYY-MM-DD start date of the First Term (`first`) exam
 * in `examYear` (preferring `classId` schedules, falling back to any class in `examYear`).
 */
export function getFirstTermStartDate(input: {
  examYear: string;
  classId?: string;
  examSchedules: ExamScheduleEntry[];
}): string | null {
  const year = normalizeExamYear(input.examYear);
  const firstTermAll = input.examSchedules.filter(
    (s) =>
      normalizeExamYear(s.examYear) === year &&
      s.term === 'first' &&
      /^\d{4}-\d{2}-\d{2}$/.test(String(s.dateKey || '').trim())
  );
  if (firstTermAll.length === 0) return null;
  const classMatches = input.classId
    ? firstTermAll.filter((s) => s.classId === input.classId)
    : [];
  const pool = classMatches.length > 0 ? classMatches : firstTermAll;
  const dates = pool.map((s) => String(s.dateKey).trim()).sort((a, b) => a.localeCompare(b));
  return dates[0] || null;
}

export interface ExamMarksLockState {
  hasPromotedStudents: boolean;
  promotedCount: number;
  lockedCount: number;
  lockedStudentIds: Set<string>;
  locked: boolean;
  allLocked: boolean;
  partiallyLocked: boolean;
  unlockedByOverride: boolean;
  firstTermStartDate: string | null;
  reasonType: 'none' | 'unscheduled' | 'before_first_term';
  reasonBn: string;
  reasonEn: string;
}

export function isStudentPromotedIntoYear(
  student: Pick<StudentAdmission, 'promotedFromClassId' | 'promotedToYear'>,
  examYear: string
): boolean {
  if (!student.promotedFromClassId || !student.promotedToYear) return false;
  return normalizeAcademicYear(student.promotedToYear) === normalizeExamYear(examYear);
}

export function isStudentMarksLockedForExam(
  student: Pick<StudentAdmission, 'id' | 'promotedFromClassId' | 'promotedToYear'>,
  input: {
    examYear: string;
    classId?: string;
    examSchedules: ExamScheduleEntry[];
    todayDateKey?: string;
    adminOverride?: boolean;
  }
): boolean {
  if (input.adminOverride) return false;
  if (!isStudentPromotedIntoYear(student, input.examYear)) return false;
  const firstStart = getFirstTermStartDate({
    examYear: input.examYear,
    classId: input.classId,
    examSchedules: input.examSchedules,
  });
  if (!firstStart) return true;
  const today = input.todayDateKey || todayLocalDateKey();
  return today < firstStart;
}

/**
 * Evaluates whether promoted students in a target class/year are locked from marks entry
 * until the First Term (`first`) exam schedule start date arrives.
 */
export function resolveExamMarksLockState(input: {
  examYear: string;
  term: ExamTerm;
  classId?: string;
  studentsInCohort: StudentAdmission[];
  examSchedules: ExamScheduleEntry[];
  todayDateKey?: string;
  adminOverride?: boolean;
}): ExamMarksLockState {
  const year = normalizeExamYear(input.examYear);
  const today = input.todayDateKey || todayLocalDateKey();
  const promotedInYear = input.studentsInCohort.filter((s) =>
    isStudentPromotedIntoYear(s, year)
  );
  const firstTermStartDate = getFirstTermStartDate({
    examYear: year,
    classId: input.classId,
    examSchedules: input.examSchedules,
  });

  if (promotedInYear.length === 0) {
    return {
      hasPromotedStudents: false,
      promotedCount: 0,
      lockedCount: 0,
      lockedStudentIds: new Set<string>(),
      locked: false,
      allLocked: false,
      partiallyLocked: false,
      unlockedByOverride: false,
      firstTermStartDate,
      reasonType: 'none',
      reasonBn: '',
      reasonEn: '',
    };
  }

  const scheduleLocked = !firstTermStartDate || today < firstTermStartDate;
  if (!scheduleLocked) {
    return {
      hasPromotedStudents: true,
      promotedCount: promotedInYear.length,
      lockedCount: 0,
      lockedStudentIds: new Set<string>(),
      locked: false,
      allLocked: false,
      partiallyLocked: false,
      unlockedByOverride: false,
      firstTermStartDate,
      reasonType: 'none',
      reasonBn: '',
      reasonEn: '',
    };
  }

  const reasonType: 'unscheduled' | 'before_first_term' = firstTermStartDate
    ? 'before_first_term'
    : 'unscheduled';

  const reasonBn =
    reasonType === 'unscheduled'
      ? `${formatNumber(year, 'bn')} শিক্ষাবর্ষে উত্তীর্ণ শিক্ষার্থীদের নম্বর বসানো লক আছে — “রুটিন ও আসন পরিকল্পনা” ট্যাবে প্রথম সাময়িক পরীক্ষার তারিখ নির্ধারণ করলে ওই তারিখ থেকে অটো আনলক হবে।`
      : `${formatNumber(year, 'bn')} শিক্ষাবর্ষে উত্তীর্ণ শিক্ষার্থীদের নম্বর বসানো প্রথম সাময়িক পরীক্ষার শুরুর তারিখ (${firstTermStartDate}) পর্যন্ত লক আছে; নির্ধারিত তারিখে অটো আনলক হবে।`;

  const reasonEn =
    reasonType === 'unscheduled'
      ? `Marks entry for promoted students in ${year} is locked until a First Term exam date is set in the Exam Planner — once that date arrives, it unlocks automatically.`
      : `Marks entry for promoted students in ${year} is locked until the First Term start date (${firstTermStartDate}) and will auto-unlock on that date.`;

  if (input.adminOverride) {
    return {
      hasPromotedStudents: true,
      promotedCount: promotedInYear.length,
      lockedCount: 0,
      lockedStudentIds: new Set<string>(),
      locked: false,
      allLocked: false,
      partiallyLocked: false,
      unlockedByOverride: true,
      firstTermStartDate,
      reasonType,
      reasonBn,
      reasonEn,
    };
  }

  const lockedIds = new Set(promotedInYear.map((s) => s.id));
  const allLocked =
    input.studentsInCohort.length > 0 && lockedIds.size === input.studentsInCohort.length;

  return {
    hasPromotedStudents: true,
    promotedCount: promotedInYear.length,
    lockedCount: lockedIds.size,
    lockedStudentIds: lockedIds,
    locked: true,
    allLocked,
    partiallyLocked: !allLocked && lockedIds.size > 0,
    unlockedByOverride: false,
    firstTermStartDate,
    reasonType,
    reasonBn,
    reasonEn,
  };
}

/**
 * Resolves which class a student belongs to for fee calculations in `academicYear`.
 * Returns `null` if the student had not joined yet (future year only without prior-year snapshot).
 */
export function studentDuesClassIdForYear(
  student: Pick<
    StudentAdmission,
    'classId' | 'academicYear' | 'admissionDate' | 'promotedFromClassId' | 'promotedFromYear' | 'promotedToYear'
  >,
  academicYear?: string
): string | null {
  if (!academicYear) return student.classId;
  const activeYear = normalizeAcademicYear(academicYear);
  if (student.promotedFromClassId && student.promotedToYear) {
    const promoTo = normalizeAcademicYear(student.promotedToYear);
    if (promoTo > activeYear) {
      if (
        student.promotedFromYear &&
        normalizeAcademicYear(student.promotedFromYear) === activeYear
      ) {
        return student.promotedFromClassId;
      }
      return null;
    }
  }
  const stuYear = student.academicYear
    ? normalizeAcademicYear(student.academicYear, student.admissionDate)
    : '';
  if (stuYear && stuYear > activeYear) {
    return null;
  }
  return student.classId;
}

export interface PriorYearDueItem {
  year: string;
  dueAmount: number;
}

export interface StudentPriorDuesSummary {
  totalPriorDue: number;
  byYear: PriorYearDueItem[];
}

/**
 * Computes strictly isolated unpaid balances from academic years earlier than `currentAcademicYear`.
 */
export function summarizePriorYearDues(input: {
  studentId: string;
  feePayments: FeePayment[];
  currentAcademicYear?: string | null;
}): StudentPriorDuesSummary {
  const currentYear = normalizeAcademicYear(input.currentAcademicYear);
  const priorYears = new Set<string>();
  for (const p of input.feePayments) {
    if (p.studentId !== input.studentId) continue;
    const py = paymentAcademicYear(p);
    if (py && py < currentYear) {
      priorYears.add(py);
    }
  }
  const byYear: PriorYearDueItem[] = [];
  let totalPriorDue = 0;
  for (const year of Array.from(priorYears).sort((a, b) => b.localeCompare(a))) {
    const due = studentDuesTotal(input.studentId, input.feePayments, year);
    if (due > 0) {
      byYear.push({ year, dueAmount: due });
      totalPriorDue += due;
    }
  }
  return { totalPriorDue, byYear };
}

export interface RollbackConflictSummary {
  hasConflicts: boolean;
  affectedStudentIds: string[];
  examResultCount: number;
  feePaymentCount: number;
}

export function findPromotionRollbackConflicts(input: {
  students: StudentAdmission[];
  examResults: ExamResult[];
  feePayments: FeePayment[];
}): RollbackConflictSummary {
  const byStudent = new Map(input.students.map((s) => [s.id, s]));
  const affected = new Set<string>();
  let examResultCount = 0;
  let feePaymentCount = 0;

  for (const r of input.examResults) {
    const stu = byStudent.get(r.studentId);
    if (!stu || !stu.promotedToYear) continue;
    const toYear = normalizeAcademicYear(stu.promotedToYear);
    if (
      normalizeExamYear(r.examYear) === toYear &&
      r.classId === stu.classId &&
      Object.keys(r.marksBySubject || {}).length > 0
    ) {
      examResultCount += 1;
      affected.add(stu.id);
    }
  }

  for (const p of input.feePayments) {
    const stu = byStudent.get(p.studentId);
    if (!stu || !stu.promotedToYear) continue;
    const toYear = normalizeAcademicYear(stu.promotedToYear);
    const py = paymentAcademicYear(p);
    if (py === toYear && p.classId === stu.classId) {
      feePaymentCount += 1;
      affected.add(stu.id);
    }
  }

  return {
    hasConflicts: affected.size > 0,
    affectedStudentIds: Array.from(affected),
    examResultCount,
    feePaymentCount,
  };
}

/**
 * Finds a student's prior-year published annual (or latest published) result for promotion slips & messages.
 */
export function findPriorAnnualResultForPromotedStudent(
  student: Pick<StudentAdmission, 'id' | 'promotedFromClassId' | 'promotedFromYear'>,
  examResults: ExamResult[]
): ExamResult | null {
  const fromYear = student.promotedFromYear
    ? normalizeAcademicYear(student.promotedFromYear)
    : '';
  const candidates = examResults.filter((r) => {
    if (r.studentId !== student.id || !isPublishedResult(r)) return false;
    if (fromYear && normalizeExamYear(r.examYear) !== fromYear) return false;
    if (student.promotedFromClassId && r.classId !== student.promotedFromClassId) return false;
    return true;
  });
  if (candidates.length === 0) return null;
  const annual = candidates.find((r) => resultTerm(r) === 'annual');
  return annual || candidates[0];
}

export function buildCongratulatoryPromotionMessage(input: {
  student: StudentAdmission;
  classes: AcademicClass[];
  madrasaNameBn: string;
  examResults?: ExamResult[];
  lang?: LangMode;
}): { titleBn: string; bodyBn: string } {
  const { student, classes, madrasaNameBn, examResults = [] } = input;
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const fromCls = student.promotedFromClassId ? classMap.get(student.promotedFromClassId) : undefined;
  const toCls = classMap.get(student.classId);
  const toYearBn = student.promotedToYear
    ? formatNumber(student.promotedToYear, 'bn')
    : formatNumber(student.academicYear || '', 'bn');
  const rollBn = formatNumber(student.classRoll ?? '-', 'bn');
  const priorResult = findPriorAnnualResultForPromotedStudent(student, examResults);
  const resultText = priorResult
    ? ` (${formatNumber(priorResult.examYear, 'bn')} বার্ষিক ফলাফল: ${priorResult.letterGrade}, GPA ${priorResult.gpa.toFixed(2)}${priorResult.meritPosition ? `, মেধাক্রম ${formatNumber(priorResult.meritPosition, 'bn')}` : ''})`
    : '';

  return {
    titleBn: `অভিনন্দন! ${toYearBn} শিক্ষাবর্ষে নতুন শ্রেণি ও রোল ঘোষণা`,
    bodyBn:
      `আসসালামু আলাইকুম। আনন্দের সাথে জানানো যাচ্ছে যে, ${student.nameBn}${fromCls ? ` (${fromCls.nameBn})` : ''} ` +
      `সফলভাবে উত্তীর্ণ হয়ে ${toYearBn} শিক্ষাবর্ষে ${toCls?.nameBn || 'পরবর্তী শ্রেণি'}-তে ভর্তি হয়েছে। ` +
      `নতুন শ্রেণির রোল নম্বর: ${rollBn}${resultText}। ` +
      `নতুন শিক্ষাবর্ষের বেতন ও সেশন ফি ৳০ থেকে নতুনভাবে শুরু হবে। — ${madrasaNameBn}`,
  };
}

export function buildMadrasaPromotionNoticeText(input: {
  promotedStudents: StudentAdmission[];
  classes: AcademicClass[];
  madrasaNameBn: string;
  targetYear: string;
}): { titleBn: string; bodyBn: string } {
  const yearBn = formatNumber(input.targetYear, 'bn');
  const classMap = new Map(input.classes.map((c) => [c.id, c]));
  const countsByTarget = new Map<string, number>();
  for (const s of input.promotedStudents) {
    countsByTarget.set(s.classId, (countsByTarget.get(s.classId) || 0) + 1);
  }
  const breakdown = Array.from(countsByTarget.entries())
    .map(([cid, n]) => `${classMap.get(cid)?.nameBn || cid} (${formatNumber(n, 'bn')} জন)`)
    .join(', ');

  return {
    titleBn: `${yearBn} শিক্ষাবর্ষের বার্ষিক উত্তীর্ণ শিক্ষার্থী ও নতুন রোল প্রকাশ`,
    bodyBn:
      `সকল অভিভাবক ও শিক্ষকের অবগতির জন্য জানানো যাচ্ছে যে, ${input.madrasaNameBn}-এর মোট ${formatNumber(input.promotedStudents.length, 'bn')} জন উত্তীর্ণ শিক্ষার্থীর ${yearBn} শিক্ষাবর্ষের নতুন শ্রেণি ও রোল নম্বর নির্ধারিত হয়েছে` +
      `${breakdown ? `: ${breakdown}` : ''}। অভিভাবক পোর্টাল থেকে প্রত্যেক শিক্ষার্থীর নতুন রোল ও উত্তীর্ণ স্লিপ দেখা যাবে।`,
  };
}
