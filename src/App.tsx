import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  Award,
  CalendarDays,
  CheckCircle2,
  Clock,
  FileWarning,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Settings,
  Users,
  X,
} from 'lucide-react';
import { AuthGate } from './components/AuthGate';
import { DailyLogView } from './components/DailyLogView';
import { ExamResultsView } from './components/ExamResultsView';
import { OverviewAndClassesView } from './components/OverviewAndClassesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallModal';
import { SettingsView, type SettingsSection } from './components/SettingsView';
import { StudentModal } from './components/StudentModal';
import { StudentsAndMissingView } from './components/StudentsAndMissingView';
import { getDualCalendarSnapshot } from './lib/calendar';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  signOutUser,
} from './lib/firebase';
import { formatNumber, getMissingDocs, ROLE_LABELS, UI_TEXT } from './lib/i18n';
import {
  createDefaultWorkspace,
  deleteStudentAdmission,
  findUserWorkspaces,
  generateExistingRollStudents,
  removeAcademicClass,
  removeDocumentType,
  removeExamSubject,
  removeWorkspaceMember,
  saveAcademicClass,
  saveDocumentType,
  saveExamResult,
  saveExamSubject,
  saveStudentAdmission,
  saveWorkspaceMember,
  seedBoardSubjectsForClass,
  toggleStudentDocument,
  updateClassTargetsAndPrevious,
  updateWorkspaceProfile,
} from './lib/workspaceService';
import type {
  AcademicClass,
  ActiveTab,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  LangMode,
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
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [workspaceLoading, setWorkspaceLoading] = useState(false);
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  const [classes, setClasses] = useState<AcademicClass[]>([]);
  const [docTypes, setDocTypes] = useState<DocumentType[]>([]);
  const [students, setStudents] = useState<StudentAdmission[]>([]);
  const [members, setMembers] = useState<WorkspaceMember[]>([]);
  const [examSubjects, setExamSubjects] = useState<ExamSubject[]>([]);
  const [examResults, setExamResults] = useState<ExamResult[]>([]);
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
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const workspaceInitStarted = useRef<string | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Live 24-hour clock ticker (updates every 30s)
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
        // ignore storage error
      }
      return next;
    });
  };

  // 1. Auth readiness subscription
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setWorkspaces([]);
        setActiveWorkspaceId(null);
        setClasses([]);
        setDocTypes([]);
        setStudents([]);
        setMembers([]);
        setExamSubjects([]);
        setExamResults([]);
        setDailyLogs([]);
        workspaceInitStarted.current = null;
      }
    });
    return unsubscribe;
  }, []);

  // 2. Discover or create user workspace once authenticated
  useEffect(() => {
    if (!authReady || !user) return;
    if (workspaceInitStarted.current === user.uid) return;
    workspaceInitStarted.current = user.uid;

    let cancelled = false;
    setWorkspaceLoading(true);

    (async () => {
      try {
        let found = await findUserWorkspaces(user);
        if (found.length === 0) {
          const created = await createDefaultWorkspace(user);
          found = [created];
        }
        if (!cancelled) {
          setWorkspaces(found);
          setActiveWorkspaceId(found[0].id);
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
  }, [authReady, user]);

  // 3. Live Firestore listeners scoped strictly to activeWorkspaceId
  useEffect(() => {
    if (!authReady || !user || !activeWorkspaceId) return;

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

    return () => {
      unsubClasses();
      unsubDocs();
      unsubStudents();
      unsubMembers();
      unsubSubjects();
      unsubResults();
      unsubLogs();
    };
  }, [authReady, user, activeWorkspaceId]);

  const activeWorkspace = useMemo(
    () => workspaces.find((w) => w.id === activeWorkspaceId) || null,
    [workspaces, activeWorkspaceId]
  );

  // RBAC Resolution
  const { currentUserRole, editableClassIds, isOwner } = useMemo(() => {
    if (!activeWorkspace || !user) {
      return {
        currentUserRole: 'teacher' as StaffRole,
        editableClassIds: [] as string[] | null,
        isOwner: false,
      };
    }
    const ownerMatch = activeWorkspace.ownerId === user.uid;
    if (ownerMatch || user.email?.toLowerCase() === 'aaalamin804@gmail.com') {
      return {
        currentUserRole: 'admin' as StaffRole,
        editableClassIds: null,
        isOwner: ownerMatch,
      };
    }
    const myMember = members.find(
      (m) => m.email.toLowerCase() === (user.email || '').toLowerCase()
    );
    if (!myMember) {
      return {
        currentUserRole: 'moderator' as StaffRole,
        editableClassIds: null,
        isOwner: false,
      };
    }
    if (myMember.role === 'teacher') {
      return {
        currentUserRole: 'teacher' as StaffRole,
        editableClassIds: myMember.assignedClassIds || [],
        isOwner: false,
      };
    }
    return {
      currentUserRole: myMember.role,
      editableClassIds: null,
      isOwner: false,
    };
  }, [activeWorkspace, user, members]);

  const hijriOffsetDays = activeWorkspace?.hijriOffsetDays ?? 0;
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

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
        <div className="text-sm text-slate-600">{t.setupWorkspace}</div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate lang={lang} onToggleLang={toggleLang} />;
  }

  if (workspaceLoading || !activeWorkspace) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-6 gap-3">
        <img
          src="/assets/aistudio/favicon_dab5621c.png"
          alt="An-Nahda Madrasa"
          referrerPolicy="no-referrer"
          className="w-16 h-16 object-contain"
        />
        <p className="text-sm font-medium text-slate-700">{t.setupWorkspace}</p>
      </div>
    );
  }

  const madrasaTitle =
    lang === 'bn' ? activeWorkspace.madrasaNameBn : activeWorkspace.madrasaNameEn;
  const canAdmin = isOwner || currentUserRole === 'admin';
  const canAdminOrMod = canAdmin || currentUserRole === 'moderator';

  const navItems: Array<{
    id: ActiveTab;
    label: string;
    icon: typeof LayoutDashboard;
    count?: number;
  }> = [
    { id: 'overview', label: t.navOverview, icon: LayoutDashboard },
    { id: 'daily_log', label: t.navDailyLog, icon: CalendarDays },
    { id: 'classes', label: t.navClasses, icon: GraduationCap },
    { id: 'students', label: t.navStudents, icon: Users, count: students.length },
    { id: 'missing_docs', label: t.navMissing, icon: FileWarning, count: missingDocsCount },
    { id: 'results', label: t.navResults, icon: Award },
    { id: 'settings', label: t.navSettings, icon: Settings },
  ];

  const activeNavTitle = navItems.find((n) => n.id === activeTab)?.label || t.navOverview;

  const handleOpenAddModal = (classId?: string) => {
    setEditingStudent(null);
    setModalDefaultClassId(classId || (editableClassIds && editableClassIds[0]) || undefined);
    setModalOpen(true);
  };

  const handleSaveStudent = async (
    payload: StudentFormPayload,
    existingId: string | null
  ) => {
    await saveStudentAdmission(
      activeWorkspace.id,
      user,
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
    await deleteStudentAdmission(activeWorkspace.id, studentId);
    showToast(
      lang === 'bn' ? 'শিক্ষার্থীর রেকর্ড মুছে ফেলা হয়েছে' : 'Student record deleted'
    );
  };

  const handleToggleDoc = async (student: StudentAdmission, docId: string) => {
    await toggleStudentDocument(
      activeWorkspace.id,
      user,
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
                src="/assets/aistudio/favicon_dab5621c.png"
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
                    ? `শিক্ষাবর্ষ ${formatNumber(activeWorkspace.academicYear, 'bn')}`
                    : `Session ${activeWorkspace.academicYear}`}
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

          {workspaces.length > 1 && (
            <div className="px-4 pt-3">
              <select
                value={activeWorkspace.id}
                onChange={(e) => setActiveWorkspaceId(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg"
              >
                {workspaces.map((w) => (
                  <option key={w.id} value={w.id}>
                    {lang === 'bn' ? w.madrasaNameBn : w.madrasaNameEn}
                  </option>
                ))}
              </select>
            </div>
          )}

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
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900 truncate">
              {user.displayName || user.email}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              {ROLE_LABELS[currentUserRole][lang]}
              {currentUserRole === 'teacher' && editableClassIds
                ? ` (${formatNumber(editableClassIds.length, lang)} ${
                    lang === 'bn' ? 'শ্রেণি' : 'classes'
                  })`
                : ''}
            </p>
          </div>
          <div className="lg:hidden">
            <PWAInstallButton lang={lang} />
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="w-full min-h-[42px] inline-flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer active:scale-[0.99]"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.signOut}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar with Prominent Madrasa Logo & Name + Live 24h Dual Calendar Strip */}
        <header className="no-print sticky top-0 z-30 bg-white border-b border-slate-200 pt-safe">
          <div className="px-3 sm:px-8 py-2 flex items-center justify-between gap-2 sm:gap-3">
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
                src="/assets/aistudio/favicon_dab5621c.png"
                alt={madrasaTitle}
                referrerPolicy="no-referrer"
                className="w-7 h-7 sm:w-8 sm:h-8 object-contain shrink-0"
              />
              <div className="min-w-0">
                <p className="font-display text-xs sm:text-sm font-bold text-[#0B2545] truncate leading-tight">
                  {madrasaTitle}
                </p>
                <p className="text-[11px] font-medium text-slate-500 truncate leading-tight">
                  {activeNavTitle}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
              <PWAInstallButton lang={lang} compact />
              <button
                type="button"
                onClick={toggleLang}
                className="min-h-[36px] px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {lang === 'bn' ? 'EN' : 'বাংলা'}
              </button>
              {(!editableClassIds || editableClassIds.length > 0) && (
                <button
                  type="button"
                  onClick={() => handleOpenAddModal()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] transition-colors whitespace-nowrap shrink-0 cursor-pointer active:scale-[0.98]"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.newAdmission}</span>
                  <span className="sm:hidden">{lang === 'bn' ? 'ভর্তি' : 'Admit'}</span>
                </button>
              )}
            </div>
          </div>

          {/* 24-Hour Gregorian + Arabic/Hijri Calendar Bar (Single Compact Row on Mobile) */}
          <div className="px-3 sm:px-8 py-1 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-slate-700">
            <div className="flex items-center gap-2 min-w-0 truncate">
              <span className="font-semibold text-slate-900 truncate">
                {lang === 'bn' ? dualCalendar.gregorian.fullBn : dualCalendar.gregorian.fullEn}
              </span>
              <span className="text-slate-400 shrink-0 hidden sm:inline" aria-hidden="true">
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
              <span className="md:hidden text-[#0B2545] font-sans truncate max-w-[115px]">
                {lang === 'bn' ? dualCalendar.hijri.monthBn : dualCalendar.hijri.monthEn} ·
              </span>
              <Clock className="w-3.5 h-3.5" />
              <span>{dualCalendar.time24}</span>
            </button>
          </div>
        </header>

        {/* Active View Viewport */}
        <main className="flex-1 p-4 sm:p-8 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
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
              madrasaNameBn={activeWorkspace.madrasaNameBn}
              madrasaNameEn={activeWorkspace.madrasaNameEn}
              academicYear={activeWorkspace.academicYear}
              classes={classes}
              docTypes={docTypes}
              students={students}
              dailyLogs={dailyLogs}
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
              onOpenDailyLog={() => setActiveTab('daily_log')}
              onQuickAddStudent={(classId) => handleOpenAddModal(classId)}
              onUpdateClassCounts={async (classId, targetSeats, previousCount) => {
                await updateClassTargetsAndPrevious(
                  activeWorkspace.id,
                  classId,
                  targetSeats,
                  previousCount
                );
                showToast(
                  lang === 'bn'
                    ? 'পূর্ববর্তী সংখ্যা ও লক্ষ্যমাত্রা সংরক্ষণ হয়েছে'
                    : 'Previous count & target saved'
                );
              }}
              onGeneratePreviousRolls={async (cls, count) => {
                const inClass = students.filter((s) => s.classId === cls.id);
                const created = await generateExistingRollStudents(
                  activeWorkspace.id,
                  user,
                  cls,
                  inClass,
                  count,
                  hijriOffsetDays
                );
                showToast(
                  created > 0
                    ? lang === 'bn'
                      ? `${formatNumber(created, 'bn')} জন পূর্ববর্তী শিক্ষার্থীর রোল তৈরি হয়েছে`
                      : `Generated ${created} existing roll records`
                    : lang === 'bn'
                      ? 'সব পূর্ববর্তী রোল আগে থেকেই তৈরি আছে'
                      : 'All previous rolls already exist'
                );
              }}
              onToggleDoc={handleToggleDoc}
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
                setEditingStudent(stu);
                setModalDefaultClassId(undefined);
                setModalOpen(true);
              }}
              onToggleDoc={handleToggleDoc}
              onNotify={showToast}
            />
          ) : activeTab === 'results' ? (
            <ExamResultsView
              madrasaNameBn={activeWorkspace.madrasaNameBn}
              madrasaNameEn={activeWorkspace.madrasaNameEn}
              academicYear={activeWorkspace.academicYear}
              hijriOffsetDays={hijriOffsetDays}
              classes={classes}
              students={students}
              examSubjects={examSubjects}
              examResults={examResults}
              editableClassIds={editableClassIds}
              canManageSubjects={canAdminOrMod}
              lang={lang}
              onSeedBoardSubjects={async (classId) => {
                await seedBoardSubjectsForClass(activeWorkspace.id, classId);
                showToast(
                  lang === 'bn'
                    ? 'মাদ্রাসা বোর্ড নির্ধারিত বিষয়সমূহ লোড হয়েছে'
                    : 'Board subjects loaded'
                );
              }}
              onSaveResult={async (result, studentName) => {
                await saveExamResult(
                  activeWorkspace.id,
                  user,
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
              workspace={activeWorkspace}
              classes={classes}
              docTypes={docTypes}
              members={members}
              examSubjects={examSubjects}
              currentUserRole={currentUserRole}
              isOwner={isOwner}
              lang={lang}
              initialSection={settingsSection}
              sectionNonce={settingsSectionNonce}
              onUpdateProfile={async (nameBn, nameEn, year, offset) => {
                await updateWorkspaceProfile(
                  activeWorkspace.id,
                  nameBn,
                  nameEn,
                  year,
                  offset
                );
                setWorkspaces((prev) =>
                  prev.map((w) =>
                    w.id === activeWorkspace.id
                      ? {
                          ...w,
                          madrasaNameBn: nameBn,
                          madrasaNameEn: nameEn,
                          academicYear: year,
                          hijriOffsetDays: offset,
                        }
                      : w
                  )
                );
                showToast(
                  lang === 'bn'
                    ? 'সাধারণ তথ্য ও হিজরি ক্যালেন্ডার আপডেট হয়েছে'
                    : 'Profile & Hijri calendar updated'
                );
              }}
              onSaveMember={async (payload) => {
                const nextStaff = await saveWorkspaceMember(
                  activeWorkspace.id,
                  activeWorkspace.staffEmails,
                  payload
                );
                setWorkspaces((prev) =>
                  prev.map((w) =>
                    w.id === activeWorkspace.id ? { ...w, staffEmails: nextStaff } : w
                  )
                );
                showToast(
                  lang === 'bn' ? 'স্টাফ রোল সংরক্ষণ হয়েছে' : 'Staff role saved'
                );
              }}
              onRemoveMember={async (memberId, email) => {
                const nextStaff = await removeWorkspaceMember(
                  activeWorkspace.id,
                  activeWorkspace.staffEmails,
                  memberId,
                  email
                );
                setWorkspaces((prev) =>
                  prev.map((w) =>
                    w.id === activeWorkspace.id ? { ...w, staffEmails: nextStaff } : w
                  )
                );
                showToast(lang === 'bn' ? 'স্টাফ অপসারণ হয়েছে' : 'Staff removed');
              }}
              onSaveDocType={async (docId, payload) => {
                await saveDocumentType(activeWorkspace.id, docId, payload);
                showToast(
                  lang === 'bn'
                    ? 'ডকুমেন্ট তালিকা আপডেট হয়েছে'
                    : 'Document checklist updated'
                );
              }}
              onDeleteDocType={async (docId) => {
                await removeDocumentType(activeWorkspace.id, docId);
                showToast(lang === 'bn' ? 'ডকুমেন্ট মুছে ফেলা হয়েছে' : 'Document removed');
              }}
              onSaveClass={async (classId, payload) => {
                await saveAcademicClass(activeWorkspace.id, classId, payload);
                showToast(lang === 'bn' ? 'শ্রেণি সংরক্ষণ হয়েছে' : 'Class saved');
              }}
              onDeleteClass={async (classId) => {
                await removeAcademicClass(activeWorkspace.id, classId);
                showToast(lang === 'bn' ? 'শ্রেণি মুছে ফেলা হয়েছে' : 'Class removed');
              }}
              onSeedBoardSubjects={async (classId) => {
                await seedBoardSubjectsForClass(activeWorkspace.id, classId);
                showToast(
                  lang === 'bn' ? 'বোর্ড বিষয় লোড হয়েছে' : 'Board subjects loaded'
                );
              }}
              onSaveSubject={async (subjectId, payload) => {
                await saveExamSubject(activeWorkspace.id, subjectId, payload);
                showToast(lang === 'bn' ? 'বিষয় সংরক্ষণ হয়েছে' : 'Subject saved');
              }}
              onDeleteSubject={async (subjectId) => {
                await removeExamSubject(activeWorkspace.id, subjectId);
                showToast(lang === 'bn' ? 'বিষয় মুছে ফেলা হয়েছে' : 'Subject removed');
              }}
            />
          )}
        </main>

        {/* Mobile Quick Bottom Navigation Bar */}
        <nav className="no-print lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 pb-safe">
          {[
            {
              id: 'overview' as const,
              icon: LayoutDashboard,
              label: lang === 'bn' ? 'হোম' : 'Home',
            },
            {
              id: 'daily_log' as const,
              icon: CalendarDays,
              label: lang === 'bn' ? 'দৈনিক' : 'Daily',
            },
            {
              id: 'students' as const,
              icon: Users,
              label: lang === 'bn' ? 'শিক্ষার্থী' : 'Students',
            },
            {
              id: 'results' as const,
              icon: Award,
              label: lang === 'bn' ? 'রেজাল্ট' : 'Results',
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

      {/* Add / Edit Student Modal (Deletion safely inside Advanced section for Admin) */}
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
        academicYear={activeWorkspace.academicYear}
        defaultClassId={modalDefaultClassId}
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
