import { describe, expect, test } from 'bun:test';
import {
  buildBulkDueReminderText,
  canApproveFeeDiscount,
  canEditPublishedExamResult,
  canRequestFeeDiscount,
  canRestoreArchivedStudent,
  canViewFullAuditLog,
  computeComplaintResponseStats,
  computeMeetingTaskStats,
  isMissingGuardianPhone,
  listArchivedStudents,
  listStudentsMissingGuardianPhone,
} from '../src/lib/governance';
import {
  buildAnonymousComplaintWriteData,
  canDirectEditClass,
  canReviewClassChangeRequest,
  FORBIDDEN_COMPLAINT_IDENTITY_KEYS,
} from '../src/lib/classChangeAccess';
import { findRoutineConflictsForEntry } from '../src/lib/i18n';
import type {
  ActivePortalRole,
  MeetingNote,
  RoutineEntry,
  StudentAdmission,
  TeacherComplaint,
} from '../src/types/madrasa';

const ALL_ROLES: ActivePortalRole[] = [
  'admin',
  'head_teacher',
  'moderator',
  'class_teacher',
  'subject_teacher',
  'guardian',
  'viewer',
];

describe('7-role governance permission matrix', () => {
  test('canEditPublishedExamResult allows only admin and head_teacher', () => {
    const allowed = ALL_ROLES.filter((r) => canEditPublishedExamResult(r));
    expect(allowed).toEqual(['admin', 'head_teacher']);
  });

  test('canRequestFeeDiscount allows admin, head_teacher, and moderator', () => {
    const allowed = ALL_ROLES.filter((r) => canRequestFeeDiscount(r));
    expect(allowed).toEqual(['admin', 'head_teacher', 'moderator']);
  });

  test('canApproveFeeDiscount allows only admin', () => {
    const allowed = ALL_ROLES.filter((r) => canApproveFeeDiscount(r));
    expect(allowed).toEqual(['admin']);
  });

  test('canRestoreArchivedStudent allows only admin and head_teacher', () => {
    const allowed = ALL_ROLES.filter((r) => canRestoreArchivedStudent(r));
    expect(allowed).toEqual(['admin', 'head_teacher']);
  });

  test('canViewFullAuditLog allows admin, head_teacher, and moderator', () => {
    const allowed = ALL_ROLES.filter((r) => canViewFullAuditLog(r));
    expect(allowed).toEqual(['admin', 'head_teacher', 'moderator']);
  });

  test('cross-class direct edit and approval matrix across all 7 roles', () => {
    expect(canDirectEditClass('admin', [], 'c2')).toBe(true);
    expect(canDirectEditClass('head_teacher', [], 'c2')).toBe(true);
    expect(canDirectEditClass('moderator', [], 'c2')).toBe(true);
    expect(canDirectEditClass('class_teacher', ['c1'], 'c1')).toBe(true);
    expect(canDirectEditClass('class_teacher', ['c1'], 'c2')).toBe(false);
    expect(canDirectEditClass('subject_teacher', ['c1'], 'c1')).toBe(true);
    expect(canDirectEditClass('subject_teacher', ['c1'], 'c2')).toBe(false);
    expect(canDirectEditClass('guardian', ['c1'], 'c1')).toBe(false);
    expect(canDirectEditClass('viewer', ['c1'], 'c1')).toBe(false);

    expect(canReviewClassChangeRequest('admin', [], 'c2')).toBe(true);
    expect(canReviewClassChangeRequest('head_teacher', [], 'c2')).toBe(true);
    expect(canReviewClassChangeRequest('moderator', [], 'c2')).toBe(false);
    expect(canReviewClassChangeRequest('class_teacher', ['c1'], 'c1')).toBe(true);
    expect(canReviewClassChangeRequest('class_teacher', ['c1'], 'c2')).toBe(false);
    expect(canReviewClassChangeRequest('subject_teacher', ['c1'], 'c1')).toBe(false);
    expect(canReviewClassChangeRequest('guardian', ['c1'], 'c1')).toBe(false);
    expect(canReviewClassChangeRequest('viewer', ['c1'], 'c1')).toBe(false);
  });
});

describe('missing phone & archived student helpers', () => {
  const sampleStudents = [
    { id: 's1', nameBn: 'আব্দুল্লাহ', guardianPhone: '01711223344', enrollmentStatus: 'active' },
    { id: 's2', nameBn: 'রাহমান', guardianPhone: '', guardianPhone2: '', enrollmentStatus: 'active' },
    { id: 's3', nameBn: 'ইউসুফ', guardianPhone: '০১৭১২৩৪৫৬৭৮', enrollmentStatus: 'active' },
    { id: 's4', nameBn: 'ইব্রাহিম', guardianPhone: '12345', guardianPhone2: '', enrollmentStatus: 'active' },
    { id: 's5', nameBn: 'হামজা', guardianPhone: '', enrollmentStatus: 'archived' },
  ] as StudentAdmission[];

  test('detects missing or invalid guardian phones including Bangla digits', () => {
    expect(isMissingGuardianPhone(sampleStudents[0])).toBe(false);
    expect(isMissingGuardianPhone(sampleStudents[1])).toBe(true);
    expect(isMissingGuardianPhone(sampleStudents[2])).toBe(false);
    expect(isMissingGuardianPhone(sampleStudents[3])).toBe(true);
  });

  test('listStudentsMissingGuardianPhone excludes archived students', () => {
    const missing = listStudentsMissingGuardianPhone(sampleStudents);
    expect(missing.map((s) => s.id)).toEqual(['s2', 's4']);
  });

  test('listArchivedStudents returns soft-deleted/archived students', () => {
    const archived = listArchivedStudents(sampleStudents);
    expect(archived.map((s) => s.id)).toEqual(['s5']);
  });
});

