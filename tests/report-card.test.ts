import { describe, expect, test } from 'bun:test';
import {
  averagePercent,
  dedupeExamResults,
  effectiveFullMarks,
  effectivePassMarks,
  examResultId,
  isLegacyExamResult,
  isPublishedResult,
  meritRanks,
  resultTerm,
  resultsForClassTerm,
} from '../src/lib/reportCard';
import {
  calculateStudentExamSummary,
  subjectEntryFromParts,
  subjectEntryFromTotal,
  subjectEntryToParts,
  subjectEntryToTotal,
} from '../src/lib/curriculum';
import type { ExamResult, ExamSubject } from '../src/types/madrasa';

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

describe('direct total marks entry', () => {
  const subj = (id: string, fullMarks = 100): ExamSubject => ({
    id, classId: 'class-6', code: id, nameBn: id, nameEn: id,
    fullMarks, writtenMarks: 70, mcqMarks: 30, oralPracticalMarks: 0,
    passMarks: Math.round(fullMarks * 0.33), order: 1, updatedAt: null,
  });

  test('total entered in one box is the final mark; grade/GPA/merit follow', () => {
    const subjects = [subj('bangla'), subj('math'), subj('ict', 50)];
    const marks = {
      bangla: subjectEntryFromTotal(subjects[0], 85),
      math: subjectEntryFromTotal(subjects[1], 72),
      ict: subjectEntryFromTotal(subjects[2], 45),
    };
    expect(marks.bangla).toEqual({ written: 0, mcq: 0, oral: 0, total: 85, directTotal: true });
    const summary = calculateStudentExamSummary(subjects, marks);
    expect(summary.totalObtained).toBe(202);
    expect(summary.totalFullMarks).toBe(250);
    expect(summary.passed).toBe(true);
    expect(summary.gpa).toBe(4.67);
    expect(summary.letterGrade).toBe('A');
    const ranks = meritRanks([
      result({ studentId: 'direct', gpa: summary.gpa, totalObtained: summary.totalObtained }),
      result({ studentId: 'lower', gpa: 4.0, totalObtained: 180 }),
    ]);
    expect(ranks.get('direct')).toBe(1);
  });

  test('total cannot exceed full marks or go below zero', () => {
    expect(subjectEntryFromTotal(subj('x'), 140).total).toBe(100);
    expect(subjectEntryFromTotal(subj('ict', 50), 75).total).toBe(50);
    expect(subjectEntryFromTotal(subj('x'), -5).total).toBe(0);
  });

  test('part entry auto-sums and clamps each part', () => {
    const entry = subjectEntryFromParts(subj('bangla'), { written: 60, mcq: 25, oral: 10 });
    expect(entry).toEqual({ written: 60, mcq: 25, oral: 0, total: 85 });
    const summary = calculateStudentExamSummary([subj('bangla')], { bangla: entry });
    expect(summary.totalObtained).toBe(85);
    expect(summary.letterGrade).toBe('A+');
  });

  test('switching total <-> parts never loses the entered total', () => {
    const bangla = subj('bangla'); // written 70 + mcq 30
    const direct = subjectEntryFromTotal(bangla, 85);
    const asParts = subjectEntryToParts(bangla, direct);
    expect(asParts.total).toBe(85);
    expect(asParts.written + asParts.mcq + asParts.oral).toBe(85);
    expect(asParts.written).toBeLessThanOrEqual(70);
    expect(asParts.mcq).toBeLessThanOrEqual(30);
    // Back to total, then parts again: total and breakdown survive.
    const backToTotal = subjectEntryToTotal(bangla, asParts);
    expect(backToTotal.total).toBe(85);
    expect(subjectEntryToParts(bangla, backToTotal)).toEqual(asParts);
    // A real part breakdown is kept exactly through a round trip.
    const parts = subjectEntryFromParts(bangla, { written: 55, mcq: 20, oral: 0 });
    expect(subjectEntryToParts(bangla, subjectEntryToTotal(bangla, parts))).toEqual(parts);
    // Zero stays zero in both modes.
    expect(subjectEntryToParts(bangla, subjectEntryFromTotal(bangla, 0)).total).toBe(0);
    expect(subjectEntryToTotal(bangla, parts).total).toBe(75);
  });

  test('legacy part-based and direct-total entries mix in one result', () => {
    const subjects = [subj('bangla'), subj('math')];
    const summary = calculateStudentExamSummary(subjects, {
      bangla: { written: 55, mcq: 20, oral: 0, total: 75 },
      math: subjectEntryFromTotal(subjects[1], 90),
    });
    expect(summary.totalObtained).toBe(165);
    expect(summary.passed).toBe(true);
  });
});

describe('effective full/pass marks (marksheet)', () => {
  test('board standard pass marks: full 50 -> 17, full 100 -> 33', () => {
    expect(effectivePassMarks(50, 33)).toBe(17); // copied from a 100-mark subject
    expect(effectivePassMarks(100, 17)).toBe(33); // copied from a 50-mark subject
    expect(effectivePassMarks(100, 0)).toBe(33);
    expect(effectivePassMarks(50, undefined)).toBe(17);
    expect(effectivePassMarks(100, 150)).toBe(33); // above full marks
    expect(effectivePassMarks(30, null)).toBe(10); // ceil(33% of 30)
  });

  test('deliberately configured pass marks inside a sane band are kept', () => {
    expect(effectivePassMarks(100, 33)).toBe(33);
    expect(effectivePassMarks(50, 17)).toBe(17);
    expect(effectivePassMarks(100, 40)).toBe(40);
  });

  test('full marks never print as blank/0', () => {
    expect(effectiveFullMarks({ fullMarks: 50 })).toBe(50);
    expect(effectiveFullMarks({ fullMarks: 0, writtenMarks: 25, mcqMarks: 15, oralPracticalMarks: 10 })).toBe(50);
    expect(effectiveFullMarks({ fullMarks: undefined })).toBe(100);
  });
});
