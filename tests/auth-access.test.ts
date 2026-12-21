import { describe, expect, test } from 'bun:test';
import {
  buildStudentDirectoryEntry,
  canEnterStudentClass,
  canManageMemberRecord,
  canPublishResults,
  guardianLinkId,
  ownMemberRepairPlan,
  selectEmailClaimSource,
  resolveAccessFromRecords,
  sanitizeMemberRecord,
  sanitizeStudentDirectoryRecord,
  stripCredentialFieldsDeep,
  studentDirectoryToAdmission,
  teacherCanEditClass,
  teacherCanReadAllAcademicData,
} from '../src/lib/authAccess';
import type {
  GuardianLink,
  GuardianProfile,
  StudentAdmission,
  WorkspaceMember,
} from '../src/types/madrasa';

const member = (overrides: Partial<WorkspaceMember>): WorkspaceMember => ({
  id: 'uid-1',
  uid: 'uid-1',
  email: 'staff@example.com',
  displayName: 'Staff',
  role: 'teacher',
  assignedClassIds: ['class-5'],
  status: 'active',
  createdAt: null,
  updatedAt: null,
  ...overrides,
});

const guardian: GuardianProfile = {
  id: 'guardian-1',
  uid: 'guardian-1',
  email: 'guardian@example.com',
  displayName: 'Guardian',
  phone: '01000000000',
  status: 'active',
  createdAt: null,
  updatedAt: null,
};

const link = (status: GuardianLink['status']): GuardianLink => ({
  id: guardianLinkId('guardian-1', 'student-1'),
  guardianUid: 'guardian-1',
  studentId: 'student-1',
  relation: 'পিতা',
  status,
  approvedBy: status === 'approved' ? 'admin-1' : null,
  approvedAt: null,
  createdAt: null,
  updatedAt: null,
});

describe('student entry permission', () => {
  test('admin/accountant/all teachers can enter students in any class', () => {
    for (const role of ['admin', 'moderator', 'teacher', 'class_teacher']) {
      expect(canEnterStudentClass(role, [], 'class-9')).toBe(true);
    }
    expect(canEnterStudentClass('guardian', ['class-5'], 'class-5')).toBe(false);
    expect(canEnterStudentClass(null, null, 'class-5')).toBe(false);
  });
});

describe('UID access resolution', () => {
  test('admin and moderator roles come from member records', () => {
    expect(
      resolveAccessFromRecords({
        uid: 'uid-1',
        member: member({ role: 'admin', assignedClassIds: [] }),
        guardian: null,
        guardianLinks: [],
      }).kind
    ).toBe('admin');
    expect(
      resolveAccessFromRecords({
        uid: 'uid-1',
        member: member({ role: 'moderator', assignedClassIds: [] }),
        guardian: null,
        guardianLinks: [],
      }).isAdmin
    ).toBe(false);
  });

  test('teacher reads all academic data but edits only assigned classes', () => {
    const access = resolveAccessFromRecords({
      uid: 'uid-1',
      member: member({}),
      guardian: null,
      guardianLinks: [],
    });
    expect(access.portalRole).toBe('subject_teacher');
    expect(canPublishResults(access)).toBe(true);
    expect(access.assignedClassIds).toEqual(['class-5']);
    expect(teacherCanReadAllAcademicData(access)).toBe(true);
    expect(teacherCanEditClass(access, 'class-5')).toBe(true);
    expect(teacherCanEditClass(access, 'class-6')).toBe(false);
  });

  test('class teacher publishes results; accountant cannot', () => {
    const classTeacher = resolveAccessFromRecords({
      uid: 'uid-1',
      member: member({ role: 'class_teacher' }),
      guardian: null,
      guardianLinks: [],
    });
    expect(classTeacher.portalRole).toBe('class_teacher');
    expect(classTeacher.assignedClassIds).toEqual(['class-5']);
    expect(teacherCanReadAllAcademicData(classTeacher)).toBe(true);
    expect(canPublishResults(classTeacher)).toBe(true);
    const accountant = resolveAccessFromRecords({
      uid: 'uid-1',
      member: member({ role: 'moderator', assignedClassIds: [] }),
      guardian: null,
      guardianLinks: [],
    });
    expect(accountant.portalRole).toBe('moderator');
    expect(canPublishResults(accountant)).toBe(false);
    expect(teacherCanReadAllAcademicData(accountant)).toBe(false);
  });

  test('suspended teacher cannot read or edit academic data', () => {
    const access = resolveAccessFromRecords({
      uid: 'uid-1',
      member: member({ status: 'suspended' }),
      guardian: null,
      guardianLinks: [],
    });
    expect(teacherCanReadAllAcademicData(access)).toBe(false);
    expect(teacherCanEditClass(access, 'class-5')).toBe(false);
  });

  test('suspended staff gets no private access', () => {
    const access = resolveAccessFromRecords({
      uid: 'uid-1',
      member: member({ status: 'suspended' }),
      guardian,
      guardianLinks: [link('approved')],
    });
    expect(access.kind).toBe('none');
    expect(access.studentIds).toEqual([]);
  });

  test('guardian needs an approved link for a specific student', () => {
    expect(
      resolveAccessFromRecords({
        uid: 'guardian-1',
        member: null,
        guardian,
        guardianLinks: [link('pending')],
      }).kind
    ).toBe('none');
    const approved = resolveAccessFromRecords({
      uid: 'guardian-1',
      member: null,
      guardian,
      guardianLinks: [link('approved')],
    });
    expect(approved.kind).toBe('guardian');
    expect(approved.studentIds).toEqual(['student-1']);
  });
});

