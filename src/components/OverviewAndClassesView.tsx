import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Banknote,
  Bell,
  Calendar,
  CalendarDays,
  Clock,
  Edit3,
  FileWarning,
  GraduationCap,
  Layers,
  Pin,
  Plus,
  Smartphone,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import { getDualCalendarSnapshot, toLocalDateKey } from '../lib/calendar';
import {
  formatNumber,
  getClassCounts,
  getMissingDocs,
  getTodayWeekdayKey,
  HOLIDAY_CATEGORY_LABELS,
  LEVEL_LABELS,
  NOTICE_AUDIENCE_LABELS,
  UI_TEXT,
  WEEKDAY_OPTIONS,
} from '../lib/i18n';
import type {
  AcademicClass,
  ClassLevel,
  DailyLog,
  DocumentType,
  HolidayEntry,
  LangMode,
  NoticeEntry,
  RoutineEntry,
  StudentAdmission,
  WeekdayKey,
} from '../types/madrasa';

interface OverviewAndClassesViewProps {
  mode: 'overview' | 'classes';
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  dailyLogs: DailyLog[];
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  hijriOffsetDays: number;
  canEditClasses: boolean;
  editableClassIds: string[] | null;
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
  onOpenResultsTab: () => void;
  onQuickAddStudent: (classId?: string) => void;
  onUpdateClassCounts: (
    classId: string,
    targetSeats: number,
    previousCount: number
  ) => Promise<void>;
  onGeneratePreviousRolls: (cls: AcademicClass, count: number) => Promise<void>;
  onOpenAndroidGuide: () => void;
  onOpenFeesTab: () => void;
}

