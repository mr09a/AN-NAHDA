// এই ফাইলটি অ্যাপের সকল সাব-হুক একত্রিত করে App.tsx ও ট্যাব কম্পোনেন্টগুলোতে একক কনটেক্সট (AppCtx) সরবরাহ করে।
import { useAppAuthHandlers } from './app/useAppAuthHandlers';
import { useAppAuthSession } from './app/useAppAuthSession';
import { useAppCoreSync } from './app/useAppCoreSync';
import { useAppNavigationAndBack } from './app/useAppNavigationAndBack';
import { useAppRolesAndAudits } from './app/useAppRolesAndAudits';
import { useAppScopedSync } from './app/useAppScopedSync';
import { useAppState } from './app/useAppState';
import { useAppStudentAndBackupHandlers } from './app/useAppStudentAndBackupHandlers';
import { useAppUpdatesAndNotify } from './app/useAppUpdatesAndNotify';

export function useAppController() {
  const state = useAppState();
  const { handleManualSync } = useAppCoreSync(state);
  useAppAuthSession(state);
  useAppScopedSync(state);

  const rolesAndAudits = useAppRolesAndAudits(state);
  const updatesAndNotify = useAppUpdatesAndNotify(state, {
    portalRole: rolesAndAudits.portalRole,
    canAdmin: rolesAndAudits.canAdmin,
    isOfficeManager: rolesAndAudits.isOfficeManager,
    canManageStudents: rolesAndAudits.canManageStudents,
    activeStudents: rolesAndAudits.activeStudents,
    missingDocsCount: rolesAndAudits.missingDocsCount,
    backupHealth: rolesAndAudits.backupHealth,
    incompleteStudentProfiles: rolesAndAudits.incompleteStudentProfiles,
    pendingSetupItems: rolesAndAudits.pendingSetupItems,
  });

  const navAndBack = useAppNavigationAndBack(state, {
    portalRole: rolesAndAudits.portalRole,
    displayRole: rolesAndAudits.displayRole,
    effectiveCanAdmin: rolesAndAudits.effectiveCanAdmin,
    unreadMessageCount: rolesAndAudits.unreadMessageCount,
    activeStudents: rolesAndAudits.activeStudents,
    missingDocsCount: rolesAndAudits.missingDocsCount,
  });

  const authHandlers = useAppAuthHandlers(state, {
    portalRole: rolesAndAudits.portalRole,
    activeMember: rolesAndAudits.activeMember,
    isEditorUnlocked: rolesAndAudits.isEditorUnlocked,
    canAdmin: rolesAndAudits.canAdmin,
    hijriOffsetDays: rolesAndAudits.hijriOffsetDays,
  });

  const studentAndBackupHandlers = useAppStudentAndBackupHandlers(state, {
    portalRole: rolesAndAudits.portalRole,
    editableClassIds: rolesAndAudits.editableClassIds,
    hijriOffsetDays: rolesAndAudits.hijriOffsetDays,
    verifiedEmail: updatesAndNotify.verifiedEmail,
    verifyUnlockOrPrompt: authHandlers.verifyUnlockOrPrompt,
    verifyAdminOrPrompt: authHandlers.verifyAdminOrPrompt,
    verifyAcademicLeaderOrPrompt: authHandlers.verifyAcademicLeaderOrPrompt,
  });

  if (state.fatalError) {
    throw state.fatalError;
  }

  if (!state.workspace) {
    return null;
  }

  const madrasaTitle =
    state.lang === 'bn' ? state.workspace.madrasaNameBn : state.workspace.madrasaNameEn;
  const canAdminOrMod = rolesAndAudits.canAdmin || rolesAndAudits.canManageSubjects;

  return {
    ...state,
    ...rolesAndAudits,
    ...updatesAndNotify,
    ...navAndBack,
    ...authHandlers,
    ...studentAndBackupHandlers,
    handleManualSync,
    madrasaTitle,
    canAdminOrMod,
    workspace: state.workspace,
  };
}

export type AppCtx = NonNullable<ReturnType<typeof useAppController>>;
