import { describe, expect, test } from 'bun:test';
import { summarizeAccounts, voidedAccountEntryIds } from '../src/lib/accounts';
import { duesReminderPlan } from '../src/lib/guardianMessages';
import type {
  AccountEntry,
  FeePayment,
  GuardianMessage,
  StudentAdmission,
} from '../src/types/madrasa';

const entry = (extra: Partial<AccountEntry>): AccountEntry =>
  ({
    id: 'acct-1',
    entryType: 'entry',
    kind: 'income',
    category: 'donation',
    amount: 1000,
    dateKey: '2026-12-05',
    method: 'cash',
    notes: '',
    recordedByUid: 'admin-uid',
    recordedByName: 'অফিস',
    createdAt: null,
    ...extra,
  }) as AccountEntry;

describe('madrasa income & expense', () => {
  test('donation and zakat stay separate; monthly balance reconciles', () => {
    const rows = [
      entry({}),
      entry({ id: 'acct-2', category: 'zakat', amount: 500 }),
      entry({ id: 'acct-3', category: 'other_income', amount: 200 }),
      entry({ id: 'acct-4', kind: 'expense', category: 'salary', amount: 700 }),
      entry({ id: 'acct-5', kind: 'expense', category: 'food', amount: 100, dateKey: '2026-11-02' }),
    ];
    const dec = summarizeAccounts(rows, '2026-12');
    expect(dec.income).toBe(1700);
    expect(dec.expense).toBe(700);
    expect(dec.balance).toBe(1000);
    expect(dec.byCategory.donation).toBe(1000);
    expect(dec.byCategory.zakat).toBe(500);
  });

  test('void cancels its original exactly', () => {
    const rows = [
      entry({}),
      entry({
        id: 'acct-void-1',
        entryType: 'void',
        originalEntryId: 'acct-1',
        reason: 'ভুল পরিমাণ',
        dateKey: '2026-12-06',
      }),
    ];
    expect(voidedAccountEntryIds(rows).has('acct-1')).toBe(true);
    const summary = summarizeAccounts(rows, '2026-12');
    expect(summary.income).toBe(0);
    expect(summary.balance).toBe(0);
  });
});

describe('one-click dues reminder', () => {
  const student = (id: string, classId = 'class-5'): StudentAdmission =>
    ({ id, nameBn: id, classId, enrollmentStatus: 'active' }) as StudentAdmission;
  const payment = (studentId: string): FeePayment =>
    ({
      id: `pay-${studentId}`,
      studentId,
      classId: 'class-5',
      feeType: 'monthly',
      periodKey: '2026-12',
      expectedAmount: 1200,
      paidAmount: 200,
      waiverAmount: 0,
      createdAt: null,
    }) as FeePayment;

  test('skips students already reminded today and scopes by class', () => {
    const messages = [
      {
        id: 'msg-1',
        studentId: 'student-1',
        type: 'dues',
        dateKey: '2026-12-16',
      } as GuardianMessage,
    ];
    const plan = duesReminderPlan({
      students: [student('student-1'), student('student-2'), student('student-3', 'class-6')],
      feePayments: [payment('student-1'), payment('student-2'), payment('student-3')],
      messages,
      dateKey: '2026-12-16',
      classId: 'class-5',
    });
    expect(plan.recipients.map((r) => r.student.id)).toEqual(['student-2']);
    expect(plan.alreadyRemindedToday.map((s) => s.id)).toEqual(['student-1']);
    expect(plan.totalDues).toBe(2000);
    expect(plan.recipients[0].bodyBn).toContain('১,০০০');
  });
});
