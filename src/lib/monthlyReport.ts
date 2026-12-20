import type {
  AcademicClass,
  AccountEntry,
  FeePayment,
  StudentAdmission,
} from '../types/madrasa';
import { summarizeAccounts } from './accounts';
import { studentDuesTotal, type CurrentMonthDue } from './guardianMessages';
import { getClassFeeRates, resolveSiblingFeePlan } from './i18n';

/**
 * Monthly office report (মাসিক রিপোর্ট). Pure aggregation over records
 * the office already loaded: new admissions in the month, current
 * students, fee cash collected in the month, total recorded dues still
 * outstanding, and the income/expense balance for the month.
 */

export interface MonthlyClassRow {
  classId: string;
  students: number;
  newAdmissions: number;
  feeCollected: number;
  dues: number;
}

export interface MonthlyReport {
  monthKey: string;
  newAdmissions: number;
  totalStudents: number;
  feeCollected: number;
  /** Waivers/discounts granted in the period — never counted as collected cash. */
  feeWaiver: number;
  duesOutstanding: number;
  income: number;
  expense: number;
  balance: number;
  byClass: MonthlyClassRow[];
}

const isActive = (s: StudentAdmission) => s.enrollmentStatus !== 'archived';

/**
 * Current-month fee per student (class rate, sibling factor applied) so
 * a student with no ledger entry for the report month still shows that
 * month's fee as due instead of vanishing from the dues list.
 */
function currentMonthDueByStudent(
  monthKey: string,
  students: StudentAdmission[],
  classes: AcademicClass[]
): Map<string, CurrentMonthDue> {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const siblingPlan = resolveSiblingFeePlan(students, classes);
  const map = new Map<string, CurrentMonthDue>();
  for (const student of students) {
    const base = getClassFeeRates(classMap.get(student.classId)).monthlyFee;
    const factor = siblingPlan.byStudentId.get(student.id)?.feeFactor ?? 1;
    const expectedAmount = Math.round(base * factor);
    if (expectedAmount > 0) map.set(student.id, { periodKey: monthKey, expectedAmount });
  }
  return map;
}

export function buildMonthlyReport(input: {
  monthKey: string; // YYYY-MM
  students: StudentAdmission[];
  classes: AcademicClass[];
  feePayments: FeePayment[];
  accountEntries: AccountEntry[];
}): MonthlyReport {
  const { monthKey } = input;
  const active = input.students.filter(isActive);
  const activeIds = new Set(active.map((s) => s.id));
  const inMonth = (dateKey?: string) => !!dateKey && dateKey.startsWith(monthKey);

  const feeCollectedByClass = new Map<string, number>();
  let feeCollected = 0;
  let feeWaiver = 0;
  for (const payment of input.feePayments) {
    if (!inMonth(payment.dateKey)) continue;
    const amount = Math.round(Number(payment.paidAmount) || 0);
    feeCollected += amount;
    feeWaiver += Math.max(0, Math.round(Number(payment.waiverAmount) || 0));
    feeCollectedByClass.set(
      payment.classId,
      (feeCollectedByClass.get(payment.classId) || 0) + amount
    );
  }

  const currentMonthDues = currentMonthDueByStudent(monthKey, active, input.classes);
  const duesByStudent = new Map<string, number>();
  let duesOutstanding = 0;
  for (const student of active) {
    const due = studentDuesTotal(student.id, input.feePayments, currentMonthDues.get(student.id));
    duesByStudent.set(student.id, due);
    duesOutstanding += due;
  }

  const accounts = summarizeAccounts(input.accountEntries, monthKey);

  const byClass: MonthlyClassRow[] = [...input.classes]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((cls) => {
      const rows = active.filter((s) => s.classId === cls.id);
      return {
        classId: cls.id,
        students: rows.length,
        newAdmissions: rows.filter((s) => inMonth(s.admissionDate)).length,
        feeCollected: feeCollectedByClass.get(cls.id) || 0,
        dues: rows.reduce((sum, s) => sum + (duesByStudent.get(s.id) || 0), 0),
      };
    })
    .filter((row) => row.students > 0 || row.feeCollected !== 0 || row.dues > 0);

  return {
    monthKey,
    newAdmissions: active.filter((s) => inMonth(s.admissionDate)).length,
    totalStudents: activeIds.size,
    feeCollected,
    feeWaiver,
    duesOutstanding,
    income: accounts.income,
    expense: accounts.expense,
    balance: accounts.balance,
    byClass,
  };
}

