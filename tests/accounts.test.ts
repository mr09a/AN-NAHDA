import { describe, expect, test } from 'bun:test';
import {
  ACCOUNT_CATEGORIES,
  accountCategoriesFor,
  accountCategoryLabel,
  isDuplicateCategoryName,
  summarizeAccounts,
  voidedAccountEntryIds,
} from '../src/lib/accounts';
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
    category: 'tuition',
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
  test('madrasa heads stay separate; monthly balance reconciles', () => {
    const rows = [
      entry({}),
      entry({ id: 'acct-2', category: 'admission_fee', amount: 500 }),
      entry({ id: 'acct-3', category: 'other_income', amount: 200 }),
      entry({ id: 'acct-4', kind: 'expense', category: 'teacher_salary', amount: 700 }),
      entry({ id: 'acct-5', kind: 'expense', category: 'electricity', amount: 100, dateKey: '2026-11-02' }),
    ];
    const dec = summarizeAccounts(rows, '2026-12');
    expect(dec.income).toBe(1700);
    expect(dec.expense).toBe(700);
    expect(dec.balance).toBe(1000);
    expect(dec.byCategory.tuition).toBe(1000);
    expect(dec.byCategory.admission_fee).toBe(500);
  });

  test('removed heads are not offered; legacy entries still label', () => {
    const offered = ACCOUNT_CATEGORIES.map((c) => c.bn).join(' ');
    for (const removed of ['দান', 'যাকাত', 'সদকা', 'ওয়াকফ', 'সরকারি', 'বই বিক্রি', 'পানি']) {
      expect(offered).not.toContain(removed);
    }
    expect(accountCategoriesFor('income').map((c) => c.key)).toEqual([
      'tuition', 'admission_fee', 'annual_exam_fee', 'term_exam_fee',
      'weekly_exam_fee', 'other_income',
    ]);
    expect(accountCategoryLabel('donation', 'bn')).toContain('পুরোনো খাত');
    expect(accountCategoryLabel('custom:abc', 'bn', 'মসজিদ ফান্ড')).toBe('মসজিদ ফান্ড');
  });

  test('office-added heads appear and duplicates are rejected', () => {
    const custom = [
      { id: 'c1', kind: 'income' as const, nameBn: 'ক্যান্টিন', createdByUid: 'u1', createdAt: null },
    ];
    const options = accountCategoriesFor('income', custom);
    expect(options[options.length - 1]).toMatchObject({ key: 'custom:c1', bn: 'ক্যান্টিন' });
    expect(isDuplicateCategoryName('ক্যান্টিন', 'income', custom)).toBe(true);
    expect(isDuplicateCategoryName('বেতন', 'income', custom)).toBe(true);
    expect(isDuplicateCategoryName('নতুন খাত', 'income', custom)).toBe(false);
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
