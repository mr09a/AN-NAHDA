import { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Banknote,
  Bell,
  BellRing,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock,
  Database,
  Download,
  Eye,
  FileWarning,
  GraduationCap,
  HardDrive,
  KeyRound,
  LayoutDashboard,
  Lock,
  Menu,
  Pencil,
  RefreshCw,
  Settings,
  ShieldCheck,
  Unlock,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { DailyLogView } from './components/DailyLogView';
import { ExamResultsView } from './components/ExamResultsView';
import { FeesView } from './components/FeesView';
import { HolidaysAndNoticesView } from './components/HolidaysAndNoticesView';
import { OverviewAndClassesView } from './components/OverviewAndClassesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallModal';
import { RoutineView } from './components/RoutineView';
import { SettingsView, type SettingsSection } from './components/SettingsView';
import { StudentModal } from './components/StudentModal';
import { StudentsAndMissingView } from './components/StudentsAndMissingView';
import { AndroidAppGuideModal } from './components/AndroidAppGuideModal';
import {
  applyCleanWebUpdateAndReload,
  BUILT_GITHUB_REPO,
  checkAndRecordPostUpdate,
  checkGithubLatestCommit,
  checkGithubLatestRelease,
  checkGithubPagesLiveVersion,
  getAssetUrl,
  getRememberedGithubRepo,
  inferGithubRepoFromLocation,
  isNativeAndroidApp,
  isRunningInsideBundledApk,
  markGithubCommitSeen,
  normalizeGithubRepo,
  saveRememberedGithubRepo,
  type GithubCommitUpdateInfo,
  type GithubReleaseInfo,
  type LiveWebUpdateInfo,
} from './lib/appVersion';
import { getDualCalendarSnapshot } from './lib/calendar';
import {
  ensureBackHistoryGuard,
  getBackStackDepth,
  popTopBackLayer,
  useBackLayer,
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
  formatGoogleAuthError,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
} from './lib/firebase';
import {
  formatNumber,
  getMissingDocs,
  getPortalRoleMeta,
  toLatinDigits,
  UI_TEXT,
  verifyGuardianAccess,
} from './lib/i18n';
import { isSafeHttpsUrl, verifyPinMatch } from './lib/security';
import {
  cacheWorkspace,
  deleteFeePayment,
  deleteHolidayEntry,
  deleteNoticeEntry,
  deleteRoutineEntry,
  deleteStudentAdmission,
  exportFullWorkspaceBackup,
  findOrCreateDefaultWorkspace,
  getBackupHealthStatus,
  getCachedWorkspace,
  promoteStudentsToClass,
  removeAcademicClass,
  removeDocumentType,
  removeExamSubject,
  removeWorkspaceMember,
  restoreFullWorkspaceBackup,
  saveAcademicClass,
  saveBatchExistingStudents,
  saveDocumentType,
  saveExamResult,
  saveExamSubject,
  saveFeePayment,
  saveHolidayEntry,
  saveNoticeEntry,
  saveRoutineEntry,
  saveStudentAdmission,
  saveWorkspaceMember,
  seedBoardSubjectsForClass,
  seedDefault2026Holidays,
  seedDefaultRoutineForClass,
  toggleStudentDocument,
  updateClassFeeStructure,
  updateWorkspaceProfile,
  type BatchExistingStudentInput,
  type FullWorkspaceBackup,
} from './lib/workspaceService';
import type {
  AcademicClass,
  ActivePortalRole,
  ActiveTab,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  FeePayment,
  HolidayEntry,
  LangMode,
  NoticeEntry,
  RoutineEntry,
  StaffRole,
  StudentAdmission,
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
  const [workspace, setWorkspace] = useState<Workspace | null>(() => getCachedWorkspace());
  const [workspaceLoading, setWorkspaceLoading] = useState<boolean>(() => !getCachedWorkspace());
  const [bootSplashDone, setBootSplashDone] = useState<boolean>(() => Boolean(getCachedWorkspace()));
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Unlock Mode: 'viewer' | 'guardian' | 'staff_pin' | 'admin_pin' | 'google'
  // Persisted in localStorage + sessionStorage so installed Android APKs keep sessions across restarts.
  const [unlockMode, setUnlockMode] = useState<
    'viewer' | 'guardian' | 'staff_pin' | 'admin_pin' | 'google'
  >(() => {
    try {
      const saved =
        localStorage.getItem('annahda_unlock_mode') ||
        sessionStorage.getItem('annahda_unlock_mode');
      if (
        saved === 'staff_pin' ||
        saved === 'admin_pin' ||
        saved === 'google' ||
        saved === 'guardian'
      ) {
        return saved;
      }
      return sessionStorage.getItem('annahda_unlocked') === 'true' ? 'staff_pin' : 'viewer';
    } catch {
      return 'viewer';
    }
  });
  const [verifiedEmail, setVerifiedEmail] = useState<string | null>(() => {
    try {
      return (
        localStorage.getItem('annahda_verified_email') ||
        sessionStorage.getItem('annahda_verified_email')
      );
    } catch {
      return null;
    }
  });
  const [guardianPhoneKey, setGuardianPhoneKey] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('annahda_guardian_phone') ||
        sessionStorage.getItem('annahda_guardian_phone') ||
        ''
      );
    } catch {
      return '';
    }
  });
  const [guardianVerifyKey, setGuardianVerifyKey] = useState<string>(() => {
    try {
      return (
        localStorage.getItem('annahda_guardian_verify') ||
        sessionStorage.getItem('annahda_guardian_verify') ||
        ''
      );
    } catch {
      return '';
    }
  });
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [unlockModalTab, setUnlockModalTab] = useState<
    'guardian' | 'staff_pin' | 'admin_pin' | 'google'
  >('guardian');
  const [staffPinInput, setStaffPinInput] = useState('');
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPinInput, setAdminPinInput] = useState('');
  const [guardianPhoneInput, setGuardianPhoneInput] = useState('');
  const [guardianVerifyInput, setGuardianVerifyInput] = useState('');
  const [pinError, setPinError] = useState<string | null>(null);

  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [examSubjects, setExamSubjects] = useState<ExamSubject[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
  const [feePayments, setFeePayments] = useState<FeePayment[]>([]);
  const [routines, setRoutines] = useState<RoutineEntry[]>([]);
  const [holidays, setHolidays] = useState<HolidayEntry[]>([]);
  const [notices, setNotices] = useState<NoticeEntry[]>([]);
  const [dailyLogs, setDailyLogs] = useState<DailyLog[]>([]);
  const [dataLoading, setDataLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [navHistory, setNavHistory] = useState<
    Array<{ tab: ActiveTab; filterClassId: string; filterMissingDocId: string }>
  >([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filterClassId, setFilterClassId] = useState<string>('all');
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
  const [emergencyBackupDismissed, setEmergencyBackupDismissed] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [notificationsOpen, setNotificationsOpen] = useState<boolean>(false);
  const [notificationPrefs, setNotificationPrefs] = useState<NotificationPrefs>(() =>
    getNotificationPrefs()
  );
  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getBrowserNotificationPermission());
  const [storageHealth, setStorageHealth] = useState<StorageHealthSnapshot | null>(null);
  const [enablingNotifyStorage, setEnablingNotifyStorage] = useState<boolean>(false);

  const workspaceInitStarted = useRef(false);
  const handleBackRef = useRef<(fromSystemBack?: boolean) => void>(() => {});
  const exitConfirmUntilRef = useRef<number>(0);
  const lastBackHandledAtRef = useRef<number>(0);
  const programmaticExitRef = useRef<boolean>(false);

  if (fatalError) {
    throw fatalError;
  }

  // Live 24-hour clock ticker & smooth brand opening splash gate
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (bootSplashDone) return;
    const splashTimer = setTimeout(() => setBootSplashDone(true), 550);
    return () => clearTimeout(splashTimer);
  }, [bootSplashDone]);

  const showToast = (msg: string) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3000);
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

  // 1. Initialize default workspace on mount (instant when cached, silent background verify)
  useEffect(() => {
    if (workspaceInitStarted.current) return;
    workspaceInitStarted.current = true;

    let cancelled = false;
    const hasCached = Boolean(getCachedWorkspace());
    if (!hasCached) {
      setWorkspaceLoading(true);
    }

    (async () => {
      try {
        const ws = await findOrCreateDefaultWorkspace();
        if (!cancelled) {
          setWorkspace(ws);
        }
      } catch (err) {
        if (!cancelled && !hasCached) {
          setFatalError(err instanceof Error ? err : new Error(String(err)));
        }
      } finally {
        if (!cancelled) setWorkspaceLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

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

  // 2. Live Firestore listeners for madrasa-annahda-global (keyed strictly by workspace.id so background refresh never double-loads)
  const activeWorkspaceId = workspace?.id || null;
  useEffect(() => {
    if (!activeWorkspaceId) return;

    setDataLoading(true);
    const loadedKeys = new Set<'classes' | 'docTypes' | 'students'>();
    const markLoaded = (key: 'classes' | 'docTypes' | 'students') => {
      loadedKeys.add(key);
      if (loadedKeys.size >= 3) setDataLoading(false);
    };

    const handleSubError = (err: unknown, path: string) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        setFatalError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    };

    const classesPath = `workspaces/${activeWorkspaceId}/classes`;
    const unsubClasses = onSnapshot(
      query(collection(db, classesPath), orderBy('order', 'asc'), limit(50)),
      (snap) => {
        setClasses(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AcademicClass, 'id'>) }))
        );
        markLoaded('classes');
      },
      (err) => handleSubError(err, classesPath)
    );

    const docsPath = `workspaces/${activeWorkspaceId}/documentTypes`;
    const unsubDocs = onSnapshot(
      query(collection(db, docsPath), orderBy('order', 'asc'), limit(100)),
      (snap) => {
        setDocTypes(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DocumentType, 'id'>) }))
        );
        markLoaded('docTypes');
      },
      (err) => handleSubError(err, docsPath)
    );

    const studentsPath = `workspaces/${activeWorkspaceId}/students`;
    const unsubStudents = onSnapshot(
      query(collection(db, studentsPath), limit(500)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<StudentAdmission, 'id'>),
        }));
        setStudents(list);
        markLoaded('students');
      },
      (err) => handleSubError(err, studentsPath)
    );

    const membersPath = `workspaces/${activeWorkspaceId}/members`;
    const unsubMembers = onSnapshot(
      query(collection(db, membersPath), limit(50)),
      (snap) => {
        setMembers(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<WorkspaceMember, 'id'>) }))
        );
      },
      (err) => handleSubError(err, membersPath)
    );

    const subjectsPath = `workspaces/${activeWorkspaceId}/examSubjects`;
    const unsubSubjects = onSnapshot(
      query(collection(db, subjectsPath), orderBy('order', 'asc'), limit(200)),
      (snap) => {
        setExamSubjects(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExamSubject, 'id'>) }))
        );
      },
      (err) => handleSubError(err, subjectsPath)
    );

    const resultsPath = `workspaces/${activeWorkspaceId}/examResults`;
    const unsubResults = onSnapshot(
      query(collection(db, resultsPath), limit(500)),
      (snap) => {
        setExamResults(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ExamResult, 'id'>) }))
        );
      },
      (err) => handleSubError(err, resultsPath)
    );

    const logsPath = `workspaces/${activeWorkspaceId}/dailyLogs`;
    const unsubLogs = onSnapshot(
      query(collection(db, logsPath), orderBy('createdAt', 'desc'), limit(300)),
      (snap) => {
        setDailyLogs(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<DailyLog, 'id'>) }))
        );
      },
      (err) => handleSubError(err, logsPath)
    );

    const feesPath = `workspaces/${activeWorkspaceId}/feePayments`;
    const unsubFees = onSnapshot(
      query(collection(db, feesPath), orderBy('createdAt', 'desc'), limit(500)),
      (snap) => {
        setFeePayments(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FeePayment, 'id'>) }))
        );
      },
      (err) => handleSubError(err, feesPath)
    );

    const routinesPath = `workspaces/${activeWorkspaceId}/routines`;
    const unsubRoutines = onSnapshot(
      query(collection(db, routinesPath), limit(500)),
      (snap) => {
        setRoutines(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<RoutineEntry, 'id'>) }))
        );
      },
      (err) => handleSubError(err, routinesPath)
    );

    const holidaysPath = `workspaces/${activeWorkspaceId}/holidays`;
    const unsubHolidays = onSnapshot(
      query(collection(db, holidaysPath), orderBy('startDate', 'asc'), limit(200)),
      (snap) => {
        setHolidays(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<HolidayEntry, 'id'>) }))
        );
      },
      (err) => handleSubError(err, holidaysPath)
    );

    const noticesPath = `workspaces/${activeWorkspaceId}/notices`;
    const unsubNotices = onSnapshot(
      query(collection(db, noticesPath), orderBy('createdAt', 'desc'), limit(200)),
      (snap) => {
        setNotices(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<NoticeEntry, 'id'>) }))
        );
      },
      (err) => handleSubError(err, noticesPath)
    );

    return () => {
      unsubClasses();
      unsubDocs();
      unsubStudents();
      unsubMembers();
      unsubSubjects();
      unsubResults();
      unsubLogs();
      unsubFees();
      unsubRoutines();
      unsubHolidays();
      unsubNotices();
    };
  }, [activeWorkspaceId]);

  // Complete Google Sign-In redirect if returning inside Android APK WebView
  useEffect(() => {
    if (!workspace) return;
    let active = true;
    void (async () => {
      try {
        const rawEmail = await consumePendingGoogleRedirect();
        if (!active || !rawEmail) return;
        const email = rawEmail.trim().toLowerCase();
        const ownerEmail = (workspace.ownerEmail || '').trim().toLowerCase();
        const isPrimaryAdmin =
          email === 'aaalamin804@gmail.com' || (ownerEmail && email === ownerEmail);
        const member = members.find((m) => m.email.toLowerCase() === email);
        if (!isPrimaryAdmin && !member) return;

        setUnlockMode('google');
        setVerifiedEmail(email);
        try {
          localStorage.setItem('annahda_unlock_mode', 'google');
          localStorage.setItem('annahda_verified_email', email);
          sessionStorage.setItem('annahda_unlock_mode', 'google');
          sessionStorage.setItem('annahda_verified_email', email);
          sessionStorage.removeItem('annahda_unlocked');
        } catch {
          // ignore
        }
        setPinModalOpen(false);
      } catch {
        // ignore redirect errors
      }
    })();
    return () => {
      active = false;
    };
  }, [workspace, members]);

  const effectiveGithubRepo = useMemo(
    () =>
      normalizeGithubRepo(
        workspace?.githubRepo ||
          BUILT_GITHUB_REPO ||
          getRememberedGithubRepo() ||
          inferGithubRepoFromLocation() ||
          ''
      ),
    [workspace?.githubRepo]
  );

  // Check GitHub Releases (.APK), GitHub Pages live build (version.json), and latest commits on boot & resume
  useEffect(() => {
    if (!effectiveGithubRepo) return;
    saveRememberedGithubRepo(effectiveGithubRepo);
    let active = true;

    const runUpdateChecks = async () => {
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
          !document.querySelector('[role="dialog"]')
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

  // Global Back Button listener (Browser popstate + Capacitor Android hardware Back)
  // Always closes open documents/modals -> drawers -> visited history -> overview BEFORE exiting.
  useEffect(() => {
    try {
      window.history.replaceState({ annahdaRoot: true }, '');
      ensureBackHistoryGuard('rootGuard');
    } catch {
      // ignore restricted history environments
    }

    const onPopState = () => {
      if (programmaticExitRef.current) return;
      handleBackRef.current(true);
    };
    window.addEventListener('popstate', onPopState);

    let capRemove: (() => void) | null = null;
    const capAppPlugin = (window as unknown as {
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
    }).Capacitor?.Plugins?.App;

    if (capAppPlugin?.addListener) {
      const maybePromise = capAppPlugin.addListener('backButton', () => {
        handleBackRef.current(true);
      });
      if (maybePromise && typeof (maybePromise as Promise<{ remove: () => void }>).then === 'function') {
        void (maybePromise as Promise<{ remove: () => void }>).then((handle) => {
          capRemove = () => handle.remove();
        });
      } else if (maybePromise && typeof (maybePromise as { remove: () => void }).remove === 'function') {
        capRemove = () => (maybePromise as { remove: () => void }).remove();
      }
    }

    return () => {
      window.removeEventListener('popstate', onPopState);
      capRemove?.();
    };
  }, []);

  // Strict RBAC + Role-Based Dashboard Resolution:
  // - Viewer: public read-only
  // - Guardian: verified by Guardian Mobile + Student Roll/Admission/Name (family-scoped)
  // - Moderator (Staff PIN / moderator email): daily office operations without admin system lock
  // - Class Teacher (teacher with assignedClassIds): homeroom class-scoped access
  // - Subject Teacher (teacher with empty assignedClassIds): teaching schedule & exam marks entry
  // - Admin (primary owner / admin member): full madrasa control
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
    if (unlockMode === 'guardian') {
      const check =
        guardianPhoneKey && guardianVerifyKey
          ? verifyGuardianAccess(students, classes, guardianPhoneKey, guardianVerifyKey)
          : { matchedStudents: [], primaryStudent: null, errorReason: 'not_found' as const };
      return {
        portalRole: 'guardian' as ActivePortalRole,
        activeMember: null as WorkspaceMember | null,
        guardianStudents: check.matchedStudents,
        isEditorUnlocked: false,
        currentUserRole: 'teacher' as StaffRole,
        editableClassIds: [] as string[],
        canAdmin: false,
        canManageSubjects: false,
      };
    }

    if (unlockMode === 'viewer') {
      return {
        portalRole: 'viewer' as ActivePortalRole,
        activeMember: null as WorkspaceMember | null,
        guardianStudents: [] as StudentAdmission[],
        isEditorUnlocked: false,
        currentUserRole: 'teacher' as StaffRole,
        editableClassIds: [] as string[],
        canAdmin: false,
        canManageSubjects: false,
      };
    }

    if (unlockMode === 'staff_pin') {
      return {
        portalRole: 'moderator' as ActivePortalRole,
        activeMember: null as WorkspaceMember | null,
        guardianStudents: [] as StudentAdmission[],
        isEditorUnlocked: true,
        currentUserRole: 'moderator' as StaffRole,
        editableClassIds: null,
        canAdmin: false,
        canManageSubjects: true,
      };
    }

    const email = (verifiedEmail || '').trim().toLowerCase();
    const ownerEmail = (workspace?.ownerEmail || '').trim().toLowerCase();
    const isPrimaryAdmin =
      email === 'aaalamin804@gmail.com' || (ownerEmail && email === ownerEmail);
    const member = members.find((m) => m.email.toLowerCase() === email) || null;

    if (isPrimaryAdmin || member?.role === 'admin') {
      return {
        portalRole: 'admin' as ActivePortalRole,
        activeMember: member,
        guardianStudents: [] as StudentAdmission[],
        isEditorUnlocked: true,
        currentUserRole: 'admin' as StaffRole,
        editableClassIds: null,
        canAdmin: true,
        canManageSubjects: true,
      };
    }

    if (member?.role === 'moderator') {
      return {
        portalRole: 'moderator' as ActivePortalRole,
        activeMember: member,
        guardianStudents: [] as StudentAdmission[],
        isEditorUnlocked: true,
        currentUserRole: 'moderator' as StaffRole,
        editableClassIds: null,
        canAdmin: false,
        canManageSubjects: true,
      };
    }

    if (member?.role === 'teacher') {
      const hasClasses = member.assignedClassIds.length > 0;
      return {
        portalRole: (hasClasses ? 'class_teacher' : 'subject_teacher') as ActivePortalRole,
        activeMember: member,
        guardianStudents: [] as StudentAdmission[],
        isEditorUnlocked: true,
        currentUserRole: 'teacher' as StaffRole,
        editableClassIds: member.assignedClassIds,
        canAdmin: false,
        canManageSubjects: false,
      };
    }

    return {
      portalRole: 'viewer' as ActivePortalRole,
      activeMember: null as WorkspaceMember | null,
      guardianStudents: [] as StudentAdmission[],
      isEditorUnlocked: false,
      currentUserRole: 'teacher' as StaffRole,
      editableClassIds: [] as string[],
      canAdmin: false,
      canManageSubjects: false,
    };
  }, [
    unlockMode,
    verifiedEmail,
    workspace?.ownerEmail,
    members,
    guardianPhoneKey,
    guardianVerifyKey,
    students,
    classes,
  ]);

  const guardianStudentIdSet = useMemo(
    () => new Set(guardianStudents.map((s) => s.id)),
    [guardianStudents]
  );

  const isOfficeManager = portalRole === 'admin' || portalRole === 'moderator';
  const canManageStudents =
    portalRole === 'admin' || portalRole === 'moderator' || portalRole === 'class_teacher';

  const hijriOffsetDays = workspace?.hijriOffsetDays ?? 0;
  const dualCalendar = useMemo(
    () => getDualCalendarSnapshot(now, hijriOffsetDays),
    [now, hijriOffsetDays]
  );

  const missingDocsCount = useMemo(() => {
    let count = 0;
    for (const s of students) {
      if (s.studentType === 'existing') continue;
      if (portalRole === 'class_teacher' && editableClassIds && !editableClassIds.includes(s.classId)) {
        continue;
      }
      const { missingRequired } = getMissingDocs(s, docTypes);
      if (missingRequired.length > 0) count += 1;
    }
    return count;
  }, [students, docTypes, portalRole, editableClassIds]);

  const backupHealth = useMemo(() => {
    void backupHealthTick;
    return getBackupHealthStatus(students.length);
  }, [students.length, backupHealthTick]);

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
      for (const s of students) {
        if (portalRole === 'class_teacher' && editableClassIds && !editableClassIds.includes(s.classId)) {
          continue;
        }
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
      const activeClassIds = new Set(students.map((s) => s.classId));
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
    students,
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
              ? `${formatNumber(students.length, 'bn')} জন শিক্ষার্থীর কোনো পূর্ণ ব্যাকআপ নেওয়া হয়নি।`
              : `No backup saved yet for ${students.length} students.`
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
            ? `${formatNumber(incompleteStudentProfiles.length, 'bn')} জন শিক্ষার্থীর তথ্য ফাঁকা / অসম্পূর্ণ`
            : `${incompleteStudentProfiles.length} students have blank profile fields`,
        desc:
          lang === 'bn'
            ? coreCount > 0
              ? `${formatNumber(coreCount, 'bn')} জনের পিতা-মাতা/মোবাইল/ঠিকানা ফাঁকা আছে — নিচের তালিকা থেকে ১ ক্লিকেই পূরণ করুন।`
              : 'জন্ম তারিখ বা জন্ম নিবন্ধন নম্বর ফাঁকা আছে — নিচের তালিকা থেকে পূরণ করতে পারেন।'
            : 'Tap any student below to fill in their blank details.',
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

    const todayStr = now.toISOString().slice(0, 10);
    const tomorrowStr = new Date(now.getTime() + 86400_000).toISOString().slice(0, 10);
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
    students.length,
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
      } else if (backupHealth.isEmergencyDue && students.length > 0) {
        void sendDeviceNotification(
          lang === 'bn'
            ? 'জরুরি ডেটা ব্যাকআপ সতর্কতা'
            : 'Emergency Data Backup Alert',
          lang === 'bn'
            ? `${formatNumber(students.length, 'bn')} জন শিক্ষার্থীর পূর্ণ ব্যাকআপ (.json) ডাউনলোড করে রাখুন।`
            : `Please download a fresh JSON backup for ${students.length} students.`,
          { tag: 'emergency-backup-due', cooldownMs: 24 * 3600_000 }
        );
      }
    }

    if (notificationPrefs.noticesAndHolidays) {
      const todayStr = now.toISOString().slice(0, 10);
      const tomorrowStr = new Date(now.getTime() + 86400_000).toISOString().slice(0, 10);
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

    if (notificationPrefs.appUpdates && (liveWebUpdate?.hasNewerWebBuild || releaseInfo?.hasNewerBuild)) {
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
    students.length,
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
    switch (portalRole) {
      case 'admin':
        return [
          'overview',
          'routine',
          'holidays',
          'fees',
          'daily_log',
          'classes',
          'students',
          'missing_docs',
          'results',
          'settings',
        ];
      case 'moderator':
        return [
          'overview',
          'fees',
          'daily_log',
          'students',
          'missing_docs',
          'classes',
          'routine',
          'holidays',
          'results',
        ];
      case 'class_teacher':
        return [
          'overview',
          'classes',
          'students',
          'missing_docs',
          'fees',
          'results',
          'routine',
          'holidays',
          'daily_log',
        ];
      case 'subject_teacher':
        return ['overview', 'routine', 'results', 'holidays'];
      case 'guardian':
        return ['overview', 'fees', 'results', 'routine', 'holidays'];
      default:
        return ['overview', 'routine', 'holidays'];
    }
  }, [portalRole]);

  useEffect(() => {
    if (!allowedTabsForRole.includes(activeTab)) {
      setActiveTab('overview');
      setNavHistory([]);
    }
  }, [allowedTabsForRole, activeTab]);

  const t = UI_TEXT[lang];

  if (workspaceLoading || !workspace || !bootSplashDone) {
    return (
      <div className="min-h-[100dvh] bg-[#F6F8FA] flex flex-col items-center justify-center p-6 text-center relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913]" />
        <div className="relative w-28 h-28 flex items-center justify-center mb-5 animate-crest-fade-up">
          <div className="absolute inset-0 rounded-full border-2 border-[#E5A913]/25" />
          <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-[#E5A913] border-r-[#136F46] animate-crest-orbit" />
          <div className="w-20 h-20 rounded-2xl bg-white border border-slate-200 shadow-sm p-2.5 flex items-center justify-center">
            <img
              src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
              alt="An-Nahda Madrasa"
              referrerPolicy="no-referrer"
              className="w-full h-full object-contain"
            />
          </div>
        </div>
        <p className="text-[11px] font-semibold text-[#136F46] tracking-wide mb-1 animate-crest-fade-up">
          {lang === 'bn' ? 'বিসমিল্লাহির রাহমানির রাহিম' : 'Bismillahir Rahmanir Rahim'}
        </p>
        <h2 className="font-display text-lg font-bold text-[#092C44] animate-crest-fade-up">
          {lang === 'bn' ? 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা' : 'An-Nahda Global Model Madrasa'}
        </h2>
        <p className="text-xs text-slate-500 mt-1 animate-crest-fade-up">
          {lang === 'bn' ? 'ডিজিটাল অফিস পোর্টাল চালু হচ্ছে...' : 'Opening Digital Office Portal...'}
        </p>
        <div className="w-44 h-1 bg-[#092C44]/10 rounded-full overflow-hidden mt-4">
          <div className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] animate-crest-sweep" />
        </div>
      </div>
    );
  }

  const madrasaTitle =
    lang === 'bn' ? workspace.madrasaNameBn : workspace.madrasaNameEn;
  const canAdminOrMod = canAdmin || canManageSubjects;

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const legacyFallback =
      !workspace?.staffPinHash && !workspace?.staffPin ? '1234' : workspace?.staffPin;
    const isValid = await verifyPinMatch(
      workspace.id,
      staffPinInput,
      workspace?.staffPinHash,
      legacyFallback
    );
    if (isValid) {
      setUnlockMode('staff_pin');
      setVerifiedEmail(null);
      setPreviewRole(null);
      try {
        localStorage.setItem('annahda_unlock_mode', 'staff_pin');
        localStorage.removeItem('annahda_verified_email');
        sessionStorage.setItem('annahda_unlock_mode', 'staff_pin');
        sessionStorage.removeItem('annahda_verified_email');
        sessionStorage.removeItem('annahda_unlocked');
      } catch {
        // ignore
      }
      setPinModalOpen(false);
      setStaffPinInput('');
      setPinError(null);
      showToast(lang === 'bn' ? 'স্টাফ এডিটিং মোড আনলক হয়েছে' : 'Staff edit mode unlocked');
    } else {
      setPinError(
        lang === 'bn'
          ? 'ভুল পিন! সঠিক স্টাফ পিন দিন।'
          : 'Incorrect Staff PIN!'
      );
    }
  };

  const handleAdminPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const email = adminEmailInput.trim().toLowerCase();
    const ownerEmail = (workspace.ownerEmail || '').trim().toLowerCase();
    const isPrimaryAdmin =
      email === 'aaalamin804@gmail.com' || (ownerEmail && email === ownerEmail);
    const member = members.find((m) => m.email.toLowerCase() === email);

    if (!isPrimaryAdmin && !member) {
      setPinError(
        lang === 'bn'
          ? `এই জিমেইলটি (${adminEmailInput.trim()}) স্টাফ বা অ্যাডমিন তালিকায় যুক্ত নেই। অ্যাডমিনকে সেটিংস → স্টাফ রোলে যুক্ত করতে বলুন।`
          : `Email (${adminEmailInput.trim()}) is not in the authorized staff list.`
      );
      return;
    }

    const enteredPin = adminPinInput.trim();
    const isAdminAccount = isPrimaryAdmin || member?.role === 'admin';
    const hasPersonalPin = Boolean(
      (member?.accessPinHash && member.accessPinHash.startsWith('sha256:')) ||
        (member?.accessPin && member.accessPin.trim().length > 0)
    );

    const memberPersonalValid = member
      ? await verifyPinMatch(workspace.id, enteredPin, member.accessPinHash, member.accessPin)
      : false;
    const adminFallback =
      !workspace?.adminPinHash && !workspace?.adminPin ? '7860' : workspace?.adminPin;
    const staffFallback =
      !workspace?.staffPinHash && !workspace?.staffPin ? '1234' : workspace?.staffPin;

    const adminValid = isAdminAccount
      ? await verifyPinMatch(workspace.id, enteredPin, workspace?.adminPinHash, adminFallback)
      : false;
    const staffValid =
      !isAdminAccount && !hasPersonalPin
        ? await verifyPinMatch(workspace.id, enteredPin, workspace?.staffPinHash, staffFallback)
        : false;

    const pinValid = memberPersonalValid || adminValid || staffValid;

    if (!pinValid) {
      setPinError(
        lang === 'bn'
          ? 'ভুল পিন! সঠিক গোপন পিন দিন।'
          : 'Incorrect PIN! Please enter the valid PIN.'
      );
      return;
    }

    setUnlockMode('admin_pin');
    setVerifiedEmail(email);
    setPreviewRole(null);
    try {
      localStorage.setItem('annahda_unlock_mode', 'admin_pin');
      localStorage.setItem('annahda_verified_email', email);
      sessionStorage.setItem('annahda_unlock_mode', 'admin_pin');
      sessionStorage.setItem('annahda_verified_email', email);
      sessionStorage.removeItem('annahda_unlocked');
    } catch {
      // ignore
    }
    setPinModalOpen(false);
    setAdminPinInput('');
    setPinError(null);

    const roleLabelBn = isAdminAccount
      ? 'অ্যাডমিন'
      : member?.role === 'moderator'
        ? 'মডারেটর'
        : member && member.assignedClassIds.length > 0
          ? 'শ্রেণি শিক্ষক'
          : 'বিষয় শিক্ষক';
    const roleLabelEn = isAdminAccount
      ? 'Admin'
      : member?.role === 'moderator'
        ? 'Moderator'
        : member && member.assignedClassIds.length > 0
          ? 'Class Teacher'
          : 'Subject Teacher';

    showToast(
      lang === 'bn'
        ? `${roleLabelBn} হিসেবে লগইন হয়েছে (${email})`
        : `Signed in as ${roleLabelEn} (${email})`
    );
  };

  const handleGoogleVerifyUnlock = async () => {
    setGoogleUnlocking(true);
    setPinError(null);
    try {
      const rawEmail = await signInWithGoogle();
      if (!rawEmail) return;
      const email = rawEmail.trim().toLowerCase();
      const ownerEmail = (workspace.ownerEmail || '').trim().toLowerCase();
      const isPrimaryAdmin = email === 'aaalamin804@gmail.com' || (ownerEmail && email === ownerEmail);
      const member = members.find((m) => m.email.toLowerCase() === email);

      if (!isPrimaryAdmin && !member) {
        setPinError(
          lang === 'bn'
            ? `এই জিমেইলটি (${rawEmail}) অ্যাডমিন বা অনুমোদিত স্টাফ তালিকায় নেই।`
            : `This Google account (${rawEmail}) is not in the authorized staff list.`
        );
        return;
      }

      setUnlockMode('google');
      setVerifiedEmail(email);
      setPreviewRole(null);
      try {
        localStorage.setItem('annahda_unlock_mode', 'google');
        localStorage.setItem('annahda_verified_email', email);
        sessionStorage.setItem('annahda_unlock_mode', 'google');
        sessionStorage.setItem('annahda_verified_email', email);
        sessionStorage.removeItem('annahda_unlocked');
      } catch {
        // ignore
      }
      setPinModalOpen(false);
      const isAdm = isPrimaryAdmin || member?.role === 'admin';
      showToast(
        lang === 'bn'
          ? `${isAdm ? 'অ্যাডমিন' : 'স্টাফ'} হিসেবে (${rawEmail}) আনলক হয়েছে`
          : `Unlocked as ${isAdm ? 'Admin' : 'Staff'} (${rawEmail})`
      );
    } catch (err) {
      setPinError(formatGoogleAuthError(err, lang));
    } finally {
      setGoogleUnlocking(false);
    }
  };

  const handleGuardianLoginSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = verifyGuardianAccess(students, classes, guardianPhoneInput, guardianVerifyInput);
    if (res.errorReason === 'invalid_phone') {
      setPinError(
        lang === 'bn'
          ? 'সঠিক ১১ সংখ্যার অভিভাবক মোবাইল নম্বর লিখুন।'
          : 'Please enter a valid 11-digit guardian phone number.'
      );
      return;
    }
    if (res.errorReason === 'not_found') {
      setPinError(
        lang === 'bn'
          ? 'এই মোবাইল নম্বর দিয়ে কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি। অফিসে যোগাযোগ করে নম্বর যাচাই করুন।'
          : 'No student record found matching this phone number.'
      );
      return;
    }
    if (res.errorReason === 'verification_mismatch') {
      setPinError(
        lang === 'bn'
          ? 'মোবাইল নম্বর মিলেছে, তবে শিক্ষার্থীর রোল, ভর্তি নম্বর বা নাম মেলেনি। আবার যাচাই করুন।'
          : 'Phone matched, but student roll, admission no, or name did not match.'
      );
      return;
    }

    const cleanPhone = guardianPhoneInput.trim();
    const cleanVerify = guardianVerifyInput.trim();
    setUnlockMode('guardian');
    setVerifiedEmail(null);
    setPreviewRole(null);
    setGuardianPhoneKey(cleanPhone);
    setGuardianVerifyKey(cleanVerify);
    try {
      localStorage.setItem('annahda_unlock_mode', 'guardian');
      localStorage.setItem('annahda_guardian_phone', cleanPhone);
      localStorage.setItem('annahda_guardian_verify', cleanVerify);
      localStorage.removeItem('annahda_verified_email');
      sessionStorage.setItem('annahda_unlock_mode', 'guardian');
      sessionStorage.setItem('annahda_guardian_phone', cleanPhone);
      sessionStorage.setItem('annahda_guardian_verify', cleanVerify);
      sessionStorage.removeItem('annahda_verified_email');
      sessionStorage.removeItem('annahda_unlocked');
    } catch {
      // ignore
    }
    setActiveTab('overview');
    setNavHistory([]);
    setPinModalOpen(false);
    setPinError(null);
    const firstChild = res.matchedStudents[0];
    showToast(
      lang === 'bn'
        ? `স্বাগতম — ${firstChild?.nameBn || 'সন্তান'}-এর অভিভাবক পোর্টাল চালু হয়েছে`
        : `Welcome to Guardian Portal (${firstChild?.nameEn || firstChild?.nameBn || 'Student'})`
    );
  };

  const handleLockSession = () => {
    setUnlockMode('viewer');
    setVerifiedEmail(null);
    setPreviewRole(null);
    setGuardianPhoneKey('');
    setGuardianVerifyKey('');
    try {
      localStorage.removeItem('annahda_unlock_mode');
      localStorage.removeItem('annahda_verified_email');
      localStorage.removeItem('annahda_guardian_phone');
      localStorage.removeItem('annahda_guardian_verify');
      sessionStorage.removeItem('annahda_unlock_mode');
      sessionStorage.removeItem('annahda_verified_email');
      sessionStorage.removeItem('annahda_guardian_phone');
      sessionStorage.removeItem('annahda_guardian_verify');
      sessionStorage.removeItem('annahda_unlocked');
    } catch {
      // ignore
    }
    setActiveTab('overview');
    setNavHistory([]);
    showToast(lang === 'bn' ? 'সেশন লগআউট সম্পন্ন হয়েছে' : 'Signed out cleanly');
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
      } else {
        showToast(
          lang === 'bn'
            ? 'আপনার অ্যাপটি সর্বশেষ ভার্সনে আছে'
            : 'App is already up to date'
        );
      }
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
    tab: 'guardian' | 'staff_pin' | 'admin_pin' | 'google' = 'guardian'
  ) => {
    setUnlockModalTab(tab);
    setPinError(null);
    setPinModalOpen(true);
  };

  const verifyUnlockOrPrompt = (actionTitleBn: string) => {
    if (isEditorUnlocked) return true;
    openUnlockModal('admin_pin');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} করার জন্য আপনার ইমেইল ও পিন বা অফিস পিন দিয়ে লগইন করুন`
        : 'Please unlock with Email & PIN or Staff PIN to proceed'
    );
    return false;
  };

  const verifyAdminOrPrompt = (actionTitleBn: string) => {
    if (canAdmin) return true;
    openUnlockModal('admin_pin');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} শুধুমাত্র অ্যাডমিন ইমেইল-পিন বা Google দিয়ে করা যাবে`
        : 'Admin Email & PIN or Google verification required'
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
    { id: 'fees', label: portalRole === 'guardian' ? (lang === 'bn' ? 'বেতন ও রসিদ' : 'Fees & Receipts') : t.navFees, icon: Banknote },
    { id: 'daily_log', label: t.navDailyLog, icon: Clock },
    { id: 'classes', label: t.navClasses, icon: GraduationCap },
    {
      id: 'students',
      label: t.navStudents,
      icon: Users,
      count:
        portalRole === 'class_teacher' && editableClassIds
          ? students.filter((s) => editableClassIds.includes(s.classId)).length
          : students.length,
    },
    { id: 'missing_docs', label: t.navMissing, icon: FileWarning, count: missingDocsCount },
    { id: 'results', label: portalRole === 'guardian' ? (lang === 'bn' ? 'ফলাফল ও মার্কশিট' : 'Results') : t.navResults, icon: Award },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const navItems = allNavItems.filter((item) => allowedTabsForRole.includes(item.id));
  const roleMeta = getPortalRoleMeta(portalRole, lang);
  const displayRole: ActivePortalRole = canAdmin && previewRole ? previewRole : portalRole;
  const isPreviewingOtherRole = canAdmin && previewRole !== null && previewRole !== portalRole;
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
    const sameSpot =
      nextTab === activeTab &&
      (opts?.classId === undefined || opts.classId === filterClassId) &&
      (opts?.missingDocId === undefined || opts.missingDocId === filterMissingDocId);

    if (!sameSpot) {
      setNavHistory((prev) => [
        ...prev.slice(-19),
        {
          tab: activeTab,
          filterClassId,
          filterMissingDocId,
        },
      ]);
      try {
        window.history.pushState({ annahdaNav: true }, '');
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
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEnableNotificationsAndStorage = async () => {
    setEnablingNotifyStorage(true);
    try {
      const perm = await requestNotificationAccess();
      setNotificationPermission(perm);
      const nextPrefs = { ...notificationPrefs, enabled: true };
      saveNotificationPrefs(nextPrefs);
      setNotificationPrefs(nextPrefs);

      const snap = await requestPersistentStorage(lang);
      setStorageHealth(snap);

      if (perm === 'granted') {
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
      } else if (perm === 'denied') {
        showToast(
          lang === 'bn'
            ? 'ব্রাউজার সেটিংস থেকে Notification Allow করলে ডিভাইস অ্যালার্ট পাবেন'
            : 'Allow notifications in browser settings to receive system alerts'
        );
      } else {
        showToast(
          lang === 'bn'
            ? 'ইন-অ্যাপ নোটিফিকেশন ও অফলাইন স্টোরেজ আপডেট হয়েছে'
            : 'In-app alerts & storage health refreshed'
        );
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

  const handleGlobalBack = (fromSystemBack = false) => {
    const ts = Date.now();
    if (fromSystemBack && ts - lastBackHandledAtRef.current < 120) {
      return;
    }
    lastBackHandledAtRef.current = ts;

    // 1. Always close the topmost open modal / printable document / drawer first
    if (popTopBackLayer()) {
      if (fromSystemBack) ensureBackHistoryGuard('layerUnwind');
      return;
    }
    if (modalOpen) {
      setModalOpen(false);
      if (fromSystemBack) ensureBackHistoryGuard('modalUnwind');
      return;
    }
    if (notificationsOpen) {
      setNotificationsOpen(false);
      if (fromSystemBack) ensureBackHistoryGuard('notifyUnwind');
      return;
    }
    if (pinModalOpen) {
      setPinModalOpen(false);
      if (fromSystemBack) ensureBackHistoryGuard('pinUnwind');
      return;
    }
    if (androidGuideOpen) {
      setAndroidGuideOpen(false);
      if (fromSystemBack) ensureBackHistoryGuard('guideUnwind');
      return;
    }
    if (mobileMenuOpen) {
      setMobileMenuOpen(false);
      if (fromSystemBack) ensureBackHistoryGuard('drawerUnwind');
      return;
    }

    // 2. Step backward through visited sub-dashboards / tabs
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavHistory((list) => list.slice(0, -1));
      setActiveTab(prev.tab);
      setFilterClassId(prev.filterClassId);
      setFilterMissingDocId(prev.filterMissingDocId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (fromSystemBack) ensureBackHistoryGuard('tabStepBack');
      return;
    }

    // 3. Always return to Main Dashboard ('overview') before ever exiting the app
    if (activeTab !== 'overview') {
      setActiveTab('overview');
      setFilterClassId('all');
      setFilterMissingDocId('all');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      if (fromSystemBack) ensureBackHistoryGuard('returnToOverview');
      return;
    }

    // 4. Only on Main Dashboard ('overview') with no open modals/history: require 2nd Back press within 2.5s
    if (fromSystemBack) {
      if (ts <= exitConfirmUntilRef.current) {
        const capAppPlugin = (window as unknown as {
          Capacitor?: { Plugins?: { App?: { exitApp?: () => void } } };
        }).Capacitor?.Plugins?.App;
        if (capAppPlugin?.exitApp) {
          capAppPlugin.exitApp();
          return;
        }
        programmaticExitRef.current = true;
        window.history.go(-2);
        return;
      }

      exitConfirmUntilRef.current = ts + 2500;
      ensureBackHistoryGuard('overviewExitConfirm');
      showToast(
        lang === 'bn'
          ? 'অ্যাপ থেকে বের হতে আবার ব্যাক চাপুন'
          : 'Press Back again to exit app'
      );
    }
  };

  handleBackRef.current = handleGlobalBack;

  const showGlobalBackButton =
    activeTab !== 'overview' || navHistory.length > 0 || getBackStackDepth() > 0;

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
    await saveStudentAdmission(
      workspace.id,
      verifiedEmail || 'স্টাফ (অফিস)',
      existingId,
      payload,
      docTypes,
      hijriOffsetDays
    );
    showToast(
      lang === 'bn'
        ? 'শিক্ষার্থীর তথ্য ও রোল ক্লাউডে সংরক্ষণ হয়েছে'
        : 'Student record & roll saved'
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
    await deleteStudentAdmission(
      workspace.id,
      studentId,
      target?.classId,
      target
        ? {
            actorName: verifiedEmail || 'স্টাফ (অফিস)',
            hijriOffsetDays,
            studentName: target.nameBn,
          }
        : undefined
    );
    showToast(
      lang === 'bn' ? 'শিক্ষার্থীর রেকর্ড তালিকা থেকে মাইনাস হয়েছে' : 'Student record removed'
    );
  };

  const handleRemoveStudent = async (student: StudentAdmission, reasonBn?: string) => {
    if (!verifyUnlockOrPrompt('শিক্ষার্থী তালিকা থেকে মাইনাস')) return;
    if (editableClassIds && !editableClassIds.includes(student.classId)) {
      showToast(
        lang === 'bn'
          ? 'এই শ্রেণির শিক্ষার্থী তালিকা থেকে বাদ দেওয়ার অনুমতি নেই'
          : 'Permission denied for this class'
      );
      return;
    }
    await deleteStudentAdmission(workspace.id, student.id, student.classId, {
      actorName: verifiedEmail || 'স্টাফ (অফিস)',
      hijriOffsetDays,
      studentName: student.nameBn,
      reasonBn,
    });
    showToast(
      lang === 'bn'
        ? `${student.nameBn}-কে সক্রিয় তালিকা থেকে মাইনাস করা হয়েছে`
        : `${student.nameBn} removed from active roster`
    );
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
      items
    );
    if (count > 0) {
      showToast(
        lang === 'bn'
          ? `${fromClass.nameBn} থেকে ${formatNumber(count, 'bn')} জন শিক্ষার্থী ${toClass.nameBn}-তে উত্তীর্ণ হয়েছে`
          : `Promoted ${count} students from ${fromClass.nameEn} to ${toClass.nameEn}`
      );
    }
    return count;
  };

  const handleDownloadFullBackup = () => {
    exportFullWorkspaceBackup({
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
    });
    setBackupHealthTick((n) => n + 1);
    setEmergencyBackupDismissed(false);
    showToast(
      lang === 'bn'
        ? 'সম্পূর্ণ মাদ্রাসা ডেটা ব্যাকআপ (.json) ডাউনলোড সম্পন্ন হয়েছে'
        : 'Full madrasa backup (.json) downloaded'
    );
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
    showToast(
      lang === 'bn' ? 'ডকুমেন্ট অবস্থা আপডেট হয়েছে' : 'Document checklist updated'
    );
  };

  return (
    <div className="min-h-[100dvh] bg-[#F6F8FA] flex flex-col lg:flex-row">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 backdrop-blur-[1px] lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Light Academic Left Sidebar matched to Madrasa Crest (#092C44 / #136F46 / #E5A913) */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-[100dvh] pb-safe w-64 bg-white text-slate-800 border-r border-slate-200 flex flex-col justify-between transition-transform duration-150 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="h-1 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] shrink-0" />
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="px-4 py-4 border-b border-slate-200 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-[#092C44]/5 border border-slate-200 p-1.5 flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
                  alt="An-Nahda Global Model Madrasa"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="font-display font-bold text-[13px] text-[#092C44] leading-snug truncate">
                  {madrasaTitle}
                </p>
                <p className="text-[11px] font-mono-tabular font-semibold text-[#136F46] mt-0.5">
                  {lang === 'bn'
                    ? `শিক্ষাবর্ষ ${formatNumber(workspace.academicYear, 'bn')}`
                    : `Session ${workspace.academicYear}`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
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
                  className={`w-full min-h-[42px] flex items-center justify-between px-3 py-2 text-xs rounded-xl transition-colors cursor-pointer active:scale-[0.99] border-l-[3px] ${
                    isActive
                      ? 'bg-[#092C44]/[0.07] text-[#092C44] font-bold border-[#136F46]'
                      : 'border-transparent text-slate-600 font-medium hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#092C44]' : 'text-slate-400'
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono-tabular text-[11px] ${
                        isActive
                          ? 'text-[#092C44] font-bold'
                          : item.id === 'missing_docs' && item.count > 0
                            ? 'text-[#B45309] font-bold'
                            : 'text-slate-400'
                      }`}
                    >
                      {formatNumber(item.count, lang)}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="p-3.5 border-t border-slate-200 space-y-2.5 shrink-0 bg-slate-50/70">
          <div className="min-w-0 bg-white p-3 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between gap-1.5 mb-0.5">
              <div className="flex items-center gap-1.5 min-w-0">
                {displayRole !== 'viewer' ? (
                  <ShieldCheck className="w-3.5 h-3.5 text-[#136F46] shrink-0" />
                ) : (
                  <Eye className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                )}
                <span className="text-[11px] font-bold text-slate-900 truncate">
                  {displayRoleMeta.label}
                </span>
              </div>
              {isPreviewingOtherRole && (
                <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200 shrink-0">
                  {lang === 'bn' ? 'প্রিভিউ' : 'Preview'}
                </span>
              )}
            </div>
            <p className="text-[10px] text-slate-500 leading-tight truncate">
              {isPreviewingOtherRole
                ? displayRoleMeta.description
                : activeMember?.displayName ||
                  verifiedEmail ||
                  (portalRole === 'guardian'
                    ? guardianStudents[0]?.guardianName || guardianPhoneKey
                    : roleMeta.description)}
            </p>
          </div>

          <div className="lg:hidden">
            <PWAInstallButton lang={lang} />
          </div>

          {portalRole !== 'viewer' ? (
            <div className="space-y-1.5">
              {portalRole !== 'admin' && portalRole !== 'guardian' && (
                <button
                  type="button"
                  onClick={() => openUnlockModal('admin_pin')}
                  className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-amber-100 border border-amber-300 rounded-lg hover:bg-amber-200 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অ্যাডমিন আনলক' : 'Admin Unlock'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLockSession}
                className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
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
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Institutional Top Bar + Global Back Button + Slim Dual Calendar Strip */}
        <header className="no-print sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 pt-safe">
          <div className="px-3 sm:px-8 py-2.5 flex items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center -ml-1 text-slate-700 hover:text-[#092C44] rounded-lg hover:bg-slate-100 shrink-0 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>

              {showGlobalBackButton ? (
                <button
                  type="button"
                  onClick={() => handleGlobalBack(false)}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-[#092C44]/[0.06] border border-[#092C44]/15 rounded-lg hover:bg-[#092C44]/12 transition-colors shrink-0 cursor-pointer active:scale-[0.98]"
                  aria-label={lang === 'bn' ? 'পেছনে যান' : 'Go Back'}
                >
                  <ArrowLeft className="w-4 h-4 shrink-0" />
                  <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                </button>
              ) : (
                <img
                  src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
                  alt={madrasaTitle}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 object-contain shrink-0 lg:hidden"
                />
              )}

              <div className="min-w-0">
                <h1 className="font-display text-sm sm:text-base font-bold text-[#092C44] truncate leading-tight">
                  {activeNavTitle}
                </h1>
                <p className="text-[11px] text-slate-500 truncate leading-tight hidden sm:block">
                  {madrasaTitle} ·{' '}
                  {lang === 'bn'
                    ? `শিক্ষাবর্ষ ${formatNumber(workspace.academicYear, 'bn')}`
                    : `Session ${workspace.academicYear}`}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {portalRole !== 'viewer' ? (
                <button
                  type="button"
                  onClick={handleLockSession}
                  className={`min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 border ${
                    isPreviewingOtherRole
                      ? 'text-amber-900 bg-amber-50 border-amber-300 hover:bg-amber-100'
                      : 'text-[#136F46] bg-emerald-50 border-[#136F46]/25 hover:bg-emerald-100'
                  }`}
                  title={lang === 'bn' ? 'লগআউট করতে চাপুন' : 'Click to sign out'}
                >
                  <Unlock className={`w-3.5 h-3.5 ${isPreviewingOtherRole ? 'text-amber-700' : 'text-[#136F46]'}`} />
                  <span className="hidden sm:inline">
                    {isPreviewingOtherRole
                      ? `${displayRoleMeta.shortLabel} (${lang === 'bn' ? 'প্রিভিউ' : 'Preview'})`
                      : displayRoleMeta.shortLabel}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openUnlockModal('guardian')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <KeyRound className="w-3.5 h-3.5 text-[#092C44]" />
                  <span>{lang === 'bn' ? 'লগইন' : 'Login'}</span>
                </button>
              )}
              <div className="hidden md:inline-flex">
                <PWAInstallButton lang={lang} compact />
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(true)}
                className="relative min-h-[38px] min-w-[38px] inline-flex items-center justify-center px-2 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors shrink-0 cursor-pointer"
                aria-label={lang === 'bn' ? 'নোটিফিকেশন ও স্টোরেজ' : 'Notifications & Storage'}
              >
                {notificationAlerts.length > 0 ? (
                  <BellRing className="w-4 h-4 text-[#092C44]" />
                ) : (
                  <Bell className="w-4 h-4 text-slate-600" />
                )}
                {notificationAlerts.length > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-bold font-mono-tabular flex items-center justify-center">
                    {formatNumber(notificationAlerts.length, lang)}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={toggleLang}
                className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'EN' : 'বাংলা'}
              </button>
              {canManageStudents ? (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal()}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.newAdmission}</span>
                  <span className="sm:hidden">{lang === 'bn' ? 'নতুন' : 'Add'}</span>
                </button>
              ) : portalRole === 'subject_teacher' ? (
                <button
                  type="button"
                  onClick={() => navigateTo('results')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lang === 'bn' ? 'নম্বর এন্ট্রি' : 'Enter Marks'}</span>
                  <span className="sm:hidden">{lang === 'bn' ? 'নম্বর' : 'Marks'}</span>
                </button>
              ) : portalRole === 'guardian' ? (
                <button
                  type="button"
                  onClick={() => navigateTo('fees')}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <Banknote className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{lang === 'bn' ? 'বেতন ও রসিদ' : 'Fee Receipts'}</span>
                  <span className="sm:hidden">{lang === 'bn' ? 'বেতন' : 'Fees'}</span>
                </button>
              ) : null}
            </div>
          </div>

          {/* Slim 24-Hour Gregorian + Arabic/Hijri Calendar Strip */}
          <div className="px-3 sm:px-8 py-1.5 bg-[#F6F8FA] border-t border-slate-200/80 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-600">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="font-medium text-slate-800 truncate">
                {lang === 'bn' ? dualCalendar.gregorian.fullBn : dualCalendar.gregorian.fullEn}
              </span>
              <span className="text-slate-300 shrink-0 hidden md:inline" aria-hidden="true">
                ·
              </span>
              <span className="font-semibold text-[#136F46] truncate hidden md:inline">
                {lang === 'bn' ? dualCalendar.hijri.fullBn : dualCalendar.hijri.fullEn}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigateTo('daily_log')}
              className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-slate-700 hover:text-[#092C44] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="md:hidden text-[#136F46] font-sans truncate max-w-[125px]">
                {lang === 'bn' ? dualCalendar.hijri.weekdayArBn : dualCalendar.hijri.weekdayArScript} ·
              </span>
              <Clock className="w-3.5 h-3.5 text-slate-500" />
              <span>{dualCalendar.time24}</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {postUpdatedVersion && (
            <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/40 rounded-xl px-4 py-3 flex items-center justify-between gap-3 animate-crest-fade-up">
              <div className="flex items-center gap-2.5 text-xs text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-[#136F46] shrink-0" />
                <p className="font-semibold">
                  {lang === 'bn'
                    ? `সফলভাবে নতুন সংস্করণে (v${postUpdatedVersion}) আপডেট সম্পন্ন হয়েছে — সকল ডেটা সুরক্ষিত আছে।`
                    : `Successfully updated to version v${postUpdatedVersion} — all your data is intact.`}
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

          {liveWebUpdate?.hasNewerWebBuild && dismissedWebEpoch !== liveWebUpdate.buildEpoch && (
            <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-900">
                <p className="font-bold text-[#136F46]">
                  {lang === 'bn'
                    ? `নতুন GitHub ওয়েব আপডেট (v${liveWebUpdate.version}) পাওয়া গেছে!`
                    : `New Live GitHub Update (v${liveWebUpdate.version}) is available!`}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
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
            !liveWebUpdate?.hasNewerWebBuild &&
            dismissedUpdateTag !== releaseInfo.tagName && (
            <div className="no-print mb-4 bg-white border border-[#092C44]/20 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="text-xs text-slate-900">
                <p className="font-bold text-[#092C44]">
                  {lang === 'bn'
                    ? `নতুন Android APK (v${releaseInfo.version}) GitHub-এ প্রকাশিত হয়েছে!`
                    : `New Android APK (v${releaseInfo.version}) is ready on GitHub!`}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5">
                  {lang === 'bn'
                    ? 'অভিন্ন সাইনিং-কী থাকায় আগের অ্যাপ না মুছেই সরাসরি আপডেট ইনস্টল হবে।'
                    : 'Signed with the persistent release keystore so it updates cleanly over your existing app.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={releaseInfo.apkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E]"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'APK আপডেট নিন' : 'Download APK'}</span>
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

          {commitInfo?.hasNewerCommit &&
            dismissedCommitSha !== commitInfo.sha &&
            !liveWebUpdate?.hasNewerWebBuild && (
            <div className="no-print mb-4 bg-white border border-[#136F46]/30 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
              <div className="text-xs text-slate-900 min-w-0">
                <p className="font-bold text-[#136F46]">
                  {lang === 'bn'
                    ? `GitHub-এ নতুন কোড আপডেট (${commitInfo.shortSha}) পাওয়া গেছে!`
                    : `New GitHub commit (${commitInfo.shortSha}) detected!`}
                </p>
                <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                  {commitInfo.message}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {isSafeHttpsUrl(commitInfo.commitUrl) && (
                  <a
                    href={commitInfo.commitUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200"
                  >
                    <span>{lang === 'bn' ? 'GitHub দেখুন' : 'View Commit'}</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => {
                    handleMarkCommitSeen(commitInfo.sha);
                    void handleApplyLiveWebUpdate();
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'আপডেট / রিফ্রেশ' : 'Sync & Refresh'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleMarkCommitSeen(commitInfo.sha)}
                  className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-lg cursor-pointer"
                  aria-label="Dismiss commit alert"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {backupHealth.isEmergencyDue &&
            !emergencyBackupDismissed &&
            !dataLoading &&
            isOfficeManager && (
            <div className="no-print mb-4 bg-red-50 border border-red-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5 text-xs text-red-950">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-red-900">
                    {lang === 'bn'
                      ? 'জরুরি ব্যাকআপ সতর্কতা (Emergency Data Backup)'
                      : 'Emergency Data Backup Alert'}
                  </p>
                  <p className="text-[11px] text-red-800 mt-0.5">
                    {backupHealth.lastBackupAt === null
                      ? lang === 'bn'
                        ? `আপনার মাদ্রাসার ${formatNumber(students.length, 'bn')} জন শিক্ষার্থীর তথ্য ও বেতন রসিদের কোনো পূর্ণ ব্যাকআপ এখনো নেওয়া হয়নি। এখনই ১ ক্লিকে নিরাপদ কপি ডাউনলোড করুন।`
                        : `No full backup has been downloaded yet for your ${students.length} students. Save a backup copy now.`
                      : lang === 'bn'
                        ? `সর্বশেষ পূর্ণ ডেটা ব্যাকআপ নেওয়া হয়েছিল ${formatNumber(backupHealth.daysSinceBackup ?? 7, 'bn')} দিন আগে! ডেটা সুরক্ষায় এখনই নতুন ব্যাকআপ ডাউনলোড করে রাখুন।`
                        : `Last full backup was ${backupHealth.daysSinceBackup ?? 7} days ago. Download a fresh backup now.`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadFullBackup}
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
                  onClick={() => setEmergencyBackupDismissed(true)}
                  className="p-1.5 text-red-500 hover:bg-red-100 rounded-lg cursor-pointer"
                  aria-label="Dismiss backup alert"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-4 animate-crest-fade-up">
              <div className="h-24 bg-white border border-slate-200 rounded-2xl relative overflow-hidden">
                <div className="h-1 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913]" />
              </div>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-28 bg-white border border-slate-200 rounded-2xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-56 bg-white border border-slate-200 rounded-2xl animate-pulse" />
            </div>
          ) : activeTab === 'overview' || activeTab === 'classes' ? (
            <>
              {canAdmin && activeTab === 'overview' && (
                <div className="no-print mb-4 bg-white border border-slate-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                  <div className="flex items-center gap-2 text-xs text-slate-700">
                    <Eye className="w-3.5 h-3.5 text-[#092C44] shrink-0" />
                    <span className="font-bold text-[#092C44]">
                      {lang === 'bn' ? 'ড্যাশবোর্ড প্রিভিউ:' : 'Dashboard Preview:'}
                    </span>
                    <span className="text-[11px] text-slate-500 hidden sm:inline">
                      {lang === 'bn'
                        ? 'অন্যান্য রোলের ইউজাররা অ্যাপে কেমন দেখবেন তা যাচাই করুন'
                        : 'Inspect how each user role sees their dedicated dashboard'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'admin', bn: 'অ্যাডমিন', en: 'Admin' },
                        { id: 'moderator', bn: 'মডারেটর', en: 'Moderator' },
                        { id: 'class_teacher', bn: 'শ্রেণি শিক্ষক', en: 'Class Teacher' },
                        { id: 'subject_teacher', bn: 'বিষয় শিক্ষক', en: 'Subject Teacher' },
                        { id: 'guardian', bn: 'অভিভাবক', en: 'Guardian' },
                        { id: 'viewer', bn: 'দর্শক', en: 'Viewer' },
                      ] as Array<{ id: ActivePortalRole; bn: string; en: string }>
                    ).map((opt) => {
                      const active = displayRole === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() =>
                            setPreviewRole(opt.id === portalRole ? null : opt.id)
                          }
                          className={`px-2.5 py-1 text-[11px] font-semibold rounded-lg border transition-colors cursor-pointer ${
                            active
                              ? 'bg-[#092C44] text-white border-[#092C44]'
                              : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100 hover:text-slate-900'
                          }`}
                        >
                          {lang === 'bn' ? opt.bn : opt.en}
                        </button>
                      );
                    })}
                  </div>
                </div>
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
              guardianStudents={guardianStudents}
              feePayments={feePayments}
              examResults={examResults}
              dailyLogs={dailyLogs}
              routines={routines}
              holidays={holidays}
              notices={notices}
              hijriOffsetDays={hijriOffsetDays}
              canEditClasses={canAdminOrMod}
              editableClassIds={editableClassIds}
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
              onOpenResultsTab={() => navigateTo('results')}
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
                  hijriOffsetDays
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
              onOpenSettingsTab={() => navigateTo('settings', { settingsSec: 'general' })}
              onOpenLoginModal={(tab) => openUnlockModal(tab || 'guardian')}
            />
            </>
          ) : activeTab === 'routine' ? (
            <RoutineView
              madrasaName={madrasaTitle}
              classes={classes}
              routines={routines}
              members={members}
              canEdit={canManageStudents}
              editableClassIds={editableClassIds}
              defaultClassId={
                portalRole === 'guardian' ? guardianStudents[0]?.classId : undefined
              }
              defaultViewMode={portalRole === 'subject_teacher' ? 'by_teacher' : 'by_class'}
              lang={lang}
              onSaveRoutine={async (routineId, payload) => {
                if (!verifyUnlockOrPrompt('রুটিন সংরক্ষণ')) return;
                await saveRoutineEntry(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)',
                  hijriOffsetDays,
                  routineId,
                  payload
                );
                showToast(
                  lang === 'bn' ? 'ক্লাস রুটিন সংরক্ষণ হয়েছে' : 'Class routine saved'
                );
              }}
              onDeleteRoutine={async (routineId) => {
                if (!verifyUnlockOrPrompt('রুটিন মুছে ফেলা')) return;
                await deleteRoutineEntry(workspace.id, routineId);
                showToast(
                  lang === 'bn' ? 'রুটিন এন্ট্রি মুছে ফেলা হয়েছে' : 'Routine slot deleted'
                );
              }}
              onSeedDefaultRoutine={async (classId) => {
                if (!verifyUnlockOrPrompt('আদর্শ রুটিন লোড')) return;
                const count = await seedDefaultRoutineForClass(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)',
                  classId
                );
                showToast(
                  lang === 'bn'
                    ? `${formatNumber(count, 'bn')}টি পিরিয়ডসহ আদর্শ রুটিন লোড হয়েছে`
                    : `Loaded ${count} sample routine slots`
                );
              }}
              onPromptUnlock={() => openUnlockModal('staff_pin')}
              onNotify={showToast}
            />
          ) : activeTab === 'holidays' ? (
            <HolidaysAndNoticesView
              madrasaName={madrasaTitle}
              academicYear={workspace.academicYear}
              holidays={holidays}
              notices={notices}
              canEdit={canAdminOrMod}
              portalRole={portalRole}
              lang={lang}
              onSaveHoliday={async (holidayId, payload) => {
                if (!verifyUnlockOrPrompt('ছুটির তথ্য সংরক্ষণ')) return;
                await saveHolidayEntry(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)',
                  hijriOffsetDays,
                  holidayId,
                  payload
                );
                showToast(
                  lang === 'bn' ? 'সরকারি/মাদ্রাসা ছুটি সংরক্ষণ হয়েছে' : 'Holiday saved'
                );
              }}
              onDeleteHoliday={async (holidayId) => {
                if (!verifyUnlockOrPrompt('ছুটি মুছে ফেলা')) return;
                await deleteHolidayEntry(workspace.id, holidayId);
                showToast(
                  lang === 'bn' ? 'ছুটির তথ্য মুছে ফেলা হয়েছে' : 'Holiday deleted'
                );
              }}
              onSeedDefaultHolidays={async () => {
                if (!verifyUnlockOrPrompt('২০২৬ সরকারি ছুটি লোড')) return;
                const count = await seedDefault2026Holidays(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)'
                );
                showToast(
                  lang === 'bn'
                    ? `২০২৬ সালের ${formatNumber(count, 'bn')}টি সরকারি ও ইসলামী ছুটি লোড হয়েছে`
                    : `Loaded ${count} official 2026 holidays`
                );
              }}
              onSaveNotice={async (noticeId, payload) => {
                if (!verifyUnlockOrPrompt('নোটিশ প্রকাশ')) return;
                await saveNoticeEntry(
                  workspace.id,
                  verifiedEmail || 'স্টাফ (অফিস)',
                  hijriOffsetDays,
                  noticeId,
                  payload
                );
                showToast(
                  lang === 'bn' ? 'অফিসিয়াল নোটিশ সংরক্ষণ হয়েছে' : 'Notice published'
                );
              }}
              onDeleteNotice={async (noticeId) => {
                if (!verifyUnlockOrPrompt('নোটিশ মুছে ফেলা')) return;
                await deleteNoticeEntry(workspace.id, noticeId);
                showToast(
                  lang === 'bn' ? 'নোটিশ মুছে ফেলা হয়েছে' : 'Notice deleted'
                );
              }}
              onPromptUnlock={() => openUnlockModal('staff_pin')}
              onNotify={showToast}
            />
          ) : activeTab === 'daily_log' ? (
            <DailyLogView
              madrasaName={madrasaTitle}
              classes={classes}
              students={students}
              dailyLogs={dailyLogs}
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
              editableClassIds={editableClassIds}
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
              onNotify={showToast}
            />
          ) : activeTab === 'fees' ? (
            <FeesView
              madrasaName={madrasaTitle}
              academicYear={workspace.academicYear}
              classes={classes}
              students={portalRole === 'guardian' ? guardianStudents : students}
              feePayments={
                portalRole === 'guardian'
                  ? feePayments.filter((p) => guardianStudentIdSet.has(p.studentId))
                  : feePayments
              }
              canCollectFees={canManageStudents}
              canAdmin={canAdmin}
              editableClassIds={editableClassIds}
              readOnlyGuardian={portalRole === 'guardian'}
              lang={lang}
              onSaveFeePayment={async (payload, studentName) => {
                if (!verifyUnlockOrPrompt('বেতন / ফি আদায়')) return;
                await saveFeePayment(
                  workspace.id,
                  canAdmin && verifiedEmail ? verifiedEmail : 'স্টাফ (অফিস)',
                  hijriOffsetDays,
                  payload,
                  studentName
                );
                showToast(
                  lang === 'bn'
                    ? `${studentName}-এর ফি রসিদ সংরক্ষণ হয়েছে`
                    : `Fee payment saved for ${studentName}`
                );
              }}
              onDeleteFeePayment={async (paymentId) => {
                if (!verifyAdminOrPrompt('রসিদ মুছে ফেলা')) return;
                await deleteFeePayment(workspace.id, paymentId);
                showToast(
                  lang === 'bn' ? 'ফি রসিদ মুছে ফেলা হয়েছে' : 'Fee receipt deleted'
                );
              }}
              onUpdateClassFees={async (classId, fees) => {
                if (!verifyAdminOrPrompt('শ্রেণিভিত্তিক বেতন ও পরীক্ষা ফি পরিবর্তন')) return;
                await updateClassFeeStructure(workspace.id, classId, fees);
                showToast(
                  lang === 'bn'
                    ? 'শ্রেণির বেতন ও পরীক্ষা ফি আপডেট হয়েছে'
                    : 'Class fee structure updated'
                );
              }}
              onOpenAdminLogin={() => openUnlockModal('admin_pin')}
              onPromptUnlock={() => openUnlockModal('staff_pin')}
              onNotify={showToast}
            />
          ) : activeTab === 'results' ? (
            <ExamResultsView
              madrasaNameBn={workspace.madrasaNameBn}
              madrasaNameEn={workspace.madrasaNameEn}
              academicYear={workspace.academicYear}
              hijriOffsetDays={hijriOffsetDays}
              classes={classes}
              students={portalRole === 'guardian' ? guardianStudents : students}
              examSubjects={examSubjects}
              examResults={
                portalRole === 'guardian'
                  ? examResults.filter((r) => guardianStudentIdSet.has(r.studentId))
                  : examResults
              }
              editableClassIds={portalRole === 'subject_teacher' ? null : editableClassIds}
              canManageSubjects={canAdminOrMod}
              readOnlyGuardian={portalRole === 'guardian'}
              lang={lang}
              onSeedBoardSubjects={async (classId) => {
                if (!verifyUnlockOrPrompt('বোর্ড বিষয় লোড')) return;
                await seedBoardSubjectsForClass(workspace.id, classId);
                showToast(
                  lang === 'bn'
                    ? 'মাদ্রাসা বোর্ড নির্ধারিত বিষয়সমূহ লোড হয়েছে'
                    : 'Board subjects loaded'
                );
              }}
              onSaveResult={async (result, studentName) => {
                if (!verifyUnlockOrPrompt('রেজাল্ট সংরক্ষণ')) return;
                await saveExamResult(
                  workspace.id,
                  activeMember?.displayName || verifiedEmail || 'স্টাফ (অফিস)',
                  hijriOffsetDays,
                  result,
                  studentName
                );
                showToast(
                  lang === 'bn'
                    ? `${studentName}-এর রেজাল্ট সংরক্ষণ হয়েছে`
                    : `Result saved for ${studentName}`
                );
              }}
              onOpenSubjectSettings={() => {
                navigateTo('settings', { settingsSec: 'subjects' });
              }}
              onNotify={showToast}
            />
          ) : (
            <SettingsView
              workspace={workspace}
              classes={classes}
              docTypes={docTypes}
              members={members}
              examSubjects={examSubjects}
              students={students}
              currentUserRole={currentUserRole}
              isOwner={canAdmin}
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
              onOpenAdminLogin={() => openUnlockModal('admin_pin')}
              backupHealth={backupHealth}
              backupCounts={{
                classes: classes.length,
                students: students.length,
                feePayments: feePayments.length,
                examSubjects: examSubjects.length,
                examResults: examResults.length,
                routines: routines.length,
                holidays: holidays.length,
                notices: notices.length,
                dailyLogs: dailyLogs.length,
              }}
              onDownloadFullBackup={handleDownloadFullBackup}
              onRestoreFullBackup={handleRestoreFullBackup}
              storageHealth={storageHealth}
              notificationPrefs={notificationPrefs}
              notificationPermission={notificationPermission}
              onEnableNotificationsAndStorage={handleEnableNotificationsAndStorage}
              onUpdateNotificationPrefs={handleUpdateNotificationPrefs}
              onTestNotification={handleTestNotification}
              onUpdateProfile={async (nameBn, nameEn, year, offset, nextStaffPin, nextAdminPin, nextGithubRepo) => {
                if (!verifyAdminOrPrompt('পিন ও সাধারণ সেটিংস পরিবর্তন')) return;
                const updatedHashes = await updateWorkspaceProfile(
                  workspace.id,
                  nameBn,
                  nameEn,
                  year,
                  offset,
                  nextStaffPin,
                  nextAdminPin,
                  nextGithubRepo
                );
                const nextRepo = normalizeGithubRepo(nextGithubRepo);
                saveRememberedGithubRepo(nextRepo);
                setWorkspace((w) => {
                  if (!w) return null;
                  const nextWs: Workspace = {
                    ...w,
                    madrasaNameBn: nameBn,
                    madrasaNameEn: nameEn,
                    academicYear: year,
                    hijriOffsetDays: offset,
                    staffPinHash: updatedHashes.staffPinHash ?? w.staffPinHash,
                    adminPinHash: updatedHashes.adminPinHash ?? w.adminPinHash,
                    githubRepo: nextRepo,
                  };
                  delete nextWs.staffPin;
                  delete nextWs.adminPin;
                  cacheWorkspace(nextWs);
                  return nextWs;
                });
                showToast(
                  lang === 'bn'
                    ? 'সাধারণ তথ্য, এনক্রিপ্টেড পিন ও GitHub রিপো আপডেট হয়েছে'
                    : 'Profile, encrypted PINs & GitHub repo updated'
                );
              }}
              onSaveMember={async (payload) => {
                if (!verifyAdminOrPrompt('স্টাফ রোল সেভ')) return;
                const nextStaff = await saveWorkspaceMember(
                  workspace.id,
                  workspace.staffEmails,
                  payload
                );
                setWorkspace((w) => (w ? { ...w, staffEmails: nextStaff } : null));
                showToast(
                  lang === 'bn' ? 'স্টাফ রোল সংরক্ষণ হয়েছে' : 'Staff role saved'
                );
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
                showToast(lang === 'bn' ? 'স্টাফ অপসারণ হয়েছে' : 'Staff removed');
              }}
              onSaveDocType={async (docId, payload) => {
                if (!verifyAdminOrPrompt('ডকুমেন্ট এডিট')) return;
                await saveDocumentType(workspace.id, docId, payload);
                showToast(
                  lang === 'bn'
                    ? 'ডকুমেন্ট তালিকা আপডেট হয়েছে'
                    : 'Document checklist updated'
                );
              }}
              onDeleteDocType={async (docId) => {
                if (!verifyAdminOrPrompt('ডকুমেন্ট মুছে ফেলা')) return;
                await removeDocumentType(workspace.id, docId);
                showToast(lang === 'bn' ? 'ডকুমেন্ট মুছে ফেলা হয়েছে' : 'Document removed');
              }}
              onSaveClass={async (classId, payload) => {
                if (!verifyAdminOrPrompt('শ্রেণি এডিট')) return;
                await saveAcademicClass(workspace.id, classId, payload);
                showToast(lang === 'bn' ? 'শ্রেণি সংরক্ষণ হয়েছে' : 'Class saved');
              }}
              onDeleteClass={async (classId) => {
                if (!verifyAdminOrPrompt('শ্রেণি মুছে ফেলা')) return;
                await removeAcademicClass(workspace.id, classId);
                showToast(lang === 'bn' ? 'শ্রেণি মুছে ফেলা হয়েছে' : 'Class removed');
              }}
              onSeedBoardSubjects={async (classId) => {
                if (!verifyUnlockOrPrompt('বোর্ড বিষয় লোড')) return;
                await seedBoardSubjectsForClass(workspace.id, classId);
                showToast(
                  lang === 'bn' ? 'বোর্ড বিষয় লোড হয়েছে' : 'Board subjects loaded'
                );
              }}
              onSaveSubject={async (subjectId, payload) => {
                if (!verifyUnlockOrPrompt('বিষয় এডিট')) return;
                await saveExamSubject(workspace.id, subjectId, payload);
                showToast(lang === 'bn' ? 'বিষয় সংরক্ষণ হয়েছে' : 'Subject saved');
              }}
              onDeleteSubject={async (subjectId) => {
                if (!verifyAdminOrPrompt('বিষয় মুছে ফেলা')) return;
                await removeExamSubject(workspace.id, subjectId);
                showToast(lang === 'bn' ? 'বিষয় মুছে ফেলা হয়েছে' : 'Subject removed');
              }}
            />
          )}
        </main>

        {/* Mobile Quick Bottom Navigation Bar (Role-Scoped) */}
        {(() => {
          const mobileQuickItems =
            portalRole === 'guardian'
              ? [
                  { id: 'overview' as const, icon: LayoutDashboard, label: lang === 'bn' ? 'হোম' : 'Home' },
                  { id: 'fees' as const, icon: Banknote, label: lang === 'bn' ? 'বেতন' : 'Fees' },
                  { id: 'results' as const, icon: Award, label: lang === 'bn' ? 'ফলাফল' : 'Results' },
                  { id: 'routine' as const, icon: Calendar, label: lang === 'bn' ? 'রুটিন' : 'Routine' },
                ]
              : portalRole === 'subject_teacher'
                ? [
                    { id: 'overview' as const, icon: LayoutDashboard, label: lang === 'bn' ? 'হোম' : 'Home' },
                    { id: 'routine' as const, icon: Calendar, label: lang === 'bn' ? 'রুটিন' : 'Routine' },
                    { id: 'results' as const, icon: Award, label: lang === 'bn' ? 'ফলাফল' : 'Results' },
                    { id: 'holidays' as const, icon: CalendarDays, label: lang === 'bn' ? 'নোটিশ' : 'Notices' },
                  ]
                : portalRole === 'viewer'
                  ? [
                      { id: 'overview' as const, icon: LayoutDashboard, label: lang === 'bn' ? 'হোম' : 'Home' },
                      { id: 'routine' as const, icon: Calendar, label: lang === 'bn' ? 'রুটিন' : 'Routine' },
                      { id: 'holidays' as const, icon: CalendarDays, label: lang === 'bn' ? 'নোটিশ' : 'Notices' },
                    ]
                  : [
                      { id: 'overview' as const, icon: LayoutDashboard, label: lang === 'bn' ? 'হোম' : 'Home' },
                      { id: 'routine' as const, icon: Calendar, label: lang === 'bn' ? 'রুটিন' : 'Routine' },
                      { id: 'students' as const, icon: Users, label: lang === 'bn' ? 'শিক্ষার্থী' : 'Students' },
                      { id: 'fees' as const, icon: Banknote, label: lang === 'bn' ? 'বেতন' : 'Fees' },
                    ];
          const gridCls = mobileQuickItems.length === 3 ? 'grid-cols-4' : 'grid-cols-5';
          return (
            <nav className={`no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid ${gridCls} pb-safe`}>
              {mobileQuickItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`min-h-[48px] py-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-[0.97] transition-transform ${
                      active ? 'text-[#092C44]' : 'text-slate-500'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#136F46]' : ''}`} />
                    <span className="truncate max-w-full px-1">{item.label}</span>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="min-h-[48px] py-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold text-slate-500 cursor-pointer active:scale-[0.97] transition-transform"
              >
                <Menu className="w-4 h-4" />
                <span>{lang === 'bn' ? 'মেনু' : 'Menu'}</span>
              </button>
            </nav>
          );
        })()}
      </div>

      {/* 4-Role Portal Login Modal: Guardian | Email & PIN | Office PIN | Google */}
      {pinModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full overflow-hidden shadow-xl border border-slate-200 animate-modal-pop">
            <div className="px-5 py-4 bg-[#092C44] text-white flex items-center justify-between border-b-2 border-[#E5A913]/60">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#E5A913]" />
                <h3 className="font-display font-bold text-sm">
                  {lang === 'bn' ? 'পোর্টাল লগইন ও প্রবেশ' : 'Portal Sign In'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="text-slate-300 hover:text-white p-1 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Clean 4-Role Tab Selector */}
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setUnlockModalTab('guardian');
                    setPinError(null);
                  }}
                  className={`min-h-[38px] px-1 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                    unlockModalTab === 'guardian'
                      ? 'bg-[#136F46] text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'অভিভাবক' : 'Guardian'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockModalTab('admin_pin');
                    setPinError(null);
                  }}
                  className={`min-h-[38px] px-1 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                    unlockModalTab === 'admin_pin'
                      ? 'bg-white text-[#092C44] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'শিক্ষক/অ্যাডমিন' : 'Email & PIN'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockModalTab('staff_pin');
                    setPinError(null);
                  }}
                  className={`min-h-[38px] px-1 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                    unlockModalTab === 'staff_pin'
                      ? 'bg-white text-[#092C44] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'অফিস পিন' : 'Office PIN'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockModalTab('google');
                    setPinError(null);
                  }}
                  className={`min-h-[38px] px-1 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                    unlockModalTab === 'google'
                      ? 'bg-white text-[#092C44] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'Google' : 'Google'}
                </button>
              </div>

              {unlockModalTab === 'guardian' ? (
                <form onSubmit={handleGuardianLoginSubmit} className="space-y-3.5">
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3 text-xs text-emerald-950 leading-relaxed">
                    {lang === 'bn'
                      ? 'আপনার সন্তানের মোবাইল নম্বর ও রোল/ভর্তি নম্বর দিয়ে লগইন করুন। একই পরিবারের সকল সন্তানের বেতন রসিদ ও ফলাফল একসাথে দেখতে পারবেন।'
                      : 'Sign in using your registered mobile number and student roll/admission number to view fees, receipts, and results.'}
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'bn' ? 'অভিভাবকের মোবাইল নম্বর *' : 'Registered Guardian Phone *'}
                    </label>
                    <input
                      type="tel"
                      required
                      value={guardianPhoneInput}
                      onChange={(e) => setGuardianPhoneInput(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      autoFocus
                      className="w-full min-h-[42px] px-3 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#136F46] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'bn'
                        ? 'সন্তানের রোল / ভর্তি নম্বর / নাম *'
                        : 'Student Roll / Admission No / Name *'}
                    </label>
                    <input
                      type="text"
                      required
                      value={guardianVerifyInput}
                      onChange={(e) => setGuardianVerifyInput(e.target.value)}
                      placeholder={lang === 'bn' ? 'যেমন: ১ অথবা সন্তানের নাম' : 'e.g. 1 or student name'}
                      className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#136F46] focus:outline-none"
                    />
                  </div>

                  {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPinModalOpen(false)}
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'সন্তানের পোর্টাল খুলুন' : 'Open Child Portal'}
                    </button>
                  </div>
                </form>
              ) : unlockModalTab === 'staff_pin' ? (
                <form onSubmit={(e) => void handleUnlockSubmit(e)} className="space-y-3.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lang === 'bn'
                      ? 'রুটিন, ছুটি, বেতন, ভর্তি ও পরীক্ষার নম্বর এন্ট্রির জন্য অফিসের নির্ধারিত গোপন স্টাফ পিন দিন।'
                      : 'Enter the office Staff PIN to manage routine, holidays, fees, admissions, and results.'}
                  </p>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1.5">
                      {lang === 'bn' ? 'অফিস স্টাফ পিন' : 'Office Staff PIN'}
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={32}
                      value={staffPinInput}
                      onChange={(e) => setStaffPinInput(e.target.value)}
                      placeholder="••••"
                      autoFocus
                      className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono tracking-widest text-center bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#092C44] focus:outline-none"
                    />
                  </div>

                  {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPinModalOpen(false)}
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'আনলক করুন' : 'Unlock'}
                    </button>
                  </div>
                </form>
              ) : unlockModalTab === 'admin_pin' ? (
                <form onSubmit={(e) => void handleAdminPinSubmit(e)} className="space-y-3.5">
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {lang === 'bn'
                      ? 'অ্যাডমিন, মডারেটর বা সেটিংসে যুক্ত করা যেকোনো শিক্ষক আপনার অনুমোদিত Gmail ও গোপন পিন দিয়ে সরাসরি লগইন করুন।'
                      : 'Sign in with your authorized Admin, Moderator, or Class Teacher Gmail and secret PIN.'}
                  </p>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'bn' ? 'অনুমোদিত ইমেইল (Gmail)' : 'Authorized Email'}
                    </label>
                    <input
                      type="email"
                      required
                      value={adminEmailInput}
                      onChange={(e) => setAdminEmailInput(e.target.value)}
                      placeholder="name@gmail.com"
                      autoFocus
                      className="w-full min-h-[42px] px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#092C44] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                      {lang === 'bn' ? 'গোপন পিন (PIN)' : 'Secret PIN'}
                    </label>
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={32}
                      required
                      value={adminPinInput}
                      onChange={(e) => setAdminPinInput(e.target.value)}
                      placeholder="••••"
                      className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono tracking-widest text-center bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#092C44] focus:outline-none"
                    />
                  </div>

                  {pinError && <p className="text-xs text-red-600 font-medium">{pinError}</p>}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setPinModalOpen(false)}
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                    </button>
                    <button
                      type="submit"
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'প্রবেশ করুন' : 'Sign In'}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-3.5">
                  {isNativeAndroidApp() ? (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2.5">
                      <p className="text-xs font-bold text-amber-950">
                        {lang === 'bn'
                          ? 'Android APK-তে Google পপআপ কাজ করে না কেন?'
                          : 'Why Google Sign-In does not work inside Android APK:'}
                      </p>
                      <p className="text-[11px] text-amber-900 leading-relaxed">
                        {lang === 'bn'
                          ? 'Google-এর নিরাপত্তানীতির কারণে মোবাইল APK-এর ভেতরের WebView থেকে Google লগইন ব্লক থাকে। তাই এই অ্যাপে অ্যাডমিন বা শিক্ষক হিসেবে ঢুকতে "ইমেইল ও পিন" ব্যবহার করুন — একবার লগইন করলে আর বের করে দেবে না।'
                          : 'Google blocks OAuth inside embedded Android APK WebViews. Use Email & PIN for full Admin or Teacher access right on your phone.'}
                      </p>
                      <button
                        type="button"
                        onClick={() => {
                          setUnlockModalTab('admin_pin');
                          setPinError(null);
                        }}
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                      >
                        <span>
                          {lang === 'bn'
                            ? 'ইমেইল ও পিন দিয়ে প্রবেশ করুন →'
                            : 'Continue with Email & PIN →'}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-slate-600 leading-relaxed">
                      {lang === 'bn'
                        ? 'অনুমোদিত Google অ্যাকাউন্ট দিয়ে ভেরিফাই করুন। মোবাইলে বা GitHub Pages-এ সমস্যা হলে "ইমেইল ও পিন" ট্যাব ব্যবহার করুন।'
                        : 'Sign in with an authorized Google account. If popups fail on mobile or GitHub Pages, use the Email & PIN tab.'}
                    </p>
                  )}

                  {pinError && (
                    <div className="bg-red-50 border border-red-200 rounded-lg p-2.5 space-y-2">
                      <p className="text-xs text-red-700 font-medium">{pinError}</p>
                      <button
                        type="button"
                        onClick={() => {
                          setUnlockModalTab('admin_pin');
                          setPinError(null);
                        }}
                        className="text-xs font-bold text-[#092C44] underline cursor-pointer"
                      >
                        {lang === 'bn' ? 'ইমেইল ও পিন দিয়ে প্রবেশ করুন →' : 'Switch to Email & PIN →'}
                      </button>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={googleUnlocking}
                    onClick={() => void handleGoogleVerifyUnlock()}
                    className={`w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold rounded-xl disabled:opacity-60 transition-colors cursor-pointer ${
                      isNativeAndroidApp()
                        ? 'text-slate-700 bg-slate-100 border border-slate-200 hover:bg-slate-200'
                        : 'text-white bg-[#092C44] hover:bg-[#0E3D5E]'
                    }`}
                  >
                    <span>
                      {googleUnlocking
                        ? lang === 'bn'
                          ? 'ভেরিফাই হচ্ছে...'
                          : 'Verifying...'
                        : lang === 'bn'
                          ? 'Google অ্যাকাউন্ট দিয়ে ভেরিফাই করুন'
                          : 'Verify with Google Account'}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Notification & Missing Data Center Modal */}
      {notificationsOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-start sm:items-center justify-center p-3 sm:p-4 pt-safe"
          onClick={(e) => {
            if (e.target === e.currentTarget) setNotificationsOpen(false);
          }}
        >
          <div className="bg-white rounded-2xl max-w-lg w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-xl border border-slate-200 animate-modal-pop">
            <div className="px-4 py-3 bg-[#092C44] text-white flex items-center justify-between gap-2 border-b-2 border-[#E5A913]/60 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <BellRing className="w-4 h-4 text-[#E5A913] shrink-0" />
                <h3 className="font-display font-bold text-sm truncate">
                  {lang === 'bn'
                    ? 'নোটিফিকেশন, ফাঁকা তথ্য ও স্টোরেজ কেন্দ্র'
                    : 'Notifications, Missing Data & Storage'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setNotificationsOpen(false)}
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-white/10 hover:bg-white/20 rounded-lg cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
              </button>
            </div>

            <div className="p-4 space-y-4 overflow-y-auto flex-1">
              {/* Storage & Notification Permission Status */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5 text-[#092C44]" />
                    <span>
                      {lang === 'bn' ? 'স্টোরেজ অবস্থা' : 'Storage Status'}
                    </span>
                  </span>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                      storageHealth?.persisted
                        ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
                        : 'bg-amber-50 text-amber-800 border-amber-200'
                    }`}
                  >
                    {storageHealth?.persisted
                      ? lang === 'bn'
                        ? 'স্থায়ী স্টোরেজ চালু'
                        : 'Persistent On'
                      : lang === 'bn'
                        ? 'অস্থায়ী ক্যাশ'
                        : 'Temporary'}
                  </span>
                </div>

                {storageHealth && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-mono-tabular text-slate-600">
                      <span>{storageHealth.usageLabel}</span>
                      <span>
                        {storageHealth.quotaLabel} ({formatNumber(storageHealth.usagePercent, lang)}%)
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          storageHealth.isLowStorageWarning ? 'bg-red-600' : 'bg-[#136F46]'
                        }`}
                        style={{
                          width: `${Math.max(4, Math.min(100, storageHealth.usagePercent))}%`,
                        }}
                      />
                    </div>
                  </div>
                )}

                {(notificationPermission !== 'granted' || !storageHealth?.persisted) && (
                  <button
                    type="button"
                    disabled={enablingNotifyStorage}
                    onClick={() => void handleEnableNotificationsAndStorage()}
                    className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>
                      {enablingNotifyStorage
                        ? '...'
                        : lang === 'bn'
                          ? 'নোটিফিকেশন ও স্থায়ী স্টোরেজ অন করুন'
                          : 'Enable Notifications & Storage'}
                    </span>
                  </button>
                )}
              </div>

              {/* Actionable Blank Student Profiles List */}
              {canManageStudents && incompleteStudentProfiles.length > 0 && (
                <div className="bg-amber-50/50 border border-amber-200 rounded-xl p-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                      <ClipboardList className="w-4 h-4 text-amber-700 shrink-0" />
                      <span>
                        {lang === 'bn'
                          ? `শিক্ষার্থীদের ফাঁকা তথ্য (${formatNumber(incompleteStudentProfiles.length, 'bn')} জন)`
                          : `Students Missing Details (${incompleteStudentProfiles.length})`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setNotificationsOpen(false);
                        navigateTo('students');
                      }}
                      className="text-[11px] font-bold text-[#092C44] hover:underline cursor-pointer shrink-0"
                    >
                      {lang === 'bn' ? 'সব তালিকা →' : 'View All →'}
                    </button>
                  </div>

                  <div className="space-y-2 max-h-60 overflow-y-auto pr-0.5">
                    {incompleteStudentProfiles.slice(0, 30).map((entry) => (
                      <div
                        key={entry.student.id}
                        className="bg-white border border-amber-200/80 rounded-lg p-2.5 flex items-center justify-between gap-2.5"
                      >
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-900 truncate">
                              {entry.student.nameBn}
                            </span>
                            <span className="text-[10px] font-mono-tabular font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-700">
                              {entry.classLabel} · {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                              {formatNumber(entry.student.classRoll ?? '-', lang)}
                            </span>
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {entry.coreMissing.map((fieldLabel) => (
                              <span
                                key={fieldLabel}
                                className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-red-50 text-red-700 border border-red-200"
                              >
                                {fieldLabel}
                              </span>
                            ))}
                            {entry.extraMissing.map((fieldLabel) => (
                              <span
                                key={fieldLabel}
                                className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200"
                              >
                                {fieldLabel}
                              </span>
                            ))}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            setNotificationsOpen(false);
                            handleOpenEditStudentModal(entry.student);
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] shrink-0 cursor-pointer"
                        >
                          <Pencil className="w-3 h-3" />
                          <span>{lang === 'bn' ? 'তথ্য দিন' : 'Complete'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Active Alerts List (including pending blank setup items, missing docs, holidays, notices) */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wide">
                  {lang === 'bn'
                    ? `সক্রিয় নোটিফিকেশন ও বাকি কাজ (${formatNumber(notificationAlerts.length, 'bn')})`
                    : `Active Alerts & Pending Items (${notificationAlerts.length})`}
                </p>

                {notificationAlerts.length === 0 ? (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-4 text-center text-xs text-[#136F46] font-semibold">
                    {lang === 'bn'
                      ? 'সবকিছু পূর্ণাঙ্গ আছে — কোনো ফাঁকা তথ্য বা জরুরি সতর্কতা নেই।'
                      : 'All complete — no blank items or pending alerts.'}
                  </div>
                ) : (
                  notificationAlerts.map((alert) => (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => {
                        if (alert.id === 'incomplete-students' && incompleteStudentProfiles[0]) {
                          setNotificationsOpen(false);
                          handleOpenEditStudentModal(incompleteStudentProfiles[0].student);
                          return;
                        }
                        setNotificationsOpen(false);
                        if (alert.targetTab) {
                          navigateTo(alert.targetTab, {
                            settingsSec: alert.settingsSec,
                          });
                        }
                      }}
                      className={`w-full text-left rounded-xl border p-3 transition-colors cursor-pointer ${
                        alert.severity === 'warning'
                          ? 'bg-amber-50/70 border-amber-200 hover:bg-amber-100/70'
                          : alert.severity === 'success'
                            ? 'bg-emerald-50/70 border-emerald-200 hover:bg-emerald-100/70'
                            : 'bg-slate-50 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      <p className="text-xs font-bold text-slate-900">{alert.title}</p>
                      <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">
                        {alert.desc}
                      </p>
                    </button>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Student Modal */}
      <StudentModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveStudent}
        onDelete={handleDeleteStudent}
        canDelete={isEditorUnlocked}
        studentToEdit={editingStudent}
        classes={classes}
        editableClassIds={editableClassIds}
        allStudents={students}
        docTypes={docTypes}
        academicYear={workspace.academicYear}
        defaultClassId={modalDefaultClassId}
        lang={lang}
      />

      <AndroidAppGuideModal
        isOpen={androidGuideOpen}
        onClose={() => setAndroidGuideOpen(false)}
        lang={lang}
      />

      {/* Offline Status Pill */}
      <OfflineIndicator lang={lang} />

      {/* Save Feedback Toast */}
      {toastMsg && (
        <div className="no-print fixed bottom-16 lg:bottom-5 right-4 sm:right-5 z-50 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#092C44] border border-[#E5A913]/40 rounded-xl shadow-lg animate-crest-fade-up">
          <CheckCircle2 className="w-4 h-4 text-[#E5A913] shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
