// এই ফাইলটি শ্রেণি অনুযায়ী মেধা তালিকা প্রদর্শন ও সরাসরি PDF ডাউনলোড বিভাগ পরিচালনা করে।
import { useEffect, useMemo, useRef, useState } from 'react';
import { Award, Download } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { getGradeFromGpa, getGradeFromPercentage } from '../../lib/curriculum';
import { formatNumber } from '../../lib/i18n';
import { exportPrintablePdfFile } from '../../lib/printDocument';
import { EXAM_TERMS, effectivePassMarks } from '../../lib/reportCard';
import type {
  AcademicClass,
  ExamResult,
  ExamSubject,
  ExamTerm,
  LangMode,
  StudentAdmission,
} from '../../types/madrasa';

export interface ExamMeritListSectionProps {
  lang: LangMode;
  madrasaNameBn: string;
  madrasaNameEn: string;
  examYear: string;
  selectedTerm: ExamTerm;
  yearOptions: string[];
  onChangeYear: (year: string) => void;
  onChangeTerm: (term: ExamTerm) => void;
  visibleClasses: AcademicClass[];
  selectedClassId: string;
  classObj?: AcademicClass;
  examTitle: string;
  issueDateBn: string;
  issueDateEn: string;
  classStudents: StudentAdmission[];
  configuredSubjects: ExamSubject[];
  resultsByStudentId: Map<string, ExamResult>;
  onSelectClass: (classId: string) => void;
  onNotify?: (msg: string) => void;
}

/**
 * Returns ONLY explicitly configured full marks from subject setup
 * (fullMarks or sum of written + mcq + oral/practical). Never guesses 100/150.
 */
function configuredFullMarks(subject: ExamSubject): number {
  const full = Number(subject.fullMarks);
  if (Number.isFinite(full) && full > 0) return full;
  const parts =
    Math.max(0, Number(subject.writtenMarks) || 0) +
    Math.max(0, Number(subject.mcqMarks) || 0) +
    Math.max(0, Number(subject.oralPracticalMarks) || 0);
  return parts > 0 ? parts : 0;
}

interface ComputedMeritRow {
  student: StudentAdmission;
  rank: number | null;
  enteredCount: number;
  totalSubjects: number;
  missingSubjectNames: string[];
  obtainedTotal: number;
  enteredFullMarks: number;
  configuredTotalFullMarks: number;
  percent: number;
  gpa: number | null;
  letterGrade: string;
  resultStatus: 'passed' | 'failed' | 'incomplete' | 'no_marks';
  isComplete: boolean;
}

