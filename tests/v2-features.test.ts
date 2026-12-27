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
import {
  clearCachedAccess,
  formatFirestoreLoadError,
  getCollectionLabel,
  isSameAccessProfile,
  readCachedAccess,
  withTimeout,
  writeCachedAccess,
} from '../src/lib/v2/fastLoad';
import {
  OFFICIAL_APK_DOWNLOAD_URL,
  OFFICIAL_RELEASE_PAGE_URL,
  buildAppShareMessage,
  buildGuardianAppGuideBlock,
  buildStaffShareMessage,
  getOfficialReleasePageUrl,
} from '../src/lib/v2/appShareGuide';
import {
  DEFAULT_ALIA_ROUTINE_TEMPLATE,
  buildGuardianReminderText,
  getAcademicSeasonPhase,
  phoneMatchesQuery,
  studentMatchesSearch,
} from '../src/lib/i18n';
import {
  sanitizeBackupRoutine,
  sanitizeBackupStudent,
  sanitizeBackupSubject,
} from '../src/lib/security';
import {
  calculateStudentExamSummary,
  detectCurriculumMismatch,
  getBoardSubjectsForClass,
  getCurriculumMetaForClass,
} from '../src/lib/curriculum';
import {
  buildSubjectAnalyticsRows,
  buildTabulationCsv,
  isAssignedTeacherName,
  mergeSubjectMarkIntoResult,
} from '../src/lib/v2/teacherTools';
import {
  MADRASAH_GRADING_SCALE,
  buildMarksheetBatchBundle,
} from '../src/lib/v2/marksheetDocument';
import {
  LOW_CHURN_TTL_MS,
  MANUAL_SYNC_COOLDOWN_MS,
  MEDIUM_CHURN_TTL_MS,
  PUBLIC_NOTICE_TTL_MS,
  clearCollectionSyncTimestamps,
  getRequiredScopesForTab,
  guardianAccessContentSignature,
  markCollectionSynced,
  shouldRefreshFromServer,
} from '../src/lib/v2/cachePolicy';
import {
  buildBatchFromResolvedSections,
  matchStudentInClass,
  resolveMarkList,
} from '../src/lib/v2/smartMarkListParser';
import { readFileSync } from 'node:fs';
import { downloadTextFile, sanitizeFilename } from '../src/lib/printDocument';
import type {
  AcademicClass,
  AccessProfile,
  AccountEntry,
  ActivityLog,
  ExamResult,
  ExamScheduleEntry,
  ExamSubject,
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

  test('builds readable QR verification URL without exposing personal PII', () => {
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
    expect(payload).toContain('#/verify?');
    expect(payload).toContain('ANH-TC-2026-');
    expect(payload).toContain('doc=transfer_cert');
    expect(payload).not.toContain('Amina Rahman');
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
    expect(summary.totalOtherIncome).toBe(800);
    expect(summary.totalIncome).toBe(1600);
    expect(summary.totalExpense).toBe(300);
    expect(summary.netBalance).toBe(1300);
    expect(summary.months[0].cumulativeBalance).toBe(1600);
    expect(summary.months[1].cumulativeBalance).toBe(1300);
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

describe('v2 fastLoad', () => {
  test('formats Firestore load errors with localized reasons and codes', () => {
    expect(getCollectionLabel('students', 'bn')).toBe('শিক্ষার্থী তালিকা');
    expect(getCollectionLabel('students', 'en')).toBe('Students');

    const denied = formatFirestoreLoadError({ code: 'permission-denied' }, 'students', 'bn');
    expect(denied.code).toBe('permission-denied');
    expect(denied.title).toContain('অনুমতি নেই');

    const offline = formatFirestoreLoadError({ code: 'unavailable' }, 'feePayments', 'en');
    expect(offline.code).toBe('unavailable');
    expect(offline.title).toContain('unreachable');

    const indexErr = formatFirestoreLoadError(
      { code: 'failed-precondition', message: 'index required' },
      'examResults',
      'en'
    );
    expect(indexErr.code).toBe('failed-precondition');
    expect(indexErr.detail).toContain('index required');

    const timeout = formatFirestoreLoadError({ code: 'timeout' }, 'members', 'bn');
    expect(timeout.code).toBe('timeout');
    expect(timeout.title).toContain('বেশি সময়');

    const quota = formatFirestoreLoadError({ code: 'resource-exhausted' }, 'routines', 'bn');
    expect(quota.code).toBe('resource-exhausted');
    expect(quota.title).toContain('দৈনিক ফ্রি ডাটাবেস সীমা শেষ');
    expect(quota.detail).toContain('ক্যাশ');

    const quotaByMsg = formatFirestoreLoadError(
      { message: 'Quota exceeded for quota metric' },
      'holidays',
      'en'
    );
    expect(quotaByMsg.code).toBe('resource-exhausted');
    expect(quotaByMsg.detail).toContain('Cached data');

    const fallback = formatFirestoreLoadError({ code: 'internal', message: 'Boom' }, 'classes', 'en');
    expect(fallback.code).toBe('internal');
    expect(fallback.detail).toBe('Boom');
  });

  test('withTimeout resolves fast promises and rejects slow ones with timeout code', async () => {
    const ok = await withTimeout(Promise.resolve(42), 200, 'timed out');
    expect(ok).toBe(42);

    let caughtCode = '';
    try {
      await withTimeout(new Promise(() => {}), 25, 'slow server');
    } catch (err) {
      caughtCode = (err as { code?: string }).code || '';
    }
    expect(caughtCode).toBe('timeout');
  });

  test('compares AccessProfile equality without spurious updates', () => {
    const a: AccessProfile = {
      uid: 'u1',
      kind: 'teacher',
      portalRole: 'teacher',
      status: 'active',
      member: {
        uid: 'u1',
        email: 't@example.com',
        name: 'Teacher',
        role: 'teacher',
        status: 'active',
        assignedClassIds: ['c1'],
        createdAt: null,
        updatedAt: null,
      },
      assignedClassIds: ['c1'],
      studentIds: [],
    };
    const b: AccessProfile = { ...a, assignedClassIds: ['c1'], studentIds: [] };
    const c: AccessProfile = { ...a, assignedClassIds: ['c1', 'c2'] };
    expect(isSameAccessProfile(a, b)).toBe(true);
    expect(isSameAccessProfile(a, c)).toBe(false);
    expect(isSameAccessProfile(a, null)).toBe(false);
  });

  test('caches, reads, and clears workspace access entries on sign-out', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = {
      get length() {
        return store.size;
      },
      key(i: number) {
        return Array.from(store.keys())[i] ?? null;
      },
      getItem(k: string) {
        return store.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        store.set(k, v);
      },
      removeItem(k: string) {
        store.delete(k);
      },
      clear() {
        store.clear();
      },
    };
    try {
      const profile: AccessProfile = {
        uid: 'u1',
        kind: 'admin',
        portalRole: 'admin',
        status: 'active',
        assignedClassIds: [],
        studentIds: [],
      };
      writeCachedAccess('ws-1', 'u1', profile);
      expect(readCachedAccess('ws-1', 'u1')?.kind).toBe('admin');

      // Clearing without uid wipes the previous user's cached entry on sign-out
      clearCachedAccess('ws-1', '');
      expect(readCachedAccess('ws-1', 'u1')).toBeNull();

      // Does not cache 'none'
      writeCachedAccess('ws-1', 'u2', { ...profile, uid: 'u2', kind: 'none' });
      expect(readCachedAccess('ws-1', 'u2')).toBeNull();
    } finally {
      if (prevStorage === undefined) {
        delete (globalThis as { localStorage?: Storage }).localStorage;
      } else {
        (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
      }
    }
  });
});

describe('v2 appShareGuide', () => {
  test('uses direct APK release link and never exposes bare repository root in staff messages', () => {
    const directMsg = buildStaffShareMessage({
      lang: 'bn',
      email: 'teacher@example.com',
      name: 'উস্তাদ',
      roleLabel: 'শিক্ষক',
      mode: 'direct',
      password: 'Nahda@Ab12',
    });
    expect(directMsg).toContain(OFFICIAL_APK_DOWNLOAD_URL);
    expect(directMsg).toContain('teacher@example.com');
    expect(directMsg).toContain('Nahda@Ab12');
    expect(directMsg).toContain('Install unknown apps');
    expect(directMsg).toContain('সমস্যা হলে করণীয়');
    expect(directMsg).not.toMatch(/https:\/\/github\.com\/mr09a\/AN-NAHDA(?!\/releases\/)/);

    const inviteMsg = buildStaffShareMessage({
      lang: 'bn',
      email: 'staff@example.com',
      roleLabel: 'অ্যাডমিন',
      mode: 'invite',
    });
    expect(inviteMsg).toContain(OFFICIAL_APK_DOWNLOAD_URL);
    expect(inviteMsg).toContain('পাসওয়ার্ড ভুলে গেছেন?');
    expect(inviteMsg).not.toMatch(/https:\/\/github\.com\/mr09a\/AN-NAHDA(?!\/releases\/)/);
  });

  test('builds clear general share message and release page link', () => {
    expect(getOfficialReleasePageUrl('mr09a/AN-NAHDA')).toBe(OFFICIAL_RELEASE_PAGE_URL);
    const shareBn = buildAppShareMessage({ lang: 'bn' });
    expect(shareBn).toContain(OFFICIAL_APK_DOWNLOAD_URL);
    expect(shareBn).toContain('কোনো পাসওয়ার্ড বা অ্যাকাউন্ট লাগবে না');
    expect(shareBn).toContain('সমস্যা হলে করণীয়');
  });

  test('keeps reminder helpers backward compatible and appends full/compact guide on request', () => {
    const plainFee = buildFeeReminderText({
      madrasaName: 'An-Nahda',
      studentName: 'Tariq',
      className: 'Class 1',
      roll: 5,
      dueAmount: 1000,
      lang: 'en',
    });
    expect(plainFee).not.toContain('An-Nahda-Madrasa.apk');

    const fullFee = buildFeeReminderText({
      madrasaName: 'An-Nahda',
      studentName: 'Tariq',
      className: 'Class 1',
      roll: 5,
      dueAmount: 1000,
      lang: 'bn',
      includeAppGuide: true,
    });
    expect(fullFee).toContain(OFFICIAL_APK_DOWNLOAD_URL);
    expect(fullFee).toContain('কোনো পাসওয়ার্ড');

    const compactGuide = buildGuardianAppGuideBlock({ lang: 'bn', compact: true });
    expect(compactGuide).toContain(OFFICIAL_APK_DOWNLOAD_URL);
    expect(compactGuide.length).toBeLessThan(260);

    const docReminder = buildGuardianReminderText(
      makeStudent({ nameBn: 'আলিফ', classRoll: 3 }),
      { id: 'c1', nameBn: '১ম শ্রেণি', nameEn: 'Class 1', level: 'ebtedayee', order: 1 },
      [{ id: 'd1', nameBn: 'জন্ম নিবন্ধন', nameEn: 'Birth Cert', required: true, order: 1, appliesTo: 'all' }],
      'আন-নাহদা',
      'bn',
      { includeAppGuide: true }
    );
    expect(docReminder).toContain(OFFICIAL_APK_DOWNLOAD_URL);
    expect(docReminder).toContain('সমস্যা হলে করণীয়');
  });
});

describe('v2 marksheetDocument & printDocument', () => {
  const classes: AcademicClass[] = [
    { id: 'c1', nameBn: '১ম শ্রেণি', nameEn: 'Class 1', level: 'ebtedayee', order: 1, targetSeats: 40, updatedAt: null },
    { id: 'c2', nameBn: '২য় শ্রেণি', nameEn: 'Class 2', level: 'ebtedayee', order: 2, targetSeats: 40, updatedAt: null },
  ];

  const subjects: ExamSubject[] = [
    { id: 'sub1', classId: 'c1', code: '101', nameBn: 'কুরআন মাজিদ', nameEn: 'Quran', fullMarks: 100, writtenMarks: 70, mcqMarks: 20, oralPracticalMarks: 10, passMarks: 33, order: 1, updatedAt: null },
    { id: 'sub2', classId: 'c1', code: '102', nameBn: 'বাংলা', nameEn: 'Bangla', fullMarks: 100, writtenMarks: 80, mcqMarks: 20, oralPracticalMarks: 0, passMarks: 33, order: 2, updatedAt: null },
    { id: 'sub3', classId: 'c2', code: '201', nameBn: 'গণিত', nameEn: 'Math', fullMarks: 100, writtenMarks: 100, mcqMarks: 0, oralPracticalMarks: 0, passMarks: 33, order: 1, updatedAt: null },
  ];

  const students: StudentAdmission[] = [
    makeStudent({ id: 's1', classId: 'c1', classRoll: 1, nameBn: 'আব্দুল্লাহ', nameEn: 'Abdullah' }),
    makeStudent({ id: 's2', classId: 'c1', classRoll: 2, nameBn: 'ফাতেমা', nameEn: 'Fatema' }),
    makeStudent({ id: 's3', classId: 'c2', classRoll: 1, nameBn: 'জাকারিয়া', nameEn: 'Zakaria' }),
  ];

  const results: ExamResult[] = [
    {
      id: '2026_annual_s1',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      studentId: 's1',
      classId: 'c1',
      marksBySubject: {
        sub1: { written: 60, mcq: 18, oral: 9, total: 87 },
        sub2: { written: 65, mcq: 15, oral: 0, total: 80 },
      },
      totalObtained: 167,
      totalFullMarks: 200,
      gpa: 5.0,
      letterGrade: 'A+',
      passed: true,
      published: true,
      updatedBy: 't1',
      updatedAt: null,
    },
    {
      id: '2026_annual_s2',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      studentId: 's2',
      classId: 'c1',
      marksBySubject: {
        sub1: { written: 40, mcq: 10, oral: 5, total: 55 },
        sub2: { written: 20, mcq: 5, oral: 0, total: 25 },
      },
      totalObtained: 80,
      totalFullMarks: 200,
      gpa: 0,
      letterGrade: 'F',
      passed: false,
      published: true,
      updatedBy: 't1',
      updatedAt: null,
    },
    {
      id: '2026_annual_s3',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      studentId: 's3',
      classId: 'c2',
      marksBySubject: {
        sub3: { written: 0, mcq: 0, oral: 0, total: 92, directTotal: true },
      },
      totalObtained: 92,
      totalFullMarks: 100,
      gpa: 5.0,
      letterGrade: 'A+',
      passed: true,
      published: true,
      updatedBy: 't1',
      updatedAt: null,
    },
  ];

  test('builds detailed marksheet across individual, class, and all_classes scopes', () => {
    expect(MADRASAH_GRADING_SCALE).toHaveLength(7);

    const single = buildMarksheetBatchBundle({
      scope: 'student',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      madrasaNameBn: 'আন-নাহদা',
      madrasaNameEn: 'An-Nahda',
      classes,
      students,
      examSubjects: subjects,
      examResults: results,
      selectedClassId: 'c1',
      selectedStudentId: 's1',
    });
    expect(single.items).toHaveLength(1);
    expect(single.items[0].hasPartBreakdown).toBe(true);
    expect(single.items[0].subjects[0].highestInClass).toBe(87);
    expect(single.items[0].classAveragePercent).toBe(61.8);
    expect(single.items[0].meritPosition).toBe(1);
    expect(single.items[0].verificationCode).toMatch(/^ANH-MS-2026-/);

    const classBundle = buildMarksheetBatchBundle({
      scope: 'class',
      sortMode: 'merit',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      madrasaNameBn: 'আন-নাহদা',
      madrasaNameEn: 'An-Nahda',
      classes,
      students,
      examSubjects: subjects,
      examResults: results,
      selectedClassId: 'c1',
    });
    expect(classBundle.items.map((i) => i.student.id)).toEqual(['s1', 's2']);
    expect(classBundle.items[1].remarkBn).toContain('বাংলা');

    const allBundle = buildMarksheetBatchBundle({
      scope: 'all_classes',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      madrasaNameBn: 'আন-নাহদা',
      madrasaNameEn: 'An-Nahda',
      classes,
      students,
      examSubjects: subjects,
      examResults: results,
    });
    expect(allBundle.totalEvaluated).toBe(3);
    expect(allBundle.totalPassed).toBe(2);
    expect(allBundle.totalFailed).toBe(1);
    expect(allBundle.classSummaries).toHaveLength(2);
    expect(allBundle.classSummaries[0].topperNameBn).toBe('আব্দুল্লাহ');
    expect(allBundle.classSummaries[1].topperNameBn).toBe('জাকারিয়া');
  });

  test('blocks all_classes scope and peer class stats for readOnlyGuardian', () => {
    const guardianBundle = buildMarksheetBatchBundle({
      scope: 'all_classes',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      madrasaNameBn: 'আন-নাহদা',
      madrasaNameEn: 'An-Nahda',
      classes,
      students: [students[0]],
      examSubjects: subjects,
      examResults: [{ ...results[0], meritPosition: 1 }],
      selectedClassId: 'c1',
      readOnlyGuardian: true,
    });
    expect(guardianBundle.items).toHaveLength(1);
    expect(guardianBundle.items[0].classAveragePercent).toBeNull();
    expect(guardianBundle.items[0].subjects[0].highestInClass).toBeNull();
    expect(guardianBundle.items[0].meritPosition).toBe(1);
  });

  test('marksheet shows only entered subjects (1 entered -> 1 row, all entered -> all rows)', () => {
    const partial: ExamResult = {
      ...results[0],
      marksBySubject: { sub1: { written: 60, mcq: 18, oral: 9, total: 87 } },
      totalObtained: 87,
    };
    const bundle = buildMarksheetBatchBundle({
      scope: 'student',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      madrasaNameBn: 'আন-নাহদা',
      madrasaNameEn: 'An-Nahda',
      classes,
      students,
      examSubjects: subjects,
      examResults: [partial, results[1]],
      selectedClassId: 'c1',
      selectedStudentId: 's1',
    });
    const item = bundle.items[0];
    expect(item.isComplete).toBe(false);
    expect(item.enteredCount).toBe(1);
    expect(item.missingCount).toBe(1);
    expect(item.enteredSubjects).toHaveLength(1);
    expect(item.enteredSubjects[0].subjectId).toBe('sub1');
    expect(item.displayTotalFullMarks).toBe(100);
    expect(item.liveTotalObtained).toBe(87);
    expect(item.displayPassed).toBe(false);
    expect(item.displayGpa).toBe(0);
    expect(item.resultStatusEn).toBe('Incomplete');
    expect(item.subjects[0].entered).toBe(true);
    expect(item.subjects[1].entered).toBe(false);
    const examSrc = readFileSync(new URL('../src/components/exam/MarksheetArticle.tsx', import.meta.url), 'utf8');
    expect(examSrc).toContain('item.subjects.map((subj) => (');
    expect(examSrc).toContain('item.totalFullMarks');
    expect(examSrc).toContain('item.displayGpa.toFixed(2)');
    expect(examSrc).toContain('item.displayLetterGrade');
  });


  test('individual marksheet opens for every student even with no marks entered', () => {
    const base = {
      examYear: '2026',
      term: 'annual' as const,
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      madrasaNameBn: 'আন-নাহদা',
      madrasaNameEn: 'An-Nahda',
      classes,
      students,
      examSubjects: subjects,
      examResults: [] as ExamResult[],
    };
    const single = buildMarksheetBatchBundle({
      ...base,
      scope: 'student',
      selectedClassId: 'c1',
      selectedStudentId: 's2',
    });
    expect(single.items).toHaveLength(1);
    expect(single.items[0].student.id).toBe('s2');
    expect(single.items[0].isComplete).toBe(false);
    expect(single.items[0].enteredCount).toBe(0);
    expect(single.items[0].missingCount).toBe(2);
    expect(single.items[0].subjects.every((x) => !x.entered)).toBe(true);
    expect(single.items[0].meritPosition).toBeNull();
    expect(single.items[0].resultStatusEn).toBe('Incomplete');
    expect(single.items[0].remarkBn).toContain('অসম্পূর্ণ');
    expect(single.totalPassed).toBe(0);
    expect(single.totalFailed).toBe(0);

    const classBundle = buildMarksheetBatchBundle({
      ...base,
      scope: 'class',
      selectedClassId: 'c1',
    });
    expect(classBundle.items.map((i) => i.student.id)).toEqual(['s1', 's2']);

    const allBundle = buildMarksheetBatchBundle({ ...base, scope: 'all_classes' });
    expect(allBundle.items.map((i) => i.student.id)).toEqual(['s1', 's2', 's3']);

    const guardianBundle = buildMarksheetBatchBundle({
      ...base,
      scope: 'student',
      students: [students[0]],
      selectedClassId: 'c1',
      selectedStudentId: 's1',
      readOnlyGuardian: true,
    });
    expect(guardianBundle.items).toHaveLength(0);
  });

  test('print button opens the print screen directly, never downloads instead', () => {
    // Regression: on mobile Chrome window.print() returns immediately
    // while the preview opens, and a "<40ms = failed" heuristic turned
    // the Print button into an HTML-file download that users could not
    // print from their phone.
    const src = readFileSync(new URL('../src/lib/printDocument.ts', import.meta.url), 'utf8');
    expect(src).toContain('window.print()');
    expect(src).not.toContain('elapsed < 40');
    expect(src).not.toContain('beforePrintFired');
    // APK path goes through the native PrintManager plugin (offscreen printHtml + printPage fallback).
    expect(src).toContain('AnNahdaGoogleAuth');
    expect(src).toContain('printPage');
    expect(src).toContain('printHtml');
    expect(src).toContain('data-print-ancestor');
    // Downloaded file opens the print screen itself.
    expect(src).toContain('autoPrint: true');
    const java = readFileSync(
      new URL(
        '../plugins/annahda-google-auth/android/src/main/java/com/annahda/googleauth/AnNahdaGoogleAuthPlugin.java',
        import.meta.url
      ),
      'utf8'
    );
    expect(java).toContain('PrintManager');
    expect(java).toContain('ISO_A4');
    expect(java).toContain('public void printHtml(PluginCall call)');
    expect(java).toContain('activity.getSystemService(Context.PRINT_SERVICE)');
  });

  test('marksheet prints A4 portrait full page, no white-gap shrink', () => {
    // Regression: the user's phone print came out A4 LANDSCAPE
    // (841x595pt) with the portrait sheet shrunk into the middle and
    // huge white gaps. @page was nested inside @media print, which
    // Android Chrome ignores. @page must be top-level with explicit
    // 210x297mm portrait dimensions, and the sheet must fill the
    // printable width/height.
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    const pageAt = css.indexOf('@page');
    const mediaAt = css.indexOf('@media print');
    expect(pageAt).toBeGreaterThan(-1);
    expect(pageAt).toBeLessThan(mediaAt);
    expect(css).toContain('size: 210mm 297mm');
    expect(css).not.toContain('size: A4 portrait');
    expect(css).toContain('height: 280mm');
    const sheetBlock = css.slice(css.indexOf('.marksheet-sheet {'));
    expect(sheetBlock.slice(0, 400)).toContain('width: 100% !important');

    const src = readFileSync(new URL('../src/lib/printDocument.ts', import.meta.url), 'utf8');
    expect(src).toContain('size: 210mm 297mm');
    expect(src).toContain('height: 280mm');

    const java = readFileSync(
      new URL(
        '../plugins/annahda-google-auth/android/src/main/java/com/annahda/googleauth/AnNahdaGoogleAuthPlugin.java',
        import.meta.url
      ),
      'utf8'
    );
    expect(java).toContain('ISO_A4');
    expect(java).toContain('Margins(315, 315, 315, 315)');
  });

  test('sanitizes Bengali and English print/export filenames safely', () => {
    expect(sanitizeFilename('  আন-নাহদা / বার্ষিক (২০২৬)  ')).toBe('আন-নাহদা_বার্ষিক_২০২৬');
    expect(sanitizeFilename('***')).toBe('annahda_document');
  });

  test('print CSS has no duplicated marksheet rules and handles AbortError on share cancel', () => {
    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    const cssDup = css.match(/\.marksheet-sheet\s*>\s*\*\s*\+\s*\*/g) || [];
    expect(cssDup.length).toBe(1);
    expect(css).toContain('data-high-subject-count="true"');

    const pd = readFileSync(new URL('../src/lib/printDocument.ts', import.meta.url), 'utf8');
    const pdDup = pd.match(/\.marksheet-sheet\s*>\s*\*\s*\+\s*\*/g) || [];
    expect(pdDup.length).toBe(1);
    expect(pd).toContain('data-high-subject-count="true"');
    expect(pd).toContain("err.name === 'AbortError'");
    expect(pd).toContain('resolveNativePrint()');
  });
});

describe('official NCTB/BMEB curriculum accuracy', () => {
  const expectedTotals: Record<string, { count: number; total: number; coded: boolean }> = {
    play: { count: 5, total: 500, coded: false },
    nursery: { count: 5, total: 500, coded: false },
    'class-1': { count: 6, total: 600, coded: true },
    'class-2': { count: 6, total: 600, coded: true },
    'class-3': { count: 8, total: 800, coded: true },
    'class-4': { count: 8, total: 800, coded: true },
    'class-5': { count: 8, total: 800, coded: true },
    'class-6': { count: 14, total: 1200, coded: true },
    'class-7': { count: 14, total: 1200, coded: true },
    'class-8': { count: 14, total: 1200, coded: true },
    'class-9': { count: 14, total: 1350, coded: true },
    'class-10': { count: 14, total: 1350, coded: true },
  };

  test('every class has accurate subject count, total marks, pass marks, and part sums', () => {
    for (const [classId, exp] of Object.entries(expectedTotals)) {
      const list = getBoardSubjectsForClass(classId);
      const meta = getCurriculumMetaForClass(classId);
      const totalMarks = list.reduce((sum, s) => sum + s.fullMarks, 0);
      expect(list.length).toBe(exp.count);
      expect(totalMarks).toBe(exp.total);
      expect(meta.totalSubjects).toBe(exp.count);
      expect(meta.totalFullMarks).toBe(exp.total);
      expect(meta.isBoardCoded).toBe(exp.coded);
      const seenCodes = new Set<string>();
      for (const subj of list) {
        expect(subj.writtenMarks + subj.mcqMarks + subj.oralPracticalMarks).toBe(subj.fullMarks);
        if (subj.codeSource === 'bmeb') {
          expect(exp.coded).toBe(true);
          expect(subj.code.length).toBeGreaterThanOrEqual(3);
          expect(seenCodes.has(subj.code)).toBe(false);
          seenCodes.add(subj.code);
        } else {
          expect(subj.code).toBe('');
        }
      }
    }
  });

  test('verifies exact official BMEB Ebtedayee (1-5) and Dakhil (6-10) subject codes and detects legacy mismatches', () => {
    expect(getBoardSubjectsForClass('play').every((s) => s.code === '')).toBe(true);
    expect(getBoardSubjectsForClass('nursery').every((s) => s.code === '')).toBe(true);
    expect(getBoardSubjectsForClass('class-1').map((s) => s.code)).toEqual([
      '301', '302', '303', '306', '307', '308',
    ]);
    expect(getBoardSubjectsForClass('class-5').map((s) => s.code)).toEqual([
      '301', '302', '303', '306', '307', '308', '317', '318',
    ]);

    const c6 = getBoardSubjectsForClass('class-6');
    expect(c6.map((s) => s.code)).toEqual([
      '101', '103', '104', '133', '108', '117', '134',
      '135', '136', '137', '143', '140', '113', '',
    ]);
    const guessedGk = c6.map((s, i) => ({
      ...s,
      id: `class-6-subj-${i + 1}`,
      code: s.nameEn === 'General Knowledge' ? '149' : s.code,
      updatedAt: null,
    }));
    expect(detectCurriculumMismatch('class-6', guessedGk)?.hasLegacyFabricatedCodes).toBe(true);

    const c9 = getBoardSubjectsForClass('class-9');
    expect(c9.map((s) => s.code)).toEqual([
      '101', '102', '133', '103', '104', '134', '135',
      '136', '137', '108', '109', '143', '140', '113',
    ]);
    const legacy = c9.slice(0, 2).map((s, i) => ({
      ...s,
      id: `class-9-subj-${i + 1}`,
      code: i === 0 ? '105' : '199',
      updatedAt: null,
    }));
    expect(detectCurriculumMismatch('class-9', legacy)?.hasWrongBoardCodes).toBe(true);
  });

  test('standard English A4 marksheet includes logo header, grade scale, MARK SHEET banner, English student & subject fields, Incomplete handling, visible logo watermark, centered QR, and 3 signature/seal slots', () => {
    const examSrc = readFileSync(new URL('../src/components/ExamResultsView.tsx', import.meta.url), 'utf8');
    const navSrc = readFileSync(new URL('../src/components/exam/ExamResultTabNav.tsx', import.meta.url), 'utf8');
    const sheetJsx = readFileSync(new URL('../src/components/exam/MarksheetArticle.tsx', import.meta.url), 'utf8');
    expect(sheetJsx).toContain('MARK SHEET');
    expect(navSrc).toContain('পরীক্ষার রুটিন ও সিট প্ল্যান');
    expect(navSrc).toContain('QR ও সনদপত্র');
    expect(examSrc).toContain('inlineMarksheetRef');
    expect(sheetJsx).toContain('Pakerhat, Khansama, Dinajpur');
    expect(sheetJsx).toContain('marksheet-inner-frame');
    expect(sheetJsx).toContain('marksheet-watermark-layer');
    expect(sheetJsx).toContain('marksheet-watermark');
    expect(sheetJsx).toContain('madrasa-logo.png');
    expect(sheetJsx).toContain('marksheet-header-row');
    expect(sheetJsx).toContain('marksheet-header-logo');
    expect(sheetJsx).toContain('marksheet-grading-table');
    expect(sheetJsx).toContain('marksheet-student-grid');
    expect(sheetJsx).toContain('marksheet-summary-grid');
    expect(sheetJsx).toContain('marksheet-signature-footer');
    expect(sheetJsx).toContain('marksheet-header-qr');
    expect(sheetJsx).toContain('Name of Student');
    expect(sheetJsx).toContain('Student ID');
    expect(sheetJsx).toContain("Father&apos;s Name");
    expect(sheetJsx).toContain("Mother&apos;s Name");
    expect(sheetJsx).toContain('Roll No.');
    expect(sheetJsx).toContain('Merit Position');
    expect(sheetJsx).toContain('item.meritPosition');
    expect(sheetJsx).not.toContain('Average');
    expect(sheetJsx).toContain('marksheet-code-col');
    expect(sheetJsx).toContain('marksheet-body-zone');
    expect(sheetJsx).not.toContain('grayscale');
    expect(sheetJsx).toContain('opacity-[0.22]');
    expect(sheetJsx).not.toContain('mr09a.github.io/AN-NAHDA');
    expect(sheetJsx).not.toContain('item.verificationCode');
    expect(sheetJsx).toContain('Highest Marks');
    expect(sheetJsx).not.toContain('Pass Marks');
    expect(sheetJsx).toContain('Marks Obtained');
    expect(sheetJsx).toContain('Letter Grade');
    expect(sheetJsx).toContain('Grade Point');
    expect(sheetJsx).toContain('Total Marks');
    expect(sheetJsx).toContain('item.resultStatusEn');
    expect(sheetJsx).toContain('Pending Marks (');
    expect(sheetJsx).not.toContain('>Student<');
    expect(sheetJsx).not.toContain('grid-cols-3');
    expect(sheetJsx).toContain('Class Teacher');
    expect(sheetJsx).toContain('Principal');
    expect(sheetJsx.indexOf('Class Teacher')).toBeLessThan(sheetJsx.indexOf('Principal'));
    expect(sheetJsx).not.toContain('-translate-x-1/2');
    expect(sheetJsx).not.toContain('মুহতামিম');
    expect(navSrc).toContain('মেধা তালিকা');
    const sidebarSrc = readFileSync(new URL('../src/components/app/AppSidebar.tsx', import.meta.url), 'utf8');
    expect(sidebarSrc).not.toContain('annahda-crest.png');
    expect(sidebarSrc).toContain('madrasa-logo.png');
    expect(sidebarSrc).toContain("document.body.style.overflow = 'hidden'");
    const viewerSrc = readFileSync(new URL('../src/components/dashboards/ViewerDashboard.tsx', import.meta.url), 'utf8');
    expect(viewerSrc).not.toContain('annahda-crest.png');
    const matrixSrc = readFileSync(new URL('../src/components/dashboards/AdminOperationsMatrix.tsx', import.meta.url), 'utf8');
    expect(matrixSrc).not.toContain('<AdminClassDistribution');
    const overlaysSrc = readFileSync(new URL('../src/components/app/AppOverlays.tsx', import.meta.url), 'utf8');
    expect(overlaysSrc).toContain('setSavedDocumentListener');
    expect(overlaysSrc).toContain('openSavedDocument');

    const css = readFileSync(new URL('../src/index.css', import.meta.url), 'utf8');
    const pd = readFileSync(new URL('../src/lib/printDocument.ts', import.meta.url), 'utf8');
    expect(css).toContain('Times New Roman');
    expect(css).toContain('.marksheet-header-row');
    expect(css).toContain('.marksheet-student-grid');
    expect(css).toContain('.marksheet-summary-grid');
    expect(css).toContain('repeat(4, minmax(0, 1fr))');
    expect(css).toContain('.marksheet-inner-frame');
    expect(css).toContain('table.marksheet-grading-table');
    expect(css).toContain('.marksheet-body-zone');
    expect(css).toContain('.marksheet-watermark-layer');
    expect(css).toContain('transform: none !important');
    expect(css).toContain('translate: none !important');
    expect(css).toContain('filter: none !important');
    expect(css).toContain('opacity: 0.22');
    expect(css).toContain('width: 62%');
    expect(css).toContain('data-print-ancestor="true"');
    expect(pd).toContain('Times New Roman');
    expect(pd).toContain('.marksheet-header-row');
    expect(pd).toContain('.marksheet-student-grid');
    expect(pd).toContain('.marksheet-summary-grid');
    expect(pd).toContain('repeat(4, minmax(0, 1fr))');
    expect(pd).toContain('.marksheet-inner-frame');
    expect(pd).toContain('table.marksheet-grading-table');
    expect(pd).toContain('.marksheet-body-zone');
    expect(pd).toContain('.marksheet-watermark-layer');
    expect(pd).toContain('transform: none !important');
    expect(pd).toContain('translate: none !important');
    expect(pd).toContain('filter: none !important');
    expect(pd).toContain('opacity: 0.22');
    expect(pd).toContain('width: 62%');
    expect(pd).toContain('exportPrintablePdfFile');

    const c5 = getBoardSubjectsForClass('class-5');
    expect(c5.some((s) => s.nameBn.includes('আরবি') && s.code === '303')).toBe(true);

    for (const rel of [
      '../src/components/ExamResultsView.tsx',
      '../src/components/StudentsAndMissingView.tsx',
      '../src/components/v2/DigitalCardsHub.tsx',
      '../src/components/RoutineView.tsx',
    ]) {
      const content = readFileSync(new URL(rel, import.meta.url), 'utf8');
      expect(content).not.toMatch(/মুহতামিম|muhtamim/i);
    }
  });

  test('marksheet fallback subjects never fabricate numeric board codes and flags total mismatch', () => {
    const cls: AcademicClass = {
      id: 'class-5',
      nameBn: '৫ম শ্রেণি',
      nameEn: 'Class 5',
      level: 'ebtedayee',
      order: 7,
      targetSeats: 40,
      previousCount: 0,
      monthlyFee: 800,
      admissionFee: 800,
      sessionFee: 500,
      developmentFee: 500,
      examFee: 500,
      updatedAt: null,
    };
    const stu = makeStudent({ id: 'stu-fb', classId: 'class-5', classRoll: 1 });
    const res: ExamResult = {
      id: 'res-fb',
      studentId: 'stu-fb',
      classId: 'class-5',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      marksBySubject: { Bangla: { written: 70, mcq: 0, oral: 0, total: 70 } },
      totalObtained: 70,
      totalFullMarks: 100,
      gpa: 4,
      letterGrade: 'A',
      passed: true,
      updatedBy: 'Admin',
      updatedAt: null,
    };
    const bundle = buildMarksheetBatchBundle({
      scope: 'student',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      madrasaNameBn: 'আন-নাহদা',
      madrasaNameEn: 'An-Nahda',
      classes: [cls],
      students: [stu],
      examSubjects: [],
      examResults: [res],
      selectedClassId: 'class-5',
      selectedStudentId: 'stu-fb',
    });
    expect(bundle.items[0].subjects[0].code).toBe('');
    expect(bundle.items[0].totalFullMarks).toBe(100);
    expect(bundle.items[0].curriculumMeta.isBoardCoded).toBe(true);
    expect(bundle.items[0].hasResultTotalMismatch).toBe(false);
    expect(getCurriculumMetaForClass('play').isBoardCoded).toBe(false);
  });
});

describe('No fabricated defaults in routine templates and backup sanitizers', () => {
  test('DEFAULT_ALIA_ROUTINE_TEMPLATE has no fake teacher names, rooms, or diary periods', () => {
    const forbiddenTeachers = [
      'মাওলানা আবুল কালাম',
      'মুফতি রাশেদুল ইসলাম',
      'মোঃ সাইফুল ইসলাম',
      'মোঃ তানভীর আহমেদ',
      'মোঃ নাজমুল হাসান',
      'মোঃ কামরুল হাসান',
      'মাওলানা মাহমুদুল হক',
      'শ্রেণি শিক্ষক',
      'সকল শ্রেণি শিক্ষক',
    ];
    expect(DEFAULT_ALIA_ROUTINE_TEMPLATE.length).toBeGreaterThan(0);
    for (const slot of DEFAULT_ALIA_ROUTINE_TEMPLATE) {
      expect(slot.room).toBe('');
      expect(forbiddenTeachers).not.toContain(slot.teacherName);
      expect(slot.teacherName).toBe('নির্ধারিত নয়');
      expect(isAssignedTeacherName(slot.teacherName)).toBe(false);
      expect(slot.subjectBn).not.toContain('ডায়েরি');
      expect(slot.subjectBn).not.toContain('ডায়েরি');
      expect(slot.subjectEn.toLowerCase()).not.toContain('diary');
    }
  });

  test('backup sanitizers leave missing codes, phones, sections, relations, and rooms blank', () => {
    expect(sanitizeBackupSubject('subj-1', { classId: 'class-6', nameBn: 'কুরআন' })?.code).toBe('');
    const stu = sanitizeBackupStudent('stu-1', { classId: 'class-6', name: 'Test Student' });
    expect(stu?.admissionNo).toBe('—');
    expect(stu?.section).toBe('');
    expect(stu?.guardianRelation).toBe('');
    expect(stu?.guardianPhone).toBe('');
    const rtn = sanitizeBackupRoutine('rtn-1', { classId: 'class-6', subjectBn: 'বাংলা' });
    expect(rtn?.teacherName).toBe('নির্ধারিত নয়');
    expect(rtn?.room).toBe('');
  });
});

describe('Teacher exam tools (bulk merge, analytics, tabulation CSV)', () => {
  const cls: AcademicClass = {
    id: 'class-6',
    nameBn: '৬ষ্ঠ শ্রেণি',
    nameEn: 'Class 6',
    level: 'dakhil',
    order: 8,
    targetSeats: 40,
    previousCount: 0,
    monthlyFee: 1000,
    admissionFee: 1000,
    sessionFee: 500,
    developmentFee: 500,
    examFee: 500,
    updatedAt: null,
  };
  const subjects: ExamSubject[] = [
    {
      id: 's1', classId: 'class-6', code: '101', nameBn: 'কুরআন মাজিদ', nameEn: 'Quran',
      fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33, order: 1, updatedAt: null,
    },
    {
      id: 's2', classId: 'class-6', code: '108', nameBn: 'গণিত', nameEn: 'Math',
      fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33, order: 2, updatedAt: null,
    },
  ];
  const stu1 = makeStudent({ id: 't1', classId: 'class-6', classRoll: 1, nameBn: 'রাহিম' });
  const stu2 = makeStudent({ id: 't2', classId: 'class-6', classRoll: 2, nameBn: '=SUM(A1)' });

  test('mergeSubjectMarkIntoResult preserves other subjects and recomputes totals accurately', () => {
    const existing: ExamResult = {
      id: 'er-1', studentId: 't1', classId: 'class-6', examYear: '2026', term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      marksBySubject: { s1: { written: 80, mcq: 0, oral: 0, total: 80, directTotal: true } },
      totalObtained: 80, totalFullMarks: 200, gpa: 5, letterGrade: 'A+', passed: true,
      published: true, meritPosition: 1, updatedBy: 'T', updatedAt: null,
    };
    const merged = mergeSubjectMarkIntoResult({
      student: stu1,
      classId: 'class-6',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
      classSubjects: subjects,
      existingResult: existing,
      subjectId: 's2',
      entry: { written: 20, mcq: 0, oral: 0, total: 20, directTotal: true },
    });
    expect(merged.marksBySubject.s1?.total).toBe(80);
    expect(merged.marksBySubject.s2?.total).toBe(20);
    expect(merged.totalObtained).toBe(100);
    expect(merged.totalFullMarks).toBe(200);
    expect(merged.passed).toBe(false);
    expect(merged.published).toBe(true);
  });

  test('buildSubjectAnalyticsRows computes missing, avg, high, low, and failed student list', () => {
    const rMap = new Map<string, ExamResult>([
      [
        't1',
        {
          id: 'r1', studentId: 't1', classId: 'class-6', examYear: '2026', term: 'annual',
          examTitle: 'বার্ষিক',
          marksBySubject: { s1: { written: 85, mcq: 0, oral: 0, total: 85, directTotal: true } },
          totalObtained: 85, totalFullMarks: 200, gpa: 5, letterGrade: 'A+', passed: true,
          updatedBy: 'T', updatedAt: null,
        },
      ],
      [
        't2',
        {
          id: 'r2', studentId: 't2', classId: 'class-6', examYear: '2026', term: 'annual',
          examTitle: 'বার্ষিক',
          marksBySubject: { s1: { written: 25, mcq: 0, oral: 0, total: 25, directTotal: true } },
          totalObtained: 25, totalFullMarks: 200, gpa: 0, letterGrade: 'F', passed: false,
          updatedBy: 'T', updatedAt: null,
        },
      ],
    ]);
    const rows = buildSubjectAnalyticsRows({
      classSubjects: subjects,
      classStudents: [stu1, stu2],
      resultsByStudentId: rMap,
    });
    expect(rows[0].enteredCount).toBe(2);
    expect(rows[0].missingCount).toBe(0);
    expect(rows[0].averageMark).toBe(55);
    expect(rows[0].highestMark).toBe(85);
    expect(rows[0].lowestMark).toBe(25);
    expect(rows[0].passRatePercent).toBe(50);
    expect(rows[0].failedStudents).toHaveLength(1);
    expect(rows[1].enteredCount).toBe(0);
    expect(rows[1].missingCount).toBe(2);

    const csv = buildTabulationCsv({
      classObj: cls,
      classStudents: [stu1, stu2],
      classSubjects: subjects,
      resultsByStudentId: rMap,
      meritRankByStudentId: new Map(),
    });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain('Incomplete (1 missing)');
  });
});

describe('December result focus and native marksheet downloads', () => {
  test('getAcademicSeasonPhase highlights annual_exam results in December', () => {
    const dec = getAcademicSeasonPhase(new Date(2026, 11, 22));
    expect(dec.key).toBe('annual_exam');
    expect(dec.primaryAction).toBe('results');
  });

  test('Android Capacitor plugin implements native saveDocument with MediaStore Downloads fallback', () => {
    const javaSource = readFileSync(
      'plugins/annahda-google-auth/android/src/main/java/com/annahda/googleauth/AnNahdaGoogleAuthPlugin.java',
      'utf8'
    );
    expect(javaSource).toContain('public void saveDocument(PluginCall call)');
    expect(javaSource).toContain('contentBase64');
    expect(javaSource).toContain('public void openDocument(PluginCall call)');
    expect(javaSource).toContain('DownloadManager');
    expect(javaSource).toContain('NotificationCompat');
    expect(javaSource).toContain('MediaStore.Downloads');
    expect(javaSource).toContain('ACTION_CREATE_DOCUMENT');
    expect(javaSource).toContain('Downloads/An-Nahda');
  });

  test('downloadTextFile invokes Capacitor saveDocument when running inside native Android APK', async () => {
    const g = globalThis as unknown as {
      window?: Record<string, unknown>;
    };
    const prevWindow = g.window;
    const savedPayloads: Array<{ filename: string; content: string; mimeType: string }> = [];
    const notifications: string[] = [];

    g.window = {
      Capacitor: {
        isNativePlatform: () => true,
        getPlatform: () => 'android',
        Plugins: {
          AnNahdaGoogleAuth: {
            saveDocument: async (opts: { filename: string; content: string; mimeType: string }) => {
              savedPayloads.push(opts);
              return { saved: true, filename: opts.filename, folder: 'Downloads/An-Nahda' };
            },
          },
        },
      },
    };

    try {
      const ok = downloadTextFile({
        content: '<html><body>Marksheet</body></html>',
        filename: 'Academic_Transcript_Roll_3_আফিয়া_2026.html',
        mimeType: 'text/html',
        lang: 'bn',
        onNotify: (msg) => notifications.push(msg),
      });
      expect(ok).toBe(true);
      await new Promise((r) => setTimeout(r, 10));
      expect(savedPayloads).toHaveLength(1);
      expect(savedPayloads[0].filename).toBe('Academic_Transcript_Roll_3_আফিয়া_2026.html');
      expect(savedPayloads[0].content.startsWith('\uFEFF')).toBe(true);
      expect(notifications[0]).toContain('Downloads/An-Nahda');
    } finally {
      g.window = prevWindow;
    }
  });

  test('ExamResultsView, App shell, and RoleDashboards maintain mobile modal stacking, Mark Sheet header, and December priority', () => {
    const examSrc = readFileSync('src/components/ExamResultsView.tsx', 'utf8');
    const navSrc = readFileSync('src/components/exam/ExamResultTabNav.tsx', 'utf8');
    const sheetSrc = readFileSync('src/components/exam/MarksheetArticle.tsx', 'utf8');
    const combinedExam = `${examSrc}\n${navSrc}\n${sheetSrc}`;
    expect(examSrc).toContain('PDF ডাউনলোড');
    expect(navSrc).toContain('নম্বর এন্ট্রি');
    expect(navSrc).toContain('ট্রান্সক্রিপ্ট');
    expect(navSrc).toContain('এডমিট কার্ড');
    expect(examSrc).toContain('Mark_Sheet${rollTag}');
    expect(examSrc).toContain('downloadTextFile({');
    expect(examSrc).toContain('exportPrintablePdfFile(');
    expect(sheetSrc).toContain('Full Marks');
    expect(sheetSrc).toContain('Highest Marks');
    expect(combinedExam).not.toContain('Pass Marks');
    expect(sheetSrc).toContain('Marks Obtained');
    expect(combinedExam).not.toContain('(Obtaining)');
    expect(examSrc).toContain('onSaveResultsBatch={onSaveResultsBatch}');
    expect(combinedExam).toContain('liveTotalObtained');
    expect(combinedExam).not.toContain('আদর্শ বোর্ড পাঠ্যক্রমের অমিল');
    const settingsStateSrc = readFileSync('src/components/settings/useSettingsState.ts', 'utf8');
    expect(settingsStateSrc).toContain('detectCurriculumMismatch');

    const cssSrc = readFileSync('src/index.css', 'utf8');
    expect(cssSrc).toContain(':not(.marksheet-sheet *)');

    const appSrc = readFileSync('src/App.tsx', 'utf8');
    const bottomNavSrc = readFileSync('src/components/app/AppBottomNav.tsx', 'utf8');
    expect(appSrc).not.toContain('<div className="relative z-10 flex-1 min-w-0 flex flex-col">');
    expect(bottomNavSrc).toContain("const isResultSeason = getAcademicSeasonPhase().primaryAction === 'results';");

    const dashDataSrc = readFileSync('src/components/dashboards/useRoleDashboardData.tsx', 'utf8');
    const guardianDetailsSrc = readFileSync('src/components/dashboards/GuardianDetailsSection.tsx', 'utf8');
    expect(dashDataSrc).toContain('renderDecemberResultCommandCard');
    expect(guardianDetailsSrc).toContain("season.key === 'annual_exam'");
  });

  test('calculateStudentExamSummary applies BMEB optional subject bonus GPA rule', () => {
    const comp1: ExamSubject = {
      id: 'c1', classId: 'class-9', code: '101', nameBn: 'কুরআন', nameEn: 'Quran',
      fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33, order: 1, updatedAt: null,
    };
    const comp2: ExamSubject = {
      id: 'c2', classId: 'class-9', code: '103', nameBn: 'হাদিস', nameEn: 'Hadith',
      fullMarks: 100, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0, passMarks: 33, order: 2, updatedAt: null,
    };
    const opt: ExamSubject = {
      id: 'o1', classId: 'class-9', code: '113', nameBn: 'কৃষি শিক্ষা', nameEn: 'Agriculture',
      fullMarks: 100, writtenMarks: 75, mcqMarks: 25, oralPracticalMarks: 0, passMarks: 33, order: 3, isOptional: true, updatedAt: null,
    };

    // Compulsory A (4.0) + A (4.0) + Optional A+ (5.0 => bonus 3.0) => (4+4+3)/2 capped at 5.0
    const boosted = calculateStudentExamSummary([comp1, comp2, opt], {
      c1: { written: 72, mcq: 0, oral: 0, total: 72, directTotal: true },
      c2: { written: 72, mcq: 0, oral: 0, total: 72, directTotal: true },
      o1: { written: 85, mcq: 0, oral: 0, total: 85, directTotal: true },
    });
    expect(boosted.passed).toBe(true);
    expect(boosted.gpa).toBe(5.0);
    expect(boosted.letterGrade).toBe('A+');

    // Failing optional subject does NOT fail student when compulsory subjects pass
    const optionalFail = calculateStudentExamSummary([comp1, comp2, opt], {
      c1: { written: 75, mcq: 0, oral: 0, total: 75, directTotal: true },
      c2: { written: 75, mcq: 0, oral: 0, total: 75, directTotal: true },
      o1: { written: 15, mcq: 0, oral: 0, total: 15, directTotal: true },
    });
    expect(optionalFail.passed).toBe(true);
    expect(optionalFail.gpa).toBe(4.0);
  });
});

describe('normalized mobile number search and class-first student list with sibling grouping', () => {
  test('phoneMatchesQuery and studentMatchesSearch match Bengali/English digits, +880, dashes, spaces, and secondary phone without polluting short rolls', () => {
    const stu = makeStudent({
      id: 'stu-phone-1',
      classRoll: 5,
      admissionNo: '2026-0205',
      nameBn: 'রাফি আহমেদ',
      guardianPhone: '০১৭১১-২২৩ ৩৪৪',
      guardianPhone2: '+880 1987-654321',
    });

    // Primary phone variants
    expect(phoneMatchesQuery(stu.guardianPhone, '01711223344')).toBe(true);
    expect(phoneMatchesQuery(stu.guardianPhone, '০১৭১১২২৩৩৪৪')).toBe(true);
    expect(phoneMatchesQuery(stu.guardianPhone, '+8801711223344')).toBe(true);
    expect(phoneMatchesQuery(stu.guardianPhone, '880 1711-223344')).toBe(true);
    expect(phoneMatchesQuery(stu.guardianPhone, '1711223344')).toBe(true);
    expect(phoneMatchesQuery(stu.guardianPhone, '223344')).toBe(true);
    expect(phoneMatchesQuery(stu.guardianPhone, '017')).toBe(true);

    // Secondary phone via studentMatchesSearch
    expect(studentMatchesSearch(stu, '01987654321')).toBe(true);
    expect(studentMatchesSearch(stu, '০১৯৮৭-৬৫৪৩২১')).toBe(true);
    expect(studentMatchesSearch(stu, '01711223344')).toBe(true);

    // Short numeric roll queries must NOT falsely match every phone containing "1"
    expect(phoneMatchesQuery('01711223344', '1')).toBe(false);
    expect(studentMatchesSearch(stu, '1')).toBe(false);
    expect(studentMatchesSearch(stu, '5')).toBe(true);
    expect(studentMatchesSearch(stu, '৫')).toBe(true);
  });

  test('StudentsAndMissingView defaults to class totals only with drill-down, groups siblings together, and uses studentMatchesSearch everywhere', () => {
    const src = readFileSync('src/components/StudentsAndMissingView.tsx', 'utf8');
    expect(src).toContain('isClassOverviewMode');
    expect(src).toContain('শ্রেণিভিত্তিক শিক্ষার্থী তালিকা');
    expect(src).toContain('সর্বমোট (');
    expect(src).toContain('groupedSearchResults');
    expect(src).toContain('সহোদর পরিবার');
    expect(src).toContain('renderSiblingInlineList');
    expect(src).toContain('সহোদর / একই পরিবারের শিক্ষার্থী');
    expect(src).toContain('otherClassSearchCount');
    expect(src).toContain('archivedSearchCount');
    expect(src).toContain('studentMatchesSearch(');
    expect(src).toContain('সকল শ্রেণি');
    expect(src).toContain('বিস্তারিত');

    const feesSrc = readFileSync('src/components/FeesView.tsx', 'utf8');
    expect(feesSrc).toContain('studentMatchesSearch(row.student, searchText)');

    const modalSrc = readFileSync('src/components/StudentModal.tsx', 'utf8');
    expect(modalSrc).toContain('studentMatchesSearch(s, siblingSearch)');
  });
});

describe('local-first Firestore cachePolicy, diff guardian sync & batch marks', () => {
  test('tab scopes isolate routine, holidays, exam_schedules, and staff_admin away from overview/students', () => {
    const overviewScopes = getRequiredScopesForTab('overview', 'admin');
    expect(overviewScopes).not.toContain('routine');
    expect(overviewScopes).not.toContain('holidays');
    expect(overviewScopes).not.toContain('exam_schedules');
    expect(overviewScopes).not.toContain('staff_admin');

    const studentsScopes = getRequiredScopesForTab('students', 'teacher');
    expect(studentsScopes).toEqual(['public_core', 'students', 'fees']);

    const routineScopes = getRequiredScopesForTab('routine', 'teacher');
    expect(routineScopes).toContain('routine');

    const guardianOverview = getRequiredScopesForTab('overview', 'guardian');
    expect(guardianOverview).toContain('messages');
  });

  test('shouldRefreshFromServer respects TTL when cached docs are available', () => {
    const store = new Map<string, string>();
    const prevStorage = (globalThis as { localStorage?: Storage }).localStorage;
    (globalThis as { localStorage?: unknown }).localStorage = {
      get length() {
        return store.size;
      },
      key(i: number) {
        return Array.from(store.keys())[i] ?? null;
      },
      getItem(k: string) {
        return store.get(k) ?? null;
      },
      setItem(k: string, v: string) {
        store.set(k, v);
      },
      removeItem(k: string) {
        store.delete(k);
      },
      clear() {
        store.clear();
      },
    };

    try {
      clearCollectionSyncTimestamps('ws-test');
      expect(shouldRefreshFromServer('ws-test', 'holidays', LOW_CHURN_TTL_MS, false, 1000)).toBe(true);
      markCollectionSynced('ws-test', 'holidays', 1000);
      expect(shouldRefreshFromServer('ws-test', 'holidays', LOW_CHURN_TTL_MS, true, 1000 + 60_000)).toBe(false);
      expect(
        shouldRefreshFromServer('ws-test', 'holidays', LOW_CHURN_TTL_MS, true, 1000 + LOW_CHURN_TTL_MS + 1)
      ).toBe(true);
    } finally {
      if (prevStorage === undefined) {
        delete (globalThis as { localStorage?: Storage }).localStorage;
      } else {
        (globalThis as { localStorage?: Storage }).localStorage = prevStorage;
      }
    }
  });

  test('guardianAccessContentSignature produces deterministic fingerprints for unchanged records', () => {
    const a = guardianAccessContentSignature({
      status: 'active',
      studentIds: ['s2', 's1'],
      students: [
        { id: 's2', nameBn: 'ব', nameEn: 'B', classId: 'c1', classRoll: 2 },
        { id: 's1', nameBn: 'অ', nameEn: 'A', classId: 'c1', classRoll: 1 },
      ],
    });
    const b = guardianAccessContentSignature({
      status: 'active',
      studentIds: ['s1', 's2'],
      students: [
        { id: 's1', nameBn: 'অ', nameEn: 'A', classId: 'c1', classRoll: 1 },
        { id: 's2', nameBn: 'ব', nameEn: 'B', classId: 'c1', classRoll: 2 },
      ],
    });
    const c = guardianAccessContentSignature({
      status: 'active',
      studentIds: ['s1', 's2'],
      students: [
        { id: 's1', nameBn: 'অ', nameEn: 'A', classId: 'c1', classRoll: 1 },
        { id: 's2', nameBn: 'ব', nameEn: 'B', classId: 'c2', classRoll: 5 },
      ],
    });
    expect(a).toBe(b);
    expect(a).not.toBe(c);
  });

  test('workspaceService & App wire IndexedDB cache-first reads, concise cache banner, diff guardian sync, and writeBatch bulk mark saving', () => {
    const guardianWsSrc = readFileSync('src/lib/workspace/guardianAccounts.ts', 'utf8');
    const batchWsSrc = readFileSync('src/lib/workspace/examResultsBatch.ts', 'utf8');
    const countedWsSrc = readFileSync('src/lib/workspace/firestoreCounted.ts', 'utf8');
    expect(guardianWsSrc).toContain('guardianAccessContentSignature');
    expect(batchWsSrc).toContain('export async function saveExamResultsBatch');
    expect(batchWsSrc).toContain('fsWriteBatch(db)');
    expect(countedWsSrc).toContain('writeBatch as fsWriteBatch');

    const loaderHelperSrc = readFileSync('src/hooks/app/scopedLoaderHelpers.ts', 'utf8');
    const statusBannerSrc = readFileSync('src/components/app/AppStatusBanners.tsx', 'utf8');
    const appStateSrc = readFileSync('src/hooks/app/useAppState.ts', 'utf8');
    const resultsTabSrc = readFileSync('src/components/app/AppResultsTab.tsx', 'utf8');
    expect(loaderHelperSrc).toContain('getDocsFromCache');
    expect(statusBannerSrc).toContain('ফোনে জমা তথ্য দেখানো হচ্ছে');
    expect(appStateSrc).toContain('getRequiredScopesForTab');
    expect(resultsTabSrc).toContain('saveExamResultsBatch');

    const panelSrc = readFileSync('src/components/v2/TeacherExamToolsPanel.tsx', 'utf8');
    expect(panelSrc).toContain('onSaveResultsBatch');
  });

  test('targeted guardianAccess sync avoids full-collection scans and App avoids eager onSnapshot/auto-rebuild', () => {
    expect(PUBLIC_NOTICE_TTL_MS).toBeGreaterThan(0);
    expect(PUBLIC_NOTICE_TTL_MS).toBeLessThan(MEDIUM_CHURN_TTL_MS);
    expect(MEDIUM_CHURN_TTL_MS).toBeLessThan(LOW_CHURN_TTL_MS);
    expect(MANUAL_SYNC_COOLDOWN_MS).toBeGreaterThanOrEqual(5000);

    const guardianWsSrc = readFileSync('src/lib/workspace/guardianAccounts.ts', 'utf8');
    const wsHelperSrc = `${readFileSync('src/lib/workspace/workspaceProfile.ts', 'utf8')}\n${readFileSync('src/lib/workspace/guardianSessionAndAccess.ts', 'utf8')}`;
    expect(guardianWsSrc).toContain('async function syncGuardianAccessForAffectedStudents');
    expect(guardianWsSrc).not.toContain('syncGuardianAccessQuietly');
    expect(guardianWsSrc).toContain('getDocsFromCache');
    expect(wsHelperSrc).toContain('getDocFromCache');

    const deltaSrc = readFileSync('src/hooks/app/useExamResultsLiveDelta.ts', 'utf8');
    const scopedSyncSrc = readFileSync('src/hooks/app/useAppScopedSync.ts', 'utf8');
    const coreSyncSrc = readFileSync('src/hooks/app/useAppCoreSync.ts', 'utf8');
    const statusBannerSrc = readFileSync('src/components/app/AppStatusBanners.tsx', 'utf8');
    const combinedAppLogic = `${readFileSync('src/App.tsx', 'utf8')}\n${deltaSrc}\n${scopedSyncSrc}\n${coreSyncSrc}\n${readFileSync('src/hooks/app/useAppAuthSession.ts', 'utf8')}`;
    // Only ONE bounded delta-only onSnapshot is allowed (for live examResults marks sync).
    const snapshotCalls = combinedAppLogic.match(/\bonSnapshot\(/g) || [];
    expect(snapshotCalls.length).toBeLessThanOrEqual(1);
    expect(deltaSrc).toContain("where('updatedAt', '>', sinceTs)");
    expect(deltaSrc).toContain('isPageVisible');
    expect(combinedAppLogic).not.toContain('void rebuildGuardianAccess(workspace.id)');
    expect(combinedAppLogic).not.toContain('forceServerSyncRef');
    expect(coreSyncSrc).toContain('handleManualSync');
    expect(statusBannerSrc).toContain('নতুন তথ্য আনুন');
    expect(scopedSyncSrc).toContain('PUBLIC_NOTICE_TTL_MS');
  });
});

describe('smartMarkListParser (লিষ্ট থেকে নম্বর)', () => {
  const classes: AcademicClass[] = [
    {
      id: 'class-1',
      nameBn: '১ম শ্রেণি',
      nameEn: 'Class 1',
      level: 'ebtedayee',
      order: 3,
      previousCount: 0,
      monthlyFee: 500,
      examFee: 200,
      updatedAt: null,
    },
    {
      id: 'class-2',
      nameBn: '২য় শ্রেণি',
      nameEn: 'Class 2',
      level: 'ebtedayee',
      order: 4,
      previousCount: 0,
      monthlyFee: 500,
      examFee: 200,
      updatedAt: null,
    },
  ];

  const subjects: ExamSubject[] = [
    {
      id: 'c1-bangla',
      classId: 'class-1',
      code: '306',
      nameBn: 'বাংলা',
      nameEn: 'Bangla',
      fullMarks: 100,
      writtenMarks: 100,
      mcqMarks: 0,
      oralPracticalMarks: 0,
      passMarks: 33,
      order: 1,
      updatedAt: null,
    },
    {
      id: 'c1-math',
      classId: 'class-1',
      code: '308',
      nameBn: 'প্রাথমিক গণিত',
      nameEn: 'Mathematics',
      fullMarks: 100,
      writtenMarks: 100,
      mcqMarks: 0,
      oralPracticalMarks: 0,
      passMarks: 33,
      order: 2,
      updatedAt: null,
    },
    {
      id: 'c2-math',
      classId: 'class-2',
      code: '308',
      nameBn: 'প্রাথমিক গণিত',
      nameEn: 'Mathematics',
      fullMarks: 100,
      writtenMarks: 100,
      mcqMarks: 0,
      oralPracticalMarks: 0,
      passMarks: 33,
      order: 1,
      updatedAt: null,
    },
    {
      id: 'c2-gk',
      classId: 'class-2',
      code: '',
      nameBn: 'সাধারণ জ্ঞান',
      nameEn: 'General Knowledge',
      fullMarks: 50,
      writtenMarks: 50,
      mcqMarks: 0,
      oralPracticalMarks: 0,
      passMarks: 17,
      order: 2,
      updatedAt: null,
    },
    {
      id: 'c2-quran',
      classId: 'class-2',
      code: '301',
      nameBn: 'কুরআন মাজিদ',
      nameEn: 'Quran',
      fullMarks: 100,
      writtenMarks: 100,
      mcqMarks: 0,
      oralPracticalMarks: 0,
      passMarks: 33,
      order: 3,
      updatedAt: null,
    },
  ];

  const makeStu = (id: string, classId: string, roll: number, nameBn: string): StudentAdmission => ({
    id,
    admissionNo: id,
    classRoll: roll,
    studentType: 'new',
    nameBn,
    nameEn: '',
    fatherName: '',
    motherName: '',
    birthDate: '',
    birthRegNo: '',
    bloodGroup: '',
    classId,
    section: '',
    guardianName: '',
    guardianRelation: '',
    guardianPhone: '',
    guardianPhone2: '',
    address: '',
    admissionDate: '2026-01-01',
    hijriDateLabel: '',
    entryTime24: '09:00',
    submittedDocIds: [],
    docStatus: 'complete',
    notes: '',
    createdBy: 'test',
    createdAt: null,
    updatedAt: null,
  });

  const students: StudentAdmission[] = [
    makeStu('s2-1', 'class-2', 1, 'মোসাঃ আক্তারিনা খাতুন'),
    makeStu('s2-2', 'class-2', 2, 'সামিয়া ইসলাম'),
    makeStu('s2-3', 'class-2', 3, 'মোঃ রুম্মান হোসেন'),
    makeStu('s1-1', 'class-1', 1, 'আবু হুজাইফা'),
    makeStu('s1-2', 'class-1', 2, 'তানভীর আহমেদ'),
    makeStu('s1-3', 'class-1', 3, 'মোঃ রুম্মান আলী'),
  ];

  test('parses multi-class paste including concatenated WhatsApp lines and preserves untouched subjects without auto-publishing', () => {
    const raw = `২য় শ্রেণি
গণিত — সাধারণ জ্ঞান
১। আক্তারিনা — ৭৫ — ৩৮
২। সামিয়া — ৭৩ — ৪৭
৩। রুম্মান — ৮০ — Ab

১ম শ্রেণিবাংলা — গণিত১। আবু হুজাইফা — ৮৯ — ৭৩২। তানভীর — ৯০ — ৮৭৩। রুম্মান — 75 — 82`;

    const existingResults: ExamResult[] = [
      {
        id: '2026_annual_s2-1',
        examYear: '2026',
        term: 'annual',
        examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
        studentId: 's2-1',
        classId: 'class-2',
        marksBySubject: {
          'c2-quran': { written: 0, mcq: 0, oral: 0, total: 92, directTotal: true },
          'c2-math': { written: 0, mcq: 0, oral: 0, total: 70, directTotal: true },
        },
        totalObtained: 162,
        totalFullMarks: 250,
        gpa: 4.5,
        letterGrade: 'A',
        passed: true,
        published: false,
        updatedBy: 'test',
        updatedAt: null,
      },
    ];

    const resolved = resolveMarkList({
      rawText: raw,
      classes,
      students,
      examSubjects: subjects,
      existingResults,
      examYear: '2026',
      term: 'annual',
      defaultClassId: 'class-2',
      editableClassIds: null,
    });

    expect(resolved.length).toBe(2);
    expect(resolved[0].classId).toBe('class-2');
    expect(resolved[0].subjectIds).toEqual(['c2-math', 'c2-gk']);
    expect(resolved[0].rows.length).toBe(3);
    expect(resolved[0].rows[2].selectedStudentId).toBe('s2-3'); // Strictly Class 2 Rumman!
    expect(resolved[0].rows[2].absentFlags[1]).toBe(true);

    expect(resolved[1].classId).toBe('class-1');
    expect(resolved[1].subjectIds).toEqual(['c1-bangla', 'c1-math']);
    expect(resolved[1].rows.length).toBe(3);
    expect(resolved[1].rows[0].editedValues).toEqual(['89', '73']);
    expect(resolved[1].rows[1].editedValues).toEqual(['90', '87']);
    expect(resolved[1].rows[2].selectedStudentId).toBe('s1-3'); // Strictly Class 1 Rumman!
    expect(resolved[1].rows[0].autoSplit).toBe(true);

    const batch = buildBatchFromResolvedSections({
      sections: resolved,
      classes,
      students,
      examSubjects: subjects,
      existingResults,
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
    });

    expect(batch.blockingErrors).toEqual([]);
    expect(batch.studentCount).toBe(6);
    expect(batch.estimatedWrites).toBe(8); // 6 students + 2 logs
    expect(batch.overwriteCount).toBe(1); // s2-1 math changed 70 -> 75

    const s21 = batch.entries.find((e) => e.result.studentId === 's2-1')!;
    // Quran mark 92 preserved!
    expect(s21.result.marksBySubject['c2-quran'].total).toBe(92);
    expect(s21.result.marksBySubject['c2-math'].total).toBe(75);
    expect(s21.result.marksBySubject['c2-gk'].total).toBe(38);
    expect(s21.result.published).toBe(false);
  });

  test('flags ambiguous names, blocks over-max marks, and blocks duplicate students in same class', () => {
    const dupClassStudents = [
      makeStu('a1', 'class-2', 1, 'মোঃ রাহিম উদ্দিন'),
      makeStu('a2', 'class-2', 2, 'মোঃ রাহিম আলী'),
    ];
    const ambig = matchStudentInClass('রাহিম', dupClassStudents);
    expect(ambig.status).toBe('ambiguous');
    expect(ambig.winnerId).toBeNull();
    expect(ambig.candidates.length).toBe(2);

    const raw = `২য় শ্রেণি
গণিত — সাধারণ জ্ঞান
১। আক্তারিনা — ৮০ — ৮৯
২। আক্তারিনা খাতুন — ৭০ — ৪০`;
    const resolved = resolveMarkList({
      rawText: raw,
      classes,
      students,
      examSubjects: subjects,
      existingResults: [],
      examYear: '2026',
      term: 'annual',
      defaultClassId: 'class-2',
      editableClassIds: null,
    });
    expect(resolved[0].rows[0].overMaxFlags[1]).toBe(true); // 89 > 50!
    expect(resolved[0].rows[0].duplicateStudent).toBe(true);
    expect(resolved[0].rows[1].duplicateStudent).toBe(true);

    const batch = buildBatchFromResolvedSections({
      sections: resolved,
      classes,
      students,
      examSubjects: subjects,
      existingResults: [],
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
    });
    expect(batch.blockingErrors.length).toBeGreaterThanOrEqual(2);
  });

  test('ExamResultsView wires SmartListMarksModal with button restricted to authorized roles', () => {
    const viewSrc = readFileSync('src/components/ExamResultsView.tsx', 'utf8');
    expect(viewSrc).toContain('লিষ্ট থেকে নম্বর বসান');
    expect(viewSrc).toContain('<SmartListMarksModal');
    expect(viewSrc).toContain('(editableClassIds === null || editableClassIds.length > 0)');
  });
});



