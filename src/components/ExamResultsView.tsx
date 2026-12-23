import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Lock,
  Plus,
  Printer,
  X,
} from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import { useBackLayer } from '../lib/backNavigation';
import {
  downloadTextFile,
  exportPrintableHtmlFile,
  sanitizeFilename,
  triggerSmartPrint,
} from '../lib/printDocument';
import { getDualCalendarSnapshot } from '../lib/calendar';
import {
  calculateStudentExamSummary,
  detectCurriculumMismatch,
  getGradeFromPercentage,
  subjectEntryFromParts,
  subjectEntryFromTotal,
  subjectEntryToParts,
  subjectEntryToTotal,
} from '../lib/curriculum';
import { formatNumber, toLatinDigits } from '../lib/i18n';
import {
  EXAM_TERMS,
  averagePercent,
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
  type MarksheetScope,
  type MarksheetSortMode,
} from '../lib/v2/marksheetDocument';
import { buildTabulationCsv } from '../lib/v2/teacherTools';
import { generateQrDataUrl } from '../lib/v2/qrVerify';
import { DigitalCardsHub } from './v2/DigitalCardsHub';
import { ExamPlannerPanel } from './v2/ExamPlannerPanel';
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
    studentName: string
  ) => Promise<void>;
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

function MarksheetWatermarkSeal({
  madrasaNameBn,
  madrasaNameEn,
}: {
  madrasaNameBn: string;
  madrasaNameEn: string;
}) {
  const uid = useId().replace(/:/g, '');
  const topArcId = `wm-top-${uid}`;
  const innerBotArcId = `wm-ibot-${uid}`;
  const ribbonArcId = `wm-rib-${uid}`;

  return (
    <svg
      viewBox="0 0 400 400"
      aria-hidden="true"
      className="marksheet-watermark pointer-events-none select-none w-[260px] sm:w-[340px] h-[260px] sm:h-[340px] opacity-[0.16]"
    >
      <defs>
        <path id={topArcId} d="M 54,185 A 146,146 0 0,1 346,185" fill="none" />
        <path id={innerBotArcId} d="M 48,185 A 152,152 0 0,0 352,185" fill="none" />
        <path id={ribbonArcId} d="M 42,296 A 188,188 0 0,0 358,296" fill="none" />
      </defs>

      {/* Outer Official Seal Border */}
      <circle cx="200" cy="185" r="172" fill="none" stroke="#092C44" strokeWidth="6" />
      <circle cx="200" cy="185" r="165" fill="none" stroke="#B48327" strokeWidth="1.6" />
      <circle cx="200" cy="185" r="122" fill="none" stroke="#136F46" strokeWidth="2.8" />

      {/* Top Arabic Ring Text & Side Stars */}
      <text
        fill="#092C44"
        fontSize="20"
        fontWeight="700"
        fontFamily="serif"
        letterSpacing="0.5"
      >
        <textPath href={`#${topArcId}`} startOffset="50%" textAnchor="middle">
          مدرسة النهضة العالمية النموذجية
        </textPath>
      </text>

      <polygon
        points="49,173 52,181 60,181 53.5,186 56,194 49,189 42,194 44.5,186 38,181 46,181"
        fill="#D97706"
      />
      <polygon
        points="351,173 354,181 362,181 355.5,186 358,194 351,189 344,194 346.5,186 340,181 348,181"
        fill="#D97706"
      />

      {/* Lower Ring Bangla Name */}
      <text
        fill="#136F46"
        fontSize="16.5"
        fontWeight="700"
        fontFamily="'Hind Siliguri', sans-serif"
      >
        <textPath href={`#${innerBotArcId}`} startOffset="50%" textAnchor="middle">
          {madrasaNameBn}
        </textPath>
      </text>

      {/* Center Navy Crest Disk with Open Quran, Rehal Stand & Iqra Emblem */}
      <circle cx="200" cy="185" r="118" fill="#092C44" />
      <circle cx="200" cy="185" r="112" fill="none" stroke="#E5A913" strokeWidth="1.2" opacity="0.8" />

      {/* Iqra Calligraphy Top */}
      <text
        x="200"
        y="130"
        fill="#FFFFFF"
        fontSize="30"
        fontWeight="700"
        fontFamily="serif"
        textAnchor="middle"
      >
        اقرأ
      </text>

      {/* Open Quran Leaves */}
      <path
        d="M 200,152 C 180,141 154,139 132,145 L 122,195 C 148,188 178,191 200,206 C 222,191 252,188 278,195 L 268,145 C 246,139 220,141 200,152 Z"
        fill="#FFFFFF"
        stroke="#E5A913"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <line x1="200" y1="152" x2="200" y2="206" stroke="#092C44" strokeWidth="2.2" />
      <path d="M 142,158 C 160,153 179,155 191,161" fill="none" stroke="#092C44" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 140,171 C 158,166 178,168 191,174" fill="none" stroke="#092C44" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 258,158 C 240,153 221,155 209,161" fill="none" stroke="#092C44" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M 260,171 C 242,166 222,168 209,174" fill="none" stroke="#092C44" strokeWidth="1.8" strokeLinecap="round" />

      {/* Rehal (Crossed Book Stand) */}
      <path
        d="M 152,202 L 244,248 M 248,202 L 156,248"
        stroke="#FFFFFF"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M 152,202 L 244,248 M 248,202 L 156,248"
        stroke="#E5A913"
        strokeWidth="2"
        strokeLinecap="round"
      />

      {/* Curved Bottom Official Ribbon */}
      <path
        d="M 26,284 A 196,196 0 0,0 374,284 L 358,314 A 174,174 0 0,1 42,314 Z"
        fill="#092C44"
        stroke="#E5A913"
        strokeWidth="1.5"
      />
      <text
        fill="#E5A913"
        fontSize="14.5"
        fontWeight="700"
        fontFamily="'Plus Jakarta Sans', sans-serif"
        letterSpacing="0.8"
      >
        <textPath href={`#${ribbonArcId}`} startOffset="50%" textAnchor="middle">
          {(madrasaNameEn || '').toUpperCase()}
        </textPath>
      </text>
    </svg>
  );
}

