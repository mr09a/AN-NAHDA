// এই ফাইলটি রেজাল্ট পেজের 'ট্রান্সক্রিপ্ট' ট্যাব পরিচালনা করে: শ্রেণি ও শিক্ষার্থী বাছাই করে ডাউনলোডের আগেই পুরো A4 মার্কশীট প্রিভিউ, সরাসরি PDF ডাউনলোড ও প্রিন্ট দেখায়।
import type { ReactNode, RefObject } from 'react';
import { Download, Eye, FileSpreadsheet, Printer } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import { exportPrintablePdfFile, triggerSmartPrint } from '../../lib/printDocument';
import { EXAM_TERMS } from '../../lib/reportCard';
import type {
  DetailedMarksheetItem,
  MarksheetBatchBundle,
} from '../../lib/v2/marksheetDocument';
import type {
  AcademicClass,
  ExamResult,
  ExamTerm,
  StudentAdmission,
} from '../../types/madrasa';

interface ExamTranscriptSectionProps {
  lang: 'bn' | 'en';
  examYear: string;
  selectedTerm: ExamTerm;
  yearOptions: string[];
  onChangeYear: (year: string) => void;
  onChangeTerm: (term: ExamTerm) => void;
  visibleClasses: AcademicClass[];
  selectedClassId: string;
  classObj?: AcademicClass;
  students: StudentAdmission[];
  transcriptCandidateStudents: StudentAdmission[];
  resultsByStudentId: Map<string, ExamResult>;
  readOnlyGuardian: boolean;
  transcriptViewAll: boolean;
  transcriptStudentId: string | null;
  onSelectClass: (classId: string) => void;
  onSelectStudent: (studentId: string) => void;
  onSelectAllStudents: () => void;
  inlineTranscriptBundle: MarksheetBatchBundle | null;
  inlineMarksheetRef: RefObject<HTMLDivElement | null>;
  generatingPdf: boolean;
  setGeneratingPdf: (val: boolean) => void;
  pdfProgressText: string;
  setPdfProgressText: (val: string) => void;
  onOpenFullscreen: () => void;
  renderMarksheetArticle: (item: DetailedMarksheetItem) => ReactNode;
  onNotify?: (msg: string) => void;
}

export function ExamTranscriptSection({
  lang,
  examYear,
  selectedTerm,
  yearOptions,
  onChangeYear,
  onChangeTerm,
  visibleClasses,
  selectedClassId,
  classObj,
  students,
  transcriptCandidateStudents,
  resultsByStudentId,
  readOnlyGuardian,
  transcriptViewAll,
  transcriptStudentId,
  onSelectClass,
  onSelectStudent,
  onSelectAllStudents,
  inlineTranscriptBundle,
  inlineMarksheetRef,
  generatingPdf,
  setGeneratingPdf,
  pdfProgressText,
  setPdfProgressText,
  onOpenFullscreen,
  renderMarksheetArticle,
  onNotify,
}: ExamTranscriptSectionProps) {
  return (
    <section className="space-y-4">
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-[#136F46]" />
              <span>
                {lang === 'bn'
                  ? 'একাডেমিক ট্রান্সক্রিপ্ট / মার্কশীট'
                  : 'Academic Transcripts / Mark Sheets'}
              </span>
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
              onChange={(e) => onChangeYear(e.target.value)}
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
              onChange={(e) => onChangeTerm(e.target.value as ExamTerm)}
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
                  onClick={() => onSelectClass(cls.id)}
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
                {lang === 'bn'
                  ? '২. শিক্ষার্থী বাছাই করুন (সাথে সাথে নিচে দেখা যাবে):'
                  : '2. Select Student (live preview below):'}
              </label>
              <select
                value={transcriptViewAll ? '__all__' : transcriptStudentId || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === '__all__') onSelectAllStudents();
                  else onSelectStudent(val);
                }}
                className="w-full max-w-md min-h-[40px] px-3 py-2 text-xs font-semibold bg-white border border-slate-300 rounded-lg text-[#092C44]"
              >
                {transcriptCandidateStudents.map((stu) => {
                  const hasRes = resultsByStudentId.has(stu.id);
                  return (
                    <option key={stu.id} value={stu.id}>
                      {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                      {formatNumber(stu.classRoll ?? '—', lang)} —{' '}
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
                    const isSingle =
                      !transcriptViewAll && inlineTranscriptBundle.items.length === 1;
                    const single = inlineTranscriptBundle.items[0];
                    const rollTag =
                      single?.student.classRoll !== undefined &&
                      single?.student.classRoll !== null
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
                  onClick={() =>
                    triggerSmartPrint({
                      targetElement: inlineMarksheetRef.current,
                      title: `${classObj?.nameEn || classObj?.nameBn || selectedClassId}_Mark_Sheet_${examYear}`,
                      lang,
                      onNotify,
                    })
                  }
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-4 h-4" />
                  <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenFullscreen}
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
          <div ref={inlineMarksheetRef} className="mx-auto max-w-[794px] space-y-6">
            {inlineTranscriptBundle?.items.map((item) => renderMarksheetArticle(item))}
          </div>
        </div>
      )}
    </section>
  );
}
