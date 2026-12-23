import type {
  AcademicClass,
  AccountEntry,
  FeePayment,
  StudentAdmission,
} from '../types/madrasa';
import { cappedWaiverAmount } from './feeLedger';
import { expectedMonthlyFeeByStudentId } from './dues';
import { summarizeAccounts } from './accounts';
import { studentDuesTotal } from './guardianMessages';

/**
 * Monthly office report (মাসিক রিপোর্ট). Pure aggregation over records
 * the office already loaded: new admissions in the month, current
 * students, fee cash collected in the month, fee waivers, total dues still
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
  feeIncome: number;
  otherIncome: number;
  feeWaiver: number;
  duesOutstanding: number;
  income: number;
  expense: number;
  balance: number;
  byClass: MonthlyClassRow[];
}

const isActive = (s: StudentAdmission) =>
  s.enrollmentStatus !== 'archived' &&
  s.enrollmentStatus !== 'dropped' &&
  s.enrollmentStatus !== 'transferred';

export function buildMonthlyReport(input: {
  monthKey: string; // YYYY-MM
  academicYear?: string;
  students: StudentAdmission[];
  classes: AcademicClass[];
  feePayments: FeePayment[];
  accountEntries: AccountEntry[];
}): MonthlyReport {
  const { monthKey } = input;
  const targetYear =
    input.academicYear || (/^\d{4}/.test(monthKey) ? monthKey.slice(0, 4) : undefined);
  const active = input.students.filter(isActive);
  const activeIds = new Set(active.map((s) => s.id));
  const inMonth = (dateKey?: string) => !!dateKey && dateKey.startsWith(monthKey);

  const feeCollectedByClass = new Map<string, number>();
  let feeCollected = 0;
  let feeWaiver = 0;
  for (const payment of input.feePayments) {
    if (!inMonth(payment.dateKey)) continue;
    const amount = Math.round(Number(payment.paidAmount) || 0);
    const waiver =
      payment.expectedAmount > 0
        ? cappedWaiverAmount(payment.waiverAmount || 0, payment.expectedAmount)
        : Math.max(0, Math.round(Number(payment.waiverAmount) || 0));
    feeCollected += amount;
    feeWaiver += waiver;
    feeCollectedByClass.set(
      payment.classId,
      (feeCollectedByClass.get(payment.classId) || 0) + amount
    );
  }

  const duesByStudent = new Map<string, number>();
  let duesOutstanding = 0;
  const isMonthKey = /^\d{4}-\d{2}$/.test(monthKey);
  const expectedByStudentId = expectedMonthlyFeeByStudentId(active, input.classes);
  for (const student of active) {
    const monthlyFee = isMonthKey ? expectedByStudentId.get(student.id) || 0 : 0;
    const due =
      isMonthKey && monthlyFee > 0
        ? studentDuesTotal(student.id, input.feePayments, {
            periodKey: monthKey,
            expectedAmount: monthlyFee,
            academicYear: targetYear,
          })
        : studentDuesTotal(student.id, input.feePayments, targetYear);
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

  const otherIncome = Math.round(accounts.income);
  const totalIncome = feeCollected + otherIncome;

  return {
    monthKey,
    newAdmissions: active.filter((s) => inMonth(s.admissionDate)).length,
    totalStudents: activeIds.size,
    feeCollected,
    feeIncome: feeCollected,
    otherIncome,
    feeWaiver,
    duesOutstanding,
    income: totalIncome,
    expense: accounts.expense,
    balance: totalIncome - accounts.expense,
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
  academicYear?: string;
  students: StudentAdmission[];
  classes: AcademicClass[];
  feePayments: FeePayment[];
  accountEntries: AccountEntry[];
}): PeriodReport {
  const { periodMode, periodKey } = input;
  const targetYear =
    input.academicYear || (/^\d{4}/.test(periodKey) ? periodKey.slice(0, 4) : undefined);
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
    const waiver =
      payment.expectedAmount > 0
        ? cappedWaiverAmount(payment.waiverAmount || 0, payment.expectedAmount)
        : Math.max(0, Math.round(Number(payment.waiverAmount) || 0));
    feeCollected += amount;
    feeWaiver += waiver;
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

  const duesByStudent = new Map<string, number>();
  const dueStudents: DueStudentRow[] = [];
  let duesOutstanding = 0;
  const monthForDue =
    periodMode === 'month' && /^\d{4}-\d{2}$/.test(periodKey)
      ? periodKey
      : periodMode === 'day' && /^\d{4}-\d{2}-\d{2}$/.test(periodKey)
        ? periodKey.slice(0, 7)
        : null;

  const expectedByStudentId = expectedMonthlyFeeByStudentId(active, input.classes);
  for (const student of active) {
    const monthlyFee = monthForDue ? expectedByStudentId.get(student.id) || 0 : 0;
    const due =
      monthForDue && monthlyFee > 0
        ? studentDuesTotal(student.id, input.feePayments, {
            periodKey: monthForDue,
            expectedAmount: monthlyFee,
            academicYear: targetYear,
          })
        : studentDuesTotal(student.id, input.feePayments, targetYear);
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

  const otherIncome = Math.round(accounts.income);
  const totalIncome = feeCollected + otherIncome;

  return {
    periodMode,
    periodKey,
    monthKey: periodKey,
    newAdmissions: active.filter((s) => matchesPeriod(s.admissionDate)).length,
    totalStudents: active.length,
    feeCollected,
    feeIncome: feeCollected,
    otherIncome,
    feeWaiver,
    duesOutstanding,
    income: totalIncome,
    expense: accounts.expense,
    balance: totalIncome - accounts.expense,
    byClass,
    dueStudents,
    receipts,
  };
}

