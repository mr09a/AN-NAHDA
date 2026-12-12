import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Banknote,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Edit3,
  GraduationCap,
  Layers,
  Plus,
  Search,
  Smartphone,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { getDualCalendarSnapshot } from '../lib/calendar';
import {
  formatNumber,
  getApplicableDocs,
  getClassCounts,
  getMissingDocs,
  LEVEL_LABELS,
  UI_TEXT,
} from '../lib/i18n';
import type {
  AcademicClass,
  ClassLevel,
  DailyLog,
  DocumentType,
  LangMode,
  StudentAdmission,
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
  onQuickAddStudent: (classId?: string) => void;
  onUpdateClassCounts: (
    classId: string,
    targetSeats: number,
    previousCount: number
  ) => Promise<void>;
  onGeneratePreviousRolls: (cls: AcademicClass, count: number) => Promise<void>;
  onToggleDoc: (student: StudentAdmission, docId: string) => Promise<void>;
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
  hijriOffsetDays,
  canEditClasses,
  editableClassIds,
  lang,
  onSelectClassForStudents,
  onOpenClassesTab,
  onOpenDailyLog,
  onQuickAddStudent,
  onUpdateClassCounts,
  onGeneratePreviousRolls,
  onToggleDoc,
  onOpenAndroidGuide,
  onOpenFeesTab,
}: OverviewAndClassesViewProps) {
  const t = UI_TEXT[lang];
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const sortedDocs = useMemo(
    () => [...docTypes].sort((a, b) => a.order - b.order),
    [docTypes]
  );

  const todayCal = useMemo(
    () => getDualCalendarSnapshot(new Date(), hijriOffsetDays),
    [hijriOffsetDays]
  );

  const [qaClassId, setQaClassId] = useState<string>('all');
  const [qaDocId, setQaDocId] = useState<string>('any_missing');
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [prevDraft, setPrevDraft] = useState<string>('');
  const [savingClassEdit, setSavingClassEdit] = useState<boolean>(false);
  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [batchClassId, setBatchClassId] = useState<string>(classes[0]?.id || 'play');
  const [batchCountInput, setBatchCountInput] = useState<string>('20');
  const [generatingBatch, setGeneratingBatch] = useState<boolean>(false);
  const [togglingDocKey, setTogglingDocKey] = useState<string | null>(null);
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

  const qaResult = useMemo(() => {
    const selectedClass = sortedClasses.find((c) => c.id === qaClassId);
    const scopedStudents =
      qaClassId === 'all'
        ? students
        : students.filter((s) => s.classId === qaClassId);

    const newStudentsInScope = scopedStudents.filter((s) => s.studentType !== 'existing');
    const prevCountInScope =
      qaClassId === 'all'
        ? summary.totalPrevious
        : selectedClass
          ? getClassCounts(selectedClass, scopedStudents).previousCount
          : 0;
    const totalInScope = prevCountInScope + newStudentsInScope.length;

    const selectedDoc = sortedDocs.find((d) => d.id === qaDocId);
    const matchingMissing = newStudentsInScope.filter((s) => {
      const applicable = getApplicableDocs(sortedDocs, s.classId);
      if (qaDocId === 'any_missing') {
        const { missingRequired } = getMissingDocs(s, sortedDocs);
        return missingRequired.length > 0;
      }
      const isApplicable = applicable.some((d) => d.id === qaDocId);
      return isApplicable && !s.submittedDocIds.includes(qaDocId);
    });

    return {
      selectedClass,
      selectedDoc,
      prevCountInScope,
      newCountInScope: newStudentsInScope.length,
      totalInScope,
      matchingMissing,
    };
  }, [qaClassId, qaDocId, students, sortedClasses, sortedDocs, summary]);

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

  const handleQuickMarkDoc = async (stu: StudentAdmission, docId: string) => {
    const key = `${stu.id}:${docId}`;
    setTogglingDocKey(key);
    setActionError(null);
    try {
      await onToggleDoc(stu, docId);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ডকুমেন্ট আপডেট করা যায়নি'
            : 'Failed to update document'
      );
    } finally {
      setTogglingDocKey(null);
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
      {/* Executive Madrasa Hero Banner (Overview Only) */}
      {mode === 'overview' && (
        <section className="bg-gradient-to-br from-[#0B2545] via-[#102E54] to-[#174175] text-white rounded-2xl p-5 sm:p-7 shadow-md flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src="/assets/aistudio/favicon_dab5621c.png"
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
                  ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')} · প্লে থেকে দাখিল ১০ম শ্রেণি`
                  : `Session ${academicYear} · Play to Dakhil 10`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onQuickAddStudent()}
              className="min-h-[42px] inline-flex items-center gap-2 px-4 py-2 text-xs font-bold text-[#0B2545] bg-amber-400 rounded-xl hover:bg-amber-300 transition-colors cursor-pointer shadow-sm whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>{t.newAdmission}</span>
            </button>
            <button
              type="button"
              onClick={() => setBatchModalOpen(true)}
              className="min-h-[42px] inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-white/15 border border-white/20 rounded-xl hover:bg-white/25 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Layers className="w-4 h-4" />
              <span>{lang === 'bn' ? 'পূর্ববর্তী রোল এন্ট্রি' : 'Previous Rolls'}</span>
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

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', false)}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">{t.totalStudents}</p>
            <div className="p-2 bg-slate-100 text-[#0B2545] rounded-lg shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-[#0B2545]">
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
          onClick={onOpenClassesTab}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">{t.newAdmissionVsTarget}</p>
            <div className="p-2 bg-emerald-50 text-emerald-700 rounded-lg shrink-0">
              <UserPlus className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-slate-900">
            {formatNumber(summary.totalNew, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs font-medium text-emerald-700 tabular-nums">
            {lang === 'bn'
              ? `${formatNumber(sortedClasses.length, 'bn')}টি শ্রেণিতে ভর্তি চলমান`
              : `Active across ${sortedClasses.length} classes`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onSelectClassForStudents('all', true)}
          className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-medium text-slate-500">{t.docsIncomplete}</p>
            <div className="p-2 bg-amber-50 text-amber-700 rounded-lg shrink-0">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>
          <p className="mt-2 font-mono-tabular text-2xl sm:text-3xl font-bold text-amber-700">
            {formatNumber(summary.docsIncompleteCount, lang)}
          </p>
          <p className="mt-1.5 text-[11px] sm:text-xs text-emerald-700 flex items-center gap-1 tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span className="truncate">
              {lang === 'bn'
                ? `সম্পূর্ণ জমা: ${formatNumber(summary.docsCompleteCount, 'bn')} জন`
                : `Complete: ${summary.docsCompleteCount}`}
            </span>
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
              <CalendarDays className="w-4 h-4" />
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

      {/* OVERVIEW PAGE: Quick Q&A Briefing + Clean Level Hub Cards (No bulky 12-row spreadsheet here) */}
      {mode === 'overview' && (
        <>
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Search className="w-4 h-4 text-[#0B2545]" />
                  <span>{t.quickAnswerTitle}</span>
                </h2>
                <p className="text-xs text-slate-500 mt-1">{t.quickAnswerSubtitle}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full lg:w-auto">
                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.qWhichClass}
                  </label>
                  <select
                    value={qaClassId}
                    onChange={(e) => setQaClassId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
                  >
                    <option value="all">{t.allClasses}</option>
                    {sortedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {lang === 'bn' ? c.nameBn : c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    {t.qWhichDoc}
                  </label>
                  <select
                    value={qaDocId}
                    onChange={(e) => setQaDocId(e.target.value)}
                    className="w-full min-h-[40px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
                  >
                    <option value="any_missing">{t.anyMissingDoc}</option>
                    {sortedDocs.map((d) => (
                      <option key={d.id} value={d.id}>
                        {lang === 'bn' ? d.nameBn : d.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            <div className="pt-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-slate-900">
                    {lang === 'bn' ? (
                      <>
                        {qaResult.selectedClass ? qaResult.selectedClass.nameBn : 'সকল শ্রেণি'}-এ মোট শিক্ষার্থী{' '}
                        <span className="font-mono-tabular text-[#0B2545] underline decoration-slate-300 underline-offset-4">
                          {formatNumber(qaResult.totalInScope, 'bn')} জন
                        </span>{' '}
                        (পূর্ববর্তী {formatNumber(qaResult.prevCountInScope, 'bn')} জন + নতুন ভর্তি{' '}
                        {formatNumber(qaResult.newCountInScope, 'bn')} জন)
                      </>
                    ) : (
                      <>
                        {qaResult.selectedClass ? qaResult.selectedClass.nameEn : 'All Classes'}:{' '}
                        <span className="font-mono-tabular text-[#0B2545] underline decoration-slate-300 underline-offset-4">
                          {qaResult.totalInScope} total students
                        </span>{' '}
                        (Previous {qaResult.prevCountInScope} + New {qaResult.newCountInScope})
                      </>
                    )}
                  </p>
                  <p className="text-xs text-slate-600">
                    {lang === 'bn' ? (
                      <>
                        {qaResult.selectedDoc
                          ? `নতুন ভর্তির মধ্যে "${qaResult.selectedDoc.nameBn}" জমা দেয়নি:`
                          : 'নতুন ভর্তির মধ্যে ডকুমেন্ট বাকি আছে:'}{' '}
                        <span className="font-mono-tabular font-semibold text-red-700">
                          {formatNumber(qaResult.matchingMissing.length, 'bn')} জন
                        </span>
                      </>
                    ) : (
                      <>
                        {qaResult.selectedDoc
                          ? `Missing "${qaResult.selectedDoc.nameEn}":`
                          : 'New students with missing docs:'}{' '}
                        <span className="font-mono-tabular font-semibold text-red-700">
                          {qaResult.matchingMissing.length} students
                        </span>
                      </>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    onSelectClassForStudents(
                      qaClassId,
                      true,
                      qaDocId === 'any_missing' ? 'all' : qaDocId
                    )
                  }
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0B2545] bg-white border border-slate-200 rounded-xl hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{lang === 'bn' ? 'পূর্ণ তালিকা দেখুন' : 'View Full List'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>

              {qaResult.matchingMissing.length > 0 && (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                        <th className="py-2 pr-3">{t.colAdmissionNo}</th>
                        <th className="py-2 pr-3">{t.colStudent}</th>
                        <th className="py-2 pr-3">{t.colClass}</th>
                        <th className="py-2 pr-3">{t.colGuardian}</th>
                        <th className="py-2 pr-3">{t.colMissingList}</th>
                        {qaDocId !== 'any_missing' && (
                          <th className="py-2 text-right">{t.colActions}</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {qaResult.matchingMissing.slice(0, 5).map((stu) => {
                        const cls = sortedClasses.find((c) => c.id === stu.classId);
                        const { missingRequired } = getMissingDocs(stu, sortedDocs);
                        const toggleKey = `${stu.id}:${qaDocId}`;
                        return (
                          <tr key={stu.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-slate-700 whitespace-nowrap">
                              {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                              {formatNumber(stu.classRoll ?? stu.admissionNo, lang)}
                            </td>
                            <td className="py-2.5 pr-3 font-semibold text-slate-900 whitespace-nowrap">
                              {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                              {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : stu.classId}
                            </td>
                            <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                              {stu.guardianName} ·{' '}
                              {stu.guardianPhone ? (
                                <a
                                  href={`tel:${stu.guardianPhone}`}
                                  className="font-mono-tabular text-[#0B2545] hover:underline"
                                >
                                  {stu.guardianPhone}
                                </a>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-2.5 pr-3 text-red-700 min-w-[160px]">
                              {missingRequired
                                .map((d) => (lang === 'bn' ? d.nameBn : d.nameEn))
                                .join(' · ')}
                            </td>
                            {qaDocId !== 'any_missing' && canModifyClass(stu.classId) && (
                              <td className="py-2.5 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  disabled={togglingDocKey === toggleKey}
                                  onClick={() => void handleQuickMarkDoc(stu, qaDocId)}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-md hover:bg-emerald-100 disabled:opacity-60 cursor-pointer"
                                >
                                  {togglingDocKey === toggleKey
                                    ? '...'
                                    : lang === 'bn'
                                      ? 'জমা দিন'
                                      : 'Mark Submitted'}
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </section>

          {/* Clean Department / Level Summary Cards + Option Button to Open Full Class Roster */}
          <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <GraduationCap className="w-4 h-4 text-[#0B2545]" />
                  <span>
                    {lang === 'bn'
                      ? 'বিভাগ ও শ্রেণিভিত্তিক সারসংক্ষেপ'
                      : 'Department & Class Overview'}
                  </span>
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  {lang === 'bn'
                    ? 'প্রাক-প্রাথমিক, ইবতেদায়ী ও দাখিল স্তরের মোট হিসাব — বিস্তারিত শ্রেণির তালিকা আলাদা অপশনে রয়েছে।'
                    : 'Summary across Pre-Primary, Ebtedayee, and Dakhil — open the Class Roster option for full details.'}
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenClassesTab}
                className="min-h-[42px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-xl hover:bg-[#133866] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>
                  {lang === 'bn'
                    ? 'সকল শ্রেণির বিস্তারিত তালিকা ও রোল'
                    : 'Open Full Class & Roll Roster'}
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
                        ? `পূর্ববর্তী ${formatNumber(lvlPrev, 'bn')} · নতুন ভর্তি ${formatNumber(lvlNew, 'bn')}`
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