export function ExamMeritListSection({
  lang,
  madrasaNameBn,
  madrasaNameEn,
  examYear,
  selectedTerm,
  yearOptions,
  onChangeYear,
  onChangeTerm,
  visibleClasses,
  selectedClassId,
  classObj,
  examTitle,
  issueDateBn,
  issueDateEn,
  classStudents,
  configuredSubjects,
  resultsByStudentId,
  onSelectClass,
  onNotify,
}: ExamMeritListSectionProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const [downloading, setDownloading] = useState(false);
  const [visibleMeritCount, setVisibleMeritCount] = useState(40);

  useEffect(() => {
    setVisibleMeritCount(40);
  }, [selectedClassId, examYear, selectedTerm]);

  const bn = lang === 'bn';
  const sortedSubjects = useMemo(
    () => [...configuredSubjects].sort((a, b) => a.order - b.order),
    [configuredSubjects]
  );

  const hasUnconfiguredFullMarks = useMemo(
    () => sortedSubjects.some((s) => configuredFullMarks(s) <= 0),
    [sortedSubjects]
  );

  const configuredTotalFull = useMemo(
    () => sortedSubjects.reduce((sum, s) => sum + configuredFullMarks(s), 0),
    [sortedSubjects]
  );

  const meritRows = useMemo<ComputedMeritRow[]>(() => {
    const raw: ComputedMeritRow[] = classStudents.map((student) => {
      const res = resultsByStudentId.get(student.id);
      const marks = res?.marksBySubject || {};

      let enteredCount = 0;
      let obtainedTotal = 0;
      let enteredFullMarks = 0;
      let failedCompulsory = 0;
      let compulsoryCount = 0;
      let compulsoryGpaSum = 0;
      let optionalBonus = 0;
      const hasCompulsory = sortedSubjects.some((s) => !s.isOptional);
      const missingSubjectNames: string[] = [];

      for (const subj of sortedSubjects) {
        const entry = marks[subj.id];
        const full = configuredFullMarks(subj);
        if (!entry) {
          missingSubjectNames.push(bn ? subj.nameBn : subj.nameEn || subj.nameBn);
          continue;
        }
        enteredCount += 1;
        const rawVal = Number(entry.total) || 0;
        const total = full > 0 ? Math.max(0, Math.min(full, rawVal)) : Math.max(0, rawVal);
        obtainedTotal += total;
        enteredFullMarks += full;

        const pass = full > 0 ? effectivePassMarks(full, subj.passMarks) : 0;
        const pct = full > 0 ? Math.round((total / full) * 1000) / 10 : 0;
        const passedSubj = full > 0 ? total >= pass : true;
        const g = passedSubj ? getGradeFromPercentage(pct) : { grade: 'F', gpa: 0 };

        if (!hasCompulsory || !subj.isOptional) {
          compulsoryCount += 1;
          compulsoryGpaSum += g.gpa;
          if (!passedSubj) failedCompulsory += 1;
        } else if (passedSubj && g.gpa > 2.0) {
          optionalBonus += g.gpa - 2.0;
        }
      }

      const isComplete = sortedSubjects.length > 0 && enteredCount === sortedSubjects.length;
      const percent =
        enteredFullMarks > 0 ? Math.round((obtainedTotal / enteredFullMarks) * 1000) / 10 : 0;

      if (enteredCount === 0) {
        return {
          student,
          rank: null,
          enteredCount,
          totalSubjects: sortedSubjects.length,
          missingSubjectNames,
          obtainedTotal: 0,
          enteredFullMarks: 0,
          configuredTotalFullMarks: configuredTotalFull,
          percent: 0,
          gpa: null,
          letterGrade: '—',
          resultStatus: 'no_marks',
          isComplete: false,
        };
      }

      const passed = failedCompulsory === 0;
      const gpa =
        enteredFullMarks > 0 && compulsoryCount > 0
          ? passed
            ? Math.round(Math.min(5.0, (compulsoryGpaSum + optionalBonus) / compulsoryCount) * 100) / 100
            : 0
          : null;
      const letterGrade =
        gpa !== null ? getGradeFromGpa(gpa, passed) : '—';

      return {
        student,
        rank: null,
        enteredCount,
        totalSubjects: sortedSubjects.length,
        missingSubjectNames,
        obtainedTotal,
        enteredFullMarks,
        configuredTotalFullMarks: configuredTotalFull,
        percent,
        gpa,
        letterGrade,
        resultStatus: isComplete ? (passed ? 'passed' : 'failed') : 'incomplete',
        isComplete,
      };
    });

    // Rank all students with at least one entered subject (even partial results):
    // primary by obtainedTotal desc, secondary by percent desc, tie keeps shared rank.
    const rankable = raw
      .filter((r) => r.enteredCount > 0)
      .sort((a, b) => {
        if (b.obtainedTotal !== a.obtainedTotal) return b.obtainedTotal - a.obtainedTotal;
        if (b.percent !== a.percent) return b.percent - a.percent;
        return (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999);
      });

    rankable.forEach((row, idx) => {
      if (idx === 0) {
        row.rank = 1;
        return;
      }
      const prev = rankable[idx - 1];
      if (prev.obtainedTotal === row.obtainedTotal && prev.percent === row.percent) {
        row.rank = prev.rank;
      } else {
        row.rank = idx + 1;
      }
    });

    const unranked = raw
      .filter((r) => r.enteredCount === 0)
      .sort((a, b) => (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999));

    return [...rankable, ...unranked];
  }, [classStudents, resultsByStudentId, sortedSubjects, configuredTotalFull, bn]);

  const rankedCount = meritRows.filter((r) => r.rank !== null).length;
  const partialCount = meritRows.filter((r) => r.resultStatus === 'incomplete').length;
  const classLabel = bn ? classObj?.nameBn || selectedClassId : classObj?.nameEn || classObj?.nameBn || selectedClassId;

  const handleDownloadPdf = async () => {
    if (!sheetRef.current || meritRows.length === 0) {
      onNotify?.(
        bn
          ? 'মেধা তালিকা তৈরির মতো কোনো শিক্ষার্থী নেই'
          : 'No students available for the merit list PDF'
      );
      return;
    }
    setDownloading(true);
    // Allow React to mount all merit rows into the sheet before offscreen PDF capture
    await new Promise<void>((r) => setTimeout(r, 30));
    try {
      await exportPrintablePdfFile(
        sheetRef.current,
        `${classObj?.nameEn || classObj?.nameBn || selectedClassId}_Merit_List_${examYear}`,
        lang,
        onNotify
      );
    } finally {
      setDownloading(false);
    }
  };

  const renderedMeritRows = useMemo(
    () => (downloading ? meritRows : meritRows.slice(0, visibleMeritCount)),
    [downloading, meritRows, visibleMeritCount]
  );

  return (
    <section className="space-y-4">
      {/* Controls bar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
              <Award className="w-4 h-4 text-[#B48327]" />
              <span>{bn ? 'শ্রেণি অনুযায়ী মেধা তালিকা' : 'Class-wise Merit List'}</span>
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              {bn
                ? 'সব বিষয়ের নম্বর না এলেও যত বিষয়ের নম্বর আছে তার ভিত্তিতে ক্রম তৈরি হয়; বাকি বিষয় লাল লেখায় "বাকি" দেখায়।'
                : 'Ranks are calculated from entered subjects even before all marks are in; missing subjects are marked in red as বাকি.'}
            </p>
          </div>
          <button
            type="button"
            disabled={downloading || meritRows.length === 0}
            onClick={() => void handleDownloadPdf()}
            className="min-h-[42px] inline-flex items-center gap-1.5 px-4 py-2 text-xs sm:text-sm font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0f5838] disabled:opacity-60 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" />
            <span>
              {downloading
                ? bn
                  ? 'PDF তৈরি হচ্ছে...'
                  : 'Creating PDF...'
                : bn
                  ? 'মেধা তালিকা PDF ডাউনলোড'
                  : 'Download Merit List PDF'}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedClassId}
            onChange={(e) => onSelectClass(e.target.value)}
            aria-label={bn ? 'শ্রেণি নির্বাচন' : 'Select class'}
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
          >
            {visibleClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {bn ? c.nameBn : c.nameEn}
              </option>
            ))}
          </select>

          <select
            value={examYear}
            onChange={(e) => onChangeYear(e.target.value)}
            aria-label={bn ? 'শিক্ষাবর্ষ' : 'Academic year'}
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
          >
            {yearOptions.map((y) => (
              <option key={y} value={y}>
                {bn ? formatNumber(y, 'bn') : y}
              </option>
            ))}
          </select>

          <select
            value={selectedTerm}
            onChange={(e) => onChangeTerm(e.target.value as ExamTerm)}
            aria-label={bn ? 'পরীক্ষার ধরন' : 'Exam term'}
            className="min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
          >
            {EXAM_TERMS.map((t) => (
              <option key={t.key} value={t.key}>
                {bn ? `${t.bn} পরীক্ষা` : `${t.en} Exam`}
              </option>
            ))}
          </select>

          <div className="text-xs font-medium text-slate-600 ml-auto">
            {bn
              ? `ক্রমভুক্ত: ${formatNumber(rankedCount, 'bn')}/${formatNumber(meritRows.length, 'bn')} জন${
                  partialCount > 0 ? ` · আংশিক: ${formatNumber(partialCount, 'bn')} জন` : ''
                }`
              : `Ranked: ${rankedCount}/${meritRows.length}${
                  partialCount > 0 ? ` · Partial: ${partialCount}` : ''
                }`}
          </div>
        </div>

        {(sortedSubjects.length === 0 || hasUnconfiguredFullMarks) && (
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950">
            {sortedSubjects.length === 0
              ? bn
                ? 'এই শ্রেণির বিষয় ও পূর্ণমান এখনো সেটআপ করা হয়নি। আন্দাজে ১০০/১৫০ ধরা হয়নি — বিষয় সেটিংস থেকে পূর্ণমান নির্ধারণ করুন।'
                : 'Subjects and full marks are not configured for this class yet. No guessed 100/150 is used.'
              : bn
                ? 'কিছু বিষয়ের পূর্ণমান সেটআপ করা নেই — সেগুলোতে আন্দাজে ১০০/১৫০ ধরা হয়নি।'
                : 'Some subjects have no configured full marks — no guessed 100/150 is used.'}
          </div>
        )}
      </div>

      {/* Printable / PDF stage */}
      <div
        ref={sheetRef}
        className="print-clean-container bg-white border-2 border-[#092C44] rounded-xl overflow-hidden p-3 sm:p-5 space-y-3"
      >
        <div className="flex items-center justify-between gap-3 border-b-2 border-[#092C44] pb-3">
          <img
            src={getAssetUrl('assets/madrasa-logo.png')}
            alt={madrasaNameBn}
            decoding="async"
            referrerPolicy="no-referrer"
            className="w-12 h-12 sm:w-14 sm:h-14 object-contain shrink-0"
          />
          <div className="flex-1 min-w-0 text-center">
            <h3 className="text-sm sm:text-lg font-bold text-[#092C44] leading-tight">
              {bn ? madrasaNameBn : madrasaNameEn}
            </h3>
            <p className="text-[11px] sm:text-xs font-semibold text-[#136F46]">
              {examTitle} — {classLabel} · {bn ? 'মেধা তালিকা' : 'Merit List'}
            </p>
            <p className="text-[10px] sm:text-[11px] text-slate-600">
              {bn ? `তারিখ: ${issueDateBn}` : `Date: ${issueDateEn}`}
              {configuredTotalFull > 0
                ? bn
                  ? ` · মোট পূর্ণমান: ${formatNumber(configuredTotalFull, 'bn')}`
                  : ` · Configured Total Full Marks: ${configuredTotalFull}`
                : ''}
            </p>
          </div>
          <div className="w-12 sm:w-14 shrink-0" aria-hidden="true" />
        </div>

        {meritRows.length === 0 ? (
          <p className="py-8 text-center text-xs text-slate-500">
            {bn ? 'এই শ্রেণিতে কোনো শিক্ষার্থী নেই।' : 'No students found in this class.'}
          </p>
        ) : (
          <table className="w-full table-fixed border-collapse border border-slate-500 text-[9px] sm:text-xs leading-tight">
            <thead>
              <tr className="bg-slate-100 text-[#092C44] font-bold">
                <th className="w-[10%] border border-slate-500 px-1 py-1.5 text-center">
                  {bn ? 'ক্রম' : 'Rank'}
                </th>
                <th className="w-[30%] border border-slate-500 px-1.5 py-1.5 text-left">
                  {bn ? 'শিক্ষার্থীর নাম' : 'Name'}
                </th>
                <th className="w-[9%] border border-slate-500 px-1 py-1.5 text-center">
                  {bn ? 'রোল' : 'Roll'}
                </th>
                <th className="w-[17%] border border-slate-500 px-1 py-1.5 text-center">
                  {bn ? 'মোট নম্বর' : 'Total'}
                </th>
                <th className="w-[12%] border border-slate-500 px-1 py-1.5 text-center">
                  GPA
                </th>
                <th className="w-[22%] border border-slate-500 px-1 py-1.5 text-center">
                  {bn ? 'ফল / বাকি' : 'Result'}
                </th>
              </tr>
            </thead>
            <tbody>
              {renderedMeritRows.map((row) => (
                <tr
                  key={row.student.id}
                  className={
                    row.resultStatus === 'failed'
                      ? 'bg-red-50/60'
                      : row.resultStatus === 'incomplete'
                        ? 'bg-amber-50/40'
                        : row.resultStatus === 'no_marks'
                          ? 'bg-slate-50/60 text-slate-500'
                          : ''
                  }
                >
                  <td className="border border-slate-400 px-1 py-1.5 text-center font-bold text-[#092C44] tabular-nums">
                    {row.rank !== null ? `#${formatNumber(row.rank, lang)}` : '—'}
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1.5 font-semibold text-slate-900 break-words">
                    {bn ? row.student.nameBn : row.student.nameEn || row.student.nameBn}
                  </td>
                  <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums">
                    {formatNumber(row.student.classRoll ?? '—', lang)}
                  </td>
                  <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums font-semibold text-[#092C44]">
                    {row.enteredCount > 0 ? (
                      <>
                        {formatNumber(row.obtainedTotal, lang)}
                        {row.enteredFullMarks > 0 && (
                          <span className="text-slate-500 font-normal">
                            /{formatNumber(row.enteredFullMarks, lang)}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="text-red-600 font-bold">{bn ? 'বাকি' : 'বাকি'}</span>
                    )}
                  </td>
                  <td className="border border-slate-400 px-1 py-1.5 text-center tabular-nums font-bold">
                    {row.gpa !== null ? (
                      <>
                        {row.gpa.toFixed(2)}
                        {row.letterGrade !== '—' && (
                          <span className="block text-[8px] sm:text-[10px] font-semibold text-slate-600">
                            ({row.letterGrade})
                          </span>
                        )}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="border border-slate-400 px-1 py-1.5 text-center break-words">
                    {row.resultStatus === 'passed' ? (
                      <span className="font-bold text-[#136F46]">
                        {bn ? 'উত্তীর্ণ' : 'Passed'}
                      </span>
                    ) : row.resultStatus === 'failed' ? (
                      <span className="font-bold text-red-700">
                        {bn ? 'অনুত্তীর্ণ' : 'Failed'}
                      </span>
                    ) : (
                      <div className="space-y-0.5">
                        <span className="font-bold text-red-600">
                          বাকি ({formatNumber(row.missingSubjectNames.length, lang)})
                        </span>
                        {row.missingSubjectNames.length > 0 && (
                          <span className="block text-[8px] sm:text-[10px] text-red-600 leading-snug">
                            {row.missingSubjectNames.join(', ')}
                          </span>
                        )}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <div className="pt-6 grid grid-cols-2 gap-8 text-center text-[10px] sm:text-xs text-slate-800">
          <div className="border-t border-slate-700 pt-1 font-bold">
            Class Teacher
          </div>
          <div className="border-t border-slate-700 pt-1 font-bold text-[#092C44]">
            Principal
          </div>
        </div>
      </div>

      {!downloading && renderedMeritRows.length < meritRows.length && (
        <div className="no-print flex flex-wrap items-center justify-center gap-2 pt-1">
          <button
            type="button"
            onClick={() => setVisibleMeritCount((c) => c + 40)}
            className="min-h-[38px] px-4 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
          >
            {bn
              ? `আরও ৪০ জন দেখুন (${formatNumber(renderedMeritRows.length, 'bn')}/${formatNumber(meritRows.length, 'bn')})`
              : `Load 40 more (${renderedMeritRows.length}/${meritRows.length})`}
          </button>
          <button
            type="button"
            onClick={() => setVisibleMeritCount(meritRows.length)}
            className="min-h-[38px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
          >
            {bn
              ? `সব ${formatNumber(meritRows.length, 'bn')} জন দেখুন`
              : `Show all ${meritRows.length}`}
          </button>
        </div>
      )}
    </section>
  );
}
