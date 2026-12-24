import { describe, expect, test } from 'vitest';
import { todayLocalDateKey, timestampToMillis } from '../src/lib/calendar';
import { summarizeFeeLedger } from '../src/lib/feeLedger';
import { sortAccountEntries } from '../src/lib/accounts';
import { dedupeExamResults } from '../src/lib/reportCard';
import { runWorkspaceIntegrityAudit } from '../src/lib/dataIntegrity';
import type {
  AcademicClass,
  AccountEntry,
  ExamResult,
  ExamSubject,
  FeePayment,
  StudentAdmission,
} from '../src/types/madrasa';

describe('calendar timestamp & local date hardening', () => {
  test('timestampToMillis parses live Firestore Timestamp, serialized JSON objects, Dates, numbers, and ISO strings', () => {
    expect(timestampToMillis({ toMillis: () => 1710000000000 })).toBe(1710000000000);
    expect(timestampToMillis({ seconds: 1710000, nanoseconds: 500_000_000 })).toBe(1710000500);
    expect(timestampToMillis({ _seconds: 1710000, _nanoseconds: 250_000_000 })).toBe(1710000250);
    expect(timestampToMillis(new Date('2026-03-15T12:00:00Z'))).toBe(Date.parse('2026-03-15T12:00:00Z'));
    expect(timestampToMillis(1700000000000)).toBe(1700000000000);
    expect(timestampToMillis('2026-03-15T00:00:00Z')).toBe(Date.parse('2026-03-15T00:00:00Z'));
    expect(timestampToMillis(null)).toBe(0);
    expect(timestampToMillis('not-a-date')).toBe(0);
  });

  test('todayLocalDateKey uses local calendar date instead of UTC midnight shift', () => {
    const localAfterMidnight = new Date(2026, 5, 1, 0, 15, 0); // June 1, 00:15 local time
    expect(todayLocalDateKey(localAfterMidnight)).toBe('2026-06-01');
  });

  test('fee ledger, account entries, and exam deduping sort accurately using plain JSON timestamps', () => {
    const payments = [
      {
        id: 'p1',
        entryType: 'payment',
        studentId: 's1',
        classId: 'c1',
        feeType: 'monthly',
        periodKey: '2026-04',
        periodLabelBn: 'এপ্রিল ২০২৬',
        periodLabelEn: 'April 2026',
        expectedAmount: 1000,
        paidAmount: 600,
        receiptNo: 'AN-2026-000001',
        dateKey: '2026-04-01',
        hijriDateLabel: '',
        collectedBy: 'Admin',
        notes: '',
        createdAt: { seconds: 1710000100, nanoseconds: 0 } as unknown as null,
      },
      {
        id: 'p2',
        entryType: 'payment',
        studentId: 's1',
        classId: 'c1',
        feeType: 'monthly',
        periodKey: '2026-04',
        periodLabelBn: 'এপ্রিল ২০২৬',
        periodLabelEn: 'April 2026',
        expectedAmount: 1000,
        paidAmount: 400,
        receiptNo: 'AN-2026-000002',
        dateKey: '2026-04-05',
        hijriDateLabel: '',
        collectedBy: 'Admin',
        notes: '',
        createdAt: { _seconds: 1710000200, _nanoseconds: 0 } as unknown as null,
      },
    ] as FeePayment[];

    const summary = summarizeFeeLedger(payments, 1000);
    expect(summary.expectedAmount).toBe(1000);
    expect(summary.paidAmount).toBe(1000);
    expect(summary.dueAmount).toBe(0);
    expect(summary.status).toBe('paid');

    const entries = [
      {
        id: 'a1',
        kind: 'income',
        categoryKey: 'donation',
        categoryLabelBn: 'অনুদান',
        amount: 500,
        dateKey: '2026-04-01',
        title: 'First',
        recordedBy: 'Admin',
        createdAt: { seconds: 1000, nanoseconds: 0 } as unknown as null,
      },
      {
        id: 'a2',
        kind: 'income',
        categoryKey: 'donation',
        categoryLabelBn: 'অনুদান',
        amount: 700,
        dateKey: '2026-04-01',
        title: 'Second',
        recordedBy: 'Admin',
        createdAt: { seconds: 2000, nanoseconds: 0 } as unknown as null,
      },
    ] as AccountEntry[];
    expect(sortAccountEntries(entries).map((e) => e.id)).toEqual(['a2', 'a1']);

    const results = [
      {
        id: '2026_annual_s1_old',
        examYear: '2026',
        term: 'annual',
        examTitle: 'বার্ষিক',
        studentId: 's1',
        classId: 'c1',
        marksBySubject: {},
        totalObtained: 80,
        totalFullMarks: 100,
        gpa: 5,
        letterGrade: 'A+',
        passed: true,
        published: true,
        updatedBy: 't1',
        updatedAt: { seconds: 1000, nanoseconds: 0 } as unknown as null,
      },
      {
        id: '2026_annual_s1_new',
        examYear: '2026',
        term: 'annual',
        examTitle: 'বার্ষিক',
        studentId: 's1',
        classId: 'c1',
        marksBySubject: {},
        totalObtained: 90,
        totalFullMarks: 100,
        gpa: 5,
        letterGrade: 'A+',
        passed: true,
        published: true,
        updatedBy: 't1',
        updatedAt: { seconds: 2000, nanoseconds: 0 } as unknown as null,
      },
    ] as ExamResult[];
    const deduped = dedupeExamResults(results);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].totalObtained).toBe(90);
  });
});

