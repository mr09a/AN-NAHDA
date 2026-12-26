// এই ফাইলটি মূল অ্যাপের সকল স্টেট, রেফারেন্স, ভাষা পরিবর্তন ও টোস্ট মেসেজ পরিচালনা করে।
import { useRef, useState } from 'react';
import type { SettingsSection } from '../../components/SettingsView';
import type {
  GithubCommitUpdateInfo,
  GithubReleaseInfo,
  LiveWebUpdateInfo,
} from '../../lib/appVersion';
import type { NavHistoryEntry } from '../../lib/backNavigation';
import { getBackStackDepth } from '../../lib/backNavigation';
import type { AuthUser } from '../../lib/firebase';
import { tabFromHash } from '../../lib/globalSearch';
import {
  getBrowserNotificationPermission,
  getNotificationPrefs,
  type NotificationPrefs,
  type StorageHealthSnapshot,
} from '../../lib/notificationsAndStorage';
import {
  loadMadrasaAmbiencePrefs,
  saveMadrasaAmbiencePrefs,
  type MadrasaAmbiencePrefs,
} from '../../lib/solarTheme';
import type { DataScope } from '../../lib/v2/cachePolicy';
import { getRequiredScopesForTab } from '../../lib/v2/cachePolicy';
import type { FormattedLoadError } from '../../lib/v2/fastLoad';
import { getCachedWorkspace } from '../../lib/workspaceService';
import type {
  AcademicClass,
  AccessProfile,
  AccountCustomCategory,
  AccountEntry,
  ActivePortalRole,
  ActiveTab,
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
  StudentEnrollmentHistory,
  Workspace,
  WorkspaceMember,
} from '../../types/madrasa';

export function useAppState() {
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

  const [activeTab, setActiveTab] = useState<ActiveTab>(
    () => tabFromHash(window.location.hash) || 'overview'
  );
  const [activatedScopes, setActivatedScopes] = useState<Set<DataScope>>(
    () => new Set(getRequiredScopesForTab(tabFromHash(window.location.hash) || 'overview', null))
  );
  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [isPageVisible, setIsPageVisible] = useState(() =>
    typeof document === 'undefined' ? true : document.visibilityState !== 'hidden'
  );
  const [examResultsReadyNonce, setExamResultsReadyNonce] = useState(0);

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

  return {
    lang, setLang, toggleLang,
    now, setNow,
    ambiencePrefs, setAmbiencePrefs, handleUpdateAmbiencePrefs,
    workspace, setWorkspace,
    fatalError, setFatalError,
    authUser, setAuthUser, authResolved, setAuthResolved,
    access, setAccess, accessLoading, setAccessLoading,
    accessError, setAccessError, verifiedAccessKeyRef, verifyInFlightKeyRef, bootResolving,
    accessRefreshNonce, setAccessRefreshNonce,
    pinModalOpen, setPinModalOpen, unlockModalTab, setUnlockModalTab,
    loginMode, setLoginMode, loginName, setLoginName, loginEmail, setLoginEmail, loginPassword, setLoginPassword,
    guardianPhoneInput, setGuardianPhoneInput, guardianRollInput, setGuardianRollInput, guardianStudentNameInput, setGuardianStudentNameInput,
    pinError, setPinError, loginBusy, setLoginBusy,
    resetBusy, setResetBusy, resetSentMsg, setResetSentMsg,
    verificationBusy, setVerificationBusy, verificationMsg, setVerificationMsg,
    requestRoleChoice, setRequestRoleChoice, requestSentMsg, setRequestSentMsg, requestBusy, setRequestBusy,
    classes, setClasses, docTypes, setDocTypes, students, setStudents,
    enrollmentHistory, setEnrollmentHistory, members, setMembers, memberInvites, setMemberInvites,
    accessRequests, setAccessRequests, guardians, setGuardians, guardianLinks, setGuardianLinks,
    examSubjects, setExamSubjects, examSubjectsLoaded, setExamSubjectsLoaded,
    examResults, setExamResults, examSchedules, setExamSchedules,
    feePayments, setFeePayments, accountEntries, setAccountEntries, accountCategories, setAccountCategories,
    routines, setRoutines, holidays, setHolidays, notices, setNotices,
    guardianMessages, setGuardianMessages, guardianMessageReads, setGuardianMessageReads,
    guardianRequests, setGuardianRequests, dailyLogs, setDailyLogs, activityLogs, setActivityLogs,
    dataLoading, setDataLoading, loadErrors, setLoadErrors, loadErrorsCountRef,
    usingPhoneCache, setUsingPhoneCache, listenerRetryNonce, setListenerRetryNonce,
    manualSyncNonce, setManualSyncNonce, manualSyncing, setManualSyncing,
    pagedDataNotice, setPagedDataNotice,
    activeTab, setActiveTab, activatedScopes, setActivatedScopes,
    isOnline, setIsOnline, isPageVisible, setIsPageVisible,
    examResultsReadyNonce, setExamResultsReadyNonce,
    navHistory, setNavHistory, backStackDepth, setBackStackDepth,
    mobileMenuOpen, setMobileMenuOpen,
    filterClassId, setFilterClassId, routineDay, setRoutineDay,
    filterMissingDocId, setFilterMissingDocId, filterResetNonce, setFilterResetNonce,
    settingsSection, setSettingsSection, settingsSectionNonce, setSettingsSectionNonce,
    modalOpen, setModalOpen, editingStudent, setEditingStudent, modalDefaultClassId, setModalDefaultClassId,
    androidGuideOpen, setAndroidGuideOpen, googleUnlocking, setGoogleUnlocking,
    releaseInfo, setReleaseInfo, liveWebUpdate, setLiveWebUpdate,
    commitInfo, setCommitInfo, dismissedCommitSha, setDismissedCommitSha,
    previewRole, setPreviewRole, postUpdatedVersion, setPostUpdatedVersion,
    autoSyncEnabled, setAutoSyncEnabled, checkingUpdate, setCheckingUpdate,
    dismissedUpdateTag, setDismissedUpdateTag, dismissedWebEpoch, setDismissedWebEpoch,
    backupHealthTick, setBackupHealthTick, emergencyBackupDismissed, setEmergencyBackupDismissed,
    toastMsg, setToastMsg, undoToast, setUndoToast, undoBusy, setUndoBusy,
    returnToNotificationsRef, focusedStudentId, setFocusedStudentId,
    notificationsOpen, setNotificationsOpen, dismissedAlertIds, setDismissedAlertIds,
    notificationPrefs, setNotificationPrefs, notificationPermission, setNotificationPermission,
    storageHealth, setStorageHealth, enablingNotifyStorage, setEnablingNotifyStorage,
    workspaceInitStarted, hasLoadedDataRef, guardianSignInInFlightRef, workspaceIdRef,
    handleBackRef, exitConfirmUntilRef, lastBackHandledAtRef, programmaticExitRef,
    suppressHashChangeRef, navHistorySeqRef, originElMapRef, lastTabScrollRef,
    loggedSessionKeyRef, quotaExhaustedUntilRef, lastForcedPublicNonceRef,
    lastForcedScopedNonceRef, lastManualSyncAtRef, cacheRefreshersRef,
    refreshCachedCollections, showToast,
  };
}

export type AppStateBag = ReturnType<typeof useAppState>;
