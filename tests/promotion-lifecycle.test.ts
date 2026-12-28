import test from 'node:test';
import assert from 'node:assert';
import {
  isPromotedStudent,
  resolveCohortForClassYear,
  isStudentMarksLockedForExam,
  resolveExamMarksLockState,
  studentDuesClassIdForYear,
  summarizePriorYearDues,
  findPromotionRollbackConflicts,
  buildCongratulatoryPromotionMessage,
  buildMadrasaPromotionNoticeText,
} from '../src/lib/promotionLifecycle';

test('isPromotedStudent identifies promoted students and respects year filter', () => {
  const stu = {
    promotedFromClassId: 'class_6',
    promotedToYear: '2027',
    enrollmentStatus: 'active' as const,
  };
  assert.strictEqual(isPromotedStudent(stu, '2027'), true);
  assert.strictEqual(isPromotedStudent(stu, '2026'), false);
  assert.strictEqual(
    isPromotedStudent({ ...stu, enrollmentStatus: 'archived' as const }, '2027'),
    false
  );
});

test('resolveCohortForClassYear isolates target year rosters and preserves prior roll and type', () => {
  const students = [
    {
      id: 's1',
      classId: 'class_7',
      classRoll: 4,
      studentType: 'existing' as const,
      academicYear: '2027',
      promotedFromClassId: 'class_6',
      promotedFromRoll: 1,
      promotedFromYear: '2026',
      promotedFromStudentType: 'new' as const,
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
  assert.strictEqual(cohort2026[0].classRoll, 1);
  assert.strictEqual(cohort2026[0].studentType, 'new');

  // Future-year promoted student must NOT leak into prior-year target class.
  const targetIn2026 = resolveCohortForClassYear({
    classId: 'class_7',
    academicYear: '2026',
    students,
  });
  assert.strictEqual(targetIn2026.length, 0);

  const cohort2027 = resolveCohortForClassYear({
    classId: 'class_7',
    academicYear: '2027',
    students,
  });
  assert.strictEqual(cohort2027.length, 1);
  assert.strictEqual(cohort2027[0].id, 's1');
  assert.strictEqual(cohort2027[0].classRoll, 4);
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
    todayDateKey: '2027-04-10',
  });
  assert.strictEqual(unlockedAfter, false);
});

test('resolveExamMarksLockState covers unscheduled, locked, auto-unlocked, and override', () => {
  const promoted = {
    id: 's1',
    nameBn: 'আব্দুল্লাহ',
    classId: 'class_7',
    promotedFromClassId: 'class_6',
    promotedToYear: '2027',
  };
  const regular = {
    id: 's2',
    nameBn: 'রাশেদ',
    classId: 'class_7',
  };
  const schedules = [
    { id: 'sc1', examYear: '2027', term: 'first' as const, classId: 'class_7', dateKey: '2027-04-10' },
  ];

  // Unscheduled first term => locked with reasonType 'unscheduled'
  const unscheduled = resolveExamMarksLockState({
    examYear: '2027',
    term: 'first',
    classId: 'class_7',
    studentsInCohort: [promoted, regular],
    examSchedules: [],
    todayDateKey: '2027-02-01',
  });
  assert.strictEqual(unscheduled.locked, true);
  assert.strictEqual(unscheduled.partiallyLocked, true);
  assert.strictEqual(unscheduled.reasonType, 'unscheduled');
  assert.deepStrictEqual(Array.from(unscheduled.lockedStudentIds), ['s1']);

  // Scheduled in future => locked with reasonType 'before_first_term'
  const beforeStart = resolveExamMarksLockState({
    examYear: '2027',
    term: 'first',
    classId: 'class_7',
    studentsInCohort: [promoted],
    examSchedules: schedules,
    todayDateKey: '2027-03-01',
  });
  assert.strictEqual(beforeStart.allLocked, true);
  assert.strictEqual(beforeStart.reasonType, 'before_first_term');
  assert.strictEqual(beforeStart.firstTermStartDate, '2027-04-10');

  // Override unlocks temporarily while keeping reason metadata
  const overridden = resolveExamMarksLockState({
    examYear: '2027',
    term: 'first',
    classId: 'class_7',
    studentsInCohort: [promoted],
    examSchedules: schedules,
    todayDateKey: '2027-03-01',
    adminOverride: true,
  });
  assert.strictEqual(overridden.locked, false);
  assert.strictEqual(overridden.unlockedByOverride, true);

  // On/after start date => auto-unlocked
  const onStart = resolveExamMarksLockState({
    examYear: '2027',
    term: 'first',
    classId: 'class_7',
    studentsInCohort: [promoted],
    examSchedules: schedules,
    todayDateKey: '2027-04-10',
  });
  assert.strictEqual(onStart.locked, false);
  assert.strictEqual(onStart.unlockedByOverride, false);
  assert.strictEqual(onStart.reasonType, 'none');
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
    {
      studentId: 's1',
      classId: 'class_6',
      feeType: 'monthly' as const,
      periodKey: '2026-01',
      academicYear: '2026',
      expectedAmount: 1000,
      paidAmount: 400,
      dueAmount: 600,
    },
    {
      studentId: 's1',
      classId: 'class_7',
      feeType: 'monthly' as const,
      periodKey: '2027-01',
      academicYear: '2027',
      expectedAmount: 1200,
      paidAmount: 200,
      dueAmount: 1000,
    },
  ];
  const prior = summarizePriorYearDues({
    studentId: 's1',
    feePayments: payments,
    currentAcademicYear: '2027',
  });
  assert.strictEqual(prior.totalPriorDue, 600);
  assert.deepStrictEqual(prior.byYear, [{ year: '2026', dueAmount: 600 }]);
});

test('findPromotionRollbackConflicts detects both exam marks and fee payments', () => {
  const students = [
    { id: 's1', classId: 'class_7', promotedToYear: '2027' },
    { id: 's2', classId: 'class_7', promotedToYear: '2027' },
  ];
  const results = [
    {
      studentId: 's1',
      classId: 'class_7',
      examYear: '2027',
      term: 'first' as const,
      marksBySubject: { sub1: { obtained: 80, full: 100 } },
    },
  ];
  const payments = [
    {
      studentId: 's2',
      classId: 'class_7',
      feeType: 'monthly' as const,
      periodKey: '2027-01',
      academicYear: '2027',
      expectedAmount: 1000,
      paidAmount: 1000,
    },
  ];
  const conflicts = findPromotionRollbackConflicts({
    students,
    examResults: results,
    feePayments: payments,
  });
  assert.strictEqual(conflicts.hasConflicts, true);
  assert.strictEqual(conflicts.examResultCount, 1);
  assert.strictEqual(conflicts.feePaymentCount, 1);
  assert.deepStrictEqual(conflicts.affectedStudentIds.sort(), ['s1', 's2']);
});

test('buildCongratulatoryPromotionMessage and buildMadrasaPromotionNoticeText format Bengali notices', () => {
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
  assert.ok(msg.bodyBn.includes('ষষ্ঠ শ্রেণি'));
  assert.ok(msg.bodyBn.includes('সপ্তম শ্রেণি'));
  assert.ok(msg.bodyBn.includes('৳০'));

  const notice = buildMadrasaPromotionNoticeText({
    promotedStudents: [student],
    classes,
    madrasaNameBn: 'আল-নাহ্দা দাখিল মাদ্রাসা',
    targetYear: '2027',
  });
  assert.ok(notice.titleBn.includes('২০২৭'));
  assert.ok(notice.bodyBn.includes('সপ্তম শ্রেণি'));
  assert.ok(notice.bodyBn.includes('১ জন'));
});
