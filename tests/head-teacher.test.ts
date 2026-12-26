import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  canEnterStudentClass,
  canPublishResults,
  resolveAccessFromRecords,
  roleHasAssignedClasses,
  teacherCanReadAllAcademicData,
  validStoredRole,
} from '../src/lib/authAccess';
import { getPortalRoleMeta, ROLE_LABELS } from '../src/lib/i18n';
import { ACTIVITY_ROLE_LABELS } from '../src/lib/activityLog';
import { sanitizeBackupMember } from '../src/lib/security';
import type { WorkspaceMember } from '../src/types/madrasa';

const root = join(import.meta.dir, '..');

function makeHeadTeacherMember(overrides: Partial<WorkspaceMember> = {}): WorkspaceMember {
  return {
    id: 'uid-head-1',
    uid: 'uid-head-1',
    email: 'head@madrasa.example',
    displayName: 'মাওলানা প্রধান শিক্ষক',
    role: 'head_teacher',
    assignedClassIds: ['class-1'],
    status: 'active',
    createdAt: null,
    updatedAt: null,
    ...overrides,
  };
}

describe('head_teacher role & access resolution', () => {
  test('recognizes head_teacher as a valid stored role and supervises all classes', () => {
    expect(validStoredRole('head_teacher')).toBe('head_teacher');
    expect(validStoredRole('HEAD_TEACHER')).toBe('head_teacher');
    expect(roleHasAssignedClasses('head_teacher')).toBe(false);
    expect(canEnterStudentClass('head_teacher', [], 'dakhil-6')).toBe(true);
  });

  test('resolves active head_teacher with full academic access and zero admin privileges', () => {
    const access = resolveAccessFromRecords({
      uid: 'uid-head-1',
      email: 'head@madrasa.example',
      displayName: 'প্রধান শিক্ষক',
      member: makeHeadTeacherMember(),
      guardian: null,
      guardianLinks: [],
    });
    expect(access.kind).toBe('head_teacher');
    expect(access.portalRole).toBe('head_teacher');
    expect(access.status).toBe('active');
    expect(access.isAdmin).toBe(false);
    expect(access.isStaff).toBe(true);
    expect(access.assignedClassIds).toEqual([]);
    expect(teacherCanReadAllAcademicData(access)).toBe(true);
    expect(canPublishResults(access)).toBe(true);
  });

  test('blocks suspended head_teacher member', () => {
    const access = resolveAccessFromRecords({
      uid: 'uid-head-1',
      email: 'head@madrasa.example',
      displayName: 'প্রধান শিক্ষক',
      member: makeHeadTeacherMember({ status: 'suspended' }),
      guardian: null,
      guardianLinks: [],
    });
    expect(access.kind).toBe('none');
    expect(access.status).toBe('suspended');
    expect(canPublishResults(access)).toBe(false);
  });

  test('preserves head_teacher in backup member sanitizer without class restrictions', () => {
    const clean = sanitizeBackupMember({
      uid: 'uid-head-1',
      email: 'HEAD@MADRASA.EXAMPLE',
      displayName: 'Head',
      role: 'head_teacher',
      assignedClassIds: ['class-1'],
      status: 'active',
    });
    expect(clean.role).toBe('head_teacher');
    expect(clean.assignedClassIds).toEqual([]);
  });

  test('provides distinct Bengali & English labels for head_teacher vs subject_teacher', () => {
    expect(ROLE_LABELS.head_teacher.bn).toBe('প্রধান শিক্ষক');
    expect(ACTIVITY_ROLE_LABELS.head_teacher.bn).toBe('প্রধান শিক্ষক');
    expect(getPortalRoleMeta('head_teacher', 'bn').shortLabel).toBe('প্রধান শিক্ষক');
    expect(getPortalRoleMeta('subject_teacher', 'bn').shortLabel).toBe('বিষয় শিক্ষক');
  });
});

