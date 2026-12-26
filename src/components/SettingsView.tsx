import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Database,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  GitBranch,
  GraduationCap,
  HardDrive,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Plus,
  RefreshCw,
  Share2,
  Shield,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  UserPlus,
  X,
} from 'lucide-react';
import {
  APP_ID,
  APP_VERSION,
  BUILD_DATE,
  BUILT_CERT_SHA256,
  BUILT_GITHUB_REPO,
  BUILT_GIT_SHA,
  DEFAULT_GITHUB_REPO,
  OFFICIAL_APK_DOWNLOAD_URL,
  getGithubPagesDomain,
  getRememberedGithubRepo,
  inferGithubRepoFromLocation,
  normalizeGithubRepo,
  openExternalLink,
  runUpdateSafetySelfCheck,
  triggerOfficialApkDownload,
  type GithubCommitUpdateInfo,
  type GithubReleaseInfo,
  type LiveWebUpdateInfo,
  type UpdateSafetySelfCheckReport,
} from '../lib/appVersion';
import {
  buildAppShareMessage,
  buildStaffShareMessage,
  getOfficialReleasePageUrl,
  getOfficialWebAppUrl,
} from '../lib/v2/appShareGuide';
import { getDualCalendarSnapshot } from '../lib/calendar';
import {
  detectCurriculumMismatch,
  getCurriculumMetaForClass,
} from '../lib/curriculum';
import { formatNumber, getClassFeeRates, LEVEL_LABELS, ROLE_LABELS, toLatinDigits, UI_TEXT } from '../lib/i18n';
import { effectiveFullMarks, effectivePassMarks } from '../lib/reportCard';
import { canManageMemberRecord } from '../lib/authAccess';
import type {
  NotificationPrefs,
  StorageHealthSnapshot,
} from '../lib/notificationsAndStorage';
import { decryptBackupText, isEncryptedBackupText } from '../lib/backupCrypto';
import { runWorkspaceIntegrityAudit } from '../lib/dataIntegrity';
import { loadFeeOutbox } from '../lib/v2/feeOutbox';
import {
  parseFullWorkspaceBackup,
  type FullWorkspaceBackup,
} from '../lib/workspaceService';
import type { MadrasaAmbiencePrefs } from '../lib/solarTheme';
import { MadrasaAppearanceCard } from './MadrasaAppearanceCard';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type ClassLevel,
  type DocumentType,
  type ExamResult,
  type ExamSubject,
  type LangMode,
  type MemberInvite,
  type StaffAccessRequest,
  type StaffRole,
  type StudentAdmission,
  type Workspace,
  type WorkspaceMember,
} from '../types/madrasa';
import { PWAInstallButton } from './PWAInstallModal';
import { UsageLogPanel } from './UsageLogPanel';

export type SettingsSection = 'general' | 'roles' | 'documents' | 'classes' | 'subjects' | 'usage';

/** Staff account lifecycle. Access is by the person's own Google /
 * email-password account (Firebase Auth UID); there is no shared code. */
export type MemberStatus = 'active' | 'suspended';
export type MemberInviteState = 'linked' | 'pending';

/** Optional guardian-account shapes. App wires these later; Settings only
 * renders approval UI when the props are supplied. */
export interface GuardianAccountSummary {
  uid: string;
  email?: string;
  displayName?: string;
  phone?: string;
  status?: 'pending' | 'active' | 'suspended' | 'revoked' | string;
}

export interface GuardianLinkSummary {
  id: string;
  guardianUid: string;
  studentId: string;
  studentName?: string;
  guardianName?: string;
  guardianEmail?: string;
  relation?: string;
  status: 'pending' | 'approved' | 'rejected' | 'revoked' | string;
  requestedAt?: string;
  createdAt?: { toDate?: () => Date } | string | null;
}

interface SettingsViewProps {
  workspace: Workspace;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  members: WorkspaceMember[];
  examSubjects: ExamSubject[];
  examResults?: ExamResult[];
  students?: StudentAdmission[];
  currentUserRole: StaffRole;
  currentUserUid?: string;
  currentMemberCreatedAt?: unknown;
  isOwner: boolean;
  lang: LangMode;
  initialSection?: SettingsSection;
  sectionNonce?: number;
  releaseInfo?: GithubReleaseInfo | null;
  liveWebUpdate?: LiveWebUpdateInfo | null;
  commitInfo?: GithubCommitUpdateInfo | null;
  checkingUpdate?: boolean;
  onCheckForUpdate?: () => Promise<void>;
  onApplyLiveWebUpdate?: () => Promise<void>;
  onMarkCommitSeen?: (sha: string) => void;
  onOpenAndroidGuide?: () => void;
  onOpenAdminLogin?: () => void;
  onManualSync?: () => void;
  onNotify?: (msg: string) => void;
  backupHealth?: {
    lastBackupAt: string | null;
    daysSinceBackup: number | null;
    isEmergencyDue: boolean;
  };
  backupCounts?: {
    classes: number;
    students: number;
    feePayments: number;
    accountEntries?: number;
    examSubjects: number;
    examResults: number;
    guardianMessages?: number;
    routines: number;
    holidays: number;
    notices: number;
    dailyLogs: number;
    activityLogs?: number;
    examSchedules?: number;
    guardianRequests?: number;
  };
  onDownloadFullBackup?: (password?: string) => void | Promise<void>;
  onDownloadV2Backup?: () => void;
  onRestoreFullBackup?: (backup: FullWorkspaceBackup) => Promise<number>;
  onBackfillStudentDirectory?: () => Promise<number>;
  storageHealth?: StorageHealthSnapshot | null;
  notificationPrefs?: NotificationPrefs;
  notificationPermission?: NotificationPermission | 'unsupported';
  onEnableNotificationsAndStorage?: () => Promise<void>;
  onUpdateNotificationPrefs?: (next: NotificationPrefs) => void;
  onTestNotification?: () => Promise<void>;
  ambiencePrefs?: MadrasaAmbiencePrefs;
  onUpdateAmbiencePrefs?: (next: MadrasaAmbiencePrefs) => void;
  /**
   * Profile only. Login credentials and the official update repository are
   * NOT editable from Settings: staff sign in with their own Google /
   * email-password account, and the repository comes from the build config.
   * Integration note: App must drop the old trailing credential/repo args.
   */
  onUpdateProfile: (
    nameBn: string,
    nameEn: string,
    year: string,
    hijriOffsetDays: number
  ) => Promise<void>;
  /**
   * UID-based invite/bootstrap. `uid` is optional: without it the record is
   * a pending invite (`inviteState: 'pending'`) matched when that person
   * first signs in with their own account; with it, access is linked
   * directly to that Firebase Auth UID. No credential field is sent.
   * Integration note: App/lib must persist uid/status/inviteState and stop
   * reading the removed credential field from this payload.
   */
  onSaveMember: (payload: {
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
    uid?: string;
    status: MemberStatus;
    inviteState: MemberInviteState;
  }) => Promise<void>;
  /** Direct Admin/staff Firebase Auth + active member creation (stays signed in as admin). */
  onCreateDirectMember?: (payload: {
    email: string;
    password: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
  }) => Promise<void>;
  memberInvites?: MemberInvite[];
  onRevokeMemberInvite?: (email: string) => Promise<void>;
  accessRequests?: StaffAccessRequest[];
  onApproveAccessRequest?: (payload: {
    requestUid: string;
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
  }) => Promise<void>;
  onRejectAccessRequest?: (requestUid: string) => Promise<void>;
  onSendStaffPasswordReset?: (email: string) => Promise<void>;
  onRebuildGuardianAccess?: () => Promise<number>;
  /** Guardian approval (optional until App wires guardian accounts). */
  guardians?: GuardianAccountSummary[];
  guardianLinks?: GuardianLinkSummary[];
  onApproveGuardianLink?: (linkId: string) => Promise<void> | void;
  onRevokeGuardianLink?: (linkId: string) => Promise<void> | void;
  onRemoveMember: (memberId: string, email: string) => Promise<void>;
  onSaveDocType: (
    docId: string | null,
    payload: {
      nameBn: string;
      nameEn: string;
      isRequired: boolean;
      applicableClassIds: string[];
      order: number;
    }
  ) => Promise<void>;
  onDeleteDocType: (docId: string) => Promise<void>;
  onSaveClass: (
    classId: string | null,
    payload: {
      nameBn: string;
      nameEn: string;
      level: ClassLevel;
      order: number;
      targetSeats: number;
      previousCount: number;
    }
  ) => Promise<void>;
  onDeleteClass: (classId: string) => Promise<void>;
  onSeedBoardSubjects: (classId: string) => Promise<void>;
  onSaveSubject: (
    subjectId: string | null,
    payload: Omit<ExamSubject, 'id' | 'updatedAt'>
  ) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
}