export function OverviewAndClassesView({
  mode,
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  classes,
  docTypes,
  students,
  dailyLogs,
  routines,
  holidays,
  notices,
  hijriOffsetDays,
  canEditClasses,
  editableClassIds,
  lang,
  onSelectClassForStudents,
  onOpenClassesTab,
  onOpenDailyLog,
  onOpenRoutineTab,
  onOpenHolidaysTab,
  onOpenResultsTab,
  onQuickAddStudent,
  onUpdateClassCounts,
  onGeneratePreviousRolls,
  onOpenAndroidGuide,
  onOpenFeesTab,
}: OverviewAndClassesViewProps) {
  const t = UI_TEXT[lang];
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

  const todayCal = useMemo(
    () => getDualCalendarSnapshot(new Date(), hijriOffsetDays),
    [hijriOffsetDays]
  );

  const todayKey = toLocalDateKey(new Date());
  const todayWeekday = getTodayWeekdayKey(new Date());
  const [routinePreviewDay, setRoutinePreviewDay] = useState<WeekdayKey>(
    todayWeekday === 'fri' ? 'sat' : todayWeekday
  );
  const [routineClassFilter, setRoutineClassFilter] = useState<string>('all');

  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [prevDraft, setPrevDraft] = useState<string>('');
  const [savingClassEdit, setSavingClassEdit] = useState<boolean>(false);
  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [batchClassId, setBatchClassId] = useState<string>(classes[0]?.id || 'play');
  const [batchCountInput, setBatchCountInput] = useState<string>('20');
  const [generatingBatch, setGeneratingBatch] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const studentsByClass = useMemo(() => {
    const map = new Map<string, StudentAdmission[]>();
    for (const c of sortedClasses) map.set(c.id, []);
    for (const s of students) {
      const list = map.get(s.classId);
      if (list) list.push(s);
    }
    return map;
  }, [sortedClasses, students]);

  const summary = useMemo(() => {
    let totalPrevious = 0;
    let totalNew = 0;
    for (const c of sortedClasses) {
      const counts = getClassCounts(c, studentsByClass.get(c.id) || []);
      totalPrevious += counts.previousCount;
      totalNew += counts.newAdmittedCount;
    }
    const totalStudents = totalPrevious + totalNew;

    let docsCompleteCount = 0;
    let docsIncompleteCount = 0;
    for (const s of students) {
      if (s.studentType === 'existing') continue;
      const { missingRequired } = getMissingDocs(s, sortedDocs);
      if (missingRequired.length === 0) docsCompleteCount += 1;
      else docsIncompleteCount += 1;
    }

    const todayLogsCount = dailyLogs.filter((l) => l.dateKey === todayCal.dateKey).length;

    return {
      totalStudents,
      totalPrevious,
      totalNew,
      docsCompleteCount,
      docsIncompleteCount,
      todayLogsCount,
    };
  }, [sortedClasses, studentsByClass, students, sortedDocs, dailyLogs, todayCal.dateKey]);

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

  const nextHoliday = useMemo(() => {
    if (activeHolidayToday) return activeHolidayToday;
    return upcomingHolidays[0] || null;
  }, [activeHolidayToday, upcomingHolidays]);

  const nextHolidayDaysAway = useMemo(() => {
    if (!nextHoliday) return null;
    if (todayKey >= nextHoliday.startDate && todayKey <= nextHoliday.endDate) return 0;
    const a = new Date(`${todayKey}T12:00:00`).getTime();
    const b = new Date(`${nextHoliday.startDate}T12:00:00`).getTime();
    return Math.max(0, Math.round((b - a) / 86400000));
  }, [nextHoliday, todayKey]);

  const dayRoutines = useMemo(() => {
    const classOrder = new Map(sortedClasses.map((c) => [c.id, c.order]));
    return routines
      .filter((r) => r.dayOfWeek === routinePreviewDay)
      .filter((r) => routineClassFilter === 'all' || r.classId === routineClassFilter)
      .sort((a, b) => {
        if (a.periodOrder !== b.periodOrder) return a.periodOrder - b.periodOrder;
        return (classOrder.get(a.classId) ?? 99) - (classOrder.get(b.classId) ?? 99);
      });
  }, [routines, routinePreviewDay, routineClassFilter, sortedClasses]);

  const todayTeachersCount = useMemo(() => {
    const set = new Set<string>();
    for (const r of routines) {
      if (r.dayOfWeek === routinePreviewDay && r.teacherName.trim()) {
        set.add(r.teacherName.trim());
      }
    }
    return set.size;
  }, [routines, routinePreviewDay]);

  const topNotices = useMemo(() => {
    return [...notices]
      .sort((a, b) => {
        if (a.isPinned !== b.isPinned) return a.isPinned ? -1 : 1;
        return b.dateKey.localeCompare(a.dateKey);
      })
      .slice(0, 3);
  }, [notices]);

  const levelGroups: ClassLevel[] = ['pre_primary', 'ebtedayee', 'dakhil'];

  const handleSaveClassEdit = async (cls: AcademicClass) => {
    const pVal = Math.max(0, parseInt(prevDraft, 10) || 0);
    setSavingClassEdit(true);
    setActionError(null);
    try {
      await onUpdateClassCounts(cls.id, cls.targetSeats ?? 0, pVal);
      setEditingClassId(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'তথ্য সংরক্ষণ করা যায়নি'
            : 'Failed to save class count'
      );
    } finally {
      setSavingClassEdit(false);
    }
  };

  const handleBatchGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = sortedClasses.find((c) => c.id === batchClassId);
    if (!cls) return;
    const count = Math.max(1, parseInt(batchCountInput, 10) || 20);
    setGeneratingBatch(true);
    setActionError(null);
    try {
      await onUpdateClassCounts(cls.id, cls.targetSeats ?? 0, count);
      await onGeneratePreviousRolls(cls, count);
      setBatchModalOpen(false);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Failed to batch generate records');
    } finally {
      setGeneratingBatch(false);
    }
  };

  const canModifyClass = (classId: string) =>
    !editableClassIds || editableClassIds.includes(classId);

  return (
    <div className="space-y-6">
      {/* Executive Madrasa Hero Banner (Overview Only — Official Madrasa Management Focus) */}
      {mode === 'overview' && (
        <section className="bg-gradient-to-br from-[#0B2545] via-[#102E54] to-[#174175] text-white rounded-2xl p-5 sm:p-7 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
              alt={madrasaNameEn}
              referrerPolicy="no-referrer"
              className="w-14 h-14 sm:w-16 sm:h-16 object-contain shrink-0 bg-white/10 p-2 rounded-xl border border-white/15"
            />
            <div className="min-w-0">
              <h1 className="font-display text-lg sm:text-2xl font-bold leading-snug">
                {lang === 'bn' ? madrasaNameBn : madrasaNameEn}
              </h1>
              <p className="text-xs sm:text-sm text-slate-200 mt-1">
                {lang === 'bn'
                  ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')} · পূর্ণাঙ্গ অফিস, রুটিন, ছুটি ও শিক্ষার্থী ব্যবস্থাপনা`
                  : `Session ${academicYear} · Complete Madrasa Operations, Routine & Administration`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenRoutineTab}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#0B2545] bg-amber-400 rounded-xl hover:bg-amber-300 transition-colors cursor-pointer shadow-sm whitespace-nowrap"
            >
              <Calendar className="w-4 h-4" />
              <span>{lang === 'bn' ? 'রুটিন ও শিক্ষক' : 'Routine & Teachers'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenHolidaysTab}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 border border-white/20 rounded-xl hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <CalendarDays className="w-4 h-4 text-amber-300" />
              <span>{lang === 'bn' ? 'সরকারি ছুটি ও নোটিশ' : 'Holidays & Notices'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenFeesTab}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 border border-white/20 rounded-xl hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Banknote className="w-4 h-4 text-emerald-300" />
              <span>{lang === 'bn' ? 'বেতন ও পরীক্ষা ফি' : 'Tuition & Fees'}</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickAddStudent()}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 border border-white/20 rounded-xl hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="w-4 h-4" />
              <span>{t.newAdmission}</span>
            </button>
            <button
              type="button"
              onClick={onOpenAndroidGuide}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 border border-white/20 rounded-xl hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Smartphone className="w-4 h-4 text-amber-300" />
              <span>{lang === 'bn' ? 'অ্যান্ড্রয়েড অ্যাপ / APK' : 'Android App'}</span>
            </button>
          </div>
        </section>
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

      {/* Official KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={onOpenRoutineTab}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              {lang === 'bn' ? 'আজকের ক্লাস ও শিক্ষক' : "Today's Classes"}
            </p>
            <div className="p-2 bg-slate-100 text-[#0B2545] rounded-lg shrink-0">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-[#0B2545]">
            {todayWeekday === 'fri' || activeHolidayToday
              ? lang === 'bn'
                ? 'বন্ধ'
                : 'Off'
              : formatNumber(dayRoutines.length, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-slate-600 truncate tabular-nums">
            {todayWeekday === 'fri'
              ? lang === 'bn'
                ? 'শুক্রবার সাপ্তাহিক ছুটি'
                : 'Friday Weekend'
              : activeHolidayToday
                ? lang === 'bn'
                  ? activeHolidayToday.titleBn
                  : activeHolidayToday.titleEn
                : lang === 'bn'
                  ? `${formatNumber(todayTeachersCount, 'bn')} জন শিক্ষকের ক্লাস`
                  : `${todayTeachersCount} teachers scheduled`}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenHolidaysTab}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              {lang === 'bn' ? 'সরকারি ও মাদ্রাসা ছুটি' : 'Next Holiday'}
            </p>
            <div className="p-2 bg-amber-50 text-amber-700 rounded-lg shrink-0">
              <CalendarDays className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            {nextHolidayDaysAway !== null
              ? nextHolidayDaysAway === 0
                ? lang === 'bn'
                  ? 'আজ'
                  : 'Today'
                : `${formatNumber(nextHolidayDaysAway, lang)}${lang === 'bn' ? ' দিন' : 'd'}`
              : formatNumber(holidays.length, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-amber-800 truncate">
            {nextHoliday
              ? lang === 'bn'
                ? nextHoliday.titleBn
                : nextHoliday.titleEn
              : lang === 'bn'
                ? 'ছুটির তালিকা সেট করুন'
                : 'Set holiday calendar'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', false)}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">{t.totalStudents}</p>
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            {formatNumber(summary.totalStudents, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-slate-600 tabular-nums">
            {lang === 'bn'
              ? `পূর্ববর্তী ${formatNumber(summary.totalPrevious, 'bn')} · নতুন ${formatNumber(summary.totalNew, 'bn')}`
              : `Prev ${summary.totalPrevious} · New ${summary.totalNew}`}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenDailyLog}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">
              {lang === 'bn' ? 'আজকের দৈনিক হিসাব' : "Today's Activity"}
            </p>
            <div className="p-2 bg-slate-100 text-[#0B2545] rounded-lg shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            {formatNumber(summary.todayLogsCount, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-[#0B2545] font-medium truncate">
            {lang === 'bn' ? todayCal.hijri.fullBn : todayCal.hijri.fullEn}
          </p>
        </button>
      </section>

      {/* OVERVIEW PAGE: Live Daily Routine + Holidays & Notice Board + Department Summary */}
      {mode === 'overview' && (
        <>
          {/* 1. Today's Live Routine & Teacher Schedule */}
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#0B2545]" />
                  <span>
                    {lang === 'bn'
                      ? 'দৈনিক ক্লাস রুটিন ও শিক্ষক সময়সূচি'
                      : 'Daily Class Routine & Teacher Schedule'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'কোন শিক্ষক কোন শ্রেণিতে কখন ক্লাস নিবেন তা তাৎক্ষণিক দেখুন'
                    : 'Live view of which teacher teaches which class and time'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={routinePreviewDay}
                  onChange={(e) => setRoutinePreviewDay(e.target.value as WeekdayKey)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {WEEKDAY_OPTIONS.filter((w) => !w.isWeekend).map((w) => (
                    <option key={w.key} value={w.key}>
                      {lang === 'bn' ? w.bn : w.en}
                      {w.key === todayWeekday ? (lang === 'bn' ? ' (আজ)' : ' (Today)') : ''}
                    </option>
                  ))}
                </select>
                <select
                  value={routineClassFilter}
                  onChange={(e) => setRoutineClassFilter(e.target.value)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="all">{t.allClasses}</option>
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'রুটিন পরিচালনা' : 'Manage Routine'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {activeHolidayToday && (
              <div className="px-5 sm:px-6 py-3 bg-amber-50 border-b border-amber-200 text-xs text-amber-900 font-medium">
                {lang === 'bn'
                  ? `বিশেষ ঘোষণা: আজ "${activeHolidayToday.titleBn}" উপলক্ষে মাদ্রাসা বন্ধ রয়েছে।`
                  : `Holiday Notice: Madrasa is closed today for ${activeHolidayToday.titleEn}.`}
              </div>
            )}

            {dayRoutines.length === 0 ? (
              <div className="p-8 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-800">
                  {routines.length === 0
                    ? lang === 'bn'
                      ? 'এখনো কোনো ক্লাস রুটিন যুক্ত করা হয়নি'
                      : 'No class routine added yet'
                    : lang === 'bn'
                      ? 'এই দিন বা শ্রেণিতে কোনো পিরিয়ড নির্ধারিত নেই'
                      : 'No periods scheduled for this selection'}
                </p>
                <p className="text-xs text-slate-500">
                  {lang === 'bn'
                    ? 'রুটিন ও শিক্ষক পাতা থেকে ১ ক্লিকেই আদর্শ আলিয়া রুটিন লোড করতে বা শিক্ষকের সময়সূচি সাজাতে পারবেন।'
                    : 'Open Routine & Teachers to load a default timetable or assign teachers to periods.'}
                </p>
                <button
                  type="button"
                  onClick={onOpenRoutineTab}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'রুটিন তৈরি করুন' : 'Create Routine'}</span>
                </button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'সময়' : 'Time'}</th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'বিষয় / কিতাব' : 'Subject'}</th>
                      <th className="py-2.5 px-3">{lang === 'bn' ? 'শিক্ষকের নাম' : 'Teacher'}</th>
                      <th className="py-2.5 pr-6 pl-3">{lang === 'bn' ? 'কক্ষ' : 'Room'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dayRoutines.slice(0, 10).map((r) => {
                      const cls = classMap.get(r.classId);
                      return (
                        <tr key={r.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pl-6 pr-3 font-mono-tabular font-semibold text-slate-700 whitespace-nowrap">
                            {r.startTime} – {r.endTime}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                            {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">
                            {lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-[#0B2545]">
                            {r.teacherName}
                          </td>
                          <td className="py-2.5 pr-6 pl-3 text-slate-500 whitespace-nowrap">
                            {r.room || '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {dayRoutines.length > 10 && (
                  <div className="px-6 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs">
                    <span className="text-slate-500 tabular-nums">
                      {lang === 'bn'
                        ? `আরো ${formatNumber(dayRoutines.length - 10, 'bn')}টি ক্লাস রয়েছে`
                        : `${dayRoutines.length - 10} more slots`}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenRoutineTab}
                      className="font-semibold text-[#0B2545] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'সবগুলো দেখুন →' : 'View all →'}
                    </button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* 2. Holidays Calendar + Official Notice Board & Quick Action Buttons */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Upcoming Holidays */}
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CalendarDays className="w-4 h-4 text-[#0B2545]" />
                  <span>
                    {lang === 'bn' ? 'আসন্ন সরকারি ও মাদ্রাসা ছুটি' : 'Upcoming Official Holidays'}
                  </span>
                </h2>
                <button
                  type="button"
                  onClick={onOpenHolidaysTab}
                  className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                >
                  {lang === 'bn' ? 'সব ছুটি →' : 'Full Calendar →'}
                </button>
              </div>

              {upcomingHolidays.length === 0 ? (
                <div className="p-6 text-center space-y-3 flex-1 flex flex-col items-center justify-center">
                  <p className="text-xs text-slate-600">
                    {lang === 'bn'
                      ? 'সরকারি ও ইসলামী ছুটির তালিকা এখনো লোড করা হয়নি।'
                      : 'No upcoming holidays loaded yet.'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenHolidaysTab}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B2545] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer"
                  >
                    <span>
                      {lang === 'bn' ? '২০২৬ ছুটির তালিকা দেখুন / লোড করুন' : 'Open Holiday Calendar'}
                    </span>
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {upcomingHolidays.slice(0, 4).map((h) => (
                    <div key={h.id} className="px-5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {lang === 'bn' ? h.titleBn : h.titleEn || h.titleBn}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {HOLIDAY_CATEGORY_LABELS[h.category][lang]}
                        </p>
                      </div>
                      <span className="text-xs font-mono-tabular font-semibold text-[#0B2545] shrink-0">
                        {h.startDate}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Notice Board & Office Action Buttons */}
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col justify-between">
              <div>
                <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#0B2545]" />
                    <span>{lang === 'bn' ? 'অফিসিয়াল নোটিশ বোর্ড' : 'Official Notice Board'}</span>
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenHolidaysTab}
                    className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                  >
                    {lang === 'bn' ? 'নোটিশ লিখুন →' : 'Manage →'}
                  </button>
                </div>

                {topNotices.length === 0 ? (
                  <div className="p-5 text-xs text-slate-500">
                    {lang === 'bn'
                      ? 'কোনো নোটিশ প্রকাশিত হয়নি। শিক্ষক বা অভিভাবকদের জরুরি বার্তা দিতে "নোটিশ লিখুন" চাপুন।'
                      : 'No notices posted yet. Publish announcements for teachers and guardians.'}
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {topNotices.map((n) => (
                      <div key={n.id} className="px-5 py-3 space-y-0.5">
                        <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                          {n.isPinned && <Pin className="w-3 h-3 text-amber-700 shrink-0" />}
                          <span className="font-mono-tabular">{n.dateKey}</span>
                          <span>·</span>
                          <span className="text-[#0B2545] font-medium">
                            {NOTICE_AUDIENCE_LABELS[n.audience][lang]}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900">
                          {lang === 'bn' ? n.titleBn : n.titleEn || n.titleBn}
                        </p>
                        <p className="text-[11px] text-slate-600 line-clamp-2">{n.bodyBn}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Compact Secondary Shortcuts: Admissions, Missing Docs, Previous Rolls, Results */}
              <div className="px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => onQuickAddStudent()}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>{t.newAdmission}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onSelectClassForStudents('all', true)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <FileWarning className="w-3.5 h-3.5 text-amber-700" />
                  <span>
                    {lang === 'bn'
                      ? `বাকি ডকুমেন্ট (${formatNumber(summary.docsIncompleteCount, 'bn')})`
                      : `Missing Docs (${summary.docsIncompleteCount})`}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(true)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'পূর্ববর্তী রোল' : 'Prev Rolls'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenResultsTab}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5 text-[#0B2545]" />
                  <span>{lang === 'bn' ? 'পরীক্ষার রেজাল্ট' : 'Results'}</span>
                </button>
              </div>
            </section>
          </div>

          {/* 3. Department & Class Summary */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#0B2545]" />
                  <span>
                    {lang === 'bn'
                      ? 'বিভাগ ও শ্রেণিভিত্তিক শিক্ষার্থী সারসংক্ষেপ'
                      : 'Department & Class Summary'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'প্রাক-প্রাথমিক, ইবতেদায়ী ও দাখিল স্তরের শ্রেণি, শিক্ষার্থী ও রোল সংখ্যা'
                    : 'Pre-Primary, Ebtedayee, and Dakhil enrollment across classes'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenClassesTab}
                className="min-h-[40px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#0B2545] bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {lang === 'bn'
                    ? 'শ্রেণি ও রোল তালিকা দেখুন'
                    : 'Open Class & Roll Roster'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {levelGroups.map((lvl) => {
                const levelClasses = sortedClasses.filter((c) => c.level === lvl);
                if (levelClasses.length === 0) return null;
                const lvlPrev = levelClasses.reduce(
                  (acc, c) =>
                    acc + getClassCounts(c, studentsByClass.get(c.id) || []).previousCount,
                  0
                );
                const lvlNew = levelClasses.reduce(
                  (acc, c) =>
                    acc + getClassCounts(c, studentsByClass.get(c.id) || []).newAdmittedCount,
                  0
                );
                const lvlTotal = lvlPrev + lvlNew;

                return (
                  <button
                    key={lvl}
                    type="button"
                    onClick={onOpenClassesTab}
                    className="text-left bg-slate-50/70 border border-slate-200 rounded-xl p-4 hover:border-[#0B2545] hover:bg-white transition-all cursor-pointer space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#0B2545]">
                        {LEVEL_LABELS[lvl][lang]}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-slate-500">
                        {formatNumber(levelClasses.length, lang)}{' '}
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
                        ? `পূর্ববর্তী ${formatNumber(lvlPrev, 'bn')} · নতুন ${formatNumber(lvlNew, 'bn')}`
                        : `Previous ${lvlPrev} · New ${lvlNew}`}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>
        </>
      )}

      {/* DEDICATED CLASSES OPTION PAGE (mode === 'classes') */}
      {mode === 'classes' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-4 h-4 text-[#0B2545]" />
                <span>
                  {lang === 'bn'
                    ? 'শ্রেণিভিত্তিক শিক্ষার্থী, পূর্ববর্তী সংখ্যা ও পরবর্তী রোল'
                    : 'Class-wise Students, Previous Count & Next Roll'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'পূর্ববর্তী শিক্ষার্থীর রোল তৈরি ও বিস্তারিত নাম/তথ্য এন্ট্রি করতে "ব্যাচ ও পূর্ববর্তী" বাটন ব্যবহার করুন।'
                  : 'Use "Batch & Previous" to generate continuing student rosters and edit details.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setBatchModalOpen(true)}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'ব্যাচ ও পূর্ববর্তী' : 'Batch & Previous'}</span>
              </button>
              <button
                type="button"
                onClick={() => onQuickAddStudent()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.newAdmission}</span>
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {levelGroups.map((lvl) => {
              const levelClasses = sortedClasses.filter((c) => c.level === lvl);
              if (levelClasses.length === 0) return null;
              const lvlPrev = levelClasses.reduce(
                (acc, c) =>
                  acc + getClassCounts(c, studentsByClass.get(c.id) || []).previousCount,
                0
              );
              const lvlNew = levelClasses.reduce(
                (acc, c) =>
                  acc + getClassCounts(c, studentsByClass.get(c.id) || []).newAdmittedCount,
                0
              );
              const lvlTotal = lvlPrev + lvlNew;

              return (
                <div key={lvl}>
                  <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      {LEVEL_LABELS[lvl][lang]}
                    </span>
                    <span className="font-mono-tabular text-slate-600">
                      {lang === 'bn'
                        ? `মোট ${formatNumber(lvlTotal, 'bn')} জন · পূর্ববর্তী ${formatNumber(lvlPrev, 'bn')} · নতুন ${formatNumber(lvlNew, 'bn')}`
                        : `Total ${lvlTotal} · Prev ${lvlPrev} · New ${lvlNew}`}
                    </span>
                  </div>

                  {/* Mobile Card Layout (Prevents horizontal table clipping on phones) */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {levelClasses.map((cls) => {
                      const classStudents = studentsByClass.get(cls.id) || [];
                      const counts = getClassCounts(cls, classStudents);
                      const isEditing = editingClassId === cls.id;

                      return (
                        <div key={cls.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectClassForStudents(cls.id, false)}
                              className="text-left text-sm font-bold text-slate-900 hover:text-[#0B2545] cursor-pointer"
                            >
                              {lang === 'bn' ? cls.nameBn : cls.nameEn}
                            </button>
                            <span className="font-mono-tabular text-xs font-bold text-emerald-700 shrink-0">
                              {lang === 'bn' ? 'পরবর্তী রোল' : 'Next Roll'}:{' '}
                              {formatNumber(counts.nextRoll, lang)}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-center">
                            <div>
                              <p className="text-[10px] text-slate-500">{t.previousStudents}</p>
                              {isEditing ? (
                                <input
                                  type="number"
                                  min={0}
                                  max={1000}
                                  value={prevDraft}
                                  onChange={(e) => setPrevDraft(e.target.value)}
                                  className="mt-1 w-full px-1.5 py-1 text-xs font-mono-tabular text-center bg-white border border-slate-300 rounded"
                                />
                              ) : (
                                <p className="font-mono-tabular text-sm font-semibold text-slate-800 mt-0.5">
                                  {formatNumber(counts.previousCount, lang)}
                                </p>
                              )}
                            </div>
                            <div>
                              <p className="text-[10px] text-slate-500">{t.newAdmitted}</p>
                              <p className="font-mono-tabular text-sm font-semibold text-[#0B2545] mt-0.5">
                                {formatNumber(counts.newAdmittedCount, lang)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-slate-500">{t.totalStudents}</p>
                              <p className="font-mono-tabular text-sm font-bold text-slate-900 mt-0.5">
                                {formatNumber(counts.totalStudents, lang)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            <div className="flex items-center gap-2">
                              {canEditClasses &&
                                (isEditing ? (
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={savingClassEdit}
                                      onClick={() => void handleSaveClassEdit(cls)}
                                      className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2545] rounded-lg disabled:opacity-60 cursor-pointer"
                                    >
                                      {savingClassEdit ? '...' : lang === 'bn' ? 'সেভ' : 'Save'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingClassId(null)}
                                      className="px-2.5 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                                    >
                                      {t.cancel}
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingClassId(cls.id);
                                      setPrevDraft(String(cls.previousCount ?? 0));
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                                  >
                                    <Edit3 className="w-3 h-3" />
                                    <span>{lang === 'bn' ? 'পূর্ববর্তী' : 'Edit Prev'}</span>
                                  </button>
                                ))}
                            </div>

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => onSelectClassForStudents(cls.id, false)}
                                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                              >
                                {lang === 'bn' ? 'তালিকা' : 'List'}
                              </button>
                              {canModifyClass(cls.id) && (
                                <button
                                  type="button"
                                  onClick={() => onQuickAddStudent(cls.id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
                                >
                                  {lang === 'bn' ? '+ ভর্তি' : '+ Admit'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop & Tablet Clean Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                          <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                          <th className="py-2.5 px-3 text-right">{t.previousStudents}</th>
                          <th className="py-2.5 px-3 text-right">{t.newAdmitted}</th>
                          <th className="py-2.5 px-3 text-right">{t.totalStudents}</th>
                          <th className="py-2.5 px-3 text-right">{t.nextRollLabel}</th>
                          <th className="py-2.5 pl-3 pr-6 text-right">{t.colActions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {levelClasses.map((cls) => {
                          const classStudents = studentsByClass.get(cls.id) || [];
                          const counts = getClassCounts(cls, classStudents);
                          const isEditing = editingClassId === cls.id;

                          return (
                            <tr key={cls.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 pl-6 pr-3 font-semibold text-slate-900">
                                <button
                                  type="button"
                                  onClick={() => onSelectClassForStudents(cls.id, false)}
                                  className="text-left hover:text-[#0B2545] hover:underline cursor-pointer"
                                >
                                  {lang === 'bn' ? cls.nameBn : cls.nameEn}
                                </button>
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-700">
                                {isEditing ? (
                                  <div className="inline-flex items-center gap-1 justify-end">
                                    <input
                                      type="number"
                                      min={0}
                                      max={1000}
                                      value={prevDraft}
                                      onChange={(e) => setPrevDraft(e.target.value)}
                                      className="w-16 px-2 py-1 text-xs text-right border border-slate-300 rounded"
                                    />
                                    <button
                                      type="button"
                                      disabled={savingClassEdit}
                                      onClick={() => void handleSaveClassEdit(cls)}
                                      className="px-2 py-1 text-[11px] font-semibold text-white bg-[#0B2545] rounded disabled:opacity-60 cursor-pointer"
                                    >
                                      {savingClassEdit ? '...' : lang === 'bn' ? 'সেভ' : 'Save'}
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setEditingClassId(null)}
                                      className="px-2 py-1 text-[11px] text-slate-600 border border-slate-200 rounded cursor-pointer"
                                    >
                                      ×
                                    </button>
                                  </div>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5">
                                    <span>{formatNumber(counts.previousCount, lang)}</span>
                                    {canEditClasses && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setEditingClassId(cls.id);
                                          setPrevDraft(String(cls.previousCount ?? 0));
                                        }}
                                        className="p-1 text-slate-400 hover:text-[#0B2545] rounded cursor-pointer"
                                        title={
                                          lang === 'bn'
                                            ? 'পূর্ববর্তী সংখ্যা এডিট করুন'
                                            : 'Edit previous count'
                                        }
                                      >
                                        <Edit3 className="w-3 h-3" />
                                      </button>
                                    )}
                                  </span>
                                )}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#0B2545]">
                                {formatNumber(counts.newAdmittedCount, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                                {formatNumber(counts.totalStudents, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-emerald-700 whitespace-nowrap">
                                {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(counts.nextRoll, lang)}
                              </td>

                              <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() => onSelectClassForStudents(cls.id, false)}
                                    className="text-xs font-medium text-slate-600 hover:text-[#0B2545] cursor-pointer"
                                  >
                                    {lang === 'bn' ? 'তালিকা' : 'List'}
                                  </button>
                                  {canModifyClass(cls.id) && (
                                    <button
                                      type="button"
                                      onClick={() => onQuickAddStudent(cls.id)}
                                      className="text-xs font-semibold text-[#0B2545] hover:underline cursor-pointer"
                                    >
                                      {lang === 'bn' ? '+ ভর্তি' : '+ Admit'}
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Batch Operations Modal */}
      {batchModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-xl border border-slate-200">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <Layers className="w-5 h-5 text-[#0B2545]" />
                <h3 className="font-display font-bold text-sm text-slate-900">
                  {lang === 'bn'
                    ? 'ব্যাচ অপারেশনস ও পূর্ববর্তী রোল ম্যানেজমেন্ট'
                    : 'Batch Operations & Previous Roster'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <p className="text-xs text-slate-600 mb-4 leading-relaxed">
              {lang === 'bn'
                ? 'শ্রেণি নির্বাচন করে পূর্ববর্তী শিক্ষার্থীর মোট সংখ্যা দিন। সিস্টেমে তাদের রোল তৈরি হয়ে যাবে এবং আপনি পরবর্তীতে শিক্ষার্থীর প্রোফাইলে গিয়ে নাম, পিতা-মাতার নাম, বিষয় ও ঠিকানা যুক্ত করতে পারবেন।'
                : 'Select class and previous student count to generate roster records. You can then edit individual details.'}
            </p>

            <form onSubmit={handleBatchGenerate} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn' ? 'শ্রেণি নির্বাচন করুন' : 'Select Class'}
                </label>
                <select
                  value={batchClassId}
                  onChange={(e) => setBatchClassId(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2545]"
                >
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  {lang === 'bn'
                    ? 'পূর্ববর্তী শিক্ষার্থীর সংখ্যা (যেমন: ২০)'
                    : 'Total Previous Students Count'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={200}
                  value={batchCountInput}
                  onChange={(e) => setBatchCountInput(e.target.value)}
                  className="w-full min-h-[40px] px-3 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#0B2545]"
                />
              </div>

              <div className="flex items-center gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(false)}
                  className="flex-1 min-h-[40px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={generatingBatch}
                  className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {generatingBatch
                      ? lang === 'bn'
                        ? 'তৈরি হচ্ছে...'
                        : 'Generating...'
                      : lang === 'bn'
                        ? 'রোল জেনারেট করুন'
                        : 'Generate Roster'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
