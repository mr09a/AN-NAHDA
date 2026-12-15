import { describe, expect, test } from 'bun:test';
import {
  guardianLinkId,
  resolveAccessFromRecords,
  sanitizeMemberRecord,
  stripCredentialFieldsDeep,
} from '../src/lib/authAccess';
import type {
  GuardianLink,
  GuardianProfile,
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

  test('teacher access keeps only assigned classes', () => {
    const access = resolveAccessFromRecords({
      uid: 'uid-1',
      member: member({}),
      guardian: null,
      guardianLinks: [],
    });
    expect(access.portalRole).toBe('class_teacher');
    expect(access.assignedClassIds).toEqual(['class-5']);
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
