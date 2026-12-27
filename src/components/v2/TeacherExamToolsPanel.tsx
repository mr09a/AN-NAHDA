import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  ClipboardPaste,
  Download,
  FileText,
  GraduationCap,
  Printer,
  RotateCcw,
  Save,
  Table2,
  Upload,
} from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import {
  subjectEntryFromParts,
  subjectEntryFromTotal,
  subjectEntryToParts,
} from '../../lib/curriculum';
import { formatNumber, toLatinDigits } from '../../lib/i18n';
import { downloadTextFile, exportPrintablePdfFile, triggerSmartPrint } from '../../lib/printDocument';
import { EXAM_TERMS, examTermLabel } from '../../lib/reportCard';
import {
  buildSubjectAnalyticsRows,
  mergeSubjectMarkIntoResult,
} from '../../lib/v2/teacherTools';
import {
  buildBulkMarksJsonBackup,
  formatBulkMarksCopyText,
  parseBulkMarksCopyText,
  readDurableBulkDrafts,
  writeDurableBulkDrafts,
} from '../../lib/v2/bulkMarksBackup';
import {
  loadExamMarksOutbox,
  subscribeExamMarksOutbox,
} from '../../lib/v2/examMarksOutbox';
import type { ExamMarksLockState } from '../../lib/promotionLifecycle';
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
  workspaceId?: string;
  mode: TeacherToolMode;
  onModeChange: (next: TeacherToolMode) => void;
  lang: LangMode;
  madrasaNameBn: string;
  madrasaNameEn: string;
  examTitle: string;
  examYear: string;
  yearOptions?: string[];
  onChangeYear?: (year: string) => void;
  term: ExamTerm;
  onChangeTerm?: (term: ExamTerm) => void;
  classes?: AcademicClass[];
  onChangeClass?: (classId: string) => void;
  editableClassIds?: string[] | null;
  bulkEntryStarted?: boolean;
  onBulkEntryStartedChange?: (started: boolean) => void;
  onExitToolMode?: () => void;
  classObj?: AcademicClass;
  classSubjects: ExamSubject[];
  classStudents: StudentAdmission[];
  resultsByStudentId: Map<string, ExamResult>;
  canEdit: boolean;
  marksLockState?: ExamMarksLockState;
  onOpenExamPlanner?: () => void;
  onSaveResult: (
    result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>,
    studentName: string,
    meta?: { changedSubjectIds?: string[]; removedSubjectIds?: string[] }
  ) => Promise<void>;
  onSaveResultsBatch?: (
    entries: Array<{
      result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>;
      studentName: string;
      studentRoll?: number | null;
      changedSubjectIds?: string[];
      removedSubjectIds?: string[];
    }>,
    contextLabel?: string,
    options?: {
      onChunkSaved?: (savedStudentIds: string[], chunkMerged: ExamResult[]) => void;
    }
  ) => Promise<any>;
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
  workspaceId = 'madrasa-annahda-global',
  mode,
  onModeChange,
  lang,
  madrasaNameBn,
  madrasaNameEn,
  examTitle,
  examYear,
  yearOptions = [examYear],
  onChangeYear,
  term,
  onChangeTerm,
  classes = [],
  onChangeClass,
  editableClassIds = null,
  bulkEntryStarted = false,
  onBulkEntryStartedChange,
  onExitToolMode,
  classObj,
  classSubjects,
  classStudents,
  resultsByStudentId,
  canEdit,
  marksLockState,
  onOpenExamPlanner,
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
  const entryMode: 'total' | 'parts' = 'total';
  const [drafts, setDrafts] = useState<Record<string, DraftRow>>({});
  const [savingAll, setSavingAll] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [pasteModalOpen, setPasteModalOpen] = useState(false);
  const [pasteInputText, setPasteInputText] = useState('');
  const [outboxTick, setOutboxTick] = useState(0);
  const blankSheetRef = useRef<HTMLDivElement | null>(null);
  const lastDraftContextKeyRef = useRef<string>('');

  useEffect(() => {
    return subscribeExamMarksOutbox(() => setOutboxTick((n) => n + 1));
  }, []);

  const outboxMap = useMemo(() => {
    const map = new Map<string, string>(); // studentId -> status / error
    const items = loadExamMarksOutbox(workspaceId);
    for (const item of items) {
      if (
        item.classId === classObj?.id &&
        item.subjectId === selectedSubjectId &&
        item.examYear === examYear &&
        item.term === term
      ) {
        map.set(item.studentId, item.lastError ? `error:${item.lastError}` : 'queued');
      }
    }
    return map;
  }, [workspaceId, classObj?.id, selectedSubjectId, examYear, term, outboxTick]);

  useEffect(() => {
    if (!sortedSubjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(sortedSubjects[0]?.id || '');
    }
  }, [sortedSubjects, selectedSubjectId]);

  const activeSubject = useMemo(
    () => sortedSubjects.find((s) => s.id === selectedSubjectId) || null,
    [sortedSubjects, selectedSubjectId]
  );

  const draftStorageKey =
    classObj?.id && activeSubject?.id
      ? `annahda_bulk_draft_v1:${classObj.id}|${activeSubject.id}|${examYear}|${term}`
      : '';

  useEffect(() => {
    if (!activeSubject) {
      return;
    }
    const contextKey = `${classObj?.id || ''}|${activeSubject.id}|${examYear}|${term}|${entryMode}`;
    const isContextSwitch = lastDraftContextKeyRef.current !== contextKey;
    if (isContextSwitch) {
      lastDraftContextKeyRef.current = contextKey;
      const backedUp = readDurableBulkDrafts(draftStorageKey);
      const next: Record<string, DraftRow> = {};
      for (const stu of classStudents) {
        const savedBackup = backedUp[stu.id];
        if (savedBackup && savedBackup.totalStr !== undefined) {
          next[stu.id] = {
            mode: entryMode,
            totalStr: savedBackup.totalStr ?? '',
            writtenStr: savedBackup.writtenStr ?? '',
            mcqStr: savedBackup.mcqStr ?? '',
            oralStr: savedBackup.oralStr ?? '',
            dirty: true,
          };
        } else {
          const existing = resultsByStudentId.get(stu.id)?.marksBySubject?.[activeSubject.id];
          next[stu.id] = buildInitialDraft(activeSubject, existing, false);
        }
      }
      setDrafts(next);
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
          false
        );
        if (
          !existingRow ||
          existingRow.mode !== fresh.mode ||
          existingRow.totalStr !== fresh.totalStr
        ) {
          next[stu.id] = fresh;
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [classObj?.id, activeSubject, draftStorageKey, classStudents, resultsByStudentId, examYear, term, entryMode]);

  useEffect(() => {
    if (!draftStorageKey) return;
    writeDurableBulkDrafts(draftStorageKey, drafts, classStudents);
  }, [draftStorageKey, drafts, classStudents]);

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
      .filter(
        ({ stu, draft }) =>
          Boolean(draft?.dirty) && !marksLockState?.lockedStudentIds.has(stu.id)
      );
  }, [activeSubject, classStudents, drafts, marksLockState]);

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
    const savedIdSet = new Set<string>();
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
        await onSaveResultsBatch(
          prepared.map((p) => ({
            result: p.result,
            studentName: p.stu.nameBn,
            changedSubjectIds: p.isRemoval ? [] : [activeSubject.id],
            removedSubjectIds: p.isRemoval ? [activeSubject.id] : [],
          })),
          `${activeSubject.nameBn} (${examTitle})`,
          {
            onChunkSaved: (chunkStudentIds) => {
              for (const id of chunkStudentIds) savedIdSet.add(id);
              setSaveProgress({ done: savedIdSet.size, total: prepared.length });
              setDrafts((prev) => {
                const next: Record<string, DraftRow> = { ...prev };
                for (const id of chunkStudentIds) {
                  if (next[id]) next[id] = { ...next[id], dirty: false };
                }
                return next;
              });
            },
          }
        );
        prepared.forEach((p) => savedIdSet.add(p.stu.id));
        setSaveProgress({ done: savedIdSet.size, total: prepared.length });
      } else {
        for (let i = 0; i < prepared.length; i++) {
          const { stu, result, isRemoval } = prepared[i];
          await onSaveResult(result, stu.nameBn, {
            changedSubjectIds: isRemoval ? [] : [activeSubject.id],
            removedSubjectIds: isRemoval ? [activeSubject.id] : [],
          });
          savedIdSet.add(stu.id);
          setSaveProgress({ done: savedIdSet.size, total: prepared.length });
        }
      }
      onNotify?.(
        bn
          ? `${activeSubject.nameBn}: ${formatNumber(pendingWrites.length, 'bn')} জন শিক্ষার্থীর নম্বর সংরক্ষণ হয়েছে`
          : `${activeSubject.nameEn || activeSubject.nameBn}: saved ${pendingWrites.length} student mark(s)`
      );
      setDrafts((prev) => {
        const next: Record<string, DraftRow> = { ...prev };
        for (const id of savedIdSet) {
          if (next[id]) next[id] = { ...next[id], dirty: false };
        }
        return next;
      });
      setConfirmReset(false);
    } catch (err) {
      if (savedIdSet.size > 0) {
        setDrafts((prev) => {
          const next: Record<string, DraftRow> = { ...prev };
          for (const id of savedIdSet) {
            if (next[id]) next[id] = { ...next[id], dirty: false };
          }
          return next;
        });
      }
      const remaining = pendingWrites.length - savedIdSet.size;
      const reason =
        err instanceof Error && err.message
          ? err.message
          : bn
            ? 'নেটওয়ার্ক বা সংরক্ষণ ত্রুটি'
            : 'Network or save error';
      setErrorMsg(
        savedIdSet.size > 0
          ? bn
            ? `মোট ${formatNumber(pendingWrites.length, 'bn')} জনের মধ্যে ${formatNumber(savedIdSet.size, 'bn')} জন সংরক্ষণ হয়েছে। বাকি ${formatNumber(remaining, 'bn')} জন এখনো অসংরক্ষিত (${reason}) — আবার "সব নম্বর সেভ করুন" চাপুন।`
            : `Saved ${savedIdSet.size} of ${pendingWrites.length}. ${remaining} student(s) remain unsaved (${reason}) — tap "Save All" again.`
          : bn
            ? `কোনো নম্বর সংরক্ষণ হয়নি: ${reason}। আপনার লেখা নম্বর নিরাপদ আছে — ঠিক করে আবার "সব নম্বর সেভ করুন" চাপুন।`
            : `Nothing saved: ${reason}. Your entered marks are kept safe — tap "Save All" again.`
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
      next[stu.id] = buildInitialDraft(activeSubject, existing, false);
    }
    setDrafts(next);
    writeDurableBulkDrafts(draftStorageKey, next, classStudents);
    setConfirmReset(false);
    setErrorMsg(null);
  };

  const handleCopyBackup = async () => {
    if (!activeSubject || !classObj) return;
    const text = formatBulkMarksCopyText({
      classObj,
      subject: activeSubject,
      examTitle,
      students: classStudents,
      drafts,
      lang,
    });
    try {
      await navigator.clipboard.writeText(text);
      onNotify?.(
        bn ? 'নম্বর ও শিক্ষার্থীর তালিকা ক্লিপবোর্ডে কপি হয়েছে' : 'Mark list copied to clipboard'
      );
    } catch {
      setErrorMsg(bn ? 'ক্লিপবোর্ডে কপি করা যায়নি' : 'Failed to copy to clipboard');
    }
  };

  const handleDownloadJson = () => {
    if (!activeSubject || !classObj) return;
    const backup = buildBulkMarksJsonBackup({
      classObj,
      subject: activeSubject,
      examYear,
      term,
      students: classStudents,
      drafts,
    });
    const filename = `marks_backup_${classObj.id}_${activeSubject.id}_${examYear}_${term}.json`;
    downloadTextFile({
      content: JSON.stringify(backup, null, 2),
      filename,
      mimeType: 'application/json',
      lang,
      onNotify,
      successMessageBn: 'নম্বরের JSON ব্যাকআপ ফাইল ডাউনলোড হয়েছে',
      successMessageEn: 'JSON backup file downloaded',
    });
  };

  const handleApplyPastedMarks = () => {
    if (!pasteInputText.trim() || !activeSubject) return;
    const parsed = parseBulkMarksCopyText(pasteInputText, classStudents);
    if (!parsed.length) {
      setErrorMsg(bn ? 'কোনো শিক্ষার্থীর নম্বর মেলানো যায়নি। রোল বা নাম মিলিয়ে লিখুন।' : 'No marks matched. Check roll or student name.');
      return;
    }
    setDrafts((prev) => {
      const next = { ...prev };
      for (const p of parsed) {
        const cur = next[p.studentId] || {
          mode: entryMode,
          totalStr: '',
          writtenStr: '',
          mcqStr: '',
          oralStr: '',
          dirty: false,
        };
        const num = parseOptionalMark(p.totalStr);
        if (num !== null && Number.isFinite(num) && num >= 0 && num <= activeSubject.fullMarks) {
          next[p.studentId] = {
            ...cur,
            mode: entryMode,
            totalStr: String(num),
            dirty: true,
          };
        }
      }
      return next;
    });
    setPasteModalOpen(false);
    setPasteInputText('');
    onNotify?.(
      bn
        ? `${formatNumber(parsed.length, 'bn')} জন শিক্ষার্থীর নম্বর বসানো হয়েছে (যাচাই করে সেভ করুন)`
        : `Imported marks for ${parsed.length} student(s)`
    );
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

  const hasActiveUnsavedWork =
    (mode === 'bulk_entry' && bulkEntryStarted) || dirtyRows.length > 0 || savingAll;

  return (
    <section
      className="space-y-4"
      data-unsaved-work={hasActiveUnsavedWork ? 'true' : undefined}
    >
      {/* Sub-navigation bar shown only in Analytics & Blank Sheet tools */}
      {mode !== 'bulk_entry' && (
        <div className="bg-white border border-slate-200 rounded-xl p-2 flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 p-0.5 bg-slate-100 rounded-lg border border-slate-200">
            <button
              type="button"
              onClick={() => {
                onBulkEntryStartedChange?.(false);
                onModeChange('bulk_entry');
              }}
              className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md cursor-pointer text-slate-700 hover:text-[#092C44]"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>{bn ? 'একসাথে নম্বর এন্ট্রি' : 'Bulk Mark Entry'}</span>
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
      )}

      {/* 1. Stage 1: Clean Pre-Entry Setup (Year · Exam · Class · Subject) */}
      {mode === 'bulk_entry' && !bulkEntryStarted && (
        <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 space-y-5 shadow-xs">
          <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-base sm:text-lg font-bold text-[#092C44] flex items-center gap-2">
                <GraduationCap className="w-5 h-5 text-[#136F46]" />
                <span>{bn ? 'একসাথে নম্বর এন্ট্রি — তথ্য বাছাই' : 'Bulk Mark Entry — Select Info'}</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {bn
                  ? 'প্রথমে পরীক্ষা, শ্রেণি ও বিষয় নির্বাচন করুন। পরের পর্দায় শুধু পরিষ্কারভাবে নম্বর লেখার ঘর থাকবে।'
                  : 'Choose exam, class, and subject first. The next screen shows only a clean mark entry sheet.'}
              </p>
            </div>
            {onExitToolMode && (
              <button
                type="button"
                onClick={onExitToolMode}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{bn ? 'ফিরে যান' : 'Back'}</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {bn ? 'শিক্ষাবর্ষ' : 'Academic Year'}
              </label>
              <select
                value={examYear}
                onChange={(e) => onChangeYear?.(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#092C44]"
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {bn ? formatNumber(y, 'bn') : y}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {bn ? 'পরীক্ষার ধরন' : 'Exam Term'}
              </label>
              <select
                value={term}
                onChange={(e) => onChangeTerm?.(e.target.value as ExamTerm)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#092C44]"
              >
                {EXAM_TERMS.map((item) => (
                  <option key={item.key} value={item.key}>
                    {bn ? `${item.bn} পরীক্ষা` : `${item.en} Exam`}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {bn ? 'শ্রেণি নির্বাচন করুন' : 'Select Class'}
              </label>
              <select
                value={classObj?.id || ''}
                onChange={(e) => onChangeClass?.(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#092C44]"
              >
                {classes.map((c) => {
                  const isMine = editableClassIds !== null && editableClassIds.includes(c.id);
                  const label = bn ? c.nameBn : c.nameEn;
                  return (
                    <option key={c.id} value={c.id}>
                      {isMine ? (bn ? `★ ${label} (আমার দায়িত্ব)` : `★ ${label} (Assigned)`) : label}
                    </option>
                  );
                })}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                {bn ? 'বিষয় নির্বাচন করুন' : 'Select Subject'}
              </label>
              <select
                value={selectedSubjectId}
                onChange={(e) => setSelectedSubjectId(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#092C44]"
              >
                {sortedSubjects.length === 0 ? (
                  <option value="">
                    {bn ? 'এই শ্রেণিতে কোনো বিষয় নেই' : 'No subjects loaded'}
                  </option>
                ) : (
                  sortedSubjects.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code ? `[${s.code}] ` : ''}
                      {bn ? s.nameBn : s.nameEn || s.nameBn} ({formatNumber(s.fullMarks, lang)})
                    </option>
                  ))
                )}
              </select>
            </div>
          </div>

          {activeSubject && classObj && (
            <div className="rounded-xl bg-[#F8FAFC] border border-slate-200 p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">{bn ? 'শ্রেণি' : 'Class'}</span>
                <strong className="text-[#092C44] text-sm mt-0.5 block">
                  {bn ? classObj.nameBn : classObj.nameEn}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">{bn ? 'বিষয়' : 'Subject'}</span>
                <strong className="text-[#092C44] text-sm mt-0.5 block truncate">
                  {bn ? activeSubject.nameBn : activeSubject.nameEn || activeSubject.nameBn}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">{bn ? 'পূর্ণমান · পাস' : 'Full · Pass'}</span>
                <strong className="font-mono-tabular text-[#136F46] text-sm mt-0.5 block">
                  {formatNumber(activeSubject.fullMarks, lang)} · {formatNumber(activeSubject.passMarks, lang)}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">{bn ? 'শিক্ষার্থী' : 'Students'}</span>
                <strong className="font-mono-tabular text-slate-900 text-sm mt-0.5 block">
                  {formatNumber(classStudents.length, lang)} {bn ? 'জন' : ''}
                </strong>
              </div>
            </div>
          )}

          {marksLockState?.locked && (
            <div className="text-xs text-amber-950 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5 space-y-2">
              <p className="font-semibold">
                {bn ? marksLockState.reasonBn : marksLockState.reasonEn}
              </p>
              {marksLockState.reasonType === 'unscheduled' && onOpenExamPlanner && (
                <button
                  type="button"
                  onClick={onOpenExamPlanner}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <span>{bn ? 'প্রথম সাময়িক তারিখ নির্ধারণ করুন' : 'Set First Term Date'}</span>
                </button>
              )}
            </div>
          )}

          {!canEdit && (
            <div className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              {bn
                ? 'এই শ্রেণির নম্বর আপনি শুধু দেখতে পারবেন। সম্পাদনার অনুমতির জন্য প্রধান শিক্ষক বা অ্যাডমিনের সাথে যোগাযোগ করুন।'
                : 'Read-only access for this class.'}
            </div>
          )}

          <div className="pt-1 flex flex-wrap items-center justify-end gap-2.5">
            <button
              type="button"
              disabled={!activeSubject || classStudents.length === 0 || Boolean(marksLockState?.allLocked)}
              onClick={() => onBulkEntryStartedChange?.(true)}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-2.5 text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] disabled:opacity-50 cursor-pointer shadow-xs whitespace-nowrap"
            >
              <span>{bn ? 'নম্বর এন্ট্রি শুরু করুন' : 'Start Mark Entry'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 2. Stage 2: Clutter-Free 3-Column Bulk Marks Entry */}
      {mode === 'bulk_entry' && bulkEntryStarted && (
        <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          {/* Clean Top Context Header: Class · Subject · Full Marks · Change Info · Save */}
          <div className="px-4 py-4 sm:px-6 border-b border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-[#092C44] text-white text-xs font-bold whitespace-nowrap">
                  {bn ? classObj?.nameBn : classObj?.nameEn}
                </span>
                <h2 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                  {activeSubject
                    ? `${activeSubject.code ? `[${activeSubject.code}] ` : ''}${bn ? activeSubject.nameBn : activeSubject.nameEn || activeSubject.nameBn}`
                    : '—'}
                </h2>
              </div>
              <p className="text-xs text-slate-600 font-mono-tabular">
                {examTermLabel(term, lang)} {bn ? formatNumber(examYear, 'bn') : examYear}
                {activeSubject
                  ? bn
                    ? ` · পূর্ণমান: ${formatNumber(activeSubject.fullMarks, 'bn')} · পাস: ${formatNumber(activeSubject.passMarks, 'bn')}`
                    : ` · Full: ${activeSubject.fullMarks} · Pass: ${activeSubject.passMarks}`
                  : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleCopyBackup}
                title={bn ? 'ক্লিপবোর্ডে কপি রাখুন' : 'Copy backup to clipboard'}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <ClipboardPaste className="w-3.5 h-3.5 text-[#136F46]" />
                <span>{bn ? 'কপি' : 'Copy'}</span>
              </button>
              <button
                type="button"
                onClick={() => setPasteModalOpen(true)}
                title={bn ? 'কপি বা লিষ্ট থেকে নম্বর বসান' : 'Paste / Import marks'}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 text-[#136F46]" />
                <span>{bn ? 'বসাতাম' : 'Paste'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadJson}
                title={bn ? 'JSON ব্যাকআপ ডাউনলোড' : 'Download JSON backup'}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5 text-[#136F46]" />
                <span>{bn ? 'JSON' : 'JSON'}</span>
              </button>

              <button
                type="button"
                disabled={savingAll}
                onClick={() => {
                  setErrorMsg(null);
                  setConfirmReset(false);
                  onBulkEntryStartedChange?.(false);
                }}
                className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{bn ? 'তথ্য বদলান' : 'Change Info'}</span>
              </button>

              {dirtyRows.length > 0 && canEdit && (
                confirmReset ? (
                  <div className="inline-flex items-center gap-1.5 bg-red-50 border border-red-200 rounded-xl px-2.5 py-1.5">
                    <span className="text-xs font-bold text-red-800 whitespace-nowrap">
                      {bn ? 'রিসেট?' : 'Reset?'}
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
                    className="min-h-[42px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer whitespace-nowrap"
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
                  className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] disabled:opacity-50 cursor-pointer shadow-xs whitespace-nowrap"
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
                          : `Save All (${dirtyRows.length})`
                        : bn
                          ? 'সব নম্বর সেভ করুন'
                          : 'Save All'}
                  </span>
                </button>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="mx-4 mt-4 flex items-start gap-2 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {marksLockState?.locked && (
            <div className="mx-4 mt-4 text-xs font-medium text-amber-950 bg-amber-50 border border-amber-300 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <span>{bn ? marksLockState.reasonBn : marksLockState.reasonEn}</span>
              {marksLockState.reasonType === 'unscheduled' && onOpenExamPlanner && (
                <button
                  type="button"
                  onClick={onOpenExamPlanner}
                  className="min-h-[34px] px-3 py-1 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  {bn ? 'প্রথম সাময়িক তারিখ নির্ধারণ করুন' : 'Set First Term Date'}
                </button>
              )}
            </div>
          )}

          {!canEdit && (
            <div className="mx-4 mt-4 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
              {bn
                ? 'এই শ্রেণির নম্বর আপনি শুধু দেখতে পারবেন।'
                : 'Read-only access for this class.'}
            </div>
          )}

          {classStudents.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              {bn ? 'এই শ্রেণিতে কোনো শিক্ষার্থী তালিকাভুক্ত নেই।' : 'No students enrolled in this class.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-[#092C44] text-white text-xs font-semibold">
                    <th className="py-3 px-4 w-20 text-center">{bn ? 'রোল' : 'Roll'}</th>
                    <th className="py-3 px-4">{bn ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                    <th className="py-3 px-4 w-36 sm:w-44 text-center">
                      {bn ? 'প্রাপ্ত নম্বর' : 'Marks'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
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

                    const isStuLocked = Boolean(marksLockState?.lockedStudentIds.has(stu.id));
                    return (
                      <tr
                        key={stu.id}
                        className={
                          isStuLocked
                            ? 'bg-amber-50/40'
                            : check.error
                              ? 'bg-red-50/40'
                              : draft.dirty
                                ? 'bg-amber-50/35'
                                : 'hover:bg-slate-50/60'
                        }
                      >
                        <td className="py-3 px-4 text-center text-sm font-mono-tabular font-bold text-[#092C44]">
                          {formatNumber(stu.classRoll ?? '-', lang)}
                        </td>
                        <td className="py-3 px-4 text-sm sm:text-base font-medium text-slate-900">
                          <div className="flex flex-wrap items-center gap-2">
                            <span>{bn ? stu.nameBn : stu.nameEn || stu.nameBn}</span>
                            {isStuLocked && (
                              <span className="text-[10px] font-bold text-amber-900 bg-amber-100 border border-amber-300 px-1.5 py-0.5 rounded">
                                {bn ? 'লক (উত্তীর্ণ)' : 'Locked'}
                              </span>
                            )}
                            {(() => {
                              const st = outboxMap.get(stu.id);
                              if (st) {
                                const isErr = st.startsWith('error:');
                                return (
                                  <span
                                    className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${
                                      isErr
                                        ? 'bg-red-50 text-red-800 border-red-200'
                                        : 'bg-amber-50 text-amber-800 border-amber-200'
                                    }`}
                                    title={isErr ? st.slice(6) : undefined}
                                  >
                                    {isErr ? (bn ? 'ত্রুটি' : 'Error') : (bn ? 'ফোনে জমা' : 'Queued')}
                                  </span>
                                );
                              }
                              if (draft.dirty) {
                                return (
                                  <span className="text-[10px] font-semibold text-amber-700 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded">
                                    {bn ? 'অসংরক্ষিত' : 'Unsaved'}
                                  </span>
                                );
                              }
                              const hasServerMark = resultsByStudentId.get(stu.id)?.marksBySubject?.[activeSubject?.id || ''];
                              if (hasServerMark) {
                                return (
                                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded">
                                    {bn ? 'সার্ভারে সেভ' : 'Saved'}
                                  </span>
                                );
                              }
                              return null;
                            })()}
                          </div>
                        </td>
                        <td className="py-2.5 px-4 text-center">
                          <div className="inline-flex flex-col items-center">
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={!canEdit || savingAll || isStuLocked}
                              data-bulk-row={idx}
                              data-bulk-first="true"
                              value={draft.totalStr}
                              onChange={(e) => updateDraftField(stu.id, 'totalStr', e.target.value)}
                              onKeyDown={(e) => focusNextInput(e, idx)}
                              placeholder={isStuLocked ? (bn ? 'লক' : 'Locked') : '—'}
                              aria-label={`${stu.nameBn} ${bn ? 'প্রাপ্ত নম্বর' : 'marks'}`}
                              className={`w-24 sm:w-28 min-h-[44px] text-center text-base font-mono-tabular font-bold bg-white border rounded-xl focus:outline-none disabled:bg-slate-100 disabled:text-slate-500 ${
                                check.error
                                  ? 'border-red-500 text-red-700 focus:border-red-600'
                                  : draft.dirty
                                    ? 'border-amber-400 focus:border-[#092C44]'
                                    : 'border-slate-300 focus:border-[#092C44]'
                              }`}
                            />
                            {check.error && (
                              <span className="mt-1 text-[11px] font-medium text-red-600">
                                {bn
                                  ? `সর্বোচ্চ ${formatNumber(activeSubject?.fullMarks ?? 100, 'bn')}`
                                  : `Max ${activeSubject?.fullMarks ?? 100}`}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Single compact sticky bottom bar ONLY when there are unsaved changes or saving */}
      {mode === 'bulk_entry' && bulkEntryStarted && canEdit && (dirtyRows.length > 0 || savingAll) && (
        <div className="no-print sticky bottom-[76px] lg:bottom-4 z-20 bg-[#092C44] text-white rounded-2xl px-4 py-3 shadow-lg border border-emerald-400/35 flex items-center justify-between gap-2.5">
          <div className="text-xs sm:text-sm font-semibold truncate">
            {savingAll && saveProgress
              ? bn
                ? `সেভ হচ্ছে: ${formatNumber(saveProgress.done, 'bn')}/${formatNumber(saveProgress.total, 'bn')}`
                : `Saving: ${saveProgress.done}/${saveProgress.total}`
              : bn
                ? `${formatNumber(dirtyRows.length, 'bn')} জনের নম্বর পরিবর্তিত`
                : `${dirtyRows.length} unsaved`}
          </div>
          <button
            type="button"
            disabled={savingAll || !activeSubject}
            onClick={handleSaveBulk}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] disabled:opacity-60 cursor-pointer shrink-0 whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>
              {savingAll
                ? bn
                  ? 'সেভ হচ্ছে...'
                  : 'Saving...'
                : bn
                  ? `সব নম্বর সেভ করুন (${formatNumber(dirtyRows.length, 'bn')})`
                  : `Save All (${dirtyRows.length})`}
            </span>
          </button>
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
                  exportPrintablePdfFile(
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

      {/* Paste Import Modal */}
      {pasteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-xl overflow-hidden flex flex-col">
            <div className="px-5 py-3.5 bg-[#092C44] text-white flex items-center justify-between">
              <h3 className="font-display font-bold text-sm sm:text-base">
                {bn ? 'নম্বর পেস্ট বা ইম্পোর্ট করুন' : 'Paste or Import Marks'}
              </h3>
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                {bn
                  ? 'রোল বা নামসহ নম্বর কপি করে নিচের ঘরে পেস্ট করুন (যেমন: "১। আক্তারিনা — ৮৫" বা "আক্তারিনা: ৮৫")।'
                  : 'Paste list with roll/name and marks (e.g. "1. John - 85").'}
              </p>
              <textarea
                value={pasteInputText}
                onChange={(e) => setPasteInputText(e.target.value)}
                rows={8}
                placeholder={bn ? '১। রায়হান — ৮৫\n২। ফাতেমা — ৭৬' : '1. Rayhan — 85\n2. Fatima — 76'}
                className="w-full p-3 text-xs font-mono bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#092C44]"
              />
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPasteModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-100 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={handleApplyPastedMarks}
                className="px-5 py-2 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] cursor-pointer"
              >
                {bn ? 'নম্বর বসান' : 'Apply Marks'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
