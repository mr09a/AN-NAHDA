import { describe, expect, test } from 'bun:test';
import {
  enrollmentBackfillId,
  enrollmentEventLabel,
  enrollmentStatusLabel,
  nextAcademicYear,
  normalizeAcademicYear,
  sortEnrollmentHistory,
} from '../src/lib/enrollmentHistory';
import type { StudentEnrollmentHistory } from '../src/types/madrasa';

describe('enrollment history helpers', () => {
  test('normalizes academic years and computes the next year', () => {
    expect(normalizeAcademicYear('শিক্ষাবর্ষ ২০২৬')).toBe('2026');
    expect(normalizeAcademicYear('', '2025-01-10')).toBe('2025');
    expect(nextAcademicYear('2026')).toBe('2027');
  });

  test('backfill id is deterministic for duplicate prevention', () => {
    expect(enrollmentBackfillId('student-1', '2026')).toBe('student-1_2026_initial');
    expect(enrollmentBackfillId('student-1', '2026')).toBe(enrollmentBackfillId('student-1', '2026'));
  });

  test('labels are available in Bengali', () => {
    expect(enrollmentStatusLabel('promoted')).toContain('উত্তীর্ণ');
    expect(enrollmentEventLabel('restored')).toContain('সক্রিয়');
  });

  test('sorts newest history first', () => {
    const base = {
      studentId: 'student-1', classId: 'class-5', section: 'A', studentType: 'existing' as const,
      status: 'active' as const, eventType: 'admission' as const, startDate: '2026-01-01',
      endDate: '', previousEnrollmentId: '', changedByUid: 'admin', reason: '',
      updatedAt: null,
    };
    const rows = [
      { ...base, id: 'old', academicYear: '2025', createdAt: { toMillis: () => 1 } },
      { ...base, id: 'new', academicYear: '2026', createdAt: { toMillis: () => 2 } },
    ] as unknown as StudentEnrollmentHistory[];
    expect(sortEnrollmentHistory(rows).map((r) => r.id)).toEqual(['new', 'old']);
  });
});
