import { describe, expect, test } from 'bun:test';
import { buildMonthlyReport } from '../src/lib/monthlyReport';
import type {
  AcademicClass,
  AccountEntry,
  FeePayment,
  StudentAdmission,
} from '../src/types/madrasa';

const student = (extra: Partial<StudentAdmission>): StudentAdmission =>
  ({
    id: 's1',
    nameBn: 'শিক্ষার্থী',
    classId: 'class-5',
    admissionDate: '2026-12-03',
    enrollmentStatus: 'active',
    ...extra,
  }) as StudentAdmission;

const payment = (extra: Partial<FeePayment>): FeePayment =>
  ({
    id: 'p1',
    studentId: 's1',
    classId: 'class-5',
    feeType: 'monthly',
    periodKey: '2026-12',
    expectedAmount: 1000,
    paidAmount: 600,
    waiverAmount: 0,
    dateKey: '2026-12-10',
    createdAt: null,
    ...extra,
  }) as FeePayment;

const account = (extra: Partial<AccountEntry>): AccountEntry =>
  ({
    id: 'a1',
    entryType: 'entry',
    kind: 'income',
    category: 'tuition',
    amount: 5000,
    dateKey: '2026-12-05',
    method: 'cash',
    notes: '',
    recordedByUid: 'u1',
    recordedByName: 'অফিস',
    createdAt: null,
    ...extra,
  }) as AccountEntry;

describe('monthly report', () => {
  test('admissions, collection, dues and balance for the month', () => {
    const report = buildMonthlyReport({
      monthKey: '2026-12',
      students: [
        student({}),
        student({ id: 's2', admissionDate: '2026-01-05' }),
        student({ id: 's3', classId: 'class-6', enrollmentStatus: 'archived' }),
      ],
      classes: [
        { id: 'class-5', nameBn: 'পঞ্চম', nameEn: 'Five', order: 5 },
        { id: 'class-6', nameBn: 'ষষ্ঠ', nameEn: 'Six', order: 6 },
      ] as AcademicClass[],
      feePayments: [
        payment({}),
        payment({ id: 'p2', studentId: 's2', paidAmount: 1000 }),
        payment({ id: 'p3', studentId: 's2', dateKey: '2026-11-10', periodKey: '2026-11', paidAmount: 1000 }),
      ],
      accountEntries: [
        account({}),
        account({ id: 'a2', kind: 'expense', category: 'electricity', amount: 800 }),
        account({ id: 'a3', amount: 999, dateKey: '2026-11-05' }),
      ],
    });
    expect(report.newAdmissions).toBe(1);
    expect(report.totalStudents).toBe(2);
    expect(report.feeCollected).toBe(1600);
    expect(report.duesOutstanding).toBe(400);
    expect(report.income).toBe(5000);
    expect(report.expense).toBe(800);
    expect(report.balance).toBe(4200);
    expect(report.byClass).toEqual([
      { classId: 'class-5', students: 2, newAdmissions: 1, feeCollected: 1600, dues: 400 },
    ]);
  });
});