describe('teacher-safe student directory', () => {
  const student: StudentAdmission = {
    id: 'student-1',
    admissionNo: 'A-1',
    classRoll: 7,
    studentType: 'new',
    nameBn: 'শিক্ষার্থী',
    nameEn: 'Student',
    classId: 'class-5',
    section: 'A',
    admissionDate: '2026-01-01',
    guardianName: 'Guardian',
    guardianPhone: '01000000000',
    address: 'Private address',
    birthRegNo: '1234567890',
    submittedDocIds: ['photo'],
    docStatus: 'partial',
    createdAt: null,
    updatedAt: null,
  };

  test('directory builder excludes sensitive fields', () => {
    const entry = buildStudentDirectoryEntry(student);
    expect(entry.studentId).toBe('student-1');
    expect(entry.classId).toBe('class-5');
    const json = JSON.stringify(entry);
    expect(json).not.toContain('01000000000');
    expect(json).not.toContain('Private address');
    expect(json).not.toContain('1234567890');
    expect(json).not.toContain('Guardian');
  });

  test('directory sanitizer drops sensitive fields and adapter blanks them', () => {
    const entry = sanitizeStudentDirectoryRecord('student-1', {
      ...buildStudentDirectoryEntry(student),
      guardianPhone: '01000000000',
      address: 'Private address',
      birthRegNo: '1234567890',
    });
    const roster = studentDirectoryToAdmission(entry);
    expect(roster.guardianPhone).toBe('');
    expect(roster.address).toBe('');
    expect(roster.birthRegNo || '').toBe('');
    expect(roster.nameBn).toBe('শিক্ষার্থী');
  });
});

describe('credential stripping', () => {
  test('member sanitizer drops legacy credential fields', () => {
    const sanitized = sanitizeMemberRecord('uid-1', {
      uid: 'uid-1',
      email: 'STAFF@example.com',
      displayName: 'Staff',
      role: 'admin',
      assignedClassIds: [],
      status: 'active',
      accessPin: 'secret',
      accessPinHash: 'sha256:secret',
    });
    expect(JSON.stringify(sanitized)).not.toContain('secret');
    expect(sanitized.email).toBe('staff@example.com');
  });

  test('deep backup stripping removes nested credential fields', () => {
    const cleaned = stripCredentialFieldsDeep({
      workspace: { staffPinHash: 'x', madrasaNameBn: 'আন-নাহদা' },
      members: [{ accessPin: 'y', email: 'a@example.com' }],
    }) as { workspace: Record<string, unknown>; members: Record<string, unknown>[] };
    expect(cleaned.workspace.staffPinHash).toBeUndefined();
    expect(cleaned.members[0].accessPin).toBeUndefined();
  });
});


