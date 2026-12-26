import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  BarChart3,
  CheckCircle2,
  ClipboardList,
  Download,
  Edit3,
  Lock,
  Printer,
  RotateCcw,
  Save,
  Table2,
  Trash2,
} from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import {
  getGradeFromPercentage,
  subjectEntryFromParts,
  subjectEntryFromTotal,
  subjectEntryToParts,
} from '../../lib/curriculum';
import { formatNumber, toLatinDigits } from '../../lib/i18n';
import { exportPrintableHtmlFile, triggerSmartPrint } from '../../lib/printDocument';
import {
  buildSubjectAnalyticsRows,
  mergeSubjectMarkIntoResult,
} from '../../lib/v2/teacherTools';
import type {
  AcademicClass,
  ExamResult,
  ExamSubject,
  ExamTerm,
  LangMode,
  StudentAdmission,
  SubjectMarkEntry,
} from '../../types/madrasa';

export type TeacherToolMode = 'bulk_entry' | 'analytics' | 'blank_sheet';

interface TeacherExamToolsPanelProps {
  mode: TeacherToolMode;
  onModeChange: (next: TeacherToolMode) => void;
  lang: LangMode;
  madrasaNameBn: string;
  madrasaNameEn: string;
  examTitle: string;
  examYear: string;
  term: ExamTerm;
  classObj?: AcademicClass;
  classSubjects: ExamSubject[];
  classStudents: StudentAdmission[];
  resultsByStudentId: Map<string, ExamResult>;
  canEdit: boolean;
  onSaveResult: (
    result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>,
    studentName: string,
    meta?: { changedSubjectIds?: string[]; removedSubjectIds?: string[] }
  ) => Promise<void>;
  onSaveResultsBatch?: (
    entries: Array<{
      result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>;
      studentName: string;
      changedSubjectIds?: string[];
      removedSubjectIds?: string[];
    }>,
    contextLabel?: string
  ) => Promise<void>;
  onNotify?: (msg: string) => void;
}

interface DraftRow {
  mode: 'total' | 'parts';
  totalStr: string;
  writtenStr: string;
  mcqStr: string;
  oralStr: string;
  dirty: boolean;
}

