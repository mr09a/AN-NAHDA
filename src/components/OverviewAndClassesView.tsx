import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Award,
  Banknote,
  Bell,
  CalendarDays,
  CheckCircle2,
  Clock,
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
  GUARDIAN_RELATION_OPTIONS,
  HOLIDAY_CATEGORY_LABELS,
  LEVEL_LABELS,
  NOTICE_AUDIENCE_LABELS,
  toLatinDigits,
  UI_TEXT,
  WEEKDAY_OPTIONS,
} from '../lib/i18n';
import type { BatchExistingStudentInput } from '../lib/workspaceService';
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
  onSaveBatchExistingStudents: (
    cls: AcademicClass,
    rows: BatchExistingStudentInput[]
  ) => Promise<number>;
  onOpenAndroidGuide: () => void;
  onOpenFeesTab: () => void;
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

function createEmptyBatchRow(roll: number): BatchExistingStudentInput {
  return {
    classRoll: roll,
    nameBn: '',
    fatherName: '',
    motherName: '',
    birthDate: '',
    guardianName: '',
    guardianRelation: 'পিতা',
    guardianPhone: '',
    address: '',
  };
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
  onSaveBatchExistingStudents,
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

  const todayDate = useMemo(() => new Date(), []);
  const todayCal = useMemo(
    () => getDualCalendarSnapshot(todayDate, hijriOffsetDays),
    [todayDate, hijriOffsetDays]
  );
  const todayKey = toLocalDateKey(todayDate);
  const currentMonthPrefix = todayKey.slice(0, 7);
  const currentMonthLabel =
    lang === 'bn'
      ? MONTH_NAMES_BN[todayDate.getMonth()] || ''
      : MONTH_NAMES_EN[todayDate.getMonth()] || '';
  const todayWeekday = getTodayWeekdayKey(todayDate);

  const [routinePreviewDay, setRoutinePreviewDay] = useState<WeekdayKey>(
    todayWeekday === 'fri' ? 'sat' : todayWeekday
  );

  // Batch continuing student modal state (requires complete info for every row)
  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [batchClassId, setBatchClassId] = useState<string>(classes[0]?.id || 'play');
  const [batchCountInput, setBatchCountInput] = useState<string>('5');
  const [batchRows, setBatchRows] = useState<BatchExistingStudentInput[]>([]);
  const [generatingBatch, setGeneratingBatch] = useState<boolean>(false);
  const [batchError, setBatchError] = useState<string | null>(null);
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

  const currentMonthHolidays = useMemo(
    () =>
      [...holidays]
        .filter(
          (h) =>
            h.startDate.startsWith(currentMonthPrefix) ||
            h.endDate.startsWith(currentMonthPrefix)
        )
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [holidays, currentMonthPrefix]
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
      .sort((a, b) => {
        if (a.periodOrder !== b.periodOrder) return a.periodOrder - b.periodOrder;
        return (classOrder.get(a.classId) ?? 99) - (classOrder.get(b.classId) ?? 99);
      });
  }, [routines, routinePreviewDay, sortedClasses]);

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
      .slice(0, 2);
  }, [notices]);

  const levelGroups: ClassLevel[] = ['pre_primary', 'ebtedayee', 'dakhil'];

  const canModifyClass = (classId: string) =>
    !editableClassIds || editableClassIds.includes(classId);

  const buildRowsForClass = (clsId: string, desiredCount: number) => {
    const cls = classMap.get(clsId);
    const inClass = studentsByClass.get(clsId) || [];
    const startRoll = getClassCounts(
      cls || sortedClasses[0],
      inClass
    ).nextRoll;
    const safeCount = Math.max(1, Math.min(25, desiredCount));
    return Array.from({ length: safeCount }, (_, idx) =>
      createEmptyBatchRow(startRoll + idx)
    );
  };

  const openBatchModalForClass = (clsId?: string) => {
    const targetCls =
      clsId && canModifyClass(clsId)
        ? clsId
        : sortedClasses.find((c) => canModifyClass(c.id))?.id ||
          sortedClasses[0]?.id ||
          'play';
    setBatchClassId(targetCls);
    setBatchCountInput('3');
    setBatchRows(buildRowsForClass(targetCls, 3));
    setBatchError(null);
    setBatchModalOpen(true);
  };

  useEffect(() => {
    if (!batchModalOpen) return;
    if (batchRows.length === 0) {
      setBatchRows(buildRowsForClass(batchClassId, 3));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchModalOpen]);

  const handlePrepareBatchRows = () => {
    const count = Math.max(1, Math.min(25, parseInt(batchCountInput, 10) || 3));
    setBatchCountInput(String(count));
    setBatchRows(buildRowsForClass(batchClassId, count));
    setBatchError(null);
  };

  const handleBatchClassChange = (newClassId: string) => {
    setBatchClassId(newClassId);
    const count = Math.max(1, Math.min(25, parseInt(batchCountInput, 10) || 3));
    setBatchRows(buildRowsForClass(newClassId, count));
    setBatchError(null);
  };

  const updateBatchRow = (
    idx: number,
    patch: Partial<BatchExistingStudentInput>
  ) => {
    setBatchRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveBatchRow = (idx: number) => {
    setBatchRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = sortedClasses.find((c) => c.id === batchClassId);
    if (!cls || batchRows.length === 0) return;

    for (let i = 0; i < batchRows.length; i += 1) {
      const r = batchRows[i];
      const cleanPhone = toLatinDigits(r.guardianPhone).replace(/\D/g, '');
      if (
        !r.nameBn.trim() ||
        !r.fatherName.trim() ||
        !r.motherName.trim() ||
        !r.birthDate.trim() ||
        !r.guardianName.trim() ||
        !r.guardianRelation.trim() ||
        cleanPhone.length < 10 ||
        cleanPhone === '01700000000' ||
        !r.address.trim()
      ) {
        setBatchError(
          lang === 'bn'
            ? `সারি #${formatNumber(i + 1, 'bn')} (রোল ${formatNumber(r.classRoll, 'bn')}): শিক্ষার্থীর নাম, পিতা-মাতার নাম, জন্ম তারিখ, অভিভাবক, সঠিক মোবাইল ও ঠিকানা পূরণ করুন।`
            : `Row #${i + 1} (Roll ${r.classRoll}): All student, parent, DOB, phone, and address fields are mandatory.`
        );
        return;
      }
    }

    setGeneratingBatch(true);
    setBatchError(null);
    setActionError(null);
    try {
      const created = await onSaveBatchExistingStudents(cls, batchRows);
      if (created > 0) {
        setBatchModalOpen(false);
      }
    } catch (err) {
      setBatchError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'পূর্ববর্তী শিক্ষার্থী সংরক্ষণ করা যায়নি।'
            : 'Failed to save continuing student records.'
      );
    } finally {
      setGeneratingBatch(false);
    }
  };

  const displayHolidays =
    currentMonthHolidays.length > 0 ? currentMonthHolidays : upcomingHolidays.slice(0, 5);

  return (
    <div className="space-y-6">
      {/* OVERVIEW HERO: Light Academic Portal Crest Header + Single Dominant CTA */}
      {mode === 'overview' && (
        <section className="relative overflow-hidden bg-white rounded-2xl border border-slate-200 px-5 py-5 sm:px-7 sm:py-6">
          <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913]" />

          <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5 pt-1">
            <div className="flex items-start gap-4 min-w-0">
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#092C44]/[0.04] border border-slate-200 p-2 flex items-center justify-center shrink-0">
                <img
                  src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
                  alt={madrasaNameEn}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#136F46] tracking-wide">
                  {lang === 'bn'
                    ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')} · প্লে থেকে দাখিল ১০ম শ্রেণি`
                    : `Session ${academicYear} · Play to Dakhil Class 10`}
                </p>
                <h1 className="font-display text-xl sm:text-2xl font-bold text-[#092C44] leading-snug text-balance mt-0.5">
                  {lang === 'bn' ? madrasaNameBn : madrasaNameEn}
                </h1>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'bn'
                    ? 'ভর্তি ও রোল, মাসিক বেতন রসিদ, ক্লাস রুটিন, ছুটি ও পরীক্ষার রেজাল্ট পরিচালনা।'
                    : 'Unified admissions & rolls, tuition receipts, class routine, holidays, and 2026 exam results.'}
                </p>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onQuickAddStudent()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <UserPlus className="w-4 h-4 text-[#E5A913] shrink-0" />
                <span>{lang === 'bn' ? 'নতুন শিক্ষার্থী ভর্তি' : 'New Admission'}</span>
                <ArrowRight className="w-3.5 h-3.5 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => openBatchModalForClass()}
                className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#092C44] bg-slate-50 border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Layers className="w-3.5 h-3.5 text-[#136F46] shrink-0" />
                <span>{lang === 'bn' ? 'পূর্ববর্তী রোল এন্ট্রি' : 'Prev Students'}</span>
              </button>
            </div>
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

      {/* 4 Clean KPI Cards (Single Elevation, Crest Palette, Tabular Figures) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', false)}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-left hover:border-[#092C44] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">{t.totalStudents}</p>
            <Users className="w-4 h-4 text-[#092C44] shrink-0" />
          </div>
          <p className="mt-2.5 font-mono-tabular text-2xl sm:text-3xl font-bold tracking-tight text-[#092C44]">
            {formatNumber(summary.totalStudents, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500 tabular-nums">
            {lang === 'bn'
              ? `পূর্ববর্তী ${formatNumber(summary.totalPrevious, 'bn')} · নতুন ${formatNumber(summary.totalNew, 'bn')}`
              : `Prev ${summary.totalPrevious} · New ${summary.totalNew}`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', false)}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-left hover:border-[#136F46] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">{t.newAdmissionVsTarget}</p>
            <UserPlus className="w-4 h-4 text-[#136F46] shrink-0" />
          </div>
          <p className="mt-2.5 font-mono-tabular text-2xl sm:text-3xl font-bold tracking-tight text-[#136F46]">
            {formatNumber(summary.totalNew, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-[#136F46] font-medium tabular-nums">
            {lang === 'bn'
              ? `ডকুমেন্ট সম্পূর্ণ ${formatNumber(summary.docsCompleteCount, 'bn')} জন`
              : `${summary.docsCompleteCount} docs complete`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', true)}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-left hover:border-[#B45309] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">{t.docsIncomplete}</p>
            {summary.docsIncompleteCount > 0 ? (
              <FileWarning className="w-4 h-4 text-[#B45309] shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-[#136F46] shrink-0" />
            )}
          </div>
          <p className="mt-2.5 font-mono-tabular text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {formatNumber(summary.docsIncompleteCount, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-slate-500 truncate">
            {summary.docsIncompleteCount > 0
              ? lang === 'bn'
                ? 'তালিকা দেখতে ক্লিক করুন →'
                : 'View pending list →'
              : lang === 'bn'
                ? 'সকল ডকুমেন্ট জমা হয়েছে'
                : 'All required docs received'}
          </p>
        </button>

        <button
          type="button"
          onClick={onOpenHolidaysTab}
          className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 text-left hover:border-[#092C44] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-slate-500">
              {lang === 'bn' ? 'মাসিক ও সাপ্তাহিক ছুটি' : 'Monthly & Weekly Off'}
            </p>
            <CalendarDays className="w-4 h-4 text-[#B45309] shrink-0" />
          </div>
          <p className="mt-2.5 font-mono-tabular text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
            {formatNumber(currentMonthHolidays.length, lang)}
            <span className="text-xs font-sans font-medium text-slate-500 ml-1.5">
              {currentMonthLabel}
            </span>
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-[#B45309] truncate">
            {lang === 'bn'
              ? 'সাপ্তাহিক ছুটি: প্রতি শুক্রবার'
              : 'Weekly Off: Every Friday'}
          </p>
        </button>
      </section>

      {/* ONE Unified Horizontal Quick-Action Bar (Overview Mode) */}
      {mode === 'overview' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-3 sm:p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5 px-1">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {lang === 'bn' ? 'দ্রুত অফিস শর্টকাট' : 'Quick Actions'}
            </span>
            <button
              type="button"
              onClick={onOpenAndroidGuide}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#092C44] hover:underline cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5 text-[#136F46]" />
              <span>{lang === 'bn' ? 'অ্যান্ড্রয়েড অ্যাপ ও অটো-আপডেট' : 'Android App & Sync'}</span>
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
            <button
              type="button"
              onClick={onOpenFeesTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <Banknote className="w-4 h-4 text-[#136F46] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'বেতন ও ফি' : 'Tuition Fees'}</span>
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
              onClick={onOpenHolidaysTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <CalendarDays className="w-4 h-4 text-[#B45309] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'ছুটি ও নোটিশ' : 'Holidays'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenResultsTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <Award className="w-4 h-4 text-[#B45309] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'রেজাল্ট ২০২৬' : 'Results 2026'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenDailyLog}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <Clock className="w-4 h-4 text-[#136F46] shrink-0" />
              <span className="truncate">
                {lang === 'bn'
                  ? `দৈনিক হিসাব (${formatNumber(summary.todayLogsCount, 'bn')})`
                  : `Daily Log (${summary.todayLogsCount})`}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenClassesTab}
              className="min-h-[42px] flex items-center justify-center gap-2 px-3 py-2 text-xs font-semibold text-slate-800 bg-slate-50 border border-slate-200/80 rounded-xl hover:bg-[#092C44] hover:text-white hover:border-[#092C44] transition-colors cursor-pointer"
            >
              <GraduationCap className="w-4 h-4 text-[#092C44] shrink-0" />
              <span className="truncate">{lang === 'bn' ? 'শ্রেণি ও রোল' : 'Classes & Rolls'}</span>
            </button>
          </div>
        </section>
      )}

      {/* OVERVIEW PAGE: Clean 2-Column Operations + Class-by-Class Visual Enrollment */}
      {mode === 'overview' && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            {/* LEFT COLUMN: Holidays & Official Notices */}
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
              <div>
                <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                      <CalendarDays className="w-4 h-4 text-[#136F46] shrink-0" />
                      <span>
                        {lang === 'bn'
                          ? 'ছুটির ক্যালেন্ডার ও অফিস নোটিশ'
                          : 'Holiday Calendar & Official Notices'}
                      </span>
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {lang === 'bn'
                        ? `প্রতি শুক্রবার সাপ্তাহিক ছুটি · ${currentMonthLabel} মাসের ছুটি ও ঘোষণা`
                        : `Friday weekly off · ${currentMonthLabel} holidays and announcements`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onOpenHolidaysTab}
                    className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {lang === 'bn' ? 'পূর্ণ ক্যালেন্ডার →' : 'Full Calendar →'}
                  </button>
                </div>

                {/* Today Status Strip */}
                <div
                  className={`px-5 py-2.5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs ${
                    todayWeekday === 'fri' || activeHolidayToday
                      ? 'bg-amber-50/90 text-amber-950'
                      : 'bg-emerald-50/50 text-[#092C44]'
                  }`}
                >
                  <span className="font-semibold">
                    {todayWeekday === 'fri'
                      ? lang === 'bn'
                        ? 'আজ শুক্রবার — মাদ্রাসার সাপ্তাহিক ছুটি'
                        : 'Today is Friday — Weekly Holiday'
                      : activeHolidayToday
                        ? lang === 'bn'
                          ? `আজ ছুটি: ${activeHolidayToday.titleBn}`
                          : `Closed Today: ${activeHolidayToday.titleEn}`
                        : lang === 'bn'
                          ? 'আজ মাদ্রাসা খোলা · সাপ্তাহিক ছুটি: প্রতি শুক্রবার'
                          : 'Open Today · Weekly Holiday: Every Friday'}
                  </span>
                  {nextHoliday && nextHolidayDaysAway !== null && nextHolidayDaysAway > 0 && (
                    <span className="font-mono-tabular text-[11px] font-semibold text-[#136F46]">
                      {lang === 'bn'
                        ? `পরবর্তী ছুটি ${formatNumber(nextHolidayDaysAway, 'bn')} দিন পর`
                        : `Next in ${nextHolidayDaysAway}d`}
                    </span>
                  )}
                </div>

                {/* Monthly / Upcoming Holidays List */}
                <div className="px-5 pt-4 pb-2">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold text-slate-700">
                      {currentMonthHolidays.length > 0
                        ? lang === 'bn'
                          ? `${currentMonthLabel} মাসের ছুটিসমূহ`
                          : `Holidays in ${currentMonthLabel}`
                        : lang === 'bn'
                          ? 'আসন্ন সরকারি ও মাদ্রাসা ছুটি'
                          : 'Upcoming Official Holidays'}
                    </h3>
                  </div>

                  {displayHolidays.length === 0 ? (
                    <div className="py-3 text-xs text-slate-500 flex items-center justify-between gap-3">
                      <span>
                        {lang === 'bn'
                          ? 'মাসিক ছুটির তালিকা এখনো লোড করা হয়নি।'
                          : 'No monthly holidays added yet.'}
                      </span>
                      <button
                        type="button"
                        onClick={onOpenHolidaysTab}
                        className="px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-200 rounded-lg hover:bg-amber-100 cursor-pointer shrink-0"
                      >
                        {lang === 'bn' ? 'ছুটির তালিকা সেট করুন' : 'Load Holidays'}
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {displayHolidays.slice(0, 4).map((h) => (
                        <div
                          key={h.id}
                          className="py-2.5 flex items-center justify-between gap-3"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-900 truncate">
                              {lang === 'bn' ? h.titleBn : h.titleEn || h.titleBn}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              {HOLIDAY_CATEGORY_LABELS[h.category][lang]}
                            </p>
                          </div>
                          <span className="text-[11px] font-mono-tabular font-semibold text-[#092C44] shrink-0">
                            {h.endDate && h.endDate !== h.startDate
                              ? `${h.startDate} – ${h.endDate}`
                              : h.startDate}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Official Notices */}
                <div className="px-5 py-4 border-t border-slate-100">
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                      <Bell className="w-3.5 h-3.5 text-[#092C44]" />
                      <span>{lang === 'bn' ? 'সর্বশেষ নোটিশ' : 'Latest Notices'}</span>
                    </h3>
                    <button
                      type="button"
                      onClick={onOpenHolidaysTab}
                      className="text-[11px] font-semibold text-[#092C44] hover:underline cursor-pointer"
                    >
                      {lang === 'bn' ? 'নতুন নোটিশ →' : 'Post Notice →'}
                    </button>
                  </div>

                  {topNotices.length === 0 ? (
                    <p className="text-xs text-slate-500 py-1.5">
                      {lang === 'bn'
                        ? 'কোনো নোটিশ প্রকাশিত হয়নি।'
                        : 'No notices posted yet.'}
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {topNotices.map((n) => (
                        <div key={n.id} className="py-2.5 space-y-1">
                          <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            {n.isPinned && <Pin className="w-3 h-3 text-[#B45309] shrink-0" />}
                            <span className="font-mono-tabular">{n.dateKey}</span>
                            <span>·</span>
                            <span className="text-[#136F46] font-medium">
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
              </div>
            </section>

            {/* RIGHT COLUMN: Daily Class Routine Preview */}
            <section className="lg:col-span-6 bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col justify-between">
              <div>
                <div className="px-5 py-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#136F46]" />
                      <span>
                        {lang === 'bn'
                          ? 'আজকের ক্লাস রুটিন ও শিক্ষক'
                          : 'Daily Class Routine Preview'}
                      </span>
                    </h2>
                    <p className="text-[11px] text-slate-500 mt-0.5 tabular-nums">
                      {lang === 'bn'
                        ? `${formatNumber(dayRoutines.length, 'bn')}টি পিরিয়ড · ${formatNumber(todayTeachersCount, 'bn')} জন শিক্ষক`
                        : `${dayRoutines.length} periods · ${todayTeachersCount} teachers`}
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <select
                      value={routinePreviewDay}
                      onChange={(e) => setRoutinePreviewDay(e.target.value as WeekdayKey)}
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

                {dayRoutines.length === 0 ? (
                  <div className="p-8 text-center space-y-3">
                    <p className="text-xs text-slate-600">
                      {routines.length === 0
                        ? lang === 'bn'
                          ? 'রুটিন ও শিক্ষক পাতা থেকে ১ ক্লিকেই আদর্শ আলিয়া রুটিন তৈরি করতে পারবেন।'
                          : 'Create your daily class routine in one click from Routine & Teachers.'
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
                    {dayRoutines.slice(0, 6).map((r) => {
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
                            <p className="text-[11px] text-[#092C44] font-medium truncate">
                              {r.teacherName} {r.room ? `(${r.room})` : ''}
                            </p>
                          </div>
                          <span className="font-mono-tabular text-[11px] font-semibold text-slate-600 shrink-0">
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

          {/* 3. Department Totals & Visual Class-by-Class Enrollment Breakdown */}
          <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#136F46]" />
                  <span>
                    {lang === 'bn'
                      ? 'বিভাগ ও শ্রেণিভিত্তিক শিক্ষার্থী চিত্র'
                      : 'Department & Class Enrollment Overview'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'প্লে থেকে দাখিল ১০ম শ্রেণি পর্যন্ত যাচাইকৃত পূর্ববর্তী ও নতুন ভর্তির অবস্থান'
                    : 'Verified continuing and newly admitted distribution from Play to Class 10'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenClassesTab}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 rounded-xl hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {lang === 'bn' ? 'শ্রেণি ও রোল ব্যবস্থাপনা' : 'Manage Classes & Rolls'}
                </span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* 3-Column Unified Department Summary */}
            <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-slate-100 border-b border-slate-100">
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
                    className="p-5 text-left hover:bg-slate-50/80 transition-colors cursor-pointer space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#092C44]">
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

            {/* Compact Class-by-Class Visual Enrollment Strips */}
            <div className="px-5 sm:px-6 py-4">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <span className="text-xs font-bold text-slate-700">
                  {lang === 'bn' ? 'শ্রেণিভিত্তিক শিক্ষার্থী অবস্থান' : 'Class-wise Distribution'}
                </span>
                <div className="flex items-center gap-4 text-[11px] text-slate-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#092C44] inline-block" />
                    <span>{lang === 'bn' ? 'পূর্ববর্তী' : 'Continuing'}</span>
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-xs bg-[#136F46] inline-block" />
                    <span>{lang === 'bn' ? 'নতুন ভর্তি' : 'New Admission'}</span>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-2.5">
                {sortedClasses.map((cls) => {
                  const counts = getClassCounts(cls, studentsByClass.get(cls.id) || []);
                  const scaleMax = Math.max(cls.targetSeats || 40, counts.totalStudents, 1);
                  const prevWidthPct = Math.round((counts.previousCount / scaleMax) * 100);
                  const newWidthPct = Math.round((counts.newAdmittedCount / scaleMax) * 100);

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
                        <span className="font-mono-tabular text-[11px] font-bold text-slate-700 shrink-0">
                          {formatNumber(counts.totalStudents, lang)}{' '}
                          <span className="font-normal text-slate-400">
                            ({lang === 'bn' ? 'রোল' : 'R'} {formatNumber(counts.nextRoll, lang)})
                          </span>
                        </span>
                      </div>
                      <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden flex">
                        {prevWidthPct > 0 && (
                          <div
                            className="h-full bg-[#092C44]"
                            style={{ width: `${Math.min(100, prevWidthPct)}%` }}
                          />
                        )}
                        {newWidthPct > 0 && (
                          <div
                            className="h-full bg-[#136F46]"
                            style={{ width: `${Math.min(100 - prevWidthPct, newWidthPct)}%` }}
                          />
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>
        </>
      )}

      {/* DEDICATED CLASSES OPTION PAGE (mode === 'classes') */}
      {mode === 'classes' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#136F46]" />
                <span>
                  {lang === 'bn'
                    ? 'শ্রেণিভিত্তিক শিক্ষার্থী ও পরবর্তী রোল'
                    : 'Class-wise Students & Next Roll'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'প্রতিটি শিক্ষার্থীর পূর্ণ নাম, পিতা-মাতার নাম, জন্ম তারিখ ও অভিভাবকের মোবাইল ছাড়া সংখ্যা পরিবর্তন করা যাবে না।'
                  : 'Previous & new counts strictly reflect verified student records with complete guardian details.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canEditClasses && (
                <button
                  type="button"
                  onClick={() => openBatchModalForClass()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'পূর্ববর্তী শিক্ষার্থী এন্ট্রি' : 'Batch Previous Roster'}
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => onQuickAddStudent()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নতুন ভর্তি' : 'New Admission'}</span>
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
                    <span className="font-semibold text-[#092C44]">
                      {LEVEL_LABELS[lvl][lang]}
                    </span>
                    <span className="font-mono-tabular text-slate-600">
                      {lang === 'bn'
                        ? `মোট ${formatNumber(lvlTotal, 'bn')} জন · পূর্ববর্তী ${formatNumber(lvlPrev, 'bn')} · নতুন ${formatNumber(lvlNew, 'bn')}`
                        : `Total ${lvlTotal} · Prev ${lvlPrev} · New ${lvlNew}`}
                    </span>
                  </div>

                  {/* Mobile Card Layout */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {levelClasses.map((cls) => {
                      const classStudents = studentsByClass.get(cls.id) || [];
                      const counts = getClassCounts(cls, classStudents);

                      return (
                        <div key={cls.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectClassForStudents(cls.id, false)}
                              className="text-left text-sm font-bold text-slate-900 hover:text-[#092C44] cursor-pointer"
                            >
                              {lang === 'bn' ? cls.nameBn : cls.nameEn}
                            </button>
                            <span className="font-mono-tabular text-xs font-bold text-[#136F46] shrink-0">
                              {lang === 'bn' ? 'পরবর্তী রোল' : 'Next Roll'}:{' '}
                              {formatNumber(counts.nextRoll, lang)}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-center">
                            <div>
                              <p className="text-[10px] text-slate-500">{t.previousStudents}</p>
                              <p className="font-mono-tabular text-sm font-semibold text-slate-800 mt-0.5">
                                {formatNumber(counts.previousCount, lang)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-slate-500">{t.newAdmitted}</p>
                              <p className="font-mono-tabular text-sm font-semibold text-[#136F46] mt-0.5">
                                {formatNumber(counts.newAdmittedCount, lang)}
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-slate-500">{t.totalStudents}</p>
                              <p className="font-mono-tabular text-sm font-bold text-[#092C44] mt-0.5">
                                {formatNumber(counts.totalStudents, lang)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            {canModifyClass(cls.id) ? (
                              <button
                                type="button"
                                onClick={() => openBatchModalForClass(cls.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                              >
                                <Layers className="w-3 h-3" />
                                <span>{lang === 'bn' ? '+ পূর্ববর্তী' : '+ Prev'}</span>
                              </button>
                            ) : (
                              <span />
                            )}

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
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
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

                          return (
                            <tr key={cls.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 pl-6 pr-3 font-semibold text-slate-900">
                                <button
                                  type="button"
                                  onClick={() => onSelectClassForStudents(cls.id, false)}
                                  className="text-left hover:text-[#092C44] hover:underline cursor-pointer"
                                >
                                  {lang === 'bn' ? cls.nameBn : cls.nameEn}
                                </button>
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-700">
                                {formatNumber(counts.previousCount, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#136F46]">
                                {formatNumber(counts.newAdmittedCount, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#092C44]">
                                {formatNumber(counts.totalStudents, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#136F46] whitespace-nowrap">
                                {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(counts.nextRoll, lang)}
                              </td>

                              <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => onSelectClassForStudents(cls.id, false)}
                                    className="text-xs font-medium text-slate-600 hover:text-[#092C44] cursor-pointer"
                                  >
                                    {lang === 'bn' ? 'তালিকা' : 'List'}
                                  </button>
                                  {canModifyClass(cls.id) && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openBatchModalForClass(cls.id)}
                                        className="text-xs font-medium text-slate-700 hover:text-[#092C44] cursor-pointer"
                                      >
                                        {lang === 'bn' ? '+ পূর্ববর্তী' : '+ Prev'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onQuickAddStudent(cls.id)}
                                        className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer"
                                      >
                                        {lang === 'bn' ? '+ ভর্তি' : '+ Admit'}
                                      </button>
                                    </>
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

      {/* Batch Verified Continuing Student Entry Modal (Requires full student info for every row) */}
      {batchModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/55 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-xl border border-slate-200 overflow-hidden">
            <div className="px-5 py-4 bg-[#092C44] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Layers className="w-5 h-5 text-[#E5A913] shrink-0" />
                <div>
                  <h3 className="font-display font-bold text-sm">
                    {lang === 'bn'
                      ? 'পূর্ণ তথ্যসহ পূর্ববর্তী শিক্ষার্থী এন্ট্রি'
                      : 'Verified Continuing Student Batch Entry'}
                  </h3>
                  <p className="text-[11px] text-slate-300">
                    {lang === 'bn'
                      ? 'তথ্য ছাড়া সংখ্যা বাড়ানো যাবে না — প্রতিটি শিক্ষার্থীর নাম, পিতা-মাতা, জন্ম তারিখ, মোবাইল ও ঠিকানা বাধ্যতামূলক।'
                      : 'Every continuing student requires complete personal, parent, phone, and address details.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="text-slate-300 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBatchSubmit} className="flex-1 flex flex-col overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শ্রেণি নির্বাচন' : 'Select Class'}
                  </label>
                  <select
                    value={batchClassId}
                    onChange={(e) => handleBatchClassChange(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                  >
                    {sortedClasses
                      .filter((c) => canModifyClass(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.nameBn : c.nameEn}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="w-36">
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'একসাথে সারি (১–২৫)' : 'Rows (1–25)'}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={25}
                    value={batchCountInput}
                    onChange={(e) => setBatchCountInput(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handlePrepareBatchRows}
                  className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'ফরম সারি তৈরি করুন' : 'Prepare Rows'}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/50">
                {batchError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{batchError}</span>
                  </div>
                )}

                {batchRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#092C44]">
                          #{formatNumber(idx + 1, lang)}
                        </span>
                        <label className="text-[11px] font-semibold text-slate-600">
                          {lang === 'bn' ? 'রোল নং:' : 'Roll:'}
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={5000}
                          required
                          value={row.classRoll}
                          onChange={(e) =>
                            updateBatchRow(idx, {
                              classRoll: Math.max(1, parseInt(e.target.value, 10) || 1),
                            })
                          }
                          className="w-20 px-2 py-1 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-md"
                        />
                      </div>

                      {batchRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBatchRow(idx)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title={lang === 'bn' ? 'সারি সরান' : 'Remove row'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'শিক্ষার্থীর নাম *' : 'Student Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={row.nameBn}
                          onChange={(e) => updateBatchRow(idx, { nameBn: e.target.value })}
                          placeholder={lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'পিতার নাম *' : 'Father Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={row.fatherName}
                          onChange={(e) => updateBatchRow(idx, { fatherName: e.target.value })}
                          placeholder={lang === 'bn' ? 'পিতার নাম' : 'Father Name'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'মাতার নাম *' : 'Mother Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={row.motherName}
                          onChange={(e) => updateBatchRow(idx, { motherName: e.target.value })}
                          placeholder={lang === 'bn' ? 'মাতার নাম' : 'Mother Name'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'জন্ম তারিখ *' : 'Date of Birth *'}
                        </label>
                        <input
                          type="date"
                          required
                          value={row.birthDate}
                          onChange={(e) => updateBatchRow(idx, { birthDate: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'অভিভাবকের নাম *' : 'Guardian Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={row.guardianName}
                          onChange={(e) => updateBatchRow(idx, { guardianName: e.target.value })}
                          placeholder={lang === 'bn' ? 'অভিভাবকের নাম' : 'Guardian'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'সম্পর্ক *' : 'Relation *'}
                        </label>
                        <select
                          required
                          value={row.guardianRelation}
                          onChange={(e) =>
                            updateBatchRow(idx, { guardianRelation: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        >
                          {GUARDIAN_RELATION_OPTIONS.map((opt) => (
                            <option key={opt.bn} value={opt.bn}>
                              {lang === 'bn' ? opt.bn : opt.en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'মোবাইল নম্বর *' : 'Mobile Phone *'}
                        </label>
                        <input
                          type="tel"
                          required
                          value={row.guardianPhone}
                          onChange={(e) => updateBatchRow(idx, { guardianPhone: e.target.value })}
                          placeholder="01XXXXXXXXX"
                          className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'পূর্ণ ঠিকানা *' : 'Address *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={row.address}
                          onChange={(e) => updateBatchRow(idx, { address: e.target.value })}
                          placeholder={lang === 'bn' ? 'গ্রাম, ডাকঘর, উপজেলা' : 'Village, Post, Upazila'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={generatingBatch || batchRows.length === 0}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {generatingBatch
                      ? lang === 'bn'
                        ? 'সংরক্ষণ হচ্ছে...'
                        : 'Saving...'
                      : lang === 'bn'
                        ? `${formatNumber(batchRows.length, 'bn')} জন শিক্ষার্থী সংরক্ষণ করুন`
                        : `Save ${batchRows.length} Continuing Students`}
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
