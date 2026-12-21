import { describe, expect, test } from 'bun:test';
import { buildVerificationCode, buildVerificationPayload } from '../src/lib/v2/qrVerify';
import {
  buildStudentProgressComparison,
  filterExamSchedules,
  generateSeatPlan,
  sortExamSchedules,
} from '../src/lib/v2/examPlanner';
import {
  buildAnnualAuditCsv,
  buildAnnualAuditSummary,
  buildFeeReminderText,
  buildSmsReminderUrl,
  buildWhatsAppReminderUrl,
  normalizeBdWhatsAppDigits,
} from '../src/lib/v2/annualAudit';
import {
  countPendingGuardianRequests,
  sortGuardianRequestsNewestFirst,
} from '../src/lib/v2/guardianRequests';
import { getActivityYears, isSensitiveActivityAction } from '../src/lib/activityLog';
import type {
  AccountEntry,
  ActivityLog,
  ExamResult,
  ExamScheduleEntry,
  FeePayment,
  GuardianRequest,
  StudentAdmission,
} from '../src/types/madrasa';

const makeStudent = (overrides: Partial<StudentAdmission>): StudentAdmission => ({
  id: 's-1',
  admissionNo: '101',
  academicYear: '2026',
  nameBn: 'শিক্ষার্থী',
  nameEn: 'Student',
  classId: 'c1',
  classRoll: 1,
  fatherName: '',
  motherName: '',
  guardianPhone: '01711000000',
  address: '',
  birthRegNo: '',
  admissionDate: '2026-01-01',
  documents: {},
  notes: '',
  enrollmentStatus: 'active',
  createdAt: null,
  updatedAt: null,
  ...overrides,
});

describe('v2 qrVerify', () => {
  test('generates deterministic verification codes by document kind, student, and year', () => {
    const a = buildVerificationCode('id_card', 'stu-1', '2026');
    const b = buildVerificationCode('id_card', 'stu-1', '2026');
    const c = buildVerificationCode('admit_card', 'stu-1', '2026');
    expect(a).toBe(b);
    expect(a).toMatch(/^ANH-ID-2026-[A-Z0-9]{6}$/);
    expect(c).toMatch(/^ANH-ADM-2026-[A-Z0-9]{6}$/);
    expect(a).not.toBe(c);
  });

  test('builds readable QR payload without exposing guardian phone', () => {
    const payload = buildVerificationPayload({
      kind: 'transfer_cert',
      madrasaName: 'An-Nahda',
      academicYear: '2026',
      student: {
        id: 'stu-9',
        admissionNo: '209',
        classRoll: 4,
        nameEn: 'Amina Rahman',
        nameBn: 'আমিনা রহমান',
        classId: 'c2',
      },
      className: 'Class 2',
    });
    expect(payload).toContain('ANH-TC-2026-');
    expect(payload).toContain('Amina Rahman');
    expect(payload).toContain('Roll: 4');
    expect(payload).not.toContain('01711');
  });
});

describe('v2 examPlanner', () => {
  test('sorts and filters exam schedules chronologically', () => {
    const rows: ExamScheduleEntry[] = [
      { id: '2', examYear: '2026', term: 'first', classId: 'c1', dateKey: '2026-05-12', startTime: '09:00', endTime: '12:00', subjectBn: 'গণিত', subjectEn: 'Math', room: '101', updatedAt: null },
      { id: '1', examYear: '2026', term: 'first', classId: 'c1', dateKey: '2026-05-10', startTime: '10:00', endTime: '12:00', subjectBn: 'বাংলা', subjectEn: 'Bangla', room: '101', updatedAt: null },
      { id: '3', examYear: '2026', term: 'annual', classId: 'c2', dateKey: '2026-11-10', startTime: '09:00', endTime: '12:00', subjectBn: 'ইংরেজি', subjectEn: 'English', room: '102', updatedAt: null },
    ];
    expect(sortExamSchedules(rows).map((r) => r.id)).toEqual(['1', '2', '3']);
    expect(filterExamSchedules(rows, { examYear: '2026', term: 'first', classId: 'c1' }).map((r) => r.id)).toEqual(['1', '2']);
  });

  test('generates interleaved seat plan respecting capacity and skipping archived students', () => {
    const students = [
      makeStudent({ id: 'a1', classId: 'c1', classRoll: 1 }),
      makeStudent({ id: 'a2', classId: 'c1', classRoll: 2 }),
      makeStudent({ id: 'a3', classId: 'c1', classRoll: 3, enrollmentStatus: 'archived' }),
      makeStudent({ id: 'b1', classId: 'c2', classRoll: 1 }),
      makeStudent({ id: 'b2', classId: 'c2', classRoll: 2 }),
    ];
    const plans = generateSeatPlan({
      students,
      selectedClassIds: ['c1', 'c2'],
      rooms: [{ name: 'Room 1', capacity: 4 }],
    });
    expect(plans).toHaveLength(1);
    expect(plans[0].seats).toHaveLength(4);
    expect(plans[0].seats.map((s) => s.studentId)).not.toContain('a3');
    // First bench left/right should come from different classes
    expect(plans[0].seats[0].classId).not.toBe(plans[0].seats[1].classId);
    expect(plans[0].seats[2].classId).not.toBe(plans[0].seats[3].classId);
  });

  test('builds term-wise student progress comparison against class average', () => {
    const base: Omit<ExamResult, 'id' | 'studentId' | 'term' | 'averagePercent' | 'gpa' | 'letterGrade'> = {
      examYear: '2026',
      classId: 'c1',
      examTitle: 'Exam',
      marks: {},
      totalObtained: 160,
      totalFullMarks: 200,
      status: 'pass',
      published: true,
      updatedBy: 'teacher',
      updatedAt: null,
    };
    const results: ExamResult[] = [
      { ...base, id: 'r1', studentId: 's1', term: 'first', averagePercent: 80, gpa: 5, letterGrade: 'A+' },
      { ...base, id: 'r2', studentId: 's2', term: 'first', averagePercent: 60, gpa: 3.5, letterGrade: 'A-' },
      { ...base, id: 'r3', studentId: 's1', term: 'second', averagePercent: 90, gpa: 5, letterGrade: 'A+' },
    ];
    const points = buildStudentProgressComparison({
      examResults: results,
      classId: 'c1',
      examYear: '2026',
      studentId: 's1',
    });
    expect(points).toHaveLength(3);
    expect(points[0].studentPercent).toBe(80);
    expect(points[0].classAveragePercent).toBe(70);
    expect(points[1].studentPercent).toBe(90);
    expect(points[2].studentPercent).toBeNull();
  });
});

