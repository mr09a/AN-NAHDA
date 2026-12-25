import { describe, expect, it } from 'bun:test';
import {
  aggregateClassResultProgress,
  computeClassResultProgress,
} from '../src/lib/resultProgress';
import type { ExamResult, ExamSubject, StudentAdmission } from '../src/types/madrasa';

function makeStudent(id: string, classId: string, roll: number): StudentAdmission {
  return {
    id,
    classId,
    classRoll: roll,
    admissionNo: String(roll),
    nameBn: `শিক্ষার্থী ${roll}`,
    nameEn: `Student ${roll}`,
    studentType: 'existing',
  } as StudentAdmission;
}

function makeSubjects(classId: string, count: number): ExamSubject[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `${classId}-s${idx + 1}`,
    classId,
    nameBn: `বিষয় ${idx + 1}`,
    nameEn: `Subject ${idx + 1}`,
    fullMarks: 100,
    passMarks: 33,
    writtenMarks: 100,
    mcqMarks: 0,
    oralPracticalMarks: 0,
    order: idx + 1,
  }));
}

function makeResult(
  studentId: string,
  classId: string,
  subjectIds: string[],
  overrides: Partial<ExamResult> = {}
): ExamResult {
  const marksBySubject: ExamResult['marksBySubject'] = {};
  for (const sid of subjectIds) {
    marksBySubject[sid] = {
      subjectId: sid,
      written: 80,
      mcq: 0,
      oralPractical: 0,
      total: 80,
    };
  }
  return {
    id: `2026_annual_${studentId}`,
    studentId,
    classId,
    examYear: '2026',
    term: 'annual',
    examTitle: 'বার্ষিক পরীক্ষা 2026',
    marksBySubject,
    totalObtained: subjectIds.length * 80,
    totalFullMarks: subjectIds.length * 100,
    averagePercent: 80,
    gpa: 5,
    letterGrade: 'A+',
    passed: true,
    published: false,
    ...overrides,
  };
}

