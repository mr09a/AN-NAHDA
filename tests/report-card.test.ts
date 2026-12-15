import { describe, expect, test } from 'bun:test';
import {
  averagePercent,
  dedupeExamResults,
  examResultId,
  isLegacyExamResult,
  isPublishedResult,
  meritRanks,
  resultTerm,
  resultsForClassTerm,
} from '../src/lib/reportCard';
import type { ExamResult } from '../src/types/madrasa';

const result = (extra: Partial<ExamResult> = {}): ExamResult => ({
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
  updatedBy: 'office',
  updatedAt: null,
  ...extra,
});

describe('report card identity', () => {
  test('term is part of the document id, so terms cannot overwrite each other', () => {
    const first = examResultId('2026', 'first', 'student-1');
    const second = examResultId('2026', 'second', 'student-1');
    const annual = examResultId('2026', 'annual', 'student-1');
    expect(new Set([first, second, annual]).size).toBe(3);
    expect(first).toBe('2026_first_student-1');
    // Bengali-digit years normalise to the same id.
    expect(examResultId('২০২৬', 'first', 'student-1')).toBe(first);
  });

  test('legacy results without term/published are annual and need backfill', () => {
    const legacy = result({ id: '2026_student-1', term: undefined, published: undefined });
    expect(resultTerm(legacy)).toBe('annual');
    expect(isLegacyExamResult(legacy)).toBe(true);
    expect(isPublishedResult(legacy)).toBe(false);
    expect(resultTerm(result({ term: undefined, examTitle: 'প্রথম সাময়িক পরীক্ষা' }))).toBe('first');
  });

  test('dedupe shadows a legacy copy with its term-scoped copy', () => {
    const legacy = result({ id: '2026_student-1', term: undefined, published: undefined, totalObtained: 400 });
    const copy = result({ totalObtained: 450 });
    const deduped = dedupeExamResults([legacy, copy]);
    expect(deduped).toHaveLength(1);
    expect(deduped[0].id).toBe('2026_annual_student-1');
    // Different terms for the same student/year both survive.
    const first = result({ id: '2026_first_student-1', term: 'first' });
    expect(dedupeExamResults([legacy, copy, first])).toHaveLength(2);
  });
});

describe('report card summary', () => {
  test('average percent derives from totals when not stored', () => {
    expect(averagePercent(result())).toBe(90);
    expect(averagePercent(result({ averagePercent: 87.26 }))).toBe(87.3);
    expect(averagePercent(result({ totalFullMarks: 0, averagePercent: undefined }))).toBe(0);
  });

  test('merit ranks passed students only, with shared ranks on ties', () => {
    const ranks = meritRanks([
      result({ studentId: 'a', gpa: 5, totalObtained: 480 }),
      result({ studentId: 'b', gpa: 4.5, totalObtained: 450 }),
      result({ studentId: 'c', gpa: 4.5, totalObtained: 450 }),
      result({ studentId: 'd', gpa: 4, totalObtained: 420 }),
      result({ studentId: 'e', gpa: 0, totalObtained: 200, passed: false, letterGrade: 'F' }),
    ]);
    expect(ranks.get('a')).toBe(1);
    expect(ranks.get('b')).toBe(2);
    expect(ranks.get('c')).toBe(2);
    expect(ranks.get('d')).toBe(4);
    expect(ranks.has('e')).toBe(false);
  });

  test('class/term filter separates terms and years', () => {
    const rows = [
      result({ id: '1', term: 'first' }),
      result({ id: '2', term: 'annual' }),
      result({ id: '3', term: 'annual', classId: 'class-6' }),
      result({ id: '4', term: 'annual', examYear: '2025' }),
      result({ id: '5', term: undefined, published: undefined }),
    ];
    const annual = resultsForClassTerm(rows, 'class-5', '2026', 'annual');
    expect(annual.map((r) => r.id).sort()).toEqual(['2', '5']);
    expect(resultsForClassTerm(rows, 'class-5', '2026', 'first')).toHaveLength(1);
  });
});
