import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('role permissions UI-vs-Firestore alignment', () => {
  test('real moderator keeps fee collection access via isOfficeManagerRaw', () => {
    const rolesSrc = read('src/hooks/app/useAppRolesAndAudits.ts');
    expect(rolesSrc).toContain(
      `const effectiveCanAdminOrMod =\n    (displayRole === 'admin' || displayRole === 'head_teacher' || displayRole === 'moderator') &&\n    isOfficeManagerRaw(portalRole);`
    );
  });

  test('moderator cannot see edit buttons on Routine, Holidays/Notices, or Exam Subjects', () => {
    const academicSrc = read('src/components/app/AppAcademicTabs.tsx');
    expect(academicSrc).not.toContain(
      `canEdit={effectiveCanAdmin || displayRole === 'head_teacher' || displayRole === 'moderator'}`
    );
    expect(academicSrc).toContain(
      `canEdit={!isPreviewingOtherRole && (effectiveCanAdmin || displayRole === 'head_teacher')}`
    );
    expect(academicSrc).toContain(
      `canDelete={!isPreviewingOtherRole && (effectiveCanAdmin || displayRole === 'head_teacher')}`
    );

    const settingsStateSrc = read('src/components/settings/useSettingsState.ts');
    expect(settingsStateSrc).not.toContain(
      `canAdmin || currentUserRole === 'head_teacher' || currentUserRole === 'moderator'`
    );
    expect(settingsStateSrc).toContain(`currentUserRole === 'moderator'`); // retained in canViewStaffActivity
  });

  test('finance tabs respect effectiveCanAdmin during admin role preview', () => {
    const financeSrc = read('src/components/app/AppFinanceAndResultsTabs.tsx');
    expect(financeSrc).toContain('isAdmin={effectiveCanAdmin}');
    expect(financeSrc).not.toContain('isAdmin={canAdmin}');
  });

  test('class teacher exam schedule edits are scoped to assigned classes', () => {
    const resultsTabSrc = read('src/components/app/AppResultsTab.tsx');
    expect(resultsTabSrc).toContain('scheduleManageableClassIds={');
    expect(resultsTabSrc).toContain("displayRole === 'class_teacher' && Array.isArray(editableClassIds)");

    const plannerSrc = read('src/components/v2/ExamPlannerPanel.tsx');
    expect(plannerSrc).toContain('const canManageClass = (clsId: string) =>');
    expect(plannerSrc).toContain('manageableClassIds.includes(clsId)');
    expect(plannerSrc).toContain('{canAddSelectedClass && (');
    expect(plannerSrc).toContain('{canManageClass(row.classId) && (');
  });

  test('teacher panel and round meeting board use bounded live onSnapshot listeners with cleanup', () => {
    const svcSrc = read('src/lib/workspace/teacherPanel.ts');
    expect(svcSrc).toContain('export function subscribeTeacherProfiles(');
    expect(svcSrc).toContain('export function subscribeMeetingNotes(');
    expect(svcSrc).toContain('limit(100)');
    expect(svcSrc).toContain('limit(50)');
    expect(svcSrc).toContain('onSnapshot(');

    const uiSrc = read('src/components/dashboards/TeacherPanelSection.tsx');
    expect(uiSrc).toContain('subscribeTeacherProfiles(');
    expect(uiSrc).toContain('subscribeMeetingNotes(');
    expect(uiSrc).toContain('unsubProfiles();');
    expect(uiSrc).toContain('unsubNotes();');
  });

  test('dashboard counts exclude archived students and English/label bugs stay fixed', () => {
    const dashDataSrc = read('src/components/dashboards/useRoleDashboardData.tsx');
    expect(dashDataSrc).toContain('isActiveStudent');
    expect(dashDataSrc).toContain('const activeStudents = useMemo(() => students.filter(isActiveStudent), [students]);');

    const viewerSrc = read('src/components/dashboards/ViewerDashboard.tsx');
    expect(viewerSrc).toContain('notice.titleEn || notice.titleBn');
    expect(viewerSrc).toContain('notice.bodyBn');

    const modSrc = read('src/components/dashboards/ModeratorDashboard.tsx');
    expect(modSrc).toContain('onClick={() => props.onOpenFeesTab()}');
    expect(modSrc).toContain("'Class Routine'");

    const overviewSrc = read('src/components/app/AppOverviewTab.tsx');
    expect(overviewSrc).toContain('Dashboard Preview (7 Styles)');
  });
});
