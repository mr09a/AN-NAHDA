import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocFromCache,
  getDocs,
  getDocsFromCache,
  limit,
  onSnapshot,
  orderBy,
  query,
  startAfter,
  Timestamp,
  where,
  type Query,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Banknote,
  Bell,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Database,
  Download,
  Eye,
  FileText,
  FileWarning,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Lock,
  Mail,
  Menu,
  RefreshCw,
  Scale,
  Settings,
  ShieldCheck,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallModal';
import { OfflineSyncNotice } from './components/v2/OfflineSyncNotice';
import { GlobalSearch } from './components/GlobalSearch';
import { LiveHeaderClock } from './components/LiveHeaderClock';
import { MadrasaBackdrop } from './components/MadrasaBackdrop';
import { MadrasaLoader } from './components/MadrasaLoader';
import { MadrasaWisdomBanner } from './components/MadrasaWisdomBanner';
import { NotificationsSheet } from './components/NotificationsSheet';
import { tabFromHash } from './lib/globalSearch';
import { sortActivityLogsNewestFirst } from './lib/activityLog';
import { dedupeExamResults } from './lib/reportCard';
import { unreadGuardianMessageCount } from './lib/guardianMessages';
import { buildV2BackupCompanionJson } from './lib/v2/backupV2';
import { downloadTextFile } from './lib/printDocument';
import { toLocalDateKey, todayLocalDateKey } from './lib/calendar';
import {
  clearCachedAccess,
  formatFirestoreLoadError,
  isSameAccessProfile,
  readCachedAccess,
  withTimeout,
  writeCachedAccess,
  type FormattedLoadError,
} from './lib/v2/fastLoad';
import { withPendingWriteTracking } from './lib/v2/offlineQueue';
import { flushFeeOutbox } from './lib/v2/feeOutbox';
import {
  clearCollectionSyncTimestamps,
  getLastCollectionSyncMs,
  getLastFullSyncMs,
  getRequiredScopesForTab,
  LOW_CHURN_TTL_MS,
  MANUAL_SYNC_COOLDOWN_MS,
  markCollectionSynced,
  markFullSynced,
  markPortalLoginLogged,
  MEDIUM_CHURN_TTL_MS,
  mergeActivatedScopes,
  mergeRowsById,
  needsFullSync,
  PUBLIC_NOTICE_TTL_MS,
  RESULTS_SYNC_TTL_MS,
  shouldLogPortalLogin,
  shouldRefreshFromServer,
  SUBJECTS_SYNC_TTL_MS,
  writeCachedDashboardSummary,
  type DataScope,
} from './lib/v2/cachePolicy';
import {
  computeDeltaCursorSinceMs,
  computeMaxServerTimestampMs,
  mergeExamResultRows,
} from './lib/examSync';
import { examResultId, normalizeExamYear, resultTerm } from './lib/reportCard';
import {
  deleteExamScheduleEntry,
  deleteGuardianRequest,
  respondGuardianRequest,
  saveExamScheduleEntry,
  submitGuardianRequest,
} from './lib/v2/v2Service';
import type { SettingsSection } from './components/SettingsView';

function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      await new Promise((r) => window.setTimeout(r, 450));
      try {
        return await factory();
      } catch {
        throw err;
      }
    }
  });
}

const DailyLogView = lazyWithRetry(() => import('./components/DailyLogView').then((m) => ({ default: m.DailyLogView })));
const ExamResultsView = lazyWithRetry(() => import('./components/ExamResultsView').then((m) => ({ default: m.ExamResultsView })));
const AccountsView = lazyWithRetry(() => import('./components/AccountsView').then((m) => ({ default: m.AccountsView })));
const ReportsView = lazyWithRetry(() => import('./components/ReportsView').then((m) => ({ default: m.ReportsView })));
const FeesView = lazyWithRetry(() => import('./components/FeesView').then((m) => ({ default: m.FeesView })));
const GuardianMessagesView = lazyWithRetry(() => import('./components/GuardianMessagesView').then((m) => ({ default: m.GuardianMessagesView })));
const HolidaysAndNoticesView = lazyWithRetry(() => import('./components/HolidaysAndNoticesView').then((m) => ({ default: m.HolidaysAndNoticesView })));
const OverviewAndClassesView = lazyWithRetry(() => import('./components/OverviewAndClassesView').then((m) => ({ default: m.OverviewAndClassesView })));
const StudentModal = lazyWithRetry(() => import('./components/StudentModal').then((m) => ({ default: m.StudentModal })));
const StudentsAndMissingView = lazyWithRetry(() => import('./components/StudentsAndMissingView').then((m) => ({ default: m.StudentsAndMissingView })));
const RoutineView = lazyWithRetry(() => import('./components/RoutineView').then((m) => ({ default: m.RoutineView })));
const SettingsView = lazyWithRetry(() => import('./components/SettingsView').then((m) => ({ default: m.SettingsView })));
const AndroidAppGuideModal = lazyWithRetry(() => import('./components/AndroidAppGuideModal').then((m) => ({ default: m.AndroidAppGuideModal })));
import {
  applyCleanWebUpdateAndReload,
  BUILT_GITHUB_REPO,
  checkAndRecordPostUpdate,
  checkGithubLatestCommit,
  checkGithubLatestRelease,
  checkGithubPagesLiveVersion,
  DEFAULT_GITHUB_REPO,
  OFFICIAL_APK_DOWNLOAD_URL,
  getAssetUrl,
  getRememberedGithubRepo,
  inferGithubRepoFromLocation,
  isNativeAndroidApp,
  isRunningInsideBundledApk,
  markGithubCommitSeen,
  normalizeGithubRepo,
  saveRememberedGithubRepo,
  triggerOfficialApkDownload,
  type GithubCommitUpdateInfo,
  type GithubReleaseInfo,
  type LiveWebUpdateInfo,
} from './lib/appVersion';
import {
  getSolarAmbience,
  loadMadrasaAmbiencePrefs,
  saveMadrasaAmbiencePrefs,
  type MadrasaAmbiencePrefs,
} from './lib/solarTheme';
import {
  ensureBackHistoryGuard,
  getBackStackDepth,
  getLastInteractionElement,
  installGestureHistoryGuard,
  markBackGuardConsumed,
  popTopBackLayer,
  restoreScrollAndOrigin,
  subscribeBackStack,
  useBackLayer,
  type NavHistoryEntry,
} from './lib/backNavigation';
import {
  getBrowserNotificationPermission,
  getNotificationPrefs,
  getStorageHealthSnapshot,
  requestNotificationAccess,
  requestPersistentStorage,
  saveNotificationPrefs,
  sendDeviceNotification,
  type NotificationPrefs,
  type StorageHealthSnapshot,
} from './lib/notificationsAndStorage';
import {
  consumePendingGoogleRedirect,
  db,
  formatAuthError,
  formatGoogleAuthError,
  handleFirestoreError,
  OperationType,
  registerWithEmailPassword,
  reloadCurrentUser,
  sendEmailVerificationToCurrentUser,
  sendPasswordReset,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutUser,
  subscribeAuthState,
  type AuthUser,
} from './lib/firebase';
import {
  formatNumber,
  getAcademicSeasonPhase,
  getMissingDocs,
  getPortalRoleMeta,
  isActiveStudent,
  toLatinDigits,
  UI_TEXT,
} from './lib/i18n';
import { isSafeHttpsUrl } from './lib/security';
import { authEmailVerified } from './lib/authAccess';
import {
  approveGuardianLinkById,
  backfillEnrollmentHistory,
  backfillExamResultTerms,
  deleteGuardianMessage,
  markGuardianMessageRead,
  publishExamResults,
  sendGuardianMessages,
  saveAccountEntry,
  saveAccountCategory,
  voidAccountEntry,
  backfillStudentDirectory,
  bootstrapDefaultWorkspace,
  bootstrapFirstAdmin,
  cacheWorkspace,
  approveStaffAccessRequest,
  claimLegacyWorkspaceOwnership,
  claimWorkspaceMemberInvite,
  createStaffAccountWithMember,
  rejectStaffAccessRequest,
  reverseFeePayment,
  deleteHolidayEntry,
  deleteNoticeEntry,
  deleteRoutineEntry,
  archiveStudentAdmission,
  restoreStudentAdmission,
  exportFullWorkspaceBackup,
  getDefaultWorkspace,
  getBackupHealthStatus,
  getCachedWorkspace,
  promoteStudentsToClass,
  removeAcademicClass,
  removeDocumentType,
  removeExamSubject,
  removeWorkspaceMember,
  revokeMemberInvite,
  inviteWorkspaceMember,
  listGuardianLinks,
  listGuardianProfiles,
  resolveWorkspaceAccess,
  repairOwnMemberRecord,
  restoreFullWorkspaceBackup,
  revokeGuardianLinkById,
  rebuildGuardianAccess,
  signInGuardianWithPhoneRoll,
  submitStaffAccessRequest,
  saveAcademicClass,
  saveBatchExistingStudents,
  saveDocumentType,
  saveExamResult,
  saveExamResultsBatch,
  saveExamSubject,
  saveFeePayment,
  saveHolidayEntry,
  saveNoticeEntry,
  saveRoutineEntry,
  saveStudentAdmission,
  sanitizeStudentDirectoryRecord,
  saveWorkspaceMember,
  setActivityActorContext,
  studentDirectoryToAdmission,
  seedBoardSubjectsForClass,
  seedDefaultHolidays,
  seedDefaultRoutineForClass,
  standardizeAllRoutineTimes,
  toggleStudentDocument,
  updateClassFeeStructure,
  updateWorkspaceProfile,
  logWorkspaceActivity,
  type BatchExistingStudentInput,
  type FullWorkspaceBackup,
} from './lib/workspaceService';
import { recordUsageReads, setUsageIdentity } from './lib/usageLog';
import type {
  AcademicClass,
  AccessProfile,
  AccountCustomCategory,
  AccountEntry,
  ActivePortalRole,
  ActiveTab,
  ActivityActorRole,
  ActivityLog,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamScheduleEntry,
  ExamSubject,
  FeePayment,
  GuardianLink,
  GuardianMessage,
  GuardianMessageRead,
  GuardianProfile,
  GuardianRequest,
  HolidayEntry,
  LangMode,
  MemberInvite,
  NoticeEntry,
  RoutineEntry,
  StaffAccessRequest,
  StaffRole,
  StudentAdmission,
  StudentDirectoryEntry,
  StudentEnrollmentHistory,
  StudentFormPayload,
  Workspace,
  WorkspaceMember,
} from './types/madrasa';

