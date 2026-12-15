import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Bell,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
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
  Plus,
  RefreshCw,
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
  getGithubLatestApkUrl,
  getGithubPagesDomain,
  getGithubPagesUrl,
  getRememberedGithubRepo,
  normalizeGithubRepo,
  runUpdateSafetySelfCheck,
  saveRememberedGithubRepo,
  type GithubCommitUpdateInfo,
  type GithubReleaseInfo,
  type LiveWebUpdateInfo,
  type UpdateSafetySelfCheckReport,
} from '../lib/appVersion';
import { getDualCalendarSnapshot } from '../lib/calendar';
import { formatNumber, LEVEL_LABELS, ROLE_LABELS, UI_TEXT } from '../lib/i18n';
import type {
  NotificationPrefs,
  StorageHealthSnapshot,
} from '../lib/notificationsAndStorage';
import {
  parseFullWorkspaceBackup,
  type FullWorkspaceBackup,
} from '../lib/workspaceService';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type ClassLevel,
  type DocumentType,
  type ExamSubject,
  type LangMode,
  type StaffRole,
  type StudentAdmission,
  type Workspace,
  type WorkspaceMember,
} from '../types/madrasa';
import { PWAInstallButton } from './PWAInstallModal';

export type SettingsSection = 'general' | 'roles' | 'documents' | 'classes' | 'subjects';