describe('own member self-repair plan', () => {
  const input = { uid: 'uid-9', email: 'admin@example.com', displayName: 'Admin' };
  test('malformed admin record needs write and keeps admin role', () => {
    const plan = ownMemberRepairPlan(
      { email: 'Admin@Example.com', displayName: 'Admin', role: 'admin', assignedClassIds: [], phone: '01' },
      input,
    );
    expect(plan?.role).toBe('admin');
    expect(plan?.status).toBe('active');
    expect(plan?.needsWrite).toBe(true);
  });
  test('valid record needs no write', () => {
    const ts = { toDate: () => new Date() };
    const plan = ownMemberRepairPlan(
      { uid: 'uid-9', email: 'admin@example.com', displayName: 'Admin', role: 'admin', assignedClassIds: [], status: 'active', createdAt: ts, updatedAt: ts },
      input,
    );
    expect(plan?.needsWrite).toBe(false);
  });
  test('suspended member is never reactivated', () => {
    const plan = ownMemberRepairPlan(
      { email: 'admin@example.com', role: 'teacher', assignedClassIds: ['class-5'], status: 'suspended' },
      input,
    );
    expect(plan?.status).toBe('suspended');
    expect(plan?.needsWrite).toBe(false);
  });
  test('email mismatch returns null', () => {
    expect(ownMemberRepairPlan({ email: 'other@example.com', role: 'admin' }, input)).toBeNull();
  });
});

describe('verified-email identity claim (Google UID != record UID)', () => {
  const google = { uid: 'google-uid-804', email: 'aaalamin804@example.com', displayName: 'Admin' };
  const adminRecord = {
    workspaceId: 'madrasa-annahda-global', id: 'password-uid-804',
    raw: { uid: 'password-uid-804', email: 'aaalamin804@example.com', displayName: 'Admin', role: 'admin', assignedClassIds: [], status: 'active' },
  };
  test('verified Google email matching existing Admin record claims admin', () => {
    const src = selectEmailClaimSource([adminRecord], google);
    expect(src?.role).toBe('admin');
    expect(src?.sourceUid).toBe('password-uid-804');
    expect(src?.workspaceId).toBe('madrasa-annahda-global');
  });
  test('legacy-workspace Admin record is claimable for the second admin', () => {
    const src = selectEmailClaimSource([{
      workspaceId: 'madrasa-Nw3LEqQaNWc0cX8V', id: 'password-uid-806',
      raw: { uid: 'password-uid-806', email: 'aaalamin806@example.com', displayName: 'Admin', role: 'admin', assignedClassIds: [], status: 'active' },
    }], { uid: 'google-uid-806', email: 'aaalamin806@example.com' });
    expect(src?.role).toBe('admin');
  });
  test('unknown email claims nothing', () => {
    expect(selectEmailClaimSource([adminRecord], { uid: 'x', email: 'nobody@example.com' })).toBeNull();
    expect(selectEmailClaimSource([], google)).toBeNull();
  });
  test('suspended same-email record blocks the claim', () => {
    const suspended = { ...adminRecord, raw: { ...adminRecord.raw, status: 'suspended' } };
    expect(selectEmailClaimSource([suspended], google)).toBeNull();
    expect(selectEmailClaimSource([adminRecord, suspended], google)).toBeNull();
  });
  test('role is copied exactly, never upgraded', () => {
    const teacher = { ...adminRecord, raw: { ...adminRecord.raw, role: 'teacher', assignedClassIds: ['class-6'] } };
    const src = selectEmailClaimSource([teacher], google);
    expect(src?.role).toBe('teacher');
    expect(src?.assignedClassIds).toEqual(['class-6']);
  });
  // Production record shapes (2026-12-19 live failure): hand-created and
  // pre-Phase-1 records do not look like the clean seed above.
  test('UID-keyed source is preferred over a raw email-keyed duplicate', () => {
    const emailKeyed = {
      workspaceId: 'madrasa-annahda-global', id: 'aaalamin804@example.com',
      raw: { email: 'aaalamin804@example.com', role: 'admin', status: 'active' },
    };
    const src = selectEmailClaimSource([emailKeyed, adminRecord], google);
    expect(src?.sourceUid).toBe('password-uid-804');
    expect(src?.role).toBe('admin');
  });
  test('raw email-keyed source alone is still claimable', () => {
    const src = selectEmailClaimSource([{
      workspaceId: 'madrasa-Nw3LEqQaNWc0cX8V', id: 'aaalamin804@example.com',
      raw: { email: 'aaalamin804@example.com', role: 'admin', status: 'active' },
    }], google);
    expect(src?.role).toBe('admin');
    expect(src?.sourceUid).toBe('aaalamin804@example.com');
  });
  test('malformed source: missing assignedClassIds/status/displayName', () => {
    const src = selectEmailClaimSource([{
      workspaceId: 'madrasa-annahda-global', id: 'password-uid-804',
      raw: { email: 'aaalamin804@example.com', role: 'admin' },
    }], google);
    expect(src?.role).toBe('admin');
    expect(src?.assignedClassIds).toEqual([]);
  });
  test('malformed source: capital role, pending status, uppercase email', () => {
    const src = selectEmailClaimSource([{
      workspaceId: 'madrasa-annahda-global', id: 'password-uid-804',
      raw: { email: 'Aaalamin804@Example.com', role: 'Admin', status: 'pending', assignedClassIds: 'class-6' },
    }], google);
    expect(src?.role).toBe('admin');
    expect(src?.assignedClassIds).toEqual([]);
  });
  test('email-keyed source without an email field matches by document id', () => {
    const src = selectEmailClaimSource([{
      workspaceId: 'madrasa-Nw3LEqQaNWc0cX8V', id: 'aaalamin804_example_com',
      raw: { role: 'admin', status: 'active', assignedClassIds: [] },
    }], google);
    expect(src?.role).toBe('admin');
  });
  test('stale suspended own-UID record does not block claiming the active source', () => {
    const ownStale = {
      workspaceId: 'madrasa-annahda-global', id: 'google-uid-804',
      raw: { uid: 'google-uid-804', email: 'aaalamin804@example.com', role: 'teacher', status: 'suspended', assignedClassIds: [] },
    };
    const src = selectEmailClaimSource([ownStale, adminRecord], google);
    expect(src?.role).toBe('admin');
    expect(src?.sourceUid).toBe('password-uid-804');
  });
});

