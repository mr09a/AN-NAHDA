import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CalendarDays,
  ClipboardPaste,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  Printer,
  QrCode,
  X,
} from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import { useBackLayer } from '../lib/backNavigation';
import {
  downloadTextFile,
  exportPrintablePdfFile,
  sanitizeFilename,
  triggerSmartPrint,
} from '../lib/printDocument';
import { getDualCalendarSnapshot } from '../lib/calendar';
import {
  buildCanonicalExamSubjectsForClass,
  calculateStudentExamSummary,
  getBoardSubjectsForClass,
  getGradeFromPercentage,
  recomputeExamResultWithSubjects,
  subjectEntryFromParts,
  subjectEntryFromTotal,
  subjectEntryToParts,
  subjectEntryToTotal,
} from '../lib/curriculum';
import { formatNumber, toLatinDigits } from '../lib/i18n';
import { diffEditedSubjectIds } from '../lib/examSync';
import { computeClassResultProgress } from '../lib/resultProgress';
import {
  EXAM_TERMS,
  averagePercent,
  effectiveFullMarks,
  effectivePassMarks,
  examTermLabel,
  examTitleFor,
  isLegacyExamResult,
  isPublishedResult,
  meritRanks,
  normalizeExamYear,
  resultTerm,
} from '../lib/reportCard';
import {
  MADRASAH_GRADING_SCALE,
  buildMarksheetBatchBundle,
  type DetailedMarksheetItem,
  type MarksheetScope,
  type MarksheetSortMode,
} from '../lib/v2/marksheetDocument';
import { buildTabulationCsv } from '../lib/v2/teacherTools';
import { generateQrDataUrl } from '../lib/v2/qrVerify';
import { DigitalCardsHub } from './v2/DigitalCardsHub';
import { ExamPlannerPanel } from './v2/ExamPlannerPanel';
import { SmartListMarksModal } from './v2/SmartListMarksModal';
import { StudentProgressChart } from './v2/StudentProgressChart';
import {
  TeacherExamToolsPanel,
  type TeacherToolMode,
} from './v2/TeacherExamToolsPanel';
import type {
  AcademicClass,
  ExamResult,
  ExamScheduleEntry,
  ExamSchedulePayload,
  ExamSubject,
  ExamTerm,
  LangMode,
  StudentAdmission,
  SubjectMarkEntry,
} from '../types/madrasa';

interface ExamResultsViewProps {
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  hijriOffsetDays: number;
  classes: AcademicClass[];
  students: StudentAdmission[];
  examSubjects: ExamSubject[];
  subjectsLoaded?: boolean;
  examResults: ExamResult[];
  editableClassIds: string[] | null;
  defaultClassId?: string;
  canManageSubjects: boolean;
  /** Admin, class teacher, and subject teacher may publish/unpublish results. */
  canPublish?: boolean;
  /** Admin and assigned class teachers may edit exam schedules. */
  canManageSchedules?: boolean;
  readOnlyGuardian?: boolean;
  lang: LangMode;
  onSeedBoardSubjects: (classId: string) => Promise<void>;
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
    contextLabel?: string,
    options?: {
      onChunkSaved?: (savedStudentIds: string[], chunkMerged: ExamResult[]) => void;
    }
  ) => Promise<void>;
  onQuickAddStudent?: (classId: string, nameBn: string) => Promise<StudentAdmission | null>;
  onOpenSubjectSettings: () => void;
  onNotify?: (msg: string) => void;
  /** Publish/unpublish the selected class+term results (stamps merit). */
  onPublishResults?: (input: {
    classId: string;
    classNameBn: string;
    examYear: string;
    term: ExamTerm;
    results: ExamResult[];
    published: boolean;
    subjects?: ExamSubject[];
  }) => Promise<void>;
  /** Office-only one-tap migration of pre-term (legacy) results. */
  canBackfillLegacy?: boolean;
  onBackfillLegacy?: () => Promise<void>;
  /** v2.00 Exam routine, seat plan & QR card props. */
  examSchedules?: ExamScheduleEntry[];
  onSaveExamSchedule?: (payload: ExamSchedulePayload) => Promise<void>;
  onDeleteExamSchedule?: (entry: ExamScheduleEntry) => Promise<void>;
  showPrivateContact?: boolean;
  onLogActivity?: (input: {
    actionType: 'marksheet_print';
    summaryBn: string;
    summaryEn: string;
    classId?: string;
    targetId?: string;
    targetLabel?: string;
  }) => void;
}


