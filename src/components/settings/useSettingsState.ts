// এই ফাইলটি সেটিংস পেজের সকল লোকাল স্টেট, ফিল্টার ও সেকশন ট্যাব তালিকা পরিচালনা করে।
import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  CalendarDays,
  Database,
  FileCheck2,
  GraduationCap,
  Shield,
  Users,
} from 'lucide-react';
import {
  BUILT_GITHUB_REPO,
  DEFAULT_GITHUB_REPO,
  inferGithubRepoFromLocation,
  normalizeGithubRepo,
  type UpdateSafetySelfCheckReport,
} from '../../lib/appVersion';
import { getDualCalendarSnapshot } from '../../lib/calendar';
import { detectCurriculumMismatch, getCurriculumMetaForClass } from '../../lib/curriculum';
import { UI_TEXT } from '../../lib/i18n';
import { effectiveFullMarks } from '../../lib/reportCard';
import type { FullWorkspaceBackup } from '../../lib/workspaceService';
import type { ClassLevel, ExamSubject, StaffRole } from '../../types/madrasa';
import type { MemberStatus, SettingsSection, SettingsViewProps } from './settingsTypes';

export function useSettingsState(props: SettingsViewProps) {
  const {
    workspace,
    classes,
    docTypes,
    examSubjects,
    examResults = [],
    currentUserRole,
    isOwner,
    lang,
    initialSection,
    sectionNonce = 0,
    onCreateDirectMember,
  } = props;

  const t = UI_TEXT[lang];
  const canAdmin = isOwner || currentUserRole === 'admin';
  const canManageAcademicSettings = canAdmin || currentUserRole === 'head_teacher';
  const canManageSubjects =
    canAdmin || currentUserRole === 'head_teacher';
  const canViewStaffActivity =
    canManageSubjects ||
    currentUserRole === 'moderator' ||
    currentUserRole === 'class_teacher' ||
    currentUserRole === 'teacher' ||
    currentUserRole === 'subject_teacher';

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const sortedDocs = useMemo(
    () => [...docTypes].sort((a, b) => a.order - b.order),
    [docTypes]
  );

  const [section, setSection] = useState<SettingsSection>(() => {
    if ((initialSection === 'activity' || initialSection === 'usage') && canViewStaffActivity) {
      return initialSection;
    }
    if (initialSection === 'subjects' && canManageSubjects) return 'subjects';
    if (
      (initialSection === 'documents' || initialSection === 'classes') &&
      canManageAcademicSettings
    ) {
      return initialSection;
    }
    if (initialSection && canAdmin) return initialSection;
    return canAdmin
      ? 'general'
      : canManageAcademicSettings
        ? 'classes'
        : canManageSubjects
          ? 'subjects'
          : 'activity';
  });

  useEffect(() => {
    if (initialSection) {
      if ((initialSection === 'activity' || initialSection === 'usage') && canViewStaffActivity) {
        setSection(initialSection);
      } else if (initialSection === 'subjects' && canManageSubjects) {
        setSection('subjects');
      } else if (
        (initialSection === 'documents' || initialSection === 'classes') &&
        canManageAcademicSettings
      ) {
        setSection(initialSection);
      } else if (canAdmin) {
        setSection(initialSection);
      }
    }
  }, [initialSection, sectionNonce, canAdmin, canManageAcademicSettings, canManageSubjects, canViewStaffActivity]);

  useEffect(() => {
    if (canAdmin) return;
    if ((section === 'activity' || section === 'usage') && canViewStaffActivity) return;
    if (canManageAcademicSettings && (section === 'documents' || section === 'classes' || section === 'subjects')) {
      return;
    }
    if (canManageSubjects && section === 'subjects') return;
    if (canViewStaffActivity) {
      setSection(canManageSubjects ? 'subjects' : 'activity');
    }
  }, [canAdmin, canManageAcademicSettings, canManageSubjects, canViewStaffActivity, section]);

  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);
  const [deletingKey, setDeletingKey] = useState<string | null>(null);

  // 1. General & Hijri Offset
  const [madrasaNameBn, setMadrasaNameBn] = useState(workspace.madrasaNameBn);
  const [madrasaNameEn, setMadrasaNameEn] = useState(workspace.madrasaNameEn);
  const [academicYear, setAcademicYear] = useState(workspace.academicYear);
  const [hijriOffsetDays, setHijriOffsetDays] = useState<number>(
    workspace.hijriOffsetDays ?? 0
  );
  const officialGithubRepo =
    normalizeGithubRepo(BUILT_GITHUB_REPO) ||
    normalizeGithubRepo(inferGithubRepoFromLocation()) ||
    DEFAULT_GITHUB_REPO;
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [copiedShareMsg, setCopiedShareMsg] = useState(false);
  const [showAdvancedUpdate, setShowAdvancedUpdate] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [selfCheckReport, setSelfCheckReport] = useState<UpdateSafetySelfCheckReport | null>(null);
  const [runningSelfCheck, setRunningSelfCheck] = useState(false);
  const [apkDownloadNotice, setApkDownloadNotice] = useState<string | null>(null);

  useEffect(() => {
    setMadrasaNameBn(workspace.madrasaNameBn);
    setMadrasaNameEn(workspace.madrasaNameEn);
    setAcademicYear(workspace.academicYear);
    setHijriOffsetDays(workspace.hijriOffsetDays ?? 0);
  }, [
    workspace.id,
    workspace.madrasaNameBn,
    workspace.madrasaNameEn,
    workspace.academicYear,
    workspace.hijriOffsetDays,
  ]);

  const previewCal = useMemo(
    () => getDualCalendarSnapshot(new Date(), hijriOffsetDays),
    [hijriOffsetDays]
  );

  // 2. Staff & Role Management
  const [memberCreateMode, setMemberCreateMode] = useState<'direct' | 'invite'>(
    onCreateDirectMember ? 'direct' : 'invite'
  );
  const [memberEmail, setMemberEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberPassword, setMemberPassword] = useState('');
  const [showMemberPassword, setShowMemberPassword] = useState(false);
  const [memberRole, setMemberRole] = useState<StaffRole>('teacher');
  const [memberUid, setMemberUid] = useState('');
  const [memberStatus, setMemberStatus] = useState<MemberStatus>('active');
  const [memberClassIds, setMemberClassIds] = useState<string[]>([]);
  const [savingMember, setSavingMember] = useState(false);
  const [showMemberForm, setShowMemberForm] = useState(false);
  const [editingMemberEmail, setEditingMemberEmail] = useState<string | null>(null);
  const [existingAuthFallback, setExistingAuthFallback] = useState<{
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
  } | null>(null);
  const [inviteSuccess, setInviteSuccess] = useState<{
    email: string;
    name: string;
    role: StaffRole;
    mode: 'direct' | 'invite';
    password?: string;
  } | null>(null);
  const [inviteCopied, setInviteCopied] = useState(false);
  const [showInvitePassword, setShowInvitePassword] = useState(false);
  const [copiedInviteEmail, setCopiedInviteEmail] = useState<string | null>(null);
  const [quickAdminMode, setQuickAdminMode] = useState<'direct' | 'invite'>(
    onCreateDirectMember ? 'direct' : 'invite'
  );
  const [quickAdminName, setQuickAdminName] = useState('');
  const [quickAdminEmail, setQuickAdminEmail] = useState('');
  const [quickAdminPassword, setQuickAdminPassword] = useState('');
  const [showQuickAdminPassword, setShowQuickAdminPassword] = useState(false);
  const [savingQuickAdmin, setSavingQuickAdmin] = useState(false);
  const [revokingInviteEmail, setRevokingInviteEmail] = useState<string | null>(null);
  const [resettingMemberEmail, setResettingMemberEmail] = useState<string | null>(null);
  const [resetMemberMsg, setResetMemberMsg] = useState<string | null>(null);
  const [requestRoleMap, setRequestRoleMap] = useState<Record<string, StaffRole>>({});
  const [requestClassesMap, setRequestClassesMap] = useState<Record<string, string[]>>({});
  const [requestActionUid, setRequestActionUid] = useState<string | null>(null);
  const [rebuildingGuardianAccess, setRebuildingGuardianAccess] = useState(false);
  const [guardianRebuildMsg, setGuardianRebuildMsg] = useState<string | null>(null);
  const [guardianActionId, setGuardianActionId] = useState<string | null>(null);
  const [confirmRevokeLinkId, setConfirmRevokeLinkId] = useState<string | null>(null);

  // 3. Document Type Form
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [docNameBn, setDocNameBn] = useState('');
  const [docNameEn, setDocNameEn] = useState('');
  const [docRequired, setDocRequired] = useState(true);
  const [docScope, setDocScope] = useState<'all' | 'selected'>('all');
  const [docClassIds, setDocClassIds] = useState<string[]>([]);
  const [savingDoc, setSavingDoc] = useState(false);

  // 4. Class Form
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classNameBn, setClassNameBn] = useState('');
  const [classNameEn, setClassNameEn] = useState('');
  const [classLevel, setClassLevel] = useState<ClassLevel>('ebtedayee');
  const [classPrevious, setClassPrevious] = useState('20');
  const [savingClass, setSavingClass] = useState(false);

  // 5. Exam Subject Manager
  const [subjClassId, setSubjClassId] = useState<string>(sortedClasses[0]?.id || 'class-6');
  const [editingSubjId, setEditingSubjId] = useState<string | null>(null);
  const [subjCode, setSubjCode] = useState('');
  const [subjNameBn, setSubjNameBn] = useState('');
  const [subjNameEn, setSubjNameEn] = useState('');
  const [subjWritten, setSubjWritten] = useState('70');
  const [subjMcq, setSubjMcq] = useState('30');
  const [subjOral, setSubjOral] = useState('0');
  const [subjFull, setSubjFull] = useState('100');
  const [subjPass, setSubjPass] = useState('33');
  const [subjFormError, setSubjFormError] = useState<string | null>(null);
  const [savingSubj, setSavingSubj] = useState(false);
  const [seedingSubj, setSeedingSubj] = useState(false);
  const [confirmSyncSubj, setConfirmSyncSubj] = useState(false);
  const [ackOverwriteMarks, setAckOverwriteMarks] = useState(false);

  // Backup & Restore state
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    backup: FullWorkspaceBackup;
  } | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restoreAcknowledged, setRestoreAcknowledged] = useState(false);
  const [restoreResultMsg, setRestoreResultMsg] = useState<string | null>(null);
  const [backfillingDirectory, setBackfillingDirectory] = useState(false);
  const [backupPassword, setBackupPassword] = useState('');
  const [restorePassword, setRestorePassword] = useState('');

  useEffect(() => {
    if (sortedClasses.length > 0 && !sortedClasses.some((c) => c.id === subjClassId)) {
      setSubjClassId(sortedClasses[0].id);
    }
  }, [sortedClasses, subjClassId]);

  const classSubjects = useMemo(
    () =>
      examSubjects
        .filter((s) => s.classId === subjClassId)
        .sort((a, b) => a.order - b.order),
    [examSubjects, subjClassId]
  );
  const classCurriculumMeta = useMemo(
    () => getCurriculumMetaForClass(subjClassId),
    [subjClassId]
  );
  const classCurriculumMismatch = useMemo(
    () => detectCurriculumMismatch(subjClassId, classSubjects),
    [subjClassId, classSubjects]
  );
  const classSubjectsTotalMarks = useMemo(
    () => classSubjects.reduce((sum, s) => sum + effectiveFullMarks(s), 0),
    [classSubjects]
  );
  const enteredResultsByClass = useMemo(() => {
    const counts = new Map<string, number>();
    for (const r of examResults) {
      const hasAnyMark = Object.keys(r.marksBySubject || {}).length > 0;
      if (!hasAnyMark) continue;
      counts.set(r.classId, (counts.get(r.classId) || 0) + 1);
    }
    return counts;
  }, [examResults]);
  const selectedClassEnteredMarksCount = enteredResultsByClass.get(subjClassId) || 0;

  const tabs: Array<{
    id: SettingsSection;
    label: string;
    icon: typeof Shield;
    visible: boolean;
  }> = [
    {
      id: 'general',
      label: lang === 'bn' ? 'সাধারণ, হিজরি ও অ্যাপ' : 'General, Hijri & App',
      icon: CalendarDays,
      visible: canAdmin,
    },
    {
      id: 'roles',
      label: lang === 'bn' ? 'Admin / শিক্ষক যোগ' : 'Add Admin / Teacher',
      icon: Shield,
      visible: canAdmin,
    },
    {
      id: 'teachers',
      label: lang === 'bn' ? 'শিক্ষক তালিকা ব্যবস্থাপনা' : 'Teacher Roster',
      icon: Users,
      visible: canAdmin,
    },
    {
      id: 'documents',
      label: lang === 'bn' ? 'ডকুমেন্ট তালিকা' : 'Documents',
      icon: FileCheck2,
      visible: canManageAcademicSettings,
    },
    {
      id: 'classes',
      label: lang === 'bn' ? 'শ্রেণি ও পূর্ববর্তী সংখ্যা' : 'Classes & Previous',
      icon: GraduationCap,
      visible: canManageAcademicSettings,
    },
    {
      id: 'usage',
      label: lang === 'bn' ? 'রিড/রাইট ব্যবহার' : 'Usage & Health',
      icon: Database,
      visible: canViewStaffActivity,
    },
    {
      id: 'activity',
      label: lang === 'bn' ? 'অ্যাক্টিভিটি লগ' : 'Activity Log',
      icon: Activity,
      visible: canViewStaffActivity,
    },
    {
      id: 'subjects',
      label: lang === 'bn' ? 'বোর্ড বিষয় ও নম্বর' : 'Exam Subjects',
      icon: BookOpen,
      visible: canManageSubjects,
    },
  ];

  return {
    t, canAdmin, canManageAcademicSettings, canManageSubjects, canViewStaffActivity,
    sortedClasses, sortedDocs, section, setSection,
    actionError, setActionError, confirmDeleteKey, setConfirmDeleteKey, deletingKey, setDeletingKey,
    madrasaNameBn, setMadrasaNameBn, madrasaNameEn, setMadrasaNameEn,
    academicYear, setAcademicYear, hijriOffsetDays, setHijriOffsetDays,
    officialGithubRepo, copiedDomain, setCopiedDomain, copiedShareMsg, setCopiedShareMsg,
    showAdvancedUpdate, setShowAdvancedUpdate, savingProfile, setSavingProfile,
    selfCheckReport, setSelfCheckReport, runningSelfCheck, setRunningSelfCheck,
    apkDownloadNotice, setApkDownloadNotice, previewCal,
    memberCreateMode, setMemberCreateMode, memberEmail, setMemberEmail,
    memberName, setMemberName, memberPassword, setMemberPassword,
    showMemberPassword, setShowMemberPassword, memberRole, setMemberRole,
    memberUid, setMemberUid, memberStatus, setMemberStatus,
    memberClassIds, setMemberClassIds, savingMember, setSavingMember,
    showMemberForm, setShowMemberForm, editingMemberEmail, setEditingMemberEmail,
    existingAuthFallback, setExistingAuthFallback, inviteSuccess, setInviteSuccess,
    inviteCopied, setInviteCopied, showInvitePassword, setShowInvitePassword,
    copiedInviteEmail, setCopiedInviteEmail, quickAdminMode, setQuickAdminMode,
    quickAdminName, setQuickAdminName, quickAdminEmail, setQuickAdminEmail,
    quickAdminPassword, setQuickAdminPassword, showQuickAdminPassword, setShowQuickAdminPassword,
    savingQuickAdmin, setSavingQuickAdmin, revokingInviteEmail, setRevokingInviteEmail,
    resettingMemberEmail, setResettingMemberEmail, resetMemberMsg, setResetMemberMsg,
    requestRoleMap, setRequestRoleMap, requestClassesMap, setRequestClassesMap,
    requestActionUid, setRequestActionUid, rebuildingGuardianAccess, setRebuildingGuardianAccess,
    guardianRebuildMsg, setGuardianRebuildMsg, guardianActionId, setGuardianActionId,
    confirmRevokeLinkId, setConfirmRevokeLinkId,
    editingDocId, setEditingDocId, docNameBn, setDocNameBn, docNameEn, setDocNameEn,
    docRequired, setDocRequired, docScope, setDocScope, docClassIds, setDocClassIds,
    savingDoc, setSavingDoc,
    editingClassId, setEditingClassId, classNameBn, setClassNameBn, classNameEn, setClassNameEn,
    classLevel, setClassLevel, classPrevious, setClassPrevious, savingClass, setSavingClass,
    subjClassId, setSubjClassId, editingSubjId, setEditingSubjId, subjCode, setSubjCode,
    subjNameBn, setSubjNameBn, subjNameEn, setSubjNameEn, subjWritten, setSubjWritten,
    subjMcq, setSubjMcq, subjOral, setSubjOral, subjFull, setSubjFull, subjPass, setSubjPass,
    subjFormError, setSubjFormError, savingSubj, setSavingSubj, seedingSubj, setSeedingSubj,
    confirmSyncSubj, setConfirmSyncSubj, ackOverwriteMarks, setAckOverwriteMarks,
    pendingRestore, setPendingRestore, restoringBackup, setRestoringBackup,
    restoreAcknowledged, setRestoreAcknowledged, restoreResultMsg, setRestoreResultMsg,
    backfillingDirectory, setBackfillingDirectory, backupPassword, setBackupPassword,
    restorePassword, setRestorePassword,
    classSubjects, classCurriculumMeta, classCurriculumMismatch,
    classSubjectsTotalMarks, enteredResultsByClass, selectedClassEnteredMarksCount,
    tabs,
  };
}

export type SettingsStateBag = ReturnType<typeof useSettingsState>;
