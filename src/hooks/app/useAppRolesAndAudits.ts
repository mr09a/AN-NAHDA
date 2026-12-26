// এই ফাইলটি ইউজারের রোল, অনুমতি, অডিট, লগইন সেশন লগ এবং ব্যাকআপ স্বাস্থ্য গণনা করে।
import { useEffect, useMemo } from 'react';
import type { SettingsSection } from '../../components/SettingsView';
import { unreadGuardianMessageCount } from '../../lib/guardianMessages';
import { formatNumber, getMissingDocs, getPortalRoleMeta, isActiveStudent, toLatinDigits } from '../../lib/i18n';
import { getSolarAmbience } from '../../lib/solarTheme';
import { setUsageIdentity } from '../../lib/usageLog';
import {
  getRequiredScopesForTab,
  markPortalLoginLogged,
  mergeActivatedScopes,
  shouldLogPortalLogin,
  writeCachedDashboardSummary,
} from '../../lib/v2/cachePolicy';
import { getBackupHealthStatus, logWorkspaceActivity, setActivityActorContext } from '../../lib/workspaceService';
import type {
  ActivePortalRole,
  ActiveTab,
  ActivityActorRole,
  StaffRole,
} from '../../types/madrasa';
import type { AppStateBag } from './useAppState';

function isOfficeManagerRaw(role: ActivePortalRole): boolean {
  return role === 'admin' || role === 'head_teacher' || role === 'moderator';
}

function canManageStudentsRaw(role: ActivePortalRole): boolean {
  return (
    role === 'admin' ||
    role === 'head_teacher' ||
    role === 'moderator' ||
    role === 'subject_teacher' ||
    role === 'class_teacher'
  );
}

