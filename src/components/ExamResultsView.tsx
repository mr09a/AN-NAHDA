import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
  FileText,
  Plus,
  Printer,
  X,
} from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import { useBackLayer } from '../lib/backNavigation';
import { exportPrintableHtmlFile, triggerSmartPrint } from '../lib/printDocument';
import { getDualCalendarSnapshot } from '../lib/calendar';
import {
  calculateStudentExamSummary,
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
import { DigitalCardsHub } from './v2/DigitalCardsHub';
import { ExamPlannerPanel } from './v2/ExamPlannerPanel';
import { StudentProgressChart } from './v2/StudentProgressChart';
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
  /** Only Admin / class teacher may publish; subject teachers enter marks. */
  canPublish?: boolean;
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
    normalizeExamYear(academicYear || '2026')
  );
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
  const [publishConfirmKey, setPublishConfirmKey] = useState<string | null>(null);
  const [savingMarks, setSavingMarks] = useState(false);

  // Printable Marksheet & Admit Card Modal State
  const [marksheetStudent, setMarksheetStudent] = useState<StudentAdmission | null>(null);
  const [admitCardStudents, setAdmitCardStudents] = useState<StudentAdmission[] | null>(null);
  const [admitScheduleNote, setAdmitScheduleNote] = useState<string>('');
  const tabulationRef = useRef<HTMLElement | null>(null);
  const meritRef = useRef<HTMLElement | null>(null);
  const marksheetSheetRef = useRef<HTMLDivElement | null>(null);
  const admitSheetRef = useRef<HTMLDivElement | null>(null);

  useBackLayer(Boolean(editingStudent), 'exam-marks-modal', () => setEditingStudent(null));
  useBackLayer(Boolean(marksheetStudent), 'exam-marksheet-modal', () =>
    setMarksheetStudent(null)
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
    const years = new Set<string>([normalizeExamYear(academicYear || '2026')]);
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

  // Merit ranks (passed only, GPA then total, shared ranks on ties).
  // Guardians receive only their child's document, so for them the merit
  // stamped at publish time is the only trustworthy rank.
  const meritRankByStudentId = useMemo(
    () => meritRanks(Array.from(resultsByStudentId.values())),
    [resultsByStudentId]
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
      // Only Admin/class teacher keep a result published while editing.
      // A subject teacher's edit always lands unpublished (Rules enforce
      // the same), so guardians never see a half-corrected report; the
      // class teacher/Admin republishes after checking.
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

  const marksheetResult = marksheetStudent
    ? resultsByStudentId.get(marksheetStudent.id)
    : undefined;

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

            {!readOnlyGuardian && (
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
      ) : (
        /* Class Tabulation Table */
        <section
          ref={tabulationRef}
          className={`${marksheetStudent || admitCardStudents ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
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
                        ? '✓ আপনার দায়িত্বের শ্রেণি — নম্বর এন্ট্রি ও ফলাফল প্রকাশ করতে পারবেন'
                        : '✓ আপনার দায়িত্বের শ্রেণি — নম্বর এন্ট্রি ও সম্পাদনা করতে পারবেন'
                      : canPublish
                        ? '✓ Assigned Class — Edit marks & publish results'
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
                    const merit = meritFor(stu.id, res);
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
                          {res
                            ? `${formatNumber(res.totalObtained, lang)} / ${formatNumber(res.totalFullMarks, lang)}`
                            : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-slate-800">
                          {res ? `${formatNumber(averagePercent(res), lang)}%` : '—'}
                        </td>
                        <td className="py-3 px-3 text-right font-mono-tabular font-bold text-slate-900">
                          {res ? res.gpa.toFixed(2) : '—'}
                        </td>
                        <td className="py-3 px-3 text-center font-mono-tabular font-bold">
                          {res ? (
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
                            {res && (
                              <button
                                type="button"
                                onClick={() => setMarksheetStudent(stu)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <FileSpreadsheet className="w-3 h-3" />
                                <span>{lang === 'bn' ? 'রিপোর্ট কার্ড' : 'Report Card'}</span>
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
          className={`${marksheetStudent || admitCardStudents ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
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
              className="no-print inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'মেধাতালিকা প্রিন্ট' : 'Print Merit List'}</span>
            </button>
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
                      const pct = (entry.total / subj.fullMarks) * 100;
                      const g =
                        entry.total < subj.passMarks
                          ? { grade: 'F', gpa: 0 }
                          : getGradeFromPercentage(pct);

                      return (
                        <tr key={subj.id}>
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
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={entry.written}
                                  onChange={(e) =>
                                    updateSubjectScore(subj, 'written', e.target.value)
                                  }
                                  className="w-16 px-2 py-1 text-center font-mono-tabular border border-slate-200 rounded"
                                />
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {subj.mcqMarks > 0 ? (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={entry.mcq}
                                  onChange={(e) =>
                                    updateSubjectScore(subj, 'mcq', e.target.value)
                                  }
                                  className="w-16 px-2 py-1 text-center font-mono-tabular border border-slate-200 rounded"
                                />
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-2 text-center">
                              {subj.oralPracticalMarks > 0 ? (
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={entry.oral}
                                  onChange={(e) =>
                                    updateSubjectScore(subj, 'oral', e.target.value)
                                  }
                                  className="w-16 px-2 py-1 text-center font-mono-tabular border border-slate-200 rounded"
                                />
                              ) : (
                                <span className="text-slate-300">—</span>
                              )}
                            </td>
                            </>
                          )}
                          <td className="py-2.5 px-2 text-center">
                            {marksEntryMode === 'total' ? (
                              <input
                                type="text"
                                inputMode="numeric"
                                aria-label={lang === 'bn' ? 'মোট প্রাপ্ত নাম্বার' : 'Total obtained'}
                                value={entry.total}
                                onChange={(e) => updateSubjectTotal(subj, e.target.value)}
                                className="w-20 min-h-[44px] px-2 py-1 text-center text-base font-bold font-mono-tabular border-2 border-[#136F46] rounded-lg"
                              />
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

      {/* Official Printable Marksheet Modal */}
      {marksheetStudent && marksheetResult && (
        <div
          className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/60 flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div
            ref={marksheetSheetRef}
            className="print-modal-sheet animate-modal-pop bg-white border border-slate-200 rounded-xl w-full max-w-3xl max-h-[94dvh] flex flex-col overflow-hidden my-auto print-clean-container"
          >
            <div className="no-print sticky top-0 z-20 px-3 sm:px-6 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 bg-slate-50 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <button
                  type="button"
                  onClick={() => setMarksheetStudent(null)}
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                </button>
                <span className="text-xs font-semibold text-slate-700 truncate">
                  {lang === 'bn' ? 'রিপোর্ট কার্ড' : 'Report Card'}
                </span>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    exportPrintableHtmlFile(
                      marksheetSheetRef.current,
                      `Marksheet_${marksheetStudent.nameBn}_${examYear}`,
                      lang,
                      onNotify
                    )
                  }
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'PDF / ফাইল' : 'PDF / File'}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    triggerSmartPrint({
                      targetElement: marksheetSheetRef.current,
                      title: `Marksheet_${marksheetStudent.nameBn}_${examYear}`,
                      lang,
                      onNotify,
                    })
                  }
                  className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রিন্ট করুন' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMarksheetStudent(null)}
                  className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-5 sm:p-8 space-y-6 overflow-y-auto flex-1">
              <div className="text-center border-b-2 border-[#092C44] pb-4">
                <img
                  src={getAssetUrl('assets/madrasa-logo.png')}
                  alt="Madrasa Emblem"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-contain mx-auto mb-2"
                />
                <h2 className="font-display text-xl font-bold text-[#092C44]">
                  {madrasaNameBn}
                </h2>
                <p className="text-xs text-slate-600">{madrasaNameEn}</p>
                <p className="mt-2 text-sm font-bold text-slate-900 underline underline-offset-4">
                  {examTitle} — রিপোর্ট কার্ড (Report Card)
                </p>
                <p className="text-xs text-slate-500 mt-1">
                  {todayCal.gregorian.fullBn} · {todayCal.hijri.fullBn}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4 text-xs bg-slate-50 border border-slate-200 rounded-lg p-4">
                <div>
                  <span className="text-slate-500">শিক্ষার্থীর নাম: </span>
                  <span className="font-bold text-slate-900">{marksheetStudent.nameBn}</span>
                </div>
                <div>
                  <span className="text-slate-500">শ্রেণি ও রোল: </span>
                  <span className="font-bold text-slate-900">
                    {classObj?.nameBn} · রোল{' '}
                    {formatNumber(marksheetStudent.classRoll ?? '-', 'bn')}
                  </span>
                </div>
                {marksheetStudent.fatherName && (
                  <div>
                    <span className="text-slate-500">পিতার নাম: </span>
                    <span className="font-semibold text-slate-800">
                      {marksheetStudent.fatherName}
                    </span>
                  </div>
                )}
                {marksheetStudent.motherName && (
                  <div>
                    <span className="text-slate-500">মাতার নাম: </span>
                    <span className="font-semibold text-slate-800">
                      {marksheetStudent.motherName}
                    </span>
                  </div>
                )}
                <div>
                  <span className="text-slate-500">অভিভাবক ও সম্পর্ক: </span>
                  <span className="font-semibold text-slate-800">
                    {marksheetStudent.guardianName}
                    {marksheetStudent.guardianRelation
                      ? ` (${marksheetStudent.guardianRelation})`
                      : ''}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">ভর্তি নং ও মেধাক্রম: </span>
                  <span className="font-mono-tabular font-semibold text-[#092C44]">
                    {marksheetStudent.admissionNo} ·{' '}
                    {meritFor(marksheetStudent.id, marksheetResult)
                      ? `মেধাক্রম #${formatNumber(
                          meritFor(marksheetStudent.id, marksheetResult)!,
                          'bn'
                        )}`
                      : '—'}
                  </span>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-700">
                    <th className="py-2 px-3 border-r border-slate-200">কোড</th>
                    <th className="py-2 px-3 border-r border-slate-200">বিষয়ের নাম</th>
                    <th className="py-2 px-3 border-r border-slate-200 text-center">পূর্ণমান</th>
                    <th className="py-2 px-3 border-r border-slate-200 text-center">প্রাপ্ত নম্বর</th>
                    <th className="py-2 px-3 border-r border-slate-200 text-center">গ্রেড</th>
                    <th className="py-2 px-3 text-center">জিপিএ (GP)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {classSubjects.map((subj) => {
                    const entry = marksheetResult.marksBySubject[subj.id];
                    const total = entry ? entry.total : 0;
                    const pct = (total / subj.fullMarks) * 100;
                    const g =
                      total < subj.passMarks
                        ? { grade: 'F', gpa: 0 }
                        : getGradeFromPercentage(pct);
                    return (
                      <tr key={subj.id}>
                        <td className="py-2 px-3 border-r border-slate-200 font-mono-tabular">
                          {subj.code}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 font-medium">
                          {subj.nameBn}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular">
                          {formatNumber(subj.fullMarks, 'bn')}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular font-semibold">
                          {formatNumber(total, 'bn')}
                        </td>
                        <td className="py-2 px-3 border-r border-slate-200 text-center font-mono-tabular font-bold">
                          {g.grade}
                        </td>
                        <td className="py-2 px-3 text-center font-mono-tabular">
                          {g.gpa.toFixed(2)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-50 border border-slate-200 rounded-lg p-4 text-xs font-bold">
                <span>
                  মোট প্রাপ্ত নম্বর:{' '}
                  {formatNumber(marksheetResult.totalObtained, 'bn')} /{' '}
                  {formatNumber(marksheetResult.totalFullMarks, 'bn')}
                </span>
                <span>
                  গড় নম্বর: {formatNumber(averagePercent(marksheetResult), 'bn')}%
                </span>
                <span>চূড়ান্ত জিপিএ (GPA): {marksheetResult.gpa.toFixed(2)}</span>
                <span>
                  মেধাক্রম:{' '}
                  {meritFor(marksheetStudent.id, marksheetResult)
                    ? `#${formatNumber(meritFor(marksheetStudent.id, marksheetResult)!, 'bn')}`
                    : '—'}
                </span>
                <span
                  className={
                    marksheetResult.passed ? 'text-emerald-700' : 'text-red-700'
                  }
                >
                  ফলাফল: {marksheetResult.passed ? 'উত্তীর্ণ' : 'অনুত্তীর্ণ'} (
                  {marksheetResult.letterGrade})
                </span>
              </div>

              <div className="pt-10 flex items-center justify-between text-xs text-slate-600">
                <div className="border-t border-slate-400 pt-1.5 px-4">
                  শ্রেণি শিক্ষকের স্বাক্ষর
                </div>
                <div className="border-t border-slate-400 pt-1.5 px-4">
                  অভিভাবকের স্বাক্ষর
                </div>
                <div className="border-t border-slate-400 pt-1.5 px-4">
                  অধ্যক্ষ / মুহতামিমের স্বাক্ষর
                </div>
              </div>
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
            className="print-modal-sheet animate-modal-pop bg-white border border-slate-200 rounded-xl w-full max-w-4xl max-h-[94dvh] flex flex-col overflow-hidden my-auto print-clean-container"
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
                      {lang === 'bn' ? 'অধ্যক্ষ / মুহতামিম' : 'Principal'}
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
          canManage={Boolean(onSaveExamSchedule && (canManageSubjects || canPublish))}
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