describe('Google claim trigger (2026-12-20 live failure)', () => {
  test('email falls back to Google providerData when user.email is empty', async () => {
    const { effectiveAuthEmail } = await import('../src/lib/authAccess');
    expect(effectiveAuthEmail({
      email: null,
      providerData: [{ providerId: 'google.com', email: 'Aaalamin804@Gmail.com' }],
    })).toBe('aaalamin804@gmail.com');
    expect(effectiveAuthEmail({ email: 'a@b.com', providerData: [] })).toBe('a@b.com');
    expect(effectiveAuthEmail({ email: null, providerData: [] })).toBe('');
  });
  test('permission screen always gets a diagnostic when access is none', async () => {
    const { claimFailureDiagnostic } = await import('../src/lib/authAccess');
    // Claim never ran / returned silently: still a visible reason.
    expect(claimFailureDiagnostic({ repairAttempted: false })).toContain('claim-not-run');
    expect(claimFailureDiagnostic({ repairAttempted: true })).toContain('claim-no-result');
    expect(claimFailureDiagnostic({
      repairAttempted: true, repairDiagnostic: 'source-select (unknown)',
    })).toContain('source-select');
    expect(claimFailureDiagnostic({
      repairAttempted: true, claimError: 'invite error',
    })).toBe('invite error');
  });
});