export function useAppRolesAndAudits(state: AppStateBag) {
  const {
    lang,
    now,
    workspace,
    authUser,
    access,
    classes,
    docTypes,
    students,
    examSubjects,
    routines,
    guardianMessages,
    guardianMessageReads,
    activityLogs,
    activeTab,
    setActivatedScopes,
    previewRole,
    backupHealthTick,
    loggedSessionKeyRef,
  } = state;

  const {
    portalRole,
    activeMember,
    guardianStudents,
    isEditorUnlocked,
    currentUserRole,
    editableClassIds,
    canAdmin,
    canManageSubjects,
  } = useMemo(() => {
    const kind = access?.kind || 'none';
    const member = access?.member || null;
    const approvedIds = new Set(access?.studentIds || []);
    const base = {
      activeMember: member,
      guardianStudents:
        kind === 'guardian' ? students.filter((s) => approvedIds.has(s.id)) : [],
      editableClassIds: null as string[] | null,
    };
    if (kind === 'admin') {
      return { ...base, portalRole: 'admin' as ActivePortalRole, isEditorUnlocked: true, currentUserRole: 'admin' as StaffRole, canAdmin: true, canManageSubjects: true };
    }
    if (kind === 'head_teacher') {
      return { ...base, portalRole: 'head_teacher' as ActivePortalRole, isEditorUnlocked: true, currentUserRole: 'head_teacher' as StaffRole, editableClassIds: null, canAdmin: false, canManageSubjects: true };
    }
    if (kind === 'moderator') {
      return { ...base, portalRole: 'moderator' as ActivePortalRole, isEditorUnlocked: true, currentUserRole: 'moderator' as StaffRole, canAdmin: false, canManageSubjects: false };
    }
    if (kind === 'teacher' || kind === 'class_teacher') {
      const assigned = access?.assignedClassIds || [];
      return {
        ...base,
        portalRole: (kind === 'class_teacher' ? 'class_teacher' : 'subject_teacher') as ActivePortalRole,
        isEditorUnlocked: true,
        currentUserRole: kind as StaffRole,
        editableClassIds: assigned,
        canAdmin: false,
        canManageSubjects: false,
      };
    }
    if (kind === 'guardian') {
      return { ...base, portalRole: 'guardian' as ActivePortalRole, isEditorUnlocked: false, currentUserRole: 'teacher' as StaffRole, editableClassIds: [], canAdmin: false, canManageSubjects: false };
    }
    return { ...base, portalRole: 'viewer' as ActivePortalRole, isEditorUnlocked: false, currentUserRole: 'teacher' as StaffRole, editableClassIds: [], canAdmin: false, canManageSubjects: false };
  }, [access, students]);

  const guardianStudentIdSet = useMemo(
    () => new Set(guardianStudents.map((s) => s.id)),
    [guardianStudents]
  );

  const unreadMessageCount =
    portalRole === 'guardian' && authUser
      ? unreadGuardianMessageCount(guardianMessages, guardianMessageReads, authUser.uid)
      : 0;

  const activeStudents = useMemo(
    () => students.filter(isActiveStudent),
    [students]
  );

  const displayRole: ActivePortalRole = canAdmin && previewRole ? previewRole : portalRole;
  const isPreviewingOtherRole = canAdmin && previewRole !== null && previewRole !== portalRole;
  const effectiveCanAdmin = displayRole === 'admin' && canAdmin;
  const effectiveIsOfficeManager =
    (displayRole === 'admin' || displayRole === 'head_teacher' || displayRole === 'moderator') &&
    isOfficeManagerRaw(portalRole);
  const effectiveCanManageStudents =
    (displayRole === 'admin' ||
      displayRole === 'head_teacher' ||
      displayRole === 'moderator' ||
      displayRole === 'subject_teacher' ||
      displayRole === 'class_teacher') &&
    canManageStudentsRaw(portalRole);
  const effectiveCanAdminOrMod =
    (displayRole === 'admin' || displayRole === 'head_teacher' || displayRole === 'moderator') &&
    (canAdmin || canManageSubjects);
  const effectiveGuardianStudents = useMemo(() => {
    if (guardianStudents.length > 0) return guardianStudents;
    if (displayRole === 'guardian' && isPreviewingOtherRole) {
      return activeStudents.slice(0, 1);
    }
    return [];
  }, [guardianStudents, displayRole, isPreviewingOtherRole, activeStudents]);
  const effectiveGuardianStudentIdSet = useMemo(
    () => new Set(effectiveGuardianStudents.map((s) => s.id)),
    [effectiveGuardianStudents]
  );

  const isOfficeManager = effectiveIsOfficeManager;
  const canManageStudents = effectiveCanManageStudents;
  const studentEntryClassIds: string[] | null = canManageStudents ? null : [];
  const hijriOffsetDays = workspace?.hijriOffsetDays ?? 0;
  const solar = useMemo(() => getSolarAmbience(now, lang), [now, lang]);

  useEffect(() => {
    const needed = getRequiredScopesForTab(activeTab, portalRole);
    setActivatedScopes((prev) => mergeActivatedScopes(prev, needed) ?? prev);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, portalRole]);

  useEffect(() => {
    if (!workspace?.id || students.length === 0) return;
    writeCachedDashboardSummary(workspace.id, {
      totalStudents: students.length,
      activeStudents: students.filter((s) => (s.enrollmentStatus || 'active') === 'active').length,
    });
  }, [workspace?.id, students]);

  useEffect(() => {
    if (!authUser || !workspace || !access || access.kind === 'none') {
      setActivityActorContext(null);
      setUsageIdentity(null);
      loggedSessionKeyRef.current = '';
      return;
    }
    const actorRole: ActivityActorRole = access.kind;
    const actorName =
      activeMember?.displayName ||
      access.guardian?.displayName ||
      authUser.displayName ||
      authUser.email ||
      'ব্যবহারকারী';
    const actorEmail = authUser.email?.trim() || '';
    setActivityActorContext({
      uid: authUser.uid,
      name: actorName,
      email: actorEmail,
      role: actorRole,
      hijriOffsetDays,
    });
    setUsageIdentity({
      workspaceId: workspace.id,
      uid: authUser.uid,
      name: actorName,
      role: actorRole,
      studentName:
        actorRole === 'guardian'
          ? students.find((st) => (access.studentIds || []).includes(st.id))?.nameBn
          : undefined,
    });

    const sessionKey = `${workspace.id}:${authUser.uid}:${actorRole}`;
    if (
      loggedSessionKeyRef.current !== sessionKey &&
      shouldLogPortalLogin(workspace.id, authUser.uid, actorRole)
    ) {
      loggedSessionKeyRef.current = sessionKey;
      markPortalLoginLogged(workspace.id, authUser.uid, actorRole);
      const providerId = authUser.providerData?.[0]?.providerId || '';
      const authMethod =
        actorRole === 'guardian' && authUser.isAnonymous
          ? 'guardian_phone_roll'
          : providerId === 'google.com'
            ? 'google'
            : 'email_password';
      void logWorkspaceActivity(workspace.id, {
        moduleKey: 'auth',
        locationBn: 'পোর্টাল লগইন',
        locationEn: 'Portal Sign-In',
        actionType: 'login',
        summaryBn: `${actorName} (${getPortalRoleMeta(portalRole, 'bn').label}) পোর্টালে প্রবেশ করেছেন`,
        summaryEn: `${actorName} (${getPortalRoleMeta(portalRole, 'en').label}) signed into the portal`,
        scope: actorRole === 'guardian' ? 'self' : 'academic',
        actorUid: authUser.uid,
        actorName,
        actorEmail,
        actorRole,
        authMethod,
        hijriOffsetDays,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    authUser,
    workspace,
    access,
    activeMember?.displayName,
    portalRole,
    hijriOffsetDays,
    students,
  ]);

  const missingDocsCount = useMemo(() => {
    let count = 0;
    for (const s of activeStudents) {
      const { missingRequired } = getMissingDocs(s, docTypes);
      if (missingRequired.length > 0) count += 1;
    }
    return count;
  }, [activeStudents, docTypes]);

  const backupHealth = useMemo(() => {
    void backupHealthTick;
    const base = getBackupHealthStatus(activeStudents.length);
    let latestLogTs = 0;
    for (const log of activityLogs) {
      const hay = `${log.moduleKey || ''} ${log.summaryBn || ''} ${log.summaryEn || ''}`.toLowerCase();
      if (hay.includes('backup') || hay.includes('ব্যাকআপ')) {
        const rawTs = log.createdAt;
        const ts =
          rawTs && typeof rawTs.toMillis === 'function'
            ? rawTs.toMillis()
            : typeof rawTs === 'string'
              ? Date.parse(rawTs)
              : Date.parse(log.dateKey || '');
        if (Number.isFinite(ts) && ts > latestLogTs) latestLogTs = ts;
      }
    }
    const baseTs = base.lastBackupAt ? Date.parse(base.lastBackupAt) : 0;
    const baseValidTs = Number.isFinite(baseTs) ? baseTs : 0;
    if (latestLogTs > baseValidTs) {
      const days = Math.max(0, Math.floor((Date.now() - latestLogTs) / 86_400_000));
      return {
        ...base,
        lastBackupAt: new Date(latestLogTs).toISOString(),
        daysSinceBackup: days,
        isEmergencyDue: activeStudents.length > 0 && days >= 7,
      };
    }
    return base;
  }, [activeStudents.length, backupHealthTick, activityLogs]);

  const { incompleteStudentProfiles, pendingSetupItems } = useMemo(() => {
    const clsNameMap = new Map(classes.map((c) => [c.id, lang === 'bn' ? c.nameBn : c.nameEn]));
    const studentProfileItems: Array<{
      student: typeof activeStudents[number];
      classLabel: string;
      coreMissing: string[];
      extraMissing: string[];
    }> = [];

    if (canManageStudents) {
      for (const s of activeStudents) {
        const coreMissing: string[] = [];
        const extraMissing: string[] = [];

        if (!s.fatherName?.trim()) coreMissing.push(lang === 'bn' ? 'পিতার নাম' : "Father's Name");
        if (!s.motherName?.trim()) coreMissing.push(lang === 'bn' ? 'মাতার নাম' : "Mother's Name");
        if (!s.guardianName?.trim()) coreMissing.push(lang === 'bn' ? 'অভিভাবক' : 'Guardian');
        const phoneDigits = toLatinDigits(s.guardianPhone || '').replace(/\D/g, '');
        if (!phoneDigits || phoneDigits.length < 10 || phoneDigits === '01700000000') {
          coreMissing.push(lang === 'bn' ? 'মোবাইল নম্বর' : 'Mobile');
        }
        if (!s.address?.trim()) coreMissing.push(lang === 'bn' ? 'ঠিকানা' : 'Address');
        if (!s.birthDate?.trim()) extraMissing.push(lang === 'bn' ? 'জন্ম তারিখ' : 'Birth Date');
        if (!s.birthRegNo?.trim()) extraMissing.push(lang === 'bn' ? 'জন্ম নিবন্ধন' : 'Birth Reg');

        if (coreMissing.length > 0 || extraMissing.length > 0) {
          studentProfileItems.push({
            student: s,
            classLabel: clsNameMap.get(s.classId) || s.classId,
            coreMissing,
            extraMissing,
          });
        }
      }
      studentProfileItems.sort((a, b) => {
        if (b.coreMissing.length !== a.coreMissing.length) {
          return b.coreMissing.length - a.coreMissing.length;
        }
        if (b.extraMissing.length !== a.extraMissing.length) {
          return b.extraMissing.length - a.extraMissing.length;
        }
        return (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999);
      });
    }

    const setupItems: Array<{
      id: string;
      title: string;
      desc: string;
      targetTab: ActiveTab;
      settingsSec?: SettingsSection;
    }> = [];

    if (isOfficeManager || canManageSubjects) {
      const classesMissingFees = classes.filter(
        (c) => (c.monthlyFee ?? 0) === 0 && (c.admissionFee ?? 0) === 0
      );
      if (classesMissingFees.length > 0) {
        setupItems.push({
          id: 'blank-class-fees',
          title:
            lang === 'bn'
              ? `${formatNumber(classesMissingFees.length, 'bn')}টি শ্রেণির বেতন / ভর্তি ফি সেট করা বাকি`
              : `${classesMissingFees.length} classes missing fee structure`,
          desc: classesMissingFees
            .slice(0, 4)
            .map((c) => (lang === 'bn' ? c.nameBn : c.nameEn))
            .join(', ') + (classesMissingFees.length > 4 ? ' ...' : ''),
          targetTab: 'fees',
        });
      }

      const subjectCountByClass = new Map<string, number>();
      for (const sub of examSubjects) {
        subjectCountByClass.set(sub.classId, (subjectCountByClass.get(sub.classId) || 0) + 1);
      }
      const activeClassIds = new Set(activeStudents.map((s) => s.classId));
      const classesMissingSubjects = classes.filter(
        (c) => activeClassIds.has(c.id) && (subjectCountByClass.get(c.id) || 0) === 0
      );
      if (classesMissingSubjects.length > 0) {
        setupItems.push({
          id: 'blank-exam-subjects',
          title:
            lang === 'bn'
              ? `${formatNumber(classesMissingSubjects.length, 'bn')}টি শ্রেণির পরীক্ষার বিষয় যুক্ত করা বাকি`
              : `${classesMissingSubjects.length} active classes have no exam subjects`,
          desc: classesMissingSubjects
            .slice(0, 4)
            .map((c) => (lang === 'bn' ? c.nameBn : c.nameEn))
            .join(', ') + (classesMissingSubjects.length > 4 ? ' ...' : ''),
          targetTab: canAdmin ? 'settings' : 'results',
          settingsSec: canAdmin ? 'subjects' : undefined,
        });
      }

      if (routines.length === 0) {
        setupItems.push({
          id: 'blank-routine',
          title: lang === 'bn' ? 'ক্লাস রুটিন এখনো তৈরি করা হয়নি' : 'Class routine is empty',
          desc:
            lang === 'bn'
              ? 'ক্লাস রুটিন পেজ থেকে ১ ক্লিকে বোর্ড রুটিন বা পিরিয়ড যুক্ত করুন।'
              : 'Add periods or load default routine from Routine tab.',
          targetTab: 'routine',
        });
      }
    }

    return {
      incompleteStudentProfiles: studentProfileItems,
      pendingSetupItems: setupItems,
    };
  }, [
    classes,
    activeStudents,
    examSubjects,
    routines.length,
    canManageStudents,
    isOfficeManager,
    canManageSubjects,
    canAdmin,
    lang,
  ]);

  return {
    portalRole,
    activeMember,
    guardianStudents,
    isEditorUnlocked,
    currentUserRole,
    editableClassIds,
    canAdmin,
    canManageSubjects,
    guardianStudentIdSet,
    unreadMessageCount,
    activeStudents,
    displayRole,
    isPreviewingOtherRole,
    effectiveCanAdmin,
    effectiveIsOfficeManager,
    effectiveCanManageStudents,
    effectiveCanAdminOrMod,
    effectiveGuardianStudents,
    effectiveGuardianStudentIdSet,
    isOfficeManager,
    canManageStudents,
    studentEntryClassIds,
    hijriOffsetDays,
    solar,
    missingDocsCount,
    backupHealth,
    incompleteStudentProfiles,
    pendingSetupItems,
    isOfficeManagerRaw,
    canManageStudentsRaw,
  };
}
