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
  moderator: 'moderator@demo.invalid',
  teacher: 'teacher@demo.invalid',
  suspendedTeacher: 'suspended-teacher@demo.invalid',
  guardian: 'guardian@demo.invalid',
  pendingGuardian: 'pending-guardian@demo.invalid',
  invitee: 'invitee@demo.invalid',
  wrongInvitee: 'wrong-invitee@demo.invalid',
  unverifiedInvitee: 'unverified-invitee@demo.invalid',
  legacyOwner: 'legacy-owner@demo.invalid',
  impostor: 'impostor@demo.invalid',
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
const result = (studentId, classId, total = 90) => ({
  examYear: '2026', examTitle: 'Annual', studentId, classId,
  marksBySubject: { quran: total }, totalObtained: total, totalFullMarks: 100,
  gpa: 5, letterGrade: 'A+', passed: true, updatedBy: uids.teacher, updatedAt: now,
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
  await put(`workspaces/${ws}/members/${uids.moderator}`, member(uids.moderator, emails.moderator, 'moderator'));
  await put(`workspaces/${ws}/members/${uids.teacher}`, member(uids.teacher, emails.teacher, 'teacher', ['class-5']));
  await put(`workspaces/${ws}/members/${uids.suspendedTeacher}`,
    member(uids.suspendedTeacher, emails.suspendedTeacher, 'teacher', ['class-5'], 'suspended'));
  await put(`workspaces/${ws}/guardians/${uids.guardian}`, guardian(uids.guardian, emails.guardian));
  await put(`workspaces/${ws}/guardians/${uids.pendingGuardian}`, guardian(uids.pendingGuardian, emails.pendingGuardian));
  await put(`workspaces/${ws}/guardianLinks/${uids.guardian}_student-1`, {
    guardianUid: uids.guardian, studentId: 'student-1', relation: 'পিতা',
    status: 'approved', approvedBy: uids.admin, approvedAt: now,
    createdAt: now, updatedAt: now,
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
  await put(`workspaces/${ws}/examResults/result-1`, result('student-1', 'class-5'));
  await put(`workspaces/${ws}/examResults/result-2`, result('student-2', 'class-6'));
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
  for (const [email, role, classes] of [
    [emails.invitee, 'teacher', ['class-6']],
    [emails.wrongInvitee, 'teacher', ['class-5']],
    [emails.unverifiedInvitee, 'moderator', []],
  ]) {
    await put(`workspaces/${ws}/memberInvites/${email}`, {
      email, displayName: email.split('@')[0], role, assignedClassIds: classes,
      status: 'pending', invitedByUid: uids.admin, createdAt: now, updatedAt: now,
    });
  }
});

const ctx = (name, verified = true) =>
  testEnv.authenticatedContext(uids[name], { email: emails[name], email_verified: verified }).firestore();
const viewer = testEnv.unauthenticatedContext().firestore();
const admin = ctx('admin');
const moderator = ctx('moderator');
const teacher = ctx('teacher');
const suspendedTeacher = ctx('suspendedTeacher');
const guardianDb = ctx('guardian');
const pendingGuardianDb = ctx('pendingGuardian');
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
  await deny('viewer cannot read result', getDoc(doc(viewer, path('examResults/result-1'))));
  await deny('viewer cannot list members', list(viewer, 'members'));
  await deny('viewer cannot read workspace settings', getDoc(doc(viewer, `workspaces/${ws}`)));

  // Teacher: broad academic read, narrow edit.
  await allow('teacher lists all classes', list(teacher, 'classes'));
  await allow('teacher lists all routines', list(teacher, 'routines'));
  await allow('teacher lists all student directory entries', list(teacher, 'studentDirectory'));
  await allow('teacher lists all subjects', list(teacher, 'examSubjects'));
  await allow('teacher lists all results', list(teacher, 'examResults'));
  await allow('teacher reads teacher notice', getDoc(doc(teacher, path('notices/notice-teachers'))));
  await allow('teacher updates assigned-class result', updateDoc(doc(teacher, path('examResults/result-1')), {
    totalObtained: 91, updatedBy: uids.teacher, updatedAt: serverTimestamp(),
  }));
  await deny('teacher cannot update another class result', updateDoc(doc(teacher, path('examResults/result-2')), {
    totalObtained: 91, updatedBy: uids.teacher, updatedAt: serverTimestamp(),
  }));
  await deny('teacher cannot edit routine', updateDoc(doc(teacher, path('routines/routine-1')), {
    room: '202', updatedAt: serverTimestamp(),
  }));
  await deny('teacher cannot edit student directory', updateDoc(doc(teacher, path('studentDirectory/student-1')), {
    classRoll: 9, updatedAt: serverTimestamp(),
  }));
  await deny('teacher cannot read sensitive student record', getDoc(doc(teacher, path('students/student-1'))));
  await deny('teacher cannot read payment/dues', getDoc(doc(teacher, path('feePayments/payment-1'))));
  await deny('teacher cannot list members/settings access', list(teacher, 'members'));
  await deny('teacher cannot read daily audit log', getDoc(doc(teacher, path('dailyLogs/log-1'))));

  // Suspended teacher: public data only.
  await allow('suspended teacher still reads public routine', getDoc(doc(suspendedTeacher, path('routines/routine-1'))));
  await deny('suspended teacher cannot read student directory', getDoc(doc(suspendedTeacher, path('studentDirectory/student-1'))));
  await deny('suspended teacher cannot read result', getDoc(doc(suspendedTeacher, path('examResults/result-1'))));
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

  // Guardian isolation.
  await allow('approved guardian reads linked student', getDoc(doc(guardianDb, path('students/student-1'))));
  await deny('approved guardian cannot read other student', getDoc(doc(guardianDb, path('students/student-2'))));
  await allow('approved guardian lists linked payments',
    list(guardianDb, 'feePayments', where('studentId', '==', 'student-1')));
  await deny('approved guardian cannot read other payment', getDoc(doc(guardianDb, path('feePayments/payment-2'))));
  await allow('approved guardian lists linked results',
    list(guardianDb, 'examResults', where('studentId', '==', 'student-1')));
  await deny('approved guardian cannot read other result', getDoc(doc(guardianDb, path('examResults/result-2'))));
  await deny('pending guardian cannot read student', getDoc(doc(pendingGuardianDb, path('students/student-2'))));
  await deny('pending guardian cannot read payment', getDoc(doc(pendingGuardianDb, path('feePayments/payment-2'))));
  await deny('pending guardian cannot read result', getDoc(doc(pendingGuardianDb, path('examResults/result-2'))));
  await deny('guardian cannot approve own pending link',
    updateDoc(doc(pendingGuardianDb, path(`guardianLinks/${uids.pendingGuardian}_student-2`)), {
      status: 'approved', approvedBy: uids.pendingGuardian,
      approvedAt: serverTimestamp(), updatedAt: serverTimestamp(),
    }));

  // Admin management.
  await allow('admin lists members', list(admin, 'members'));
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
  await deny('teacher cannot delete result', deleteDoc(doc(teacher, path('examResults/result-1'))));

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
  await deny('teacher cannot create enrollment history',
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
} finally {
  await testEnv.cleanup();
}

console.log(`\n${passed} emulator allow/deny checks passed.`);