export function SettingsView({
  workspace,
  classes,
  docTypes,
  members,
  examSubjects,
  examResults = [],
  students = [],
  currentUserRole,
  currentUserUid = '',
  currentMemberCreatedAt,
  isOwner,
  lang,
  initialSection,
  sectionNonce = 0,
  releaseInfo,
  liveWebUpdate,
  commitInfo,
  checkingUpdate = false,
  onCheckForUpdate,
  onApplyLiveWebUpdate,
  onMarkCommitSeen,
  onOpenAndroidGuide,
  onOpenAdminLogin,
  onManualSync,
  onNotify,
  backupHealth,
  backupCounts,
  onDownloadFullBackup,
  onDownloadV2Backup,
  onRestoreFullBackup,
  onBackfillStudentDirectory,
  storageHealth,
  notificationPrefs,
  notificationPermission = 'default',
  onEnableNotificationsAndStorage,
  onUpdateNotificationPrefs,
  onTestNotification,
  ambiencePrefs,
  onUpdateAmbiencePrefs,
  onUpdateProfile,
  onSaveMember,
  onCreateDirectMember,
  memberInvites = [],
  onRevokeMemberInvite,
  accessRequests = [],
  onApproveAccessRequest,
  onRejectAccessRequest,
  onSendStaffPasswordReset,
  onRebuildGuardianAccess,
  guardians = [],
  guardianLinks = [],
  onApproveGuardianLink,
  onRevokeGuardianLink,
  onRemoveMember,
  onSaveDocType,
  onDeleteDocType,
  onSaveClass,
  onDeleteClass,
  onSeedBoardSubjects,
  onSaveSubject,
  onDeleteSubject,
}: SettingsViewProps) {
  const t = UI_TEXT[lang];
  const canAdmin = isOwner || currentUserRole === 'admin';
  const canManageAcademicSettings = canAdmin || currentUserRole === 'head_teacher';
  const canManageSubjects =
    canAdmin || currentUserRole === 'head_teacher' || currentUserRole === 'moderator';

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const sortedDocs = useMemo(
    () => [...docTypes].sort((a, b) => a.order - b.order),
    [docTypes]
  );

  const [section, setSection] = useState<SettingsSection>(() => {
    if (initialSection === 'subjects' && canManageSubjects) return 'subjects';
    if (
      (initialSection === 'documents' || initialSection === 'classes') &&
      canManageAcademicSettings
    ) {
      return initialSection;
    }
    if (initialSection && canAdmin) return initialSection;
    return canAdmin ? 'general' : canManageAcademicSettings ? 'classes' : 'subjects';
  });

  useEffect(() => {
    if (initialSection) {
      if (initialSection === 'subjects' && canManageSubjects) {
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
  }, [initialSection, sectionNonce, canAdmin, canManageAcademicSettings, canManageSubjects]);

  useEffect(() => {
    if (canAdmin) return;
    if (canManageAcademicSettings && (section === 'documents' || section === 'classes' || section === 'subjects')) {
      return;
    }
    if (section !== 'subjects') {
      setSection('subjects');
    }
  }, [canAdmin, canManageAcademicSettings, section]);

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
  // Official update repository is read-only and build-derived only. A value
  // stored in the workspace document or on this device must never redirect
  // APK/web update downloads.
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
  // Default to direct email + password account creation so new teachers can
  // log in immediately without waiting for Google popups or verification mails.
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
  // Quick Admin: direct instant password account OR Gmail (Google sign-in).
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

  // 3. Document Type Form (Add or Edit)
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [docNameBn, setDocNameBn] = useState('');
  const [docNameEn, setDocNameEn] = useState('');
  const [docRequired, setDocRequired] = useState(true);
  const [docScope, setDocScope] = useState<'all' | 'selected'>('all');
  const [docClassIds, setDocClassIds] = useState<string[]>([]);
  const [savingDoc, setSavingDoc] = useState(false);

  // 4. Class Form (Add or Edit)
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [classNameBn, setClassNameBn] = useState('');
  const [classNameEn, setClassNameEn] = useState('');
  const [classLevel, setClassLevel] = useState<ClassLevel>('ebtedayee');
  const [classPrevious, setClassPrevious] = useState('20');
  const [savingClass, setSavingClass] = useState(false);

  // 5. Exam Subject Manager
  const [subjClassId, setSubjClassId] = useState<string>(
    sortedClasses[0]?.id || 'class-6'
  );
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
      label: lang === 'bn' ? 'আরও সেটিংস' : 'More Settings',
      icon: Database,
      visible: canAdmin,
    },
    {
      id: 'subjects',
      label: lang === 'bn' ? 'বোর্ড বিষয় ও নম্বর' : 'Exam Subjects',
      icon: BookOpen,
      visible: canManageSubjects,
    },
  ];

  const runWithErrorHandling = async (fn: () => Promise<void>, fallbackMsg: string) => {
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallbackMsg);
    }
  };

  const handleEditMember = (m: WorkspaceMember) => {
    // uid/status arrive once App/lib store them; tolerate older records.
    const auth = m as WorkspaceMember & { uid?: string; status?: MemberStatus };
    setMemberEmail(m.email);
    setMemberName(m.displayName);
    setMemberPassword('');
    setShowMemberPassword(false);
    setMemberRole(m.role);
    setMemberUid(auth.uid || '');
    setMemberStatus(auth.status === 'suspended' ? 'suspended' : 'active');
    setMemberClassIds(m.assignedClassIds || []);
    setEditingMemberEmail(m.email.toLowerCase());
    setExistingAuthFallback(null);
    setInviteSuccess(null);
    setShowMemberForm(true);
    window.setTimeout(() => {
      document
        .getElementById('member-invite-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const makeStaffPassword = () => {
    const randIndex = (max: number) => {
      if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
        const buf = new Uint32Array(1);
        crypto.getRandomValues(buf);
        return buf[0] % max;
      }
      return Math.floor(Math.random() * max);
    };
    const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
    const digits = '23456789';
    let suffix = '';
    for (let i = 0; i < 4; i += 1) suffix += letters[randIndex(letters.length)];
    for (let i = 0; i < 4; i += 1) suffix += digits[randIndex(digits.length)];
    return `Nahda@${suffix}`;
  };

  const resetMemberForm = (withAutoPassword = true) => {
    const useDirect = Boolean(onCreateDirectMember);
    setMemberCreateMode(useDirect ? 'direct' : 'invite');
    setMemberEmail('');
    setMemberName('');
    setMemberPassword(withAutoPassword && useDirect ? makeStaffPassword() : '');
    setShowMemberPassword(false);
    setMemberRole('teacher');
    setMemberUid('');
    setMemberStatus('active');
    setMemberClassIds([]);
    setEditingMemberEmail(null);
    setExistingAuthFallback(null);
  };

  const generateStaffPassword = () => {
    setMemberPassword(makeStaffPassword());
    setShowMemberPassword(false);
  };

  const startDirectActivateFromInvite = (inv: MemberInvite) => {
    setEditingMemberEmail(null);
    setExistingAuthFallback(null);
    setActionError(null);
    setInviteSuccess(null);
    setMemberCreateMode('direct');
    setMemberEmail(inv.email);
    setMemberName(inv.displayName || '');
    setMemberPassword(makeStaffPassword());
    setShowMemberPassword(false);
    setMemberRole(inv.role);
    setMemberUid('');
    setMemberStatus('active');
    setMemberClassIds(inv.assignedClassIds || []);
    setShowMemberForm(true);
    window.setTimeout(() => {
      document
        .getElementById('member-invite-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const inviteMessageFor = (
    email: string,
    name: string,
    role: StaffRole,
    mode: 'direct' | 'invite' = 'invite',
    password?: string
  ) => {
    const roleLabel =
      lang === 'bn' ? ROLE_LABELS[role]?.bn || role : ROLE_LABELS[role]?.en || role;
    const appUrl = getOfficialWebAppUrl(officialGithubRepo);
    const apkUrl = OFFICIAL_APK_DOWNLOAD_URL;
    return buildStaffShareMessage({
      lang,
      email,
      name,
      roleLabel,
      mode,
      password,
      madrasaName: lang === 'bn' ? madrasaNameBn : madrasaNameEn || madrasaNameBn,
      appUrl,
      apkUrl,
    });
  };

  const buildInviteMailtoHref = (
    email: string,
    name: string,
    role: StaffRole,
    mode: 'direct' | 'invite' = 'invite',
    password?: string
  ) => {
    const subject =
      lang === 'bn'
        ? `আন-নাহদা গ্লোবাল মডেল মাদ্রাসা — ${ROLE_LABELS[role]?.bn || role} লগইন তথ্য`
        : `An-Nahda Global Model Madrasa — ${ROLE_LABELS[role]?.en || role} Access`;
    const body = inviteMessageFor(email, name, role, mode, password);
    return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  };

  const buildInviteWhatsAppHref = (
    email: string,
    name: string,
    role: StaffRole,
    mode: 'direct' | 'invite' = 'invite',
    password?: string
  ) => {
    const body = inviteMessageFor(email, name, role, mode, password);
    return `https://wa.me/?text=${encodeURIComponent(body)}`;
  };

  const copyInviteMessage = async () => {
    if (!inviteSuccess) return;
    const text = inviteMessageFor(
      inviteSuccess.email,
      inviteSuccess.name,
      inviteSuccess.role,
      inviteSuccess.mode,
      inviteSuccess.password
    );
    try {
      await navigator.clipboard.writeText(text);
      setInviteCopied(true);
    } catch {
      setActionError(
        lang === 'bn'
          ? 'কপি করা যায়নি। নিচের বার্তাটি নিজে কপি করে পাঠান।'
          : 'Copy failed. Please copy the message below manually.'
      );
    }
  };

  /**
   * Easiest possible Admin creation: name + email + one "Admin বানাও"
   * button. This saves a pending Admin invite only — the person becomes
   * Admin solely by signing in with that exact verified email (Google or
   * verified email/password), which the existing claim flow and Firestore
   * Rules enforce. Only a signed-in Admin sees this card (roles section is
   * Admin-only) and Rules reject member writes from anyone else.
   */
  const handleQuickAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = quickAdminEmail.trim().toLowerCase();
    const cleanName = quickAdminName.trim() || cleanEmail.split('@')[0];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setActionError(
        lang === 'bn'
          ? 'ইমেইলটা ঠিক মনে হচ্ছে না। যেমন: name@gmail.com — বানান মিলিয়ে লিখুন।'
          : 'That email looks incorrect (e.g. name@gmail.com). Please check the spelling.'
      );
      return;
    }
    if (
      cleanEmail === workspace.ownerEmail.toLowerCase() ||
      members.some((m) => m.email.toLowerCase() === cleanEmail)
    ) {
      setActionError(
        lang === 'bn'
          ? 'এই ইমেইল আগেই যোগ করা আছে। নিচের তালিকা থেকে তাঁর নামের পাশে “বদলান” চাপ দিয়ে Admin করে দিন।'
          : 'This email is already added. Use Edit next to their name below to make them Admin.'
      );
      return;
    }
    const matchingRequest = accessRequests.find(
      (req) => req.status === 'pending' && req.email.toLowerCase() === cleanEmail
    );
    setSavingQuickAdmin(true);
    setActionError(null);
    try {
      // If they already tapped "Request Approval" in the app, approve them immediately!
      if (matchingRequest && onApproveAccessRequest) {
        await onApproveAccessRequest({
          requestUid: matchingRequest.uid,
          email: matchingRequest.email,
          displayName: cleanName || matchingRequest.displayName,
          role: 'admin',
          assignedClassIds: [],
        });
        setInviteSuccess({
          email: cleanEmail,
          name: cleanName,
          role: 'admin',
          mode: 'invite',
        });
        setInviteCopied(false);
        setQuickAdminName('');
        setQuickAdminEmail('');
        setQuickAdminPassword('');
        return;
      }

      if (quickAdminMode === 'direct' && onCreateDirectMember) {
        const pwd = quickAdminPassword.trim() || makeStaffPassword();
        if (pwd.length < 6) {
          setActionError(
            lang === 'bn'
              ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন (অথবা স্বয়ংক্রিয় পাসওয়ার্ড তৈরি করুন)।'
              : 'Enter at least a 6-character password (or auto-generate one).'
          );
          return;
        }
        try {
          await onCreateDirectMember({
            email: cleanEmail,
            password: pwd,
            displayName: cleanName,
            role: 'admin',
            assignedClassIds: [],
          });
          setInviteSuccess({
            email: cleanEmail,
            name: cleanName,
            role: 'admin',
            mode: 'direct',
            password: pwd,
          });
          setInviteCopied(false);
          setQuickAdminName('');
          setQuickAdminEmail('');
          setQuickAdminPassword('');
          return;
        } catch (err) {
          const code = (err as { code?: string })?.code || '';
          if (code !== 'auth/email-already-in-use') {
            throw err;
          }
          // Existing Firebase/Google account: immediately save a Gmail Admin invite instead.
          await onSaveMember({
            email: cleanEmail,
            displayName: cleanName,
            role: 'admin',
            assignedClassIds: [],
            status: 'active',
            inviteState: 'pending',
          });
          setInviteSuccess({
            email: cleanEmail,
            name: cleanName,
            role: 'admin',
            mode: 'invite',
          });
          setInviteCopied(false);
          setQuickAdminName('');
          setQuickAdminEmail('');
          setQuickAdminPassword('');
          return;
        }
      }

      await onSaveMember({
        email: cleanEmail,
        displayName: cleanName,
        role: 'admin',
        assignedClassIds: [],
        status: 'active',
        inviteState: 'pending',
      });
      setInviteSuccess({
        email: cleanEmail,
        name: cleanName,
        role: 'admin',
        mode: 'invite',
      });
      setInviteCopied(false);
      setQuickAdminName('');
      setQuickAdminEmail('');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'Admin যোগ করা যায়নি'
            : 'Could not add Admin'
      );
    } finally {
      setSavingQuickAdmin(false);
    }
  };

  const toggleMemberStatus = async (m: WorkspaceMember) => {
    const auth = m as WorkspaceMember & { uid?: string; status?: MemberStatus };
    setActionError(null);
    try {
      await onSaveMember({
        email: m.email.toLowerCase(),
        displayName: m.displayName || '',
        role: m.role,
        assignedClassIds: m.assignedClassIds || [],
        ...(auth.uid ? { uid: auth.uid } : {}),
        status: auth.status === 'suspended' ? 'active' : 'suspended',
        inviteState: auth.uid ? 'linked' : 'pending',
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'অবস্থা বদলানো যায়নি'
            : 'Failed to change status'
      );
    }
  };

  const runGuardianLinkAction = async (
    linkId: string,
    action: ((id: string) => Promise<void> | void) | undefined,
    fallbackMsg: string
  ) => {
    if (!action) return;
    setGuardianActionId(linkId);
    setActionError(null);
    try {
      await action(linkId);
      setConfirmRevokeLinkId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setGuardianActionId(null);
    }
  };

  const handleSaveMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = memberEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setActionError(
        lang === 'bn'
          ? 'ইমেইলটা ঠিক মনে হচ্ছে না। যেমন: name@gmail.com — এই ইমেইল দিয়েই তিনি লগইন করবেন, তাই বানান মিলিয়ে লিখুন।'
          : 'That email looks incorrect (e.g. name@gmail.com). They will sign in with it, so please check the spelling.'
      );
      return;
    }
    if (
      cleanEmail !== editingMemberEmail &&
      (cleanEmail === workspace.ownerEmail.toLowerCase() ||
        members.some((m) => m.email.toLowerCase() === cleanEmail))
    ) {
      setActionError(
        lang === 'bn'
          ? 'এই ইমেইল আগেই যোগ করা আছে। নিচের তালিকা থেকে তাঁর নামের পাশে “বদলান” চাপ দিয়ে দায়িত্ব বদলাতে পারবেন।'
          : 'This email is already added. Use Edit next to their name in the list below to change their role.'
      );
      return;
    }
    const cleanUid = memberUid.trim();
    if (cleanUid && (/\s/.test(cleanUid) || cleanUid.length > 128)) {
      setActionError(
        lang === 'bn'
          ? 'UID ঠিকমতো লিখুন (মাঝে ফাঁকা জায়গা থাকবে না), অথবা UID-এর ঘর ফাঁকা রাখুন।'
          : 'Enter the UID without spaces, or leave it blank.'
      );
      return;
    }

    const isDirectCreate =
      !editingMemberEmail && !cleanUid && memberCreateMode === 'direct' && Boolean(onCreateDirectMember);
    if (isDirectCreate && memberPassword.length < 6) {
      setActionError(
        lang === 'bn'
          ? 'সরাসরি অ্যাকাউন্ট তৈরি করতে কমপক্ষে ৬ অক্ষরের একটি পাসওয়ার্ড দিন (অথবা "স্বয়ংক্রিয় পাসওয়ার্ড" বোতামে চাপ দিন)।'
          : 'Enter at least a 6-character password to create an account directly (or click Auto-generate).'
      );
      return;
    }

    setSavingMember(true);
    setActionError(null);
    setExistingAuthFallback(null);
    try {
      if (isDirectCreate && onCreateDirectMember) {
        await onCreateDirectMember({
          email: cleanEmail,
          password: memberPassword,
          displayName: memberName.trim() || cleanEmail.split('@')[0],
          role: memberRole,
          assignedClassIds: memberClassIds,
        });
        setInviteSuccess({
          email: cleanEmail,
          name: memberName.trim(),
          role: memberRole,
          mode: 'direct',
          password: memberPassword,
        });
      } else {
        await onSaveMember({
          email: cleanEmail,
          displayName: memberName.trim(),
          role: memberRole,
          assignedClassIds: memberClassIds,
          ...(cleanUid ? { uid: cleanUid } : {}),
          status: memberStatus,
          inviteState: cleanUid ? 'linked' : 'pending',
        });
        setInviteSuccess({
          email: cleanEmail,
          name: memberName.trim(),
          role: memberRole,
          mode: 'invite',
        });
      }
      setInviteCopied(false);
      resetMemberForm();
      setShowMemberForm(false);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        setExistingAuthFallback({
          email: cleanEmail,
          displayName: memberName.trim(),
          role: memberRole,
          assignedClassIds: memberClassIds,
        });
      }
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'স্টাফ রোল সংরক্ষণ করা যায়নি'
            : 'Failed to save staff member'
      );
    } finally {
      setSavingMember(false);
    }
  };

  const handleFallbackSendInvite = async () => {
    if (!existingAuthFallback) return;
    setSavingMember(true);
    setActionError(null);
    try {
      await onSaveMember({
        email: existingAuthFallback.email,
        displayName: existingAuthFallback.displayName,
        role: existingAuthFallback.role,
        assignedClassIds: existingAuthFallback.assignedClassIds,
        status: 'active',
        inviteState: 'pending',
      });
      setInviteSuccess({
        email: existingAuthFallback.email,
        name: existingAuthFallback.displayName,
        role: existingAuthFallback.role,
        mode: 'invite',
      });
      setInviteCopied(false);
      setExistingAuthFallback(null);
      resetMemberForm();
      setShowMemberForm(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'আমন্ত্রণ সংরক্ষণ করা যায়নি'
            : 'Could not save invite'
      );
    } finally {
      setSavingMember(false);
    }
  };

  const startEditDoc = (d: DocumentType) => {
    setEditingDocId(d.id);
    setDocNameBn(d.nameBn);
    setDocNameEn(d.nameEn);
    setDocRequired(d.isRequired);
    setDocScope(d.applicableClassIds.length === 0 ? 'all' : 'selected');
    setDocClassIds(d.applicableClassIds);
    window.setTimeout(() => {
      document.getElementById('doc-edit-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetDocForm = () => {
    setEditingDocId(null);
    setDocNameBn('');
    setDocNameEn('');
    setDocRequired(true);
    setDocScope('all');
    setDocClassIds([]);
  };

  const handleDocSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docNameBn.trim()) return;
    setSavingDoc(true);
    setActionError(null);
    try {
      const existing = sortedDocs.find((d) => d.id === editingDocId);
      const nextOrder = existing
        ? existing.order
        : sortedDocs.length > 0
          ? sortedDocs[sortedDocs.length - 1].order + 1
          : 1;
      await onSaveDocType(editingDocId, {
        nameBn: docNameBn.trim(),
        nameEn: (docNameEn.trim() || docNameBn.trim()).slice(0, FIELD_LIMITS.DOC_NAME_MAX),
        isRequired: docRequired,
        applicableClassIds: docScope === 'all' ? [] : docClassIds,
        order: nextOrder,
      });
      resetDocForm();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ডকুমেন্ট সংরক্ষণ করা যায়নি'
            : 'Failed to save document type'
      );
    } finally {
      setSavingDoc(false);
    }
  };

  const startEditClass = (c: AcademicClass) => {
    setEditingClassId(c.id);
    setClassNameBn(c.nameBn);
    setClassNameEn(c.nameEn);
    setClassLevel(c.level);
    setClassPrevious(
      String(students.filter((s) => s.classId === c.id && s.studentType === 'existing').length)
    );
    window.setTimeout(() => {
      document.getElementById('class-edit-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetClassForm = () => {
    setEditingClassId(null);
    setClassNameBn('');
    setClassNameEn('');
    setClassLevel('ebtedayee');
    setClassPrevious('0');
  };

  const handleClassSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!classNameBn.trim()) return;
    setSavingClass(true);
    setActionError(null);
    try {
      const existing = sortedClasses.find((c) => c.id === editingClassId);
      const nextOrder = existing
        ? existing.order
        : sortedClasses.length > 0
          ? sortedClasses[sortedClasses.length - 1].order + 1
          : 1;
      const verifiedExistingCount = editingClassId
        ? students.filter((s) => s.classId === editingClassId && s.studentType === 'existing').length
        : 0;
      await onSaveClass(editingClassId, {
        nameBn: classNameBn.trim(),
        nameEn: (classNameEn.trim() || classNameBn.trim()).slice(0, FIELD_LIMITS.CLASS_NAME_MAX),
        level: classLevel,
        order: nextOrder,
        targetSeats: existing?.targetSeats ?? 0,
        previousCount: verifiedExistingCount,
      });
      resetClassForm();
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'শ্রেণি সংরক্ষণ করা যায়নি'
            : 'Failed to save class'
      );
    } finally {
      setSavingClass(false);
    }
  };

  const startEditSubject = (s: ExamSubject) => {
    const full = effectiveFullMarks(s);
    const pass = effectivePassMarks(full, s.passMarks);
    setEditingSubjId(s.id);
    setSubjCode(s.code);
    setSubjNameBn(s.nameBn);
    setSubjNameEn(s.nameEn);
    setSubjWritten(String(s.writtenMarks ?? 0));
    setSubjMcq(String(s.mcqMarks ?? 0));
    setSubjOral(String(s.oralPracticalMarks ?? 0));
    setSubjFull(String(full));
    setSubjPass(String(pass));
    setSubjFormError(null);
    window.setTimeout(() => {
      document.getElementById('subject-edit-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetSubjectForm = () => {
    setEditingSubjId(null);
    setSubjCode('');
    setSubjNameBn('');
    setSubjNameEn('');
    setSubjWritten('70');
    setSubjMcq('30');
    setSubjOral('0');
    setSubjFull('100');
    setSubjPass('33');
    setSubjFormError(null);
  };

  const applySubjFullPreset = (targetFull: number) => {
    const clamped = Math.max(10, Math.min(200, Math.round(targetFull)));
    setSubjFull(String(clamped));
    setSubjWritten(String(clamped));
    setSubjMcq('0');
    setSubjOral('0');
    setSubjPass(String(Math.max(1, Math.ceil(clamped * 0.33))));
    setSubjFormError(null);
  };

  const handleSubjFullChange = (rawVal: string) => {
    setSubjFull(rawVal);
    setSubjFormError(null);
    const targetFull = parseInt(toLatinDigits(rawVal), 10);
    if (!Number.isFinite(targetFull) || targetFull < 10) return;
    const clampedFull = Math.min(200, targetFull);
    const prevW = Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0);
    const prevM = Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0);
    const prevO = Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    const prevSum = prevW + prevM + prevO;
    if (prevSum !== clampedFull) {
      setSubjWritten(String(clampedFull));
      setSubjMcq('0');
      setSubjOral('0');
    }
    const curPass = Math.max(0, parseInt(toLatinDigits(subjPass), 10) || 0);
    const prevStandardPass = Math.max(1, Math.ceil(Math.max(10, prevSum || 100) * 0.33));
    if (curPass > clampedFull || curPass === prevStandardPass || curPass === 33 || curPass === 17) {
      setSubjPass(String(Math.max(1, Math.ceil(clampedFull * 0.33))));
    }
  };

  const handleSubjPartChange = (part: 'written' | 'mcq' | 'oral', rawVal: string) => {
    setSubjFormError(null);
    const nextW = part === 'written' ? Math.max(0, parseInt(toLatinDigits(rawVal), 10) || 0) : Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0);
    const nextM = part === 'mcq' ? Math.max(0, parseInt(toLatinDigits(rawVal), 10) || 0) : Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0);
    const nextO = part === 'oral' ? Math.max(0, parseInt(toLatinDigits(rawVal), 10) || 0) : Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    if (part === 'written') setSubjWritten(rawVal);
    else if (part === 'mcq') setSubjMcq(rawVal);
    else setSubjOral(rawVal);

    const prevSum =
      Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0) +
      Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0) +
      Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    const nextSum = nextW + nextM + nextO;
    if (nextSum > 0) {
      setSubjFull(String(nextSum));
      const curPass = Math.max(0, parseInt(toLatinDigits(subjPass), 10) || 0);
      const prevStandard = Math.max(1, Math.ceil(Math.max(10, prevSum || 100) * 0.33));
      if (nextSum >= 10 && (curPass > nextSum || curPass === prevStandard || curPass === 33 || curPass === 17)) {
        setSubjPass(String(Math.max(1, Math.ceil(nextSum * 0.33))));
      }
    }
  };

  const handleSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjNameBn.trim()) return;
    let w = Math.max(0, parseInt(toLatinDigits(subjWritten), 10) || 0);
    const m = Math.max(0, parseInt(toLatinDigits(subjMcq), 10) || 0);
    const o = Math.max(0, parseInt(toLatinDigits(subjOral), 10) || 0);
    const typedFull = Math.max(0, parseInt(toLatinDigits(subjFull), 10) || 0);
    if (w + m + o <= 0 && typedFull >= 10) {
      w = typedFull;
    }
    const fullMarks = Math.max(10, w + m + o);
    const passMarks = Math.max(1, parseInt(toLatinDigits(subjPass), 10) || Math.ceil(fullMarks * 0.33));
    if (passMarks > fullMarks) {
      const msg =
        lang === 'bn'
          ? `পাস নম্বর (${formatNumber(passMarks, 'bn')}) পূর্ণমানের (${formatNumber(fullMarks, 'bn')}) বেশি হতে পারে না। পাস নম্বর ঠিক করে আবার সেভ করুন।`
          : `Pass marks (${passMarks}) cannot exceed full marks (${fullMarks}). Correct the pass marks and save again.`;
      setSubjFormError(msg);
      setActionError(msg);
      return;
    }

    setSavingSubj(true);
    setSubjFormError(null);
    setActionError(null);
    try {
      const existing = classSubjects.find((s) => s.id === editingSubjId);
      const nextOrder = existing
        ? existing.order
        : classSubjects.length > 0
          ? classSubjects[classSubjects.length - 1].order + 1
          : 1;
      await onSaveSubject(editingSubjId, {
        classId: subjClassId,
        code: subjCode.trim() || '100',
        nameBn: subjNameBn.trim(),
        nameEn: (subjNameEn.trim() || subjNameBn.trim()).slice(0, FIELD_LIMITS.SUBJECT_NAME_MAX),
        fullMarks,
        writtenMarks: w,
        mcqMarks: m,
        oralPracticalMarks: o,
        passMarks,
        order: nextOrder,
      });
      resetSubjectForm();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'বিষয় সংরক্ষণ করা যায়নি'
            : 'Failed to save subject';
      setSubjFormError(msg);
      setActionError(msg);
    } finally {
      setSavingSubj(false);
    }
  };

  const handleConfirmDelete = async (key: string, fn: () => Promise<void>) => {
    setDeletingKey(key);
    setActionError(null);
    try {
      await fn();
      setConfirmDeleteKey(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রেকর্ড মুছে ফেলা যায়নি'
            : 'Failed to delete item'
      );
    } finally {
      setDeletingKey(null);
    }
  };

  if (!canManageSubjects) {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
          <Shield className="w-8 h-8 text-slate-400 mx-auto" />
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {lang === 'bn'
                ? 'সেটিংস শুধুমাত্র অ্যাডমিনের জন্য'
                : 'Settings Are Restricted to Admins'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-2 leading-relaxed">
              {lang === 'bn'
                ? 'নতুন অ্যাডমিন বা শিক্ষক যোগ করা এবং মাদ্রাসার তথ্য বদলাতে নিজের অনুমোদিত Google / ইমেইল-পাসওয়ার্ড অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন করুন। পাসওয়ার্ড কাউকে দেবেন না।'
                : 'Sign in with your own authorized Google / email-password admin account to add staff or edit madrasa settings. Never share your password.'}
            </p>
          </div>
          <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-2.5">
            {onOpenAdminLogin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="min-h-[48px] px-5 py-2.5 text-sm font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
              >
                {lang === 'bn' ? 'অ্যাডমিন অ্যাকাউন্টে লগইন' : 'Admin Account Sign In'}
              </button>
            )}
            <PWAInstallButton lang={lang} onNotify={onNotify} />
          </div>
        </div>
        {ambiencePrefs && onUpdateAmbiencePrefs && (
          <MadrasaAppearanceCard
            prefs={ambiencePrefs}
            onChange={onUpdateAmbiencePrefs}
            lang={lang}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-6xl">
      {/* Sub-navigation Tabs */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap gap-1.5">
        {tabs
          .filter((tab) => tab.visible)
          .map((tab) => {
            const Icon = tab.icon;
            const active = section === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setSection(tab.id);
                  setConfirmDeleteKey(null);
                  setActionError(null);
                }}
                className={`min-h-[48px] inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#092C44] text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
      </div>

      {!canAdmin && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
          <p className="text-amber-900 font-medium leading-relaxed">
            {currentUserRole === 'head_teacher'
              ? lang === 'bn'
                ? 'প্রধান শিক্ষক হিসেবে আপনি শ্রেণি, বিষয়, ডকুমেন্ট তালিকা, রুটিন, শিক্ষার্থী, ফি আদায় এবং হিসাব সম্পূর্ণ পরিচালনা করতে পারেন। স্টাফ ভূমিকা ও পূর্ণ ব্যাকআপ রিস্টোর কেবল অ্যাডমিনের জন্য।'
                : 'As Head Teacher you manage classes, subjects, documents, students, fees, and daily accounts. Staff role assignment & system backups remain Admin-only.'
              : lang === 'bn'
                ? 'আপনি অর্থনৈতিক ব্যবস্থাপক হিসেবে আছেন। নতুন অ্যাডমিন/শিক্ষক যোগ করা বা দায়িত্ব বদলাতে অ্যাডমিনের নিজের Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্ট লাগবে।'
                : 'Staff role management requires an admin signed in with their own Google / email-password account.'}
          </p>
          {onOpenAdminLogin && (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="min-h-[48px] px-4 py-2 text-sm font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? 'অ্যাডমিন লগইন' : 'Admin Sign In'}
            </button>
          )}
        </div>
      )}

      {actionError && (
        <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1 hover:bg-red-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* SECTION 1: General, Hijri Offset & Mobile App Install */}
      {section === 'general' && canAdmin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
              <h2 className="font-display text-base font-bold text-slate-900">
                {lang === 'bn'
                  ? 'মাদ্রাসার তথ্য, শিক্ষাবর্ষ ও হিজরি ক্যালেন্ডার সমন্বয়'
                  : 'Madrasa Profile, Session & Hijri Calendar Offset'}
              </h2>
              {onManualSync && (
                <button
                  type="button"
                  onClick={onManualSync}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অনলাইন থেকে সিঙ্ক করুন' : 'Sync Online Data'}</span>
                </button>
              )}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setSavingProfile(true);
                setActionError(null);
                try {
                  await onUpdateProfile(
                    madrasaNameBn.trim(),
                    madrasaNameEn.trim(),
                    academicYear.trim(),
                    hijriOffsetDays
                  );
                } catch (err) {
                  setActionError(
                    err instanceof Error
                      ? err.message
                      : lang === 'bn'
                        ? 'প্রোফাইল আপডেট করা যায়নি'
                        : 'Failed to update profile'
                  );
                } finally {
                  setSavingProfile(false);
                }
              }}
              className="mt-4 space-y-4"
            >
              <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-4 text-sm text-emerald-950 leading-relaxed">
                <p className="font-bold text-base">
                  {lang === 'bn' ? 'লগইন: সবার নিজের অ্যাকাউন্ট' : 'Sign-in: everyone uses their own account'}
                </p>
                <p className="mt-1">
                  {lang === 'bn'
                    ? 'অ্যাডমিন ও শিক্ষক নিজের Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্ট দিয়ে ঢুকবেন, অভিভাবক ঢুকবেন মোবাইল + রোল দিয়ে। এখানে কারো পাসওয়ার্ড বসানো বা বদলানো যায় না; পাসওয়ার্ড ভুলে গেলে লগইন পর্দা থেকে নিজে রিসেট করুন।'
                    : 'Admins, teachers and guardians each sign in with their own Google / email-password account. Passwords are never set here; use password reset on the sign-in screen if forgotten.'}
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'মাদ্রাসার নাম (বাংলায়)' : 'Madrasa Name (Bengali)'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.MADRASA_NAME_MAX}
                  value={madrasaNameBn}
                  onChange={(e) => setMadrasaNameBn(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'মাদ্রাসার নাম (ইংরেজিতে)' : 'Madrasa Name (English)'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.MADRASA_NAME_MAX}
                  value={madrasaNameEn}
                  onChange={(e) => setMadrasaNameEn(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'চলমান শিক্ষাবর্ষ' : 'Academic Year'}
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.ACADEMIC_YEAR_MAX}
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono-tabular bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn'
                      ? 'চাঁদ দেখা অনুযায়ী আরবি তারিখ সমন্বয়'
                      : 'Hijri Moon-Sighting Adjustment'}
                  </label>
                  <select
                    value={hijriOffsetDays}
                    onChange={(e) => setHijriOffsetDays(parseInt(e.target.value, 10))}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  >
                    <option value={-1}>{lang === 'bn' ? '-১ দিন (১ দিন কম)' : '-1 Day'}</option>
                    <option value={0}>{lang === 'bn' ? '০ (স্বাভাবিক হিসাব)' : '0 (Default)'}</option>
                    <option value={1}>{lang === 'bn' ? '+১ দিন (১ দিন বেশি)' : '+1 Day'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? 'অফিসিয়াল GitHub রিপোজিটরি (শুধু দেখা যাবে, বদলানো যাবে না)'
                    : 'Official GitHub Repository (read-only)'}
                </label>
                <input
                  type="text"
                  readOnly
                  aria-readonly="true"
                  value={
                    officialGithubRepo ||
                    (lang === 'bn'
                      ? 'এই বিল্ডে অফিসিয়াল রিপো নির্ধারিত নেই'
                      : 'No official repository set in this build')
                  }
                  className="w-full min-h-[48px] px-3 py-2.5 text-sm font-mono-tabular bg-slate-100 border border-slate-200 rounded-lg text-slate-700"
                />
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
                  {lang === 'bn'
                    ? 'নিরাপত্তার জন্য আপডেট শুধু অ্যাপ তৈরির সময় নির্ধারিত অফিসিয়াল রিপো থেকেই আসবে। সেটিংস থেকে রিপো বদলে অন্য জায়গা থেকে APK/আপডেট নেওয়া যাবে না; রিপো বদলাতে হলে অ্যাপের বিল্ড/ডিপ্লয় সেটিংস বদলাতে হবে।'
                    : 'For safety, updates only come from the official repository fixed at build time. It cannot be redirected from Settings; changing it requires a build/deploy change.'}
                </p>
              </div>

              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">
                  {lang === 'bn' ? 'আজকের ক্যালেন্ডার প্রিভিউ:' : 'Live Calendar Preview:'}
                </p>
                <p className="mt-1">
                  {previewCal.gregorian.fullBn} · {previewCal.hijri.fullBn} (২৪ ঘ.:{' '}
                  {previewCal.time24})
                </p>
                <p
                  dir="rtl"
                  lang="ar"
                  className="mt-1 font-arabic text-sm font-bold text-[#0F5A38] text-right"
                >
                  {previewCal.hijri.fullArScript}
                </p>
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[48px] px-6 py-2.5 text-sm font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
              >
                {savingProfile ? '...' : t.save}
              </button>
            </form>
          </section>

          {/* Mobile App, GitHub Release Auto-Updater & Pages Card */}
          <section className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-2 rounded-lg bg-slate-100 text-[#092C44] shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-base font-bold text-slate-900 truncate">
                    {lang === 'bn'
                      ? 'GitHub আপডেট ও মোবাইল অ্যাপ'
                      : 'GitHub Updates & Mobile App'}
                  </h2>
                  <p className="text-xs text-slate-500 font-mono-tabular truncate">
                    {lang === 'bn'
                      ? `বর্তমান ভার্সন: v${APP_VERSION}`
                      : `Current Version: v${APP_VERSION}`}
                    {BUILD_DATE ? ` · ${BUILD_DATE}` : ''}
                  </p>
                </div>
              </div>
            </div>

            {(() => {
              const activeRepo = officialGithubRepo;
              const latestApkUrl = OFFICIAL_APK_DOWNLOAD_URL;
              const releasePageUrl = getOfficialReleasePageUrl(activeRepo);
              const pagesUrl = getOfficialWebAppUrl(activeRepo);
              const pagesDomain = getGithubPagesDomain(activeRepo);
              const fullShareText = buildAppShareMessage({
                lang,
                madrasaName: lang === 'bn' ? madrasaNameBn : madrasaNameEn || madrasaNameBn,
                appUrl: pagesUrl,
                apkUrl: latestApkUrl,
              });
              const shareWaUrl = `https://wa.me/?text=${encodeURIComponent(fullShareText)}`;

              return (
                <div className="space-y-3">
                  {/* Primary user-facing APK download & share actions */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900">
                          {releaseInfo?.hasNewerBuild
                            ? lang === 'bn'
                              ? `নতুন আপডেট প্রস্তুত — v${releaseInfo.version}`
                              : `New Update Ready — v${releaseInfo.version}`
                            : releaseInfo
                              ? lang === 'bn'
                                ? `সর্বশেষ রিলিজ — v${releaseInfo.version}`
                                : `Latest Release — v${releaseInfo.version}`
                              : lang === 'bn'
                                ? 'সরাসরি Android অ্যাপ ডাউনলোড ও শেয়ার'
                                : 'Direct Android App Download & Share'}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                          {lang === 'bn'
                            ? `ইনস্টল করা ভার্সন: v${APP_VERSION}`
                            : `Installed version: v${APP_VERSION}`}
                          {releaseInfo?.version ? ` · Latest: v${releaseInfo.version}` : ''}
                        </p>
                      </div>
                      {onCheckForUpdate && (
                        <button
                          type="button"
                          disabled={checkingUpdate}
                          onClick={() => void onCheckForUpdate()}
                          className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <RefreshCw
                            className={`w-3.5 h-3.5 ${checkingUpdate ? 'animate-spin' : ''}`}
                          />
                          <span>{lang === 'bn' ? 'আপডেট চেক' : 'Check Update'}</span>
                        </button>
                      )}
                    </div>

                    {liveWebUpdate?.hasNewerWebBuild && onApplyLiveWebUpdate && (
                      <button
                        type="button"
                        onClick={() => void onApplyLiveWebUpdate()}
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer whitespace-nowrap"
                      >
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>
                          {lang === 'bn'
                            ? `নতুন ওয়েব আপডেট (v${liveWebUpdate.version}) এখনই সিঙ্ক করুন`
                            : `Sync Live Web Update (v${liveWebUpdate.version})`}
                        </span>
                      </button>
                    )}

                    <div className="space-y-2">
                      <a
                        href={OFFICIAL_APK_DOWNLOAD_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          const startingText =
                            lang === 'bn' ? 'ডাউনলোড শুরু হচ্ছে…' : 'Starting download…';
                          setApkDownloadNotice(startingText);
                          void triggerOfficialApkDownload(lang, (msg) => {
                            setApkDownloadNotice(msg);
                            onNotify?.(msg);
                          });
                          window.setTimeout(() => {
                            setApkDownloadNotice((prev) =>
                              prev === startingText ? null : prev
                            );
                          }, 6000);
                        }}
                        className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] whitespace-nowrap cursor-pointer"
                      >
                        <Download className="w-4 h-4 shrink-0" />
                        <span>
                          {releaseInfo?.hasNewerBuild
                            ? lang === 'bn'
                              ? `নতুন .APK (v${releaseInfo.version}) সরাসরি ডাউনলোড`
                              : `Direct Download .APK (v${releaseInfo.version})`
                            : lang === 'bn'
                              ? 'সর্বশেষ Android .APK সরাসরি ডাউনলোড'
                              : 'Direct Download Latest Android .APK'}
                        </span>
                      </a>
                      {apkDownloadNotice && (
                        <div
                          role="status"
                          aria-live="polite"
                          className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-900"
                        >
                          {apkDownloadNotice}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={releaseInfo?.releasePageUrl || releasePageUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          void openExternalLink(releaseInfo?.releasePageUrl || releasePageUrl);
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'bn' ? 'রিলিজ নোট দেখুন' : 'Release Notes'}</span>
                      </a>
                      <a
                        href={shareWaUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={(e) => {
                          e.preventDefault();
                          void openExternalLink(shareWaUrl);
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#136F46] bg-white border border-emerald-300 rounded-lg hover:bg-emerald-50 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Share2 className="w-3.5 h-3.5 shrink-0" />
                        <span>{lang === 'bn' ? 'WhatsApp-এ অ্যাপ শেয়ার' : 'Share on WhatsApp'}</span>
                      </a>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(fullShareText);
                            setCopiedShareMsg(true);
                            window.setTimeout(() => setCopiedShareMsg(false), 2000);
                          } catch {
                            // ignore
                          }
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {copiedShareMsg ? (
                          <Check className="w-3.5 h-3.5 text-[#136F46] shrink-0" />
                        ) : (
                          <Copy className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span>
                          {copiedShareMsg
                            ? lang === 'bn'
                              ? 'বার্তা কপি হয়েছে'
                              : 'Message Copied'
                            : lang === 'bn'
                              ? 'শেয়ার বার্তা কপি'
                              : 'Copy Share Guide'}
                        </span>
                      </button>
                    </div>
                  </div>

                  {/* Collapsible technical/developer details (repo, commit, domain) */}
                  <div className="border-t border-slate-200 pt-2">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedUpdate((prev) => !prev)}
                      className="w-full min-h-[38px] flex items-center justify-between gap-2 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                    >
                      <span>
                        {lang === 'bn'
                          ? 'অ্যাডভান্সড তথ্য ও ডোমেইন সেটআপ (অ্যাডমিন)'
                          : 'Advanced Info & Domain Setup (Admin)'}
                      </span>
                      {showAdvancedUpdate ? (
                        <ChevronUp className="w-4 h-4 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 shrink-0" />
                      )}
                    </button>

                    {showAdvancedUpdate && (
                      <div className="mt-2 space-y-2.5 text-xs text-slate-700">
                        <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                            <GitBranch className="w-3.5 h-3.5 text-[#092C44] shrink-0" />
                            <span className="truncate font-mono">
                              {activeRepo || (lang === 'bn' ? 'রিপো যুক্ত নেই' : 'Repo not set')}
                            </span>
                          </div>
                          {commitInfo && (
                            <div className="flex items-center justify-between gap-2 pt-1">
                              <span className="font-mono text-slate-600 truncate">
                                #{commitInfo.shortSha} · {commitInfo.message}
                              </span>
                              {commitInfo.hasNewerCommit && onMarkCommitSeen && (
                                <button
                                  type="button"
                                  onClick={() => onMarkCommitSeen(commitInfo.sha)}
                                  className="text-xs font-semibold text-[#136F46] underline cursor-pointer shrink-0"
                                >
                                  {lang === 'bn' ? 'দেখা হয়েছে' : 'Mark Seen'}
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {activeRepo && (
                          <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-2 text-amber-950">
                            <p className="font-semibold">
                              {lang === 'bn'
                                ? 'GitHub Pages লাইভ ওয়েব ও Google লগইন ডোমেইন:'
                                : 'GitHub Pages Live Web & Google Login Domain:'}
                            </p>
                            <div className="flex items-center justify-between gap-2 bg-white border border-amber-200 rounded px-2.5 py-1.5">
                              <span className="font-mono-tabular truncate text-slate-700">
                                {pagesDomain}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(pagesDomain);
                                    setCopiedDomain(true);
                                    setTimeout(() => setCopiedDomain(false), 2000);
                                  } catch {
                                    // ignore
                                  }
                                }}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#092C44] shrink-0 cursor-pointer"
                              >
                                {copiedDomain ? (
                                  <Check className="w-3 h-3 text-emerald-700" />
                                ) : (
                                  <Copy className="w-3 h-3" />
                                )}
                                <span>{copiedDomain ? (lang === 'bn' ? 'কপি' : 'Copied') : (lang === 'bn' ? 'কপি' : 'Copy')}</span>
                              </button>
                            </div>
                            <p className="leading-relaxed text-amber-900">
                              {lang === 'bn'
                                ? 'Firebase Console → Authentication → Authorized domains-এ উপরের ডোমেইনটি যোগ করলে Google লগইন কাজ করবে।'
                                : 'Add the domain above to Firebase Authorized Domains so Google sign-in works on live web.'}
                            </p>
                            <a
                              href={pagesUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-[#092C44] underline break-all"
                            >
                              <ExternalLink className="w-3 h-3 shrink-0" />
                              <span>{pagesUrl}</span>
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            <div className="pt-1 flex flex-wrap items-center gap-2">
              <PWAInstallButton lang={lang} onNotify={onNotify} />
              {onOpenAndroidGuide && (
                <button
                  type="button"
                  onClick={onOpenAndroidGuide}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'APK ও GitHub গাইড' : 'APK & GitHub Guide'}</span>
                </button>
              )}
            </div>

            <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3.5 text-xs text-emerald-950 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold flex items-center gap-1.5 text-emerald-900">
                  <Shield className="w-4 h-4 text-[#136F46] shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'আপডেট সুরক্ষা ও লাইভ প্রমাণ যাচাই'
                      : 'Update Safety & Live Proof Check'}
                  </span>
                </p>
                <button
                  type="button"
                  disabled={runningSelfCheck}
                  onClick={async () => {
                    const activeRepo = normalizeGithubRepo(
                      BUILT_GITHUB_REPO ||
                        getRememberedGithubRepo() ||
                        inferGithubRepoFromLocation()
                    );
                    setRunningSelfCheck(true);
                    try {
                      const report = await runUpdateSafetySelfCheck(activeRepo);
                      setSelfCheckReport(report);
                    } finally {
                      setRunningSelfCheck(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-bold text-white bg-[#136F46] rounded-md hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
                >
                  <CheckCircle2 className={`w-3.5 h-3.5 ${runningSelfCheck ? 'animate-pulse' : ''}`} />
                  <span>
                    {runningSelfCheck
                      ? lang === 'bn'
                        ? 'যাচাই চলছে...'
                        : 'Verifying...'
                      : lang === 'bn'
                        ? 'প্রমাণ যাচাই করুন'
                        : 'Verify Proof'}
                  </span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                <div className="bg-white border border-emerald-200/80 rounded px-2.5 py-1.5">
                  <span className="text-slate-500">Package ID: </span>
                  <span className="font-mono-tabular font-semibold text-slate-900">{APP_ID}</span>
                </div>
                <div className="bg-white border border-emerald-200/80 rounded px-2.5 py-1.5">
                  <span className="text-slate-500">
                    {lang === 'bn' ? 'সাইনিং ও ভার্সন গার্ড: ' : 'Signing & Version Guard: '}
                  </span>
                  <span className="font-semibold text-[#136F46]">
                    {lang === 'bn' ? 'স্থায়ী কী + মনোটনিক কোড' : 'Persistent Key + Monotonic'}
                  </span>
                </div>
                {(BUILT_GIT_SHA || BUILT_CERT_SHA256) && (
                  <div className="sm:col-span-2 bg-white border border-emerald-200/80 rounded px-2.5 py-1.5 font-mono-tabular truncate">
                    {BUILT_GIT_SHA ? `Commit: ${BUILT_GIT_SHA.slice(0, 7)} ` : ''}
                    {BUILT_CERT_SHA256 ? `· Cert: ${BUILT_CERT_SHA256.slice(0, 16)}...` : ''}
                  </div>
                )}
              </div>

              {selfCheckReport && (
                <div className="bg-white border border-emerald-200 rounded-lg p-2.5 space-y-1.5 text-xs text-slate-700">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {lang === 'bn' ? '১. অভিন্ন Package ID লক:' : '1. Unified Package ID Lock:'}
                    </span>
                    <span className="font-bold text-[#136F46] font-mono-tabular">
                      PASS ({selfCheckReport.packageId})
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {lang === 'bn' ? '২. GitHub APK রিলিজ ও সাইনিং:' : '2. GitHub APK Release & Sign:'}
                    </span>
                    <span
                      className={`font-bold font-mono-tabular ${
                        selfCheckReport.releaseCheck.ok ? 'text-[#136F46]' : 'text-amber-700'
                      }`}
                    >
                      {selfCheckReport.releaseCheck.ok
                        ? `PASS (${selfCheckReport.releaseCheck.tagName}${
                            selfCheckReport.releaseCheck.releaseVersionCode
                              ? ` · code ${selfCheckReport.releaseCheck.releaseVersionCode}`
                              : ''
                          })`
                        : lang === 'bn'
                          ? 'প্রথম রিলিজ অপেক্ষমাণ'
                          : 'Awaiting first release'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {lang === 'bn' ? '৩. ওয়েব অটো-সিঙ্ক (OTA):' : '3. Live Web OTA Sync:'}
                    </span>
                    <span
                      className={`font-bold font-mono-tabular ${
                        selfCheckReport.pagesCheck.ok ? 'text-[#136F46]' : 'text-amber-700'
                      }`}
                    >
                      {selfCheckReport.pagesCheck.ok
                        ? `PASS (v${selfCheckReport.pagesCheck.version}${
                            selfCheckReport.pagesCheck.gitSha
                              ? ` · ${selfCheckReport.pagesCheck.gitSha}`
                              : ''
                          })`
                        : lang === 'bn'
                          ? 'Pages চালু হলে সক্রিয় হবে'
                          : 'Ready once Pages enabled'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">
                      {lang === 'bn' ? '৪. ক্লিন ক্যাশ রিলোড গার্ড:' : '4. Clean Cache Reload Guard:'}
                    </span>
                    <span className="font-bold text-[#136F46] font-mono-tabular">
                      {selfCheckReport.cacheCleanReady ? 'PASS' : 'N/A'}
                    </span>
                  </div>
                </div>
              )}

              <p className="leading-relaxed text-emerald-900">
                {lang === 'bn'
                  ? 'স্থায়ী রিলিজ কীস্টোর (release-keystore.enc), মনোটনিক VersionCode এবং বিল্ড-পরবর্তী apksigner ও aapt2 যাচাই যুক্ত থাকায় ভবিষ্যতের কোনো অ্যাপ আপডেটে প্যাকেজ বা ভার্সন কনফ্লিক্ট হবে না।'
                  : 'With a permanent release keystore, monotonic versionCode, and post-build apksigner/aapt2 checks, future app updates install smoothly without package or version conflicts.'}
              </p>
            </div>
          </section>

          {/* Notifications & Persistent Offline Storage Guard */}
          {(onEnableNotificationsAndStorage || storageHealth) && (
            <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-emerald-50 text-[#136F46] shrink-0">
                    <Bell className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="font-display text-base font-bold text-slate-900">
                        {lang === 'bn'
                          ? 'নোটিফিকেশন ও অফলাইন স্টোরেজ সুরক্ষা'
                          : 'Notifications & Offline Storage Guard'}
                      </h2>
                      <span
                        className={`text-xs font-bold px-2 py-0.5 rounded-md border ${
                          notificationPermission === 'granted' && storageHealth?.persisted
                            ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        {notificationPermission === 'granted' && storageHealth?.persisted
                          ? lang === 'bn'
                            ? 'সুরক্ষিত ও চালু'
                            : 'Active & Protected'
                          : lang === 'bn'
                            ? 'অনুমতি প্রয়োজন'
                            : 'Setup Recommended'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lang === 'bn'
                        ? 'নোটিশ, ছুটি, জরুরি ব্যাকআপ ও অ্যাপ আপডেটের নোটিফিকেশন চালু রাখুন এবং ডিভাইসের অফলাইন ডেটা সুরক্ষিত রাখুন।'
                        : 'Enable device alerts for notices, holidays, backups, and keep offline storage persisted.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {onEnableNotificationsAndStorage && (
                    <button
                      type="button"
                      onClick={() => void onEnableNotificationsAndStorage()}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
                    >
                      <Bell className="w-3.5 h-3.5 text-[#E5A913]" />
                      <span>
                        {lang === 'bn'
                          ? 'নোটিফিকেশন ও স্টোরেজ অন করুন'
                          : 'Enable Alerts & Storage'}
                      </span>
                    </button>
                  )}
                  {onTestNotification && notificationPermission === 'granted' && (
                    <button
                      type="button"
                      onClick={() => void onTestNotification()}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'টেস্ট অ্যালার্ট' : 'Test Alert'}</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                {/* Notification Toggles */}
                <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                    <span className="font-bold text-slate-900">
                      {lang === 'bn' ? 'সিস্টেম ও অফিস অ্যালার্ট' : 'Alert Categories'}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {notificationPermission === 'granted'
                        ? lang === 'bn'
                          ? 'ব্রাউজার অনুমতি: চালু'
                          : 'Permission: Granted'
                        : notificationPermission === 'denied'
                          ? lang === 'bn'
                            ? 'ব্রাউজার থেকে ব্লক করা'
                            : 'Blocked in browser'
                          : notificationPermission === 'unsupported'
                            ? lang === 'bn'
                              ? 'ইন-অ্যাপ সতর্কতা চালু'
                              : 'In-app alerts active'
                            : lang === 'bn'
                              ? 'অনুমতি বাকি'
                              : 'Not requested'}
                    </span>
                  </div>

                  {notificationPrefs && onUpdateNotificationPrefs && (
                    <div className="space-y-2">
                      {(
                        [
                          {
                            key: 'noticesAndHolidays',
                            bn: 'নতুন নোটিশ ও সরকারি/মাদ্রাসার ছুটির অ্যালার্ট',
                            en: 'Notices & Upcoming Holidays',
                          },
                          {
                            key: 'storageAndBackup',
                            bn: 'স্টোরেজ কোটা ও জরুরি ডেটা ব্যাকআপ সতর্কতা',
                            en: 'Storage Quota & Emergency Backup Alerts',
                          },
                          {
                            key: 'feesAndDocs',
                            bn: 'বাকি ডকুমেন্ট ও ফি সংক্রান্ত অফিস অনুস্মারক',
                            en: 'Missing Document & Office Reminders',
                          },
                          {
                            key: 'appUpdates',
                            bn: 'GitHub ওয়েব ও APK আপডেট নোটিফিকেশন',
                            en: 'GitHub Web & APK Update Alerts',
                          },
                        ] as const
                      ).map((row) => (
                        <label
                          key={row.key}
                          className="flex items-center justify-between gap-3 py-1 cursor-pointer"
                        >
                          <span className="text-slate-700 font-medium">
                            {lang === 'bn' ? row.bn : row.en}
                          </span>
                          <input
                            type="checkbox"
                            checked={notificationPrefs[row.key]}
                            onChange={(e) =>
                              onUpdateNotificationPrefs({
                                ...notificationPrefs,
                                [row.key]: e.target.checked,
                              })
                            }
                            className="w-4 h-4 rounded border-slate-300 text-[#092C44]"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* Offline Storage Health Card */}
                <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                      <HardDrive className="w-4 h-4 text-[#092C44]" />
                      <span>
                        {lang === 'bn'
                          ? 'ডিভাইস স্টোরেজ ও অফলাইন ক্যাশ'
                          : 'Device Storage & Offline Cache'}
                      </span>
                    </span>
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded border ${
                        storageHealth?.persisted
                          ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {storageHealth?.persisted
                        ? lang === 'bn'
                          ? 'স্থায়ী স্টোরেজ সক্রিয়'
                          : 'Persistent Storage On'
                        : lang === 'bn'
                          ? 'অস্থায়ী ক্যাশ'
                          : 'Temporary Cache'}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-mono-tabular text-slate-600">
                      <span>
                        {lang === 'bn' ? 'ব্যবহৃত:' : 'Used:'}{' '}
                        <strong className="text-slate-900">
                          {storageHealth?.usageLabel || '—'}
                        </strong>
                      </span>
                      <span>
                        {lang === 'bn' ? 'মোট কোটা:' : 'Quota:'}{' '}
                        <strong className="text-slate-900">
                          {storageHealth?.quotaLabel || '—'}
                        </strong>{' '}
                        ({formatNumber(storageHealth?.usagePercent ?? 0, lang)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          storageHealth?.isLowStorageWarning
                            ? 'bg-red-600'
                            : 'bg-[#136F46]'
                        }`}
                        style={{
                          width: `${Math.max(4, Math.min(100, storageHealth?.usagePercent ?? 0))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {storageHealth?.isLowStorageWarning
                      ? lang === 'bn'
                        ? 'সতর্কতা: ডিভাইস স্টোরেজের ৭৫%-এর বেশি পূর্ণ হয়েছে। দয়া করে JSON ব্যাকআপ ডাউনলোড করে রাখুন।'
                        : 'Warning: Storage usage is above 75%. Download a full JSON backup now.'
                      : lang === 'bn'
                        ? 'স্থায়ী স্টোরেজ সক্রিয় থাকলে ইন্টারনেট ছাড়াই আপনার অফলাইন ক্যাশ নিরাপদে সংরক্ষিত থাকে।'
                        : 'Persistent storage protects cached offline records from automatic browser eviction.'}
                  </p>
                </div>
              </div>
            </section>
          )}

          {/* Complete Workspace Data Backup & Emergency Restore — admin only */}
          {canAdmin && (onDownloadFullBackup || onRestoreFullBackup) && (
            <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-[#092C44]/10 text-[#092C44] shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
                      {lang === 'bn'
                        ? 'সম্পূর্ণ ডেটা ব্যাকআপ ও রিস্টোর — শুধু অ্যাডমিন'
                        : 'Complete Data Backup & Restore — Admin Only'}
                    </h2>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                      {lang === 'bn'
                        ? 'শিক্ষার্থী, বেতন-ফি রসিদ, পরীক্ষার রেজাল্ট, রুটিন, ছুটি ও লগের ব্যাকআপ ফাইল (.json) ডাউনলোড ও পুনরুদ্ধার করুন। এই ফাইলে শিক্ষার্থীদের ব্যক্তিগত তথ্য থাকে—নিরাপদ জায়গায় রাখুন, সবার কাছে পাঠাবেন না।'
                        : 'Download or restore a JSON snapshot of students, receipts, results, routine, holidays and logs. It contains personal student data — store it safely and do not share it widely.'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 shrink-0 items-center">
                  <input
                    type="password"
                    value={backupPassword}
                    onChange={(e) => setBackupPassword(e.target.value)}
                    placeholder={lang === 'bn' ? 'ব্যাকআপের পাসওয়ার্ড (ঐচ্ছিক, ৬+ অক্ষর)' : 'Backup password (optional, 6+ chars)'}
                    className="min-h-[48px] rounded-xl border border-slate-300 px-3 text-sm"
                    autoComplete="new-password"
                  />
                  {onDownloadFullBackup && (
                    <button
                      type="button"
                      onClick={() => void onDownloadFullBackup(backupPassword.trim() || undefined)}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] shrink-0 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {lang === 'bn'
                          ? (backupPassword.trim() ? 'পাসওয়ার্ড-তালা ব্যাকআপ ডাউনলোড' : 'সম্পূর্ণ ব্যাকআপ ডাউনলোড (.json)')
                          : 'Download Full Backup (.json)'}
                      </span>
                    </button>
                  )}
                  {onDownloadV2Backup && (
                    <button
                      type="button"
                      onClick={onDownloadV2Backup}
                      className="min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 shrink-0 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {lang === 'bn'
                          ? 'লগ ও ২.০০ ব্যাকআপ (.json)'
                          : 'Logs & v2.00 Backup'}
                      </span>
                    </button>
                  )}
                </div>
              </div>

              {backupPassword.trim().length > 0 && (
                <div className="bg-red-50 border border-red-300 rounded-xl p-3 text-xs sm:text-sm text-red-950 font-semibold flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                  <span>
                    {lang === 'bn'
                      ? 'সতর্কতা: ব্যাকআপের পাসওয়ার্ড ভুলে গেলে কোনোভাবেই উদ্ধার করা যাবে না। ডাউনলোডের পর পাসওয়ার্ডটি নিরাপদ জায়গায় লিখে রাখুন।'
                      : 'Warning: A forgotten backup password cannot be recovered. Write it down safely before storing the file.'}
                  </span>
                </div>
              )}

              <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 text-sm text-amber-950 leading-relaxed flex items-start gap-2.5">
                <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <p>
                  <strong>
                    {lang === 'bn' ? 'লগইন তথ্য ব্যাকআপে থাকে না। ' : 'Login credentials are not in the backup. '}
                  </strong>
                  {lang === 'bn'
                    ? 'নিরাপত্তার জন্য ব্যাকআপ ফাইলে কারো পাসওয়ার্ড, credential বা PIN hash রাখা হয় না। তাই রিস্টোর করলেও লগইন ফিরে আসবে না—অ্যাডমিন ও শিক্ষককে নিজের Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্ট দিয়ে, অভিভাবককে মোবাইল + রোল দিয়ে আবার ঢুকতে হবে, আর দায়িত্ব (role) অ্যাডমিনকে যাচাই করে দিতে হবে।'
                    : 'For safety, the backup file contains no passwords, credentials or PIN hashes. Restoring it does not restore sign-in access — everyone signs in again with their own Google / email-password account, and an admin re-checks roles.'}
                </p>
              </div>


              {onBackfillStudentDirectory && (
                <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <p className="text-sm text-emerald-950 leading-relaxed">
                    <strong>{lang === 'bn' ? 'শিক্ষকদের নিরাপদ তালিকা ও বছরভিত্তিক ইতিহাস: ' : 'Teacher-safe student directory: '}</strong>
                    {lang === 'bn'
                      ? 'সব শিক্ষক সব শ্রেণির মৌলিক শিক্ষার্থী তালিকা দেখতে পারবেন, কিন্তু অভিভাবকের মোবাইল, ঠিকানা বা জন্ম নিবন্ধন দেখতে পারবেন না। পুরোনো শিক্ষার্থীদের জন্য একবার এই তালিকা, ইতিহাস ও অভিভাবকের মোবাইল+রোল login তৈরি/হালনাগাদ করুন; বারবার চালালেও duplicate হবে না।'
                      : 'Teachers can view the basic roster for every class without guardian phone, address, or birth-registration details. Run this once for existing students.'}
                  </p>
                  <button
                    type="button"
                    disabled={backfillingDirectory}
                    onClick={async () => {
                      setBackfillingDirectory(true);
                      try { await onBackfillStudentDirectory(); } finally { setBackfillingDirectory(false); }
                    }}
                    className="min-h-[48px] shrink-0 px-4 py-2.5 text-sm font-bold text-white bg-[#092C44] rounded-xl disabled:opacity-60 cursor-pointer"
                  >
                    {backfillingDirectory
                      ? (lang === 'bn' ? 'তৈরি হচ্ছে…' : 'Preparing…')
                      : (lang === 'bn' ? 'তালিকা ও ইতিহাস তৈরি করুন' : 'Prepare / refresh directory')}
                  </button>
                </div>
              )}

              {/* Health Banner + Snapshot Stats */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <div className="lg:col-span-6 space-y-3">
                  <div
                    className={`rounded-xl border p-3.5 text-xs flex items-start gap-2.5 ${
                      backupHealth?.isEmergencyDue
                        ? 'bg-red-50 border-red-200 text-red-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    {backupHealth?.isEmergencyDue ? (
                      <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                    ) : (
                      <Check className="w-4 h-4 text-[#136F46] shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="font-bold">
                        {backupHealth?.lastBackupAt
                          ? lang === 'bn'
                            ? `সর্বশেষ ব্যাকআপ: ${new Date(backupHealth.lastBackupAt).toLocaleString('bn-BD')}`
                            : `Last Backup: ${new Date(backupHealth.lastBackupAt).toLocaleString()}`
                          : lang === 'bn'
                            ? 'সতর্কতা: এই ডিভাইসে এখনো কোনো পূর্ণ ব্যাকআপ ডাউনলোড হয়নি!'
                            : 'Warning: No full backup downloaded on this device yet!'}
                      </p>
                      <p className="text-xs opacity-90">
                        {backupHealth?.isEmergencyDue
                          ? lang === 'bn'
                            ? 'সপ্তাহে অন্তত ১ বার ডাউনলোড করা পূর্ণ ব্যাকআপ আপনার পিসিতে বা ড্রাইভে নিরাপদ রাখুন।'
                            : 'Download a full backup regularly and keep it safe on Google Drive or PC.'
                          : lang === 'bn'
                            ? 'আপনার ব্যাকআপ হালনাগাদ রয়েছে। প্রয়োজনে যেকোনো সময় নতুন কপি ডাউনলোড করতে পারেন।'
                            : 'Your local backup checkpoint is up to date.'}
                      </p>
                    </div>
                  </div>

                  {backupCounts && (
                    <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 border border-slate-200 rounded-xl p-3">
                      <div>
                        <p className="text-xs text-slate-500">
                          {lang === 'bn' ? 'শিক্ষার্থী' : 'Students'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#092C44]">
                          {formatNumber(backupCounts.students, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">
                          {lang === 'bn' ? 'বেতন রসিদ' : 'Receipts'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#136F46]">
                          {formatNumber(backupCounts.feePayments, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">
                          {lang === 'bn' ? 'পরীক্ষার রেজাল্ট' : 'Results'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#092C44]">
                          {formatNumber(backupCounts.examResults, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">
                          {lang === 'bn' ? 'আয়-ব্যয়' : 'Accounts'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#092C44]">
                          {formatNumber(backupCounts.accountEntries ?? 0, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">
                          {lang === 'bn' ? 'বার্তা' : 'Messages'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#136F46]">
                          {formatNumber(backupCounts.guardianMessages ?? 0, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">
                          {lang === 'bn' ? 'রুটিন' : 'Routines'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#092C44]">
                          {formatNumber(backupCounts.routines, lang)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Safe JSON Restore Box */}
                {onRestoreFullBackup && (
                  <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm sm:text-base font-bold text-slate-900">
                        {lang === 'bn'
                          ? 'পূর্বের ব্যাকআপ ফাইল থেকে পুনরুদ্ধার (Restore)'
                          : 'Restore from Saved Backup File (.json)'}
                      </p>
                      <input
                        type="password"
                        value={restorePassword}
                        onChange={(e) => setRestorePassword(e.target.value)}
                        placeholder={lang === 'bn' ? 'তালা থাকলে পাসওয়ার্ড' : 'Password if locked'}
                        className="min-h-[48px] rounded-lg border border-slate-300 px-3 text-sm"
                        autoComplete="current-password"
                      />
                      <label className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'ফাইল নির্বাচন (.json)' : 'Select JSON File'}</span>
                        <input
                          type="file"
                          accept=".json,application/json"
                          className="hidden"
                          onChange={async (e) => {
                            const file = e.target.files?.[0];
                            e.target.value = '';
                            if (!file) return;
                            setActionError(null);
                            setRestoreResultMsg(null);
                            setRestoreAcknowledged(false);
                            try {
                              const rawText = await file.text();
                              const text = isEncryptedBackupText(rawText)
                                ? await decryptBackupText(rawText, restorePassword.trim())
                                : rawText;
                              const parsed = parseFullWorkspaceBackup(text);
                              setPendingRestore({ fileName: file.name, backup: parsed });
                            } catch (err) {
                              setPendingRestore(null);
                              setRestoreAcknowledged(false);
                              setActionError(
                                err instanceof Error
                                  ? err.message
                                  : lang === 'bn'
                                    ? 'ব্যাকআপ ফাইল পড়া যায়নি'
                                    : 'Failed to read backup file'
                              );
                            }
                          }}
                        />
                      </label>
                    </div>

                    {pendingRestore ? (
                      <div className="bg-white border-2 border-amber-300 rounded-lg p-4 space-y-3 text-sm">
                        <p className="font-bold text-base text-slate-900">
                          {lang === 'bn' ? 'রিস্টোরের আগে ভালো করে মিলিয়ে দেখুন:' : 'Check carefully before restoring:'}{' '}
                          <span className="font-mono text-[#092C44] break-all">{pendingRestore.fileName}</span>
                        </p>
                        {(pendingRestore.backup.exportedAt || pendingRestore.backup.workspaceId) && (
                          <p className="text-sm text-slate-600 break-all">
                            {pendingRestore.backup.exportedAt
                              ? lang === 'bn'
                                ? `ব্যাকআপ তৈরির সময়: ${pendingRestore.backup.exportedAt}`
                                : `Exported at: ${pendingRestore.backup.exportedAt}`
                              : ''}
                            {pendingRestore.backup.workspaceId
                              ? ` · ${lang === 'bn' ? 'ওয়ার্কস্পেস' : 'Workspace'}: ${pendingRestore.backup.workspaceId}`
                              : ''}
                          </p>
                        )}
                        <div className="overflow-x-auto">
                          <table className="w-full text-sm">
                            <thead>
                              <tr className="text-left text-slate-500 border-b border-slate-200">
                                <th className="py-1.5 pr-2 font-semibold">{lang === 'bn' ? 'তথ্য' : 'Data'}</th>
                                <th className="py-1.5 pr-2 font-semibold">{lang === 'bn' ? 'এখন আছে' : 'Current'}</th>
                                <th className="py-1.5 font-semibold">{lang === 'bn' ? 'ব্যাকআপ ফাইলে' : 'In backup'}</th>
                              </tr>
                            </thead>
                            <tbody className="font-mono-tabular">
                              {(
                                [
                                  [lang === 'bn' ? 'শ্রেণি' : 'Classes', backupCounts?.classes ?? classes.length, pendingRestore.backup.classes.length],
                                  [lang === 'bn' ? 'শিক্ষার্থী' : 'Students', backupCounts?.students ?? students.length, pendingRestore.backup.students.length],
                                  [lang === 'bn' ? 'বেতন রসিদ' : 'Receipts', backupCounts?.feePayments, pendingRestore.backup.feePayments.length],
                                  [lang === 'bn' ? 'পরীক্ষার রেজাল্ট' : 'Results', backupCounts?.examResults, pendingRestore.backup.examResults.length],
                                  [lang === 'bn' ? 'রুটিন' : 'Routines', backupCounts?.routines, pendingRestore.backup.routines.length],
                                ] as Array<[string, number | undefined, number]>
                              ).map(([label, current, incoming]) => (
                                <tr key={label} className="border-b border-slate-100 last:border-0">
                                  <td className="py-1.5 pr-2 font-sans font-medium text-slate-800">{label}</td>
                                  <td className="py-1.5 pr-2">{current === undefined ? '—' : formatNumber(current, lang)}</td>
                                  <td className={`py-1.5 font-bold ${current !== undefined && incoming < current ? 'text-red-700' : 'text-[#092C44]'}`}>
                                    {formatNumber(incoming, lang)}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                        <p className="text-sm text-red-800 bg-red-50 border border-red-200 rounded-lg p-3 leading-relaxed">
                          {lang === 'bn'
                            ? 'সতর্কতা: রিস্টোর করলে বর্তমান তথ্যের ওপর ব্যাকআপের তথ্য বসতে পারে এবং নতুন তথ্য হারাতে পারে। আগে এখনকার একটি ব্যাকআপ ডাউনলোড করে রাখুন। সংখ্যা কম দেখালে বা ফাইলটি চেনা না হলে বাতিল করুন।'
                            : 'Warning: restoring can overwrite current data and newer records may be lost. Download a fresh backup first. Cancel if counts drop unexpectedly or you do not recognise this file.'}
                        </p>
                        <label className="flex items-start gap-3 min-h-[48px] cursor-pointer text-sm font-medium text-slate-800 leading-relaxed">
                          <input
                            type="checkbox"
                            checked={restoreAcknowledged}
                            onChange={(e) => setRestoreAcknowledged(e.target.checked)}
                            className="w-5 h-5 mt-0.5 shrink-0 rounded border-slate-300 text-[#092C44]"
                          />
                          <span>
                            {lang === 'bn'
                              ? 'আমি সংখ্যাগুলো মিলিয়ে দেখেছি, এখনকার ব্যাকআপ রেখেছি এবং বুঝেছি যে লগইন তথ্য এই ফাইলে নেই।'
                              : 'I checked the counts, saved a current backup, and understand login credentials are not in this file.'}
                          </span>
                        </label>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={restoringBackup || !restoreAcknowledged}
                            onClick={async () => {
                              setRestoringBackup(true);
                              setActionError(null);
                              try {
                                const total = await onRestoreFullBackup(pendingRestore.backup);
                                setRestoreResultMsg(
                                  lang === 'bn'
                                    ? `মোট ${formatNumber(total, 'bn')}টি রেকর্ড ব্যাকআপ থেকে রিস্টোর সম্পন্ন হয়েছে। এখন সবাই নিজের অ্যাকাউন্টে লগইন করে দায়িত্ব যাচাই করুন।`
                                    : `Restored ${total} records. Everyone should sign in with their own account and an admin should re-check roles.`
                                );
                                setPendingRestore(null);
                                setRestoreAcknowledged(false);
                              } catch (err) {
                                setActionError(
                                  err instanceof Error
                                    ? err.message
                                    : lang === 'bn'
                                      ? 'রিস্টোর করতে সমস্যা হয়েছে'
                                      : 'Failed to restore backup'
                                );
                              } finally {
                                setRestoringBackup(false);
                              }
                            }}
                            className="min-h-[48px] px-4 py-2.5 text-sm font-bold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                          >
                            {restoringBackup
                              ? '...'
                              : lang === 'bn'
                                ? 'বুঝে নিশ্চিত করে রিস্টোর করুন'
                                : 'Confirm & Restore'}
                          </button>
                          <button
                            type="button"
                            disabled={restoringBackup}
                            onClick={() => {
                              setPendingRestore(null);
                              setRestoreAcknowledged(false);
                            }}
                            className="min-h-[48px] px-4 py-2.5 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-sm text-slate-600 leading-relaxed">
                        {lang === 'bn'
                          ? 'ফাইল বাছাই করলেই রিস্টোর হবে না—আগে এখনকার তথ্যের সঙ্গে সংখ্যা মিলিয়ে দেখানো হবে। সব ঠিক থাকলে তবেই নিশ্চিত করে রিস্টোর করতে পারবেন।'
                          : 'Selecting a file does not restore anything yet — you will first compare counts with current data and must explicitly confirm.'}
                      </p>
                    )}

                    {restoreResultMsg && (
                      <p className="text-sm font-semibold text-[#136F46] leading-relaxed">{restoreResultMsg}</p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {ambiencePrefs && onUpdateAmbiencePrefs && (
            <MadrasaAppearanceCard
              prefs={ambiencePrefs}
              onChange={onUpdateAmbiencePrefs}
              lang={lang}
            />
          )}

        </div>
      )}

      {/* SECTION 2: Staff invite/UID roles + guardian approval */}
      {section === 'roles' && canAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
              {lang === 'bn'
                ? 'সবার দায়িত্ব ও ভূমিকা'
                : 'Roles & Responsibilities'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-1.5 leading-relaxed">
              {lang === 'bn'
                ? 'এখান থেকেই খুব সহজে নতুন অ্যাডমিন, অ্যাকাউন্ট্যান্ট বা শিক্ষক তৈরি ও পরিবর্তন করুন। সরাসরি তৈরি করলে পাসওয়ার্ড স্বয়ংক্রিয়ভাবে বসে যাবে — আর কেউ নিজে অ্যাকাউন্ট খুললে নিচেই ১ ক্লিকে অনুমোদন দিতে পারবেন।'
                : 'Easily create, update, and approve admins, accountants, or teachers right here. Direct creation auto-fills a password; self-registered accounts appear below for 1-tap approval.'}
            </p>
          </div>

          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-sm text-amber-950">
                {lang === 'bn' ? '👑 নতুন অ্যাডমিন যুক্ত করুন (নিচের মূল ফর্মেই)' : '👑 Add New Admin (main form below)'}
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                {lang === 'bn'
                  ? 'অন্য কাউকে সর্বময় নিয়ন্ত্রণ দেওয়ার জন্য তাৎক্ষণিকভাবে ইমেইল ও পাসওয়ার্ডসহ অ্যাডমিন অ্যাকাউন্ট তৈরি করুন।'
                  : 'Instantly create an admin account with email & password for supreme control.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetMemberForm(true);
                setMemberRole('admin');
                setMemberCreateMode('direct');
                setInviteSuccess(null);
                setActionError(null);
                setShowMemberForm(true);
                const el = document.getElementById('member-invite-form');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'অ্যাডমিন তৈরি করুন' : 'Create Admin'}
            </button>
          </div>

          {resetMemberMsg && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm font-medium text-emerald-950 flex items-center justify-between gap-2" role="status">
              <span>{resetMemberMsg}</span>
              <button
                type="button"
                onClick={() => setResetMemberMsg(null)}
                className="text-emerald-700 hover:bg-emerald-100 rounded-lg p-1 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {(() => {
            const pendingReqs = accessRequests.filter((r) => r.status === 'pending');
            if (pendingReqs.length === 0 || !onApproveAccessRequest) return null;
            return (
              <div className="bg-sky-50 border-2 border-sky-300 rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="text-base font-bold text-[#092C44] flex items-center gap-2">
                    <Bell className="w-5 h-5 text-sky-700" />
                    <span>
                      {lang === 'bn'
                        ? `নতুন অ্যাকাউন্ট অনুমোদনের অপেক্ষায় (${formatNumber(pendingReqs.length, 'bn')})`
                        : `New Accounts Waiting for Approval (${pendingReqs.length})`}
                    </span>
                  </h3>
                  <p className="text-xs sm:text-sm text-sky-950 mt-1">
                    {lang === 'bn'
                      ? 'এঁরা অ্যাপ থেকে নিজে অ্যাকাউন্ট খুলেছেন। ইমেইল ভেরিফিকেশন বা UID কপি ছাড়াই দায়িত্ব বাছাই করে ১ ক্লিকে চালু করে দিন।'
                      : 'These users registered from the app. Pick a role and approve in 1 tap — no email verification or UID copy needed.'}
                  </p>
                </div>
                <div className="space-y-3">
                  {pendingReqs.map((req) => {
                    const chosenRole = requestRoleMap[req.uid] || req.requestedRole || 'teacher';
                    const chosenClasses = requestClassesMap[req.uid] || [];
                    const busy = requestActionUid === req.uid;
                    return (
                      <div key={req.uid} className="bg-white border border-sky-200 rounded-xl p-3.5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 break-all">
                              {req.displayName || req.email}
                            </p>
                            <p className="text-xs text-slate-600 break-all">{req.email}</p>
                            {req.note && (
                              <p className="text-xs text-sky-900 mt-1 italic">“{req.note}”</p>
                            )}
                          </div>
                          <select
                            value={chosenRole}
                            onChange={(e) =>
                              setRequestRoleMap((prev) => ({
                                ...prev,
                                [req.uid]: e.target.value as StaffRole,
                              }))
                            }
                            aria-label={lang === 'bn' ? 'দায়িত্ব নির্বাচন করুন' : 'Select role'}
                            className="min-h-[42px] px-3 py-1.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-lg"
                          >
                            <option value="admin">{lang === 'bn' ? '👑 অ্যাডমিন (Admin)' : '👑 Admin'}</option>
                            <option value="head_teacher">{lang === 'bn' ? '🎖️ প্রধান শিক্ষক (Head Teacher)' : '🎖️ Head Teacher'}</option>
                            <option value="moderator">{lang === 'bn' ? '🧮 অ্যাকাউন্ট্যান্ট' : '🧮 Accountant'}</option>
                            <option value="class_teacher">{lang === 'bn' ? '🏫 শ্রেণি শিক্ষক' : '🏫 Class Teacher'}</option>
                            <option value="teacher">{lang === 'bn' ? '🎓 বিষয় শিক্ষক' : '🎓 Subject Teacher'}</option>
                          </select>
                        </div>
                        {(chosenRole === 'teacher' || chosenRole === 'class_teacher') && (
                          <div className="flex flex-wrap gap-1.5">
                            {sortedClasses.map((c) => {
                              const picked = chosenClasses.includes(c.id);
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() =>
                                    setRequestClassesMap((prev) => ({
                                      ...prev,
                                      [req.uid]: picked
                                        ? chosenClasses.filter((id) => id !== c.id)
                                        : [...chosenClasses, c.id],
                                    }))
                                  }
                                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                                    picked
                                      ? 'bg-[#092C44] text-white border-[#092C44]'
                                      : 'bg-slate-50 text-slate-700 border-slate-300'
                                  }`}
                                >
                                  {picked ? '✓ ' : ''}
                                  {lang === 'bn' ? c.nameBn : c.nameEn}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setRequestActionUid(req.uid);
                              setActionError(null);
                              try {
                                await onApproveAccessRequest({
                                  requestUid: req.uid,
                                  email: req.email,
                                  displayName: req.displayName || req.email.split('@')[0],
                                  role: chosenRole,
                                  assignedClassIds: chosenClasses,
                                });
                              } catch (err) {
                                setActionError(
                                  err instanceof Error ? err.message : 'অনুমোদন করা যায়নি'
                                );
                              } finally {
                                setRequestActionUid(null);
                              }
                            }}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5C3A] disabled:opacity-60 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {busy
                                ? '...'
                                : lang === 'bn'
                                  ? 'অনুমোদন ও চালু করুন'
                                  : 'Approve & Activate'}
                            </span>
                          </button>
                          {onRejectAccessRequest && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setRequestActionUid(req.uid);
                                setActionError(null);
                                try {
                                  await onRejectAccessRequest(req.uid);
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error ? err.message : 'বাতিল করা যায়নি'
                                  );
                                } finally {
                                  setRequestActionUid(null);
                                }
                              }}
                              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-red-700 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                            >
                              {lang === 'bn' ? 'বাতিল' : 'Reject'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <details className="bg-[#092C44] rounded-xl border-b-4 border-[#E5A913] overflow-hidden">
            <summary className="px-4 py-3.5 sm:px-5 text-sm sm:text-base font-bold text-white cursor-pointer select-none list-none flex items-center justify-between gap-2">
              <span>{lang === 'bn' ? '👑 শুধু Admin-এর ঐচ্ছিক শর্টকাট — মূল ফর্ম নিচে (একই কাজ)' : '👑 Optional Admin-only shortcut — main form below (same thing)'}</span>
              <span className="text-xs font-normal text-amber-300">{lang === 'bn' ? 'খুলুন' : 'Toggle'}</span>
            </summary>
          <form
            onSubmit={handleQuickAdminSubmit}
            className="px-4 pb-4 sm:px-5 sm:pb-5 space-y-3"
          >
            {onCreateDirectMember && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-white/10 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setQuickAdminMode('direct');
                    if (!quickAdminPassword) {
                      setQuickAdminPassword(makeStaffPassword());
                      setShowQuickAdminPassword(false);
                    }
                    setActionError(null);
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                    quickAdminMode === 'direct'
                      ? 'bg-[#136F46] text-white shadow-xs'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {lang === 'bn'
                    ? '🔑 পাসওয়ার্ডসহ তাৎক্ষণিক Admin (সবচেয়ে সহজ)'
                    : '🔑 Instant Admin with Password'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuickAdminMode('invite');
                    setActionError(null);
                  }}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                    quickAdminMode === 'invite'
                      ? 'bg-[#E5A913] text-[#092C44] shadow-xs'
                      : 'text-slate-200 hover:bg-white/10'
                  }`}
                >
                  {lang === 'bn'
                    ? '✉️ Gmail দিয়ে Admin (Google লগইন)'
                    : '✉️ Admin via Gmail (Google sign-in)'}
                </button>
              </div>
            )}
            <p className="text-sm text-slate-200 leading-relaxed">
              {quickAdminMode === 'direct' && onCreateDirectMember
                ? lang === 'bn'
                  ? 'এখান থেকেই নতুন Admin-এর ইমেইল ও পাসওয়ার্ড তৈরি করে দিলে কোনো ভেরিফিকেশন বা অনুমোদনের ঝামেলা ছাড়াই তিনি সাথে সাথে পূর্ণ ক্ষমতায় লগইন করতে পারবেন।'
                  : 'Create an email & password right here so the new Admin signs in immediately with full management access — no verification screen.'
                : lang === 'bn'
                  ? 'শুধু নাম ও Gmail লিখে বোতামে চাপ দিন। তিনি ওই Gmail দিয়ে Google লগইন করলেই Admin প্যানেল সরাসরি চালু হবে (ইমেইল আগে থেকে অনুরোধ পাঠানো থাকলে সাথে সাথেই অনুমোদন হয়ে যাবে)।'
                  : 'Enter a name and Gmail. Signing in with Google activates their Admin panel immediately (or auto-approves their pending request).'}
            </p>
            <p className="text-xs text-amber-200 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'নতুন Admin ব্যবস্থাপনায় পূর্ণ ক্ষমতা পাবেন, তবে প্রধান বা আগের কোনো Admin-কে পরিবর্তন, বন্ধ বা অপসারণ করতে পারবেন না।'
                  : 'New Admins get full management power, but cannot edit, suspend, or remove the primary or any earlier Admin.'}
              </span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={quickAdminName}
                onChange={(e) => setQuickAdminName(e.target.value)}
                placeholder={lang === 'bn' ? 'নাম' : 'Name'}
                aria-label={lang === 'bn' ? 'নতুন Admin-এর নাম' : 'New Admin name'}
                autoComplete="off"
                className="w-full min-h-[52px] px-3.5 py-2.5 text-base bg-white border border-slate-300 rounded-lg"
              />
              <input
                type="email"
                required
                value={quickAdminEmail}
                onChange={(e) => setQuickAdminEmail(e.target.value)}
                placeholder="name@gmail.com"
                aria-label={lang === 'bn' ? 'নতুন Admin-এর ইমেইল' : 'New Admin email'}
                autoComplete="off"
                className="w-full min-h-[52px] px-3.5 py-2.5 text-base bg-white border border-slate-300 rounded-lg"
              />
              {quickAdminMode === 'direct' && onCreateDirectMember && (
                <div className="sm:col-span-2 flex flex-col sm:flex-row gap-2">
                  <div className="relative flex-1">
                    <input
                      type={showQuickAdminPassword ? 'text' : 'password'}
                      value={quickAdminPassword}
                      onChange={(e) => setQuickAdminPassword(e.target.value)}
                      placeholder={lang === 'bn' ? 'সাময়িক পাসওয়ার্ড (ফাঁকা রাখলে স্বয়ংক্রিয় তৈরি হবে)' : 'Temporary password (blank = auto-generate)'}
                      aria-label={lang === 'bn' ? 'নতুন Admin-এর পাসওয়ার্ড' : 'New Admin password'}
                      autoComplete="new-password"
                      className="w-full min-h-[52px] pl-3.5 pr-12 py-2.5 text-base font-mono-tabular bg-white border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowQuickAdminPassword((v) => !v)}
                      aria-label={showQuickAdminPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      {showQuickAdminPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setQuickAdminPassword(makeStaffPassword());
                      setShowQuickAdminPassword(false);
                    }}
                    className="min-h-[52px] px-4 py-2 text-sm font-bold text-[#092C44] bg-amber-300 rounded-lg hover:bg-amber-200 cursor-pointer whitespace-nowrap"
                  >
                    {lang === 'bn' ? '🔑 পাসওয়ার্ড তৈরি' : '🔑 Generate'}
                  </button>
                </div>
              )}
            </div>
            <button
              type="submit"
              disabled={savingQuickAdmin}
              className="w-full min-h-[56px] inline-flex items-center justify-center gap-2 px-6 py-3 text-base sm:text-lg font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5C3A] disabled:opacity-60 cursor-pointer"
            >
              <UserPlus className="w-5 h-5 sm:w-6 sm:h-6" />
              <span>
                {savingQuickAdmin
                  ? lang === 'bn'
                    ? 'অপেক্ষা করুন…'
                    : 'Please wait…'
                  : quickAdminMode === 'direct' && onCreateDirectMember
                    ? lang === 'bn'
                      ? 'তাৎক্ষণিক Admin চালু করুন'
                      : 'Create & Activate Admin'
                    : lang === 'bn'
                      ? 'Gmail Admin যুক্ত করুন'
                      : 'Add Gmail Admin'}
              </span>
            </button>
          </form>
          </details>

          <button
            type="button"
            onClick={() => {
              if (showMemberForm && !editingMemberEmail) {
                resetMemberForm(false);
                setShowMemberForm(false);
              } else {
                resetMemberForm(true);
                setInviteSuccess(null);
                setActionError(null);
                setShowMemberPassword(false);
                setShowMemberForm(true);
                window.setTimeout(() => {
                  document
                    .getElementById('member-invite-form')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 50);
              }
            }}
            className="w-full min-h-[58px] inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base sm:text-lg font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5C3A] cursor-pointer"
          >
            <UserPlus className="w-5 h-5 sm:w-6 sm:h-6" />
            <span>
              {showMemberForm && !editingMemberEmail
                ? lang === 'bn'
                  ? 'ফর্ম বন্ধ করুন'
                  : 'Close Form'
                : lang === 'bn'
                  ? '➕ নতুন Admin / শিক্ষক তৈরি করুন'
                  : '➕ Create New Admin / Teacher'}
            </span>
          </button>

          {inviteSuccess && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 sm:p-5 space-y-3">
              <p className="text-base sm:text-lg font-bold text-emerald-900 leading-relaxed">
                ✅ {inviteSuccess.name || inviteSuccess.email}{' '}
                {inviteSuccess.mode === 'direct'
                  ? lang === 'bn'
                    ? '— নতুন অ্যাকাউন্ট তৈরি ও সরাসরি চালু করা হয়েছে!'
                    : '— account created and activated immediately!'
                  : lang === 'bn'
                    ? 'যোগ করা হয়েছে!'
                    : 'has been added!'}
              </p>
              <p className="text-sm sm:text-base text-emerald-900 leading-relaxed">
                {inviteSuccess.mode === 'direct'
                  ? lang === 'bn'
                    ? `এখন আর কোনো অনুমোদন বা ইমেইল ভেরিফিকেশনের দরকার নেই — তিনি নিচের ইমেইল ও পাসওয়ার্ড দিয়ে এখনই লগইন করতে পারবেন। নিচের বাটন থেকে সরাসরি Gmail/Email বা WhatsApp-এ পাঠিয়ে দিন।`
                    : `No extra approval or verification needed — they can sign in immediately with the email and password below. Send it via Email or WhatsApp right away.`
                  : lang === 'bn'
                    ? `তাঁর অনুমতি অ্যাপে সংরক্ষিত হয়েছে। এই অ্যাপ থেকে স্বয়ংক্রিয়ভাবে Google-এ মেইল যায় না — নিচের "Gmail / ইমেইলে পাঠান" অথবা "WhatsApp-এ পাঠান" বাটনে চাপ দিয়ে বার্তাটি পাঠিয়ে দিন। তিনি ${inviteSuccess.email} দিয়ে লগইন করলেই প্যানেল চালু হবে।`
                    : `Permission is saved in the app. No background email is auto-sent — tap "Send via Email" or "WhatsApp" below to deliver it. Their panel activates once they sign in with ${inviteSuccess.email}.`}
              </p>
              {inviteSuccess.mode === 'direct' && inviteSuccess.password && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1.5 text-xs sm:text-sm text-amber-950">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular">
                    <span>
                      <strong className="font-sans">{lang === 'bn' ? 'ইমেইল:' : 'Email:'}</strong>{' '}
                      {inviteSuccess.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <strong className="font-sans">{lang === 'bn' ? 'অস্থায়ী পাসওয়ার্ড:' : 'Temporary password:'}</strong>{' '}
                      {showInvitePassword ? inviteSuccess.password : '••••••••'}
                      <button
                        type="button"
                        onClick={() => setShowInvitePassword((v) => !v)}
                        aria-label={showInvitePassword ? (lang === 'bn' ? 'পাসওয়ার্ড লুকান' : 'Hide password') : lang === 'bn' ? 'পাসওয়ার্ড দেখান' : 'Show password'}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        {showInvitePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </span>
                  </div>
                  <p className="text-xs text-amber-900">
                    {lang === 'bn'
                      ? 'নিরাপত্তার জন্য এই পাসওয়ার্ড কোথাও সেভ থাকে না—পর্দা বন্ধ করার আগেই নিচের বাটন থেকে পাঠিয়ে বা কপি করে নিন।'
                      : 'For security, this password is not stored—copy or send it before closing this card.'}
                  </p>
                </div>
              )}
              <pre className="whitespace-pre-wrap break-words bg-white border border-emerald-200 rounded-lg p-3.5 text-sm text-slate-800 leading-relaxed">
                {(() => {
                  const text = inviteMessageFor(
                    inviteSuccess.email,
                    inviteSuccess.name,
                    inviteSuccess.role,
                    inviteSuccess.mode,
                    inviteSuccess.password
                  );
                  return !showInvitePassword && inviteSuccess.password
                    ? text.split(inviteSuccess.password).join('••••••••')
                    : text;
                })()}
              </pre>
              <div className="flex flex-wrap gap-2">
                <a
                  href={buildInviteMailtoHref(
                    inviteSuccess.email,
                    inviteSuccess.name,
                    inviteSuccess.role,
                    inviteSuccess.mode,
                    inviteSuccess.password
                  )}
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 text-sm sm:text-base font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E]"
                >
                  <Mail className="w-5 h-5" />
                  <span>{lang === 'bn' ? 'Gmail / ইমেইলে পাঠান' : 'Send via Email'}</span>
                </a>
                <a
                  href={buildInviteWhatsAppHref(
                    inviteSuccess.email,
                    inviteSuccess.name,
                    inviteSuccess.role,
                    inviteSuccess.mode,
                    inviteSuccess.password
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 text-sm sm:text-base font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38]"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>{lang === 'bn' ? 'WhatsApp-এ পাঠান' : 'Send on WhatsApp'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void copyInviteMessage()}
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 text-sm sm:text-base font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="w-5 h-5" />
                  <span>
                    {inviteCopied
                      ? lang === 'bn'
                        ? 'কপি হয়েছে ✓'
                        : 'Copied ✓'
                      : lang === 'bn'
                        ? 'বার্তা কপি করুন'
                        : 'Copy Message'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {showMemberForm && (
          <form
            id="member-invite-form"
            onSubmit={handleSaveMemberSubmit}
            className={`rounded-xl p-4 sm:p-5 space-y-4 ${
              editingMemberEmail
                ? 'bg-amber-50/60 border-2 border-[#D4AF37] shadow-md'
                : 'bg-slate-50 border border-slate-200'
            }`}
          >
            <div className="space-y-3">
              <h3 className="text-base font-bold text-slate-900">
                {editingMemberEmail
                  ? lang === 'bn'
                    ? 'দায়িত্ব বদলান'
                    : 'Change Role'
                  : lang === 'bn'
                    ? 'নতুন Admin / অফিস / শিক্ষক যোগ করুন'
                    : 'Add New Admin / Office / Teacher'}
              </h3>

              {!editingMemberEmail && onCreateDirectMember && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1 bg-slate-200/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMemberCreateMode('direct');
                      if (!memberPassword) {
                        setMemberPassword(makeStaffPassword());
                        setShowMemberPassword(false);
                      }
                      setExistingAuthFallback(null);
                      setActionError(null);
                    }}
                    className={`min-h-[48px] px-3 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
                      memberCreateMode === 'direct'
                        ? 'bg-[#136F46] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white/60'
                    }`}
                  >
                    {lang === 'bn'
                      ? '🔑 পাসওয়ার্ডসহ সরাসরি অ্যাকাউন্ট (সবচেয়ে সহজ)'
                      : '🔑 Direct account with password (Easiest)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMemberCreateMode('invite');
                      setExistingAuthFallback(null);
                      setActionError(null);
                    }}
                    className={`min-h-[48px] px-3 py-2 rounded-lg text-sm font-bold cursor-pointer transition-colors ${
                      memberCreateMode === 'invite'
                        ? 'bg-[#092C44] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white/60'
                    }`}
                  >
                    {lang === 'bn'
                      ? '✉️ শুধু ইমেইল আমন্ত্রণ (Google লগইন)'
                      : '✉️ Email invite only (Google sign-in)'}
                  </button>
                </div>
              )}

              <p className="text-sm text-slate-700 leading-relaxed">
                {editingMemberEmail || memberCreateMode === 'invite'
                  ? lang === 'bn'
                    ? 'ইমেইল ও দায়িত্ব সংরক্ষণ করলে অনুমতি অ্যাপে প্রস্তুত থাকবে (অ্যাপ নিজে থেকে Gmail-এ মেইল পাঠায় না — সংরক্ষণের পর "Gmail / ইমেইলে পাঠান" বা "WhatsApp-এ পাঠান" বাটন দিয়ে পাঠিয়ে দেবেন)। তিনি এই ইমেইলে Google বা ভেরিফায়েড পাসওয়ার্ডে ঢুকলেই প্যানেল চালু হবে।'
                    : 'Saving prepares their permission in the app (no background email is auto-sent — use the "Send via Email" or "WhatsApp" button after saving). Their panel activates when they sign in via Google or verified email-password.'
                  : lang === 'bn'
                    ? 'এখান থেকেই নতুন Admin বা শিক্ষকের জন্য সরাসরি ইমেইল ও পাসওয়ার্ড সেট করুন — তিনি কোনো ঝামেলা বা মেইল ছাড়াই সাথে সাথে লগইন করতে পারবেন (আপনার Admin লগইনও ঠিক থাকবে)।'
                    : 'Create an email & password account right here — they can sign in immediately without waiting for any email, while your admin session stays active.'}
              </p>
            </div>

            {existingAuthFallback && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 space-y-3">
                <p className="text-sm font-semibold text-amber-950 leading-relaxed">
                  {lang === 'bn'
                    ? `${existingAuthFallback.email} দিয়ে ইতিমধ্যে একটি Firebase / Google অ্যাকাউন্ট খোলা আছে। সরাসরি পাসওয়ার্ড সেট না করে তাঁকে ইমেইল আমন্ত্রণ হিসেবে অনুমোদন দিন — তিনি নিজের Google বা পুরনো পাসওয়ার্ড দিয়ে ঢুকলেই চালু হয়ে যাবে।`
                    : `${existingAuthFallback.email} already has a Firebase / Google account. Send an email invite instead so their existing account activates upon sign-in.`}
                </p>
                <button
                  type="button"
                  disabled={savingMember}
                  onClick={() => void handleFallbackSendInvite()}
                  className="min-h-[48px] px-4 py-2 text-sm font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5C3A] cursor-pointer"
                >
                  {lang === 'bn' ? '✉️ ইমেইল আমন্ত্রণ হিসেবে যুক্ত করুন' : '✉️ Add as Email Invite'}
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  {lang === 'bn' ? 'ইমেইল ঠিকানা *' : 'Email Address *'}
                </label>
                <input
                  type="email"
                  required
                  readOnly={Boolean(editingMemberEmail)}
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="teacher@gmail.com"
                  autoComplete="off"
                  className={`w-full min-h-[52px] px-3.5 py-2.5 text-base border border-slate-300 rounded-lg ${
                    editingMemberEmail ? 'bg-slate-100 text-slate-600 cursor-not-allowed' : 'bg-white'
                  }`}
                />
                {editingMemberEmail && (
                  <p className="text-xs text-slate-500 mt-1">
                    {lang === 'bn'
                      ? 'লগইন ইমেইল নিরাপত্তা কারণে পরিবর্তন করা যায় না।'
                      : 'Login email cannot be changed while editing.'}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  {lang === 'bn' ? 'নাম (দেখানোর জন্য)' : 'Display Name'}
                </label>
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মাওলানা করিম' : 'Teacher Name'}
                  className="w-full min-h-[52px] px-3.5 py-2.5 text-base bg-white border border-slate-300 rounded-lg"
                />
              </div>
              {!editingMemberEmail && memberCreateMode === 'direct' && onCreateDirectMember && (
                <div className="sm:col-span-2 bg-white border border-slate-200 rounded-xl p-3.5 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
                      <KeyRound className="w-4 h-4 text-[#092C44]" />
                      <span>{lang === 'bn' ? 'সাময়িক পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *' : 'Temporary Password (min 6 chars) *'}</span>
                    </label>
                    <button
                      type="button"
                      onClick={generateStaffPassword}
                      className="min-h-[36px] px-3 py-1 text-xs font-bold text-[#092C44] bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer"
                    >
                      {lang === 'bn' ? '🔑 স্বয়ংক্রিয় পাসওয়ার্ড তৈরি করুন' : '🔑 Auto-generate'}
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      type={showMemberPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={memberPassword}
                      onChange={(e) => setMemberPassword(e.target.value)}
                      placeholder={lang === 'bn' ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড' : 'At least 6 characters'}
                      autoComplete="new-password"
                      className="w-full min-h-[50px] pl-3.5 pr-12 py-2.5 text-base font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowMemberPassword((v) => !v)}
                      aria-label={showMemberPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-slate-500 hover:text-slate-900 cursor-pointer"
                    >
                      {showMemberPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-slate-600">
                    {lang === 'bn'
                      ? 'নিরাপত্তার জন্য অন্তত ৮+ অক্ষরের পাসওয়ার্ড (বিশেষ করে Admin-এর জন্য) ব্যবহার করুন এবং প্রথম লগইনের পর বদলে নিতে বলুন।'
                      : 'For best security, use 8+ characters (especially for Admin) and ask them to change it after first sign-in.'}
                  </p>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  {lang === 'bn' ? 'তিনি কী হবেন?' : 'What will they be?'}
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {(
                    [
                      { id: 'admin', bn: '👑 Admin', en: '👑 Admin', subBn: 'সবকিছু নিয়ন্ত্রণ', subEn: 'Full control' },
                      { id: 'head_teacher', bn: '🎖️ প্রধান শিক্ষক', en: '🎖️ Head Teacher', subBn: 'সকল শ্রেণি ও ফলাফল', subEn: 'All classes & results' },
                      { id: 'moderator', bn: '🧮 অর্থনৈতিক ব্যবস্থাপক', en: '🧮 Accountant', subBn: 'সমস্ত হিসাব-নিকাশ', subEn: 'All accounts' },
                      { id: 'class_teacher', bn: '🏫 শ্রেণী শিক্ষক', en: '🏫 Class Teacher', subBn: 'নিজের শ্রেণি, রেজাল্ট প্রকাশ', subEn: 'Own class, publish results' },
                      { id: 'teacher', bn: '🎓 বিষয় শিক্ষক', en: '🎓 Subject Teacher', subBn: 'বিষয়ের নম্বর দেবেন', subEn: 'Subject marks' },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      aria-pressed={memberRole === r.id}
                      onClick={() => setMemberRole(r.id)}
                      className={`min-h-[64px] px-2 py-2.5 rounded-xl border-2 cursor-pointer ${
                        memberRole === r.id
                          ? 'bg-[#092C44] text-white border-[#092C44]'
                          : 'bg-white text-slate-800 border-slate-300'
                      }`}
                    >
                      <span className="block text-base font-bold">
                        {lang === 'bn' ? r.bn : r.en}
                      </span>
                      <span className="block text-xs mt-0.5 opacity-80">
                        {lang === 'bn' ? r.subBn : r.subEn}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
              {editingMemberEmail && (
                <div className="sm:col-span-2">
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    {lang === 'bn' ? 'অ্যাকাউন্টের অবস্থা' : 'Account Status'}
                  </label>
                  <select
                    value={memberStatus}
                    onChange={(e) => setMemberStatus(e.target.value as MemberStatus)}
                    className="w-full min-h-[50px] px-3.5 py-2 text-base font-semibold bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="active">{lang === 'bn' ? '🟢 চালু (কাজ করতে পারবেন)' : '🟢 Active'}</option>
                    <option value="suspended">
                      {lang === 'bn' ? '🔴 বন্ধ (ঢুকতে পারবেন না)' : '🔴 Suspended — cannot access'}
                    </option>
                  </select>
                </div>
              )}
              <details className="sm:col-span-2">
                <summary className="min-h-[44px] flex items-center text-xs sm:text-sm font-semibold text-slate-500 cursor-pointer">
                  {lang === 'bn' ? 'উন্নত অপশন (UID — সাধারণত লাগে না)' : 'Advanced options (UID — usually not needed)'}
                </summary>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-2">
              {!editingMemberEmail && (
                <div>
                  <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                    {lang === 'bn' ? 'অবস্থা' : 'Status'}
                  </label>
                  <select
                    value={memberStatus}
                    onChange={(e) => setMemberStatus(e.target.value as MemberStatus)}
                    className="w-full min-h-[52px] px-3.5 py-2.5 text-base font-semibold bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="active">{lang === 'bn' ? '🟢 চালু' : 'Active'}</option>
                    <option value="suspended">
                      {lang === 'bn' ? 'বন্ধ (suspended) — ঢুকতে পারবেন না' : 'Suspended — cannot access'}
                    </option>
                  </select>
                </div>
              )}
              <div className="sm:col-span-2">
                <label className="block text-sm font-semibold text-slate-800 mb-1.5">
                  {lang === 'bn'
                    ? 'UID (জানা থাকলে; না জানলে ফাঁকা রাখুন)'
                    : 'UID (only if known; otherwise leave blank)'}
                </label>
                <input
                  type="text"
                  value={memberUid}
                  onChange={(e) => setMemberUid(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'ফাঁকা রাখলে আমন্ত্রণ বাকি থাকবে'
                      : 'Blank = pending invite'
                  }
                  autoComplete="off"
                  spellCheck={false}
                  className="w-full min-h-[52px] px-3.5 py-2.5 text-base font-mono-tabular bg-white border border-slate-300 rounded-lg"
                />
                <p className="text-sm text-slate-600 mt-1.5 leading-relaxed" aria-live="polite">
                  {memberUid.trim()
                    ? lang === 'bn'
                      ? 'এই UID-এর অ্যাকাউন্টের সঙ্গেই দায়িত্ব যুক্ত হবে। ভুল UID দিলে ভুল ব্যক্তি সুযোগ পেতে পারেন—সংরক্ষণের আগে মিলিয়ে নিন।'
                      : 'Access will link to the account with this UID. A wrong UID could give access to the wrong person — double-check before saving.'
                    : lang === 'bn'
                      ? 'UID ছাড়া সংরক্ষণ করলে এটি আমন্ত্রণ হিসেবে থাকবে; তিনি নিজের অ্যাকাউন্টে প্রথমবার ঢোকার পর UID মিলিয়ে যুক্ত করা হবে।'
                      : 'Saving without a UID keeps a pending invite, linked by UID after their first sign-in.'}
                </p>
              </div>
                </div>
              </details>
            </div>

            {(memberRole === 'teacher' || memberRole === 'class_teacher') && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm sm:text-base font-semibold text-slate-800 leading-relaxed">
                  {lang === 'bn' ? 'দায়িত্বপ্রাপ্ত শ্রেণি বাছাই করুন' : 'Assigned Classes'}
                  {memberRole === 'class_teacher'
                    ? lang === 'bn'
                      ? ' — এই শ্রেণির দায়িত্ব তাঁর, রেজাল্ট তিনিই প্রকাশ করবেন'
                      : ' — his/her class; publishes its results'
                    : lang === 'bn'
                      ? ' — যে শ্রেণিতে বিষয় পড়ান, সেগুলো বাছুন'
                      : ' — classes where they teach their subject'}
                </p>
                {memberClassIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setMemberClassIds([])}
                    className="min-h-[48px] px-3 text-sm font-semibold text-[#092C44] hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'সব টিক সরান' : 'Clear all'}
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {sortedClasses.map((c) => {
                  const checked = memberClassIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      aria-pressed={checked}
                      onClick={() =>
                        setMemberClassIds((prev) =>
                          checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`min-h-[48px] inline-flex items-center gap-1.5 px-4 py-2 text-sm sm:text-base font-semibold border rounded-lg cursor-pointer ${
                        checked
                          ? 'bg-[#092C44] text-white border-[#092C44]'
                          : 'bg-white text-slate-800 border-slate-300'
                      }`}
                    >
                      {checked && <Check className="w-4 h-4" />}
                      <span>{lang === 'bn' ? c.nameBn : c.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            )}

            {memberStatus === 'suspended' && (
              <p className="bg-red-50 border border-red-200 rounded-lg p-3.5 text-sm text-red-900 leading-relaxed">
                {lang === 'bn'
                  ? 'সতর্কতা: অবস্থা “বন্ধ” করে সংরক্ষণ করলে এই ব্যক্তি তাঁর অ্যাকাউন্টে ঢুকলেও মাদ্রাসার তথ্য দেখতে বা বদলাতে পারবেন না, যতক্ষণ না অ্যাডমিন আবার “চালু” করেন।'
                  : 'Warning: while suspended, this person cannot view or change madrasa data even if they sign in, until an admin sets them back to Active.'}
              </p>
            )}

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  resetMemberForm();
                  setShowMemberForm(false);
                }}
                className="min-h-[52px] px-5 py-3 text-base font-semibold text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={savingMember}
                className="min-h-[52px] inline-flex items-center gap-2 px-6 py-3 text-base font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
              >
                <UserPlus className="w-5 h-5" />
                <span>
                  {savingMember
                    ? '...'
                    : editingMemberEmail
                      ? lang === 'bn'
                        ? 'বদল সংরক্ষণ করুন'
                        : 'Save Changes'
                      : lang === 'bn'
                        ? 'যোগ করুন'
                        : 'Add'}
                </span>
              </button>
            </div>
          </form>

          )}

          <div className="divide-y divide-slate-100">
            <div className="py-3.5 flex flex-wrap items-center justify-between gap-2 text-sm">
              <div>
                <p className="font-semibold text-slate-900 break-all">{workspace.ownerEmail}</p>
                <p className="text-slate-600 mt-0.5">
                  {lang === 'bn' ? 'প্রধান অ্যাডমিন (ওয়ার্কস্পেস মালিক)' : 'Primary Admin (Owner)'}
                </p>
              </div>
              <span className="font-semibold text-[#092C44]">{ROLE_LABELS.admin[lang]}</span>
            </div>

            {[...members]
              .sort((a, b) => {
                const pa = !(a as WorkspaceMember & { uid?: string }).uid ? 0 : 1;
                const pb = !(b as WorkspaceMember & { uid?: string }).uid ? 0 : 1;
                return pa - pb;
              })
              .map((m) => {
              const delKey = `member:${m.id}`;
              const isConfirming = confirmDeleteKey === delKey;
              const auth = m as WorkspaceMember & {
                uid?: string;
                status?: MemberStatus;
                inviteState?: MemberInviteState;
              };
              const isPendingMember =
                (auth.status as string | undefined) === 'pending' ||
                auth.inviteState === 'pending' ||
                !auth.uid;
              const isLinked = !isPendingMember;
              const isSuspended = auth.status === 'suspended';
              const editDecision = canManageMemberRecord({
                actorUid: currentUserUid,
                actorRole: currentUserRole,
                actorCreatedAt: currentMemberCreatedAt,
                isOwner,
                ownerId: workspace.ownerId,
                ownerEmail: workspace.ownerEmail,
                target: m,
                action: 'edit',
              });
              const suspendDecision = canManageMemberRecord({
                actorUid: currentUserUid,
                actorRole: currentUserRole,
                actorCreatedAt: currentMemberCreatedAt,
                isOwner,
                ownerId: workspace.ownerId,
                ownerEmail: workspace.ownerEmail,
                target: m,
                action: 'suspend',
              });
              const removeDecision = canManageMemberRecord({
                actorUid: currentUserUid,
                actorRole: currentUserRole,
                actorCreatedAt: currentMemberCreatedAt,
                isOwner,
                ownerId: workspace.ownerId,
                ownerEmail: workspace.ownerEmail,
                target: m,
                action: 'remove',
              });
              const isProtectedRow =
                !editDecision.allowed &&
                (editDecision.reason === 'owner' || editDecision.reason === 'senior_admin');
              return (
                <div
                  key={m.id}
                  className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-900 break-all">
                      {m.displayName || m.email}{' '}
                      <span className="font-normal text-slate-500">({m.email})</span>
                    </p>
                    <p className="text-slate-600 mt-1 flex flex-wrap items-center gap-1.5 leading-relaxed">
                      <span>
{ROLE_LABELS[m.role][lang]}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-bold ${
                          isLinked
                            ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                            : 'text-amber-900 bg-amber-50 border-amber-200'
                        }`}
                      >
                        {isLinked
                          ? lang === 'bn'
                            ? '✅ চালু আছে'
                            : 'Account linked (UID)'
                          : lang === 'bn'
                            ? '⏳ লগইনের অপেক্ষায়'
                            : 'Invite pending'}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full border text-xs font-bold ${
                          isSuspended
                            ? 'text-red-800 bg-red-50 border-red-200'
                            : 'text-slate-700 bg-slate-50 border-slate-200'
                        }`}
                      >
                        {isSuspended
                          ? lang === 'bn'
                            ? '🔴 বন্ধ'
                            : 'Suspended'
                          : isPendingMember
                            ? lang === 'bn'
                              ? '⏳ অপেক্ষমাণ'
                              : 'Pending'
                            : lang === 'bn'
                              ? '🟢 চালু'
                              : 'Active'}
                      </span>
                      {m.assignedClassIds.length > 0 && (
                        <span>
                          ·{' '}
                          {m.assignedClassIds
                            .map((cid) => {
                              const c = sortedClasses.find((x) => x.id === cid);
                              return c ? (lang === 'bn' ? c.nameBn : c.nameEn) : cid;
                            })
                            .join(', ')}
                        </span>
                      )}
                    </p>
                  </div>

                  {isProtectedRow ? (
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg shrink-0">
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {editDecision.reason === 'owner'
                          ? lang === 'bn'
                            ? 'সুরক্ষিত (প্রধান অ্যাডমিন)'
                            : 'Protected (Primary Admin)'
                          : lang === 'bn'
                            ? 'সুরক্ষিত (আগের অ্যাডমিন)'
                            : 'Protected (Senior Admin)'}
                      </span>
                    </span>
                  ) : m.email.toLowerCase() !== workspace.ownerEmail.toLowerCase() ? (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {editDecision.allowed && (
                        <button
                          type="button"
                          onClick={() => handleEditMember(m)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Edit3 className="w-4 h-4" />
                          <span>{lang === 'bn' ? 'বদলান' : 'Edit'}</span>
                        </button>
                      )}
                      {onSendStaffPasswordReset && isLinked && editDecision.allowed && (
                        <button
                          type="button"
                          disabled={resettingMemberEmail === m.email}
                          onClick={async () => {
                            setResettingMemberEmail(m.email);
                            setActionError(null);
                            setResetMemberMsg(null);
                            try {
                              await onSendStaffPasswordReset(m.email);
                              setResetMemberMsg(
                                lang === 'bn'
                                  ? `${m.email}-এ পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে (ইনবক্স বা Spam/Promotions ফোল্ডার দেখতে বলুন)।`
                                  : `Password reset email sent to ${m.email} (ask them to check Spam/Promotions too).`
                              );
                            } catch (err) {
                              setActionError(
                                err instanceof Error ? err.message : 'রিসেট ইমেইল পাঠানো যায়নি'
                              );
                            } finally {
                              setResettingMemberEmail(null);
                            }
                          }}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-[#092C44] border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
                          title={lang === 'bn' ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠান' : 'Send password reset email'}
                        >
                          <KeyRound className="w-4 h-4" />
                          <span>
                            {resettingMemberEmail === m.email
                              ? '...'
                              : lang === 'bn'
                                ? 'রিসেট'
                                : 'Reset'}
                          </span>
                        </button>
                      )}
                      {suspendDecision.allowed && (
                        <button
                          type="button"
                          onClick={() => void toggleMemberStatus(m)}
                          className={`min-h-[44px] px-3.5 py-2 text-sm font-semibold border rounded-lg cursor-pointer ${
                            isSuspended
                              ? 'text-emerald-800 border-emerald-300 hover:bg-emerald-50'
                              : 'text-red-700 border-red-300 hover:bg-red-50'
                          }`}
                        >
                          {isSuspended
                            ? lang === 'bn'
                              ? 'চালু করুন'
                              : 'Activate'
                            : lang === 'bn'
                              ? 'বন্ধ করুন'
                              : 'Suspend'}
                        </button>
                      )}
                      {removeDecision.allowed && (
                        isConfirming ? (
                          <>
                            <button
                              type="button"
                              disabled={deletingKey === delKey}
                              onClick={() =>
                                void handleConfirmDelete(delKey, () =>
                                  onRemoveMember(m.id, m.email)
                                )
                              }
                              className="min-h-[48px] px-4 py-2 text-sm font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                            >
                              {deletingKey === delKey
                                ? '...'
                                : isPendingMember
                                  ? lang === 'bn'
                                    ? 'হ্যাঁ, আমন্ত্রণ বাতিল'
                                    : 'Yes, cancel invite'
                                  : lang === 'bn'
                                    ? 'হ্যাঁ, সরিয়ে দিন'
                                    : 'Yes, remove'}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteKey(null)}
                              className="min-h-[48px] px-4 py-2 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg cursor-pointer"
                            >
                              {t.cancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(delKey)}
                            className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold text-red-700 bg-red-50/70 border border-red-200 hover:bg-red-100 rounded-lg cursor-pointer"
                            title={lang === 'bn' ? 'অপসারণ' : 'Remove'}
                            aria-label={lang === 'bn' ? 'অপসারণ' : 'Remove'}
                          >
                            <Trash2 className="w-4 h-4 shrink-0" />
                            <span>{lang === 'bn' ? 'অপসারণ' : 'Remove'}</span>
                          </button>
                        )
                      )}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>

          {(() => {
            const memberEmailSet = new Set(members.map((m) => m.email.toLowerCase()));
            const pendingInvites = memberInvites.filter(
              (inv) => inv.status === 'pending' && !memberEmailSet.has(inv.email.toLowerCase())
            );
            if (pendingInvites.length === 0) return null;
            return (
              <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="text-base font-bold text-amber-950">
                    {lang === 'bn'
                      ? `⏳ অপেক্ষমাণ ইমেইল আমন্ত্রণ (${formatNumber(pendingInvites.length, 'bn')})`
                      : `⏳ Pending Email Invites (${pendingInvites.length})`}
                  </h3>
                  <p className="text-xs sm:text-sm text-amber-900 mt-1">
                    {lang === 'bn'
                      ? 'এঁদের অনুমতি অ্যাপে প্রস্তুত আছে, কিন্তু এখনো প্রথম লগইন হয়নি। (অ্যাপ স্বয়ংক্রিয়ভাবে মেইল পাঠায় না — নিচের "ইমেইলে পাঠান" বা "WhatsApp" বাটন দিয়ে বার্তাটি পাঠিয়ে দিন।) Google দিয়ে ঢুকলে সাথে সাথে চালু হবে।'
                      : 'Permissions are saved and awaiting first sign-in. (No background email is auto-sent — use "Email" or "WhatsApp" below to notify them.) Google sign-in activates immediately.'}
                  </p>
                </div>
                <div className="divide-y divide-amber-200/70 bg-white border border-amber-200 rounded-lg">
                  {pendingInvites.map((inv) => (
                    <div
                      key={inv.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 break-all">
                          {inv.displayName || inv.email}{' '}
                          <span className="font-normal text-slate-500">({inv.email})</span>
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#092C44]">
                            {ROLE_LABELS[inv.role]?.[lang] || inv.role}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                            {lang === 'bn' ? '⏳ লগইন বাকি' : 'Pending first sign-in'}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onCreateDirectMember && (
                          <button
                            type="button"
                            onClick={() => startDirectActivateFromInvite(inv)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer whitespace-nowrap"
                          >
                            <KeyRound className="w-3.5 h-3.5 shrink-0" />
                            <span>{lang === 'bn' ? 'পাসওয়ার্ডসহ চালু ও পাঠান' : 'Activate with Password'}</span>
                          </button>
                        )}
                        <a
                          href={buildInviteMailtoHref(inv.email, inv.displayName, inv.role, 'invite')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'ইমেইলে পাঠান' : 'Email'}</span>
                        </a>
                        <a
                          href={buildInviteWhatsAppHref(inv.email, inv.displayName, inv.role, 'invite')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                inviteMessageFor(inv.email, inv.displayName, inv.role, 'invite')
                              );
                              setCopiedInviteEmail(inv.email);
                              window.setTimeout(() => {
                                setCopiedInviteEmail((prev) => (prev === inv.email ? null : prev));
                              }, 2000);
                            } catch {
                              // ignore
                            }
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          {copiedInviteEmail === inv.email ? <Check className="w-3.5 h-3.5 text-[#136F46]" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>
                            {copiedInviteEmail === inv.email
                              ? lang === 'bn' ? 'কপি হয়েছে ✓' : 'Copied ✓'
                              : lang === 'bn' ? 'বার্তা কপি' : 'Copy'}
                          </span>
                        </button>
                        {onRevokeMemberInvite && (
                          <button
                            type="button"
                            disabled={revokingInviteEmail === inv.email}
                            onClick={async () => {
                              setRevokingInviteEmail(inv.email);
                              setActionError(null);
                              try {
                                await onRevokeMemberInvite(inv.email);
                              } catch (err) {
                                setActionError(
                                  err instanceof Error ? err.message : 'আমন্ত্রণ বাতিল করা যায়নি'
                                );
                              } finally {
                                setRevokingInviteEmail(null);
                              }
                            }}
                            className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-red-700 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                          >
                            {revokingInviteEmail === inv.email
                              ? '...'
                              : lang === 'bn'
                                ? 'বাতিল করুন'
                                : 'Revoke'}
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })()}

          {/* Guardian account approval + Mobile+Roll access sync */}
          <div className="border border-emerald-200 bg-emerald-50/50 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <h3 className="text-base sm:text-lg font-bold text-slate-900">
                  {lang === 'bn'
                    ? 'অভিভাবক প্রবেশাধিকার ও মোবাইল সূচি'
                    : 'Guardian Access & Mobile Directory'}
                </h3>
                <p className="text-sm text-slate-700 mt-1.5 leading-relaxed">
                  {lang === 'bn'
                    ? 'অভিভাবকরা শুধু অফিসে দেওয়া মোবাইল নম্বর দিয়েই সরাসরি লগইন করে তাদের সব সন্তানের তথ্য দেখতে পারবেন। কোনো নম্বর লগইনে না মিললে নিচের বাটন থেকে সূচি রিফ্রেশ করে দিন।'
                    : 'Guardians sign in with only their office-registered mobile number to view all linked children. If any number cannot sign in, refresh the directory below.'}
                </p>
              </div>
              {onRebuildGuardianAccess && (
                <button
                  type="button"
                  disabled={rebuildingGuardianAccess}
                  onClick={async () => {
                    setRebuildingGuardianAccess(true);
                    setGuardianRebuildMsg(null);
                    setActionError(null);
                    try {
                      const count = await onRebuildGuardianAccess();
                      setGuardianRebuildMsg(
                        lang === 'bn'
                          ? `✓ সফলভাবে ${formatNumber(count, 'bn')}টি অভিভাবক মোবাইল প্রবেশাধিকার আপডেট হয়েছে।`
                          : `✓ Refreshed ${count} guardian mobile access entries.`
                      );
                    } catch (err) {
                      setActionError(
                        err instanceof Error ? err.message : 'অভিভাবক সূচি রিফ্রেশ করা যায়নি'
                      );
                    } finally {
                      setRebuildingGuardianAccess(false);
                    }
                  }}
                  className="min-h-[46px] inline-flex items-center gap-2 px-4 py-2 text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] disabled:opacity-60 shrink-0 cursor-pointer"
                >
                  <RefreshCw className={`w-4 h-4 ${rebuildingGuardianAccess ? 'animate-spin' : ''}`} />
                  <span>
                    {rebuildingGuardianAccess
                      ? lang === 'bn'
                        ? 'আপডেট হচ্ছে...'
                        : 'Syncing...'
                      : lang === 'bn'
                        ? 'অভিভাবক মোবাইল সিঙ্ক করুন'
                        : 'Sync Mobile Access'}
                  </span>
                </button>
              )}
            </div>
            {guardianRebuildMsg && (
              <p className="text-sm font-semibold text-emerald-900 bg-white border border-emerald-200 rounded-lg px-3.5 py-2">
                {guardianRebuildMsg}
              </p>
            )}
            <div>
              {!onApproveGuardianLink && !onRevokeGuardianLink && (
                <p className="text-sm font-semibold text-amber-900 bg-amber-50 border border-amber-200 rounded-lg p-3 mt-3 leading-relaxed">
                  {lang === 'bn'
                    ? 'অভিভাবক আবেদনের তালিকা এখনো এই পর্দায় যুক্ত হয়নি। যুক্ত হলে আবেদনগুলো এখানেই দেখা যাবে এবং অনুমোদন/বাতিল করা যাবে।'
                    : 'Guardian requests are not wired into this screen yet. Once connected, requests will appear here for approval or revocation.'}
                </p>
              )}
            </div>

            {guardianLinks.length === 0 ? (
              <p className="bg-white border border-slate-200 rounded-lg p-4 text-sm sm:text-base text-slate-600 leading-relaxed">
                {lang === 'bn'
                  ? 'এখন কোনো অভিভাবকের আবেদন বাকি নেই।'
                  : 'There are no guardian requests right now.'}
              </p>
            ) : (
              <div className="space-y-3">
                {[...guardianLinks]
                  .sort((a, b) =>
                    a.status === b.status ? 0 : a.status === 'pending' ? -1 : 1
                  )
                  .map((link) => {
                    const guardian = guardians.find((g) => g.uid === link.guardianUid);
                    const student = students.find((st) => st.id === link.studentId);
                    const guardianLabel =
                      link.guardianName ||
                      guardian?.displayName ||
                      link.guardianEmail ||
                      guardian?.email ||
                      link.guardianUid;
                    const studentLabel =
                      link.studentName || student?.nameBn || student?.nameEn || link.studentId;
                    const isPending = link.status === 'pending';
                    const isApproved = link.status === 'approved';
                    const busy = guardianActionId === link.id;
                    return (
                      <div
                        key={link.id}
                        className="bg-white border border-slate-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0 text-sm sm:text-base leading-relaxed">
                            <p className="font-bold text-slate-900 break-all">
                              {guardianLabel}
                              {link.relation ? ` (${link.relation})` : ''}
                            </p>
                            <p className="text-slate-700">
                              {lang === 'bn' ? 'শিক্ষার্থী:' : 'Student:'}{' '}
                              <strong className="text-slate-900">{studentLabel}</strong>
                              {student?.classId
                                ? ` · ${
                                    sortedClasses.find((c) => c.id === student.classId)
                                      ? lang === 'bn'
                                        ? sortedClasses.find((c) => c.id === student.classId)
                                            ?.nameBn
                                        : sortedClasses.find((c) => c.id === student.classId)
                                            ?.nameEn
                                      : student.classId
                                  }`
                                : ''}
                            </p>
                            {(link.guardianEmail || guardian?.email) && (
                              <p className="text-slate-600 break-all">
                                {link.guardianEmail || guardian?.email}
                              </p>
                            )}
                            {(link.requestedAt || link.createdAt) && (
                              <p className="text-slate-500">
                                {lang === 'bn' ? 'আবেদনের সময়:' : 'Requested:'}{' '}
                                {link.requestedAt ||
                                  (typeof link.createdAt === 'string'
                                    ? link.createdAt
                                    : link.createdAt?.toDate?.().toLocaleString(
                                        lang === 'bn' ? 'bn-BD' : undefined
                                      ) || '')}
                              </p>
                            )}
                          </div>
                          <span
                            className={`px-2.5 py-1 rounded-full border text-xs font-bold shrink-0 ${
                              isApproved
                                ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                : isPending
                                  ? 'text-amber-900 bg-amber-50 border-amber-200'
                                  : 'text-red-800 bg-red-50 border-red-200'
                            }`}
                          >
                            {isApproved
                              ? lang === 'bn'
                                ? 'অনুমোদিত'
                                : 'Approved'
                              : isPending
                                ? lang === 'bn'
                                  ? 'অনুমোদন বাকি'
                                  : 'Pending'
                                : lang === 'bn'
                                  ? 'বাতিল'
                                  : 'Revoked'}
                          </span>
                        </div>

                        {(isPending || isApproved) && (
                          <div className="flex flex-wrap gap-2">
                            {isPending && (
                              <button
                                type="button"
                                disabled={busy || !onApproveGuardianLink}
                                onClick={() =>
                                  void runGuardianLinkAction(
                                    link.id,
                                    onApproveGuardianLink,
                                    lang === 'bn'
                                      ? 'অনুমোদন করা যায়নি'
                                      : 'Failed to approve guardian link'
                                  )
                                }
                                className="min-h-[52px] px-5 py-2.5 text-base font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] disabled:opacity-50 cursor-pointer"
                              >
                                {busy
                                  ? '...'
                                  : lang === 'bn'
                                    ? 'যাচাই করে অনুমোদন দিন'
                                    : 'Approve'}
                              </button>
                            )}
                            {confirmRevokeLinkId === link.id ? (
                              <>
                                <button
                                  type="button"
                                  disabled={busy || !onRevokeGuardianLink}
                                  onClick={() =>
                                    void runGuardianLinkAction(
                                      link.id,
                                      onRevokeGuardianLink,
                                      lang === 'bn'
                                        ? 'বাতিল করা যায়নি'
                                        : 'Failed to revoke guardian link'
                                    )
                                  }
                                  className="min-h-[52px] px-5 py-2.5 text-base font-bold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-50 cursor-pointer"
                                >
                                  {busy
                                    ? '...'
                                    : lang === 'bn'
                                      ? 'হ্যাঁ, বাতিল করুন'
                                      : 'Yes, revoke'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmRevokeLinkId(null)}
                                  className="min-h-[52px] px-5 py-2.5 text-base font-semibold text-slate-700 bg-slate-100 rounded-lg cursor-pointer"
                                >
                                  {t.cancel}
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                disabled={busy || !onRevokeGuardianLink}
                                onClick={() => setConfirmRevokeLinkId(link.id)}
                                className="min-h-[52px] px-5 py-2.5 text-base font-semibold text-red-800 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 disabled:opacity-50 cursor-pointer"
                              >
                                {isPending
                                  ? lang === 'bn'
                                    ? 'আবেদন বাতিল'
                                    : 'Reject'
                                  : lang === 'bn'
                                    ? 'অনুমোদন বাতিল'
                                    : 'Revoke'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* SECTION 3: Document Types Manager */}
      {section === 'documents' && canManageAcademicSettings && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn'
                ? 'ভর্তির প্রয়োজনীয় ডকুমেন্ট তালিকা (যোগ ও সম্পাদনা)'
                : 'Required Admission Documents Manager'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {lang === 'bn'
                ? 'বিদ্যমান যেকোনো ডকুমেন্ট সম্পাদনা করুন অথবা নতুন ডকুমেন্ট যোগ করুন।'
                : 'Edit any existing document requirement or add new custom documents.'}
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {sortedDocs.map((docItem) => {
              const delKey = `doc:${docItem.id}`;
              const isConfirming = confirmDeleteKey === delKey;
              return (
                <div
                  key={docItem.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {docItem.nameBn}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({docItem.nameEn})
                      </span>
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {docItem.isRequired
                        ? lang === 'bn'
                          ? 'বাধ্যতামূলক'
                          : 'Mandatory'
                        : lang === 'bn'
                          ? 'ঐচ্ছিক'
                          : 'Optional'}{' '}
                      ·{' '}
                      {docItem.applicableClassIds.length === 0
                        ? lang === 'bn'
                          ? 'সকল শ্রেণি'
                          : 'All Classes'
                        : `${formatNumber(docItem.applicableClassIds.length, lang)} ${
                            lang === 'bn' ? 'টি শ্রেণি' : 'classes'
                          }`}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditDoc(docItem)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{t.edit}</span>
                    </button>
                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingKey === delKey}
                          onClick={() =>
                            void handleConfirmDelete(delKey, () => onDeleteDocType(docItem.id))
                          }
                          className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                        >
                          {deletingKey === delKey ? '...' : t.delete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(delKey)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 cursor-pointer" aria-label={lang === 'bn' ? `মুছুন: ${docItem.nameBn}` : `Delete: ${docItem.nameEn || docItem.nameBn}`} title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                      >
                        <Trash2 className="w-4 h-4" />
                        <span>{lang === 'bn' ? 'মুছুন' : 'Delete'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            id="doc-edit-form" onSubmit={handleDocSubmit}
            className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800">
                {editingDocId
                  ? lang === 'bn'
                    ? 'ডকুমেন্ট সম্পাদনা করুন'
                    : 'Edit Document Type'
                  : t.addNewDoc}
              </h3>
              {editingDocId && (
                <button
                  type="button"
                  onClick={resetDocForm}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  {t.cancel}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.DOC_NAME_MAX}
                value={docNameBn}
                onChange={(e) => setDocNameBn(e.target.value)}
                placeholder={lang === 'bn' ? 'ডকুমেন্টের নাম (বাংলা)' : 'Document Name (Bengali)'}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                maxLength={FIELD_LIMITS.DOC_NAME_MAX}
                value={docNameEn}
                onChange={(e) => setDocNameEn(e.target.value)}
                placeholder={lang === 'bn' ? 'ইংরেজি নাম (ঐচ্ছিক)' : 'Document Name (English)'}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={docRequired}
                    onChange={(e) => setDocRequired(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  <span>{lang === 'bn' ? 'বাধ্যতামূলক' : 'Mandatory'}</span>
                </label>
                <select
                  value={docScope}
                  onChange={(e) => setDocScope(e.target.value as 'all' | 'selected')}
                  className="flex-1 px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                >
                  <option value="all">{lang === 'bn' ? 'সকল শ্রেণি' : 'All Classes'}</option>
                  <option value="selected">
                    {lang === 'bn' ? 'নির্দিষ্ট শ্রেণি' : 'Specific Classes'}
                  </option>
                </select>
              </div>
            </div>

            {docScope === 'selected' && (
              <div className="flex flex-wrap gap-2">
                {sortedClasses.map((c) => {
                  const selected = docClassIds.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() =>
                        setDocClassIds((prev) =>
                          selected ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                        )
                      }
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border rounded-md cursor-pointer ${
                        selected
                          ? 'bg-[#092C44] text-white border-[#092C44]'
                          : 'bg-white text-slate-700 border-slate-200'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      <span>{lang === 'bn' ? c.nameBn : c.nameEn}</span>
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingDoc}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingDoc ? '...' : editingDocId ? t.save : t.addNewDoc}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* SECTION 4: Classes (Verified Previous Counts Only) */}
      {section === 'classes' && canManageAcademicSettings && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn'
                ? 'শ্রেণি ব্যবস্থাপনা (প্লে থেকে ১০ম)'
                : 'Class Management (Play to Class 10)'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {lang === 'bn'
                ? 'পূর্ববর্তী শিক্ষার্থীর সংখ্যা এখন সম্পূর্ণরূপে নিবন্ধিত শিক্ষার্থীর আসল রেকর্ডের ওপর ভিত্তি করে স্বয়ংক্রিয়ভাবে হিসাব হয়।'
                : 'Continuing student counts are automatically derived strictly from verified student records.'}
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {sortedClasses.map((cls) => {
              const delKey = `class:${cls.id}`;
              const isConfirming = confirmDeleteKey === delKey;
              const verifiedPrev = students.filter(
                (s) => s.classId === cls.id && s.studentType === 'existing'
              ).length;
              return (
                <div
                  key={cls.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {cls.nameBn}{' '}
                      <span className="font-normal text-slate-500">({cls.nameEn})</span>
                    </p>
                    <p className="text-slate-500 mt-0.5">
                      {LEVEL_LABELS[cls.level][lang]} · {t.previousStudents}:{' '}
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {formatNumber(verifiedPrev, lang)}
                      </span>
                    </p>
                    {(() => {
                      const rates = getClassFeeRates(cls);
                      return (
                        <p className="text-slate-500 mt-0.5 font-mono-tabular">
                          {lang === 'bn'
                            ? `ফি: মাসিক ৳${formatNumber(rates.monthlyFee, 'bn')} · ভর্তি ৳${formatNumber(rates.admissionFee, 'bn')} · সেশন ৳${formatNumber(rates.sessionFee, 'bn')} · উন্নয়ন ৳${formatNumber(rates.developmentFee, 'bn')} · পরীক্ষা ফি ৳${formatNumber(rates.examFee, 'bn')}`
                            : `Fees: Monthly ৳${rates.monthlyFee} · Admission ৳${rates.admissionFee} · Session ৳${rates.sessionFee} · Development ৳${rates.developmentFee} · Exam fee ৳${rates.examFee}`}
                        </p>
                      );
                    })()}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditClass(cls)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{t.edit}</span>
                    </button>
                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          disabled={deletingKey === delKey}
                          onClick={() =>
                            void handleConfirmDelete(delKey, () => onDeleteClass(cls.id))
                          }
                          className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                        >
                          {deletingKey === delKey ? '...' : t.delete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(delKey)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 cursor-pointer" aria-label={lang === 'bn' ? `মুছুন: ${cls.nameBn}` : `Delete: ${cls.nameEn || cls.nameBn}`} title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'মুছুন' : 'Delete'}</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            id="class-edit-form" onSubmit={handleClassSubmit}
            className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800">
                {editingClassId
                  ? lang === 'bn'
                    ? 'শ্রেণির তথ্য সম্পাদনা করুন'
                    : 'Edit Class'
                  : t.addNewClass}
              </h3>
              {editingClassId && (
                <button
                  type="button"
                  onClick={resetClassForm}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  {t.cancel}
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.CLASS_NAME_MAX}
                value={classNameBn}
                onChange={(e) => setClassNameBn(e.target.value)}
                placeholder={lang === 'bn' ? 'শ্রেণির নাম (বাংলা)' : 'Class Name (BN)'}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                maxLength={FIELD_LIMITS.CLASS_NAME_MAX}
                value={classNameEn}
                onChange={(e) => setClassNameEn(e.target.value)}
                placeholder={lang === 'bn' ? 'ইংরেজি নাম' : 'Class Name (EN)'}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <select
                value={classLevel}
                onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              >
                <option value="pre_primary">{LEVEL_LABELS.pre_primary[lang]}</option>
                <option value="ebtedayee">{LEVEL_LABELS.ebtedayee[lang]}</option>
                <option value="dakhil">{LEVEL_LABELS.dakhil[lang]}</option>
              </select>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingClass}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{savingClass ? '...' : editingClassId ? t.save : t.addNewClass}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* SECTION 5: Board Exam Subjects & Mark Distribution */}
      {section === 'usage' && canAdmin && (() => {
        const pendingOfflineCount = loadFeeOutbox().filter(
          (item) => item.workspaceId === workspace.id
        ).length;
        const integrity = runWorkspaceIntegrityAudit({
          students,
          classes,
          examSubjects,
          examResults,
          pendingOfflineCount,
          lang,
        });
        return (
          <div className="space-y-4">
            <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
                    <Shield className="w-5 h-5 text-[#136F46]" />
                    <span>
                      {lang === 'bn'
                        ? 'অ্যাপ ও ডাটা স্বাস্থ্য পরীক্ষা'
                        : 'App & Data Health Check'}
                    </span>
                  </h2>
                  <p className="text-xs text-slate-600 mt-1">
                    {lang === 'bn'
                      ? 'কোনো অতিরিক্ত সার্ভার খরচ ছাড়াই শিক্ষার্থী, শ্রেণি, বিষয়, ফলাফল ও অফলাইন রসিদের অসামঞ্জস্য তাৎক্ষণিক যাচাই।'
                      : 'Instant zero-read verification of students, classes, subjects, exam results, and offline queue consistency.'}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold ${
                    integrity.issues.length === 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : integrity.healthy
                        ? 'bg-amber-50 text-amber-800 border border-amber-200'
                        : 'bg-rose-50 text-rose-700 border border-rose-200'
                  }`}
                >
                  {integrity.issues.length === 0 ? (
                    <>
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'সব ডাটা সুরক্ষিত ও সঠিক' : 'All Data Healthy'}</span>
                    </>
                  ) : (
                    <>
                      <AlertTriangle className="w-3.5 h-3.5" />
                      <span>
                        {lang === 'bn'
                          ? `${formatNumber(integrity.issues.length, 'bn')}টি বিষয় নজরে রাখুন`
                          : `${integrity.issues.length} item(s) need attention`}
                      </span>
                    </>
                  )}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">{lang === 'bn' ? 'সক্রিয় শিক্ষার্থী' : 'Active Students'}</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {formatNumber(integrity.activeStudentCount, lang)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">{lang === 'bn' ? 'শ্রেণি ও বিষয়' : 'Classes & Subjects'}</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {formatNumber(integrity.classCount, lang)} / {formatNumber(integrity.subjectCount, lang)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">{lang === 'bn' ? 'সংরক্ষিত ফলাফল' : 'Saved Results'}</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {formatNumber(integrity.resultCount, lang)}
                  </div>
                </div>
                <div className="p-3 rounded-lg bg-slate-50 border border-slate-200">
                  <div className="text-slate-500">{lang === 'bn' ? 'অফলাইন অপেক্ষমাণ' : 'Offline Queue'}</div>
                  <div className="text-base font-bold text-slate-900 mt-0.5">
                    {formatNumber(integrity.pendingOfflineCount, lang)}
                  </div>
                </div>
              </div>

              {integrity.issues.length > 0 && (
                <div className="space-y-2.5 pt-1">
                  {integrity.issues.map((issue) => (
                    <div
                      key={issue.code}
                      className={`p-3.5 rounded-xl border text-xs space-y-1 ${
                        issue.severity === 'error'
                          ? 'bg-rose-50/80 border-rose-200 text-rose-950'
                          : 'bg-amber-50/80 border-amber-200 text-amber-950'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>{lang === 'bn' ? issue.titleBn : issue.titleEn}</span>
                        <span className="px-2 py-0.5 rounded bg-white/80 text-[11px]">
                          {formatNumber(issue.count, lang)}
                        </span>
                      </div>
                      <p className="opacity-90 leading-relaxed">
                        {lang === 'bn' ? issue.detailBn : issue.detailEn}
                      </p>
                      {issue.samples.length > 0 && (
                        <p className="text-[11px] opacity-80 pt-0.5">
                          {issue.samples.join(' • ')}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-6">
              <details>
                <summary className="cursor-pointer text-sm font-semibold">{lang === 'bn' ? 'উন্নত সেটিংস' : 'Advanced settings'}</summary>
                <details className="mt-4 pl-4">
                  <summary className="cursor-pointer text-sm font-semibold">{lang === 'bn' ? 'আরও ভিতরে' : 'Deeper'}</summary>
                  <details className="mt-4 pl-4">
                    <summary className="cursor-pointer text-sm font-semibold">{lang === 'bn' ? 'তারও ভিতরে — রিড-রাইট লগবুক' : 'Even deeper — Read/Write Logbook'}</summary>
                    <div className="mt-4">
                      <UsageLogPanel workspaceId={workspace.id} lang={lang} />
                    </div>
                  </details>
                </details>
              </details>
            </section>
          </div>
        );
      })()}

      {section === 'subjects' && canManageSubjects && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {lang === 'bn'
                  ? 'আলিয়া মাদ্রাসা বোর্ড বিষয় ও নম্বর বণ্টন'
                  : 'Madrasa Board Subjects & Marks Distribution'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'bn'
                  ? `${classCurriculumMeta.sourceTitleBn} · আদর্শ: ${formatNumber(classCurriculumMeta.totalSubjects, 'bn')}টি বিষয়, মোট ${formatNumber(classCurriculumMeta.totalFullMarks, 'bn')} নম্বর`
                  : `${classCurriculumMeta.sourceTitleEn} · Standard: ${classCurriculumMeta.totalSubjects} subjects, ${classCurriculumMeta.totalFullMarks} marks`}
                {classSubjects.length > 0 && (
                  <span className="ml-2 font-semibold text-[#092C44]">
                    ({lang === 'bn' ? 'বর্তমান' : 'Current'}:{' '}
                    {formatNumber(classSubjects.length, lang)}/{formatNumber(classSubjectsTotalMarks, lang)})
                  </span>
                )}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {lang === 'bn' ? classCurriculumMeta.noteBn : classCurriculumMeta.noteEn}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={subjClassId}
                onChange={(e) => {
                  setSubjClassId(e.target.value);
                  setConfirmSyncSubj(false);
                  setAckOverwriteMarks(false);
                  resetSubjectForm();
                }}
                className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
              >
                {sortedClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {lang === 'bn' ? c.nameBn : c.nameEn}
                  </option>
                ))}
              </select>

              {classSubjects.length === 0 && (
                <button
                  type="button"
                  disabled={seedingSubj}
                  onClick={async () => {
                    setSeedingSubj(true);
                    await runWithErrorHandling(
                      () => onSeedBoardSubjects(subjClassId),
                      lang === 'bn'
                        ? 'বোর্ড বিষয় লোড করা যায়নি'
                        : 'Failed to load board subjects'
                    );
                    setSeedingSubj(false);
                  }}
                  className="px-3 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
                >
                  {seedingSubj
                    ? '...'
                    : lang === 'bn'
                      ? 'আদর্শ বোর্ড বিষয় লোড করুন'
                      : 'Load Standard Subjects'}
                </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {classSubjects.map((s) => {
              const delKey = `subj:${s.id}`;
              const isConfirming = confirmDeleteKey === delKey;
              return (
                <div
                  key={s.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                >
                  <div>
                    {s.code.trim() ? (
                      <span className="font-mono-tabular text-slate-500 font-semibold mr-2">
                        [{s.code.trim()}]
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400 mr-2">
                        {lang === 'bn' ? '[কোড প্রযোজ্য নয়]' : '[No Code]'}
                      </span>
                    )}
                    <span className="font-semibold text-slate-900">{s.nameBn}</span>
                    <span className="text-slate-500 ml-2">
                      ({lang === 'bn' ? 'পূর্ণমান' : 'Full'}: {formatNumber(effectiveFullMarks(s), lang)} ·{' '}
                      {lang === 'bn' ? 'লিখিত' : 'W'}: {formatNumber(s.writtenMarks, lang)} · MCQ:{' '}
                      {formatNumber(s.mcqMarks, lang)} ·{' '}
                      {lang === 'bn' ? 'মৌখিক/ব্যব.' : 'Oral'}:{' '}
                      {formatNumber(s.oralPracticalMarks, lang)} ·{' '}
                      {lang === 'bn' ? 'পাস' : 'Pass'}: {formatNumber(effectivePassMarks(effectiveFullMarks(s), s.passMarks), lang)})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => startEditSubject(s)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-50 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>{t.edit}</span>
                    </button>
                    {canManageAcademicSettings && (
                      isConfirming ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingKey === delKey}
                            onClick={() =>
                              void handleConfirmDelete(delKey, () => onDeleteSubject(s.id))
                            }
                            className="px-2 py-1 text-xs font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                          >
                            {deletingKey === delKey ? '...' : t.delete}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-red-700 border border-red-200 rounded hover:bg-red-50 cursor-pointer" aria-label={lang === 'bn' ? `মুছুন: ${s.nameBn}` : `Delete: ${s.nameEn || s.nameBn}`} title={lang === 'bn' ? 'মুছুন' : 'Delete'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'মুছুন' : 'Delete'}</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            id="subject-edit-form" onSubmit={handleSubjectSubmit}
            className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-slate-800">
                {editingSubjId
                  ? lang === 'bn'
                    ? 'বিষয় সম্পাদনা করুন'
                    : 'Edit Subject'
                  : lang === 'bn'
                    ? 'নতুন বিষয় যোগ করুন'
                    : 'Add New Subject'}
              </h3>
              {editingSubjId && (
                <button
                  type="button"
                  onClick={resetSubjectForm}
                  className="text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                >
                  {t.cancel}
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                maxLength={FIELD_LIMITS.SUBJECT_CODE_MAX}
                value={subjCode}
                onChange={(e) => setSubjCode(e.target.value)}
                placeholder={
                  lang === 'bn'
                    ? classCurriculumMeta.isBoardCoded
                      ? 'বোর্ড কোড (যেমন 101)'
                      : 'নিজস্ব কোড (ঐচ্ছিক — এ স্তরে বোর্ড কোড নেই)'
                    : classCurriculumMeta.isBoardCoded
                      ? 'BMEB Code (e.g. 101)'
                      : 'Optional code (no BMEB code at this level)'
                }
                className="px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.SUBJECT_NAME_MAX}
                value={subjNameBn}
                onChange={(e) => setSubjNameBn(e.target.value)}
                placeholder={lang === 'bn' ? 'বিষয়ের নাম (বাংলা)' : 'Subject Name (BN)'}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
              <input
                type="text"
                maxLength={FIELD_LIMITS.SUBJECT_NAME_MAX}
                value={subjNameEn}
                onChange={(e) => setSubjNameEn(e.target.value)}
                placeholder={lang === 'bn' ? 'ইংরেজি নাম' : 'Subject Name (EN)'}
                className="px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-medium text-slate-600">
                {lang === 'bn'
                  ? `বর্তমান মোট পূর্ণমান: ${formatNumber(
                      Math.max(
                        10,
                        (parseInt(toLatinDigits(subjWritten), 10) || 0) +
                          (parseInt(toLatinDigits(subjMcq), 10) || 0) +
                          (parseInt(toLatinDigits(subjOral), 10) || 0) ||
                          parseInt(toLatinDigits(subjFull), 10) ||
                          100
                      ),
                      'bn'
                    )} · পাস নম্বর: ${formatNumber(parseInt(toLatinDigits(subjPass), 10) || 0, 'bn')}`
                  : `Total Full Marks: ${Math.max(
                      10,
                      (parseInt(toLatinDigits(subjWritten), 10) || 0) +
                        (parseInt(toLatinDigits(subjMcq), 10) || 0) +
                        (parseInt(toLatinDigits(subjOral), 10) || 0) ||
                        parseInt(toLatinDigits(subjFull), 10) ||
                        100
                    )} · Pass: ${parseInt(toLatinDigits(subjPass), 10) || 0}`}
              </p>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => applySubjFullPreset(50)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-100 cursor-pointer"
                >
                  {lang === 'bn' ? '৫০ পূর্ণমান (পাস ১৭)' : '50 Full (Pass 17)'}
                </button>
                <button
                  type="button"
                  onClick={() => applySubjFullPreset(100)}
                  className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-100 cursor-pointer"
                >
                  {lang === 'bn' ? '১০০ পূর্ণমান (পাস ৩৩)' : '100 Full (Pass 33)'}
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'পূর্ণমান' : 'Full Marks'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={subjFull}
                  onChange={(e) => handleSubjFullChange(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular font-bold bg-white border border-[#092C44]/40 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {lang === 'bn' ? 'লিখিত নম্বর' : 'Written'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={subjWritten}
                  onChange={(e) => handleSubjPartChange('written', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">MCQ</label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={subjMcq}
                  onChange={(e) => handleSubjPartChange('mcq', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {lang === 'bn' ? 'মৌখিক/ব্যব.' : 'Oral/Prac.'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={subjOral}
                  onChange={(e) => handleSubjPartChange('oral', e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-500 mb-1">
                  {lang === 'bn' ? 'পাস নম্বর' : 'Pass Marks'}
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={subjPass}
                  onChange={(e) => {
                    setSubjPass(e.target.value);
                    setSubjFormError(null);
                  }}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
            {(subjFormError || actionError) && (
              <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 rounded-lg px-3 py-2 text-xs font-medium" role="alert">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{subjFormError || actionError}</span>
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingSubj}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>
                  {savingSubj
                    ? '...'
                    : editingSubjId
                      ? t.save
                      : lang === 'bn'
                        ? 'বিষয় যোগ করুন'
                        : 'Add Subject'}
                </span>
              </button>
            </div>
          </form>

          {classSubjects.length > 0 && (
            <details className="border border-slate-200 rounded-xl bg-slate-50/70 px-4 py-3 text-xs">
              <summary className="cursor-pointer font-semibold text-slate-600 hover:text-[#092C44] select-none list-none flex items-center justify-between gap-2">
                <span>
                  {lang === 'bn'
                    ? 'উন্নত বিষয় ব্যবস্থাপনা (বোর্ড পাঠ্যক্রম রিসেট)'
                    : 'Advanced Subject Tools (Reset to Board Standard)'}
                </span>
                <span className="text-[11px] text-slate-400">
                  {lang === 'bn' ? 'প্রয়োজনে খুলুন' : 'Expand'}
                </span>
              </summary>
              <div className="mt-3 pt-3 border-t border-slate-200 space-y-3">
                {classCurriculumMismatch ? (
                  <p className="text-slate-700 leading-relaxed">
                    {lang === 'bn'
                      ? classCurriculumMismatch.summaryBn
                      : classCurriculumMismatch.summaryEn}
                  </p>
                ) : (
                  <p className="text-slate-600">
                    {lang === 'bn'
                      ? 'বর্তমান বিষয় তালিকা আদর্শ বোর্ড পাঠ্যক্রমের সাথে সামঞ্জস্যপূর্ণ।'
                      : 'Current subject list matches the standard board template.'}
                  </p>
                )}

                {!confirmSyncSubj ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAckOverwriteMarks(false);
                      setConfirmSyncSubj(true);
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? 'আদর্শ বোর্ড মানে হালনাগাদ'
                        : 'Sync to Board Standard'}
                    </span>
                  </button>
                ) : (
                  <div
                    className={`border rounded-lg p-3.5 space-y-3 ${
                      selectedClassEnteredMarksCount > 0
                        ? 'bg-red-50 border-red-300 text-red-900'
                        : 'bg-amber-50 border-amber-200 text-amber-900'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {lang === 'bn'
                            ? `নিশ্চিত করুন: ${formatNumber(classCurriculumMeta.totalSubjects, 'bn')}টি আদর্শ বিষয় (মোট ${formatNumber(classCurriculumMeta.totalFullMarks, 'bn')} নম্বর) দিয়ে প্রতিস্থাপন করা হবে`
                            : `Confirm: Replace with ${classCurriculumMeta.totalSubjects} standard subjects (${classCurriculumMeta.totalFullMarks} total marks)`}
                        </p>
                        <p className="text-[11px] mt-1 font-semibold">
                          {selectedClassEnteredMarksCount > 0
                            ? lang === 'bn'
                              ? `সাবধান! এই শ্রেণিতে ইতিমধ্যে ${formatNumber(selectedClassEnteredMarksCount, 'bn')}টি ফলাফল রেকর্ডে নম্বর বসানো আছে। আগে CSV/ব্যাকআপ নিয়ে নিন।`
                              : `Caution! ${selectedClassEnteredMarksCount} result record(s) already have marks. Export a backup first.`
                            : lang === 'bn'
                              ? 'এই শ্রেণিতে এখনো কোনো নম্বর বসানো হয়নি।'
                              : 'No marks have been entered for this class yet.'}
                        </p>
                      </div>
                    </div>

                    {selectedClassEnteredMarksCount > 0 && (
                      <label className="flex items-start gap-2 pt-2 border-t border-red-200 text-[11px] font-semibold text-red-900 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={ackOverwriteMarks}
                          onChange={(e) => setAckOverwriteMarks(e.target.checked)}
                          className="mt-0.5 rounded border-red-400"
                        />
                        <span>
                          {lang === 'bn'
                            ? 'আমি বুঝেছি যে পুরনো বিষয় মুছে নতুন বসবে এবং আগে ব্যাকআপ/CSV সংরক্ষণ করেছি।'
                            : 'I understand old subjects will be replaced and I have backed up existing marks.'}
                        </span>
                      </label>
                    )}

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          seedingSubj ||
                          (selectedClassEnteredMarksCount > 0 && !ackOverwriteMarks)
                        }
                        onClick={async () => {
                          setSeedingSubj(true);
                          await runWithErrorHandling(
                            () => onSeedBoardSubjects(subjClassId),
                            lang === 'bn'
                              ? 'বোর্ড বিষয় হালনাগাদ করা যায়নি'
                              : 'Failed to sync board subjects'
                          );
                          setSeedingSubj(false);
                          setConfirmSyncSubj(false);
                          setAckOverwriteMarks(false);
                        }}
                        className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-50 cursor-pointer ${
                          selectedClassEnteredMarksCount > 0
                            ? 'bg-red-700 hover:bg-red-800'
                            : 'bg-amber-700 hover:bg-amber-800'
                        }`}
                      >
                        {seedingSubj
                          ? '...'
                          : lang === 'bn'
                            ? 'হালনাগাদ নিশ্চিত করুন'
                            : 'Confirm Sync'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setConfirmSyncSubj(false);
                          setAckOverwriteMarks(false);
                        }}
                        className="min-h-[40px] px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </details>
          )}
        </section>
      )}
    </div>
  );
}
