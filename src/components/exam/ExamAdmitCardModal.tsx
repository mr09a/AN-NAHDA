// এই ফাইলটি একক বা পুরো শ্রেণির প্রবেশপত্র (Admit Card) প্রিভিউ, সরাসরি PDF ডাউনলোড ও প্রিন্ট মডাল দেখায়।
import type { RefObject } from 'react';
import { ArrowLeft, Download, Printer, X } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { formatNumber } from '../../lib/i18n';
import { exportPrintablePdfFile, triggerSmartPrint } from '../../lib/printDocument';
import type { AcademicClass, ExamSubject, StudentAdmission } from '../../types/madrasa';

interface ExamAdmitCardModalProps {
  lang: 'bn' | 'en';
  admitCardStudents: StudentAdmission[];
  admitSheetRef: RefObject<HTMLDivElement | null>;
  admitScheduleNote: string;
  onChangeScheduleNote: (val: string) => void;
  onClose: () => void;
  readOnlyGuardian: boolean;
  generatingPdf: boolean;
  setGeneratingPdf: (val: boolean) => void;
  madrasaNameBn: string;
  madrasaNameEn: string;
  examTitle: string;
  examYear: string;
  classObj?: AcademicClass;
  selectedClassId: string;
  classSubjects: ExamSubject[];
  todayDateBn: string;
  todayDateEn: string;
  onNotify?: (msg: string) => void;
}

export function ExamAdmitCardModal({
  lang,
  admitCardStudents,
  admitSheetRef,
  admitScheduleNote,
  onChangeScheduleNote,
  onClose,
  readOnlyGuardian,
  generatingPdf,
  setGeneratingPdf,
  madrasaNameBn,
  madrasaNameEn,
  examTitle,
  examYear,
  classObj,
  selectedClassId,
  classSubjects,
  todayDateBn,
  todayDateEn,
  onNotify,
}: ExamAdmitCardModalProps) {
  const docTitle =
    admitCardStudents.length === 1
      ? `AdmitCard_${admitCardStudents[0].nameBn}_${examYear}`
      : `AdmitCards_${classObj?.nameBn || selectedClassId}_${examYear}`;

  return (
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
              onClick={onClose}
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
                onChange={(e) => onChangeScheduleNote(e.target.value)}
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
                      docTitle,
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
                  title: docTitle,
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
              onClick={onClose}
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
                    {lang === 'bn' ? 'প্রবেশপত্র · ADMIT CARD' : 'ADMIT CARD'}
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
                  {lang === 'bn' ? `ইস্যু: ${todayDateBn}` : `Issued: ${todayDateEn}`}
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
  );
}