export default function App() {
  const [lang, setLang] = useState<LangMode>(() => {
    try {
      const saved = localStorage.getItem('annahda_lang');
      return saved === 'en' ? 'en' : 'bn';
    } catch {
      return 'bn';
    }
  });

  const [now, setNow] = useState<Date>(() => new Date());
  const [ambiencePrefs, setAmbiencePrefs] = useState<MadrasaAmbiencePrefs>(() =>
    loadMadrasaAmbiencePrefs()
  );
  const handleUpdateAmbiencePrefs = (next: MadrasaAmbiencePrefs) => {
    setAmbiencePrefs(next);
    saveMadrasaAmbiencePrefs(next);
  };
  const [workspace, setWorkspace] = useState<Workspace | null>(
    () =>
      getCachedWorkspace() || {
        id: 'madrasa-annahda-global',
        madrasaNameBn: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
        madrasaNameEn: 'An-Nahda Global Model Madrasa',
        academicYear: String(new Date().getFullYear()),
        hijriOffsetDays: 0,
        ownerId: '',
        ownerEmail: '',
        staffEmails: [],
        createdAt: null,
        updatedAt: null,
      }
  );
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Firebase Auth is the only identity source. Role/access is resolved from
  // members/{uid} or approved guardianLinks; browser storage never grants a role.
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authResolved, setAuthResolved] = useState(false);
  const [access, setAccess] = useState<AccessProfile | null>(null);
  const [accessLoading, setAccessLoading] = useState(false);
  const [accessError, setAccessError] = useState<string | null>(null);
  const verifiedAccessKeyRef = useRef<string | null>(null);
  const verifyInFlightKeyRef = useRef<string | null>(null);
  const bootResolving =
    !authResolved ||
    (accessLoading && !access) ||
    (Boolean(authUser) && !access && !accessError);
  const [accessRefreshNonce, setAccessRefreshNonce] = useState(0);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [unlockModalTab, setUnlockModalTab] = useState<'guardian' | 'staff'>('guardian');
  const [loginMode, setLoginMode] = useState<'sign_in' | 'register'>('sign_in');
  const [loginName, setLoginName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [guardianPhoneInput, setGuardianPhoneInput] = useState('');
  const [guardianRollInput, setGuardianRollInput] = useState('');
  const [guardianStudentNameInput, setGuardianStudentNameInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);
  const [resetSentMsg, setResetSentMsg] = useState<string | null>(null);
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationMsg, setVerificationMsg] = useState<string | null>(null);
  const [requestRoleChoice, setRequestRoleChoice] = useState<StaffRole>('teacher');
  const [requestSentMsg, setRequestSentMsg] = useState<string | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);

  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [enrollmentHistory, setEnrollmentHistory] = useState<StudentEnrollmentHistory[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [memberInvites, setMemberInvites] = useState<MemberInvite[]>([]);
  const [accessRequests, setAccessRequests] = useState<StaffAccessRequest[]>([]);
  const [guardians, setGuardians] = useState<GuardianProfile[]>([]);
  const [guardianLinks, setGuardianLinks] = useState<GuardianLink[]>([]);
  const [examSubjects, setExamSubjects] = useState<ExamSubject[]>([]);
  const [examSubjectsLoaded, setExamSubjectsLoaded] = useState(false);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [examSchedules, setExamSchedules] = useState<ExamScheduleEntry[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [accountEntries, setAccountEntries] = useState<AccountEntry[]>([]);
  const [accountCategories, setAccountCategories] = useState<AccountCustomCategory[]>([]);
  const [routines, setRoutines] = useState<RoutineEntry[]>([]);
  const [holidays, setHolidays] = useState<HolidayEntry[]>([]);
  const [notices, setNotices] = useState<NoticeEntry[]>([]);
  const [guardianMessages, setGuardianMessages] = useState<GuardianMessage[]>([]);
  const [guardianMessageReads, setGuardianMessageReads] = useState<GuardianMessageRead[]>([]);
  const [guardianRequests, setGuardianRequests] = useState<GuardianRequest[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [dataLoading, setDataLoading] = useState(true);
  const [loadErrors, setLoadErrors] = useState<FormattedLoadError[]>([]);
  const loadErrorsCountRef = useRef(0);
  loadErrorsCountRef.current = loadErrors.length;
  const [usingPhoneCache, setUsingPhoneCache] = useState(false);
  const [listenerRetryNonce, setListenerRetryNonce] = useState(0);
  const [manualSyncNonce, setManualSyncNonce] = useState(0);
  const [manualSyncing, setManualSyncing] = useState(false);
  const [pagedDataNotice, setPagedDataNotice] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => tabFromHash(window.location.hash) || 'overview');
  const [activatedScopes, setActivatedScopes] = useState<Set<DataScope>>(
    () => new Set(getRequiredScopesForTab(tabFromHash(window.location.hash) || 'overview', null))
  );
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [isPageVisible, setIsPageVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );
  const [examResultsReadyNonce, setExamResultsReadyNonce] = useState(0);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => {
      setIsPageVisible(document.visibilityState !== 'hidden');
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  useEffect(() => {
    const updateOnline = () => {
      const online = navigator.onLine;
      setIsOnline(online);
      // Avoid restarting every collection loader on transient mobile network flickers
      // once initial data is already hydrated cleanly; only retry if initial load failed/incomplete.
      if (
        online &&
        Date.now() >= quotaExhaustedUntilRef.current &&
        (!hasLoadedDataRef.current || loadErrorsCountRef.current > 0)
      ) {
        setListenerRetryNonce((n) => n + 1);
      }
    };
    const updateTab = () => {
      if (suppressHashChangeRef.current) return;
      const tab = tabFromHash(window.location.hash);
      if (tab) setActiveTab(tab);
    };
    window.addEventListener('online', updateOnline);
    window.addEventListener('offline', updateOnline);
    window.addEventListener('hashchange', updateTab);
    return () => {
      window.removeEventListener('online', updateOnline);
      window.removeEventListener('offline', updateOnline);
      window.removeEventListener('hashchange', updateTab);
    };
  }, []);

  const [navHistory, setNavHistory] = useState<
    Array<NavHistoryEntry<ActiveTab, SettingsSection>>
  >([]);
  const [backStackDepth, setBackStackDepth] = useState<number>(() => getBackStackDepth());
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filterClassId, setFilterClassId] = useState<string>('all');
  const [routineDay, setRoutineDay] = useState<string | undefined>(undefined);
  const [filterMissingDocId, setFilterMissingDocId] = useState<string>('all');
  const [filterResetNonce, setFilterResetNonce] = useState<number>(0);

  const [settingsSection, setSettingsSection] = useState<SettingsSection | undefined>(undefined);
  const [settingsSectionNonce, setSettingsSectionNonce] = useState<number>(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingStudent, setEditingStudent] = useState<StudentAdmission | null>(null);
  const [modalDefaultClassId, setModalDefaultClassId] = useState<string | undefined>(undefined);
  const [androidGuideOpen, setAndroidGuideOpen] = useState(false);
  const [googleUnlocking, setGoogleUnlocking] = useState(false);
  const [releaseInfo, setReleaseInfo] = useState<GithubReleaseInfo | null>(null);
  const [liveWebUpdate, setLiveWebUpdate] = useState<LiveWebUpdateInfo | null>(null);
  const [commitInfo, setCommitInfo] = useState<GithubCommitUpdateInfo | null>(null);
  const [dismissedCommitSha, setDismissedCommitSha] = useState<string>('');
  const [previewRole, setPreviewRole] = useState<ActivePortalRole | null>(null);
  const [postUpdatedVersion, setPostUpdatedVersion] = useState<string | null>(null);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('annahda_auto_sync_web') === 'true';
    } catch {
      return false;
    }
  });
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [dismissedUpdateTag, setDismissedUpdateTag] = useState<string | null>(null);
  const [dismissedWebEpoch, setDismissedWebEpoch] = useState<number>(0);
  const [backupHealthTick, setBackupHealthTick] = useState<number>(0);
  const [emergencyBackupDismissed, setEmergencyBackupDismissed] = useState<boolean>(() => {
    try {
      const until = Number(localStorage.getItem('annahda_backup_banner_dismissed_until') || 0);
      return Number.isFinite(until) && until > Date.now();
    } catch {
      return false;
    }
  });
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [undoToast, setUndoToast] = useState<{
    id: number;
    label: string;
    onUndo: () => Promise<void> | void;
  } | null>(null);
  const [undoBusy, setUndoBusy] = useState(false);
  const returnToNotificationsRef = useRef(false);
  const [focusedStudentId, setFocusedStudentId] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [dismissedAlertIds, setDismissedAlertIds] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('annahda_dismissed_alerts_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    getNotificationPrefs()
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getBrowserNotificationPermission());
  const [storageHealth, setStorageHealth] = useState<StorageHealthSnapshot | null>(null);
  const [enablingNotifyStorage, setEnablingNotifyStorage] = useState<boolean>(false);

  const workspaceInitStarted = useRef(false);
  const hasLoadedDataRef = useRef(false);
  const guardianSignInInFlightRef = useRef(false);
  const workspaceIdRef = useRef<string>(workspace?.id || 'madrasa-annahda-global');
  workspaceIdRef.current = workspace?.id || 'madrasa-annahda-global';
  const handleBackRef = useRef<
    (fromSystemBack?: boolean, source?: 'ui' | 'popstate' | 'capacitor' | 'native') => boolean
  >(() => false);
  const exitConfirmUntilRef = useRef<number>(0);
  const lastBackHandledAtRef = useRef<number>(0);
  const programmaticExitRef = useRef<boolean>(false);
  const suppressHashChangeRef = useRef<boolean>(false);
  const navHistorySeqRef = useRef<number>(1);
  const originElMapRef = useRef<Map<number, HTMLElement>>(new Map());
  const lastTabScrollRef = useRef<Map<ActiveTab, number>>(new Map());
  const loggedSessionKeyRef = useRef<string>('');
  const quotaExhaustedUntilRef = useRef<number>(0);
  const lastForcedPublicNonceRef = useRef<number>(0);
  const lastForcedScopedNonceRef = useRef<number>(0);
  const lastManualSyncAtRef = useRef<number>(0);
  const cacheRefreshersRef = useRef<Map<string, () => void>>(new Map());
  const refreshCachedCollections = (...keys: string[]) => {
    keys.forEach((k) => {
      try {
        cacheRefreshersRef.current.get(k)?.();
      } catch {
        // ignore
      }
    });
  };
  // Replay offline-queued fee payments when network returns (idempotent).
  useEffect(() => {
    const flush = () => {
      void flushFeeOutbox((item) =>
        saveFeePayment(item.workspaceId, item.actorName, item.hijriOffsetDays, item.payload, item.studentName)
      ).then(({ sent, remaining }) => {
        if (sent > 0) {
          refreshCachedCollections('feePayments');
          showToast(`অফলাইনে জমা ${sent}টি ফি পাঠানো হয়েছে${remaining ? `, ${remaining}টি বাকি` : ''}`);
        }
      }).catch(() => undefined);
    };
    flush();
    window.addEventListener('online', flush);
    return () => window.removeEventListener('online', flush);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleManualSync = () => {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      showToast(
        lang === 'bn'
          ? 'ইন্টারনেট নেই — ফোনে জমা তথ্য দেখানো হচ্ছে'
          : 'Offline — showing cached data saved on this device'
      );
      return;
    }
    const nowMs = Date.now();
    if (nowMs - lastManualSyncAtRef.current < MANUAL_SYNC_COOLDOWN_MS) {
      showToast(
        lang === 'bn'
          ? 'তথ্য সবেমাত্র হালনাগাদ হয়েছে'
          : 'Data was just refreshed'
      );
      return;
    }
    lastManualSyncAtRef.current = nowMs;
    quotaExhaustedUntilRef.current = 0;
    clearCollectionSyncTimestamps(workspace?.id);
    setUsingPhoneCache(false);
    setLoadErrors((prev) => prev.filter((e) => e.code !== 'resource-exhausted'));
    setManualSyncing(true);
    setManualSyncNonce((n) => n + 1);
    setListenerRetryNonce((n) => n + 1);
    showToast(
      lang === 'bn'
        ? 'অনলাইন থেকে নতুন তথ্য আনা হচ্ছে…'
        : 'Refreshing latest data from server…'
    );
    window.setTimeout(() => setManualSyncing(false), 1800);
  };

  if (fatalError) {
    throw fatalError;
  }

  // Live 24-hour clock ticker
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const showToast = (msg: string, undo?: { label: string; onUndo: () => Promise<void> | void }) => {
    setToastMsg(msg);
    if (undo) {
      const id = Date.now();
      setUndoToast({ id, label: undo.label, onUndo: undo.onUndo });
      setTimeout(() => {
        setUndoToast((cur) => (cur?.id === id ? null : cur));
      }, 9000);
      setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 9000);
    } else {
      setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3000);
    }
  };

  const toggleLang = () => {
    setLang((prev) => {
      const next = prev === 'bn' ? 'en' : 'bn';
      try {
        localStorage.setItem('annahda_lang', next);
      } catch {
        // ignore
      }
      return next;
    });
  };

  // 1. Refresh live workspace metadata silently in the background once signed in.
  // Never block the initial screen or login flow on a Firestore read over slow mobile data.
  useEffect(() => {
    if (!authUser || (typeof navigator !== 'undefined' && navigator.onLine === false)) return;
    if (workspaceInitStarted.current && workspace?.ownerId) return;
    workspaceInitStarted.current = true;

    let cancelled = false;
    void (async () => {
      try {
        const ws = await getDefaultWorkspace({ preferCache: true });
        if (!cancelled && ws) {
          setWorkspace(ws);
        }
      } catch {
        // Keep cached/default shell silently when offline or restricted.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [authUser, access?.kind, workspace?.ownerId]);

  // Detect completed OTA / GitHub update across reloads
  useEffect(() => {
    const result = checkAndRecordPostUpdate();
    if (result?.updatedToVersion) {
      setPostUpdatedVersion(result.updatedToVersion);
      showToast(
        lang === 'bn'
          ? `সফলভাবে নতুন সংস্করণে (v${result.updatedToVersion}) আপডেট সম্পন্ন হয়েছে`
          : `Successfully updated to v${result.updatedToVersion}`
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Firebase Auth session + instant cached UID-based access hydration.
  useEffect(() => {
    let active = true;
    let resolvedOnce = false;
    void consumePendingGoogleRedirect().catch(() => null);
    // Safety net: never leave the app trapped on a boot spinner if IndexedDB
    // or Auth stalls in a slow Android WebView.
    const authSafetyTimer = window.setTimeout(() => {
      if (active && !resolvedOnce) {
        setAuthResolved(true);
      }
    }, 5_000);
    const unsub = subscribeAuthState((user) => {
      if (!active) return;
      resolvedOnce = true;
      window.clearTimeout(authSafetyTimer);
      setAuthUser(user);
      setAuthResolved(true);
      if (!user) {
        // Never wipe localStorage cached access on a transient null auth tick;
        // only explicit user logout (handleLockSession) clears persisted cache.
        verifiedAccessKeyRef.current = null;
        verifyInFlightKeyRef.current = null;
        setAccess(null);
        setAccessError(null);
        setPreviewRole(null);
        return;
      }
      const cached = readCachedAccess(workspaceIdRef.current, user.uid);
      if (cached) {
        setAccess((prev) => (isSameAccessProfile(prev, cached) ? prev : cached));
        setAccessError(null);
      }
    });
    return () => {
      active = false;
      window.clearTimeout(authSafetyTimer);
      unsub();
    };
  }, []);

  useEffect(() => {
    if (!workspace || !authUser) return;
    // During mobile-only guardian login, signInGuardianAnonymous() fires
    // onAuthStateChanged before guardianSessions/{uid} is written. Let
    // handleGuardianPhoneRollSubmit complete the write and set access directly.
    if (authUser.isAnonymous && guardianSignInInFlightRef.current) return;

    const verificationKey = `${workspace.id}:${authUser.uid}:${accessRefreshNonce}`;
    // Single-flight verify-once guard: never re-verify the same signed-in UID
    // repeatedly in one session unless the user explicitly triggers a recheck.
    if (
      verifiedAccessKeyRef.current === verificationKey ||
      verifyInFlightKeyRef.current === verificationKey
    ) {
      return;
    }

    let active = true;
    const isExplicitRecheck = accessRefreshNonce > 0;
    const cachedRaw = readCachedAccess(workspace.id, authUser.uid);
    // Ignore stale cached 'none' entries for anonymous guardians so a retry
    // always verifies against the live guardianSessions/{uid} document.
    const cached = authUser.isAnonymous && cachedRaw?.kind === 'none' ? null : cachedRaw;
    const recheckKey = `annahda_access_recheck_ts:${workspace.id}:${authUser.uid}`;
    const RECHECK_INTERVAL_MS = 6 * 60 * 60_000;

    // Returning verified user with cached access: show dashboard IMMEDIATELY,
    // verify ONCE quietly at most every 6 hours, never block UI or wipe access.
    if (cached && cached.kind !== 'none' && !isExplicitRecheck) {
      verifiedAccessKeyRef.current = verificationKey;
      setAccess((prev) => (isSameAccessProfile(prev, cached) ? prev : cached));
      setAccessLoading(false);
      setAccessError(null);

      let needsQuietRefresh = false;
      if (Date.now() >= quotaExhaustedUntilRef.current) {
        try {
          const lastTs = Number(localStorage.getItem(recheckKey) || 0);
          needsQuietRefresh = !lastTs || Date.now() - lastTs >= RECHECK_INTERVAL_MS;
        } catch {
          needsQuietRefresh = false;
        }
      }
      if (!needsQuietRefresh || !isOnline) {
        return;
      }

      verifyInFlightKeyRef.current = verificationKey;
      void resolveWorkspaceAccess(workspace.id, authUser, { preferCache: true })
        .then((fresh) => {
          if (!active) return;
          if (fresh.kind !== 'none' || fresh.status === 'suspended') {
            writeCachedAccess(workspace.id, authUser.uid, fresh);
            setAccess((prev) => (isSameAccessProfile(prev, fresh) ? prev : fresh));
            try {
              localStorage.setItem(recheckKey, String(Date.now()));
            } catch {
              // ignore storage errors
            }
          }
        })
        .catch((recheckErr) => {
          const formatted = formatFirestoreLoadError(recheckErr, 'members', lang);
          if (formatted.code === 'resource-exhausted') {
            quotaExhaustedUntilRef.current = Date.now() + 5 * 60_000;
          }
          // Keep existing cached session untouched on transient network errors.
        })
        .finally(() => {
          if (verifyInFlightKeyRef.current === verificationKey) {
            verifyInFlightKeyRef.current = null;
          }
        });
      return () => {
        active = false;
      };
    }

    verifyInFlightKeyRef.current = verificationKey;
    // First-time sign-in or explicit recheck: show verifying indicator once.
    if (!cached || isExplicitRecheck) {
      setAccessLoading(true);
    }
    setAccessError(null);
    void (async () => {
      try {
        let ws = workspace;
        const timeoutMsg =
          lang === 'bn'
            ? 'অনুমতি যাচাই হতে বেশি সময় লাগছে — ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।'
            : 'Access verification timed out — check your connection and try again.';
        let resolved = await withTimeout(
          resolveWorkspaceAccess(ws.id, authUser, { preferCache: !isExplicitRecheck }),
          15_000,
          timeoutMsg
        );

        // Fast path: already-active staff/guardian skips ownership claims,
        // invite transactions, and redundant owner writes on every load.
        const isAlreadyActiveOwnerAdmin =
          ws.ownerId && ws.ownerId === authUser.uid && resolved.kind === 'admin';
        const needsOwnerBootstrap =
          !authUser.isAnonymous &&
          Boolean(ws.ownerId) &&
          ws.ownerId === authUser.uid &&
          resolved.kind !== 'admin';

        const isSuspended =
          resolved.status === 'suspended' ||
          resolved.reason === 'member_suspended' ||
          resolved.reason === 'guardian_suspended';

        if (needsOwnerBootstrap) {
          await bootstrapFirstAdmin(ws.id, authUser).catch(() => null);
          resolved = await resolveWorkspaceAccess(ws.id, authUser, { preferCache: false });
        } else if (resolved.kind === 'none' && !isSuspended && !authUser.isAnonymous && !isAlreadyActiveOwnerAdmin) {
          let changed = false;
          const userEmail = (authUser.email || '').trim().toLowerCase();
          const wsOwnerEmail = (ws.ownerEmail || '').trim().toLowerCase();

          if (!ws.ownerId) {
            try {
              ws = await bootstrapDefaultWorkspace(authUser);
              if (active) setWorkspace(ws);
              changed = true;
            } catch {
              // Existing workspace may simply not be readable yet.
            }
          }

          // Check authoritative ID-token email_verified claim (Google's
          // client emailVerified flag can be stale-false right after login).
          const isEmailVerified = await authEmailVerified(authUser);

          if (isEmailVerified && (!ws.ownerId || (wsOwnerEmail && wsOwnerEmail === userEmail))) {
            try {
              const claimed = await claimLegacyWorkspaceOwnership(ws.id, authUser);
              if (claimed) {
                ws = claimed;
                if (active) setWorkspace(ws);
                changed = true;
              }
            } catch {
              // Not the verified legacy owner; continue with invite claim below.
            }
          }

          // Verified-email self-repair/claim (Google or password): copies
          // role only from an existing active record matching the verified
          // email (own malformed, email-keyed, or legacy workspace).
          if (isEmailVerified) {
            const repaired = await repairOwnMemberRecord(ws.id, authUser).catch(() => null);
            if (repaired) changed = true;
          }

          let claimErrorMsg: string | null = null;
          if (!changed) {
            const claimedMember = await claimWorkspaceMemberInvite(ws.id, authUser).catch((err) => {
              claimErrorMsg = err instanceof Error ? err.message : null;
              return null;
            });
            if (claimedMember) changed = true;
          }

          if (changed) {
            resolved = await resolveWorkspaceAccess(ws.id, authUser, { preferCache: false });
          } else if (claimErrorMsg && active) {
            setAccessError(claimErrorMsg);
          }
        }

        if (active) {
          verifiedAccessKeyRef.current = verificationKey;
          writeCachedAccess(ws.id, authUser.uid, resolved);
          try {
            localStorage.setItem(recheckKey, String(Date.now()));
          } catch {
            // ignore storage errors
          }
          setAccess((prev) => (isSameAccessProfile(prev, resolved) ? prev : resolved));
        }
      } catch (err) {
        if (active) {
          const formatted = formatFirestoreLoadError(err, 'members', lang);
          if (formatted.code === 'resource-exhausted') {
            quotaExhaustedUntilRef.current = Date.now() + 5 * 60_000;
          }
          if (!cached) {
            setAccess(null);
          }
          setAccessError(`${formatted.title} — ${formatted.detail} (${formatted.code})`);
        }
      } finally {
        if (verifyInFlightKeyRef.current === verificationKey) {
          verifyInFlightKeyRef.current = null;
        }
        if (active) setAccessLoading(false);
      }
    })();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.id, authUser?.uid, accessRefreshNonce]);

  // 2a. Public Firestore loader (cache-first + tab-scoped).
  // Only 'classes' loads on Dashboard/Students; routines, holidays, and
  // examSchedules stay untouched until the user opens those tabs.
  useEffect(() => {
    if (!workspace) return;
    const activeWorkspaceId = workspace.id;
    let disposed = false;
    const unsubs: Array<() => void> = [];
    if (!hasLoadedDataRef.current) {
      setDataLoading(true);
    }

    const markDataLoaded = () => {
      hasLoadedDataRef.current = true;
      setDataLoading(false);
    };

    const recordError = (path: string, err: unknown) => {
      if (disposed) return;
      const formatted = formatFirestoreLoadError(err, path, lang);
      if (formatted.code === 'resource-exhausted' || formatted.code === 'unavailable') {
        if (formatted.code === 'resource-exhausted') {
          quotaExhaustedUntilRef.current = Date.now() + 5 * 60_000;
        }
        setUsingPhoneCache(true);
        markDataLoaded();
        return;
      }
      setLoadErrors((prev) => [
        ...prev.filter((e) => e.path !== path),
        formatted,
      ]);
      markDataLoaded();
    };
    const clearError = (path: string) => {
      if (disposed) return;
      setLoadErrors((prev) =>
        prev.some((e) => e.path === path) ? prev.filter((e) => e.path !== path) : prev
      );
    };

    // Safety timer: never trap users on the initial skeleton if network hangs.
    const safetyTimer = window.setTimeout(() => {
      if (!disposed && !hasLoadedDataRef.current) {
        markDataLoaded();
        setUsingPhoneCache(true);
      }
    }, 10_000);

    const col = (name: string) => collection(db, `workspaces/${activeWorkspaceId}/${name}`);
    const loadPublicCachedFirst = <T,>(
      baseQuery: Query,
      path: string,
      setter: (rows: T[]) => void,
      maxDocs = 250,
      ttlMs = LOW_CHURN_TTL_MS
    ) => {
      const q = query(baseQuery, limit(maxDocs));
      const readCacheOnly = async () => {
        try {
          const cachedSnap = await getDocsFromCache(q);
          if (disposed) return false;
          if (!cachedSnap.empty) {
            window.clearTimeout(safetyTimer);
            setter(cachedSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
            markDataLoaded();
            return true;
          }
        } catch {
          // cache miss
        }
        return false;
      };
      cacheRefreshersRef.current.set(path, () => {
        void readCacheOnly();
      });
      unsubs.push(() => {
        cacheRefreshersRef.current.delete(path);
      });

      const shouldForcePublic = manualSyncNonce > lastForcedPublicNonceRef.current;
      void (async () => {
        const hasCached = await readCacheOnly();
        const canHitServer =
          (typeof navigator === 'undefined' || navigator.onLine !== false) &&
          Date.now() >= quotaExhaustedUntilRef.current;
        if (!canHitServer) {
          if (hasCached) setUsingPhoneCache(true);
          return;
        }
        if (!shouldForcePublic && !shouldRefreshFromServer(activeWorkspaceId, path, ttlMs, hasCached)) {
          return;
        }
        try {
          const serverSnap = await getDocs(q);
          recordUsageReads(Math.max(1, serverSnap.size));
          if (disposed) return;
          window.clearTimeout(safetyTimer);
          clearError(path);
          setter(serverSnap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
          markCollectionSynced(activeWorkspaceId, path);
          setUsingPhoneCache(false);
          markDataLoaded();
        } catch (err) {
          console.warn('Public loader unavailable', path, err);
          if (!hasCached) recordError(path, err);
          else setUsingPhoneCache(true);
        }
      })();
    };

    loadPublicCachedFirst<AcademicClass>(query(col('classes'), orderBy('order', 'asc')), 'classes', setClasses, 100);
    if (activatedScopes.has('routine')) {
      loadPublicCachedFirst<RoutineEntry>(query(col('routines')), 'routines', setRoutines, 250);
    }
    if (activatedScopes.has('holidays')) {
      loadPublicCachedFirst<HolidayEntry>(query(col('holidays'), orderBy('startDate', 'asc')), 'holidays', setHolidays, 150);
    }
    if (activatedScopes.has('exam_schedules')) {
      loadPublicCachedFirst<ExamScheduleEntry>(query(col('examSchedules'), orderBy('dateKey', 'asc')), 'examSchedules', setExamSchedules, 200);
    }

    if (manualSyncNonce > lastForcedPublicNonceRef.current) {
      lastForcedPublicNonceRef.current = manualSyncNonce;
    }

    return () => {
      disposed = true;
      window.clearTimeout(safetyTimer);
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspace?.id,
    listenerRetryNonce,
    manualSyncNonce,
    activatedScopes.has('routine'),
    activatedScopes.has('holidays'),
    activatedScopes.has('exam_schedules'),
  ]);

  // 2b. Silently preload secondary lazy tabs after first load so switching tabs is instant.
  useEffect(() => {
    if (dataLoading) return;
    const timer = window.setTimeout(() => {
      void Promise.allSettled([
        import('./components/ExamResultsView'),
        import('./components/ReportsView'),
        import('./components/FeesView'),
        import('./components/RoutineView'),
        import('./components/HolidaysAndNoticesView'),
        import('./components/DailyLogView'),
        import('./components/GuardianMessagesView'),
      ]);
    }, 1200);
    return () => window.clearTimeout(timer);
  }, [dataLoading]);

  // 2c. Role-scoped & tab-scoped Firestore loaders.
  // Low-churn collections use cache-first getDocsFromCache + TTL so refreshing
  // never re-reads unchanged lists from Firestore. High-volume writable
  // collections hydrate from cache immediately and only attach listeners for
  // activated tabs.
  useEffect(() => {
    if (!workspace) return;
    const activeWorkspaceId = workspace.id;
    let disposed = false;
    const unsubs: Array<() => void> = [];
    const hasScope = (s: DataScope) => activatedScopes.has(s);

    const markDataLoaded = () => {
      hasLoadedDataRef.current = true;
      setDataLoading(false);
    };

    const clearError = (path: string) => {
      if (disposed) return;
      setLoadErrors((prev) =>
        prev.some((e) => e.path === path) ? prev.filter((e) => e.path !== path) : prev
      );
    };

    const onErr = (path: string) => (err: unknown) => {
      if (disposed) return;
      console.warn('Scoped listener unavailable', path, err);
      const formatted = formatFirestoreLoadError(err, path, lang);
      if (formatted.code === 'resource-exhausted' || formatted.code === 'unavailable') {
        if (formatted.code === 'resource-exhausted') {
          quotaExhaustedUntilRef.current = Date.now() + 5 * 60_000;
        }
        setUsingPhoneCache(true);
        markDataLoaded();
        return;
      }
      setLoadErrors((prev) => [
        ...prev.filter((e) => e.path !== path),
        formatted,
      ]);
      markDataLoaded();
    };

    const shouldForceScoped = manualSyncNonce > lastForcedScopedNonceRef.current;

    // Unified cache-first loader with TTL, incremental delta sync, and optional bounded pagination.
    // Always reads local IndexedDB first (0 server reads). When TTL expires within the
    // 7-day window and cache exists, runs a single bounded delta query for modified/created docs.
    const DEFAULT_PAGE_SIZE = 500;
    const DEFAULT_MAX_PAGES = 10;
    const sortNewestFirst = <T extends { createdAt?: unknown }>(rows: T[]): T[] => {
      const tsMs = (v: unknown): number => {
        const obj = v as { toMillis?: () => number; seconds?: number; _seconds?: number } | null | undefined;
        if (obj && typeof obj.toMillis === 'function') return obj.toMillis();
        const sec = typeof obj?.seconds === 'number' ? obj.seconds : obj?._seconds;
        return typeof sec === 'number' ? sec * 1000 : 0;
      };
      return rows.slice().sort((a, b) => tsMs(b.createdAt) - tsMs(a.createdAt));
    };
    const sortByOrder = <T extends { order?: number }>(rows: T[]): T[] =>
      rows.slice().sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

    const loadCachedFirst = <T extends { id: string }>(
      baseQuery: Query,
      path: string,
      setter: (rows: T[]) => void,
      options?: {
        pageSize?: number;
        ttlMs?: number;
        paginate?: boolean;
        maxPages?: number;
        deltaCollection?: string;
        deltaField?: 'updatedAt' | 'createdAt';
        sortRows?: (rows: T[]) => T[];
        onLoaded?: () => void;
      }
    ) => {
      const pageSize = options?.pageSize ?? 200;
      const ttlMs = options?.ttlMs ?? LOW_CHURN_TTL_MS;
      const shouldPaginate = options?.paginate ?? false;
      const maxPages = options?.maxPages ?? DEFAULT_MAX_PAGES;
      const cacheQuery = shouldPaginate
        ? query(baseQuery, limit(pageSize * maxPages))
        : query(baseQuery, limit(pageSize));
      let cachedRows: T[] = [];
      let hasKnownCache = false;
      const applyRows = (rows: T[]) => {
        setter(options?.sortRows ? options.sortRows(rows) : rows);
      };
      const notifyLoaded = () => {
        if (!disposed) options?.onLoaded?.();
      };
      const readCacheOnly = async (allowEmptyUpdate = false) => {
        try {
          const cachedSnap = await getDocsFromCache(cacheQuery);
          if (disposed) return false;
          if (!cachedSnap.empty) {
            hasKnownCache = true;
            cachedRows = cachedSnap.docs.map(
              (d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T
            );
            if (shouldPaginate && cachedSnap.docs.length > pageSize) setPagedDataNotice(true);
            applyRows(cachedRows);
            markDataLoaded();
            return true;
          }
          if (allowEmptyUpdate && hasKnownCache) {
            cachedRows = [];
            applyRows([]);
            markDataLoaded();
            return true;
          }
        } catch {
          // cache miss
        }
        return false;
      };
      cacheRefreshersRef.current.set(path, () => {
        void readCacheOnly(true);
      });
      unsubs.push(() => {
        cacheRefreshersRef.current.delete(path);
      });

      void (async () => {
        const hasCached = await readCacheOnly();
        const canHitServer =
          (typeof navigator === 'undefined' || navigator.onLine !== false) &&
          Date.now() >= quotaExhaustedUntilRef.current;
        if (!canHitServer) {
          if (hasCached) setUsingPhoneCache(true);
          notifyLoaded();
          markDataLoaded();
          return;
        }
        const useServerCursor = options?.deltaCollection === 'examResults';
        const nextCursorFrom = (rows: Array<{ updatedAt?: unknown }>) => {
          if (!useServerCursor) return Date.now();
          const maxServer = computeMaxServerTimestampMs(rows);
          return maxServer > 0 ? maxServer : 0;
        };
        const markResultsReadyIfApplicable = () => {
          if (useServerCursor && !disposed) {
            setExamResultsReadyNonce((n) => n + 1);
          }
        };
        if (!shouldForceScoped && !shouldRefreshFromServer(activeWorkspaceId, path, ttlMs, hasCached)) {
          markResultsReadyIfApplicable();
          notifyLoaded();
          markDataLoaded();
          return;
        }
        try {
          const lastFullMs = getLastFullSyncMs(activeWorkspaceId, path);
          const lastSyncMs = getLastCollectionSyncMs(activeWorkspaceId, path);
          const canDeltaSync =
            Boolean(options?.deltaCollection && options?.deltaField) &&
            hasCached &&
            cachedRows.length > 0 &&
            !shouldForceScoped &&
            !needsFullSync(lastFullMs, false) &&
            lastSyncMs > 0;

          if (canDeltaSync) {
            const sinceMs = useServerCursor
              ? computeDeltaCursorSinceMs(lastSyncMs)
              : Math.max(0, lastSyncMs - 120_000);
            const sinceTs = Timestamp.fromMillis(sinceMs);
            const deltaSnap = await getDocs(
              query(
                col(options!.deltaCollection!),
                where(options!.deltaField!, '>', sinceTs),
                limit(pageSize)
              )
            );
            recordUsageReads(Math.max(1, deltaSnap.size));
            if (disposed) return;
            if (deltaSnap.size < pageSize) {
              clearError(path);
              if (!deltaSnap.empty) {
                const incoming = deltaSnap.docs.map(
                  (d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T
                );
                cachedRows = mergeRowsById(cachedRows, incoming);
                applyRows(cachedRows);
                const serverMs = nextCursorFrom(incoming as Array<{ updatedAt?: unknown }>);
                if (serverMs > lastSyncMs) {
                  markCollectionSynced(activeWorkspaceId, path, serverMs);
                } else if (!useServerCursor) {
                  markCollectionSynced(activeWorkspaceId, path);
                }
              } else if (!useServerCursor) {
                markCollectionSynced(activeWorkspaceId, path);
              }
              markResultsReadyIfApplicable();
              notifyLoaded();
              setUsingPhoneCache(false);
              markDataLoaded();
              return;
            }
          }

          const firstSnap = await getDocs(query(baseQuery, limit(pageSize)));
          recordUsageReads(Math.max(1, firstSnap.size));
          if (disposed) return;
          let docs: QueryDocumentSnapshot[] = [...firstSnap.docs];
          if (shouldPaginate && firstSnap.docs.length === pageSize) {
            let last = firstSnap.docs[firstSnap.docs.length - 1];
            let pageCount = 1;
            while (!disposed && last && pageCount < maxPages && Date.now() >= quotaExhaustedUntilRef.current) {
              const next = await getDocs(query(baseQuery, startAfter(last), limit(pageSize)));
              recordUsageReads(Math.max(1, next.size));
              if (disposed || next.empty) break;
              docs = docs.concat(next.docs);
              last = next.docs[next.docs.length - 1];
              pageCount += 1;
              if (next.size < pageSize) break;
            }
          }
          if (disposed) return;
          clearError(path);
          if (shouldPaginate && docs.length > pageSize) setPagedDataNotice(true);
          cachedRows = docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T);
          hasKnownCache = true;
          applyRows(cachedRows);
          const fullCursorMs = useServerCursor
            ? nextCursorFrom(cachedRows as Array<{ updatedAt?: unknown }>) || Date.now()
            : Date.now();
          markFullSynced(activeWorkspaceId, path, fullCursorMs);
          markResultsReadyIfApplicable();
          notifyLoaded();
          setUsingPhoneCache(false);
          markDataLoaded();
        } catch (err) {
          notifyLoaded();
          if (!hasCached) onErr(path)(err);
          else setUsingPhoneCache(true);
        }
      })();
    };

    const loadPaged = <T extends { id: string }>(
      baseQuery: Query,
      path: string,
      setter: (rows: T[]) => void,
      options?: {
        pageSize?: number;
        ttlMs?: number;
        maxPages?: number;
        deltaCollection?: string;
        deltaField?: 'updatedAt' | 'createdAt';
        sortRows?: (rows: T[]) => T[];
        onLoaded?: () => void;
      }
    ) =>
      loadCachedFirst<T>(baseQuery, path, setter, {
        pageSize: options?.pageSize ?? DEFAULT_PAGE_SIZE,
        ttlMs: options?.ttlMs ?? MEDIUM_CHURN_TTL_MS,
        paginate: true,
        maxPages: options?.maxPages ?? DEFAULT_MAX_PAGES,
        deltaCollection: options?.deltaCollection,
        deltaField: options?.deltaField,
        sortRows: options?.sortRows,
        onLoaded: options?.onLoaded,
      });

    const col = (name: string) => collection(db, `workspaces/${activeWorkspaceId}/${name}`);
    const kind = access?.kind || 'none';
    const isStaff =
      kind === 'admin' ||
      kind === 'head_teacher' ||
      kind === 'moderator' ||
      kind === 'teacher' ||
      kind === 'class_teacher';
    const isOffice = kind === 'admin' || kind === 'head_teacher' || kind === 'moderator';
    const approvedStudentIds = access?.studentIds || [];

    if (hasScope('notices')) {
      const noticeAudiences =
        kind === 'guardian'
          ? ['all', 'guardians']
          : isStaff
            ? ['all', 'teachers', 'guardians']
            : ['all'];
      loadCachedFirst<NoticeEntry>(
        query(col('notices'), where('audience', 'in', noticeAudiences)),
        'notices',
        setNotices,
        { pageSize: 100, ttlMs: PUBLIC_NOTICE_TTL_MS }
      );
    }

    if (!authUser || kind === 'none') {
      setDocTypes([]); setStudents([]); setEnrollmentHistory([]); setMembers([]); setMemberInvites([]); setAccessRequests([]); setGuardians([]); setGuardianLinks([]);
      setExamSubjects([]); setExamResults([]); setFeePayments([]); setAccountEntries([]); setAccountCategories([]); setDailyLogs([]); setActivityLogs([]);
      setGuardianMessages([]); setGuardianMessageReads([]); setGuardianRequests([]);
      markDataLoaded();
      return () => unsubs.forEach((u) => u());
    }

    if ((isStaff || kind === 'guardian') && hasScope('students')) {
      loadCachedFirst<DocumentType>(
        query(col('documentTypes'), orderBy('order', 'asc')),
        'documentTypes',
        setDocTypes,
        { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS }
      );
    }

    if (isOffice) {
      if (hasScope('students')) {
        loadPaged<StudentAdmission>(query(col('students')), 'students', setStudents, {
          ttlMs: MEDIUM_CHURN_TTL_MS,
          deltaCollection: 'students',
          deltaField: 'updatedAt',
        });
        loadPaged<StudentEnrollmentHistory>(
          query(col('enrollmentHistory')),
          'enrollmentHistory',
          setEnrollmentHistory,
          {
            ttlMs: LOW_CHURN_TTL_MS,
            deltaCollection: 'enrollmentHistory',
            deltaField: 'updatedAt',
          }
        );
      }
      if (hasScope('results')) {
        loadCachedFirst<ExamSubject>(
          query(col('examSubjects'), orderBy('order', 'asc')),
          'examSubjects',
          setExamSubjects,
          {
            pageSize: 350,
            ttlMs: SUBJECTS_SYNC_TTL_MS,
            deltaCollection: 'examSubjects',
            deltaField: 'updatedAt',
            sortRows: sortByOrder,
            onLoaded: () => setExamSubjectsLoaded(true),
          }
        );
        // Accountant (moderator) never loads exam results.
        if (kind === 'admin' || kind === 'head_teacher') {
          loadPaged<ExamResult>(
            query(col('examResults')),
            'examResults',
            (rows) => setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, rows))),
            {
              ttlMs: RESULTS_SYNC_TTL_MS,
              deltaCollection: 'examResults',
              deltaField: 'updatedAt',
            }
          );
        } else {
          setExamResults([]);
        }
      }
      if (hasScope('messages')) {
        loadCachedFirst<GuardianMessage>(
          query(col('guardianMessages'), orderBy('createdAt', 'desc')),
          'guardianMessages',
          setGuardianMessages,
          {
            pageSize: 150,
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'guardianMessages',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
        loadCachedFirst<GuardianMessageRead>(
          query(col('guardianMessageReads')),
          'guardianMessageReads',
          setGuardianMessageReads,
          { pageSize: 150, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
        loadCachedFirst<GuardianRequest>(
          query(col('guardianRequests'), orderBy('createdAt', 'desc')),
          'guardianRequests',
          setGuardianRequests,
          {
            pageSize: 100,
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'guardianRequests',
            deltaField: 'updatedAt',
            sortRows: sortNewestFirst,
          }
        );
      }
      if (hasScope('fees')) {
        loadPaged<FeePayment>(
          query(col('feePayments'), orderBy('createdAt', 'desc')),
          'feePayments',
          setFeePayments,
          {
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'feePayments',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
      }
      if (hasScope('accounts')) {
        loadPaged<AccountEntry>(
          query(col('accountEntries'), orderBy('createdAt', 'desc')),
          'accountEntries',
          setAccountEntries,
          {
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'accountEntries',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
        loadCachedFirst<AccountCustomCategory>(
          query(col('accountCategories')),
          'accountCategories',
          setAccountCategories,
          { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS }
        );
      }
      if (hasScope('logs')) {
        loadCachedFirst<DailyLog>(
          query(col('dailyLogs'), orderBy('createdAt', 'desc')),
          'dailyLogs',
          setDailyLogs,
          {
            pageSize: 200,
            ttlMs: LOW_CHURN_TTL_MS,
            deltaCollection: 'dailyLogs',
            deltaField: 'createdAt',
            sortRows: sortNewestFirst,
          }
        );
        loadCachedFirst<ActivityLog>(
          query(col('activityLogs'), orderBy('createdAt', 'desc')),
          'activityLogs',
          (rows) => setActivityLogs(sortActivityLogsNewestFirst(rows)),
          {
            pageSize: 250,
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'activityLogs',
            deltaField: 'createdAt',
          }
        );
      }
      if (hasScope('staff_admin')) {
        if (kind === 'admin' || kind === 'moderator') {
          loadPaged<GuardianProfile>(query(col('guardians')), 'guardians', setGuardians, { pageSize: 250, ttlMs: LOW_CHURN_TTL_MS });
          loadPaged<GuardianLink>(query(col('guardianLinks')), 'guardianLinks', setGuardianLinks, { pageSize: 300, ttlMs: LOW_CHURN_TTL_MS });
        } else {
          setGuardians([]);
          setGuardianLinks([]);
        }
        if (kind === 'admin') {
          loadCachedFirst<WorkspaceMember>(query(col('members')), 'members', setMembers, { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS });
          loadCachedFirst<MemberInvite>(query(col('memberInvites')), 'memberInvites', setMemberInvites, { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS });
          loadCachedFirst<StaffAccessRequest>(query(col('accessRequests')), 'accessRequests', setAccessRequests, { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS });
        } else {
          setMembers(access?.member ? [access.member] : []);
          setMemberInvites([]);
          setAccessRequests([]);
        }
      }
    } else if (kind === 'teacher' || kind === 'class_teacher') {
      setFeePayments([]); setAccountEntries([]); setAccountCategories([]); setGuardians([]); setGuardianLinks([]); setMemberInvites([]); setAccessRequests([]);
      setGuardianMessageReads([]); setGuardianRequests([]); setDailyLogs([]);
      setMembers(access?.member ? [access.member] : []);

      if (hasScope('logs')) {
        const teacherActivityScopeRows = new Map<string, ActivityLog>();
        const teacherActivityOwnRows = new Map<string, ActivityLog>();
        const syncTeacherActivityLogs = () => {
          const merged = new Map<string, ActivityLog>();
          teacherActivityScopeRows.forEach((v, k) => merged.set(k, v));
          teacherActivityOwnRows.forEach((v, k) => merged.set(k, v));
          setActivityLogs(sortActivityLogsNewestFirst(Array.from(merged.values())));
        };
        loadCachedFirst<ActivityLog>(
          query(col('activityLogs'), where('scope', 'in', ['academic', 'system'])),
          'activityLogs-scope',
          (rows) => {
            teacherActivityScopeRows.clear();
            rows.forEach((r) => teacherActivityScopeRows.set(r.id, r));
            syncTeacherActivityLogs();
          },
          { pageSize: 60, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
        if (authUser) {
          loadCachedFirst<ActivityLog>(
            query(col('activityLogs'), where('actorUid', '==', authUser.uid)),
            'activityLogs-own',
            (rows) => {
              teacherActivityOwnRows.clear();
              rows.forEach((r) => teacherActivityOwnRows.set(r.id, r));
              syncTeacherActivityLogs();
            },
            { pageSize: 60, ttlMs: MEDIUM_CHURN_TTL_MS }
          );
        }
      }
      if (hasScope('messages') && authUser) {
        loadCachedFirst<GuardianMessage>(
          query(col('guardianMessages'), where('senderUid', '==', authUser.uid)),
          'guardianMessages',
          setGuardianMessages,
          { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
        );
      }
      if (hasScope('students')) {
        loadPaged<StudentDirectoryEntry>(
          query(col('studentDirectory')),
          'studentDirectory',
          (rows) =>
            setStudents(
              rows.map((row) =>
                studentDirectoryToAdmission(
                  sanitizeStudentDirectoryRecord(row.id, row)
                )
              )
            ),
          {
            ttlMs: MEDIUM_CHURN_TTL_MS,
            deltaCollection: 'studentDirectory',
            deltaField: 'updatedAt',
          }
        );
        loadPaged<StudentEnrollmentHistory>(
          query(col('enrollmentHistory')),
          'enrollmentHistory',
          setEnrollmentHistory,
          {
            ttlMs: LOW_CHURN_TTL_MS,
            deltaCollection: 'enrollmentHistory',
            deltaField: 'updatedAt',
          }
        );
      }
      if (hasScope('results')) {
        loadCachedFirst<ExamSubject>(
          query(col('examSubjects'), orderBy('order', 'asc')),
          'examSubjects',
          setExamSubjects,
          {
            pageSize: 350,
            ttlMs: SUBJECTS_SYNC_TTL_MS,
            deltaCollection: 'examSubjects',
            deltaField: 'updatedAt',
            sortRows: sortByOrder,
            onLoaded: () => setExamSubjectsLoaded(true),
          }
        );
        loadPaged<ExamResult>(
          query(col('examResults')),
          'examResults',
          (rows) => setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, rows))),
          {
            ttlMs: RESULTS_SYNC_TTL_MS,
            deltaCollection: 'examResults',
            deltaField: 'updatedAt',
          }
        );
      }
    } else if (kind === 'guardian') {
      setMembers([]); setMemberInvites([]); setAccessRequests([]); setAccountEntries([]); setAccountCategories([]); setDailyLogs([]);
      setGuardians(access?.guardian ? [access.guardian] : []);
      setGuardianLinks(access?.guardianLinks || []);
      if (authUser) {
        if (hasScope('logs')) {
          loadCachedFirst<ActivityLog>(
            query(col('activityLogs'), where('actorUid', '==', authUser.uid)),
            'activityLogs',
            (rows) => setActivityLogs(sortActivityLogsNewestFirst(rows)),
            { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
          );
        }
        if (hasScope('messages')) {
          loadCachedFirst<GuardianRequest>(
            query(col('guardianRequests'), where('guardianUid', '==', authUser.uid)),
            'guardianRequests',
            setGuardianRequests,
            { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
          );
        }
      } else {
        setActivityLogs([]);
        setGuardianRequests([]);
      }
      if (approvedStudentIds.length > 0) {
        const studentRows = new Map<string, StudentAdmission>();
        const feeRows = new Map<string, FeePayment>();
        const historyRows = new Map<string, StudentEnrollmentHistory>();
        const resultRows = new Map<string, ExamResult>();
        const messageRows = new Map<string, GuardianMessage>();
        for (const studentId of approvedStudentIds.slice(0, 30)) {
          if (hasScope('students')) {
            const stuCacheKey = `guardian-student-${studentId}`;
            const stuDocRef = doc(db, 'workspaces', activeWorkspaceId, 'students', studentId);
            const applyStudentSnap = (id: string, data: Omit<StudentAdmission, 'id'> | null) => {
              if (data) {
                const r = { id, ...data };
                studentRows.set(id, {
                  ...r,
                  guardianPhone: '',
                  guardianPhone2: '',
                  address: '',
                  birthRegNo: '',
                  fatherName: '',
                  motherName: '',
                  notes: '',
                });
              } else {
                studentRows.delete(id);
              }
              setStudents(Array.from(studentRows.values()));
              markDataLoaded();
            };
            void (async () => {
              let hasCachedDoc = false;
              try {
                const cachedDoc = await getDocFromCache(stuDocRef);
                if (disposed) return;
                if (cachedDoc.exists()) {
                  hasCachedDoc = true;
                  applyStudentSnap(cachedDoc.id, cachedDoc.data() as Omit<StudentAdmission, 'id'>);
                }
              } catch {
                // cache miss
              }
              const canHitServer =
                (typeof navigator === 'undefined' || navigator.onLine !== false) &&
                Date.now() >= quotaExhaustedUntilRef.current;
              if (!canHitServer) {
                if (hasCachedDoc) setUsingPhoneCache(true);
                return;
              }
              if (!shouldForceScoped && !shouldRefreshFromServer(activeWorkspaceId, stuCacheKey, MEDIUM_CHURN_TTL_MS, hasCachedDoc)) {
                return;
              }
              try {
                const freshDoc = await getDoc(stuDocRef);
                recordUsageReads(1);
                if (disposed) return;
                applyStudentSnap(studentId, freshDoc.exists() ? (freshDoc.data() as Omit<StudentAdmission, 'id'>) : null);
                markCollectionSynced(activeWorkspaceId, stuCacheKey);
              } catch (err) {
                if (!hasCachedDoc) onErr(`students/${studentId}`)(err);
                else setUsingPhoneCache(true);
              }
            })();
            loadCachedFirst<StudentEnrollmentHistory>(
              query(col('enrollmentHistory'), where('studentId', '==', studentId)),
              `enrollmentHistory-${studentId}`,
              (rows) => {
                rows.forEach((r) => historyRows.set(r.id, r));
                setEnrollmentHistory(Array.from(historyRows.values()));
              },
              { pageSize: 100, ttlMs: LOW_CHURN_TTL_MS }
            );
          }
          if (hasScope('fees')) {
            loadCachedFirst<FeePayment>(
              query(col('feePayments'), where('studentId', '==', studentId)),
              `feePayments-${studentId}`,
              (rows) => {
                rows.forEach((r) => feeRows.set(r.id, r));
                setFeePayments(Array.from(feeRows.values()));
              },
              { pageSize: 150, ttlMs: MEDIUM_CHURN_TTL_MS }
            );
          }
          if (hasScope('results')) {
            // Published only: Rules deny a guardian list that could return
            // an unpublished report, so the query itself must filter it.
            loadCachedFirst<ExamResult>(
              query(col('examResults'), where('studentId', '==', studentId), where('published', '==', true)),
              `examResults-${studentId}`,
              (rows) => {
                rows.forEach((r) => resultRows.set(r.id, r));
                setExamResults(dedupeExamResults(Array.from(resultRows.values())));
              },
              { pageSize: 150, ttlMs: MEDIUM_CHURN_TTL_MS }
            );
          }
          if (hasScope('messages')) {
            loadCachedFirst<GuardianMessage>(
              query(col('guardianMessages'), where('studentId', '==', studentId)),
              `guardianMessages-${studentId}`,
              (rows) => {
                rows.forEach((r) => messageRows.set(r.id, r));
                setGuardianMessages(Array.from(messageRows.values()));
              },
              { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
            );
          }
        }
        if (hasScope('messages') && authUser) {
          loadCachedFirst<GuardianMessageRead>(
            query(col('guardianMessageReads'), where('guardianUid', '==', authUser.uid)),
            'guardianMessageReads',
            setGuardianMessageReads,
            { pageSize: 100, ttlMs: MEDIUM_CHURN_TTL_MS }
          );
        }
        if (hasScope('results')) {
          loadCachedFirst<ExamSubject>(
            query(col('examSubjects'), orderBy('order', 'asc')),
            'examSubjects',
            setExamSubjects,
            {
              pageSize: 250,
              ttlMs: SUBJECTS_SYNC_TTL_MS,
              deltaCollection: 'examSubjects',
              deltaField: 'updatedAt',
              sortRows: sortByOrder,
            }
          );
        }
      } else {
        setStudents([]); setEnrollmentHistory([]); setFeePayments([]); setExamResults([]); setExamSubjects([]);
        setGuardianMessages([]); setGuardianMessageReads([]);
      }
    }

    if (manualSyncNonce > lastForcedScopedNonceRef.current) {
      lastForcedScopedNonceRef.current = manualSyncNonce;
    }

    return () => {
      disposed = true;
      unsubs.forEach((u) => u());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspace?.id,
    authUser?.uid,
    access?.kind,
    access?.studentIds.join(','),
    access?.assignedClassIds.join(','),
    listenerRetryNonce,
    manualSyncNonce,
    activatedScopes.has('notices'),
    activatedScopes.has('students'),
    activatedScopes.has('fees'),
    activatedScopes.has('accounts'),
    activatedScopes.has('results'),
    activatedScopes.has('messages'),
    activatedScopes.has('logs'),
    activatedScopes.has('staff_admin'),
  ]);

  // 2d. Ultra-low-read real-time delta listener for examResults.
  // Watches ONLY documents updated after the last confirmed SERVER timestamp
  // (minus a 5-min safety overlap so skewed phone clocks never miss marks).
  // Automatically pauses while offline or when the phone/tab is in background.
  useEffect(() => {
    if (!workspace || !authUser || !isOnline || !isPageVisible) return;
    if (!activatedScopes.has('results')) return;
    const kind = access?.kind || 'none';
    if (kind !== 'admin' && kind !== 'head_teacher' && kind !== 'teacher' && kind !== 'class_teacher') return;
    if (Date.now() < quotaExhaustedUntilRef.current) return;

    const activeWorkspaceId = workspace.id;
    const lastSyncMs = getLastCollectionSyncMs(activeWorkspaceId, 'examResults');
    const lastFullMs = getLastFullSyncMs(activeWorkspaceId, 'examResults');
    // Wait for initial full/cached load to establish a server cursor first.
    if (examResultsReadyNonce === 0 || lastSyncMs <= 0 || needsFullSync(lastFullMs, false)) {
      return;
    }

    const sinceTs = Timestamp.fromMillis(computeDeltaCursorSinceMs(lastSyncMs));
    const deltaQuery = query(
      collection(db, `workspaces/${activeWorkspaceId}/examResults`),
      where('updatedAt', '>', sinceTs),
      limit(250)
    );
    let isFirstPush = true;
    let highestConfirmedCursorMs = lastSyncMs;

    const unsub = onSnapshot(
      deltaQuery,
      (snap) => {
        if (isFirstPush) {
          isFirstPush = false;
          recordUsageReads(Math.max(1, snap.size));
        } else {
          const changeCount = snap.docChanges().length;
          if (changeCount > 0) recordUsageReads(changeCount);
        }
        if (snap.empty) return;

        const incoming: ExamResult[] = [];
        const confirmedServerRows: Array<{ updatedAt?: unknown }> = [];
        for (const docSnap of snap.docs) {
          const raw = docSnap.data() as Omit<ExamResult, 'id'>;
          const data = {
            id: docSnap.id,
            ...raw,
            ...(docSnap.metadata.hasPendingWrites && !raw.updatedAt
              ? { localSavedAtMs: Date.now() }
              : {}),
          } as ExamResult;
          incoming.push(data);
          if (!docSnap.metadata.hasPendingWrites && data.updatedAt) {
            confirmedServerRows.push(data);
          }
        }
        if (incoming.length > 0) {
          setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, incoming)));
        }
        const serverMax = computeMaxServerTimestampMs(confirmedServerRows);
        if (serverMax > highestConfirmedCursorMs) {
          highestConfirmedCursorMs = serverMax;
          markCollectionSynced(activeWorkspaceId, 'examResults', serverMax);
        }
      },
      (err) => {
        console.warn('Live examResults delta listener paused', err);
      }
    );

    return () => {
      unsub();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    workspace?.id,
    authUser?.uid,
    access?.kind,
    isOnline,
    isPageVisible,
    examResultsReadyNonce,
    activatedScopes.has('results'),
  ]);

  const effectiveGithubRepo = useMemo(
    () =>
      normalizeGithubRepo(
        BUILT_GITHUB_REPO ||
          getRememberedGithubRepo() ||
          inferGithubRepoFromLocation() ||
          DEFAULT_GITHUB_REPO
      ),
    []
  );
  const verifiedEmail = authUser?.email?.trim().toLowerCase() || null;

  // Check GitHub Releases (.APK), GitHub Pages live build (version.json), and latest commits on boot & resume
  useEffect(() => {
    if (!effectiveGithubRepo) return;
    saveRememberedGithubRepo(effectiveGithubRepo);
    let active = true;
    let lastCheckAt = 0;

    const runUpdateChecks = async () => {
      const nowMs = Date.now();
      if (nowMs - lastCheckAt < 15 * 60_000) return;
      lastCheckAt = nowMs;
      const [rel, web, commit] = await Promise.all([
        checkGithubLatestRelease(effectiveGithubRepo),
        checkGithubPagesLiveVersion(effectiveGithubRepo),
        checkGithubLatestCommit(effectiveGithubRepo),
      ]);
      if (!active) return;
      if (rel) setReleaseInfo(rel);
      if (commit) setCommitInfo(commit);
      if (web) {
        setLiveWebUpdate(web);
        if (
          web.hasNewerWebBuild &&
          isRunningInsideBundledApk() &&
          autoSyncEnabled &&
          !document.querySelector('[role="dialog"], [data-unsaved-work="true"]')
        ) {
          // Inside bundled APK when user opted in to Auto-Sync: switch cleanly to GitHub Pages live portal
          void applyCleanWebUpdateAndReload(web.pagesUrl);
        }
      }
    };

    void runUpdateChecks();

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        void runUpdateChecks();
      }
    };
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      active = false;
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [effectiveGithubRepo, autoSyncEnabled]);

  // Request persistent offline storage & monitor storage health snapshot
  useEffect(() => {
    let active = true;
    void (async () => {
      const snap = await requestPersistentStorage(lang);
      if (active) {
        setStorageHealth(snap);
        setNotificationPermission(getBrowserNotificationPermission());
      }
    })();

    const refreshStorage = async () => {
      const snap = await getStorageHealthSnapshot(lang);
      if (active) {
        setStorageHealth(snap);
        setNotificationPermission(getBrowserNotificationPermission());
      }
    };
    window.addEventListener('focus', refreshStorage);
    return () => {
      active = false;
      window.removeEventListener('focus', refreshStorage);
    };
  }, [lang, students.length, feePayments.length, backupHealthTick]);

  // Global Back Button listener (Browser popstate + Capacitor Android + WebView MainActivity bridge)
  // Always closes open documents/modals -> drill-downs -> drawers -> visited history (restoring exact scroll & button) -> overview BEFORE exiting.
  useEffect(() => {
    try {
      const currentState = window.history.state as { annahdaRoot?: boolean } | null;
      if (!currentState?.annahdaRoot) {
        window.history.replaceState({ annahdaRoot: true }, '');
      }
      ensureBackHistoryGuard('rootGuard');
    } catch {
      // ignore restricted history environments
    }

    const cleanupGestureGuard = installGestureHistoryGuard(() => 'gestureRootGuard');
    const unsubscribeStack = subscribeBackStack(() => {
      setBackStackDepth(getBackStackDepth());
    });

    const onPopState = () => {
      if (programmaticExitRef.current) return;
      markBackGuardConsumed();
      handleBackRef.current(true, 'popstate');
    };
    window.addEventListener('popstate', onPopState);

    const win = window as unknown as {
      __annahdaHandleBack?: () => boolean;
      Capacitor?: {
        Plugins?: {
          App?: {
            addListener?: (
              event: string,
              cb: () => void
            ) => Promise<{ remove: () => void }> | { remove: () => void };
            exitApp?: () => void;
          };
        };
      };
    };

    win.__annahdaHandleBack = () => handleBackRef.current(true, 'native');

    let disposed = false;
    let capRemove: (() => void) | null = null;
    let retryTimer: number | null = null;
    let retryCount = 0;

    const attachCapacitorBack = () => {
      if (disposed || capRemove) return true;
      const capAppPlugin = win.Capacitor?.Plugins?.App;
      if (!capAppPlugin?.addListener) return false;

      const maybePromise = capAppPlugin.addListener('backButton', () => {
        handleBackRef.current(true, 'capacitor');
      });
      if (
        maybePromise &&
        typeof (maybePromise as Promise<{ remove: () => void }>).then === 'function'
      ) {
        void (maybePromise as Promise<{ remove: () => void }>).then((handle) => {
          if (disposed) {
            handle.remove();
          } else {
            capRemove = () => handle.remove();
          }
        });
      } else if (
        maybePromise &&
        typeof (maybePromise as { remove: () => void }).remove === 'function'
      ) {
        capRemove = () => (maybePromise as { remove: () => void }).remove();
      }
      return true;
    };

    if (!attachCapacitorBack()) {
      retryTimer = window.setInterval(() => {
        retryCount += 1;
        if (attachCapacitorBack() || retryCount >= 8) {
          if (retryTimer !== null) {
            window.clearInterval(retryTimer);
            retryTimer = null;
          }
        }
      }, 400);
    }

    return () => {
      disposed = true;
      if (retryTimer !== null) {
        window.clearInterval(retryTimer);
      }
      window.removeEventListener('popstate', onPopState);
      cleanupGestureGuard();
      unsubscribeStack();
      capRemove?.();
      delete win.__annahdaHandleBack;
    };
  }, []);

  // Role comes only from the resolved Firebase Auth UID access profile.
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
      // অর্থনৈতিক ব্যবস্থাপক (অ্যাকাউন্ট্যান্ট): accounts only, no subjects/results.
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

  const isOfficeManager = effectiveIsOfficeManager;
  // Student entry: admin, accountant, subject teacher, and class teacher
  // can all add new students in any class; guardian/general none.
  const canManageStudents = effectiveCanManageStudents;
  const studentEntryClassIds: string[] | null = canManageStudents ? null : [];

  const hijriOffsetDays = workspace?.hijriOffsetDays ?? 0;
  const solar = useMemo(() => getSolarAmbience(now, lang), [now, lang]);

  // Lazily activate only the Firestore scopes needed for the current tab.
  useEffect(() => {
    const needed = getRequiredScopesForTab(activeTab, portalRole);
    setActivatedScopes((prev) => mergeActivatedScopes(prev, needed) ?? prev);
  }, [activeTab, portalRole]);

  // Persist compact dashboard summary locally so counts stay available from phone cache.
  useEffect(() => {
    if (!workspace?.id || students.length === 0) return;
    writeCachedDashboardSummary(workspace.id, {
      totalStudents: students.length,
      activeStudents: students.filter((s) => (s.enrollmentStatus || 'active') === 'active').length,
    });
  }, [workspace?.id, students]);

  // Note: full guardianAccess rebuild is strictly manual via Settings backfill
  // so app startup never triggers a full-collection scan of students/guardianAccess.
  // Single-student saves, archives, restores, and promotions sync only affected phones.

  // Keep global ActivityLog actor context synchronized & record 1 sign-in entry per session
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

  // Register app-level drawers & modals on global Back stack
  useBackLayer(notificationsOpen, 'header-notifications-drawer', () =>
    setNotificationsOpen(false)
  );
  useBackLayer(pinModalOpen, 'unlock-pin-modal', () => setPinModalOpen(false));
  useBackLayer(mobileMenuOpen, 'mobile-sidebar-drawer', () =>
    setMobileMenuOpen(false)
  );

  // Detailed blank-field audit for students (especially continuing students added with name only) & blank setup items
  const { incompleteStudentProfiles, pendingSetupItems } = useMemo(() => {
    const clsNameMap = new Map(classes.map((c) => [c.id, lang === 'bn' ? c.nameBn : c.nameEn]));
    const studentProfileItems: Array<{
      student: StudentAdmission;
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
    portalRole,
    editableClassIds,
    lang,
  ]);

  // Unified Notifications & Storage Alerts feed (strictly scoped by portalRole)
  const notificationAlerts = useMemo(() => {
    const items: Array<{
      id: string;
      severity: 'warning' | 'info' | 'success';
      title: string;
      desc: string;
      targetTab?: ActiveTab;
      settingsSec?: SettingsSection;
    }> = [];

    if (
      isOfficeManager &&
      storageHealth &&
      (!storageHealth.persisted || storageHealth.isLowStorageWarning)
    ) {
      items.push({
        id: 'storage-guard',
        severity: storageHealth.isLowStorageWarning ? 'warning' : 'info',
        title: storageHealth.isLowStorageWarning
          ? lang === 'bn'
            ? `স্টোরেজ সতর্কতা (${formatNumber(storageHealth.usagePercent, 'bn')}% পূর্ণ)`
            : `Low Storage Warning (${storageHealth.usagePercent}% used)`
          : lang === 'bn'
            ? 'অফলাইন স্টোরেজ স্থায়ী করুন'
            : 'Protect Offline Cache Storage',
        desc: lang === 'bn'
          ? `ব্যবহৃত ${storageHealth.usageLabel} / ${storageHealth.quotaLabel} — সেটিংস থেকে স্থায়ী স্টোরেজ সক্রিয় রাখুন।`
          : `Using ${storageHealth.usageLabel} of ${storageHealth.quotaLabel}. Enable persistent storage.`,
        targetTab: canAdmin ? 'settings' : undefined,
        settingsSec: canAdmin ? 'general' : undefined,
      });
    }

    if (isOfficeManager && backupHealth.isEmergencyDue && !dataLoading) {
      items.push({
        id: 'emergency-backup',
        severity: 'warning',
        title:
          lang === 'bn'
            ? 'জরুরি ডেটা ব্যাকআপ নেওয়া বাকি'
            : 'Emergency Data Backup Due',
        desc:
          backupHealth.lastBackupAt === null
            ? lang === 'bn'
              ? `${formatNumber(activeStudents.length, 'bn')} জন শিক্ষার্থীর কোনো পূর্ণ ব্যাকআপ নেওয়া হয়নি।`
              : `No backup saved yet for ${activeStudents.length} students.`
            : lang === 'bn'
              ? `সর্বশেষ ব্যাকআপ ${formatNumber(backupHealth.daysSinceBackup ?? 7, 'bn')} দিন আগে নেওয়া হয়েছিল।`
              : `Last backup was ${backupHealth.daysSinceBackup ?? 7} days ago.`,
        targetTab: canAdmin ? 'settings' : undefined,
        settingsSec: canAdmin ? 'general' : undefined,
      });
    }

    if (canManageStudents && incompleteStudentProfiles.length > 0) {
      const coreCount = incompleteStudentProfiles.filter((x) => x.coreMissing.length > 0).length;
      items.push({
        id: 'incomplete-students',
        severity: coreCount > 0 ? 'warning' : 'info',
        title:
          lang === 'bn'
            ? `${formatNumber(incompleteStudentProfiles.length, 'bn')} জন শিক্ষার্থীর প্রোফাইল তথ্য অসম্পূর্ণ`
            : `${incompleteStudentProfiles.length} students have incomplete profile fields`,
        desc:
          lang === 'bn'
            ? coreCount > 0
              ? `${formatNumber(coreCount, 'bn')} জন শিক্ষার্থীর বাবা-মা, মোবাইল বা ঠিকানা ফাঁকা (এটি ভর্তির কাগজপত্র বাকির হিসাব থেকে আলাদা)।`
              : 'জন্ম তারিখ বা জন্ম নিবন্ধন নম্বর ফাঁকা (ভর্তির কাগজপত্রের হিসাব থেকে আলাদা)।'
            : 'Missing profile fields (separate from required admission documents).',
      });
    }

    for (const setup of pendingSetupItems) {
      items.push({
        id: setup.id,
        severity: 'info',
        title: setup.title,
        desc: setup.desc,
        targetTab: setup.targetTab,
        settingsSec: setup.settingsSec,
      });
    }

    const todayStr = todayLocalDateKey(now);
    const tomorrowStr = toLocalDateKey(new Date(now.getTime() + 86400_000));
    for (const h of holidays) {
      if (h.endDate >= todayStr && h.startDate <= tomorrowStr) {
        items.push({
          id: `holiday-${h.id}`,
          severity: 'info',
          title:
            lang === 'bn'
              ? `আসন্ন ছুটি: ${h.titleBn}`
              : `Upcoming Holiday: ${h.titleEn || h.titleBn}`,
          desc: `${h.startDate}${h.endDate !== h.startDate ? ` → ${h.endDate}` : ''}`,
          targetTab: 'holidays',
        });
      }
    }

    const scopedNotices =
      portalRole === 'guardian' || portalRole === 'viewer'
        ? notices.filter((n) => n.audience !== 'teachers')
        : notices;
    for (const n of scopedNotices.slice(0, 2)) {
      items.push({
        id: `notice-${n.id}`,
        severity: 'info',
        title:
          lang === 'bn'
            ? `নোটিশ: ${n.titleBn}`
            : `Notice: ${n.titleBn}`,
        desc: n.bodyBn.slice(0, 90),
        targetTab: 'holidays',
      });
    }

    if (canManageStudents && missingDocsCount > 0) {
      items.push({
        id: 'missing-docs',
        severity: 'warning',
        title:
          lang === 'bn'
            ? `${formatNumber(missingDocsCount, 'bn')} জন শিক্ষার্থীর কাগজপত্র বাকি`
            : `${missingDocsCount} students have missing docs`,
        desc:
          lang === 'bn'
            ? 'তালিকা দেখে জন্ম নিবন্ধন বা অন্যান্য কাগজপত্র সংগ্রহ করুন।'
            : 'Open missing documents checklist to follow up.',
        targetTab: 'missing_docs',
      });
    }

    if (
      liveWebUpdate?.hasNewerWebBuild ||
      (isNativeAndroidApp() && releaseInfo?.hasNewerBuild) ||
      (commitInfo?.hasNewerCommit && dismissedCommitSha !== commitInfo.sha)
    ) {
      items.push({
        id: 'app-update',
        severity: 'success',
        title:
          lang === 'bn'
            ? 'নতুন অ্যাপ / GitHub আপডেট পাওয়া গেছে'
            : 'New App / GitHub Update Available',
        desc: liveWebUpdate?.hasNewerWebBuild
          ? `Web v${liveWebUpdate.version}`
          : releaseInfo?.hasNewerBuild
            ? `APK v${releaseInfo.version}`
            : `Commit ${commitInfo?.shortSha}: ${commitInfo?.message || ''}`,
        targetTab: canAdmin ? 'settings' : 'overview',
        settingsSec: canAdmin ? 'general' : undefined,
      });
    }

    return items;
  }, [
    isOfficeManager,
    canAdmin,
    canManageStudents,
    portalRole,
    storageHealth,
    backupHealth,
    dataLoading,
    activeStudents.length,
    incompleteStudentProfiles,
    pendingSetupItems,
    now,
    holidays,
    notices,
    missingDocsCount,
    liveWebUpdate,
    releaseInfo,
    commitInfo,
    dismissedCommitSha,
    lang,
  ]);

  // Automatic background device notifications (deduplicated per event tag)
  useEffect(() => {
    if (
      !workspace ||
      dataLoading ||
      notificationPermission !== 'granted' ||
      !notificationPrefs.enabled
    ) {
      return;
    }

    if (isOfficeManager && notificationPrefs.storageAndBackup) {
      if (storageHealth?.isLowStorageWarning) {
        void sendDeviceNotification(
          lang === 'bn'
            ? 'মাদ্রাসা পোর্টাল — স্টোরেজ সতর্কতা'
            : 'Madrasa Portal — Storage Alert',
          lang === 'bn'
            ? `ডিভাইস স্টোরেজ ${formatNumber(storageHealth.usagePercent, 'bn')}% পূর্ণ। অনুগ্রহ করে ব্যাকআপ ডাউনলোড করুন।`
            : `Device storage is ${storageHealth.usagePercent}% full. Download a backup now.`,
          { tag: 'low-storage-warning', cooldownMs: 12 * 3600_000 }
        );
      } else if (backupHealth.isEmergencyDue && activeStudents.length > 0) {
        void sendDeviceNotification(
          lang === 'bn'
            ? 'জরুরি ডেটা ব্যাকআপ সতর্কতা'
            : 'Emergency Data Backup Alert',
          lang === 'bn'
            ? `${formatNumber(activeStudents.length, 'bn')} জন শিক্ষার্থীর পূর্ণ ব্যাকআপ (.json) ডাউনলোড করে রাখুন।`
            : `Please download a fresh JSON backup for ${activeStudents.length} students.`,
          { tag: 'emergency-backup-due', cooldownMs: 24 * 3600_000 }
        );
      }
    }

    if (notificationPrefs.noticesAndHolidays) {
      const todayStr = todayLocalDateKey(now);
      const tomorrowStr = toLocalDateKey(new Date(now.getTime() + 86400_000));
      const upcoming = holidays.find(
        (h) => h.endDate >= todayStr && h.startDate <= tomorrowStr
      );
      if (upcoming) {
        void sendDeviceNotification(
          lang === 'bn'
            ? `আসন্ন ছুটি: ${upcoming.titleBn}`
            : `Upcoming Holiday: ${upcoming.titleEn || upcoming.titleBn}`,
          `${upcoming.startDate}${upcoming.endDate !== upcoming.startDate ? ` → ${upcoming.endDate}` : ''}`,
          { tag: `holiday-${upcoming.id}-${upcoming.startDate}`, cooldownMs: 24 * 3600_000 }
        );
      }

      const relevantNotices =
        portalRole === 'guardian' || portalRole === 'viewer'
          ? notices.filter((n) => n.audience !== 'teachers')
          : notices;
      const latestNotice = relevantNotices.find((n) => n.isPinned) || relevantNotices[0];
      if (latestNotice) {
        void sendDeviceNotification(
          lang === 'bn'
            ? `নতুন নোটিশ: ${latestNotice.titleBn}`
            : `Notice: ${latestNotice.titleBn}`,
          latestNotice.bodyBn.slice(0, 110),
          { tag: `notice-${latestNotice.id}`, cooldownMs: 24 * 3600_000 }
        );
      }
    }

    if (
      notificationPrefs.appUpdates &&
      (liveWebUpdate?.hasNewerWebBuild ||
        (isNativeAndroidApp() && releaseInfo?.hasNewerBuild))
    ) {
      const ver = liveWebUpdate?.hasNewerWebBuild
        ? `web-${liveWebUpdate.version}`
        : `apk-${releaseInfo?.version}`;
      void sendDeviceNotification(
        lang === 'bn'
          ? 'আন-নাহদা পোর্টালের নতুন আপডেট এসেছে'
          : 'New An-Nahda Portal Update Available',
        lang === 'bn'
          ? 'নতুন সংস্করণ প্রস্তুত হয়েছে।'
          : 'A newer version is ready.',
        { tag: `update-${ver}`, cooldownMs: 24 * 3600_000 }
      );
    }
  }, [
    workspace,
    dataLoading,
    notificationPermission,
    notificationPrefs,
    storageHealth,
    backupHealth.isEmergencyDue,
    activeStudents.length,
    holidays,
    notices,
    liveWebUpdate,
    releaseInfo,
    now,
    lang,
    isOfficeManager,
    portalRole,
  ]);

  // allowedTabsForRole & auto-tab guard moved above splash early-return to preserve hook order

  const allowedTabsForRole = useMemo<ActiveTab[]>(() => {
    switch (displayRole) {
      case 'admin':
        return [
          'overview',
          'routine',
          'holidays',
          'fees',
          'accounts',
          'reports',
          'daily_log',
          'classes',
          'students',
          'missing_docs',
          'results',
          'messages',
          'settings',
        ];
      case 'moderator':
        // অ্যাকাউন্ট্যান্ট: হিসাব + শিক্ষার্থী; রেজাল্ট নয়।
        return [
          'overview',
          'fees',
          'accounts',
          'reports',
          'students',
          'missing_docs',
          'classes',
          'daily_log',
          'routine',
          'holidays',
          'messages',
        ];
      case 'head_teacher':
        // প্রধান শিক্ষক: প্রাতিষ্ঠানিক সার্বিক পরিচালনা — ফি আদায়, আয়-ব্যয়, রিপোর্ট, শিক্ষার্থী, বিষয়/শ্রেণি/নথি সেটিংস।
        return [
          'overview',
          'routine',
          'holidays',
          'fees',
          'accounts',
          'reports',
          'daily_log',
          'classes',
          'students',
          'missing_docs',
          'results',
          'messages',
          'settings',
        ];
      case 'class_teacher':
      case 'subject_teacher':
        // Teachers can view every class/student roster/result/routine and
        // monitor academic & personal activity logs.
        return [
          'overview',
          'classes',
          'students',
          'missing_docs',
          'results',
          'messages',
          'routine',
          'holidays',
          'daily_log',
        ];
      case 'guardian':
        return ['overview', 'messages', 'fees', 'results', 'routine', 'holidays'];
      default:
        return ['overview', 'routine', 'holidays'];
    }
  }, [displayRole]);

  useEffect(() => {
    // Wait until Firebase Auth and access finish resolving before redirecting
    // away from a tab so deep links like #students never bounce on refresh.
    if (!authResolved || accessLoading || (authUser && !access)) return;
    if (!allowedTabsForRole.includes(activeTab)) {
      setActiveTab('overview');
      setNavHistory([]);
    }
  }, [authResolved, accessLoading, authUser, access, allowedTabsForRole, activeTab]);

  const t = UI_TEXT[lang];

  if (!workspace) {
    return null;
  }

  const madrasaTitle =
    lang === 'bn' ? workspace.madrasaNameBn : workspace.madrasaNameEn;
  const canAdminOrMod = canAdmin || canManageSubjects;

  const finishLogin = (messageBn: string, messageEn: string) => {
    setPinModalOpen(false);
    setLoginPassword('');
    setPinError(null);
    setPreviewRole(null);
    setActiveTab('overview');
    setNavHistory([]);
    showToast(lang === 'bn' ? messageBn : messageEn);
  };

  const handleEmailLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginBusy(true);
    setPinError(null);
    setResetSentMsg(null);
    try {
      if (loginMode === 'register') {
        const user = await registerWithEmailPassword(
          loginEmail.trim(),
          loginPassword,
          loginName.trim()
        );
        // Automatically submit a pending staff access request so Admin sees
        // this account immediately in Settings for 1-tap approval (no email
        // verification deadlock or UID copying required).
        await submitStaffAccessRequest(workspace.id, user, {
          displayName: loginName.trim(),
          requestedRole: requestRoleChoice,
        }).catch(() => undefined);
        setRequestSentMsg(
          lang === 'bn'
            ? 'আপনার অনুমোদনের অনুরোধ অ্যাডমিনের কাছে স্বয়ংক্রিয়ভাবে পাঠানো হয়েছে।'
            : 'Your approval request has been sent to the admin automatically.'
        );
        // subscribeAuthState already triggers access resolution for the new UID.
        if (authUser?.uid === user.uid) {
          setAccessRefreshNonce((n) => n + 1);
        }
        finishLogin(
          'অ্যাকাউন্ট তৈরি হয়েছে এবং অ্যাডমিনের কাছে অনুরোধ পাঠানো হয়েছে। অ্যাডমিন ১ ক্লিকে অনুমোদন দিলেই আপনার পর্দা খুলবে।',
          'Account created and approval request sent to the admin. Your dashboard opens as soon as they approve.'
        );
      } else {
        const cred = await signInWithEmailPassword(loginEmail.trim(), loginPassword);
        if (authUser?.uid === cred.uid && (!access || access.kind === 'none')) {
          setAccessRefreshNonce((n) => n + 1);
        }
        finishLogin('সফলভাবে লগইন হয়েছে।', 'Signed in successfully.');
      }
    } catch (err) {
      setPinError(formatAuthError(err, lang));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleGuardianPhoneRollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const throttleKey = 'annahda_guardian_throttle_v1';
    const maxAttempts = 5;
    const lockMs = 2 * 60_000;
    const readThrottle = (): { fails: number; lockUntil: number } => {
      try {
        const raw = localStorage.getItem(throttleKey);
        if (!raw) return { fails: 0, lockUntil: 0 };
        const parsed = JSON.parse(raw) as { fails?: number; lockUntil?: number };
        return {
          fails: Number(parsed.fails) || 0,
          lockUntil: Number(parsed.lockUntil) || 0,
        };
      } catch {
        return { fails: 0, lockUntil: 0 };
      }
    };
    const now = Date.now();
    const currentThrottle = readThrottle();
    if (currentThrottle.lockUntil > now) {
      const waitSec = Math.max(1, Math.ceil((currentThrottle.lockUntil - now) / 1000));
      const waitMin = Math.ceil(waitSec / 60);
      setPinError(
        lang === 'bn'
          ? `অনেকবার ভুল চেষ্টা হয়েছে। নিরাপত্তার জন্য ${formatNumber(waitMin, 'bn')} মিনিট (${formatNumber(waitSec, 'bn')} সেকেন্ড) পর আবার চেষ্টা করুন।`
          : `Too many failed attempts. Please wait ${waitSec}s before trying again.`
      );
      return;
    }

    setLoginBusy(true);
    setPinError(null);
    setAccessError(null);
    guardianSignInInFlightRef.current = true;
    try {
      const { uid, studentIds } = await signInGuardianWithPhoneRoll(
        workspace.id,
        guardianPhoneInput.trim(),
        guardianRollInput.trim(),
        guardianStudentNameInput.trim()
      );
      try {
        localStorage.removeItem(throttleKey);
      } catch {
        // ignore storage errors
      }
      // Immediately hydrate active guardian access before closing the modal so
      // guardians never flash onto the "access not active / ID verification" screen.
      const guardianAccess: AccessProfile = {
        uid,
        email: '',
        displayName: '',
        kind: 'guardian',
        portalRole: 'guardian',
        status: 'active',
        member: null,
        guardian: null,
        guardianLinks: [],
        studentIds,
        assignedClassIds: [],
        isAdmin: false,
        isStaff: false,
        isGuardian: true,
      };
      writeCachedAccess(workspace.id, uid, guardianAccess);
      setAccess(guardianAccess);
      setAccessLoading(false);
      setAccessError(null);
      finishLogin('সফলভাবে লগইন হয়েছে।', 'Signed in successfully.');
    } catch (err) {
      const prev = readThrottle();
      const baseFails = prev.lockUntil > 0 && prev.lockUntil <= Date.now() ? 0 : prev.fails;
      const nextFails = baseFails + 1;
      try {
        localStorage.setItem(
          throttleKey,
          JSON.stringify({
            fails: nextFails >= maxAttempts ? 0 : nextFails,
            lockUntil: nextFails >= maxAttempts ? Date.now() + lockMs : 0,
          })
        );
      } catch {
        // ignore storage errors
      }
      setPinError(
        nextFails >= maxAttempts
          ? lang === 'bn'
            ? 'পরপর ৫ বার ভুল তথ্য দেওয়া হয়েছে। নিরাপত্তার জন্য ২ মিনিট পর আবার চেষ্টা করুন।'
            : '5 consecutive failed attempts. Please try again in 2 minutes.'
          : err instanceof Error
            ? err.message
            : lang === 'bn'
              ? 'এই মোবাইল নম্বরটি অফিসে নিবন্ধিত পাওয়া যায়নি। আবার চেষ্টা করুন।'
              : 'This mobile number was not found. Please try again.'
      );
    } finally {
      guardianSignInInFlightRef.current = false;
      setLoginBusy(false);
    }
  };

  const handleGoogleVerifyUnlock = async () => {
    setGoogleUnlocking(true);
    setPinError(null);
    setResetSentMsg(null);
    try {
      const user = await signInWithGoogle();
      if (!user) return; // redirect flow; auth listener will resolve access
      if (authUser?.uid === user.uid && (!access || access.kind === 'none')) {
        setAccessRefreshNonce((n) => n + 1);
      }
      finishLogin('Google দিয়ে সফলভাবে লগইন হয়েছে।', 'Signed in with Google.');
    } catch (err) {
      setPinError(formatGoogleAuthError(err, lang));
    } finally {
      setGoogleUnlocking(false);
    }
  };

  const handlePasswordReset = async () => {
    const email = loginEmail.trim();
    if (!email) {
      setPinError(lang === 'bn' ? 'আগে আপনার ইমেইল লিখুন।' : 'Enter your email first.');
      return;
    }
    setResetBusy(true);
    setPinError(null);
    setResetSentMsg(null);
    try {
      await sendPasswordReset(email, lang);
      const msg =
        lang === 'bn'
          ? `${email}-এ পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্সে না পেলে Gmail-এর Spam বা Promotions ফোল্ডার দেখুন। মনে রাখবেন: শুধু ইমেইল আমন্ত্রণ থাকলে আগে নিচের "নতুন অ্যাকাউন্ট তৈরি করুন" থেকে রেজিস্টার অথবা অ্যাডমিনকে দিয়ে সরাসরি পাসওয়ার্ড তৈরি করাতে হবে; আর Google অ্যাকাউন্ট হলে সরাসরি "Google দিয়ে প্রবেশ করুন" ব্যবহার করুন।`
          : `Password reset link sent to ${email}. Check Inbox as well as Gmail Spam / Promotions folders. Note: if you only have an email invite, register via "Create a new account" or ask an admin to create your account directly; for Google sign-in accounts, use "Continue with Google".`;
      setResetSentMsg(msg);
      showToast(
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে (Spam/Promotions ফোল্ডারও দেখুন)।'
          : 'Password reset email sent (check Spam/Promotions too).'
      );
    } catch (err) {
      setPinError(formatAuthError(err, lang));
    } finally {
      setResetBusy(false);
    }
  };

  const handleLockSession = async () => {
    if (authUser && access && access.kind !== 'none') {
      await logWorkspaceActivity(workspace.id, {
        moduleKey: 'auth',
        locationBn: 'পোর্টাল সেশন',
        locationEn: 'Portal Session',
        actionType: 'logout',
        summaryBn: `${activeMember?.displayName || access.guardian?.displayName || (access.kind === 'guardian' ? 'অভিভাবক' : authUser.email || 'ব্যবহারকারী')} পোর্টাল থেকে লগআউট করেছেন`,
        summaryEn: `${activeMember?.displayName || access.guardian?.displayName || (access.kind === 'guardian' ? 'Guardian' : authUser.email || 'User')} signed out from portal`,
        scope: access.kind === 'guardian' ? 'self' : 'academic',
        actorUid: authUser.uid,
        actorName:
          activeMember?.displayName ||
          access.guardian?.displayName ||
          (access.kind === 'guardian' ? 'অভিভাবক' : authUser.displayName || authUser.email || 'ব্যবহারকারী'),
        actorEmail: authUser.email?.trim() || '',
        actorRole: access.kind,
        hijriOffsetDays,
      }).catch(() => undefined);
    }
    try {
      await signOutUser();
    } catch {
      // Auth listener still clears local access state below.
    }
    verifiedAccessKeyRef.current = null;
    verifyInFlightKeyRef.current = null;
    clearCachedAccess(workspace.id, authUser?.uid || '');
    setGuardianPhoneInput('');
    setGuardianRollInput('');
    setGuardianStudentNameInput('');
    setAccess(null);
    setAccessError(null);
    setPreviewRole(null);
    setActiveTab('overview');
    setNavHistory([]);
    showToast(lang === 'bn' ? 'সফলভাবে লগআউট হয়েছে।' : 'Signed out successfully.');
  };

  const handleMarkCommitSeen = (sha: string) => {
    markGithubCommitSeen(sha);
    setDismissedCommitSha(sha);
    setCommitInfo((cur) =>
      cur && cur.sha === sha ? { ...cur, hasNewerCommit: false } : cur
    );
  };

  const handleCheckGithubUpdate = async () => {
    if (!effectiveGithubRepo) {
      showToast(
        lang === 'bn'
          ? 'প্রথমে সেটিংসে আপনার GitHub রিপোজিটরি যুক্ত করুন'
          : 'Configure your GitHub repository in Settings first'
      );
      return;
    }
    setCheckingUpdate(true);
    try {
      const [info, webInfo, commit] = await Promise.all([
        checkGithubLatestRelease(effectiveGithubRepo),
        checkGithubPagesLiveVersion(effectiveGithubRepo),
        checkGithubLatestCommit(effectiveGithubRepo),
      ]);
      setReleaseInfo(info);
      if (webInfo) setLiveWebUpdate(webInfo);
      if (commit) setCommitInfo(commit);

      if (webInfo?.hasNewerWebBuild) {
        setDismissedWebEpoch(0);
        if (isRunningInsideBundledApk()) {
          await applyCleanWebUpdateAndReload(webInfo.pagesUrl);
          return;
        }
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          await reg?.update();
        }
        showToast(
          lang === 'bn'
            ? `নতুন ওয়েব আপডেট (v${webInfo.version}) পাওয়া গেছে — রিফ্রেশ করে নিন`
            : `New web update (v${webInfo.version}) ready — refresh to apply`
        );
      } else if (info?.hasNewerBuild) {
        setDismissedUpdateTag(null);
        showToast(
          lang === 'bn'
            ? `নতুন APK আপডেট v${info.version} পাওয়া গেছে!`
            : `New APK update v${info.version} available!`
        );
      } else if (commit?.hasNewerCommit) {
        setDismissedCommitSha('');
        showToast(
          lang === 'bn'
            ? `GitHub-এ নতুন কমিট (${commit.shortSha}) পাওয়া গেছে!`
            : `New GitHub commit (${commit.shortSha}) detected!`
        );
      } else if (!info && !webInfo && !commit) {
        showToast(
          lang === 'bn'
            ? 'আপডেট যাচাই করা যায়নি — ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন'
            : 'Could not check for updates — check your connection and try again'
        );
      } else {
        showToast(
          lang === 'bn'
            ? 'আপনার অ্যাপটি সর্বশেষ ভার্সনে আছে'
            : 'App is already up to date'
        );
      }
    } catch {
      showToast(
        lang === 'bn'
          ? 'আপডেট যাচাই করা যায়নি — ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন'
          : 'Could not check for updates — check your connection and try again'
      );
    } finally {
      setCheckingUpdate(false);
    }
  };

  const handleApplyLiveWebUpdate = async () => {
    try {
      localStorage.setItem('annahda_auto_sync_web', 'true');
      setAutoSyncEnabled(true);
    } catch {
      // ignore
    }
    await applyCleanWebUpdateAndReload(liveWebUpdate?.pagesUrl);
  };

  const openUnlockModal = (
    tab: 'guardian' | 'staff' | 'staff_pin' | 'admin_pin' | 'google' = 'guardian'
  ) => {
    setUnlockModalTab(tab === 'guardian' ? 'guardian' : 'staff');
    setLoginMode('sign_in');
    setPinError(null);
    setResetSentMsg(null);
    setPinModalOpen(true);
  };

  const verifyUnlockOrPrompt = (actionTitleBn: string) => {
    if (isEditorUnlocked) return true;
    openUnlockModal('staff');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} করার জন্য আপনার স্টাফ অ্যাকাউন্ট দিয়ে লগইন করুন`
        : 'Please sign in with your staff account to proceed'
    );
    return false;
  };

  const verifyAdminOrPrompt = (actionTitleBn: string) => {
    if (canAdmin) return true;
    openUnlockModal('staff');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} শুধুমাত্র অ্যাডমিন অ্যাকাউন্ট দিয়ে করা যাবে`
        : 'Admin account sign-in required'
    );
    return false;
  };

  const verifyAcademicLeaderOrPrompt = (actionTitleBn: string) => {
    if (canAdmin || portalRole === 'head_teacher') return true;
    openUnlockModal('staff');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} শুধুমাত্র প্রধান শিক্ষক বা অ্যাডমিন অ্যাকাউন্ট দিয়ে করা যাবে`
        : 'Head Teacher or Admin account sign-in required'
    );
    return false;
  };

  // allowedTabsForRole & tab guard moved above splash early-return

  const allNavItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: t.navOverview, icon: LayoutDashboard },
    { id: 'routine', label: t.navRoutine, icon: Calendar, count: routines.length > 0 ? routines.length : undefined },
    { id: 'holidays', label: t.navHolidays, icon: CalendarDays, count: holidays.length > 0 ? holidays.length : undefined },
    { id: 'fees', label: displayRole === 'guardian' ? (lang === 'bn' ? 'বেতন ও রসিদ' : 'Fees & Receipts') : t.navFees, icon: Banknote },
    { id: 'accounts', label: lang === 'bn' ? 'আয়-ব্যয়' : 'Income & Expense', icon: Scale },
    { id: 'reports', label: lang === 'bn' ? 'রসিদ ও রিপোর্ট' : 'Receipts & Report', icon: FileText },
    {
      id: 'daily_log',
      label:
        displayRole === 'class_teacher' || displayRole === 'subject_teacher'
          ? lang === 'bn'
            ? 'অ্যাক্টিভিটি লগ'
            : 'Activity Log'
          : lang === 'bn'
            ? 'অ্যাক্টিভিটি ও দৈনিক লগ'
            : 'Activity & Daily Log',
      icon: Clock,
    },
    { id: 'classes', label: t.navClasses, icon: GraduationCap },
    {
      id: 'students',
      label: t.navStudents,
      icon: Users,
      count: activeStudents.length,
    },
    { id: 'missing_docs', label: t.navMissing, icon: FileWarning, count: missingDocsCount },
    { id: 'results', label: displayRole === 'guardian' ? (lang === 'bn' ? 'ফলাফল ও রিপোর্ট কার্ড' : 'Results & Report Card') : t.navResults, icon: Award },
    {
      id: 'messages',
      label: lang === 'bn' ? 'অভিভাবক বার্তা' : 'Guardian Messages',
      icon: Mail,
      count: unreadMessageCount > 0 ? unreadMessageCount : undefined,
    },
    {
      id: 'settings',
      label: t.navSettings,
      icon: Settings,
      count: (() => {
        const pendingReqCount = accessRequests.filter((r) => r.status === 'pending').length;
        return effectiveCanAdmin && pendingReqCount > 0 ? pendingReqCount : undefined;
      })(),
    },
  ];

  const navItems = allNavItems.filter((item) => allowedTabsForRole.includes(item.id));
  const roleMeta = getPortalRoleMeta(portalRole, lang);
  const displayRoleMeta = getPortalRoleMeta(displayRole, lang);

  const activeNavTitle = navItems.find((n) => n.id === activeTab)?.label || t.navOverview;

  const navigateTo = (
    nextTab: ActiveTab,
    opts?: {
      classId?: string;
      missingDocId?: string;
      resetFilters?: boolean;
      settingsSec?: SettingsSection;
    }
  ) => {
    if (!allowedTabsForRole.includes(nextTab)) {
      showToast(lang === 'bn' ? 'এই পেজ এই রোলের জন্য নয়' : 'This page is not available for this role');
      return;
    }
    const sameSpot =
      nextTab === activeTab &&
      (opts?.classId === undefined || opts.classId === filterClassId) &&
      (opts?.missingDocId === undefined || opts.missingDocId === filterMissingDocId);

    const currentScrollY = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
    lastTabScrollRef.current.set(activeTab, currentScrollY);

    if (!sameSpot) {
      const entryId = navHistorySeqRef.current++;
      const originEl = getLastInteractionElement();
      if (originEl) {
        originElMapRef.current.set(entryId, originEl);
      }
      setNavHistory((prev) => {
        const nextList: Array<NavHistoryEntry<ActiveTab, SettingsSection>> = [
          ...prev.slice(-19),
          {
            id: entryId,
            tab: activeTab,
            filterClassId,
            filterMissingDocId,
            settingsSection,
            scrollY: currentScrollY,
            ts: Date.now(),
          },
        ];
        const keptIds = new Set(nextList.map((item) => item.id));
        originElMapRef.current.forEach((_el, key) => {
          if (!keptIds.has(key)) originElMapRef.current.delete(key);
        });
        return nextList;
      });
      try {
        window.history.pushState(
          { annahdaGuard: true, annahdaNav: true, tag: nextTab, ts: Date.now() },
          ''
        );
      } catch {
        // ignore history error
      }
    }

    if (opts?.classId !== undefined) setFilterClassId(opts.classId);
    if (opts?.missingDocId !== undefined) setFilterMissingDocId(opts.missingDocId);
    if (opts?.resetFilters) setFilterResetNonce((n) => n + 1);
    if (opts?.settingsSec !== undefined) {
      setSettingsSection(opts.settingsSec);
      setSettingsSectionNonce((n) => n + 1);
    }
    setActiveTab(nextTab);
    suppressHashChangeRef.current = true;
    try {
      window.history.replaceState(window.history.state, '', `#/${nextTab}`);
    } catch {
      /* ignore */
    }
    window.setTimeout(() => {
      suppressHashChangeRef.current = false;
    }, 0);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleEnableNotificationsAndStorage = async () => {
    setEnablingNotifyStorage(true);
    try {
      const perm = await requestNotificationAccess();
      setNotificationPermission(perm);

      const snap = await requestPersistentStorage(lang);
      setStorageHealth(snap);

      if (perm === 'granted') {
        const nextPrefs = { ...notificationPrefs, enabled: true };
        saveNotificationPrefs(nextPrefs);
        setNotificationPrefs(nextPrefs);
        await sendDeviceNotification(
          lang === 'bn'
            ? 'আন-নাহদা মাদ্রাসা — অ্যালার্ট সক্রিয়'
            : 'An-Nahda Madrasa — Alerts Active',
          lang === 'bn'
            ? `নোটিফিকেশন এবং স্থায়ী অফলাইন স্টোরেজ (${snap.usageLabel}) সফলভাবে চালু হয়েছে।`
            : `Notifications and offline storage guard (${snap.usageLabel}) enabled.`,
          { force: true }
        );
        showToast(
          lang === 'bn'
            ? 'নোটিফিকেশন ও অফলাইন স্টোরেজ সুরক্ষা সক্রিয় হয়েছে'
            : 'Notifications & storage protection enabled'
        );
      } else {
        const nextPrefs = { ...notificationPrefs, enabled: false };
        saveNotificationPrefs(nextPrefs);
        setNotificationPrefs(nextPrefs);
        if (perm === 'denied') {
          showToast(
            lang === 'bn'
              ? 'চালু হয়নি: ব্রাউজার বা ফোনের সেটিংসে Notification বন্ধ (Blocked) করা আছে। সাইট সেটিংসে Allow করে আবার চেষ্টা করুন।'
              : 'Not enabled: Notifications are blocked in browser/device settings. Please allow them and retry.'
          );
        } else if (perm === 'unsupported') {
          showToast(
            lang === 'bn'
              ? 'চালু হয়নি: এই ব্রাউজার বা ডিভাইসে ডিভাইস নোটিফিকেশন সমর্থিত নয় (অ্যাপ ইনস্টল করে বা Chrome ব্যবহার করে চেষ্টা করুন)।'
              : 'Not enabled: Device notifications are not supported in this browser.'
          );
        } else {
          showToast(
            lang === 'bn'
              ? 'চালু হয়নি: অনুমতির পপআপে Allow চাপুন।'
              : 'Not enabled: Please tap Allow on the permission prompt.'
          );
        }
      }
    } finally {
      setEnablingNotifyStorage(false);
    }
  };

  const handleTestNotification = async () => {
    const sent = await sendDeviceNotification(
      lang === 'bn'
        ? 'আন-নাহদা পোর্টাল — টেস্ট নোটিফিকেশন'
        : 'An-Nahda Portal — Test Notification',
      lang === 'bn'
        ? 'সিস্টেম নোটিফিকেশন ও ব্যাকআপ অ্যালার্ট সঠিকভাবে কাজ করছে।'
        : 'System & storage alerts are working properly.',
      { force: true }
    );
    showToast(
      sent
        ? lang === 'bn'
          ? 'টেস্ট নোটিফিকেশন পাঠানো হয়েছে'
          : 'Test notification sent'
        : lang === 'bn'
          ? 'প্রথমে নোটিফিকেশন অনুমতি (Allow) চালু করুন'
          : 'Please allow notifications first'
    );
  };

  const handleUpdateNotificationPrefs = (next: NotificationPrefs) => {
    setNotificationPrefs(next);
    saveNotificationPrefs(next);
    showToast(
      lang === 'bn' ? 'নোটিফিকেশন সেটিংস সংরক্ষণ হয়েছে' : 'Notification preferences saved'
    );
  };

  const handleGlobalBack = (
    fromSystemBack = false,
    source: 'ui' | 'popstate' | 'capacitor' | 'native' = fromSystemBack ? 'popstate' : 'ui'
  ): boolean => {
    const ts = Date.now();
    if (fromSystemBack && ts - lastBackHandledAtRef.current < 120) {
      return true;
    }
    lastBackHandledAtRef.current = ts;
    const needsGuardRearm = source === 'popstate';

    const replaceHashSilently = (tab: ActiveTab) => {
      suppressHashChangeRef.current = true;
      try {
        window.history.replaceState(window.history.state, '', `#/${tab}`);
      } catch {
        /* ignore */
      }
      window.setTimeout(() => {
        suppressHashChangeRef.current = false;
      }, 0);
    };

    // 1. Always close the topmost open modal / printable document / drill-down / drawer first
    if (popTopBackLayer()) {
      if (needsGuardRearm) ensureBackHistoryGuard('layerUnwind');
      return true;
    }
    if (modalOpen) {
      setModalOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('modalUnwind');
      return true;
    }
    if (notificationsOpen) {
      setNotificationsOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('notifyUnwind');
      return true;
    }
    if (pinModalOpen) {
      setPinModalOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('pinUnwind');
      return true;
    }
    if (androidGuideOpen) {
      setAndroidGuideOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('guideUnwind');
      return true;
    }
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
      if (needsGuardRearm) ensureBackHistoryGuard('drawerUnwind');
      return true;
    }

    // 2. Step backward through visited sub-dashboards / tabs, restoring exact scroll position & trigger button
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      const originEl = originElMapRef.current.get(prev.id) || null;
      originElMapRef.current.delete(prev.id);
      setNavHistory((list) => list.slice(0, -1));
      setActiveTab(prev.tab);
      setFilterClassId(prev.filterClassId);
      setFilterMissingDocId(prev.filterMissingDocId);
      if (prev.settingsSection !== undefined) {
        setSettingsSection(prev.settingsSection);
      }
      replaceHashSilently(prev.tab);
      restoreScrollAndOrigin(prev.scrollY, originEl);
      if (needsGuardRearm) ensureBackHistoryGuard('tabStepBack');
      return true;
    }

    // 3. Always return to Main Dashboard ('overview') at its last remembered scroll position before ever exiting
    if (activeTab !== 'overview') {
      const overviewScrollY = lastTabScrollRef.current.get('overview') ?? 0;
      setActiveTab('overview');
      setFilterClassId('all');
      setFilterMissingDocId('all');
      replaceHashSilently('overview');
      restoreScrollAndOrigin(overviewScrollY, null);
      if (needsGuardRearm) ensureBackHistoryGuard('returnToOverview');
      return true;
    }

    // 4. Only on Main Dashboard ('overview') with no open modals/history: require 2nd Back press within 2.5s
    if (fromSystemBack) {
      if (ts <= exitConfirmUntilRef.current) {
        const capAppPlugin = (window as unknown as {
          Capacitor?: { Plugins?: { App?: { exitApp?: () => void } } };
        }).Capacitor?.Plugins?.App;
        if (capAppPlugin?.exitApp) {
          capAppPlugin.exitApp();
          return false;
        }
        if (source === 'native') {
          return false;
        }
        programmaticExitRef.current = true;
        window.history.go(-2);
        return false;
      }

      exitConfirmUntilRef.current = ts + 2500;
      if (needsGuardRearm) ensureBackHistoryGuard('overviewExitConfirm');
      showToast(
        lang === 'bn'
          ? 'অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন'
          : 'Press Back again to exit app'
      );
      return true;
    }
    return false;
  };

  handleBackRef.current = handleGlobalBack;

  const showGlobalBackButton =
    activeTab !== 'overview' || navHistory.length > 0 || backStackDepth > 0;

  const handleOpenAddModal = (classId?: string) => {
    if (!verifyUnlockOrPrompt('নতুন ভর্তি')) return;
    setEditingStudent(null);
    setModalDefaultClassId(classId || undefined);
    setModalOpen(true);
  };

  const handleOpenEditStudentModal = (stu: StudentAdmission) => {
    if (!verifyUnlockOrPrompt('শিক্ষার্থীর তথ্য এডিট')) return;
    setEditingStudent(stu);
    setModalDefaultClassId(undefined);
    setModalOpen(true);
  };

  const handleSaveStudent = async (
    payload: StudentFormPayload,
    existingId: string | null
  ) => {
    await withPendingWriteTracking(
      payload.nameBn ? `শিক্ষার্থী: ${payload.nameBn}` : 'শিক্ষার্থীর তথ্য সংরক্ষণ',
      payload.nameEn ? `Student: ${payload.nameEn}` : 'Save student record',
      () =>
        saveStudentAdmission(
          workspace.id,
          verifiedEmail || 'স্টাফ (অফিস)',
          existingId,
          payload,
          docTypes,
          hijriOffsetDays,
          {
            academicYear: workspace.academicYear,
            canEditSensitiveFields:
              portalRole === 'admin' || portalRole === 'head_teacher' || portalRole === 'moderator',
          }
        )
    );
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(
      lang === 'bn'
        ? isOnline
          ? 'শিক্ষার্থীর তথ্য ও রোল ক্লাউডে সংরক্ষণ হয়েছে'
          : 'শিক্ষার্থীর তথ্য ফোনে জমা হয়েছে — নেট এলেই অনলাইনে যাবে'
        : isOnline
          ? 'Student record & roll saved'
          : 'Student record queued offline — will sync when online'
    );
  };

  const handleDeleteStudent = async (studentId: string) => {
    if (!verifyUnlockOrPrompt('শিক্ষার্থী তালিকা থেকে মাইনাস')) return;
    const target = students.find((s) => s.id === studentId);
    if (target && editableClassIds && !editableClassIds.includes(target.classId)) {
      showToast(
        lang === 'bn'
          ? 'আপনার অনুমোদিত শ্রেণির শিক্ষার্থী ছাড়া অপসারণ করা যাবে না'
          : 'You can only remove students in your assigned classes'
      );
      return;
    }
    await archiveStudentAdmission(
      workspace.id,
      studentId,
      target?.classId,
      target
        ? {
            actorName: verifiedEmail || 'স্টাফ (অফিস)',
            hijriOffsetDays,
            studentName: target.nameBn,
            enrollmentStatus: 'archived',
            academicYear: workspace.academicYear,
          }
        : undefined
    );
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(
      lang === 'bn' ? 'শিক্ষার্থী আর্কাইভ হয়েছে; ইতিহাস সংরক্ষিত আছে' : 'Student archived; history preserved'
    );
  };

  const handleRemoveStudent = async (student: StudentAdmission, reasonBn?: string, enrollmentStatus: 'transferred' | 'dropped' | 'graduated' | 'archived' = 'transferred') => {
    if (!verifyUnlockOrPrompt('শিক্ষার্থী তালিকা থেকে মাইনাস')) return;
    if (editableClassIds && !editableClassIds.includes(student.classId)) {
      showToast(
        lang === 'bn'
          ? 'এই শ্রেণির শিক্ষার্থী তালিকা থেকে বাদ দেওয়ার অনুমতি নেই'
          : 'Permission denied for this class'
      );
      return;
    }
    await archiveStudentAdmission(workspace.id, student.id, student.classId, {
      actorName: verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      studentName: student.nameBn,
      reasonBn,
      enrollmentStatus,
      academicYear: workspace.academicYear,
    });
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(
      lang === 'bn'
        ? `${student.nameBn}-কে সক্রিয় তালিকা থেকে আর্কাইভ করা হয়েছে; ইতিহাস থাকবে`
        : `${student.nameBn} removed from active roster`,
      {
        label: lang === 'bn' ? 'ফিরিয়ে আনুন' : 'Undo',
        onUndo: async () => {
          await restoreStudentAdmission(workspace.id, student.id, {
            academicYear: workspace.academicYear,
          });
          refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
          showToast(
            lang === 'bn'
              ? `${student.nameBn}-কে আবার সক্রিয় তালিকায় ফিরিয়ে আনা হয়েছে`
              : `${student.nameBn} restored`
          );
        },
      }
    );
  };

  const handleRestoreStudent = async (student: StudentAdmission) => {
    if (!verifyAcademicLeaderOrPrompt('শিক্ষার্থী আবার সক্রিয় করা')) return;
    await restoreStudentAdmission(workspace.id, student.id, {
      academicYear: workspace.academicYear,
    });
    refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
    showToast(lang === 'bn' ? `${student.nameBn} আবার সক্রিয় হয়েছে` : `${student.nameBn} restored`);
  };

  const handlePromoteStudents = async (
    fromClass: AcademicClass,
    toClass: AcademicClass,
    items: Array<{ student: StudentAdmission; newRoll: number; markAsExisting: boolean }>
  ): Promise<number> => {
    if (!verifyUnlockOrPrompt('বার্ষিক শ্রেণি প্রোমোশন')) return 0;
    const count = await promoteStudentsToClass(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      fromClass,
      toClass,
      items,
      { academicYear: workspace.academicYear }
    );
    if (count > 0) {
      refreshCachedCollections('students', 'studentDirectory', 'enrollmentHistory', 'classes');
      showToast(
        lang === 'bn'
          ? `${fromClass.nameBn} থেকে ${formatNumber(count, 'bn')} জন শিক্ষার্থী ${toClass.nameBn}-তে উত্তীর্ণ হয়েছে`
          : `Promoted ${count} students from ${fromClass.nameEn} to ${toClass.nameEn}`
      );
    }
    return count;
  };

  const handleDownloadFullBackup = async (password?: string) => {
    try {
      await exportFullWorkspaceBackup({
      workspace,
      classes,
      docTypes,
      members,
      students,
      examSubjects,
      examResults,
      feePayments,
      routines,
      holidays,
      notices,
      dailyLogs,
        lang,
        onNotify: showToast,
        password: password || undefined,
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ব্যাকআপ তৈরি হয়নি');
      return;
    }
    setBackupHealthTick((n) => n + 1);
    setEmergencyBackupDismissed(false);
  };

  const handleDownloadV2Backup = () => {
    const json = buildV2BackupCompanionJson({
      workspaceId: workspace.id,
      examSchedules,
      guardianRequests,
      activityLogs,
    });
    const stamp = todayLocalDateKey();
    downloadTextFile({
      content: json,
      filename: `annahda-v2-backup-logs-${stamp}.json`,
      mimeType: 'application/json',
      lang,
      onNotify: showToast,
      prependUtf8Bom: false,
      successMessageBn: 'লগ ও ২.০০ ব্যাকআপ ফাইল (.json) ডাউনলোড সম্পন্ন হয়েছে',
      successMessageEn: 'Logs & v2.00 companion backup (.json) downloaded',
    });
  };

  const handleBackfillStudentDirectory = async (): Promise<number> => {
    if (!verifyAdminOrPrompt('শিক্ষকদের শিক্ষার্থী তালিকা তৈরি')) return 0;
    const count = await backfillStudentDirectory(workspace.id);
    const historyCount = await backfillEnrollmentHistory(workspace.id, workspace.academicYear);
    await rebuildGuardianAccess(workspace.id);
    void logWorkspaceActivity(workspace.id, {
      moduleKey: 'settings',
      locationBn: 'শিক্ষার্থী ডিরেক্টরি ও ইতিহাস সিঙ্ক',
      locationEn: 'Student Directory & History Sync',
      actionType: 'settings',
      summaryBn: `${formatNumber(count, 'bn')} জন শিক্ষার্থীর ডিরেক্টরি ও ${formatNumber(historyCount, 'bn')}টি ইতিহাস হালনাগাদ হয়েছে`,
      summaryEn: `Synced directory for ${count} students and ${historyCount} history records`,
      scope: 'system',
    });
    showToast(
      lang === 'bn'
        ? `${formatNumber(count, 'bn')} জন শিক্ষার্থীর নিরাপদ তালিকা ও ${formatNumber(historyCount, 'bn')}টি নতুন ইতিহাস তৈরি হয়েছে`
        : `Directory prepared for ${count} students; ${historyCount} history records created`
    );
    return count;
  };

  const handleRestoreFullBackup = async (backup: FullWorkspaceBackup): Promise<number> => {
    if (!verifyAdminOrPrompt('ব্যাকআপ থেকে ডেটা রিস্টোর')) return 0;
    const restoredCount = await restoreFullWorkspaceBackup(
      workspace.id,
      verifiedEmail || 'অ্যাডমিন',
      backup,
      {
        students: new Set(students.map((s) => s.id)),
        feePayments: new Set(feePayments.map((p) => p.id)),
        notices: new Set(notices.map((n) => n.id)),
        dailyLogs: new Set(dailyLogs.map((l) => l.id)),
      }
    );
    setBackupHealthTick((n) => n + 1);
    showToast(
      lang === 'bn'
        ? `ব্যাকআপ থেকে ${formatNumber(restoredCount, 'bn')}টি রেকর্ড পুনরুদ্ধার হয়েছে`
        : `Restored ${restoredCount} records from backup`
    );
    return restoredCount;
  };

  const handleToggleDoc = async (student: StudentAdmission, docId: string) => {
    if (!verifyUnlockOrPrompt('ডকুমেন্ট আপডেট')) return;
    await toggleStudentDocument(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      student,
      docId,
      docTypes,
      hijriOffsetDays
    );
    refreshCachedCollections('students', 'studentDirectory');
    showToast(
      lang === 'bn' ? 'ডকুমেন্ট অবস্থা আপডেট হয়েছে' : 'Document checklist updated'
    );
  };

  return (
    <div className={`relative min-h-[100dvh] w-full max-w-full overflow-x-clip flex flex-col lg:flex-row transition-colors duration-700 ${solar.shellBgClass} ${solar.surfaceClass}`}>
      <MadrasaBackdrop solar={solar} mode={ambiencePrefs.backdropMode} />
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Light/Solar Adaptive Left Sidebar matched to Madrasa Crest (#092C44 / #136F46 / #E5A913) */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-[100dvh] pb-safe w-64 border-r flex flex-col justify-between transition-all duration-300 lg:translate-x-0 ${
          solar.sidebarClass
        } ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
        <div className="h-1 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] shrink-0" />
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className={`px-4 py-4 border-b flex items-center justify-between gap-2.5 ${solar.headerDarkSurface ? 'border-[#1E3A54]' : 'border-slate-200'}`}>
            <div className="flex items-center gap-3 min-w-0">
              <div className={`w-10 h-10 rounded-xl border p-1.5 flex items-center justify-center shrink-0 ${solar.headerDarkSurface ? 'bg-[#071828] border-[#D4AF37]/45' : 'bg-[#092C44]/5 border-slate-200'}`}>
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt="An-Nahda Global Model Madrasa"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className={`font-display font-bold text-[13px] leading-snug truncate ${solar.headerDarkSurface ? 'text-white' : 'text-[#092C44]'}`}>
                  {madrasaTitle}
                </p>
                <p className={`text-xs font-mono-tabular font-semibold mt-0.5 ${solar.headerDarkSurface ? 'text-[#7CE5BA]' : 'text-[#136F46]'}`}>
                  {lang === 'bn'
                    ? `শিক্ষাবর্ষ ${formatNumber(workspace.academicYear, 'bn')}`
                    : `Session ${workspace.academicYear}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className={`lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg cursor-pointer ${solar.headerDarkSurface ? 'text-slate-300 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'}`}
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <nav className="p-2.5 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => navigateTo(item.id)}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full min-h-[44px] text-sm flex items-center justify-between px-3 py-2 rounded-xl transition-colors cursor-pointer active:scale-[0.99] border-l-[3px] ${
                    isActive
                      ? solar.headerDarkSurface
                        ? 'bg-[#136F46]/25 text-white font-bold border-[#E8C97A]'
                        : 'bg-[#092C44]/[0.07] text-[#092C44] font-bold border-[#136F46]'
                      : solar.headerDarkSurface
                        ? 'border-transparent text-slate-300 font-medium hover:bg-white/10 hover:text-white'
                        : 'border-transparent text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive
                          ? solar.headerDarkSurface
                            ? 'text-[#E8C97A]'
                            : 'text-[#092C44]'
                          : solar.headerDarkSurface
                            ? 'text-slate-400'
                            : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono-tabular text-xs ${
                        isActive
                          ? solar.headerDarkSurface
                            ? 'text-[#E8C97A] font-bold'
                            : 'text-[#092C44] font-bold'
                          : item.id === 'missing_docs' && item.count > 0
                            ? 'text-[#D97706] font-bold'
                            : solar.headerDarkSurface
                              ? 'text-slate-400'
                              : 'text-slate-400'
                      }`}
                    >
                      {formatNumber(item.count, lang)}
                    </span>
                  )}
                </button>
              );
            })}
            {displayRole !== 'viewer' && (
              <button
                type="button"
                onClick={() => { setMobileMenuOpen(false); setNotificationsOpen(true); }}
                className={`w-full min-h-[44px] text-sm flex items-center justify-between px-3 py-2 rounded-xl transition-colors cursor-pointer border-l-[3px] border-transparent ${solar.headerDarkSurface ? 'text-slate-300 font-medium hover:bg-white/10 hover:text-white' : 'text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900'}`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Bell className="w-4 h-4 shrink-0 text-slate-400" />
                  <span className="truncate">{lang === 'bn' ? 'নোটিফিকেশন ও স্টোরেজ' : 'Notifications & Storage'}</span>
                </span>
                {notificationAlerts.filter((a) => !dismissedAlertIds.includes(a.id)).length > 0 && (
                  <span className="font-mono-tabular text-xs font-bold text-red-600">
                    {formatNumber(notificationAlerts.filter((a) => !dismissedAlertIds.includes(a.id)).length, lang)}
                  </span>
                )}
              </button>
            )}
          </nav>
        </div>

        <div className={`p-3.5 border-t space-y-2.5 shrink-0 ${solar.headerDarkSurface ? 'border-[#1E3A54] bg-[#081523]' : 'border-slate-200 bg-slate-50/70'}`}>
          <div className={`min-w-0 p-3 rounded-xl border ${solar.headerDarkSurface ? 'bg-[#102235] border-[#213F5C]' : 'bg-white border-slate-200'}`}>
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                {bootResolving ? (
                  <RefreshCw className="w-3.5 h-3.5 text-slate-400 animate-spin shrink-0" />
                ) : displayRole !== 'viewer' ? (
                  <ShieldCheck className={`w-3.5 h-3.5 shrink-0 ${solar.headerDarkSurface ? 'text-[#7CE5BA]' : 'text-[#136F46]'}`} />
                ) : (
                  <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span className={`text-xs font-bold truncate ${solar.headerDarkSurface ? 'text-white' : 'text-slate-900'}`}>
                  {bootResolving
                    ? lang === 'bn'
                      ? 'লগইন যাচাই হচ্ছে...'
                      : 'Checking session...'
                    : displayRoleMeta.label}
                </span>
              </div>
              {!bootResolving && isPreviewingOtherRole && (
                <span className="text-xs font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
                  {lang === 'bn' ? 'প্রিভিউ' : 'Preview'}
                </span>
              )}
            </div>
            <p className={`text-xs leading-tight truncate ${solar.headerDarkSurface ? 'text-slate-300' : 'text-slate-500'}`}>
              {bootResolving
                ? lang === 'bn'
                  ? 'অনুগ্রহ করে একটু অপেক্ষা করুন'
                  : 'Please wait a moment'
                : isPreviewingOtherRole
                  ? displayRoleMeta.description
                  : activeMember?.displayName ||
                    verifiedEmail ||
                    (portalRole === 'guardian'
                      ? guardianStudents[0]?.guardianName || access?.guardian?.displayName || access?.guardian?.phone || ''
                      : roleMeta.description)}
            </p>
          </div>

          <div className="lg:hidden">
            <PWAInstallButton lang={lang} darkSurface={solar.headerDarkSurface} onNotify={showToast} />
          </div>

          {bootResolving ? (
            <div
              className={`w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-medium rounded-lg border ${
                solar.headerDarkSurface
                  ? 'text-slate-300 bg-[#102235] border-[#213F5C]'
                  : 'text-slate-500 bg-white border-slate-200'
              }`}
            >
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              <span>{lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Checking...'}</span>
            </div>
          ) : portalRole !== 'viewer' ? (
            <div className="space-y-1.5">
              {portalRole !== 'admin' && portalRole !== 'guardian' && (
                <button
                  type="button"
                  onClick={() => openUnlockModal('staff')}
                  className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-amber-100 border border-amber-300 rounded-lg hover:bg-amber-200 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অ্যাডমিন আনলক' : 'Admin Unlock'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleLockSession()}
                className={`w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold border rounded-lg transition-colors cursor-pointer ${
                  solar.headerDarkSurface
                    ? 'text-slate-100 bg-[#13293F] border-[#264768] hover:bg-[#193550]'
                    : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'লগআউট করুন' : 'Sign Out'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openUnlockModal('guardian')}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'পোর্টাল লগইন' : 'Portal Login'}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="relative flex-1 min-w-0 flex flex-col">
        {/* Clean Institutional Top Bar + Global Back Button + Solar Illumination & Clock Strip */}
        <header className={`no-print sticky top-0 z-30 backdrop-blur-sm border-b pt-safe transition-colors duration-500 ${solar.headerBarClass}`}>
          {/* Mobile: collision-free 2-zone top bar. Desktop (md+): true 3-column grid so centered crest never overlaps. */}
          <div className="px-3 sm:px-6 lg:px-8 py-2 flex items-center justify-between gap-2 md:grid md:grid-cols-[1fr_auto_1fr] md:gap-4">
            {/* Left Zone */}
            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 md:flex-initial">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className={`lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center -ml-1 rounded-xl shrink-0 cursor-pointer active:scale-95 transition-all ${
                  solar.headerDarkSurface
                    ? 'text-slate-200 hover:text-white hover:bg-white/10'
                    : 'text-slate-700 hover:text-[#092C44] hover:bg-slate-100'
                }`}
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {showGlobalBackButton ? (
                <button
                  type="button"
                  onClick={() => handleGlobalBack(false)}
                  className={`min-h-[36px] min-w-[36px] inline-flex items-center justify-center gap-1.5 px-2 md:px-2.5 py-1.5 text-xs font-bold border rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                    solar.headerDarkSurface
                      ? 'text-[#F3D98B] bg-white/10 border-[#D4AF37]/30 hover:bg-white/20'
                      : 'text-[#092C44] bg-[#092C44]/[0.06] border-[#092C44]/15 hover:bg-[#092C44]/12'
                  }`}
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go Back'}
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span className="hidden md:inline">{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                </button>
              ) : null}

              {/* Mobile Compact Brand (shown inside left zone so it NEVER overlaps anything) */}
              <button
                type="button"
                onClick={() => navigateTo('overview')}
                className="md:hidden flex items-center gap-2 min-w-0 cursor-pointer rounded-lg pr-1 active:opacity-80 transition-opacity"
                aria-label={madrasaTitle}
              >
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaTitle}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 object-contain shrink-0"
                />
                <span className={`font-display text-sm font-bold whitespace-nowrap truncate ${solar.headerDarkSurface ? 'text-white' : 'text-[#092C44]'}`}>
                  {lang === 'bn' ? 'আন-নাহদা' : 'An-Nahda'}
                </span>
              </button>

              {/* Desktop Active Page Title */}
              <div className="hidden md:block min-w-0">
                <p className={`font-display text-sm font-bold leading-tight whitespace-nowrap truncate ${solar.headerDarkSurface ? 'text-white' : 'text-[#092C44]'}`}>
                  {activeNavTitle}
                </p>
                {!showGlobalBackButton && (
                  <p className={`text-xs truncate leading-tight ${solar.headerDarkSurface ? 'text-slate-300' : 'text-slate-500'}`}>
                    {lang === 'bn'
                      ? `শিক্ষাবর্ষ ${formatNumber(workspace.academicYear, 'bn')}`
                      : `Session ${workspace.academicYear}`}
                  </p>
                )}
              </div>
            </div>

            {/* Desktop Center Prominent Madrasa Emblem & Name (dead-center in 3-col grid) */}
            <button
              type="button"
              onClick={() => navigateTo('overview')}
              className={`hidden md:flex items-center gap-2.5 min-w-0 justify-self-center cursor-pointer px-2 py-0.5 rounded-xl transition-colors ${solar.headerDarkSurface ? 'hover:bg-white/5' : 'hover:bg-slate-50'}`}
              aria-label={madrasaTitle}
            >
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={madrasaTitle}
                referrerPolicy="no-referrer"
                className="w-11 h-11 object-contain shrink-0 drop-shadow-sm"
              />
              <div className="text-left min-w-0">
                <span className={`block font-display text-base font-bold leading-tight whitespace-nowrap truncate max-w-[260px] lg:max-w-[320px] ${solar.headerDarkSurface ? 'text-white' : 'text-[#092C44]'}`}>
                  {madrasaTitle}
                </span>
                <span className={`block text-xs font-medium leading-tight whitespace-nowrap ${solar.headerDarkSurface ? 'text-[#7CE5BA]' : 'text-[#136F46]'}`}>
                  {lang === 'bn'
                    ? `শিক্ষাবর্ষ ${formatNumber(workspace.academicYear, 'bn')}`
                    : `Academic Year ${workspace.academicYear}`}
                </span>
              </div>
            </button>

            {/* Right Zone */}
            <div className="flex items-center justify-end gap-1.5 sm:gap-2 shrink-0 md:justify-self-end">
              {bootResolving ? (
                <span
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-medium rounded-xl border whitespace-nowrap shrink-0 ${
                    solar.headerDarkSurface
                      ? 'text-slate-200 bg-white/10 border-white/15'
                      : 'text-slate-600 bg-slate-100 border-slate-200'
                  }`}
                  aria-live="polite"
                >
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span className="hidden sm:inline">{lang === 'bn' ? 'যাচাই হচ্ছে...' : 'Checking...'}</span>
                </span>
              ) : portalRole !== 'viewer' ? (
                <button
                  type="button"
                  onClick={() => void handleLockSession()}
                  className={`min-h-[38px] min-w-[38px] inline-flex items-center justify-center gap-1.5 px-2 sm:px-3 py-1.5 text-xs font-semibold rounded-xl transition-all cursor-pointer whitespace-nowrap shrink-0 border active:scale-95 ${
                    isPreviewingOtherRole
                      ? 'text-amber-900 bg-amber-50 border-amber-300 hover:bg-amber-100'
                      : solar.headerDarkSurface
                        ? 'text-[#7CE5BA] bg-[#0B2D24] border-[#136F46]/60 hover:bg-[#0F3C30]'
                        : 'text-[#136F46] bg-emerald-50 border-[#136F46]/25 hover:bg-emerald-100'
                  }`}
                  title={lang === 'bn' ? 'লগআউট করতে চাপুন' : 'Click to sign out'}
                  aria-label={displayRoleMeta.shortLabel}
                >
                  <Unlock className={`w-4 h-4 ${isPreviewingOtherRole ? 'text-amber-700' : solar.headerDarkSurface ? 'text-[#7CE5BA]' : 'text-[#136F46]'}`} />
                  <span className="hidden lg:inline">
                    {isPreviewingOtherRole
                      ? `${displayRoleMeta.shortLabel} (${lang === 'bn' ? 'প্রিভিউ' : 'Preview'})`
                      : displayRoleMeta.shortLabel}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openUnlockModal('guardian')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-all cursor-pointer whitespace-nowrap shrink-0 active:scale-95"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#092C44]" />
                  <span>{lang === 'bn' ? 'লগইন' : 'Login'}</span>
                </button>
              )}
              <div className="hidden md:inline-flex">
                <PWAInstallButton lang={lang} compact darkSurface={solar.headerDarkSurface} onNotify={showToast} />
              </div>
              <GlobalSearch
                compact
                darkSurface={solar.headerDarkSurface}
                students={displayRole === 'guardian' ? effectiveGuardianStudents : students}
                classes={classes}
                routines={routines}
                notices={notices}
                holidays={holidays}
                allowedTabs={allowedTabsForRole}
                allowGuardianPhoneSearch={effectiveIsOfficeManager}
                lang={lang}
                onSelect={(result) => {
                  if (result.dayOfWeek) setRoutineDay(result.dayOfWeek);
                  if (result.kind === 'student' && result.studentId) {
                    setFocusedStudentId(result.studentId);
                  }
                  navigateTo(result.tab, { classId: result.classId });
                }}
              />
              <button
                type="button"
                onClick={toggleLang}
                className={`min-h-[42px] min-w-[42px] px-2.5 py-1.5 text-xs font-bold border rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer active:scale-95 ${
                  solar.headerDarkSurface
                    ? 'text-[#F3D98B] border-white/20 hover:bg-white/10'
                    : 'text-[#092C44] border-slate-200 hover:bg-slate-50'
                }`}
              >
                {lang === 'bn' ? 'EN' : 'বাং'}
              </button>
              {canManageStudents ? (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal()}
                  className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] border border-[#D4AF37]/40 rounded-xl hover:bg-[#0E3D5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{t.newAdmission}</span>
                </button>
              ) : displayRole === 'guardian' ? (
                <button
                  type="button"
                  onClick={() => navigateTo('fees')}
                  className="hidden md:inline-flex min-h-[38px] items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'বেতন ও রসিদ' : 'Fee Receipts'}</span>
                </button>
              ) : null}
            </div>
          </div>
        </header>

        {/* Scrollable page title (mobile) & live clock/date/dua strip — does NOT stay pinned while scrolling */}
        <div className={`no-print border-b transition-colors duration-500 ${solar.headerBarClass}`}>
          <div className={`md:hidden px-3 py-1 flex items-center justify-between gap-2 ${solar.headerDarkSurface ? 'bg-[#0D2134]' : 'bg-slate-50/90'}`}>
            <h1 className={`font-display text-sm font-bold whitespace-nowrap truncate ${solar.headerDarkSurface ? 'text-white' : 'text-[#092C44]'}`}>
              {activeNavTitle}
            </h1>
            {canManageStudents ? (
              <button
                type="button"
                onClick={() => handleOpenAddModal()}
                className="min-h-[28px] inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] shrink-0 cursor-pointer active:scale-95 transition-all"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নতুন ভর্তি' : 'Admit'}</span>
              </button>
            ) : (
              <span className={`text-xs font-medium whitespace-nowrap shrink-0 ${solar.headerDarkSurface ? 'text-slate-300' : 'text-slate-500'}`}>
                {lang === 'bn'
                  ? `শিক্ষাবর্ষ ${formatNumber(workspace.academicYear, 'bn')}`
                  : `Session ${workspace.academicYear}`}
              </span>
            )}
          </div>

          {/* Unified Official Madrasa Date, Solar Illumination, Clock & Arabic Dua Strip */}
          <div className={`px-3 sm:px-6 lg:px-8 py-1.5 transition-colors duration-700 ${solar.solarStripClass}`}>
            <LiveHeaderClock
              hijriOffsetDays={hijriOffsetDays}
              lang={lang}
              onClick={() => navigateTo('daily_log')}
            />
          </div>
        </div>

        <OfflineSyncNotice lang={lang} onRetrySync={handleManualSync} />

        {/* Active View Viewport */}
        <main className="flex-1 min-w-0 w-full max-w-7xl mx-auto p-3 sm:p-6 lg:p-8 pb-24 lg:pb-8 overflow-x-clip">
          {(usingPhoneCache || loadErrors.some((e) => e.code === 'resource-exhausted')) && (
            <div
              role="status"
              className="no-print mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm text-amber-950 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Database className="w-4 h-4 text-amber-700 shrink-0" />
                <span className="font-semibold">
                  {lang === 'bn'
                    ? 'ফোনে জমা তথ্য দেখানো হচ্ছে'
                    : 'Showing cached data saved on this device'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={handleManualSync}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-200/80 hover:bg-amber-300/80 text-amber-950 cursor-pointer"
                >
                  {lang === 'bn' ? 'নতুন তথ্য আনুন' : 'Refresh'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUsingPhoneCache(false);
                    setLoadErrors((prev) => prev.filter((e) => e.code !== 'resource-exhausted'));
                  }}
                  className="p-1 text-amber-700 hover:bg-amber-100 rounded-lg cursor-pointer"
                  aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
          {loadErrors.length > 0 && (() => {
            const otherErrors = loadErrors.filter((e) => e.code !== 'resource-exhausted');
            if (otherErrors.length === 0) return null;
            return (
              <div className="no-print mb-4 space-y-3">
                {otherErrors.length > 0 && (
                  <div
                    role="alert"
                    className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3.5 text-sm text-red-950 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2 min-w-0">
                        <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                        <div className="space-y-1 min-w-0">
                          <p className="font-bold">
                            {lang === 'bn'
                              ? `তথ্য লোড করতে সমস্যা হয়েছে (${formatNumber(otherErrors.length, 'bn')}টি অংশ)`
                              : `Some data failed to load (${otherErrors.length})`}
                          </p>
                          <ul className="space-y-1 text-xs text-red-900">
                            {otherErrors.slice(0, 4).map((item) => (
                              <li key={item.path} className="leading-relaxed">
                                <b>{item.title}:</b> {item.detail}{' '}
                                <span className="font-mono-tabular text-[11px] text-red-700/90">
                                  [{item.code}]
                                </span>
                              </li>
                            ))}
                            {otherErrors.length > 4 && (
                              <li className="font-medium">
                                {lang === 'bn'
                                  ? `আরও ${formatNumber(otherErrors.length - 4, 'bn')}টি ত্রুটি রয়েছে।`
                                  : `${otherErrors.length - 4} more error(s).`}
                              </li>
                            )}
                          </ul>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setLoadErrors((prev) => prev.filter((e) => e.code === 'resource-exhausted'))}
                        className="p-1 text-red-600 hover:bg-red-100 rounded-lg cursor-pointer shrink-0"
                        aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2 pl-6">
                      <button
                        type="button"
                        onClick={() => {
                          quotaExhaustedUntilRef.current = 0;
                          setLoadErrors([]);
                          setListenerRetryNonce((n) => n + 1);
                          if (authUser && (!access || access.kind === 'none')) {
                            setAccessRefreshNonce((n) => n + 1);
                          }
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry loading'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
          {portalRole === 'guardian' && unreadMessageCount > 0 && activeTab !== 'messages' && (
            <button
              type="button"
              onClick={() => navigateTo('messages')}
              className="no-print mb-4 w-full text-left rounded-2xl border border-sky-300 bg-sky-50 px-4 py-3 text-base text-sky-950 cursor-pointer hover:bg-sky-100"
              role="status"
            >
              <b>
                {lang === 'bn'
                  ? `মাদ্রাসা থেকে ${formatNumber(unreadMessageCount, 'bn')}টি নতুন বার্তা এসেছে।`
                  : `${unreadMessageCount} new message(s) from the madrasa.`}
              </b>{' '}
              {lang === 'bn' ? 'পড়তে এখানে চাপ দিন।' : 'Tap to read.'}
            </button>
          )}
          {authUser && !accessLoading && (!access || access.kind === 'none') && authUser.isAnonymous && (
            <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/30 rounded-2xl px-4 py-4 text-sm text-[#092C44] space-y-3">
              <div>
                <p className="font-bold text-base">
                  {lang === 'bn'
                    ? 'অভিভাবক হিসেবে প্রবেশ করতে মোবাইল নম্বর দিন'
                    : 'Enter your mobile number to access the guardian portal'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-slate-700">
                  {lang === 'bn'
                    ? 'কোনো আইডি যাচাই, ইমেইল বা পাসওয়ার্ড লাগবে না — শুধু অফিসে নিবন্ধিত ১১ সংখ্যার মোবাইল নম্বর দিলেই আপনার সন্তানের তথ্য দেখতে পারবেন।'
                    : 'No ID verification, email, or password is required — just enter your registered 11-digit mobile number.'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => openUnlockModal('guardian')}
                  className="min-h-[42px] px-4 py-2 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] cursor-pointer"
                >
                  {lang === 'bn' ? 'মোবাইল নম্বর দিয়ে লগইন' : 'Sign in with mobile number'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLockSession()}
                  className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  {lang === 'bn' ? 'ফিরে যান' : 'Back'}
                </button>
              </div>
            </div>
          )}
          {authUser && !accessLoading && !access && accessError && !authUser.isAnonymous && (
            <div className="no-print mb-4 bg-sky-50 border border-sky-300 rounded-2xl px-4 py-4 text-sm text-sky-950 space-y-2.5">
              <div>
                <p className="font-bold text-base">
                  {lang === 'bn' ? 'সংযোগের কারণে লগইন যাচাই সম্পন্ন হয়নি' : 'Could not verify login due to connection'}
                </p>
                <p className="mt-1 leading-relaxed text-xs sm:text-sm">{accessError}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    verifiedAccessKeyRef.current = null;
                    setAccessError(null);
                    setAccessRefreshNonce((n) => n + 1);
                  }}
                  className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0D3C5E] cursor-pointer"
                >
                  {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Try again'}
                </button>
                <button
                  type="button"
                  onClick={() => void handleLockSession()}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  {lang === 'bn' ? 'লগআউট' : 'Sign out'}
                </button>
              </div>
            </div>
          )}
          {authUser && !accessLoading && access?.kind === 'none' && !authUser.isAnonymous && (
            <div className="no-print mb-4 bg-amber-50 border border-amber-300 rounded-2xl px-4 py-4 text-sm text-amber-950 space-y-2.5">
              <div>
                <p className="font-bold text-base">{lang === 'bn' ? 'আপনার অনুমতি এখনো চালু হয়নি' : 'Your access is not active yet'}</p>
                <p className="mt-1 leading-relaxed">{accessError || (lang === 'bn' ? 'নিচ থেকে অ্যাডমিনের কাছে অনুমোদনের অনুরোধ পাঠান — অ্যাডমিন ১ ক্লিকে চালু করে দিলেই আপনার পর্দা খুলবে (ইমেইল ভেরিফিকেশনের অপেক্ষা করতে হবে না)।' : 'Send an approval request below — once the admin approves in 1 tap, your dashboard opens immediately.')}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2 bg-white/80 border border-amber-200 rounded-xl p-2.5">
                <select
                  value={requestRoleChoice}
                  onChange={(e) => setRequestRoleChoice(e.target.value as StaffRole)}
                  aria-label={lang === 'bn' ? 'কাঙ্ক্ষিত দায়িত্ব' : 'Requested role'}
                  className="min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
                >
                  <option value="teacher">{lang === 'bn' ? 'বিষয় শিক্ষক হিসেবে অনুরোধ' : 'Request Subject Teacher'}</option>
                  <option value="class_teacher">{lang === 'bn' ? 'শ্রেণি শিক্ষক হিসেবে অনুরোধ' : 'Request Class Teacher'}</option>
                  <option value="head_teacher">{lang === 'bn' ? 'প্রধান শিক্ষক হিসেবে অনুরোধ' : 'Request Head Teacher'}</option>
                  <option value="moderator">{lang === 'bn' ? 'অ্যাকাউন্ট্যান্ট হিসেবে অনুরোধ' : 'Request Accountant'}</option>
                  <option value="admin">{lang === 'bn' ? 'অ্যাডমিন হিসেবে অনুরোধ' : 'Request Admin'}</option>
                </select>
                <button
                  type="button"
                  disabled={requestBusy}
                  onClick={async () => {
                    setRequestBusy(true);
                    setRequestSentMsg(null);
                    try {
                      await submitStaffAccessRequest(workspace.id, authUser, {
                        displayName: authUser.displayName || loginName.trim(),
                        requestedRole: requestRoleChoice,
                      });
                      setRequestSentMsg(
                        lang === 'bn'
                          ? 'অনুরোধ পাঠানো হয়েছে! অ্যাডমিনকে সেটিংস থেকে অনুমোদন দিতে বলুন, তারপর "আবার যাচাই করুন" চাপুন।'
                          : 'Request sent! Ask the admin to approve it in Settings, then tap Recheck access.'
                      );
                    } catch (err) {
                      setAccessError(err instanceof Error ? err.message : formatAuthError(err, lang));
                    } finally {
                      setRequestBusy(false);
                    }
                  }}
                  className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
                >
                  {requestBusy
                    ? lang === 'bn' ? 'পাঠানো হচ্ছে…' : 'Sending…'
                    : lang === 'bn' ? '📩 অ্যাডমিনের অনুমোদন চান' : '📩 Request Admin Approval'}
                </button>
              </div>
              {requestSentMsg && (
                <p className="text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2" role="status">
                  {requestSentMsg}
                </p>
              )}
              {verificationMsg && (
                <p className="text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
                  {verificationMsg}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  disabled={accessLoading}
                  onClick={async () => {
                    await reloadCurrentUser().catch(() => null);
                    await authUser.getIdToken(true).catch(() => null);
                    setAccessRefreshNonce((n) => n + 1);
                  }}
                  className="min-h-[40px] px-3.5 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer disabled:opacity-60"
                >
                  {accessLoading
                    ? lang === 'bn' ? '⏳ যাচাই হচ্ছে…' : '⏳ Checking…'
                    : lang === 'bn' ? '🔄 আবার যাচাই করুন' : '🔄 Recheck access'}
                </button>
                {!authUser.emailVerified && (
                  <>
                    <button
                      type="button"
                      disabled={verificationBusy}
                      onClick={async () => {
                        setVerificationBusy(true);
                        setVerificationMsg(null);
                        try {
                          await sendEmailVerificationToCurrentUser(lang);
                          setVerificationMsg(
                            lang === 'bn'
                              ? 'যাচাই ইমেইল পাঠানো হয়েছে — ইনবক্স বা Gmail-এর Spam/Promotions ফোল্ডার দেখে লিংকে ক্লিক করুন।'
                              : 'Verification email sent — check Inbox or Spam/Promotions and click the link.'
                          );
                        } catch (err) {
                          setAccessError(formatAuthError(err, lang));
                        } finally {
                          setVerificationBusy(false);
                        }
                      }}
                      className="min-h-[40px] px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-amber-300 rounded-xl hover:bg-amber-100 cursor-pointer disabled:opacity-60"
                    >
                      {lang === 'bn' ? 'যাচাই ইমেইল পাঠান' : 'Resend verification'}
                    </button>
                    <button
                      type="button"
                      disabled={verificationBusy}
                      onClick={async () => {
                        setVerificationBusy(true);
                        try {
                          await reloadCurrentUser();
                          setAccessRefreshNonce((n) => n + 1);
                        } finally {
                          setVerificationBusy(false);
                        }
                      }}
                      className="min-h-[40px] px-3 py-2 text-xs font-semibold text-[#136F46] bg-white border border-emerald-300 rounded-xl hover:bg-emerald-50 cursor-pointer disabled:opacity-60"
                    >
                      {lang === 'bn' ? 'ভেরিফাই হয়েছে' : 'I verified'}
                    </button>
                  </>
                )}
                <button type="button" onClick={() => void handleLockSession()} className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl cursor-pointer">{lang === 'bn' ? 'লগআউট করুন' : 'Sign out'}</button>
              </div>
              <details className="text-xs text-amber-900/80">
                <summary className="cursor-pointer font-semibold">{lang === 'bn' ? 'প্রযুক্তিগত আইডি (সাধারণত লাগে না)' : 'Technical ID (usually not needed)'}</summary>
                <p className="mt-1 break-all"><b>{authUser.uid}</b>{authUser.email ? ` · ${authUser.email}` : ''}</p>
              </details>
            </div>
          )}
          {postUpdatedVersion && (
            <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/40 rounded-xl px-4 py-3 flex items-center justify-between gap-3 animate-crest-fade-up">
              <div className="flex items-center gap-2.5 text-xs text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-[#136F46] shrink-0" />
                <p className="font-semibold">
                  {lang === 'bn'
                    ? `সফলভাবে নতুন ওয়েব সংস্করণে (Web v${postUpdatedVersion}) আপডেট সম্পন্ন হয়েছে — সকল ডেটা সুরক্ষিত আছে।`
                    : `Successfully updated to Web version v${postUpdatedVersion} — all your data is intact.`}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPostUpdatedVersion(null)}
                className="p-1 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer shrink-0"
                aria-label="Dismiss update confirmation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {liveWebUpdate?.hasNewerWebBuild &&
            dismissedWebEpoch !== liveWebUpdate.buildEpoch &&
            !(isNativeAndroidApp() && releaseInfo?.hasNewerBuild) && (
            <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-900">
                <p className="font-bold text-[#136F46]">
                  {lang === 'bn'
                    ? `নতুন ওয়েব আপডেট (Web v${liveWebUpdate.version}) পাওয়া গেছে!`
                    : `New Live GitHub Update (v${liveWebUpdate.version}) is available!`}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {lang === 'bn'
                    ? 'কোনো প্যাকেজ কনফ্লিক্ট বা আলাদা APK ইনস্টল ছাড়াই সরাসরি নতুন ফিচার চালু করতে রিফ্রেশ করুন।'
                    : 'Tap below to apply the latest update immediately without reinstalling any APK.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleApplyLiveWebUpdate()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অটো-সিঙ্ক ও আপডেট করুন' : 'Sync & Update Now'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDismissedWebEpoch(liveWebUpdate.buildEpoch)}
                  className="p-1.5 text-slate-500 hover:bg-emerald-100 rounded-lg cursor-pointer"
                  aria-label="Dismiss web update"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {isNativeAndroidApp() &&
            releaseInfo?.hasNewerBuild &&
            dismissedUpdateTag !== releaseInfo.tagName && (
            <div className="no-print mb-4 bg-white border border-[#092C44]/20 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs" role="status">
              <div className="text-xs text-slate-900">
                <p className="font-bold text-[#092C44]">
                  {lang === 'bn'
                    ? `Android অ্যাপের নতুন আপডেট (APK v${releaseInfo.version}) এসেছে!`
                    : `A new Android app update (APK v${releaseInfo.version}) is available!`}
                </p>
                <p className="text-xs text-slate-600 mt-0.5">
                  {lang === 'bn'
                    ? 'বাটনে চাপ দিয়ে নতুন APK ডাউনলোড করে ইনস্টল করুন। আগের অ্যাপ মুছতে হবে না, তথ্য ঠিক থাকবে।'
                    : 'Tap the button to download and install the new APK over this app. Your data stays intact.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={OFFICIAL_APK_DOWNLOAD_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => {
                    e.preventDefault();
                    void triggerOfficialApkDownload(lang, showToast);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'আপডেট ডাউনলোড করুন' : 'Download update'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setDismissedUpdateTag(releaseInfo.tagName)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                  aria-label="Dismiss update banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {backupHealth.isEmergencyDue &&
            !emergencyBackupDismissed &&
            !dataLoading &&
            canAdmin && (
            <div className="no-print mb-4 bg-red-50 border border-red-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-red-950">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-red-900">
                    {lang === 'bn'
                      ? 'জরুরি ব্যাকআপ সতর্কতা (Emergency Data Backup)'
                      : 'Emergency Data Backup Alert'}
                  </p>
                  <p className="text-xs text-red-800 mt-0.5">
                    {backupHealth.lastBackupAt === null
                      ? lang === 'bn'
                        ? `আপনার মাদ্রাসার ${formatNumber(activeStudents.length, 'bn')} জন শিক্ষার্থীর তথ্য ও বেতন রসিদের কোনো পূর্ণ ব্যাকআপ এখনো নেওয়া হয়নি। এখনই ১ ক্লিকে নিরাপদ কপি ডাউনলোড করুন।`
                        : `No full backup has been downloaded yet for your ${activeStudents.length} students. Save a backup copy now.`
                      : lang === 'bn'
                        ? `সর্বশেষ পূর্ণ ডেটা ব্যাকআপ নেওয়া হয়েছিল ${formatNumber(backupHealth.daysSinceBackup ?? 7, 'bn')} দিন আগে! ডেটা সুরক্ষায় এখনই নতুন ব্যাকআপ ডাউনলোড করে রাখুন।`
                        : `Last full backup was ${backupHealth.daysSinceBackup ?? 7} days ago. Download a fresh backup now.`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => void handleDownloadFullBackup()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
                >
                  <Database className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'এখনই সম্পূর্ণ ব্যাকআপ নিন' : 'Backup Now (.json)'}</span>
                </button>
                {canAdmin && (
                  <button
                    type="button"
                    onClick={() => navigateTo('settings', { settingsSec: 'general' })}
                    className="px-3 py-2 text-xs font-semibold text-red-900 bg-white border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                  >
                    {lang === 'bn' ? 'রিস্টোর' : 'Restore'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    try {
                      localStorage.setItem(
                        'annahda_backup_banner_dismissed_until',
                        String(Date.now() + 7 * 24 * 60 * 60 * 1000)
                      );
                    } catch {
                      // ignore storage restrictions
                    }
                    setEmergencyBackupDismissed(true);
                  }}
                  className="p-1.5 text-red-500 hover:bg-red-100 rounded-lg cursor-pointer"
                  aria-label="Dismiss backup alert"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          <Suspense
            fallback={
              <div
                role="status"
                aria-live="polite"
                className="min-h-[200px] rounded-2xl border border-slate-200 bg-white p-6 flex items-center justify-center gap-3 text-sm font-medium text-slate-600"
              >
                <RefreshCw className="w-4 h-4 animate-spin text-[#092C44]" />
                <span>{lang === 'bn' ? 'পর্দা প্রস্তুত হচ্ছে…' : 'Preparing view…'}</span>
              </div>
            }
          >
          <div key={activeTab} className="crest-tab-enter">
          {dataLoading || bootResolving ? (
            <MadrasaLoader
              variant="skeleton"
              lang={lang}
              messageBn={workspace.madrasaNameBn || 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা'}
              messageEn={workspace.madrasaNameEn || 'An-Nahda Global Model Madrasa'}
              subtextBn={bootResolving ? 'ব্যবহারকারীর অনুমতি যাচাই হচ্ছে...' : 'ফোনে জমা তথ্য ও সর্বশেষ রেকর্ড প্রস্তুত হচ্ছে...'}
              subtextEn={bootResolving ? 'Checking account access...' : 'Preparing cached and latest records...'}
            />
          ) : activeTab === 'overview' || activeTab === 'classes' ? (
            <>
              {activeTab === 'overview' && ambiencePrefs.showWisdomBanner && (
                <MadrasaWisdomBanner solar={solar} lang={lang} />
              )}
              <OverviewAndClassesView
                mode={activeTab}
                portalRole={displayRole}
                isPreviewMode={isPreviewingOtherRole}
                activeMember={activeMember}
                verifiedEmail={verifiedEmail}
              madrasaNameBn={workspace.madrasaNameBn}
              madrasaNameEn={workspace.madrasaNameEn}
              academicYear={workspace.academicYear}
              classes={classes}
              docTypes={docTypes}
              students={students}
              enrollmentHistory={enrollmentHistory}
              guardianStudents={guardianStudents}
              feePayments={feePayments}
              accountEntries={accountEntries}
              examSubjects={examSubjects}
              examResults={examResults}
              guardianMessages={guardianMessages}
              dailyLogs={dailyLogs}
              activityLogs={activityLogs}
              routines={routines}
              holidays={holidays}
              notices={notices}
              hijriOffsetDays={hijriOffsetDays}
              canEditClasses={
                displayRole === 'admin' ||
                displayRole === 'head_teacher' ||
                displayRole === 'moderator'
              }
              editableClassIds={studentEntryClassIds}
              lang={lang}
              onSelectClassForStudents={(classId, onlyMissing, missingDocId) => {
                navigateTo(onlyMissing ? 'missing_docs' : 'students', {
                  classId,
                  missingDocId: missingDocId || 'all',
                  resetFilters: true,
                });
              }}
              onOpenClassesTab={() => navigateTo('classes')}
              onOpenDailyLog={() => navigateTo('daily_log')}
              onOpenRoutineTab={() => navigateTo('routine')}
              onOpenHolidaysTab={() => navigateTo('holidays')}
              onOpenResultsTab={(classId) => navigateTo('results', classId ? { classId } : undefined)}
              onQuickAddStudent={(classId) => handleOpenAddModal(classId)}
              onSaveBatchExistingStudents={async (
                cls: AcademicClass,
                rows: BatchExistingStudentInput[]
              ) => {
                if (!verifyUnlockOrPrompt('পূর্ববর্তী শিক্ষার্থী যুক্ত')) return 0;
                const inClass = students.filter((s) => s.classId === cls.id);
                const created = await saveBatchExistingStudents(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)',
                  cls,
                  inClass,
                  rows,
                  hijriOffsetDays,
                  { academicYear: workspace.academicYear }
                );
                if (created > 0) {
                  showToast(
                    lang === 'bn'
                      ? `${formatNumber(created, 'bn')} জন পূর্ববর্তী শিক্ষার্থীর পূর্ণ তথ্য সংরক্ষণ হয়েছে`
                      : `Saved ${created} verified continuing students`
                  );
                }
                return created;
              }}
              onPromoteStudents={handlePromoteStudents}
              onOpenAndroidGuide={() => setAndroidGuideOpen(true)}
              onOpenFeesTab={() => navigateTo('fees')}
              onOpenAccountsTab={() => navigateTo('accounts')}
              onOpenReportsTab={() => navigateTo('reports')}
              onOpenMessagesTab={() => navigateTo('messages')}
              onOpenSettingsTab={() => navigateTo('settings', { settingsSec: 'general' })}
              onOpenApprovalsTab={() => navigateTo('settings', { settingsSec: 'roles' })}
              pendingAccessCount={accessRequests.filter((r) => r.status === 'pending').length}
              pendingGuardianLinkCount={guardianLinks.filter((l) => l.status === 'pending').length}
              onOpenLoginModal={(tab) => openUnlockModal(tab || 'guardian')}
              onSwitchRolePreview={(role) => {
                setPreviewRole(role === portalRole ? null : role);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              afterDashboardSlot={
                activeTab === 'overview' ? (
                  <div className="space-y-4">
                    {/* Compact 4-Tile Quick Actions ("আজকের কাজ") */}
                    <section
                      aria-label={lang === 'bn' ? 'দ্রুত কাজ' : 'Quick actions'}
                      className="no-print rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4"
                    >
                      <h2 className="text-sm font-bold text-[#092C44]">
                        {lang === 'bn' ? 'আজকের কাজ' : 'Quick actions'}
                      </h2>
                      <div className="mt-2.5 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        {(displayRole === 'head_teacher' || displayRole === 'subject_teacher' || displayRole === 'class_teacher'
                          ? (displayRole === 'head_teacher'
                              ? (['results', 'students', 'fees', 'accounts'] as ActiveTab[])
                              : (['routine', 'results', 'students', 'messages'] as ActiveTab[]))
                              .map((id) => navItems.find((item) => item.id === id))
                              .filter((item): item is NonNullable<typeof item> => Boolean(item))
                          : navItems.filter((item) => item.id !== 'overview').slice(0, 4)
                        ).map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => navigateTo(item.id)}
                              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-left text-xs sm:text-sm font-bold text-slate-800 hover:bg-emerald-50 hover:border-[#136F46]/40 cursor-pointer transition-colors"
                            >
                              <Icon className="h-4 w-4 shrink-0 text-[#136F46]" aria-hidden="true" />
                              <span className="truncate">{item.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </section>

                    {/* 6 Distinct Role Dashboards Selector (Directly beneath Quick Actions) */}
                    {canAdmin && (
                      <section
                        aria-label={lang === 'bn' ? '৬টি মূল ড্যাশবোর্ড প্রিভিউ' : 'Six Role Dashboards'}
                        className="no-print rounded-2xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Eye className="w-4 h-4 text-[#092C44] shrink-0" />
                            <h2 className="text-sm font-bold text-[#092C44]">
                              {lang === 'bn' ? 'ড্যাশবোর্ড প্রিভিউ (৬টি আলাদা স্টাইল)' : 'Dashboard Preview (6 Styles)'}
                            </h2>
                          </div>
                          <span className="text-xs text-slate-500">
                            {lang === 'bn'
                              ? 'প্রতিটি রোলের আলাদা ডিজাইন ও ড্যাশবোর্ড দেখতে ক্লিক করুন'
                              : 'Select any role card to preview its dedicated dashboard'}
                          </span>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                          {(
                            [
                              {
                                id: 'admin',
                                bn: 'প্রধান অ্যাডমিন ড্যাশবোর্ড',
                                en: 'Principal Admin Dashboard',
                                descBn: 'সর্বময় নিয়ন্ত্রণ, ৩ বিভাগ, অনুমোদন ও সার্বিক হিসাব',
                                descEn: 'Supreme institutional control & all 3 wings',
                                icon: ShieldCheck,
                                cardClass:
                                  'bg-gradient-to-br from-[#031322] via-[#07233B] to-[#0C3859] text-white border-[#D4AF37]/75',
                                activeRing: 'ring-2 ring-[#D4AF37]',
                                badgeClass: 'bg-[#F1D583] text-[#04182B]',
                                iconWrap: 'bg-[#04182B] border border-[#D4AF37]/50 text-[#F1D583]',
                                descClass: 'text-slate-200',
                              },
                              {
                                id: 'head_teacher',
                                bn: 'প্রধান শিক্ষক ড্যাশবোর্ড',
                                en: 'Head Teacher Dashboard',
                                descBn: 'একাডেমিক, শিক্ষার্থী, ফি আদায়, হিসাব ও সব শ্রেণি তদারকি',
                                descEn: 'Academic, students, fees & daily accounts',
                                icon: GraduationCap,
                                cardClass:
                                  'bg-gradient-to-br from-[#062438] via-[#0B3B49] to-[#0E5945] text-white border-[#D4AF37]/70',
                                activeRing: 'ring-2 ring-[#D4AF37]',
                                badgeClass: 'bg-[#F1D583] text-[#051F30]',
                                iconWrap: 'bg-[#041D2D] border border-[#D4AF37]/50 text-[#F1D583]',
                                descClass: 'text-emerald-100',
                              },
                              {
                                id: 'moderator',
                                bn: 'হিসাব ব্যবস্থাপক ড্যাশবোর্ড',
                                en: 'Accounts Manager Dashboard',
                                descBn: 'বেতন আদায়, রসিদ, বকেয়া ও আয়-ব্যয় খাতা',
                                descEn: 'Fees, receipts, dues & ledger desk',
                                icon: Banknote,
                                cardClass:
                                  'bg-gradient-to-br from-[#062B20] to-[#136F46] text-white border-[#C9A449]/60',
                                activeRing: 'ring-2 ring-[#136F46]',
                                badgeClass: 'bg-[#E8C97A] text-[#051829]',
                                iconWrap: 'bg-white/12 text-[#E8C97A]',
                                descClass: 'text-emerald-100',
                              },
                              {
                                id: 'class_teacher',
                                bn: 'শ্রেণি শিক্ষক ড্যাশবোর্ড',
                                en: 'Class Teacher Dashboard',
                                descBn: 'নির্ধারিত শ্রেণির রোল, নথি ও ফলাফল প্রকাশ',
                                descEn: 'Homeroom roster, docs & result publishing',
                                icon: Users,
                                cardClass:
                                  'bg-gradient-to-br from-[#093235] to-[#115E59] text-white border-teal-400/40',
                                activeRing: 'ring-2 ring-teal-500',
                                badgeClass: 'bg-[#E8C97A] text-[#093235]',
                                iconWrap: 'bg-white/12 text-[#5EEAD4]',
                                descClass: 'text-teal-100',
                              },
                              {
                                id: 'subject_teacher',
                                bn: 'বিষয় শিক্ষক ড্যাশবোর্ড',
                                en: 'Subject Teacher Dashboard',
                                descBn: 'ক্লাস রুটিন, পরীক্ষা মূল্যায়ন ও নম্বর এন্ট্রি',
                                descEn: 'Class routine, exams & marks entry',
                                icon: Award,
                                cardClass:
                                  'bg-gradient-to-br from-[#161542] to-[#2E2D7A] text-white border-indigo-400/40',
                                activeRing: 'ring-2 ring-indigo-500',
                                badgeClass: 'bg-[#E8C97A] text-[#161542]',
                                iconWrap: 'bg-white/12 text-[#E8C97A]',
                                descClass: 'text-indigo-100',
                              },
                              {
                                id: 'guardian',
                                bn: 'অভিভাবক ড্যাশবোর্ড',
                                en: 'Guardian Dashboard',
                                descBn: 'সন্তানের বেতন রসিদ, রুটিন ও রিপোর্ট কার্ড',
                                descEn: 'Child receipts, routine & report cards',
                                icon: GraduationCap,
                                cardClass:
                                  'bg-gradient-to-br from-[#FFFDF5] via-[#F7FBF8] to-[#ECFDF5] text-[#092C44] border-[#C59B38]/60',
                                activeRing: 'ring-2 ring-[#C59B38]',
                                badgeClass: 'bg-[#136F46] text-white',
                                iconWrap: 'bg-[#C59B38]/15 text-[#8A5E10]',
                                descClass: 'text-slate-600',
                              },
                              {
                                id: 'viewer',
                                bn: 'সাধারণ তথ্য পোর্টাল',
                                en: 'Public Portal',
                                descBn: 'মাদ্রাসা পরিচিতি, ছুটি, নোটিশ ও লগইন',
                                descEn: 'Madrasa overview, holidays & sign in',
                                icon: Eye,
                                cardClass:
                                  'bg-gradient-to-br from-slate-50 to-white text-slate-900 border-slate-300',
                                activeRing: 'ring-2 ring-[#092C44]',
                                badgeClass: 'bg-[#092C44] text-white',
                                iconWrap: 'bg-slate-200/80 text-slate-700',
                                descClass: 'text-slate-600',
                              },
                            ] as Array<{
                              id: ActivePortalRole;
                              bn: string;
                              en: string;
                              descBn: string;
                              descEn: string;
                              icon: typeof ShieldCheck;
                              cardClass: string;
                              activeRing: string;
                              badgeClass: string;
                              iconWrap: string;
                              descClass: string;
                            }>
                          ).map((opt) => {
                            const active = displayRole === opt.id;
                            const Icon = opt.icon;
                            return (
                              <button
                                key={opt.id}
                                type="button"
                                onClick={() => {
                                  setPreviewRole(opt.id === portalRole ? null : opt.id);
                                  window.scrollTo({ top: 0, behavior: 'smooth' });
                                }}
                                className={`flex items-start gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all cursor-pointer hover:opacity-95 ${opt.cardClass} ${
                                  active ? opt.activeRing : ''
                                }`}
                              >
                                <span
                                  className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${opt.iconWrap}`}
                                >
                                  <Icon className="w-4 h-4" aria-hidden="true" />
                                </span>
                                <span className="min-w-0 flex-1">
                                  <span className="flex items-center justify-between gap-1.5">
                                    <span className="text-xs sm:text-sm font-bold truncate">
                                      {lang === 'bn' ? opt.bn : opt.en}
                                    </span>
                                    {active && (
                                      <span
                                        className={`px-1.5 py-0.5 rounded text-[11px] font-bold shrink-0 ${opt.badgeClass}`}
                                      >
                                        {lang === 'bn' ? 'সক্রিয়' : 'Active'}
                                      </span>
                                    )}
                                  </span>
                                  <span className={`block text-xs mt-0.5 line-clamp-1 ${opt.descClass}`}>
                                    {lang === 'bn' ? opt.descBn : opt.descEn}
                                  </span>
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </section>
                    )}
                  </div>
                ) : undefined
              }
            />
            </>
          ) : activeTab === 'routine' ? (
            <RoutineView
              madrasaName={madrasaTitle}
              classes={classes}
              routines={routines}
              members={members}
              canEdit={effectiveCanAdminOrMod && !isPreviewingOtherRole}
              isPreviewMode={isPreviewingOtherRole}
              editableClassIds={effectiveCanAdminOrMod ? editableClassIds : []}
              defaultClassId={
                filterClassId !== 'all'
                  ? filterClassId
                  : displayRole === 'guardian'
                    ? effectiveGuardianStudents[0]?.classId
                    : undefined
              }
              defaultDay={routineDay as never}
              defaultViewMode={displayRole === 'subject_teacher' || displayRole === 'class_teacher' ? 'by_teacher' : 'by_class'}
              currentUserName={activeMember?.displayName || ''}
              currentUserEmail={verifiedEmail || ''}
              lang={lang}
              onSaveRoutine={async (routineId, payload) => {
                if (!verifyUnlockOrPrompt('রুটিন সংরক্ষণ')) return;
                await withPendingWriteTracking('ক্লাস রুটিন সংরক্ষণ', 'Save class routine', () =>
                  saveRoutineEntry(
                    workspace.id,
                    verifiedEmail || 'স্টাফ (অফিস)',
                    hijriOffsetDays,
                    routineId,
                    payload
                  )
                );
                refreshCachedCollections('routines');
                showToast(
                  lang === 'bn'
                    ? isOnline
                      ? 'ক্লাস রুটিন সংরক্ষণ হয়েছে'
                      : 'রুটিন ফোনে জমা হয়েছে — নেট এলেই যাবে'
                    : isOnline
                      ? 'Class routine saved'
                      : 'Routine queued offline'
                );
              }}
              onDeleteRoutine={async (routineId) => {
                if (!verifyUnlockOrPrompt('রুটিন মুছে ফেলা')) return;
                const snapshot = routines.find((r) => r.id === routineId);
                await deleteRoutineEntry(workspace.id, routineId);
                refreshCachedCollections('routines');
                showToast(
                  lang === 'bn' ? 'রুটিন এন্ট্রি মুছে ফেলা হয়েছে' : 'Routine slot deleted',
                  snapshot
                    ? {
                        label: lang === 'bn' ? 'ফিরিয়ে আনুন' : 'Undo',
                        onUndo: async () => {
                          await saveRoutineEntry(
                            workspace.id,
                            verifiedEmail || 'স্টাফ (অফিস)',
                            hijriOffsetDays,
                            snapshot.id,
                            {
                              classId: snapshot.classId,
                              dayOfWeek: snapshot.dayOfWeek,
                              periodOrder: snapshot.periodOrder,
                              startTime: snapshot.startTime,
                              endTime: snapshot.endTime,
                              subjectBn: snapshot.subjectBn,
                              subjectEn: snapshot.subjectEn || snapshot.subjectBn,
                              teacherName: snapshot.teacherName,
                              teacherEmail: snapshot.teacherEmail || '',
                              room: snapshot.room || '',
                            }
                          );
                          refreshCachedCollections('routines');
                        },
                      }
                    : undefined
                );
              }}
              onSeedDefaultRoutine={async (classId) => {
                if (!verifyUnlockOrPrompt('আদর্শ রুটিন লোড')) return;
                const count = await seedDefaultRoutineForClass(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)',
                  classId
                );
                refreshCachedCollections('routines');
                showToast(
                  lang === 'bn'
                    ? `${formatNumber(count, 'bn')}টি পিরিয়ডসহ আদর্শ রুটিন লোড হয়েছে`
                    : `Loaded ${count} sample routine slots`
                );
              }}
              onStandardizeTimes={async () => {
                if (!verifyUnlockOrPrompt('সব ক্লাসের সময় একরূপ')) return;
                const count = await standardizeAllRoutineTimes(
                  workspace.id,
                  routines,
                  verifiedEmail || 'স্টাফ (অফিস)'
                );
                refreshCachedCollections('routines');
                showToast(
                  count > 0
                    ? lang === 'bn'
                      ? `${formatNumber(count, 'bn')}টি পিরিয়ডের সময় ৪৫ মিনিট মানক সূচিতে হালনাগাদ হয়েছে`
                      : `Aligned ${count} routine slots to 45-min schedule`
                    : lang === 'bn'
                      ? 'সব পিরিয়ডের সময় আগেই ঠিক আছে'
                      : 'All routine slots are already aligned'
                );
              }}
              onPromptUnlock={() => openUnlockModal('staff')}
              onNotify={showToast}
            />
          ) : activeTab === 'holidays' ? (
            <HolidaysAndNoticesView
              madrasaName={madrasaTitle}
              academicYear={workspace.academicYear}
              holidays={holidays}
              notices={notices}
              canEdit={effectiveCanAdminOrMod}
              portalRole={displayRole}
              lang={lang}
              onSaveHoliday={async (holidayId, payload) => {
                if (!verifyUnlockOrPrompt('ছুটির তথ্য সংরক্ষণ')) return;
                await withPendingWriteTracking('ছুটির তথ্য সংরক্ষণ', 'Save holiday', () =>
                  saveHolidayEntry(
                    workspace.id,
                    verifiedEmail || 'স্টাফ (অফিস)',
                    hijriOffsetDays,
                    holidayId,
                    payload
                  )
                );
                refreshCachedCollections('holidays');
                showToast(
                  lang === 'bn'
                    ? isOnline
                      ? 'সরকারি/মাদ্রাসা ছুটি সংরক্ষণ হয়েছে'
                      : 'ছুটির তথ্য ফোনে জমা হয়েছে — নেট এলেই যাবে'
                    : 'Holiday saved'
                );
              }}
              onDeleteHoliday={async (holidayId) => {
                if (!verifyUnlockOrPrompt('ছুটি মুছে ফেলা')) return;
                const snapshot = holidays.find((h) => h.id === holidayId);
                await deleteHolidayEntry(workspace.id, holidayId);
                refreshCachedCollections('holidays');
                showToast(
                  lang === 'bn' ? 'ছুটির তথ্য মুছে ফেলা হয়েছে' : 'Holiday deleted',
                  snapshot
                    ? {
                        label: lang === 'bn' ? 'ফিরিয়ে আনুন' : 'Undo',
                        onUndo: async () => {
                          await saveHolidayEntry(
                            workspace.id,
                            verifiedEmail || 'স্টাফ (অফিস)',
                            hijriOffsetDays,
                            snapshot.id,
                            {
                              titleBn: snapshot.titleBn,
                              titleEn: snapshot.titleEn || snapshot.titleBn,
                              startDate: snapshot.startDate,
                              endDate: snapshot.endDate || snapshot.startDate,
                              category: snapshot.category,
                              notes: snapshot.notes || '',
                            }
                          );
                          refreshCachedCollections('holidays');
                        },
                      }
                    : undefined
                );
              }}
              onSeedDefaultHolidays={async () => {
                if (!verifyUnlockOrPrompt('২০২৬–২০২৭ সরকারি ও ইসলামী ছুটি লোড')) return;
                const count = await seedDefaultHolidays(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)',
                  holidays.map((h) => h.id),
                  [2026, 2027]
                );
                refreshCachedCollections('holidays');
                showToast(
                  count > 0
                    ? lang === 'bn'
                      ? `২০২৬–২০২৭ সালের নতুন ${formatNumber(count, 'bn')}টি সরকারি ও ইসলামী ছুটি যোগ হয়েছে`
                      : `Added ${count} official 2026–2027 holidays`
                    : lang === 'bn'
                      ? '২০২৬ ও ২০২৭ সালের সব নির্ধারিত ছুটি আগেই তালিকায় আছে'
                      : 'All 2026–2027 default holidays are already loaded'
                );
              }}
              onSaveNotice={async (noticeId, payload) => {
                if (!verifyUnlockOrPrompt('নোটিশ প্রকাশ')) return;
                await withPendingWriteTracking('নোটিশ সংরক্ষণ', 'Publish notice', () =>
                  saveNoticeEntry(
                    workspace.id,
                    verifiedEmail || 'স্টাফ (অফিস)',
                    hijriOffsetDays,
                    noticeId,
                    payload
                  )
                );
                refreshCachedCollections('notices');
                showToast(
                  lang === 'bn'
                    ? isOnline
                      ? 'অফিসিয়াল নোটিশ সংরক্ষণ হয়েছে'
                      : 'নোটিশ ফোনে জমা হয়েছে — নেট এলেই যাবে'
                    : 'Notice published'
                );
              }}
              onDeleteNotice={async (noticeId) => {
                if (!verifyUnlockOrPrompt('নোটিশ মুছে ফেলা')) return;
                const snapshot = notices.find((n) => n.id === noticeId);
                await deleteNoticeEntry(workspace.id, noticeId);
                refreshCachedCollections('notices');
                showToast(
                  lang === 'bn' ? 'নোটিশ মুছে ফেলা হয়েছে' : 'Notice deleted',
                  snapshot
                    ? {
                        label: lang === 'bn' ? 'ফিরিয়ে আনুন' : 'Undo',
                        onUndo: async () => {
                          await saveNoticeEntry(
                            workspace.id,
                            verifiedEmail || 'স্টাফ (অফিস)',
                            hijriOffsetDays,
                            snapshot.id,
                            {
                              titleBn: snapshot.titleBn,
                              titleEn: snapshot.titleEn || snapshot.titleBn,
                              bodyBn: snapshot.bodyBn,
                              dateKey: snapshot.dateKey,
                              audience: snapshot.audience,
                              isPinned: snapshot.isPinned,
                            }
                          );
                          refreshCachedCollections('notices');
                        },
                      }
                    : undefined
                );
              }}
              onPromptUnlock={() => openUnlockModal('staff')}
              onNotify={showToast}
            />
          ) : activeTab === 'daily_log' ? (
            <DailyLogView
              madrasaName={madrasaTitle}
              classes={classes}
              students={students}
              dailyLogs={dailyLogs}
              activityLogs={activityLogs}
              portalRole={displayRole}
              currentUserUid={authUser?.uid || ''}
              isOfficeManager={isOfficeManager}
              hijriOffsetDays={hijriOffsetDays}
              lang={lang}
              onNotify={showToast}
            />
          ) : activeTab === 'students' || activeTab === 'missing_docs' ? (
            <StudentsAndMissingView
              mode={activeTab}
              madrasaName={madrasaTitle}
              classes={classes}
              docTypes={docTypes}
              students={students}
              enrollmentHistory={enrollmentHistory}
              canArchive={canAdmin || displayRole === 'head_teacher'}
              onRestoreStudent={handleRestoreStudent}
              editableClassIds={studentEntryClassIds}
              readOnly={!canManageStudents}
              lang={lang}
              selectedClassId={filterClassId}
              onClassFilterChange={setFilterClassId}
              selectedMissingDocId={filterMissingDocId}
              onMissingDocFilterChange={setFilterMissingDocId}
              filterResetNonce={filterResetNonce}
              onAddStudent={(classId) => handleOpenAddModal(classId)}
              onEditStudent={handleOpenEditStudentModal}
              onToggleDoc={handleToggleDoc}
              onRemoveStudent={handleRemoveStudent}
              focusedStudentId={focusedStudentId}
              onClearFocusedStudent={() => setFocusedStudentId(null)}
              onNotify={showToast}
            />
          ) : activeTab === 'fees' ? (
            <FeesView
              madrasaName={madrasaTitle}
              academicYear={workspace.academicYear}
              classes={classes}
              students={displayRole === 'guardian' ? effectiveGuardianStudents : students}
              feePayments={
                displayRole === 'guardian'
                  ? feePayments.filter((p) => effectiveGuardianStudentIdSet.has(p.studentId))
                  : feePayments
              }
              canCollectFees={effectiveIsOfficeManager}
              canAdmin={effectiveCanAdmin}
              editableClassIds={effectiveCanAdminOrMod ? editableClassIds : []}
              readOnlyGuardian={displayRole === 'guardian'}
              lang={lang}
              onSaveFeePayment={async (payload, studentName) => {
                if (!verifyUnlockOrPrompt('বেতন / ফি আদায়')) throw new Error('ফি আদায়ের অনুমতি নেই।');
                const saved = await withPendingWriteTracking(
                  `ফি আদায়: ${studentName}`,
                  `Fee payment: ${studentName}`,
                  () =>
                    saveFeePayment(
                      workspace.id,
                      activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                      hijriOffsetDays,
                      payload,
                      studentName
                    )
                );
                refreshCachedCollections('feePayments');
                showToast(
                  saved.queued
                    ? `${studentName}-এর ফি ফোনে জমা হয়েছে — নেট এলেই নিজে পাঠিয়ে রসিদ হবে, দ্বিগুণ হবে না`
                    : saved.duplicate
                      ? `এই জমা আগেই সংরক্ষিত ছিল; রসিদ ${saved.receiptNo}`
                      : `${studentName}-এর ফি রসিদ সংরক্ষণ হয়েছে: ${saved.receiptNo}`
                );
                return saved;
              }}
              onReverseFeePayment={async (payment, entryType, amount, reason, studentName) => {
                if (!verifyAdminOrPrompt('ফি বাতিল/ফেরত/ছাড়')) return;
                await reverseFeePayment(
                  workspace.id,
                  canAdmin && verifiedEmail ? verifiedEmail : 'অ্যাডমিন',
                  hijriOffsetDays,
                  payment,
                  entryType,
                  amount,
                  reason,
                  studentName
                );
                refreshCachedCollections('feePayments');
              }}
              onUpdateClassFees={async (classId, fees) => {
                if (!verifyAdminOrPrompt('শ্রেণিভিত্তিক বেতন ও পরীক্ষা ফি পরিবর্তন')) return;
                await updateClassFeeStructure(workspace.id, classId, fees);
                refreshCachedCollections('classes');
                showToast(
                  lang === 'bn'
                    ? 'শ্রেণির বেতন ও পরীক্ষা ফি আপডেট হয়েছে'
                    : 'Class fee structure updated'
                );
              }}
              onOpenAdminLogin={() => openUnlockModal('staff')}
              onPromptUnlock={() => openUnlockModal('staff')}
              onNotify={showToast}
            />
          ) : activeTab === 'accounts' ? (
            <AccountsView
              lang={lang}
              entries={accountEntries}
              feePayments={feePayments}
              customCategories={accountCategories}
              isAdmin={canAdmin}
              onAddCategory={async (kind, nameBn) => {
                if (!authUser) throw new Error('লগইন করুন');
                if (!verifyUnlockOrPrompt('আয়-ব্যয়ের খাত যোগ')) throw new Error('অনুমতি নেই।');
                await saveAccountCategory(workspace.id, { uid: authUser.uid }, kind, nameBn);
                refreshCachedCollections('accountCategories');
              }}
              onSave={async (payload) => {
                if (!authUser) throw new Error('লগইন করুন');
                if (!verifyUnlockOrPrompt('মাদ্রাসার আয়-ব্যয়')) throw new Error('অনুমতি নেই।');
                await withPendingWriteTracking('আয়-ব্যয়ের হিসাব সংরক্ষণ', 'Save account entry', () =>
                  saveAccountEntry(
                    workspace.id,
                    {
                      uid: authUser.uid,
                      name: activeMember?.displayName || verifiedEmail || 'মাদ্রাসা অফিস',
                      email: verifiedEmail || '',
                    },
                    hijriOffsetDays,
                    payload
                  )
                );
                refreshCachedCollections('accountEntries');
              }}
              onVoid={async (entry, reason) => {
                if (!authUser) throw new Error('লগইন করুন');
                if (!verifyAdminOrPrompt('আয়-ব্যয় বাতিল')) throw new Error('শুধু অ্যাডমিন বাতিল করতে পারবেন।');
                await voidAccountEntry(
                  workspace.id,
                  {
                    uid: authUser.uid,
                    name: activeMember?.displayName || verifiedEmail || 'অ্যাডমিন',
                    email: verifiedEmail || '',
                  },
                  hijriOffsetDays,
                  entry,
                  reason
                );
                refreshCachedCollections('accountEntries');
              }}
              onNotify={showToast}
            />
          ) : activeTab === 'reports' ? (
            <ReportsView
              lang={lang}
              madrasaNameBn={workspace.madrasaNameBn}
              madrasaNameEn={workspace.madrasaNameEn}
              academicYear={workspace.academicYear}
              classes={classes}
              students={students}
              feePayments={feePayments}
              accountEntries={accountEntries}
              examSchedules={examSchedules}
              onNotify={showToast}
            />
          ) : activeTab === 'results' ? (
            <ExamResultsView
              madrasaNameBn={workspace.madrasaNameBn}
              madrasaNameEn={workspace.madrasaNameEn}
              academicYear={workspace.academicYear}
              hijriOffsetDays={hijriOffsetDays}
              classes={classes}
              students={displayRole === 'guardian' ? effectiveGuardianStudents : students}
              examSubjects={examSubjects}
              subjectsLoaded={examSubjectsLoaded}
              examResults={
                displayRole === 'guardian'
                  ? examResults.filter((r) => effectiveGuardianStudentIdSet.has(r.studentId))
                  : examResults
              }
              editableClassIds={
                displayRole === 'guardian' || displayRole === 'viewer'
                  ? []
                  : displayRole === 'head_teacher' ||
                      displayRole === 'class_teacher' ||
                      displayRole === 'subject_teacher'
                    ? null
                    : editableClassIds
              }
              defaultClassId={filterClassId !== 'all' ? filterClassId : undefined}
              canManageSubjects={
                effectiveCanAdmin || (displayRole === 'head_teacher' && canManageSubjects)
              }
              canPublish={
                displayRole === 'admin' ||
                displayRole === 'head_teacher' ||
                displayRole === 'class_teacher' ||
                displayRole === 'subject_teacher'
              }
              canManageSchedules={
                displayRole === 'admin' ||
                displayRole === 'head_teacher' ||
                displayRole === 'class_teacher'
              }
              readOnlyGuardian={displayRole === 'guardian'}
              lang={lang}
              onSeedBoardSubjects={async (classId) => {
                if (!verifyUnlockOrPrompt('বোর্ড বিষয় লোড')) return;
                const existingIds = examSubjects
                  .filter((s) => s.classId === classId)
                  .map((s) => s.id);
                await seedBoardSubjectsForClass(workspace.id, classId, existingIds);
                refreshCachedCollections('examSubjects');
                showToast(
                  lang === 'bn'
                    ? 'আদর্শ বোর্ড বিষয় ও নম্বর বণ্টন হালনাগাদ হয়েছে'
                    : 'Standard board subjects synced'
                );
              }}
              onSaveResult={async (result, studentName, meta) => {
                if (!verifyUnlockOrPrompt('রেজাল্ট সংরক্ষণ')) {
                  throw new Error(
                    lang === 'bn'
                      ? 'নম্বর সংরক্ষণ করতে আপনার অ্যাকাউন্ট আনলক বা লগইন করুন।'
                      : 'Please sign in or unlock your account before saving.'
                  );
                }
                const rTerm = resultTerm(result);
                const rYear = normalizeExamYear(result.examYear);
                const rId = examResultId(rYear, rTerm, result.studentId);
                const previousResult =
                  examResults.find(
                    (ex) =>
                      examResultId(
                        normalizeExamYear(ex.examYear),
                        resultTerm(ex),
                        ex.studentId
                      ) === rId
                  ) || null;
                const saved = await withPendingWriteTracking(
                  `রেজাল্ট: ${studentName}`,
                  `Exam mark: ${studentName}`,
                  () =>
                    saveExamResult(
                      workspace.id,
                      activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                      hijriOffsetDays,
                      result,
                      studentName,
                      {
                        previousResult,
                        subjects: examSubjects,
                        changedSubjectIds: meta?.changedSubjectIds,
                        removedSubjectIds: meta?.removedSubjectIds,
                      }
                    )
                );
                if (!saved) {
                  throw new Error(
                    lang === 'bn'
                      ? `${studentName}-এর নম্বর সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।`
                      : `Could not save marks for ${studentName}. Please try again.`
                  );
                }
                setExamResults((prev) => dedupeExamResults(mergeExamResultRows(prev, [saved])));
                showToast(
                  lang === 'bn'
                    ? `${studentName}-এর রেজাল্ট সংরক্ষণ হয়েছে`
                    : `Result saved for ${studentName}`
                );
              }}
              onSaveResultsBatch={async (entries, contextLabel, options) => {
                if (!verifyUnlockOrPrompt('রেজাল্ট সংরক্ষণ')) {
                  throw new Error(
                    lang === 'bn'
                      ? 'নম্বর সংরক্ষণ করতে আপনার অ্যাকাউন্ট আনলক বা লগইন করুন।'
                      : 'Please sign in or unlock your account before saving.'
                  );
                }
                const outcome = await withPendingWriteTracking(
                  `একসাথে নম্বর (${entries.length} জন)`,
                  `Batch marks (${entries.length} students)`,
                  () =>
                    saveExamResultsBatch(
                      workspace.id,
                      activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                      hijriOffsetDays,
                      entries,
                      contextLabel,
                      {
                        previousResults: examResults,
                        subjects: examSubjects,
                        onChunkSaved: (savedIds, chunkMerged) => {
                          if (chunkMerged.length > 0) {
                            setExamResults((prev) =>
                              dedupeExamResults(mergeExamResultRows(prev, chunkMerged))
                            );
                          }
                          options?.onChunkSaved?.(savedIds, chunkMerged);
                        },
                      }
                    )
                );
                if (outcome?.mergedResults?.length) {
                  setExamResults((prev) =>
                    dedupeExamResults(mergeExamResultRows(prev, outcome.mergedResults))
                  );
                }
                if (outcome?.failedEntries?.length) {
                  const firstFail = outcome.failedEntries[0];
                  throw new Error(
                    lang === 'bn'
                      ? `${firstFail.studentName}${outcome.failedEntries.length > 1 ? ` ও আরও ${outcome.failedEntries.length - 1} জন` : ''}: ${firstFail.reason}`
                      : `${firstFail.studentName}${outcome.failedEntries.length > 1 ? ` +${outcome.failedEntries.length - 1} more` : ''}: ${firstFail.reason}`
                  );
                }
              }}
              onQuickAddStudent={async (classId, nameBn) => {
                if (!verifyUnlockOrPrompt('নতুন ছাত্র যোগ')) return null;
                const trimmedName = nameBn.trim();
                if (!trimmedName) return null;
                const clsObj = classes.find((c) => c.id === classId);
                const maxRoll = students
                  .filter(
                    (s) =>
                      s.classId === classId &&
                      (!s.enrollmentStatus || s.enrollmentStatus === 'active')
                  )
                  .reduce((m, s) => Math.max(m, Number(s.classRoll) || 0), 0);
                const nextRoll = maxRoll + 1;
                const admissionNo = `${workspace.academicYear}-${String(clsObj?.order ?? 1).padStart(2, '0')}${String(nextRoll).padStart(3, '0')}`;
                const todayKey = new Intl.DateTimeFormat('en-CA', {
                  timeZone: 'Asia/Dhaka',
                }).format(new Date());
                const payload: StudentFormPayload = {
                  admissionNo,
                  classRoll: nextRoll,
                  studentType: 'existing',
                  nameBn: trimmedName,
                  nameEn: '',
                  fatherName: '',
                  motherName: '',
                  birthDate: '',
                  birthRegNo: '',
                  bloodGroup: '',
                  classId,
                  section: 'ক',
                  guardianName: '',
                  guardianRelation: '',
                  guardianPhone: '',
                  guardianPhone2: '',
                  address: '',
                  admissionDate: todayKey,
                  submittedDocIds: [],
                  notes: 'রেজাল্ট লিস্ট থেকে দ্রুত যুক্ত (সম্পূর্ণ তথ্য পরে আপডেট করুন)',
                };
                const newId = await saveStudentAdmission(
                  workspace.id,
                  activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                  null,
                  payload,
                  docTypes,
                  hijriOffsetDays,
                  {
                    academicYear: workspace.academicYear,
                    canEditSensitiveFields:
                      portalRole === 'admin' ||
                      portalRole === 'head_teacher' ||
                      portalRole === 'moderator',
                  }
                );
                refreshCachedCollections(
                  'students',
                  'studentDirectory',
                  'enrollmentHistory',
                  'classes'
                );
                showToast(
                  lang === 'bn'
                    ? `${trimmedName} (রোল ${formatNumber(nextRoll, 'bn')}) দ্রুত যুক্ত হয়েছে`
                    : `Quick-added ${trimmedName} (Roll ${nextRoll})`
                );
                return {
                  id: newId,
                  ...payload,
                  docStatus: 'complete',
                  enrollmentStatus: 'active',
                  createdBy: verifiedEmail || 'office',
                  createdAt: null,
                  updatedAt: null,
                } as StudentAdmission;
              }}
              onOpenSubjectSettings={() => {
                navigateTo('settings', { settingsSec: 'subjects' });
              }}
              onPublishResults={async (input) => {
                if (!verifyUnlockOrPrompt('ফলাফল প্রকাশ')) {
                  throw new Error(
                    lang === 'bn'
                      ? 'ফলাফল প্রকাশ করতে আপনার অ্যাকাউন্ট আনলক বা লগইন করুন।'
                      : 'Please sign in or unlock your account first.'
                  );
                }
                const outcome = await publishExamResults(
                  workspace.id,
                  activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                  hijriOffsetDays,
                  { ...input, subjects: input.subjects ?? examSubjects }
                );
                if (outcome?.mergedResults?.length) {
                  setExamResults((prev) =>
                    dedupeExamResults(mergeExamResultRows(prev, outcome.mergedResults))
                  );
                } else {
                  refreshCachedCollections('examResults');
                }
              }}
              canBackfillLegacy={
                effectiveCanAdmin || (displayRole === 'head_teacher' && canManageSubjects)
              }
              onBackfillLegacy={async () => {
                if (!verifyUnlockOrPrompt('পুরনো রেজাল্ট আপডেট')) return;
                await backfillExamResultTerms(
                  workspace.id,
                  activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                  examResults
                );
                refreshCachedCollections('examResults');
              }}
              examSchedules={examSchedules}
              showPrivateContact={effectiveIsOfficeManager}
              onSaveExamSchedule={async (payload) => {
                if (!verifyUnlockOrPrompt('পরীক্ষার রুটিন সংরক্ষণ')) return;
                await saveExamScheduleEntry(workspace.id, payload);
                refreshCachedCollections('examSchedules');
                showToast(lang === 'bn' ? 'পরীক্ষার রুটিন সংরক্ষিত হয়েছে' : 'Exam schedule saved');
              }}
              onDeleteExamSchedule={async (entry) => {
                if (!verifyUnlockOrPrompt('পরীক্ষার রুটিন মুছে ফেলা')) return;
                await deleteExamScheduleEntry(
                  workspace.id,
                  entry.id,
                  entry.subjectBn,
                  entry.classId
                );
                refreshCachedCollections('examSchedules');
                showToast(lang === 'bn' ? 'পরীক্ষার রুটিন মুছে ফেলা হয়েছে' : 'Exam schedule deleted');
              }}
              onNotify={showToast}
              onLogActivity={(entry) => {
                if (!authUser) return;
                void logWorkspaceActivity(workspace.id, {
                  moduleKey: 'results',
                  locationBn: 'পরীক্ষা ও একাডেমিক ট্রান্সক্রিপ্ট',
                  locationEn: 'Exams & Transcripts',
                  actionType: entry.actionType,
                  summaryBn: entry.summaryBn,
                  summaryEn: entry.summaryEn,
                  classId: entry.classId,
                  targetId: entry.targetId,
                  targetLabel: entry.targetLabel,
                  scope: 'academic',
                });
              }}
            />
          ) : activeTab === 'messages' ? (
            <GuardianMessagesView
              lang={lang}
              academicYear={workspace.academicYear}
              classes={classes}
              students={displayRole === 'guardian' ? effectiveGuardianStudents : students}
              feePayments={effectiveIsOfficeManager ? feePayments : []}
              examResults={examResults}
              messages={guardianMessages}
              reads={guardianMessageReads}
              currentUid={authUser?.uid || ''}
              senderRole={
                displayRole === 'admin'
                  ? 'admin'
                  : displayRole === 'head_teacher'
                    ? 'head_teacher'
                    : displayRole === 'moderator'
                      ? 'moderator'
                      : displayRole === 'class_teacher'
                        ? 'class_teacher'
                        : displayRole === 'subject_teacher'
                          ? 'teacher'
                          : null
              }
              assignedClassIds={
                displayRole === 'class_teacher' || displayRole === 'subject_teacher'
                  ? editableClassIds
                  : null
              }
              isAdmin={effectiveCanAdmin}
              isGuardian={displayRole === 'guardian'}
              onSend={async (recipients) => {
                if (!authUser) throw new Error('লগইন করুন');
                const role: StaffRole =
                  portalRole === 'admin'
                    ? 'admin'
                    : portalRole === 'head_teacher'
                      ? 'head_teacher'
                      : portalRole === 'moderator'
                        ? 'moderator'
                        : portalRole === 'class_teacher'
                          ? 'class_teacher'
                          : 'teacher';
                await sendGuardianMessages(
                  workspace.id,
                  {
                    uid: authUser.uid,
                    name: activeMember?.displayName || verifiedEmail || 'মাদ্রাসা অফিস',
                    email: verifiedEmail || '',
                    role,
                  },
                  hijriOffsetDays,
                  recipients
                );
              }}
              onMarkRead={async (message) => {
                if (!authUser) return;
                await markGuardianMessageRead(workspace.id, authUser.uid, message);
              }}
              onDelete={async (message) => {
                if (!verifyAdminOrPrompt('বার্তা মোছা')) return;
                await deleteGuardianMessage(workspace.id, message.id);
                refreshCachedCollections('guardianMessages');
              }}
              guardianRequests={guardianRequests}
              guardianDisplayName={
                access?.guardian?.displayName || authUser?.displayName || ''
              }
              onSubmitGuardianRequest={async (payload) => {
                if (!authUser) throw new Error(lang === 'bn' ? 'লগইন করুন' : 'Please sign in');
                await submitGuardianRequest(workspace.id, authUser.uid, payload);
                refreshCachedCollections('guardianRequests');
              }}
              onRespondGuardianRequest={async (req, status, replyText) => {
                if (!verifyUnlockOrPrompt('অভিভাবকের আবেদনে জবাব')) return;
                if (!authUser) throw new Error(lang === 'bn' ? 'লগইন করুন' : 'Please sign in');
                await respondGuardianRequest(
                  workspace.id,
                  req.id,
                  {
                    uid: authUser.uid,
                    name: activeMember?.displayName || verifiedEmail || 'মাদ্রাসা অফিস',
                  },
                  {
                    status,
                    replyText,
                    subject: req.subject,
                    classId: req.classId,
                  }
                );
                refreshCachedCollections('guardianRequests');
              }}
              onDeleteGuardianRequest={async (req) => {
                if (!verifyAdminOrPrompt('অভিভাবকের আবেদন মোছা')) return;
                await deleteGuardianRequest(workspace.id, req.id, req.subject);
                refreshCachedCollections('guardianRequests');
              }}
              onNotify={showToast}
            />
          ) : (
            <SettingsView
              workspace={workspace}
              classes={classes}
              docTypes={docTypes}
              members={members}
              guardians={guardians}
              guardianLinks={guardianLinks.map((link) => ({
                ...link,
                studentName: students.find((s) => s.id === link.studentId)?.nameBn,
                guardianName: guardians.find((g) => g.uid === link.guardianUid)?.displayName,
                guardianEmail: guardians.find((g) => g.uid === link.guardianUid)?.email,
              }))}
              onApproveGuardianLink={async (linkId) => {
                if (!verifyAdminOrPrompt('অভিভাবক সংযোগ অনুমোদন')) return;
                await approveGuardianLinkById(workspace.id, linkId);
                refreshCachedCollections('guardianLinks');
                showToast(lang === 'bn' ? 'অভিভাবক সংযোগ অনুমোদিত হয়েছে।' : 'Guardian link approved.');
              }}
              onRevokeGuardianLink={async (linkId) => {
                if (!verifyAdminOrPrompt('অভিভাবক সংযোগ বাতিল')) return;
                await revokeGuardianLinkById(workspace.id, linkId);
                refreshCachedCollections('guardianLinks');
                showToast(lang === 'bn' ? 'অভিভাবক সংযোগ বাতিল করা হয়েছে।' : 'Guardian link revoked.');
              }}
              examSubjects={examSubjects}
              examResults={examResults}
              students={students}
              currentUserRole={currentUserRole}
              currentUserUid={authUser?.uid}
              currentMemberCreatedAt={activeMember?.createdAt}
              isOwner={Boolean(
                authUser?.uid && workspace.ownerId && authUser.uid === workspace.ownerId
              )}
              lang={lang}
              initialSection={settingsSection}
              sectionNonce={settingsSectionNonce}
              releaseInfo={releaseInfo}
              liveWebUpdate={liveWebUpdate}
              commitInfo={commitInfo}
              checkingUpdate={checkingUpdate}
              onCheckForUpdate={handleCheckGithubUpdate}
              onApplyLiveWebUpdate={handleApplyLiveWebUpdate}
              onMarkCommitSeen={handleMarkCommitSeen}
              onOpenAndroidGuide={() => setAndroidGuideOpen(true)}
              onOpenAdminLogin={() => openUnlockModal('staff')}
              onManualSync={handleManualSync}
              onNotify={showToast}
              ambiencePrefs={ambiencePrefs}
              onUpdateAmbiencePrefs={handleUpdateAmbiencePrefs}
              backupHealth={backupHealth}
              backupCounts={{
                classes: classes.length,
                students: students.length,
                feePayments: feePayments.length,
                accountEntries: accountEntries.length,
                examSubjects: examSubjects.length,
                examResults: examResults.length,
                guardianMessages: guardianMessages.length,
                routines: routines.length,
                holidays: holidays.length,
                notices: notices.length,
                dailyLogs: dailyLogs.length,
                activityLogs: activityLogs.length,
                examSchedules: examSchedules.length,
                guardianRequests: guardianRequests.length,
              }}
              onDownloadFullBackup={handleDownloadFullBackup}
              onDownloadV2Backup={handleDownloadV2Backup}
              onRestoreFullBackup={handleRestoreFullBackup}
              onBackfillStudentDirectory={handleBackfillStudentDirectory}
              storageHealth={storageHealth}
              notificationPrefs={notificationPrefs}
              notificationPermission={notificationPermission}
              onEnableNotificationsAndStorage={handleEnableNotificationsAndStorage}
              onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
              onTestNotification={handleTestNotification}
              onUpdateProfile={async (nameBn, nameEn, year, offset) => {
                if (!verifyAdminOrPrompt('সাধারণ সেটিংস পরিবর্তন')) return;
                await updateWorkspaceProfile(workspace.id, nameBn, nameEn, year, offset);
                setWorkspace((w) =>
                  w
                    ? {
                        ...w,
                        madrasaNameBn: nameBn,
                        madrasaNameEn: nameEn,
                        academicYear: year,
                        hijriOffsetDays: offset,
                      }
                    : null
                );
                showToast(
                  lang === 'bn'
                    ? 'মাদ্রাসার তথ্য সংরক্ষিত হয়েছে।'
                    : 'Madrasa profile saved.'
                );
              }}
              onSaveMember={async (payload) => {
                if (!verifyAdminOrPrompt('স্টাফ অনুমতি সংরক্ষণ')) return;
                if (payload.uid) {
                  const nextStaff = await saveWorkspaceMember(
                    workspace.id,
                    workspace.staffEmails,
                    {
                      uid: payload.uid,
                      email: payload.email,
                      displayName: payload.displayName,
                      role: payload.role,
                      assignedClassIds: payload.assignedClassIds,
                      status: payload.status,
                    }
                  );
                  setWorkspace((w) => (w ? { ...w, staffEmails: nextStaff } : null));
                  refreshCachedCollections('members');
                  showToast(lang === 'bn' ? 'স্টাফ অনুমতি সংরক্ষিত হয়েছে।' : 'Staff access saved.');
                } else {
                  await inviteWorkspaceMember(workspace.id, {
                    email: payload.email,
                    displayName: payload.displayName,
                    role: payload.role,
                    assignedClassIds: payload.assignedClassIds,
                  });
                  refreshCachedCollections('memberInvites');
                  showToast(
                    lang === 'bn'
                      ? 'আমন্ত্রণ সংরক্ষিত হয়েছে। এখন "Gmail / ইমেইলে পাঠান" বা "WhatsApp-এ পাঠান" বাটনে চাপ দিয়ে বার্তা পাঠিয়ে দিন।'
                      : 'Invite saved. Tap "Send via Email" or "WhatsApp" to deliver it.'
                  );
                }
              }}
              onCreateDirectMember={async (payload) => {
                if (!verifyAdminOrPrompt('সরাসরি স্টাফ অ্যাকাউন্ট তৈরি')) return;
                await createStaffAccountWithMember(workspace.id, payload);
                refreshCachedCollections('members');
                showToast(
                  lang === 'bn'
                    ? `${payload.displayName}-এর অ্যাকাউন্ট ও অনুমতি তাৎক্ষণিক চালু হয়েছে।`
                    : `Created & activated ${payload.displayName} immediately.`
                );
              }}
              memberInvites={memberInvites}
              onRevokeMemberInvite={async (email) => {
                if (!verifyAdminOrPrompt('আমন্ত্রণ বাতিল')) return;
                await revokeMemberInvite(workspace.id, email);
                refreshCachedCollections('memberInvites');
                showToast(lang === 'bn' ? 'অপেক্ষমাণ আমন্ত্রণ বাতিল হয়েছে।' : 'Pending invite revoked.');
              }}
              accessRequests={accessRequests}
              onApproveAccessRequest={async (payload) => {
                if (!verifyAdminOrPrompt('নতুন অ্যাকাউন্ট অনুমোদন')) return;
                await approveStaffAccessRequest(workspace.id, payload);
                refreshCachedCollections('members', 'accessRequests');
                showToast(
                  lang === 'bn'
                    ? `${payload.displayName}-এর অ্যাকাউন্ট অনুমোদন ও চালু হয়েছে।`
                    : `Approved & activated ${payload.displayName}.`
                );
              }}
              onRejectAccessRequest={async (requestUid) => {
                if (!verifyAdminOrPrompt('অনুরোধ বাতিল')) return;
                await rejectStaffAccessRequest(workspace.id, requestUid);
                refreshCachedCollections('accessRequests');
                showToast(lang === 'bn' ? 'অনুরোধ বাতিল করা হয়েছে।' : 'Request rejected.');
              }}
              onSendStaffPasswordReset={async (email) => {
                if (!verifyAdminOrPrompt('পাসওয়ার্ড রিসেট ইমেইল পাঠানো')) return;
                await sendPasswordReset(email, lang);
                showToast(
                  lang === 'bn'
                    ? `${email}-এ পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে।`
                    : `Password reset email sent to ${email}.`
                );
              }}
              onRebuildGuardianAccess={async () => {
                if (!verifyAdminOrPrompt('অভিভাবক প্রবেশাধিকার সিঙ্ক')) return 0;
                const count = await rebuildGuardianAccess(workspace.id);
                try {
                  localStorage.setItem(`annahda_guardian_phone_sync_v2_${workspace.id}`, '1');
                } catch {
                  // ignore storage errors
                }
                showToast(
                  lang === 'bn'
                    ? `${formatNumber(count, 'bn')}টি অভিভাবক মোবাইল প্রবেশাধিকার সিঙ্ক হয়েছে।`
                    : `Synced ${count} guardian mobile access entries.`
                );
                return count;
              }}
              onRemoveMember={async (memberId, email) => {
                if (!verifyAdminOrPrompt('স্টাফ অপসারণ')) return;
                const nextStaff = await removeWorkspaceMember(
                  workspace.id,
                  workspace.staffEmails,
                  memberId,
                  email
                );
                setWorkspace((w) => (w ? { ...w, staffEmails: nextStaff } : null));
                refreshCachedCollections('members');
                showToast(lang === 'bn' ? 'স্টাফ অপসারণ হয়েছে' : 'Staff removed');
              }}
              onSaveDocType={async (docId, payload) => {
                if (!verifyAcademicLeaderOrPrompt('ডকুমেন্ট এডিট')) return;
                await saveDocumentType(workspace.id, docId, payload);
                refreshCachedCollections('documentTypes');
                showToast(
                  lang === 'bn'
                    ? 'ডকুমেন্ট তালিকা আপডেট হয়েছে'
                    : 'Document checklist updated'
                );
              }}
              onDeleteDocType={async (docId) => {
                if (!verifyAcademicLeaderOrPrompt('ডকুমেন্ট মুছে ফেলা')) return;
                await removeDocumentType(workspace.id, docId);
                refreshCachedCollections('documentTypes');
                showToast(lang === 'bn' ? 'ডকুমেন্ট মুছে ফেলা হয়েছে' : 'Document removed');
              }}
              onSaveClass={async (classId, payload) => {
                if (!verifyAcademicLeaderOrPrompt('শ্রেণি এডিট')) return;
                await saveAcademicClass(workspace.id, classId, payload);
                refreshCachedCollections('classes');
                showToast(lang === 'bn' ? 'শ্রেণি সংরক্ষণ হয়েছে' : 'Class saved');
              }}
              onDeleteClass={async (classId) => {
                if (!verifyAcademicLeaderOrPrompt('শ্রেণি মুছে ফেলা')) return;
                await removeAcademicClass(workspace.id, classId);
                refreshCachedCollections('classes');
                showToast(lang === 'bn' ? 'শ্রেণি মুছে ফেলা হয়েছে' : 'Class removed');
              }}
              onSeedBoardSubjects={async (classId) => {
                if (!verifyUnlockOrPrompt('বোর্ড বিষয় লোড')) return;
                const existingIds = examSubjects
                  .filter((s) => s.classId === classId)
                  .map((s) => s.id);
                await seedBoardSubjectsForClass(workspace.id, classId, existingIds);
                refreshCachedCollections('examSubjects');
                showToast(
                  lang === 'bn'
                    ? 'আদর্শ বোর্ড বিষয় ও নম্বর বণ্টন হালনাগাদ হয়েছে'
                    : 'Standard board subjects synced'
                );
              }}
              onSaveSubject={async (subjectId, payload) => {
                if (!verifyUnlockOrPrompt('বিষয় এডিট')) return;
                await saveExamSubject(workspace.id, subjectId, payload);
                if (subjectId) {
                  setExamSubjects((prev) =>
                    prev.map((s) =>
                      s.id === subjectId
                        ? { ...s, ...payload }
                        : s
                    )
                  );
                }
                refreshCachedCollections('examSubjects');
                showToast(lang === 'bn' ? 'বিষয় সংরক্ষণ হয়েছে' : 'Subject saved');
              }}
              onDeleteSubject={async (subjectId) => {
                if (!verifyAcademicLeaderOrPrompt('বিষয় মুছে ফেলা')) return;
                await removeExamSubject(workspace.id, subjectId);
                setExamSubjects((prev) => prev.filter((s) => s.id !== subjectId));
                refreshCachedCollections('examSubjects');
                showToast(lang === 'bn' ? 'বিষয় মুছে ফেলা হয়েছে' : 'Subject removed');
              }}
            />
          )}
          </div>
          </Suspense>
        </main>
      </div>

      {/* Secure account login: staff or guardian, each with their own account */}
      {pinModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full overflow-hidden shadow-xl border border-slate-200 animate-modal-pop" role="dialog" aria-modal="true" aria-label={lang === 'bn' ? 'লগইন' : 'Sign in'}>
            <div className="px-5 py-4 bg-[#092C44] text-white flex items-center justify-between border-b-2 border-[#E5A913]/60">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#E5A913]" />
                <h3 className="font-display font-bold text-base">
                  {lang === 'bn' ? 'নিরাপদ লগইন' : 'Secure Sign In'}
                </h3>
              </div>
              <button type="button" onClick={() => setPinModalOpen(false)} className="text-slate-300 hover:text-white p-2 cursor-pointer" aria-label="Close">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-2xl">
                <button type="button" onClick={() => { setUnlockModalTab('guardian'); setPinError(null); }} className={`min-h-[48px] px-2 py-2 text-sm font-bold rounded-xl cursor-pointer ${unlockModalTab === 'guardian' ? 'bg-[#136F46] text-white shadow-xs' : 'text-slate-700'}`}>
                  {lang === 'bn' ? 'অভিভাবক' : 'Guardian'}
                </button>
                <button type="button" onClick={() => { setUnlockModalTab('staff'); setPinError(null); }} className={`min-h-[48px] px-2 py-2 text-sm font-bold rounded-xl cursor-pointer ${unlockModalTab === 'staff' ? 'bg-white text-[#092C44] shadow-xs' : 'text-slate-700'}`}>
                  {lang === 'bn' ? 'অফিস / শিক্ষক' : 'Office / Teacher'}
                </button>
              </div>

              {!isOnline && (
                <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 text-xs sm:text-sm text-amber-950 leading-relaxed" role="status">
                  <strong>{lang === 'bn' ? 'এখন ইন্টারনেট সংযোগ নেই। ' : 'You are currently offline. '}</strong>
                  {lang === 'bn'
                    ? 'প্রথমবার লগইন বা নতুন অ্যাকাউন্ট/অ্যাডমিন যুক্ত করতে একবার ইন্টারনেট লাগবে। তবে একবার লগইন করে থাকলে লগআউট না করলে অফলাইনেও কাজ ও সেভ চলবে এবং নেট এলে অটো-আপডেট হবে।'
                    : 'First-time sign-in or adding a new account requires internet once. Once signed in, keep your session active to work offline with automatic cloud sync.'}
                </div>
              )}

              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-3 text-sm text-emerald-950 leading-relaxed">
                {unlockModalTab === 'guardian'
                  ? lang === 'bn'
                    ? 'অফিসে দেওয়া অভিভাবকের মোবাইল নম্বর দিয়েই প্রবেশ করুন। আপনার সন্তানের (এবং সহোদরদের) ফি, বার্তা ও ফলাফল একসঙ্গে দেখতে পারবেন।'
                    : 'Sign in using only the guardian mobile number given to the office. You will see your child’s (and siblings’) fees, messages and results together.'
                  : lang === 'bn'
                    ? 'Google অথবা ইমেইল ও পাসওয়ার্ড — যেটা সুবিধা সেটা দিয়ে প্রবেশ করুন। দুটোই সমানভাবে চলবে।'
                    : 'Sign in with Google or email/password — whichever you prefer. Both work equally.'}
              </div>

              {unlockModalTab === 'guardian' ? (
              <form onSubmit={(e) => void handleGuardianPhoneRollSubmit(e)} className="space-y-3">
                <div>
                  <label htmlFor="guardianPhoneInput" className="block text-sm font-semibold text-slate-700 mb-1">{lang === 'bn' ? 'অভিভাবকের মোবাইল নম্বর' : 'Guardian mobile number'}</label>
                  <input type="tel" required autoComplete="tel" inputMode="tel" id="guardianPhoneInput" value={guardianPhoneInput} onChange={(e) => setGuardianPhoneInput(e.target.value)} placeholder="01XXXXXXXXX" className="w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#136F46] focus:outline-none" />
                </div>
                <details className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
                  <summary className="cursor-pointer text-xs font-semibold text-slate-600 select-none">
                    {lang === 'bn' ? 'রোল বা নাম দিয়ে নির্দিষ্ট করুন (ঐচ্ছিক)' : 'Filter by roll or name (optional)'}
                  </summary>
                  <div className="space-y-2.5 pt-2.5">
                    <div>
                      <label htmlFor="guardianRollInput" className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'bn' ? 'শিক্ষার্থীর রোল নম্বর (ঐচ্ছিক)' : 'Student roll number (optional)'}</label>
                      <input type="text" inputMode="numeric" id="guardianRollInput" value={guardianRollInput} onChange={(e) => setGuardianRollInput(e.target.value)} placeholder={lang === 'bn' ? 'যেমন: ৫' : 'e.g. 5'} className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#136F46] focus:outline-none" />
                    </div>
                    <div>
                      <label htmlFor="guardianStudentNameInput" className="block text-xs font-semibold text-slate-700 mb-1">{lang === 'bn' ? 'শিক্ষার্থীর নাম (ঐচ্ছিক)' : 'Student name (optional)'}</label>
                      <input type="text" id="guardianStudentNameInput" value={guardianStudentNameInput} onChange={(e) => setGuardianStudentNameInput(e.target.value)} className="w-full min-h-[44px] px-3 py-2 text-sm bg-white border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#136F46] focus:outline-none" />
                    </div>
                  </div>
                </details>
                {pinError && <p className="text-sm text-red-700 font-medium" role="alert">{pinError}</p>}
                <button type="submit" disabled={loginBusy} className="w-full min-h-[50px] py-2 text-base font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer">
                  {loginBusy ? (lang === 'bn' ? 'অপেক্ষা করুন…' : 'Please wait…') : (lang === 'bn' ? 'প্রবেশ করুন' : 'Sign in')}
                </button>
                <p className="text-xs text-slate-500 leading-relaxed">
                  {lang === 'bn'
                    ? 'টিপস: শুধু মোবাইল নম্বর দিলেই হবে — বাংলা বা ইংরেজি যেকোনো সংখ্যায় লেখা যাবে। লগইন না হলে মাদ্রাসা অফিসে আপনার মোবাইল নম্বর যাচাই করে সেটিংস থেকে সিঙ্ক করতে বলুন।'
                    : 'Tip: Only your mobile number is needed — Bengali or English digits both work. If login fails, ask the madrasa office to verify your mobile number and sync guardian access in Settings.'}
                </p>
              </form>
              ) : (
              <>
              <form onSubmit={(e) => void handleEmailLoginSubmit(e)} className="space-y-3">
                {loginMode === 'register' && (
                  <>
                    <div>
                      <label htmlFor="loginName" className="block text-sm font-semibold text-slate-700 mb-1">{lang === 'bn' ? 'আপনার নাম' : 'Your name'}</label>
                      <input type="text" required id="loginName" value={loginName} onChange={(e) => setLoginName(e.target.value)} className="w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#136F46] focus:outline-none" />
                    </div>
                    <div>
                      <label htmlFor="requestRoleChoice" className="block text-sm font-semibold text-slate-700 mb-1">{lang === 'bn' ? 'আপনার দায়িত্ব' : 'Your role'}</label>
                      <select
                        id="requestRoleChoice"
                        value={requestRoleChoice}
                        onChange={(e) => setRequestRoleChoice(e.target.value as StaffRole)}
                        className="w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#136F46] focus:outline-none"
                      >
                        <option value="teacher">{lang === 'bn' ? 'বিষয় শিক্ষক' : 'Subject Teacher'}</option>
                        <option value="class_teacher">{lang === 'bn' ? 'শ্রেণি শিক্ষক' : 'Class Teacher'}</option>
                        <option value="head_teacher">{lang === 'bn' ? 'প্রধান শিক্ষক' : 'Head Teacher'}</option>
                        <option value="moderator">{lang === 'bn' ? 'অ্যাকাউন্ট্যান্ট' : 'Accountant'}</option>
                        <option value="admin">{lang === 'bn' ? 'অ্যাডমিন' : 'Admin'}</option>
                      </select>
                    </div>
                  </>
                )}
                <div>
                  <label htmlFor="loginEmail" className="block text-sm font-semibold text-slate-700 mb-1">{lang === 'bn' ? 'ইমেইল' : 'Email'}</label>
                  <input type="email" required autoComplete="email" id="loginEmail" value={loginEmail} onChange={(e) => setLoginEmail(e.target.value)} placeholder="name@example.com" className="w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#092C44] focus:outline-none" />
                </div>
                <div>
                  <label htmlFor="loginPassword" className="block text-sm font-semibold text-slate-700 mb-1">{lang === 'bn' ? 'পাসওয়ার্ড' : 'Password'}</label>
                  <input type="password" required minLength={6} autoComplete={loginMode === 'register' ? 'new-password' : 'current-password'} id="loginPassword" value={loginPassword} onChange={(e) => setLoginPassword(e.target.value)} placeholder="••••••••" className="w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#092C44] focus:outline-none" />
                </div>
                {pinError && <p className="text-sm text-red-700 font-medium" role="alert">{pinError}</p>}
                {resetSentMsg && (
                  <p className="text-xs text-emerald-950 font-medium bg-emerald-50 border border-emerald-200 rounded-xl p-3 leading-relaxed" role="status">
                    {resetSentMsg}
                  </p>
                )}
                <button type="submit" disabled={loginBusy} className="w-full min-h-[50px] py-2 text-base font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer">
                  {loginBusy
                    ? lang === 'bn' ? 'অপেক্ষা করুন…' : 'Please wait…'
                    : loginMode === 'register'
                      ? lang === 'bn' ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create account'
                      : lang === 'bn' ? 'প্রবেশ করুন' : 'Sign in'}
                </button>
              </form>

              <div className="flex items-center gap-3 text-sm font-semibold text-slate-500">
                <span className="h-px flex-1 bg-slate-200" />
                {lang === 'bn' ? 'অথবা' : 'or'}
                <span className="h-px flex-1 bg-slate-200" />
              </div>
              <button type="button" disabled={googleUnlocking} onClick={() => void handleGoogleVerifyUnlock()} className="w-full min-h-[50px] px-4 py-2 text-base font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer">
                {googleUnlocking
                  ? lang === 'bn' ? 'Google যাচাই হচ্ছে…' : 'Verifying with Google…'
                  : lang === 'bn' ? 'Google দিয়ে প্রবেশ করুন' : 'Continue with Google'}
              </button>

              <div className="flex items-center justify-between gap-3 text-sm">
                <button type="button" onClick={() => { setLoginMode(loginMode === 'register' ? 'sign_in' : 'register'); setPinError(null); setResetSentMsg(null); }} className="font-bold text-[#092C44] underline cursor-pointer">
                  {loginMode === 'register'
                    ? lang === 'bn' ? 'আগের অ্যাকাউন্টে প্রবেশ করুন' : 'Sign in instead'
                    : lang === 'bn' ? 'নতুন অ্যাকাউন্ট তৈরি করুন' : 'Create a new account'}
                </button>
                {loginMode === 'sign_in' && (
                  <button type="button" disabled={resetBusy} onClick={() => void handlePasswordReset()} className="font-semibold text-slate-600 underline cursor-pointer disabled:opacity-50">
                    {resetBusy
                      ? lang === 'bn' ? 'পাঠানো হচ্ছে…' : 'Sending…'
                      : lang === 'bn' ? 'পাসওয়ার্ড ভুলে গেছেন?' : 'Forgot password?'}
                  </button>
                )}
              </div>
              </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Android-Style Material 3 Bottom Navigation Bar (mobile & tablet) */}
      <nav
        aria-label={lang === 'bn' ? 'প্রধান নেভিগেশন' : 'Bottom navigation'}
        className={`no-print lg:hidden fixed bottom-0 inset-x-0 z-30 backdrop-blur-md border-t shadow-[0_-6px_24px_rgba(9,44,68,0.08)] pb-safe transition-colors duration-500 ${solar.mobileNavClass}`}
      >
        <div className="grid grid-cols-5 h-[64px] px-1 max-w-xl mx-auto">
          {(() => {
            const isResultSeason = getAcademicSeasonPhase().primaryAction === 'results';
            const preferredOrder: ActiveTab[] =
              portalRole === 'guardian'
                ? isResultSeason
                  ? ['overview', 'results', 'fees', 'routine']
                  : ['overview', 'fees', 'results', 'routine']
                : portalRole === 'head_teacher'
                  ? isResultSeason
                    ? ['overview', 'results', 'students', 'missing_docs']
                    : ['overview', 'students', 'results', 'routine']
                  : portalRole === 'subject_teacher' || portalRole === 'class_teacher'
                    ? isResultSeason
                      ? ['overview', 'results', 'routine', 'messages']
                      : ['overview', 'routine', 'results', 'messages']
                    : portalRole === 'viewer'
                      ? isResultSeason
                        ? ['overview', 'results', 'routine', 'holidays']
                        : ['overview', 'routine', 'holidays', 'results']
                      : isResultSeason
                        ? ['overview', 'results', 'students', 'fees']
                        : ['overview', 'students', 'fees', 'routine'];
            const shortLabel = (tabId: ActiveTab): string => {
              if (tabId === 'overview') return lang === 'bn' ? 'হোম' : 'Home';
              if (tabId === 'students') return lang === 'bn' ? 'শিক্ষার্থী' : 'Students';
              if (tabId === 'fees') return lang === 'bn' ? 'ফি' : 'Fees';
              if (tabId === 'routine') return lang === 'bn' ? 'রুটিন' : 'Routine';
              if (tabId === 'results') return lang === 'bn' ? 'রেজাল্ট' : 'Results';
              if (tabId === 'messages') return lang === 'bn' ? 'বার্তা' : 'Inbox';
              if (tabId === 'holidays') return lang === 'bn' ? 'ছুটি' : 'Notices';
              return navItems.find((n) => n.id === tabId)?.label || tabId;
            };
            const picked = preferredOrder
              .filter((id) => allowedTabsForRole.includes(id))
              .slice(0, 4);
            for (const item of navItems) {
              if (picked.length >= 4) break;
              if (!picked.includes(item.id)) picked.push(item.id);
            }
            const moreHasBadge =
              (canAdmin && accessRequests.some((r) => r.status === 'pending')) ||
              (unreadMessageCount > 0 && !picked.includes('messages'));

            return (
              <>
                {picked.map((tabId) => {
                  const navDef = navItems.find((n) => n.id === tabId);
                  if (!navDef) return null;
                  const Icon = navDef.icon;
                  const isActive = activeTab === tabId;
                  const badge =
                    tabId === 'messages' && unreadMessageCount > 0
                      ? unreadMessageCount
                      : 0;
                  return (
                    <button
                      key={tabId}
                      type="button"
                      onClick={() => navigateTo(tabId)}
                      aria-current={isActive ? 'page' : undefined}
                      className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-transform select-none"
                    >
                      <span
                        className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                          isActive
                            ? solar.headerDarkSurface
                              ? 'bg-[#D4AF37]/20 text-[#F3D98B]'
                              : 'bg-[#092C44]/12 text-[#092C44]'
                            : solar.headerDarkSurface
                              ? 'text-slate-300 hover:text-white'
                              : 'text-slate-500 hover:text-slate-800'
                        }`}
                      >
                        <Icon className={`w-5 h-5 ${isActive ? 'stroke-[2.4]' : 'stroke-[1.9]'}`} />
                        {badge > 0 && (
                          <span
                            className={`absolute -top-1 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-xs font-bold font-mono-tabular flex items-center justify-center ring-2 ${
                              solar.headerDarkSurface ? 'ring-[#0A1827]' : 'ring-white'
                            }`}
                          >
                            {formatNumber(badge, lang)}
                          </span>
                        )}
                      </span>
                      <span
                        className={`text-xs leading-tight truncate max-w-[68px] ${
                          isActive
                            ? solar.headerDarkSurface
                              ? 'font-bold text-[#F3D98B]'
                              : 'font-bold text-[#092C44]'
                            : solar.headerDarkSurface
                              ? 'font-medium text-slate-300'
                              : 'font-medium text-slate-500'
                        }`}
                      >
                        {shortLabel(tabId)}
                      </span>
                    </button>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="min-h-[48px] flex flex-col items-center justify-center gap-0.5 cursor-pointer active:scale-95 transition-transform select-none"
                >
                  <span
                    className={`relative flex items-center justify-center w-14 h-8 rounded-full transition-colors ${
                      !picked.includes(activeTab)
                        ? solar.headerDarkSurface
                          ? 'bg-[#10B981]/20 text-[#6EE7B7]'
                          : 'bg-[#136F46]/12 text-[#136F46]'
                        : solar.headerDarkSurface
                          ? 'text-slate-300 hover:text-white'
                          : 'text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <Menu className="w-5 h-5 stroke-[2]" />
                    {moreHasBadge && (
                      <span
                        className={`absolute top-0.5 right-2.5 w-2 h-2 rounded-full bg-red-600 ring-2 ${
                          solar.headerDarkSurface ? 'ring-[#0A1827]' : 'ring-white'
                        }`}
                      />
                    )}
                  </span>
                  <span
                    className={`text-xs leading-tight ${
                      !picked.includes(activeTab)
                        ? solar.headerDarkSurface
                          ? 'font-bold text-[#6EE7B7]'
                          : 'font-bold text-[#136F46]'
                        : solar.headerDarkSurface
                          ? 'font-medium text-slate-300'
                          : 'font-medium text-slate-500'
                    }`}
                  >
                    {lang === 'bn' ? 'আরও' : 'More'}
                  </span>
                </button>
              </>
            );
          })()}
        </div>
      </nav>

      {/* Upgraded Notification Panel */}
      <NotificationsSheet
        isOpen={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        lang={lang}
        isOfficeManager={isOfficeManager}
        canManageStudents={canManageStudents}
        alerts={notificationAlerts}
        dismissedAlertIds={dismissedAlertIds}
        onDismissAlert={(id) => {
          const merged = Array.from(new Set([...dismissedAlertIds, id]));
          setDismissedAlertIds(merged);
          try {
            window.localStorage.setItem('annahda_dismissed_alerts_v1', JSON.stringify(merged));
          } catch {
            // ignore quota errors
          }
        }}
        onMarkAllRead={() => {
          const merged = Array.from(
            new Set([...dismissedAlertIds, ...notificationAlerts.map((a) => a.id)])
          );
          setDismissedAlertIds(merged);
          try {
            window.localStorage.setItem('annahda_dismissed_alerts_v1', JSON.stringify(merged));
          } catch {
            // ignore quota errors
          }
          showToast(
            lang === 'bn'
              ? 'সকল বিজ্ঞপ্তি পঠিত হিসেবে চিহ্নিত হয়েছে'
              : 'All notifications marked read'
          );
        }}
        onRestoreRead={() => {
          setDismissedAlertIds([]);
          try {
            window.localStorage.removeItem('annahda_dismissed_alerts_v1');
          } catch {
            // ignore
          }
        }}
        incompleteProfiles={incompleteStudentProfiles}
        storageHealth={storageHealth}
        notificationPermission={notificationPermission}
        notificationPrefs={notificationPrefs}
        enablingNotifyStorage={enablingNotifyStorage}
        onEnableNotificationsAndStorage={handleEnableNotificationsAndStorage}
        onTestNotification={handleTestNotification}
        onUpdatePrefs={handleUpdateNotificationPrefs}
        onNavigate={navigateTo}
        onEditStudent={(stu) => {
          returnToNotificationsRef.current = true;
          handleOpenEditStudentModal(stu);
        }}
      />

      {/* Add / Edit Student Modal */}
      <Suspense fallback={null}>
      {modalOpen && (
      <StudentModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          if (returnToNotificationsRef.current) {
            returnToNotificationsRef.current = false;
            setNotificationsOpen(true);
          }
        }}
        onSave={handleSaveStudent}
        onDelete={handleDeleteStudent}
        canDelete={effectiveCanAdmin}
        studentToEdit={editingStudent}
        classes={classes}
        editableClassIds={studentEntryClassIds}
        allStudents={students}
        docTypes={docTypes}
        academicYear={workspace.academicYear}
        defaultClassId={modalDefaultClassId}
        lang={lang}
      />
      )}

      {androidGuideOpen && (
      <AndroidAppGuideModal
        isOpen={androidGuideOpen}
        onClose={() => setAndroidGuideOpen(false)}
        lang={lang}
        onNotify={showToast}
      />
      )}
      </Suspense>

      {/* Offline Status Pill */}
      <OfflineIndicator lang={lang} />

      {/* Save Feedback & Undo Toast */}
      {toastMsg && (
        <div role="status" aria-live="polite" className="no-print fixed bottom-24 lg:bottom-5 right-4 sm:right-5 z-50 inline-flex items-center gap-2.5 px-4 py-3 text-sm font-semibold text-white bg-[#092C44] border border-[#E5A913]/40 rounded-xl shadow-lg animate-crest-fade-up max-w-[92vw]">
          <CheckCircle2 className="w-4 h-4 text-[#E5A913] shrink-0" />
          <span className="truncate">{toastMsg}</span>
          {undoToast && (
            <button
              type="button"
              disabled={undoBusy}
              onClick={async () => {
                setUndoBusy(true);
                const action = undoToast;
                setUndoToast(null);
                try {
                  await action.onUndo();
                  showToast(lang === 'bn' ? 'আগের অবস্থায় ফিরিয়ে আনা হয়েছে' : 'Action undone');
                } catch {
                  showToast(lang === 'bn' ? 'ফিরিয়ে আনা যায়নি — আবার চেষ্টা করুন' : 'Could not undo action');
                } finally {
                  setUndoBusy(false);
                }
              }}
              className="ml-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-[#D4AF37] text-[#092C44] text-xs font-extrabold hover:bg-[#E8C97A] transition-colors cursor-pointer shrink-0 disabled:opacity-60"
            >
              {undoToast.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