describe('Google no-email account (2026-12-20 v1.0.76 live: no-email)', () => {
  test('email resolves from ID token claims when user and providerData have none', async () => {
    const { resolveAuthEmail } = await import('../src/lib/authAccess');
    const user = {
      email: null,
      providerData: [{ providerId: 'google.com', email: null }],
      reload: async () => undefined,
      getIdTokenResult: async () => ({
        claims: { email: 'Aaalamin804@Gmail.com', email_verified: true },
      }),
    };
    expect(await resolveAuthEmail(user)).toBe('aaalamin804@gmail.com');
  });
  test('unverified token claim email is not trusted for claim matching', async () => {
    const { resolveAuthEmail } = await import('../src/lib/authAccess');
    const user = {
      email: null,
      providerData: [],
      reload: async () => undefined,
      getIdTokenResult: async () => ({
        claims: { email: 'someone@example.com', email_verified: false },
      }),
    };
    expect(await resolveAuthEmail(user)).toBe('');
  });
  test('userinfo email only accepted when Google says verified', async () => {
    const { userinfoVerifiedEmail } = await import('../src/lib/authAccess');
    expect(userinfoVerifiedEmail({ email: 'A@B.com', email_verified: true })).toBe('a@b.com');
    expect(userinfoVerifiedEmail({ email: 'a@b.com', email_verified: false })).toBe('');
    expect(userinfoVerifiedEmail({})).toBe('');
    expect(userinfoVerifiedEmail(null)).toBe('');
  });
});

describe('Google source-select (2026-12-20 live: email shown, source-select)', () => {
  test('email present but unverified still needs Google email repair', async () => {
    const { googleEmailRepairNeeded } = await import('../src/lib/authAccess');
    // Live shape: screen showed the email, yet Rules denied every
    // source read because the token email_verified flag was false.
    expect(googleEmailRepairNeeded({
      email: 'aaalamin804@gmail.com', emailVerified: false,
      providerData: [{ providerId: 'google.com', email: 'aaalamin804@gmail.com' }],
    })).toBe(true);
    expect(googleEmailRepairNeeded({
      email: 'aaalamin804@gmail.com', emailVerified: true, providerData: [],
    })).toBe(false);
    expect(googleEmailRepairNeeded({
      email: null, emailVerified: false, providerData: [],
    })).toBe(true);
  });
  test('token claims decide verified state when client flag is stale', async () => {
    const { authEmailVerified } = await import('../src/lib/authAccess');
    expect(await authEmailVerified({
      emailVerified: false,
      getIdTokenResult: async () => ({ claims: { email_verified: true } }),
    })).toBe(true);
    expect(await authEmailVerified({
      emailVerified: false,
      getIdTokenResult: async () => ({ claims: { email_verified: false } }),
    })).toBe(false);
    expect(await authEmailVerified({ emailVerified: true })).toBe(true);
  });
  test('production-shape source records still select (email+uid keyed Admin)', () => {
    const google = { uid: 'Ar6QjcAQSzMqYUJBpjcDn2FhenA2', email: 'aaalamin804@gmail.com' };
    const src = selectEmailClaimSource([
      { workspaceId: 'madrasa-annahda-global', id: 'aaalamin804_gmail_com',
        raw: { uid: 'cJWOp3w4TMUhG06uwkvi8KOPvCg2', email: 'aaalamin804@gmail.com', role: 'admin', status: 'active', assignedClassIds: [] } },
      { workspaceId: 'madrasa-annahda-global', id: 'cJWOp3w4TMUhG06uwkvi8KOPvCg2',
        raw: { uid: 'cJWOp3w4TMUhG06uwkvi8KOPvCg2', email: 'aaalamin804@gmail.com', role: 'admin', status: 'active', assignedClassIds: [] } },
    ], google);
    expect(src?.role).toBe('admin');
    expect(src?.sourceUid).toBe('cJWOp3w4TMUhG06uwkvi8KOPvCg2');
  });
});

