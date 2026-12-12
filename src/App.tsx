import { useEffect, useMemo, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Award,
  Banknote,
  Calendar,
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FileWarning,
  GraduationCap,
  KeyRound,
  LayoutDashboard,
  Lock,
  Menu,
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
  BUILT_GITHUB_REPO,
  checkGithubLatestRelease,
  getAssetUrl,
  isNativeAndroidApp,
  normalizeGithubRepo,
  type GithubReleaseInfo,
} from './lib/appVersion';
import { getDualCalendarSnapshot } from './lib/calendar';
import {
  consumePendingGoogleRedirect,
  db,
  formatGoogleAuthError,
  handleFirestoreError,
  OperationType,
  signInWithGoogle,
} from './lib/firebase';
import { formatNumber, getMissingDocs, UI_TEXT } from './lib/i18n';
import {
  deleteFeePayment,
  deleteHolidayEntry,
  deleteNoticeEntry,
  deleteRoutineEntry,
  deleteStudentAdmission,
  findOrCreateDefaultWorkspace,
  removeAcademicClass,
  removeDocumentType,
  removeExamSubject,
  removeWorkspaceMember,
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
} from './lib/workspaceService';
import type {
  AcademicClass,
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
  const [workspaceLoading, setWorkspaceLoading] = useState(true);
  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  // Unlock Mode: 'viewer' (default) | 'staff_pin' (moderator) | 'admin_pin' | 'google'
  // Persisted in localStorage + sessionStorage so installed Android APKs keep Admin/Staff logged in across restarts.
  const [unlockMode, setUnlockMode] = useState<'viewer' | 'staff_pin' | 'admin_pin' | 'google'>(() => {
    try {
      const saved =
        localStorage.getItem('annahda_unlock_mode') ||
        sessionStorage.getItem('annahda_unlock_mode');
      if (saved === 'staff_pin' || saved === 'admin_pin' || saved === 'google') return saved;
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
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [unlockModalTab, setUnlockModalTab] = useState<'staff_pin' | 'admin_pin' | 'google'>('admin_pin');
  const [staffPinInput, setStaffPinInput] = useState('');
  const [adminEmailInput, setAdminEmailInput] = useState('');
  const [adminPinInput, setAdminPinInput] = useState('');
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
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [dismissedUpdateTag, setDismissedUpdateTag] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const workspaceInitStarted = useRef(false);

  if (fatalError) {
    throw fatalError;
  }

  // Live 24-hour clock ticker
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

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

  // 1. Initialize default workspace on mount
  useEffect(() => {
    if (workspaceInitStarted.current) return;
    workspaceInitStarted.current = true;

    let cancelled = false;
    setWorkspaceLoading(true);

    (async () => {
      try {
        const ws = await findOrCreateDefaultWorkspace();
        if (!cancelled) {
          setWorkspace(ws);
        }
      } catch (err) {
        if (!cancelled) {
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

  // 2. Live Firestore listeners for madrasa-annahda-global
  useEffect(() => {
    if (!workspace) return;
    const activeWorkspaceId = workspace.id;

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
      query(collection(db, studentsPath), orderBy('createdAt', 'desc'), limit(500)),
      (snap) => {
        setStudents(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentAdmission, 'id'>) }))
        );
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
  }, [workspace]);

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
    () => normalizeGithubRepo(workspace?.githubRepo || BUILT_GITHUB_REPO || ''),
    [workspace?.githubRepo]
  );

  // Silently check GitHub Releases once on boot to surface 1-click APK updates when a new GitHub build is ready
  useEffect(() => {
    if (!effectiveGithubRepo) return;
    let active = true;
    void (async () => {
      const info = await checkGithubLatestRelease(effectiveGithubRepo);
      if (active && info) {
        setReleaseInfo(info);
      }
    })();
    return () => {
      active = false;
    };
  }, [effectiveGithubRepo]);

  // Strict RBAC Resolution:
  // - Viewer: read-only
  // - Staff PIN: moderator (admissions, docs, marks, batch rolls) — CANNOT change PIN or add/remove staff
  // - Google Verified: admin (aaalamin804@gmail.com / owner / admin member) gets full Admin control
  const { isEditorUnlocked, currentUserRole, editableClassIds, canAdmin, canManageSubjects } =
    useMemo(() => {
      if (unlockMode === 'viewer') {
        return {
          isEditorUnlocked: false,
          currentUserRole: 'teacher' as StaffRole,
          editableClassIds: [] as string[],
          canAdmin: false,
          canManageSubjects: false,
        };
      }

      if (unlockMode === 'staff_pin') {
        return {
          isEditorUnlocked: true,
          currentUserRole: 'moderator' as StaffRole,
          editableClassIds: null,
          canAdmin: false,
          canManageSubjects: true,
        };
      }

      const email = (verifiedEmail || '').trim().toLowerCase();
      const ownerEmail = (workspace?.ownerEmail || '').trim().toLowerCase();
      const isPrimaryAdmin = email === 'aaalamin804@gmail.com' || (ownerEmail && email === ownerEmail);
      const member = members.find((m) => m.email.toLowerCase() === email);

      if (isPrimaryAdmin || member?.role === 'admin') {
        return {
          isEditorUnlocked: true,
          currentUserRole: 'admin' as StaffRole,
          editableClassIds: null,
          canAdmin: true,
          canManageSubjects: true,
        };
      }

      if (member?.role === 'moderator') {
        return {
          isEditorUnlocked: true,
          currentUserRole: 'moderator' as StaffRole,
          editableClassIds: null,
          canAdmin: false,
          canManageSubjects: true,
        };
      }

      if (member?.role === 'teacher') {
        return {
          isEditorUnlocked: true,
          currentUserRole: 'teacher' as StaffRole,
          editableClassIds: member.assignedClassIds,
          canAdmin: false,
          canManageSubjects: false,
        };
      }

      return {
        isEditorUnlocked: false,
        currentUserRole: 'teacher' as StaffRole,
        editableClassIds: [] as string[],
        canAdmin: false,
        canManageSubjects: false,
      };
    }, [unlockMode, verifiedEmail, workspace?.ownerEmail, members]);

  const hijriOffsetDays = workspace?.hijriOffsetDays ?? 0;
  const dualCalendar = useMemo(
    () => getDualCalendarSnapshot(now, hijriOffsetDays),
    [now, hijriOffsetDays]
  );

  const missingDocsCount = useMemo(() => {
    let count = 0;
    for (const s of students) {
      if (s.studentType === 'existing') continue;
      const { missingRequired } = getMissingDocs(s, docTypes);
      if (missingRequired.length > 0) count += 1;
    }
    return count;
  }, [students, docTypes]);

  const t = UI_TEXT[lang];

  if (workspaceLoading || !workspace) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 gap-3">
        <img
          src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
          alt="An-Nahda Madrasa"
          referrerPolicy="no-referrer"
          className="w-16 h-16 object-contain"
        />
        <p className="text-sm font-medium text-slate-700">{t.setupWorkspace}</p>
      </div>
    );
  }

  const madrasaTitle =
    lang === 'bn' ? workspace.madrasaNameBn : workspace.madrasaNameEn;
  const canAdminOrMod = canAdmin || canManageSubjects;

  const handleUnlockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const correctPin = workspace?.staffPin?.trim() || '1234';
    if (staffPinInput.trim() === correctPin) {
      setUnlockMode('staff_pin');
      setVerifiedEmail(null);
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

  const handleAdminPinSubmit = (e: React.FormEvent) => {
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
    const memberPersonalPin = member?.accessPin?.trim() || '';
    const workspaceAdminPin = workspace?.adminPin?.trim() || '7860';
    const workspaceStaffPin = workspace?.staffPin?.trim() || '1234';
    const isAdminAccount = isPrimaryAdmin || member?.role === 'admin';

    const pinValid =
      (memberPersonalPin.length > 0 && enteredPin === memberPersonalPin) ||
      (isAdminAccount && enteredPin === workspaceAdminPin) ||
      (!isAdminAccount && memberPersonalPin.length === 0 && enteredPin === workspaceStaffPin);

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
        : 'শ্রেণি শিক্ষক';
    const roleLabelEn = isAdminAccount
      ? 'Admin'
      : member?.role === 'moderator'
        ? 'Moderator'
        : 'Class Teacher';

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

  const handleLockSession = () => {
    setUnlockMode('viewer');
    setVerifiedEmail(null);
    try {
      localStorage.removeItem('annahda_unlock_mode');
      localStorage.removeItem('annahda_verified_email');
      sessionStorage.removeItem('annahda_unlock_mode');
      sessionStorage.removeItem('annahda_verified_email');
      sessionStorage.removeItem('annahda_unlocked');
    } catch {
      // ignore
    }
    showToast(lang === 'bn' ? 'দর্শক মোডে (Viewer) ফিরে যাওয়া হয়েছে' : 'Locked back to Viewer Mode');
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
      const info = await checkGithubLatestRelease(effectiveGithubRepo);
      setReleaseInfo(info);
      if (!info) {
        showToast(
          lang === 'bn'
            ? 'এখনো কোনো GitHub Release পাওয়া যায়নি'
            : 'No GitHub APK release found yet'
        );
      } else if (info.hasNewerBuild) {
        setDismissedUpdateTag(null);
        showToast(
          lang === 'bn'
            ? `নতুন আপডেট v${info.version} পাওয়া গেছে!`
            : `New update v${info.version} available!`
        );
      } else {
        showToast(
          lang === 'bn'
            ? `আপনার অ্যাপটি সর্বশেষ ভার্সনে (v${info.version}) আছে`
            : `App is up to date (v${info.version})`
        );
      }
    } finally {
      setCheckingUpdate(false);
    }
  };

  const openUnlockModal = (tab: 'staff_pin' | 'admin_pin' | 'google' = 'admin_pin') => {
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

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: t.navOverview, icon: LayoutDashboard },
    { id: 'routine', label: t.navRoutine, icon: Calendar, count: routines.length > 0 ? routines.length : undefined },
    { id: 'holidays', label: t.navHolidays, icon: CalendarDays, count: holidays.length > 0 ? holidays.length : undefined },
    { id: 'fees', label: t.navFees, icon: Banknote },
    { id: 'daily_log', label: t.navDailyLog, icon: Clock },
    { id: 'classes', label: t.navClasses, icon: GraduationCap },
    { id: 'students', label: t.navStudents, icon: Users, count: students.length },
    { id: 'missing_docs', label: t.navMissing, icon: FileWarning, count: missingDocsCount },
    { id: 'results', label: t.navResults, icon: Award },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const activeNavTitle = navItems.find((n) => n.id === activeTab)?.label || t.navOverview;

  const handleOpenAddModal = (classId?: string) => {
    if (!verifyUnlockOrPrompt('নতুন ভর্তি')) return;
    setEditingStudent(null);
    setModalDefaultClassId(classId || undefined);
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
    if (!canAdmin) {
      openUnlockModal('admin_pin');
      return;
    }
    const target = students.find((s) => s.id === studentId);
    await deleteStudentAdmission(workspace.id, studentId, target?.classId);
    showToast(
      lang === 'bn' ? 'শিক্ষার্থীর রেকর্ড মুছে ফেলা হয়েছে' : 'Student record deleted'
    );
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
    <div className="min-h-[100dvh] bg-slate-50 flex flex-col lg:flex-row">
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/40 lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Left Sidebar Navigation */}
      <aside
        className={`no-print fixed lg:sticky top-0 left-0 z-50 h-[100dvh] pb-safe w-64 bg-white border-r border-slate-200 flex flex-col justify-between transition-transform duration-150 lg:translate-x-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex-1 overflow-y-auto overscroll-contain">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
                alt="An-Nahda Global Model Madrasa"
                referrerPolicy="no-referrer"
                className="w-9 h-9 object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display font-bold text-xs text-slate-900 leading-tight truncate">
                  {madrasaTitle}
                </p>
                <p className="text-[11px] font-mono-tabular text-slate-500 mt-0.5">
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

          <nav className="p-3 space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setActiveTab(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer active:scale-[0.99] ${
                    isActive
                      ? 'bg-[#0B2545] text-white'
                      : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <span className="flex items-center gap-2.5 truncate">
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono-tabular text-[11px] ${
                        isActive
                          ? 'text-slate-200'
                          : item.id === 'missing_docs' && item.count > 0
                            ? 'text-red-700 font-bold'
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

        <div className="p-4 border-t border-slate-200 space-y-2.5 shrink-0 bg-white">
          <div className="min-w-0 bg-slate-50 p-2.5 rounded-lg border border-slate-200">
            <div className="flex items-center justify-between gap-1 mb-1">
              <span className="text-[11px] font-bold text-slate-900 truncate">
                {canAdmin
                  ? lang === 'bn'
                    ? '🔓 অ্যাডমিন মোড সচল'
                    : '🔓 Admin Mode Active'
                  : currentUserRole === 'moderator' && isEditorUnlocked
                    ? lang === 'bn'
                      ? '🔓 মডারেটর / স্টাফ সচল'
                      : '🔓 Moderator Active'
                    : isEditorUnlocked
                      ? lang === 'bn'
                        ? '🔓 শ্রেণি শিক্ষক সচল'
                        : '🔓 Class Teacher Active'
                      : lang === 'bn'
                        ? '👁️ দর্শক মোড (Viewer)'
                        : '👁️ Viewer Mode'}
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-tight truncate">
              {canAdmin
                ? verifiedEmail || (lang === 'bn' ? 'পূর্ণ নিয়ন্ত্রণ সচল' : 'Full admin access')
                : isEditorUnlocked
                  ? verifiedEmail ||
                    (lang === 'bn'
                      ? 'ভর্তি ও রেজাল্ট এন্ট্রি করা যাবে।'
                      : 'Admissions & results editable.')
                  : lang === 'bn'
                    ? 'শুধু দেখার জন্য। এডিট করতে আনলক করুন।'
                    : 'Read-only. Unlock to edit.'}
            </p>
          </div>

          <div className="lg:hidden">
            <PWAInstallButton lang={lang} />
          </div>

          {isEditorUnlocked ? (
            <div className="space-y-1.5">
              {!canAdmin && (
                <button
                  type="button"
                  onClick={() => openUnlockModal('admin_pin')}
                  className="w-full min-h-[38px] inline-flex items-center justify-center gap-2 px-3 py-1.5 text-xs font-semibold text-[#0B2545] bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'অ্যাডমিন আনলক' : 'Admin Unlock'}</span>
                </button>
              )}
              <button
                type="button"
                onClick={handleLockSession}
                className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 transition-colors cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'লক করুন (Viewer)' : 'Lock Session'}</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openUnlockModal('admin_pin')}
              className="w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] transition-colors cursor-pointer"
            >
              <KeyRound className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'অ্যাডমিন / স্টাফ পিন' : 'Admin / Staff PIN'}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Responsive Top Bar + Dual Calendar Strip */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 pt-safe">
          <div className="px-3 sm:px-8 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden min-h-[40px] min-w-[40px] flex items-center justify-center -ml-1 text-slate-600 hover:text-slate-900 rounded-lg hover:bg-slate-100 shrink-0 cursor-pointer"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <img
                src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
                alt={madrasaTitle}
                referrerPolicy="no-referrer"
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display text-xs sm:text-sm font-bold text-[#0B2545] truncate leading-tight hidden sm:block">
                  {madrasaTitle}
                </p>
                <p className="font-display text-xs font-bold text-[#0B2545] truncate leading-tight sm:hidden">
                  {lang === 'bn' ? 'আন-নাহদা মাদ্রাসা' : 'An-Nahda'}
                </p>
                <p className="text-[11px] font-medium text-slate-500 truncate leading-tight">
                  {activeNavTitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              {isEditorUnlocked ? (
                <button
                  type="button"
                  onClick={handleLockSession}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
                  title="Click to lock"
                >
                  <Unlock className="w-3.5 h-3.5 text-emerald-700" />
                  <span className="hidden sm:inline">
                    {canAdmin
                      ? lang === 'bn'
                        ? 'অ্যাডমিন'
                        : 'Admin'
                      : lang === 'bn'
                        ? 'স্টাফ আনলকড'
                        : 'Staff'}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => openUnlockModal('admin_pin')}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <KeyRound className="w-3.5 h-3.5 text-slate-600" />
                  <span className="hidden sm:inline">
                    {lang === 'bn' ? 'পিন লগইন' : 'PIN Login'}
                  </span>
                  <span className="sm:hidden">{lang === 'bn' ? 'লগইন' : 'Login'}</span>
                </button>
              )}
              <div className="hidden md:inline-flex">
                <PWAInstallButton lang={lang} compact />
              </div>
              <button
                type="button"
                onClick={toggleLang}
                className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'EN' : 'বাংলা'}
              </button>
              <button
                type="button"
                onClick={() => handleOpenAddModal()}
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
              >
                <UserPlus className="w-3.5 h-3.5 text-[#0B2545]" />
                <span className="hidden sm:inline">{t.newAdmission}</span>
                <span className="sm:hidden">{lang === 'bn' ? 'ভর্তি' : 'Admit'}</span>
              </button>
            </div>
          </div>

          {/* 24-Hour Gregorian + Arabic/Hijri Calendar Bar (Zero Duplicate Weekdays) */}
          <div className="px-3 sm:px-8 py-1.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-700">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="font-semibold text-slate-900 truncate">
                {lang === 'bn' ? dualCalendar.gregorian.fullBn : dualCalendar.gregorian.fullEn}
              </span>
              <span className="text-slate-400 shrink-0 hidden md:inline" aria-hidden="true">
                |
              </span>
              <span className="font-semibold text-[#0B2545] truncate hidden md:inline">
                {lang === 'bn' ? dualCalendar.hijri.fullBn : dualCalendar.hijri.fullEn}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('daily_log')}
              className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-slate-700 hover:text-[#0B2545] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span className="md:hidden text-[#0B2545] font-sans truncate max-w-[125px]">
                {lang === 'bn' ? dualCalendar.hijri.weekdayArBn : dualCalendar.hijri.weekdayArScript} ·
              </span>
              <Clock className="w-3.5 h-3.5" />
              <span>{dualCalendar.time24}</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {releaseInfo?.hasNewerBuild && dismissedUpdateTag !== releaseInfo.tagName && (
            <div className="no-print mb-4 bg-emerald-50 border border-emerald-300 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-emerald-950">
                <p className="font-bold">
                  {lang === 'bn'
                    ? `নতুন অ্যাপ আপডেট (v${releaseInfo.version}) GitHub-এ তৈরি হয়েছে!`
                    : `New App Update (v${releaseInfo.version}) is ready on GitHub!`}
                </p>
                <p className="text-[11px] text-emerald-800 mt-0.5">
                  {lang === 'bn'
                    ? 'সর্বশেষ পরিবর্তন ও ফিচার পেতে নিচের বাটনে চাপ দিয়ে সরাসরি নতুন .APK ইনস্টল করুন।'
                    : 'Tap below to download and install the latest .APK release directly.'}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={releaseInfo.apkDownloadUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'আপডেট ডাউনলোড (.APK)' : 'Download Update'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => setDismissedUpdateTag(releaseInfo.tagName)}
                  className="p-1.5 text-emerald-700 hover:bg-emerald-100 rounded-lg cursor-pointer"
                  aria-label="Dismiss update banner"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {dataLoading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="h-28 bg-white border border-slate-200 rounded-xl animate-pulse"
                  />
                ))}
              </div>
              <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />
            </div>
          ) : activeTab === 'overview' || activeTab === 'classes' ? (
            <OverviewAndClassesView
              mode={activeTab}
              madrasaNameBn={workspace.madrasaNameBn}
              madrasaNameEn={workspace.madrasaNameEn}
              academicYear={workspace.academicYear}
              classes={classes}
              docTypes={docTypes}
              students={students}
              dailyLogs={dailyLogs}
              routines={routines}
              holidays={holidays}
              notices={notices}
              hijriOffsetDays={hijriOffsetDays}
              canEditClasses={canAdminOrMod}
              editableClassIds={editableClassIds}
              lang={lang}
              onSelectClassForStudents={(classId, onlyMissing, missingDocId) => {
                setFilterClassId(classId);
                setFilterMissingDocId(missingDocId || 'all');
                setFilterResetNonce((n) => n + 1);
                setActiveTab(onlyMissing ? 'missing_docs' : 'students');
              }}
              onOpenClassesTab={() => setActiveTab('classes')}
              onOpenDailyLog={() => setActiveTab('daily_log')}
              onOpenRoutineTab={() => setActiveTab('routine')}
              onOpenHolidaysTab={() => setActiveTab('holidays')}
              onOpenResultsTab={() => setActiveTab('results')}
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
              onOpenAndroidGuide={() => setAndroidGuideOpen(true)}
              onOpenFeesTab={() => setActiveTab('fees')}
            />
          ) : activeTab === 'routine' ? (
            <RoutineView
              madrasaName={madrasaTitle}
              classes={classes}
              routines={routines}
              members={members}
              canEdit={isEditorUnlocked}
              editableClassIds={editableClassIds}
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
            />
          ) : activeTab === 'holidays' ? (
            <HolidaysAndNoticesView
              madrasaName={madrasaTitle}
              academicYear={workspace.academicYear}
              holidays={holidays}
              notices={notices}
              canEdit={isEditorUnlocked}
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
            />
          ) : activeTab === 'daily_log' ? (
            <DailyLogView
              madrasaName={madrasaTitle}
              classes={classes}
              students={students}
              dailyLogs={dailyLogs}
              hijriOffsetDays={hijriOffsetDays}
              lang={lang}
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
              onEditStudent={(stu) => {
                if (!verifyUnlockOrPrompt('শিক্ষার্থীর তথ্য এডিট')) return;
                setEditingStudent(stu);
                setModalDefaultClassId(undefined);
                setModalOpen(true);
              }}
              onToggleDoc={handleToggleDoc}
              onNotify={showToast}
            />
          ) : activeTab === 'fees' ? (
            <FeesView
              madrasaName={madrasaTitle}
              academicYear={workspace.academicYear}
              classes={classes}
              students={students}
              feePayments={feePayments}
              canCollectFees={isEditorUnlocked}
              canAdmin={canAdmin}
              editableClassIds={editableClassIds}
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
            />
          ) : activeTab === 'results' ? (
            <ExamResultsView
              madrasaNameBn={workspace.madrasaNameBn}
              madrasaNameEn={workspace.madrasaNameEn}
              academicYear={workspace.academicYear}
              hijriOffsetDays={hijriOffsetDays}
              classes={classes}
              students={students}
              examSubjects={examSubjects}
              examResults={examResults}
              editableClassIds={editableClassIds}
              canManageSubjects={canAdminOrMod}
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
                  'স্টাফ (অফিস)',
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
                setSettingsSection('subjects');
                setSettingsSectionNonce((n) => n + 1);
                setActiveTab('settings');
              }}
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
              checkingUpdate={checkingUpdate}
              onCheckForUpdate={handleCheckGithubUpdate}
              onOpenAndroidGuide={() => setAndroidGuideOpen(true)}
              onOpenAdminLogin={() => openUnlockModal('admin_pin')}
              onUpdateProfile={async (nameBn, nameEn, year, offset, nextStaffPin, nextAdminPin, nextGithubRepo) => {
                if (!verifyAdminOrPrompt('পিন ও সাধারণ সেটিংস পরিবর্তন')) return;
                await updateWorkspaceProfile(
                  workspace.id,
                  nameBn,
                  nameEn,
                  year,
                  offset,
                  nextStaffPin,
                  nextAdminPin,
                  nextGithubRepo
                );
                setWorkspace((w) =>
                  w
                    ? {
                        ...w,
                        madrasaNameBn: nameBn,
                        madrasaNameEn: nameEn,
                        academicYear: year,
                        hijriOffsetDays: offset,
                        staffPin: nextStaffPin,
                        adminPin: nextAdminPin,
                        githubRepo: normalizeGithubRepo(nextGithubRepo),
                      }
                    : null
                );
                showToast(
                  lang === 'bn'
                    ? 'সাধারণ তথ্য, পিন ও GitHub রিপো আপডেট হয়েছে'
                    : 'Profile, PINs & GitHub repo updated'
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

        {/* Mobile Quick Bottom Navigation Bar (Full Madrasa Ops Focus) */}
        <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 pb-safe">
          {[
            {
              id: 'overview' as const,
              icon: LayoutDashboard,
              label: lang === 'bn' ? 'হোম' : 'Home',
            },
            {
              id: 'routine' as const,
              icon: Calendar,
              label: lang === 'bn' ? 'রুটিন' : 'Routine',
            },
            {
              id: 'holidays' as const,
              icon: CalendarDays,
              label: lang === 'bn' ? 'ছুটি' : 'Holidays',
            },
            {
              id: 'fees' as const,
              icon: Banknote,
              label: lang === 'bn' ? 'বেতন' : 'Fees',
            },
          ].map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className={`min-h-[48px] py-1.5 flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer active:scale-[0.97] transition-transform ${
                  active ? 'text-[#0B2545]' : 'text-slate-500'
                }`}
              >
                <Icon className="w-4 h-4" />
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
      </div>

      {/* 3-Mode Unlock Modal: Email & PIN (Admin/Teacher) | Office Staff PIN | Google */}
      {pinModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full overflow-hidden shadow-xl border border-slate-200">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-[#0B2545]" />
                <h3 className="font-display font-bold text-sm text-slate-900">
                  {lang === 'bn' ? 'অফিস এডিটিং আনলক' : 'Unlock Office Editing'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPinModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Clean 3-Tab Selector */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-xl">
                <button
                  type="button"
                  onClick={() => {
                    setUnlockModalTab('admin_pin');
                    setPinError(null);
                  }}
                  className={`min-h-[38px] px-1.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                    unlockModalTab === 'admin_pin'
                      ? 'bg-white text-[#0B2545] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'ইমেইল ও পিন' : 'Email & PIN'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUnlockModalTab('staff_pin');
                    setPinError(null);
                  }}
                  className={`min-h-[38px] px-1.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                    unlockModalTab === 'staff_pin'
                      ? 'bg-white text-[#0B2545] shadow-xs'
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
                  className={`min-h-[38px] px-1.5 py-1.5 text-[11px] font-semibold rounded-lg transition-colors cursor-pointer ${
                    unlockModalTab === 'google'
                      ? 'bg-white text-[#0B2545] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? 'Google' : 'Google'}
                </button>
              </div>

              {unlockModalTab === 'staff_pin' ? (
                <form onSubmit={handleUnlockSubmit} className="space-y-3.5">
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
                      className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono tracking-widest text-center bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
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
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-xl hover:bg-[#133866] transition-colors cursor-pointer"
                    >
                      {lang === 'bn' ? 'আনলক করুন' : 'Unlock'}
                    </button>
                  </div>
                </form>
              ) : unlockModalTab === 'admin_pin' ? (
                <form onSubmit={handleAdminPinSubmit} className="space-y-3.5">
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
                      className="w-full min-h-[42px] px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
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
                      className="w-full min-h-[44px] px-3.5 py-2 text-base font-mono tracking-widest text-center bg-slate-50 border border-slate-300 rounded-xl focus:ring-2 focus:ring-[#0B2545] focus:outline-none"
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
                      className="flex-1 min-h-[42px] py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-xl hover:bg-[#133866] transition-colors cursor-pointer"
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
                        className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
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
                        className="text-xs font-bold text-[#0B2545] underline cursor-pointer"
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
                        : 'text-white bg-[#0B2545] hover:bg-[#133866]'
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

      {/* Add / Edit Student Modal */}
      <StudentModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        onSave={handleSaveStudent}
        onDelete={handleDeleteStudent}
        canDelete={canAdmin}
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
        <div className="no-print fixed bottom-16 lg:bottom-5 right-4 sm:right-5 z-50 inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#0B2545] rounded-lg shadow-lg">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}
