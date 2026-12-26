import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Award,
  Banknote,
  Bell,
  BookOpen,
  Calendar,
  CalendarDays,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  FileWarning,
  GraduationCap,
  KeyRound,
  Layers,
  ListChecks,
  Mail,
  Pin,
  Plus,
  Receipt,
  Scale,
  ShieldCheck,
  Smartphone,
  Timer,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import {
  ACTIVITY_ACTION_LABELS,
  ACTIVITY_ROLE_LABELS,
  sortActivityLogsNewestFirst,
} from '../lib/activityLog';
import { filterPaymentsForAcademicYear, getFeeHeadLabel } from '../lib/feeLedger';
import { formatReceiptNo, summarizeAccounts } from '../lib/accounts';
import { latestPublishedResult, studentMonthlyDueNet } from '../lib/guardianMessages';
import {
  expectedMonthlyFeeByStudentId,
  summarizeCurrentMonthDues,
  summarizeOutstandingDues,
} from '../lib/dues';
import { isAssignedTeacherName } from '../lib/v2/teacherTools';
import {
  aggregateClassResultProgress,
  computeClassResultProgress,
} from '../lib/resultProgress';
import { EnrollmentTimeline } from './EnrollmentTimeline';
import { getDualCalendarSnapshot, toLocalDateKey } from '../lib/calendar';
import {
  buildRoutineConflictMap,
  formatNumber,
  getAcademicSeasonPhase,
  getClassFeeRates,
  getMissingDocs,
  getPortalRoleMeta,
  getTodayWeekdayKey,
  HOLIDAY_CATEGORY_LABELS,
  LEVEL_LABELS,
  NOTICE_AUDIENCE_LABELS,
  resolveSiblingFeePlan,
  WEEKDAY_OPTIONS,
} from '../lib/i18n';
import type {
  AcademicClass,
  AccountEntry,
  ActivePortalRole,
  ActivityLog,
  ClassLevel,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  FeePayment,
  GuardianMessage,
  HolidayEntry,
  LangMode,
  NoticeEntry,
  RoutineEntry,
  StudentAdmission,
  StudentEnrollmentHistory,
  WeekdayKey,
  WorkspaceMember,
} from '../types/madrasa';

export interface RoleDashboardProps {
  portalRole: ActivePortalRole;
  activeMember: WorkspaceMember | null;
  verifiedEmail: string | null;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  guardianStudents: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  feePayments: FeePayment[];
  accountEntries?: AccountEntry[];
  examSubjects?: ExamSubject[];
  examResults: ExamResult[];
  guardianMessages?: GuardianMessage[];
  dailyLogs: DailyLog[];
  activityLogs?: ActivityLog[];
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  hijriOffsetDays: number;
  editableClassIds: string[] | null;
  isPreviewMode?: boolean;
  lang: LangMode;
  onSelectClassForStudents: (
    classId: string,
    onlyMissing?: boolean,
    missingDocId?: string
  ) => void;
  onOpenClassesTab: () => void;
  onOpenDailyLog: () => void;
  onOpenRoutineTab: () => void;
  onOpenHolidaysTab: () => void;
  onOpenResultsTab: (classId?: string) => void;
  onOpenFeesTab: () => void;
  onOpenAccountsTab?: () => void;
  onOpenReportsTab?: () => void;
  onOpenMessagesTab?: () => void;
  onOpenSettingsTab: () => void;
  onOpenApprovalsTab?: () => void;
  pendingAccessCount?: number;
  pendingGuardianLinkCount?: number;
  onQuickAddStudent: (classId?: string) => void;
  onOpenBatchPrevModal: () => void;
  onOpenAndroidGuide: () => void;
  /** 'google' = own Google / email-password staff account; 'guardian' = own guardian account. */
  onOpenLoginModal: (tab?: 'google' | 'guardian') => void;
  onSwitchRolePreview?: (role: ActivePortalRole) => void;
}