describe('workspace data integrity audit', () => {
  const classes: AcademicClass[] = [
    {
      id: 'c1',
      nameBn: 'প্রথম শ্রেণি',
      nameEn: 'Class 1',
      level: 'ebtedayee',
      order: 1,
      targetSeats: 40,
      updatedAt: null,
    },
  ];

  test('reports healthy when all records are consistent', () => {
    const students: StudentAdmission[] = [
      {
        id: 's1',
        admissionNo: '101',
        classRoll: 1,
        nameBn: 'আব্দুল্লাহ',
        nameEn: 'Abdullah',
        classId: 'c1',
        section: '',
        guardianName: 'করিম',
        guardianPhone: '01700000001',
        admissionDate: '2026-01-05',
        submittedDocIds: [],
        docStatus: 'complete',
        notes: '',
        createdBy: 'admin',
        createdAt: null,
        updatedAt: null,
      },
    ];
    const subjects: ExamSubject[] = [
      {
        id: 'sub1',
        classId: 'c1',
        code: '101',
        nameBn: 'বাংলা',
        nameEn: 'Bangla',
        fullMarks: 100,
        writtenMarks: 70,
        mcqMarks: 30,
        oralPracticalMarks: 0,
        passMarks: 33,
        order: 1,
        updatedAt: null,
      },
    ];
    const results: ExamResult[] = [
      {
        id: '2026_annual_s1',
        examYear: '2026',
        term: 'annual',
        examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
        studentId: 's1',
        classId: 'c1',
        marksBySubject: { sub1: { written: 60, mcq: 20, oral: 0, total: 80 } },
        totalObtained: 80,
        totalFullMarks: 100,
        gpa: 5,
        letterGrade: 'A+',
        passed: true,
        published: true,
        updatedBy: 'admin',
        updatedAt: null,
      },
    ];

    const report = runWorkspaceIntegrityAudit({
      students,
      classes,
      examSubjects: subjects,
      examResults: results,
      pendingOfflineCount: 0,
    });
    expect(report.healthy).toBe(true);
    expect(report.issues).toHaveLength(0);
  });

  test('detects duplicate rolls, orphan students, missing phones, invalid subjects, stale totals, and offline queue', () => {
    const students: StudentAdmission[] = [
      {
        id: 's1',
        admissionNo: '101',
        classRoll: 1,
        nameBn: 'আব্দুল্লাহ',
        nameEn: 'Abdullah',
        classId: 'c1',
        section: '',
        guardianName: 'করিম',
        guardianPhone: '01700000001',
        admissionDate: '2026-01-05',
        submittedDocIds: [],
        docStatus: 'complete',
        notes: '',
        createdBy: 'admin',
        createdAt: null,
        updatedAt: null,
      },
      {
        id: 's2',
        admissionNo: '102',
        classRoll: 1,
        nameBn: 'আব্দুর রহমান',
        nameEn: 'Abdur Rahman',
        classId: 'c1',
        section: '',
        guardianName: 'রহিম',
        guardianPhone: '',
        admissionDate: '2026-01-05',
        submittedDocIds: [],
        docStatus: 'pending',
        notes: '',
        createdBy: 'admin',
        createdAt: null,
        updatedAt: null,
      },
      {
        id: 's3',
        admissionNo: '103',
        classRoll: 2,
        nameBn: 'জাইদ',
        nameEn: 'Zaid',
        classId: 'missing-class',
        section: '',
        guardianName: 'সাঈদ',
        guardianPhone: '01800000002',
        admissionDate: '2026-01-05',
        submittedDocIds: [],
        docStatus: 'complete',
        notes: '',
        createdBy: 'admin',
        createdAt: null,
        updatedAt: null,
      },
    ];
    const subjects: ExamSubject[] = [
      {
        id: 'sub1',
        classId: 'c1',
        code: '101',
        nameBn: 'বাংলা ২য় পত্র',
        nameEn: 'Bangla 2nd',
        fullMarks: 50,
        writtenMarks: 50,
        mcqMarks: 0,
        oralPracticalMarks: 0,
        passMarks: 60, // intentionally invalid: pass > full
        order: 1,
        updatedAt: null,
      },
    ];
    const results: ExamResult[] = [
      {
        id: '2026_annual_s1',
        examYear: '2026',
        term: 'annual',
        examTitle: 'বার্ষিক পরীক্ষা ২০২৬',
        studentId: 's1',
        classId: 'c1',
        marksBySubject: { sub1: { written: 40, mcq: 0, oral: 0, total: 40 } },
        totalObtained: 80,
        totalFullMarks: 100, // stale after subject edited to 50
        gpa: 5,
        letterGrade: 'A+',
        passed: true,
        published: true,
        updatedBy: 'admin',
        updatedAt: null,
      },
    ];

    const report = runWorkspaceIntegrityAudit({
      students,
      classes,
      examSubjects: subjects,
      examResults: results,
      pendingOfflineCount: 2,
    });
    expect(report.healthy).toBe(false);
    const codes = report.issues.map((i) => i.code);
    expect(codes).toContain('duplicate_rolls');
    expect(codes).toContain('orphan_students');
    expect(codes).toContain('missing_phone');
    expect(codes).toContain('invalid_subjects');
    expect(codes).toContain('stale_results');
    expect(codes).toContain('offline_fee_queue');
  });
});
