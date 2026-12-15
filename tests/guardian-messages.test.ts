import { describe, expect, test } from 'bun:test';
import {
  guardianMessageTemplate,
  latestPublishedResult,
  resolveGuardianMessageRecipients,
  studentDuesTotal,
  unreadGuardianMessageCount,
} from '../src/lib/guardianMessages';
import type {
  ExamResult,
  FeePayment,
  GuardianMessage,
  StudentAdmission,
} from '../src/types/madrasa';

const student = (id: string, nameBn: string): StudentAdmission =>
  ({ id, nameBn, classId: 'class-5' }) as StudentAdmission;

const payment = (extra: Partial<FeePayment>): FeePayment =>
  ({
    id: 'pay-1',
    studentId: 'student-1',
    classId: 'class-5',
    feeType: 'monthly',
    periodKey: '2026-12',
    expectedAmount: 1200,
    paidAmount: 500,
    waiverAmount: 0,
    createdAt: null,
    ...extra,
  }) as FeePayment;

const result = (extra: Partial<ExamResult>): ExamResult =>
  ({
    id: '2026_annual_student-1',
    examYear: '2026',
    term: 'annual',
    examTitle: 'বার্ষিক পরীক্ষা 2026',
    studentId: 'student-1',
    classId: 'class-5',
    marksBySubject: {},
    totalObtained: 450,
    totalFullMarks: 500,
    gpa: 4.5,
    letterGrade: 'A',
    passed: true,
    published: true,
    meritPosition: 2,
    updatedBy: 'office',
    updatedAt: null,
    ...extra,
  }) as ExamResult;

describe('guardian message dues', () => {
  test('dues total sums recorded periods only, honouring waivers', () => {
    const rows = [
      payment({}),
      payment({ id: 'pay-2', periodKey: '2026-11', paidAmount: 1200 }),
      payment({ id: 'pay-3', feeType: 'exam', periodKey: 'annual-2026', expectedAmount: 500, paidAmount: 0, waiverAmount: 200 }),
      payment({ id: 'pay-4', studentId: 'student-2', paidAmount: 0 }),
    ];
    // Dec: 700 due, Nov: paid, exam: 500 - 200 waiver = 300 due.
    expect(studentDuesTotal('student-1', rows)).toBe(1000);
    expect(studentDuesTotal('student-9', rows)).toBe(0);
  });

  test('dues compose reaches only students with dues, with own amount', () => {
    const recipients = resolveGuardianMessageRecipients({
      type: 'dues',
      students: [student('student-1', 'রহিম'), student('student-2', 'করিম')],
      feePayments: [payment({})],
      examResults: [],
      titleBn: '',
      bodyBn: '',
      personalize: false,
    });
    expect(recipients).toHaveLength(1);
    expect(recipients[0].student.id).toBe('student-1');
    expect(recipients[0].bodyBn).toContain('রহিম');
    expect(recipients[0].bodyBn).toContain('৭০০');
    expect(recipients[0].bodyBn).not.toContain('করিম');
  });
});

describe('guardian message results', () => {
  test('unpublished results are never announced', () => {
    expect(
      latestPublishedResult('student-1', [result({ published: false })])
    ).toBeNull();
    const recipients = resolveGuardianMessageRecipients({
      type: 'result',
      students: [student('student-1', 'রহিম')],
      feePayments: [],
      examResults: [result({ published: false })],
      titleBn: '',
      bodyBn: '',
      personalize: false,
    });
    expect(recipients).toHaveLength(0);
  });

  test('result template carries only that child figures', () => {
    const draft = guardianMessageTemplate('result', student('student-1', 'রহিম'), {
      result: result({}),
    });
    expect(draft.bodyBn).toContain('রহিম');
    expect(draft.bodyBn).toContain('৪৫০/৫০০');
    expect(draft.bodyBn).toContain('মেধাক্রম ২');
    expect(draft.bodyBn).toContain('উত্তীর্ণ');
  });
});

describe('guardian inbox unread', () => {
  test('unread counts only own receipts', () => {
    const messages = [
      { id: 'm1', studentId: 'student-1' },
      { id: 'm2', studentId: 'student-1' },
    ] as GuardianMessage[];
    const reads = [
      { id: 'm1_g1', messageId: 'm1', studentId: 'student-1', guardianUid: 'g1', readAt: null },
      { id: 'm2_g2', messageId: 'm2', studentId: 'student-1', guardianUid: 'g2', readAt: null },
    ];
    expect(unreadGuardianMessageCount(messages, reads, 'g1')).toBe(1);
    expect(unreadGuardianMessageCount(messages, reads, 'g2')).toBe(1);
    expect(unreadGuardianMessageCount(messages, reads, 'g3')).toBe(2);
  });

  test('notice compose uses the written body for every recipient', () => {
    const recipients = resolveGuardianMessageRecipients({
      type: 'notice',
      students: [student('student-1', 'রহিম'), student('student-2', 'করিম')],
      feePayments: [],
      examResults: [],
      titleBn: 'ছুটির নোটিশ',
      bodyBn: 'আগামীকাল মাদ্রাসা বন্ধ থাকবে।',
      personalize: false,
    });
    expect(recipients).toHaveLength(2);
    expect(recipients.every((r) => r.bodyBn.includes('বন্ধ'))).toBe(true);
  });
});