export function ExamResultsView({
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  hijriOffsetDays,
  classes,
  students,
  examSubjects,
  subjectsLoaded = true,
  examResults,
  editableClassIds,
  defaultClassId,
  canManageSubjects,
  canPublish = false,
  canManageSchedules,
  readOnlyGuardian = false,
  lang,
  onSeedBoardSubjects,
  onSaveResult,
  onSaveResultsBatch,
  onQuickAddStudent,
  onOpenSubjectSettings,
  onNotify,
  onPublishResults,
  canBackfillLegacy = false,
  onBackfillLegacy,
  examSchedules = [],
  onSaveExamSchedule,
  onDeleteExamSchedule,
  showPrivateContact = false,
  onLogActivity,
}: ExamResultsViewProps) {
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const visibleClasses = useMemo(() => {
    if (!readOnlyGuardian) return sortedClasses;
    const childClassIds = new Set(students.map((s) => s.classId));
    const filtered = sortedClasses.filter((c) => childClassIds.has(c.id));
    return filtered.length > 0 ? filtered : sortedClasses;
  }, [readOnlyGuardian, sortedClasses, students]);

  const [selectedClassId, setSelectedClassId] = useState<string>(
    () =>
      (defaultClassId && visibleClasses.some((c) => c.id === defaultClassId) ? defaultClassId : '') ||
      (readOnlyGuardian && students[0]?.classId) ||
      (editableClassIds && editableClassIds[0]) ||
      visibleClasses[0]?.id ||
      'class-6'
  );
  const [selectedTerm, setSelectedTerm] = useState<ExamTerm>('annual');
  const [selectedYear, setSelectedYear] = useState<string>(() =>
    normalizeExamYear(academicYear || String(new Date().getFullYear()))
  );
  const [activeSection, setActiveSection] = useState<
    'marks' | 'transcript' | 'admit' | 'planner' | 'cards'
  >(() => (readOnlyGuardian ? 'transcript' : 'marks'));
  const [transcriptStudentId, setTranscriptStudentId] = useState<string | null>(null);
  const [transcriptViewAll, setTranscriptViewAll] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfProgressText, setPdfProgressText] = useState('');
  const [teacherToolMode, setTeacherToolMode] = useState<TeacherToolMode | null>(null);
  const [bulkEntryStarted, setBulkEntryStarted] = useState(false);
  const [smartListOpen, setSmartListOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const prevDefaultClassIdRef = useRef<string | undefined>(defaultClassId);
  useEffect(() => {
    if (defaultClassId === prevDefaultClassIdRef.current) return;
    prevDefaultClassIdRef.current = defaultClassId;
    if (defaultClassId && visibleClasses.some((c) => c.id === defaultClassId)) {
      setSelectedClassId(defaultClassId);
    }
  }, [defaultClassId, visibleClasses]);

  useEffect(() => {
    if (visibleClasses.length === 0) return;
    // Teachers may VIEW every class. editableClassIds only limits which
    // class's marks they may change; it must not force the selection back.
    if (!visibleClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(visibleClasses[0].id);
    }
  }, [visibleClasses, editableClassIds, selectedClassId]);

  // Marks Entry Modal State
  const [editingStudent, setEditingStudent] = useState<StudentAdmission | null>(null);
  const [marksDraft, setMarksDraft] = useState<Record<string, SubjectMarkEntry>>({});
  const initialMarksSnapshotRef = useRef<Record<string, SubjectMarkEntry>>({});
  const [marksEntryMode, setMarksEntryMode] = useState<'total' | 'parts'>('total');
  const [marksWarning, setMarksWarning] = useState<string | null>(null);
  const [unlockedSubjectIds, setUnlockedSubjectIds] = useState<Set<string>>(() => new Set());
  const [publishConfirmKey, setPublishConfirmKey] = useState<string | null>(null);
  const [savingMarks, setSavingMarks] = useState(false);

  // Printable Marksheet & Admit Card Modal State
  const [marksheetModal, setMarksheetModal] = useState<{
    scope: MarksheetScope;
    studentId?: string;
  } | null>(null);
  const [marksheetSort, setMarksheetSort] = useState<MarksheetSortMode>('roll');
  const [includeAllClassCover, setIncludeAllClassCover] = useState(true);
  const [marksheetQrMap, setMarksheetQrMap] = useState<Record<string, string>>({});
  const [admitCardStudents, setAdmitCardStudents] = useState<StudentAdmission[] | null>(null);
  const [admitScheduleNote, setAdmitScheduleNote] = useState<string>('');
  const tabulationRef = useRef<HTMLElement | null>(null);
  const meritRef = useRef<HTMLElement | null>(null);
  const marksheetSheetRef = useRef<HTMLDivElement | null>(null);
  const inlineMarksheetRef = useRef<HTMLDivElement | null>(null);
  const admitSheetRef = useRef<HTMLDivElement | null>(null);
  const autoSeedTriedRef = useRef<Set<string>>(new Set());

  useBackLayer(Boolean(editingStudent), 'exam-marks-modal', () => setEditingStudent(null));
  useBackLayer(Boolean(marksheetModal), 'exam-marksheet-modal', () =>
    setMarksheetModal(null)
  );
  useBackLayer(Boolean(admitCardStudents), 'exam-admit-modal', () =>
    setAdmitCardStudents(null)
  );
  useBackLayer(teacherToolMode !== null && !readOnlyGuardian, 'exam-teacher-tool', () => {
    setTeacherToolMode(null);
    setBulkEntryStarted(false);
  });
  useBackLayer(
    teacherToolMode === 'bulk_entry' && bulkEntryStarted && !readOnlyGuardian,
    'exam-bulk-entry-stage2',
    () => setBulkEntryStarted(false)
  );

  const examYear = selectedYear;
  const examTitle =
    lang === 'bn'
      ? `${examTermLabel(selectedTerm, 'bn')} পরীক্ষা ${formatNumber(examYear, 'bn')}`
      : `${examTermLabel(selectedTerm, 'en')} Exam ${examYear}`;
  const yearOptions = useMemo(() => {
    const years = new Set<string>([normalizeExamYear(academicYear || String(new Date().getFullYear()))]);
    for (const r of examResults) years.add(normalizeExamYear(r.examYear));
    return Array.from(years).sort().reverse();
  }, [academicYear, examResults]);
  const legacyCount = useMemo(
    () => examResults.filter(isLegacyExamResult).length,
    [examResults]
  );

  const classObj = visibleClasses.find((c) => c.id === selectedClassId);
  const canEditSelectedClass =
    !readOnlyGuardian && (!editableClassIds || editableClassIds.includes(selectedClassId));

  const classSubjects = useMemo(
    () =>
      examSubjects
        .filter((s) => s.classId === selectedClassId)
        .sort((a, b) => a.order - b.order),
    [examSubjects, selectedClassId]
  );

  // Auto-load official BMEB board subjects once per unseeded class (e.g. Class 3 or Class 5)
  // when an Admin opens the class, AFTER initial subjects hydration completes.
  useEffect(() => {
    if (
      !subjectsLoaded ||
      !canManageSubjects ||
      readOnlyGuardian ||
      !selectedClassId ||
      classSubjects.length > 0 ||
      seeding ||
      autoSeedTriedRef.current.has(selectedClassId)
    ) {
      return;
    }
    autoSeedTriedRef.current.add(selectedClassId);
    setSeeding(true);
    setActionError(null);
    void onSeedBoardSubjects(selectedClassId)
      .catch((err) => {
        setActionError(
          err instanceof Error
            ? err.message
            : lang === 'bn'
              ? 'বোর্ড বিষয় স্বয়ংক্রিয়ভাবে লোড করা যায়নি — নিচের বাটনে চাপুন।'
              : 'Could not auto-load board subjects — press the button below.'
        );
      })
      .finally(() => {
        setSeeding(false);
      });
  }, [subjectsLoaded, canManageSubjects, readOnlyGuardian, selectedClassId, classSubjects.length, seeding, onSeedBoardSubjects, lang]);

  // Board subjects not loaded yet (e.g. offline or pending auto-seed): use the
  // canonical BMEB subject list so CSV export and marksheets always stay accurate.
  const csvSubjects = useMemo<ExamSubject[]>(() => {
    if (classSubjects.length > 0) return classSubjects;
    return buildCanonicalExamSubjectsForClass(selectedClassId);
  }, [classSubjects, selectedClassId]);
  const usingFallbackCsvSubjects = classSubjects.length === 0;

  const classStudents = useMemo(
    () =>
      students
        .filter((s) => s.classId === selectedClassId)
        .sort((a, b) => (a.classRoll ?? 9999) - (b.classRoll ?? 9999)),
    [students, selectedClassId]
  );

  const resultsByStudentId = useMemo(() => {
    const map = new Map<string, ExamResult>();
    for (const r of examResults) {
      if (
        r.classId === selectedClassId &&
        normalizeExamYear(r.examYear) === examYear &&
        resultTerm(r) === selectedTerm
      ) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [examResults, selectedClassId, examYear, selectedTerm]);

  const liveResultByStudentId = useMemo(() => {
    const map = new Map<string, ReturnType<typeof recomputeExamResultWithSubjects>>();
    for (const [studentId, res] of resultsByStudentId.entries()) {
      map.set(studentId, recomputeExamResultWithSubjects(res, classSubjects));
    }
    return map;
  }, [resultsByStudentId, classSubjects]);

  const selectedClassProgress = useMemo(
    () =>
      computeClassResultProgress({
        classId: selectedClassId,
        students: classStudents,
        configuredSubjects: classSubjects,
        examResults,
        examYear,
        term: selectedTerm,
      }),
    [selectedClassId, classStudents, classSubjects, examResults, examYear, selectedTerm]
  );

  const isResultCompleteForClass = (res?: ExamResult): boolean => {
    if (!res) return false;
    if (classSubjects.length === 0) {
      return Object.keys(res.marksBySubject || {}).length > 0;
    }
    return classSubjects.every((subj) => Boolean(res.marksBySubject?.[subj.id]));
  };

  // Merit ranks (complete & passed only, GPA then total, shared ranks on ties).
  // Guardians receive only their child's document, so for them the merit
  // stamped at publish time is the only trustworthy rank.
  const meritRankByStudentId = useMemo(
    () =>
      meritRanks(
        Array.from(resultsByStudentId.values())
          .filter((r) =>
            classSubjects.length === 0
              ? Object.keys(r.marksBySubject || {}).length > 0
              : classSubjects.every((subj) => Boolean(r.marksBySubject?.[subj.id]))
          )
          .map((r) => {
            const live = liveResultByStudentId.get(r.studentId);
            return live
              ? {
                  ...r,
                  totalObtained: live.totalObtained,
                  totalFullMarks: live.totalFullMarks,
                  averagePercent: live.averagePercent,
                  gpa: live.gpa,
                  letterGrade: live.letterGrade,
                  passed: live.passed,
                }
              : r;
          })
      ),
    [resultsByStudentId, classSubjects, liveResultByStudentId]
  );
  const meritFor = (studentId: string, res?: ExamResult): number | undefined => {
    // Staff see the live rank from current marks; the stamped position is
    // only for guardians, who receive just their child's document. A stale
    // stamp must never outrank the live calculation in staff lists.
    if (!readOnlyGuardian) return meritRankByStudentId.get(studentId);
    if (typeof res?.meritPosition === 'number' && res.meritPosition > 0) {
      return res.meritPosition;
    }
    return undefined;
  };
  const publishedCount = useMemo(
    () => Array.from(resultsByStudentId.values()).filter(isPublishedResult).length,
    [resultsByStudentId]
  );
  const allPublished =
    resultsByStudentId.size > 0 && publishedCount === resultsByStudentId.size;
  // Publish completeness: active students with no result yet, plus students
  // whose saved result is missing one or more subjects (e.g. 2/7 entered).
  const missingResultCount = classStudents.filter(
    (stu) =>
      (!stu.enrollmentStatus || stu.enrollmentStatus === 'active') &&
      !resultsByStudentId.has(stu.id)
  ).length;
  const incompleteResultCount = selectedClassProgress.partialCount;
  const hasPublishGap = missingResultCount > 0 || incompleteResultCount > 0;
  const publishKey = `${selectedClassId}|${examYear}|${selectedTerm}|${missingResultCount}|${incompleteResultCount}|${resultsByStudentId.size}`;
  const publishConfirmPending =
    hasPublishGap && publishConfirmKey === publishKey;

  // The publish button is always visible on the results page (staff);
  // when it cannot be used, the reason is shown instead of hiding it.
  const publishBlockedReason: string | null = !onPublishResults
    ? lang === 'bn'
      ? 'প্রকাশের ব্যবস্থা এই পেজে যুক্ত হয়নি — অ্যাডমিনকে জানান।'
      : 'Publishing is not connected on this page — please tell the Admin.'
    : !canPublish
      ? lang === 'bn'
        ? 'ফলাফল প্রকাশের অনুমতি আপনার নেই — শ্রেণী শিক্ষক বা অ্যাডমিন প্রকাশ করবেন।'
        : 'You do not have publish permission — the class teacher or Admin publishes.'
      : !canEditSelectedClass
        ? lang === 'bn'
          ? 'এই শ্রেণি আপনার দায়িত্বে নয় — শুধু দেখার অনুমতি আছে, প্রকাশ করা যাবে না।'
          : 'This class is not assigned to you — view only, cannot publish.'
        : resultsByStudentId.size === 0
          ? lang === 'bn'
            ? 'এখনো কোনো শিক্ষার্থীর নম্বর এন্ট্রি হয়নি — নম্বর বসালে প্রকাশ করা যাবে।'
            : 'No marks entered yet — enter marks first, then publish.'
          : null;

  // Summary from the actual entered marks: a student counts as
  // passed/failed only when every subject is entered; everyone else
  // (partial or no marks) is incomplete, never failed.
  const classSummary = useMemo(() => {
    let complete = 0;
    let passed = 0;
    let aPlus = 0;
    for (const stu of classStudents) {
      const res = resultsByStudentId.get(stu.id);
      if (!res || classSubjects.length === 0) continue;
      if (!classSubjects.every((subj) => Boolean(res.marksBySubject?.[subj.id]))) continue;
      complete += 1;
      const hasCompulsory = classSubjects.some((subj) => !subj.isOptional);
      const failedCompulsory = classSubjects.some((subj) => {
        if (hasCompulsory && subj.isOptional) return false;
        const full = effectiveFullMarks(subj);
        const obtained = Math.max(
          0,
          Math.min(full, Number(res.marksBySubject?.[subj.id]?.total) || 0)
        );
        return obtained < effectivePassMarks(full, subj.passMarks);
      });
      if (!failedCompulsory) {
        passed += 1;
        const summary = calculateStudentExamSummary(
          classSubjects.map((subj) => ({
            ...subj,
            fullMarks: effectiveFullMarks(subj),
            passMarks: effectivePassMarks(effectiveFullMarks(subj), subj.passMarks),
          })),
          res.marksBySubject || {}
        );
        if (summary.letterGrade === 'A+') aPlus += 1;
      }
    }
    return {
      students: classStudents.length,
      evaluated: resultsByStudentId.size,
      complete,
      passed,
      failed: complete - passed,
      incomplete: classStudents.length - complete,
      aPlus,
    };
  }, [classStudents, resultsByStudentId, classSubjects]);

  const openMarksEditor = (stu: StudentAdmission) => {
    const existing = resultsByStudentId.get(stu.id);
    const initial: Record<string, SubjectMarkEntry> = {};
    for (const subj of classSubjects) {
      const saved = existing?.marksBySubject?.[subj.id];
      if (saved) {
        initial[subj.id] = { ...saved };
      }
    }
    initialMarksSnapshotRef.current = Object.fromEntries(
      Object.entries(initial).map(([k, v]) => [k, { ...v }])
    );
    setMarksDraft(initial);
    // Saved part-based marks open in parts mode; otherwise direct total.
    const hasParts = Object.values(initial).some(
      (e) => !e.directTotal && (e.written > 0 || e.mcq > 0 || e.oral > 0)
    );
    setMarksEntryMode(hasParts ? 'parts' : 'total');
    setUnlockedSubjectIds(new Set());
    setMarksWarning(null);
    setActionError(null);
    setEditingStudent(stu);
  };

  const updateSubjectTotal = (subj: ExamSubject, rawVal: string) => {
    const cleaned = toLatinDigits(rawVal).trim();
    if (!cleaned) {
      setMarksWarning(null);
      setMarksDraft((prev) => {
        if (!prev[subj.id]) return prev;
        const next = { ...prev };
        delete next[subj.id];
        return next;
      });
      return;
    }
    const full = effectiveFullMarks(subj);
    const num = parseInt(cleaned, 10) || 0;
    // Never clamp silently: tell the teacher the mark was capped.
    setMarksWarning(
      num > full
        ? lang === 'bn'
          ? `⚠️ ${subj.nameBn}: পূর্ণমান ${formatNumber(full, 'bn')}, কিন্তু ${formatNumber(num, 'bn')} লেখা হয়েছে — নম্বর ${formatNumber(full, 'bn')}-এ সীমাবদ্ধ রাখা হলো। ঠিক করে লিখুন।`
          : `⚠️ ${subj.nameEn}: full marks ${full}, but ${num} was entered — capped at ${full}. Please correct it.`
        : null
    );
    setMarksDraft((prev) => ({
      ...prev,
      [subj.id]: subjectEntryFromTotal(subj, num),
    }));
  };

  // Switching total <-> parts converts only subjects that actually have marks entered.
  const switchMarksEntryMode = (mode: 'total' | 'parts') => {
    if (mode === marksEntryMode) return;
    setMarksDraft((prev) => {
      const next: Record<string, SubjectMarkEntry> = {};
      for (const subj of classSubjects) {
        const entry = prev[subj.id];
        if (!entry) continue;
        next[subj.id] =
          mode === 'parts'
            ? subjectEntryToParts(subj, entry)
            : subjectEntryToTotal(subj, entry);
      }
      return next;
    });
    setMarksEntryMode(mode);
  };

  const updateSubjectScore = (
    subj: ExamSubject,
    part: 'written' | 'mcq' | 'oral',
    rawVal: string
  ) => {
    const cleaned = toLatinDigits(rawVal).trim();
    const maxForPart =
      part === 'written'
        ? subj.writtenMarks
        : part === 'mcq'
          ? subj.mcqMarks
          : subj.oralPracticalMarks;
    if (!cleaned) {
      setMarksWarning(null);
      setMarksDraft((prev) => {
        const cur = prev[subj.id];
        if (!cur) return prev;
        const nextCur = { ...cur, [part]: 0 };
        if (nextCur.written === 0 && nextCur.mcq === 0 && nextCur.oral === 0) {
          const next = { ...prev };
          delete next[subj.id];
          return next;
        }
        return { ...prev, [subj.id]: subjectEntryFromParts(subj, nextCur) };
      });
      return;
    }
    const rawNum = parseInt(cleaned, 10) || 0;
    setMarksWarning(
      rawNum > maxForPart
        ? lang === 'bn'
          ? `⚠️ ${subj.nameBn}: এই অংশের পূর্ণমান ${formatNumber(maxForPart, 'bn')}, কিন্তু ${formatNumber(rawNum, 'bn')} লেখা হয়েছে — নম্বর ${formatNumber(maxForPart, 'bn')}-এ সীমাবদ্ধ রাখা হলো। ঠিক করে লিখুন।`
          : `⚠️ ${subj.nameEn}: this part's full marks is ${maxForPart}, but ${rawNum} was entered — capped at ${maxForPart}. Please correct it.`
        : null
    );
    const num = Math.max(0, Math.min(maxForPart, rawNum));

    setMarksDraft((prev) => {
      const cur = prev[subj.id] || { written: 0, mcq: 0, oral: 0, total: 0 };
      const next = subjectEntryFromParts(subj, { ...cur, [part]: num });
      return { ...prev, [subj.id]: next };
    });
  };

  const draftSummary = useMemo(
    () =>
      calculateStudentExamSummary(
        classSubjects.map((subj) => ({
          ...subj,
          fullMarks: effectiveFullMarks(subj),
          passMarks: effectivePassMarks(effectiveFullMarks(subj), subj.passMarks),
        })),
        marksDraft
      ),
    [classSubjects, marksDraft]
  );

  const handleSaveMarks = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingStudent) return;
    setSavingMarks(true);
    setActionError(null);
    try {
      const existingResult = resultsByStudentId.get(editingStudent.id);
      const wasPublished = existingResult
        ? isPublishedResult(existingResult)
        : false;
      // Preserve published state when the actor has publish permission.
      const published = canPublish && wasPublished;
      const { changedIds, removedIds } = diffEditedSubjectIds(
        initialMarksSnapshotRef.current,
        marksDraft
      );
      await onSaveResult(
        {
          examYear,
          term: selectedTerm,
          examTitle: examTitleFor(selectedTerm, examYear),
          published,
          meritPosition: published ? existingResult?.meritPosition ?? null : null,
          studentId: editingStudent.id,
          classId: selectedClassId,
          marksBySubject: marksDraft,
          ...draftSummary,
        },
        editingStudent.nameBn,
        {
          changedSubjectIds: changedIds,
          removedSubjectIds: removedIds,
        }
      );
      setEditingStudent(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রেজাল্ট সংরক্ষণ করা যায়নি'
            : 'Could not save exam result'
      );
    } finally {
      setSavingMarks(false);
    }
  };

  const todayCal = useMemo(
    () => getDualCalendarSnapshot(new Date(), hijriOffsetDays),
    [hijriOffsetDays]
  );


  const marksheetBundle = useMemo(() => {
    if (!marksheetModal) return null;
    return buildMarksheetBatchBundle({
      scope: marksheetModal.scope,
      sortMode: marksheetSort,
      examYear,
      term: selectedTerm,
      examTitle,
      madrasaNameEn,
      madrasaNameBn,
      classes: visibleClasses,
      students,
      examSubjects,
      examResults,
      selectedClassId,
      selectedStudentId: marksheetModal.studentId,
      readOnlyGuardian,
    });
  }, [
    marksheetModal,
    marksheetSort,
    examYear,
    selectedTerm,
    examTitle,
    madrasaNameEn,
    madrasaNameBn,
    visibleClasses,
    students,
    examSubjects,
    examResults,
    selectedClassId,
    readOnlyGuardian,
  ]);

  const transcriptCandidateStudents = useMemo(
    () =>
      classStudents.filter(
        (s) => !readOnlyGuardian || resultsByStudentId.has(s.id)
      ),
    [classStudents, readOnlyGuardian, resultsByStudentId]
  );

  // Keep inline preview pointed at a valid student in the active class
  useEffect(() => {
    if (transcriptViewAll) return;
    if (transcriptCandidateStudents.length === 0) {
      if (transcriptStudentId !== null) setTranscriptStudentId(null);
      return;
    }
    if (
      !transcriptStudentId ||
      !transcriptCandidateStudents.some((s) => s.id === transcriptStudentId)
    ) {
      setTranscriptStudentId(transcriptCandidateStudents[0].id);
    }
  }, [transcriptCandidateStudents, transcriptStudentId, transcriptViewAll]);

  const inlineTranscriptBundle = useMemo(() => {
    if (activeSection !== 'transcript') return null;
    if (transcriptCandidateStudents.length === 0) return null;
    const isSingle = !transcriptViewAll && Boolean(transcriptStudentId);
    return buildMarksheetBatchBundle({
      scope: isSingle ? 'student' : 'class',
      sortMode: marksheetSort,
      examYear,
      term: selectedTerm,
      examTitle,
      madrasaNameEn,
      madrasaNameBn,
      classes: visibleClasses,
      students,
      examSubjects,
      examResults,
      selectedClassId,
      selectedStudentId: isSingle ? transcriptStudentId || undefined : undefined,
      readOnlyGuardian,
    });
  }, [
    activeSection,
    transcriptCandidateStudents.length,
    transcriptViewAll,
    transcriptStudentId,
    marksheetSort,
    examYear,
    selectedTerm,
    examTitle,
    madrasaNameEn,
    madrasaNameBn,
    visibleClasses,
    students,
    examSubjects,
    examResults,
    selectedClassId,
    readOnlyGuardian,
  ]);

  const activeQrBundle = marksheetBundle || inlineTranscriptBundle;

  const marksheetQrSignature = useMemo(() => {
    if (!activeQrBundle) return '';
    return activeQrBundle.items
      .map(
        (item) =>
          `${item.verificationCode}:${item.liveTotalObtained}:${item.displayGpa}:${item.totalFullMarks}`
      )
      .join('|');
  }, [activeQrBundle]);

  useEffect(() => {
    if (!activeQrBundle || activeQrBundle.items.length === 0) return;
    let active = true;
    Promise.all(
      activeQrBundle.items.map(async (item) => {
        const url = await generateQrDataUrl(item.qrPayload, 220);
        return [item.verificationCode, url] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        setMarksheetQrMap((prev) => {
          const next = { ...prev };
          for (const [code, url] of entries) next[code] = url;
          return next;
        });
      })
      .catch(() => {
        // Non-fatal: verification code remains printed cleanly
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marksheetQrSignature]);

  const marksheetExamTitleEn = `${examTermLabel(selectedTerm, 'en')} Examination ${examYear}`;
  const marksheetIssueDateEn = `${todayCal.gregorian.day} ${todayCal.gregorian.monthEn} ${todayCal.gregorian.year}`;

  const marksheetDocTitle = useMemo(() => {
    if (!marksheetModal || !marksheetBundle) return `Mark_Sheet_${examYear}`;
    if (marksheetModal.scope === 'all_classes') {
      return `${madrasaNameEn || madrasaNameBn}_All_Classes_Mark_Sheet_${examYear}`;
    }
    if (marksheetModal.scope === 'class') {
      return `${classObj?.nameEn || classObj?.nameBn || selectedClassId}_Mark_Sheet_${examYear}`;
    }
    const single = marksheetBundle.items[0];
    const rollTag =
      single?.student.classRoll !== undefined && single?.student.classRoll !== null
        ? `_Roll_${single.student.classRoll}`
        : '';
    return `Mark_Sheet${rollTag}_${single?.student.nameEn || single?.student.nameBn || 'Student'}_${examYear}`;
  }, [marksheetModal, marksheetBundle, examYear, madrasaNameBn, madrasaNameEn, classObj, selectedClassId]);

  const isBulkEntryFocused = teacherToolMode === 'bulk_entry' && !readOnlyGuardian;

  const renderMarksheetArticle = (item: DetailedMarksheetItem) => {
    const qrSrc = marksheetQrMap[item.verificationCode];
    const institutionTitleEn = (
      madrasaNameEn || 'AN-NAHDA GLOBAL MODEL MADRASA'
    ).toUpperCase();
    const studentNameDisplay = item.student.nameEn?.trim() || item.student.nameBn || '—';
    const studentIdDisplay = item.student.admissionNo?.trim() || item.student.id || '—';
    const fatherDisplay = item.student.fatherName?.trim() || '—';
    const motherDisplay = item.student.motherName?.trim() || '—';
    const classDisplay = `${item.classObj.nameEn?.trim() || item.classObj.nameBn || '—'}${
      item.student.section ? ` (${item.student.section})` : ''
    }`;
    const rollDisplay =
      item.student.classRoll !== undefined && item.student.classRoll !== null
        ? String(item.student.classRoll)
        : '—';
    const meritDisplay = item.meritPosition !== null ? `#${item.meritPosition}` : '—';

    return (
      <article
        key={`${item.classObj.id}-${item.student.id}`}
        data-high-subject-count={item.subjects.length >= 12 ? 'true' : undefined}
        className="print-sheet-page marksheet-sheet relative overflow-hidden bg-white border-[2.5px] border-[#092C44] p-[5px] shadow-xs print:shadow-none"
      >
        <div className="marksheet-inner-frame relative border border-[#B48327] px-3 sm:px-5 py-3 sm:py-4 space-y-2.5 flex flex-col">
          {/* Corner Frame Ornaments */}
          <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-3 h-3 border-t-2 border-l-2 border-[#B48327]" />
          <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-3 h-3 border-t-2 border-r-2 border-[#B48327]" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 w-3 h-3 border-b-2 border-l-2 border-[#B48327]" />
          <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 w-3 h-3 border-b-2 border-r-2 border-[#B48327]" />

          <div className="relative z-10 h-[3px] bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#B48327]" />

          {/* Top Official Header */}
          <div className="marksheet-header-row relative z-10 border-b-[1.5px] border-[#092C44] pb-2.5 flex items-start justify-between gap-2.5 sm:gap-3">
            <div className="marksheet-header-left shrink-0 pt-0.5 sm:min-w-[96px] flex justify-center">
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={institutionTitleEn}
                referrerPolicy="no-referrer"
                className="marksheet-header-logo w-16 h-16 sm:w-20 sm:h-20 object-contain"
              />
            </div>

            <div className="marksheet-header-center flex-1 min-w-0 text-center space-y-1">
              <h2 className="text-[15px] sm:text-[19px] font-bold text-[#092C44] leading-tight tracking-tight">
                {institutionTitleEn}
              </h2>
              <p className="text-[12px] sm:text-[14px] font-bold text-[#136F46] leading-snug">
                {madrasaNameBn}
              </p>
              <p className="text-[10px] sm:text-[11.5px] text-slate-700 leading-tight">
                Pakerhat, Khansama, Dinajpur
              </p>
              <div className="pt-1">
                <span className="inline-block px-5 py-0.5 bg-[#092C44] text-white text-[11px] sm:text-[12.5px] font-bold tracking-[0.18em] uppercase border border-[#092C44]">
                  MARK SHEET
                </span>
              </div>
              <div className="pt-0.5 flex flex-wrap items-center justify-center gap-x-3 gap-y-0.5 text-[10px] sm:text-[11.5px] text-slate-900">
                <span>
                  <strong className="text-[#092C44]">Examination:</strong>{' '}
                  {marksheetExamTitleEn}
                </span>
                <span>
                  <strong className="text-[#092C44]">Session:</strong> {examYear}
                </span>
                <span>
                  <strong className="text-[#092C44]">Date:</strong>{' '}
                  {marksheetIssueDateEn}
                </span>
              </div>
            </div>

            <div className="marksheet-header-right shrink-0 sm:min-w-[96px] flex flex-col items-end gap-1">
              {qrSrc && (
                <div className="flex flex-col items-center gap-0.5">
                  <div className="bg-white border border-slate-400 p-[2px]">
                    <img
                      src={qrSrc}
                      alt={`QR ${item.verificationCode}`}
                      className="marksheet-header-qr w-14 h-14 sm:w-[62px] sm:h-[62px] object-contain block"
                    />
                  </div>
                  <span className="text-[7.5px] sm:text-[8px] font-semibold leading-none tracking-tight text-[#092C44] tabular-nums whitespace-nowrap">
                    {item.verificationCode}
                  </span>
                  <span className="text-[6.5px] sm:text-[7px] leading-none text-slate-600 whitespace-nowrap">
                    mr09a.github.io/AN-NAHDA
                  </span>
                </div>
              )}
              <table className="marksheet-grading-table border-collapse border border-slate-500 bg-white text-[8px] sm:text-[8.5px] leading-tight">
                <thead>
                  <tr className="bg-slate-100 text-[#092C44]">
                    <th className="border border-slate-500 px-1 py-[1px] text-center font-bold">
                      Range
                    </th>
                    <th className="border border-slate-500 px-1 py-[1px] text-center font-bold">
                      Grade
                    </th>
                    <th className="border border-slate-500 px-1 py-[1px] text-center font-bold">
                      GPA
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {MADRASAH_GRADING_SCALE.map((tier) => (
                    <tr key={tier.grade}>
                      <td className="border border-slate-400 px-1 py-[1px] text-center text-slate-800 tabular-nums whitespace-nowrap">
                        {tier.range}
                      </td>
                      <td className="border border-slate-400 px-1 py-[1px] text-center font-bold text-[#092C44] whitespace-nowrap">
                        {tier.grade}
                      </td>
                      <td className="border border-slate-400 px-1 py-[1px] text-center text-slate-800 tabular-nums whitespace-nowrap">
                        {tier.gpa}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Bounded Body Zone: Student Info + Subject Table with Full-Color Watermark (NEVER enters signatures) */}
          <div className="marksheet-body-zone relative space-y-2.5">
            <div
              aria-hidden="true"
              className="marksheet-watermark-layer pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
            >
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="marksheet-watermark w-[62%] max-w-[460px] max-h-[98%] aspect-square object-contain opacity-[0.22] select-none pointer-events-none"
              />
            </div>

            <div className="marksheet-student-grid relative z-10 grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-x-5 gap-y-1 border border-slate-500 bg-transparent px-3 py-2 text-[11px] sm:text-[12px] leading-snug">
              <div className="flex gap-1 min-w-0">
                <span className="text-slate-700 font-semibold w-[96px] shrink-0">
                  Name of Student
                </span>
                <span className="font-bold text-[#092C44] break-words">
                  : {studentNameDisplay}
                </span>
              </div>
              <div className="flex gap-1 min-w-0">
                <span className="text-slate-700 font-semibold w-[86px] shrink-0">
                  Student ID
                </span>
                <span className="font-bold text-slate-900 tabular-nums break-all">
                  : {studentIdDisplay}
                </span>
              </div>
              <div className="flex gap-1 min-w-0">
                <span className="text-slate-700 font-semibold w-[96px] shrink-0">
                  Father&apos;s Name
                </span>
                <span className="font-semibold text-slate-900 break-words">
                  : {fatherDisplay}
                </span>
              </div>
              <div className="flex gap-1 min-w-0">
                <span className="text-slate-700 font-semibold w-[86px] shrink-0">
                  Class
                </span>
                <span className="font-bold text-[#092C44]">
                  : {classDisplay}
                </span>
              </div>
              <div className="flex gap-1 min-w-0">
                <span className="text-slate-700 font-semibold w-[96px] shrink-0">
                  Mother&apos;s Name
                </span>
                <span className="font-semibold text-slate-900 break-words">
                  : {motherDisplay}
                </span>
              </div>
              <div className="flex gap-1 min-w-0">
                <span className="text-slate-700 font-semibold w-[86px] shrink-0">
                  Roll No.
                </span>
                <span className="font-bold text-[#092C44] tabular-nums">
                  : {rollDisplay}
                </span>
              </div>
              <div className="flex gap-1 min-w-0 sm:col-span-2 print:col-span-2 pt-0.5 border-t border-slate-300/80">
                <span className="text-slate-700 font-semibold w-[96px] shrink-0">
                  Merit Position
                </span>
                <span className="font-bold text-[#092C44] tabular-nums">
                  : {meritDisplay}
                </span>
              </div>
            </div>

            {item.hasResultTotalMismatch && (
              <div className="no-print relative z-10 bg-amber-50 border border-amber-300 px-3 py-1.5 text-[11px] font-medium text-amber-900">
                {lang === 'bn'
                  ? `সতর্কতা: সংরক্ষিত ফলাফলের মোট পূর্ণমান (${formatNumber(item.result.totalFullMarks, 'bn')}) বর্তমান বিষয়ের যোগফল (${formatNumber(item.totalFullMarks, 'bn')}) থেকে ভিন্ন। সঠিক যোগফল এখানে দেখানো হয়েছে — নম্বরটি পুনরায় সংরক্ষণ করুন।`
                  : `Notice: Saved result total (${item.result.totalFullMarks}) differs from current subject sum (${item.totalFullMarks}). Showing the accurate subject sum — please re-save this result.`}
              </div>
            )}

            <div className="relative z-10">
              <table className="marksheet-subjects-table w-full text-left border-collapse text-[10px] sm:text-[11.5px] border border-slate-600 bg-transparent">
                <thead>
                  <tr className="bg-slate-200/70 text-[#092C44] text-[9.5px] sm:text-[11px] font-bold">
                    <th className="marksheet-code-col py-1.5 px-1 border border-slate-600 text-center whitespace-nowrap w-[42px] sm:w-[50px]">
                      Code
                    </th>
                    <th className="py-1.5 px-1.5 sm:px-2 border border-slate-600">
                      Subject
                    </th>
                    <th className="py-1.5 px-1 sm:px-1.5 border border-slate-600 text-center whitespace-nowrap">
                      Full Marks
                    </th>
                    <th className="py-1.5 px-1 sm:px-1.5 border border-slate-600 text-center whitespace-nowrap">
                      Highest Marks
                    </th>
                    <th className="py-1.5 px-1 sm:px-1.5 border border-slate-600 text-center whitespace-nowrap">
                      Marks Obtained
                    </th>
                    <th className="py-1.5 px-1 sm:px-1.5 border border-slate-600 text-center whitespace-nowrap">
                      Letter Grade
                    </th>
                    <th className="py-1.5 px-1 sm:px-1.5 border border-slate-600 text-center whitespace-nowrap">
                      Grade Point
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {item.subjects.length === 0 ? (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-4 px-3 border border-slate-500 text-center text-xs font-semibold text-amber-900 bg-amber-50/50"
                      >
                        No subjects configured for this class yet.
                      </td>
                    </tr>
                  ) : (
                    item.subjects.map((subj) => (
                      <tr
                        key={subj.subjectId}
                        className={subj.entered && !subj.passed ? 'bg-red-50/40' : 'bg-transparent'}
                      >
                        <td className="py-1 px-1 border border-slate-500 text-center tabular-nums text-slate-700 whitespace-nowrap">
                          {subj.code?.trim() || '—'}
                        </td>
                        <td className="py-1 px-1.5 sm:px-2 border border-slate-500">
                          <span className="font-semibold text-slate-900">
                            {subj.nameEn || subj.nameBn}
                          </span>
                        </td>
                        <td className="py-1 px-1 sm:px-1.5 border border-slate-500 text-center tabular-nums font-medium text-slate-900">
                          {subj.fullMarks}
                        </td>
                        <td className="py-1 px-1 sm:px-1.5 border border-slate-500 text-center tabular-nums text-slate-800">
                          {subj.highestInClass !== null ? subj.highestInClass : '—'}
                        </td>
                        <td className="py-1 px-1 sm:px-1.5 border border-slate-500 text-center tabular-nums font-bold text-[#092C44]">
                          {subj.entered ? subj.total : '—'}
                        </td>
                        <td
                          className={`py-1 px-1 sm:px-1.5 border border-slate-500 text-center tabular-nums font-bold ${
                            !subj.entered
                              ? 'text-slate-500'
                              : subj.passed
                                ? 'text-[#136F46]'
                                : 'text-red-700'
                          }`}
                        >
                          {subj.entered ? subj.grade : '—'}
                        </td>
                        <td className="py-1 px-1 sm:px-1.5 border border-slate-500 text-center tabular-nums text-slate-900">
                          {subj.entered ? subj.gpa.toFixed(2) : '—'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {!item.isComplete && item.missingCount > 0 && (
            <div className="relative z-10 border border-amber-400 bg-amber-50/90 px-3 py-1.5 text-[10px] sm:text-[11px] text-amber-950">
              <strong className="font-bold">
                Pending Marks ({item.enteredCount}/{item.subjects.length} entered):
              </strong>{' '}
              {item.subjects
                .filter((s) => !s.entered)
                .map((s) => s.nameEn || s.nameBn)
                .join(', ')}
            </div>
          )}

          <div className="marksheet-summary-grid relative z-10 grid grid-cols-2 sm:grid-cols-4 print:grid-cols-4 gap-0 border border-slate-600 bg-slate-50/80 text-center text-[11px] sm:text-[12px]">
            <div className="border-r border-b sm:border-b-0 print:border-b-0 border-slate-500 px-2 py-1.5">
              <span className="block text-[9.5px] sm:text-[10px] font-semibold text-slate-600 uppercase tracking-wide">
                Total Marks
              </span>
              <span className="font-bold text-[#092C44] tabular-nums">
                {item.enteredCount > 0
                  ? `${item.liveTotalObtained} / ${item.totalFullMarks}`
                  : '—'}
              </span>
            </div>
            <div className="sm:border-r print:border-r border-b sm:border-b-0 print:border-b-0 border-slate-500 px-2 py-1.5">
              <span className="block text-[9.5px] sm:text-[10px] font-semibold text-slate-600 uppercase tracking-wide">
                GPA
              </span>
              <span className="font-bold text-[#092C44] tabular-nums">
                {item.isComplete
                  ? `${item.displayGpa.toFixed(2)} (${item.displayLetterGrade})`
                  : '—'}
              </span>
            </div>
            <div className="border-r border-slate-500 px-2 py-1.5">
              <span className="block text-[9.5px] sm:text-[10px] font-semibold text-slate-600 uppercase tracking-wide">
                Merit Position
              </span>
              <span className="font-bold text-[#092C44] tabular-nums">
                {meritDisplay}
              </span>
            </div>
            <div className="px-2 py-1.5">
              <span className="block text-[9.5px] sm:text-[10px] font-semibold text-slate-600 uppercase tracking-wide">
                Result
              </span>
              <span
                className={`font-bold ${
                  item.resultStatusEn === 'Incomplete'
                    ? 'text-amber-800'
                    : item.resultStatusEn === 'Passed'
                      ? 'text-[#136F46]'
                      : 'text-red-700'
                }`}
              >
                {item.resultStatusEn}
              </span>
            </div>
          </div>

          <div className="marksheet-signature-footer relative z-10 mt-auto pt-6 text-[11px] sm:text-[11.5px] text-slate-800">
            <div className="grid grid-cols-3 gap-6 items-end text-center pt-5">
              <div className="border-t border-slate-700 pt-1 font-bold text-slate-900">
                Student
                <span className="block text-[9px] font-normal text-slate-600">
                  Signature &amp; Seal
                </span>
              </div>
              <div className="border-t border-slate-700 pt-1 font-bold text-slate-900">
                Class Teacher
                <span className="block text-[9px] font-normal text-slate-600">
                  Signature &amp; Seal
                </span>
              </div>
              <div className="border-t border-slate-700 pt-1 font-bold text-[#092C44]">
                Principal
                <span className="block text-[9px] font-normal text-slate-600">
                  Signature &amp; Seal
                </span>
              </div>
            </div>
          </div>
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-4">
      {/* Top-Level Separated Result Workspace Buttons — each tool lives in its own tab (no long scrolling!) */}
      {!isBulkEntryFocused && (
        <nav
          aria-label={lang === 'bn' ? 'রেজাল্ট বিভাগসমূহ' : 'Result sections'}
          className={`no-print grid gap-2 bg-white border border-slate-200 rounded-xl p-2 ${
            readOnlyGuardian ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
          }`}
        >
          {!readOnlyGuardian && (
            <button
              type="button"
              onClick={() => {
                setActiveSection('marks');
                setTeacherToolMode(null);
              }}
              className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
                activeSection === 'marks'
                  ? 'bg-[#092C44] text-white border-[#092C44] shadow-xs'
                  : 'bg-slate-50 text-[#092C44] border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Edit3 className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'নম্বর এন্ট্রি' : 'Marks Entry'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setActiveSection('transcript');
              setTeacherToolMode(null);
            }}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
              activeSection === 'transcript'
                ? 'bg-[#136F46] text-white border-[#136F46] shadow-xs'
                : 'bg-emerald-50/70 text-[#136F46] border-emerald-200 hover:bg-emerald-100'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'ট্রান্সক্রিপ্ট' : 'Transcript'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveSection('admit');
              setTeacherToolMode(null);
            }}
            className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
              activeSection === 'admit'
                ? 'bg-[#B48327] text-white border-[#B48327] shadow-xs'
                : 'bg-amber-50/70 text-[#092C44] border-amber-200 hover:bg-amber-100'
            }`}
          >
            <FileText className="w-4 h-4 shrink-0" />
            <span>{lang === 'bn' ? 'এডমিট কার্ড' : 'Admit Card'}</span>
          </button>
          {!readOnlyGuardian && (
            <button
              type="button"
              onClick={() => {
                setActiveSection('planner');
                setTeacherToolMode(null);
              }}
              className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer ${
                activeSection === 'planner'
                  ? 'bg-[#092C44] text-white border-[#092C44] shadow-xs'
                  : 'bg-sky-50/70 text-[#092C44] border-sky-200 hover:bg-sky-100'
              }`}
            >
              <CalendarDays className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'পরীক্ষার রুটিন ও সিট প্ল্যান' : 'Routine & Seat Plan'}</span>
            </button>
          )}
          {!readOnlyGuardian && (
            <button
              type="button"
              onClick={() => {
                setActiveSection('cards');
                setTeacherToolMode(null);
              }}
              className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-bold rounded-lg border transition cursor-pointer col-span-2 sm:col-span-1 ${
                activeSection === 'cards'
                  ? 'bg-[#136F46] text-white border-[#136F46] shadow-xs'
                  : 'bg-slate-50 text-[#092C44] border-slate-200 hover:bg-slate-100'
              }`}
            >
              <QrCode className="w-4 h-4 shrink-0" />
              <span>{lang === 'bn' ? 'QR ও সনদপত্র' : 'QR & Certificates'}</span>
            </button>
          )}
        </nav>
      )}

      {/* Header & Class Picker (hidden during distraction-free bulk marks entry) */}
      {!isBulkEntryFocused && activeSection === 'marks' && (
      <section className="no-print bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Award className="w-4 h-4 text-[#092C44]" />
              <span>
                {lang === 'bn'
                  ? `${examTitle} — রিপোর্ট কার্ড ও মেধাতালিকা`
                  : `${examTitle} — Report Cards & Merit List`}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {lang === 'bn'
                ? 'বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড (ইবতেদায়ী ও দাখিল) অনুমোদিত বিষয় ও ৭-ধাপের GPA গ্রেডিং'
                : 'Bangladesh Madrasah Education Board (Ebtedayee & Dakhil) subjects and 7-tier GPA scale'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={examYear}
              onChange={(e) => setSelectedYear(e.target.value)}
              aria-label={lang === 'bn' ? 'শিক্ষাবর্ষ' : 'Academic year'}
              className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
            >
              {yearOptions.map((year) => (
                <option key={year} value={year}>
                  {lang === 'bn' ? formatNumber(year, 'bn') : year}
                </option>
              ))}
            </select>
            <select
              value={selectedTerm}
              onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
              aria-label={lang === 'bn' ? 'পরীক্ষার ধরন' : 'Exam term'}
              className="min-h-[40px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
            >
              {EXAM_TERMS.map((term) => (
                <option key={term.key} value={term.key}>
                  {lang === 'bn' ? `${term.bn} পরীক্ষা` : `${term.en} Exam`}
                </option>
              ))}
            </select>
            <select
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
            >
              {visibleClasses.map((c) => {
                const isMine =
                  !readOnlyGuardian &&
                  editableClassIds !== null &&
                  editableClassIds.includes(c.id);
                const label = lang === 'bn' ? c.nameBn : c.nameEn;
                return (
                  <option key={c.id} value={c.id}>
                    {isMine
                      ? lang === 'bn'
                        ? `★ ${label} (আমার দায়িত্ব)`
                        : `★ ${label} (Assigned)`
                      : label}
                  </option>
                );
              })}
            </select>

            {canManageSubjects && !readOnlyGuardian && (
              <button
                type="button"
                onClick={onOpenSubjectSettings}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'বিষয় ও নম্বর সেটিংস' : 'Manage Subjects'}</span>
              </button>
            )}

            {!readOnlyGuardian && (editableClassIds === null || editableClassIds.length > 0) && (
              <button
                type="button"
                onClick={() => setSmartListOpen(true)}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#092C44] border border-[#D4AF37]/50 rounded-lg hover:bg-[#0E3D5E] cursor-pointer whitespace-nowrap shrink-0 shadow-sm"
              >
                <ClipboardPaste className="w-4 h-4 text-[#F3D98B]" />
                <span>{lang === 'bn' ? 'লিষ্ট থেকে নম্বর বসান' : 'Paste Marks List'}</span>
              </button>
            )}

            {!readOnlyGuardian && classSubjects.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setBulkEntryStarted(false);
                    setTeacherToolMode((prev) => (prev === 'bulk_entry' ? null : 'bulk_entry'));
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
                    teacherToolMode === 'bulk_entry'
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'text-[#092C44] bg-indigo-50 border-indigo-200 hover:bg-indigo-100'
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'একসাথে নম্বর এন্ট্রি' : 'Bulk Marks'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTeacherToolMode((prev) => (prev === 'analytics' ? null : 'analytics'))
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
                    teacherToolMode === 'analytics'
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'বিষয় বিশ্লেষণ' : 'Analytics'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTeacherToolMode((prev) => (prev === 'blank_sheet' ? null : 'blank_sheet'))
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border cursor-pointer whitespace-nowrap shrink-0 ${
                    teacherToolMode === 'blank_sheet'
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'text-slate-700 bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ফাঁকা নম্বরপত্র' : 'Blank Sheet'}</span>
                </button>
              </>
            )}

            {!readOnlyGuardian && (
              <>
                <button
                  type="button"
                  disabled={classStudents.length === 0}
                  title={
                    usingFallbackCsvSubjects
                      ? lang === 'bn'
                        ? 'বোর্ড বিষয় লোড হয়নি — আদর্শ ফলব্যাক বিষয় দিয়ে CSV তৈরি হবে'
                        : 'Board subjects not loaded — CSV will use standard fallback subjects'
                      : undefined
                  }
                  onClick={() => {
                    const csv = buildTabulationCsv({
                      classObj,
                      classStudents,
                      classSubjects: csvSubjects,
                      resultsByStudentId,
                      meritRankByStudentId,
                    });
                    const filename = `${sanitizeFilename(`${classObj?.nameBn || selectedClassId}_${examTitle}_tabulation`)}.csv`;
                    downloadTextFile({
                      content: csv,
                      filename,
                      mimeType: 'text/csv',
                      lang,
                      onNotify,
                      successMessageBn: usingFallbackCsvSubjects
                        ? 'বোর্ড বিষয় লোড হয়নি বলে আদর্শ ফলব্যাক বিষয় দিয়ে CSV তৈরি হয়েছে — স্থায়ী ঠিক করতে নিচ থেকে বিষয় লোড করুন'
                        : 'ট্যাবুলেশন CSV ফাইল ডাউনলোড হয়েছে',
                      successMessageEn: usingFallbackCsvSubjects
                        ? 'Board subjects are not loaded, so the CSV used standard fallback subjects — load subjects below to fix permanently'
                        : 'Tabulation CSV downloaded',
                    });
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border rounded-lg whitespace-nowrap shrink-0 ${
                    classStudents.length === 0
                      ? 'text-slate-400 bg-slate-100 border-slate-200 cursor-not-allowed'
                      : 'text-[#136F46] bg-emerald-50 border-emerald-200 hover:bg-emerald-100 cursor-pointer'
                  }`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'CSV এক্সপোর্ট' : 'CSV Export'}</span>
                </button>
                <button
                  type="button"
                  disabled={generatingPdf}
                  onClick={() => {
                    void (async () => {
                      setGeneratingPdf(true);
                      try {
                        await exportPrintablePdfFile(
                          tabulationRef.current,
                          `${madrasaNameBn} - ${examTitle} - ${classObj?.nameBn || ''}`,
                          lang,
                          onNotify
                        );
                      } finally {
                        setGeneratingPdf(false);
                      }
                    })();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerSmartPrint({
                      targetElement: tabulationRef.current,
                      title: `${madrasaNameBn} - ${examTitle} - ${classObj?.nameBn || ''}`,
                      lang,
                      onNotify,
                    })
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ট্যাবুলেশন শিট প্রিন্ট' : 'Print Tabulation'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {/* Summary Metrics for Selected Class */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-slate-100">
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-xs text-slate-500">
              {lang === 'bn' ? 'তালিকাভুক্ত শিক্ষার্থী' : 'Students in Class'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-[#092C44] mt-0.5">
              {formatNumber(classStudents.length, lang)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-xs text-slate-500">
              {lang === 'bn' ? 'সব বিষয়ের নম্বর এন্ট্রি সম্পন্ন' : 'Complete Results'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5">
              {formatNumber(classSummary.complete, lang)}
              <span className="text-xs font-semibold text-amber-700">
                {' '}
                · {lang === 'bn' ? 'অসম্পূর্ণ' : 'Incomplete'}{' '}
                {formatNumber(classSummary.incomplete, lang)}
              </span>
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-xs text-slate-500">
              {lang === 'bn' ? 'উত্তীর্ণ (পাস) / A+' : 'Passed / A+'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-emerald-700 mt-0.5">
              {formatNumber(classSummary.passed, lang)} · A+:{' '}
              {formatNumber(classSummary.aPlus, lang)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-xs text-slate-500">
              {lang === 'bn' ? 'অনুত্তীর্ণ (ফেল)' : 'Failed'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-red-700 mt-0.5">
              {formatNumber(classSummary.failed, lang)}
            </p>
          </div>
        </div>

        {!readOnlyGuardian && usingFallbackCsvSubjects && classStudents.length > 0 && (
          <p className={`text-xs font-medium rounded-lg p-3 border ${seeding ? 'text-[#092C44] bg-sky-50 border-sky-200' : 'text-amber-900 bg-amber-50 border-amber-200'}`}>
            {seeding
              ? lang === 'bn'
                ? `${classObj?.nameBn || selectedClassId}-এর বোর্ড অনুমোদিত বিষয়সমূহ স্বয়ংক্রিয়ভাবে লোড হচ্ছে...`
                : `Automatically loading board subjects for ${classObj?.nameEn || selectedClassId}...`
              : lang === 'bn'
                ? `⚠️ ${classObj?.nameBn || selectedClassId}-এর বোর্ড বিষয় এখনো ডাটাবেসে সংরক্ষিত হয়নি। মার্কশীট ও CSV আদর্শ বোর্ড বিষয় (${formatNumber(csvSubjects.length, 'bn')}টি) ব্যবহার করছে। স্থায়ীভাবে সংরক্ষণের জন্য নিচের বাটনে চাপুন।`
                : `⚠️ Board subjects are not saved yet for ${classObj?.nameEn || selectedClassId}. Marksheets and CSV are using standard board subjects (${csvSubjects.length}). Press the button below to save permanently.`}
          </p>
        )}

        {!readOnlyGuardian && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
            <p className="text-xs text-emerald-900">
              {publishBlockedReason ? (
                <span className="font-semibold text-slate-700">{publishBlockedReason}</span>
              ) : allPublished
                ? lang === 'bn'
                  ? 'এই শ্রেণির ফলাফল প্রকাশিত — অভিভাবকরা নিজের সন্তানের রিপোর্ট কার্ড দেখতে পাচ্ছেন।'
                  : 'Published — guardians can see their own child report card.'
                : lang === 'bn'
                  ? `প্রকাশিত ${formatNumber(publishedCount, 'bn')}/${formatNumber(resultsByStudentId.size, 'bn')} জন। প্রকাশ করলে অভিভাবকরা নিজের সন্তানের রিপোর্ট কার্ড ও মেধাক্রম দেখতে পাবেন।`
                  : `Published ${publishedCount}/${resultsByStudentId.size}. Publishing lets guardians see their own child report card and merit.`}
              {!publishBlockedReason && hasPublishGap && (
                <span className="block mt-1 font-bold text-amber-800">
                  {lang === 'bn'
                    ? `⚠️ ${[
                        incompleteResultCount > 0
                          ? `${formatNumber(incompleteResultCount, 'bn')} জন শিক্ষার্থীর বিষয় অসম্পূর্ণ (মোট বাকি বিষয়: ${formatNumber(selectedClassProgress.remainingSubjectsCount, 'bn')}টি)`
                          : '',
                        missingResultCount > 0
                          ? `${formatNumber(missingResultCount, 'bn')} জন শিক্ষার্থীর কোনো নম্বরই এন্ট্রি হয়নি`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' এবং ')}।`
                    : `⚠️ ${[
                        incompleteResultCount > 0
                          ? `${incompleteResultCount} student(s) have incomplete subjects (${selectedClassProgress.remainingSubjectsCount} subject(s) left)`
                          : '',
                        missingResultCount > 0
                          ? `${missingResultCount} student(s) have no result entered yet`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' and ')}.`}
                  {publishConfirmPending &&
                    (lang === 'bn'
                      ? ' তবু প্রকাশ করতে আবার “তবু প্রকাশ করুন” চাপুন।'
                      : ' Press “Publish anyway” again to confirm.')}
                </span>
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={publishing || Boolean(publishBlockedReason)}
                title={publishBlockedReason || undefined}
                onClick={async () => {
                  if (!onPublishResults || publishBlockedReason) return;
                  // Incomplete or missing class results: first press only warns;
                  // publishing anyway needs a deliberate second press.
                  if (hasPublishGap && !publishConfirmPending) {
                    setPublishConfirmKey(publishKey);
                    return;
                  }
                  setPublishConfirmKey(null);
                  setPublishing(true);
                  setActionError(null);
                  try {
                    await onPublishResults({
                      classId: selectedClassId,
                      classNameBn: classObj?.nameBn || selectedClassId,
                      examYear,
                      term: selectedTerm,
                      results: Array.from(resultsByStudentId.values()).map((r) => {
                        const live = liveResultByStudentId.get(r.studentId);
                        return live
                          ? {
                              ...r,
                              totalObtained: live.totalObtained,
                              totalFullMarks: live.totalFullMarks,
                              averagePercent: live.averagePercent,
                              gpa: live.gpa,
                              letterGrade: live.letterGrade,
                              passed: live.passed,
                            }
                          : r;
                      }),
                      published: true,
                    });
                    onNotify?.(
                      lang === 'bn' ? 'ফলাফল প্রকাশিত হয়েছে' : 'Results published'
                    );
                  } catch (err) {
                    setActionError(
                      err instanceof Error ? err.message : 'প্রকাশ করা যায়নি'
                    );
                  } finally {
                    setPublishing(false);
                  }
                }}
                className={`min-h-[40px] px-4 py-2 text-xs font-bold rounded-lg ${
                  publishing || publishBlockedReason
                    ? 'text-slate-500 bg-slate-300 cursor-not-allowed'
                    : 'text-white bg-emerald-700 hover:bg-emerald-800 cursor-pointer'
                }`}
              >
                {publishing
                  ? lang === 'bn' ? 'প্রকাশ হচ্ছে...' : 'Publishing...'
                  : publishConfirmPending
                    ? lang === 'bn' ? 'তবু প্রকাশ করুন' : 'Publish anyway'
                    : lang === 'bn' ? 'ফলাফল প্রকাশ করুন' : 'Publish results'}
              </button>
              {publishConfirmPending && (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={() => setPublishConfirmKey(null)}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
              )}
              {publishedCount > 0 && !publishBlockedReason && onPublishResults && (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={async () => {
                    if (!onPublishResults) return;
                    setPublishing(true);
                    try {
                      await onPublishResults({
                        classId: selectedClassId,
                        classNameBn: classObj?.nameBn || selectedClassId,
                        examYear,
                        term: selectedTerm,
                        results: Array.from(resultsByStudentId.values()),
                        published: false,
                      });
                      onNotify?.(
                        lang === 'bn' ? 'ফলাফল অপ্রকাশিত করা হয়েছে' : 'Results unpublished'
                      );
                    } catch (err) {
                      setActionError(
                        err instanceof Error ? err.message : 'করা যায়নি'
                      );
                    } finally {
                      setPublishing(false);
                    }
                  }}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                >
                  {lang === 'bn' ? 'অপ্রকাশিত করুন' : 'Unpublish'}
                </button>
              )}
            </div>
          </div>
        )}

        {canBackfillLegacy && onBackfillLegacy && legacyCount > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-200 rounded-lg p-3">
            <p className="text-xs text-amber-900">
              {lang === 'bn'
                ? `পুরনো পদ্ধতির ${formatNumber(legacyCount, 'bn')}টি রেজাল্ট আছে। একবার আপডেট করলে অভিভাবকরা সেগুলো আবার দেখতে পাবেন; পুরনো তথ্য মুছবে না।`
                : `${legacyCount} legacy result(s) found. Update once so guardians can see them again; nothing is deleted.`}
            </p>
            <button
              type="button"
              disabled={backfilling}
              onClick={async () => {
                setBackfilling(true);
                setActionError(null);
                try {
                  await onBackfillLegacy();
                  onNotify?.(
                    lang === 'bn' ? 'পুরনো রেজাল্ট আপডেট হয়েছে' : 'Legacy results updated'
                  );
                } catch (err) {
                  setActionError(err instanceof Error ? err.message : 'আপডেট করা যায়নি');
                } finally {
                  setBackfilling(false);
                }
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-amber-700 rounded-lg hover:bg-amber-800 disabled:opacity-60 cursor-pointer"
            >
              {backfilling
                ? lang === 'bn' ? 'আপডেট হচ্ছে...' : 'Updating...'
                : lang === 'bn' ? 'পুরনো রেজাল্ট আপডেট করুন' : 'Update legacy results'}
            </button>
          </div>
        )}
        {actionError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {actionError}
          </p>
        )}
      </section>
      )}

      {/* Dedicated Transcript Section: Select class + student -> SEE FULL MARKSHEET FIRST, then download PDF or print */}
      {!isBulkEntryFocused && activeSection === 'transcript' && (
        <section className="space-y-4">
          <div className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#136F46]" />
                  <span>{lang === 'bn' ? 'একাডেমিক ট্রান্সক্রিপ্ট / মার্কশীট' : 'Academic Transcripts / Mark Sheets'}</span>
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  {lang === 'bn'
                    ? 'শ্রেণি ও শিক্ষার্থী বাছাই করে আগে পুরো মার্কশীট দেখে নিন, তারপর PDF ডাউনলোড বা প্রিন্ট করুন'
                    : 'Select a class and student to preview the full marksheet before downloading PDF or printing'}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={examYear}
                  onChange={(e) => setSelectedYear(e.target.value)}
                  aria-label={lang === 'bn' ? 'শিক্ষাবর্ষ' : 'Academic year'}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {yearOptions.map((year) => (
                    <option key={year} value={year}>
                      {lang === 'bn' ? formatNumber(year, 'bn') : year}
                    </option>
                  ))}
                </select>
                <select
                  value={selectedTerm}
                  onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
                  aria-label={lang === 'bn' ? 'পরীক্ষার ধরন' : 'Exam term'}
                  className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {EXAM_TERMS.map((term) => (
                    <option key={term.key} value={term.key}>
                      {lang === 'bn' ? `${term.bn} পরীক্ষা` : `${term.en} Exam`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Per-Class Buttons */}
            <div className="space-y-2">
              <p className="text-xs font-bold text-[#092C44]">
                {lang === 'bn' ? '১. শ্রেণি নির্বাচন করুন:' : '1. Select Class:'}
              </p>
              <div className="flex flex-wrap gap-2">
                {visibleClasses.map((cls) => {
                  const count = students.filter((s) => s.classId === cls.id).length;
                  const active = cls.id === selectedClassId;
                  return (
                    <button
                      key={cls.id}
                      type="button"
                      onClick={() => {
                        setSelectedClassId(cls.id);
                        setTranscriptViewAll(false);
                        setTranscriptStudentId(null);
                      }}
                      className={`min-h-[38px] px-3 py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition ${
                        active
                          ? 'bg-[#136F46] text-white border-[#136F46] shadow-xs'
                          : 'bg-slate-50 text-[#092C44] border-slate-200 hover:border-[#136F46] hover:bg-emerald-50/60'
                      }`}
                    >
                      {lang === 'bn' ? cls.nameBn : cls.nameEn}{' '}
                      <span className={active ? 'text-emerald-100' : 'text-slate-500'}>
                        ({formatNumber(count, lang)})
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Student Picker + Preview/Download Bar */}
            {transcriptCandidateStudents.length > 0 && (
              <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="flex-1 min-w-[220px] space-y-1">
                  <label className="block text-xs font-bold text-[#092C44]">
                    {lang === 'bn' ? '২. শিক্ষার্থী বাছাই করুন (সাথে সাথে নিচে দেখা যাবে):' : '2. Select Student (live preview below):'}
                  </label>
                  <select
                    value={transcriptViewAll ? '__all__' : (transcriptStudentId || '')}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === '__all__') {
                        setTranscriptViewAll(true);
                      } else {
                        setTranscriptViewAll(false);
                        setTranscriptStudentId(val);
                      }
                    }}
                    className="w-full max-w-md min-h-[40px] px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-[#092C44]"
                  >
                    {transcriptCandidateStudents.map((stu) => {
                      const hasRes = resultsByStudentId.has(stu.id);
                      return (
                        <option key={stu.id} value={stu.id}>
                          {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(stu.classRoll ?? '—', lang)} —{' '}
                          {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                          {!hasRes ? (lang === 'bn' ? ' (নম্বর বাকি)' : ' (Pending)') : ''}
                        </option>
                      );
                    })}
                    {!readOnlyGuardian && transcriptCandidateStudents.length > 1 && (
                      <option value="__all__">
                        {lang === 'bn'
                          ? `পুরো শ্রেণির সব মার্কশীট একসাথে (${formatNumber(transcriptCandidateStudents.length, 'bn')} জন)`
                          : `All Students in Class (${transcriptCandidateStudents.length})`}
                      </option>
                    )}
                  </select>
                </div>

                {inlineTranscriptBundle && inlineTranscriptBundle.items.length > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={generatingPdf}
                      onClick={() => {
                        const isSingle = !transcriptViewAll && inlineTranscriptBundle.items.length === 1;
                        const single = inlineTranscriptBundle.items[0];
                        const rollTag =
                          single?.student.classRoll !== undefined && single?.student.classRoll !== null
                            ? `_Roll_${single.student.classRoll}`
                            : '';
                        const title = isSingle
                          ? `Mark_Sheet${rollTag}_${single.student.nameEn || single.student.nameBn || 'Student'}_${examYear}`
                          : `${classObj?.nameEn || classObj?.nameBn || selectedClassId}_Mark_Sheet_${examYear}`;
                        void (async () => {
                          setGeneratingPdf(true);
                          setPdfProgressText('');
                          try {
                            await exportPrintablePdfFile(
                              inlineMarksheetRef.current,
                              title,
                              lang,
                              onNotify,
                              {
                                onProgress: (cur, tot) => {
                                  if (tot > 1) setPdfProgressText(`${cur}/${tot}`);
                                },
                              }
                            );
                          } finally {
                            setGeneratingPdf(false);
                            setPdfProgressText('');
                          }
                        })();
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0f5838] disabled:opacity-60 cursor-pointer"
                    >
                      <Download className="w-4 h-4" />
                      <span>
                        {generatingPdf
                          ? lang === 'bn'
                            ? `PDF তৈরি হচ্ছে${pdfProgressText ? ` (${pdfProgressText})` : '...'}`
                            : `Creating PDF${pdfProgressText ? ` (${pdfProgressText})` : '...'}`
                          : transcriptViewAll
                            ? lang === 'bn'
                              ? `পুরো শ্রেণির PDF ডাউনলোড (${formatNumber(inlineTranscriptBundle.items.length, 'bn')})`
                              : `Download Class PDF (${inlineTranscriptBundle.items.length})`
                            : lang === 'bn'
                              ? 'PDF ডাউনলোড'
                              : 'Download PDF'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerSmartPrint({
                          targetElement: inlineMarksheetRef.current,
                          title: `${classObj?.nameEn || classObj?.nameBn || selectedClassId}_Mark_Sheet_${examYear}`,
                          lang,
                          onNotify,
                        });
                      }}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <Printer className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setMarksheetModal({
                          scope: transcriptViewAll ? 'class' : 'student',
                          studentId: transcriptViewAll ? undefined : (transcriptStudentId || undefined),
                        })
                      }
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#092C44] bg-slate-50 border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                    >
                      <Eye className="w-4 h-4" />
                      <span>{lang === 'bn' ? 'বড় করে দেখুন' : 'Fullscreen'}</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* LIVE FULL MARKSHEET PREVIEW STAGE (Always shown BEFORE download!) */}
          {transcriptCandidateStudents.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-600">
              {readOnlyGuardian
                ? lang === 'bn'
                  ? 'এই শ্রেণিতে প্রকাশিত কোনো ফলাফল এখনো নেই।'
                  : 'No published results found for this class yet.'
                : lang === 'bn'
                  ? 'এই শ্রেণিতে কোনো শিক্ষার্থী নেই।'
                  : 'No students in this class.'}
            </div>
          ) : (
            <div className="rounded-xl border border-slate-300 bg-slate-100 p-2 sm:p-5 overflow-x-auto">
              <div
                ref={inlineMarksheetRef}
                className="mx-auto max-w-[794px] space-y-6"
              >
                {inlineTranscriptBundle?.items.map((item) => renderMarksheetArticle(item))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Dedicated Admit Card Section: ONLY admit card controls */}
      {!isBulkEntryFocused && activeSection === 'admit' && (
        <section className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
            <div>
              <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#B48327]" />
                <span>{lang === 'bn' ? 'পরীক্ষার এডমিট কার্ড (প্রবেশপত্র)' : 'Exam Admit Cards'}</span>
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                {lang === 'bn'
                  ? 'শ্রেণি বাছাই করে একক বা পুরো শ্রেণির এডমিট কার্ড PDF ডাউনলোড বা প্রিন্ট করুন'
                  : 'Select a class to download or print individual or full-class admit cards'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={examYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                aria-label={lang === 'bn' ? 'শিক্ষাবর্ষ' : 'Academic year'}
                className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
              >
                {yearOptions.map((year) => (
                  <option key={year} value={year}>
                    {lang === 'bn' ? formatNumber(year, 'bn') : year}
                  </option>
                ))}
              </select>
              <select
                value={selectedTerm}
                onChange={(e) => setSelectedTerm(e.target.value as ExamTerm)}
                aria-label={lang === 'bn' ? 'পরীক্ষার ধরন' : 'Exam term'}
                className="min-h-[38px] px-2.5 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
              >
                {EXAM_TERMS.map((term) => (
                  <option key={term.key} value={term.key}>
                    {lang === 'bn' ? `${term.bn} পরীক্ষা` : `${term.en} Exam`}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {visibleClasses.map((cls) => {
              const count = students.filter((s) => s.classId === cls.id).length;
              const active = cls.id === selectedClassId;
              return (
                <button
                  key={cls.id}
                  type="button"
                  onClick={() => setSelectedClassId(cls.id)}
                  className={`min-h-[40px] px-3.5 py-1.5 text-xs font-bold rounded-lg border cursor-pointer transition ${
                    active
                      ? 'bg-[#B48327] text-white border-[#B48327] shadow-xs'
                      : 'bg-slate-50 text-[#092C44] border-slate-200 hover:border-[#B48327] hover:bg-amber-50/60'
                  }`}
                >
                  {lang === 'bn' ? cls.nameBn : cls.nameEn}{' '}
                  <span className={active ? 'text-amber-100' : 'text-slate-500'}>
                    ({formatNumber(count, lang)})
                  </span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-sm font-bold text-[#092C44]">
                  {lang === 'bn' ? classObj?.nameBn : classObj?.nameEn} — {examTitle}
                </p>
                <p className="text-xs text-slate-600">
                  {lang === 'bn'
                    ? `মোট শিক্ষার্থী: ${formatNumber(classStudents.length, 'bn')} জন`
                    : `Total students: ${classStudents.length}`}
                </p>
              </div>
              {classStudents.length > 0 && (
                <button
                  type="button"
                  onClick={() => setAdmitCardStudents(classStudents)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  <span>
                    {readOnlyGuardian
                      ? lang === 'bn'
                        ? 'এডমিট কার্ড দেখুন'
                        : 'Open Admit Card'
                      : lang === 'bn'
                        ? `পুরো শ্রেণির এডমিট কার্ড (${formatNumber(classStudents.length, 'bn')})`
                        : `All Admit Cards (${classStudents.length})`}
                  </span>
                </button>
              )}
            </div>

            {classStudents.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">
                {lang === 'bn' ? 'এই শ্রেণিতে কোনো শিক্ষার্থী নেই।' : 'No students in this class.'}
              </p>
            ) : (
              <div className="divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white overflow-hidden">
                {classStudents.map((stu) => (
                  <div
                    key={stu.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <span className="inline-block min-w-[44px] font-bold text-[#092C44] tabular-nums">
                        {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(stu.classRoll ?? '—', lang)}
                      </span>
                      <span className="ml-2 font-semibold text-slate-900">
                        {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setAdmitCardStudents([stu])}
                      className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer shrink-0"
                    >
                      <FileText className="w-3.5 h-3.5 text-[#B48327]" />
                      <span>{lang === 'bn' ? 'এডমিট কার্ড' : 'Admit Card'}</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* If No Board Subjects Seeded for Class Yet (Marks Entry tab only) */}
      {activeSection === 'marks' && (
        classSubjects.length === 0 && !isBulkEntryFocused ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <BookOpen className="w-10 h-10 text-[#092C44] mx-auto mb-3" />
          <h3 className="font-display text-base font-bold text-slate-900">
            {lang === 'bn'
              ? `${classObj?.nameBn || selectedClassId}-এর বোর্ড বিষয়সমূহ এখনো লোড করা হয়নি`
              : `No subjects configured yet for ${classObj?.nameEn || selectedClassId}`}
          </h3>
          <p className="text-xs text-slate-500 mt-1.5 max-w-lg mx-auto">
            {lang === 'bn'
              ? 'নিচের বোতামে ক্লিক করলে বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড অনুমোদিত বিষয়সমূহ (কুরআন মাজিদ, হাদিস, আকাইদ, আরবি, বাংলা, ইংরেজি, গণিত ইত্যাদি) ও পূর্ণমান স্বয়ংক্রিয়ভাবে যুক্ত হয়ে যাবে। বিষয় লোড না হলেও উপরের CSV এক্সপোর্ট আদর্শ ফলব্যাক বিষয় দিয়ে কাজ করবে।'
              : 'Click below to load Bangladesh Madrasah Education Board approved subjects and marks split for this class. CSV export above still works with standard fallback subjects until then.'}
          </p>
          {actionError && (
            <div className="mt-4 max-w-lg mx-auto text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {actionError}
            </div>
          )}
          {canManageSubjects && !readOnlyGuardian ? (
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                setActionError(null);
                try {
                  await onSeedBoardSubjects(selectedClassId);
                } catch (err) {
                  setActionError(
                    err instanceof Error
                      ? err.message
                      : lang === 'bn'
                        ? 'বোর্ড বিষয় লোড করা যায়নি'
                        : 'Failed to load board subjects'
                  );
                } finally {
                  setSeeding(false);
                }
              }}
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>
                {seeding
                  ? lang === 'bn'
                    ? 'লোড হচ্ছে...'
                    : 'Loading...'
                  : lang === 'bn'
                    ? 'মাদ্রাসা বোর্ড অনুমোদিত বিষয় লোড করুন'
                    : 'Load Madrasah Board Subjects'}
              </span>
            </button>
          ) : (
            <p className="mt-4 text-xs text-amber-700 font-medium">
              {readOnlyGuardian
                ? lang === 'bn'
                  ? 'এই পরীক্ষার ফলাফল এখনো প্রকাশিত হয়নি।'
                  : 'Results for this exam have not been published yet.'
                : lang === 'bn'
                  ? 'বিষয় লোড করার জন্য অ্যাডমিনকে অনুরোধ করুন।'
                  : 'Please ask an Admin to load subjects for this class.'}
            </p>
          )}
        </section>
      ) : teacherToolMode && !readOnlyGuardian ? (
        <TeacherExamToolsPanel
          mode={teacherToolMode}
          onModeChange={(next) => {
            setTeacherToolMode(next);
            if (next !== 'bulk_entry') setBulkEntryStarted(false);
          }}
          lang={lang}
          madrasaNameBn={madrasaNameBn}
          madrasaNameEn={madrasaNameEn}
          examTitle={examTitle}
          examYear={examYear}
          yearOptions={yearOptions}
          onChangeYear={setSelectedYear}
          term={selectedTerm}
          onChangeTerm={setSelectedTerm}
          classes={visibleClasses}
          onChangeClass={setSelectedClassId}
          editableClassIds={editableClassIds}
          bulkEntryStarted={bulkEntryStarted}
          onBulkEntryStartedChange={setBulkEntryStarted}
          onExitToolMode={() => {
            setTeacherToolMode(null);
            setBulkEntryStarted(false);
          }}
          classObj={classObj}
          classSubjects={classSubjects}
          classStudents={classStudents}
          resultsByStudentId={resultsByStudentId}
          canEdit={canEditSelectedClass}
          onSaveResult={onSaveResult}
          onSaveResultsBatch={onSaveResultsBatch}
          onNotify={onNotify}
        />
      ) : (
        /* Class Tabulation Table */
        <section
          ref={tabulationRef}
          className={`${marksheetModal || admitCardStudents ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
        >
          <div className="hidden print-only p-4 border-b border-slate-300 text-center">
            <img
              src={getAssetUrl('assets/madrasa-logo.png')}
              alt={madrasaNameBn}
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain mx-auto mb-1.5"
            />
            <h1 className="text-lg font-bold">{madrasaNameBn}</h1>
            <p className="text-xs">
              {examTitle} — {classObj?.nameBn} ({todayCal.gregorian.fullBn} ·{' '}
              {todayCal.hijri.fullBn})
            </p>
          </div>

          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                {lang === 'bn'
                  ? `${classObj?.nameBn}-এর ফলাফল ও মেধাতালিকা (${formatNumber(classSubjects.length, 'bn')}টি বিষয়)`
                  : `${classObj?.nameEn} Results & Merit List (${classSubjects.length} subjects)`}
              </h3>
              <p className="text-xs mt-1">
                {readOnlyGuardian ? (
                  <span className="text-slate-500">
                    {lang === 'bn'
                      ? 'আপনার সন্তানের পরীক্ষার ফলাফল ও প্রিন্টযোগ্য একাডেমিক মার্কশিট'
                      : 'Your child exam results and printable academic marksheet'}
                  </span>
                ) : canEditSelectedClass ? (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                    {lang === 'bn'
                      ? canPublish
                        ? editableClassIds === null
                          ? '✓ নম্বর এন্ট্রি ও ফলাফল প্রকাশ করতে পারবেন'
                          : '✓ আপনার দায়িত্বের শ্রেণি — নম্বর এন্ট্রি ও ফলাফল প্রকাশ করতে পারবেন'
                        : '✓ আপনার দায়িত্বের শ্রেণি — নম্বর এন্ট্রি ও সম্পাদনা করতে পারবেন'
                      : canPublish
                        ? editableClassIds === null
                          ? '✓ Enter marks & publish results'
                          : '✓ Assigned Class — Edit marks & publish results'
                        : '✓ Assigned Class — Enter & edit marks'}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-slate-100 border border-slate-200 text-slate-600 font-semibold">
                    {lang === 'bn'
                      ? '👁️ অন্য শ্রেণি — শুধুমাত্র দেখার অনুমতি (নম্বর এন্ট্রি আপনার নির্ধারিত শ্রেণিতে)'
                      : '👁️ View-only (not in your assigned classes)'}
                  </span>
                )}
              </p>
              {!readOnlyGuardian && classStudents.length > 0 && (
                <p className="text-xs mt-1.5 font-mono-tabular text-slate-700 break-words">
                  {lang === 'bn'
                    ? `বিষয় সম্পন্ন: ${formatNumber(selectedClassProgress.completedSubjectsCount, 'bn')}/${formatNumber(selectedClassProgress.totalSubjects, 'bn')}টি · বাকি: ${formatNumber(selectedClassProgress.remainingSubjectsCount, 'bn')}টি · শিক্ষার্থী সম্পূর্ণ: ${formatNumber(selectedClassProgress.completeCount, 'bn')}/${formatNumber(selectedClassProgress.studentCount, 'bn')} জন${selectedClassProgress.partialCount > 0 ? ` · আংশিক: ${formatNumber(selectedClassProgress.partialCount, 'bn')} জন` : ''} (${formatNumber(selectedClassProgress.completionPct, 'bn')}%)`
                    : `Subjects done: ${selectedClassProgress.completedSubjectsCount}/${selectedClassProgress.totalSubjects} · Left: ${selectedClassProgress.remainingSubjectsCount} · Complete students: ${selectedClassProgress.completeCount}/${selectedClassProgress.studentCount}${selectedClassProgress.partialCount > 0 ? ` · Partial: ${selectedClassProgress.partialCount}` : ''} (${selectedClassProgress.completionPct}%)`}
                </p>
              )}
            </div>
          </div>

          {classStudents.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {lang === 'bn'
                ? 'এই শ্রেণিতে এখনো কোনো শিক্ষার্থী (পূর্ববর্তী বা নতুন) তালিকাভুক্ত নেই। "শ্রেণি ও রোল" ট্যাব থেকে পূর্ববর্তী রোল তৈরি বা নতুন ভর্তি করুন।'
                : 'No students in this class yet. Generate existing rolls or admit a student first.'}
            </div>
          ) : (
            <>
              {/* Mobile clip-free card layout (hidden on md+ and print) */}
              <div className="md:hidden print:hidden divide-y divide-slate-100">
                {classStudents.map((stu) => {
                  const res = resultsByStudentId.get(stu.id);
                  const live = liveResultByStudentId.get(stu.id);
                  const isCompleteRes = isResultCompleteForClass(res);
                  const enteredSubjCount = res
                    ? classSubjects.filter((s) => Boolean(res.marksBySubject?.[s.id])).length
                    : 0;
                  const merit = isCompleteRes ? meritFor(stu.id, res) : null;
                  const totalObtainedDisplay = live ? live.totalObtained : (res?.totalObtained ?? 0);
                  const totalFullDisplay = live ? live.totalFullMarks : (res?.totalFullMarks ?? 0);
                  const avgPctDisplay = live ? live.averagePercent : (res ? averagePercent(res) : 0);
                  const gpaDisplay = live ? live.gpa : (res?.gpa ?? 0);
                  const gradeDisplay = live ? live.letterGrade : (res?.letterGrade ?? 'F');
                  const passedDisplay = live ? live.passed : Boolean(res?.passed);
                  return (
                    <div key={stu.id} className="p-3.5 space-y-2.5 min-w-0">
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-tabular text-xs font-bold text-[#092C44] bg-slate-100 px-1.5 py-0.5 rounded shrink-0">
                              {formatNumber(stu.classRoll ?? '-', lang)}
                            </span>
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {stu.studentType === 'existing'
                              ? lang === 'bn'
                                ? 'পূর্ববর্তী'
                                : 'Existing'
                              : lang === 'bn'
                                ? 'নতুন ভর্তি'
                                : 'New'}
                            {merit ? ` · #${formatNumber(merit, lang)}` : ''}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          {res && isCompleteRes ? (
                            <span
                              className={`text-xs font-bold font-mono-tabular ${
                                passedDisplay ? 'text-emerald-700' : 'text-red-700'
                              }`}
                            >
                              {gradeDisplay} ({passedDisplay ? (lang === 'bn' ? 'উত্তীর্ণ' : 'Passed') : lang === 'bn' ? 'অনুত্তীর্ণ' : 'Failed'})
                            </span>
                          ) : res && enteredSubjCount > 0 ? (
                            <span className="text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded font-mono-tabular inline-block">
                              {lang === 'bn'
                                ? `অসম্পূর্ণ ${formatNumber(enteredSubjCount, 'bn')}/${formatNumber(classSubjects.length, 'bn')}`
                                : `Incomplete ${enteredSubjCount}/${classSubjects.length}`}
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400">
                              {lang === 'bn' ? 'বাকি' : 'Pending'}
                            </span>
                          )}
                        </div>
                      </div>

                      {res && isCompleteRes && (
                        <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 border border-slate-100 rounded-lg px-2.5 py-1.5 font-mono-tabular">
                          <div className="min-w-0">
                            <span className="block text-slate-500 font-sans">
                              {lang === 'bn' ? 'প্রাপ্ত নম্বর' : 'Marks'}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {formatNumber(totalObtainedDisplay, lang)}/{formatNumber(totalFullDisplay, lang)}
                            </span>
                          </div>
                          <div className="min-w-0 text-center">
                            <span className="block text-slate-500 font-sans">
                              {lang === 'bn' ? 'গড়' : 'Avg'}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {formatNumber(avgPctDisplay, lang)}%
                            </span>
                          </div>
                          <div className="min-w-0 text-right">
                            <span className="block text-slate-500 font-sans">GPA</span>
                            <span className="font-bold text-slate-900">{gpaDisplay.toFixed(2)}</span>
                          </div>
                        </div>
                      )}

                      <div className="no-print flex flex-wrap items-center gap-1.5">
                        {canEditSelectedClass && (
                          <button
                            type="button"
                            onClick={() => openMarksEditor(stu)}
                            className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer"
                          >
                            <Edit3 className="w-3 h-3 shrink-0" />
                            <span>
                              {res
                                ? lang === 'bn'
                                  ? 'নম্বর এডিট'
                                  : 'Edit Marks'
                                : lang === 'bn'
                                  ? 'নম্বর দিন'
                                  : 'Enter Marks'}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop and Print table */}
              <div className="hidden md:block print:block overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pl-5 pr-3">{lang === 'bn' ? 'রোল' : 'Roll'}</th>
                      <th className="py-3 px-3">{lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                      <th className="py-3 px-3 text-right">{lang === 'bn' ? 'প্রাপ্ত নম্বর' : 'Marks'}</th>
                      <th className="py-3 px-3 text-right">{lang === 'bn' ? 'গড়' : 'Average'}</th>
                      <th className="py-3 px-3 text-right">GPA</th>
                      <th className="py-3 px-3 text-center">{lang === 'bn' ? 'গ্রেড / ফলাফল' : 'Grade / Result'}</th>
                      <th className="py-3 px-3 text-center">{lang === 'bn' ? 'মেধাক্রম' : 'Merit'}</th>
                      <th className="no-print py-3 pl-3 pr-5 text-right">{lang === 'bn' ? 'কার্যক্রম' : 'Actions'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classStudents.map((stu) => {
                      const res = resultsByStudentId.get(stu.id);
                      const live = liveResultByStudentId.get(stu.id);
                      const isCompleteRes = isResultCompleteForClass(res);
                      const enteredSubjCount = res
                        ? classSubjects.filter((s) => Boolean(res.marksBySubject?.[s.id])).length
                        : 0;
                      const merit = isCompleteRes ? meritFor(stu.id, res) : null;
                      const totalObtainedDisplay = live ? live.totalObtained : (res?.totalObtained ?? 0);
                      const totalFullDisplay = live ? live.totalFullMarks : (res?.totalFullMarks ?? 0);
                      const avgPctDisplay = live ? live.averagePercent : (res ? averagePercent(res) : 0);
                      const gpaDisplay = live ? live.gpa : (res?.gpa ?? 0);
                      const gradeDisplay = live ? live.letterGrade : (res?.letterGrade ?? 'F');
                      const passedDisplay = live ? live.passed : Boolean(res?.passed);
                      return (
                        <tr key={stu.id} className="hover:bg-slate-50/70">
                          <td className="py-3 pl-5 pr-3 font-mono-tabular font-bold text-[#092C44]">
                            {formatNumber(stu.classRoll ?? '-', lang)}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-semibold text-slate-900">
                              {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                            </div>
                            <div className="text-xs text-slate-500">
                              {stu.studentType === 'existing'
                                ? lang === 'bn'
                                  ? 'পূর্ববর্তী'
                                  : 'Existing'
                                : lang === 'bn'
                                  ? 'নতুন ভর্তি'
                                  : 'New'}
                            </div>
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-800">
                            {res && isCompleteRes
                              ? `${formatNumber(totalObtainedDisplay, lang)} / ${formatNumber(totalFullDisplay, lang)}`
                              : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-800">
                            {res && isCompleteRes ? `${formatNumber(avgPctDisplay, lang)}%` : '—'}
                          </td>
                          <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                            {res && isCompleteRes ? gpaDisplay.toFixed(2) : '—'}
                          </td>
                          <td className="py-3 px-3 text-center font-mono-tabular font-bold">
                            {res && isCompleteRes ? (
                              <span
                                className={
                                  passedDisplay ? 'text-emerald-700' : 'text-red-700'
                                }
                              >
                                {gradeDisplay}
                                <span className="block text-xs font-semibold">
                                  {passedDisplay
                                    ? lang === 'bn' ? 'উত্তীর্ণ' : 'Passed'
                                    : lang === 'bn' ? 'অনুত্তীর্ণ' : 'Failed'}
                                </span>
                              </span>
                            ) : res && enteredSubjCount > 0 ? (
                              <span className="text-amber-700 text-xs font-semibold">
                                {lang === 'bn' ? 'অসম্পূর্ণ' : 'Incomplete'}
                                <span className="block text-[10px] font-mono-tabular text-amber-800">
                                  {lang === 'bn'
                                    ? `${formatNumber(enteredSubjCount, 'bn')}/${formatNumber(classSubjects.length, 'bn')} বিষয়`
                                    : `${enteredSubjCount}/${classSubjects.length} subj`}
                                </span>
                              </span>
                            ) : (
                              <span className="text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 px-3 text-center font-mono-tabular font-semibold text-[#092C44]">
                            {merit ? `#${formatNumber(merit, lang)}` : '—'}
                          </td>
                          <td className="no-print py-3 pl-3 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-2">
                              {canEditSelectedClass && (
                                <button
                                  type="button"
                                  onClick={() => openMarksEditor(stu)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#092C44] bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 cursor-pointer whitespace-nowrap shrink-0"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>
                                    {res
                                      ? lang === 'bn'
                                        ? 'নম্বর এডিট'
                                        : 'Edit Marks'
                                      : lang === 'bn'
                                        ? 'নম্বর দিন'
                                        : 'Enter Marks'}
                                  </span>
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
            </>
          )}
        </section>
      ))}

      {/* Merit list (staff/teacher; guardians see merit on the report card) */}
      {activeSection === 'marks' && !readOnlyGuardian && !isBulkEntryFocused && classSubjects.length > 0 && resultsByStudentId.size > 0 && (
        <section
          ref={meritRef}
          className={`${marksheetModal || admitCardStudents ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
        >
          <div className="hidden print-only p-4 border-b border-slate-300 text-center">
            <img
              src={getAssetUrl('assets/madrasa-logo.png')}
              alt={madrasaNameBn}
              referrerPolicy="no-referrer"
              className="w-12 h-12 object-contain mx-auto mb-1.5"
            />
            <h1 className="text-lg font-bold">{madrasaNameBn}</h1>
            <p className="text-xs">
              {examTitle} — {classObj?.nameBn} · মেধাতালিকা ({todayCal.gregorian.fullBn})
            </p>
          </div>
          <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {lang === 'bn'
                ? `${classObj?.nameBn} — মেধাতালিকা (${examTitle})`
                : `${classObj?.nameEn} — Merit List (${examTitle})`}
            </h3>
            <div className="no-print flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={generatingPdf}
                onClick={() => {
                  void (async () => {
                    setGeneratingPdf(true);
                    try {
                      await exportPrintablePdfFile(
                        meritRef.current,
                        `${madrasaNameBn} - ${examTitle} - মেধাতালিকা - ${classObj?.nameBn || ''}`,
                        lang,
                        onNotify
                      );
                    } finally {
                      setGeneratingPdf(false);
                    }
                  })();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: meritRef.current,
                    title: `${madrasaNameBn} - ${examTitle} - মেধাতালিকা - ${classObj?.nameBn || ''}`,
                    lang,
                    onNotify,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'মেধাতালিকা প্রিন্ট' : 'Print Merit List'}</span>
              </button>
            </div>
          </div>
          {(() => {
            const meritRows = classStudents
              .map((stu) => ({ stu, res: resultsByStudentId.get(stu.id) }))
              .filter((row) => meritFor(row.stu.id, row.res) !== undefined)
              .sort(
                (a, b) =>
                  (meritFor(a.stu.id, a.res) ?? 9999) -
                  (meritFor(b.stu.id, b.res) ?? 9999)
              );
            return (
              <>
                <div className="md:hidden print:hidden divide-y divide-slate-100">
                  {meritRows.map(({ stu, res }) => {
                    const live = liveResultByStudentId.get(stu.id);
                    const totalObt = live ? live.totalObtained : res!.totalObtained;
                    const totalFull = live ? live.totalFullMarks : res!.totalFullMarks;
                    const avgPct = live ? live.averagePercent : averagePercent(res!);
                    const gpaVal = live ? live.gpa : res!.gpa;
                    const gradeVal = live ? live.letterGrade : res!.letterGrade;
                    return (
                      <div key={stu.id} className="p-3.5 space-y-2 min-w-0">
                        <div className="flex items-center justify-between gap-2 min-w-0">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-mono-tabular text-xs font-bold text-[#092C44] bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded shrink-0">
                              #{formatNumber(meritFor(stu.id, res) ?? '-', lang)}
                            </span>
                            <span className="text-sm font-semibold text-slate-900 truncate">
                              {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                            </span>
                          </div>
                          <span className="font-mono-tabular text-xs font-bold text-emerald-700 shrink-0">
                            {gradeVal}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 text-[11px] bg-slate-50 rounded-lg px-2.5 py-1.5 font-mono-tabular">
                          <div>
                            <span className="block text-slate-500 font-sans">
                              {lang === 'bn' ? 'রোল / মোট' : 'Roll / Total'}
                            </span>
                            <span className="font-semibold text-slate-900">
                              {formatNumber(stu.classRoll ?? '-', lang)} · {formatNumber(totalObt, lang)}/{formatNumber(totalFull, lang)}
                            </span>
                          </div>
                          <div className="text-center">
                            <span className="block text-slate-500 font-sans">
                              {lang === 'bn' ? 'গড়' : 'Average'}
                            </span>
                            <span className="font-semibold text-slate-900">{formatNumber(avgPct, lang)}%</span>
                          </div>
                          <div className="text-right">
                            <span className="block text-slate-500 font-sans">GPA</span>
                            <span className="font-bold text-slate-900">{gpaVal.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="hidden md:block print:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-3 pl-5 pr-3">{lang === 'bn' ? 'মেধাক্রম' : 'Merit'}</th>
                        <th className="py-3 px-3">{lang === 'bn' ? 'রোল' : 'Roll'}</th>
                        <th className="py-3 px-3">{lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student'}</th>
                        <th className="py-3 px-3 text-right">{lang === 'bn' ? 'মোট নম্বর' : 'Total'}</th>
                        <th className="py-3 px-3 text-right">{lang === 'bn' ? 'গড়' : 'Average'}</th>
                        <th className="py-3 px-3 text-right">GPA</th>
                        <th className="py-3 px-3 pr-5 text-center">{lang === 'bn' ? 'গ্রেড' : 'Grade'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {meritRows.map(({ stu, res }) => {
                        const live = liveResultByStudentId.get(stu.id);
                        const totalObt = live ? live.totalObtained : res!.totalObtained;
                        const totalFull = live ? live.totalFullMarks : res!.totalFullMarks;
                        const avgPct = live ? live.averagePercent : averagePercent(res!);
                        const gpaVal = live ? live.gpa : res!.gpa;
                        const gradeVal = live ? live.letterGrade : res!.letterGrade;
                        return (
                          <tr key={stu.id} className="hover:bg-slate-50/70">
                            <td className="py-2.5 pl-5 pr-3 font-mono-tabular font-bold text-[#092C44]">
                              #{formatNumber(meritFor(stu.id, res) ?? '-', lang)}
                            </td>
                            <td className="py-2.5 px-3 font-mono-tabular">
                              {formatNumber(stu.classRoll ?? '-', lang)}
                            </td>
                            <td className="py-2.5 px-3 font-semibold text-slate-900">
                              {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                              {formatNumber(totalObt, lang)} /{' '}
                              {formatNumber(totalFull, lang)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular">
                              {formatNumber(avgPct, lang)}%
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular font-bold">
                              {gpaVal.toFixed(2)}
                            </td>
                            <td className="py-2.5 px-3 pr-5 text-center font-mono-tabular font-bold text-emerald-700">
                              {gradeVal}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            );
          })()}
          {classSummary.failed > 0 && (
            <p className="px-6 py-3 text-xs text-red-700 border-t border-slate-100">
              {lang === 'bn'
                ? `অনুত্তীর্ণ: ${formatNumber(classSummary.failed, 'bn')} জন (মেধাতালিকায় নেই)`
                : `Failed: ${classSummary.failed} (not in merit list)`}
            </p>
          )}
        </section>
      )}

      {/* Marks Entry Modal */}
      {editingStudent && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-start sm:items-center justify-center p-2.5 sm:p-4 pt-safe overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="animate-modal-pop bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[94dvh] flex flex-col overflow-hidden my-auto">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="font-display text-base font-bold text-slate-900">
                  {editingStudent.nameBn} — {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                  {formatNumber(editingStudent.classRoll ?? '-', lang)} ({classObj?.nameBn})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {examTitle} ·{' '}
                  {lang === 'bn'
                    ? 'মোট নম্বর ও GPA স্বয়ংক্রিয়ভাবে হিসাব হবে'
                    : 'Total marks & GPA calculate automatically'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingStudent(null)}
                className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveMarks}>
              {actionError && (
                <div className="mx-6 mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                  {actionError}
                </div>
              )}
              {!canPublish &&
                isPublishedResult(resultsByStudentId.get(editingStudent.id) || {}) && (
                  <div className="mx-6 mt-4 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-3">
                    {lang === 'bn'
                      ? '⚠️ এই ফলাফল প্রকাশিত আছে। নম্বর বদলে সেভ করলে এটি অপ্রকাশিত হয়ে যাবে — অভিভাবক তখন দেখতে পাবেন না। শ্রেণী শিক্ষক বা অ্যাডমিন যাচাই করে আবার প্রকাশ করবেন।'
                      : '⚠️ This result is published. Saving changed marks will unpublish it — guardians will not see it until the class teacher/Admin republishes.'}
                  </div>
                )}
              {marksWarning && (
                <div className="mx-6 mt-4 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-3" role="alert">
                  {marksWarning}
                </div>
              )}
              <div className="px-6 pt-4">
                <div className="grid grid-cols-2 gap-2 p-1 bg-slate-200/80 rounded-xl">
                  <button
                    type="button"
                    onClick={() => switchMarksEntryMode('total')}
                    className={`min-h-[48px] px-3 py-2 rounded-lg text-sm font-bold cursor-pointer ${marksEntryMode === 'total' ? 'bg-[#136F46] text-white' : 'text-slate-700 hover:bg-white/60'}`}
                  >
                    {lang === 'bn' ? '✅ মোট নাম্বার সরাসরি (এক ঘরে)' : '✅ Total marks directly'}
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMarksEntryMode('parts')}
                    className={`min-h-[48px] px-3 py-2 rounded-lg text-sm font-bold cursor-pointer ${marksEntryMode === 'parts' ? 'bg-[#092C44] text-white' : 'text-slate-700 hover:bg-white/60'}`}
                  >
                    {lang === 'bn' ? 'আলাদা আলাদা অংশ (লিখিত/MCQ/মৌখিক)' : 'Separate parts'}
                  </button>
                </div>
                <p className="text-xs text-slate-600 mt-2 leading-relaxed">
                  {marksEntryMode === 'total'
                    ? lang === 'bn'
                      ? 'প্রতিটি বিষয়ে শুধু মোট প্রাপ্ত নাম্বারটা লিখুন — সেটাই চূড়ান্ত নাম্বার, গ্রেড/GPA/মেধা নিজে নিজে হিসাব হবে। পূর্ণমানের বেশি দেওয়া যাবে না।'
                      : 'Enter only the total obtained per subject; grade/GPA/merit calculate automatically.'
                    : lang === 'bn'
                      ? 'লিখিত, MCQ, মৌখিক আলাদা করে দিন — মোট নিজে নিজে যোগ হয়ে দেখাবে।'
                      : 'Enter written/MCQ/oral separately; the total adds up automatically.'}
                </p>
              </div>
              <div className="p-6 max-h-[68vh] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2 pr-3">{lang === 'bn' ? 'কোড ও বিষয়' : 'Subject'}</th>
                      <th className="py-2 px-2 text-center">{lang === 'bn' ? 'পূর্ণমান' : 'Full'}</th>
                      {marksEntryMode === 'parts' && (
                        <>
                          <th className="py-2 px-2 text-center">{lang === 'bn' ? 'লিখিত / সৃজনশীল' : 'Written/CQ'}</th>
                          <th className="py-2 px-2 text-center">{lang === 'bn' ? 'নৈর্ব্যক্তিক (MCQ)' : 'MCQ'}</th>
                          <th className="py-2 px-2 text-center">{lang === 'bn' ? 'মৌখিক / ব্যব.' : 'Oral/Prac.'}</th>
                        </>
                      )}
                      <th className="py-2 px-2 text-center">{lang === 'bn' ? 'মোট প্রাপ্ত নাম্বার' : 'Total obtained'}</th>
                      <th className="py-2 pl-2 text-center">{lang === 'bn' ? 'গ্রেড' : 'Grade'}</th>
                      <th className="py-2 pl-2 text-center">{lang === 'bn' ? 'লক' : 'Lock'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {classSubjects.map((subj) => {
                      const entry = marksDraft[subj.id];
                      const savedForSubj = resultsByStudentId.get(editingStudent.id)?.marksBySubject?.[subj.id];
                      const isSubjLocked = Boolean(savedForSubj) && !unlockedSubjectIds.has(subj.id);
                      const pct = entry ? (entry.total / effectiveFullMarks(subj)) * 100 : 0;
                      const g = !entry
                        ? null
                        : entry.total <
                            effectivePassMarks(effectiveFullMarks(subj), subj.passMarks)
                          ? { grade: 'F', gpa: 0 }
                          : getGradeFromPercentage(pct);

                      return (
                        <tr key={subj.id} className={isSubjLocked ? 'bg-emerald-50/25' : ''}>
                          <td className="py-2.5 pr-3">
                            <span className="font-mono-tabular text-xs text-slate-400 mr-1.5">
                              [{subj.code}]
                            </span>
                            <span className="font-semibold text-slate-900">
                              {lang === 'bn' ? subj.nameBn : subj.nameEn}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono-tabular text-slate-500">
                            {formatNumber(effectiveFullMarks(subj), lang)}
                          </td>
                          {marksEntryMode === 'parts' && (
                            <>
                            <td className="py-2.5 px-2 text-center">
                              {subj.writtenMarks > 0 ? (
                                isSubjLocked ? (
                                  <span className="inline-flex items-center justify-center min-w-[48px] px-2 py-1 font-mono-tabular font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded select-none">
                                    {entry ? formatNumber(entry.written, lang) : '—'}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={entry ? String(entry.written) : ''}
                                    placeholder="—"
                                    onChange={(e) =>
                                      updateSubjectScore(subj, 'written', e.target.value)
                                    }
                                    className="w-16 px-2 py-1 text-center font-mono-tabular border border-slate-200 rounded"
                                  />
                                )
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {subj.mcqMarks > 0 ? (
                                isSubjLocked ? (
                                  <span className="inline-flex items-center justify-center min-w-[48px] px-2 py-1 font-mono-tabular font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded select-none">
                                    {entry ? formatNumber(entry.mcq, lang) : '—'}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={entry ? String(entry.mcq) : ''}
                                    placeholder="—"
                                    onChange={(e) =>
                                      updateSubjectScore(subj, 'mcq', e.target.value)
                                    }
                                    className="w-16 px-2 py-1 text-center font-mono-tabular border border-slate-200 rounded"
                                  />
                                )
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {subj.oralPracticalMarks > 0 ? (
                                isSubjLocked ? (
                                  <span className="inline-flex items-center justify-center min-w-[48px] px-2 py-1 font-mono-tabular font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded select-none">
                                    {entry ? formatNumber(entry.oral, lang) : '—'}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={entry ? String(entry.oral) : ''}
                                    placeholder="—"
                                    onChange={(e) =>
                                      updateSubjectScore(subj, 'oral', e.target.value)
                                    }
                                    className="w-16 px-2 py-1 text-center font-mono-tabular border border-slate-200 rounded"
                                  />
                                )
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            </>
                          )}
                          <td className="py-2.5 px-2 text-center">
                            {marksEntryMode === 'total' ? (
                              isSubjLocked ? (
                                <span className="inline-flex items-center justify-center gap-1 min-w-[72px] min-h-[40px] px-2.5 text-base font-bold font-mono-tabular text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg select-none">
                                  <Lock className="w-3 h-3 text-emerald-700 shrink-0" />
                                  {entry ? formatNumber(entry.total, lang) : '—'}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  aria-label={lang === 'bn' ? 'মোট প্রাপ্ত নাম্বার' : 'Total obtained'}
                                  value={entry ? String(entry.total) : ''}
                                  placeholder="—"
                                  onChange={(e) => updateSubjectTotal(subj, e.target.value)}
                                  className="w-20 min-h-[44px] px-2 py-1 text-center text-base font-bold font-mono-tabular border-2 border-[#136F46] rounded-lg"
                                />
                              )
                            ) : (
                              <span className="font-mono-tabular font-bold text-slate-900">
                                {entry ? formatNumber(entry.total, lang) : '—'}
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-2.5 pl-2 text-center font-mono-tabular font-bold ${
                              !g ? 'text-slate-300' : g.grade === 'F' ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {g ? g.grade : '—'}
                          </td>
                          <td className="py-2.5 pl-2 text-center">
                            {isSubjLocked ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setUnlockedSubjectIds((prev) => {
                                    const next = new Set(prev);
                                    next.add(subj.id);
                                    return next;
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-amber-50 hover:border-amber-300 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{lang === 'bn' ? 'এডিট' : 'Edit'}</span>
                              </button>
                            ) : savedForSubj ? (
                              <button
                                type="button"
                                onClick={() => {
                                  setMarksDraft((prev) => ({
                                    ...prev,
                                    [subj.id]: { ...savedForSubj },
                                  }));
                                  setUnlockedSubjectIds((prev) => {
                                    const next = new Set(prev);
                                    next.delete(subj.id);
                                    return next;
                                  });
                                }}
                                className="px-2 py-1 text-[11px] font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
                              >
                                {lang === 'bn' ? 'লক' : 'Lock'}
                              </button>
                            ) : (
                              <span className="text-[10px] text-slate-400">
                                {lang === 'bn' ? 'নতুন' : 'New'}
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs font-semibold text-slate-800 space-x-4">
                  <span>
                    {lang === 'bn' ? 'মোট:' : 'Total:'}{' '}
                    <span className="font-mono-tabular text-[#092C44]">
                      {formatNumber(draftSummary.totalObtained, lang)} /{' '}
                      {formatNumber(draftSummary.totalFullMarks, lang)}
                    </span>
                  </span>
                  <span>
                    GPA:{' '}
                    <span className="font-mono-tabular text-[#092C44]">
                      {draftSummary.gpa.toFixed(2)}
                    </span>
                  </span>
                  <span
                    className={
                      draftSummary.passed ? 'text-emerald-700' : 'text-red-700'
                    }
                  >
                    {lang === 'bn' ? 'গ্রেড:' : 'Grade:'} {draftSummary.letterGrade}
                  </span>
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => setEditingStudent(null)}
                    className="px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingMarks || classSubjects.length === 0}
                    aria-disabled={savingMarks || classSubjects.length === 0}
                    className={`px-5 py-2 text-xs font-semibold rounded-lg ${
                      savingMarks || classSubjects.length === 0
                        ? 'text-slate-500 bg-slate-300 cursor-not-allowed'
                        : 'text-white bg-[#092C44] hover:bg-[#0E3D5E] cursor-pointer'
                    }`}
                  >
                    {savingMarks
                      ? lang === 'bn'
                        ? 'সেভ হচ্ছে...'
                        : 'Saving...'
                      : lang === 'bn'
                        ? 'রেজাল্ট সংরক্ষণ করুন'
                        : 'Save Result'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Detailed Printable Marksheet Document Modal (Individual / Class / All Classes) */}
      {marksheetModal && marksheetBundle && (
        <div
          className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/60 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div
            ref={marksheetSheetRef}
            className="print-modal-sheet animate-modal-pop bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[94dvh] flex flex-col overflow-hidden my-auto"
          >
            {/* Modal Controls Header (hidden in print / file export) */}
            <div className="no-print sticky top-0 z-20 px-3 sm:px-6 py-3 border-b border-slate-200 space-y-2.5 bg-slate-50 shrink-0">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setMarksheetModal(null)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                  </button>
                  <div className="min-w-0">
                    <p className="text-xs sm:text-sm font-bold text-[#092C44] truncate">
                      {lang === 'bn'
                        ? `মার্কশীট (${formatNumber(marksheetBundle.items.length, 'bn')}টি)`
                        : `Mark Sheets (${marksheetBundle.items.length})`}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {marksheetExamTitleEn}
                      {marksheetBundle.items.length > 0
                        ? lang === 'bn'
                          ? ` · পরীক্ষার্থী: ${formatNumber(marksheetBundle.totalStudents, 'bn')} · উত্তীর্ণ: ${formatNumber(marksheetBundle.totalPassed, 'bn')} · অনুত্তীর্ণ: ${formatNumber(marksheetBundle.totalFailed, 'bn')} · অসম্পূর্ণ: ${formatNumber(marksheetBundle.totalIncomplete, 'bn')}`
                          : ` · Students: ${marksheetBundle.totalStudents} · Passed: ${marksheetBundle.totalPassed} · Failed: ${marksheetBundle.totalFailed} · Incomplete: ${marksheetBundle.totalIncomplete}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={generatingPdf}
                    aria-disabled={marksheetBundle.items.length === 0 || generatingPdf}
                    onClick={() => {
                      if (marksheetBundle.items.length === 0) {
                        onNotify?.(
                          lang === 'bn'
                            ? 'এই নির্বাচনে কোনো মার্কশীট নেই — আগে শিক্ষার্থী/শ্রেণি বাছাই করুন'
                            : 'No marksheet in this selection — choose a student/class first'
                        );
                        return;
                      }
                      const targetItem =
                        marksheetModal.scope === 'student' ? marksheetBundle.items[0] : undefined;
                      onLogActivity?.({
                        actionType: 'marksheet_print',
                        classId: selectedClassId,
                        targetId: targetItem?.student.id || selectedClassId,
                        targetLabel: marksheetDocTitle,
                        summaryBn: targetItem
                          ? `${targetItem.student.nameBn}-এর একক মার্কশীট PDF ডাউনলোড করা হয়েছে`
                          : `${marksheetDocTitle} মার্কশীট PDF (${formatNumber(marksheetBundle.items.length, 'bn')}টি) ডাউনলোড করা হয়েছে`,
                        summaryEn: targetItem
                          ? `Downloaded PDF marksheet for ${targetItem.student.nameEn || targetItem.student.nameBn}`
                          : `Downloaded ${marksheetBundle.items.length} marksheet PDF(s) (${marksheetDocTitle})`,
                      });
                      void (async () => {
                        setGeneratingPdf(true);
                        setPdfProgressText('');
                        try {
                          await exportPrintablePdfFile(
                            marksheetSheetRef.current,
                            marksheetDocTitle,
                            lang,
                            onNotify,
                            {
                              onProgress: (cur, tot) => {
                                if (tot > 1) {
                                  setPdfProgressText(`${cur}/${tot}`);
                                }
                              },
                            }
                          );
                        } finally {
                          setGeneratingPdf(false);
                          setPdfProgressText('');
                        }
                      })();
                    }}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold border rounded-lg cursor-pointer ${
                      marksheetBundle.items.length === 0 || generatingPdf
                        ? 'text-slate-400 bg-slate-100 border-slate-200 cursor-not-allowed'
                        : 'text-white bg-[#136F46] border-[#136F46] hover:bg-[#0f5838]'
                    }`}
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {generatingPdf
                        ? lang === 'bn'
                          ? `PDF তৈরি হচ্ছে${pdfProgressText ? ` (${pdfProgressText})` : '...'}`
                          : `Creating PDF${pdfProgressText ? ` (${pdfProgressText})` : '...'}`
                        : marksheetModal.scope === 'student'
                          ? lang === 'bn'
                            ? 'PDF ডাউনলোড'
                            : 'Download PDF'
                          : lang === 'bn'
                            ? 'পুরো শ্রেণির PDF ডাউনলোড'
                            : 'Download Class PDF'}
                    </span>
                  </button>
                  <button
                    type="button"
                    aria-disabled={marksheetBundle.items.length === 0}
                    onClick={() => {
                      if (marksheetBundle.items.length === 0) {
                        onNotify?.(
                          lang === 'bn'
                            ? 'এই নির্বাচনে কোনো মার্কশীট নেই — আগে শিক্ষার্থী/শ্রেণি বাছাই করুন'
                            : 'No marksheet in this selection — choose a student/class first'
                        );
                        return;
                      }
                      const targetItem =
                        marksheetModal.scope === 'student' ? marksheetBundle.items[0] : undefined;
                      onLogActivity?.({
                        actionType: 'marksheet_print',
                        classId: selectedClassId,
                        targetId: targetItem?.student.id || selectedClassId,
                        targetLabel: marksheetDocTitle,
                        summaryBn: targetItem
                          ? `${targetItem.student.nameBn}-এর একক মার্কশীট প্রিন্ট খোলা হয়েছে`
                          : `${marksheetDocTitle} মার্কশীট (${formatNumber(marksheetBundle.items.length, 'bn')}টি) প্রিন্ট খোলা হয়েছে`,
                        summaryEn: targetItem
                          ? `Opened print for ${targetItem.student.nameEn || targetItem.student.nameBn}'s marksheet`
                          : `Opened print for ${marksheetBundle.items.length} marksheet(s) (${marksheetDocTitle})`,
                      });
                      void triggerSmartPrint({
                        targetElement: marksheetSheetRef.current,
                        title: marksheetDocTitle,
                        lang,
                        onNotify,
                      });
                    }}
                    className={`min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                      marksheetBundle.items.length === 0
                        ? 'text-slate-500 bg-slate-300'
                        : 'text-white bg-[#092C44] hover:bg-[#0E3D5E]'
                    }`}
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarksheetModal(null)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Scope, Student Picker, Sort & Cover Page Controls */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center p-0.5 bg-slate-200/80 rounded-lg border border-slate-200">
                  <button
                    type="button"
                    onClick={() =>
                      setMarksheetModal((prev) => ({
                        scope: 'student',
                        studentId:
                          prev?.studentId ||
                          classStudents.find(
                            (s) => !readOnlyGuardian || resultsByStudentId.has(s.id)
                          )?.id,
                      }))
                    }
                    className={`min-h-[32px] px-2.5 py-1 text-xs font-bold rounded-md cursor-pointer ${
                      marksheetModal.scope === 'student'
                        ? 'bg-[#092C44] text-white'
                        : 'text-slate-700 hover:text-[#092C44]'
                    }`}
                  >
                    {lang === 'bn' ? 'একক শিক্ষার্থী' : 'Individual'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setMarksheetModal({ scope: 'class' })}
                    className={`min-h-[32px] px-2.5 py-1 text-xs font-bold rounded-md cursor-pointer ${
                      marksheetModal.scope === 'class'
                        ? 'bg-[#092C44] text-white'
                        : 'text-slate-700 hover:text-[#092C44]'
                    }`}
                  >
                    {lang === 'bn'
                      ? `এই শ্রেণি (${formatNumber(classStudents.length, 'bn')})`
                      : `This Class (${classStudents.length})`}
                  </button>
                </div>

                {marksheetModal.scope === 'student' && classStudents.length > 0 && (
                  <select
                    value={
                      marksheetModal.studentId ||
                      classStudents.find(
                        (s) => !readOnlyGuardian || resultsByStudentId.has(s.id)
                      )?.id ||
                      ''
                    }
                    onChange={(e) =>
                      setMarksheetModal({
                        scope: 'student',
                        studentId: e.target.value,
                      })
                    }
                    aria-label={lang === 'bn' ? 'শিক্ষার্থী বাছাই করুন' : 'Select student'}
                    className="min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                  >
                    {classStudents
                      .filter((s) => !readOnlyGuardian || resultsByStudentId.has(s.id))
                      .map((s) => (
                        <option key={s.id} value={s.id}>
                          {lang === 'bn' ? s.nameBn : s.nameEn || s.nameBn} ·{' '}
                          {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                          {formatNumber(s.classRoll ?? '-', lang)}
                        </option>
                      ))}
                  </select>
                )}

                {marksheetModal.scope !== 'student' && (
                  <select
                    value={marksheetSort}
                    onChange={(e) => setMarksheetSort(e.target.value as MarksheetSortMode)}
                    aria-label={lang === 'bn' ? 'ক্রম' : 'Sort order'}
                    className="min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                  >
                    <option value="roll">
                      {lang === 'bn' ? 'ক্রম: রোল অনুযায়ী' : 'Sort: By Roll'}
                    </option>
                    <option value="merit">
                      {lang === 'bn' ? 'ক্রম: মেধাক্রম অনুযায়ী' : 'Sort: By Merit'}
                    </option>
                  </select>
                )}

                {marksheetModal.scope === 'all_classes' &&
                  marksheetBundle.classSummaries.length > 0 && (
                    <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 cursor-pointer select-none ml-auto">
                      <input
                        type="checkbox"
                        checked={includeAllClassCover}
                        onChange={(e) => setIncludeAllClassCover(e.target.checked)}
                        className="w-4 h-4 accent-[#136F46] cursor-pointer"
                      />
                      <span>
                        {lang === 'bn'
                          ? 'শুরুতে সব ক্লাসের সারসংক্ষেপ পেজ রাখুন'
                          : 'Include all-classes summary cover sheet'}
                      </span>
                    </label>
                  )}
              </div>
            </div>

            {/* Scrollable Document Preview Canvas */}
            <div className="p-4 sm:p-6 space-y-8 overflow-y-auto flex-1 bg-slate-100/70 print:bg-white print:p-0">
              {marksheetBundle.items.length === 0 ? (
                <div className="bg-white border border-dashed border-slate-300 rounded-xl p-10 text-center text-sm text-slate-500">
                  {lang === 'bn'
                    ? 'এই নির্বাচনের জন্য কোনো শিক্ষার্থীর মূল্যায়িত ফলাফল পাওয়া যায়নি।'
                    : 'No evaluated exam results found for this selection.'}
                </div>
              ) : (
                <>
                  {/* All-Classes Overview Cover Page */}
                  {marksheetModal.scope === 'all_classes' &&
                    includeAllClassCover &&
                    marksheetBundle.classSummaries.length > 0 && (
                      <section className="print-sheet-page bg-white border-2 border-[#092C44] rounded-xl p-5 sm:p-7 space-y-5 shadow-xs print:shadow-none">
                        <div className="h-1.5 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] rounded-full" />
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-[#092C44] pb-4">
                          <div className="flex items-center gap-3">
                            <img
                              src={getAssetUrl('assets/madrasa-logo.png')}
                              alt={madrasaNameBn}
                              referrerPolicy="no-referrer"
                              className="w-14 h-14 object-contain shrink-0"
                            />
                            <div>
                              <h2 className="font-display text-lg sm:text-xl font-bold text-[#092C44]">
                                {madrasaNameBn}
                              </h2>
                              <p className="text-xs text-slate-600">{madrasaNameEn}</p>
                              <p className="text-xs sm:text-sm font-bold text-[#136F46] mt-0.5">
                                {examTitle} —{' '}
                                {lang === 'bn'
                                  ? 'সকল শ্রেণির ফলাফল সারসংক্ষেপ'
                                  : 'All Classes Result Overview'}
                              </p>
                            </div>
                          </div>
                          <div className="text-xs text-slate-600 sm:text-right">
                            <p className="font-semibold text-[#092C44]">
                              {todayCal.gregorian.fullBn}
                            </p>
                            <p>{todayCal.hijri.fullBn}</p>
                          </div>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-xs text-slate-500">
                              {lang === 'bn' ? 'পরীক্ষার্থী (মোট শিক্ষার্থী)' : 'Students (Total)'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-[#092C44]">
                              {formatNumber(marksheetBundle.totalStudents, lang)}
                            </p>
                          </div>
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                            <p className="text-xs text-emerald-800">
                              {lang === 'bn' ? 'সম্পূর্ণ উত্তীর্ণ (পাস)' : 'Passed (Complete)'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-[#136F46]">
                              {formatNumber(marksheetBundle.totalPassed, lang)}
                            </p>
                          </div>
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                            <p className="text-xs text-amber-900">
                              {lang === 'bn' ? 'অসম্পূর্ণ ফলাফল' : 'Incomplete'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-amber-800">
                              {formatNumber(marksheetBundle.totalIncomplete, lang)}
                            </p>
                          </div>
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-xs text-slate-500">
                              {lang === 'bn' ? 'পাসের হার (সম্পূর্ণদের মধ্যে)' : 'Pass Rate (Complete)'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-[#092C44]">
                              {formatNumber(
                                marksheetBundle.totalPassed + marksheetBundle.totalFailed > 0
                                  ? Math.round(
                                      (marksheetBundle.totalPassed /
                                        (marksheetBundle.totalPassed + marksheetBundle.totalFailed)) *
                                        1000
                                    ) / 10
                                  : 0,
                                lang
                              )}
                              %
                            </p>
                          </div>
                        </div>

                        <div className="overflow-x-auto border border-slate-200 rounded-lg">
                          <table className="w-full text-xs text-left border-collapse">
                            <thead>
                              <tr className="bg-[#092C44] text-white">
                                <th className="py-2.5 px-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                                <th className="py-2.5 px-3 text-center">
                                  {lang === 'bn' ? 'পরীক্ষার্থী' : 'Students'}
                                </th>
                                <th className="py-2.5 px-3 text-center">
                                  {lang === 'bn' ? 'অসম্পূর্ণ' : 'Incomplete'}
                                </th>
                                <th className="py-2.5 px-3 text-center">
                                  {lang === 'bn' ? 'উত্তীর্ণ' : 'Passed'}
                                </th>
                                <th className="py-2.5 px-3 text-center">
                                  {lang === 'bn' ? 'অনুত্তীর্ণ' : 'Failed'}
                                </th>
                                <th className="py-2.5 px-3 text-center">
                                  {lang === 'bn' ? 'পাস হার' : 'Pass %'}
                                </th>
                                <th className="py-2.5 px-3 text-center">A+</th>
                                <th className="py-2.5 px-3 text-center">
                                  {lang === 'bn' ? 'শ্রেণি গড়' : 'Class Avg'}
                                </th>
                                <th className="py-2.5 px-3">
                                  {lang === 'bn' ? '১ম স্থান (টপার)' : 'Class Topper (#1)'}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-200">
                              {marksheetBundle.classSummaries.map((cs) => (
                                <tr key={cs.classObj.id} className="hover:bg-slate-50">
                                  <td className="py-2 px-3 font-bold text-[#092C44]">
                                    {lang === 'bn' ? cs.classObj.nameBn : cs.classObj.nameEn}
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono-tabular">
                                    {formatNumber(cs.studentCount, lang)}
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono-tabular font-semibold text-amber-800">
                                    {formatNumber(cs.incompleteCount, lang)}
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono-tabular font-semibold text-emerald-700">
                                    {formatNumber(cs.passedCount, lang)}
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono-tabular text-red-700">
                                    {formatNumber(cs.failedCount, lang)}
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono-tabular font-semibold">
                                    {formatNumber(cs.passRatePercent, lang)}%
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono-tabular font-bold text-amber-800">
                                    {formatNumber(cs.aPlusCount, lang)}
                                  </td>
                                  <td className="py-2 px-3 text-center font-mono-tabular">
                                    {formatNumber(cs.averagePercent, lang)}%
                                  </td>
                                  <td className="py-2 px-3">
                                    {cs.topperNameBn ? (
                                      <span>
                                        <strong className="text-slate-900">
                                          {lang === 'bn' ? cs.topperNameBn : cs.topperNameEn}
                                        </strong>
                                        {cs.topperGpa !== null && (
                                          <span className="ml-1.5 font-mono-tabular text-slate-600">
                                            (GPA {cs.topperGpa.toFixed(2)})
                                          </span>
                                        )}
                                      </span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <div className="pt-8 flex items-center justify-between text-xs text-slate-600">
                          <div className="border-t border-slate-400 pt-1.5 px-4">
                            {lang === 'bn' ? 'পরীক্ষা নিয়ন্ত্রক' : 'Exam Controller'}
                          </div>
                          <div className="border-t border-slate-400 pt-1.5 px-4 font-semibold text-[#092C44]">
                            {lang === 'bn' ? 'অধ্যক্ষের স্বাক্ষর' : 'Principal Signature'}
                          </div>
                        </div>
                      </section>
                    )}

                  {/* No-print diagnostic notice for blank parent names (#6) */}
                  {(() => {
                    const missingParents = marksheetBundle.items.filter(
                      (it) =>
                        !(it.student.fatherName || '').trim() ||
                        !(it.student.motherName || '').trim()
                    );
                    if (missingParents.length === 0) return null;
                    if (!readOnlyGuardian && !showPrivateContact) {
                      return (
                        <div className="no-print rounded-xl border border-slate-300 bg-slate-50 px-4 py-2.5 text-xs text-slate-800 font-medium">
                          {lang === 'bn'
                            ? 'দ্রষ্টব্য: শিক্ষকের অ্যাকাউন্ট থেকে নিরাপত্তার কারণে শিক্ষার্থীর পিতা-মাতার নাম প্রদর্শিত হয় না। পিতা-মাতার নামসহ পূর্ণাঙ্গ মার্কশীট প্রিন্ট করতে অ্যাডমিন বা অফিস অ্যাকাউন্ট ব্যবহার করুন।'
                            : 'Notice: Parent names are omitted in teacher accounts for student privacy. Sign in as Admin/Office to print full marksheets with parent names.'}
                        </div>
                      );
                    }
                    const sampleNames = missingParents
                      .slice(0, 4)
                      .map((it) =>
                        lang === 'bn'
                          ? it.student.nameBn
                          : it.student.nameEn || it.student.nameBn
                      )
                      .join(', ');
                    const moreCount = missingParents.length - 4;
                    return (
                      <div className="no-print rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 font-medium">
                        {lang === 'bn'
                          ? `সতর্কতা: ${formatNumber(missingParents.length, 'bn')} জন শিক্ষার্থীর ভর্তি ফর্মে পিতা বা মাতার নাম পূরণ করা নেই (${sampleNames}${moreCount > 0 ? ` ও আরও ${formatNumber(moreCount, 'bn')} জন` : ''})। শিক্ষার্থী তালিকা থেকে তথ্য পূরণ করলে মার্কশীটে সাথে সাথে যুক্ত হবে।`
                          : `Notice: ${missingParents.length} student(s) are missing father's or mother's name in admission records (${sampleNames}${moreCount > 0 ? ` and ${moreCount} more` : ''}). Update the student profile to display them on the marksheet.`}
                      </div>
                    );
                  })()}

                  {/* Per-Student Standard English A4 Mark Sheet Pages */}
                  {marksheetBundle.items.map((item) => renderMarksheetArticle(item))}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Official Printable Exam Admit Card Modal (Individual or Batch Class) */}
      {admitCardStudents && admitCardStudents.length > 0 && (
        <div
          className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/60 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div
            ref={admitSheetRef}
            className="print-modal-sheet animate-modal-pop bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[94dvh] flex flex-col overflow-hidden my-auto"
          >
            <div className="no-print sticky top-0 z-20 px-3 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setAdmitCardStudents(null)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                </button>
                <span className="text-xs font-semibold text-slate-700 truncate">
                  {lang === 'bn'
                    ? `প্রবেশপত্র / অ্যাডমিট কার্ড (${formatNumber(admitCardStudents.length, 'bn')} জন)`
                    : `Exam Admit Card (${admitCardStudents.length})`}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {!readOnlyGuardian && (
                  <input
                    type="text"
                    value={admitScheduleNote}
                    onChange={(e) => setAdmitScheduleNote(e.target.value)}
                    placeholder={
                      lang === 'bn'
                        ? 'সময়সূচী/কেন্দ্র (ঐচ্ছিক, যেমন: ১০ ডিসে. সকাল ৯টা)'
                        : 'Exam schedule note (optional)'
                    }
                    className="min-h-[36px] px-2.5 py-1 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44] w-52 sm:w-64"
                  />
                )}
                <button
                  type="button"
                  disabled={generatingPdf}
                  onClick={() => {
                    void (async () => {
                      setGeneratingPdf(true);
                      try {
                        await exportPrintablePdfFile(
                          admitSheetRef.current,
                          admitCardStudents.length === 1
                            ? `AdmitCard_${admitCardStudents[0].nameBn}_${examYear}`
                            : `AdmitCards_${classObj?.nameBn || selectedClassId}_${examYear}`,
                          lang,
                          onNotify
                        );
                      } finally {
                        setGeneratingPdf(false);
                      }
                    })();
                  }}
                  className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] border border-[#136F46] rounded-lg hover:bg-[#0f5838] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerSmartPrint({
                      targetElement: admitSheetRef.current,
                      title:
                        admitCardStudents.length === 1
                          ? `AdmitCard_${admitCardStudents[0].nameBn}_${examYear}`
                          : `AdmitCards_${classObj?.nameBn || selectedClassId}_${examYear}`,
                      lang,
                      onNotify,
                    })
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রিন্ট করুন' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAdmitCardStudents(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 sm:p-6 space-y-6 overflow-y-auto flex-1 bg-slate-50/40 print:bg-white print:p-0">
              {admitCardStudents.map((stu) => (
                <article
                  key={stu.id}
                  className="bg-white border-2 border-[#092C44] rounded-xl p-5 sm:p-6 space-y-4 shadow-xs print:shadow-none break-inside-avoid [&:nth-child(2n)]:break-after-page"
                >
                  <div className="h-1.5 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] rounded-full" />

                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                    <div className="flex items-center gap-3">
                      <img
                        src={getAssetUrl('assets/madrasa-logo.png')}
                        alt={madrasaNameBn}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
                      />
                      <div>
                        <h3 className="font-display text-base sm:text-lg font-bold text-[#092C44]">
                          {madrasaNameBn}
                        </h3>
                        <p className="text-xs text-slate-600">{madrasaNameEn}</p>
                        <p className="text-xs font-semibold text-[#136F46] mt-0.5">
                          {examTitle}
                        </p>
                      </div>
                    </div>

                    <div className="sm:text-right flex sm:flex-col items-center sm:items-end justify-between gap-1.5">
                      <span className="inline-flex items-center px-3 py-1 rounded-md bg-[#092C44] text-white text-xs font-bold tracking-wide">
                        {lang === 'bn'
                          ? 'প্রবেশপত্র · ADMIT CARD'
                          : 'ADMIT CARD'}
                      </span>
                      <span className="text-xs text-slate-500">
                        {lang === 'bn'
                          ? `শিক্ষাবর্ষ ${formatNumber(examYear, 'bn')}`
                          : `Session ${examYear}`}
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F6F8FA] border border-slate-200 rounded-lg p-3.5 text-xs">
                    <div className="sm:col-span-2 space-y-1.5">
                      <div>
                        <span className="text-slate-500">
                          {lang === 'bn' ? 'পরীক্ষার্থীর নাম: ' : 'Examinee Name: '}
                        </span>
                        <span className="font-bold text-slate-900">
                          {stu.nameBn}
                          {stu.nameEn ? ` (${stu.nameEn})` : ''}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">
                          {lang === 'bn' ? 'শ্রেণি: ' : 'Class: '}
                        </span>
                        <span className="font-bold text-[#092C44]">
                          {lang === 'bn'
                            ? classObj?.nameBn || selectedClassId
                            : classObj?.nameEn || selectedClassId}
                        </span>
                        <span className="mx-2 text-slate-300">|</span>
                        <span className="text-slate-500">
                          {lang === 'bn' ? 'ভর্তি নং: ' : 'Admission No: '}
                        </span>
                        <span className="font-mono-tabular font-semibold text-slate-800">
                          {stu.admissionNo || '—'}
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {stu.fatherName && (
                          <span>
                            <span className="text-slate-500">
                              {lang === 'bn' ? 'পিতার নাম: ' : 'Father: '}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {stu.fatherName}
                            </span>
                          </span>
                        )}
                        {stu.motherName && (
                          <span>
                            <span className="text-slate-500">
                              {lang === 'bn' ? 'মাতার নাম: ' : 'Mother: '}
                            </span>
                            <span className="font-semibold text-slate-800">
                              {stu.motherName}
                            </span>
                          </span>
                        )}
                      </div>
                      <div>
                        <span className="text-slate-500">
                          {lang === 'bn' ? 'অভিভাবক ও মোবাইল: ' : 'Guardian & Phone: '}
                        </span>
                        <span className="font-semibold text-slate-800">
                          {stu.guardianName}
                          {stu.guardianPhone ? ` · ${stu.guardianPhone}` : ''}
                        </span>
                      </div>
                    </div>

                    <div className="flex sm:flex-col items-center justify-center gap-1 bg-white border border-amber-300 rounded-lg px-3 py-2.5 text-center">
                      <span className="text-xs font-semibold text-slate-500">
                        {lang === 'bn' ? 'পরীক্ষার রোল নং' : 'Exam Roll No.'}
                      </span>
                      <span className="font-mono-tabular text-2xl font-extrabold text-[#092C44]">
                        {formatNumber(stu.classRoll ?? '-', lang)}
                      </span>
                    </div>
                  </div>

                  {admitScheduleNote.trim() && (
                    <div className="bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2 text-xs font-semibold text-amber-950">
                      {lang === 'bn' ? 'পরীক্ষার সময়সূচী ও কেন্দ্র: ' : 'Schedule & Venue: '}
                      {admitScheduleNote.trim()}
                    </div>
                  )}

                  {classSubjects.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-bold text-[#092C44]">
                        {lang === 'bn'
                          ? `পরীক্ষার বিষয়সমূহ (${formatNumber(classSubjects.length, 'bn')}টি):`
                          : `Exam Subjects (${classSubjects.length}):`}
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
                        {classSubjects.map((subj) => (
                          <div
                            key={subj.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1 bg-slate-50 border border-slate-200 rounded"
                          >
                            <span className="font-medium text-slate-800 truncate">
                              {lang === 'bn' ? subj.nameBn : subj.nameEn || subj.nameBn}
                            </span>
                            <span className="font-mono-tabular text-slate-500 shrink-0">
                              {subj.code}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  <div className="bg-slate-50 border border-slate-200 rounded-lg px-3.5 py-2 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <span>
                      {lang === 'bn'
                        ? 'নির্দেশনা: পরীক্ষা শুরুর অন্তত ১৫ মিনিট পূর্বে আসন গ্রহণ করতে হবে এবং পরীক্ষাকক্ষে এই প্রবেশপত্র সাথে রাখা বাধ্যতামূলক।'
                        : 'Instruction: Take your seat 15 minutes before the exam starts and keep this Admit Card with you.'}
                    </span>
                    <span className="text-slate-500 shrink-0">
                      {lang === 'bn' ? `ইস্যু: ${todayCal.gregorian.fullBn}` : `Issued: ${todayCal.gregorian.fullEn}`}
                    </span>
                  </div>

                  <div className="pt-8 grid grid-cols-3 gap-4 text-center text-xs text-slate-600">
                    <div className="border-t border-slate-400 pt-1.5">
                      {lang === 'bn' ? 'শ্রেণি শিক্ষক' : 'Class Teacher'}
                    </div>
                    <div className="border-t border-slate-400 pt-1.5">
                      {lang === 'bn' ? 'পরীক্ষা নিয়ন্ত্রক' : 'Exam Controller'}
                    </div>
                    <div className="border-t border-slate-400 pt-1.5">
                      {lang === 'bn' ? 'অধ্যক্ষ' : 'Principal'}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
      {/* Term-wise Progress Comparison Chart (Marks Entry tab only) */}
      {!isBulkEntryFocused && activeSection === 'marks' && (
        <StudentProgressChart
          lang={lang}
          classId={selectedClassId}
          examYear={examYear}
          students={students}
          examResults={examResults}
        />
      )}

      {/* Exam Routine & Automatic Seat Plan Generator (its own dedicated tab!) */}
      {!readOnlyGuardian && !isBulkEntryFocused && activeSection === 'planner' && (
        <ExamPlannerPanel
          lang={lang}
          madrasaName={lang === 'bn' ? madrasaNameBn : madrasaNameEn || madrasaNameBn}
          academicYear={academicYear}
          classes={classes}
          students={students}
          examSchedules={examSchedules}
          canManage={Boolean(
            onSaveExamSchedule && (canManageSchedules ?? (canManageSubjects || canPublish))
          )}
          onSaveSchedule={async (payload) => {
            if (!onSaveExamSchedule) return;
            await onSaveExamSchedule(payload);
          }}
          onDeleteSchedule={async (entry) => {
            if (!onDeleteExamSchedule) return;
            await onDeleteExamSchedule(entry);
          }}
          onNotify={onNotify}
        />
      )}

      {/* Printable QR Student ID Cards & Certificates (its own dedicated tab!) */}
      {!readOnlyGuardian && !isBulkEntryFocused && activeSection === 'cards' && (
        <DigitalCardsHub
          lang={lang}
          madrasaNameBn={madrasaNameBn}
          madrasaNameEn={madrasaNameEn}
          academicYear={academicYear}
          classes={classes}
          students={students}
          examSchedules={examSchedules}
          showPrivateContact={showPrivateContact}
          onNotify={onNotify}
        />
      )}
      {!readOnlyGuardian && (editableClassIds === null || editableClassIds.length > 0) && (
        <SmartListMarksModal
          open={smartListOpen}
          onClose={() => setSmartListOpen(false)}
          lang={lang}
          classes={sortedClasses}
          students={students}
          examSubjects={examSubjects}
          existingResults={examResults}
          editableClassIds={editableClassIds}
          defaultClassId={selectedClassId}
          defaultYear={selectedYear}
          defaultTerm={selectedTerm}
          yearOptions={yearOptions}
          onSaveResultsBatch={async (entries, contextLabel) => {
            if (onSaveResultsBatch) {
              await onSaveResultsBatch(entries, contextLabel);
            } else {
              for (const item of entries) {
                await onSaveResult(item.result, item.studentName, {
                  changedSubjectIds: item.changedSubjectIds,
                  removedSubjectIds: item.removedSubjectIds,
                });
              }
            }
          }}
          onQuickAddStudent={onQuickAddStudent}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}
