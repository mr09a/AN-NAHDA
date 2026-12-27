import type { AcademicClass, FeePayment, StudentAdmission } from '../types/madrasa';
import { normalizeAcademicYear } from './enrollmentHistory';
import { paymentAcademicYear } from './feeLedger';
import { studentDuesTotal, studentMonthlyDueNet } from './guardianMessages';
import { getClassFeeRates, resolveSiblingFeePlan } from './i18n';
import { studentDuesClassIdForYear } from './promotionLifecycle';

/**
 * One dues rule for every screen (dashboard card, fees page, dues list,
 * monthly report, guardian reminder, guardian dashboard):
 *
 *   due = fee - waiver/discount - cash paid
 *
 * A waiver is never cash collected. A student with no ledger entry for
 * the current month still owes that month's fee. One student's advance
 * never covers another student's due, and an earlier month's unspent
 * advance offsets the same student's later monthly due.
 */

export const isDuesActiveStudent = (
  s: StudentAdmission,
  academicYear?: string
): boolean => {
  if (
    s.enrollmentStatus === 'archived' ||
    s.enrollmentStatus === 'dropped' ||
    s.enrollmentStatus === 'transferred'
  ) {
    return false;
  }
  if (academicYear && studentDuesClassIdForYear(s, academicYear) === null) {
    return false;
  }
  return true;
};

/**
 * Current monthly fee expected from each student, sibling-adjusted the
 * same way the fees page charges it.
 */
export function expectedMonthlyFeeByStudentId(
  students: StudentAdmission[],
  classes: AcademicClass[],
  academicYear?: string
): Map<string, number> {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const siblingPlan = resolveSiblingFeePlan(students, classes);
  const map = new Map<string, number>();
  for (const student of students) {
    const classId = academicYear
      ? studentDuesClassIdForYear(student, academicYear)
      : student.classId;
    if (!classId) {
      map.set(student.id, 0);
      continue;
    }
    const base = getClassFeeRates(classMap.get(classId)).monthlyFee;
    const factor = siblingPlan.byStudentId.get(student.id)?.feeFactor ?? 1;
    map.set(student.id, Math.round(base * factor));
  }
  return map;
}

export interface DuesSummary {
  totalDue: number;
  dueCount: number;
  byStudentId: Map<string, number>;
}

/**
 * Total outstanding dues: every recorded period in the academic year
 * plus the current month's fee for students who have not paid it yet.
 * This is the figure the dashboard "মোট বকেয়া" card must show, so it
 * can never read ৳0 while the fees page shows a current-month due.
 */
export function summarizeOutstandingDues(input: {
  students: StudentAdmission[];
  classes: AcademicClass[];
  feePayments: FeePayment[];
  /** Current month, YYYY-MM. */
  periodKey: string;
  academicYear?: string;
}): DuesSummary {
  const expectedByStudentId = expectedMonthlyFeeByStudentId(
    input.students,
    input.classes,
    input.academicYear
  );
  const byStudentId = new Map<string, number>();
  let totalDue = 0;
  let dueCount = 0;
  for (const student of input.students) {
    if (!isDuesActiveStudent(student, input.academicYear)) continue;
    const due = studentDuesTotal(student.id, input.feePayments, {
      periodKey: input.periodKey,
      expectedAmount: expectedByStudentId.get(student.id) || 0,
      academicYear: input.academicYear,
    });
    byStudentId.set(student.id, due);
    totalDue += due;
    if (due > 0) dueCount += 1;
  }
  return { totalDue, dueCount, byStudentId };
}

export interface CurrentMonthDuesSummary extends DuesSummary {
  paidCount: number;
  expectedTotal: number;
  /** Cash actually collected for the month; waivers never count here. */
  collectedTotal: number;
}

/**
 * Current month only, net per student: fee - waiver - cash paid -
 * earlier unspent advance. Summing per student (never netting the
 * class total) keeps one student's advance from hiding another's due.
 */
export function summarizeCurrentMonthDues(input: {
  students: StudentAdmission[];
  classes: AcademicClass[];
  feePayments: FeePayment[];
  /** Current month, YYYY-MM. */
  periodKey: string;
  academicYear?: string;
}): CurrentMonthDuesSummary {
  const cleanYear = input.academicYear ? normalizeAcademicYear(input.academicYear) : '';
  const expectedByStudentId = expectedMonthlyFeeByStudentId(
    input.students,
    input.classes,
    input.academicYear
  );
  const byStudentId = new Map<string, number>();
  let totalDue = 0;
  let dueCount = 0;
  let paidCount = 0;
  let expectedTotal = 0;
  let collectedTotal = 0;
  for (const student of input.students) {
    if (!isDuesActiveStudent(student, input.academicYear)) continue;
    const expected = expectedByStudentId.get(student.id) || 0;
    expectedTotal += expected;
    const due = studentMonthlyDueNet(
      student.id,
      input.feePayments,
      input.periodKey,
      expected,
      input.academicYear
    );
    byStudentId.set(student.id, due);
    totalDue += due;
    if (due > 0) dueCount += 1;
    else paidCount += 1;
    for (const payment of input.feePayments) {
      if (cleanYear) {
        const py = paymentAcademicYear(payment);
        if (py && py !== cleanYear) continue;
      }
      if (
        payment.studentId === student.id &&
        payment.feeType === 'monthly' &&
        payment.periodKey === input.periodKey
      ) {
        collectedTotal += Math.round(Number(payment.paidAmount) || 0);
      }
    }
  }
  return { totalDue, dueCount, paidCount, expectedTotal, collectedTotal, byStudentId };
}