function parseOptionalMark(raw: string): number | null {
  const cleaned = toLatinDigits(raw).trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

function buildInitialDraft(
  subj: ExamSubject,
  entry: SubjectMarkEntry | undefined,
  preferParts: boolean
): DraftRow {
  if (!entry) {
    return {
      mode: preferParts ? 'parts' : 'total',
      totalStr: '',
      writtenStr: '',
      mcqStr: '',
      oralStr: '',
      dirty: false,
    };
  }
  const parts = subjectEntryToParts(subj, entry);
  const total = Math.max(0, Math.min(subj.fullMarks, Number(entry.total) || 0));
  const hasParts = !entry.directTotal && (parts.written > 0 || parts.mcq > 0 || parts.oral > 0);
  return {
    mode: hasParts ? 'parts' : preferParts ? 'parts' : 'total',
    totalStr: String(total),
    writtenStr: hasParts ? String(parts.written) : '',
    mcqStr: hasParts ? String(parts.mcq) : '',
    oralStr: hasParts ? String(parts.oral) : '',
    dirty: false,
  };
}

export function TeacherExamToolsPanel({
  mode,
  onModeChange,
  lang,
  madrasaNameBn,
  madrasaNameEn,
  examTitle,
  examYear,
  term,
  classObj,
  classSubjects,
  classStudents,
  resultsByStudentId,
  canEdit,
  onSaveResult,
  onSaveResultsBatch,
  onNotify,
}: TeacherExamToolsPanelProps) {
  const bn = lang === 'bn';
  const sortedSubjects = useMemo(
    () => [...classSubjects].sort((a, b) => a.order - b.order),
    [classSubjects]
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(
    () => sortedSubjects[0]?.id || ''
  );
  const [entryMode, setEntryMode] = useState<'total' | 'parts'>('total');
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [unlockedIds, setUnlockedIds] = useState<Set<string>>(() => new Set());
  const [confirmClearStudentId, setConfirmClearStudentId] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const blankSheetRef = useRef<HTMLDivElement | null>(null);
  const lastDraftContextKeyRef = useRef<string>('');

  useEffect(() => {
    if (!sortedSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(sortedSubjects[0]?.id || '');
    }
  }, [sortedSubjects, selectedSubjectId]);

  const activeSubject = useMemo(
    () => sortedSubjects.find((s) => s.id === selectedSubjectId) || null,
    [sortedSubjects, selectedSubjectId]
  );

  // Initialize drafts when switching class/subject/term/year/entryMode.
  // Live Firestore snapshots (e.g. while saving mid-batch) MUST NOT wipe unsaved dirty rows.
  useEffect(() => {
    if (!activeSubject) {
      lastDraftContextKeyRef.current = '';
      setDrafts({});
      return;
    }
    const contextKey = `${classObj?.id || ''}|${activeSubject.id}|${examYear}|${term}|${entryMode}`;
    const isContextSwitch = lastDraftContextKeyRef.current !== contextKey;
    if (isContextSwitch) {
      lastDraftContextKeyRef.current = contextKey;
      const next: Record<string, DraftRow> = {};
      for (const stu of classStudents) {
        const existing = resultsByStudentId.get(stu.id)?.marksBySubject?.[activeSubject.id];
        next[stu.id] = buildInitialDraft(activeSubject, existing, entryMode === 'parts');
      }
      setDrafts(next);
      setUnlockedIds(new Set());
      setConfirmClearStudentId(null);
      setConfirmReset(false);
      setErrorMsg(null);
      return;
    }

    setDrafts((prev) => {
      let changed = false;
      const next: Record<string, DraftRow> = { ...prev };
      for (const stu of classStudents) {
        const existingRow = prev[stu.id];
        if (existingRow?.dirty) continue;
        const fresh = buildInitialDraft(
          activeSubject,
          resultsByStudentId.get(stu.id)?.marksBySubject?.[activeSubject.id],
          entryMode === 'parts'
        );
        if (
          !existingRow ||
          existingRow.mode !== fresh.mode ||
          existingRow.totalStr !== fresh.totalStr ||
          existingRow.writtenStr !== fresh.writtenStr ||
          existingRow.mcqStr !== fresh.mcqStr ||
          existingRow.oralStr !== fresh.oralStr
        ) {
          next[stu.id] = fresh;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [classObj?.id, activeSubject, classStudents, resultsByStudentId, examYear, term, entryMode]);

  const analyticsRows = useMemo(
    () =>
      buildSubjectAnalyticsRows({
        classSubjects: sortedSubjects,
        classStudents,
        resultsByStudentId,
      }),
    [sortedSubjects, classStudents, resultsByStudentId]
  );

  const dirtyRows = useMemo(() => {
    if (!activeSubject) return [];
    return classStudents
      .map((stu) => ({ stu, draft: drafts[stu.id] }))
      .filter(({ draft }) => Boolean(draft?.dirty));
  }, [activeSubject, classStudents, drafts]);

  const validateAndBuildEntry = (
    draft: DraftRow,
    subj: ExamSubject
  ): { entry: SubjectMarkEntry | null; error?: string; previewTotal: number | null } => {
    if (entryMode === 'total') {
      const t = parseOptionalMark(draft.totalStr);
      if (t === null) return { entry: null, previewTotal: null };
      if (!Number.isFinite(t) || t < 0 || t > subj.fullMarks) {
        return {
          entry: null,
          previewTotal: null,
          error: bn
            ? `নম্বর ০ থেকে ${formatNumber(subj.fullMarks, 'bn')}-এর মধ্যে হতে হবে`
            : `Mark must be between 0 and ${subj.fullMarks}`,
        };
      }
      return { entry: subjectEntryFromTotal(subj, t), previewTotal: t };
    }

    const w = parseOptionalMark(draft.writtenStr);
    const m = parseOptionalMark(draft.mcqStr);
    const o = parseOptionalMark(draft.oralStr);
    if (w === null && m === null && o === null) {
      return { entry: null, previewTotal: null };
    }
    const wVal = w ?? 0;
    const mVal = m ?? 0;
    const oVal = o ?? 0;
    if (
      !Number.isFinite(wVal) || wVal < 0 || wVal > subj.writtenMarks ||
      !Number.isFinite(mVal) || mVal < 0 || mVal > subj.mcqMarks ||
      !Number.isFinite(oVal) || oVal < 0 || oVal > subj.oralPracticalMarks
    ) {
      return {
        entry: null,
        previewTotal: null,
        error: bn
          ? `লিখিত সর্বোচ্চ ${formatNumber(subj.writtenMarks, 'bn')}, MCQ ${formatNumber(subj.mcqMarks, 'bn')}, মৌখিক ${formatNumber(subj.oralPracticalMarks, 'bn')}`
          : `Max W:${subj.writtenMarks}, MCQ:${subj.mcqMarks}, Oral:${subj.oralPracticalMarks}`,
      };
    }
    const entry = subjectEntryFromParts(subj, { written: wVal, mcq: mVal, oral: oVal });
    return { entry, previewTotal: entry.total };
  };

  const updateDraftField = (
    studentId: string,
    field: 'totalStr' | 'writtenStr' | 'mcqStr' | 'oralStr',
    value: string
  ) => {
    setDrafts((prev) => {
      const current = prev[studentId] || {
        mode: entryMode,
        totalStr: '',
        writtenStr: '',
        mcqStr: '',
        oralStr: '',
        dirty: false,
      };
      return {
        ...prev,
        [studentId]: {
          ...current,
          mode: entryMode,
          [field]: value,
          dirty: true,
        },
      };
    });
    setErrorMsg(null);
  };

  const unlockStudentRow = (studentId: string) => {
    setConfirmClearStudentId(null);
    setUnlockedIds((prev) => {
      const next = new Set(prev);
      next.add(studentId);
      return next;
    });
  };

  const lockAndRestoreStudentRow = (studentId: string) => {
    setConfirmClearStudentId(null);
    if (activeSubject) {
      const existing = resultsByStudentId.get(studentId)?.marksBySubject?.[activeSubject.id];
      setDrafts((prev) => ({
        ...prev,
        [studentId]: buildInitialDraft(activeSubject, existing, entryMode === 'parts'),
      }));
    }
    setUnlockedIds((prev) => {
      const next = new Set(prev);
      next.delete(studentId);
      return next;
    });
  };

  const clearDraftRow = (studentId: string) => {
    setConfirmClearStudentId(null);
    setDrafts((prev) => ({
      ...prev,
      [studentId]: {
        mode: entryMode,
        totalStr: '',
        writtenStr: '',
        mcqStr: '',
        oralStr: '',
        dirty: true,
      },
    }));
  };

  const handleSaveBulk = async () => {
    if (!activeSubject || !classObj || dirtyRows.length === 0 || !canEdit) return;
    setErrorMsg(null);

    const pendingWrites: Array<{
      stu: StudentAdmission;
      entry: SubjectMarkEntry | null;
    }> = [];

    for (const { stu, draft } of dirtyRows) {
      if (!draft) continue;
      const check = validateAndBuildEntry(draft, activeSubject);
      if (check.error) {
        setErrorMsg(
          bn
            ? `রোল ${formatNumber(stu.classRoll ?? '-', 'bn')} (${stu.nameBn}): ${check.error}`
            : `Roll ${stu.classRoll ?? '-'} (${stu.nameBn}): ${check.error}`
        );
        return;
      }
      pendingWrites.push({ stu, entry: check.entry });
    }

    setSavingAll(true);
    setSaveProgress({ done: 0, total: pendingWrites.length });
    const savedIds: string[] = [];
    let failedStu: StudentAdmission | null = null;
    try {
      const prepared = pendingWrites.map(({ stu, entry }) => ({
        stu,
        isRemoval: entry === null,
        result: mergeSubjectMarkIntoResult({
          student: stu,
          classId: classObj.id,
          examYear,
          term,
          examTitle,
          classSubjects: sortedSubjects,
          existingResult: resultsByStudentId.get(stu.id),
          subjectId: activeSubject.id,
          entry,
        }),
      }));

      if (onSaveResultsBatch) {
        failedStu = prepared[0]?.stu || null;
        await onSaveResultsBatch(
          prepared.map((p) => ({
            result: p.result,
            studentName: p.stu.nameBn,
            changedSubjectIds: p.isRemoval ? [] : [activeSubject.id],
            removedSubjectIds: p.isRemoval ? [activeSubject.id] : [],
          })),
          `${activeSubject.nameBn} (${examTitle})`
        );
        prepared.forEach((p) => savedIds.push(p.stu.id));
        setSaveProgress({ done: savedIds.length, total: prepared.length });
      } else {
        for (let i = 0; i < prepared.length; i++) {
          const { stu, result, isRemoval } = prepared[i];
          failedStu = stu;
          await onSaveResult(result, stu.nameBn, {
            changedSubjectIds: isRemoval ? [] : [activeSubject.id],
            removedSubjectIds: isRemoval ? [activeSubject.id] : [],
          });
          savedIds.push(stu.id);
          setSaveProgress({ done: savedIds.length, total: prepared.length });
        }
      }
      onNotify?.(
        bn
          ? `${activeSubject.nameBn}: ${formatNumber(pendingWrites.length, 'bn')} জন শিক্ষার্থীর নম্বর সংরক্ষণ হয়েছে`
          : `${activeSubject.nameEn || activeSubject.nameBn}: saved ${pendingWrites.length} student mark(s)`
      );
      const savedSet = new Set(savedIds);
      setDrafts((prev) => {
        const next: Record<string, DraftRow> = { ...prev };
        for (const id of savedSet) {
          if (next[id]) next[id] = { ...next[id], dirty: false };
        }
        return next;
      });
      setUnlockedIds((prev) => {
        const next = new Set(prev);
        for (const id of savedSet) next.delete(id);
        return next;
      });
      setConfirmClearStudentId(null);
      setConfirmReset(false);
    } catch (err) {
      if (savedIds.length > 0) {
        const savedSet = new Set(savedIds);
        setDrafts((prev) => {
          const next: Record<string, DraftRow> = { ...prev };
          for (const id of savedSet) {
            if (next[id]) next[id] = { ...next[id], dirty: false };
          }
          return next;
        });
        setUnlockedIds((prev) => {
          const next = new Set(prev);
          for (const id of savedSet) next.delete(id);
          return next;
        });
      }
      const remaining = pendingWrites.length - savedIds.length;
      const reason =
        err instanceof Error && err.message
          ? err.message
          : bn
            ? 'নেটওয়ার্ক বা সংরক্ষণ ত্রুটি'
            : 'Network or save error';
      setErrorMsg(
        bn
          ? `মোট ${formatNumber(pendingWrites.length, 'bn')} জনের মধ্যে ${formatNumber(savedIds.length, 'bn')} জন সেভ হয়েছে। ${failedStu ? `${failedStu.nameBn}-এ` : 'মাঝপথে'} আটকে গেছে: ${reason}। বাকি ${formatNumber(remaining, 'bn')} জন এখনো অসংরক্ষিত — আবার "পরিবর্তিত সব সংরক্ষণ" চাপলে বাকিগুলো সেভ হবে।`
          : `Saved ${savedIds.length} of ${pendingWrites.length}. Stopped at ${failedStu?.nameBn || 'mid-batch'}: ${reason}. ${remaining} student(s) remain unsaved — tap "Save All" again to save the rest.`
      );
    } finally {
      setSavingAll(false);
      setSaveProgress(null);
    }
  };

  const resetUnsavedDrafts = () => {
    if (!activeSubject) return;
    const next: Record<string, DraftRow> = {};
    for (const stu of classStudents) {
      const existing = resultsByStudentId.get(stu.id)?.marksBySubject?.[activeSubject.id];
      next[stu.id] = buildInitialDraft(activeSubject, existing, entryMode === 'parts');
    }
    setDrafts(next);
    setUnlockedIds(new Set());
    setConfirmClearStudentId(null);
    setConfirmReset(false);
    setErrorMsg(null);
  };

  const focusNextInput = (e: React.KeyboardEvent<HTMLInputElement>, rowIdx: number) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    const nextEl = document.querySelector<HTMLInputElement>(
      `[data-bulk-row="${rowIdx + 1}"][data-bulk-first="true"]`
    );
    nextEl?.focus();
    nextEl?.select();
  };

  return (
    <section className="space-y-4">
      {/* Sub-navigation bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex flex-wrap items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
          <button
            type="button"
            onClick={() => onModeChange('bulk_entry')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer ${
              mode === 'bulk_entry'
                ? 'bg-[#092C44] text-white'
                : 'text-slate-700 hover:text-[#092C44]'
            }`}
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>{bn ? 'বিষয়ভিত্তিক একসাথে নম্বর এন্ট্রি' : 'Bulk Mark Entry'}</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('analytics')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer ${
              mode === 'analytics'
                ? 'bg-[#092C44] text-white'
                : 'text-slate-700 hover:text-[#092C44]'
            }`}
          >
            <BarChart3 className="w-3.5 h-3.5" />
            <span>{bn ? 'বিষয়ভিত্তিক বিশ্লেষণ' : 'Subject Analytics'}</span>
          </button>
          <button
            type="button"
            onClick={() => onModeChange('blank_sheet')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer ${
              mode === 'blank_sheet'
                ? 'bg-[#092C44] text-white'
                : 'text-slate-700 hover:text-[#092C44]'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>{bn ? 'ফাঁকা নম্বরপত্র প্রিন্ট' : 'Blank Marksheet Grid'}</span>
          </button>
        </div>

        <p className="text-[11px] text-slate-500 px-2">
          {bn
            ? `${classObj?.nameBn || ''} · ${formatNumber(classStudents.length, 'bn')} জন শিক্ষার্থী · ${formatNumber(sortedSubjects.length, 'bn')}টি বিষয়`
            : `${classObj?.nameEn || ''} · ${classStudents.length} students · ${sortedSubjects.length} subjects`}
        </p>
      </div>

      {/* 1. Bulk Subject-Wise Mark Entry */}
      {mode === 'bulk_entry' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {bn ? 'বিষয় বেছে নিন' : 'Select Subject'}
                </label>
                <select
                  value={selectedSubjectId}
                  onChange={(e) => setSelectedSubjectId(e.target.value)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg min-w-[210px]"
                >
                  {sortedSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code ? `${s.code} · ` : ''}
                      {bn ? s.nameBn : s.nameEn || s.nameBn} ({formatNumber(s.fullMarks, lang)})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-600 mb-1">
                  {bn ? 'এন্ট্রির ধরন' : 'Entry Mode'}
                </label>
                <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setEntryMode('total')}
                    className={`min-h-[32px] px-2.5 py-1 text-xs font-bold rounded-md cursor-pointer ${
                      entryMode === 'total'
                        ? 'bg-white text-[#092C44] shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {bn ? 'সরাসরি মোট নম্বর' : 'Total Only'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setEntryMode('parts')}
                    className={`min-h-[32px] px-2.5 py-1 text-xs font-bold rounded-md cursor-pointer ${
                      entryMode === 'parts'
                        ? 'bg-white text-[#092C44] shadow-2xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {bn ? 'লিখিত / MCQ / মৌখিক' : 'W / MCQ / Oral'}
                  </button>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {dirtyRows.length > 0 && (
                confirmReset ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-lg px-2 py-1">
                    <span className="text-[11px] font-bold text-red-800">
                      {bn ? 'রিসেট করবেন?' : 'Discard changes?'}
                    </span>
                    <button
                      type="button"
                      disabled={savingAll}
                      onClick={resetUnsavedDrafts}
                      className="min-h-[30px] px-2.5 text-[11px] font-bold text-white bg-red-600 rounded-md hover:bg-red-700 cursor-pointer"
                    >
                      {bn ? 'হ্যাঁ' : 'Yes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(false)}
                      className="min-h-[30px] px-2 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-100 cursor-pointer"
                    >
                      {bn ? 'না' : 'No'}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={savingAll}
                    onClick={() => setConfirmReset(true)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{bn ? 'রিসেট' : 'Reset'}</span>
                  </button>
                )
              )}
              {canEdit && (
                <button
                  type="button"
                  disabled={savingAll || dirtyRows.length === 0 || !activeSubject}
                  onClick={handleSaveBulk}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0f5838] disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {savingAll && saveProgress
                      ? bn
                        ? `সেভ হচ্ছে (${formatNumber(saveProgress.done, 'bn')}/${formatNumber(saveProgress.total, 'bn')})...`
                        : `Saving (${saveProgress.done}/${saveProgress.total})...`
                      : dirtyRows.length > 0
                        ? bn
                          ? `সব নম্বর সেভ করুন (${formatNumber(dirtyRows.length, 'bn')})`
                          : `Save All Marks (${dirtyRows.length})`
                        : bn
                          ? 'সব নম্বর সেভ করুন'
                          : 'Save All Marks'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {activeSubject && (
            <div className="px-4 py-2 bg-emerald-50/60 border-b border-emerald-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
              <span>
                <strong>
                  {activeSubject.code ? `[${activeSubject.code}] ` : ''}
                  {bn ? activeSubject.nameBn : activeSubject.nameEn || activeSubject.nameBn}
                </strong>{' '}
                · {bn ? 'পূর্ণমান' : 'Full'}:{' '}
                <strong className="font-mono-tabular">{formatNumber(activeSubject.fullMarks, lang)}</strong>{' '}
                · {bn ? 'পাস' : 'Pass'}:{' '}
                <strong className="font-mono-tabular">{formatNumber(activeSubject.passMarks, lang)}</strong>
                {entryMode === 'parts' && (
                  <>
                    {' '}
                    · ({bn ? 'লিখিত' : 'W'}: {formatNumber(activeSubject.writtenMarks, lang)}, MCQ:{' '}
                    {formatNumber(activeSubject.mcqMarks, lang)}, {bn ? 'মৌখিক' : 'Oral'}:{' '}
                    {formatNumber(activeSubject.oralPracticalMarks, lang)})
                  </>
                )}
              </span>
              <span className="text-[11px] text-slate-600 inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-[#136F46] shrink-0" />
                {bn
                  ? 'সেভ হওয়া নম্বর সুরক্ষিত ও লক থাকে — বদলাতে "এডিট" বাটনে চাপুন।'
                  : 'Saved marks stay locked — tap "Edit" to modify a saved mark.'}
              </span>
            </div>
          )}

          {errorMsg && (
            <div className="mx-4 mt-3 flex items-center gap-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!canEdit && (
            <div className="mx-4 mt-3 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
              {bn
                ? 'এই শ্রেণির নম্বর আপনি শুধু দেখতে পারবেন। সম্পাদনার অনুমতির জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।'
                : 'Read-only access for this class. Ask Admin for editing permission.'}
            </div>
          )}

          {classStudents.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-500">
              {bn ? 'এই শ্রেণিতে কোনো শিক্ষার্থী ভর্তি নেই।' : 'No students enrolled in this class.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#092C44] text-white text-[11px] font-semibold">
                    <th className="py-2.5 px-3 w-16 text-center">{bn ? 'রোল' : 'Roll'}</th>
                    <th className="py-2.5 px-3 min-w-[160px]">{bn ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                    {entryMode === 'total' ? (
                      <th className="py-2.5 px-3 w-36 text-center">
                        {bn ? 'প্রাপ্ত নম্বর' : 'Obtained'}
                      </th>
                    ) : (
                      <>
                        <th className="py-2.5 px-2 w-24 text-center">{bn ? 'লিখিত' : 'Written'}</th>
                        <th className="py-2.5 px-2 w-24 text-center">MCQ</th>
                        <th className="py-2.5 px-2 w-24 text-center">{bn ? 'মৌখিক' : 'Oral'}</th>
                        <th className="py-2.5 px-2 w-20 text-center">{bn ? 'মোট' : 'Total'}</th>
                      </>
                    )}
                    <th className="py-2.5 px-3 w-28 text-center">{bn ? 'গ্রেড / অবস্থা' : 'Grade / Status'}</th>
                    {canEdit && <th className="py-2.5 px-2 w-36 text-center">{bn ? 'লক / এডিট' : 'Lock / Edit'}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {classStudents.map((stu, idx) => {
                    const draft = drafts[stu.id] || {
                      mode: entryMode,
                      totalStr: '',
                      writtenStr: '',
                      mcqStr: '',
                      oralStr: '',
                      dirty: false,
                    };
                    const check = activeSubject
                      ? validateAndBuildEntry(draft, activeSubject)
                      : { entry: null, previewTotal: null };
                    const pct =
                      activeSubject && check.previewTotal !== null && activeSubject.fullMarks > 0
                        ? Math.round((check.previewTotal / activeSubject.fullMarks) * 1000) / 10
                        : null;
                    const passed =
                      activeSubject && check.previewTotal !== null
                        ? check.previewTotal >= activeSubject.passMarks
                        : false;
                    const gradeInfo =
                      pct !== null && passed ? getGradeFromPercentage(pct) : { grade: 'F', gpa: 0 };

                    const hasSavedMark = Boolean(
                      activeSubject && resultsByStudentId.get(stu.id)?.marksBySubject?.[activeSubject.id]
                    );
                    const isRowLocked = hasSavedMark && !unlockedIds.has(stu.id) && !draft.dirty;
                    const isConfirmingClear = confirmClearStudentId === stu.id;

                    return (
                      <tr
                        key={stu.id}
                        className={`${
                          check.error
                            ? 'bg-red-50/70'
                            : draft.dirty
                              ? 'bg-amber-50/50'
                              : isRowLocked
                                ? 'bg-emerald-50/25'
                                : 'hover:bg-slate-50/70'
                        }`}
                      >
                        <td className="py-2 px-3 text-center font-mono-tabular font-bold text-[#092C44]">
                          {formatNumber(stu.classRoll ?? '-', lang)}
                        </td>
                        <td className="py-2 px-3">
                          <span className="font-semibold text-slate-900">{stu.nameBn}</span>
                          {draft.dirty ? (
                            <span className="ml-1.5 text-[10px] font-bold text-amber-700">
                              {bn ? '• অসংরক্ষিত' : '• unsaved'}
                            </span>
                          ) : isRowLocked ? (
                            <span className="ml-1.5 inline-flex items-center gap-0.5 text-[10px] font-bold text-emerald-700">
                              <Lock className="w-2.5 h-2.5" />
                              {bn ? 'সংরক্ষিত' : 'saved'}
                            </span>
                          ) : null}
                          <span className="block text-[11px] text-slate-500 font-mono-tabular">
                            {stu.admissionNo || '—'}
                          </span>
                        </td>
                        {entryMode === 'total' ? (
                          <td className="py-2 px-3 text-center">
                            {isRowLocked ? (
                              <span className="inline-flex items-center justify-center gap-1.5 min-w-[82px] min-h-[36px] px-3 font-mono-tabular font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg select-none">
                                <Lock className="w-3 h-3 text-emerald-700 shrink-0" />
                                {draft.totalStr !== '' ? formatNumber(draft.totalStr, lang) : '—'}
                              </span>
                            ) : (
                              <input
                                type="text"
                                inputMode="decimal"
                                disabled={!canEdit || savingAll}
                                data-bulk-row={idx}
                                data-bulk-first="true"
                                value={draft.totalStr}
                                onChange={(e) => updateDraftField(stu.id, 'totalStr', e.target.value)}
                                onKeyDown={(e) => focusNextInput(e, idx)}
                                placeholder="—"
                                className="w-24 min-h-[36px] text-center font-mono-tabular font-bold bg-white border border-slate-300 rounded-lg focus:border-[#092C44] focus:outline-none disabled:bg-slate-100"
                              />
                            )}
                          </td>
                        ) : (
                          <>
                            <td className="py-2 px-2 text-center">
                              {isRowLocked ? (
                                <span className="inline-flex items-center justify-center min-w-[56px] min-h-[36px] px-2 font-mono-tabular font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg select-none">
                                  {draft.writtenStr !== '' ? formatNumber(draft.writtenStr, lang) : '—'}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!canEdit || savingAll || (activeSubject?.writtenMarks ?? 0) === 0}
                                  data-bulk-row={idx}
                                  data-bulk-first="true"
                                  value={draft.writtenStr}
                                  onChange={(e) => updateDraftField(stu.id, 'writtenStr', e.target.value)}
                                  onKeyDown={(e) => focusNextInput(e, idx)}
                                  placeholder="0"
                                  className="w-20 min-h-[36px] text-center font-mono-tabular bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                                />
                              )}
                            </td>
                            <td className="py-2 px-2 text-center">
                              {isRowLocked ? (
                                <span className="inline-flex items-center justify-center min-w-[56px] min-h-[36px] px-2 font-mono-tabular font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg select-none">
                                  {draft.mcqStr !== '' ? formatNumber(draft.mcqStr, lang) : '—'}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!canEdit || savingAll || (activeSubject?.mcqMarks ?? 0) === 0}
                                  value={draft.mcqStr}
                                  onChange={(e) => updateDraftField(stu.id, 'mcqStr', e.target.value)}
                                  onKeyDown={(e) => focusNextInput(e, idx)}
                                  placeholder="0"
                                  className="w-20 min-h-[36px] text-center font-mono-tabular bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                                />
                              )}
                            </td>
                            <td className="py-2 px-2 text-center">
                              {isRowLocked ? (
                                <span className="inline-flex items-center justify-center min-w-[56px] min-h-[36px] px-2 font-mono-tabular font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg select-none">
                                  {draft.oralStr !== '' ? formatNumber(draft.oralStr, lang) : '—'}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="decimal"
                                  disabled={!canEdit || savingAll || (activeSubject?.oralPracticalMarks ?? 0) === 0}
                                  value={draft.oralStr}
                                  onChange={(e) => updateDraftField(stu.id, 'oralStr', e.target.value)}
                                  onKeyDown={(e) => focusNextInput(e, idx)}
                                  placeholder="0"
                                  className="w-20 min-h-[36px] text-center font-mono-tabular bg-white border border-slate-300 rounded-lg disabled:bg-slate-100"
                                />
                              )}
                            </td>
                            <td className="py-2 px-2 text-center font-mono-tabular font-bold text-[#092C44]">
                              {check.previewTotal !== null
                                ? formatNumber(check.previewTotal, lang)
                                : '—'}
                            </td>
                          </>
                        )}
                        <td className="py-2 px-3 text-center font-semibold">
                          {check.error ? (
                            <span className="text-[11px] text-red-700">{bn ? 'সীমার বাইরে' : 'Invalid'}</span>
                          ) : check.previewTotal === null ? (
                            <span className="text-slate-400">{bn ? 'নম্বর নেই' : '—'}</span>
                          ) : passed ? (
                            <span className="text-emerald-700">
                              {gradeInfo.grade} ({bn ? 'পাস' : 'Pass'})
                            </span>
                          ) : (
                            <span className="text-red-700">F ({bn ? 'ফেল' : 'Fail'})</span>
                          )}
                        </td>
                        {canEdit && (
                          <td className="py-2 px-2 text-center">
                            {isRowLocked ? (
                              <button
                                type="button"
                                disabled={savingAll}
                                onClick={() => unlockStudentRow(stu.id)}
                                className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 text-[11px] font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-amber-50 hover:border-amber-300 cursor-pointer"
                                title={bn ? 'নম্বর পরিবর্তন করতে আনলক করুন' : 'Unlock to edit mark'}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{bn ? 'এডিট' : 'Edit'}</span>
                              </button>
                            ) : isConfirmingClear ? (
                              <div className="inline-flex flex-col items-center gap-1 bg-red-50 border border-red-200 rounded-lg p-1.5">
                                <span className="text-[10px] font-bold text-red-800 whitespace-nowrap">
                                  {bn ? 'নিশ্চিত খালি করবেন?' : 'Clear mark?'}
                                </span>
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={savingAll}
                                    onClick={() => clearDraftRow(stu.id)}
                                    className="px-2 py-0.5 text-[10px] font-bold text-white bg-red-600 rounded hover:bg-red-700 cursor-pointer"
                                  >
                                    {bn ? 'হ্যাঁ' : 'Yes'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmClearStudentId(null)}
                                    className="px-2 py-0.5 text-[10px] font-semibold text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 cursor-pointer"
                                  >
                                    {bn ? 'না' : 'No'}
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <div className="inline-flex items-center justify-center gap-1">
                                {(hasSavedMark || draft.dirty) && (
                                  <button
                                    type="button"
                                    disabled={savingAll}
                                    onClick={() => lockAndRestoreStudentRow(stu.id)}
                                    className="min-h-[30px] px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                                    title={bn ? 'বাতিল করে লক করুন' : 'Cancel & lock'}
                                  >
                                    {bn ? 'বাতিল' : 'Cancel'}
                                  </button>
                                )}
                                {(draft.totalStr !== '' ||
                                  draft.writtenStr !== '' ||
                                  draft.mcqStr !== '' ||
                                  draft.oralStr !== '') && (
                                  <button
                                    type="button"
                                    disabled={savingAll}
                                    onClick={() => setConfirmClearStudentId(stu.id)}
                                    className="inline-flex items-center gap-0.5 min-h-[30px] px-2 py-1 text-[11px] font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg hover:bg-red-100 cursor-pointer"
                                    title={bn ? 'নম্বর মুছতে নিশ্চিতকরণ লাগবে' : 'Requires confirmation to clear'}
                                  >
                                    <Trash2 className="w-3 h-3" />
                                    <span>{bn ? 'মুছুন' : 'Clear'}</span>
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Bottom save footer directly under the student table */}
          {classStudents.length > 0 && canEdit && (
            <div className="p-4 border-t border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-700">
                {dirtyRows.length > 0 ? (
                  <span className="font-bold text-amber-800">
                    {bn
                      ? `${formatNumber(dirtyRows.length, 'bn')} জন শিক্ষার্থীর নম্বর পরিবর্তিত হয়েছে (এখনো সেভ হয়নি)`
                      : `${dirtyRows.length} student mark(s) changed (unsaved)`}
                  </span>
                ) : (
                  <span className="text-slate-500">
                    {bn
                      ? `মোট ${formatNumber(classStudents.length, 'bn')} জন শিক্ষার্থী · নম্বর পরিবর্তন করে সেভ বাটনে চাপ দিন`
                      : `${classStudents.length} students · Edit marks above, then tap Save All`}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {dirtyRows.length > 0 && (
                  confirmReset ? (
                    <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                      <span className="text-xs font-bold text-red-800">
                        {bn ? 'রিসেট করবেন?' : 'Discard changes?'}
                      </span>
                      <button
                        type="button"
                        disabled={savingAll}
                        onClick={resetUnsavedDrafts}
                        className="min-h-[30px] px-2.5 text-xs font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                      >
                        {bn ? 'হ্যাঁ' : 'Yes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmReset(false)}
                        className="min-h-[30px] px-2.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                      >
                        {bn ? 'না' : 'No'}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={savingAll}
                      onClick={() => setConfirmReset(true)}
                      className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{bn ? 'রিসেট' : 'Reset'}</span>
                    </button>
                  )
                )}
                <button
                  type="button"
                  disabled={savingAll || dirtyRows.length === 0 || !activeSubject}
                  onClick={handleSaveBulk}
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] disabled:opacity-50 cursor-pointer shadow-xs"
                >
                  <Save className="w-4 h-4" />
                  <span>
                    {savingAll && saveProgress
                      ? bn
                        ? `সেভ হচ্ছে (${formatNumber(saveProgress.done, 'bn')}/${formatNumber(saveProgress.total, 'bn')})...`
                        : `Saving (${saveProgress.done}/${saveProgress.total})...`
                      : dirtyRows.length > 0
                        ? bn
                          ? `সব নম্বর সেভ করুন (${formatNumber(dirtyRows.length, 'bn')})`
                          : `Save All Marks (${dirtyRows.length})`
                        : bn
                          ? 'সব নম্বর সেভ করুন'
                          : 'Save All Marks'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Always-visible sticky floating save bar above mobile bottom nav while entering marks */}
      {mode === 'bulk_entry' && canEdit && (dirtyRows.length > 0 || savingAll) && (
        <div className="no-print sticky bottom-[76px] lg:bottom-4 z-20 bg-[#092C44] text-white rounded-2xl px-4 py-3 shadow-xl border border-emerald-400/40 flex flex-wrap items-center justify-between gap-2.5">
          <div className="text-xs sm:text-sm font-semibold">
            {savingAll && saveProgress
              ? bn
                ? `নম্বর সংরক্ষণ হচ্ছে: ${formatNumber(saveProgress.done, 'bn')}/${formatNumber(saveProgress.total, 'bn')}`
                : `Saving marks: ${saveProgress.done}/${saveProgress.total}`
              : bn
                ? `${formatNumber(dirtyRows.length, 'bn')} জনের নম্বর অসংরক্ষিত আছে`
                : `${dirtyRows.length} unsaved mark change(s)`}
          </div>
          <div className="flex items-center gap-2">
            {!savingAll && (
              confirmReset ? (
                <div className="inline-flex items-center gap-1 bg-red-950/60 border border-red-400/50 rounded-xl px-2 py-1">
                  <span className="text-[11px] font-bold text-red-100">
                    {bn ? 'রিসেট?' : 'Reset?'}
                  </span>
                  <button
                    type="button"
                    onClick={resetUnsavedDrafts}
                    className="px-2 py-1 text-[11px] font-bold text-white bg-red-600 rounded-lg hover:bg-red-700 cursor-pointer"
                  >
                    {bn ? 'হ্যাঁ' : 'Yes'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-1 text-[11px] font-semibold text-slate-200 bg-white/10 rounded-lg hover:bg-white/20 cursor-pointer"
                  >
                    {bn ? 'না' : 'No'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-semibold text-slate-200 bg-white/10 border border-white/20 rounded-xl hover:bg-white/20 cursor-pointer"
                >
                  {bn ? 'রিসেট' : 'Reset'}
                </button>
              )
            )}
            <button
              type="button"
              disabled={savingAll || !activeSubject}
              onClick={handleSaveBulk}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] disabled:opacity-60 cursor-pointer shadow-md"
            >
              <Save className="w-4 h-4" />
              <span>
                {savingAll
                  ? bn
                    ? 'সেভ হচ্ছে...'
                    : 'Saving...'
                  : bn
                    ? `সব সেভ করুন (${formatNumber(dirtyRows.length, 'bn')})`
                    : `Save All (${dirtyRows.length})`}
              </span>
            </button>
          </div>
        </div>
      )}

      {/* 2. Per-Subject Result Analytics */}
      {mode === 'analytics' && (
        <div className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {analyticsRows.map((row) => (
              <div
                key={row.subject.id}
                className="bg-white border border-slate-200 rounded-xl p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#092C44] truncate">
                        {row.subject.code ? (
                          <span className="font-mono-tabular text-slate-500 mr-1">
                            [{row.subject.code}]
                          </span>
                        ) : null}
                        {bn ? row.subject.nameBn : row.subject.nameEn || row.subject.nameBn}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono-tabular">
                        {bn
                          ? `পূর্ণমান ${formatNumber(row.subject.fullMarks, 'bn')} · পাস ${formatNumber(row.subject.passMarks, 'bn')}`
                          : `Full ${row.subject.fullMarks} · Pass ${row.subject.passMarks}`}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-mono-tabular font-bold shrink-0 ${
                        row.enteredCount === 0
                          ? 'text-slate-400'
                          : row.passRatePercent >= 80
                            ? 'text-emerald-700'
                            : row.passRatePercent >= 50
                              ? 'text-amber-700'
                              : 'text-red-700'
                      }`}
                    >
                      {row.enteredCount > 0 ? `${formatNumber(row.passRatePercent, lang)}%` : '—'}
                    </span>
                  </div>

                  <div className="mt-2.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className={`h-full ${
                        row.passRatePercent >= 80
                          ? 'bg-emerald-600'
                          : row.passRatePercent >= 50
                            ? 'bg-amber-500'
                            : 'bg-red-500'
                      }`}
                      style={{ width: `${row.enteredCount > 0 ? row.passRatePercent : 0}%` }}
                    />
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px]">
                    <div className="bg-slate-50 rounded-lg py-1.5 px-1">
                      <span className="text-slate-500 block">{bn ? 'গড়' : 'Avg'}</span>
                      <strong className="font-mono-tabular text-[#092C44]">
                        {row.averageMark !== null ? formatNumber(row.averageMark, lang) : '—'}
                      </strong>
                    </div>
                    <div className="bg-slate-50 rounded-lg py-1.5 px-1">
                      <span className="text-slate-500 block">{bn ? 'সর্বোচ্চ' : 'High'}</span>
                      <strong className="font-mono-tabular text-emerald-700">
                        {row.highestMark !== null ? formatNumber(row.highestMark, lang) : '—'}
                      </strong>
                    </div>
                    <div className="bg-slate-50 rounded-lg py-1.5 px-1">
                      <span className="text-slate-500 block">{bn ? 'সর্বনিম্ন' : 'Low'}</span>
                      <strong className="font-mono-tabular text-red-700">
                        {row.lowestMark !== null ? formatNumber(row.lowestMark, lang) : '—'}
                      </strong>
                    </div>
                  </div>

                  <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600">
                    <span className="font-mono-tabular">
                      {bn
                        ? `এন্ট্রি: ${formatNumber(row.enteredCount, 'bn')}/${formatNumber(row.totalStudents, 'bn')}`
                        : `Entered: ${row.enteredCount}/${row.totalStudents}`}
                    </span>
                    {row.missingCount > 0 ? (
                      <span className="text-amber-700 font-semibold">
                        {bn ? `${formatNumber(row.missingCount, 'bn')} জন বাকি` : `${row.missingCount} missing`}
                      </span>
                    ) : row.enteredCount > 0 ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-semibold">
                        <CheckCircle2 className="w-3 h-3" />
                        {bn ? 'সম্পন্ন' : 'Complete'}
                      </span>
                    ) : null}
                  </div>

                  {row.failedStudents.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-red-700">
                      <span className="font-semibold block mb-1">
                        {bn
                          ? `বিশেষ তদারকি প্রয়োজন (${formatNumber(row.failedStudents.length, 'bn')} জন):`
                          : `Needs Revision (${row.failedStudents.length}):`}
                      </span>
                      <p className="text-slate-700 leading-relaxed">
                        {row.failedStudents
                          .slice(0, 5)
                          .map((f) => `${f.nameBn} (${formatNumber(f.mark, lang)})`)
                          .join(', ')}
                        {row.failedStudents.length > 5
                          ? bn
                            ? ` ও আরও ${formatNumber(row.failedStudents.length - 5, 'bn')} জন`
                            : ` +${row.failedStudents.length - 5} more`
                          : ''}
                      </p>
                    </div>
                  )}
                </div>

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubjectId(row.subject.id);
                      onModeChange('bulk_entry');
                    }}
                    className="w-full min-h-[34px] text-xs font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer"
                  >
                    {row.missingCount > 0
                      ? bn
                        ? 'বাকি নম্বর দিন →'
                        : 'Enter Missing Marks →'
                      : bn
                        ? 'নম্বর সম্পাদনা →'
                        : 'Edit Subject Marks →'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3. Printable Blank Mark-Collection Sheet */}
      {mode === 'blank_sheet' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-xs font-bold text-slate-700">
                {bn ? 'বিষয়:' : 'Subject:'}
              </label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="min-h-[36px] px-2.5 py-1 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
              >
                {sortedSubjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code ? `${s.code} · ` : ''}
                    {bn ? s.nameBn : s.nameEn || s.nameBn}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  exportPrintableHtmlFile(
                    blankSheetRef.current,
                    `${madrasaNameBn} - ফাঁকা নম্বরপত্র - ${classObj?.nameBn || ''} - ${activeSubject?.nameBn || ''}`,
                    lang,
                    onNotify
                  )
                }
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{bn ? 'ফাইল ডাউনলোড' : 'Download'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: blankSheetRef.current,
                    title: `${madrasaNameBn} - ফাঁকা নম্বরপত্র - ${classObj?.nameBn || ''} - ${activeSubject?.nameBn || ''}`,
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{bn ? 'প্রিন্ট / PDF' : 'Print / PDF'}</span>
              </button>
            </div>
          </div>

          <div ref={blankSheetRef} className="p-6 space-y-4 print-clean-container bg-white">
            <div className="text-center border-b-2 border-[#092C44] pb-3">
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={madrasaNameBn}
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain mx-auto mb-1"
              />
              <h3 className="font-display text-lg font-bold text-[#092C44]">{madrasaNameBn}</h3>
              <p className="text-xs text-slate-600">{madrasaNameEn}</p>
              <p className="text-xs font-bold text-[#136F46] mt-1">
                {examTitle} — {bn ? 'পরীক্ষকের নম্বর সংগ্রহ শিট (Blank Mark Collection Sheet)' : 'Examiner Blank Mark Collection Sheet'}
              </p>
              <div className="mt-2 flex flex-wrap justify-center gap-x-6 gap-y-1 text-xs text-slate-700">
                <span>
                  {bn ? 'শ্রেণি:' : 'Class:'} <strong>{classObj?.nameBn}</strong>
                </span>
                <span>
                  {bn ? 'বিষয়:' : 'Subject:'}{' '}
                  <strong>
                    {activeSubject?.code ? `[${activeSubject.code}] ` : ''}
                    {activeSubject?.nameBn || '—'}
                  </strong>
                </span>
                <span>
                  {bn ? 'পূর্ণমান:' : 'Full Marks:'}{' '}
                  <strong className="font-mono-tabular">
                    {formatNumber(activeSubject?.fullMarks ?? 0, lang)}
                  </strong>
                </span>
                <span>
                  {bn ? 'তারিখ:' : 'Date:'} <strong>________________</strong>
                </span>
              </div>
            </div>

            <table className="w-full border-collapse text-xs border border-slate-400">
              <thead>
                <tr className="bg-slate-100 text-[#092C44] font-bold">
                  <th className="border border-slate-400 py-2 px-2 w-12 text-center">{bn ? 'রোল' : 'Roll'}</th>
                  <th className="border border-slate-400 py-2 px-2 w-24 text-center">{bn ? 'ভর্তি নং' : 'Adm. No'}</th>
                  <th className="border border-slate-400 py-2 px-2 text-left">{bn ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                  <th className="border border-slate-400 py-2 px-2 w-20 text-center">
                    {bn ? `লিখিত (${formatNumber(activeSubject?.writtenMarks ?? 0, 'bn')})` : `W (${activeSubject?.writtenMarks ?? 0})`}
                  </th>
                  <th className="border border-slate-400 py-2 px-2 w-20 text-center">
                    {bn ? `MCQ (${formatNumber(activeSubject?.mcqMarks ?? 0, 'bn')})` : `MCQ (${activeSubject?.mcqMarks ?? 0})`}
                  </th>
                  <th className="border border-slate-400 py-2 px-2 w-20 text-center">
                    {bn ? `মৌখিক (${formatNumber(activeSubject?.oralPracticalMarks ?? 0, 'bn')})` : `Oral (${activeSubject?.oralPracticalMarks ?? 0})`}
                  </th>
                  <th className="border border-slate-400 py-2 px-2 w-20 text-center">
                    {bn ? `মোট (${formatNumber(activeSubject?.fullMarks ?? 0, 'bn')})` : `Total (${activeSubject?.fullMarks ?? 0})`}
                  </th>
                  <th className="border border-slate-400 py-2 px-2 w-28 text-center">{bn ? 'মন্তব্য' : 'Remarks'}</th>
                </tr>
              </thead>
              <tbody>
                {classStudents.map((stu) => (
                  <tr key={stu.id} className="h-8">
                    <td className="border border-slate-300 px-2 text-center font-mono-tabular font-semibold">
                      {formatNumber(stu.classRoll ?? '-', lang)}
                    </td>
                    <td className="border border-slate-300 px-2 text-center font-mono-tabular text-slate-600">
                      {stu.admissionNo || '—'}
                    </td>
                    <td className="border border-slate-300 px-2 font-medium text-slate-900">
                      {stu.nameBn}
                    </td>
                    <td className="border border-slate-300 px-2" />
                    <td className="border border-slate-300 px-2" />
                    <td className="border border-slate-300 px-2" />
                    <td className="border border-slate-300 px-2" />
                    <td className="border border-slate-300 px-2" />
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="pt-10 grid grid-cols-3 gap-6 text-center text-xs text-slate-700">
              <div className="border-t border-slate-500 pt-1.5">
                {bn ? 'বিষয় শিক্ষকের স্বাক্ষর' : 'Subject Teacher Signature'}
              </div>
              <div className="border-t border-slate-500 pt-1.5">
                {bn ? 'শ্রেণি শিক্ষকের স্বাক্ষর' : 'Class Teacher Signature'}
              </div>
              <div className="border-t border-slate-500 pt-1.5">
                {bn ? 'অধ্যক্ষ / পরীক্ষা নিয়ন্ত্রক' : 'Principal / Controller'}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