describe('v2 annualAudit & fee reminders', () => {
  test('aggregates 12-month financial summary and cumulative balance', () => {
    const fees: FeePayment[] = [
      { id: 'f1', studentId: 's1', studentNameBn: 'A', classId: 'c1', academicYear: '2026', dateKey: '2026-01-10', feeType: 'monthly', amountDue: 1000, paidAmount: 800, waiverAmount: 200, receiptNo: 'R-1', receivedBy: 'Admin', createdAt: null },
    ];
    const entries: AccountEntry[] = [
      { id: 'e1', entryType: 'entry', kind: 'income', category: 'other_income', amount: 800, dateKey: '2026-01-10', method: 'cash', notes: '', recordedByUid: 'u1', recordedByName: 'Admin', createdAt: null },
      { id: 'e2', entryType: 'entry', kind: 'expense', category: 'utility', amount: 300, dateKey: '2026-02-05', method: 'cash', notes: '', recordedByUid: 'u1', recordedByName: 'Admin', createdAt: null },
    ];
    const summary = buildAnnualAuditSummary({ year: '2026', feePayments: fees, accountEntries: entries });
    expect(summary.months).toHaveLength(12);
    expect(summary.totalFeeCollected).toBe(800);
    expect(summary.totalFeeWaiver).toBe(200);
    expect(summary.totalIncome).toBe(800);
    expect(summary.totalExpense).toBe(300);
    expect(summary.netBalance).toBe(500);
    expect(summary.months[0].cumulativeBalance).toBe(800);
    expect(summary.months[1].cumulativeBalance).toBe(500);
    expect(summary.peakIncomeMonth?.monthIndex).toBe(0);
    expect(summary.peakExpenseMonth?.monthIndex).toBe(1);

    const csv = buildAnnualAuditCsv(summary, 'en');
    expect(csv).toContain('TOTAL (2026)');
    expect(csv).toContain('800');
  });

  test('normalizes Bangladesh phone numbers and generates WhatsApp/SMS reminder links', () => {
    expect(normalizeBdWhatsAppDigits('01711-223344')).toBe('8801711223344');
    expect(normalizeBdWhatsAppDigits('+880 1812 345678')).toBe('8801812345678');
    expect(normalizeBdWhatsAppDigits('123')).toBeNull();

    const msg = buildFeeReminderText({
      madrasaName: 'An-Nahda',
      studentName: 'Tariq',
      className: 'Class 1',
      roll: 5,
      dueAmount: 1500,
      lang: 'en',
    });
    expect(msg).toContain('Tariq');
    expect(msg).toContain('1,500');

    const wa = buildWhatsAppReminderUrl('01711223344', msg);
    expect(wa?.startsWith('https://wa.me/8801711223344?text=')).toBe(true);
    const sms = buildSmsReminderUrl('01711223344', msg);
    expect(sms?.startsWith('sms:01711223344?body=')).toBe(true);
  });
});

describe('v2 guardianRequests & activityLog 2.0', () => {
  test('sorts guardian requests newest-first and counts pending', () => {
    const reqs: GuardianRequest[] = [
      { id: '1', studentId: 's1', studentName: 'A', classId: 'c1', guardianUid: 'g1', guardianName: 'G1', type: 'inquiry', subject: 'Q1', message: 'm', status: 'resolved', replyText: 'ok', repliedByName: 'Admin', repliedByUid: 'a1', repliedAt: null, dateKey: '2026-12-10', createdAt: null, updatedAt: null },
      { id: '2', studentId: 's1', studentName: 'A', classId: 'c1', guardianUid: 'g1', guardianName: 'G1', type: 'document', subject: 'TC', message: 'm', status: 'pending', replyText: '', repliedByName: '', repliedByUid: '', repliedAt: null, dateKey: '2026-12-20', createdAt: null, updatedAt: null },
    ];
    expect(sortGuardianRequestsNewestFirst(reqs).map((r) => r.id)).toEqual(['2', '1']);
    expect(countPendingGuardianRequests(reqs)).toBe(1);
  });

  test('identifies sensitive activity actions and extracts archive years', () => {
    expect(isSensitiveActivityAction('student_archive')).toBe(true);
    expect(isSensitiveActivityAction('member')).toBe(true);
    expect(isSensitiveActivityAction('fee')).toBe(true);
    expect(isSensitiveActivityAction('exam_schedule')).toBe(false);
    expect(isSensitiveActivityAction('guardian_request')).toBe(false);

    const logs = [
      { dateKey: '2025-04-01' } as ActivityLog,
      { dateKey: '2026-12-20' } as ActivityLog,
      { dateKey: '2026-01-02' } as ActivityLog,
    ];
    expect(getActivityYears(logs)).toEqual(['2026', '2025']);
  });
});