describe('head_teacher rules, dashboard & live sync wiring', () => {
  test('firestore.rules grants isHeadTeacher full operational & academic authority while keeping admin-only controls restricted', () => {
    const rules = readFileSync(join(root, 'firestore.rules'), 'utf8');
    expect(rules).toContain('function isHeadTeacher(workspaceId)');
    expect(rules).toContain("['head_teacher', 'teacher', 'class_teacher']");
    expect(rules).toContain("incoming().actorRole == 'head_teacher' && isHeadTeacher(workspaceId)");
    expect(rules).toContain("isHeadTeacher(workspaceId) && incoming().senderRole == 'head_teacher'");
    expect(rules).not.toContain("isHeadTeacher(workspaceId) && incoming().senderRole == 'head_teacher' && incoming().type != 'dues'");
    expect(rules).toContain("['admin', 'moderator', 'head_teacher']");
    expect(rules).not.toMatch(/function isAdmin\([^)]*\)\s*\{[^}]*head_teacher/);
    expect(rules).not.toMatch(/function isStaff\([^)]*\)\s*\{[^}]*head_teacher/);
  });

  test('App.tsx wires head_teacher into role switcher, full operational tabs, office scope, and live exam sync', () => {
    const navConfig = readFileSync(join(root, 'src/hooks/app/navMenuConfig.ts'), 'utf8');
    const scopedSync = readFileSync(join(root, 'src/hooks/app/useAppScopedSync.ts'), 'utf8');
    const deltaSync = readFileSync(join(root, 'src/hooks/app/useExamResultsLiveDelta.ts'), 'utf8');
    const dashData = readFileSync(join(root, 'src/components/dashboards/useRoleDashboardData.tsx'), 'utf8');
    const combinedHeadDash = `${readFileSync(join(root, 'src/components/dashboards/HeadTeacherDashboard.tsx'), 'utf8')}\n${readFileSync(join(root, 'src/components/dashboards/SubjectTeacherDashboard.tsx'), 'utf8')}`;
    expect(dashData).toContain("r: 'head_teacher'");
    expect(navConfig).toContain("case 'head_teacher':");
    expect(scopedSync).toContain("const isOffice = kind === 'admin' || kind === 'head_teacher' || kind === 'moderator';");
    expect(scopedSync).toContain("if (kind === 'admin' || kind === 'head_teacher')");
    expect(deltaSync).toContain("kind !== 'admin' && kind !== 'head_teacher' && kind !== 'teacher' && kind !== 'class_teacher'");
    expect(combinedHeadDash).not.toContain('প্রধান ও বিষয় শিক্ষক ড্যাশবোর্ড');
  });

  test('SettingsView, GuardianMessagesView, and RoleDashboards grant head_teacher full supervision without admin role edits', () => {
    const dashRouter = readFileSync(join(root, 'src/components/RoleDashboards.tsx'), 'utf8');
    const headDash = readFileSync(join(root, 'src/components/dashboards/HeadTeacherDashboard.tsx'), 'utf8');
    const headBoard = readFileSync(join(root, 'src/components/dashboards/HeadTeacherExamBoard.tsx'), 'utf8');
    const adminDash = readFileSync(join(root, 'src/components/dashboards/AdminDashboard.tsx'), 'utf8');
    const settingsState = readFileSync(join(root, 'src/components/settings/useSettingsState.ts'), 'utf8');
    const messages = readFileSync(join(root, 'src/components/GuardianMessagesView.tsx'), 'utf8');
    expect(dashRouter).toContain("if (props.portalRole === 'head_teacher')");
    expect(headDash).toContain("renderDecemberResultCommandCard('head_teacher')");
    expect(headBoard).toContain('শ্রেণিভিত্তিক ফলাফল তদারকি বোর্ড');
    expect(adminDash).toContain('বিষয় শিক্ষক বিভাগ');
    expect(headDash).toContain("id: 'fees'");
    expect(headDash).toContain("id: 'accounts'");
    expect(settingsState).toContain("const canManageAcademicSettings = canAdmin || currentUserRole === 'head_teacher'");
    expect(messages).toContain("senderRole === 'head_teacher'");
  });
});