interface SettingsViewProps {
  workspace: Workspace;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  members: WorkspaceMember[];
  examSubjects: ExamSubject[];
  students?: StudentAdmission[];
  currentUserRole: StaffRole;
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
  backupHealth?: {
    lastBackupAt: string | null;
    daysSinceBackup: number | null;
    isEmergencyDue: boolean;
  };
  backupCounts?: {
    classes: number;
    students: number;
    feePayments: number;
    examSubjects: number;
    examResults: number;
    routines: number;
    holidays: number;
    notices: number;
    dailyLogs: number;
  };
  onDownloadFullBackup?: () => void;
  onRestoreFullBackup?: (backup: FullWorkspaceBackup) => Promise<number>;
  storageHealth?: StorageHealthSnapshot | null;
  notificationPrefs?: NotificationPrefs;
  notificationPermission?: NotificationPermission | 'unsupported';
  onEnableNotificationsAndStorage?: () => Promise<void>;
  onUpdateNotificationPrefs?: (next: NotificationPrefs) => void;
  onTestNotification?: () => Promise<void>;
  onUpdateProfile: (
    nameBn: string,
    nameEn: string,
    year: string,
    hijriOffsetDays: number,
    staffPin: string,
    adminPin: string,
    githubRepo: string
  ) => Promise<void>;
  onSaveMember: (payload: {
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
    accessPin?: string;
  }) => Promise<void>;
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
  students = [],
  currentUserRole,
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
  backupHealth,
  backupCounts,
  onDownloadFullBackup,
  onRestoreFullBackup,
  storageHealth,
  notificationPrefs,
  notificationPermission = 'default',
  onEnableNotificationsAndStorage,
  onUpdateNotificationPrefs,
  onTestNotification,
  onUpdateProfile,
  onSaveMember,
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
  const canManageSubjects = canAdmin || currentUserRole === 'moderator';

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
    if (initialSection && canAdmin) return initialSection;
    return canAdmin ? 'general' : 'subjects';
  });

  useEffect(() => {
    if (initialSection) {
      if (initialSection === 'subjects' && canManageSubjects) {
        setSection('subjects');
      } else if (canAdmin) {
        setSection(initialSection);
      }
    }
  }, [initialSection, sectionNonce, canAdmin, canManageSubjects]);

  useEffect(() => {
    if (!canAdmin && section !== 'subjects') {
      setSection('subjects');
    }
  }, [canAdmin, section]);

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
  const [staffPin, setStaffPin] = useState('');
  const [adminPin, setAdminPin] = useState('');
  const [showStaffPin, setShowStaffPin] = useState(false);
  const [showAdminPin, setShowAdminPin] = useState(false);
  const [githubRepo, setGithubRepo] = useState(
    workspace.githubRepo || BUILT_GITHUB_REPO || getRememberedGithubRepo() || ''
  );
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [selfCheckReport, setSelfCheckReport] = useState<UpdateSafetySelfCheckReport | null>(null);
  const [runningSelfCheck, setRunningSelfCheck] = useState(false);

  useEffect(() => {
    setMadrasaNameBn(workspace.madrasaNameBn);
    setMadrasaNameEn(workspace.madrasaNameEn);
    setAcademicYear(workspace.academicYear);
    setHijriOffsetDays(workspace.hijriOffsetDays ?? 0);
    setStaffPin('');
    setAdminPin('');
    setGithubRepo(workspace.githubRepo || BUILT_GITHUB_REPO || getRememberedGithubRepo() || '');
  }, [
    workspace.id,
    workspace.madrasaNameBn,
    workspace.madrasaNameEn,
    workspace.academicYear,
    workspace.hijriOffsetDays,
    workspace.githubRepo,
  ]);

  const previewCal = useMemo(
    () => getDualCalendarSnapshot(new Date(), hijriOffsetDays),
    [hijriOffsetDays]
  );

  // 2. Staff & Role Management
  const [memberEmail, setMemberEmail] = useState('');
  const [memberName, setMemberName] = useState('');
  const [memberRole, setMemberRole] = useState<StaffRole>('teacher');
  const [memberPin, setMemberPin] = useState('');
  const [showMemberPin, setShowMemberPin] = useState(false);
  const [memberClassIds, setMemberClassIds] = useState<string[]>([]);
  const [savingMember, setSavingMember] = useState(false);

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
  const [subjPass, setSubjPass] = useState('33');
  const [savingSubj, setSavingSubj] = useState(false);
  const [seedingSubj, setSeedingSubj] = useState(false);

  // Backup & Restore state
  const [pendingRestore, setPendingRestore] = useState<{
    fileName: string;
    backup: FullWorkspaceBackup;
  } | null>(null);
  const [restoringBackup, setRestoringBackup] = useState(false);
  const [restoreResultMsg, setRestoreResultMsg] = useState<string | null>(null);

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
      label: lang === 'bn' ? 'অ্যাডমিন, মডারেটর ও টিচার' : 'Staff Roles',
      icon: Shield,
      visible: canAdmin,
    },
    {
      id: 'documents',
      label: lang === 'bn' ? 'ডকুমেন্ট তালিকা' : 'Documents',
      icon: FileCheck2,
      visible: canAdmin,
    },
    {
      id: 'classes',
      label: lang === 'bn' ? 'শ্রেণি ও পূর্ববর্তী সংখ্যা' : 'Classes & Previous',
      icon: GraduationCap,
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
    setMemberEmail(m.email);
    setMemberName(m.displayName);
    setMemberRole(m.role);
    setMemberPin('');
    setMemberClassIds(m.assignedClassIds || []);
  };

  const handleSaveMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!memberEmail.trim().includes('@')) {
      setActionError(
        lang === 'bn' ? 'সঠিক Gmail ঠিকানা লিখুন।' : 'Please enter a valid Gmail address.'
      );
      return;
    }
    setSavingMember(true);
    setActionError(null);
    try {
      await onSaveMember({
        email: memberEmail.trim().toLowerCase(),
        displayName: memberName.trim(),
        role: memberRole,
        assignedClassIds: memberRole === 'teacher' ? memberClassIds : [],
        accessPin: memberPin.trim(),
      });
      setMemberEmail('');
      setMemberName('');
      setMemberRole('teacher');
      setMemberPin('');
      setMemberClassIds([]);
    } catch (err) {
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

  const startEditDoc = (d: DocumentType) => {
    setEditingDocId(d.id);
    setDocNameBn(d.nameBn);
    setDocNameEn(d.nameEn);
    setDocRequired(d.isRequired);
    setDocScope(d.applicableClassIds.length === 0 ? 'all' : 'selected');
    setDocClassIds(d.applicableClassIds);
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
    setEditingSubjId(s.id);
    setSubjCode(s.code);
    setSubjNameBn(s.nameBn);
    setSubjNameEn(s.nameEn);
    setSubjWritten(String(s.writtenMarks));
    setSubjMcq(String(s.mcqMarks));
    setSubjOral(String(s.oralPracticalMarks));
    setSubjPass(String(s.passMarks));
  };

  const resetSubjectForm = () => {
    setEditingSubjId(null);
    setSubjCode('');
    setSubjNameBn('');
    setSubjNameEn('');
    setSubjWritten('70');
    setSubjMcq('30');
    setSubjOral('0');
    setSubjPass('33');
  };

  const handleSubjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subjNameBn.trim()) return;
    const w = Math.max(0, parseInt(subjWritten, 10) || 0);
    const m = Math.max(0, parseInt(subjMcq, 10) || 0);
    const o = Math.max(0, parseInt(subjOral, 10) || 0);
    const fullMarks = Math.max(10, w + m + o);
    const passMarks = Math.max(1, parseInt(subjPass, 10) || 33);

    setSavingSubj(true);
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
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'বিষয় সংরক্ষণ করা যায়নি'
            : 'Failed to save subject'
      );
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
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center max-w-xl mx-auto space-y-4">
        <Shield className="w-8 h-8 text-slate-400 mx-auto" />
        <div>
          <h2 className="text-base font-bold text-slate-900">
            {lang === 'bn'
              ? 'সেটিংস ও পিন পরিবর্তন শুধুমাত্র অ্যাডমিনের জন্য'
              : 'Settings & PIN Changes Restricted to Admin'}
          </h2>
          <p className="text-xs text-slate-500 mt-1.5">
            {lang === 'bn'
              ? 'পিন পরিবর্তন, নতুন অ্যাডমিন বা স্টাফ যোগ করা এবং মাদ্রাসার তথ্য পরিবর্তন করতে অ্যাডমিন পিন অথবা অনুমোদিত Google অ্যাকাউন্ট দিয়ে আনলক করুন।'
              : 'Verify with Admin PIN or an authorized Admin Google account to change PIN, add staff, or edit madrasa settings.'}
          </p>
        </div>
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-center gap-2.5">
          {onOpenAdminLogin && (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
            >
              {lang === 'bn' ? 'অ্যাডমিন পিন / Google আনলক' : 'Admin PIN / Google Unlock'}
            </button>
          )}
          <PWAInstallButton lang={lang} />
        </div>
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
                className={`min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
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
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <p className="text-amber-900 font-medium">
            {lang === 'bn'
              ? 'আপনি স্টাফ/মডারেটর মোডে আছেন। পিন পরিবর্তন বা নতুন অ্যাডমিন/স্টাফ যুক্ত করতে অ্যাডমিন পিন বা Google দিয়ে ভেরিফাই করুন।'
              : 'PIN changes and staff role management require Admin PIN or verified Google access.'}
          </p>
          {onOpenAdminLogin && (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] shrink-0 cursor-pointer"
            >
              {lang === 'bn' ? 'অ্যাডমিন আনলক' : 'Admin Unlock'}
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
            <h2 className="font-display text-base font-bold text-slate-900 pb-3 border-b border-slate-200">
              {lang === 'bn'
                ? 'মাদ্রাসার তথ্য, শিক্ষাবর্ষ ও হিজরি ক্যালেন্ডার সমন্বয়'
                : 'Madrasa Profile, Session & Hijri Calendar Offset'}
            </h2>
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
                    hijriOffsetDays,
                    staffPin.trim(),
                    adminPin.trim(),
                    githubRepo.trim()
                  );
                  saveRememberedGithubRepo(githubRepo.trim());
                  setStaffPin('');
                  setAdminPin('');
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      {lang === 'bn' ? 'অফিস স্টাফ পিন (Staff PIN)' : 'Office Staff PIN'}
                    </label>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                        workspace.staffPinHash?.startsWith('sha256:')
                          ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {workspace.staffPinHash?.startsWith('sha256:')
                        ? lang === 'bn'
                          ? 'SHA-256 সুরক্ষিত'
                          : 'SHA-256 Protected'
                        : workspace.staffPin
                          ? lang === 'bn'
                            ? 'পিন সচল — আপডেট করুন'
                            : 'Legacy PIN — Re-save'
                          : lang === 'bn'
                            ? 'ডিফল্ট পিন'
                            : 'Default PIN'}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type={showStaffPin ? 'text' : 'password'}
                      maxLength={32}
                      value={staffPin}
                      onChange={(e) => setStaffPin(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'নতুন পিন লিখুন (ফাঁকা রাখলে আগেরটি থাকবে)'
                          : 'New PIN (blank keeps current)'
                      }
                      className="w-full px-3 py-2 pr-10 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowStaffPin((v) => !v)}
                      className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showStaffPin ? 'Hide PIN' : 'Show PIN'}
                    >
                      {showStaffPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {lang === 'bn'
                      ? 'নিরাপত্তার জন্য পিন এনক্রিপ্ট করে রাখা হয়। পরিবর্তন করতে চাইলে নতুন পিন লিখুন।'
                      : 'Stored securely as a salted SHA-256 hash. Enter a new PIN only to change it.'}
                  </p>
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label className="block text-xs font-semibold text-slate-700">
                      {lang === 'bn' ? 'অ্যাডমিন মাস্টার পিন (Admin PIN)' : 'Admin Master PIN'}
                    </label>
                    <span
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                        workspace.adminPinHash?.startsWith('sha256:')
                          ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
                          : 'bg-amber-50 text-amber-800 border-amber-200'
                      }`}
                    >
                      {workspace.adminPinHash?.startsWith('sha256:')
                        ? lang === 'bn'
                          ? 'SHA-256 সুরক্ষিত'
                          : 'SHA-256 Protected'
                        : workspace.adminPin
                          ? lang === 'bn'
                            ? 'পিন সচল — আপডেট করুন'
                            : 'Legacy PIN — Re-save'
                          : lang === 'bn'
                            ? 'ডিফল্ট পিন'
                            : 'Default PIN'}
                    </span>
                  </div>
                  <div className="relative">
                    <input
                      type={showAdminPin ? 'text' : 'password'}
                      maxLength={32}
                      value={adminPin}
                      onChange={(e) => setAdminPin(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'নতুন অ্যাডমিন পিন (ফাঁকা রাখলে আগেরটি থাকবে)'
                          : 'New Admin PIN (blank keeps current)'
                      }
                      className="w-full px-3 py-2 pr-10 text-sm font-mono bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPin((v) => !v)}
                      className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showAdminPin ? 'Hide PIN' : 'Show PIN'}
                    >
                      {showAdminPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    {lang === 'bn'
                      ? 'মোবাইল বা অ্যাপ থেকে পূর্ণ অ্যাডমিন লগইনের এনক্রিপ্টেড মাস্টার পিন।'
                      : 'Encrypted master PIN for Admin login across mobile APK and web.'}
                  </p>
                </div>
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {lang === 'bn'
                    ? 'GitHub রিপোজিটরি (অটো-আপডেট চেকের জন্য)'
                    : 'GitHub Repository (For Auto-Update Checker)'}
                </label>
                <input
                  type="text"
                  maxLength={160}
                  value={githubRepo}
                  onChange={(e) => setGithubRepo(e.target.value)}
                  placeholder="username/an-nahda-madrasa"
                  className="w-full px-3 py-2 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  {lang === 'bn'
                    ? 'আপনার GitHub রিপো লিংক বা "username/repo-name" লিখে সেভ করলে সব ফোনের অ্যাপ সরাসরি নতুন APK আপডেট খুঁজে পাবে।'
                    : 'Save your GitHub "owner/repo" so installed APKs detect new GitHub releases automatically.'}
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
              </div>

              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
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
                  <p className="text-[11px] text-slate-500 font-mono-tabular truncate">
                    {lang === 'bn'
                      ? `বর্তমান ভার্সন: v${APP_VERSION}`
                      : `Current Version: v${APP_VERSION}`}
                    {BUILD_DATE ? ` · ${BUILD_DATE}` : ''}
                  </p>
                </div>
              </div>
            </div>

            {(() => {
              const activeRepo = normalizeGithubRepo(
                workspace.githubRepo || githubRepo || BUILT_GITHUB_REPO || getRememberedGithubRepo()
              );
              const latestApkUrl = getGithubLatestApkUrl(activeRepo);
              const pagesUrl = getGithubPagesUrl(activeRepo);
              const pagesDomain = getGithubPagesDomain(activeRepo);

              return (
                <div className="space-y-3">
                  {onCheckForUpdate && (
                    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800 inline-flex items-center gap-1.5 min-w-0">
                          <GitBranch className="w-3.5 h-3.5 text-[#092C44] shrink-0" />
                          <span className="truncate">
                            {activeRepo || (lang === 'bn' ? 'GitHub রিপো যুক্ত নেই' : 'Repo not set')}
                          </span>
                        </span>
                        <button
                          type="button"
                          disabled={checkingUpdate}
                          onClick={() => void onCheckForUpdate()}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#092C44] bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${checkingUpdate ? 'animate-spin' : ''}`}
                          />
                          <span>{lang === 'bn' ? 'আপডেট চেক' : 'Check Update'}</span>
                        </button>
                      </div>

                      {!activeRepo && (
                        <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-[11px] text-amber-950 leading-relaxed">
                          {lang === 'bn'
                            ? 'GitHub থেকে অটোমেটিক আপডেট নোটিশ পেতে বাম পাশের ফর্মে আপনার রিপোজিটরি ("username/repo-name") লিখে সংরক্ষণ করুন।'
                            : 'Enter your GitHub "owner/repo" in the form on the left and save to receive automatic commit, web, and APK update notices.'}
                        </div>
                      )}

                      {liveWebUpdate?.hasNewerWebBuild && onApplyLiveWebUpdate && (
                        <div className="bg-emerald-50 border border-[#136F46]/30 rounded-lg p-2.5 space-y-2">
                          <p className="text-xs font-bold text-[#136F46] inline-flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {lang === 'bn'
                                ? `নতুন ওয়েব আপডেট (v${liveWebUpdate.version}) প্রস্তুত!`
                                : `Live Web Update (v${liveWebUpdate.version}) Ready!`}
                            </span>
                          </p>
                          <button
                            type="button"
                            onClick={() => void onApplyLiveWebUpdate()}
                            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer"
                          >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>
                              {lang === 'bn'
                                ? 'এখনই অটো-সিঙ্ক ও আপডেট করুন'
                                : 'Sync & Update App Now'}
                            </span>
                          </button>
                        </div>
                      )}

                      {commitInfo && (
                        <div
                          className={`rounded-lg p-2.5 border text-[11px] space-y-1.5 ${
                            commitInfo.hasNewerCommit
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                              : 'bg-white border-slate-200 text-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold inline-flex items-center gap-1.5">
                              <GitBranch className="w-3 h-3 shrink-0" />
                              <span>
                                {commitInfo.hasNewerCommit
                                  ? lang === 'bn'
                                    ? `GitHub-এ নতুন কোড পুশ হয়েছে (#${commitInfo.shortSha})`
                                    : `New Commit on GitHub (#${commitInfo.shortSha})`
                                  : lang === 'bn'
                                    ? `সর্বশেষ GitHub কমিট: #${commitInfo.shortSha}`
                                    : `Latest GitHub Commit: #${commitInfo.shortSha}`}
                              </span>
                            </span>
                            {commitInfo.hasNewerCommit && onMarkCommitSeen && (
                              <button
                                type="button"
                                onClick={() => onMarkCommitSeen(commitInfo.sha)}
                                className="text-[10px] font-bold text-[#136F46] underline cursor-pointer shrink-0"
                              >
                                {lang === 'bn' ? 'দেখা হয়েছে' : 'Mark Seen'}
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] opacity-90 truncate">{commitInfo.message}</p>
                        </div>
                      )}

                      {releaseInfo?.hasNewerBuild ? (
                        <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-2.5 space-y-2">
                          <p className="text-xs font-bold text-emerald-900">
                            {lang === 'bn'
                              ? `নতুন আপডেট (v${releaseInfo.version}) GitHub-এ তৈরি হয়েছে!`
                              : `New Update (v${releaseInfo.version}) Available on GitHub!`}
                          </p>
                          <a
                            href={releaseInfo.apkDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E]"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>
                              {lang === 'bn'
                                ? 'নতুন .APK ডাউনলোড ও আপডেট করুন'
                                : 'Download Latest .APK Update'}
                            </span>
                          </a>
                        </div>
                      ) : releaseInfo ? (
                        <div className="text-[11px] text-slate-600 flex items-center justify-between gap-2">
                          <span>
                            {lang === 'bn'
                              ? `সর্বশেষ রিলিজ: v${releaseInfo.version}`
                              : `Latest Release: v${releaseInfo.version}`}
                          </span>
                          <a
                            href={releaseInfo.apkDownloadUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold text-[#092C44] underline inline-flex items-center gap-1"
                          >
                            <Download className="w-3 h-3" />
                            <span>APK</span>
                          </a>
                        </div>
                      ) : activeRepo ? (
                        <a
                          href={latestApkUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="w-full min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>
                            {lang === 'bn'
                              ? 'সরাসরি সর্বশেষ .APK ডাউনলোড'
                              : 'Direct Latest .APK Download'}
                          </span>
                        </a>
                      ) : null}
                    </div>
                  )}

                  {activeRepo && (
                    <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3 space-y-2 text-[11px] text-amber-950">
                      <p className="font-bold">
                        {lang === 'bn'
                          ? 'GitHub Pages লাইভ ওয়েব ও Google লগইন সেটআপ:'
                          : 'GitHub Pages Live Web & Google Login Setup:'}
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
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#092C44] shrink-0 cursor-pointer"
                        >
                          {copiedDomain ? (
                            <Check className="w-3 h-3 text-emerald-700" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>{copiedDomain ? 'কপি' : 'ডোমেইন কপি'}</span>
                        </button>
                      </div>
                      <p className="leading-relaxed text-amber-900">
                        {lang === 'bn'
                          ? '১) GitHub Repo → Settings → Pages থেকে Source: "GitHub Actions" দিলে এই ওয়েব লিংক সর্বদা অটো-আপডেট হবে। ২) সেখানে Google লগইন চালু করতে Firebase Console → Authentication → Authorized domains-এ উপরের ডোমেইনটি যোগ করুন।'
                          : 'Enable GitHub Pages (GitHub Actions) for auto-updating live web, and add the domain above to Firebase Authorized Domains for Google Login.'}
                      </p>
                      <a
                        href={pagesUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#092C44] underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>{pagesUrl}</span>
                      </a>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="pt-1 flex flex-wrap items-center gap-2">
              <PWAInstallButton lang={lang} />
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

            <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3.5 text-[11px] text-emerald-950 space-y-2.5">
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
                      workspace.githubRepo ||
                        githubRepo ||
                        BUILT_GITHUB_REPO ||
                        getRememberedGithubRepo()
                    );
                    setRunningSelfCheck(true);
                    try {
                      const report = await runUpdateSafetySelfCheck(activeRepo);
                      setSelfCheckReport(report);
                    } finally {
                      setRunningSelfCheck(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-bold text-white bg-[#136F46] rounded-md hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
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

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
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
                <div className="bg-white border border-emerald-200 rounded-lg p-2.5 space-y-1.5 text-[11px] text-slate-700">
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
                  ? 'প্রতি ৪ দিনে অটো-কী রিনিউয়াল, মনোটনিক VersionCode এবং বিল্ড-পরবর্তী apksigner যাচাই যুক্ত থাকায় একবার নতুন অ্যাপ ইনস্টল করার পর ভবিষ্যতের কোনো আপডেটে আর প্যাকেজ কনফ্লিক্ট হবে না।'
                  : 'With 4-day keystore keepalive, monotonic versionCode, and post-build apksigner verification, future updates will never trigger package conflicts.'}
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
                        className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${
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
                    <span className="text-[11px] font-semibold text-slate-500">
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
                      className={`text-[11px] font-bold px-2 py-0.5 rounded border ${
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
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-600">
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

                  <p className="text-[11px] text-slate-600 leading-relaxed">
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

          {/* Complete Workspace Data Backup & Emergency Restore */}
          {(onDownloadFullBackup || onRestoreFullBackup) && (
            <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200">
                <div className="flex items-center gap-3">
                  <div className="p-2 rounded-lg bg-[#092C44]/10 text-[#092C44] shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div>
                    <h2 className="font-display text-base font-bold text-slate-900">
                      {lang === 'bn'
                        ? 'সম্পূর্ণ ডেটা ব্যাকআপ ও রিস্টোর (Emergency Backup)'
                        : 'Complete Workspace Data Backup & Restore'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lang === 'bn'
                        ? 'সকল শিক্ষার্থী, রোল, বেতন-ফি রসিদ, পরীক্ষার রেজাল্ট, রুটিন, ছুটি ও লগের ১-ক্লিক সম্পূর্ণ ব্যাকআপ ফাইল (.json) সংরক্ষণ ও পুনরুদ্ধার করুন।'
                        : 'Download or restore a complete JSON snapshot of students, fee receipts, exam results, routine, holidays, and logs.'}
                    </p>
                  </div>
                </div>

                {onDownloadFullBackup && (
                  <button
                    type="button"
                    onClick={onDownloadFullBackup}
                    className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] shrink-0 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>
                      {lang === 'bn'
                        ? 'সম্পূর্ণ ব্যাকআপ ডাউনলোড (.json)'
                        : 'Download Full Backup (.json)'}
                    </span>
                  </button>
                )}
              </div>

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
                      <p className="text-[11px] opacity-90">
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
                        <p className="text-[11px] text-slate-500">
                          {lang === 'bn' ? 'শিক্ষার্থী' : 'Students'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#092C44]">
                          {formatNumber(backupCounts.students, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {lang === 'bn' ? 'বেতন রসিদ' : 'Receipts'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#136F46]">
                          {formatNumber(backupCounts.feePayments, lang)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-slate-500">
                          {lang === 'bn' ? 'পরীক্ষার রেজাল্ট' : 'Results'}
                        </p>
                        <p className="text-sm font-bold font-mono-tabular text-[#092C44]">
                          {formatNumber(backupCounts.examResults, lang)}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Safe JSON Restore Box */}
                {onRestoreFullBackup && (
                  <div className="lg:col-span-6 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-slate-900">
                        {lang === 'bn'
                          ? 'পূর্বের ব্যাকআপ ফাইল থেকে পুনরুদ্ধার (Restore)'
                          : 'Restore from Saved Backup File (.json)'}
                      </p>
                      <label className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0">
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
                            try {
                              const text = await file.text();
                              const parsed = parseFullWorkspaceBackup(text);
                              setPendingRestore({ fileName: file.name, backup: parsed });
                            } catch (err) {
                              setPendingRestore(null);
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
                      <div className="bg-white border border-amber-300 rounded-lg p-3 space-y-2.5 text-xs">
                        <p className="font-bold text-slate-900">
                          {lang === 'bn' ? 'রিস্টোর প্রিভিউ:' : 'Backup Preview:'}{' '}
                          <span className="font-mono text-[#092C44]">{pendingRestore.fileName}</span>
                        </p>
                        <p className="text-[11px] text-slate-600 font-mono-tabular">
                          {lang === 'bn'
                            ? `শ্রেণি: ${formatNumber(pendingRestore.backup.classes.length, 'bn')} · শিক্ষার্থী: ${formatNumber(pendingRestore.backup.students.length, 'bn')} · রসিদ: ${formatNumber(pendingRestore.backup.feePayments.length, 'bn')} · রেজাল্ট: ${formatNumber(pendingRestore.backup.examResults.length, 'bn')} · রুটিন: ${formatNumber(pendingRestore.backup.routines.length, 'bn')}`
                            : `Classes: ${pendingRestore.backup.classes.length} · Students: ${pendingRestore.backup.students.length} · Receipts: ${pendingRestore.backup.feePayments.length} · Results: ${pendingRestore.backup.examResults.length}`}
                        </p>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={restoringBackup}
                            onClick={async () => {
                              setRestoringBackup(true);
                              setActionError(null);
                              try {
                                const total = await onRestoreFullBackup(pendingRestore.backup);
                                setRestoreResultMsg(
                                  lang === 'bn'
                                    ? `মোট ${formatNumber(total, 'bn')}টি রেকর্ড ব্যাকআপ থেকে ক্লাউডে রিস্টোর সম্পন্ন হয়েছে।`
                                    : `Restored ${total} records to workspace.`
                                );
                                setPendingRestore(null);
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
                            className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
                          >
                            {restoringBackup
                              ? '...'
                              : lang === 'bn'
                                ? 'নিশ্চিত করে রিস্টোর করুন'
                                : 'Confirm & Restore'}
                          </button>
                          <button
                            type="button"
                            disabled={restoringBackup}
                            onClick={() => setPendingRestore(null)}
                            className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="text-[11px] text-slate-500 leading-relaxed">
                        {lang === 'bn'
                          ? 'ভুলবশত কোনো ডেটা মুছে গেলে আগে ডাউনলোড করা .json ব্যাকআপ ফাইল নির্বাচন করে নিরাপদে সব তথ্য ফিরিয়ে আনুন।'
                          : 'Select a previously exported .json backup file to restore deleted or overwritten records safely.'}
                      </p>
                    )}

                    {restoreResultMsg && (
                      <p className="text-xs font-semibold text-[#136F46]">{restoreResultMsg}</p>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

        </div>
      )}

      {/* SECTION 2: Admin, Moderator & Class Teacher RBAC */}
      {section === 'roles' && canAdmin && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="font-display text-base font-bold text-slate-900">
              {t.staffAccessTitle}
            </h2>
            <p className="text-xs text-slate-500 mt-1">{t.staffAccessDesc}</p>
          </div>

          <div className="divide-y divide-slate-100">
            <div className="py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div>
                <p className="font-semibold text-slate-900">{workspace.ownerEmail}</p>
                <p className="text-slate-500">
                  {lang === 'bn' ? 'প্রধান অ্যাডমিন (ওয়ার্কস্পেস মালিক)' : 'Primary Admin (Owner)'}
                </p>
              </div>
              <span className="font-semibold text-[#092C44]">
                {ROLE_LABELS.admin[lang]}
              </span>
            </div>

            {members.map((m) => {
              const delKey = `member:${m.id}`;
              const isConfirming = confirmDeleteKey === delKey;
              return (
                <div
                  key={m.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
                >
                  <div>
                    <p className="font-semibold text-slate-900">
                      {m.displayName || m.email}{' '}
                      <span className="font-normal text-slate-500">({m.email})</span>
                    </p>
                    <p className="text-slate-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                      <span>
                        {m.role === 'teacher'
                          ? m.assignedClassIds.length === 0
                            ? lang === 'bn'
                              ? 'বিষয় শিক্ষক (সাধারণ শিক্ষক)'
                              : 'Subject Teacher'
                            : lang === 'bn'
                              ? 'শ্রেণি শিক্ষক'
                              : 'Class Teacher'
                          : ROLE_LABELS[m.role][lang]}
                      </span>
                      {((m.accessPinHash && m.accessPinHash.startsWith('sha256:')) ||
                        (m.accessPin && m.accessPin.trim().length > 0)) && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                          <KeyRound className="w-2.5 h-2.5" />
                          {m.accessPinHash?.startsWith('sha256:')
                            ? lang === 'bn'
                              ? 'এনক্রিপ্টেড পিন সচল'
                              : 'Encrypted PIN Set'
                            : lang === 'bn'
                              ? 'ব্যক্তিগত পিন সচল'
                              : 'PIN Set'}
                        </span>
                      )}
                      {m.role === 'teacher' && (
                        <>
                          <span>·</span>
                          <span>
                            {m.assignedClassIds.length === 0
                              ? lang === 'bn'
                                ? 'রুটিন ও নম্বর এন্ট্রি (সব শ্রেণি)'
                                : 'Routine & Exam Marks'
                              : m.assignedClassIds
                                  .map((cid) => {
                                    const c = sortedClasses.find((x) => x.id === cid);
                                    return c ? (lang === 'bn' ? c.nameBn : c.nameEn) : cid;
                                  })
                                  .join(', ')}
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  {m.email.toLowerCase() !== workspace.ownerEmail.toLowerCase() && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEditMember(m)}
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
                              void handleConfirmDelete(delKey, () =>
                                onRemoveMember(m.id, m.email)
                              )
                            }
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                          >
                            {deletingKey === delKey ? '...' : lang === 'bn' ? 'অপসারণ' : 'Remove'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1 text-[11px] text-slate-600 border border-slate-200 rounded cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                          title={lang === 'bn' ? 'অপসারণ' : 'Remove'}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleSaveMemberSubmit}
            className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-4"
          >
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                {lang === 'bn'
                  ? 'নতুন শিক্ষক / স্টাফ যোগ অথবা রোল ও পিন আপডেট করুন'
                  : 'Add or Update Staff Member Role & PIN'}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'এখানে যুক্ত করা যেকোনো শিক্ষক তাঁর Gmail ও নির্ধারিত পিন দিয়ে সরাসরি মোবাইল APK বা ওয়েব অ্যাপে লগইন করতে পারবেন।'
                  : 'Added teachers can sign in directly on Android APK or Web using their Gmail and assigned PIN.'}
              </p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'শিক্ষকের Gmail *' : 'Gmail Address *'}
                </label>
                <input
                  type="email"
                  required
                  value={memberEmail}
                  onChange={(e) => setMemberEmail(e.target.value)}
                  placeholder="teacher@gmail.com"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'শিক্ষকের নাম' : 'Display Name'}
                </label>
                <input
                  type="text"
                  value={memberName}
                  onChange={(e) => setMemberName(e.target.value)}
                  placeholder={lang === 'bn' ? 'যেমন: মাওলানা করিম' : 'Teacher Name'}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'দায়িত্ব / রোল' : 'Role'}
                </label>
                <select
                  value={memberRole}
                  onChange={(e) => setMemberRole(e.target.value as StaffRole)}
                  className="w-full px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg"
                >
                  <option value="teacher">
                    {lang === 'bn'
                      ? 'শিক্ষক / শ্রেণি শিক্ষক (রুটিন ও নম্বর এন্ট্রি)'
                      : 'Teacher / Class Teacher'}
                  </option>
                  <option value="moderator">
                    {ROLE_LABELS.moderator[lang]} ({lang === 'bn' ? 'অফিস ও সকল শ্রেণি' : 'Office & All Classes'})
                  </option>
                  <option value="admin">
                    {ROLE_LABELS.admin[lang]} ({lang === 'bn' ? 'পূর্ণ নিয়ন্ত্রণ' : 'Full Control'})
                  </option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                  {lang === 'bn' ? 'ব্যক্তিগত পিন (৪-৮ সংখ্যা)' : 'Personal Login PIN'}
                </label>
                <div className="relative">
                  <input
                    type={showMemberPin ? 'text' : 'password'}
                    maxLength={32}
                    value={memberPin}
                    onChange={(e) => setMemberPin(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'নতুন পিন লিখুন (ফাঁকা রাখলে আগেরটি থাকবে)'
                        : 'New PIN (blank keeps existing)'
                    }
                    className="w-full px-3 py-2 pr-9 text-xs font-mono bg-white border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMemberPin((v) => !v)}
                    className="absolute inset-y-0 right-2 flex items-center text-slate-400 hover:text-slate-700 cursor-pointer"
                    aria-label={showMemberPin ? 'Hide PIN' : 'Show PIN'}
                  >
                    {showMemberPin ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
              </div>
            </div>

            {memberRole === 'teacher' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700">
                    {memberClassIds.length === 0
                      ? lang === 'bn'
                        ? 'বর্তমান ধরন: বিষয় শিক্ষক (কোনো শ্রেণি টিক না দিলে শুধু নিজস্ব পাঠদান সূচি ও নম্বর এন্ট্রি প্যানেল পাবেন)'
                        : 'Current type: Subject Teacher (sees teaching schedule & marks entry across classes)'
                      : lang === 'bn'
                        ? 'বর্তমান ধরন: শ্রেণি শিক্ষক (টিক দেওয়া শ্রেণির সম্পূর্ণ ড্যাশবোর্ড পাবেন)'
                        : 'Current type: Class Teacher (gets homeroom dashboard for checked classes)'}
                  </p>
                  {memberClassIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMemberClassIds([])}
                      className="text-[11px] font-semibold text-[#092C44] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'সব টিক সরিয়ে বিষয় শিক্ষক করুন' : 'Clear to Subject Teacher'}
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
                        onClick={() =>
                          setMemberClassIds((prev) =>
                            checked ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                          )
                        }
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border rounded-md cursor-pointer ${
                          checked
                            ? 'bg-[#092C44] text-white border-[#092C44]'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                        <span>{lang === 'bn' ? c.nameBn : c.nameEn}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingMember}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{savingMember ? '...' : lang === 'bn' ? 'রোল ও পিন সংরক্ষণ করুন' : 'Save Member'}</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* SECTION 3: Document Types Manager */}
      {section === 'documents' && canAdmin && (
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
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                        >
                          {deletingKey === delKey ? '...' : t.delete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 text-[11px] text-slate-600 border border-slate-200 rounded cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(delKey)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleDocSubmit}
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
      {section === 'classes' && canAdmin && (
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
                          className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                        >
                          {deletingKey === delKey ? '...' : t.delete}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(null)}
                          className="px-2 py-1 text-[11px] text-slate-600 border border-slate-200 rounded cursor-pointer"
                        >
                          {t.cancel}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteKey(delKey)}
                        className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleClassSubmit}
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
      {section === 'subjects' && canManageSubjects && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div className="pb-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                {lang === 'bn'
                  ? 'আলিয়া মাদ্রাসা বোর্ড বিষয় ও নম্বর বণ্টন (২০২৬)'
                  : 'Madrasa Board Subjects & Marks Distribution'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {lang === 'bn'
                  ? 'শ্রেণি নির্বাচন করে এক ক্লিকে বোর্ড নির্ধারিত বিষয় লোড বা কাস্টমাইজ করুন।'
                  : 'Select a class to auto-load BMEB subjects or edit marks split.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={subjClassId}
                onChange={(e) => {
                  setSubjClassId(e.target.value);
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
                      ? 'বোর্ড বিষয় লোড করুন'
                      : 'Load Board Subjects'}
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
                    <span className="font-mono-tabular text-slate-400 mr-2">[{s.code}]</span>
                    <span className="font-semibold text-slate-900">{s.nameBn}</span>
                    <span className="text-slate-500 ml-2">
                      ({lang === 'bn' ? 'পূর্ণমান' : 'Full'}: {formatNumber(s.fullMarks, lang)} ·{' '}
                      {lang === 'bn' ? 'লিখিত' : 'W'}: {formatNumber(s.writtenMarks, lang)} · MCQ:{' '}
                      {formatNumber(s.mcqMarks, lang)} ·{' '}
                      {lang === 'bn' ? 'মৌখিক/ব্যব.' : 'Oral'}:{' '}
                      {formatNumber(s.oralPracticalMarks, lang)} ·{' '}
                      {lang === 'bn' ? 'পাস' : 'Pass'}: {formatNumber(s.passMarks, lang)})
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
                    {canAdmin && (
                      isConfirming ? (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={deletingKey === delKey}
                            onClick={() =>
                              void handleConfirmDelete(delKey, () => onDeleteSubject(s.id))
                            }
                            className="px-2 py-1 text-[11px] font-semibold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                          >
                            {deletingKey === delKey ? '...' : t.delete}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2 py-1 text-[11px] text-slate-600 border border-slate-200 rounded cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(delKey)}
                          className="p-1.5 text-slate-400 hover:text-red-700 rounded hover:bg-red-50 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <form
            onSubmit={handleSubjectSubmit}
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
                placeholder={lang === 'bn' ? 'বিষয় কোড (যেমন 101)' : 'Code (e.g. 101)'}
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
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  {lang === 'bn' ? 'লিখিত নম্বর' : 'Written'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={subjWritten}
                  onChange={(e) => setSubjWritten(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">MCQ</label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={subjMcq}
                  onChange={(e) => setSubjMcq(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  {lang === 'bn' ? 'মৌখিক/ব্যব.' : 'Oral/Prac.'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={subjOral}
                  onChange={(e) => setSubjOral(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] text-slate-500 mb-1">
                  {lang === 'bn' ? 'পাস নম্বর' : 'Pass Marks'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={subjPass}
                  onChange={(e) => setSubjPass(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono-tabular bg-white border border-slate-200 rounded-lg"
                />
              </div>
            </div>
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
        </section>
      )}
    </div>
  );
}
