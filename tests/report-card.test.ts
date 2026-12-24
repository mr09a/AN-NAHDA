import { describe, expect, test } from 'bun:test';
import {
  averagePercent,
  dedupeExamResults,
  diffExamMarks,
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
  recomputeExamResultWithSubjects,
  subjectEntryFromParts,
  subjectEntryFromTotal,
  subjectEntryToParts,
  subjectEntryToTotal,
} from '../src/lib/curriculum';
import { buildMarksheetBatchBundle } from '../src/lib/v2/marksheetDocument';
import { buildTabulationCsv } from '../src/lib/v2/teacherTools';
import type { AcademicClass, ExamResult, ExamSubject, StudentAdmission } from '../src/types/madrasa';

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

  test('changing subjects (100 -> 50) dynamically updates totalFullMarks, totalObtained, GPA, CSV, and marksheet', () => {
    const bangla2Updated: ExamSubject = {
      id: 'class-6-subj-2',
      classId: 'class-6',
      code: '102',
      nameBn: 'বাংলা ২য় পত্র',
      nameEn: 'Bangla 2nd Paper',
      fullMarks: 50,
      writtenMarks: 50,
      mcqMarks: 0,
      oralPracticalMarks: 0,
      passMarks: 33, // stale copied pass marks must normalize to 17
      order: 1,
      updatedAt: null,
    };
    const english2Updated: ExamSubject = {
      id: 'class-6-subj-4',
      classId: 'class-6',
      code: '108',
      nameBn: 'ইংরেজি ২য় পত্র',
      nameEn: 'English 2nd Paper',
      fullMarks: 50,
      writtenMarks: 50,
      mcqMarks: 0,
      oralPracticalMarks: 0,
      passMarks: 17,
      order: 2,
      updatedAt: null,
    };
    const staleSavedResult = result({
      id: '2026_annual_stu-1',
      studentId: 'stu-1',
      classId: 'class-6',
      totalObtained: 95,
      totalFullMarks: 200, // saved back when each subject was 100
      gpa: 2.0,
      letterGrade: 'C',
      passed: false,
      marksBySubject: {
        'class-6-subj-2': { written: 40, mcq: 0, oral: 0, total: 40 },
        'class-6-subj-4': { written: 45, mcq: 0, oral: 0, total: 45 },
      },
    });
    const updatedSubjects = [bangla2Updated, english2Updated];
    const live = recomputeExamResultWithSubjects(staleSavedResult, updatedSubjects);
    expect(live.totalFullMarks).toBe(100);
    expect(live.totalObtained).toBe(85);
    expect(live.averagePercent).toBe(85);
    expect(live.passed).toBe(true);
    expect(live.gpa).toBe(5);
    expect(live.letterGrade).toBe('A+');

    const cls: AcademicClass = {
      id: 'class-6',
      nameBn: 'ষষ্ঠ শ্রেণি',
      nameEn: 'Class Six',
      level: 'dakhil',
      previousCount: 0,
      order: 6,
    };
    const stu: StudentAdmission = {
      id: 'stu-1',
      admissionNo: 'A-101',
      nameBn: 'আবদুল্লাহ',
      nameEn: 'Abdullah',
      fatherName: 'রহমান',
      motherName: 'আমিনা',
      classId: 'class-6',
      classRoll: 1,
      studentType: 'existing',
      guardianPhone: '01700000000',
      address: '',
      admissionDate: '2026-01-01',
      admissionFee: 0,
      monthlyFee: 0,
      documents: {},
      createdAt: null,
      updatedAt: null,
    };

    const csv = buildTabulationCsv({
      classObj: cls,
      classStudents: [stu],
      classSubjects: updatedSubjects,
      resultsByStudentId: new Map([[stu.id, staleSavedResult]]),
      meritRankByStudentId: new Map([[stu.id, 1]]),
    });
    expect(csv).toContain('"85","100","85.0%","A+","5.00","1","Passed"');

    const bundle = buildMarksheetBatchBundle({
      scope: 'student',
      sortMode: 'roll',
      examYear: '2026',
      term: 'annual',
      examTitle: 'বার্ষিক পরীক্ষা 2026',
      madrasaNameEn: 'An-Nahda Madrasah',
      madrasaNameBn: 'আন-নাহদা মাদ্রাসা',
      classes: [cls],
      students: [stu],
      examSubjects: updatedSubjects,
      examResults: [staleSavedResult],
      selectedClassId: 'class-6',
      selectedStudentId: 'stu-1',
    });
    expect(bundle.items[0]?.totalFullMarks).toBe(100);
    expect(bundle.items[0]?.liveTotalObtained).toBe(85);
    expect(bundle.items[0]?.displayGpa).toBe(5);
    expect(bundle.items[0]?.displayLetterGrade).toBe('A+');
  });
});

describe('diffExamMarks audit helper', () => {
  const subjects = [
    { id: 'bn', nameBn: 'বাংলা', nameEn: 'Bangla' },
    { id: 'math', nameBn: 'গণিত', nameEn: 'Math' },
  ];

  test('flags edits to already-published results with exact old->new values', () => {
    const prev = {
      published: true,
      marksBySubject: {
        bn: { written: 40, mcq: 20, oral: 0, total: 60 },
        math: { written: 70, mcq: 20, oral: 0, total: 90 },
      },
    };
    const next = {
      published: true,
      marksBySubject: {
        bn: { written: 52, mcq: 20, oral: 0, total: 72 },
        math: { written: 70, mcq: 20, oral: 0, total: 90 },
      },
    };
    const diff = diffExamMarks(prev as any, next as any, subjects);
    expect(diff.wasPublished).toBe(true);
    expect(diff.isNew).toBe(false);
    expect(diff.changedCount).toBe(1);
    expect(diff.items[0]).toEqual({
      subjectId: 'bn',
      subjectLabelBn: 'বাংলা',
      subjectLabelEn: 'Bangla',
      before: 60,
      after: 72,
    });
    expect(diff.summaryBn).toContain('প্রকাশিত ফল পরিবর্তন');
    expect(diff.summaryBn).toContain('বাংলা ৬০→৭২');
    expect(diff.summaryEn).toContain('Bangla 60→72');
  });

  test('marks brand new entries cleanly', () => {
    const diff = diffExamMarks(null, { published: false, marksBySubject: { math: 85 } } as any, subjects);
    expect(diff.isNew).toBe(true);
    expect(diff.wasPublished).toBe(false);
    expect(diff.changedCount).toBe(1);
    expect(diff.summaryBn).toContain('নতুন এন্ট্রি');
    expect(diff.summaryBn).toContain('গণিত —→৮৫');
  });
});


