import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  Download,
  Edit3,
  FileSpreadsheet,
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
} from '../lib/curriculum';
import { formatNumber } from '../lib/i18n';
import type {
  AcademicClass,
  ExamResult,
  ExamSubject,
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
  canManageSubjects: boolean;
  readOnlyGuardian?: boolean;
  lang: LangMode;
  onSeedBoardSubjects: (classId: string) => Promise<void>;
  onSaveResult: (
    result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>,
    studentName: string
  ) => Promise<void>;
  onOpenSubjectSettings: () => void;
  onNotify?: (msg: string) => void;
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
  canManageSubjects,
  readOnlyGuardian = false,
  lang,
  onSeedBoardSubjects,
  onSaveResult,
  onOpenSubjectSettings,
  onNotify,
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
      (readOnlyGuardian && students[0]?.classId) ||
      (editableClassIds && editableClassIds[0]) ||
      visibleClasses[0]?.id ||
      'class-6'
  );
  const [seeding, setSeeding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (visibleClasses.length === 0) return;
    if (
      editableClassIds &&
      editableClassIds.length > 0 &&
      !editableClassIds.includes(selectedClassId)
    ) {
      setSelectedClassId(editableClassIds[0]);
      return;
    }
    if (!visibleClasses.some((c) => c.id === selectedClassId)) {
      setSelectedClassId(visibleClasses[0].id);
    }
  }, [visibleClasses, editableClassIds, selectedClassId]);

  // Marks Entry Modal State
  const [editingStudent, setEditingStudent] = useState<StudentAdmission | null>(null);
  const [marksDraft, setMarksDraft] = useState<Record<string, SubjectMarkEntry>>({});
  const [savingMarks, setSavingMarks] = useState(false);

  // Printable Marksheet Modal State
  const [marksheetStudent, setMarksheetStudent] = useState<StudentAdmission | null>(null);
  const tabulationRef = useRef<HTMLElement | null>(null);
  const marksheetSheetRef = useRef<HTMLDivElement | null>(null);

  useBackLayer(Boolean(editingStudent), 'exam-marks-modal', () => setEditingStudent(null));
  useBackLayer(Boolean(marksheetStudent), 'exam-marksheet-modal', () =>
    setMarksheetStudent(null)
  );

  const examYear = academicYear || '2026';
  const examTitle =
    lang === 'bn' ? `বার্ষিক পরীক্ষা ${formatNumber(examYear, 'bn')}` : `Annual Exam ${examYear}`;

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
      if (r.classId === selectedClassId && r.examYear === examYear) {
        map.set(r.studentId, r);
      }
    }
    return map;
  }, [examResults, selectedClassId, examYear]);

  // Merit Position Calculation (passed first, then GPA desc, then totalObtained desc)
  const meritRankByStudentId = useMemo(() => {
    const ranked = Array.from(resultsByStudentId.values())
      .filter((r) => r.passed)
      .sort((a, b) => {
        if (b.gpa !== a.gpa) return b.gpa - a.gpa;
        return b.totalObtained - a.totalObtained;
      });
    const map = new Map<string, number>();
    ranked.forEach((r, idx) => map.set(r.studentId, idx + 1));
    return map;
  }, [resultsByStudentId]);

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
    setEditingStudent(stu);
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
    const num = Math.max(0, Math.min(maxForPart, parseInt(rawVal, 10) || 0));

    setMarksDraft((prev) => {
      const cur = prev[subj.id] || { written: 0, mcq: 0, oral: 0, total: 0 };
      const next = { ...cur, [part]: num };
      next.total = next.written + next.mcq + next.oral;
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
      await onSaveResult(
        {
          examYear,
          examTitle: `বার্ষিক পরীক্ষা ${examYear}`,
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
                  ? `বার্ষিক পরীক্ষা ${formatNumber(examYear, 'bn')} — বোর্ড ভিত্তিক রেজাল্ট ও মার্কশিট`
                  : `Annual Exam ${examYear} — BMEB Results & Marksheets`}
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
              value={selectedClassId}
              onChange={(e) => setSelectedClassId(e.target.value)}
              className="px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
            >
              {visibleClasses.map((c) => (
                <option key={c.id} value={c.id}>
                  {lang === 'bn' ? c.nameBn : c.nameEn}
                </option>
              ))}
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
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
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
            <p className="text-[11px] text-slate-500">
              {lang === 'bn' ? 'তালিকাভুক্ত শিক্ষার্থী' : 'Students in Class'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-[#092C44] mt-0.5">
              {formatNumber(classStudents.length, lang)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-[11px] text-slate-500">
              {lang === 'bn' ? 'রেজাল্ট এন্ট্রি সম্পন্ন' : 'Evaluated'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-slate-900 mt-0.5">
              {formatNumber(classSummary.evaluated, lang)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-[11px] text-slate-500">
              {lang === 'bn' ? 'উত্তীর্ণ (পাস) / A+' : 'Passed / A+'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-emerald-700 mt-0.5">
              {formatNumber(classSummary.passed, lang)} · A+:{' '}
              {formatNumber(classSummary.aPlus, lang)}
            </p>
          </div>
          <div className="bg-slate-50 border border-slate-200 rounded-lg p-3">
            <p className="text-[11px] text-slate-500">
              {lang === 'bn' ? 'অনুত্তীর্ণ (ফেল)' : 'Failed'}
            </p>
            <p className="font-mono-tabular text-lg font-bold text-red-700 mt-0.5">
              {formatNumber(classSummary.failed, lang)}
            </p>
          </div>
        </div>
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
                  ? 'এই শ্রেণির বার্ষিক পরীক্ষার ফলাফল এখনো প্রকাশিত হয়নি।'
                  : 'Exam results for this class have not been published yet.'
                : lang === 'bn'
                  ? 'বিষয় লোড করার জন্য অ্যাডমিন বা মডারেটরকে অনুরোধ করুন।'
                  : 'Please ask an Admin or Moderator to load subjects for this class.'}
            </p>
          )}
        </section>
      ) : (
        /* Class Tabulation Table */
        <section
          ref={tabulationRef}
          className={`${marksheetStudent ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
        >
          <div className="hidden print-only p-4 border-b border-slate-300 text-center">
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
              <p className="text-[11px] text-slate-500 mt-0.5">
                {readOnlyGuardian
                  ? lang === 'bn'
                    ? 'আপনার সন্তানের পরীক্ষার ফলাফল ও প্রিন্টযোগ্য একাডেমিক মার্কশিট'
                    : 'Your child exam results and printable academic marksheet'
                  : canEditSelectedClass
                    ? lang === 'bn'
                      ? 'আপনি এই শ্রেণির পরীক্ষার নম্বর এন্ট্রি ও সম্পাদনা করতে পারবেন'
                      : 'You have edit permission for this class'
                    : lang === 'bn'
                      ? 'এই শ্রেণি আপনার দায়িত্বে নয় (শুধুমাত্র দেখার অনুমতি)'
                      : 'Read-only view (not in your assigned classes)'}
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
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                    <th className="py-3 pl-5 pr-3">{lang === 'bn' ? 'রোল' : 'Roll'}</th>
                    <th className="py-3 px-3">{lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                    <th className="py-3 px-3 text-right">{lang === 'bn' ? 'প্রাপ্ত নম্বর' : 'Marks'}</th>
                    <th className="py-3 px-3 text-right">GPA</th>
                    <th className="py-3 px-3 text-center">{lang === 'bn' ? 'গ্রেড' : 'Grade'}</th>
                    <th className="py-3 px-3 text-center">{lang === 'bn' ? 'মেধাক্রম' : 'Merit'}</th>
                    <th className="no-print py-3 pl-3 pr-5 text-right">{lang === 'bn' ? 'কার্যক্রম' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {classStudents.map((stu) => {
                    const res = resultsByStudentId.get(stu.id);
                    const merit = meritRankByStudentId.get(stu.id);
                    return (
                      <tr key={stu.id} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-5 pr-3 font-mono-tabular font-bold text-[#092C44]">
                          {formatNumber(stu.classRoll ?? '-', lang)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">
                            {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                          </div>
                          <div className="text-[11px] text-slate-500">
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
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-[#092C44] bg-slate-100 border border-slate-200 rounded hover:bg-slate-200 cursor-pointer"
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
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                              >
                                <FileSpreadsheet className="w-3 h-3" />
                                <span>{lang === 'bn' ? 'মার্কশিট' : 'Marksheet'}</span>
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
              <div className="p-6 max-h-[68vh] overflow-y-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-2 pr-3">{lang === 'bn' ? 'কোড ও বিষয়' : 'Subject'}</th>
                      <th className="py-2 px-2 text-center">{lang === 'bn' ? 'পূর্ণমান' : 'Full'}</th>
                      <th className="py-2 px-2 text-center">{lang === 'bn' ? 'লিখিত / সৃজনশীল' : 'Written/CQ'}</th>
                      <th className="py-2 px-2 text-center">{lang === 'bn' ? 'নৈর্ব্যক্তিক (MCQ)' : 'MCQ'}</th>
                      <th className="py-2 px-2 text-center">{lang === 'bn' ? 'মৌখিক / ব্যব.' : 'Oral/Prac.'}</th>
                      <th className="py-2 px-2 text-right">{lang === 'bn' ? 'মোট' : 'Total'}</th>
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
                            <span className="font-mono-tabular text-[11px] text-slate-400 mr-1.5">
                              [{subj.code}]
                            </span>
                            <span className="font-semibold text-slate-900">
                              {lang === 'bn' ? subj.nameBn : subj.nameEn}
                            </span>
                          </td>
                          <td className="py-2.5 px-2 text-center font-mono-tabular text-slate-500">
                            {formatNumber(subj.fullMarks, lang)}
                          </td>
                          <td className="py-2.5 px-2 text-center">
                            {subj.writtenMarks > 0 ? (
                              <input
                                type="number"
                                min={0}
                                max={subj.writtenMarks}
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
                                type="number"
                                min={0}
                                max={subj.mcqMarks}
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
                                type="number"
                                min={0}
                                max={subj.oralPracticalMarks}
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
                          <td className="py-2.5 px-2 text-right font-mono-tabular font-bold text-slate-900">
                            {formatNumber(entry.total, lang)}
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
                  {lang === 'bn' ? 'অফিসিয়াল নম্বরপত্র' : 'Official Academic Transcript'}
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
                  src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
                  alt="Madrasa Emblem"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 object-contain mx-auto mb-2"
                />
                <h2 className="font-display text-xl font-bold text-[#092C44]">
                  {madrasaNameBn}
                </h2>
                <p className="text-xs text-slate-600">{madrasaNameEn}</p>
                <p className="mt-2 text-sm font-bold text-slate-900 underline underline-offset-4">
                  {examTitle} — নম্বরপত্র (Academic Transcript)
                </p>
                <p className="text-[11px] text-slate-500 mt-1">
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
                    {meritRankByStudentId.get(marksheetStudent.id)
                      ? `মেধাক্রম #${formatNumber(
                          meritRankByStudentId.get(marksheetStudent.id)!,
                          'bn'
                        )}`
                      : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">অভিভাবকের মোবাইল: </span>
                  <span className="font-mono-tabular font-semibold text-slate-800">
                    {marksheetStudent.guardianPhone}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">ঠিকানা: </span>
                  <span className="text-slate-800">
                    {marksheetStudent.address || '—'}
                  </span>
                </div>
              </div>

              <table className="w-full text-left border-collapse text-xs border border-slate-200">
                <thead>
                  <tr className="bg-slate-100 border-b border-slate-200 text-[11px] font-semibold text-slate-700">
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
                <span>চূড়ান্ত জিপিএ (GPA): {marksheetResult.gpa.toFixed(2)}</span>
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
    </div>
  );
}
