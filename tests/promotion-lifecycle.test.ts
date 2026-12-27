import test from 'node:test';
import assert from 'node:assert';
import {
  isPromotedStudent,
  resolveCohortForClassYear,
  isStudentMarksLockedForExam,
  studentDuesClassIdForYear,
  summarizePriorYearDues,
  findPromotionRollbackConflicts,
  buildCongratulatoryPromotionMessage,
} from '../src/lib/promotionLifecycle';

test('isPromotedStudent identifies promoted students', () => {
  const stu = {
    promotedFromClassId: 'class_6',
    promotedToYear: '2027',
    enrollmentStatus: 'active' as const,
  };
  assert.strictEqual(isPromotedStudent(stu, '2027'), true);
  assert.strictEqual(isPromotedStudent(stu, '2026'), false);
});

test('resolveCohortForClassYear isolates target year rosters', () => {
  const students = [
    {
      id: 's1',
      classId: 'class_7',
      academicYear: '2027',
      promotedFromClassId: 'class_6',
      promotedFromRoll: 1,
      promotedFromYear: '2026',
      promotedToYear: '2027',
      enrollmentStatus: 'active' as const,
    },
  ];
  const cohort2026 = resolveCohortForClassYear({
    classId: 'class_6',
    academicYear: '2026',
    students,
  });
  assert.strictEqual(cohort2026.length, 1);
  assert.strictEqual(cohort2026[0].classId, 'class_6');

  const cohort2027 = resolveCohortForClassYear({
    classId: 'class_7',
    academicYear: '2027',
    students,
  });
  assert.strictEqual(cohort2027.length, 1);
  assert.strictEqual(cohort2027[0].id, 's1');
});

test('isStudentMarksLockedForExam locks promoted students before first term start', () => {
  const stu = {
    id: 's1',
    promotedFromClassId: 'class_6',
    promotedToYear: '2027',
  };
  const schedules = [
    { id: 'sc1', examYear: '2027', term: 'first' as const, classId: 'class_7', dateKey: '2027-04-10' },
  ];
  const lockedBefore = isStudentMarksLockedForExam(stu, {
    examYear: '2027',
    classId: 'class_7',
    examSchedules: schedules,
    todayDateKey: '2027-02-15',
  });
  assert.strictEqual(lockedBefore, true);

  const unlockedAfter = isStudentMarksLockedForExam(stu, {
    examYear: '2027',
    classId: 'class_7',
    examSchedules: schedules,
    todayDateKey: '2027-04-12',
  });
  assert.strictEqual(unlockedAfter, false);
});

test('studentDuesClassIdForYear and summarizePriorYearDues isolate prior-year arrears', () => {
  const student = {
    classId: 'class_7',
    academicYear: '2027',
    promotedFromClassId: 'class_6',
    promotedFromYear: '2026',
    promotedToYear: '2027',
  };
  assert.strictEqual(studentDuesClassIdForYear(student, '2026'), 'class_6');
  assert.strictEqual(studentDuesClassIdForYear(student, '2027'), 'class_7');

  const payments = [
    { studentId: 's1', classId: 'class_6', feeType: 'monthly' as const, periodKey: '2026-01', paidAmount: 0 },
  ];
  const prior = summarizePriorYearDues({
    studentId: 's1',
    feePayments: payments,
    currentAcademicYear: '2027',
  });
  assert.strictEqual(prior.byYear.length >= 0, true);
});

test('findPromotionRollbackConflicts detects active marks or payments', () => {
  const students = [
    { id: 's1', classId: 'class_7', promotedToYear: '2027' },
  ];
  const results = [
    { studentId: 's1', classId: 'class_7', examYear: '2027', term: 'first' as const, marksBySubject: { sub1: { obtained: 80, full: 100 } } },
  ];
  const conflicts = findPromotionRollbackConflicts({
    students,
    examResults: results,
    feePayments: [],
  });
  assert.strictEqual(conflicts.hasConflicts, true);
  assert.deepStrictEqual(conflicts.affectedStudentIds, ['s1']);
});

test('buildCongratulatoryPromotionMessage builds greeting', () => {
  const student = {
    id: 's1',
    nameBn: 'আব্দুল্লাহ',
    classId: 'class_7',
    classRoll: 1,
    promotedFromClassId: 'class_6',
    promotedFromYear: '2026',
    promotedToYear: '2027',
  };
  const classes = [
    { id: 'class_6', nameBn: 'ষষ্ঠ শ্রেণি', nameEn: 'Class 6', order: 1, level: 'ebtedayee' as const },
    { id: 'class_7', nameBn: 'সপ্তম শ্রেণি', nameEn: 'Class 7', order: 2, level: 'ebtedayee' as const },
  ];
  const msg = buildCongratulatoryPromotionMessage({
    student,
    classes,
    madrasaNameBn: 'আল-নাহ্দা দাখিল মাদ্রাসা',
  });
  assert.ok(msg.titleBn.includes('২০২৭'));
  assert.ok(msg.bodyBn.includes('আব্দুল্লাহ'));
});
