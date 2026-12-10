import { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Edit3,
  Plus,
  Search,
  Target,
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
  onOpenDailyLog: () => void;
  onQuickAddStudent: (classId?: string) => void;
  onUpdateClassCounts: (
    classId: string,
    targetSeats: number,
    previousCount: number
  ) => Promise<void>;
  onGeneratePreviousRolls: (cls: AcademicClass, count: number) => Promise<void>;
  onToggleDoc: (student: StudentAdmission, docId: string) => Promise<void>;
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
  onOpenDailyLog,
  onQuickAddStudent,
  onUpdateClassCounts,
  onGeneratePreviousRolls,
  onToggleDoc,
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
  const [targetDraft, setTargetDraft] = useState<string>('');
  const [prevDraft, setPrevDraft] = useState<string>('');
  const [savingClassEdit, setSavingClassEdit] = useState<boolean>(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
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
    let totalTarget = 0;
    for (const c of sortedClasses) {
      const counts = getClassCounts(c, studentsByClass.get(c.id) || []);
      totalPrevious += counts.previousCount;
      totalNew += counts.newAdmittedCount;
      totalTarget += counts.target;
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
      totalTarget,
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
    const targetInScope =
      qaClassId === 'all' ? summary.totalTarget : selectedClass?.targetSeats ?? 0;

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
      targetInScope,
      matchingMissing,
    };
  }, [qaClassId, qaDocId, students, sortedClasses, sortedDocs, summary]);

  const levelGroups: ClassLevel[] = ['pre_primary', 'ebtedayee', 'dakhil'];

  const handleSaveClassEdit = async (classId: string) => {
    const tVal = Math.max(0, parseInt(targetDraft, 10) || 0);
    const pVal = Math.max(0, parseInt(prevDraft, 10) || 0);
    setSavingClassEdit(true);
    setActionError(null);
    try {
      await onUpdateClassCounts(classId, tVal, pVal);
      setEditingClassId(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'তথ্য সংরক্ষণ করা যায়নি'
            : 'Failed to save class counts'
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

  const canModifyClass = (classId: string) =>
    !editableClassIds || editableClassIds.includes(classId);

  return (
    <div className="space-y-6">
      {/* Official Madrasa Dashboard Identity Banner */}
      {mode === 'overview' && (
        <section className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <img
              src="/assets/aistudio/favicon_dab5621c.png"
              alt={madrasaNameEn}
              referrerPolicy="no-referrer"
              className="w-14 h-14 object-contain shrink-0"
            />
            <div className="min-w-0">
              <h2 className="font-display text-lg sm:text-xl font-bold text-[#0B2545] truncate">
                {lang === 'bn' ? madrasaNameBn : madrasaNameEn}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5 truncate">
                {lang === 'bn' ? madrasaNameEn : madrasaNameBn} ·{' '}
                {lang === 'bn'
                  ? `শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}`
                  : `Session ${academicYear}`}{' '}
                · {lang === 'bn' ? 'প্লে থেকে দাখিল ১০ম' : 'Play to Dakhil 10'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onQuickAddStudent()}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{t.newAdmission}</span>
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

      {/* KPI Summary Strip (Total Students, Admission Target, Docs, Today's Log) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">{t.totalStudents}</p>
            <Users className="w-4 h-4 text-[#0B2545]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-[#0B2545]">
            {formatNumber(summary.totalStudents, lang)}
          </p>
          <p className="mt-1.5 text-xs text-slate-600 tabular-nums">
            {lang === 'bn'
              ? `পূর্ববর্তী ${formatNumber(summary.totalPrevious, 'bn')} · নতুন ভর্তি ${formatNumber(summary.totalNew, 'bn')}`
              : `Prev ${summary.totalPrevious} · New ${summary.totalNew}`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">{t.newAdmissionVsTarget}</p>
            <Target className="w-4 h-4 text-[#0B2545]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900">
            {formatNumber(summary.totalNew, lang)}{' '}
            <span className="text-base font-medium text-slate-400">
              / {formatNumber(summary.totalTarget, lang)}
            </span>
          </p>
          <p className="mt-1.5 text-xs font-medium tabular-nums text-emerald-700">
            {summary.totalNew > summary.totalTarget
              ? lang === 'bn'
                ? `+${formatNumber(summary.totalNew - summary.totalTarget, 'bn')} অতিরিক্ত ভর্তি · ভর্তি চলমান`
                : `+${summary.totalNew - summary.totalTarget} above target · Open`
              : lang === 'bn'
                ? `নির্ধারিত লক্ষ্যমাত্রা ${formatNumber(summary.totalTarget, 'bn')} জন · পার হলেও ভর্তি চলবে`
                : `Target ${summary.totalTarget} · Admissions remain open`}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">{t.docsIncomplete}</p>
            <ClipboardList className="w-4 h-4 text-amber-700" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-amber-700">
            {formatNumber(summary.docsIncompleteCount, lang)}
          </p>
          <p className="mt-1.5 text-xs text-emerald-700 flex items-center gap-1 tabular-nums">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            <span>
              {lang === 'bn'
                ? `সম্পূর্ণ জমা: ${formatNumber(summary.docsCompleteCount, 'bn')} জন`
                : `Complete: ${summary.docsCompleteCount} students`}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenDailyLog}
          className="bg-white border border-slate-200 rounded-xl p-5 text-left hover:border-[#0B2545] transition-colors cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">
              {lang === 'bn' ? 'আজকের দৈনিক হিসাব' : "Today's Daily Activity"}
            </p>
            <CalendarDays className="w-4 h-4 text-[#0B2545]" />
          </div>
          <p className="mt-2 font-mono-tabular text-3xl font-bold text-slate-900">
            {formatNumber(summary.todayLogsCount, lang)}
          </p>
          <p className="mt-1.5 text-xs text-[#0B2545] font-medium truncate">
            {lang === 'bn' ? todayCal.hijri.fullBn : todayCal.hijri.fullEn}
          </p>
        </button>
      </section>

      {/* Instant Office Briefing / Q&A Section */}
      {mode === 'overview' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-200">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Search className="w-4 h-4 text-[#0B2545]" />
                <span>{t.quickAnswerTitle}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">{t.quickAnswerSubtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  {t.qWhichClass}
                </label>
                <select
                  value={qaClassId}
                  onChange={(e) => setQaClassId(e.target.value)}
                  className="min-h-[40px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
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
                  className="min-h-[40px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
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
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4">
              <div className="space-y-1">
                <p className="text-sm font-semibold text-slate-900">
                  {lang === 'bn' ? (
                    <>
                      {qaResult.selectedClass ? qaResult.selectedClass.nameBn : 'সকল শ্রেণি'}-এ মোট শিক্ষার্থী{' '}
                      <span className="font-mono-tabular text-[#0B2545] underline decoration-slate-300 underline-offset-4">
                        {formatNumber(qaResult.totalInScope, 'bn')} জন
                      </span>{' '}
                      (পূর্ববর্তী {formatNumber(qaResult.prevCountInScope, 'bn')} + নতুন ভর্তি{' '}
                      {formatNumber(qaResult.newCountInScope, 'bn')} · লক্ষ্যমাত্রা{' '}
                      {formatNumber(qaResult.targetInScope, 'bn')})
                    </>
                  ) : (
                    <>
                      {qaResult.selectedClass ? qaResult.selectedClass.nameEn : 'All Classes'}:{' '}
                      <span className="font-mono-tabular text-[#0B2545] underline decoration-slate-300 underline-offset-4">
                        {qaResult.totalInScope} total students
                      </span>{' '}
                      (Previous {qaResult.prevCountInScope} + New {qaResult.newCountInScope} · Target{' '}
                      {qaResult.targetInScope})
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
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0B2545] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
                    {qaResult.matchingMissing.slice(0, 6).map((stu) => {
                      const cls = sortedClasses.find((c) => c.id === stu.classId);
                      const { missingRequired } = getMissingDocs(stu, sortedDocs);
                      const toggleKey = `${stu.id}:${qaDocId}`;
                      return (
                        <tr key={stu.id} className="hover:bg-slate-50/70">
                          <td className="py-2.5 pr-3 font-mono-tabular font-semibold text-slate-700 whitespace-nowrap">
                            {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(stu.classRoll ?? stu.admissionNo, lang)}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-slate-900">
                            {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                            {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : stu.classId}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 whitespace-nowrap">
                            {stu.guardianName}
                            {stu.guardianRelation ? ` (${stu.guardianRelation})` : ''} ·{' '}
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
                          <td className="py-2.5 pr-3 text-red-700">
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
      )}

      {/* Class-by-Class Total Students, Previous Count, New Admission Target & Next Roll */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Users className="w-4 h-4 text-[#0B2545]" />
              <span>
                {lang === 'bn'
                  ? 'শ্রেণিভিত্তিক মোট শিক্ষার্থী, পূর্ববর্তী সংখ্যা, লক্ষ্যমাত্রা ও পরবর্তী রোল'
                  : 'Class-wise Total Students, Previous Count, Admission Target & Next Roll'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'পূর্ববর্তী সংখ্যা ২০ হলে নতুন ভর্তি রোল ২১ থেকে শুরু হবে · লক্ষ্যমাত্রা পার হলেও ভর্তি নেওয়া যাবে'
                : 'If previous count is 20, new admissions start at Roll 21 · Admissions remain open past target'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onQuickAddStudent()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.newAdmission}</span>
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {levelGroups.map((lvl) => {
            const levelClasses = sortedClasses.filter((c) => c.level === lvl);
            if (levelClasses.length === 0) return null;
            const lvlTotal = levelClasses.reduce(
              (acc, c) => acc + getClassCounts(c, studentsByClass.get(c.id) || []).totalStudents,
              0
            );
            const lvlNew = levelClasses.reduce(
              (acc, c) => acc + getClassCounts(c, studentsByClass.get(c.id) || []).newAdmittedCount,
              0
            );
            const lvlTarget = levelClasses.reduce((acc, c) => acc + c.targetSeats, 0);

            return (
              <div key={lvl}>
                <div className="px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    {LEVEL_LABELS[lvl][lang]}
                  </span>
                  <span className="font-mono-tabular text-slate-600">
                    {lang === 'bn'
                      ? `মোট ${formatNumber(lvlTotal, 'bn')} জন · নতুন ${formatNumber(lvlNew, 'bn')} / লক্ষ্য ${formatNumber(lvlTarget, 'bn')}`
                      : `Total ${lvlTotal} · New ${lvlNew} / Target ${lvlTarget}`}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500">
                        <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                        <th className="py-2.5 px-3 text-right">{t.previousStudents}</th>
                        <th className="py-2.5 px-3 text-right">{t.newAdmitted}</th>
                        <th className="py-2.5 px-3 text-right">{t.totalStudents}</th>
                        <th className="py-2.5 px-3 text-right">{t.admissionTarget}</th>
                        <th className="py-2.5 px-3 text-right">{t.nextRollLabel}</th>
                        <th className="py-2.5 pl-3 pr-6 text-right">{t.colActions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {levelClasses.map((cls) => {
                        const classStudents = studentsByClass.get(cls.id) || [];
                        const counts = getClassCounts(cls, classStudents);
                        const existingRowsCount = classStudents.filter(
                          (s) => s.studentType === 'existing'
                        ).length;
                        const isEditing = editingClassId === cls.id;
                        const exceeded = counts.newAdmittedCount > counts.target && counts.target > 0;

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
                                <input
                                  type="number"
                                  min={0}
                                  max={1000}
                                  value={prevDraft}
                                  onChange={(e) => setPrevDraft(e.target.value)}
                                  className="w-16 px-2 py-1 text-xs text-right border border-slate-300 rounded"
                                />
                              ) : (
                                <span>{formatNumber(counts.previousCount, lang)}</span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#0B2545]">
                              {formatNumber(counts.newAdmittedCount, lang)}
                            </td>

                            <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                              {formatNumber(counts.totalStudents, lang)}
                            </td>

                            <td className="py-3 px-3 text-right font-mono-tabular">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-1 justify-end">
                                  <input
                                    type="number"
                                    min={0}
                                    max={1000}
                                    value={targetDraft}
                                    onChange={(e) => setTargetDraft(e.target.value)}
                                    className="w-16 px-2 py-1 text-xs text-right border border-slate-300 rounded"
                                  />
                                  <button
                                    type="button"
                                    disabled={savingClassEdit}
                                    onClick={() => void handleSaveClassEdit(cls.id)}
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
                                  <span className="text-slate-700">
                                    {formatNumber(counts.target, lang)}
                                  </span>
                                  {exceeded && (
                                    <span className="text-[11px] text-emerald-700 font-semibold">
                                      +{formatNumber(counts.newAdmittedCount - counts.target, lang)}
                                    </span>
                                  )}
                                  {canEditClasses && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingClassId(cls.id);
                                        setTargetDraft(String(cls.targetSeats));
                                        setPrevDraft(String(cls.previousCount ?? 0));
                                      }}
                                      className="p-1 text-slate-400 hover:text-[#0B2545] rounded cursor-pointer"
                                      title={
                                        lang === 'bn'
                                          ? 'পূর্ববর্তী ও লক্ষ্যমাত্রা এডিট করুন'
                                          : 'Edit previous count & target'
                                      }
                                    >
                                      <Edit3 className="w-3 h-3" />
                                    </button>
                                  )}
                                </span>
                              )}
                            </td>

                            <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-emerald-700 whitespace-nowrap">
                              {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(counts.nextRoll, lang)}
                            </td>

                            <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-2.5">
                                {canModifyClass(cls.id) &&
                                  counts.previousCount > existingRowsCount && (
                                    <button
                                      type="button"
                                      disabled={generatingId === cls.id}
                                      onClick={async () => {
                                        setGeneratingId(cls.id);
                                        setActionError(null);
                                        try {
                                          await onGeneratePreviousRolls(cls, counts.previousCount);
                                        } catch (err) {
                                          setActionError(
                                            err instanceof Error
                                              ? err.message
                                              : lang === 'bn'
                                                ? 'পূর্ববর্তী রোল তৈরি করা যায়নি'
                                                : 'Failed to generate rolls'
                                          );
                                        } finally {
                                          setGeneratingId(null);
                                        }
                                      }}
                                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 disabled:opacity-60 cursor-pointer"
                                      title={
                                        lang === 'bn'
                                          ? `রোল ১ থেকে ${formatNumber(counts.previousCount, 'bn')} তালিকা তৈরি করুন`
                                          : `Create Roll 1–${counts.previousCount} roster`
                                      }
                                    >
                                      <UserPlus className="w-3 h-3" />
                                      <span>
                                        {generatingId === cls.id
                                          ? '...'
                                          : lang === 'bn'
                                            ? `১–${formatNumber(counts.previousCount, 'bn')} রোল তৈরি`
                                            : `Gen 1–${counts.previousCount}`}
                                      </span>
                                    </button>
                                  )}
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
    </div>
  );
}
