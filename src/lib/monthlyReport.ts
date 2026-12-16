import type {
  AcademicClass,
  AccountEntry,
  FeePayment,
  StudentAdmission,
} from '../types/madrasa';
import { summarizeAccounts } from './accounts';
import { studentDuesTotal } from './guardianMessages';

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
  duesOutstanding: number;
  income: number;
  expense: number;
  balance: number;
  byClass: MonthlyClassRow[];
}

const isActive = (s: StudentAdmission) => s.enrollmentStatus !== 'archived';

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
  for (const payment of input.feePayments) {
    if (!inMonth(payment.dateKey)) continue;
    const amount = Math.round(Number(payment.paidAmount) || 0);
    feeCollected += amount;
    feeCollectedByClass.set(
      payment.classId,
      (feeCollectedByClass.get(payment.classId) || 0) + amount
    );
  }

  const duesByStudent = new Map<string, number>();
  let duesOutstanding = 0;
  for (const student of active) {
    const due = studentDuesTotal(student.id, input.feePayments);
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
    duesOutstanding,
    income: accounts.income,
    expense: accounts.expense,
    balance: accounts.balance,
    byClass,
  };
}