describe('admin hierarchy protection (canManageMemberRecord)', () => {
  const ownerId = 'owner-uid';
  const ownerEmail = 'owner@gmail.com';
  const ownerTarget = { id: ownerId, uid: ownerId, email: ownerEmail, role: 'admin' as const, createdAt: { seconds: 100, nanoseconds: 0 } };
  const seniorAdmin = { id: 'admin-senior', uid: 'admin-senior', email: 'senior@gmail.com', role: 'admin' as const, createdAt: { seconds: 200, nanoseconds: 0 } };
  const newerAdmin = { id: 'admin-newer', uid: 'admin-newer', email: 'newer@gmail.com', role: 'admin' as const, createdAt: { seconds: 300, nanoseconds: 0 } };
  const legacyNoTsAdmin = { id: 'admin-legacy', uid: 'admin-legacy', email: 'legacy@gmail.com', role: 'admin' as const, createdAt: null };
  const teacherTarget = { id: 'teacher-1', uid: 'teacher-1', email: 'teacher@gmail.com', role: 'teacher' as const, createdAt: { seconds: 150, nanoseconds: 0 } };

  test('owner can manage all non-self admins and staff, but not suspend/remove self', () => {
    expect(canManageMemberRecord({ actorUid: ownerId, actorRole: 'admin', isOwner: true, ownerId, ownerEmail, target: seniorAdmin, action: 'remove' }).allowed).toBe(true);
    expect(canManageMemberRecord({ actorUid: ownerId, actorRole: 'admin', isOwner: true, ownerId, ownerEmail, target: newerAdmin, action: 'suspend' }).allowed).toBe(true);
    expect(canManageMemberRecord({ actorUid: ownerId, actorRole: 'admin', isOwner: true, ownerId, ownerEmail, target: legacyNoTsAdmin, action: 'remove' }).allowed).toBe(true);
    expect(canManageMemberRecord({ actorUid: ownerId, actorRole: 'admin', isOwner: true, ownerId, ownerEmail, target: ownerTarget, action: 'edit' }).allowed).toBe(true);
    expect(canManageMemberRecord({ actorUid: ownerId, actorRole: 'admin', isOwner: true, ownerId, ownerEmail, target: ownerTarget, action: 'remove' })).toEqual({ allowed: false, reason: 'self' });
    expect(canManageMemberRecord({ actorUid: ownerId, actorRole: 'admin', isOwner: true, ownerId, ownerEmail, target: ownerTarget, action: 'suspend' })).toEqual({ allowed: false, reason: 'self' });
  });

  test('new admin has full control over staff and newer admins, but cannot touch owner or earlier admins', () => {
    // Newer admin vs owner
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: ownerTarget, action: 'edit' })).toEqual({ allowed: false, reason: 'owner' });
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: ownerTarget, action: 'remove' })).toEqual({ allowed: false, reason: 'owner' });
    // Newer admin vs earlier non-owner admin
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: seniorAdmin, action: 'edit' })).toEqual({ allowed: false, reason: 'senior_admin' });
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: seniorAdmin, action: 'suspend' })).toEqual({ allowed: false, reason: 'senior_admin' });
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: seniorAdmin, action: 'remove' })).toEqual({ allowed: false, reason: 'senior_admin' });
    // Fail-closed when target admin has missing createdAt
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: legacyNoTsAdmin, action: 'remove' })).toEqual({ allowed: false, reason: 'senior_admin' });
    // Earlier non-owner admin CAN manage newer admin
    expect(canManageMemberRecord({ actorUid: seniorAdmin.uid, actorRole: 'admin', actorCreatedAt: seniorAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: newerAdmin, action: 'edit' }).allowed).toBe(true);
    expect(canManageMemberRecord({ actorUid: seniorAdmin.uid, actorRole: 'admin', actorCreatedAt: seniorAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: newerAdmin, action: 'suspend' }).allowed).toBe(true);
    expect(canManageMemberRecord({ actorUid: seniorAdmin.uid, actorRole: 'admin', actorCreatedAt: seniorAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: newerAdmin, action: 'remove' }).allowed).toBe(true);
    // Newer admin HAS full control over non-admin staff (even older teachers)
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: teacherTarget, action: 'edit' }).allowed).toBe(true);
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: newerAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: teacherTarget, action: 'remove' }).allowed).toBe(true);
    // Equal timestamp fails closed
    expect(canManageMemberRecord({ actorUid: newerAdmin.uid, actorRole: 'admin', actorCreatedAt: seniorAdmin.createdAt, isOwner: false, ownerId, ownerEmail, target: seniorAdmin, action: 'remove' })).toEqual({ allowed: false, reason: 'senior_admin' });
  });

  test('non-admin cannot manage any member', () => {
    expect(canManageMemberRecord({ actorUid: 'teacher-1', actorRole: 'teacher', isOwner: false, ownerId, ownerEmail, target: newerAdmin, action: 'edit' })).toEqual({ allowed: false, reason: 'not_admin' });
  });
});