describe('Class and subject result progress (dashboard vs results consistency)', () => {
  it('never reports 100% when Class 2 students only have 2/7 subjects entered', () => {
    const students = Array.from({ length: 14 }, (_, i) => makeStudent(`c2-${i + 1}`, 'class-2', i + 1));
    const subjects = makeSubjects('class-2', 7);
    const results = students.map((s) =>
      makeResult(s.id, 'class-2', ['class-2-s1', 'class-2-s2'])
    );

    const progress = computeClassResultProgress({
      classId: 'class-2',
      students,
      configuredSubjects: subjects,
      examResults: results,
      examYear: '2026',
      term: 'annual',
    });

    expect(progress.studentCount).toBe(14);
    expect(progress.completeCount).toBe(0);
    expect(progress.partialCount).toBe(14);
    expect(progress.unstartedCount).toBe(0);
    expect(progress.remainingCount).toBe(14);
    expect(progress.passedCount).toBe(0); // partial results must NOT count as passed
    expect(progress.totalSubjects).toBe(7);
    expect(progress.completedSubjectsCount).toBe(2);
    expect(progress.remainingSubjectsCount).toBe(5);
    expect(progress.completionPct).toBe(29); // 28 / 98 = 28.57% -> 29%
    expect(progress.allCompleteAndPublished).toBe(false);
  });

  it('tracks completed, partial, and remaining subjects accurately for Class 6', () => {
    const students = Array.from({ length: 20 }, (_, i) => makeStudent(`c6-${i + 1}`, 'class-6', i + 1));
    const subjects = makeSubjects('class-6', 14);
    const fullFive = subjects.slice(0, 5).map((s) => s.id);
    const partialTwo = subjects.slice(5, 7).map((s) => s.id);

    const results = students.map((s, idx) =>
      makeResult(s.id, 'class-6', idx < 10 ? [...fullFive, ...partialTwo] : fullFive)
    );

    const progress = computeClassResultProgress({
      classId: 'class-6',
      students,
      configuredSubjects: subjects,
      examResults: results,
      examYear: '2026',
      term: 'annual',
    });

    expect(progress.totalSubjects).toBe(14);
    expect(progress.completedSubjectsCount).toBe(5);
    expect(progress.partialSubjectsCount).toBe(2);
    expect(progress.unstartedSubjectsCount).toBe(7);
    expect(progress.remainingSubjectsCount).toBe(9);
    expect(progress.startedSubjectsCount).toBe(7);
    expect(progress.completeCount).toBe(0);
    expect(progress.partialCount).toBe(20);
    expect(progress.completionPct).toBe(43); // (20*5 + 10*2) / (20*14) = 120 / 280 = 42.86%
  });

  it('caps rounding at 99% when even one student is missing one subject mark', () => {
    const students = Array.from({ length: 50 }, (_, i) => makeStudent(`s-${i + 1}`, 'class-4', i + 1));
    const subjects = makeSubjects('class-4', 10);
    const allSubjIds = subjects.map((s) => s.id);

    const results = students.map((s, idx) =>
      makeResult(s.id, 'class-4', idx === 49 ? allSubjIds.slice(0, 9) : allSubjIds)
    );

    const progress = computeClassResultProgress({
      classId: 'class-4',
      students,
      configuredSubjects: subjects,
      examResults: results,
      examYear: '2026',
    });

    // 499 / 500 = 99.8% which rounds to 100%, MUST cap at 99%
    expect(progress.completeCount).toBe(49);
    expect(progress.partialCount).toBe(1);
    expect(progress.remainingCount).toBe(1);
    expect(progress.completedSubjectsCount).toBe(9);
    expect(progress.remainingSubjectsCount).toBe(1);
    expect(progress.completionPct).toBe(99);
  });

  it('reports 100% and accurate pass/publish totals when all subjects are entered', () => {
    const students = [makeStudent('s1', 'class-1', 1), makeStudent('s2', 'class-1', 2)];
    const subjects = makeSubjects('class-1', 3);
    const allSubjIds = subjects.map((s) => s.id);

    const results = [
      makeResult('s1', 'class-1', allSubjIds, { published: true }),
      makeResult('s2', 'class-1', allSubjIds, { published: true }),
    ];

    const progress = computeClassResultProgress({
      classId: 'class-1',
      students,
      configuredSubjects: subjects,
      examResults: results,
      examYear: '2026',
    });

    expect(progress.completeCount).toBe(2);
    expect(progress.partialCount).toBe(0);
    expect(progress.passedCount).toBe(2);
    expect(progress.publishedCount).toBe(2);
    expect(progress.draftCompleteCount).toBe(0);
    expect(progress.completedSubjectsCount).toBe(3);
    expect(progress.remainingSubjectsCount).toBe(0);
    expect(progress.completionPct).toBe(100);
    expect(progress.allCompleteAndPublished).toBe(true);

    const agg = aggregateClassResultProgress([progress]);
    expect(agg.totalComplete).toBe(2);
    expect(agg.totalPassed).toBe(2);
    expect(agg.overallCompletionPct).toBe(100);
  });

  it('ignores non-annual term records when computing annual exam progress', () => {
    const students = [makeStudent('s1', 'class-3', 1)];
    const subjects = makeSubjects('class-3', 4);
    const allSubjIds = subjects.map((s) => s.id);

    const results = [
      makeResult('s1', 'class-3', allSubjIds, {
        id: '2026_first_s1',
        term: 'first',
        examTitle: 'প্রথম সাময়িক পরীক্ষা 2026',
        published: true,
      }),
    ];

    const progress = computeClassResultProgress({
      classId: 'class-3',
      students,
      configuredSubjects: subjects,
      examResults: results,
      examYear: '2026',
      term: 'annual',
    });

    expect(progress.completeCount).toBe(0);
    expect(progress.unstartedCount).toBe(1);
    expect(progress.completedSubjectsCount).toBe(0);
    expect(progress.remainingSubjectsCount).toBe(4);
    expect(progress.completionPct).toBe(0);
  });
});