export type ReportPeriodMode = 'day' | 'month' | 'year';

export interface DueStudentRow {
  studentId: string;
  nameBn: string;
  nameEn: string;
  classId: string;
  classRoll?: number;
  guardianPhone?: string;
  dueAmount: number;
}

export interface PeriodReport extends MonthlyReport {
  periodMode: ReportPeriodMode;
  periodKey: string;
  dueStudents: DueStudentRow[];
  receipts: FeePayment[];
}

export function buildPeriodReport(input: {
  periodMode: ReportPeriodMode;
  periodKey: string; // YYYY-MM-DD | YYYY-MM | YYYY
  students: StudentAdmission[];
  classes: AcademicClass[];
  feePayments: FeePayment[];
  accountEntries: AccountEntry[];
}): PeriodReport {
  const { periodMode, periodKey } = input;
  const active = input.students.filter(isActive);
  const matchesPeriod = (dateKey?: string) => {
    if (!dateKey || !periodKey) return false;
    if (periodMode === 'day') return dateKey === periodKey;
    return dateKey.startsWith(periodKey);
  };

  const feeCollectedByClass = new Map<string, number>();
  const receipts: FeePayment[] = [];
  let feeCollected = 0;
  let feeWaiver = 0;

  for (const payment of input.feePayments) {
    if (!matchesPeriod(payment.dateKey)) continue;
    const amount = Math.round(Number(payment.paidAmount) || 0);
    feeCollected += amount;
    feeWaiver += Math.max(0, Math.round(Number(payment.waiverAmount) || 0));
    feeCollectedByClass.set(
      payment.classId,
      (feeCollectedByClass.get(payment.classId) || 0) + amount
    );
    receipts.push(payment);
  }

  receipts.sort((a, b) => {
    const dateDiff = (b.dateKey || '').localeCompare(a.dateKey || '');
    if (dateDiff !== 0) return dateDiff;
    return (b.receiptNumber || 0) - (a.receiptNumber || 0);
  });

  // Day/month reports carry that month's fee as due when no entry exists
  // yet; a year report invents no single month.
  const reportMonthKey = periodMode === 'year' ? null : periodKey.slice(0, 7);
  const currentMonthDues = reportMonthKey
    ? currentMonthDueByStudent(reportMonthKey, active, input.classes)
    : new Map<string, CurrentMonthDue>();
  const duesByStudent = new Map<string, number>();
  const dueStudents: DueStudentRow[] = [];
  let duesOutstanding = 0;

  for (const student of active) {
    const due = studentDuesTotal(student.id, input.feePayments, currentMonthDues.get(student.id));
    duesByStudent.set(student.id, due);
    duesOutstanding += due;
    if (due > 0) {
      dueStudents.push({
        studentId: student.id,
        nameBn: student.nameBn,
        nameEn: student.nameEn || student.nameBn,
        classId: student.classId,
        classRoll: student.classRoll,
        guardianPhone: student.guardianPhone,
        dueAmount: due,
      });
    }
  }

  dueStudents.sort((a, b) => b.dueAmount - a.dueAmount || a.nameBn.localeCompare(b.nameBn, 'bn'));

  const accounts = summarizeAccounts(input.accountEntries, periodKey);

  const byClass: MonthlyClassRow[] = [...input.classes]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((cls) => {
      const rows = active.filter((s) => s.classId === cls.id);
      return {
        classId: cls.id,
        students: rows.length,
        newAdmissions: rows.filter((s) => matchesPeriod(s.admissionDate)).length,
        feeCollected: feeCollectedByClass.get(cls.id) || 0,
        dues: rows.reduce((sum, s) => sum + (duesByStudent.get(s.id) || 0), 0),
      };
    })
    .filter((row) => row.students > 0 || row.feeCollected !== 0 || row.dues > 0);

  return {
    periodMode,
    periodKey,
    monthKey: periodKey,
    newAdmissions: active.filter((s) => matchesPeriod(s.admissionDate)).length,
    totalStudents: active.length,
    feeCollected,
    feeWaiver,
    duesOutstanding,
    income: accounts.income,
    expense: accounts.expense,
    balance: accounts.balance,
    byClass,
    dueStudents,
    receipts,
  };
}