describe('meeting task accountability & complaint response stats', () => {
  test('computeMeetingTaskStats computes accurate progress percentage', () => {
    const notes = [
      { id: '1', category: 'task', status: 'done' },
      { id: '2', category: 'task', status: 'open' },
      { id: '3', category: 'task', status: 'done' },
      { id: '4', category: 'decision', status: 'open' },
      { id: '5', category: 'discussion', status: 'open' },
    ] as MeetingNote[];
    const stats = computeMeetingTaskStats(notes);
    expect(stats.totalNotes).toBe(5);
    expect(stats.totalTasks).toBe(3);
    expect(stats.doneTasks).toBe(2);
    expect(stats.openTasks).toBe(1);
    expect(stats.openDecisions).toBe(1);
    expect(stats.openDiscussions).toBe(1);
    expect(stats.completionPercent).toBe(67);
  });

  test('computeComplaintResponseStats stays strictly aggregate with zero identity keys', () => {
    const complaints = [
      { id: 'c1', status: 'open', adminReply: '' },
      { id: 'c2', status: 'reviewing', adminReply: 'তদন্ত চলছে' },
      { id: 'c3', status: 'resolved', adminReply: 'সমাধান হয়েছে' },
    ] as TeacherComplaint[];
    const stats = computeComplaintResponseStats(complaints);
    expect(stats).toEqual({
      total: 3,
      openCount: 1,
      reviewingCount: 1,
      resolvedCount: 1,
      repliedCount: 2,
      awaitingReplyCount: 1,
      resolutionPercent: 33,
    });
    for (const forbidden of FORBIDDEN_COMPLAINT_IDENTITY_KEYS) {
      expect(forbidden in stats).toBe(false);
    }

    const sanitized = buildAnonymousComplaintWriteData(
      {
        category: 'academic',
        subject: 'শ্রেণির পরিবেশ',
        message: 'কক্ষে আলো কম।',
        authorUid: 'leak',
        authorName: 'leak',
      } as never,
      '2026-12-30'
    );
    for (const forbidden of FORBIDDEN_COMPLAINT_IDENTITY_KEYS) {
      expect(forbidden in sanitized).toBe(false);
    }
  });
});

describe('due fee reminder formatting & early routine conflict detection', () => {
  test('buildBulkDueReminderText formats totals and missing-phone placeholders', () => {
    const text = buildBulkDueReminderText({
      madrasaName: 'আন-নাহদা মাদ্রাসা',
      periodLabelBn: 'জানুয়ারি ২০২৬',
      items: [
        { nameBn: 'আব্দুল্লাহ', classLabel: 'নূরানি', roll: 1, dueAmount: 500, phone: '01711223344' },
        { nameBn: 'রাহমান', classLabel: 'হিফজ', roll: 3, dueAmount: 700, phone: '' },
      ],
      lang: 'bn',
    });
    expect(text).toContain('মোট বকেয়া: 2 জন | ৳1200');
    expect(text).toContain('01711223344');
    expect(text).toContain('মোবাইল নেই');
  });

  test('findRoutineConflictsForEntry catches teacher, room, and class period clashes', () => {
    const existing: RoutineEntry[] = [
      {
        id: 'r1',
        classId: 'c1',
        dayOfWeek: 'sun',
        periodOrder: 1,
        startTime: '08:00',
        endTime: '08:45',
        subjectBn: 'আরবি',
        subjectEn: 'Arabic',
        teacherName: 'উস্তাদ করিম',
        room: 'রুম ১০১',
      },
    ];
    const teacherRoomClash = findRoutineConflictsForEntry(
      {
        dayOfWeek: 'sun',
        periodOrder: 1,
        startTime: '08:15',
        endTime: '09:00',
        classId: 'c2',
        teacherName: 'উস্তাদ করিম',
        room: 'রুম ১০১',
      },
      existing
    );
    expect(teacherRoomClash.map((c) => c.type).sort()).toEqual(['room', 'teacher']);

    const classClash = findRoutineConflictsForEntry(
      {
        dayOfWeek: 'sun',
        periodOrder: 1,
        startTime: '08:00',
        endTime: '08:45',
        classId: 'c1',
        teacherName: 'উস্তাদ রহিম',
        room: 'রুম ২০২',
      },
      existing
    );
    expect(classClash.some((c) => c.type === 'class')).toBe(true);
  });
});
