// Real Firebase Auth + Firestore emulator allow/deny tests.
//
// Run through `bun run test:emulator`, which starts only the local Auth and
// Firestore emulators with the demo project id `demo-an-nahda`. This file
// must never be pointed at a production Firebase project.

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const projectId = 'demo-an-nahda';
const firestoreHost = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const authHost = process.env.FIREBASE_AUTH_EMULATOR_HOST || '127.0.0.1:9099';
const [firestoreHostname, firestorePortText] = firestoreHost.split(':');

if (!projectId.startsWith('demo-')) {
  throw new Error('Emulator tests may only run with a demo-* project id.');
}

let passed = 0;
async function allow(name, promise) {
  await assertSucceeds(promise);
  passed += 1;
  console.log(`ok - ALLOW ${name}`);
}
async function deny(name, promise) {
  await assertFails(promise);
  passed += 1;
  console.log(`ok - DENY  ${name}`);
}

async function createAuthUser(email) {
  const response = await fetch(
    `http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ email, password: 'demo-password-123', returnSecureToken: true }),
    },
  );
  const body = await response.json();
  assert.equal(response.status, 200, `Auth emulator sign-up failed for ${email}: ${JSON.stringify(body)}`);
  assert.ok(body.localId, `Auth emulator did not return a uid for ${email}`);
  return body.localId;
}

const emails = {
  admin: 'admin@demo.invalid',
  adminSenior: 'admin-senior@demo.invalid',
  adminNew: 'admin-new@demo.invalid',
  moderator: 'moderator@demo.invalid',
  teacher: 'teacher@demo.invalid',
  classTeacher: 'class-teacher@demo.invalid',
  suspendedTeacher: 'suspended-teacher@demo.invalid',
  guardian: 'guardian@demo.invalid',
  pendingGuardian: 'pending-guardian@demo.invalid',
  suspendedGuardian: 'suspended-guardian@demo.invalid',
  invitee: 'invitee@demo.invalid',
  wrongInvitee: 'wrong-invitee@demo.invalid',
  unverifiedInvitee: 'unverified-invitee@demo.invalid',
  inviteStalePending: 'invite-stale-pending@demo.invalid',
  inviteSuspendedOwn: 'invite-suspended-own@demo.invalid',
  legacyOwner: 'legacy-owner@demo.invalid',
  impostor: 'impostor@demo.invalid',
  phoneGuardian: 'phone-guardian@demo.invalid',
  wrongPhoneGuardian: 'wrong-phone-guardian@demo.invalid',
  malformedAdmin: 'malformed-admin@demo.invalid',
  legacyEmailTeacher: 'legacy-email-teacher@demo.invalid',
  legacyWsAdmin: 'legacy-ws-admin@demo.invalid',
  suspendedMalformed: 'suspended-malformed@demo.invalid',
  googleClaimAdmin: 'google-claim-admin@demo.invalid',
  googleClaimTeacher: 'google-claim-teacher@demo.invalid',
  googleClaimLegacy: 'google-claim-legacy@demo.invalid',
  unverifiedClaim: 'unverified-claim@demo.invalid',
  unknownClaim: 'unknown-claim@demo.invalid',
  suspendedClaim: 'suspended-claim@demo.invalid',
  claimRawEmail: 'claim-raw-email@demo.invalid',
  claimLegacyShape: 'claim-legacy-shape@demo.invalid',
  claimOwnStale: 'claim-own-stale@demo.invalid',
  claimOwnOther: 'claim-own-other@demo.invalid',
  claimUpperEmail: 'claim-upper-email@demo.invalid',
};

const uids = {};
for (const [name, email] of Object.entries(emails)) {
  uids[name] = await createAuthUser(email);
}

const testEnv = await initializeTestEnvironment({
  projectId,
  firestore: {
    rules: readFileSync(join(root, 'firestore.rules'), 'utf8'),
    host: firestoreHostname,
    port: Number(firestorePortText),
  },
});

const ws = 'workspace-demo';
const now = new Date('2026-12-15T00:00:00Z');
const member = (uid, email, role, assignedClassIds = [], status = 'active') => ({
  uid, email, displayName: email.split('@')[0], role, assignedClassIds, status,
  createdAt: now, updatedAt: now,
});
const guardian = (uid, email) => ({
  uid, email, phone: '01000000000', displayName: email.split('@')[0],
  status: 'active', createdAt: now, updatedAt: now,
});
const student = (id, classId, roll) => ({
  admissionNo: `A-${roll}`, classRoll: roll, studentType: 'existing',
  nameBn: `শিক্ষার্থী ${roll}`, nameEn: `Student ${roll}`, fatherName: 'Private Father',
  birthRegNo: '1234567890', classId, section: 'A', guardianName: 'Private Guardian',
  guardianPhone: '01000000000', address: 'Private address', admissionDate: '2026-01-01',
  submittedDocIds: [], docStatus: 'complete', notes: 'Private note',
  createdBy: uids.admin, createdAt: now, updatedAt: now,
});
const directory = (id, classId, roll) => ({
  studentId: id, admissionNo: `A-${roll}`, classRoll: roll, studentType: 'existing',
  nameBn: `শিক্ষার্থী ${roll}`, nameEn: `Student ${roll}`, classId, section: 'A',
  admissionDate: '2026-01-01', submittedDocIds: [], docStatus: 'complete', updatedAt: now,
});
const subject = (classId, code) => ({
  classId, code, nameBn: 'কুরআন', nameEn: 'Quran', fullMarks: 100,
  writtenMarks: 70, mcqMarks: 20, oralPracticalMarks: 10, passMarks: 33,
  order: 1, updatedAt: now,
});
const result = (studentId, classId, total = 90, overrides = {}) => ({
  examYear: '2026', term: 'annual', examTitle: 'বার্ষিক পরীক্ষা 2026', studentId, classId,
  marksBySubject: { quran: { written: total, mcq: 0, oral: 0, total } },
  totalObtained: total, totalFullMarks: 100, averagePercent: total,
  gpa: 5, letterGrade: 'A+', passed: true, published: true, publishedAt: now,
  meritPosition: 1, updatedBy: uids.teacher, updatedAt: now, ...overrides,
});
const guardianMessage = (uid, role, overrides = {}) => ({
  studentId: 'student-1', classId: 'class-5', type: 'general',
  titleBn: 'বার্তা', bodyBn: 'আসসালামু আলাইকুম। মাদ্রাসা থেকে বার্তা।',
  batchId: 'gmsg-batch-test', senderUid: uid, senderName: role, senderRole: role,
  dateKey: '2026-12-15', createdAt: serverTimestamp(), ...overrides,
});
const payment = (studentId, classId, receiptNo) => ({
  studentId, classId, feeType: 'monthly', periodKey: '2026-12',
  periodLabelBn: 'ডিসেম্বর', periodLabelEn: 'December', expectedAmount: 1200,
  paidAmount: 1200, receiptNo, dateKey: '2026-12-15', collectedBy: emails.moderator,
  notes: '', createdAt: now, updatedAt: now,
});
const enrollment = (uid, overrides = {}) => ({
  studentId: 'student-1', academicYear: '2026', classId: 'class-5', section: 'A',
  classRoll: 1, studentType: 'existing', status: 'active', eventType: 'backfill',
  startDate: '2026-01-01', endDate: '', previousEnrollmentId: '',
  changedByUid: uid, reason: 'ইতিহাস তৈরি',
  createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...overrides,
});
const ledgerEntry = (uid, email, overrides = {}) => ({
  entryType: 'payment', studentId: 'student-1', classId: 'class-5', feeType: 'monthly',
  periodKey: '2026-12', periodLabelBn: 'ডিসেম্বর', periodLabelEn: 'December',
  expectedAmount: 1200, baseAmount: 1200, discountAmount: 0, waiverAmount: 0,
  paidAmount: 500, receiptNo: 'AN-2026-000001', receiptNumber: 1,
  paymentMethod: 'bkash', receivedByUid: uid, idempotencyKey: 'idem-test-1',
  originalPaymentId: '', reason: '', dateKey: '2026-12-15', hijriDateLabel: 'Demo',
  collectedBy: email, notes: '', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  ...overrides,
});

await testEnv.clearFirestore();
await testEnv.withSecurityRulesDisabled(async (context) => {
  const db = context.firestore();
  const put = (path, data) => setDoc(doc(db, path), data);

  await put(`workspaces/${ws}`, {
    madrasaNameBn: 'আন-নাহদা ডেমো', madrasaNameEn: 'An-Nahda Demo',
    academicYear: '2026', ownerId: uids.admin, ownerEmail: emails.admin,
    staffEmails: [emails.admin, emails.moderator, emails.teacher],
    createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/members/${uids.admin}`, member(uids.admin, emails.admin, 'admin'));
  await put(`workspaces/${ws}/members/${uids.adminSenior}`, {
    ...member(uids.adminSenior, emails.adminSenior, 'admin'),
    createdAt: new Date('2026-12-16T00:00:00Z'), updatedAt: new Date('2026-12-16T00:00:00Z'),
  });
  await put(`workspaces/${ws}/members/${uids.adminNew}`, {
    ...member(uids.adminNew, emails.adminNew, 'admin'),
    createdAt: new Date('2026-12-17T00:00:00Z'), updatedAt: new Date('2026-12-17T00:00:00Z'),
  });
  await put(`workspaces/${ws}/members/${uids.moderator}`, member(uids.moderator, emails.moderator, 'moderator'));
  await put(`workspaces/${ws}/members/${uids.teacher}`, member(uids.teacher, emails.teacher, 'teacher', ['class-5']));
  await put(`workspaces/${ws}/members/${uids.classTeacher}`, member(uids.classTeacher, emails.classTeacher, 'class_teacher', ['class-5']));
  await put(`workspaces/${ws}/members/${uids.suspendedTeacher}`,
    member(uids.suspendedTeacher, emails.suspendedTeacher, 'teacher', ['class-5'], 'suspended'));
  await put(`workspaces/${ws}/guardians/${uids.guardian}`, guardian(uids.guardian, emails.guardian));
  await put(`workspaces/${ws}/guardians/${uids.pendingGuardian}`, guardian(uids.pendingGuardian, emails.pendingGuardian));
  await put(`workspaces/${ws}/guardians/${uids.suspendedGuardian}`,
    { ...guardian(uids.suspendedGuardian, emails.suspendedGuardian), status: 'suspended' });
  await put(`workspaces/${ws}/guardianLinks/${uids.suspendedGuardian}_student-1`, {
    guardianUid: uids.suspendedGuardian, studentId: 'student-1', relation: 'মাতা',
    status: 'approved', approvedBy: uids.admin, approvedAt: now,
    createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/guardianLinks/${uids.guardian}_student-1`, {
    guardianUid: uids.guardian, studentId: 'student-1', relation: 'পিতা',
    status: 'approved', approvedBy: uids.admin, approvedAt: now,
    createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/guardianAccess/${'a'.repeat(64)}`, {
    studentIds: ['student-1'],
    students: [{ studentId: 'student-1', nameBn: 'শিক্ষার্থী 1', nameEn: 'Student 1', classId: 'class-5', classRoll: 1 }],
    status: 'active', updatedByUid: uids.admin, createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/guardianAccess/${'b'.repeat(64)}`, {
    studentIds: ['student-1'],
    students: [{ studentId: 'student-1', nameBn: 'শিক্ষার্থী 1', nameEn: 'Student 1', classId: 'class-5', classRoll: 1 }],
    status: 'active', updatedByUid: uids.admin, createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/guardianLinks/${uids.pendingGuardian}_student-2`, {
    guardianUid: uids.pendingGuardian, studentId: 'student-2', relation: 'মাতা',
    status: 'pending', approvedBy: null, approvedAt: null,
    createdAt: now, updatedAt: now,
  });

  for (const [id, order, fee] of [['class-5', 5, 1200], ['class-6', 6, 1200]]) {
    await put(`workspaces/${ws}/classes/${id}`, {
      nameBn: id, nameEn: id, level: 'ebtedayee', order, targetSeats: 40,
      monthlyFee: fee, admissionFee: 1000, examFee: 500, updatedAt: now,
    });
  }
  await put(`workspaces/${ws}/documentTypes/photo`, {
    nameBn: 'ছবি', nameEn: 'Photo', isRequired: true,
    applicableClassIds: ['class-5', 'class-6'], order: 1, updatedAt: now,
  });
  await put(`workspaces/${ws}/students/student-1`, student('student-1', 'class-5', 1));
  await put(`workspaces/${ws}/students/student-2`, student('student-2', 'class-6', 2));
  await put(`workspaces/${ws}/studentDirectory/student-1`, directory('student-1', 'class-5', 1));
  await put(`workspaces/${ws}/studentDirectory/student-2`, directory('student-2', 'class-6', 2));
  await put(`workspaces/${ws}/enrollmentHistory/student-1_2026_initial`, {
    ...enrollment(uids.admin), createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/enrollmentHistory/student-2_2026_initial`, {
    ...enrollment(uids.admin, { studentId: 'student-2', classId: 'class-6', classRoll: 2 }),
    createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/examSubjects/subject-5`, subject('class-5', 'Q5'));
  await put(`workspaces/${ws}/examSubjects/subject-6`, subject('class-6', 'Q6'));
  await put(`workspaces/${ws}/examResults/2026_annual_student-1`, result('student-1', 'class-5'));
  await put(`workspaces/${ws}/examResults/2026_annual_student-2`, result('student-2', 'class-6'));
  // Legacy pre-term result: no term/published fields, old id shape.
  const legacyResult = result('student-1', 'class-5', 80);
  delete legacyResult.term; delete legacyResult.published;
  delete legacyResult.publishedAt; delete legacyResult.averagePercent;
  delete legacyResult.meritPosition;
  await put(`workspaces/${ws}/examResults/2026_student-1`, legacyResult);
  await put(`workspaces/${ws}/guardianMessages/msg-1`, {
    ...guardianMessage(uids.admin, 'admin'), createdAt: now,
  });
  await put(`workspaces/${ws}/guardianMessages/msg-2`, {
    ...guardianMessage(uids.admin, 'admin', { studentId: 'student-2', classId: 'class-6' }),
    createdAt: now,
  });
  await put(`workspaces/${ws}/feePayments/payment-1`, payment('student-1', 'class-5', 'R-1'));
  await put(`workspaces/${ws}/feePayments/payment-2`, payment('student-2', 'class-6', 'R-2'));
  await put(`workspaces/${ws}/routines/routine-1`, {
    dayOfWeek: 'sat', periodOrder: 1, startTime: '09:00', endTime: '09:45',
    classId: 'class-5', subjectBn: 'কুরআন', subjectEn: 'Quran',
    teacherName: 'Teacher', teacherEmail: emails.teacher, room: '201',
    updatedBy: emails.admin, updatedAt: now,
  });
  await put(`workspaces/${ws}/holidays/holiday-1`, {
    titleBn: 'ছুটি', titleEn: 'Holiday', startDate: '2026-12-25',
    endDate: '2027-01-01', category: 'madrasa', notes: '',
    updatedBy: emails.admin, updatedAt: now,
  });
  for (const audience of ['all', 'teachers', 'guardians']) {
    await put(`workspaces/${ws}/notices/notice-${audience}`, {
      titleBn: `নোটিশ ${audience}`, titleEn: `Notice ${audience}`,
      bodyBn: 'ডেমো নোটিশ', audience, dateKey: '2026-12-15', isPinned: false,
      postedBy: emails.admin, createdAt: now, updatedAt: now,
    });
  }
  await put(`workspaces/${ws}/dailyLogs/log-1`, {
    dateKey: '2026-12-15', time24: '09:00', hijriDateLabel: 'Demo',
    weekdayBn: 'মঙ্গলবার', weekdayAr: 'الثلاثاء', actionType: 'settings',
    classId: '', studentId: '', studentName: '', summaryBn: 'ডেমো',
    summaryEn: 'Demo', actorEmail: emails.admin, actorUid: uids.admin, createdAt: now,
  });
  await put('workspaces/workspace-legacy', {
    madrasaNameBn: 'আন-নাহদা লিগ্যাসি', madrasaNameEn: 'An-Nahda Legacy',
    academicYear: '2026', hijriOffsetDays: 0,
    ownerId: 'legacy-placeholder', ownerEmail: emails.legacyOwner,
    staffEmails: [emails.legacyOwner], staffPin: 'legacy', githubRepo: 'mr09a/AN-NAHDA',
    createdAt: now, updatedAt: now,
  });
  // Hand-created malformed admin record: no uid/status/timestamps, extra
  // phone field. Panel showed Admin but Rules used to block saving.
  await put(`workspaces/${ws}/members/${uids.malformedAdmin}`, {
    email: emails.malformedAdmin, displayName: 'Malformed Admin',
    role: 'admin', assignedClassIds: [], phone: '01000000000',
  });
  await put(`workspaces/${ws}/members/${uids.suspendedMalformed}`, {
    email: emails.suspendedMalformed, displayName: 'Suspended',
    role: 'teacher', assignedClassIds: ['class-5'], status: 'suspended',
  });
  // Pre-Phase-1 email-keyed teacher record in this workspace.
  await put(`workspaces/${ws}/members/legacy-email-teacher_demo_invalid`, {
    email: emails.legacyEmailTeacher, displayName: 'Legacy Teacher',
    role: 'teacher', assignedClassIds: ['class-5'], status: 'active',
    createdAt: now, updatedAt: now,
  });
  // Duplicate legacy workspace where the second owner admin was added.
  await put('workspaces/madrasa-Nw3LEqQaNWc0cX8V', {
    madrasaNameBn: 'আন-নাহদা', madrasaNameEn: 'An-Nahda',
    academicYear: '2026', hijriOffsetDays: 0,
    ownerId: uids.legacyWsAdmin, ownerEmail: emails.legacyWsAdmin,
    staffEmails: [emails.legacyWsAdmin], createdAt: now, updatedAt: now,
  });
  await put(`workspaces/madrasa-Nw3LEqQaNWc0cX8V/members/${uids.legacyWsAdmin}`,
    member(uids.legacyWsAdmin, emails.legacyWsAdmin, 'admin'));
  // Identity-claim sources: member records created under the
  // email/password account UID; Google sign-in arrives with another UID.
  await put(`workspaces/${ws}/members/password-uid-claim-admin`,
    member('password-uid-claim-admin', emails.googleClaimAdmin, 'admin'));
  await put(`workspaces/${ws}/members/password-uid-claim-teacher`,
    member('password-uid-claim-teacher', emails.googleClaimTeacher, 'teacher', ['class-5']));
  await put(`workspaces/${ws}/members/password-uid-unverified-claim`,
    member('password-uid-unverified-claim', emails.unverifiedClaim, 'admin'));
  await put(`workspaces/${ws}/members/password-uid-suspended-claim`,
    member('password-uid-suspended-claim', emails.suspendedClaim, 'admin', [], 'suspended'));
  await put('workspaces/madrasa-Nw3LEqQaNWc0cX8V/members/password-uid-claim-legacy',
    member('password-uid-claim-legacy', emails.googleClaimLegacy, 'admin'));
  // Production shapes behind the 2026-12-19 live Google-claim failure:
  // raw email-keyed source, malformed legacy source (no email field,
  // capital role, pending status, no assignedClassIds), and a stale
  // suspended record already sitting under the Google UID.
  await put(`workspaces/${ws}/members/${emails.claimRawEmail}`, {
    email: emails.claimRawEmail, displayName: 'Raw Email Admin',
    role: 'admin', assignedClassIds: [], status: 'active',
    createdAt: now, updatedAt: now,
  });
  await put('workspaces/madrasa-Nw3LEqQaNWc0cX8V/members/claim-legacy-shape_demo_invalid', {
    displayName: 'Legacy Shape Admin', role: 'Admin', status: 'pending',
    createdAt: now, updatedAt: now,
  });
  await put(`workspaces/${ws}/members/password-uid-own-stale`,
    member('password-uid-own-stale', emails.claimOwnStale, 'admin'));
  await put(`workspaces/${ws}/members/${uids.claimOwnStale}`,
    member(uids.claimOwnStale, emails.claimOwnStale, 'teacher', [], 'suspended'));
  await put(`workspaces/${ws}/members/password-uid-own-other`,
    member('password-uid-own-other', emails.claimOwnOther, 'admin'));
  await put(`workspaces/${ws}/members/${uids.claimOwnOther}`,
    member(uids.claimOwnOther, 'someone-else@demo.invalid', 'teacher', [], 'suspended'));
  // Source stored with uppercase email in the REAL workspace only:
  // claim lookup must find it without any duplicate workspace.
  await put(`workspaces/${ws}/members/password-uid-upper-email`,
    member('password-uid-upper-email', 'Claim-upper-email@demo.invalid', 'admin'));
  for (const [email, role, classes] of [
    [emails.invitee, 'teacher', ['class-6']],
    [emails.wrongInvitee, 'teacher', ['class-5']],
    [emails.unverifiedInvitee, 'moderator', []],
    [emails.inviteStalePending, 'class_teacher', ['class-6']],
    [emails.inviteSuspendedOwn, 'teacher', ['class-6']],
  ]) {
    await put(`workspaces/${ws}/memberInvites/${email}`, {
      email, displayName: email.split('@')[0], role, assignedClassIds: classes,
      status: 'pending', invitedByUid: uids.admin, createdAt: now, updatedAt: now,
    });
  }
  // Teacher signed in BEFORE the admin added them: a stale pending own
  // record exists. After the admin invite, re-sign-in must activate.
  await put(`workspaces/${ws}/members/${uids.inviteStalePending}`,
    member(uids.inviteStalePending, emails.inviteStalePending, 'teacher', [], 'pending'));
  await put(`workspaces/${ws}/members/${uids.inviteSuspendedOwn}`,
    member(uids.inviteSuspendedOwn, emails.inviteSuspendedOwn, 'teacher', ['class-6'], 'suspended'));
});

const ctx = (name, verified = true) =>
  testEnv.authenticatedContext(uids[name], { email: emails[name], email_verified: verified }).firestore();
const viewer = testEnv.unauthenticatedContext().firestore();
const admin = ctx('admin');
const moderator = ctx('moderator');
const teacher = ctx('teacher');
const classTeacher = ctx('classTeacher');
const suspendedTeacher = ctx('suspendedTeacher');
const guardianDb = ctx('guardian');
const pendingGuardianDb = ctx('pendingGuardian');
const suspendedGuardianDb = ctx('suspendedGuardian');
const phoneGuardianDb = ctx('phoneGuardian');
const wrongPhoneGuardianDb = ctx('wrongPhoneGuardian');
const path = (suffix) => `workspaces/${ws}/${suffix}`;
const list = (db, suffix, ...constraints) =>
  getDocs(query(collection(db, path(suffix)), ...constraints, limit(20)));

try {
  // Viewer: public only.
  await allow('viewer reads class fee structure', getDoc(doc(viewer, path('classes/class-5'))));
  await allow('viewer lists routines', list(viewer, 'routines'));
  await allow('viewer lists holidays', list(viewer, 'holidays'));
  await allow('viewer lists public notices',
    list(viewer, 'notices', where('audience', '==', 'all')));
  await deny('viewer cannot read teacher notice', getDoc(doc(viewer, path('notices/notice-teachers'))));
  await deny('viewer cannot read student', getDoc(doc(viewer, path('students/student-1'))));
  await deny('viewer cannot read student directory', getDoc(doc(viewer, path('studentDirectory/student-1'))));
  await deny('viewer cannot read payment', getDoc(doc(viewer, path('feePayments/payment-1'))));
  await deny('viewer cannot read result', getDoc(doc(viewer, path('examResults/2026_annual_student-1'))));
  await deny('viewer cannot list members', list(viewer, 'members'));
  await deny('viewer cannot read workspace settings', getDoc(doc(viewer, `workspaces/${ws}`)));

  // Teacher: broad academic read, narrow edit.
  await allow('teacher lists all classes', list(teacher, 'classes'));
  await allow('teacher lists all routines', list(teacher, 'routines'));
  await allow('teacher lists all student directory entries', list(teacher, 'studentDirectory'));
  await allow('teacher lists all subjects', list(teacher, 'examSubjects'));
  await allow('teacher lists all results', list(teacher, 'examResults'));
  await allow('teacher reads teacher notice', getDoc(doc(teacher, path('notices/notice-teachers'))));
  // Both subject teachers and class teachers may edit marks across classes
  // and publish/unpublish exam results.
  await allow('subject teacher edits published result keeping it published',
    updateDoc(doc(teacher, path('examResults/2026_annual_student-1')), {
      totalObtained: 91, updatedBy: uids.teacher, updatedAt: serverTimestamp(),
    }));
  await allow('subject teacher can unpublish result',
    updateDoc(doc(teacher, path('examResults/2026_annual_student-1')), {
      totalObtained: 91, published: false, publishedAt: null,
      meritPosition: null, updatedBy: uids.teacher, updatedAt: serverTimestamp(),
    }));
  await allow('class teacher republishes after checking',
    updateDoc(doc(classTeacher, path('examResults/2026_annual_student-1')), {
      published: true, publishedAt: serverTimestamp(), meritPosition: 1,
      updatedBy: uids.classTeacher, updatedAt: serverTimestamp(),
    }));
  await allow('teacher updates another class result', updateDoc(doc(teacher, path('examResults/2026_annual_student-2')), {
    totalObtained: 91, updatedBy: uids.teacher, updatedAt: serverTimestamp(),
  }));
  await deny('teacher cannot edit routine', updateDoc(doc(teacher, path('routines/routine-1')), {
    room: '202', updatedAt: serverTimestamp(),
  }));
  await allow('subject teacher enters student in any class', setDoc(doc(teacher, path('students/student-teacher-entry')), {
    ...student('student-teacher-entry', 'class-6', 21), createdBy: uids.teacher,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await allow('subject teacher edits student directory', updateDoc(doc(teacher, path('studentDirectory/student-1')), {
    classRoll: 9, updatedAt: serverTimestamp(),
  }));
  await allow('class teacher enters student in own class', setDoc(doc(classTeacher, path('students/student-ct-entry')), {
    ...student('student-ct-entry', 'class-5', 22), createdBy: uids.classTeacher,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await deny('class teacher cannot enter student in another class', setDoc(doc(classTeacher, path('students/student-ct-other')), {
    ...student('student-ct-other', 'class-6', 23), createdBy: uids.classTeacher,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await deny('guardian cannot enter student', setDoc(doc(guardianDb, path('students/student-guardian-entry')), {
    ...student('student-guardian-entry', 'class-5', 24), createdBy: uids.guardian,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  // Teacher student update: basic academic fields only, never the
  // guardian phone/address/notes that control guardian access.
  await allow('subject teacher updates student name/roll (safe fields)',
    updateDoc(doc(teacher, path('students/student-1')), {
      nameBn: 'শিক্ষার্থী ১ (ঠিক করা)', classRoll: 1, updatedAt: serverTimestamp(),
    }));
  await deny('subject teacher cannot change guardian phone',
    updateDoc(doc(teacher, path('students/student-1')), {
      guardianPhone: '01999999999', updatedAt: serverTimestamp(),
    }));
  await deny('subject teacher cannot blank guardian phone/address',
    updateDoc(doc(teacher, path('students/student-1')), {
      guardianPhone: '', address: '', updatedAt: serverTimestamp(),
    }));
  await deny('class teacher cannot change student notes',
    updateDoc(doc(classTeacher, path('students/student-1')), {
      notes: 'teacher note', updatedAt: serverTimestamp(),
    }));
  await allow('class teacher updates own-class student safe fields',
    updateDoc(doc(classTeacher, path('students/student-1')), {
      section: 'A', updatedAt: serverTimestamp(),
    }));
  await deny('class teacher cannot update other-class student',
    updateDoc(doc(classTeacher, path('students/student-2')), {
      nameBn: 'অন্য শ্রেণি', updatedAt: serverTimestamp(),
    }));
  await deny('teacher cannot read sensitive student record', getDoc(doc(teacher, path('students/student-1'))));
  await deny('teacher cannot read payment/dues', getDoc(doc(teacher, path('feePayments/payment-1'))));
  await deny('teacher cannot list members/settings access', list(teacher, 'members'));
  await deny('teacher cannot read daily audit log', getDoc(doc(teacher, path('dailyLogs/log-1'))));

  // Suspended teacher: public data only.
  await allow('suspended teacher still reads public routine', getDoc(doc(suspendedTeacher, path('routines/routine-1'))));
  await deny('suspended teacher cannot read student directory', getDoc(doc(suspendedTeacher, path('studentDirectory/student-1'))));
  await deny('suspended teacher cannot read result', getDoc(doc(suspendedTeacher, path('examResults/2026_annual_student-1'))));
  await deny('suspended teacher cannot read teacher notice', getDoc(doc(suspendedTeacher, path('notices/notice-teachers'))));

  // Moderator: office work, no role management.
  await allow('moderator creates student', setDoc(doc(moderator, path('students/student-3')), {
    ...student('student-3', 'class-5', 3), createdBy: uids.moderator,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await allow('moderator creates partial ledger payment with method and snapshot',
    setDoc(doc(moderator, path('feePayments/pay_idem-test-1')),
      ledgerEntry(uids.moderator, emails.moderator)));
  await deny('duplicate idempotency key cannot create a second receipt',
    setDoc(doc(moderator, path('feePayments/pay_idem-test-1')),
      ledgerEntry(uids.moderator, emails.moderator, { receiptNo: 'AN-2026-000099', receiptNumber: 99 })));
  await deny('moderator cannot forge another receiver UID',
    setDoc(doc(moderator, path('feePayments/pay_idem-test-2')),
      ledgerEntry(uids.admin, emails.moderator, { idempotencyKey: 'idem-test-2', receiptNumber: 2, receiptNo: 'AN-2026-000002' })));
  await deny('moderator cannot void a receipt',
    setDoc(doc(moderator, path('feePayments/pay_void-test-1')),
      ledgerEntry(uids.moderator, emails.moderator, {
        entryType: 'void', paidAmount: -500, idempotencyKey: 'void-test-1',
        originalPaymentId: 'pay_idem-test-1', reason: 'ভুল এন্ট্রি', receiptNumber: 3, receiptNo: 'AN-2026-000003',
      })));
  await deny('teacher cannot create fee entry',
    setDoc(doc(teacher, path('feePayments/pay_teacher-test-1')),
      ledgerEntry(uids.teacher, emails.teacher, { idempotencyKey: 'teacher-test-1', receiptNumber: 4, receiptNo: 'AN-2026-000004' })));
  await allow('moderator creates receipt counter',
    setDoc(doc(moderator, path('counters/feeReceipt')), {
      nextReceiptNumber: 1, updatedByUid: uids.moderator, updatedAt: serverTimestamp(),
    }));
  await allow('moderator increments receipt counter by one',
    updateDoc(doc(moderator, path('counters/feeReceipt')), {
      nextReceiptNumber: 2, updatedByUid: uids.moderator, updatedAt: serverTimestamp(),
    }));
  await deny('receipt counter cannot jump or reuse numbers',
    updateDoc(doc(moderator, path('counters/feeReceipt')), {
      nextReceiptNumber: 2, updatedByUid: uids.moderator, updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot promote self to admin', updateDoc(doc(moderator, path(`members/${uids.moderator}`)), {
    role: 'admin', updatedAt: serverTimestamp(),
  }));
  await deny('moderator cannot change teacher role', updateDoc(doc(moderator, path(`members/${uids.teacher}`)), {
    role: 'admin', updatedAt: serverTimestamp(),
  }));
  await deny('moderator cannot create member invite', setDoc(doc(moderator, path('memberInvites/new@demo.invalid')), {
    email: 'new@demo.invalid', displayName: 'New', role: 'teacher', assignedClassIds: [],
    status: 'pending', invitedByUid: uids.moderator,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  // Accountant must not reach results through guardian management, nor
  // write classes/routines/holidays/notices/document types (admin UI only).
  await deny('moderator cannot list guardian access hashes',
    list(moderator, 'guardianAccess'));
  await deny('moderator cannot write guardian access doc',
    setDoc(doc(moderator, path(`guardianAccess/${'d'.repeat(64)}`)), {
      studentIds: ['student-1'],
      students: [{ studentId: 'student-1', nameBn: 'x', nameEn: 'x', classId: 'class-5', classRoll: 1 }],
      status: 'active', updatedByUid: uids.moderator,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot delete guardian access doc',
    deleteDoc(doc(moderator, path(`guardianAccess/${'a'.repeat(64)}`))));
  await deny('moderator cannot list guardian sessions',
    list(moderator, 'guardianSessions'));
  await deny('moderator cannot create approved guardian link for self',
    setDoc(doc(moderator, path(`guardianLinks/${uids.moderator}_student-1`)), {
      guardianUid: uids.moderator, studentId: 'student-1', relation: 'পিতা',
      status: 'approved', approvedBy: uids.moderator,
      approvedAt: serverTimestamp(),
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot approve guardian link',
    updateDoc(doc(moderator, path(`guardianLinks/${uids.pendingGuardian}_student-2`)), {
      status: 'approved', approvedBy: uids.moderator,
      approvedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot read exam result',
    getDoc(doc(moderator, path('examResults/2026_annual_student-1'))));
  await deny('moderator cannot edit class fee structure',
    updateDoc(doc(moderator, path('classes/class-5')), {
      monthlyFee: 1300, updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot create routine',
    setDoc(doc(moderator, path('routines/routine-mod')), {
      dayOfWeek: 'sat', periodOrder: 2, startTime: '09:45', endTime: '10:30',
      classId: 'class-5', subjectBn: 'বাংলা', subjectEn: 'Bangla',
      teacherName: 'Teacher', room: '201', updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot edit routine',
    updateDoc(doc(moderator, path('routines/routine-1')), {
      room: '202', updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot create holiday',
    setDoc(doc(moderator, path('holidays/holiday-mod')), {
      titleBn: 'ছুটি', titleEn: 'Holiday', startDate: '2026-12-26',
      endDate: '2026-12-26', category: 'madrasa', notes: '',
      updatedBy: emails.moderator, updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot create notice',
    setDoc(doc(moderator, path('notices/notice-mod')), {
      titleBn: 'নোটিশ', titleEn: 'Notice', bodyBn: 'ডেমো', audience: 'all',
      dateKey: '2026-12-15', isPinned: false, postedBy: emails.moderator,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('moderator cannot create document type',
    setDoc(doc(moderator, path('documentTypes/mod-doc')), {
      nameBn: 'কাগজ', nameEn: 'Paper', isRequired: false,
      applicableClassIds: ['class-5'], order: 2, updatedAt: serverTimestamp(),
    }));

  // Guardian isolation.
  await allow('approved guardian reads linked student', getDoc(doc(guardianDb, path('students/student-1'))));
  await deny('approved guardian cannot read other student', getDoc(doc(guardianDb, path('students/student-2'))));
  await allow('approved guardian lists linked payments',
    list(guardianDb, 'feePayments', where('studentId', '==', 'student-1')));
  await deny('approved guardian cannot read other payment', getDoc(doc(guardianDb, path('feePayments/payment-2'))));
  await allow('approved guardian lists linked published results',
    list(guardianDb, 'examResults',
      where('studentId', '==', 'student-1'), where('published', '==', true)));
  await deny('approved guardian cannot read other result', getDoc(doc(guardianDb, path('examResults/2026_annual_student-2'))));
  // Guardian mobile+roll session (anonymous-style uid, no email link).
  await allow('phone guardian gets access doc by hash id',
    getDoc(doc(phoneGuardianDb, path(`guardianAccess/${'a'.repeat(64)}`))));
  await deny('phone guardian cannot list access docs',
    list(phoneGuardianDb, 'guardianAccess'));
  await deny('phone guardian cannot write access doc',
    setDoc(doc(phoneGuardianDb, path(`guardianAccess/${'c'.repeat(64)}`)), {
      studentIds: ['student-2'],
      students: [{ studentId: 'student-2', nameBn: 'x', nameEn: 'x', classId: 'class-6', classRoll: 2 }],
      status: 'active', updatedByUid: uids.phoneGuardian,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('wrong phone guardian session with other student denied',
    setDoc(doc(wrongPhoneGuardianDb, path(`guardianSessions/${uids.wrongPhoneGuardian}`)), {
      uid: uids.wrongPhoneGuardian, accessId: 'a'.repeat(64), studentIds: ['student-2'],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('phone guardian creates own session',
    setDoc(doc(phoneGuardianDb, path(`guardianSessions/${uids.phoneGuardian}`)), {
      uid: uids.phoneGuardian, accessId: 'a'.repeat(64), studentIds: ['student-1'],
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('phone guardian reads own student', getDoc(doc(phoneGuardianDb, path('students/student-1'))));
  await deny('phone guardian cannot read other student', getDoc(doc(phoneGuardianDb, path('students/student-2'))));
  await allow('phone guardian lists own payments',
    list(phoneGuardianDb, 'feePayments', where('studentId', '==', 'student-1')));
  await deny('phone guardian cannot read other payment', getDoc(doc(phoneGuardianDb, path('feePayments/payment-2'))));
  await allow('phone guardian lists own published results',
    list(phoneGuardianDb, 'examResults', where('studentId', '==', 'student-1'), where('published', '==', true)));
  await allow('phone guardian lists own messages',
    list(phoneGuardianDb, 'guardianMessages', where('studentId', '==', 'student-1')));
  await deny('phone guardian cannot read other message', getDoc(doc(phoneGuardianDb, path('guardianMessages/msg-2'))));
  await allow('phone guardian reads guardians notice', getDoc(doc(phoneGuardianDb, path('notices/notice-guardians'))));
  await deny('suspended teacher still denied student directory',
    getDoc(doc(suspendedTeacher, path('studentDirectory/student-1'))));
  await deny('pending guardian cannot read student', getDoc(doc(pendingGuardianDb, path('students/student-2'))));
  await deny('pending guardian cannot read payment', getDoc(doc(pendingGuardianDb, path('feePayments/payment-2'))));
  await deny('pending guardian cannot read result', getDoc(doc(pendingGuardianDb, path('examResults/2026_annual_student-2'))));
  await deny('guardian cannot approve own pending link',
    updateDoc(doc(pendingGuardianDb, path(`guardianLinks/${uids.pendingGuardian}_student-2`)), {
      status: 'approved', approvedBy: uids.pendingGuardian,
      approvedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));

  // Admin management.
  await allow('admin lists members', list(admin, 'members'));
  await allow('admin creates routine without staff email fields',
    setDoc(doc(admin, path('routines/routine-admin')), {
      dayOfWeek: 'sun', periodOrder: 1, startTime: '09:00', endTime: '09:45',
      classId: 'class-5', subjectBn: 'বাংলা', subjectEn: 'Bangla',
      teacherName: 'Teacher', room: '201', updatedAt: serverTimestamp(),
    }));
  await allow('admin clears legacy routine email fields',
    updateDoc(doc(admin, path('routines/routine-1')), {
      teacherEmail: deleteField(), updatedBy: deleteField(),
      updatedAt: serverTimestamp(),
    }));
  await deny('admin cannot create subject with pass marks above full marks',
    setDoc(doc(admin, path('examSubjects/subject-bad-pass')), {
      classId: 'class-5', code: 'BAD', nameBn: 'বিষয়', nameEn: 'Subject',
      fullMarks: 50, writtenMarks: 30, mcqMarks: 20, oralPracticalMarks: 0,
      passMarks: 60, order: 9, updatedAt: serverTimestamp(),
    }));
  await allow('admin approves guardian link',
    updateDoc(doc(admin, path(`guardianLinks/${uids.pendingGuardian}_student-2`)), {
      status: 'approved', approvedBy: uids.admin,
      approvedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('admin creates member invite', setDoc(doc(admin, path('memberInvites/extra@demo.invalid')), {
    email: 'extra@demo.invalid', displayName: 'Extra', role: 'teacher',
    assignedClassIds: ['class-5'], status: 'pending', invitedByUid: uids.admin,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await allow('admin creates void entry with reason',
    setDoc(doc(admin, path('feePayments/pay_void-admin-1')),
      ledgerEntry(uids.admin, emails.admin, {
        entryType: 'void', paidAmount: -500, idempotencyKey: 'void-admin-1',
        originalPaymentId: 'pay_idem-test-1', reason: 'ভুল এন্ট্রি', receiptNumber: 5, receiptNo: 'AN-2026-000005',
      })));
  await allow('admin creates waiver entry',
    setDoc(doc(admin, path('feePayments/pay_waiver-admin-1')),
      ledgerEntry(uids.admin, emails.admin, {
        entryType: 'waiver', paidAmount: 0, waiverAmount: 300, idempotencyKey: 'waiver-admin-1',
        reason: 'এতিম ফান্ড ছাড়', receiptNumber: 6, receiptNo: 'AN-2026-000006',
      })));
  await deny('admin cannot edit an immutable receipt',
    updateDoc(doc(admin, path('feePayments/pay_idem-test-1')), {
      paidAmount: 1, updatedAt: serverTimestamp(),
    }));
  await deny('admin cannot delete an immutable receipt',
    deleteDoc(doc(admin, path('feePayments/pay_idem-test-1'))));
  await deny('admin cannot delete append-only audit log',
    deleteDoc(doc(admin, path('dailyLogs/log-1'))));
  await allow('admin suspends moderator', updateDoc(doc(admin, path(`members/${uids.moderator}`)), {
    status: 'suspended', updatedAt: serverTimestamp(),
  }));
  await allow('admin reactivates moderator', updateDoc(doc(admin, path(`members/${uids.moderator}`)), {
    status: 'active', updatedAt: serverTimestamp(),
  }));

  // Admin hierarchy protection: new admins manage staff & newer admins,
  // but cannot touch, suspend, demote, or delete the owner or earlier admins.
  const adminSenior = ctx('adminSenior');
  const adminNew = ctx('adminNew');
  await allow('new admin suspends moderator', updateDoc(doc(adminNew, path(`members/${uids.moderator}`)), {
    status: 'suspended', updatedAt: serverTimestamp(),
  }));
  await allow('new admin reactivates moderator', updateDoc(doc(adminNew, path(`members/${uids.moderator}`)), {
    status: 'active', updatedAt: serverTimestamp(),
  }));
  await allow('new admin creates another admin invite', setDoc(doc(adminNew, path('memberInvites/third-admin@demo.invalid')), {
    email: 'third-admin@demo.invalid', displayName: 'Third Admin', role: 'admin',
    assignedClassIds: [], status: 'pending', invitedByUid: uids.adminNew,
    createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
  }));
  await deny('new admin cannot edit owner displayName', updateDoc(doc(adminNew, path(`members/${uids.admin}`)), {
    displayName: 'Hacked', updatedAt: serverTimestamp(),
  }));
  await deny('new admin cannot suspend owner', updateDoc(doc(adminNew, path(`members/${uids.admin}`)), {
    status: 'suspended', updatedAt: serverTimestamp(),
  }));
  await deny('new admin cannot delete owner', deleteDoc(doc(adminNew, path(`members/${uids.admin}`))));
  await deny('new admin cannot edit earlier non-owner admin', updateDoc(doc(adminNew, path(`members/${uids.adminSenior}`)), {
    displayName: 'Changed', updatedAt: serverTimestamp(),
  }));
  await deny('new admin cannot suspend earlier non-owner admin', updateDoc(doc(adminNew, path(`members/${uids.adminSenior}`)), {
    status: 'suspended', updatedAt: serverTimestamp(),
  }));
  await deny('new admin cannot demote earlier non-owner admin', updateDoc(doc(adminNew, path(`members/${uids.adminSenior}`)), {
    role: 'teacher', updatedAt: serverTimestamp(),
  }));
  await deny('new admin cannot delete earlier non-owner admin', deleteDoc(doc(adminNew, path(`members/${uids.adminSenior}`))));
  await allow('earlier non-owner admin suspends newer admin', updateDoc(doc(adminSenior, path(`members/${uids.adminNew}`)), {
    status: 'suspended', updatedAt: serverTimestamp(),
  }));
  await allow('earlier non-owner admin reactivates newer admin', updateDoc(doc(adminSenior, path(`members/${uids.adminNew}`)), {
    status: 'active', updatedAt: serverTimestamp(),
  }));

  // Staff invite claim restrictions.
  const invitee = ctx('invitee');
  await allow('verified invitee claims exact invited role/class',
    setDoc(doc(invitee, path(`members/${uids.invitee}`)), {
      uid: uids.invitee, email: emails.invitee, displayName: 'invitee',
      role: 'teacher', assignedClassIds: ['class-6'], status: 'active',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const wrongInvitee = ctx('wrongInvitee');
  await deny('invitee cannot claim admin instead of invited teacher role',
    setDoc(doc(wrongInvitee, path(`members/${uids.wrongInvitee}`)), {
      uid: uids.wrongInvitee, email: emails.wrongInvitee, displayName: 'wrong',
      role: 'admin', assignedClassIds: [], status: 'active',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const unverifiedInvitee = ctx('unverifiedInvitee', false);
  await deny('unverified invitee cannot claim invite',
    setDoc(doc(unverifiedInvitee, path(`members/${uids.unverifiedInvitee}`)), {
      uid: uids.unverifiedInvitee, email: emails.unverifiedInvitee,
      displayName: 'unverified', role: 'moderator', assignedClassIds: [],
      status: 'active', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  // Pending-then-added journey: stale pending own record must not block
  // the invite claim; the invited role/classes win on re-sign-in.
  const inviteStalePending = ctx('inviteStalePending');
  await allow('invite claim replaces stale pending own record with invited role',
    setDoc(doc(inviteStalePending, path(`members/${uids.inviteStalePending}`)), {
      uid: uids.inviteStalePending, email: emails.inviteStalePending,
      displayName: 'invite-stale-pending', role: 'class_teacher',
      assignedClassIds: ['class-6'], status: 'active',
      createdAt: now, updatedAt: serverTimestamp(),
    }));
  // A suspended own record must never self-reactivate through an invite.
  const inviteSuspendedOwn = ctx('inviteSuspendedOwn');
  await deny('suspended own record cannot reactivate via invite claim',
    setDoc(doc(inviteSuspendedOwn, path(`members/${uids.inviteSuspendedOwn}`)), {
      uid: uids.inviteSuspendedOwn, email: emails.inviteSuspendedOwn,
      displayName: 'invite-suspended-own', role: 'teacher',
      assignedClassIds: ['class-6'], status: 'active',
      createdAt: now, updatedAt: serverTimestamp(),
    }));
  await deny('teacher cannot delete result', deleteDoc(doc(teacher, path('examResults/2026_annual_student-1'))));

  // Login self-repair / legacy claims.
  const malformedAdmin = ctx('malformedAdmin');
  await allow('malformed admin record (no uid/status) still counts as admin',
    list(malformedAdmin, 'members'));
  await allow('malformed admin self-repairs own record keeping role',
    setDoc(doc(malformedAdmin, path(`members/${uids.malformedAdmin}`)), {
      uid: uids.malformedAdmin, email: emails.malformedAdmin,
      displayName: 'Malformed Admin', role: 'admin', assignedClassIds: [],
      status: 'active', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const suspendedMalformed = ctx('suspendedMalformed');
  await deny('suspended member cannot self-reactivate via repair',
    setDoc(doc(suspendedMalformed, path(`members/${uids.suspendedMalformed}`)), {
      uid: uids.suspendedMalformed, email: emails.suspendedMalformed,
      displayName: 'Suspended', role: 'teacher', assignedClassIds: ['class-5'],
      status: 'active', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('suspended malformed member cannot read directory',
    getDoc(doc(suspendedMalformed, path('studentDirectory/student-1'))));
  const legacyEmailTeacher = ctx('legacyEmailTeacher');
  await deny('legacy email-keyed teacher cannot claim admin role',
    setDoc(doc(legacyEmailTeacher, path(`members/${uids.legacyEmailTeacher}`)), {
      uid: uids.legacyEmailTeacher, email: emails.legacyEmailTeacher,
      displayName: 'Legacy Teacher', role: 'admin', assignedClassIds: [],
      status: 'active', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('legacy email-keyed teacher claims exact stored role',
    setDoc(doc(legacyEmailTeacher, path(`members/${uids.legacyEmailTeacher}`)), {
      uid: uids.legacyEmailTeacher, email: emails.legacyEmailTeacher,
      displayName: 'Legacy Teacher', role: 'teacher', assignedClassIds: ['class-5'],
      status: 'active', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const legacyWsAdmin = ctx('legacyWsAdmin');
  await allow('duplicate-workspace admin claims same admin role here',
    setDoc(doc(legacyWsAdmin, path(`members/${uids.legacyWsAdmin}`)), {
      uid: uids.legacyWsAdmin, email: emails.legacyWsAdmin,
      displayName: 'Legacy WS Admin', role: 'admin', assignedClassIds: [],
      status: 'active', createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('claimed duplicate-workspace admin lists members',
    list(legacyWsAdmin, 'members'));

  // Verified-email identity claim: Google UID != member-record UID.
  const googleClaimAdmin = ctx('googleClaimAdmin');
  await allow('verified Google admin finds own-email member record',
    list(googleClaimAdmin, 'members', where('email', '==', emails.googleClaimAdmin)));
  await deny('verified user cannot list another email member records',
    list(googleClaimAdmin, 'members', where('email', '==', emails.admin)));
  await allow('verified Google identity claims existing Admin role',
    setDoc(doc(googleClaimAdmin, path(`members/${uids.googleClaimAdmin}`)), {
      uid: uids.googleClaimAdmin, email: emails.googleClaimAdmin,
      displayName: 'Google Admin', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-claim-admin',
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('claimed Google admin lists members', list(googleClaimAdmin, 'members'));
  const googleClaimTeacher = ctx('googleClaimTeacher');
  await deny('identity claim cannot upgrade teacher source to admin',
    setDoc(doc(googleClaimTeacher, path(`members/${uids.googleClaimTeacher}`)), {
      uid: uids.googleClaimTeacher, email: emails.googleClaimTeacher,
      displayName: 'Google Teacher', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-claim-teacher',
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('identity claim copies exact teacher role and classes',
    setDoc(doc(googleClaimTeacher, path(`members/${uids.googleClaimTeacher}`)), {
      uid: uids.googleClaimTeacher, email: emails.googleClaimTeacher,
      displayName: 'Google Teacher', role: 'teacher', assignedClassIds: ['class-5'],
      status: 'active', claimedFromUid: 'password-uid-claim-teacher',
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const googleClaimLegacy = ctx('googleClaimLegacy');
  await allow('identity claim from duplicate legacy workspace Admin record',
    setDoc(doc(googleClaimLegacy, path(`members/${uids.googleClaimLegacy}`)), {
      uid: uids.googleClaimLegacy, email: emails.googleClaimLegacy,
      displayName: 'Legacy Google Admin', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-claim-legacy',
      claimedFromWorkspaceId: 'madrasa-Nw3LEqQaNWc0cX8V',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const unverifiedClaim = ctx('unverifiedClaim', false);
  await deny('unverified email cannot query own-email member records',
    list(unverifiedClaim, 'members', where('email', '==', emails.unverifiedClaim)));
  await deny('unverified email cannot identity-claim Admin',
    setDoc(doc(unverifiedClaim, path(`members/${uids.unverifiedClaim}`)), {
      uid: uids.unverifiedClaim, email: emails.unverifiedClaim,
      displayName: 'Unverified', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-unverified-claim',
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const unknownClaim = ctx('unknownClaim');
  await deny('unknown verified email cannot claim someone else Admin record',
    setDoc(doc(unknownClaim, path(`members/${uids.unknownClaim}`)), {
      uid: uids.unknownClaim, email: emails.unknownClaim,
      displayName: 'Unknown', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-claim-admin',
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const suspendedClaim = ctx('suspendedClaim');
  await deny('suspended source record cannot be identity-claimed',
    setDoc(doc(suspendedClaim, path(`members/${uids.suspendedClaim}`)), {
      uid: uids.suspendedClaim, email: emails.suspendedClaim,
      displayName: 'Suspended', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-suspended-claim',
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  // Production-shape claims (2026-12-19 live failure).
  const claimRawEmail = ctx('claimRawEmail');
  await allow('identity claim from raw email-keyed Admin source',
    setDoc(doc(claimRawEmail, path(`members/${uids.claimRawEmail}`)), {
      uid: uids.claimRawEmail, email: emails.claimRawEmail,
      displayName: 'Raw Email Admin', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: emails.claimRawEmail,
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const claimLegacyShape = ctx('claimLegacyShape');
  await allow('identity claim from malformed legacy Admin source (no email field, capital role, pending)',
    setDoc(doc(claimLegacyShape, path(`members/${uids.claimLegacyShape}`)), {
      uid: uids.claimLegacyShape, email: emails.claimLegacyShape,
      displayName: 'Legacy Shape Admin', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'claim-legacy-shape_demo_invalid',
      claimedFromWorkspaceId: 'madrasa-Nw3LEqQaNWc0cX8V',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const claimOwnStale = ctx('claimOwnStale');
  await allow('stale suspended own record is replaced by claim from active Admin source',
    setDoc(doc(claimOwnStale, path(`members/${uids.claimOwnStale}`)), {
      uid: uids.claimOwnStale, email: emails.claimOwnStale,
      displayName: 'Own Stale Admin', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-own-stale',
      claimedFromWorkspaceId: ws,
      createdAt: now, updatedAt: serverTimestamp(),
    }));
  const claimUpperEmail = ctx('claimUpperEmail');
  await allow('verified user finds uppercase-email source via variant query',
    list(claimUpperEmail, 'members', where('email', 'in', [
      emails.claimUpperEmail,
      emails.claimUpperEmail.toUpperCase(),
      'Claim-upper-email@demo.invalid',
    ])));
  await allow('identity claim from uppercase-email Admin source in real workspace',
    setDoc(doc(claimUpperEmail, path(`members/${uids.claimUpperEmail}`)), {
      uid: uids.claimUpperEmail, email: emails.claimUpperEmail,
      displayName: 'Upper Email Admin', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-upper-email',
      claimedFromWorkspaceId: ws,
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  const claimOwnOther = ctx('claimOwnOther');
  await deny('claim cannot overwrite own record carrying a different email',
    setDoc(doc(claimOwnOther, path(`members/${uids.claimOwnOther}`)), {
      uid: uids.claimOwnOther, email: emails.claimOwnOther,
      displayName: 'Own Other', role: 'admin', assignedClassIds: [],
      status: 'active', claimedFromUid: 'password-uid-own-other',
      claimedFromWorkspaceId: ws,
      createdAt: now, updatedAt: serverTimestamp(),
    }));

  // Admin studentDirectory backfill: office writes only the safe roster copy,
  // teachers can then read it, and sensitive fields are rejected by Rules.
  await allow('admin backfills student directory entry',
    setDoc(doc(admin, path('studentDirectory/student-3')), {
      ...directory('student-3', 'class-5', 3), updatedAt: serverTimestamp(),
    }));
  await allow('teacher reads backfilled student directory entry',
    getDoc(doc(teacher, path('studentDirectory/student-3'))));
  await deny('admin cannot put guardian phone in student directory',
    setDoc(doc(admin, path('studentDirectory/student-4')), {
      ...directory('student-4', 'class-5', 4), guardianPhone: '01000000000',
      updatedAt: serverTimestamp(),
    }));


  // Enrollment history: broad basic read, immutable, admin archive/restore.
  await allow('teacher reads basic enrollment history',
    getDoc(doc(teacher, path('enrollmentHistory/student-1_2026_initial'))));
  await allow('teacher lists enrollment history', list(teacher, 'enrollmentHistory'));
  await deny('suspended teacher cannot read enrollment history',
    getDoc(doc(suspendedTeacher, path('enrollmentHistory/student-1_2026_initial'))));
  await allow('teacher creates enrollment history for entered student',
    setDoc(doc(teacher, path('enrollmentHistory/teacher-history')), enrollment(uids.teacher)));
  await allow('approved guardian reads linked child history',
    getDoc(doc(guardianDb, path('enrollmentHistory/student-1_2026_initial'))));
  await allow('approved guardian lists linked child history',
    list(guardianDb, 'enrollmentHistory', where('studentId', '==', 'student-1')));
  await deny('approved guardian cannot read other child history',
    getDoc(doc(guardianDb, path('enrollmentHistory/student-2_2026_initial'))));
  // Admin approved this guardian earlier in the suite; isolation still applies.
  await allow('newly approved guardian reads own child history',
    getDoc(doc(pendingGuardianDb, path('enrollmentHistory/student-2_2026_initial'))));
  await deny('newly approved guardian cannot read other child history',
    getDoc(doc(pendingGuardianDb, path('enrollmentHistory/student-1_2026_initial'))));
  await allow('moderator creates promotion closing history',
    setDoc(doc(moderator, path('enrollmentHistory/promoted-2026')),
      enrollment(uids.moderator, {
        status: 'promoted', eventType: 'promoted', endDate: '2026-12-31',
        previousEnrollmentId: 'student-1_2026_initial', reason: 'উত্তীর্ণ',
      })));
  await allow('moderator creates next-year active history',
    setDoc(doc(moderator, path('enrollmentHistory/active-2027')),
      enrollment(uids.moderator, {
        academicYear: '2027', classId: 'class-6', classRoll: 4,
        status: 'active', eventType: 'promoted', startDate: '2027-01-01',
        previousEnrollmentId: 'promoted-2026', reason: 'নতুন শিক্ষাবর্ষ',
      })));
  await deny('duplicate backfill history cannot overwrite existing record',
    setDoc(doc(admin, path('enrollmentHistory/student-1_2026_initial')),
      enrollment(uids.admin, { reason: 'duplicate' })));
  await deny('moderator cannot archive student history',
    setDoc(doc(moderator, path('enrollmentHistory/archive-mod')),
      enrollment(uids.moderator, { status: 'archived', eventType: 'archived', endDate: '2026-12-31' })));
  await allow('admin archives student with history record',
    setDoc(doc(admin, path('enrollmentHistory/archive-admin')),
      enrollment(uids.admin, { status: 'archived', eventType: 'archived', endDate: '2026-12-31' })));
  await allow('admin restores student with new history record',
    setDoc(doc(admin, path('enrollmentHistory/restore-admin')),
      enrollment(uids.admin, { status: 'active', eventType: 'restored', previousEnrollmentId: 'archive-admin' })));
  await deny('history cannot be edited',
    updateDoc(doc(admin, path('enrollmentHistory/student-1_2026_initial')), {
      classRoll: 99, updatedAt: serverTimestamp(),
    }));
  await deny('history cannot be deleted',
    deleteDoc(doc(admin, path('enrollmentHistory/student-1_2026_initial'))));
  await deny('admin cannot hard-delete student',
    deleteDoc(doc(admin, path('students/student-1'))));
  await deny('admin cannot put guardian phone in enrollment history',
    setDoc(doc(admin, path('enrollmentHistory/private-history')),
      enrollment(uids.admin, { guardianPhone: '01000000000' })));

  // Guardian messages: per-student isolation and read receipts.
  // (pendingGuardian was approved for student-2 earlier in the suite.)
  await allow('guardian reads message for linked child',
    getDoc(doc(guardianDb, path('guardianMessages/msg-1'))));
  await deny('guardian cannot read message for other child',
    getDoc(doc(guardianDb, path('guardianMessages/msg-2'))));
  await allow('guardian lists linked child messages',
    list(guardianDb, 'guardianMessages', where('studentId', '==', 'student-1')));
  await deny('guardian cannot list all messages unscoped',
    list(guardianDb, 'guardianMessages'));
  await allow('second guardian reads own child message',
    getDoc(doc(pendingGuardianDb, path('guardianMessages/msg-2'))));
  await deny('second guardian cannot read first child message',
    getDoc(doc(pendingGuardianDb, path('guardianMessages/msg-1'))));
  await deny('suspended guardian cannot read message',
    getDoc(doc(suspendedGuardianDb, path('guardianMessages/msg-1'))));
  await deny('suspended guardian cannot read published result',
    getDoc(doc(suspendedGuardianDb, path('examResults/2026_annual_student-1'))));
  await deny('viewer cannot read guardian message',
    getDoc(doc(viewer, path('guardianMessages/msg-1'))));
  await allow('guardian marks own message read',
    setDoc(doc(guardianDb, path(`guardianMessageReads/msg-1_${uids.guardian}`)), {
      messageId: 'msg-1', studentId: 'student-1', guardianUid: uids.guardian,
      readAt: serverTimestamp(),
    }));
  await deny('read receipt cannot be rewritten',
    setDoc(doc(guardianDb, path(`guardianMessageReads/msg-1_${uids.guardian}`)), {
      messageId: 'msg-1', studentId: 'student-1', guardianUid: uids.guardian,
      readAt: serverTimestamp(),
    }));
  await deny('guardian cannot forge read receipt for other child',
    setDoc(doc(guardianDb, path(`guardianMessageReads/msg-2_${uids.guardian}`)), {
      messageId: 'msg-2', studentId: 'student-2', guardianUid: uids.guardian,
      readAt: serverTimestamp(),
    }));
  await allow('guardian lists own read receipts',
    list(guardianDb, 'guardianMessageReads', where('guardianUid', '==', uids.guardian)));
  await deny('guardian cannot send a message',
    setDoc(doc(guardianDb, path('guardianMessages/msg-guardian')),
      guardianMessage(uids.guardian, 'teacher')));

  // Guardian message sending: office any student, teacher assigned only.
  await allow('moderator sends dues message to any student',
    setDoc(doc(moderator, path('guardianMessages/msg-mod-dues')),
      guardianMessage(uids.moderator, 'moderator', {
        studentId: 'student-2', classId: 'class-6', type: 'dues',
        titleBn: 'বকেয়া', bodyBn: 'বকেয়া আছে ৭০০ টাকা।',
      })));
  await allow('teacher sends message to assigned class student',
    setDoc(doc(teacher, path('guardianMessages/msg-teacher')),
      guardianMessage(uids.teacher, 'teacher', { type: 'result' })));
  await deny('teacher cannot send dues message (no fee access)',
    setDoc(doc(teacher, path('guardianMessages/msg-teacher-dues')),
      guardianMessage(uids.teacher, 'teacher', { type: 'dues' })));
  await deny('teacher cannot message another class student',
    setDoc(doc(teacher, path('guardianMessages/msg-teacher-other')),
      guardianMessage(uids.teacher, 'teacher', { studentId: 'student-2', classId: 'class-6' })));
  await deny('teacher cannot spoof classId for assigned class',
    setDoc(doc(teacher, path('guardianMessages/msg-teacher-spoof')),
      guardianMessage(uids.teacher, 'teacher', { studentId: 'student-2', classId: 'class-5' })));
  await deny('teacher cannot forge sender uid',
    setDoc(doc(teacher, path('guardianMessages/msg-teacher-forge')),
      guardianMessage(uids.admin, 'teacher')));
  await deny('suspended teacher cannot send message',
    setDoc(doc(suspendedTeacher, path('guardianMessages/msg-suspended')),
      guardianMessage(uids.suspendedTeacher, 'teacher')));
  await allow('teacher reads own sent message',
    getDoc(doc(teacher, path('guardianMessages/msg-teacher'))));
  await deny('teacher cannot read office message to a student',
    getDoc(doc(teacher, path('guardianMessages/msg-1'))));
  await allow('teacher lists own sent messages',
    list(teacher, 'guardianMessages', where('senderUid', '==', uids.teacher)));
  await deny('message cannot be edited after sending',
    updateDoc(doc(admin, path('guardianMessages/msg-1')), { bodyBn: 'বদলানো' }));
  await deny('moderator cannot delete a message',
    deleteDoc(doc(moderator, path('guardianMessages/msg-mod-dues'))));
  await allow('admin deletes a mistaken message copy',
    deleteDoc(doc(admin, path('guardianMessages/msg-mod-dues'))));

  // Report cards: term-scoped ids and guardian published-only access.
  await allow('subject teacher creates already-published result',
    setDoc(doc(teacher, path('examResults/2026_first_student-1')), {
      ...result('student-1', 'class-5', 85, { term: 'first', published: true }),
      updatedAt: serverTimestamp(), publishedAt: serverTimestamp(),
    }));
  await allow('teacher updates first-term result without touching annual',
    setDoc(doc(teacher, path('examResults/2026_first_student-1')), {
      ...result('student-1', 'class-5', 85, { term: 'first', published: false, publishedAt: null }),
      updatedAt: serverTimestamp(),
    }));
  await allow('annual result still exists after first-term entry',
    getDoc(doc(teacher, path('examResults/2026_annual_student-1'))));
  await deny('result id without term cannot carry a first-term result',
    setDoc(doc(teacher, path('examResults/2026_student-9')), {
      ...result('student-1', 'class-5', 85, { term: 'first' }),
      updatedAt: serverTimestamp(),
    }));
  await deny('accountant cannot save exam result',
    setDoc(doc(moderator, path('examResults/2026_second_student-1')), {
      ...result('student-1', 'class-5', 88, {
        term: 'second', published: false, publishedAt: null, meritPosition: null,
      }),
      updatedAt: serverTimestamp(),
    }));
  await allow('teacher saves unpublished second-term result',
    setDoc(doc(teacher, path('examResults/2026_second_student-1')), {
      ...result('student-1', 'class-5', 88, {
        term: 'second', published: false, publishedAt: null, meritPosition: null,
      }),
      updatedAt: serverTimestamp(),
    }));
  await deny('guardian cannot read unpublished report',
    getDoc(doc(guardianDb, path('examResults/2026_second_student-1'))));
  await deny('guardian cannot read legacy result before backfill',
    getDoc(doc(guardianDb, path('examResults/2026_student-1'))));
  await deny('accountant cannot read exam result',
    getDoc(doc(moderator, path('examResults/2026_student-1'))));
  await allow('admin can read legacy result for backfill',
    getDoc(doc(admin, path('examResults/2026_student-1'))));
  await allow('guardian lists published reports for linked child',
    list(guardianDb, 'examResults',
      where('studentId', '==', 'student-1'), where('published', '==', true)));
  await deny('guardian unscoped-by-published result list is denied',
    list(guardianDb, 'examResults', where('studentId', '==', 'student-1')));
  await allow('subject teacher publishes report with merit',
    updateDoc(doc(teacher, path('examResults/2026_second_student-1')), {
      published: true, publishedAt: serverTimestamp(), meritPosition: 3,
      updatedBy: uids.teacher, updatedAt: serverTimestamp(),
    }));
  await allow('class teacher updates published report with merit',
    updateDoc(doc(classTeacher, path('examResults/2026_second_student-1')), {
      published: true, publishedAt: serverTimestamp(), meritPosition: 3,
      updatedBy: uids.classTeacher, updatedAt: serverTimestamp(),
    }));
  await allow('guardian reads report after publish',
    getDoc(doc(guardianDb, path('examResults/2026_second_student-1'))));
  await allow('teacher updates another class report publish flag',
    updateDoc(doc(teacher, path('examResults/2026_annual_student-2')), {
      published: false, publishedAt: null, updatedAt: serverTimestamp(),
    }));
  await deny('suspended teacher cannot create result',
    setDoc(doc(suspendedTeacher, path('examResults/2026_first_student-2')), {
      ...result('student-2', 'class-6', 70, { term: 'first' }),
      updatedAt: serverTimestamp(),
    }));


  // Madrasa income & expense: office only, immutable, admin void.
  const accountEntry = (uid, extra = {}) => ({
    entryType: 'entry', kind: 'income', category: 'tuition', categoryLabelBn: 'বেতন',
    amount: 5000,
    dateKey: '2026-12-16', method: 'bkash', notes: 'বেতন',
    recordedByUid: uid, recordedByName: 'Office', originalEntryId: '',
    reason: '', createdAt: serverTimestamp(), ...extra,
  });
  await allow('moderator records tuition income',
    setDoc(doc(moderator, path('accountEntries/acct-test-1')), accountEntry(uids.moderator)));
  await allow('admin lists account entries', list(admin, 'accountEntries'));
  await deny('teacher cannot read account entries',
    getDoc(doc(teacher, path('accountEntries/acct-test-1'))));
  await deny('guardian cannot read account entries',
    getDoc(doc(guardianDb, path('accountEntries/acct-test-1'))));
  await deny('viewer cannot list account entries', list(viewer, 'accountEntries'));
  await deny('teacher cannot record account entry',
    setDoc(doc(teacher, path('accountEntries/acct-test-2')), accountEntry(uids.teacher)));
  await deny('moderator cannot forge recorder UID',
    setDoc(doc(moderator, path('accountEntries/acct-test-3')), accountEntry(uids.admin)));
  await deny('income cannot use expense category',
    setDoc(doc(moderator, path('accountEntries/acct-test-4')),
      accountEntry(uids.moderator, { category: 'teacher_salary' })));
  await deny('removed donation head cannot be recorded',
    setDoc(doc(moderator, path('accountEntries/acct-test-5')),
      accountEntry(uids.moderator, { category: 'donation' })));
  const customCategory = (uid, extra = {}) => ({
    kind: 'income', nameBn: 'ক্যান্টিন', createdByUid: uid,
    createdAt: serverTimestamp(), ...extra,
  });
  await allow('moderator adds own income head',
    setDoc(doc(moderator, path('accountCategories/acctcat-1')), customCategory(uids.moderator)));
  await allow('admin lists custom heads', list(admin, 'accountCategories'));
  await deny('teacher cannot read custom heads',
    getDoc(doc(teacher, path('accountCategories/acctcat-1'))));
  await deny('guardian cannot add custom head',
    setDoc(doc(guardianDb, path('accountCategories/acctcat-2')), customCategory(uids.guardian)));
  await deny('custom head creator cannot be forged',
    setDoc(doc(moderator, path('accountCategories/acctcat-3')), customCategory(uids.admin)));
  await allow('moderator records entry under custom head',
    setDoc(doc(moderator, path('accountEntries/acct-custom-1')),
      accountEntry(uids.moderator, { category: 'custom:acctcat-1', categoryLabelBn: 'ক্যান্টিন' })));
  await deny('custom head entry needs label',
    setDoc(doc(moderator, path('accountEntries/acct-custom-2')),
      accountEntry(uids.moderator, { category: 'custom:acctcat-1', categoryLabelBn: '' })));
  await deny('moderator cannot void account entry',
    setDoc(doc(moderator, path('accountEntries/acct-void-mod')),
      accountEntry(uids.moderator, {
        entryType: 'void', originalEntryId: 'acct-test-1', reason: 'ভুল এন্ট্রি',
      })));
  await allow('admin voids account entry with reason',
    setDoc(doc(admin, path('accountEntries/acct-void-admin')),
      accountEntry(uids.admin, {
        entryType: 'void', originalEntryId: 'acct-test-1', reason: 'ভুল এন্ট্রি',
      })));
  await deny('account entry cannot be edited',
    updateDoc(doc(admin, path('accountEntries/acct-test-1')), { amount: 1 }));
  await deny('account entry cannot be deleted',
    deleteDoc(doc(admin, path('accountEntries/acct-test-1'))));

  // Legacy owner claim: only the verified ownerEmail holder can claim the
  // workspace and create their own active admin member record.
  const legacyOwner = ctx('legacyOwner');
  const unverifiedLegacyOwner = ctx('legacyOwner', false);
  const impostor = ctx('impostor');
  const legacyPath = 'workspaces/workspace-legacy';
  await deny('unverified ownerEmail holder cannot read legacy workspace',
    getDoc(doc(unverifiedLegacyOwner, legacyPath)));
  await deny('different verified user cannot read legacy workspace',
    getDoc(doc(impostor, legacyPath)));
  await deny('different verified user cannot claim legacy ownership',
    updateDoc(doc(impostor, legacyPath), {
      ownerId: uids.impostor, updatedAt: serverTimestamp(),
    }));
  await deny('unverified ownerEmail holder cannot create admin member',
    setDoc(doc(unverifiedLegacyOwner, `${legacyPath}/members/${uids.legacyOwner}`), {
      uid: uids.legacyOwner, email: emails.legacyOwner, displayName: 'Legacy Owner',
      role: 'admin', assignedClassIds: [], status: 'active',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('verified ownerEmail holder reads legacy workspace',
    getDoc(doc(legacyOwner, legacyPath)));
  await allow('verified ownerEmail holder claims ownership and drops legacy fields',
    updateDoc(doc(legacyOwner, legacyPath), {
      ownerId: uids.legacyOwner, staffPin: deleteField(), githubRepo: deleteField(),
      updatedAt: serverTimestamp(),
    }));
  await allow('claimed owner creates own active admin member',
    setDoc(doc(legacyOwner, `${legacyPath}/members/${uids.legacyOwner}`), {
      uid: uids.legacyOwner, email: emails.legacyOwner, displayName: 'Legacy Owner',
      role: 'admin', assignedClassIds: [], status: 'active',
      createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('claimed owner lists members as admin',
    getDocs(query(collection(legacyOwner, `${legacyPath}/members`), limit(20))));

  // Governance & Safety suite: published result lock, feeDiscountRequests,
  // classChangeRequests, and strictly zero-identity teacherComplaints.
  await allow('admin edits published exam result',
    updateDoc(doc(admin, path('examResults/2026_second_student-1')), {
      published: true, publishedAt: serverTimestamp(), meritPosition: 2,
      updatedBy: uids.admin, updatedAt: serverTimestamp(),
    }));
  await deny('teacher cannot overwrite published exam result',
    updateDoc(doc(teacher, path('examResults/2026_second_student-1')), {
      published: true, publishedAt: serverTimestamp(), meritPosition: 1,
      updatedBy: uids.teacher, updatedAt: serverTimestamp(),
    }));

  const feeReq = (uid, extra = {}) => ({
    studentId: 'student-1',
    studentName: 'আব্দুল্লাহ',
    classId: 'class-6',
    feeType: 'monthly',
    periodKey: '2026-12',
    periodLabelBn: 'ডিসেম্বর ২০২৬',
    periodLabelEn: 'December 2026',
    baseAmount: 1000,
    requestedDiscount: 300,
    reason: 'আর্থিক সংকট',
    requestedByUid: uid,
    requestedByName: 'Office',
    requestedByRole: 'moderator',
    status: 'pending',
    reviewedByUid: '',
    reviewedByName: '',
    reviewNote: '',
    approvedPaymentId: '',
    reviewedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra,
  });
  await allow('moderator submits pending fee discount request',
    setDoc(doc(moderator, path('feeDiscountRequests/fdr-emu-1')), feeReq(uids.moderator)));
  await deny('teacher cannot submit fee discount request',
    setDoc(doc(teacher, path('feeDiscountRequests/fdr-emu-2')), feeReq(uids.teacher)));
  await deny('moderator cannot approve fee discount request',
    updateDoc(doc(moderator, path('feeDiscountRequests/fdr-emu-1')), {
      status: 'approved', reviewedByUid: uids.moderator, reviewedByName: 'Mod',
      reviewNote: 'ok', approvedPaymentId: 'pay_fdr_1',
      reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('admin approves pending fee discount request',
    updateDoc(doc(admin, path('feeDiscountRequests/fdr-emu-1')), {
      status: 'approved', reviewedByUid: uids.admin, reviewedByName: 'Admin',
      reviewNote: 'অনুমোদিত', approvedPaymentId: 'pay_fdr_1',
      reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('fee discount request cannot be deleted',
    deleteDoc(doc(admin, path('feeDiscountRequests/fdr-emu-1'))));

  const changeReq = (uid, extra = {}) => ({
    requestType: 'student_edit',
    targetClassId: 'class-6',
    targetId: 'student-1',
    targetLabel: 'আব্দুল্লাহ',
    reason: 'মোবাইল নম্বর সংশোধন',
    changedFields: ['guardianPhone'],
    beforeSnapshot: { guardianPhone: '01700000000' },
    proposedPayload: { guardianPhone: '01711223344' },
    requestedByUid: uid,
    requestedByName: 'Teacher',
    requestedByRole: 'subject_teacher',
    status: 'pending',
    reviewedByUid: '',
    reviewedByName: '',
    reviewNote: '',
    reviewedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
    ...extra,
  });
  await allow('teacher submits cross-class change request',
    setDoc(doc(teacher, path('classChangeRequests/ccr-emu-1')), changeReq(uids.teacher)));
  await deny('guardian cannot submit class change request',
    setDoc(doc(guardianDb, path('classChangeRequests/ccr-emu-2')), changeReq(uids.guardian)));
  await deny('subject teacher cannot approve class change request',
    updateDoc(doc(teacher, path('classChangeRequests/ccr-emu-1')), {
      status: 'approved', reviewedByUid: uids.teacher, reviewedByName: 'T',
      reviewNote: 'ok', reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await allow('assigned class teacher approves class change request',
    updateDoc(doc(classTeacher, path('classChangeRequests/ccr-emu-1')), {
      status: 'approved', reviewedByUid: uids.classTeacher, reviewedByName: 'CT',
      reviewNote: 'সঠিক', reviewedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));
  await deny('class change request cannot be deleted',
    deleteDoc(doc(admin, path('classChangeRequests/ccr-emu-1'))));

  const complaint = (extra = {}) => ({
    category: 'academic',
    subject: 'ক্লাসরুমে আলো কম',
    message: 'বোর্ড পরিষ্কার দেখা যাচ্ছে না।',
    status: 'open',
    adminReply: '',
    dateKey: '2026-12-30',
    repliedAt: null,
    ...extra,
  });
  await deny('complaint rejects authorUid identity field',
    setDoc(doc(teacher, path('teacherComplaints/cmp-emu-bad')),
      complaint({ authorUid: uids.teacher })));
  await allow('teacher submits zero-identity anonymous complaint',
    setDoc(doc(teacher, path('teacherComplaints/cmp-emu-1')), complaint()));
  await deny('teacher cannot reply to complaint',
    updateDoc(doc(teacher, path('teacherComplaints/cmp-emu-1')), {
      status: 'resolved', adminReply: 'fixed', repliedAt: serverTimestamp(),
    }));
  await allow('admin replies to anonymous complaint without identity fields',
    updateDoc(doc(admin, path('teacherComplaints/cmp-emu-1')), {
      status: 'reviewing', adminReply: 'ব্যবস্থা নেওয়া হচ্ছে।', repliedAt: serverTimestamp(),
    }));
  await deny('anonymous complaint cannot be deleted',
    deleteDoc(doc(admin, path('teacherComplaints/cmp-emu-1'))));
} finally {
  await testEnv.cleanup();
}

console.log(`\n${passed} emulator allow/deny checks passed.`);
