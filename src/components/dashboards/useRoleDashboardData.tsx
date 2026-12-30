// এই ফাইলটি সকল রোল ড্যাশবোর্ডের জন্য প্রয়োজনীয় হিসাব, মেট্রিক, রুটিন রাডার, বার্ষিক ফলাফল বোর্ড ও প্রিভিউ ব্যানার প্রস্তুত করে।
import { ArrowLeft, Eye } from 'lucide-react';
import { createDecemberResultCommandCard } from './DecemberResultCommandCard';
import { computeAnnualResultBoard, computeDashboardCoreMetrics } from './roleDashboardComputations';
import { useMemo, useState } from 'react';
import { sortActivityLogsNewestFirst } from '../../lib/activityLog';
import { summarizeOutstandingDues } from '../../lib/dues';
import { resolveCohortForClassYear } from '../../lib/promotionLifecycle';
import { isAssignedTeacherName } from '../../lib/v2/teacherTools';
import { getDualCalendarSnapshot, toLocalDateKey } from '../../lib/calendar';
import {
  buildRoutineConflictMap,
  getAcademicSeasonPhase,
  getPortalRoleMeta,
  getTodayWeekdayKey,
  isActiveStudent,
  resolveSiblingFeePlan,
} from '../../lib/i18n';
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
} from '../../types/madrasa';
import { MONTH_NAMES_BN, MONTH_NAMES_EN, type RoleDashboardProps } from "./shared";

export function useRoleDashboardData(props: RoleDashboardProps) {
  const {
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
  } = props;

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

  const activeStudents = useMemo(() => students.filter(isActiveStudent), [students]);

  // Scoped active students for Class Teacher vs full active roster
  const scopedStudents = useMemo(() => {
    if (portalRole === 'class_teacher' && effectiveEditableClassIds) {
      const set = new Set(effectiveEditableClassIds);
      return activeStudents.filter((s) => set.has(s.classId));
    }
    return activeStudents;
  }, [portalRole, effectiveEditableClassIds, activeStudents]);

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
  const metrics = useMemo(() => computeDashboardCoreMetrics({
    scopedStudents, sortedDocs, feePayments, currentMonthPeriodKey,
    sortedClasses, scopedClasses, examSubjects, todayKey, currentMonthPrefix,
    academicYear, todayDate, examResults, dailyLogs, todayCalDateKey: todayCal.dateKey,
    enrollmentHistory,
  }), [scopedStudents, sortedDocs, feePayments, currentMonthPeriodKey, sortedClasses, scopedClasses, examSubjects, todayKey, currentMonthPrefix, academicYear, todayDate, examResults, dailyLogs, todayCal.dateKey, enrollmentHistory]);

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
    for (const s of activeStudents) {
      map.get(s.classId)?.push(s);
    }
    return map;
  }, [sortedClasses, activeStudents]);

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

  const annualCohortByClass = useMemo(() => {
    const yearKey = academicYear || String(todayDate.getFullYear());
    const map = new Map<string, StudentAdmission[]>();
    for (const c of scopedClasses) {
      map.set(
        c.id,
        resolveCohortForClassYear({
          classId: c.id,
          academicYear: yearKey,
          students,
          enrollmentHistory,
        })
      );
    }
    return map;
  }, [scopedClasses, academicYear, todayDate, students, enrollmentHistory]);

  const annualResultBoard = useMemo(() => computeAnnualResultBoard({
    academicYear, todayDate, scopedClasses, studentsByClass: annualCohortByClass, subjectsByClass, examResults,
  }), [academicYear, todayDate, scopedClasses, annualCohortByClass, subjectsByClass, examResults]);

  const renderDecemberResultCommandCard = createDecemberResultCommandCard(
    lang,
    annualResultBoard,
    onOpenResultsTab,
    season
  );

  const previewBanner =
    isPreviewMode && onSwitchRolePreview ? (
      <div className="no-print rounded-xl bg-gradient-to-r from-[#04182B] via-[#092C44] to-[#0D553C] text-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 shadow-sm">
        <div className="flex items-center gap-2 text-xs min-w-0">
          <Eye className="w-4 h-4 text-[#F3C84C] shrink-0" />
          <span className="truncate font-semibold">
            {lang === 'bn'
              ? `প্রিভিউ মোড: ${roleMeta.label}`
              : `Preview Mode: ${roleMeta.label}`}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          {([
            { r: 'admin', bn: 'অ্যাডমিন', en: 'Admin' },
            { r: 'head_teacher', bn: 'প্রধান শিক্ষক', en: 'Head' },
            { r: 'class_teacher', bn: 'শ্রেণি শিক্ষক', en: 'Class' },
            { r: 'subject_teacher', bn: 'বিষয় শিক্ষক', en: 'Subject' },
            { r: 'moderator', bn: 'মডারেটর', en: 'Mod' },
            { r: 'guardian', bn: 'অভিভাবক', en: 'Guardian' },
            { r: 'viewer', bn: 'দর্শক', en: 'Viewer' },
          ] as const).map((item) => (
            <button
              key={item.r}
              type="button"
              onClick={() => onSwitchRolePreview(item.r)}
              className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                portalRole === item.r
                  ? 'bg-[#E5A913] text-[#092C44]'
                  : 'bg-white/10 text-white hover:bg-white/20'
              }`}
            >
              {item.r === 'admin' && <ArrowLeft className="w-3 h-3 inline mr-1" />}
              {lang === 'bn' ? item.bn : item.en}
            </button>
          ))}
        </div>
      </div>
    ) : null;

  return {
    sortedClasses, classMap, sortedDocs, todayDate, todayCal, todayKey,
    currentMonthPrefix, routineConflictCount, currentMonthNumKey, currentMonthPeriodKey,
    outstandingDues, totalRecordedDues, currentMonthLabel, todayWeekday, season, roleMeta,
    effectiveGuardianStudents, effectiveEditableClassIds,
    routineDay, setRoutineDay, teacherAllSchedule, setTeacherAllSchedule,
    selectedTeacherClassId, setSelectedTeacherClassId,
    selectedChildId, setSelectedChildId,
    showGuardianReportCard, setShowGuardianReportCard,
    activeChild, siblingPlan, scopedStudents, scopedClasses,
    activeHolidayToday, upcomingHolidays, nextHoliday, nextHolidayDays,
    roleFilteredNotices, metrics, classOrderMap, teacherMatchedRoutines,
    closedToday, closedTodayLabel, roleDayRoutines, dayTotalPeriodsCount, dayActiveTeachersCount,
    madrasaTitle, levelGroups, studentsByClass, routineConflictsMap,
    teacherLiveRadar, teacherRecentActivity, subjectsByClass, annualResultBoard,
    renderDecemberResultCommandCard, previewBanner,
    props,
  };
}

export type RoleDashboardCtx = ReturnType<typeof useRoleDashboardData>;