const MONTH_NAMES_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function RoleDashboards({
  portalRole,
  activeMember,
  verifiedEmail,
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  classes,
  docTypes,
  students,
  guardianStudents,
  enrollmentHistory = [],
  feePayments,
  accountEntries = [],
  examSubjects = [],
  examResults,
  guardianMessages = [],
  dailyLogs,
  activityLogs = [],
  routines,
  holidays,
  notices,
  hijriOffsetDays,
  editableClassIds,
  isPreviewMode = false,
  lang,
  onSelectClassForStudents,
  onOpenClassesTab,
  onOpenDailyLog,
  onOpenRoutineTab,
  onOpenHolidaysTab,
  onOpenResultsTab,
  onOpenFeesTab,
  onOpenAccountsTab,
  onOpenReportsTab,
  onOpenMessagesTab,
  onOpenSettingsTab,
  onOpenApprovalsTab,
  pendingAccessCount = 0,
  pendingGuardianLinkCount = 0,
  onQuickAddStudent,
  onOpenBatchPrevModal,
  onOpenAndroidGuide,
  onOpenLoginModal,
  onSwitchRolePreview,
}: RoleDashboardProps) {
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const classMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c])),
    [sortedClasses]
  );
  const sortedDocs = useMemo(
    () => [...docTypes].sort((a, b) => a.order - b.order),
    [docTypes]
  );

  const todayDate = useMemo(() => new Date(), []);
  const todayCal = useMemo(
    () => getDualCalendarSnapshot(todayDate, hijriOffsetDays),
    [todayDate, hijriOffsetDays]
  );
  const todayKey = toLocalDateKey(todayDate);
  const currentMonthPrefix = todayKey.slice(0, 7);
  const routineConflictCount = useMemo(
    () => buildRoutineConflictMap(routines).size,
    [routines]
  );
  const currentMonthNumKey = String(todayDate.getMonth() + 1).padStart(2, '0');
  const currentMonthPeriodKey = `${academicYear || String(todayDate.getFullYear())}-${currentMonthNumKey}`;
  // Total dues uses the same rule as the fees page: recorded periods
  // plus the current month's fee for students who have not paid yet,
  // so this card can never read ৳0 while fees show a due.
  const outstandingDues = useMemo(
    () =>
      summarizeOutstandingDues({
        students,
        classes: sortedClasses,
        feePayments,
        periodKey: currentMonthPeriodKey,
        academicYear,
      }),
    [students, sortedClasses, feePayments, currentMonthPeriodKey, academicYear]
  );
  const totalRecordedDues = outstandingDues.totalDue;
  const currentMonthLabel =
    lang === 'bn'
      ? MONTH_NAMES_BN[todayDate.getMonth()] || ''
      : MONTH_NAMES_EN[todayDate.getMonth()] || '';
  const todayWeekday = getTodayWeekdayKey(todayDate);
  const season = useMemo(() => getAcademicSeasonPhase(todayDate), [todayDate]);
  const roleMeta = useMemo(() => getPortalRoleMeta(portalRole, lang), [portalRole, lang]);

  const effectiveGuardianStudents = useMemo(() => {
    if (portalRole === 'guardian' && guardianStudents.length === 0 && isPreviewMode) {
      return students.slice(0, 2);
    }
    return guardianStudents;
  }, [portalRole, guardianStudents, isPreviewMode, students]);

  const effectiveEditableClassIds = useMemo(() => {
    if (portalRole === 'class_teacher' && editableClassIds === null && isPreviewMode) {
      return sortedClasses[0] ? [sortedClasses[0].id] : [];
    }
    return editableClassIds;
  }, [portalRole, editableClassIds, isPreviewMode, sortedClasses]);

  const [routineDay, setRoutineDay] = useState<WeekdayKey>(
    todayWeekday === 'fri' ? 'sat' : todayWeekday
  );
  const [teacherAllSchedule, setTeacherAllSchedule] = useState(false);
  const [selectedTeacherClassId, setSelectedTeacherClassId] = useState<string>('');
  const [selectedChildId, setSelectedChildId] = useState<string>(
    () => effectiveGuardianStudents[0]?.id || ''
  );
  // Guardian preview: report card stays inline (own child only) instead
  // of opening the full Admin results page.
  const [showGuardianReportCard, setShowGuardianReportCard] = useState(false);

  const activeChild = useMemo(() => {
    if (effectiveGuardianStudents.length === 0) return null;
    return (
      effectiveGuardianStudents.find((s) => s.id === selectedChildId) ||
      effectiveGuardianStudents[0]
    );
  }, [effectiveGuardianStudents, selectedChildId]);

  const siblingPlan = useMemo(
    () => resolveSiblingFeePlan(students, classes),
    [students, classes]
  );

  // Scoped students for Class Teacher vs full roster
  const scopedStudents = useMemo(() => {
    if (portalRole === 'class_teacher' && effectiveEditableClassIds) {
      const set = new Set(effectiveEditableClassIds);
      return students.filter((s) => set.has(s.classId));
    }
    return students;
  }, [portalRole, effectiveEditableClassIds, students]);

  const scopedClasses = useMemo(() => {
    if (portalRole === 'class_teacher' && effectiveEditableClassIds) {
      const set = new Set(effectiveEditableClassIds);
      return sortedClasses.filter((c) => set.has(c.id));
    }
    return sortedClasses;
  }, [portalRole, effectiveEditableClassIds, sortedClasses]);

  // Holiday & Notice snapshots
  const activeHolidayToday = useMemo(
    () => holidays.find((h) => todayKey >= h.startDate && todayKey <= h.endDate) || null,
    [holidays, todayKey]
  );
  const upcomingHolidays = useMemo(
    () =>
      [...holidays]
        .filter((h) => h.endDate >= todayKey)
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [holidays, todayKey]
  );
  const nextHoliday = activeHolidayToday || upcomingHolidays[0] || null;
  const nextHolidayDays = useMemo(() => {
    if (!nextHoliday) return null;
    if (todayKey >= nextHoliday.startDate && todayKey <= nextHoliday.endDate) return 0;
    const a = new Date(`${todayKey}T12:00:00`).getTime();
    const b = new Date(`${nextHoliday.startDate}T12:00:00`).getTime();
    return Math.max(0, Math.round((b - a) / 86400000));
  }, [nextHoliday, todayKey]);

  const roleFilteredNotices = useMemo(() => {
    return [...notices]
      .filter((n) => {
        if (portalRole === 'guardian') {
          return n.audience === 'all' || n.audience === 'guardians';
        }
        // Active teachers may read notices for every audience.
        return true;
      })
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.dateKey.localeCompare(a.dateKey);
      });
  }, [notices, portalRole]);

  // Financial & Academic Metrics (respects Class Teacher scoping)
  const metrics = useMemo(() => {
    let docsMissingCount = 0;
    const missingList: Array<{ student: StudentAdmission; missingCount: number }> = [];

    for (const s of scopedStudents) {
      if (s.studentType === 'existing') continue;
      const { missingRequired } = getMissingDocs(s, sortedDocs);
      if (missingRequired.length > 0) {
        docsMissingCount += 1;
        missingList.push({ student: s, missingCount: missingRequired.length });
      }
    }

    // Current-month dues netted per student (fee - waiver - cash -
    // earlier advance); one student's advance never hides another's due.
    const currentMonthDues = summarizeCurrentMonthDues({
      students: scopedStudents,
      classes: sortedClasses,
      feePayments,
      periodKey: currentMonthPeriodKey,
      academicYear,
    });
    const monthlyExpected = currentMonthDues.expectedTotal;
    const monthlyCollected = currentMonthDues.collectedTotal;
    const monthlyPaidStudents = currentMonthDues.paidCount;

    const todayReceipts = feePayments.filter((p) => p.dateKey === todayKey);
    const todayCollectedTotal = todayReceipts.reduce((acc, p) => acc + (p.paidAmount || 0), 0);

    const monthReceipts = feePayments.filter((p) => p.dateKey.startsWith(currentMonthPrefix));
    const monthTotalAllFees = monthReceipts.reduce((acc, p) => acc + (p.paidAmount || 0), 0);

    const currentYearStr = academicYear || String(todayDate.getFullYear());
    const classProgressRows = scopedClasses.map((cls) =>
      computeClassResultProgress({
        classId: cls.id,
        students: scopedStudents.filter((s) => s.classId === cls.id),
        configuredSubjects: examSubjects.filter((sub) => sub.classId === cls.id),
        examResults,
        examYear: currentYearStr,
        term: 'annual',
      })
    );
    const resultAgg = aggregateClassResultProgress(classProgressRows);
    const evaluatedCount = resultAgg.totalComplete;
    const partialEvaluatedCount = resultAgg.totalPartial;
    const passedCount = resultAgg.totalPassed;
    const overallResultPct = resultAgg.overallCompletionPct;
    const todayLogs = dailyLogs.filter((l) => l.dateKey === todayCal.dateKey);

    return {
      totalStudents: scopedStudents.length,
      docsMissingCount,
      missingList: missingList.slice(0, 5),
      monthlyExpected,
      monthlyCollected,
      monthlyDue: currentMonthDues.totalDue,
      monthlyPaidStudents,
      monthlyDueStudents: currentMonthDues.dueCount,
      todayReceiptsCount: todayReceipts.length,
      todayCollectedTotal,
      monthReceiptsCount: monthReceipts.length,
      monthTotalAllFees,
      evaluatedCount,
      partialEvaluatedCount,
      passedCount,
      overallResultPct,
      todayLogs,
    };
  }, [
    scopedStudents,
    sortedDocs,
    feePayments,
    currentMonthPeriodKey,
    sortedClasses,
    scopedClasses,
    examSubjects,
    todayKey,
    currentMonthPrefix,
    academicYear,
    todayDate,
    examResults,
    dailyLogs,
    todayCal.dateKey,
  ]);

  // Routine filters per role
  const classOrderMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c.order])),
    [sortedClasses]
  );

  const teacherMatchedRoutines = useMemo(() => {
    const emailLow = (verifiedEmail || '').trim().toLowerCase();
    const nameLow = (activeMember?.displayName || '').trim().toLowerCase();
    return routines.filter((r) => {
      const rEmail = (r.teacherEmail || '').trim().toLowerCase();
      const rName = (r.teacherName || '').trim().toLowerCase();
      if (emailLow && rEmail && rEmail === emailLow) return true;
      if (
        nameLow &&
        isAssignedTeacherName(r.teacherName) &&
        (rName === nameLow || rName.includes(nameLow) || nameLow.includes(rName))
      ) {
        return true;
      }
      return false;
    });
  }, [routines, verifiedEmail, activeMember]);

  const closedToday = todayWeekday === 'fri' || Boolean(activeHolidayToday);
  const closedTodayLabel =
    lang === 'bn'
      ? todayWeekday === 'fri'
        ? 'আজ শুক্রবার — সাপ্তাহিক ছুটি, ক্লাস বন্ধ।'
        : `আজ ছুটি (${activeHolidayToday?.titleBn || ''}) — ক্লাস বন্ধ।`
      : todayWeekday === 'fri'
        ? 'Friday weekly holiday — classes are closed today.'
        : `Holiday today (${activeHolidayToday?.titleEn || activeHolidayToday?.titleBn || ''}) — classes are closed.`;
  const roleDayRoutines = useMemo(() => {
    if (closedToday && routineDay === todayWeekday) return [];
    let source = routines;
    if (portalRole === 'class_teacher' && effectiveEditableClassIds && !teacherAllSchedule) {
      const set = new Set(effectiveEditableClassIds);
      source = routines.filter((r) => set.has(r.classId));
    } else if (portalRole === 'subject_teacher' && !teacherAllSchedule && teacherMatchedRoutines.length > 0) {
      source = teacherMatchedRoutines;
    } else if (portalRole === 'guardian' && activeChild) {
      source = routines.filter((r) => r.classId === activeChild.classId);
    }

    return source
      .filter((r) => r.dayOfWeek === routineDay)
      .sort((a, b) => {
        if (a.periodOrder !== b.periodOrder) return a.periodOrder - b.periodOrder;
        return (classOrderMap.get(a.classId) ?? 99) - (classOrderMap.get(b.classId) ?? 99);
      });
  }, [
    routines,
    portalRole,
    effectiveEditableClassIds,
    teacherAllSchedule,
    teacherMatchedRoutines,
    activeChild,
    routineDay,
    classOrderMap,
    closedToday,
    todayWeekday,
  ]);

  const dayTotalPeriodsCount = useMemo(
    () => routines.filter((r) => r.dayOfWeek === routineDay).length,
    [routines, routineDay]
  );

  const dayActiveTeachersCount = useMemo(() => {
    const set = new Set<string>();
    for (const r of routines) {
      if (r.dayOfWeek === routineDay && isAssignedTeacherName(r.teacherName)) {
        set.add(r.teacherName.trim());
      }
    }
    return set.size;
  }, [routines, routineDay]);

  const madrasaTitle = lang === 'bn' ? madrasaNameBn : madrasaNameEn;
  const levelGroups: ClassLevel[] = ['pre_primary', 'ebtedayee', 'dakhil'];

  const studentsByClass = useMemo(() => {
    const map = new Map<string, StudentAdmission[]>();
    for (const c of sortedClasses) map.set(c.id, []);
    for (const s of students) {
      map.get(s.classId)?.push(s);
    }
    return map;
  }, [sortedClasses, students]);

  const routineConflictsMap = useMemo(
    () => buildRoutineConflictMap(routines),
    [routines]
  );

  const teacherLiveRadar = useMemo(() => {
    const toMins = (hhmm: string): number => {
      const m = /^(\d{1,2}):(\d{2})/.exec((hhmm || '').trim());
      if (!m) return -1;
      return Number(m[1]) * 60 + Number(m[2]);
    };
    const nowMins = toMins(todayCal.time24);
    let source = routines;
    if (portalRole === 'class_teacher' && effectiveEditableClassIds) {
      const set = new Set(effectiveEditableClassIds);
      source = routines.filter((r) => set.has(r.classId));
    } else if (portalRole === 'subject_teacher' && teacherMatchedRoutines.length > 0) {
      source = teacherMatchedRoutines;
    }
    const todaySlots = closedToday
      ? []
      : source
          .filter((r) => r.dayOfWeek === todayWeekday)
          .sort((a, b) => {
            if (a.periodOrder !== b.periodOrder) return a.periodOrder - b.periodOrder;
            return (classOrderMap.get(a.classId) ?? 99) - (classOrderMap.get(b.classId) ?? 99);
          });

    let currentSlot: RoutineEntry | null = null;
    let nextSlot: RoutineEntry | null = null;
    if (!closedToday && nowMins >= 0) {
      for (const slot of todaySlots) {
        const sMin = toMins(slot.startTime);
        const eMin = toMins(slot.endTime);
        if (sMin >= 0 && eMin > sMin && nowMins >= sMin && nowMins < eMin) {
          currentSlot = slot;
        } else if (sMin > nowMins && !nextSlot) {
          nextSlot = slot;
        }
      }
    }
    const remainingMin =
      currentSlot && nowMins >= 0 ? Math.max(1, toMins(currentSlot.endTime) - nowMins) : 0;
    const startsInMin =
      nextSlot && nowMins >= 0 ? Math.max(1, toMins(nextSlot.startTime) - nowMins) : 0;

    return {
      todaySlots,
      currentSlot,
      nextSlot,
      remainingMin,
      startsInMin,
    };
  }, [
    todayCal.time24,
    routines,
    portalRole,
    effectiveEditableClassIds,
    teacherMatchedRoutines,
    closedToday,
    todayWeekday,
    classOrderMap,
  ]);

  const teacherRecentActivity = useMemo(
    () => sortActivityLogsNewestFirst(activityLogs).slice(0, 6),
    [activityLogs]
  );

  const subjectsByClass = useMemo(() => {
    const map = new Map<string, ExamSubject[]>();
    for (const sub of examSubjects) {
      const list = map.get(sub.classId);
      if (list) list.push(sub);
      else map.set(sub.classId, [sub]);
    }
    return map;
  }, [examSubjects]);

  const annualResultBoard = useMemo(() => {
    const yearKey = academicYear || String(todayDate.getFullYear());
    const rows = scopedClasses
      .map((cls) => {
        const clsStudents = studentsByClass.get(cls.id) || [];
        const clsSubjects = subjectsByClass.get(cls.id) || [];
        const progress = computeClassResultProgress({
          classId: cls.id,
          students: clsStudents,
          configuredSubjects: clsSubjects,
          examResults,
          examYear: yearKey,
          term: 'annual',
        });
        return {
          classObj: cls,
          progress,
          studentCount: progress.studentCount,
          subjectCount: progress.totalSubjects,
          completedSubjectsCount: progress.completedSubjectsCount,
          partialSubjectsCount: progress.partialSubjectsCount,
          remainingSubjectsCount: progress.remainingSubjectsCount,
          evaluatedCount: progress.completeCount,
          partialCount: progress.partialCount,
          passedCount: progress.passedCount,
          publishedCount: progress.publishedCount,
          draftCount: progress.draftCompleteCount,
          remainingCount: progress.remainingCount,
          completionPct: progress.completionPct,
          publishPct:
            progress.studentCount > 0
              ? Math.min(100, Math.round((progress.publishedCount / progress.studentCount) * 100))
              : 0,
        };
      })
      .filter((r) => r.studentCount > 0 || r.evaluatedCount > 0 || r.partialCount > 0);

    const agg = aggregateClassResultProgress(rows.map((r) => r.progress));
    const firstIncompleteClassId =
      rows.find((r) => r.remainingCount > 0 || r.draftCount > 0)?.classObj.id ||
      rows[0]?.classObj.id ||
      scopedClasses[0]?.id;

    return {
      rows,
      totalStudents: agg.totalStudents,
      totalEvaluated: agg.totalComplete,
      totalPartial: agg.totalPartial,
      totalPublished: agg.totalPublished,
      totalDraft: agg.totalDraftComplete,
      totalRemaining: agg.totalRemaining,
      overallEvalPct: agg.overallCompletionPct,
      totalCompletedSubjects: agg.totalCompletedSubjects,
      totalSubjects: agg.totalSubjects,
      totalRemainingSubjects: agg.totalRemainingSubjects,
      firstIncompleteClassId,
    };
  }, [scopedClasses, studentsByClass, subjectsByClass, examResults, academicYear, todayDate]);

  const renderDecemberResultCommandCard = (
    variant: 'admin' | 'head_teacher' | 'class_teacher' | 'subject_teacher'
  ) => {
    if (season.key !== 'annual_exam' || annualResultBoard.totalStudents === 0) {
      return null;
    }
    const palette =
      variant === 'admin'
        ? {
            shell: 'bg-gradient-to-br from-[#FFFDF7] via-white to-[#EEF5FA] border-[#D4AF37]/70',
            badge: 'text-[#8A5E10]',
            heading: 'text-[#092C44]',
            cta: 'bg-[#092C44] text-white hover:bg-[#0E3D5E]',
            bar: 'from-[#092C44] via-[#136F46] to-[#D4AF37]',
          }
        : variant === 'head_teacher'
          ? {
              shell: 'bg-gradient-to-br from-[#F4FAF8] via-white to-[#FFFDF5] border-[#D4AF37]/70',
              badge: 'text-[#0E5945]',
              heading: 'text-[#052336]',
              cta: 'bg-gradient-to-r from-[#062438] to-[#0E5945] text-white hover:brightness-110',
              bar: 'from-[#062438] via-[#0E5945] to-[#D4AF37]',
            }
          : variant === 'class_teacher'
            ? {
                shell: 'bg-gradient-to-br from-[#F4FBF9] via-white to-[#FFFDF6] border-teal-300/80',
                badge: 'text-teal-800',
                heading: 'text-[#0A3E40]',
                cta: 'bg-[#0A3E40] text-white hover:bg-[#115B54]',
                bar: 'from-[#0A3E40] to-[#136F46]',
              }
            : {
                shell: 'bg-gradient-to-br from-[#F5F7FF] via-white to-[#FFFDF6] border-indigo-200',
                badge: 'text-indigo-800',
                heading: 'text-[#15205C]',
                cta: 'bg-[#15205C] text-white hover:bg-[#232D7D]',
                bar: 'from-[#15205C] to-[#136F46]',
              };

    return (
      <section className={`border rounded-2xl p-4 sm:p-5 space-y-4 shadow-xs ${palette.shell}`}>
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className={`text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 ${palette.badge}`}>
              <Award className="w-4 h-4 shrink-0" />
              <span>
                {lang === 'bn'
                  ? 'ডিসেম্বর অগ্রাধিকার · বার্ষিক পরীক্ষা ও ফলাফল কেন্দ্র'
                  : 'December Priority · Annual Exam & Result Command'}
              </span>
            </p>
            <h2 className={`font-display text-base sm:text-lg font-bold mt-0.5 break-words ${palette.heading}`}>
              {lang === 'bn'
                ? `সম্পূর্ণ ${formatNumber(annualResultBoard.totalEvaluated, 'bn')}/${formatNumber(annualResultBoard.totalStudents, 'bn')} জন (${formatNumber(annualResultBoard.overallEvalPct, 'bn')}%) · আংশিক ${formatNumber(annualResultBoard.totalPartial, 'bn')} · বাকি ${formatNumber(annualResultBoard.totalRemaining, 'bn')} জন`
                : `Complete ${annualResultBoard.totalEvaluated}/${annualResultBoard.totalStudents} (${annualResultBoard.overallEvalPct}%) · Partial ${annualResultBoard.totalPartial} · Incomplete ${annualResultBoard.totalRemaining}`}
            </h2>
            <p className="text-xs text-slate-600 mt-0.5 tabular-nums break-words">
              {lang === 'bn'
                ? `বিষয় সম্পন্ন: ${formatNumber(annualResultBoard.totalCompletedSubjects, 'bn')}/${formatNumber(annualResultBoard.totalSubjects, 'bn')}টি (বাকি ${formatNumber(annualResultBoard.totalRemainingSubjects, 'bn')}টি) · প্রকাশিত: ${formatNumber(annualResultBoard.totalPublished, 'bn')} জন · ড্রাফট: ${formatNumber(annualResultBoard.totalDraft, 'bn')} জন`
                : `Subjects complete: ${annualResultBoard.totalCompletedSubjects}/${annualResultBoard.totalSubjects} (${annualResultBoard.totalRemainingSubjects} remaining) · Published: ${annualResultBoard.totalPublished} · Draft: ${annualResultBoard.totalDraft}`}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onOpenResultsTab(annualResultBoard.firstIncompleteClassId)}
            className={`min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold rounded-xl cursor-pointer shrink-0 transition-colors ${palette.cta}`}
          >
            <FileSpreadsheet className="w-4 h-4 text-[#F1D583] shrink-0" />
            <span>
              {lang === 'bn' ? 'রেজাল্ট ও মার্কশীট প্যানেল খুলুন' : 'Open Results & Marksheets'}
            </span>
            <ArrowRight className="w-3.5 h-3.5 shrink-0" />
          </button>
        </div>

        <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
          <div
            className={`h-full bg-gradient-to-r transition-all ${palette.bar}`}
            style={{ width: `${annualResultBoard.overallEvalPct}%` }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-2.5">
          {annualResultBoard.rows.map((row) => {
            const complete = row.progress.allCompleteAndPublished;
            const allMarksDone = row.remainingCount === 0 && row.studentCount > 0 && row.subjectCount > 0;
            return (
              <button
                key={row.classObj.id}
                type="button"
                onClick={() => onOpenResultsTab(row.classObj.id)}
                className={`min-w-0 text-left rounded-xl p-3 border transition-all cursor-pointer crest-card-hover ${
                  complete
                    ? 'bg-emerald-50/70 border-emerald-200 hover:border-[#136F46]'
                    : allMarksDone
                      ? 'bg-white border-emerald-300/80 hover:border-[#136F46]'
                      : row.partialCount > 0
                        ? 'bg-amber-50/40 border-amber-300/90 hover:border-[#B45309]'
                        : 'bg-white border-slate-200 hover:border-[#092C44]'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 min-w-0">
                  <span className="text-xs font-bold text-slate-900 truncate">
                    {lang === 'bn' ? row.classObj.nameBn : row.classObj.nameEn}
                  </span>
                  <span
                    className={`font-mono-tabular text-[11px] font-bold shrink-0 ${
                      allMarksDone ? 'text-[#136F46]' : row.completionPct > 0 ? 'text-[#B45309]' : 'text-slate-500'
                    }`}
                  >
                    {formatNumber(row.completionPct, lang)}%
                  </span>
                </div>
                <p className="mt-1 font-mono-tabular text-xs font-semibold text-slate-800 break-words">
                  {lang === 'bn'
                    ? `সম্পূর্ণ: ${formatNumber(row.evaluatedCount, 'bn')}/${formatNumber(row.studentCount, 'bn')} জন`
                    : `Complete: ${row.evaluatedCount}/${row.studentCount}`}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold font-mono-tabular break-words text-[#092C44]">
                  {lang === 'bn'
                    ? row.remainingSubjectsCount > 0
                      ? `বিষয়: ${formatNumber(row.completedSubjectsCount, 'bn')}/${formatNumber(row.subjectCount, 'bn')} · বাকি: ${formatNumber(row.remainingSubjectsCount, 'bn')}টি`
                      : `বিষয়: ${formatNumber(row.subjectCount, 'bn')}/${formatNumber(row.subjectCount, 'bn')}টি সম্পন্ন`
                    : row.remainingSubjectsCount > 0
                      ? `Subj: ${row.completedSubjectsCount}/${row.subjectCount} · Left: ${row.remainingSubjectsCount}`
                      : `Subj: ${row.subjectCount}/${row.subjectCount} done`}
                </p>
                <p className="mt-0.5 text-[10.5px] text-slate-600 break-words font-mono-tabular">
                  {row.partialCount > 0
                    ? lang === 'bn'
                      ? `আংশিক: ${formatNumber(row.partialCount, 'bn')} জন`
                      : `Partial: ${row.partialCount}`
                    : row.remainingCount > 0
                      ? lang === 'bn'
                        ? `নম্বর বাকি: ${formatNumber(row.remainingCount, 'bn')} জন`
                        : `${row.remainingCount} remaining`
                      : row.draftCount > 0
                        ? lang === 'bn'
                          ? `প্রকাশ বাকি: ${formatNumber(row.draftCount, 'bn')} জন`
                          : `${row.draftCount} to publish`
                        : lang === 'bn'
                          ? 'প্রকাশিত · মার্কশীট প্রস্তুত →'
                          : 'Published · Ready →'}
                </p>
              </button>
            );
          })}
        </div>
      </section>
    );
  };

  const previewBanner =
    isPreviewMode && onSwitchRolePreview ? (
      <div className="no-print rounded-xl bg-gradient-to-r from-[#04182B] via-[#092C44] to-[#0D3B5E] border border-[#D4AF37]/60 text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-xs">
        <div className="flex items-center gap-2 text-xs min-w-0">
          <Eye className="w-4 h-4 text-[#E8C97A] shrink-0" />
          <span className="font-semibold truncate">
            {lang === 'bn'
              ? `প্রধান অ্যাডমিন প্রিভিউ চালু: ${roleMeta.label}`
              : `Principal Admin Preview: ${roleMeta.label}`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {(
            [
              { role: 'head_teacher' as const, bn: 'প্রধান শিক্ষক', en: 'Head Teacher' },
              { role: 'class_teacher' as const, bn: 'শ্রেণি শিক্ষক', en: 'Class Teacher' },
              { role: 'subject_teacher' as const, bn: 'বিষয় শিক্ষক', en: 'Subject Teacher' },
              { role: 'moderator' as const, bn: 'হিসাব ব্যবস্থাপক', en: 'Accounts' },
            ]
          ).map((item) => (
            <button
              key={item.role}
              type="button"
              onClick={() => onSwitchRolePreview(item.role)}
              className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                portalRole === item.role
                  ? 'bg-[#D4AF37] text-[#04182B]'
                  : 'bg-white/10 text-slate-200 hover:bg-white/20'
              }`}
            >
              {lang === 'bn' ? item.bn : item.en}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onSwitchRolePreview('admin')}
            className="min-h-[32px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold bg-[#E8C97A] text-[#04182B] hover:bg-[#f2da95] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>{lang === 'bn' ? 'প্রধান অ্যাডমিনে ফিরুন' : 'Back to Admin'}</span>
          </button>
        </div>
      </div>
    ) : null;

  // =========================================================================
  // 1. DEDICATED GUARDIAN DASHBOARD (100% Child & Family Centered)
  // =========================================================================
  if (portalRole === 'guardian') {
    if (!activeChild) {
      return (
        <div className="space-y-4">
          {previewBanner}
          <div className="bg-white border border-emerald-200 rounded-2xl p-8 text-center space-y-4">
          <p className="text-base sm:text-lg font-bold text-[#092C44] leading-relaxed">
            {lang === 'bn'
              ? 'আপনার মোবাইল নম্বরের সঙ্গে এখনো কোনো সন্তানের তথ্য যুক্ত হয়নি'
              : 'No student is linked to your mobile number yet'}
          </p>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl mx-auto">
            {lang === 'bn'
              ? 'অভিভাবক লগইনে শুধু অফিসে দেওয়া মোবাইল নম্বর দিয়ে ঢুকুন — রোল, ইমেইল বা পাসওয়ার্ড লাগবে না। ঢুকতে না পারলে অফিসে মোবাইল নম্বরটা ঠিক আছে কিনা যাচাই করুন।'
              : 'Use guardian sign-in with only your mobile number — no roll, email or password needed. If it fails, ask the office to check the mobile number on record.'}
          </p>
          <button
            type="button"
            onClick={() => onOpenLoginModal('guardian')}
            className="min-h-[52px] px-6 py-3 text-base font-bold text-white bg-[#136F46] rounded-xl cursor-pointer"
          >
            {lang === 'bn' ? 'মোবাইল নম্বর দিয়ে লগইন' : 'Sign in with Mobile Number'}
          </button>
          </div>
        </div>
      );
    }

    const childClass = classMap.get(activeChild.classId);
    const childRates = getClassFeeRates(childClass);
    const childSibling = siblingPlan.byStudentId.get(activeChild.id);
    const childMonthlyExpected = childSibling
      ? Math.round(childRates.monthlyFee * childSibling.feeFactor)
      : childRates.monthlyFee;
    const childPayments = filterPaymentsForAcademicYear(
      feePayments.filter((p) => p.studentId === activeChild.id),
      academicYear
    );
    const childMonthDue = studentMonthlyDueNet(
      activeChild.id,
      feePayments,
      currentMonthPeriodKey,
      childMonthlyExpected,
      academicYear
    );
    const childSessionPaid = childPayments.reduce((acc, p) => acc + (p.paidAmount || 0), 0);
    const childMissing = getMissingDocs(activeChild, sortedDocs);
    // Latest published report only; unpublished marks never reach guardians.
    const childResult = latestPublishedResult(activeChild.id, examResults);
    const openGuardianReportCard = (classId?: string) => {
      if (isPreviewMode) {
        setShowGuardianReportCard((v) => !v);
      } else {
        onOpenResultsTab(classId);
      }
    };

    return (
      <div className="space-y-5 animate-crest-fade-up">
        {previewBanner}
        {/* 1. Guardian: Warm Ivory & Antique Gold Family Portal */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#FFFDF7] via-[#F7FBF8] to-[#ECFDF5] text-[#092C44] px-5 py-5 sm:px-6 border border-[#C59B38]/40 shadow-xs">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#C59B38] via-[#136F46] to-[#C59B38]" />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-0.5">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#092C44] border border-[#C59B38]/60 text-[#E8C97A] flex items-center justify-center font-display font-bold text-xl shrink-0">
                {(activeChild.nameBn || activeChild.nameEn || 'S').trim().charAt(0)}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#9A6B16]">
                  {roleMeta.label} · {madrasaTitle}
                </p>
                <h1 className="font-display text-lg sm:text-xl font-bold text-[#092C44] leading-snug mt-0.5 truncate">
                  {activeChild.nameBn}
                </h1>
                <p className="text-xs sm:text-sm text-[#136F46] font-medium mt-0.5 tabular-nums">
                  {childClass ? (lang === 'bn' ? childClass.nameBn : childClass.nameEn) : activeChild.classId}{' '}
                  · {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                  {formatNumber(activeChild.classRoll ?? activeChild.admissionNo, lang)} ·{' '}
                  {lang === 'bn' ? 'ভর্তি নং' : 'Adm.'} {activeChild.admissionNo}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenFeesTab}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] cursor-pointer"
              >
                <Receipt className="w-4 h-4 text-[#E8C97A]" />
                <span>{lang === 'bn' ? 'বেতন ও রসিদ দেখুন' : 'Fee Receipts'}</span>
              </button>
              <button
                type="button"
                onClick={() => openGuardianReportCard()}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] bg-white border border-[#C59B38]/60 rounded-xl hover:bg-[#FFFBEB] cursor-pointer"
              >
                <Award className="w-4 h-4 text-[#B45309]" />
                <span>{lang === 'bn' ? 'রিপোর্ট কার্ড দেখুন' : 'View Report Card'}</span>
              </button>
            </div>
          </div>

          {effectiveGuardianStudents.length > 1 && (
            <div className="mt-3.5 pt-3 border-t border-[#C59B38]/25 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-slate-600 mr-1">
                {lang === 'bn' ? 'আপনার সন্তান নির্বাচন করুন:' : 'Switch Child:'}
              </span>
              {effectiveGuardianStudents.map((child) => {
                const cCls = classMap.get(child.classId);
                const cSib = siblingPlan.byStudentId.get(child.id);
                const selected = child.id === activeChild.id;
                return (
                  <button
                    key={child.id}
                    type="button"
                    onClick={() => setSelectedChildId(child.id)}
                    className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[#092C44] text-white border-[#092C44]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-emerald-50'
                    }`}
                  >
                    <span>{child.nameBn}</span>
                    <span className={`ml-1.5 text-xs ${selected ? 'text-[#E8C97A]' : 'text-[#136F46]'}`}>
                      ({cCls ? (lang === 'bn' ? cCls.nameBn : cCls.nameEn) : child.classId}
                      {cSib?.isLinked
                        ? cSib.effectiveRole === 'half'
                          ? lang === 'bn'
                            ? ' · ৫০% ছাড়'
                            : ' · 50% Off'
                          : lang === 'bn'
                            ? ' · পূর্ণ ফি'
                            : ' · Full'
                        : ''}
                      )
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {isPreviewMode && showGuardianReportCard && (
          <section className="bg-white border border-[#C59B38]/60 rounded-2xl p-4 sm:p-5 space-y-2" aria-label={lang === 'bn' ? 'রিপোর্ট কার্ড' : 'Report Card'}>
            <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#B45309]" />
              <span>
                {lang === 'bn'
                  ? `${activeChild.nameBn} — রিপোর্ট কার্ড`
                  : `${activeChild.nameEn || activeChild.nameBn} — Report Card`}
              </span>
            </h2>
            {childResult ? (
              <p className="text-sm text-slate-700 tabular-nums">
                {lang === 'bn'
                  ? `গ্রেড: ${childResult.letterGrade} · GPA ${formatNumber(childResult.gpa.toFixed(2), 'bn')} · প্রাপ্ত নম্বর: ${formatNumber(childResult.totalObtained, 'bn')} / ${formatNumber(childResult.totalFullMarks, 'bn')}`
                  : `Grade: ${childResult.letterGrade} · GPA ${childResult.gpa.toFixed(2)} · Marks: ${childResult.totalObtained} / ${childResult.totalFullMarks}`}
              </p>
            ) : (
              <p className="text-sm text-slate-600">
                {lang === 'bn'
                  ? 'ফলাফল এখনো প্রকাশ হয়নি / অসম্পূর্ণ — প্রকাশ হলে নিজের সন্তানের রিপোর্ট কার্ড এখানেই দেখা যাবে।'
                  : 'Result not published yet / incomplete — your child’s report card will appear here once published.'}
              </p>
            )}
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'প্রিভিউতে শুধু নিজের সন্তানের কার্ড দেখানো হয়; পুরো Admin রেজাল্ট পেজ খোলে না।'
                : 'Preview shows only your own child’s card; the full Admin results page does not open.'}
            </p>
          </section>
        )}

        {/* All Siblings Together Overview (for families with 2+ children) */}
        {effectiveGuardianStudents.length > 1 && (() => {
          const familyYearPayments = filterPaymentsForAcademicYear(feePayments, academicYear);
          const familyDues = summarizeOutstandingDues({
            students: effectiveGuardianStudents,
            classes: sortedClasses,
            feePayments,
            periodKey: currentMonthPeriodKey,
            academicYear,
          });
          const familyTotalDue = familyDues.totalDue;
          const familyTotalPaid = effectiveGuardianStudents.reduce(
            (sum, c) =>
              sum +
              familyYearPayments
                .filter((p) => p.studentId === c.id)
                .reduce((acc, p) => acc + (p.paidAmount || 0), 0),
            0
          );
          return (
            <section className="bg-white border border-emerald-200/80 rounded-2xl p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
                    {lang === 'bn'
                      ? `সকল সন্তান একসাথে (${formatNumber(effectiveGuardianStudents.length, 'bn')} জন)`
                      : `All Siblings Together (${effectiveGuardianStudents.length})`}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                    {lang === 'bn'
                      ? `পারিবারিক সর্বমোট পরিশোধ: ৳${formatNumber(familyTotalPaid, 'bn')} · সর্বমোট বকেয়া: ৳${formatNumber(familyTotalDue, 'bn')}`
                      : `Family Paid: ৳${familyTotalPaid} · Total Due: ৳${familyTotalDue}`}
                  </p>
                </div>
                {onOpenMessagesTab && (
                  <button
                    type="button"
                    onClick={onOpenMessagesTab}
                    className="min-h-[38px] px-3 py-1.5 text-xs font-bold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                  >
                    {lang === 'bn' ? 'মাদ্রাসার বার্তা দেখুন →' : 'Messages →'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {effectiveGuardianStudents.map((child) => {
                  const cCls = classMap.get(child.classId);
                  const cDue = familyDues.byStudentId.get(child.id) || 0;
                  const cPaid = familyYearPayments
                    .filter((p) => p.studentId === child.id)
                    .reduce((acc, p) => acc + (p.paidAmount || 0), 0);
                  const cRes = latestPublishedResult(child.id, examResults);
                  const cTodayCount = routines.filter(
                    (r) => r.classId === child.classId && r.dayOfWeek === routineDay
                  ).length;
                  const selected = child.id === activeChild.id;
                  return (
                    <button
                      key={child.id}
                      type="button"
                      onClick={() => setSelectedChildId(child.id)}
                      className={`text-left rounded-xl p-3.5 border transition-all cursor-pointer crest-press ${
                        selected
                          ? 'bg-emerald-50/70 border-[#136F46] shadow-xs'
                          : 'bg-slate-50/70 border-slate-200 hover:border-[#092C44]/40'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-sm text-[#092C44] truncate">{child.nameBn}</p>
                          <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                            {cCls ? (lang === 'bn' ? cCls.nameBn : cCls.nameEn) : child.classId} ·{' '}
                            {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                            {formatNumber(child.classRoll ?? child.admissionNo, lang)}
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#136F46] shrink-0">
                          {selected ? (lang === 'bn' ? 'নির্বাচিত' : 'Active') : lang === 'bn' ? 'দেখুন' : 'Open'}
                        </span>
                      </div>
                      <div className="mt-2.5 pt-2 border-t border-slate-200/80 grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <p className="text-slate-500">{lang === 'bn' ? 'বকেয়া' : 'Due'}</p>
                          <p className={`font-bold ${cDue > 0 ? 'text-amber-700' : 'text-[#136F46]'}`}>
                            {cDue > 0 ? `৳${formatNumber(cDue, lang)}` : lang === 'bn' ? 'নেই' : 'None'}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-500">{lang === 'bn' ? 'পরিশোধিত' : 'Paid'}</p>
                          <p className="font-bold text-[#092C44]">৳{formatNumber(cPaid, lang)}</p>
                        </div>
                        <div>
                          <p className="text-slate-500">{lang === 'bn' ? 'ফলাফল' : 'Result'}</p>
                          <p className="font-bold text-slate-900">
                            {cRes ? cRes.letterGrade : lang === 'bn' ? `${formatNumber(cTodayCount, 'bn')} ক্লাস` : `${cTodayCount} cls`}
                          </p>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          );
        })()}

        {/* December Annual Exam Guardian Highlight */}
        {season.key === 'annual_exam' && (
          <section className="rounded-2xl border border-[#D4AF37]/70 bg-gradient-to-r from-[#FFFDF5] via-white to-[#ECFDF5] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#9A6B16] flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#B45309] shrink-0" />
                <span>
                  {lang === 'bn'
                    ? 'ডিসেম্বর বার্ষিক পরীক্ষা ও একাডেমিক ট্রান্সক্রিপ্ট'
                    : 'December Annual Exam & Transcript'}
                </span>
              </p>
              <p className="text-sm sm:text-base font-bold text-[#092C44] mt-1">
                {childResult
                  ? lang === 'bn'
                    ? `${activeChild.nameBn}-এর ফলাফল: ${childResult.letterGrade} (GPA ${childResult.gpa.toFixed(2)}) · ${formatNumber(childResult.totalObtained, 'bn')}/${formatNumber(childResult.totalFullMarks, 'bn')}`
                    : `${activeChild.nameEn || activeChild.nameBn}: ${childResult.letterGrade} (GPA ${childResult.gpa.toFixed(2)})`
                  : lang === 'bn'
                    ? `${activeChild.nameBn}-এর বার্ষিক ফলাফল প্রকাশের অপেক্ষায় রয়েছে`
                    : `${activeChild.nameEn || activeChild.nameBn} annual exam result is being finalized`}
              </p>
            </div>
            <button
              type="button"
              onClick={() => openGuardianReportCard(activeChild.classId)}
              className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer shrink-0"
            >
              <FileSpreadsheet className="w-4 h-4 text-[#E8C97A]" />
              <span>
                {lang === 'bn' ? 'একক মার্কশীট ও ফলাফল দেখুন' : 'View Marksheet & Results'}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </section>
        )}

        {/* 4 Child KPI Cards */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-w-0 overflow-hidden bg-white border border-emerald-200/80 rounded-2xl p-3 sm:p-4 text-left hover:border-[#136F46] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? `${currentMonthLabel} মাসের বেতন` : `${currentMonthLabel} Tuition`}
              </p>
              <Banknote className="w-4 h-4 text-[#136F46] shrink-0" />
            </div>
            <p
              className={`mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold break-words ${
                childMonthDue === 0 ? 'text-[#136F46]' : 'text-[#B45309]'
              }`}
            >
              {childMonthDue === 0
                ? lang === 'bn'
                  ? 'পরিশোধিত'
                  : 'Paid'
                : `৳${formatNumber(childMonthDue, lang)} ${lang === 'bn' ? 'বাকি' : 'Due'}`}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums break-words">
              {lang === 'bn'
                ? `মাসিক নির্ধারিত: ৳${formatNumber(childMonthlyExpected, 'bn')}`
                : `Monthly Rate: ৳${childMonthlyExpected}`}
              {childSibling?.isLinked && childSibling.effectiveRole === 'half'
                ? lang === 'bn'
                  ? ' (৫০% সহোদর ছাড়)'
                  : ' (50% Sibling Off)'
                : ''}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-[#092C44] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'শিক্ষাবর্ষে মোট পরিশোধিত' : 'Total Paid (Session)'}
              </p>
              <Receipt className="w-4 h-4 text-[#092C44] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold text-[#092C44] break-words">
              ৳{formatNumber(childSessionPaid, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums break-words">
              {lang === 'bn'
                ? `মোট ${formatNumber(childPayments.length, 'bn')}টি রসিদ সংরক্ষিত`
                : `${childPayments.length} receipts recorded`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => openGuardianReportCard()}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-[#136F46] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'পরীক্ষার ফলাফল' : 'Exam Result'}
              </p>
              <Award className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold text-slate-900 break-words">
              {childResult
                ? `${childResult.letterGrade} (${formatNumber(childResult.gpa.toFixed(2), lang)})`
                : lang === 'bn'
                  ? 'অপেক্ষমাণ'
                  : 'Pending'}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 tabular-nums break-words">
              {childResult
                ? lang === 'bn'
                  ? `প্রাপ্ত নম্বর: ${formatNumber(childResult.totalObtained, 'bn')} / ${formatNumber(childResult.totalFullMarks, 'bn')}`
                  : `Marks: ${childResult.totalObtained} / ${childResult.totalFullMarks}`
                : lang === 'bn'
                  ? 'ফলাফল প্রকাশ হলে এখানে দেখা যাবে'
                  : 'Will appear once published'}
            </p>
          </button>

          <div className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left">
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'অফিসে কাগজপত্র' : 'Office Documents'}
              </p>
              {childMissing.missingRequired.length === 0 ? (
                <CheckCircle2 className="w-4 h-4 text-[#136F46] shrink-0" />
              ) : (
                <FileWarning className="w-4 h-4 text-[#B45309] shrink-0" />
              )}
            </div>
            <p
              className={`mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-2xl font-bold break-words ${
                childMissing.missingRequired.length === 0 ? 'text-[#136F46]' : 'text-[#B45309]'
              }`}
            >
              {childMissing.missingRequired.length === 0
                ? lang === 'bn'
                  ? 'সম্পূর্ণ জমা'
                  : 'Complete'
                : lang === 'bn'
                  ? `${formatNumber(childMissing.missingRequired.length, 'bn')}টি বাকি`
                  : `${childMissing.missingRequired.length} Pending`}
            </p>
            <p className="mt-1 text-xs text-slate-500 truncate">
              {childMissing.missingRequired.length === 0
                ? lang === 'bn'
                  ? 'সব আবশ্যিক কাগজপত্র জমা হয়েছে'
                  : 'All required docs received'
                : childMissing.missingRequired.map((d) => d.nameBn).join(', ')}
            </p>
          </div>
        </section>

        {/* Child Receipts + Family Profile & Routine + Guardian Notices */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                <Receipt className="w-4 h-4 text-[#136F46]" />
                <span>{lang === 'bn' ? 'সর্বশেষ বেতন রসিদসমূহ' : 'Recent Fee Receipts'}</span>
              </h2>
              <button
                type="button"
                onClick={onOpenFeesTab}
                className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব রসিদ ও প্রিন্ট →' : 'All & Print →'}
              </button>
            </div>
            {childPayments.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">
                {lang === 'bn'
                  ? 'এখনো কোনো বেতন বা ফি রসিদ এন্ট্রি হয়নি।'
                  : 'No fee receipts recorded yet.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {childPayments.slice(0, 5).map((p) => (
                  <div key={p.id} className="px-5 py-3 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {getFeeHeadLabel(p, lang)} ·{' '}
                        <span className="text-[#092C44]">
                          {lang === 'bn' ? p.periodLabelBn : p.periodLabelEn}
                        </span>
                      </p>
                      <p className="text-xs text-slate-500 font-mono-tabular">
                        {p.dateKey} · {formatReceiptNo(p)}
                      </p>
                    </div>
                    <span className="font-mono-tabular font-bold text-[#136F46] shrink-0">
                      ৳{formatNumber(p.paidAmount, lang)}
                    </span>
                  </div>
                ))}
              </div>
            )}

            <div className="px-5 py-4 border-t border-slate-100">
              <EnrollmentTimeline
                history={enrollmentHistory.filter((row) => row.studentId === activeChild.id)}
                classes={classes}
                lang={lang}
              />
            </div>
            <div className="px-5 py-4 border-t border-slate-100 bg-emerald-50/40 space-y-1.5 text-xs">
              <p className="font-bold text-[#092C44]">
                {lang === 'bn' ? 'পারিবারিক ও যোগাযোগ তথ্য' : 'Student & Family Details'}
              </p>
              <p className="text-slate-600">
                {lang === 'bn' ? 'পিতা:' : 'Father:'}{' '}
                <strong className="text-slate-800">{activeChild.fatherName || '—'}</strong> ·{' '}
                {lang === 'bn' ? 'মাতা:' : 'Mother:'}{' '}
                <strong className="text-slate-800">{activeChild.motherName || '—'}</strong>
              </p>
              <p className="text-slate-600">
                {lang === 'bn' ? 'মোবাইল:' : 'Phone:'}{' '}
                <strong className="font-mono-tabular text-slate-800">{activeChild.guardianPhone}</strong> ·{' '}
                {activeChild.address || '—'}
              </p>
            </div>
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
            <div>
              <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#136F46]" />
                  <span>
                    {lang === 'bn'
                      ? `${childClass?.nameBn || ''} — দৈনিক রুটিন`
                      : `${childClass?.nameEn || ''} — Class Routine`}
                  </span>
                </h2>
                <select
                  value={routineDay}
                  onChange={(e) => setRoutineDay(e.target.value as WeekdayKey)}
                  className="min-h-[32px] px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => (
                    <option key={w.key} value={w.key}>
                      {lang === 'bn' ? w.bn : w.en}
                    </option>
                  ))}
                </select>
              </div>
              {roleDayRoutines.length === 0 ? (
                <p className="p-5 text-xs text-slate-500 text-center">
                  {lang === 'bn' ? 'নির্বাচিত দিনে কোনো ক্লাস নির্ধারিত নেই।' : 'No classes scheduled on this day.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {roleDayRoutines.map((r) => (
                    <div key={r.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {r.teacherName} {r.room ? `(${r.room})` : ''}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-[#092C44] shrink-0">
                        {r.startTime} – {r.endTime}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-4 border-t border-slate-100 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#136F46]" />
                  <span>{lang === 'bn' ? 'অভিভাবক নোটিশ ও ছুটি' : 'Guardian Notices & Holidays'}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
                </button>
              </div>
              {roleFilteredNotices.slice(0, 2).map((n) => (
                <div key={n.id} className="py-1.5 border-t border-slate-100 first:border-t-0">
                  <p className="text-xs font-semibold text-slate-900">
                    {n.isPinned ? '📌 ' : ''}
                    {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                </div>
              ))}
              {nextHoliday && (
                <p className="text-xs font-medium text-[#136F46] pt-1">
                  {lang === 'bn'
                    ? `আসন্ন ছুটি: ${nextHoliday.titleBn} (${nextHoliday.startDate})`
                    : `Next Holiday: ${nextHoliday.titleEn || nextHoliday.titleBn} (${nextHoliday.startDate})`}
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 1b. HEAD TEACHER (PRINCIPAL) DASHBOARD (Emerald, Navy & Gold Executive)
  // =========================================================================
  if (portalRole === 'head_teacher') {
    const headNameDisplay =
      activeMember?.displayName ||
      verifiedEmail ||
      (lang === 'bn' ? 'প্রধান শিক্ষক' : 'Head Teacher');
    const missingByClass = sortedClasses
      .map((cls) => {
        const clsStudents = studentsByClass.get(cls.id) || [];
        let missingCount = 0;
        for (const s of clsStudents) {
          if (s.studentType === 'existing') continue;
          if (getMissingDocs(s, sortedDocs).missingRequired.length > 0) missingCount += 1;
        }
        return { classObj: cls, missingCount, totalCount: clsStudents.length };
      })
      .filter((r) => r.missingCount > 0)
      .sort((a, b) => b.missingCount - a.missingCount);

    const headQuickActions = [
      {
        id: 'results',
        bn: 'ফলাফল ও প্রকাশ',
        en: 'Results & Publish',
        subBn: 'সকল শ্রেণি',
        subEn: 'All classes',
        icon: Award,
        tone: 'bg-emerald-50 text-[#0E5945] border-emerald-200 hover:bg-emerald-100/80',
        onClick: () => onOpenResultsTab(annualResultBoard.firstIncompleteClassId),
      },
      {
        id: 'students',
        bn: 'শিক্ষার্থী ও শ্রেণি',
        en: 'Students & Classes',
        subBn: `${formatNumber(metrics.totalStudents, 'bn')} জন`,
        subEn: `${metrics.totalStudents} students`,
        icon: Users,
        tone: 'bg-sky-50 text-[#092C44] border-sky-200 hover:bg-sky-100/80',
        onClick: () => onSelectClassForStudents('all'),
      },
      {
        id: 'missing_docs',
        bn: 'নথি ঘাটতি',
        en: 'Missing Docs',
        subBn: `${formatNumber(metrics.docsMissingCount, 'bn')} জন বাকি`,
        subEn: `${metrics.docsMissingCount} pending`,
        icon: FileWarning,
        tone:
          metrics.docsMissingCount > 0
            ? 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100/80'
            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100',
        onClick: () => onSelectClassForStudents('all', true),
      },
      {
        id: 'routine',
        bn: 'ক্লাস রুটিন',
        en: 'Class Routine',
        subBn: `${formatNumber(dayTotalPeriodsCount, 'bn')}টি পিরিয়ড`,
        subEn: `${dayTotalPeriodsCount} periods`,
        icon: CalendarDays,
        tone: 'bg-indigo-50 text-indigo-900 border-indigo-200 hover:bg-indigo-100/80',
        onClick: onOpenRoutineTab,
      },
      {
        id: 'fees',
        bn: 'বেতন ও ফি আদায়',
        en: 'Fees & Collection',
        subBn: `বকেয়া ৳${formatNumber(totalRecordedDues, 'bn')}`,
        subEn: `Dues ৳${totalRecordedDues}`,
        icon: Banknote,
        tone: 'bg-emerald-50 text-emerald-900 border-emerald-200 hover:bg-emerald-100/80',
        onClick: onOpenFeesTab,
      },
      {
        id: 'accounts',
        bn: 'আয়-ব্যয় হিসাব',
        en: 'Accounts Ledger',
        subBn: 'জমা ও খরচ লিখুন',
        subEn: 'Income & expense',
        icon: Scale,
        tone: 'bg-cyan-50 text-cyan-900 border-cyan-200 hover:bg-cyan-100/80',
        onClick: () => onOpenAccountsTab?.(),
      },
      {
        id: 'reports',
        bn: 'রসিদ ও রিপোর্ট',
        en: 'Receipts & Report',
        subBn: 'মাসিক ও বার্ষিক হিসাব',
        subEn: 'Monthly & annual',
        icon: FileText,
        tone: 'bg-sky-50 text-[#092C44] border-sky-200 hover:bg-sky-100/80',
        onClick: () => onOpenReportsTab?.(),
      },
      {
        id: 'messages',
        bn: 'অভিভাবক বার্তা',
        en: 'Guardian Notices',
        subBn: 'তাগাদা ও জবাব',
        subEn: 'Dues & replies',
        icon: Mail,
        tone: 'bg-teal-50 text-teal-900 border-teal-200 hover:bg-teal-100/80',
        onClick: () => onOpenMessagesTab?.(),
      },
      {
        id: 'holidays',
        bn: 'ছুটি ও নোটিশ',
        en: 'Holidays & Notices',
        subBn: nextHoliday ? (lang === 'bn' ? nextHoliday.titleBn : nextHoliday.titleEn || nextHoliday.titleBn) : 'তালিকা দেখুন',
        subEn: nextHoliday ? nextHoliday.titleEn || nextHoliday.titleBn : 'View list',
        icon: Bell,
        tone: 'bg-[#FFFDF5] text-[#7A4E0B] border-[#D4AF37]/60 hover:bg-amber-50',
        onClick: onOpenHolidaysTab,
      },
      {
        id: 'daily_log',
        bn: 'দৈনিক ও অ্যাক্টিভিটি লগ',
        en: 'Daily & Activity Log',
        subBn: `${formatNumber(metrics.todayLogs.length, 'bn')}টি আজ`,
        subEn: `${metrics.todayLogs.length} today`,
        icon: ClipboardCheck,
        tone: 'bg-slate-50 text-slate-800 border-slate-200 hover:bg-slate-100',
        onClick: onOpenDailyLog,
      },
    ];

    return (
      <div className="space-y-4 pb-6">
        {previewBanner}

        {/* Executive Principal Hero */}
        <section className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/60 bg-gradient-to-br from-[#051F30] via-[#0B3B49] to-[#0E5945] text-white p-4 sm:p-5 shadow-md">
          <div className="pointer-events-none absolute -top-12 -right-12 w-44 h-44 rounded-full bg-[#D4AF37]/15 blur-2xl" />
          <div className="relative space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl bg-[#041D2D]/80 border border-[#D4AF37]/60 flex items-center justify-center shrink-0">
                  <GraduationCap className="w-6 h-6 text-[#F1D583]" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[#F1D583]">
                    {lang === 'bn' ? 'প্রধান শিক্ষক প্যানেল · সকল শ্রেণি তদারকি' : 'Head Teacher Desk · All-Class Supervision'}
                  </p>
                  <h1 className="font-display text-lg sm:text-xl font-bold leading-snug truncate">
                    {headNameDisplay}
                  </h1>
                  <p className="text-xs text-emerald-100/90 mt-0.5 truncate">
                    {madrasaTitle} · {lang === 'bn' ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}` : `Academic Year ${academicYear}`}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 text-xs text-emerald-100/95 bg-white/10 border border-white/15 rounded-xl px-3 py-1.5 w-fit">
                <Calendar className="w-3.5 h-3.5 text-[#F1D583] shrink-0" />
                <span className="truncate">{lang === 'bn' ? todayCal.hijri.fullBn : todayCal.hijri.fullEn}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <button
                type="button"
                onClick={() => onSelectClassForStudents('all')}
                className="text-left rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-emerald-100/90">
                  {lang === 'bn' ? 'মোট শিক্ষার্থী' : 'Total Students'}
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5">
                  {formatNumber(metrics.totalStudents, lang)}
                </p>
                <p className="text-[11px] text-emerald-100/80">
                  {lang === 'bn' ? 'সকল শ্রেণির সক্রিয় তালিকা' : 'Active across all classes'}
                </p>
              </button>

              <button
                type="button"
                onClick={onOpenClassesTab}
                className="text-left rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-emerald-100/90">
                  {lang === 'bn' ? 'মোট শ্রেণি' : 'Total Classes'}
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5">
                  {formatNumber(sortedClasses.length, lang)}
                </p>
                <p className="text-[11px] text-emerald-100/80">
                  {lang === 'bn' ? 'প্রাক-প্রাথমিক থেকে দাখিল' : 'Pre-Primary to Dakhil'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onOpenResultsTab(annualResultBoard.firstIncompleteClassId)}
                className="text-left rounded-xl bg-white/10 hover:bg-white/15 border border-[#D4AF37]/45 p-3 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-[#F1D583]">
                  {lang === 'bn' ? 'ফলাফল অগ্রগতি' : 'Result Progress'}
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5">
                  {formatNumber(annualResultBoard.overallEvalPct, lang)}%
                </p>
                <p className="text-[11px] text-emerald-100/90 tabular-nums">
                  {lang === 'bn'
                    ? `সম্পূর্ণ ${formatNumber(annualResultBoard.totalEvaluated, 'bn')} · আংশিক ${formatNumber(annualResultBoard.totalPartial, 'bn')} · বাকি ${formatNumber(annualResultBoard.totalRemaining, 'bn')}`
                    : `Done ${annualResultBoard.totalEvaluated} · Part ${annualResultBoard.totalPartial} · Left ${annualResultBoard.totalRemaining}`}
                </p>
              </button>

              <button
                type="button"
                onClick={() => onSelectClassForStudents('all', true)}
                className="text-left rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 p-3 transition-colors cursor-pointer"
              >
                <p className="text-[11px] font-semibold text-emerald-100/90">
                  {lang === 'bn' ? 'নথি ঘাটতি' : 'Missing Docs'}
                </p>
                <p className="font-display text-xl sm:text-2xl font-bold tabular-nums mt-0.5">
                  {formatNumber(metrics.docsMissingCount, lang)}
                </p>
                <p className="text-[11px] text-emerald-100/80">
                  {lang === 'bn' ? 'জরুরি ফলো-আপ প্রয়োজন' : 'Needs follow-up'}
                </p>
              </button>
            </div>
          </div>
        </section>

        {/* Quick Supervision Actions */}
        <section className="bg-white border border-slate-200 rounded-2xl p-3.5 sm:p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#052336] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#0E5945] shrink-0" />
              <span>{lang === 'bn' ? 'দ্রুত তদারকি কার্যক্রম' : 'Quick Supervision Actions'}</span>
            </h2>
            <span className="text-[11px] text-slate-500">
              {lang === 'bn' ? 'একাডেমিক, শিক্ষার্থী, ফি আদায় ও হিসাব পরিচালনা' : 'Academic, students, fees & daily accounts'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
            {headQuickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.id}
                  type="button"
                  onClick={act.onClick}
                  className={`min-h-[58px] rounded-xl border px-3 py-2.5 text-left flex items-center gap-2.5 transition-colors cursor-pointer ${act.tone}`}
                >
                  <Icon className="w-4.5 h-4.5 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold leading-tight truncate">
                      {lang === 'bn' ? act.bn : act.en}
                    </p>
                    <p className="text-[11px] opacity-80 truncate mt-0.5">
                      {lang === 'bn' ? act.subBn : act.subEn}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* December / Annual Exam Supervision Command Card */}
        {renderDecemberResultCommandCard('head_teacher')}

        {/* Live Class-by-Class Exam Supervision Board */}
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-sm sm:text-base font-bold text-[#052336] flex items-center gap-1.5">
                <FileSpreadsheet className="w-4 h-4 text-[#0E5945] shrink-0" />
                <span>{lang === 'bn' ? 'শ্রেণিভিত্তিক ফলাফল তদারকি বোর্ড' : 'Class-by-Class Exam Supervision'}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'যেকোনো শ্রেণিতে ট্যাপ করে নম্বর যাচাই, সংশোধন ও প্রকাশ করুন'
                  : 'Tap any class to review marks, update entries, or publish'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onOpenResultsTab(annualResultBoard.firstIncompleteClassId)}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#062438] hover:bg-[#0E5945] rounded-xl cursor-pointer transition-colors shrink-0"
            >
              <span>{lang === 'bn' ? 'রেজাল্ট প্যানেল খুলুন' : 'Open Results'}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {annualResultBoard.rows.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
              {lang === 'bn' ? 'এখনো কোনো শ্রেণিতে শিক্ষার্থী বা ফলাফল যুক্ত হয়নি।' : 'No class results available yet.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {annualResultBoard.rows.map((row) => (
                <button
                  key={row.classObj.id}
                  type="button"
                  onClick={() => onOpenResultsTab(row.classObj.id)}
                  className="text-left rounded-xl border border-slate-200 hover:border-[#0E5945]/60 bg-slate-50/70 hover:bg-[#F4FAF8] p-3 space-y-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-[#052336] truncate">
                        {lang === 'bn' ? row.classObj.nameBn : row.classObj.nameEn}
                      </p>
                      <p className="text-[11px] text-slate-600 tabular-nums mt-0.5">
                        {lang === 'bn'
                          ? `বিষয়: ${formatNumber(row.completedSubjectsCount, 'bn')}/${formatNumber(row.subjectCount, 'bn')}টি`
                          : `Subjects: ${row.completedSubjectsCount}/${row.subjectCount}`}
                        {row.remainingSubjectsCount > 0 && (
                          <span className="text-amber-700 font-semibold">
                            {lang === 'bn'
                              ? ` · বাকি ${formatNumber(row.remainingSubjectsCount, 'bn')}`
                              : ` · ${row.remainingSubjectsCount} left`}
                          </span>
                        )}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-bold tabular-nums px-2 py-0.5 rounded-full shrink-0 ${
                        row.completionPct >= 100
                          ? 'bg-emerald-100 text-emerald-800'
                          : row.completionPct > 0
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {formatNumber(row.completionPct, lang)}%
                    </span>
                  </div>

                  <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        row.completionPct >= 100
                          ? 'bg-[#0E5945]'
                          : 'bg-gradient-to-r from-[#062438] via-[#0E5945] to-[#D4AF37]'
                      }`}
                      style={{ width: `${row.completionPct}%` }}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[11px] text-slate-600 tabular-nums">
                    <span>
                      {lang === 'bn'
                        ? `সম্পূর্ণ ${formatNumber(row.evaluatedCount, 'bn')}/${formatNumber(row.studentCount, 'bn')} · আংশিক ${formatNumber(row.partialCount, 'bn')} · বাকি ${formatNumber(row.remainingCount, 'bn')}`
                        : `Done ${row.evaluatedCount}/${row.studentCount} · Part ${row.partialCount} · Left ${row.remainingCount}`}
                    </span>
                    <span className={row.draftCount > 0 ? 'font-semibold text-[#8A5E10]' : 'text-[#0E5945]'}>
                      {lang === 'bn'
                        ? `প্রকাশিত ${formatNumber(row.publishedCount, 'bn')}${row.draftCount > 0 ? ` · ড্রাফট ${formatNumber(row.draftCount, 'bn')}` : ''}`
                        : `Pub ${row.publishedCount}${row.draftCount > 0 ? ` · Draft ${row.draftCount}` : ''}`}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Missing Documents Strip + Today's Schedule Snapshot */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#052336] flex items-center gap-1.5">
                <FileWarning className="w-4 h-4 text-amber-600 shrink-0" />
                <span>{lang === 'bn' ? 'নথি ঘাটতি সতর্কতা' : 'Missing Documents Alert'}</span>
              </h2>
              <button
                type="button"
                onClick={() => onSelectClassForStudents('all', true)}
                className="text-xs font-semibold text-[#0E5945] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
              </button>
            </div>
            {missingByClass.length === 0 ? (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 flex items-center gap-2 text-xs font-medium text-emerald-800">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{lang === 'bn' ? 'সব শিক্ষার্থীর প্রয়োজনীয় নথি সম্পূর্ণ রয়েছে।' : 'All required student documents are complete.'}</span>
              </div>
            ) : (
              <div className="space-y-1.5">
                {missingByClass.slice(0, 5).map(({ classObj, missingCount, totalCount }) => (
                  <button
                    key={classObj.id}
                    type="button"
                    onClick={() => onSelectClassForStudents(classObj.id, true)}
                    className="w-full text-left rounded-xl border border-amber-200/80 bg-amber-50/70 hover:bg-amber-100/70 px-3 py-2 flex items-center justify-between gap-2 cursor-pointer transition-colors"
                  >
                    <span className="text-xs font-bold text-slate-900 truncate">
                      {lang === 'bn' ? classObj.nameBn : classObj.nameEn}
                    </span>
                    <span className="text-[11px] font-bold text-amber-900 tabular-nums shrink-0">
                      {lang === 'bn'
                        ? `${formatNumber(missingCount, 'bn')}/${formatNumber(totalCount, 'bn')} জনের বাকি →`
                        : `${missingCount}/${totalCount} pending →`}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#052336] flex items-center gap-1.5">
                <BookOpen className="w-4 h-4 text-[#0E5945] shrink-0" />
                <span>{lang === 'bn' ? 'আজকের ক্লাস ও সূচি' : "Today's Schedule"}</span>
              </h2>
              <button
                type="button"
                onClick={onOpenRoutineTab}
                className="text-xs font-semibold text-[#0E5945] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'পূর্ণ রুটিন →' : 'Full Routine →'}
              </button>
            </div>
            {closedToday ? (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2.5 text-xs font-semibold text-amber-900">
                {lang === 'bn'
                  ? `আজ মাদ্রাসা বন্ধ${activeHolidayToday ? `: ${activeHolidayToday.titleBn}` : ' (সাপ্তাহিক ছুটি)'}`
                  : `Closed today${activeHolidayToday ? `: ${activeHolidayToday.titleEn || activeHolidayToday.titleBn}` : ' (Weekly off)'}`}
              </div>
            ) : teacherLiveRadar.todaySlots.length === 0 ? (
              <p className="text-xs text-slate-500">
                {lang === 'bn' ? 'আজকের কোনো ক্লাস সূচি যুক্ত করা হয়নি।' : 'No class periods scheduled for today.'}
              </p>
            ) : (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                  <span className="font-semibold bg-emerald-50 border border-emerald-200 text-[#0E5945] px-2.5 py-1 rounded-lg tabular-nums">
                    {lang === 'bn'
                      ? `মোট পিরিয়ড: ${formatNumber(teacherLiveRadar.todaySlots.length, 'bn')}`
                      : `Total periods: ${teacherLiveRadar.todaySlots.length}`}
                  </span>
                  <span className="font-semibold bg-slate-100 border border-slate-200 text-slate-700 px-2.5 py-1 rounded-lg tabular-nums">
                    {lang === 'bn'
                      ? `সক্রিয় শিক্ষক: ${formatNumber(dayActiveTeachersCount, 'bn')}`
                      : `Active teachers: ${dayActiveTeachersCount}`}
                  </span>
                </div>
                {teacherLiveRadar.currentSlot && (
                  <div className="rounded-xl bg-[#F4FAF8] border border-emerald-200 px-3 py-2 text-xs">
                    <span className="font-bold text-[#0E5945]">
                      {lang === 'bn' ? 'চলমান: ' : 'Ongoing: '}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {lang === 'bn' ? teacherLiveRadar.currentSlot.subjectBn : teacherLiveRadar.currentSlot.subjectEn || teacherLiveRadar.currentSlot.subjectBn}
                    </span>
                    <span className="text-slate-600">
                      {' · '}
                      {(() => {
                        const cls = classMap.get(teacherLiveRadar.currentSlot.classId);
                        return cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : teacherLiveRadar.currentSlot.classId;
                      })()}
                      {' · '}
                      {teacherLiveRadar.currentSlot.teacherName}
                    </span>
                  </div>
                )}
                {teacherLiveRadar.nextSlot && (
                  <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                    <span className="font-bold text-[#062438]">
                      {lang === 'bn' ? 'পরবর্তী: ' : 'Next: '}
                    </span>
                    <span className="font-semibold text-slate-900">
                      {lang === 'bn' ? teacherLiveRadar.nextSlot.subjectBn : teacherLiveRadar.nextSlot.subjectEn || teacherLiveRadar.nextSlot.subjectBn}
                    </span>
                    <span className="text-slate-600">
                      {' · '}
                      {teacherLiveRadar.nextSlot.startTime}
                    </span>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>

        {/* Recent Notices & Academic Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#052336] flex items-center gap-1.5">
                <Bell className="w-4 h-4 text-[#C59B38] shrink-0" />
                <span>{lang === 'bn' ? 'সাম্প্রতিক নোটিশ' : 'Recent Notices'}</span>
              </h2>
              <button
                type="button"
                onClick={onOpenHolidaysTab}
                className="text-xs font-semibold text-[#0E5945] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
              </button>
            </div>
            {roleFilteredNotices.length === 0 ? (
              <p className="text-xs text-slate-500">
                {lang === 'bn' ? 'কোনো সক্রিয় নোটিশ নেই।' : 'No active notices.'}
              </p>
            ) : (
              roleFilteredNotices.slice(0, 3).map((n) => (
                <div key={n.id} className="py-2 border-t border-slate-100 first:border-t-0">
                  <p className="text-xs font-bold text-slate-900 flex items-center gap-1">
                    {n.isPinned && <Pin className="w-3 h-3 text-[#C59B38] shrink-0" />}
                    <span className="truncate">{lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}</span>
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">{n.bodyBn}</p>
                </div>
              ))
            )}
          </section>

          <section className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-sm font-bold text-[#052336] flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-[#0E5945] shrink-0" />
                <span>{lang === 'bn' ? 'সাম্প্রতিক কার্যক্রম' : 'Recent Activity'}</span>
              </h2>
              <button
                type="button"
                onClick={onOpenDailyLog}
                className="text-xs font-semibold text-[#0E5945] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'পূর্ণ লগ →' : 'Full Log →'}
              </button>
            </div>
            {teacherRecentActivity.length === 0 ? (
              <p className="text-xs text-slate-500">
                {lang === 'bn' ? 'সাম্প্রতিক কোনো কার্যক্রম নেই।' : 'No recent activity recorded.'}
              </p>
            ) : (
              teacherRecentActivity.slice(0, 4).map((log) => (
                <div key={log.id} className="py-1.5 border-t border-slate-100 first:border-t-0 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 line-clamp-1">
                      {lang === 'bn' ? log.summaryBn : log.summaryEn || log.summaryBn}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {log.actorName} · {ACTIVITY_ROLE_LABELS[log.actorRole]?.[lang] || log.actorRole} · {ACTIVITY_ACTION_LABELS[log.actionType]?.[lang] || log.actionType}
                    </p>
                  </div>
                  <span className="text-[11px] text-slate-400 tabular-nums shrink-0 flex items-center gap-0.5">
                    <Clock className="w-3 h-3" />
                    {log.time24.slice(0, 5)}
                  </span>
                </div>
              ))
            )}
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 2. SUBJECT TEACHER DASHBOARD (Royal Sapphire Academic Command Folio)
  // =========================================================================
  if (portalRole === 'subject_teacher') {
    const teacherNameDisplay =
      activeMember?.displayName || verifiedEmail || (lang === 'bn' ? 'বিষয় শিক্ষক' : 'Subject Teacher');
    const currentYearStr = academicYear || String(todayDate.getFullYear());
    const assignedCards =
      scopedClasses.length > 0
        ? scopedClasses
        : sortedClasses.filter((c) => teacherMatchedRoutines.some((r) => r.classId === c.id));
    const teacherSubjects = new Set(teacherMatchedRoutines.map((r) => r.subjectBn));

    const classAnalytics = assignedCards.map((cls) => {
      const clsStudents = studentsByClass.get(cls.id) || [];
      const clsSubjects = subjectsByClass.get(cls.id) || [];
      const progress = computeClassResultProgress({
        classId: cls.id,
        students: clsStudents,
        configuredSubjects: clsSubjects,
        examResults,
        examYear: currentYearStr,
        term: 'annual',
      });
      const passRatePct =
        progress.completeCount > 0 ? Math.round((progress.passedCount / progress.completeCount) * 100) : 0;
      const weeklyPeriods = routines.filter((r) => r.classId === cls.id).length;
      return {
        cls,
        studentCount: progress.studentCount,
        subjectCount: progress.totalSubjects,
        completedSubjectsCount: progress.completedSubjectsCount,
        remainingSubjectsCount: progress.remainingSubjectsCount,
        evaluatedCount: progress.completeCount,
        partialCount: progress.partialCount,
        passedCount: progress.passedCount,
        publishedCount: progress.publishedCount,
        draftCount: progress.draftCompleteCount,
        completionPct: progress.completionPct,
        passRatePct,
        weeklyPeriods,
      };
    });

    const activeClassRow =
      classAnalytics.find((row) => row.cls.id === selectedTeacherClassId) ||
      classAnalytics[0] ||
      null;

    const totalPublishedCount = classAnalytics.reduce((s, r) => s + r.publishedCount, 0);
    const totalPassedCount = classAnalytics.reduce((s, r) => s + r.passedCount, 0);
    const totalEvaluatedPct = metrics.overallResultPct;
    const overallPassPct =
      metrics.evaluatedCount > 0
        ? Math.round((totalPassedCount / metrics.evaluatedCount) * 100)
        : 0;

    const teacherPriorities: Array<{
      id: string;
      title: string;
      desc: string;
      actionLabel: string;
      tone: 'amber' | 'indigo' | 'emerald';
      onAction: () => void;
    }> = [];

    for (const row of classAnalytics) {
      if (row.studentCount > 0 && row.subjectCount === 0) {
        teacherPriorities.push({
          id: `sub-${row.cls.id}`,
          title:
            lang === 'bn'
              ? `${row.cls.nameBn} — পরীক্ষার বিষয় নির্ধারণ বাকি`
              : `${row.cls.nameEn} — Exam subjects not set`,
          desc:
            lang === 'bn'
              ? 'নম্বর এন্ট্রির আগে বোর্ডের বিষয় তালিকা যুক্ত করুন।'
              : 'Configure board subjects before marks entry.',
          actionLabel: lang === 'bn' ? 'বিষয় ও নম্বর' : 'Setup',
          tone: 'amber',
          onAction: () => onOpenResultsTab(row.cls.id),
        });
      } else if (row.studentCount > 0 && row.evaluatedCount < row.studentCount) {
        const remaining = row.studentCount - row.evaluatedCount;
        teacherPriorities.push({
          id: `marks-${row.cls.id}`,
          title:
            lang === 'bn'
              ? `${row.cls.nameBn} — ${formatNumber(remaining, 'bn')} জনের সম্পূর্ণ নম্বর বাকি`
              : `${row.cls.nameEn} — ${remaining} students incomplete`,
          desc:
            lang === 'bn'
              ? `সম্পূর্ণ: ${formatNumber(row.evaluatedCount, 'bn')}/${formatNumber(row.studentCount, 'bn')} জন · আংশিক: ${formatNumber(row.partialCount, 'bn')} জন · বিষয়: ${formatNumber(row.completedSubjectsCount, 'bn')}/${formatNumber(row.subjectCount, 'bn')} (বাকি ${formatNumber(row.remainingSubjectsCount, 'bn')}টি)`
              : `Complete: ${row.evaluatedCount}/${row.studentCount} · Partial: ${row.partialCount} · Subj: ${row.completedSubjectsCount}/${row.subjectCount} (${row.remainingSubjectsCount} left)`,
          actionLabel: lang === 'bn' ? 'নম্বর দিন' : 'Enter Marks',
          tone: 'indigo',
          onAction: () => onOpenResultsTab(row.cls.id),
        });
      }
      if (row.draftCount > 0) {
        teacherPriorities.push({
          id: `draft-${row.cls.id}`,
          title:
            lang === 'bn'
              ? `${row.cls.nameBn} — ${formatNumber(row.draftCount, 'bn')}টি ড্রাফট ফলাফল অপেক্ষমাণ`
              : `${row.cls.nameEn} — ${row.draftCount} draft results ready`,
          desc:
            lang === 'bn'
              ? 'যাচাই করে ফলাফল প্রকাশের জন্য প্রস্তুত।'
              : 'Ready for review and publishing.',
          actionLabel: lang === 'bn' ? 'রেজাল্ট দেখুন' : 'Review',
          tone: 'emerald',
          onAction: () => onOpenResultsTab(row.cls.id),
        });
      }
    }

    if (routineConflictCount > 0) {
      teacherPriorities.push({
        id: 'routine-conflict',
        title:
          lang === 'bn'
            ? `ক্লাস রুটিনে ${formatNumber(routineConflictCount, 'bn')}টি সময় সংঘাত পাওয়া গেছে`
            : `${routineConflictCount} routine schedule conflict(s)`,
        desc:
          lang === 'bn'
            ? 'একই সময়ে একাধিক ক্লাসে একই শিক্ষকের পিরিয়ড আছে কি না যাচাই করুন।'
            : 'Check overlapping teacher or class time slots.',
        actionLabel: lang === 'bn' ? 'রুটিন দেখুন' : 'Inspect',
        tone: 'amber',
        onAction: onOpenRoutineTab,
      });
    }

    const weekdayTabs = WEEKDAY_OPTIONS.filter((w) => !w.isWeekend);

    return (
      <div className="space-y-5 animate-crest-fade-up">
        {previewBanner}

        {/* Royal Sapphire & Champagne Gold Teacher Command Hero */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#0A1138] via-[#15205C] to-[#232D7D] text-white p-5 sm:p-6 border border-[#E8C97A]/40 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#6366F1] via-[#E8C97A] to-[#6366F1]" />
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center pt-0.5">
            <div className="xl:col-span-7 flex items-start gap-3.5 min-w-0">
              <div className="w-13 h-13 rounded-2xl bg-white/10 border border-[#E8C97A]/55 p-2 flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#F1D583]">
                  {lang === 'bn' ? 'প্রধান শিক্ষক ও বিষয়ভিত্তিক পাঠদান প্যানেল' : `${roleMeta.label} · Academic Desk`} ·{' '}
                  {lang === 'bn' ? season.badgeBn : season.badgeEn}
                </p>
                <h1 className="font-display text-lg sm:text-2xl font-bold text-white leading-snug mt-1 truncate">
                  {lang === 'bn'
                    ? `আসসালামু আলাইকুম, ${teacherNameDisplay}`
                    : `Assalamu Alaikum, ${teacherNameDisplay}`}
                </h1>
                <p className="text-xs sm:text-sm text-indigo-100/95 mt-1 leading-relaxed">
                  {scopedClasses.length > 0
                    ? lang === 'bn'
                      ? `নির্ধারিত শ্রেণি (${
                          scopedClasses.length > 4
                            ? `সকল ${formatNumber(scopedClasses.length, 'bn')}টি শ্রেণি`
                            : scopedClasses.map((c) => c.nameBn).join(', ')
                        }) — রুটিন, নম্বর এন্ট্রি, মূল্যায়ন অগ্রগতি ও অ্যাক্টিভিটি লগ।`
                      : `Manage ${
                          scopedClasses.length > 4
                            ? `all ${scopedClasses.length} classes`
                            : scopedClasses.map((c) => c.nameEn).join(', ')
                        } — live schedule, marks entry, analytics & activity audit.`
                    : lang === 'bn'
                      ? 'ক্লাস রুটিন, নম্বর এন্ট্রি, শিক্ষার্থী তালিকা ও অভিভাবক যোগাযোগের সমন্বিত শিক্ষক ড্যাশবোর্ড।'
                      : roleMeta.description}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
                    className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#0A1138] bg-[#F1D583] rounded-xl hover:bg-[#fae29c] cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'নম্বর এন্ট্রি ও ফলাফল' : 'Enter Marks'}</span>
                  </button>
                  {onOpenMessagesTab && (
                    <button
                      type="button"
                      onClick={onOpenMessagesTab}
                      className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/22 cursor-pointer"
                    >
                      <Mail className="w-4 h-4 text-[#F1D583]" />
                      <span>{lang === 'bn' ? 'অভিভাবক বার্তা' : 'Messages'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenRoutineTab}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/22 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4 text-[#F1D583]" />
                    <span>{lang === 'bn' ? 'পূর্ণ রুটিন' : 'Full Routine'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenDailyLog}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/22 cursor-pointer"
                  >
                    <Activity className="w-4 h-4 text-[#F1D583]" />
                    <span>{lang === 'bn' ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Period Radar Widget inside Hero */}
            <div className="xl:col-span-5 rounded-2xl bg-black/25 border border-[#E8C97A]/35 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#F1D583] flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'আজকের লাইভ পিরিয়ড রাডার' : 'Live Period Radar'}
                  </span>
                </span>
                <span className="font-mono-tabular text-indigo-100">
                  {todayCal.gregorian.weekdayBn} · {todayCal.time24}
                </span>
              </div>

              {closedToday ? (
                <div className="py-2">
                  <p className="text-sm font-bold text-white">{closedTodayLabel}</p>
                  <p className="text-xs text-indigo-200 mt-1">
                    {nextHoliday
                      ? lang === 'bn'
                        ? `ছুটি: ${nextHoliday.titleBn} (${nextHoliday.startDate})`
                        : `Holiday: ${nextHoliday.titleEn} (${nextHoliday.startDate})`
                      : lang === 'bn'
                        ? 'আগামীকালের পিরিয়ড ও পরীক্ষার প্রস্তুতি দেখে নিন।'
                        : 'Review upcoming schedules and assessments.'}
                  </p>
                </div>
              ) : teacherLiveRadar.currentSlot ? (
                (() => {
                  const slot = teacherLiveRadar.currentSlot;
                  const cls = classMap.get(slot.classId);
                  return (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        {lang === 'bn'
                          ? `এখন চলছে · বাকি ${formatNumber(teacherLiveRadar.remainingMin, 'bn')} মিনিট`
                          : `In Progress · ${teacherLiveRadar.remainingMin}m left`}
                      </p>
                      <p className="text-base font-bold text-white truncate">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : slot.classId} ·{' '}
                        {lang === 'bn' ? slot.subjectBn : slot.subjectEn || slot.subjectBn}
                      </p>
                      <p className="text-xs text-indigo-100 font-mono-tabular">
                        {slot.startTime} – {slot.endTime}
                        {slot.room ? ` · ${slot.room}` : ''} · {slot.teacherName}
                      </p>
                    </div>
                  );
                })()
              ) : teacherLiveRadar.nextSlot ? (
                (() => {
                  const slot = teacherLiveRadar.nextSlot;
                  const cls = classMap.get(slot.classId);
                  return (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#F1D583]">
                        {lang === 'bn'
                          ? `পরবর্তী ক্লাস · ${formatNumber(teacherLiveRadar.startsInMin, 'bn')} মিনিট পর`
                          : `Next Class · in ${teacherLiveRadar.startsInMin}m`}
                      </p>
                      <p className="text-base font-bold text-white truncate">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : slot.classId} ·{' '}
                        {lang === 'bn' ? slot.subjectBn : slot.subjectEn || slot.subjectBn}
                      </p>
                      <p className="text-xs text-indigo-100 font-mono-tabular">
                        {slot.startTime} – {slot.endTime}
                        {slot.room ? ` · ${slot.room}` : ''} · {slot.teacherName}
                      </p>
                    </div>
                  );
                })()
              ) : (
                <div className="py-1.5">
                  <p className="text-sm font-bold text-white">
                    {teacherLiveRadar.todaySlots.length > 0
                      ? lang === 'bn'
                        ? 'আজকের নির্ধারিত সব পিরিয়ড সম্পন্ন হয়েছে'
                        : 'All scheduled periods for today completed'
                      : lang === 'bn'
                        ? 'আজ কোনো পিরিয়ড রুটিনে যুক্ত নেই'
                        : 'No periods scheduled today'}
                  </p>
                  <p className="text-xs text-indigo-200 mt-1">
                    {lang === 'bn'
                      ? `সাপ্তাহিক মোট ${formatNumber(teacherMatchedRoutines.length || routines.length, 'bn')}টি পিরিয়ড রয়েছে।`
                      : `${teacherMatchedRoutines.length || routines.length} weekly periods tracked.`}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-white/15 flex items-center justify-between text-xs text-indigo-100">
                <span className="font-mono-tabular">
                  {lang === 'bn'
                    ? `আজকের ক্লাস: ${formatNumber(teacherLiveRadar.todaySlots.length, 'bn')}টি`
                    : `Today: ${teacherLiveRadar.todaySlots.length} periods`}
                </span>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="font-bold text-[#F1D583] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'রুটিন বিস্তারিত →' : 'Schedule →'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Card Bento KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onOpenRoutineTab}
            className="min-w-0 overflow-hidden bg-white border border-indigo-200/80 rounded-2xl p-3 sm:p-4 text-left hover:border-indigo-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'সাপ্তাহিক পাঠদান ও পিরিয়ড' : 'Weekly Teaching Load'}
              </p>
              <Clock className="w-4 h-4 text-indigo-700 shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-[#15205C] break-words">
              {formatNumber(teacherMatchedRoutines.length || roleDayRoutines.length, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 break-words">
              {teacherSubjects.size > 0
                ? lang === 'bn'
                  ? `${formatNumber(teacherSubjects.size, 'bn')}টি বিষয় · আজ ${formatNumber(roleDayRoutines.length, 'bn')}টি`
                  : `${teacherSubjects.size} subjects · ${roleDayRoutines.length} today`
                : lang === 'bn'
                  ? `নির্বাচিত দিনে ${formatNumber(roleDayRoutines.length, 'bn')}টি পিরিয়ড`
                  : `${roleDayRoutines.length} periods on selected day`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-indigo-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'নম্বর ও মূল্যায়ন অগ্রগতি' : 'Marks Evaluation'}
              </p>
              <ClipboardCheck className="w-4 h-4 text-[#136F46] shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-slate-900 break-words">
              {formatNumber(metrics.evaluatedCount, lang)}/{formatNumber(metrics.totalStudents, lang)}
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#15205C] to-[#136F46]"
                style={{ width: `${totalEvaluatedPct}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] sm:text-xs text-[#136F46] font-semibold font-mono-tabular break-words">
              {lang === 'bn'
                ? metrics.partialEvaluatedCount > 0
                  ? `${formatNumber(totalEvaluatedPct, 'bn')}% · আংশিক ${formatNumber(metrics.partialEvaluatedCount, 'bn')} জন`
                  : `${formatNumber(totalEvaluatedPct, 'bn')}% মূল্যায়ন সম্পন্ন`
                : metrics.partialEvaluatedCount > 0
                  ? `${totalEvaluatedPct}% · Partial ${metrics.partialEvaluatedCount}`
                  : `${totalEvaluatedPct}% evaluated`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-[#B45309] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'পাস হার ও প্রকাশিত ফলাফল' : 'Pass Rate & Published'}
              </p>
              <Award className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-[#136F46] break-words">
              {formatNumber(overallPassPct, lang)}%
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 font-mono-tabular break-words">
              {lang === 'bn'
                ? `প্রকাশিত: ${formatNumber(totalPublishedCount, 'bn')} · উত্তীর্ণ: ${formatNumber(totalPassedCount, 'bn')}`
                : `Published: ${totalPublishedCount} · Passed: ${totalPassedCount}`}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenDailyLog}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-indigo-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'অ্যাক্টিভিটি লগ ও বার্তা' : 'Activity & Messages'}
              </p>
              <Activity className="w-4 h-4 text-indigo-700 shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-indigo-950 break-words">
              {formatNumber(activityLogs.length, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-indigo-800 font-medium truncate">
              {lang === 'bn'
                ? `বার্তা প্রেরিত: ${formatNumber(guardianMessages.length, 'bn')} · পূর্ণ লগ →`
                : `${guardianMessages.length} msgs · Full log →`}
            </p>
          </button>
        </section>

        {renderDecemberResultCommandCard('subject_teacher')}

        {/* Quick 1-Tap Academic Workflows */}
        <section className="bg-white border border-indigo-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#15205C]">
              {lang === 'bn' ? 'শিক্ষকের দ্রুত কার্যপ্রবাহ (১-ক্লিকে প্রবেশ)' : 'Teacher Instant Workflows'}
            </h2>
            <span className="text-xs text-slate-500">
              {lang === 'bn' ? 'একাডেমিক পূর্ণ নিয়ন্ত্রণ' : 'Full academic access'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <button
              type="button"
              onClick={() => onOpenResultsTab(activeClassRow?.cls.id || scopedClasses[0]?.id)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Award className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'নম্বর এন্ট্রি' : 'Marks Entry'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenRoutineTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Clock className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'দৈনিক ক্লাস রুটিন' : 'Class Routine'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectClassForStudents(activeClassRow?.cls.id || scopedClasses[0]?.id || 'all', false)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'শিক্ষার্থী তালিকা' : 'Students'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectClassForStudents(activeClassRow?.cls.id || scopedClasses[0]?.id || 'all', true)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <FileWarning className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'বাকি কাগজপত্র' : 'Missing Docs'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenDailyLog}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
            </button>
            {onOpenMessagesTab ? (
              <button
                type="button"
                onClick={onOpenMessagesTab}
                className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'অভিভাবক বার্তা' : 'Messages'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenHolidaysTab}
                className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-indigo-950 bg-indigo-50/70 border border-indigo-200 rounded-xl hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
              >
                <CalendarDays className="w-4 h-4 shrink-0" />
                <span className="truncate">{lang === 'bn' ? 'ছুটি ও নোটিশ' : 'Notices'}</span>
              </button>
            )}
          </div>
        </section>

        {/* Interactive Class Academic Readiness & Assessment Matrix */}
        {classAnalytics.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#15205C]">
                  {lang === 'bn'
                    ? 'শ্রেণিভিত্তিক মূল্যায়ন ও একাডেমিক প্রস্তুতি ম্যাট্রিক্স'
                    : 'Class Assessment Readiness Matrix'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'যেকোনো শ্রেণি নির্বাচন করে বিষয় সংখ্যা, নম্বর অগ্রগতি ও পাসের হার যাচাই করুন।'
                    : 'Select a class tab to inspect subject setup, marks progress, and pass rate.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenClassesTab}
                className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব শ্রেণি ও রোল দেখুন →' : 'All classes →'}
              </button>
            </div>

            {/* Interactive Class Tabs */}
            <div className="flex flex-wrap gap-1.5">
              {classAnalytics.map((row) => {
                const isSelected = activeClassRow?.cls.id === row.cls.id;
                return (
                  <button
                    key={row.cls.id}
                    type="button"
                    onClick={() => setSelectedTeacherClassId(row.cls.id)}
                    className={`min-h-[34px] px-3 py-1.5 text-xs font-bold rounded-xl border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#15205C] text-white border-[#15205C]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300'
                    }`}
                  >
                    <span>{lang === 'bn' ? row.cls.nameBn : row.cls.nameEn}</span>
                    <span className="ml-1.5 font-mono-tabular opacity-80">
                      ({formatNumber(row.studentCount, lang)})
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Active Class Detailed Spotlight */}
            {activeClassRow && (
              <div className="rounded-xl border border-indigo-200 bg-gradient-to-br from-[#F7F8FF] to-white p-4 space-y-3">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-[#15205C]">
                      {lang === 'bn' ? activeClassRow.cls.nameBn : activeClassRow.cls.nameEn}
                    </h3>
                    <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                      {lang === 'bn'
                        ? `শিক্ষার্থী: ${formatNumber(activeClassRow.studentCount, 'bn')} জন · পরীক্ষার বিষয়: ${formatNumber(activeClassRow.subjectCount, 'bn')}টি · সাপ্তাহিক পিরিয়ড: ${formatNumber(activeClassRow.weeklyPeriods, 'bn')}টি`
                        : `${activeClassRow.studentCount} students · ${activeClassRow.subjectCount} exam subjects · ${activeClassRow.weeklyPeriods} weekly periods`}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenResultsTab(activeClassRow.cls.id)}
                      className="min-h-[38px] px-3.5 py-1.5 text-xs font-bold text-white bg-[#15205C] rounded-xl hover:bg-[#232D7D] cursor-pointer"
                    >
                      {activeClassRow.subjectCount === 0
                        ? lang === 'bn'
                          ? 'বিষয় যুক্ত করুন'
                          : 'Setup Subjects'
                        : lang === 'bn'
                          ? 'নম্বর এন্ট্রি ও মার্কশিট'
                          : 'Marks & Marksheet'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectClassForStudents(activeClassRow.cls.id, false)}
                      className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'শিক্ষার্থী তালিকা' : 'Roster'}
                    </button>
                    {onOpenMessagesTab && (
                      <button
                        type="button"
                        onClick={onOpenMessagesTab}
                        className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 cursor-pointer"
                      >
                        {lang === 'bn' ? 'অভিভাবক বার্তা' : 'Message'}
                      </button>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pt-2 border-t border-indigo-100 text-xs">
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'সম্পূর্ণ শিক্ষার্থী' : 'Complete'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-[#15205C]">
                      {formatNumber(activeClassRow.evaluatedCount, lang)}/{formatNumber(activeClassRow.studentCount, lang)}
                    </p>
                    {activeClassRow.partialCount > 0 && (
                      <p className="text-[10.5px] font-mono-tabular text-[#B45309] mt-0.5">
                        {lang === 'bn'
                          ? `আংশিক: ${formatNumber(activeClassRow.partialCount, 'bn')} জন`
                          : `Partial: ${activeClassRow.partialCount}`}
                      </p>
                    )}
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'বিষয় সম্পন্ন / বাকি' : 'Subjects Done / Left'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-[#092C44]">
                      {formatNumber(activeClassRow.completedSubjectsCount, lang)}/{formatNumber(activeClassRow.subjectCount, lang)}
                    </p>
                    <p className="text-[10.5px] font-mono-tabular text-slate-600 mt-0.5">
                      {lang === 'bn'
                        ? `বাকি: ${formatNumber(activeClassRow.remainingSubjectsCount, 'bn')}টি`
                        : `${activeClassRow.remainingSubjectsCount} left`}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'প্রকাশিত / ড্রাফট' : 'Published / Draft'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-[#136F46]">
                      {formatNumber(activeClassRow.publishedCount, lang)} / {formatNumber(activeClassRow.draftCount, lang)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 min-w-0">
                    <p className="text-slate-500 font-medium">
                      {lang === 'bn' ? 'পাসের হার' : 'Pass Rate'}
                    </p>
                    <p className="mt-1 font-mono-tabular text-base font-bold text-slate-900">
                      {formatNumber(activeClassRow.passRatePct, lang)}%
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}

        {/* Main Split Command Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Smart Teaching Routine */}
          <section className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#15205C]">
                  {teacherMatchedRoutines.length > 0 && !teacherAllSchedule
                    ? lang === 'bn'
                      ? 'আমার পাঠদান রুটিন'
                      : 'My Teaching Schedule'
                    : lang === 'bn'
                      ? 'মাদ্রাসার দৈনিক ক্লাস রুটিন'
                      : 'Daily Class Schedule'}
                </h2>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setTeacherAllSchedule((v) => !v)}
                    className="px-2.5 py-1 text-xs font-bold text-indigo-900 bg-indigo-50 border border-indigo-200 rounded-lg hover:bg-indigo-100 cursor-pointer"
                  >
                    {teacherAllSchedule
                      ? lang === 'bn'
                        ? 'শুধু আমার ক্লাস'
                        : 'My Classes Only'
                      : lang === 'bn'
                        ? 'সব ক্লাস / সব শিক্ষক'
                        : 'Show All'}
                  </button>
                  <button
                    type="button"
                    onClick={onOpenRoutineTab}
                    className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'পূর্ণ রুটিন →' : 'Full →'}
                  </button>
                </div>
              </div>

              {/* Quick Weekday Tabs */}
              <div className="flex flex-wrap gap-1.5">
                {weekdayTabs.map((w) => (
                  <button
                    key={w.key}
                    type="button"
                    onClick={() => setRoutineDay(w.key)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                      routineDay === w.key
                        ? 'bg-[#15205C] text-white border-[#15205C]'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {lang === 'bn' ? w.bn : w.en}
                    {w.key === todayWeekday ? (lang === 'bn' ? ' (আজ)' : ' (Today)') : ''}
                  </button>
                ))}
              </div>
            </div>

            {teacherMatchedRoutines.length === 0 && routines.length > 0 && (
              <div className="px-5 py-2.5 bg-amber-50 border-b border-amber-200 text-xs text-amber-900">
                {lang === 'bn'
                  ? 'রুটিনে আপনার নাম বা ইমেইল যুক্ত না থাকায় আপাতত সব ক্লাস দেখানো হচ্ছে। অফিস রুটিনে আপনার ইমেইল যোগ করলে শুধু আপনার পিরিয়ড আলাদা হয়ে দেখাবে।'
                  : 'Your name or email is not linked in routine slots yet, so all classes are shown.'}
              </div>
            )}

            {roleDayRoutines.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {closedToday && routineDay === todayWeekday
                  ? closedTodayLabel
                  : lang === 'bn'
                    ? 'নির্বাচিত দিনে কোনো পিরিয়ড নির্ধারিত নেই।'
                    : 'No periods scheduled on this day.'}
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {roleDayRoutines.map((r) => {
                  const cls = classMap.get(r.classId);
                  const isLiveNow = teacherLiveRadar.currentSlot?.id === r.id;
                  const isNextUp = !isLiveNow && teacherLiveRadar.nextSlot?.id === r.id;
                  const conflictInfo = routineConflictsMap.get(r.id);
                  return (
                    <div
                      key={r.id}
                      className={`px-5 py-3 flex items-center justify-between gap-3 text-xs transition-colors ${
                        isLiveNow
                          ? 'bg-emerald-50/80'
                          : isNextUp
                            ? 'bg-indigo-50/75'
                            : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-lg border font-mono-tabular font-bold flex items-center justify-center shrink-0 ${
                            isLiveNow
                              ? 'bg-[#136F46] border-[#136F46] text-white'
                              : isNextUp
                                ? 'bg-[#15205C] border-[#15205C] text-white'
                                : 'bg-indigo-50 border-indigo-200 text-indigo-900'
                          }`}
                        >
                          {formatNumber(r.periodOrder, lang)}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">
                            {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId} ·{' '}
                            <span className="text-indigo-800 font-bold">
                              {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                            </span>
                            {isLiveNow && (
                              <span className="ml-2 font-bold text-[#136F46]">
                                · {lang === 'bn' ? 'এখন চলছে' : 'Live'}
                              </span>
                            )}
                            {isNextUp && (
                              <span className="ml-2 font-bold text-indigo-800">
                                · {lang === 'bn' ? 'পরবর্তী ক্লাস' : 'Next'}
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {r.teacherName}
                            {r.room ? ` · ${r.room}` : ''}
                            {conflictInfo ? (
                              <span className="ml-1.5 font-semibold text-amber-700">
                                · {lang === 'bn' ? 'সময় সংঘাত' : 'Time conflict'}
                              </span>
                            ) : null}
                          </p>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-[#15205C] shrink-0">
                        {r.startTime} – {r.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Right Column: Action Priorities + Live Activity Feed + Notices */}
          <div className="lg:col-span-5 space-y-5">
            {/* Teacher Action Priorities Radar */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#15205C] flex items-center gap-2">
                  <ListChecks className="w-4 h-4 text-[#B45309]" />
                  <span>
                    {lang === 'bn' ? 'আজকের করণীয় ও অগ্রাধিকার' : "Today's Action Radar"}
                  </span>
                </h2>
                <span className="text-xs font-mono-tabular text-slate-500">
                  {formatNumber(teacherPriorities.length, lang)}
                </span>
              </div>
              {teacherPriorities.length === 0 ? (
                <div className="p-5 flex items-center gap-2.5 text-xs text-[#136F46] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'সব শ্রেণির বিষয় ও মূল্যায়ন হালনাগাদ আছে।'
                      : 'All assigned subjects and assessments are up to date.'}
                  </span>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {teacherPriorities.slice(0, 4).map((item) => (
                    <div
                      key={item.id}
                      className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900 truncate">{item.title}</p>
                        <p className="text-slate-500 mt-0.5 truncate">{item.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={item.onAction}
                        className="shrink-0 px-2.5 py-1.5 font-bold rounded-lg bg-indigo-50 text-indigo-900 border border-indigo-200 hover:bg-[#15205C] hover:text-white cursor-pointer transition-colors"
                      >
                        {item.actionLabel}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Real-Time Multi-User Activity Feed */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-[#15205C] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#136F46]" />
                  <span>
                    {lang === 'bn'
                      ? 'স্থায়ী অ্যাক্টিভিটি লগ (কে, কখন, কোথায়, কি)'
                      : 'Permanent Activity Log (Who, When, Where, What)'}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={onOpenDailyLog}
                  className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer shrink-0"
                >
                  {lang === 'bn' ? 'সব অ্যাক্টিভিটি ও CSV →' : 'Full Log & CSV →'}
                </button>
              </div>
              {teacherRecentActivity.length === 0 ? (
                <p className="p-5 text-xs text-slate-500 text-center">
                  {lang === 'bn'
                    ? 'সিস্টেম অ্যাক্টিভিটি রেকর্ড শুরু হলে এখানে সরাসরি দেখাবে।'
                    : 'Live workspace activity will appear here automatically.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {teacherRecentActivity.slice(0, 5).map((log) => (
                    <div key={log.id} className="px-5 py-2.5 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-bold text-slate-800 truncate">
                          {log.actorName} · {ACTIVITY_ROLE_LABELS[log.actorRole]?.[lang] || log.actorRole}
                        </span>
                        <span className="font-mono-tabular shrink-0">
                          {log.dateKey.slice(5)} · {log.time24.slice(0, 5)}
                        </span>
                      </div>
                      <p className="font-semibold text-[#136F46] truncate">
                        {lang === 'bn' ? log.locationBn : log.locationEn || log.locationBn} —{' '}
                        {ACTIVITY_ACTION_LABELS[log.actionType]?.[lang] || log.actionType}
                      </p>
                      <p className="text-slate-600 line-clamp-1">
                        {lang === 'bn' ? log.summaryBn : log.summaryEn || log.summaryBn}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Academic Notices & Holidays */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#15205C]">
                  {lang === 'bn' ? 'একাডেমিক নোটিশ ও ছুটি' : 'Notices & Holidays'}
                </h2>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-bold text-indigo-800 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {roleFilteredNotices.slice(0, 3).map((n) => (
                  <div key={n.id} className="px-5 py-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      {n.isPinned && <Pin className="w-3 h-3 text-[#B45309]" />}
                      <span className="font-mono-tabular">{n.dateKey}</span>
                      <span>·</span>
                      <span className="text-indigo-700 font-medium">
                        {NOTICE_AUDIENCE_LABELS[n.audience][lang]}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900">
                      {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                  </div>
                ))}
                {roleFilteredNotices.length === 0 && (
                  <p className="p-5 text-xs text-slate-500 text-center">
                    {lang === 'bn' ? 'কোনো একাডেমিক নোটিশ নেই।' : 'No notices posted.'}
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 3. CLASS TEACHER DASHBOARD (Imperial Emerald-Teal Homeroom Command)
  // =========================================================================
  if (portalRole === 'class_teacher') {
    const assignedNames =
      scopedClasses.length > 4
        ? lang === 'bn'
          ? `সকল ${formatNumber(scopedClasses.length, 'bn')}টি শ্রেণি`
          : `All ${scopedClasses.length} Classes`
        : scopedClasses.map((c) => (lang === 'bn' ? c.nameBn : c.nameEn)).join(', ') ||
          (lang === 'bn' ? 'নির্ধারিত শ্রেণি' : 'Assigned Class');
    const teacherLabel =
      activeMember?.displayName || verifiedEmail || (lang === 'bn' ? 'শ্রেণি শিক্ষক' : 'Class Teacher');
    const currentYearStr = academicYear || String(todayDate.getFullYear());

    const homeroomStats = scopedClasses.map((cls) => {
      const clsStudents = studentsByClass.get(cls.id) || [];
      const clsSubjects = subjectsByClass.get(cls.id) || [];
      const progress = computeClassResultProgress({
        classId: cls.id,
        students: clsStudents,
        configuredSubjects: clsSubjects,
        examResults,
        examYear: currentYearStr,
        term: 'annual',
      });
      const missingDocsInClass = clsStudents.filter(
        (s) => s.studentType !== 'existing' && getMissingDocs(s, sortedDocs).missingRequired.length > 0
      ).length;
      const evalPct = progress.completionPct;
      const pubPct =
        progress.studentCount > 0
          ? Math.round((progress.publishedCount / progress.studentCount) * 100)
          : 0;
      return {
        cls,
        studentCount: progress.studentCount,
        subjectCount: progress.totalSubjects,
        completedSubjectsCount: progress.completedSubjectsCount,
        remainingSubjectsCount: progress.remainingSubjectsCount,
        evaluatedCount: progress.completeCount,
        partialCount: progress.partialCount,
        passedCount: progress.passedCount,
        publishedCount: progress.publishedCount,
        draftCount: progress.draftCompleteCount,
        missingDocsInClass,
        evalPct,
        pubPct,
      };
    });

    const activeHomeroom =
      homeroomStats.find((h) => h.cls.id === selectedTeacherClassId) || homeroomStats[0] || null;

    const totalPublishedHomeroom = homeroomStats.reduce((s, r) => s + r.publishedCount, 0);
    const totalDraftHomeroom = homeroomStats.reduce((s, r) => s + r.draftCount, 0);
    const totalEvalPct = metrics.overallResultPct;
    const weekdayTabs = WEEKDAY_OPTIONS.filter((w) => !w.isWeekend);

    return (
      <div className="space-y-5 animate-crest-fade-up">
        {previewBanner}

        {/* Imperial Emerald-Teal & Antique Gold Homeroom Hero */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#042326] via-[#0A3E40] to-[#115B54] text-white p-5 sm:p-6 border border-[#E8C97A]/45 shadow-sm">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#5EEAD4] via-[#E8C97A] to-[#5EEAD4]" />
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-center pt-0.5">
            <div className="xl:col-span-7 flex items-start gap-3.5 min-w-0">
              <div className="w-13 h-13 rounded-2xl bg-white/10 border border-[#E8C97A]/55 p-2 flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#F1D583]">
                  {roleMeta.label} · {assignedNames}
                </p>
                <h1 className="font-display text-lg sm:text-2xl font-bold text-white leading-snug mt-1 truncate">
                  {teacherLabel}
                </h1>
                <p className="text-xs sm:text-sm text-teal-100/95 mt-1 leading-relaxed">
                  {lang === 'bn'
                    ? `আমার শ্রেণি (${assignedNames}) — শিক্ষার্থী রোল, কাগজপত্র যাচাই, ফলাফল প্রকাশ, অভিভাবক বার্তা ও অ্যাক্টিভিটি লগ।`
                    : `Homeroom supervision for ${assignedNames} — roster, docs check, publishing results & full audit log.`}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenResultsTab(activeHomeroom?.cls.id || scopedClasses[0]?.id)}
                    className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#042326] bg-[#F1D583] rounded-xl hover:bg-[#fae29c] cursor-pointer"
                  >
                    <Award className="w-4 h-4" />
                    <span>{lang === 'bn' ? 'নম্বর ও ফলাফল প্রকাশ' : 'Marks & Publish'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSelectClassForStudents(activeHomeroom?.cls.id || scopedClasses[0]?.id || 'all', false)
                    }
                    className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/22 cursor-pointer"
                  >
                    <Users className="w-4 h-4 text-[#F1D583]" />
                    <span>{lang === 'bn' ? 'শ্রেণির শিক্ষার্থী' : 'Class Roster'}</span>
                  </button>
                  {onOpenMessagesTab && (
                    <button
                      type="button"
                      onClick={onOpenMessagesTab}
                      className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/22 cursor-pointer"
                    >
                      <Mail className="w-4 h-4 text-[#F1D583]" />
                      <span>{lang === 'bn' ? 'অভিভাবক বার্তা' : 'Messages'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={onOpenDailyLog}
                    className="min-h-[40px] inline-flex items-center gap-2 px-3.5 py-2 text-xs sm:text-sm font-bold text-white bg-white/12 border border-white/25 rounded-xl hover:bg-white/22 cursor-pointer"
                  >
                    <Activity className="w-4 h-4 text-[#F1D583]" />
                    <span>{lang === 'bn' ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Live Homeroom Period Radar */}
            <div className="xl:col-span-5 rounded-2xl bg-black/25 border border-[#E8C97A]/35 p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#F1D583] flex items-center gap-1.5">
                  <Timer className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'শ্রেণির লাইভ ক্লাস সূচি' : 'Homeroom Period Radar'}
                  </span>
                </span>
                <span className="font-mono-tabular text-teal-100">
                  {todayCal.gregorian.weekdayBn} · {todayCal.time24}
                </span>
              </div>

              {closedToday ? (
                <div className="py-2">
                  <p className="text-sm font-bold text-white">{closedTodayLabel}</p>
                  <p className="text-xs text-teal-100 mt-1">
                    {nextHoliday
                      ? lang === 'bn'
                        ? `ছুটি: ${nextHoliday.titleBn} (${nextHoliday.startDate})`
                        : `Holiday: ${nextHoliday.titleEn} (${nextHoliday.startDate})`
                      : lang === 'bn'
                        ? 'অন্যান্য একাডেমিক তথ্য ও কাগজপত্র যাচাই করুন।'
                        : 'Review class documents and exam readiness.'}
                  </p>
                </div>
              ) : teacherLiveRadar.currentSlot ? (
                (() => {
                  const slot = teacherLiveRadar.currentSlot;
                  const cls = classMap.get(slot.classId);
                  return (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                        {lang === 'bn'
                          ? `এখন চলছে · বাকি ${formatNumber(teacherLiveRadar.remainingMin, 'bn')} মিনিট`
                          : `Live Period · ${teacherLiveRadar.remainingMin}m left`}
                      </p>
                      <p className="text-base font-bold text-white truncate">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : slot.classId} ·{' '}
                        {lang === 'bn' ? slot.subjectBn : slot.subjectEn || slot.subjectBn}
                      </p>
                      <p className="text-xs text-teal-100 font-mono-tabular">
                        {slot.startTime} – {slot.endTime}
                        {slot.room ? ` · ${slot.room}` : ''} · {slot.teacherName}
                      </p>
                    </div>
                  );
                })()
              ) : teacherLiveRadar.nextSlot ? (
                (() => {
                  const slot = teacherLiveRadar.nextSlot;
                  const cls = classMap.get(slot.classId);
                  return (
                    <div className="space-y-1.5">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#F1D583]">
                        {lang === 'bn'
                          ? `পরবর্তী পিরিয়ড · ${formatNumber(teacherLiveRadar.startsInMin, 'bn')} মিনিট পর`
                          : `Next Period · in ${teacherLiveRadar.startsInMin}m`}
                      </p>
                      <p className="text-base font-bold text-white truncate">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : slot.classId} ·{' '}
                        {lang === 'bn' ? slot.subjectBn : slot.subjectEn || slot.subjectBn}
                      </p>
                      <p className="text-xs text-teal-100 font-mono-tabular">
                        {slot.startTime} – {slot.endTime}
                        {slot.room ? ` · ${slot.room}` : ''} · {slot.teacherName}
                      </p>
                    </div>
                  );
                })()
              ) : (
                <div className="py-1.5">
                  <p className="text-sm font-bold text-white">
                    {teacherLiveRadar.todaySlots.length > 0
                      ? lang === 'bn'
                        ? 'আজকের নির্ধারিত শ্রেণি কার্যক্রম সম্পন্ন'
                        : "Today's homeroom classes completed"
                      : lang === 'bn'
                        ? 'আজ শ্রেণির কোনো পিরিয়ড নির্ধারিত নেই'
                        : 'No homeroom periods today'}
                  </p>
                  <p className="text-xs text-teal-100 mt-1">
                    {lang === 'bn'
                      ? `${formatNumber(scopedStudents.length, 'bn')} জন শিক্ষার্থী ও ${formatNumber(homeroomStats.length, 'bn')}টি শ্রেণি তত্ত্বাবধানে রয়েছে।`
                      : `${scopedStudents.length} students across ${homeroomStats.length} class(es).`}
                  </p>
                </div>
              )}

              <div className="pt-2 border-t border-white/15 flex items-center justify-between text-xs text-teal-100">
                <span className="font-mono-tabular">
                  {lang === 'bn'
                    ? `প্রকাশ বাকি: ${formatNumber(totalDraftHomeroom, 'bn')}টি · কাগজ বাকি: ${formatNumber(metrics.docsMissingCount, 'bn')} জন`
                    : `Drafts: ${totalDraftHomeroom} · Missing Docs: ${metrics.docsMissingCount}`}
                </span>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="font-bold text-[#F1D583] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'রুটিন →' : 'Schedule →'}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Card Bento KPI Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={() => onSelectClassForStudents(activeHomeroom?.cls.id || scopedClasses[0]?.id || 'all', false)}
            className="min-w-0 overflow-hidden bg-white border border-teal-200/80 rounded-2xl p-3 sm:p-4 text-left hover:border-teal-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'আমার শ্রেণির শিক্ষার্থী' : 'Homeroom Students'}
              </p>
              <Users className="w-4 h-4 text-teal-700 shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-[#0A3E40] break-words">
              {formatNumber(metrics.totalStudents, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 truncate">{assignedNames}</p>
          </button>

          <button
            type="button"
            onClick={() => onSelectClassForStudents(activeHomeroom?.cls.id || scopedClasses[0]?.id || 'all', true)}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-[#B45309] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'কাগজপত্র বাকি' : 'Pending Documents'}
              </p>
              <FileWarning className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-slate-900 break-words">
              {formatNumber(metrics.docsMissingCount, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-slate-500 break-words">
              {metrics.docsMissingCount > 0
                ? lang === 'bn'
                  ? 'বাকি তালিকা দেখুন →'
                  : 'View pending list →'
                : lang === 'bn'
                  ? 'সবার কাগজপত্র সম্পূর্ণ'
                  : 'All docs complete'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenResultsTab(activeHomeroom?.cls.id || scopedClasses[0]?.id)}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-teal-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'নম্বর ও ফলাফল প্রকাশ' : 'Marks & Publishing'}
              </p>
              <Award className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-[#136F46] break-words">
              {formatNumber(totalPublishedHomeroom, lang)}/{formatNumber(metrics.totalStudents, lang)}
            </p>
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#0A3E40] to-[#136F46]"
                style={{ width: `${totalEvalPct}%` }}
              />
            </div>
            <p className="mt-1 text-[11px] sm:text-xs text-teal-800 font-semibold font-mono-tabular break-words">
              {lang === 'bn'
                ? `সম্পূর্ণ: ${formatNumber(metrics.evaluatedCount, 'bn')} · আংশিক: ${formatNumber(metrics.partialEvaluatedCount, 'bn')} · ড্রাফট: ${formatNumber(totalDraftHomeroom, 'bn')}`
                : `Complete: ${metrics.evaluatedCount} · Partial: ${metrics.partialEvaluatedCount} · Draft: ${totalDraftHomeroom}`}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenDailyLog}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-4 text-left hover:border-teal-700 crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'অ্যাক্টিভিটি লগ ও ছুটি' : 'Activity Log & Holidays'}
              </p>
              <Activity className="w-4 h-4 text-teal-700 shrink-0" />
            </div>
            <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold text-slate-900 break-words">
              {formatNumber(activityLogs.length, lang)}
            </p>
            <p className="mt-1 text-[11px] sm:text-xs text-teal-800 font-medium truncate">
              {nextHoliday
                ? `${nextHoliday.titleBn}`
                : lang === 'bn'
                  ? 'পূর্ণ অ্যাক্টিভিটি দেখুন →'
                  : 'View full audit →'}
            </p>
          </button>
        </section>

        {renderDecemberResultCommandCard('class_teacher')}

        {/* Class Teacher Quick Tools Grid */}
        <section className="bg-white border border-teal-200/80 rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-bold text-[#0A3E40]">
              {lang === 'bn' ? 'শ্রেণি শিক্ষকের পূর্ণ সুবিধাসমূহ' : 'Class Teacher Complete Tools'}
            </h2>
            <span className="text-xs text-slate-500">{assignedNames}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <button
              type="button"
              onClick={() => onSelectClassForStudents(activeHomeroom?.cls.id || scopedClasses[0]?.id || 'all', false)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-teal-950 bg-teal-50/70 border border-teal-200 rounded-xl hover:bg-[#0A3E40] hover:text-white cursor-pointer transition-colors"
            >
              <Users className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'শ্রেণির শিক্ষার্থী' : 'Class Roster'}</span>
            </button>
            <button
              type="button"
              onClick={() => onSelectClassForStudents(activeHomeroom?.cls.id || scopedClasses[0]?.id || 'all', true)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-teal-950 bg-teal-50/70 border border-teal-200 rounded-xl hover:bg-[#0A3E40] hover:text-white cursor-pointer transition-colors"
            >
              <FileWarning className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'বাকি কাগজপত্র' : 'Missing Docs'}</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenResultsTab(activeHomeroom?.cls.id || scopedClasses[0]?.id)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-teal-950 bg-teal-50/70 border border-teal-200 rounded-xl hover:bg-[#0A3E40] hover:text-white cursor-pointer transition-colors"
            >
              <Award className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'ফলাফল ও প্রকাশ' : 'Publish Results'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenClassesTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-teal-950 bg-teal-50/70 border border-teal-200 rounded-xl hover:bg-[#0A3E40] hover:text-white cursor-pointer transition-colors"
            >
              <Layers className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'শ্রেণি ও রোল' : 'Classes & Rolls'}</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAddStudent(activeHomeroom?.cls.id || scopedClasses[0]?.id)}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-teal-950 bg-teal-50/70 border border-teal-200 rounded-xl hover:bg-[#0A3E40] hover:text-white cursor-pointer transition-colors"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'নতুন শিক্ষার্থী ভর্তি' : 'Admit Student'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenDailyLog}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-bold text-teal-950 bg-teal-50/70 border border-teal-200 rounded-xl hover:bg-[#0A3E40] hover:text-white cursor-pointer transition-colors"
            >
              <Activity className="w-4 h-4 shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'অ্যাক্টিভিটি লগ' : 'Activity Log'}</span>
            </button>
          </div>
        </section>

        {/* Assigned Homeroom Class Deep-Dive Matrix */}
        {homeroomStats.length > 0 && (
          <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#0A3E40]">
                  {lang === 'bn' ? 'আমার দায়িত্বপ্রাপ্ত শ্রেণি পরিচালনা' : 'My Homeroom Supervision'}
                </h2>
                <p className="text-xs text-slate-500">
                  {lang === 'bn'
                    ? 'শ্রেণি অনুযায়ী শিক্ষার্থী, বিষয়, কাগজপত্র ও ফলাফল প্রকাশের সরাসরি অবস্থা।'
                    : 'Track roster, subjects, pending documents, and result publication by class.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenRoutineTab}
                className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব শিক্ষকের রুটিন →' : 'All Teachers Routine →'}
              </button>
            </div>

            {homeroomStats.length > 1 && (
              <div className="flex flex-wrap gap-1.5">
                {homeroomStats.map((row) => {
                  const active = activeHomeroom?.cls.id === row.cls.id;
                  return (
                    <button
                      key={row.cls.id}
                      type="button"
                      onClick={() => setSelectedTeacherClassId(row.cls.id)}
                      className={`min-h-[34px] px-3 py-1.5 text-xs font-bold rounded-xl border cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#0A3E40] text-white border-[#0A3E40]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-teal-50'
                      }`}
                    >
                      {lang === 'bn' ? row.cls.nameBn : row.cls.nameEn} ({formatNumber(row.studentCount, lang)})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {homeroomStats.map((row) => (
                <div
                  key={row.cls.id}
                  className="border border-teal-200/80 rounded-xl p-4 bg-gradient-to-b from-teal-50/40 to-white space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-bold text-sm text-[#0A3E40]">
                        {lang === 'bn' ? row.cls.nameBn : row.cls.nameEn}
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5 font-mono-tabular">
                        {lang === 'bn'
                          ? `শিক্ষার্থী: ${formatNumber(row.studentCount, 'bn')} · বিষয়: ${formatNumber(row.subjectCount, 'bn')} · কাগজ বাকি: ${formatNumber(row.missingDocsInClass, 'bn')}`
                          : `${row.studentCount} students · ${row.subjectCount} subjects · ${row.missingDocsInClass} docs`}
                      </p>
                    </div>
                    <span className="text-xs font-mono-tabular font-bold text-[#136F46]">
                      {formatNumber(row.evalPct, lang)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-[#0A3E40] to-[#136F46]"
                      style={{ width: `${row.evalPct}%` }}
                    />
                  </div>
                  <p className="text-[11px] text-slate-700 font-semibold font-mono-tabular break-words">
                    {lang === 'bn'
                      ? row.remainingSubjectsCount > 0
                        ? `বিষয়: ${formatNumber(row.completedSubjectsCount, 'bn')}/${formatNumber(row.subjectCount, 'bn')}টি · বাকি: ${formatNumber(row.remainingSubjectsCount, 'bn')}টি`
                        : `বিষয়: ${formatNumber(row.subjectCount, 'bn')}/${formatNumber(row.subjectCount, 'bn')}টি সম্পন্ন`
                      : row.remainingSubjectsCount > 0
                        ? `Subjects: ${row.completedSubjectsCount}/${row.subjectCount} · Left: ${row.remainingSubjectsCount}`
                        : `Subjects: ${row.subjectCount}/${row.subjectCount} done`}
                  </p>
                  <p className="text-[11px] text-slate-600 font-mono-tabular break-words">
                    {lang === 'bn'
                      ? `সম্পূর্ণ: ${formatNumber(row.evaluatedCount, 'bn')} · আংশিক: ${formatNumber(row.partialCount, 'bn')} · প্রকাশিত: ${formatNumber(row.publishedCount, 'bn')} · ড্রাফট: ${formatNumber(row.draftCount, 'bn')}`
                      : `Complete: ${row.evaluatedCount} · Partial: ${row.partialCount} · Published: ${row.publishedCount} · Draft: ${row.draftCount}`}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => onOpenResultsTab(row.cls.id)}
                      className="flex-1 min-h-[38px] px-2.5 py-1.5 text-xs font-bold text-white bg-[#0A3E40] rounded-lg hover:bg-[#115B54] cursor-pointer"
                    >
                      {lang === 'bn' ? 'ফলাফল ও প্রকাশ' : 'Results'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectClassForStudents(row.cls.id, false)}
                      className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'শিক্ষার্থী' : 'Students'}
                    </button>
                    {onOpenMessagesTab && (
                      <button
                        type="button"
                        onClick={onOpenMessagesTab}
                        className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        {lang === 'bn' ? 'বার্তা' : 'Msg'}
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Split Command Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Left: Homeroom Routine & Pending Docs */}
          <div className="lg:col-span-6 space-y-5">
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm sm:text-base font-bold text-[#0A3E40]">
                    {teacherAllSchedule
                      ? lang === 'bn'
                        ? 'সব ক্লাস / সব শিক্ষকের রুটিন'
                        : 'All Classes / Teachers'
                      : lang === 'bn'
                        ? 'আমার শ্রেণির রুটিন'
                        : 'My Class Schedule'}
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setTeacherAllSchedule((v) => !v)}
                      className="px-2.5 py-1 text-xs font-bold text-teal-900 bg-teal-50 border border-teal-200 rounded-lg hover:bg-teal-100 cursor-pointer"
                    >
                      {teacherAllSchedule
                        ? lang === 'bn'
                          ? 'শুধু আমার ক্লাস'
                          : 'My Class Only'
                        : lang === 'bn'
                          ? 'সব ক্লাস / সব শিক্ষক'
                          : 'All Classes / Teachers'}
                    </button>
                    <button
                      type="button"
                      onClick={onOpenRoutineTab}
                      className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'পূর্ণ →' : 'Full →'}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {weekdayTabs.map((w) => (
                    <button
                      key={w.key}
                      type="button"
                      onClick={() => setRoutineDay(w.key)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer transition-colors ${
                        routineDay === w.key
                          ? 'bg-[#0A3E40] text-white border-[#0A3E40]'
                          : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                      }`}
                    >
                      {lang === 'bn' ? w.bn : w.en}
                    </button>
                  ))}
                </div>
              </div>
              {roleDayRoutines.length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">
                  {closedToday && routineDay === todayWeekday
                    ? closedTodayLabel
                    : lang === 'bn'
                      ? 'নির্বাচিত দিনে কোনো ক্লাস নির্ধারিত নেই।'
                      : 'No periods scheduled.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {roleDayRoutines.slice(0, 7).map((r) => {
                    const isLiveNow = teacherLiveRadar.currentSlot?.id === r.id;
                    const isNextUp = !isLiveNow && teacherLiveRadar.nextSlot?.id === r.id;
                    const hasConflict = Boolean(routineConflictsMap.get(r.id));
                    return (
                      <div
                        key={r.id}
                        className={`px-5 py-2.5 flex items-center justify-between gap-3 text-xs ${
                          isLiveNow ? 'bg-emerald-50/75' : isNextUp ? 'bg-teal-50/60' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-7 h-7 rounded-lg border font-mono-tabular font-bold flex items-center justify-center shrink-0 ${
                              isLiveNow
                                ? 'bg-[#136F46] border-[#136F46] text-white'
                                : 'bg-teal-50 border-teal-200 text-teal-900'
                            }`}
                          >
                            {formatNumber(r.periodOrder, lang)}
                          </span>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate">
                              {teacherAllSchedule
                                ? `${classMap.get(r.classId) ? (lang === 'bn' ? classMap.get(r.classId)!.nameBn : classMap.get(r.classId)!.nameEn) : r.classId} · `
                                : ''}
                              {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                              {isLiveNow ? (
                                <span className="ml-1.5 font-bold text-[#136F46]">
                                  · {lang === 'bn' ? 'এখন চলছে' : 'Live'}
                                </span>
                              ) : isNextUp ? (
                                <span className="ml-1.5 font-bold text-teal-800">
                                  · {lang === 'bn' ? 'পরবর্তী' : 'Next'}
                                </span>
                              ) : null}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {r.teacherName} {r.room ? `(${r.room})` : ''}
                              {hasConflict ? (
                                <span className="ml-1.5 font-semibold text-amber-700">
                                  · {lang === 'bn' ? 'সময় সংঘাত' : 'Conflict'}
                                </span>
                              ) : null}
                            </p>
                          </div>
                        </div>
                        <span className="font-mono-tabular text-xs font-semibold text-teal-900 shrink-0">
                          {r.startTime} – {r.endTime}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* Missing Documents Checklist */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#0A3E40]">
                  {lang === 'bn' ? 'কাগজপত্র বাকি থাকা শিক্ষার্থী' : 'Pending Documents Checklist'}
                </h2>
                <button
                  type="button"
                  onClick={() => onSelectClassForStudents(scopedClasses[0]?.id || 'all', true)}
                  className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'পূর্ণ তালিকা →' : 'Full List →'}
                </button>
              </div>
              {metrics.missingList.length > 0 ? (
                <div className="divide-y divide-slate-100">
                  {metrics.missingList.map(({ student, missingCount }) => (
                    <button
                      key={student.id}
                      type="button"
                      onClick={() => onSelectClassForStudents(student.classId, true)}
                      className="w-full px-5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 text-left cursor-pointer"
                    >
                      <span className="font-semibold text-slate-900 truncate">
                        {lang === 'bn' ? 'রোল' : 'R'}{' '}
                        {formatNumber(student.classRoll ?? student.admissionNo, lang)} ·{' '}
                        {student.nameBn}
                      </span>
                      <span className="font-mono-tabular font-semibold text-[#B45309] shrink-0">
                        {formatNumber(missingCount, lang)}{' '}
                        {lang === 'bn' ? 'টি বাকি' : 'pending'}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <p className="p-5 text-xs text-[#136F46] font-medium">
                  {lang === 'bn'
                    ? 'আপনার শ্রেণির সবার আবশ্যিক কাগজপত্র জমা হয়েছে।'
                    : 'All mandatory documents in your class are complete.'}
                </p>
              )}
            </section>
          </div>

          {/* Right: Live Activity Audit Feed & Notices */}
          <div className="lg:col-span-6 space-y-5">
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#0A3E40] flex items-center gap-2">
                  <Activity className="w-4 h-4 text-[#136F46]" />
                  <span>
                    {lang === 'bn'
                      ? 'স্থায়ী অ্যাক্টিভিটি লগ (কে, কখন, কোথায়, কি)'
                      : 'Permanent Activity Log (Who, When, Where, What)'}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={onOpenDailyLog}
                  className="text-xs font-bold text-teal-800 hover:underline cursor-pointer shrink-0"
                >
                  {lang === 'bn' ? 'সব অ্যাক্টিভিটি ও CSV →' : 'View All & CSV →'}
                </button>
              </div>
              {teacherRecentActivity.length === 0 ? (
                <p className="p-6 text-xs text-slate-500 text-center">
                  {lang === 'bn'
                    ? 'এখনো কোনো অ্যাক্টিভিটি রেকর্ড তৈরি হয়নি। লগইন, নম্বর এন্ট্রি বা কাগজপত্র আপডেট করলেই এখানে দেখাবে।'
                    : 'Activity records will appear here automatically.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {teacherRecentActivity.map((log) => (
                    <div key={log.id} className="px-5 py-3 text-xs space-y-0.5">
                      <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="font-bold text-slate-900 truncate">
                          {log.actorName} · {ACTIVITY_ROLE_LABELS[log.actorRole]?.[lang] || log.actorRole}
                        </span>
                        <span className="font-mono-tabular shrink-0">
                          {log.dateKey} · {log.time24.slice(0, 5)}
                        </span>
                      </div>
                      <p className="font-semibold text-[#136F46]">
                        {lang === 'bn' ? log.locationBn : log.locationEn || log.locationBn} —{' '}
                        {ACTIVITY_ACTION_LABELS[log.actionType]?.[lang] || log.actionType}
                      </p>
                      <p className="text-slate-600 line-clamp-2">
                        {lang === 'bn' ? log.summaryBn : log.summaryEn || log.summaryBn}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Latest Academic Notices & Holidays */}
            <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-100 flex items-center justify-between">
                <h2 className="font-display text-sm font-bold text-[#0A3E40]">
                  {lang === 'bn' ? 'অফিসিয়াল নোটিশ ও আসন্ন ছুটি' : 'Notices & Upcoming Holidays'}
                </h2>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-bold text-teal-800 hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {roleFilteredNotices.slice(0, 3).map((n) => (
                  <div key={n.id} className="px-5 py-3 space-y-1">
                    <div className="flex items-center gap-1.5 text-xs text-slate-500">
                      {n.isPinned && <Pin className="w-3 h-3 text-[#B45309]" />}
                      <span className="font-mono-tabular">{n.dateKey}</span>
                      <span>·</span>
                      <span className="text-teal-800 font-medium">
                        {NOTICE_AUDIENCE_LABELS[n.audience][lang]}
                      </span>
                    </div>
                    <p className="text-xs font-bold text-slate-900">
                      {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                    </p>
                    <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                  </div>
                ))}
                {roleFilteredNotices.length === 0 && (
                  <p className="p-5 text-xs text-slate-500 text-center">
                    {lang === 'bn' ? 'কোনো নতুন নোটিশ নেই।' : 'No notices posted.'}
                  </p>
                )}
              </div>
            </section>
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 4. VIEWER / PUBLIC PORTAL (Clean Notice & Schedule Showcase + Role Launcher)
  // =========================================================================
  if (portalRole === 'viewer') {
    return (
      <div className="space-y-5 animate-crest-fade-up">
        {previewBanner}
        <section className="relative overflow-hidden bg-white rounded-2xl border border-slate-200 px-5 py-5 sm:px-6 shadow-xs">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#C59B38]" />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-0.5">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#092C44]/[0.04] border border-slate-200 p-2 flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-bold text-[#136F46]">
                    {lang === 'bn'
                      ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}`
                      : `Session ${academicYear}`}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                    {todayWeekday === 'fri'
                      ? lang === 'bn'
                        ? 'আজ শুক্রবার — সাপ্তাহিক ছুটি'
                        : 'Friday Off'
                      : activeHolidayToday
                        ? lang === 'bn'
                          ? `আজ ছুটি: ${activeHolidayToday.titleBn}`
                          : `Holiday: ${activeHolidayToday.titleEn}`
                        : lang === 'bn'
                          ? 'আজ মাদ্রাসা খোলা'
                          : 'Madrasa Open Today'}
                  </span>
                </div>
                <h1 className="font-display text-lg sm:text-xl font-bold text-[#092C44] leading-snug mt-1">
                  {madrasaTitle}
                </h1>
                <p className="text-xs sm:text-sm text-slate-600 mt-1 leading-relaxed">
                  {lang === 'bn'
                    ? 'অভিভাবক ঢুকবেন মোবাইল নম্বর + সন্তানের রোল দিয়ে। শিক্ষক ও অফিস সদস্য ঢুকবেন নিজের Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্টে।'
                    : 'Guardians sign in with mobile number + child’s roll. Teachers and office staff use their own Google / email-password account.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => onOpenLoginModal('guardian')}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] cursor-pointer"
              >
                <UserCheck className="w-4 h-4 text-[#E8C97A]" />
                <span>{lang === 'bn' ? 'অভিভাবক লগইন' : 'Guardian Sign In'}</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLoginModal('google')}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
              >
                <KeyRound className="w-4 h-4 text-[#E8C97A]" />
                <span>{lang === 'bn' ? 'শিক্ষক / অ্যাডমিন লগইন' : 'Teacher & Admin Sign In'}</span>
              </button>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <button
            type="button"
            onClick={() => onOpenLoginModal('guardian')}
            className="min-h-[52px] bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-[#136F46] crest-card-hover cursor-pointer space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-base sm:text-lg font-bold text-[#092C44]">
                {lang === 'bn' ? 'অভিভাবক' : 'Guardians'}
              </span>
              <UserCheck className="w-5 h-5 text-[#136F46]" />
            </div>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {lang === 'bn'
                ? 'মোবাইল নম্বর + সন্তানের রোল নম্বর দিয়েই ঢুকুন, অ্যাকাউন্ট খোলা লাগবে না। শুধু নিজের সন্তানের বেতন রসিদ, রেজাল্ট ও রুটিন দেখতে পারবেন।'
                : 'Sign in with your mobile number + your child’s roll number, no account needed. You will see only your own child’s receipts, results and routine.'}
            </p>
            <p className="text-sm sm:text-base font-bold text-[#136F46]">
              {lang === 'bn' ? 'অভিভাবক লগইন →' : 'Guardian Sign In →'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenLoginModal('google')}
            className="min-h-[52px] bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-[#092C44] crest-card-hover cursor-pointer space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-base sm:text-lg font-bold text-[#092C44]">
                {lang === 'bn' ? 'শিক্ষক ও শ্রেণি শিক্ষক' : 'Teachers & Class Teachers'}
              </span>
              <GraduationCap className="w-5 h-5 text-[#092C44]" />
            </div>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {lang === 'bn'
                ? 'অফিস থেকে আমন্ত্রণ পাওয়া ইমেইলে নিজের Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্ট দিয়ে ঢুকুন। সব শ্রেণি ও সব শিক্ষকের রুটিন দেখতে পারবেন; নম্বর বদলাতে পারবেন শুধু নিজের দায়িত্বের শ্রেণিতে।'
                : 'Sign in with your own Google / email-password account using the invited email, for your schedule, homeroom roster and marks entry.'}
            </p>
            <p className="text-sm sm:text-base font-bold text-[#092C44]">
              {lang === 'bn' ? 'শিক্ষক লগইন →' : 'Teacher Sign In →'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenLoginModal('google')}
            className="min-h-[52px] bg-white border border-slate-200 rounded-2xl p-5 text-left hover:border-[#092C44] crest-card-hover cursor-pointer space-y-2.5"
          >
            <div className="flex items-center justify-between">
              <span className="text-base sm:text-lg font-bold text-[#092C44]">
                {lang === 'bn' ? 'অ্যাডমিন ও অ্যাকাউন্ট্যান্ট' : 'Admin & Accountant'}
              </span>
              <ShieldCheck className="w-5 h-5 text-[#092C44]" />
            </div>
            <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
              {lang === 'bn'
                ? 'নিজের অনুমোদিত Google / ইমেইল-পাসওয়ার্ড অ্যাকাউন্ট দিয়ে ঢুকে বেতন আদায়, ভর্তি, রুটিন, ছুটি ও সেটিংস পরিচালনা করুন।'
                : 'Sign in with your own authorized Google / email-password account for fees, admissions, routine, holidays and settings.'}
            </p>
            <p className="text-sm sm:text-base font-bold text-[#092C44]">
              {lang === 'bn' ? 'অফিস লগইন →' : 'Office Sign In →'}
            </p>
          </button>
        </section>

        {/* Admission info for the public: no guessed dates — office + fee list. */}
        <section className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
            <GraduationCap className="w-5 h-5 text-[#136F46]" />
            <span>{lang === 'bn' ? 'ভর্তির তথ্য' : 'Admission Information'}</span>
          </h2>
          <p className="text-sm text-slate-700 leading-relaxed">
            {lang === 'bn'
              ? `নতুন শিক্ষার্থী ভর্তির জন্য মাদ্রাসা অফিসে যোগাযোগ করুন। ভর্তির তারিখ ও আসন সম্পর্কে অফিস থেকেই নিশ্চিত তথ্য পাবেন। নিচে শ্রেণিভিত্তিক ফি তালিকা দেওয়া হলো (শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')})। সহোদর থাকলে প্রথমজন পূর্ণ ফি, অন্যরা ৫০% ছাড়ে অর্ধেক মাসিক বেতন দেবেন।`
              : `For new admissions, please contact the madrasa office for confirmed dates and seats. Class-wise fees are listed below (${academicYear}). For siblings, the first child pays full fee and others get 50% off monthly tuition.`}
          </p>
          {/* Mobile card layout for public admission fees (zero clipping) */}
          <div className="md:hidden space-y-2">
            {sortedClasses.map((cls) => {
              const rates = getClassFeeRates(cls);
              return (
                <div
                  key={cls.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-2 min-w-0"
                >
                  <p className="text-sm font-bold text-[#092C44]">
                    {lang === 'bn' ? cls.nameBn : cls.nameEn || cls.nameBn}
                  </p>
                  <div className="grid grid-cols-2 gap-2 text-xs font-mono-tabular">
                    <div className="min-w-0">
                      <span className="block text-slate-500 font-sans">
                        {lang === 'bn' ? 'মাসিক বেতন' : 'Monthly'}
                      </span>
                      <span className="font-semibold text-slate-900">৳{formatNumber(rates.monthlyFee, lang)}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-slate-500 font-sans">
                        {lang === 'bn' ? 'ভর্তি ফি' : 'Admission'}
                      </span>
                      <span className="font-semibold text-slate-900">৳{formatNumber(rates.admissionFee, lang)}</span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-slate-500 font-sans">
                        {lang === 'bn' ? 'সেশন + উন্নয়ন' : 'Session + Dev.'}
                      </span>
                      <span className="font-semibold text-slate-900">
                        ৳{formatNumber(rates.sessionFee + rates.developmentFee, lang)}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="block text-slate-500 font-sans">
                        {lang === 'bn' ? 'পরীক্ষা ফি' : 'Exam Fee'}
                      </span>
                      <span className="font-semibold text-slate-900">৳{formatNumber(rates.examFee, lang)}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead>
                <tr className="border-b-2 border-slate-300 text-left text-[#092C44]">
                  <th className="py-2 pr-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                  <th className="py-2 pr-3 text-right">{lang === 'bn' ? 'মাসিক বেতন' : 'Monthly'}</th>
                  <th className="py-2 pr-3 text-right">{lang === 'bn' ? 'ভর্তি ফি' : 'Admission'}</th>
                  <th className="py-2 pr-3 text-right">{lang === 'bn' ? 'সেশন + উন্নয়ন' : 'Session + Dev.'}</th>
                  <th className="py-2 text-right">{lang === 'bn' ? 'পরীক্ষা ফি' : 'Exam Fee'}</th>
                </tr>
              </thead>
              <tbody className="font-mono-tabular">
                {sortedClasses.map((cls) => {
                  const rates = getClassFeeRates(cls);
                  return (
                    <tr key={cls.id} className="border-b border-slate-100">
                      <td className="py-2 pr-3 font-sans font-semibold text-slate-900">
                        {lang === 'bn' ? cls.nameBn : cls.nameEn || cls.nameBn}
                      </td>
                      <td className="py-2 pr-3 text-right">৳{formatNumber(rates.monthlyFee, lang)}</td>
                      <td className="py-2 pr-3 text-right">৳{formatNumber(rates.admissionFee, lang)}</td>
                      <td className="py-2 pr-3 text-right">
                        ৳{formatNumber(rates.sessionFee + rates.developmentFee, lang)}
                      </td>
                      <td className="py-2 text-right">৳{formatNumber(rates.examFee, lang)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
                {lang === 'bn' ? 'ছুটির ক্যালেন্ডার ও ঘোষণা' : 'Holidays & Public Notices'}
              </h2>
              <button
                type="button"
                onClick={onOpenHolidaysTab}
                className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন →' : 'View All →'}
              </button>
            </div>
            <div className="divide-y divide-slate-100">
              {roleFilteredNotices.slice(0, 3).map((n) => (
                <div key={n.id} className="px-5 py-3 space-y-1">
                  <p className="text-xs font-bold text-slate-900">
                    {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                </div>
              ))}
              {upcomingHolidays.slice(0, 3).map((h) => (
                <div key={h.id} className="px-5 py-2.5 flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-800 truncate">
                    {lang === 'bn' ? h.titleBn : h.titleEn || h.titleBn}
                  </span>
                  <span className="font-mono-tabular text-xs text-[#092C44] shrink-0">
                    {h.startDate}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
                {lang === 'bn' ? 'আজকের ক্লাস রুটিন' : 'Today Class Routine'}
              </h2>
              <button
                type="button"
                onClick={onOpenRoutineTab}
                className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'পূর্ণ রুটিন →' : 'Full Routine →'}
              </button>
            </div>
            {roleDayRoutines.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                {closedToday ? closedTodayLabel : lang === 'bn' ? 'আজকের রুটিন প্রদর্শনের জন্য নির্ধারিত নেই।' : 'No periods scheduled today.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {roleDayRoutines.slice(0, 5).map((r) => {
                  const cls = classMap.get(r.classId);
                  return (
                    <div key={r.id} className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="font-semibold text-slate-800 truncate">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId} ·{' '}
                        {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                      </span>
                      <span className="font-mono-tabular text-xs text-slate-600 shrink-0">
                        {r.startTime} – {r.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 5. MODERATOR FRONT-OFFICE DESK DASHBOARD (Daily Cash, Pending Docs & Activity Feed)
  // =========================================================================
  if (portalRole === 'moderator') {
    // অর্থনৈতিক ব্যবস্থাপক (অ্যাকাউন্ট্যান্ট): পুরো হিসাব এক নজরে।
    const monthAccounts = summarizeAccounts(accountEntries, currentMonthPrefix);
    const combinedMonthIncome = metrics.monthTotalAllFees + monthAccounts.income;
    const combinedMonthBalance = combinedMonthIncome - monthAccounts.expense;
    const expectedByStudentId = expectedMonthlyFeeByStudentId(scopedStudents, sortedClasses);
    const classRows = sortedClasses.map((cls) => {
      const inClass = scopedStudents.filter((st) => st.classId === cls.id);
      let expected = 0;
      let collected = 0;
      let due = 0;
      for (const st of inClass) {
        const exp = expectedByStudentId.get(st.id) || 0;
        expected += exp;
        due += studentMonthlyDueNet(st.id, feePayments, currentMonthPeriodKey, exp, academicYear);
      }
      const ids = new Set(inClass.map((st) => st.id));
      for (const pay of feePayments) {
        if (ids.has(pay.studentId) && pay.feeType === 'monthly' && pay.periodKey === currentMonthPeriodKey) {
          collected += pay.paidAmount || 0;
        }
      }
      return { cls, count: inClass.length, expected, collected, due };
    }).filter((r) => r.count > 0);
    return (
      <div className="space-y-5 animate-crest-fade-up">
        {previewBanner}
        {/* 5. Accounts Manager / Moderator: Deep Emerald Treasury & Satin Gold Counter */}
        <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#062B20] via-[#0F5538] to-[#136F46] text-white px-5 py-5 sm:px-6 shadow-sm border border-[#C9A449]/65">
          <div className="absolute inset-x-0 top-0 h-1 bg-[#E8C97A]" />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-0.5">
            <div className="flex items-start gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-white/10 border border-[#E8C97A]/50 p-2 flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt={madrasaNameEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-wider text-[#E8C97A]">
                  {roleMeta.label} · {lang === 'bn' ? 'হিসাব ও ক্যাশ ডেস্ক' : 'Accounts & Cash Desk'}
                </p>
                <h1 className="font-display text-lg sm:text-xl font-bold text-white leading-snug mt-0.5 truncate">
                  {madrasaTitle}
                </h1>
                <p className="text-xs text-emerald-100 mt-0.5">
                  {lang === 'bn'
                    ? 'ফি আদায়, রসিদ, বকেয়া ও আয়-ব্যয় হিসাব — শিক্ষার্থী খুঁজে সরাসরি পরিচালনা করুন।'
                    : 'Fees, dues, income-expense, receipts and monthly report — settle accounts directly.'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onOpenFeesTab}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-[#092C44] bg-[#E8C97A] rounded-xl hover:bg-[#f0d68e] cursor-pointer"
              >
                <Receipt className="w-4 h-4" />
                <span>{lang === 'bn' ? 'বেতন রসিদ কাটুন' : 'Collect Fee / Receipt'}</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAddStudent()}
                className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-white/15 border border-white/25 rounded-xl hover:bg-white/25 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 text-[#E8C97A]" />
                <span>{lang === 'bn' ? 'নতুন শিক্ষার্থী ভর্তি' : 'New Admission'}</span>
              </button>
            </div>
          </div>
        </section>

        {/* Moderator 4 Daily Cash & Queue KPIs */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-w-0 overflow-hidden bg-white border border-emerald-200 rounded-2xl p-3 sm:p-5 text-left hover:border-[#136F46] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'আজকের নগদ আদায়' : "Today's Cash Desk"}
              </p>
              <Banknote className="w-4 h-4 text-[#136F46] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-3xl font-bold text-[#136F46] break-words">
              ৳{formatNumber(metrics.todayCollectedTotal, lang)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 tabular-nums break-words">
              {lang === 'bn'
                ? `আজ ${formatNumber(metrics.todayReceiptsCount, 'bn')}টি রসিদ কাটা হয়েছে`
                : `${metrics.todayReceiptsCount} receipts today`}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-5 text-left hover:border-[#B45309] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? `${currentMonthLabel} বকেয়া শিক্ষার্থী` : `${currentMonthLabel} Due`}
              </p>
              <Receipt className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-3xl font-bold text-slate-900 break-words">
              {formatNumber(metrics.monthlyDueStudents, lang)}
              <span className="text-xs font-sans font-medium text-slate-500 ml-1">
                {lang === 'bn' ? 'জন' : 'due'}
              </span>
            </p>
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-[#B45309] font-medium tabular-nums break-words">
              {lang === 'bn'
                ? `আনুমানিক বকেয়া ৳${formatNumber(metrics.monthlyDue, 'bn')}`
                : `Est. due ৳${metrics.monthlyDue}`}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onSelectClassForStudents('all', true)}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-5 text-left hover:border-[#B45309] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'কাগজপত্র বাকি' : 'Pending Docs'}
              </p>
              <FileWarning className="w-4 h-4 text-[#B45309] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-3xl font-bold text-slate-900 break-words">
              {formatNumber(metrics.docsMissingCount, lang)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 break-words">
              {lang === 'bn' ? 'তাগাদা তালিকা দেখুন →' : 'Follow up missing docs →'}
            </p>
          </button>

          <button
            type="button"
            onClick={onOpenDailyLog}
            className="min-w-0 overflow-hidden bg-white border border-slate-200 rounded-2xl p-3 sm:p-5 text-left hover:border-[#092C44] crest-card-hover cursor-pointer"
          >
            <div className="flex items-start justify-between gap-1.5 min-w-0">
              <p className="text-xs font-semibold text-slate-500 min-w-0 break-words leading-snug">
                {lang === 'bn' ? 'আজকের রেজিস্টার এন্ট্রি' : "Today's Register"}
              </p>
              <Clock className="w-4 h-4 text-[#092C44] shrink-0" />
            </div>
            <p className="mt-2 sm:mt-2.5 font-mono-tabular text-lg sm:text-3xl font-bold text-[#092C44] break-words">
              {formatNumber(metrics.todayLogs.length, lang)}
            </p>
            <p className="mt-1 sm:mt-1.5 text-[11px] sm:text-xs text-slate-500 break-words">
              {lang === 'bn' ? 'দৈনিক কার্যবিবরণী →' : 'Open Daily Register →'}
            </p>
          </button>
        </section>

        {/* মাসের আয়-ব্যয়-ব্যালান্স */}
        <section className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
          {[
            {
              label: lang === 'bn' ? `${currentMonthLabel} মাসের মোট আয়` : 'Month total income',
              value: combinedMonthIncome,
              sub:
                lang === 'bn'
                  ? `ফি ৳${formatNumber(metrics.monthTotalAllFees, 'bn')} + অন্যান্য ৳${formatNumber(monthAccounts.income, 'bn')}`
                  : `Fees ৳${metrics.monthTotalAllFees} + Other ৳${monthAccounts.income}`,
              cls: 'text-[#136F46] border-emerald-200',
            },
            {
              label: lang === 'bn' ? `${currentMonthLabel} মাসের ব্যয়` : 'Month expense',
              value: monthAccounts.expense,
              sub: lang === 'bn' ? 'আয়-ব্যয় খুলুন →' : 'Open accounts →',
              cls: 'text-[#B91C1C] border-red-200',
            },
            {
              label: lang === 'bn' ? 'নিট ব্যালান্স' : 'Net balance',
              value: combinedMonthBalance,
              sub: lang === 'bn' ? 'আয় − ব্যয়' : 'Income − Expense',
              cls: 'text-[#092C44] border-[#E5A913]',
            },
          ].map((c) => (
            <button key={c.label} type="button" onClick={onOpenAccountsTab}
              className={`bg-white border-2 rounded-2xl p-4 sm:p-5 text-left crest-card-hover cursor-pointer ${c.cls}`}>
              <p className="text-xs font-semibold text-slate-500">{c.label}</p>
              <p className="mt-2 font-mono-tabular text-xl sm:text-3xl font-bold">৳{formatNumber(c.value, lang)}</p>
              <p className="mt-1 text-xs text-slate-500 font-mono-tabular">{c.sub}</p>
            </button>
          ))}
        </section>

        {/* শ্রেণিভিত্তিক আদায় ও বকেয়া */}
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
              {lang === 'bn' ? `শ্রেণিভিত্তিক আদায় ও বকেয়া — ${currentMonthLabel}` : `Class-wise collection & dues — ${currentMonthLabel}`}
            </h2>
            <button type="button" onClick={onOpenReportsTab} className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer">
              {lang === 'bn' ? 'মাসিক রিপোর্ট →' : 'Monthly report →'}
            </button>
          </div>
          <div className="divide-y divide-slate-100">
            {classRows.map(({ cls, count, collected, due }) => (
              <button key={cls.id} type="button" onClick={() => onSelectClassForStudents(cls.id, false)}
                className="w-full px-5 py-3 flex items-center justify-between gap-3 text-sm hover:bg-slate-50 text-left cursor-pointer">
                <span className="font-semibold text-slate-900">{lang === 'bn' ? cls.nameBn : cls.nameEn}
                  <span className="text-xs text-slate-500 font-normal"> · {formatNumber(count, lang)} {lang === 'bn' ? 'জন' : 'students'}</span></span>
                <span className="font-mono-tabular text-xs sm:text-sm shrink-0">
                  <span className="text-[#136F46] font-bold">আদায় ৳{formatNumber(collected, lang)}</span>
                  <span className="text-slate-400"> · </span>
                  <span className="text-[#B91C1C] font-bold">বকেয়া ৳{formatNumber(due, lang)}</span>
                </span>
              </button>
            ))}
            {classRows.length === 0 && (
              <p className="p-6 text-sm text-slate-500 text-center">{lang === 'bn' ? 'এখনো শিক্ষার্থী যোগ হয়নি।' : 'No students yet.'}</p>
            )}
          </div>
        </section>

        {/* Rapid Office Desk Bar */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-emerald-950 bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 cursor-pointer"
          >
            <Banknote className="w-4 h-4 text-[#136F46]" />
            <span>{lang === 'bn' ? 'মাসিক বেতন আদায়' : 'Collect Tuition'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectClassForStudents('all', false)}
            className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            <Users className="w-4 h-4 text-[#092C44]" />
            <span>{lang === 'bn' ? 'শিক্ষার্থী অনুসন্ধান' : 'Find Student'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenAccountsTab}
            className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            <Banknote className="w-4 h-4 text-[#136F46]" />
            <span>{lang === 'bn' ? 'আয়-ব্যয় হিসাব' : 'Income & Expense'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenMessagesTab}
            className="min-h-[44px] flex items-center justify-center gap-2 px-3 py-2.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            <Bell className="w-4 h-4 text-[#B45309]" />
            <span>{lang === 'bn' ? 'বকেয়া মনে করানো' : 'Dues Reminder'}</span>
          </button>
        </section>

        {/* Front-Office Priority Queue & Live 24h Activity Feed */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
                {lang === 'bn' ? 'অগ্রাধিকার তালিকা (বাকি কাগজ ও নোটিশ)' : 'Priority Queue & Notices'}
              </h2>
              <button
                type="button"
                onClick={() => onSelectClassForStudents('all', true)}
                className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'সব দেখুন →' : 'See All →'}
              </button>
            </div>
            {metrics.missingList.length > 0 ? (
              <div className="divide-y divide-slate-100">
                {metrics.missingList.map(({ student, missingCount }) => (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => onSelectClassForStudents(student.classId, true)}
                    className="w-full px-5 py-3 flex items-center justify-between gap-3 text-xs hover:bg-slate-50 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">{student.nameBn}</p>
                      <p className="text-xs text-slate-500">
                        {classMap.get(student.classId)?.nameBn || student.classId} ·{' '}
                        {student.guardianPhone}
                      </p>
                    </div>
                    <span className="font-mono-tabular font-bold text-[#B45309] shrink-0">
                      {formatNumber(missingCount, lang)} {lang === 'bn' ? 'টি বাকি' : 'pending'}
                    </span>
                  </button>
                ))}
              </div>
            ) : (
              <p className="p-6 text-xs text-[#136F46] font-medium">
                {lang === 'bn'
                  ? 'সকল শিক্ষার্থীর আবশ্যিক কাগজপত্র জমা সম্পন্ন হয়েছে।'
                  : 'All required documents submitted.'}
              </p>
            )}
            {roleFilteredNotices[0] && (
              <div className="px-5 py-3.5 border-t border-slate-100 bg-emerald-50/40">
                <p className="text-xs font-bold text-[#136F46]">
                  {lang === 'bn' ? 'অফিস ঘোষণা:' : 'Notice:'} {roleFilteredNotices[0].titleBn}
                </p>
                <p className="text-xs text-slate-600 line-clamp-2 mt-0.5">
                  {roleFilteredNotices[0].bodyBn}
                </p>
              </div>
            )}
          </section>

          <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
              <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
                {lang === 'bn' ? 'সাম্প্রতিক অফিস কার্যক্রম (লাইভ লগ)' : 'Recent Office Activity'}
              </h2>
              <button
                type="button"
                onClick={onOpenDailyLog}
                className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
              >
                {lang === 'bn' ? 'পূর্ণ লগ →' : 'Full Log →'}
              </button>
            </div>
            {dailyLogs.length === 0 ? (
              <p className="p-6 text-xs text-slate-500 text-center">
                {lang === 'bn' ? 'এখনো কোনো কার্যক্রম নথিভুক্ত হয়নি।' : 'No recent logs.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-100">
                {dailyLogs.slice(0, 6).map((log) => (
                  <div key={log.id} className="px-5 py-2.5 flex items-start justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-slate-900 truncate">
                        {lang === 'bn' ? log.summaryBn : log.summaryEn || log.summaryBn}
                      </p>
                      <p className="text-xs text-slate-500 truncate">
                        {log.studentName || log.actorEmail} · {log.hijriDateLabel}
                      </p>
                    </div>
                    <span className="font-mono-tabular text-xs text-slate-500 shrink-0">
                      {log.time24}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // =========================================================================
  // 6. EXECUTIVE ADMIN DASHBOARD (Deep Navy & Gold Command Center)
  // =========================================================================
  const primarySeasonalAction = () => {
    if (season.primaryAction === 'students') {
      onQuickAddStudent();
    } else if (season.primaryAction === 'results') {
      onOpenResultsTab();
    } else {
      onOpenFeesTab();
    }
  };

  const primarySeasonalLabel =
    season.primaryAction === 'students'
      ? lang === 'bn'
        ? 'নতুন শিক্ষার্থী ভর্তি'
        : 'New Admission'
      : season.primaryAction === 'results'
        ? lang === 'bn'
          ? 'পরীক্ষা ও রেজাল্ট প্যানেল'
          : 'Exams & Results'
        : lang === 'bn'
          ? 'মাসিক বেতন ও রসিদ'
          : 'Tuition & Receipts';

  const feePct =
    metrics.monthlyExpected > 0
      ? Math.min(100, Math.round((metrics.monthlyCollected / metrics.monthlyExpected) * 100))
      : 0;
  const resultPct = metrics.overallResultPct;

  return (
    <div className="space-y-6 animate-crest-fade-up">
      {/* 6. Principal Admin: Deep Royal Midnight Navy & Satin Gold Command Center */}
      <section className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-[#031322] via-[#07233B] to-[#0C3859] text-white px-5 py-5 sm:px-6 shadow-md border border-[#D4AF37]/70">
        <div
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(212,175,55,0.22),transparent_55%)]"
          aria-hidden="true"
        />
        <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#C9A449] via-[#F7E5A2] to-[#136F46]" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4 pt-0.5">
          <div className="flex items-start gap-3.5 min-w-0">
            <div className="w-13 h-13 sm:w-14 sm:h-14 rounded-2xl bg-[#04182B] border-2 border-[#D4AF37]/75 p-2 flex items-center justify-center shrink-0 shadow-sm">
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={madrasaNameEn}
                referrerPolicy="no-referrer"
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#F3D98B]">
                {lang === 'bn' ? 'প্রধান অ্যাডমিন · সর্বময় নিয়ন্ত্রণ কেন্দ্র' : `${roleMeta.label} · Supreme Command`} ·{' '}
                {lang === 'bn' ? season.badgeBn : season.badgeEn}
              </p>
              <h1 className="font-display text-lg sm:text-xl font-bold text-white leading-snug text-balance mt-0.5">
                {madrasaTitle}
              </h1>
              <p className="text-xs text-slate-200 mt-0.5">
                {lang === 'bn' ? season.subtitleBn : season.subtitleEn}
                {verifiedEmail ? ` · ${verifiedEmail}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={primarySeasonalAction}
              className="max-w-full min-h-[40px] inline-flex items-center justify-center gap-2 px-3.5 sm:px-4 py-2 text-xs font-bold text-[#04182B] bg-gradient-to-r from-[#D4AF37] to-[#F1D583] rounded-xl hover:brightness-105 transition-all cursor-pointer sm:whitespace-nowrap shadow-xs text-left"
            >
              <Banknote className="w-4 h-4 shrink-0" />
              <span className="min-w-0 break-words">{primarySeasonalLabel}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onQuickAddStudent()}
              className="max-w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] border border-emerald-400/40 rounded-xl hover:bg-[#178253] transition-colors cursor-pointer sm:whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5 text-[#F1D583] shrink-0" />
              <span>{lang === 'bn' ? 'নতুন ভর্তি' : 'New Admission'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenSettingsTab}
              className="max-w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3 sm:px-3.5 py-2 text-xs font-semibold text-white bg-white/10 border border-[#D4AF37]/40 rounded-xl hover:bg-white/20 transition-colors cursor-pointer sm:whitespace-nowrap"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#F1D583] shrink-0" />
              <span>{lang === 'bn' ? 'সেটিংস ও ব্যাকআপ' : 'Settings & Backup'}</span>
            </button>
          </div>
        </div>
      </section>

      {/* 4 Royal Jewel-Tinted Executive Institutional KPIs */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 min-w-0">
        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', false)}
          className="min-w-0 overflow-hidden bg-gradient-to-br from-white via-white to-[#EEF4FA] border border-[#092C44]/30 rounded-2xl p-3 sm:p-4 text-left hover:border-[#092C44] crest-card-hover cursor-pointer shadow-xs"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <p className="text-xs font-bold text-[#092C44] min-w-0 break-words leading-snug">
              {lang === 'bn' ? 'মোট সক্রিয় শিক্ষার্থী' : 'Active Students'}
            </p>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#092C44] text-[#F1D583] flex items-center justify-center shrink-0">
              <Users className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-lg sm:text-2xl font-bold tracking-tight text-[#051C2E] break-words">
            {formatNumber(metrics.totalStudents, lang)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-slate-600 tabular-nums break-words">
            {lang === 'bn'
              ? `${formatNumber(sortedClasses.length, 'bn')}টি শ্রেণি · শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}`
              : `${sortedClasses.length} classes · Session ${academicYear}`}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenFeesTab}
          className="min-w-0 overflow-hidden bg-gradient-to-br from-white via-white to-[#ECFDF5] border border-[#136F46]/35 rounded-2xl p-3 sm:p-4 text-left hover:border-[#136F46] crest-card-hover cursor-pointer shadow-xs"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <p className="text-xs font-bold text-[#0F5A38] min-w-0 break-words leading-snug">
              {lang === 'bn' ? `${currentMonthLabel} বেতন আদায়` : `${currentMonthLabel} Collection`}
            </p>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#136F46] text-[#F1D583] flex items-center justify-center shrink-0">
              <Banknote className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-lg sm:text-2xl font-bold tracking-tight text-[#0D5A38] break-words">
            ৳{formatNumber(metrics.monthTotalAllFees, lang)}
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#136F46] font-semibold tabular-nums break-words">
            {lang === 'bn'
              ? `${formatNumber(metrics.monthReceiptsCount, 'bn')}টি রসিদ · পরিশোধিত ${formatNumber(metrics.monthlyPaidStudents, 'bn')} জন`
              : `${metrics.monthReceiptsCount} receipts · ${metrics.monthlyPaidStudents} paid`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onOpenResultsTab()}
          className="min-w-0 overflow-hidden bg-gradient-to-br from-white via-white to-[#FFFBEB] border border-[#C9A449]/55 rounded-2xl p-3 sm:p-4 text-left hover:border-[#9A6B16] crest-card-hover cursor-pointer shadow-xs"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <p className="text-xs font-bold text-[#8A5E10] min-w-0 break-words leading-snug">
              {lang === 'bn' ? 'বার্ষিক রেজাল্ট অগ্রগতি' : 'Exam Evaluation'}
            </p>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#9A6B16] text-white flex items-center justify-center shrink-0">
              <Award className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-lg sm:text-2xl font-bold tracking-tight text-[#092C44] break-words">
            {formatNumber(metrics.evaluatedCount, lang)}
            <span className="text-sm font-normal text-slate-400">
              /{formatNumber(metrics.totalStudents, lang)}
            </span>
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#8A5E10] font-semibold tabular-nums break-words">
            {metrics.evaluatedCount > 0 || metrics.partialEvaluatedCount > 0
              ? lang === 'bn'
                ? metrics.partialEvaluatedCount > 0
                  ? `সম্পূর্ণ ${formatNumber(metrics.evaluatedCount, 'bn')} · আংশিক ${formatNumber(metrics.partialEvaluatedCount, 'bn')} · উত্তীর্ণ ${formatNumber(metrics.passedCount, 'bn')}`
                  : `উত্তীর্ণ ${formatNumber(metrics.passedCount, 'bn')} জন`
                : metrics.partialEvaluatedCount > 0
                  ? `Complete ${metrics.evaluatedCount} · Partial ${metrics.partialEvaluatedCount} · Passed ${metrics.passedCount}`
                  : `${metrics.passedCount} passed`
              : lang === 'bn'
                ? 'নম্বর এন্ট্রি শুরু করুন →'
                : 'Start marks entry →'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', metrics.docsMissingCount > 0)}
          className="min-w-0 overflow-hidden bg-gradient-to-br from-white via-white to-[#FFF7ED] border border-amber-300/80 rounded-2xl p-3 sm:p-4 text-left hover:border-[#B45309] crest-card-hover cursor-pointer shadow-xs"
        >
          <div className="flex items-start justify-between gap-1.5 min-w-0">
            <p className="text-xs font-bold text-[#9A3412] min-w-0 break-words leading-snug">
              {lang === 'bn' ? 'অফিস নথি ও মোট বকেয়া' : 'Docs & Total Dues'}
            </p>
            <span className="w-6 h-6 sm:w-7 sm:h-7 rounded-lg bg-[#B45309] text-white flex items-center justify-center shrink-0">
              <FileWarning className="w-3.5 h-3.5" />
            </span>
          </div>
          <p className="mt-2 font-mono-tabular text-lg sm:text-2xl font-bold tracking-tight text-[#092C44] break-words">
            {formatNumber(metrics.docsMissingCount, lang)}
            <span className="text-xs font-sans font-medium text-slate-500 ml-1">
              {lang === 'bn' ? 'জন নথি' : 'docs'}
            </span>
          </p>
          <p className="mt-1 text-[11px] sm:text-xs text-[#B45309] font-semibold truncate tabular-nums">
            {lang === 'bn'
              ? `মোট বকেয়া ৳${formatNumber(totalRecordedDues, 'bn')}`
              : `Total dues ৳${totalRecordedDues}`}
          </p>
        </button>
      </section>

      {renderDecemberResultCommandCard('admin')}

      {/* Principal Admin 1-Line Quick Role Wing Strip */}
      {onSwitchRolePreview && (
        <section
          aria-label={lang === 'bn' ? 'বিভাগীয় প্যানেল প্রবেশ' : 'Role Panel Shortcuts'}
          className="bg-white border border-[#D4AF37]/50 rounded-2xl px-3.5 py-2.5 shadow-xs overflow-hidden min-w-0"
        >
          <div className="flex flex-wrap lg:flex-nowrap items-center justify-between gap-2 min-w-0">
            <span className="text-xs font-bold text-[#092C44] shrink-0 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-[#C59B38] shrink-0" />
              <span>{lang === 'bn' ? 'সরাসরি বিভাগ:' : 'Direct Wings:'}</span>
            </span>

            <div className="flex flex-wrap items-center gap-2 flex-1 lg:justify-end min-w-0">
              <button
                type="button"
                onClick={() => onSwitchRolePreview('head_teacher')}
                className="max-w-full min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#062438] via-[#0B3B49] to-[#0E5945] border border-[#D4AF37]/60 rounded-xl hover:brightness-110 transition-all cursor-pointer sm:whitespace-nowrap"
              >
                <GraduationCap className="w-3.5 h-3.5 text-[#F1D583] shrink-0" />
                <span>{lang === 'bn' ? 'প্রধান শিক্ষক বিভাগ' : 'Head Teacher'}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#F1D583] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onSwitchRolePreview('class_teacher')}
                className="max-w-full min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#093235] to-[#115E59] border border-teal-400/50 rounded-xl hover:brightness-110 transition-all cursor-pointer sm:whitespace-nowrap"
              >
                <Users className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" />
                <span>{lang === 'bn' ? 'শ্রেণি শিক্ষক বিভাগ' : 'Class Teacher'}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onSwitchRolePreview('subject_teacher')}
                className="max-w-full min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#171544] to-[#2E2D7A] border border-indigo-400/50 rounded-xl hover:brightness-110 transition-all cursor-pointer sm:whitespace-nowrap"
              >
                <Award className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" />
                <span>{lang === 'bn' ? 'বিষয় শিক্ষক বিভাগ' : 'Subject Teacher'}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onSwitchRolePreview('moderator')}
                className="max-w-full min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-gradient-to-r from-[#062C22] to-[#136F46] border border-[#C9A449]/60 rounded-xl hover:brightness-110 transition-all cursor-pointer sm:whitespace-nowrap"
              >
                <Banknote className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" />
                <span>{lang === 'bn' ? 'হিসাব ব্যবস্থাপক বিভাগ' : 'Accounts Manager'}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#E8C97A] shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => onSwitchRolePreview('guardian')}
                className="max-w-full min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#7A4E0B] bg-[#FFFBEB] border border-[#C9A449]/55 rounded-xl hover:bg-[#FEF3C7] transition-colors cursor-pointer sm:whitespace-nowrap"
              >
                <span>{lang === 'bn' ? 'অভিভাবক' : 'Guardian'}</span>
              </button>

              <button
                type="button"
                onClick={() => onSwitchRolePreview('viewer')}
                className="max-w-full min-h-[38px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 transition-colors cursor-pointer sm:whitespace-nowrap"
              >
                <span>{lang === 'bn' ? 'সাধারণ' : 'Public'}</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Admin 1-Tap Action & Approval Center */}
      {(pendingAccessCount > 0 || pendingGuardianLinkCount > 0 || routineConflictCount > 0 || totalRecordedDues > 0) && (
        <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44]">
              {lang === 'bn' ? 'অপেক্ষমাণ কাজ ও জরুরি নজরদারি' : 'Pending Approvals & Attention'}
            </h2>
            <span className="text-xs text-slate-500">
              {lang === 'bn' ? 'এক ট্যাপে সরাসরি যান' : 'One-tap jump'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            <button
              type="button"
              onClick={() => (onOpenApprovalsTab ? onOpenApprovalsTab() : onOpenSettingsTab())}
              className={`text-left rounded-xl px-3.5 py-3 border transition-colors cursor-pointer crest-press ${
                pendingAccessCount > 0
                  ? 'bg-amber-50 border-amber-300 text-amber-950 hover:bg-amber-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {lang === 'bn' ? 'স্টাফ / শিক্ষক অনুমোদন' : 'Staff Requests'}
                </span>
                <UserCheck className="w-4 h-4 shrink-0" />
              </div>
              <p className="mt-1 font-mono-tabular text-lg font-bold">
                {pendingAccessCount > 0
                  ? lang === 'bn'
                    ? `${formatNumber(pendingAccessCount, 'bn')} জন অপেক্ষমাণ`
                    : `${pendingAccessCount} Pending`
                  : lang === 'bn'
                    ? 'কোনো বাকি নেই'
                    : 'All clear'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => (onOpenApprovalsTab ? onOpenApprovalsTab() : onOpenSettingsTab())}
              className={`text-left rounded-xl px-3.5 py-3 border transition-colors cursor-pointer crest-press ${
                pendingGuardianLinkCount > 0
                  ? 'bg-sky-50 border-sky-300 text-sky-950 hover:bg-sky-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {lang === 'bn' ? 'অভিভাবক সংযোগ অনুরোধ' : 'Guardian Links'}
                </span>
                <Users className="w-4 h-4 shrink-0" />
              </div>
              <p className="mt-1 font-mono-tabular text-lg font-bold">
                {pendingGuardianLinkCount > 0
                  ? lang === 'bn'
                    ? `${formatNumber(pendingGuardianLinkCount, 'bn')}টি অপেক্ষমাণ`
                    : `${pendingGuardianLinkCount} Pending`
                  : lang === 'bn'
                    ? 'কোনো বাকি নেই'
                    : 'All clear'}
              </p>
            </button>

            <button
              type="button"
              onClick={onOpenRoutineTab}
              className={`text-left rounded-xl px-3.5 py-3 border transition-colors cursor-pointer crest-press ${
                routineConflictCount > 0
                  ? 'bg-red-50 border-red-200 text-red-900 hover:bg-red-100'
                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {lang === 'bn' ? 'রুটিন সংঘর্ষ' : 'Routine Conflicts'}
                </span>
                <AlertTriangle className="w-4 h-4 shrink-0" />
              </div>
              <p className="mt-1 font-mono-tabular text-lg font-bold">
                {routineConflictCount > 0
                  ? lang === 'bn'
                    ? `${formatNumber(routineConflictCount, 'bn')}টি পিরিয়ড`
                    : `${routineConflictCount} Slots`
                  : lang === 'bn'
                    ? 'পরিষ্কার'
                    : 'Clean'}
              </p>
            </button>

            <button
              type="button"
              onClick={() => (onOpenReportsTab ? onOpenReportsTab() : onOpenFeesTab())}
              className="text-left rounded-xl px-3.5 py-3 border bg-slate-50 border-slate-200 text-[#092C44] hover:bg-emerald-50 hover:border-emerald-300 transition-colors cursor-pointer crest-press"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold">
                  {lang === 'bn' ? 'মোট বকেয়া' : 'Total Dues'}
                </span>
                <Banknote className="w-4 h-4 text-[#136F46] shrink-0" />
              </div>
              <p className="mt-1 font-mono-tabular text-lg font-bold">
                ৳{formatNumber(totalRecordedDues, lang)}
              </p>
            </button>
          </div>
        </section>
      )}

      {/* Executive Monthly Targets + Quick Operations */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#092C44]">
                {lang === 'bn' ? `${currentMonthLabel} বেতন লক্ষ্যমাত্রা ও আদায়` : `${currentMonthLabel} Tuition Progress`}
              </span>
              <span className="font-mono-tabular font-bold text-[#136F46]">
                {formatNumber(feePct, lang)}%
              </span>
            </div>
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-[#136F46] rounded-full transition-all" style={{ width: `${feePct}%` }} />
            </div>
            <p className="text-xs text-slate-600 font-mono-tabular">
              {lang === 'bn'
                ? `আদায় ৳${formatNumber(metrics.monthlyCollected, 'bn')} / প্রত্যাশিত ৳${formatNumber(metrics.monthlyExpected, 'bn')}`
                : `Collected ৳${metrics.monthlyCollected} / Target ৳${metrics.monthlyExpected}`}
            </p>
          </div>

          <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3.5 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-[#092C44]">
                {lang === 'bn' ? 'বার্ষিক মূল্যায়ন ও ফলাফল প্রস্তুতি' : 'Exam Result Readiness'}
              </span>
              <span className="font-mono-tabular font-bold text-[#092C44]">
                {formatNumber(resultPct, lang)}%
              </span>
            </div>
            <div className="h-2 bg-slate-200 rounded-full overflow-hidden">
              <div className="h-full bg-[#092C44] rounded-full transition-all" style={{ width: `${resultPct}%` }} />
            </div>
            <p className="text-xs text-slate-600 font-mono-tabular break-words">
              {lang === 'bn'
                ? `সম্পূর্ণ: ${formatNumber(metrics.evaluatedCount, 'bn')} / ${formatNumber(metrics.totalStudents, 'bn')} জন · আংশিক: ${formatNumber(metrics.partialEvaluatedCount, 'bn')} জন`
                : `Complete: ${metrics.evaluatedCount} / ${metrics.totalStudents} · Partial: ${metrics.partialEvaluatedCount}`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            {lang === 'bn' ? 'অ্যাডমিন দ্রুত নিয়ন্ত্রণ' : 'Admin Command Actions'}
          </span>
          <button
            type="button"
            onClick={onOpenAndroidGuide}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#092C44] hover:underline cursor-pointer"
          >
            <Smartphone className="w-3.5 h-3.5 text-[#136F46]" />
            <span>{lang === 'bn' ? 'মোবাইল অ্যাপ ও GitHub সিঙ্ক' : 'Mobile APK & GitHub Sync'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          <button
            type="button"
            onClick={onOpenFeesTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Banknote className="w-4 h-4 text-[#136F46] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'বেতন ও রসিদ' : 'Tuition & Fees'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenRoutineTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Clock className="w-4 h-4 text-[#092C44] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'ক্লাস রুটিন' : 'Class Routine'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenResultsTab()}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Award className="w-4 h-4 text-[#B45309] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'পরীক্ষা ও রেজাল্ট' : 'Exam Results'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenHolidaysTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <CalendarDays className="w-4 h-4 text-[#B45309] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'ছুটি ও নোটিশ' : 'Holidays & Notices'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenClassesTab}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <GraduationCap className="w-4 h-4 text-[#092C44] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'শ্রেণি ও রোল' : 'Classes & Rolls'}</span>
          </button>

          <button
            type="button"
            onClick={onOpenBatchPrevModal}
            className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
          >
            <Layers className="w-4 h-4 text-[#136F46] shrink-0" />
            <span className="truncate">{lang === 'bn' ? 'একসাথে রোল এন্ট্রি' : 'Batch Roster'}</span>
          </button>

          {onOpenAccountsTab && (
            <button
              type="button"
              onClick={onOpenAccountsTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <Scale className="w-4 h-4 text-[#136F46] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'আয়-ব্যয় হিসাব' : 'Income & Expense'}</span>
            </button>
          )}

          {onOpenReportsTab && (
            <button
              type="button"
              onClick={onOpenReportsTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <FileText className="w-4 h-4 text-[#092C44] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'রিপোর্ট ও বকেয়া' : 'Reports & Dues'}</span>
            </button>
          )}
        </div>
      </section>

      {/* 2-Column Operational Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-[#136F46] shrink-0" />
                  <span>{lang === 'bn' ? 'আর্থিক, ছুটি ও নোটিশ সারসংক্ষেপ' : 'Tuition, Holidays & Notices'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {todayWeekday === 'fri'
                    ? lang === 'bn'
                      ? 'আজ শুক্রবার — সাপ্তাহিক ছুটি'
                      : 'Friday — Weekly Off'
                    : activeHolidayToday
                      ? lang === 'bn'
                        ? `আজ ছুটি: ${activeHolidayToday.titleBn}`
                        : `Holiday Today: ${activeHolidayToday.titleEn}`
                      : lang === 'bn'
                        ? 'আজ মাদ্রাসা খোলা · সাপ্তাহিক ছুটি শুক্রবার'
                        : 'Madrasa Open Today · Friday Off'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenHolidaysTab}
                className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer shrink-0"
              >
                {lang === 'bn' ? 'ক্যালেন্ডার →' : 'Calendar →'}
              </button>
            </div>

            <div className="px-5 py-3.5 border-b border-slate-100 grid grid-cols-2 gap-3 text-xs bg-slate-50/50">
              <div>
                <p className="text-xs text-slate-500">
                  {lang === 'bn' ? `${currentMonthLabel} বেতন অগ্রগতি` : `${currentMonthLabel} Tuition`}
                </p>
                <p className="font-mono-tabular font-bold text-[#092C44] mt-0.5">
                  ৳{formatNumber(metrics.monthlyCollected, lang)}{' '}
                  <span className="font-normal text-slate-500">
                    / ৳{formatNumber(metrics.monthlyExpected, lang)}
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">
                  {lang === 'bn' ? 'আজকের নগদ আদায়' : "Today's Cash"}
                </p>
                <p className="font-mono-tabular font-bold text-[#136F46] mt-0.5">
                  ৳{formatNumber(metrics.todayCollectedTotal, lang)} (
                  {formatNumber(metrics.todayReceiptsCount, lang)}{' '}
                  {lang === 'bn' ? 'রসিদ' : 'rec'})
                </p>
              </div>
            </div>

            <div className="px-5 pt-3.5 pb-2">
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-xs font-bold text-slate-700">
                  {lang === 'bn' ? 'আসন্ন ছুটি' : 'Upcoming Holidays'}
                </h3>
                {nextHolidayDays !== null && nextHolidayDays > 0 && (
                  <span className="text-xs font-mono-tabular font-semibold text-[#136F46]">
                    {lang === 'bn'
                      ? `${formatNumber(nextHolidayDays, 'bn')} দিন পর`
                      : `In ${nextHolidayDays}d`}
                  </span>
                )}
              </div>
              {upcomingHolidays.length === 0 ? (
                <p className="py-2 text-xs text-slate-500">
                  {lang === 'bn' ? 'আসন্ন কোনো ছুটি নির্ধারিত নেই।' : 'No upcoming holidays.'}
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {upcomingHolidays.slice(0, 3).map((h) => (
                    <div key={h.id} className="py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-slate-800 truncate">
                        {lang === 'bn' ? h.titleBn : h.titleEn || h.titleBn}{' '}
                        <span className="text-xs text-slate-400">
                          · {HOLIDAY_CATEGORY_LABELS[h.category][lang]}
                        </span>
                      </span>
                      <span className="font-mono-tabular text-xs font-semibold text-[#092C44] shrink-0">
                        {h.startDate}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="px-5 py-3.5 border-t border-slate-100">
              <div className="flex items-center justify-between mb-1.5">
                <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Bell className="w-3.5 h-3.5 text-[#092C44]" />
                  <span>{lang === 'bn' ? 'সাম্প্রতিক নোটিশ' : 'Latest Notices'}</span>
                </h3>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'নোটিশ বোর্ড →' : 'Notice Board →'}
                </button>
              </div>
              {roleFilteredNotices.slice(0, 2).map((n) => (
                <div key={n.id} className="py-2 border-t border-slate-100 first:border-t-0 space-y-0.5">
                  <p className="text-xs font-bold text-slate-900">
                    {n.isPinned ? '📌 ' : ''}
                    {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                  </p>
                  <p className="text-xs text-slate-600 line-clamp-2">{n.bodyBn}</p>
                </div>
              ))}
              {roleFilteredNotices.length === 0 && (
                <p className="text-xs text-slate-500">
                  {lang === 'bn' ? 'কোনো নোটিশ প্রকাশিত হয়নি।' : 'No notices posted.'}
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
          <div>
            <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#136F46]" />
                  <span>{lang === 'bn' ? 'দৈনিক ক্লাস রুটিন' : 'Daily Class Schedule'}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {lang === 'bn'
                    ? `${formatNumber(dayTotalPeriodsCount, 'bn')}টি পিরিয়ড · ${formatNumber(dayActiveTeachersCount, 'bn')} জন শিক্ষক`
                    : `${dayTotalPeriodsCount} periods · ${dayActiveTeachersCount} teachers`}
                </p>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={routineDay}
                  onChange={(e) => setRoutineDay(e.target.value as WeekdayKey)}
                  className="min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => (
                    <option key={w.key} value={w.key}>
                      {lang === 'bn' ? w.bn : w.en}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer whitespace-nowrap"
                >
                  {lang === 'bn' ? 'পূর্ণ রুটিন →' : 'Full Routine →'}
                </button>
              </div>
            </div>

            {roleDayRoutines.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-xs text-slate-600">
                  {routines.length === 0
                    ? lang === 'bn'
                      ? 'ক্লাস রুটিন পাতা থেকে ১ ক্লিকেই আদর্শ আলিয়া রুটিন তৈরি করতে পারবেন।'
                      : 'Create your daily class routine in one click from Class Routine.'
                    : lang === 'bn'
                      ? 'নির্বাচিত দিনে কোনো ক্লাস নির্ধারিত নেই।'
                      : 'No classes scheduled on this day.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'রুটিন পরিচালনা করুন' : 'Manage Routine'}</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {roleDayRoutines.slice(0, 6).map((r) => {
                  const cls = classMap.get(r.classId);
                  return (
                    <div
                      key={r.id}
                      className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 truncate">
                          {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId} ·{' '}
                          <span className="font-normal text-slate-700">
                            {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                          </span>
                        </p>
                        <p className="text-xs text-[#092C44] font-medium truncate">
                          {r.teacherName} {r.room ? `(${r.room})` : ''}
                        </p>
                      </div>
                      <span className="font-mono-tabular text-xs font-semibold text-slate-600 shrink-0">
                        {r.startTime} – {r.endTime}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Department & Class Distribution Summary (Admin Executive View) */}
      <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
              <GraduationCap className="w-4 h-4 text-[#136F46]" />
              <span>
                {lang === 'bn'
                  ? 'বিভাগ ও শ্রেণিভিত্তিক শিক্ষার্থী অবস্থান'
                  : 'Department & Class Overview'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'প্লে থেকে দাখিল ১০ম শ্রেণি পর্যন্ত শ্রেণিভিত্তিক শিক্ষার্থীর সংখ্যা ও পরবর্তী রোল'
                : 'Verified class-wise student count and next roll from Play to Class 10'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenClassesTab}
            className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{lang === 'bn' ? 'শ্রেণি ও রোল ব্যবস্থাপনা' : 'Classes & Rolls'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 border-b border-slate-100">
          {levelGroups.map((lvl) => {
            const lvlClasses = sortedClasses.filter((c) => c.level === lvl);
            if (lvlClasses.length === 0) return null;
            let lvlPrev = 0;
            let lvlNew = 0;
            for (const c of lvlClasses) {
              const list = studentsByClass.get(c.id) || [];
              lvlPrev += list.filter((s) => s.studentType === 'existing').length;
              lvlNew += list.filter((s) => s.studentType !== 'existing').length;
            }
            const lvlTotal = lvlPrev + lvlNew;

            return (
              <button
                key={lvl}
                type="button"
                onClick={onOpenClassesTab}
                className="p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer space-y-1.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-[#092C44]">
                    {LEVEL_LABELS[lvl][lang]}
                  </span>
                  <span className="text-xs font-mono-tabular text-slate-500">
                    {formatNumber(lvlClasses.length, lang)}{' '}
                    {lang === 'bn' ? 'শ্রেণি' : 'classes'}
                  </span>
                </div>
                <p className="font-mono-tabular text-2xl font-bold text-slate-900">
                  {formatNumber(lvlTotal, lang)}{' '}
                  <span className="text-xs font-sans font-medium text-slate-500">
                    {lang === 'bn' ? 'জন শিক্ষার্থী' : 'students'}
                  </span>
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  {lang === 'bn'
                    ? `নিয়মিত ${formatNumber(lvlPrev, 'bn')} · নতুন ${formatNumber(lvlNew, 'bn')}`
                    : `Continuing ${lvlPrev} · New ${lvlNew}`}
                </p>
              </button>
            );
          })}
        </div>

        <div className="px-5 sm:px-6 py-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5">
            {sortedClasses.map((cls) => {
              const list = studentsByClass.get(cls.id) || [];
              const prevCount = list.filter((s) => s.studentType === 'existing').length;
              const newCount = list.filter((s) => s.studentType !== 'existing').length;
              const total = prevCount + newCount;
              const scaleMax = Math.max(cls.targetSeats || 40, total, 1);
              const prevPct = Math.round((prevCount / scaleMax) * 100);
              const newPct = Math.round((newCount / scaleMax) * 100);

              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => onSelectClassForStudents(cls.id, false)}
                  className="text-left py-1.5 group cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-xs mb-1">
                    <span className="font-semibold text-slate-800 group-hover:text-[#092C44] truncate">
                      {lang === 'bn' ? cls.nameBn : cls.nameEn}
                    </span>
                    <span className="font-mono-tabular text-xs font-bold text-slate-700 shrink-0">
                      {formatNumber(total, lang)} {lang === 'bn' ? 'জন' : ''}
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
                    {prevPct > 0 && (
                      <div
                        className="h-full bg-[#092C44]"
                        style={{ width: `${Math.min(100, prevPct)}%` }}
                      />
                    )}
                    {newPct > 0 && (
                      <div
                        className="h-full bg-[#136F46]"
                        style={{ width: `${Math.min(100 - prevPct, newPct)}%` }}
                      />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
