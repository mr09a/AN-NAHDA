import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ClipboardPaste,
  HelpCircle,
  Loader2,
  Save,
  Sparkles,
  UserPlus,
  UserX,
  X,
} from 'lucide-react';
import { useBackLayer } from '../../lib/backNavigation';
import { formatNumber } from '../../lib/i18n';
import { EXAM_TERMS, examTermLabel, normalizeExamYear } from '../../lib/reportCard';
import {
  buildBatchFromResolvedSections,
  matchStudentInClass,
  matchSubjectFromHeader,
  recomputeSectionValidation,
  resolveMarkList,
  type ResolvedClassSection,
} from '../../lib/v2/smartMarkListParser';
import { resolveCohortForClassYear } from '../../lib/promotionLifecycle';
import type {
  AcademicClass,
  ExamResult,
  ExamScheduleEntry,
  ExamSubject,
  ExamTerm,
  LangMode,
  StudentAdmission,
  StudentEnrollmentHistory,
} from '../../types/madrasa';

import type { BatchExamSaveOutcome } from '../../lib/workspaceService';

interface SmartListMarksModalProps {
  open: boolean;
  onClose: () => void;
  lang: LangMode;
  classes: AcademicClass[];
  students: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  examSchedules?: ExamScheduleEntry[];
  adminLockOverride?: boolean;
  examSubjects: ExamSubject[];
  existingResults: ExamResult[];
  editableClassIds: string[] | null;
  defaultClassId: string;
  defaultYear: string;
  defaultTerm: ExamTerm;
  yearOptions: string[];
  onSaveResultsBatch: (
    entries: Array<{
      result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>;
      studentName: string;
      studentRoll?: number | null;
      changedSubjectIds?: string[];
      removedSubjectIds?: string[];
    }>,
    contextLabel?: string
  ) => Promise<BatchExamSaveOutcome | void>;
  onQuickAddStudent?: (classId: string, nameBn: string) => Promise<StudentAdmission | null>;
  onNotify?: (msg: string) => void;
}

type ModalStep = 'paste' | 'review' | 'done';

const SAMPLE_PLACEHOLDER_BN = `২য় শ্রেণি
গণিত — সাধারণ জ্ঞান
১। আক্তারিনা — ৭৫ — ৩৮
২। সামিয়া — ৭৩ — ৪৭

১ম শ্রেণি
বাংলা — গণিত
১। আবু হুজাইফা — ৮৯ — ৭৩
২। তানভীর — ৯০ — ৮৭`;

