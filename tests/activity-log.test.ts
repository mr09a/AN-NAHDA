import { describe, expect, test } from 'bun:test';
import {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_MODULE_LABELS,
  ACTIVITY_ROLE_LABELS,
  buildActivityLogsCsv,
  filterActivityLogs,
  mapDailyLogMeta,
  sortActivityLogsNewestFirst,
} from '../src/lib/activityLog';
import {
  clearRecentActivityLogGuardForTests,
  shouldSkipDuplicateActivityWrite,
} from '../src/lib/workspace/activityAndDailyLogs';
import type { ActivityLog } from '../src/types/madrasa';

const makeLog = (overrides: Partial<ActivityLog> = {}): ActivityLog => ({
  id: 'act-1',
  dateKey: '2026-12-20',
  time24: '10:15:00',
  hijriDateLabel: '৯ রজব, ১৪৪৮ হিজরি',
  weekdayBn: 'রবিবার',
  actorUid: 'teacher-1',
  actorName: 'মাওলানা আব্দুল্লাহ',
  actorEmail: 'abdullah@example.com',
  actorRole: 'teacher',
  moduleKey: 'results',
  locationBn: 'নম্বর এন্ট্রি (৫ম শ্রেণি)',
  locationEn: 'Marks Entry (Class 5)',
  classId: 'class-5',
  actionType: 'exam_marks',
  targetId: 'stu-1',
  targetLabel: 'রোল ১',
  summaryBn: '৫ম শ্রেণির সাময়িক পরীক্ষার নম্বর সংরক্ষণ করেছেন',
  summaryEn: 'Saved term exam marks for Class 5',
  scope: 'academic',
  createdAt: null,
  ...overrides,
});

describe('activityLog helpers', () => {
  test('maps DailyLog action types cleanly into ActivityLog scopes and modules', () => {
    expect(mapDailyLogMeta('fee').scope).toBe('office');
    expect(mapDailyLogMeta('accounts').scope).toBe('office');
    expect(mapDailyLogMeta('exam').moduleKey).toBe('results');
    expect(mapDailyLogMeta('exam').scope).toBe('academic');
    expect(mapDailyLogMeta('routine').moduleKey).toBe('routine');
    expect(mapDailyLogMeta('settings').scope).toBe('system');
  });

  test('sorts activity logs newest first using timestamp or dateKey/time24 fallback', () => {
    const older = makeLog({
      id: 'act-old',
      dateKey: '2026-12-19',
      time24: '14:00:00',
    });
    const middle = makeLog({
      id: 'act-mid',
      dateKey: '2026-12-20',
      time24: '08:30:00',
    });
    const newest = makeLog({
      id: 'act-new',
      dateKey: '2026-12-20',
      time24: '11:45:10',
      createdAt: { toMillis: () => Date.parse('2026-12-20T11:45:10Z') },
    });
    const sorted = sortActivityLogsNewestFirst([older, newest, middle]);
    expect(sorted.map((x) => x.id)).toEqual(['act-new', 'act-mid', 'act-old']);
  });

  test('filters by date, actorUid, role, module, action, and keyword', () => {
    const logs = [
      makeLog({
        id: '1',
        actorUid: 'u1',
        actorName: 'উস্তাদ হামজা',
        actorRole: 'class_teacher',
        moduleKey: 'results',
        actionType: 'exam_publish',
        dateKey: '2026-12-20',
      }),
      makeLog({
        id: '2',
        actorUid: 'u2',
        actorName: 'হিসাবরক্ষক',
        actorRole: 'moderator',
        moduleKey: 'fees',
        actionType: 'fee',
        scope: 'office',
        dateKey: '2026-12-19',
        summaryBn: 'বেতন রসিদ তৈরি',
      }),
    ];

    expect(filterActivityLogs(logs, { actorUid: 'u1' }).map((x) => x.id)).toEqual(['1']);
    expect(filterActivityLogs(logs, { actorRole: 'moderator' }).map((x) => x.id)).toEqual(['2']);
    expect(filterActivityLogs(logs, { moduleKey: 'results' }).map((x) => x.id)).toEqual(['1']);
    expect(filterActivityLogs(logs, { actionType: 'fee' }).map((x) => x.id)).toEqual(['2']);
    expect(filterActivityLogs(logs, { dateKey: '2026-12-20' }).map((x) => x.id)).toEqual(['1']);
    expect(filterActivityLogs(logs, { search: 'বেতন রসিদ' }).map((x) => x.id)).toEqual(['2']);
  });

  test('builds CSV safely with Bengali labels and neutralizes formula cells', () => {
    const csv = buildActivityLogsCsv(
      [
        makeLog({
          actorName: '=CMD()',
          summaryBn: '+অ্যাকশন সম্পন্ন',
        }),
      ],
      'bn'
    );
    expect(csv).toContain('"তারিখ","সময়"');
    expect(csv).toContain("'=CMD()");
    expect(csv).toContain("'+অ্যাকশন সম্পন্ন");
    expect(ACTIVITY_ROLE_LABELS.teacher.bn).toBe('বিষয় শিক্ষক');
    expect(ACTIVITY_MODULE_LABELS.results.bn).toBe('পরীক্ষা ও ফলাফল');
    expect(ACTIVITY_ACTION_LABELS.login.bn).toBe('পোর্টালে প্রবেশ');
  });

  test('suppresses rapid duplicate exam_marks log bursts while keeping distinct students', () => {
    clearRecentActivityLogGuardForTests();
    const baseMs = 1_700_000_000_000;
    expect(
      shouldSkipDuplicateActivityWrite(
        'ws-1',
        'teacher-1',
        {
          actionType: 'exam_marks',
          classId: 'class-6',
          targetId: 'stu-1',
          summaryBn: 'আকাইদ ও ফিকহ: 1 জন শিক্ষার্থীর নম্বর সংরক্ষণ হয়েছে',
        },
        baseMs
      )
    ).toBe(false);

    // Paired duplicate log for same actor/class/student within 3s is skipped
    expect(
      shouldSkipDuplicateActivityWrite(
        'ws-1',
        'teacher-1',
        {
          actionType: 'exam_marks',
          classId: 'class-6',
          targetId: 'stu-1',
          summaryBn: 'মোট 1 জন শিক্ষার্থীর নম্বর একসাথে সংরক্ষণ হয়েছে',
        },
        baseMs + 500
      )
    ).toBe(true);

    // Distinct student saved 1s later is allowed
    expect(
      shouldSkipDuplicateActivityWrite(
        'ws-1',
        'teacher-1',
        {
          actionType: 'exam_marks',
          classId: 'class-6',
          targetId: 'stu-2',
          summaryBn: 'আকাইদ ও ফিকহ: 1 জন শিক্ষার্থীর নম্বর সংরক্ষণ হয়েছে',
        },
        baseMs + 1000
      )
    ).toBe(false);

    // Same student after >3s with a different summary is allowed
    expect(
      shouldSkipDuplicateActivityWrite(
        'ws-1',
        'teacher-1',
        {
          actionType: 'exam_marks',
          classId: 'class-6',
          targetId: 'stu-1',
          summaryBn: 'আকাইদ ও ফিকহ: নম্বর সংশোধন 75 -> 80',
        },
        baseMs + 4000
      )
    ).toBe(false);
  });
});