export function ExamResultsView({
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  hijriOffsetDays,
  classes,
  students,
  examSubjects,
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
  const [teacherToolMode, setTeacherToolMode] = useState<TeacherToolMode | null>(null);
  const [publishing, setPublishing] = useState(false);
  const [backfilling, setBackfilling] = useState(false);
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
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
  const admitSheetRef = useRef<HTMLDivElement | null>(null);

  useBackLayer(Boolean(editingStudent), 'exam-marks-modal', () => setEditingStudent(null));
  useBackLayer(Boolean(marksheetModal), 'exam-marksheet-modal', () =>
    setMarksheetModal(null)
  );
  useBackLayer(Boolean(admitCardStudents), 'exam-admit-modal', () =>
    setAdmitCardStudents(null)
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

  const curriculumMismatch = useMemo(
    () =>
      readOnlyGuardian || classSubjects.length === 0
        ? null
        : detectCurriculumMismatch(selectedClassId, classSubjects),
    [readOnlyGuardian, classSubjects, selectedClassId]
  );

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
        Array.from(resultsByStudentId.values()).filter((r) =>
          classSubjects.length === 0
            ? Object.keys(r.marksBySubject || {}).length > 0
            : classSubjects.every((subj) => Boolean(r.marksBySubject?.[subj.id]))
        )
      ),
    [resultsByStudentId, classSubjects]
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
  // Publish completeness: active students of the class with no result yet.
  const missingResultCount = classStudents.filter(
    (stu) =>
      (!stu.enrollmentStatus || stu.enrollmentStatus === 'active') &&
      !resultsByStudentId.has(stu.id)
  ).length;
  const publishKey = `${selectedClassId}|${examYear}|${selectedTerm}|${missingResultCount}|${resultsByStudentId.size}`;
  const publishConfirmPending =
    missingResultCount > 0 && publishConfirmKey === publishKey;

  const classSummary = useMemo(() => {
    const results = Array.from(resultsByStudentId.values());
    const evaluated = results.length;
    const passed = results.filter((r) => r.passed).length;
    const failed = evaluated - passed;
    const aPlus = results.filter((r) => r.letterGrade === 'A+').length;
    return { evaluated, passed, failed, aPlus };
  }, [resultsByStudentId]);

  const openMarksEditor = (stu: StudentAdmission) => {
    const existing = resultsByStudentId.get(stu.id);
    const initial: Record<string, SubjectMarkEntry> = {};
    for (const subj of classSubjects) {
      const saved = existing?.marksBySubject?.[subj.id];
      initial[subj.id] = saved
        ? { ...saved }
        : { written: 0, mcq: 0, oral: 0, total: 0 };
    }
    setMarksDraft(initial);
    // Saved part-based marks open in parts mode; otherwise direct total.
    const hasParts = Object.values(initial).some(
      (e) => !e.directTotal && (e.written > 0 || e.mcq > 0 || e.oral > 0)
    );
    setMarksEntryMode(hasParts ? 'parts' : 'total');
    setUnlockedSubjectIds(new Set());
    setMarksWarning(null);
    setEditingStudent(stu);
  };

  const updateSubjectTotal = (subj: ExamSubject, rawVal: string) => {
    const num = parseInt(toLatinDigits(rawVal), 10) || 0;
    // Never clamp silently: tell the teacher the mark was capped.
    setMarksWarning(
      num > subj.fullMarks
        ? lang === 'bn'
          ? `⚠️ ${subj.nameBn}: পূর্ণমান ${formatNumber(subj.fullMarks, 'bn')}, কিন্তু ${formatNumber(num, 'bn')} লেখা হয়েছে — নম্বর ${formatNumber(subj.fullMarks, 'bn')}-এ সীমাবদ্ধ রাখা হলো। ঠিক করে লিখুন।`
          : `⚠️ ${subj.nameEn}: full marks ${subj.fullMarks}, but ${num} was entered — capped at ${subj.fullMarks}. Please correct it.`
        : null
    );
    setMarksDraft((prev) => ({
      ...prev,
      [subj.id]: subjectEntryFromTotal(subj, num),
    }));
  };

  // Switching total <-> parts converts every draft entry so no entered
  // total is lost.
  const switchMarksEntryMode = (mode: 'total' | 'parts') => {
    if (mode === marksEntryMode) return;
    setMarksDraft((prev) => {
      const next: Record<string, SubjectMarkEntry> = {};
      for (const subj of classSubjects) {
        const entry = prev[subj.id] || { written: 0, mcq: 0, oral: 0, total: 0 };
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
    const maxForPart =
      part === 'written'
        ? subj.writtenMarks
        : part === 'mcq'
          ? subj.mcqMarks
          : subj.oralPracticalMarks;
    const rawNum = parseInt(toLatinDigits(rawVal), 10) || 0;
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
    () => calculateStudentExamSummary(classSubjects, marksDraft),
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
        editingStudent.nameBn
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

  const marksheetQrSignature = useMemo(() => {
    if (!marksheetBundle) return '';
    return marksheetBundle.items
      .map((item) => `${item.verificationCode}:${item.result.totalObtained}:${item.result.gpa}`)
      .join('|');
  }, [marksheetBundle]);

  useEffect(() => {
    if (!marksheetBundle || marksheetBundle.items.length === 0) return;
    let active = true;
    Promise.all(
      marksheetBundle.items.map(async (item) => {
        const url = await generateQrDataUrl(item.qrPayload, 112);
        return [item.verificationCode, url] as const;
      })
    )
      .then((entries) => {
        if (!active) return;
        const next: Record<string, string> = {};
        for (const [code, url] of entries) next[code] = url;
        setMarksheetQrMap(next);
      })
      .catch(() => {
        // Non-fatal: verification code remains printed cleanly
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marksheetQrSignature]);

  const marksheetDocTitle = useMemo(() => {
    if (!marksheetModal || !marksheetBundle) return `Marksheet_${examYear}`;
    if (marksheetModal.scope === 'all_classes') {
      return lang === 'bn'
        ? `${madrasaNameBn}_সকল_শ্রেণির_একাডেমিক_ট্রান্সক্রিপ্ট_${examYear}`
        : `${madrasaNameEn || madrasaNameBn}_All_Classes_Academic_Transcript_${examYear}`;
    }
    if (marksheetModal.scope === 'class') {
      return lang === 'bn'
        ? `${classObj?.nameBn || selectedClassId}_একাডেমিক_ট্রান্সক্রিপ্ট_${examYear}`
        : `${classObj?.nameEn || selectedClassId}_Class_Academic_Transcript_${examYear}`;
    }
    const single = marksheetBundle.items[0];
    const rollTag =
      single?.student.classRoll !== undefined && single?.student.classRoll !== null
        ? `_Roll_${single.student.classRoll}`
        : '';
    return `Academic_Transcript${rollTag}_${single?.student.nameBn || 'Student'}_${examYear}`;
  }, [marksheetModal, marksheetBundle, examYear, lang, madrasaNameBn, madrasaNameEn, classObj, selectedClassId]);

  return (
    <div className="space-y-6">
      {/* Header & Class Picker */}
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

            {classStudents.length > 0 && (
              <button
                type="button"
                onClick={() => setAdmitCardStudents(classStudents)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-[#C2860B]" />
                <span>
                  {readOnlyGuardian
                    ? lang === 'bn'
                      ? 'অ্যাডমিট কার্ড'
                      : 'Admit Card'
                    : lang === 'bn'
                      ? 'অ্যাডমিট কার্ড (সবাই)'
                      : 'Admit Cards (All)'}
                </span>
              </button>
            )}

            {classStudents.length > 0 && (!readOnlyGuardian || resultsByStudentId.size > 0) && (
              <button
                type="button"
                onClick={() =>
                  setMarksheetModal({
                    scope: readOnlyGuardian && resultsByStudentId.size === 1 ? 'student' : 'class',
                    studentId:
                      readOnlyGuardian && resultsByStudentId.size === 1
                        ? Array.from(resultsByStudentId.keys())[0]
                        : undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-300 rounded-lg hover:bg-emerald-100 cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#136F46]" />
                <span>
                  {readOnlyGuardian
                    ? lang === 'bn'
                      ? 'একাডেমিক ট্রান্সক্রিপ্ট'
                      : 'Academic Transcript'
                    : lang === 'bn'
                      ? `শ্রেণির ট্রান্সক্রিপ্ট (${formatNumber(classStudents.length, 'bn')})`
                      : `Class Transcripts (${classStudents.length})`}
                </span>
              </button>
            )}

            {!readOnlyGuardian && students.length > 0 && (
              <button
                type="button"
                onClick={() => setMarksheetModal({ scope: 'all_classes' })}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0f5838] cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>
                  {lang === 'bn'
                    ? `সব ক্লাসের মার্কশীট (${formatNumber(students.length, 'bn')})`
                    : `All Classes Marksheets (${students.length})`}
                </span>
              </button>
            )}

            {!readOnlyGuardian && classSubjects.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setTeacherToolMode((prev) => (prev === 'bulk_entry' ? null : 'bulk_entry'))
                  }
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
                  disabled={classStudents.length === 0 || classSubjects.length === 0}
                  onClick={() => {
                    const csv = buildTabulationCsv({
                      classObj,
                      classStudents,
                      classSubjects,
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
                      successMessageBn: 'ট্যাবুলেশন CSV ফাইল ডাউনলোড হয়েছে',
                      successMessageEn: 'Tabulation CSV downloaded',
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'CSV এক্সপোর্ট' : 'CSV Export'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportPrintableHtmlFile(
                      tabulationRef.current,
                      `${madrasaNameBn} - ${examTitle} - ${classObj?.nameBn || ''}`,
                      lang,
                      onNotify
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ট্যাবুলেশন ফাইল' : 'Download Tabulation'}</span>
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
              {lang === 'bn' ? 'রেজাল্ট এন্ট্রি সম্পন্ন' : 'Evaluated'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5">
              {formatNumber(classSummary.evaluated, lang)}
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

        {!readOnlyGuardian && canPublish && canEditSelectedClass && onPublishResults && resultsByStudentId.size > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
            <p className="text-xs text-emerald-900">
              {allPublished
                ? lang === 'bn'
                  ? 'এই শ্রেণির ফলাফল প্রকাশিত — অভিভাবকরা নিজের সন্তানের রিপোর্ট কার্ড দেখতে পাচ্ছেন।'
                  : 'Published — guardians can see their own child report card.'
                : lang === 'bn'
                  ? `প্রকাশিত ${formatNumber(publishedCount, 'bn')}/${formatNumber(resultsByStudentId.size, 'bn')} জন। প্রকাশ করলে অভিভাবকরা নিজের সন্তানের রিপোর্ট কার্ড ও মেধাক্রম দেখতে পাবেন।`
                  : `Published ${publishedCount}/${resultsByStudentId.size}. Publishing lets guardians see their own child report card and merit.`}
              {missingResultCount > 0 && (
                <span className="block mt-1 font-bold text-amber-800">
                  {lang === 'bn'
                    ? `⚠️ এই শ্রেণির ${formatNumber(missingResultCount, 'bn')} জন শিক্ষার্থীর ফলাফল এখনো এন্ট্রি হয়নি।`
                    : `⚠️ ${missingResultCount} student(s) in this class have no result entered yet.`}
                  {publishConfirmPending &&
                    (lang === 'bn'
                      ? ' তবু প্রকাশ করতে আবার “তবু প্রকাশ করুন” চাপুন।'
                      : ' Press “Publish anyway” again to publish without them.')}
                </span>
              )}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={publishing}
                onClick={async () => {
                  // Incomplete class: first press only warns (how many are
                  // missing); publishing anyway needs a second press.
                  if (missingResultCount > 0 && !publishConfirmPending) {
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
                      results: Array.from(resultsByStudentId.values()),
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
                className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-emerald-700 rounded-lg hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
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
              {publishedCount > 0 && (
                <button
                  type="button"
                  disabled={publishing}
                  onClick={async () => {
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
        {!readOnlyGuardian && canManageSubjects && curriculumMismatch && (
          <div className="flex flex-wrap items-center justify-between gap-3 bg-amber-50 border border-amber-300 rounded-lg p-3">
            <div className="min-w-0">
              <p className="text-xs font-bold text-amber-950">
                {lang === 'bn'
                  ? `${classObj?.nameBn || selectedClassId}-এর বর্তমান বিষয় বা কোডে আদর্শ বোর্ড পাঠ্যক্রমের অমিল পাওয়া গেছে`
                  : `Curriculum / board codes mismatch detected for ${classObj?.nameEn || selectedClassId}`}
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                {lang === 'bn' ? curriculumMismatch.summaryBn : curriculumMismatch.summaryEn}
              </p>
            </div>
            <button
              type="button"
              disabled={seeding}
              onClick={async () => {
                setSeeding(true);
                setActionError(null);
                try {
                  await onSeedBoardSubjects(selectedClassId);
                  onNotify?.(
                    lang === 'bn'
                      ? 'আদর্শ বোর্ড বিষয় ও কোড হালনাগাদ হয়েছে'
                      : 'Standard board subjects synced'
                  );
                } catch (err) {
                  setActionError(
                    err instanceof Error
                      ? err.message
                      : lang === 'bn'
                        ? 'আদর্শ বিষয় লোড করা যায়নি'
                        : 'Could not sync standard subjects'
                  );
                } finally {
                  setSeeding(false);
                }
              }}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer shrink-0"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#E8C97A]" />
              <span>
                {seeding
                  ? lang === 'bn'
                    ? 'আপডেট হচ্ছে...'
                    : 'Syncing...'
                  : lang === 'bn'
                    ? 'আদর্শ বিষয় ও কোড ঠিক করুন'
                    : 'Sync Standard Curriculum'}
              </span>
            </button>
          </div>
        )}
        {actionError && (
          <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
            {actionError}
          </p>
        )}
      </section>

      {/* If No Board Subjects Seeded for Class Yet */}
      {classSubjects.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-xl p-10 text-center">
          <BookOpen className="w-10 h-10 text-[#092C44] mx-auto mb-3" />
          <h3 className="font-display text-base font-bold text-slate-900">
            {lang === 'bn'
              ? `${classObj?.nameBn || selectedClassId}-এর বোর্ড বিষয়সমূহ এখনো লোড করা হয়নি`
              : `No subjects configured yet for ${classObj?.nameEn || selectedClassId}`}
          </h3>
          <p className="text-xs text-slate-500 mt-1.5 max-w-lg mx-auto">
            {lang === 'bn'
              ? 'নিচের বোতামে ক্লিক করলে বাংলাদেশ মাদ্রাসা শিক্ষা বোর্ড অনুমোদিত বিষয়সমূহ (কুরআন মাজিদ, হাদিস, আকাইদ, আরবি, বাংলা, ইংরেজি, গণিত ইত্যাদি) ও পূর্ণমান স্বয়ংক্রিয়ভাবে যুক্ত হয়ে যাবে।'
              : 'Click below to load Bangladesh Madrasah Education Board approved subjects and marks split for this class.'}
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
          onModeChange={(next) => setTeacherToolMode(next)}
          lang={lang}
          madrasaNameBn={madrasaNameBn}
          madrasaNameEn={madrasaNameEn}
          examTitle={examTitle}
          examYear={examYear}
          term={selectedTerm}
          classObj={classObj}
          classSubjects={classSubjects}
          classStudents={classStudents}
          resultsByStudentId={resultsByStudentId}
          canEdit={canEditSelectedClass}
          onSaveResult={onSaveResult}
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
            </div>
          </div>

          {classStudents.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              {lang === 'bn'
                ? 'এই শ্রেণিতে এখনো কোনো শিক্ষার্থী (পূর্ববর্তী বা নতুন) তালিকাভুক্ত নেই। "শ্রেণি ও রোল" ট্যাব থেকে পূর্ববর্তী রোল তৈরি বা নতুন ভর্তি করুন।'
                : 'No students in this class yet. Generate existing rolls or admit a student first.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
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
                    const isCompleteRes = isResultCompleteForClass(res);
                    const enteredSubjCount = res
                      ? classSubjects.filter((s) => Boolean(res.marksBySubject?.[s.id])).length
                      : 0;
                    const merit = isCompleteRes ? meritFor(stu.id, res) : null;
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
                            ? `${formatNumber(res.totalObtained, lang)} / ${formatNumber(res.totalFullMarks, lang)}`
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-800">
                          {res && isCompleteRes ? `${formatNumber(averagePercent(res), lang)}%` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                          {res && isCompleteRes ? res.gpa.toFixed(2) : '—'}
                        </td>
                        <td className="py-3 px-3 text-center font-mono-tabular font-bold">
                          {res && isCompleteRes ? (
                            <span
                              className={
                                res.passed ? 'text-emerald-700' : 'text-red-700'
                              }
                            >
                              {res.letterGrade}
                              <span className="block text-xs font-semibold">
                                {res.passed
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
                            <button
                              type="button"
                              onClick={() => setAdmitCardStudents([stu])}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-300 rounded hover:bg-amber-100 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <FileText className="w-3 h-3 text-[#C2860B]" />
                              <span>{lang === 'bn' ? 'অ্যাডমিট কার্ড' : 'Admit Card'}</span>
                            </button>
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
                            {(!readOnlyGuardian || res) && (
                              <button
                                type="button"
                                onClick={() =>
                                  setMarksheetModal({
                                    scope: 'student',
                                    studentId: stu.id,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <FileSpreadsheet className="w-3 h-3" />
                                <span>{lang === 'bn' ? 'মার্কশীট' : 'Marksheet'}</span>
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
          )}
        </section>
      )}

      {/* Merit list (staff/teacher; guardians see merit on the report card) */}
      {!readOnlyGuardian && classSubjects.length > 0 && resultsByStudentId.size > 0 && (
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
                onClick={() =>
                  exportPrintableHtmlFile(
                    meritRef.current,
                    `${madrasaNameBn} - ${examTitle} - মেধাতালিকা - ${classObj?.nameBn || ''}`,
                    lang,
                    onNotify
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'ডাউনলোড' : 'Download'}</span>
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
          <div className="overflow-x-auto">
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
                {classStudents
                  .map((stu) => ({ stu, res: resultsByStudentId.get(stu.id) }))
                  .filter((row) => row.res?.passed)
                  .sort(
                    (a, b) =>
                      (meritFor(a.stu.id, a.res) ?? 9999) -
                      (meritFor(b.stu.id, b.res) ?? 9999)
                  )
                  .map(({ stu, res }) => (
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
                        {formatNumber(res!.totalObtained, lang)} /{' '}
                        {formatNumber(res!.totalFullMarks, lang)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular">
                        {formatNumber(averagePercent(res!), lang)}%
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono-tabular font-bold">
                        {res!.gpa.toFixed(2)}
                      </td>
                      <td className="py-2.5 px-3 pr-5 text-center font-mono-tabular font-bold text-emerald-700">
                        {res!.letterGrade}
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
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
                      const entry = marksDraft[subj.id] || {
                        written: 0,
                        mcq: 0,
                        oral: 0,
                        total: 0,
                      };
                      const savedForSubj = resultsByStudentId.get(editingStudent.id)?.marksBySubject?.[subj.id];
                      const isSubjLocked = Boolean(savedForSubj) && !unlockedSubjectIds.has(subj.id);
                      const pct = (entry.total / subj.fullMarks) * 100;
                      const g =
                        entry.total < subj.passMarks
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
                            {formatNumber(subj.fullMarks, lang)}
                          </td>
                          {marksEntryMode === 'parts' && (
                            <>
                            <td className="py-2.5 px-2 text-center">
                              {subj.writtenMarks > 0 ? (
                                isSubjLocked ? (
                                  <span className="inline-flex items-center justify-center min-w-[48px] px-2 py-1 font-mono-tabular font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded select-none">
                                    {formatNumber(entry.written, lang)}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={entry.written}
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
                                    {formatNumber(entry.mcq, lang)}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={entry.mcq}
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
                                    {formatNumber(entry.oral, lang)}
                                  </span>
                                ) : (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={entry.oral}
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
                                  {formatNumber(entry.total, lang)}
                                </span>
                              ) : (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  aria-label={lang === 'bn' ? 'মোট প্রাপ্ত নাম্বার' : 'Total obtained'}
                                  value={entry.total}
                                  onChange={(e) => updateSubjectTotal(subj, e.target.value)}
                                  className="w-20 min-h-[44px] px-2 py-1 text-center text-base font-bold font-mono-tabular border-2 border-[#136F46] rounded-lg"
                                />
                              )
                            ) : (
                              <span className="font-mono-tabular font-bold text-slate-900">
                                {formatNumber(entry.total, lang)}
                              </span>
                            )}
                          </td>
                          <td
                            className={`py-2.5 pl-2 text-center font-mono-tabular font-bold ${
                              g.grade === 'F' ? 'text-red-700' : 'text-emerald-700'
                            }`}
                          >
                            {g.grade}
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
                    disabled={savingMarks}
                    className="px-5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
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
                        ? `একাডেমিক ট্রান্সক্রিপ্ট (${formatNumber(marksheetBundle.totalEvaluated, 'bn')}টি)`
                        : `Academic Transcripts (${marksheetBundle.totalEvaluated})`}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">
                      {examTitle}
                      {marksheetBundle.totalEvaluated > 0
                        ? lang === 'bn'
                          ? ` · উত্তীর্ণ: ${formatNumber(marksheetBundle.totalPassed, 'bn')} · অনুত্তীর্ণ: ${formatNumber(marksheetBundle.totalFailed, 'bn')} · অসম্পূর্ণ: ${formatNumber(marksheetBundle.totalEvaluated - marksheetBundle.totalPassed - marksheetBundle.totalFailed, 'bn')}`
                          : ` · Passed: ${marksheetBundle.totalPassed} · Failed: ${marksheetBundle.totalFailed} · Incomplete: ${marksheetBundle.totalEvaluated - marksheetBundle.totalPassed - marksheetBundle.totalFailed}`
                        : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={marksheetBundle.items.length === 0}
                    onClick={() => {
                      const targetItem =
                        marksheetModal.scope === 'student' ? marksheetBundle.items[0] : undefined;
                      onLogActivity?.({
                        actionType: 'marksheet_print',
                        classId: selectedClassId,
                        targetId: targetItem?.student.id || selectedClassId,
                        targetLabel: marksheetDocTitle,
                        summaryBn: targetItem
                          ? `${targetItem.student.nameBn}-এর একক একাডেমিক ট্রান্সক্রিপ্ট ডাউনলোড করা হয়েছে`
                          : `${marksheetDocTitle} একাডেমিক ট্রান্সক্রিপ্ট (${formatNumber(marksheetBundle.items.length, 'bn')}টি) ডাউনলোড করা হয়েছে`,
                        summaryEn: targetItem
                          ? `Downloaded individual transcript for ${targetItem.student.nameEn || targetItem.student.nameBn}`
                          : `Downloaded ${marksheetBundle.items.length} academic transcript(s) (${marksheetDocTitle})`,
                      });
                      void exportPrintableHtmlFile(
                        marksheetSheetRef.current,
                        marksheetDocTitle,
                        lang,
                        onNotify
                      );
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      {marksheetModal.scope === 'student'
                        ? lang === 'bn'
                          ? 'একক ডাউনলোড'
                          : 'Download Sheet'
                        : lang === 'bn'
                          ? 'ফাইল ডাউনলোড'
                          : 'Download File'}
                    </span>
                  </button>
                  <button
                    type="button"
                    disabled={marksheetBundle.items.length === 0}
                    onClick={() => {
                      const targetItem =
                        marksheetModal.scope === 'student' ? marksheetBundle.items[0] : undefined;
                      onLogActivity?.({
                        actionType: 'marksheet_print',
                        classId: selectedClassId,
                        targetId: targetItem?.student.id || selectedClassId,
                        targetLabel: marksheetDocTitle,
                        summaryBn: targetItem
                          ? `${targetItem.student.nameBn}-এর একক একাডেমিক ট্রান্সক্রিপ্ট প্রিন্ট/PDF খোলা হয়েছে`
                          : `${marksheetDocTitle} একাডেমিক ট্রান্সক্রিপ্ট (${formatNumber(marksheetBundle.items.length, 'bn')}টি) প্রিন্ট/PDF খোলা হয়েছে`,
                        summaryEn: targetItem
                          ? `Opened print/PDF for ${targetItem.student.nameEn || targetItem.student.nameBn}'s transcript`
                          : `Opened print/PDF for ${marksheetBundle.items.length} transcript(s) (${marksheetDocTitle})`,
                      });
                      void triggerSmartPrint({
                        targetElement: marksheetSheetRef.current,
                        title: marksheetDocTitle,
                        lang,
                        onNotify,
                      });
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:opacity-50 cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'প্রিন্ট / PDF' : 'Print / PDF'}</span>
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
                  {!readOnlyGuardian && students.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setMarksheetModal({ scope: 'all_classes' })}
                      className={`min-h-[32px] px-2.5 py-1 text-xs font-bold rounded-md cursor-pointer ${
                        marksheetModal.scope === 'all_classes'
                          ? 'bg-[#136F46] text-white'
                          : 'text-slate-700 hover:text-[#092C44]'
                      }`}
                    >
                      {lang === 'bn'
                        ? `সব ক্লাস (${formatNumber(students.length, 'bn')})`
                        : `All Classes (${students.length})`}
                    </button>
                  )}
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
                              {lang === 'bn' ? 'মোট মূল্যায়িত' : 'Evaluated'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-[#092C44]">
                              {formatNumber(marksheetBundle.totalEvaluated, lang)}
                            </p>
                          </div>
                          <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3">
                            <p className="text-xs text-emerald-800">
                              {lang === 'bn' ? 'মোট উত্তীর্ণ (পাস)' : 'Passed'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-[#136F46]">
                              {formatNumber(marksheetBundle.totalPassed, lang)}
                            </p>
                          </div>
                          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
                            <p className="text-xs text-amber-900">
                              {lang === 'bn' ? 'মোট A+ প্রাপ্ত' : 'Total A+'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-amber-800">
                              {formatNumber(marksheetBundle.totalAPlus, lang)}
                            </p>
                          </div>
                          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
                            <p className="text-xs text-slate-500">
                              {lang === 'bn' ? 'সার্বিক পাসের হার' : 'Overall Pass Rate'}
                            </p>
                            <p className="font-mono-tabular text-lg font-bold text-[#092C44]">
                              {formatNumber(
                                marksheetBundle.totalEvaluated > 0
                                  ? Math.round(
                                      (marksheetBundle.totalPassed /
                                        marksheetBundle.totalEvaluated) *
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
                                  {lang === 'bn' ? 'পরীক্ষার্থী' : 'Evaluated'}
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
                                    {formatNumber(cs.evaluatedCount, lang)}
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

                  {/* Per-Student A4 Academic Transcript Pages */}
                  {marksheetBundle.items.map((item) => {
                    const qrSrc = marksheetQrMap[item.verificationCode];
                    const showCodeCol =
                      item.curriculumMeta.isBoardCoded ||
                      item.subjects.some((s) => Boolean((s.code || '').trim()));
                    return (
                      <article
                        key={`${item.classObj.id}-${item.student.id}`}
                        data-high-subject-count={item.subjects.length >= 12 ? 'true' : undefined}
                        className="print-sheet-page marksheet-sheet relative overflow-hidden bg-white border-[3px] border-[#092C44] p-1.5 sm:p-2 shadow-xs print:shadow-none"
                      >
                        <div className="marksheet-inner-frame relative border border-[#B48327]/75 p-4 sm:p-6 space-y-3.5">
                          {/* Crisp Flexbox-Centered Madrasa Seal Watermark (Zero Translate Drift) */}
                          <div
                            aria-hidden="true"
                            className="marksheet-watermark-layer pointer-events-none select-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden"
                          >
                            <MarksheetWatermarkSeal
                              madrasaNameBn={madrasaNameBn}
                              madrasaNameEn={madrasaNameEn}
                            />
                          </div>

                          {/* Ornamental Corner Brackets */}
                          <span aria-hidden="true" className="pointer-events-none absolute top-1 left-1 w-3.5 h-3.5 border-t-2 border-l-2 border-[#B48327]" />
                          <span aria-hidden="true" className="pointer-events-none absolute top-1 right-1 w-3.5 h-3.5 border-t-2 border-r-2 border-[#B48327]" />
                          <span aria-hidden="true" className="pointer-events-none absolute bottom-1 left-1 w-3.5 h-3.5 border-b-2 border-l-2 border-[#B48327]" />
                          <span aria-hidden="true" className="pointer-events-none absolute bottom-1 right-1 w-3.5 h-3.5 border-b-2 border-r-2 border-[#B48327]" />

                          <div className="relative z-10 h-1 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#B48327]" />

                          {/* Centered Official Letterhead with Inline Title-Sized Logo + Top-Right QR Corner */}
                          <div className="relative z-10 border-b-2 border-[#092C44] pb-2.5 flex flex-col items-center">
                            <div className="w-full sm:px-20 print:px-20 text-center">
                              <div className="inline-flex items-center justify-center gap-2 flex-wrap">
                                <img
                                  src={getAssetUrl('assets/madrasa-logo.png')}
                                  alt={madrasaNameBn}
                                  referrerPolicy="no-referrer"
                                  className="marksheet-header-logo w-6 h-6 sm:w-7 sm:h-7 object-contain shrink-0"
                                />
                                <h2 className="font-display text-base sm:text-xl font-extrabold text-[#092C44] leading-tight">
                                  {madrasaNameBn}
                                </h2>
                              </div>
                              <p className="text-[11px] font-semibold text-slate-700 leading-tight mt-0.5">
                                {madrasaNameEn}
                              </p>
                              <p className="text-[11px] text-slate-600 mt-0.5">
                                পাকেরহাট, খানসামা, দিনাজপুর · Pakerhat, Khansama, Dinajpur
                              </p>
                              <div className="mt-1.5 inline-block px-4 py-0.5 bg-[#092C44]/10 border border-[#092C44]/30">
                                <span className="text-xs sm:text-sm font-bold text-[#092C44]">
                                  একাডেমিক ট্রান্সক্রিপ্ট (Academic Transcript)
                                </span>
                              </div>
                            </div>

                            {qrSrc && (
                              <div className="mt-2 sm:mt-0 sm:absolute sm:right-0 sm:top-0 print:mt-0 print:absolute print:right-0 print:top-0 flex flex-col items-center gap-0.5 bg-white/95 border border-slate-300 rounded p-1">
                                <img
                                  src={qrSrc}
                                  alt={`QR ${item.verificationCode}`}
                                  className="marksheet-header-qr w-14 h-14 sm:w-15 sm:h-15 object-contain"
                                />
                                <span className="font-mono-tabular text-[8px] leading-none text-slate-600">
                                  {item.verificationCode}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Student Info Grid (Left) + Vertical Grading Scale Table (Right Side) */}
                          <div className="marksheet-info-row relative z-10 grid grid-cols-[1fr_auto] gap-2.5 sm:gap-4 items-start py-1">
                            <div className="marksheet-student-grid grid grid-cols-1 sm:grid-cols-[1.35fr_1fr] print:grid-cols-[1.35fr_1fr] gap-x-4 gap-y-1 text-[11px] sm:text-xs">
                              <div className="space-y-1">
                                <div className="flex gap-1.5 sm:gap-2">
                                  <span className="text-slate-600 font-medium w-22 sm:w-24 shrink-0">
                                    শিক্ষার্থীর নাম
                                  </span>
                                  <span className="font-bold text-slate-900">
                                    : {item.student.nameBn}
                                    {item.student.nameEn && item.student.nameEn !== item.student.nameBn
                                      ? ` (${item.student.nameEn})`
                                      : ''}
                                  </span>
                                </div>
                                <div className="flex gap-1.5 sm:gap-2">
                                  <span className="text-slate-600 font-medium w-22 sm:w-24 shrink-0">
                                    পিতার নাম
                                  </span>
                                  <span className="font-semibold text-slate-800">
                                    : {item.student.fatherName || '—'}
                                  </span>
                                </div>
                                <div className="flex gap-1.5 sm:gap-2">
                                  <span className="text-slate-600 font-medium w-22 sm:w-24 shrink-0">
                                    মাতার নাম
                                  </span>
                                  <span className="font-semibold text-slate-800">
                                    : {item.student.motherName || '—'}
                                  </span>
                                </div>
                              </div>

                              <div className="space-y-1">
                                <div className="flex gap-1.5 sm:gap-2">
                                  <span className="text-slate-600 font-medium w-22 sm:w-18 print:w-18 shrink-0">
                                    শ্রেণি
                                  </span>
                                  <span className="font-bold text-[#092C44]">
                                    : {item.classObj.nameBn}
                                    {item.student.section ? ` (${item.student.section})` : ''}
                                  </span>
                                </div>
                                <div className="flex gap-1.5 sm:gap-2">
                                  <span className="text-slate-600 font-medium w-22 sm:w-18 print:w-18 shrink-0">
                                    রোল নং
                                  </span>
                                  <span className="font-mono-tabular font-bold text-[#092C44]">
                                    : {formatNumber(item.student.classRoll ?? '-', 'bn')}
                                  </span>
                                </div>
                                <div className="flex gap-1.5 sm:gap-2">
                                  <span className="text-slate-600 font-medium w-22 sm:w-18 print:w-18 shrink-0">
                                    পরীক্ষা
                                  </span>
                                  <span className="font-semibold text-slate-800">
                                    : {examTitle}
                                  </span>
                                </div>
                                <div className="flex gap-1.5 sm:gap-2">
                                  <span className="text-slate-600 font-medium w-22 sm:w-18 print:w-18 shrink-0">
                                    শিক্ষাবর্ষ
                                  </span>
                                  <span className="font-mono-tabular font-semibold text-slate-800">
                                    : {formatNumber(examYear, 'bn')}
                                  </span>
                                </div>
                              </div>
                            </div>

                            <table className="marksheet-grading-table border-collapse border border-slate-500 bg-white/85 text-[8.5px] sm:text-[9.5px] leading-tight shrink-0">
                              <thead>
                                <tr className="bg-slate-100/90 text-[#092C44]">
                                  <th className="border border-slate-400 px-1.5 py-0.5 text-center font-bold">
                                    Range
                                  </th>
                                  <th className="border border-slate-400 px-1.5 py-0.5 text-center font-bold">
                                    Grade
                                  </th>
                                  <th className="border border-slate-400 px-1.5 py-0.5 text-center font-bold">
                                    GPA
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {MADRASAH_GRADING_SCALE.map((tier) => (
                                  <tr key={tier.grade}>
                                    <td className="border border-slate-400 px-1.5 py-0.5 text-center font-mono-tabular text-slate-700 whitespace-nowrap">
                                      {tier.range}
                                    </td>
                                    <td className="border border-slate-400 px-1.5 py-0.5 text-center font-bold text-[#092C44] whitespace-nowrap">
                                      {tier.grade}
                                    </td>
                                    <td className="border border-slate-400 px-1.5 py-0.5 text-center font-mono-tabular text-slate-700 whitespace-nowrap">
                                      {tier.gpa}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {item.hasResultTotalMismatch && (
                            <div className="no-print relative z-10 bg-amber-50 border border-amber-300 rounded-lg px-3 py-2 text-[11px] font-medium text-amber-900">
                              {lang === 'bn'
                                ? `সতর্কতা: সংরক্ষিত ফলাফলের মোট পূর্ণমান (${formatNumber(item.result.totalFullMarks, 'bn')}) বর্তমান বিষয়ের যোগফল (${formatNumber(item.totalFullMarks, 'bn')}) থেকে ভিন্ন। সঠিক যোগফল এখানে দেখানো হয়েছে — নম্বরটি পুনরায় সংরক্ষণ করুন।`
                                : `Notice: Saved result total (${item.result.totalFullMarks}) differs from current subject sum (${item.totalFullMarks}). Showing the accurate subject sum — please re-save this result.`}
                            </div>
                          )}

                          {!item.isComplete && (
                            <div className="relative z-10 bg-amber-50/90 border border-amber-300 rounded-lg px-3 py-2 text-[11px] font-semibold text-amber-950 text-center">
                              {lang === 'bn'
                                ? `ফলাফল অসম্পূর্ণ — সব বিষয়ের নম্বর এন্ট্রি না হওয়া পর্যন্ত নম্বর ও গ্রেড দেখানো হবে না। (এন্ট্রি সম্পন্ন: ${formatNumber(item.enteredCount, 'bn')} / ${formatNumber(item.subjects.length, 'bn')} বিষয়)`
                                : `Result incomplete — marks and grades remain hidden until all subjects are entered. (${item.enteredCount} / ${item.subjects.length} subjects entered)`}
                            </div>
                          )}

                          {/* Academic Transcript Subject Table with Board Code & Class Highest Marks */}
                          <div className="relative z-10 overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs border border-slate-500 bg-transparent">
                              <thead>
                                <tr className="bg-slate-200/65 text-[#092C44] text-[11px] font-bold">
                                  {showCodeCol && (
                                    <th className="py-1.5 px-2 border border-slate-500 text-center w-14">
                                      কোড
                                      <span className="block text-[9.5px] font-semibold">Code</span>
                                    </th>
                                  )}
                                  <th className="py-1.5 px-2.5 border border-slate-500">
                                    বিষয়ের নাম (Subject Name)
                                  </th>
                                  <th className="py-1.5 px-2 border border-slate-500 text-center w-18">
                                    পূর্ণমান
                                    <span className="block text-[9.5px] font-semibold">Full Marks</span>
                                  </th>
                                  <th className="py-1.5 px-2 border border-slate-500 text-center w-20">
                                    শ্রেণির সর্বোচ্চ
                                    <span className="block text-[9.5px] font-semibold">Highest</span>
                                  </th>
                                  <th className="py-1.5 px-2 border border-slate-500 text-center w-20">
                                    প্রাপ্ত নম্বর
                                    <span className="block text-[9.5px] font-semibold">Obtained</span>
                                  </th>
                                  <th className="py-1.5 px-2 border border-slate-500 text-center w-18">
                                    লেটার গ্রেড
                                    <span className="block text-[9.5px] font-semibold">Grade</span>
                                  </th>
                                  <th className="py-1.5 px-2 border border-slate-500 text-center w-18">
                                    গ্রেড পয়েন্ট
                                    <span className="block text-[9.5px] font-semibold">GP</span>
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {item.subjects.map((subj) => (
                                  <tr
                                    key={subj.subjectId}
                                    className={
                                      !item.isComplete
                                        ? !subj.entered
                                          ? 'bg-amber-50/45'
                                          : undefined
                                        : !subj.passed
                                          ? 'bg-red-50/45'
                                          : undefined
                                    }
                                  >
                                    {showCodeCol && (
                                      <td className="py-1 px-2 border border-slate-400 text-center font-mono-tabular text-slate-700">
                                        {subj.code || '—'}
                                      </td>
                                    )}
                                    <td className="py-1 px-2.5 border border-slate-400">
                                      <span className="font-semibold text-slate-900">
                                        {subj.nameBn}
                                      </span>
                                      {subj.nameEn && subj.nameEn !== subj.nameBn && (
                                        <span className="marksheet-subject-en text-[10.5px] text-slate-500 ml-1.5">
                                          ({subj.nameEn})
                                        </span>
                                      )}
                                    </td>
                                    <td className="py-1 px-2 border border-slate-400 text-center font-mono-tabular font-medium">
                                      {formatNumber(subj.fullMarks, 'bn')}
                                    </td>
                                    <td className="py-1 px-2 border border-slate-400 text-center font-mono-tabular text-slate-700">
                                      {item.isComplete && subj.highestInClass !== null
                                        ? formatNumber(subj.highestInClass, 'bn')
                                        : '—'}
                                    </td>
                                    <td className="py-1 px-2 border border-slate-400 text-center font-mono-tabular font-bold text-[#092C44]">
                                      {item.isComplete ? formatNumber(subj.total, 'bn') : '—'}
                                    </td>
                                    <td
                                      className={`py-1 px-2 border border-slate-400 text-center font-mono-tabular font-bold ${
                                        !item.isComplete
                                          ? 'text-slate-400'
                                          : subj.passed
                                            ? 'text-emerald-700'
                                            : 'text-red-700'
                                      }`}
                                    >
                                      {item.isComplete ? subj.grade : '—'}
                                    </td>
                                    <td className="py-1 px-2 border border-slate-400 text-center font-mono-tabular">
                                      {item.isComplete ? subj.gpa.toFixed(2) : '—'}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                              <tfoot>
                                <tr className="bg-slate-100/65 font-bold text-[#092C44]">
                                  <td
                                    className="py-1.5 px-2.5 border border-slate-500 text-right"
                                    colSpan={showCodeCol ? 2 : 1}
                                  >
                                    মোট পরীক্ষার নম্বর (Total Marks) =
                                  </td>
                                  <td className="py-1.5 px-2 border border-slate-500 text-center font-mono-tabular">
                                    {formatNumber(item.totalFullMarks, 'bn')}
                                  </td>
                                  <td className="py-1.5 px-2 border border-slate-500 text-center font-mono-tabular text-slate-500">
                                    —
                                  </td>
                                  <td className="py-1.5 px-2 border border-slate-500 text-center font-mono-tabular">
                                    {item.isComplete
                                      ? formatNumber(item.liveTotalObtained, 'bn')
                                      : '—'}
                                  </td>
                                  <td className="py-1.5 px-2 border border-slate-500 text-center">
                                    {item.isComplete ? (
                                      <span
                                        className={
                                          item.result.passed ? 'text-emerald-700' : 'text-red-700'
                                        }
                                      >
                                        {item.result.letterGrade}
                                      </span>
                                    ) : (
                                      '—'
                                    )}
                                  </td>
                                  <td className="py-1.5 px-2 border border-slate-500 text-center font-mono-tabular">
                                    {item.isComplete ? `GPA ${item.result.gpa.toFixed(2)}` : '—'}
                                  </td>
                                </tr>
                              </tfoot>
                            </table>
                          </div>

                          {/* Bottom 2-Column Evaluation Section (Results Status + Moral & Behavior) */}
                          <div className="marksheet-bottom-boxes relative z-10 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
                            {/* Box 1: Results Status */}
                            <table className="w-full border-collapse border border-slate-400 bg-white/60">
                              <tbody>
                                <tr>
                                  <td className="border border-slate-400 px-2.5 py-1 font-medium text-slate-800">
                                    ফলাফলের অবস্থা
                                  </td>
                                  <td
                                    className={`border border-slate-400 px-2.5 py-1 text-center font-bold w-28 ${
                                      !item.isComplete
                                        ? 'text-amber-700'
                                        : item.result.passed
                                          ? 'text-emerald-700'
                                          : 'text-red-700'
                                    }`}
                                  >
                                    {!item.isComplete
                                      ? 'অসম্পূর্ণ'
                                      : item.result.passed
                                        ? 'উত্তীর্ণ'
                                        : 'অনুত্তীর্ণ'}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-400 px-2.5 py-1 font-medium text-slate-800">
                                    শ্রেণিতে অবস্থান
                                  </td>
                                  <td className="border border-slate-400 px-2.5 py-1 text-center font-mono-tabular font-bold text-[#092C44]">
                                    {item.meritPosition
                                      ? `#${formatNumber(item.meritPosition, 'bn')}`
                                      : '—'}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-400 px-2.5 py-1 font-medium text-slate-800">
                                    জিপিএ (GPA)
                                  </td>
                                  <td className="border border-slate-400 px-2.5 py-1 text-center font-mono-tabular font-bold text-[#092C44]">
                                    {item.isComplete ? item.result.gpa.toFixed(2) : '—'}
                                  </td>
                                </tr>
                                <tr>
                                  <td className="border border-slate-400 px-2.5 py-1 font-medium text-slate-800">
                                    ফেল করা বিষয়
                                  </td>
                                  <td
                                    className={`border border-slate-400 px-2.5 py-1 text-center font-mono-tabular font-bold ${
                                      item.isComplete && item.failedSubjectCount > 0
                                        ? 'text-red-700'
                                        : 'text-slate-700'
                                    }`}
                                  >
                                    {item.isComplete
                                      ? formatNumber(item.failedSubjectCount, 'bn')
                                      : '—'}
                                  </td>
                                </tr>
                              </tbody>
                            </table>

                            {/* Box 2: Moral & Behavior Evaluation (Blank printable tick boxes) */}
                            <table className="w-full border-collapse border border-slate-400 bg-white/60">
                              <thead>
                                <tr className="bg-slate-100/75">
                                  <th
                                    className="border border-slate-400 px-2.5 py-1 text-center font-bold text-[#092C44]"
                                    colSpan={2}
                                  >
                                    নৈতিক ও আচরণ মূল্যায়ন
                                  </th>
                                </tr>
                              </thead>
                              <tbody>
                                {[
                                  'অতি উত্তম (Excellent)',
                                  'উত্তম (Good)',
                                  'সাধারণ (Average)',
                                  'দুর্বল (Poor)',
                                ].map((label) => (
                                  <tr key={label}>
                                    <td className="border border-slate-400 w-8 py-0.5 text-center text-slate-400">
                                      ☐
                                    </td>
                                    <td className="border border-slate-400 px-2.5 py-0.5 text-slate-800">
                                      {label}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>

                          {/* Signatures Footer (Student, Class Teacher & Principal) */}
                          <div className="marksheet-signature-footer relative z-10 pt-8 text-xs text-slate-700">
                            <div className="grid grid-cols-3 gap-4 items-end text-center">
                              <div className="border-t border-dotted border-slate-600 pt-1 font-semibold">
                                শিক্ষার্থীর স্বাক্ষর
                                <span className="block text-[9.5px] font-normal text-slate-500">
                                  Student Signature
                                </span>
                              </div>
                              <div className="border-t border-dotted border-slate-600 pt-1 font-semibold">
                                শ্রেণি শিক্ষক
                                <span className="block text-[9.5px] font-normal text-slate-500">
                                  Class Teacher
                                </span>
                              </div>
                              <div className="border-t border-dotted border-slate-600 pt-1 font-bold text-[#092C44]">
                                অধ্যক্ষ
                                <span className="block text-[9.5px] font-normal text-slate-500">
                                  Principal
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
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
                  onClick={() =>
                    exportPrintableHtmlFile(
                      admitSheetRef.current,
                      admitCardStudents.length === 1
                        ? `AdmitCard_${admitCardStudents[0].nameBn}_${examYear}`
                        : `AdmitCards_${classObj?.nameBn || selectedClassId}_${examYear}`,
                      lang,
                      onNotify
                    )
                  }
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'PDF / ফাইল' : 'PDF / File'}</span>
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
      {/* v2.00: Term-wise Progress Comparison Chart */}
      <StudentProgressChart
        lang={lang}
        classId={selectedClassId}
        examYear={examYear}
        students={students}
        examResults={examResults}
      />

      {/* v2.00: Exam Routine & Automatic Seat Plan Generator */}
      {!readOnlyGuardian && (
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

      {/* v2.00: Printable QR Student ID Cards, Admit Cards & Certificates */}
      {!readOnlyGuardian && (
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
    </div>
  );
}