export function SmartListMarksModal({
  open,
  onClose,
  lang,
  classes,
  students,
  enrollmentHistory = [],
  examSchedules = [],
  adminLockOverride = false,
  examSubjects,
  existingResults,
  editableClassIds,
  defaultClassId,
  defaultYear,
  defaultTerm,
  yearOptions,
  onSaveResultsBatch,
  onQuickAddStudent,
  onNotify,
}: SmartListMarksModalProps) {
  const bn = lang === 'bn';
  const [step, setStep] = useState<ModalStep>('paste');
  const [examYear, setExamYear] = useState(() => normalizeExamYear(defaultYear));
  const [term, setTerm] = useState<ExamTerm>(defaultTerm);
  const [fallbackClassId, setFallbackClassId] = useState<string>(defaultClassId);
  const [rawText, setRawText] = useState('');
  const [sections, setSections] = useState<ResolvedClassSection[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [confirmSaveStep, setConfirmSaveStep] = useState(false);
  const [quickAddingRowId, setQuickAddingRowId] = useState<string | null>(null);
  const [quickAddedStudents, setQuickAddedStudents] = useState<StudentAdmission[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [doneSummary, setDoneSummary] = useState<{
    studentCount: number;
    skippedCount: number;
    classBreakdown: Array<{ classId: string; classNameBn: string; count: number }>;
    offlineQueued: boolean;
  } | null>(null);

  const wasOpenRef = useRef(open);
  useEffect(() => {
    if (open && !wasOpenRef.current) {
      setExamYear(normalizeExamYear(defaultYear));
      setTerm(defaultTerm);
      setFallbackClassId(defaultClassId);
      setSaveError(null);
      setParseError(null);
      if (step === 'done') {
        setStep('paste');
        setRawText('');
        setSections([]);
        setConfirmOverwrite(false);
        setConfirmSaveStep(false);
        setQuickAddedStudents([]);
        setDoneSummary(null);
      }
    }
    wasOpenRef.current = open;
  }, [open, defaultYear, defaultTerm, defaultClassId, step]);

  useBackLayer(open, 'smart-list-marks-modal', () => {
    if (!saving) onClose();
  });

  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );

  const classById = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c])),
    [sortedClasses]
  );

  const examTitle = bn
    ? `${examTermLabel(term, 'bn')} পরীক্ষা ${formatNumber(examYear, 'bn')}`
    : `${examTermLabel(term, 'en')} Exam ${examYear}`;

  const allStudents = useMemo(() => {
    if (quickAddedStudents.length === 0) return students;
    const seen = new Set(students.map((s) => s.id));
    return [...students, ...quickAddedStudents.filter((s) => !seen.has(s.id))];
  }, [students, quickAddedStudents]);

  const prepared = useMemo(
    () =>
      buildBatchFromResolvedSections({
        sections,
        classes: sortedClasses,
        students: allStudents,
        examSubjects,
        existingResults,
        examYear,
        term,
        examTitle,
        examSchedules,
        adminLockOverride,
      }),
    [
      sections,
      sortedClasses,
      allStudents,
      examSubjects,
      existingResults,
      examYear,
      term,
      examTitle,
      examSchedules,
      adminLockOverride,
    ]
  );

  const confirmSummary = useMemo(() => {
    return sections
      .map((sec) => {
        if (!sec.classId) return null;
        const secClassId = sec.classId;
        const cls = classById.get(secClassId);
        const classSubjs = examSubjects.filter((s) => s.classId === secClassId);
        const mappedSubjects = sec.rawSubjectHeaders
          .map((_, idx) => {
            if (sec.excludedSubjectIndexes.includes(idx)) return null;
            const sId = sec.subjectIds[idx];
            const found = sId ? classSubjs.find((cs) => cs.id === sId) : undefined;
            return found ? (bn ? found.nameBn : found.nameEn || found.nameBn) : null;
          })
          .filter((name): name is string => Boolean(name));
        const activeRows = sec.rows.filter((r) => r.included && r.selectedStudentId);
        if (activeRows.length === 0 || mappedSubjects.length === 0) return null;
        return {
          classId: secClassId,
          className: cls ? (bn ? cls.nameBn : cls.nameEn || cls.nameBn) : secClassId,
          subjectNames: mappedSubjects,
          count: activeRows.length,
        };
      })
      .filter(
        (x): x is { classId: string; className: string; subjectNames: string[]; count: number } =>
          Boolean(x)
      );
  }, [sections, classById, examSubjects, bn]);

  const stats = useMemo(() => {
    let total = 0;
    let matched = 0;
    let ambiguous = 0;
    let unmatched = 0;
    let alerts = 0;
    for (const sec of sections) {
      for (const r of sec.rows) {
        total += 1;
        if (r.selectedStudentId) matched += 1;
        else if (r.status === 'ambiguous') ambiguous += 1;
        else unmatched += 1;
        if (
          r.included &&
          (r.duplicateStudent ||
            r.overMaxFlags.some(Boolean) ||
            r.invalidFlags.some(Boolean) ||
            r.autoSplit)
        ) {
          alerts += 1;
        }
      }
    }
    return { total, matched, ambiguous, unmatched, alerts };
  }, [sections]);

  if (!open) return null;

  const resetAll = () => {
    setStep('paste');
    setRawText('');
    setSections([]);
    setParseError(null);
    setSaveError(null);
    setConfirmOverwrite(false);
    setConfirmSaveStep(false);
    setQuickAddedStudents([]);
    setDoneSummary(null);
  };

  const handleMatchNames = () => {
    setParseError(null);
    setSaveError(null);
    setConfirmOverwrite(false);
    setConfirmSaveStep(false);
    if (!rawText.trim()) {
      setParseError(
        bn
          ? 'আগে লিষ্টটি কপি করে উপরের ঘরে বসান।'
          : 'Please paste a mark list first.'
      );
      return;
    }
    const resolved = resolveMarkList({
      rawText,
      classes: sortedClasses,
      students: allStudents,
      enrollmentHistory,
      examSubjects,
      existingResults,
      examYear,
      term,
      defaultClassId: fallbackClassId || sortedClasses[0]?.id || null,
      editableClassIds,
    });
    if (resolved.length === 0) {
      setParseError(
        bn
          ? 'কোনো শিক্ষার্থীর নাম ও নম্বর শনাক্ত করা যায়নি। উদাহরণ অনুযায়ী লিষ্ট বসান (যেমন: ১। নাম — ৭৫ — ৩৮)।'
          : 'Could not detect any student mark rows. Please check the format.'
      );
      return;
    }
    setSections(resolved);
    setStep('review');
  };

  const updateSection = (
    secId: string,
    updater: (sec: ResolvedClassSection) => ResolvedClassSection
  ) => {
    setConfirmOverwrite(false);
    setConfirmSaveStep(false);
    setSaveError(null);
    setSections((prev) =>
      prev.map((sec) => {
        if (sec.id !== secId) return sec;
        return recomputeSectionValidation(
          updater(sec),
          examSubjects,
          existingResults,
          examYear,
          term,
          editableClassIds
        );
      })
    );
  };

  const handleSectionClassChange = (secId: string, nextClassId: string) => {
    updateSection(secId, (sec) => {
      const nextClassSubjects = examSubjects.filter((s) => s.classId === nextClassId);
      const nextClassStudents = resolveCohortForClassYear({
        classId: nextClassId,
        academicYear: examYear,
        students: allStudents,
        enrollmentHistory,
      });
      const subjectIds = sec.rawSubjectHeaders.map(
        (h) => matchSubjectFromHeader(h, nextClassSubjects)?.id ?? null
      );
      const rows = sec.rows.map((r) => {
        const m = matchStudentInClass(r.rawName, nextClassStudents);
        return {
          ...r,
          status: m.status,
          selectedStudentId: m.winnerId,
          candidates: m.candidates,
          included: m.status === 'matched',
        };
      });
      return { ...sec, classId: nextClassId, subjectIds, rows };
    });
  };

  const handleSubjectMapChange = (secId: string, colIdx: number, nextSubjectId: string) => {
    updateSection(secId, (sec) => {
      const nextIds = [...sec.subjectIds];
      nextIds[colIdx] = nextSubjectId || null;
      const nextExcluded = sec.excludedSubjectIndexes.filter((i) => i !== colIdx);
      return { ...sec, subjectIds: nextIds, excludedSubjectIndexes: nextExcluded };
    });
  };

  const handleToggleExcludeSubject = (secId: string, colIdx: number) => {
    updateSection(secId, (sec) => {
      const exists = sec.excludedSubjectIndexes.includes(colIdx);
      const nextExcluded = exists
        ? sec.excludedSubjectIndexes.filter((i) => i !== colIdx)
        : [...sec.excludedSubjectIndexes, colIdx];
      return { ...sec, excludedSubjectIndexes: nextExcluded };
    });
  };

  const handleRowStudentSelect = (secId: string, rowId: string, studentId: string) => {
    updateSection(secId, (sec) => ({
      ...sec,
      rows: sec.rows.map((r) =>
        r.id !== rowId
          ? r
          : {
              ...r,
              selectedStudentId: studentId || null,
              status: studentId ? 'matched' : r.candidates.length > 1 ? 'ambiguous' : 'unmatched',
              included: Boolean(studentId),
            }
      ),
    }));
  };

  const handleRowIncludeToggle = (secId: string, rowId: string, checked: boolean) => {
    updateSection(secId, (sec) => ({
      ...sec,
      rows: sec.rows.map((r) => (r.id === rowId ? { ...r, included: checked } : r)),
    }));
  };

  const handleRowMarkChange = (
    secId: string,
    rowId: string,
    colIdx: number,
    value: string
  ) => {
    updateSection(secId, (sec) => ({
      ...sec,
      rows: sec.rows.map((r) => {
        if (r.id !== rowId) return r;
        const nextValues = [...r.editedValues];
        nextValues[colIdx] = value;
        return { ...r, editedValues: nextValues };
      }),
    }));
  };

  const handleSaveAll = async () => {
    setSaveError(null);
    if (prepared.blockingErrors.length > 0) {
      setSaveError(prepared.blockingErrors[0]);
      return;
    }
    if (prepared.studentCount === 0) {
      setSaveError(
        bn
          ? 'সেভ করার মতো কোনো শিক্ষার্থী নির্বাচিত নেই।'
          : 'No students are selected to save.'
      );
      return;
    }
    if (!confirmSaveStep) {
      setConfirmSaveStep(true);
      if (prepared.overwriteCount > 0) setConfirmOverwrite(true);
      return;
    }

    setSaving(true);
    try {
      const classNames = prepared.classBreakdown.map((b) => b.classNameBn).join(', ');
      const outcome = await onSaveResultsBatch(
        prepared.entries,
        `লিষ্ট থেকে নম্বর (${classNames}) — ${examTitle}`
      );
      const queuedCount = outcome?.queuedStudentIds?.length ?? 0;
      const offlineQueued =
        (typeof navigator !== 'undefined' && navigator.onLine === false) ||
        queuedCount > 0;
      setDoneSummary({
        studentCount: prepared.studentCount,
        skippedCount: prepared.skippedCount,
        classBreakdown: prepared.classBreakdown,
        offlineQueued,
      });
      setStep('done');
      onNotify?.(
        offlineQueued
          ? bn
            ? `নেট সমস্যায় ${formatNumber(queuedCount || prepared.studentCount, 'bn')} জন শিক্ষার্থীর নম্বর ফোনে জমা আছে — নেট এলেই অটো সেভ হবে`
            : `Offline/network issue — ${queuedCount || prepared.studentCount} mark(s) queued on device and will auto-sync`
          : bn
            ? `${formatNumber(prepared.studentCount, 'bn')} জন শিক্ষার্থীর নম্বর একসাথে সেভ হয়েছে`
            : `Saved marks for ${prepared.studentCount} student(s)`
      );
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : bn
            ? 'নম্বর সেভ করতে সমস্যা হয়েছে। আবার চেষ্টা করুন।'
            : 'Failed to save marks. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-2 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={bn ? 'লিষ্ট থেকে নম্বর বসান' : 'Paste Marks from List'}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 sm:px-6 py-3.5 bg-[#092C44] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center shrink-0">
              <ClipboardPaste className="w-5 h-5 text-[#F3D98B]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-sm sm:text-base font-bold truncate">
                {bn ? 'লিষ্ট থেকে নম্বর বসান' : 'Enter Marks from Pasted List'}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                {step === 'paste'
                  ? bn
                    ? 'ধাপ ১/৪: লিষ্ট কপি করে বসান — নাম মেলানো হবে ফোনের জমা তথ্য থেকে'
                    : 'Step 1/4: Paste your list — matched locally from cached roster'
                  : step === 'review'
                    ? bn
                      ? 'ধাপ ৩/৪: মিলিয়ে দেখুন — এখনো সার্ভারে কিছু যায়নি'
                      : 'Step 3/4: Review & fix — nothing has been sent to server yet'
                    : bn
                      ? 'ধাপ ৪/৪: সম্পন্ন হয়েছে'
                      : 'Step 4/4: Done'}
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onClose}
            className="p-2 rounded-xl text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer shrink-0 disabled:opacity-50"
            aria-label={bn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
          {step === 'paste' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    {bn ? 'শিক্ষাবর্ষ' : 'Exam Year'}
                  </span>
                  <select
                    value={examYear}
                    onChange={(e) => setExamYear(e.target.value)}
                    className="w-full min-h-[40px] px-3 text-sm bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {yearOptions.map((y) => (
                      <option key={y} value={y}>
                        {formatNumber(y, lang)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    {bn ? 'পরীক্ষা / টার্ম' : 'Exam Term'}
                  </span>
                  <select
                    value={term}
                    onChange={(e) => setTerm(e.target.value as ExamTerm)}
                    className="w-full min-h-[40px] px-3 text-sm bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {EXAM_TERMS.map((t) => (
                      <option key={t.key} value={t.key}>
                        {bn ? t.bn : t.en}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    {bn ? 'ডিফল্ট শ্রেণি (লিষ্টে না লিখলে)' : 'Default Class'}
                  </span>
                  <select
                    value={fallbackClassId}
                    onChange={(e) => setFallbackClassId(e.target.value)}
                    className="w-full min-h-[40px] px-3 text-sm bg-slate-50 border border-slate-300 rounded-xl"
                  >
                    {sortedClasses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {bn ? c.nameBn : c.nameEn}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs sm:text-sm font-bold text-slate-800">
                    {bn ? 'এখানে লিষ্টটি পেস্ট করুন' : 'Paste your mark list here'}
                  </label>
                  <span className="text-[11px] font-medium text-[#136F46] bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-lg">
                    {bn
                      ? 'বাংলা/ইংরেজি সংখ্যা · ড্যাশ/কমা · একাধিক শ্রেণি একসাথে চলবে'
                      : 'Bangla/English digits · dashes/commas · multi-class supported'}
                  </span>
                </div>
                <textarea
                  value={rawText}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    setParseError(null);
                  }}
                  rows={11}
                  placeholder={SAMPLE_PLACEHOLDER_BN}
                  className="w-full p-3.5 text-sm leading-relaxed bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-[#092C44]/30 focus:border-[#092C44] font-sans"
                />
                <p className="text-xs text-slate-500">
                  {bn
                    ? 'টিপস: অনুপস্থিত থাকলে "Ab" বা "অনুপস্থিত" লিখতে পারেন। নাম আংশিক লিখলেও অ্যাপ ওই শ্রেণির ভেতর থেকে খুঁজে নেবে। লিষ্ট জোড়া লেগে থাকলেও নিজে আলাদা করার চেষ্টা করবে।'
                    : 'Tip: Use "Ab" or "অনুপস্থিত" for absent students. Partial names are matched strictly inside each class.'}
                </p>
              </div>

              {parseError && (
                <div className="rounded-xl border border-red-300 bg-red-50 px-3.5 py-2.5 text-xs sm:text-sm text-red-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{parseError}</span>
                </div>
              )}
            </>
          )}

          {step === 'review' && (
            <>
              {/* Compact Summary Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-center">
                  <p className="text-[11px] text-slate-500">{bn ? 'মোট সারি' : 'Rows'}</p>
                  <p className="font-mono-tabular text-base font-bold text-[#092C44]">
                    {formatNumber(stats.total, lang)}
                  </p>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-2.5 text-center">
                  <p className="text-[11px] text-emerald-700">{bn ? 'মিলেছে' : 'Matched'}</p>
                  <p className="font-mono-tabular text-base font-bold text-emerald-800">
                    {formatNumber(stats.matched, lang)}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-center">
                  <p className="text-[11px] text-red-700">{bn ? 'কোনজন?' : 'Ambiguous'}</p>
                  <p className="font-mono-tabular text-base font-bold text-red-800">
                    {formatNumber(stats.ambiguous, lang)}
                  </p>
                </div>
                <div className="rounded-xl border border-red-200 bg-red-50 p-2.5 text-center">
                  <p className="text-[11px] text-red-700">{bn ? 'পাওয়া যায়নি' : 'Not Found'}</p>
                  <p className="font-mono-tabular text-base font-bold text-red-800">
                    {formatNumber(stats.unmatched, lang)}
                  </p>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-center">
                  <p className="text-[11px] text-amber-800">{bn ? 'সতর্কতা' : 'Alerts'}</p>
                  <p className="font-mono-tabular text-base font-bold text-amber-900">
                    {formatNumber(stats.alerts, lang)}
                  </p>
                </div>
                <div className="rounded-xl border border-sky-200 bg-sky-50 p-2.5 text-center">
                  <p className="text-[11px] text-sky-800">{bn ? 'আগের নম্বর বদলাবে' : 'Overwrites'}</p>
                  <p className="font-mono-tabular text-base font-bold text-sky-900">
                    {formatNumber(prepared.overwriteCount, lang)}
                  </p>
                </div>
              </div>

              {sections.map((sec) => {
                const cls = sec.classId ? classById.get(sec.classId) : undefined;
                const classStudents = sec.classId
                  ? resolveCohortForClassYear({
                      classId: sec.classId,
                      academicYear: examYear,
                      students: allStudents,
                      enrollmentHistory,
                    })
                  : [];
                const classSubjects = sec.classId
                  ? examSubjects
                      .filter((s) => s.classId === sec.classId)
                      .sort((a, b) => a.order - b.order)
                  : [];

                return (
                  <section
                    key={sec.id}
                    className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
                  >
                    {/* Section header */}
                    <div className="px-3.5 sm:px-4 py-3 bg-slate-50 border-b border-slate-200 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={sec.classId || ''}
                            onChange={(e) => handleSectionClassChange(sec.id, e.target.value)}
                            className="min-h-[36px] px-3 text-xs sm:text-sm font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg"
                          >
                            <option value="">
                              {bn ? '-- শ্রেণি নির্বাচন করুন --' : '-- Select class --'}
                            </option>
                            {sortedClasses.map((c) => (
                              <option key={c.id} value={c.id}>
                                {bn ? c.nameBn : c.nameEn}
                              </option>
                            ))}
                          </select>
                          {sec.rawClassHeader && (
                            <span className="text-[11px] text-slate-500">
                              ({bn ? 'লিষ্টে:' : 'List:'} {sec.rawClassHeader})
                            </span>
                          )}
                          {!sec.hasPermission && sec.classId && (
                            <span className="text-[11px] font-bold text-red-700 bg-red-100 px-2 py-0.5 rounded-lg">
                              {bn ? 'এই শ্রেণিতে নম্বর বসানোর অনুমতি নেই' : 'No edit permission'}
                            </span>
                          )}
                        </div>
                        <span className="text-xs font-semibold text-slate-600">
                          {bn
                            ? `${formatNumber(sec.rows.length, 'bn')} জন`
                            : `${sec.rows.length} row(s)`}
                        </span>
                      </div>

                      {/* Subject mapping strip */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                        {sec.rawSubjectHeaders.map((rawSubj, idx) => {
                          const mappedId = sec.subjectIds[idx] || '';
                          const excluded = sec.excludedSubjectIndexes.includes(idx);
                          const mappedSubj = classSubjects.find((s) => s.id === mappedId);
                          const unmatched = !excluded && !mappedId;
                          return (
                            <div
                              key={`${sec.id}-col-${idx}`}
                              className={`p-2 rounded-xl border text-xs space-y-1.5 ${
                                excluded
                                  ? 'bg-slate-100 border-slate-200 opacity-60'
                                  : unmatched
                                    ? 'bg-red-50 border-red-300'
                                    : 'bg-white border-emerald-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-bold text-slate-800 truncate">
                                  {bn ? `কলাম ${formatNumber(idx + 1, 'bn')}: ` : `Col ${idx + 1}: `}
                                  {rawSubj}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => handleToggleExcludeSubject(sec.id, idx)}
                                  className="text-[10px] font-bold px-1.5 py-0.5 rounded border border-slate-300 bg-white hover:bg-slate-50 cursor-pointer shrink-0"
                                >
                                  {excluded ? (bn ? 'চালু' : 'Include') : bn ? 'বাদ' : 'Skip'}
                                </button>
                              </div>
                              {!excluded && (
                                <select
                                  value={mappedId}
                                  onChange={(e) =>
                                    handleSubjectMapChange(sec.id, idx, e.target.value)
                                  }
                                  className={`w-full min-h-[32px] px-2 text-xs rounded-lg border ${
                                    unmatched
                                      ? 'border-red-400 bg-white text-red-900'
                                      : 'border-slate-300 bg-slate-50 text-slate-800'
                                  }`}
                                >
                                  <option value="">
                                    {bn ? '-- বিষয় মেলান --' : '-- Map subject --'}
                                  </option>
                                  {classSubjects.map((subj) => (
                                    <option key={subj.id} value={subj.id}>
                                      {bn ? subj.nameBn : subj.nameEn || subj.nameBn} (
                                      {bn
                                        ? `পূর্ণমান ${formatNumber(subj.fullMarks, 'bn')}`
                                        : `Max ${subj.fullMarks}`}
                                      )
                                    </option>
                                  ))}
                                </select>
                              )}
                              {!excluded && mappedSubj && (
                                <p className="text-[10px] text-emerald-700 font-medium">
                                  {bn
                                    ? `পূর্ণমান: ${formatNumber(mappedSubj.fullMarks, 'bn')} · পাস: ${formatNumber(mappedSubj.passMarks, 'bn')}`
                                    : `Full: ${mappedSubj.fullMarks} · Pass: ${mappedSubj.passMarks}`}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                      {classSubjects.length === 0 && sec.classId && (
                        <p className="text-xs font-bold text-red-700">
                          {bn
                            ? `${cls?.nameBn || ''}-এ এখনো কোনো বিষয় সেট করা নেই। আগে রেজাল্ট পেজে বিষয় লোড করুন।`
                            : `No subjects configured for ${cls?.nameEn || ''}.`}
                        </p>
                      )}
                    </div>

                    {/* Rows */}
                    <div className="divide-y divide-slate-100">
                      {sec.rows.map((row) => {
                        const chosen = row.selectedStudentId
                          ? classStudents.find((s) => s.id === row.selectedStudentId)
                          : undefined;
                        const rowHasError =
                          row.included &&
                          (!row.selectedStudentId ||
                            row.duplicateStudent ||
                            row.overMaxFlags.some(Boolean) ||
                            row.invalidFlags.some(Boolean));

                        return (
                          <div
                            key={row.id}
                            className={`px-3.5 sm:px-4 py-3 space-y-2 ${
                              !row.included
                                ? 'bg-slate-50/70 opacity-65'
                                : rowHasError
                                  ? 'bg-red-50/60'
                                  : row.autoSplit
                                    ? 'bg-amber-50/30'
                                    : 'bg-white'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                              {/* Checkbox + Status */}
                              <div className="flex items-center gap-2 sm:w-44 shrink-0">
                                <input
                                  type="checkbox"
                                  checked={row.included}
                                  onChange={(e) =>
                                    handleRowIncludeToggle(sec.id, row.id, e.target.checked)
                                  }
                                  className="w-4 h-4 accent-[#136F46] cursor-pointer shrink-0"
                                />
                                {row.selectedStudentId && !row.duplicateStudent ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-800 bg-emerald-100 px-2 py-0.5 rounded-lg">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    {bn ? 'মিলেছে' : 'Matched'}
                                  </span>
                                ) : row.status === 'ambiguous' ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-800 bg-red-100 px-2 py-0.5 rounded-lg">
                                    <HelpCircle className="w-3.5 h-3.5" />
                                    {bn ? 'কোনজন?' : 'Which?'}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-red-800 bg-red-100 px-2 py-0.5 rounded-lg">
                                    <UserX className="w-3.5 h-3.5" />
                                    {row.duplicateStudent
                                      ? bn
                                        ? 'ডুপ্লিকেট'
                                        : 'Duplicate'
                                      : bn
                                        ? 'পাওয়া যায়নি'
                                        : 'Not found'}
                                  </span>
                                )}
                              </div>

                              {/* Student selector & raw name */}
                              <div className="flex-1 min-w-0 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                  <span className="font-bold text-slate-800">
                                    {row.serial !== null
                                      ? `${formatNumber(row.serial, lang)}। `
                                      : ''}
                                    {row.rawName}
                                  </span>
                                  {chosen && (
                                    <span
                                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-sm font-extrabold font-mono-tabular border ${
                                        row.candidates.length > 1
                                          ? 'bg-amber-100 text-amber-950 border-amber-400'
                                          : 'bg-[#092C44]/10 text-[#092C44] border-[#092C44]/20'
                                      }`}
                                    >
                                      {bn
                                        ? `রোল ${formatNumber(chosen.classRoll ?? '-', 'bn')}`
                                        : `Roll ${chosen.classRoll ?? '-'}`}
                                    </span>
                                  )}
                                  {!chosen && row.status === 'ambiguous' && (
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-extrabold bg-red-100 text-red-900 border border-red-300">
                                      {bn ? 'একই নামে একাধিক ছাত্র — রোল মিলিয়ে বেছে নিন' : 'Duplicate name — pick by roll'}
                                    </span>
                                  )}
                                  {row.autoSplit && (
                                    <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">
                                      {bn ? 'জোড়া লাইন থেকে আলাদা' : 'Auto-split'}
                                    </span>
                                  )}
                                </div>
                                {!chosen && row.status === 'unmatched' && onQuickAddStudent && sec.classId && (
                                  <button
                                    type="button"
                                    disabled={quickAddingRowId === row.id}
                                    onClick={async () => {
                                      const targetClassId = sec.classId;
                                      if (!targetClassId) return;
                                      setQuickAddingRowId(row.id);
                                      setSaveError(null);
                                      try {
                                        const created = await onQuickAddStudent(targetClassId, row.rawName);
                                        if (created) {
                                          setQuickAddedStudents((prev) => [...prev, created]);
                                          handleRowStudentSelect(sec.id, row.id, created.id);
                                        }
                                      } catch (err) {
                                        setSaveError(
                                          err instanceof Error
                                            ? err.message
                                            : bn
                                              ? 'নতুন ছাত্র যোগ করা যায়নি'
                                              : 'Failed to quick-add student'
                                        );
                                      } finally {
                                        setQuickAddingRowId(null);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold text-[#136F46] bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                                  >
                                    {quickAddingRowId === row.id ? (
                                      <Loader2 className="w-3 h-3 animate-spin" />
                                    ) : (
                                      <UserPlus className="w-3 h-3" />
                                    )}
                                    <span>
                                      {bn ? 'নতুন ছাত্র যোগ করুন' : 'Quick add student'}
                                    </span>
                                  </button>
                                )}
                                <select
                                  value={row.selectedStudentId || ''}
                                  onChange={(e) =>
                                    handleRowStudentSelect(sec.id, row.id, e.target.value)
                                  }
                                  className={`w-full min-h-[34px] px-2.5 text-xs rounded-lg border ${
                                    !row.selectedStudentId && row.included
                                      ? 'border-red-400 bg-white text-red-900'
                                      : 'border-slate-300 bg-slate-50 text-slate-800'
                                  }`}
                                >
                                  <option value="">
                                    {row.status === 'ambiguous'
                                      ? bn
                                        ? '-- কোনজন বেছে নিন --'
                                        : '-- Select which student --'
                                      : bn
                                        ? '-- শিক্ষার্থী নির্বাচন করুন (বা বাদ দিন) --'
                                        : '-- Select student (or skip) --'}
                                  </option>
                                  {row.candidates.length > 0 && (
                                    <optgroup label={bn ? 'সম্ভাব্য মিল' : 'Best Matches'}>
                                      {row.candidates.map((c) => (
                                        <option key={`cand-${c.student.id}`} value={c.student.id}>
                                          {bn ? 'রোল' : 'Roll'} {formatNumber(c.student.classRoll ?? '-', lang)} —{' '}
                                          {c.student.nameBn}
                                          {c.student.nameEn ? ` (${c.student.nameEn})` : ''}
                                        </option>
                                      ))}
                                    </optgroup>
                                  )}
                                  <optgroup label={bn ? 'এই শ্রেণির সবাই' : 'All in Class'}>
                                    {classStudents.map((s) => (
                                      <option key={s.id} value={s.id}>
                                        {bn ? 'রোল' : 'Roll'} {formatNumber(s.classRoll ?? '-', lang)} — {s.nameBn}
                                      </option>
                                    ))}
                                  </optgroup>
                                </select>
                              </div>

                              {/* Editable marks per subject */}
                              <div className="flex flex-wrap items-start gap-2 shrink-0">
                                {sec.rawSubjectHeaders.map((rawSubj, idx) => {
                                  if (sec.excludedSubjectIndexes.includes(idx)) return null;
                                  const subjId = sec.subjectIds[idx];
                                  const subj = subjId
                                    ? classSubjects.find((s) => s.id === subjId)
                                    : undefined;
                                  const isOverMax = row.overMaxFlags[idx];
                                  const isInvalid = row.invalidFlags[idx];
                                  const isAbsent = row.absentFlags[idx];
                                  const prevMark = row.previousMarks[idx];
                                  const val = row.editedValues[idx] ?? '';
                                  const numVal = Number(val);
                                  const willOverwrite =
                                    prevMark !== null &&
                                    !isInvalid &&
                                    val !== '' &&
                                    (isAbsent ? 0 : Math.round(numVal)) !== prevMark;

                                  return (
                                    <div key={`${row.id}-m-${idx}`} className="w-24 sm:w-28 space-y-0.5">
                                      <label className="block text-[10px] font-bold text-slate-600 truncate">
                                        {subj ? (bn ? subj.nameBn : subj.nameEn || subj.nameBn) : rawSubj}
                                      </label>
                                      <input
                                        type="text"
                                        inputMode="decimal"
                                        value={val}
                                        onChange={(e) =>
                                          handleRowMarkChange(sec.id, row.id, idx, e.target.value)
                                        }
                                        className={`w-full min-h-[34px] px-2 text-xs font-mono-tabular font-bold rounded-lg border text-center ${
                                          isOverMax || isInvalid
                                            ? 'border-red-500 bg-red-50 text-red-900'
                                            : isAbsent
                                              ? 'border-sky-300 bg-sky-50 text-sky-900'
                                              : willOverwrite
                                                ? 'border-amber-400 bg-amber-50 text-amber-950'
                                                : 'border-slate-300 bg-white text-slate-900'
                                        }`}
                                      />
                                      {isOverMax && subj && (
                                        <p className="text-[10px] font-bold text-red-700 leading-tight">
                                          {bn
                                            ? `পূর্ণমান ${formatNumber(subj.fullMarks, 'bn')}!`
                                            : `Max ${subj.fullMarks}!`}
                                        </p>
                                      )}
                                      {isInvalid && !isOverMax && (
                                        <p className="text-[10px] font-bold text-red-700 leading-tight">
                                          {bn ? 'সঠিক নম্বর দিন' : 'Invalid'}
                                        </p>
                                      )}
                                      {!isInvalid && !isOverMax && willOverwrite && (
                                        <p className="text-[10px] font-bold text-amber-800 leading-tight">
                                          {bn
                                            ? `আগে ${formatNumber(prevMark!, 'bn')} → বদলাবে`
                                            : `Was ${prevMark}`}
                                        </p>
                                      )}
                                      {!isInvalid && !isOverMax && !willOverwrite && isAbsent && (
                                        <p className="text-[10px] text-sky-700 leading-tight">
                                          {bn ? 'অনুপস্থিত (০)' : 'Absent (0)'}
                                        </p>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {prepared.blockingErrors.length > 0 && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-900 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {bn
                      ? `সেভ করার আগে ${formatNumber(prepared.blockingErrors.length, 'bn')}টি সমস্যা ঠিক করুন:`
                      : `Fix ${prepared.blockingErrors.length} issue(s) before saving:`}
                  </p>
                  <ul className="list-disc pl-5 space-y-0.5">
                    {prepared.blockingErrors.slice(0, 5).map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                    {prepared.blockingErrors.length > 5 && (
                      <li>
                        {bn
                          ? `আরও ${formatNumber(prepared.blockingErrors.length - 5, 'bn')}টি সমস্যা রয়েছে...`
                          : `${prepared.blockingErrors.length - 5} more...`}
                      </li>
                    )}
                  </ul>
                </div>
              )}

              {confirmSaveStep && (
                <div
                  className={`rounded-xl border p-3.5 text-xs sm:text-sm space-y-2 ${
                    prepared.overwriteCount > 0
                      ? 'border-amber-400 bg-amber-50 text-amber-950'
                      : 'border-[#136F46]/40 bg-emerald-50 text-emerald-950'
                  }`}
                >
                  <p className="font-bold">
                    {bn
                      ? 'চূড়ান্ত যাচাই (সেভ করার আগে মিলিয়ে নিন):'
                      : 'Final confirmation (verify before saving):'}
                  </p>
                  <ul className="space-y-1 text-xs">
                    {confirmSummary.map((item) => (
                      <li key={item.classId} className="font-semibold">
                        • {item.className} — {bn ? 'বিষয়:' : 'Subject:'}{' '}
                        <span className="underline">{item.subjectNames.join(', ')}</span> —{' '}
                        {bn
                          ? `${formatNumber(item.count, 'bn')} জন শিক্ষার্থী`
                          : `${item.count} student(s)`}
                      </li>
                    ))}
                  </ul>
                  <p className="text-xs font-medium">
                    {bn
                      ? `মোট সেভ হবে: ${formatNumber(prepared.studentCount, 'bn')} জন${
                          prepared.overwriteCount > 0
                            ? ` · আগের নম্বর বদলাবে: ${formatNumber(prepared.overwriteCount, 'bn')} জন`
                            : ''
                        }${
                          prepared.skippedCount > 0
                            ? ` · বাদ দেওয়া হবে: ${formatNumber(prepared.skippedCount, 'bn')} জন`
                            : ''
                        }। সব ঠিক থাকলে আবার “নিশ্চিত করে সব সেভ করুন” চাপুন।`
                      : `Total to save: ${prepared.studentCount}${
                          prepared.overwriteCount > 0 ? ` · Overwriting: ${prepared.overwriteCount}` : ''
                        }${
                          prepared.skippedCount > 0 ? ` · Skipped: ${prepared.skippedCount}` : ''
                        }. Click confirm again to save.`}
                  </p>
                </div>
              )}

              {saveError && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-3 text-xs sm:text-sm text-red-900 font-medium">
                  {saveError}
                </div>
              )}
            </>
          )}

          {step === 'done' && doneSummary && (
            <div className="py-6 sm:py-10 text-center space-y-4 max-w-lg mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-emerald-100 text-[#136F46] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-9 h-9" />
              </div>
              <div className="space-y-1.5">
                <h3 className="font-display text-lg font-bold text-[#092C44]">
                  {bn ? 'নম্বর সফলভাবে সংরক্ষণ হয়েছে!' : 'Marks Saved Successfully!'}
                </h3>
                <p className="text-sm text-slate-600">
                  {bn
                    ? `মোট ${formatNumber(doneSummary.studentCount, 'bn')} জন শিক্ষার্থীর নম্বর এক ব্যাচে সেভ হয়েছে${doneSummary.skippedCount > 0 ? ` (${formatNumber(doneSummary.skippedCount, 'bn')} জন বাদ দেওয়া হয়েছে)` : ''}।`
                    : `Saved ${doneSummary.studentCount} student(s) in one batch${doneSummary.skippedCount > 0 ? ` (${doneSummary.skippedCount} skipped)` : ''}.`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5 text-left">
                {doneSummary.classBreakdown.map((b) => (
                  <div key={b.classId} className="flex items-center justify-between">
                    <span className="font-bold text-slate-700">{b.classNameBn}</span>
                    <span className="font-mono-tabular font-bold text-[#136F46]">
                      {bn ? `${formatNumber(b.count, 'bn')} জন` : `${b.count} students`}
                    </span>
                  </div>
                ))}
              </div>

              <p className="text-xs text-slate-500">
                {doneSummary.offlineQueued
                  ? bn
                    ? 'ইন্টারনেট নেই — নম্বর ফোনে নিরাপদে জমা আছে, নেট এলেই নিজে সার্ভারে পাঠিয়ে দেবে।'
                    : 'Offline — queued safely on this device and will sync automatically when online.'
                  : bn
                    ? 'প্রকাশ (Publish) নিজে থেকে হয়নি — অভিভাবকদের দেখাতে চাইলে আগের মতো আলাদাভাবে প্রকাশ করুন।'
                    : 'Results were NOT auto-published — publish separately when ready.'}
              </p>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-6 py-3 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
          {step === 'paste' && (
            <>
              <p className="text-[11px] sm:text-xs text-slate-500">
                {bn
                  ? 'নাম মেলানো হবে ফোনের জমা তথ্যে — সার্ভার থেকে কোনো পড়া হবে না।'
                  : 'Matching runs locally from cached data (0 server reads).'}
              </p>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
                >
                  {bn ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="button"
                  onClick={handleMatchNames}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] cursor-pointer"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>{bn ? 'নাম মেলান' : 'Match Names'}</span>
                </button>
              </div>
            </>
          )}

          {step === 'review' && (
            <>
              <div className="text-[11px] sm:text-xs text-slate-600 space-y-0.5">
                <p className="font-bold text-[#092C44]">
                  {bn
                    ? `সেভ হবে: ${formatNumber(prepared.studentCount, 'bn')} জন (০টি রিড · ${formatNumber(prepared.estimatedWrites, 'bn')}টি রাইট)`
                    : `Will save: ${prepared.studentCount} student(s) (0 reads · ${prepared.estimatedWrites} writes)`}
                </p>
                <p className="text-[10px] text-slate-500">
                  {bn
                    ? 'প্রকাশ (Publish) নিজে থেকে হবে না · অন্য বিষয়ের আগের নম্বর অক্ষত থাকবে।'
                    : 'Not auto-published · untouched subject marks remain preserved.'}
                </p>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    setConfirmOverwrite(false);
                    setConfirmSaveStep(false);
                    setStep('paste');
                  }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer disabled:opacity-50"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{bn ? 'পিছনে' : 'Back'}</span>
                </button>
                <button
                  type="button"
                  disabled={
                    saving ||
                    prepared.studentCount === 0 ||
                    prepared.blockingErrors.length > 0
                  }
                  onClick={handleSaveAll}
                  className={`inline-flex items-center gap-1.5 px-5 py-2.5 text-xs sm:text-sm font-bold text-white rounded-xl cursor-pointer disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed ${
                    confirmSaveStep
                      ? confirmOverwrite
                        ? 'bg-amber-600 hover:bg-amber-700'
                        : 'bg-[#136F46] hover:bg-[#0f5838]'
                      : 'bg-[#092C44] hover:bg-[#0E3D5E]'
                  }`}
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>
                    {saving
                      ? bn
                        ? 'সেভ হচ্ছে...'
                        : 'Saving...'
                      : confirmSaveStep
                        ? bn
                          ? 'নিশ্চিত করে সব সেভ করুন'
                          : 'Confirm & Save All'
                        : bn
                          ? 'সব সেভ করুন'
                          : 'Save All'}
                  </span>
                </button>
              </div>
            </>
          )}

          {step === 'done' && (
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={resetAll}
                className="px-4 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                {bn ? 'আরেকটি লিষ্ট দিন' : 'Paste Another List'}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-5 py-2.5 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] cursor-pointer"
              >
                {bn ? 'বন্ধ করুন' : 'Done'}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
