import { describe, expect, test } from 'bun:test';
import { buildMonthlyReport, buildPeriodReport } from '../src/lib/monthlyReport';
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
    receiptNumber: 1,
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
    expect(report.otherIncome).toBe(5000);
    expect(report.duesOutstanding).toBe(400);
    expect(report.income).toBe(6600);
    expect(report.expense).toBe(800);
    expect(report.balance).toBe(5800);
    expect(report.byClass).toEqual([
      { classId: 'class-5', students: 2, newAdmissions: 1, feeCollected: 1600, dues: 400 },
    ]);
  });

  test('period report filters day and year, sorts dues descending and receipts newest first', () => {
    const classes = [
      { id: 'class-5', nameBn: 'পঞ্চম', nameEn: 'Five', order: 5 },
      { id: 'class-6', nameBn: 'ষষ্ঠ', nameEn: 'Six', order: 6 },
    ] as AcademicClass[];
    const students = [
      student({ id: 's1', nameBn: 'করিম', classId: 'class-5', admissionDate: '2026-12-10' }),
      student({ id: 's2', nameBn: 'রহিম', classId: 'class-6', admissionDate: '2026-02-01' }),
    ];
    const feePayments = [
      payment({ id: 'p1', studentId: 's1', classId: 'class-5', dateKey: '2026-12-10', paidAmount: 600, receiptNumber: 11 }),
      payment({ id: 'p2', studentId: 's2', classId: 'class-6', dateKey: '2026-12-10', expectedAmount: 1200, paidAmount: 200, receiptNumber: 12 }),
      payment({ id: 'p3', studentId: 's2', classId: 'class-6', dateKey: '2026-05-04', periodKey: '2026-05', expectedAmount: 1000, paidAmount: 1000, receiptNumber: 3 }),
      payment({ id: 'p4', studentId: 's1', classId: 'class-5', dateKey: '2025-12-10', periodKey: '2025-12', expectedAmount: 1000, paidAmount: 1000, receiptNumber: 1 }),
    ];
    const accountEntries = [
      account({ id: 'a1', dateKey: '2026-12-10', amount: 800 }),
      account({ id: 'a2', dateKey: '2026-05-04', amount: 1000 }),
      account({ id: 'a3', dateKey: '2025-05-04', amount: 5000 }),
    ];

    const daily = buildPeriodReport({
      periodMode: 'day',
      periodKey: '2026-12-10',
      students,
      classes,
      feePayments,
      accountEntries,
    });
    expect(daily.feeCollected).toBe(800);
    expect(daily.otherIncome).toBe(800);
    expect(daily.income).toBe(1600);
    expect(daily.newAdmissions).toBe(1);
    expect(daily.receipts.map((r) => r.receiptNumber)).toEqual([12, 11]);
    expect(daily.dueStudents.map((d) => [d.studentId, d.dueAmount])).toEqual([
      ['s2', 1000],
      ['s1', 400],
    ]);

    const annual = buildPeriodReport({
      periodMode: 'year',
      periodKey: '2026',
      students,
      classes,
      feePayments,
      accountEntries,
    });
    expect(annual.feeCollected).toBe(1800);
    expect(annual.otherIncome).toBe(1800);
    expect(annual.income).toBe(3600);
    expect(annual.newAdmissions).toBe(2);
    expect(annual.receipts.length).toBe(3);

    const nextYearReport = buildPeriodReport({
      periodMode: 'year',
      periodKey: '2027',
      students,
      classes,
      feePayments,
      accountEntries,
    });
    expect(nextYearReport.duesOutstanding).toBe(0);
    expect(nextYearReport.dueStudents).toHaveLength(0);
  });

  test('waiver is reported separately and never counted as collected cash', () => {
    // Fee 1000, waiver 200, cash paid 800 -> collected 800, waiver 200, due 0.
    const report = buildMonthlyReport({
      monthKey: '2026-12',
      students: [student({})],
      classes: [{ id: 'class-5', nameBn: 'পঞ্চম', nameEn: 'Five', order: 5 }] as AcademicClass[],
      feePayments: [payment({ paidAmount: 800, waiverAmount: 200 })],
      accountEntries: [],
    });
    expect(report.feeCollected).toBe(800);
    expect(report.feeWaiver).toBe(200);
    expect(report.duesOutstanding).toBe(0);
  });
});

describe('report dues include current month with no entry', () => {
  const classes = [
    {
      id: 'class-5',
      nameBn: 'পঞ্চম',
      nameEn: 'Five',
      order: 5,
      level: 'ebtedayee',
      monthlyFee: 1000,
      admissionFee: 1000,
      sessionFee: 500,
      developmentFee: 500,
      examFee: 450,
    },
  ] as AcademicClass[];

  test('monthly report: never-paid student shows the month fee as due', () => {
    const report = buildMonthlyReport({
      monthKey: '2026-12',
      students: [student({ id: 's1' }), student({ id: 's2' })],
      classes,
      feePayments: [payment({ studentId: 's1', paidAmount: 1000 })],
      accountEntries: [],
    });
    // s1 paid in full, s2 has no entry at all -> 1000 due, not 0.
    expect(report.duesOutstanding).toBe(1000);
    expect(report.byClass[0].dues).toBe(1000);
  });

  test('period dues list includes the never-paid student, advance netted', () => {
    const report = buildPeriodReport({
      periodMode: 'month',
      periodKey: '2026-12',
      students: [student({ id: 's1', nameBn: 'করিম' }), student({ id: 's2', nameBn: 'রহিম' })],
      classes,
      feePayments: [
        // s2 overpaid November by 400 -> December due 1000-400=600.
        payment({ id: 'p9', studentId: 's2', periodKey: '2026-11', dateKey: '2026-11-10', paidAmount: 1400 }),
      ],
      accountEntries: [],
    });
    expect(report.dueStudents.map((d) => [d.studentId, d.dueAmount])).toEqual([
      ['s1', 1000],
      ['s2', 600],
    ]);
  });
});
