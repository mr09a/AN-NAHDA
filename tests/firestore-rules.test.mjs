// Static guard-rail tests for firestore.rules.
//
// This static suite complements tests/firestore-emulator.test.mjs, which
// evaluates real allow/deny requests against local Auth + Firestore
// emulators. Run both before production deploy.
//
// Run: bun run test:rules   (or: node tests/firestore-rules.test.mjs)
// No dependencies; uses only node:fs / node:assert.

import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
// Strip // comments so assertions target code, not documentation.
const code = rules
  .split('\n')
  .map((line) => line.replace(/\/\/.*$/, ''))
  .join('\n');

let passed = 0;
function check(name, fn) {
  fn();
  passed += 1;
  console.log(`ok - ${name}`);
}
const has = (pattern) =>
  assert.ok(
    typeof pattern === 'string' ? code.includes(pattern) : pattern.test(code),
    `expected rules to contain: ${pattern}`,
  );
const lacks = (pattern) =>
  assert.ok(
    !(typeof pattern === 'string' ? code.includes(pattern) : pattern.test(code)),
    `expected rules NOT to contain: ${pattern}`,
  );

// Extract one match block (from its header to the next sibling match).
function block(header) {
  const start = code.indexOf(header);
  assert.ok(start >= 0, `match block not found: ${header}`);
  const rest = code.slice(start + header.length);
  const next = rest.search(/\n {6}match \//);
  return next === -1 ? rest : rest.slice(0, next);
}

check('deny-by-default catch-all present', () => {
  has('match /{document=**}');
  has('allow read, write: if false;');
});

check('no hardcoded admin email or PIN fields in code', () => {
  lacks(/@gmail\.com/);
  lacks('staffPin');
  lacks('adminPin');
  lacks('accessPin');
  lacks('isVerifiedAdmin');
});

check('braces are balanced', () => {
  const open = (code.match(/{/g) || []).length;
  const close = (code.match(/}/g) || []).length;
  assert.equal(open, close);
});

check('role helpers are uid/member-doc based with status check', () => {
  // Only explicit suspended blocks; legacy pending/missing is active.
  has("status.lower() != 'suspended'");
  has("data.get('uid', authUid()) == authUid()");
  has('claimableLegacyMember(workspaceId, incoming())');
  has('claimableEmailMember(workspaceId, incoming())');
  has("lowerOrEmpty(existing().get('status', 'active')) != 'suspended'");
  has("memberRole(workspaceId) == 'admin'");
  has("memberRole(workspaceId) == 'moderator'");
  has("memberRole(workspaceId) == 'teacher'");
  has('assignedClassIds');
});

check('bootstrap: only owner / verified ownerEmail claimant creates own admin member', () => {
  const members = block('match /members/{memberId}');
  assert.ok(members.includes('isWorkspaceOwner(workspaceId) || isOwnerEmailClaimant(workspaceId)'));
  assert.ok(members.includes("incoming().role == 'admin'"));
  assert.ok(members.includes('memberId == authUid()'));
  // members list is admin-only; self get allowed
  assert.ok(/allow list:[^;]*isAdmin\(workspaceId\)/.test(members));
  assert.ok(members.includes('memberId == authUid()'));
  // no self-promotion: self update limited to displayName
  assert.ok(members.includes("hasOnly(['displayName', 'updatedAt'])"));
  // owner member & earlier admins cannot be demoted/deleted by later admins
  has('function isOwnerMemberId(workspaceId, targetMemberId)');
  has("targetMemberId == workspaceData(workspaceId).get('ownerId', '')");
  has('function canManageMemberTarget(workspaceId, targetMemberId, targetData)');
  has('memberData(workspaceId).createdAt < targetData.createdAt');
  assert.ok(members.includes('canManageMemberTarget(workspaceId, memberId, existing())'));
});

check('workspace create/update restricted to owner/admin, delete denied', () => {
  has('incoming().ownerId == authUid()');
  has('incoming().ownerEmail == authEmail()');
  const ws = code.slice(code.indexOf('match /workspaces/{workspaceId}'));
  assert.ok(/allow delete: if false;/.test(ws));
});

check('guardian link: deterministic id, pending-only self request, admin approval', () => {
  has("authUid() + '_' + studentId");
  const links = block('match /guardianLinks/{linkId}');
  assert.ok(links.includes("linkId == incoming().guardianUid + '_' + incoming().studentId"));
  assert.ok(links.includes("incoming().status == 'pending'"));
  // Accountant (moderator) must not approve/create guardian links: that
  // was a path to reading published results as a fake guardian.
  assert.ok(/allow update:[^]*?isAdmin\(workspaceId\)/.test(links));
  assert.ok(!/allow (create|update):[^;]*isStaff\(workspaceId\)/.test(links));
  assert.ok(links.includes('incoming().approvedBy == authUid()'));
  // guardian read scoped to own links
  assert.ok(links.includes("existing().get('guardianUid', '') == authUid()"));
});

check('guardian data access requires approved link', () => {
  has("get('status', '') == 'approved'");
  const students = block('match /students/{studentId}');
  assert.ok(students.includes('guardianCanAccess(workspaceId, studentId)'));
  const fees = block('match /feePayments/{paymentId}');
  assert.ok(fees.includes("guardianCanAccess(workspaceId, existing().get('studentId', ''))"));
  const results = block('match /examResults/{resultId}');
  assert.ok(results.includes("guardianCanAccess(workspaceId, existing().get('studentId', ''))"));
});

check('teacher policy: read all academic data and full students, edit assigned subjects/class-verified results, no fees', () => {
  const students = block('match /students/{studentId}');
  // Active members (including teachers across all classes) may read full
  // student records; direct sensitive PII edits stay blocked by canUpdateStudent.
  assert.ok(/allow get:[^;]*isAnyMember\(workspaceId\)/.test(students));
  assert.ok(/allow list:[^;]*isAnyMember\(workspaceId\)/.test(students));
  assert.ok(students.includes('canUpdateStudent(workspaceId)'));
  const directory = block('match /studentDirectory/{studentId}');
  assert.ok(/allow get:[^;]*isAnyMember\(workspaceId\)/.test(directory));
  assert.ok(/allow list:[^;]*isAnyMember\(workspaceId\)/.test(directory));
  assert.ok(/allow create, update:[^;]*canEnterStudentClass\(workspaceId/.test(directory));
  assert.ok(/allow delete: if false;/.test(directory));
  const subjects = block('match /examSubjects/{subjectId}');
  assert.ok(subjects.includes('isTeacher(workspaceId)'));
  assert.ok(subjects.includes('teacherAssignedTo(workspaceId, incoming().classId)'));
  const results = block('match /examResults/{resultId}');
  assert.ok(results.includes('isTeacher(workspaceId)'));
  assert.ok(results.includes('studentInClass(workspaceId, incoming().studentId, incoming().classId)'));
  const fees = block('match /feePayments/{paymentId}');
  assert.ok(!fees.includes('isTeacher') && !fees.includes('teacherAssignedTo'));
});

check('student directory validator excludes sensitive fields', () => {
  const start = code.indexOf('function isValidStudentDirectory(data)');
  assert.ok(start >= 0);
  const validator = code.slice(start, code.indexOf('function isValidMember', start));
  for (const field of ['guardianPhone', 'guardianName', 'address', 'birthRegNo', 'fatherName', 'notes', 'siblingGroupId']) {
    assert.ok(!validator.includes(`'${field}'`), `directory must not allow ${field}`);
  }
  assert.ok(validator.includes("'studentId'") && validator.includes("'classId'"));
  const hasOnlyMatch = validator.match(/hasOnly\(\[([\s\S]*?)\]\)/);
  assert.ok(hasOnlyMatch, 'directory validator must define hasOnly allowlist');
  for (const field of [
    'academicYear',
    'enrollmentStatus',
    'currentEnrollmentId',
    'promotedFromClassId',
    'promotedFromRoll',
    'promotedFromYear',
    'promotedToYear',
    'promotedAt',
    'promotedFromStudentType',
    'previousEnrollmentId',
    'promotionBatchId',
  ]) {
    assert.ok(
      hasOnlyMatch[1].includes(`'${field}'`),
      `directory hasOnly allowlist must include ${field}`
    );
  }
  assert.ok(
    code.includes("stu.data.get('promotedFromClassId', '') == classId"),
    'studentInClass must allow teachers to edit/publish results for students promoted out of that historical class'
  );
});

check('fee ledger: immutable entries, idempotency, admin reversals, counter', () => {
  const fees = block('match /feePayments/{paymentId}');
  assert.ok(/allow create:[^]*?isStaff\(workspaceId/.test(fees));
  assert.ok(fees.includes("paymentId == 'pay_' + incoming().idempotencyKey"));
  assert.ok(fees.includes("incoming().entryType in ['void', 'refund', 'waiver', 'adjustment']"));
  assert.ok(/allow update: if false;/.test(fees));
  assert.ok(/allow delete: if false;/.test(fees));
  const counters = block('match /counters/{counterId}');
  assert.ok(counters.includes('incoming().nextReceiptNumber == existing().nextReceiptNumber + 1'));
  assert.ok(/allow delete: if false;/.test(counters));
});

check('students: staff create/update, soft archive only', () => {
  const students = block('match /students/{studentId}');
  assert.ok(/allow create:[^]*?canEnterStudentClass\(workspaceId/.test(students));
  assert.ok(/allow delete: if false;/.test(students));
});

check('enrollment history: immutable, teacher/guardian scoped, admin archive/restore', () => {
  const history = block('match /enrollmentHistory/{historyId}');
  assert.ok(history.includes('isAnyMember(workspaceId)'));
  assert.ok(history.includes("guardianCanAccess(workspaceId, existing().get('studentId', ''))"));
  assert.ok(history.includes('incoming().changedByUid == authUid()'));
  assert.ok(history.includes("incoming().eventType in ['archived', 'restored']"));
  assert.ok(history.includes('isAdmin(workspaceId)'));
  assert.ok(/allow update, delete: if false;/.test(history));
  const start = code.indexOf('function isValidEnrollmentHistory(data)');
  const validator = code.slice(start, code.indexOf('function isValidMember', start));
  for (const field of ['guardianPhone', 'address', 'birthRegNo', 'fatherName', 'notes']) {
    assert.ok(!validator.includes(`'${field}'`), `history must not allow ${field}`);
  }
});

check('daily logs: append-only, actorUid must be caller, staff read', () => {
  const logs = block('match /dailyLogs/{logId}');
  assert.ok(logs.includes('incoming().actorUid == authUid()'));
  assert.ok(/allow update: if false;/.test(logs));
  assert.ok(/allow delete: if false;/.test(logs));
  assert.ok(/allow get:[^;]*isStaff\(workspaceId\)/.test(logs));
  has('isValidId(data.actorUid)');
});

check('activity logs: immutable, role-claimed actorUid create, privacy-scoped & query-safe reads', () => {
  const actLogs = block('match /activityLogs/{logId}');
  assert.ok(actLogs.includes('isValidActivityLog(incoming())'));
  assert.ok(actLogs.includes('incoming().actorUid == authUid()'));
  assert.ok(actLogs.includes('lowerOrEmpty(incoming().actorEmail) == lowerOrEmpty(authEmail())'));
  assert.ok(actLogs.includes('resource.data.scope in'));
  assert.ok(actLogs.includes('resource.data.actorUid == authUid()'));
  assert.ok(!actLogs.includes('resource.data.get('));
  assert.ok(actLogs.includes("(incoming().scope != 'office' || isStaff(workspaceId) || isHeadTeacher(workspaceId))"));
  assert.ok(/allow update, delete: if false;/.test(actLogs));
  assert.ok(!/allow (get|list|read)[^;]*if isValidId\(workspaceId\) && isValidId\(\w+\);/.test(actLogs));
});

check('notices: only audience=all is public; teachers read all audiences', () => {
  const notices = block('match /notices/{noticeId}');
  assert.ok(notices.includes("existing().get('audience', '') == 'all'"));
  assert.ok(notices.includes('isTeacher(workspaceId)'));
  assert.ok(notices.includes("existing().get('audience', '') == 'guardians'"));
});

check('private collections are not publicly readable', () => {
  for (const header of [
    'match /documentTypes/{docId}',
    'match /students/{studentId}',
    'match /studentDirectory/{studentId}',
    'match /enrollmentHistory/{historyId}',
    'match /examResults/{resultId}',
    'match /feePayments/{paymentId}',
    'match /dailyLogs/{logId}',
    'match /members/{memberId}',
    'match /guardians/{guardianId}',
    'match /guardianLinks/{linkId}',
    'match /guardianMessages/{messageId}',
    'match /guardianMessageReads/{receiptId}',
  ]) {
    const b = block(header);
    assert.ok(
      !/allow (get|list|read)[^;]*if isValidId\(workspaceId\) && isValidId\(\w+\);/.test(b),
      `${header} must not have an unconditional public read`,
    );
  }
});

check('schema validators retained for existing collections', () => {
  for (const fn of [
    'isValidWorkspace', 'isValidClass', 'isValidDocumentType', 'isValidStudent', 'isValidStudentDirectory',
    'isValidEnrollmentHistory', 'isValidMember', 'isValidGuardian', 'isValidGuardianLink', 'isValidExamSubject',
    'isValidExamResult', 'isValidFeePayment', 'isValidDailyLog', 'isValidActivityLog',
    'isValidRoutineEntry', 'isValidHolidayEntry', 'isValidNoticeEntry',
    'isValidGuardianMessage', 'isValidGuardianMessageRead',
  ]) {
    has(`function ${fn}(data)`);
  }
});

check('firebase.json wires firestore rules + indexes; indexes parse', () => {
  const cfg = JSON.parse(readFileSync(join(root, 'firebase.json'), 'utf8'));
  assert.equal(cfg.firestore?.rules, 'firestore.rules');
  assert.equal(cfg.firestore?.indexes, 'firestore.indexes.json');
  const idx = JSON.parse(readFileSync(join(root, 'firestore.indexes.json'), 'utf8'));
  assert.ok(Array.isArray(idx.indexes) && idx.indexes.length > 0);
  for (const ix of idx.indexes) {
    assert.ok(ix.collectionGroup && Array.isArray(ix.fields) && ix.fields.length >= 2);
  }
});

check('member invites: admin-created, verified invitee claim only', () => {
  const invites = block('match /memberInvites/{inviteId}');
  assert.ok(invites.includes('isValidMemberInvite(incoming())'));
  assert.ok(invites.includes('lowerOrEmpty(existing().email) == authEmail().lower()'));
  assert.ok(invites.includes("incoming().claimedByUid == authUid()"));
  has('claimableInviteFor(workspaceId, incoming())');
  // Invite claim must also work as an UPDATE over a stale pending own
  // record (teacher signed in before being added), never over suspended.
  const members = block('match /members/{memberId}');
  const updatePart = members.slice(members.indexOf('allow update'));
  assert.ok(updatePart.includes('claimableInviteFor(workspaceId, incoming())'));
  assert.ok(updatePart.includes("lowerOrEmpty(existing().get('status', 'active')) != 'suspended'"));
});

check('access requests: non-anonymous self-create pending, admin approve/list only', () => {
  const reqs = block('match /accessRequests/{requestUid}');
  assert.ok(reqs.includes("sign_in_provider != 'anonymous'"));
  assert.ok(reqs.includes("incoming().uid == authUid()"));
  assert.ok(reqs.includes("incoming().email == authEmail()"));
  assert.ok(reqs.includes("incoming().status == 'pending'"));
  assert.ok(/allow list:[^;]*isAdmin\(workspaceId\)/.test(reqs));
  assert.ok(reqs.includes("existing().status != 'approved'"));
});

check('workspace document is not public', () => {
  assert.ok(!code.includes('allow get: if isValidId(workspaceId);'));
  has('isOwnerEmailClaimant(workspaceId));');
});

check('guardian messages: per-student isolation, teacher & class_teacher scope, no dues for teachers', () => {
  const messages = block('match /guardianMessages/{messageId}');
  assert.ok(messages.includes("guardianCanAccess(workspaceId, existing().get('studentId', ''))"));
  assert.ok(messages.includes("guardianCanAccess(workspaceId, resource.data.get('studentId', ''))"));
  assert.ok(messages.includes('incoming().senderUid == authUid()'));
  assert.ok(messages.includes("isSubjectTeacher(workspaceId) && incoming().senderRole == 'teacher'"));
  assert.ok(messages.includes("isClassTeacher(workspaceId) && incoming().senderRole == 'class_teacher'"));
  assert.ok(messages.includes("incoming().type != 'dues'"));
  assert.ok(messages.includes('teacherAssignedTo(workspaceId, incoming().classId)'));
  assert.ok(messages.includes('studentInClass(workspaceId, incoming().studentId, incoming().classId)'));
  assert.ok(/allow update: if false;/.test(messages));
  assert.ok(/allow delete:[^;]*isAdmin\(workspaceId\)/.test(messages));
  const reads = block('match /guardianMessageReads/{receiptId}');
  assert.ok(reads.includes("receiptId == incoming().messageId + '_' + authUid()"));
  assert.ok(reads.includes('guardianCanAccess(workspaceId, incoming().studentId)'));
  assert.ok(/allow update: if false;/.test(reads));
});

check('report cards: term-scoped id, guardian published-only', () => {
  const results = block('match /examResults/{resultId}');
  assert.ok(results.includes("existing().get('published', false) == true"));
  assert.ok(results.includes("resource.data.get('published', false) == true"));
  assert.ok(results.includes('examResultIdMatches(resultId, incoming())'));
  has("data.get('term', 'annual')");
  has("data.term in ['first', 'second', 'annual']");
});

check('guardian mobile+roll: hash access doc, session subset, admin write only', () => {
  const access = block('match /guardianAccess/{accessId}');
  assert.ok(!access.includes('isStaff(workspaceId)'));
  assert.ok(access.includes('isValidGuardianAccess(incoming())'));
  assert.ok(/allow list:[^;]*isAdmin\(workspaceId\)/.test(access));
  assert.ok(/allow create, update:[^;]*isAdmin\(workspaceId\)/.test(access));
  assert.ok(/allow delete:[^;]*isAdmin\(workspaceId\)/.test(access));
  const sessions = block('match /guardianSessions/{sessionUid}');
  assert.ok(sessions.includes('sessionUid == authUid()'));
  assert.ok(sessions.includes('isValidGuardianSession(incoming())'));
  assert.ok(sessions.includes('.difference('));
  has('guardianSessionLinkedTo(workspaceId, studentId)');
  has('hasGuardianSession(workspaceId)');
});

check('accounts: office-only immutable income/expense, admin void', () => {
  const accounts = block('match /accountEntries/{entryId}');
  assert.ok(accounts.includes('isValidAccountEntry(incoming())'));
  assert.ok(accounts.includes('incoming().recordedByUid == authUid()'));
  assert.ok(/allow get:[^;]*isStaff\(workspaceId\)/.test(accounts));
  assert.ok(/allow list:[^;]*isStaff\(workspaceId\)/.test(accounts));
  assert.ok(accounts.includes("incoming().entryType == 'void'"));
  assert.ok(accounts.includes('isAdmin(workspaceId)'));
  assert.ok(/allow update: if false;/.test(accounts));
  assert.ok(/allow delete: if false;/.test(accounts));
  has("'tuition', 'admission_fee', 'annual_exam_fee'");
  has("'teacher_salary', 'staff_salary', 'electricity'");
  assert.ok(!rules.includes("'donation', 'zakat', 'other_income'"));
  const categories = block('match /accountCategories/{categoryId}');
  assert.ok(/allow get:[^;]*isStaff\(workspaceId\)/.test(categories));
  assert.ok(/allow list:[^;]*isStaff\(workspaceId\)/.test(categories));
  assert.ok(categories.includes('incoming().createdByUid == authUid()'));
  assert.ok(/allow update: if false;/.test(categories));
  assert.ok(/allow delete: if false;/.test(categories));
});

check('moderator excess power removed: classes/routines/holidays/notices/documentTypes admin-write', () => {
  for (const header of [
    'match /classes/{classId}',
    'match /documentTypes/{docId}',
    'match /routines/{routineId}',
    'match /holidays/{holidayId}',
    'match /notices/{noticeId}',
  ]) {
    const b = block(header);
    assert.ok(!/allow (create|update)[^;]*isStaff\(workspaceId\)/.test(b), `${header} write must not be isStaff`);
    assert.ok(/allow (create|update)[^;]*isAdmin\(workspaceId\)/.test(b), `${header} write must be admin`);
  }
  const sessions = block('match /guardianSessions/{sessionUid}');
  assert.ok(!sessions.includes('isStaff(workspaceId)'));
});

check('teacher student update scoped to assigned classes while archive/delete stay locked', () => {
  has('function canUpdateStudent(workspaceId)');
  const start = code.indexOf('function canUpdateStudent(workspaceId)');
  const helper = code.slice(start, code.indexOf('function isAnyMember', start));
  assert.ok(helper.includes("'teacher'") && helper.includes("'class_teacher'"));
  assert.ok(helper.includes("teacherAssignedTo(workspaceId, existing().get('classId', ''))"));
  assert.ok(helper.includes("teacherAssignedTo(workspaceId, incoming().get('classId', ''))"));
  assert.ok(
    helper.includes("incoming().get('enrollmentStatus', 'active') == existing().get('enrollmentStatus', 'active')"),
    'teachers must not archive or change enrollmentStatus directly'
  );
  const students = block('match /students/{studentId}');
  assert.ok(students.includes('canUpdateStudent(workspaceId)'));
  assert.ok(/allow delete: if false;/.test(students));
  lacks('match /studentChangeRequests/{requestId}');
});

check('teachers edit/publish verified-class results; accountant excluded; delete admin-only', () => {
  const results = block('match /examResults/{resultId}');
  assert.ok(results.includes('isTeacher(workspaceId)'));
  assert.ok(results.includes('studentInClass(workspaceId, incoming().studentId, incoming().classId)'));
  assert.ok(/allow delete:[^;]*isAdmin\(workspaceId\)/.test(results));
  // Accountant has no result read or write path in Rules.
  assert.ok(!/allow (get|list|create|update|delete):[^;]*isStaff\(workspaceId\)/.test(results));
  assert.ok(!results.includes('isModerator'));
});

check('routine validator: staff email fields optional legacy-only', () => {
  const start = code.indexOf('function isValidRoutineEntry(data)');
  const validator = code.slice(start, code.indexOf('function isValidHolidayEntry', start));
  assert.ok(validator.includes("!('teacherEmail' in data)"));
  assert.ok(validator.includes("!('updatedBy' in data)"));
  const hasAll = validator.match(/hasAll\(\[([\s\S]*?)\]\)/);
  assert.ok(hasAll && !hasAll[1].includes('teacherEmail') && !hasAll[1].includes('updatedBy'));
});

check('exam subject pass marks cannot exceed full marks', () => {
  has('data.passMarks <= data.fullMarks');
});

check('bulk save optimization: studentInClass uses 1 lookup and same-class examResults update skips studentInClass', () => {
  const fnStart = code.indexOf('function studentInClass(');
  const fnBlock = code.slice(fnStart, code.indexOf('function getOrListLimitOk', fnStart));
  assert.ok(!fnBlock.includes('exists('), 'studentInClass must not double-read with exists()');
  assert.ok(fnBlock.includes('get(/databases/$(database)/documents/workspaces/$(workspaceId)/students/$(studentId))'));
  const results = block('match /examResults/{resultId}');
  assert.ok(results.includes("incoming().classId == existing().get('classId', '')"));
});

check('head_teacher full operational powers while preserving admin-only roots', () => {
  for (const header of [
    'match /classes/{classId}',
    'match /documentTypes/{docId}',
    'match /routines/{routineId}',
    'match /holidays/{holidayId}',
    'match /notices/{noticeId}',
    'match /feePayments/{paymentId}',
    'match /accountEntries/{entryId}',
    'match /guardianMessages/{messageId}',
    'match /guardianRequests/{requestId}',
  ]) {
    assert.ok(block(header).includes('isHeadTeacher(workspaceId)'), `${header} must support isHeadTeacher`);
  }
  assert.ok(block('match /students/{studentId}').includes('isAnyMember(workspaceId)'), 'students read must support all active members including head_teacher');
  assert.ok(block('match /students/{studentId}').includes('canUpdateStudent(workspaceId)'), 'students update must stay guarded by canUpdateStudent');
  const fees = block('match /feePayments/{paymentId}');
  assert.ok(/isAdmin\(workspaceId\)\s*&&\s*incoming\(\)\.entryType in \['void', 'refund', 'waiver', 'adjustment'\]/.test(fees));
  const members = block('match /members/{memberId}');
  assert.ok(!members.includes('isHeadTeacher'), 'members management stays admin-only');
});

check('teacherProfiles and meetingNotes enforce member-only reads and role-scoped writes', () => {
  const profiles = block('match /teacherProfiles/{profileId}');
  assert.ok(profiles.includes('isAnyMember(workspaceId)'));
  assert.ok(profiles.includes('isAdmin(workspaceId) || isHeadTeacher(workspaceId)'));
  assert.ok(profiles.includes('isValidTeacherProfile(incoming())'));

  const notes = block('match /meetingNotes/{noteId}');
  assert.ok(notes.includes('isAnyMember(workspaceId)'));
  assert.ok(notes.includes('isValidMeetingNote(incoming())'));
  assert.ok(notes.includes("incoming().authorUid == authUid()"));
  assert.ok(notes.includes("incoming().status == 'open'"));
  assert.ok(notes.includes("existing().get('authorUid', '') == authUid()"));
});

check('classChangeRequests enforces pending-only creation and class_teacher/head/admin approval', () => {
  const reqs = block('match /classChangeRequests/{requestId}');
  assert.ok(reqs.includes('isValidClassChangeRequest(incoming())'));
  assert.ok(reqs.includes("incoming().status == 'pending'"));
  assert.ok(reqs.includes("existing().status == 'pending'"));
  assert.ok(reqs.includes("incoming().status in ['approved', 'rejected']"));
  assert.ok(reqs.includes('teacherAssignedTo(workspaceId, existing().targetClassId)'));
  assert.ok(/allow delete: if false;/.test(reqs));
});

check('teacherComplaints strictly forbids identity fields and limits replies to admin/head', () => {
  const vStart = code.indexOf('function isValidTeacherComplaint(data)');
  const validator = code.slice(vStart, code.indexOf('function isValidGuardian(data)', vStart));
  for (const forbidden of [
    'authorUid',
    'authorName',
    'authorEmail',
    'createdBy',
    'updatedBy',
    'repliedByUid',
    'repliedByName',
  ]) {
    assert.ok(validator.includes(`!('${forbidden}' in data)`), `must forbid ${forbidden}`);
  }
  const cmp = block('match /teacherComplaints/{complaintId}');
  assert.ok(cmp.includes('isValidTeacherComplaint(incoming())'));
  assert.ok(/allow update:[\s\S]*isAdmin\(workspaceId\) \|\| isHeadTeacher\(workspaceId\)/.test(cmp));
  assert.ok(cmp.includes('incoming().subject == existing().subject'));
  assert.ok(cmp.includes('incoming().message == existing().message'));
  assert.ok(/allow delete: if false;/.test(cmp));
});

check('examResults published lock and feeDiscountRequests admin-only approval', () => {
  const results = block('match /examResults/{resultId}');
  assert.ok(
    results.includes("existing().get('published', false) != true"),
    'teachers must be blocked from updating already-published exam results'
  );
  const fdr = block('match /feeDiscountRequests/{requestId}');
  assert.ok(fdr.includes('isValidFeeDiscountRequest(incoming())'));
  assert.ok(fdr.includes("incoming().status == 'pending'"));
  assert.ok(fdr.includes("existing().status == 'pending'"));
  assert.ok(fdr.includes("incoming().status in ['approved', 'rejected']"));
  assert.ok(/allow update:[\s\S]*isAdmin\(workspaceId\)/.test(fdr));
  assert.ok(!/allow update:[\s\S]*(isHeadTeacher|isModerator|isTeacher)\(workspaceId\)/.test(fdr));
  assert.ok(/allow delete: if false;/.test(fdr));
});

console.log(`\n${passed} static rules checks passed.`);
