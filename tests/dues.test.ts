import { describe, expect, test } from 'bun:test';
import {
  summarizeCurrentMonthDues,
  summarizeOutstandingDues,
} from '../src/lib/dues';
import type {
  AcademicClass,
  FeePayment,
  StudentAdmission,
} from '../src/types/madrasa';

const classes = [
  {
    id: 'class-6',
    nameBn: 'ষষ্ঠ',
    nameEn: 'Six',
    order: 6,
    level: 'dakhil',
    monthlyFee: 1000,
    admissionFee: 1000,
    sessionFee: 500,
    developmentFee: 500,
    examFee: 650,
  },
] as AcademicClass[];

const student = (extra: Partial<StudentAdmission>): StudentAdmission =>
  ({
    id: 's1',
    nameBn: 'শিক্ষার্থী',
    classId: 'class-6',
    enrollmentStatus: 'active',
    guardianPhone: '01700000001',
    guardianName: 'অভিভাবক ১',
    ...extra,
  }) as StudentAdmission;

const payment = (extra: Partial<FeePayment>): FeePayment =>
  ({
    id: 'p1',
    studentId: 's1',
    classId: 'class-6',
    feeType: 'monthly',
    periodKey: '2026-12',
    expectedAmount: 1000,
    paidAmount: 0,
    waiverAmount: 0,
    dateKey: '2026-12-10',
    createdAt: null,
    ...extra,
  }) as FeePayment;

describe('one dues rule everywhere', () => {
  test('dashboard total includes the current month for a student who never paid', () => {
    // Regression: dashboard read ৳0 while the fees page showed the
    // current-month due, because only recorded ledger dues were summed.
    const summary = summarizeOutstandingDues({
      students: [student({}), student({ id: 's2', guardianPhone: '01700000002', guardianName: 'অভিভাবক ২' })],
      classes,
      feePayments: [],
      periodKey: '2026-12',
      academicYear: '2026',
    });
    expect(summary.totalDue).toBe(2000);
    expect(summary.dueCount).toBe(2);
  });

  test('fee 1000, waiver 200, cash 800 -> due 0 and collected is cash only', () => {
    const input = {
      students: [student({})],
      classes,
      feePayments: [payment({ paidAmount: 800, waiverAmount: 200 })],
      periodKey: '2026-12',
      academicYear: '2026',
    };
    expect(summarizeOutstandingDues(input).totalDue).toBe(0);
    const month = summarizeCurrentMonthDues(input);
    expect(month.totalDue).toBe(0);
    expect(month.collectedTotal).toBe(800);
    expect(month.paidCount).toBe(1);
    expect(month.dueCount).toBe(0);
  });

  test("one student's advance never covers another student's due", () => {
    const month = summarizeCurrentMonthDues({
      students: [
        student({}),
        student({ id: 's2', guardianPhone: '01700000002', guardianName: 'অভিভাবক ২' }),
      ],
      classes,
      feePayments: [
        // s1 overpaid December by 1000; s2 paid nothing.
        payment({ id: 'p1', studentId: 's1', paidAmount: 2000 }),
      ],
      periodKey: '2026-12',
      academicYear: '2026',
    });
    expect(month.byStudentId.get('s1')).toBe(0);
    expect(month.byStudentId.get('s2')).toBe(1000);
    expect(month.totalDue).toBe(1000);
    expect(month.dueCount).toBe(1);
  });

  test("earlier month's advance offsets the same student's current due", () => {
    const input = {
      students: [student({})],
      classes,
      feePayments: [
        payment({
          id: 'nov',
          periodKey: '2026-11',
          dateKey: '2026-11-10',
          paidAmount: 1400,
        }),
      ],
      periodKey: '2026-12',
      academicYear: '2026',
    };
    expect(summarizeCurrentMonthDues(input).totalDue).toBe(600);
    expect(summarizeOutstandingDues(input).totalDue).toBe(600);
  });

  test('recorded earlier dues add to the current month in the total', () => {
    const summary = summarizeOutstandingDues({
      students: [student({})],
      classes,
      feePayments: [
        payment({
          id: 'nov',
          periodKey: '2026-11',
          dateKey: '2026-11-10',
          paidAmount: 400,
        }),
      ],
      periodKey: '2026-12',
      academicYear: '2026',
    });
    // November 600 due + December 1000 due.
    expect(summary.totalDue).toBe(1600);
    expect(summary.dueCount).toBe(1);
  });

  test('archived students are excluded from dues totals', () => {
    const summary = summarizeOutstandingDues({
      students: [student({ enrollmentStatus: 'archived' })],
      classes,
      feePayments: [],
      periodKey: '2026-12',
      academicYear: '2026',
    });
    expect(summary.totalDue).toBe(0);
    expect(summary.dueCount).toBe(0);
  });
});
