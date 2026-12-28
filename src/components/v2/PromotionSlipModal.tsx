// এই ফাইলটি একক বা একাধিক উত্তীর্ণ শিক্ষার্থীর সরকারি প্রমোশন স্লিপ ও অভিনন্দন নোটিশ প্রিভিউ, QR ভেরিফিকেশন ও প্রিন্ট মডাল দেখায়।
import { useEffect, useState, type RefObject } from 'react';
import { ArrowLeft, Award, Check, Download, Printer, X } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { useBackLayer } from '../../lib/backNavigation';
import { normalizeAcademicYear } from '../../lib/enrollmentHistory';
import { formatNumber } from '../../lib/i18n';
import { exportPrintablePdfFile, triggerSmartPrint } from '../../lib/printDocument';
import { generateQrDataUrl } from '../../lib/v2/qrVerify';
import { findPriorAnnualResultForPromotedStudent } from '../../lib/promotionLifecycle';
import type { AcademicClass, ExamResult, LangMode, StudentAdmission } from '../../types/madrasa';

interface PromotionSlipModalProps {
  lang: LangMode;
  students: StudentAdmission[];
  slipSheetRef: RefObject<HTMLDivElement | null>;
  onClose: () => void;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear?: string;
  classes: AcademicClass[];
  examResults: ExamResult[];
  generatingPdf: boolean;
  setGeneratingPdf: (val: boolean) => void;
  onNotify?: (msg: string) => void;
}

export function PromotionSlipModal({
  lang,
  students,
  slipSheetRef,
  onClose,
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  classes,
  examResults,
  generatingPdf,
  setGeneratingPdf,
  onNotify,
}: PromotionSlipModalProps) {
  const bn = lang === 'bn';
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const fallbackYear = normalizeAcademicYear(academicYear);
  const resolveTargetYear = (stu: StudentAdmission) =>
    normalizeAcademicYear(stu.promotedToYear || stu.academicYear || fallbackYear);
  const docTitle =
    students.length === 1
      ? `PromotionSlip_${students[0].nameBn}_${resolveTargetYear(students[0])}`
      : `PromotionSlips_Batch_${students.length}`;

  useBackLayer(true, 'promotion-slip-modal', onClose);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const [qrMap, setQrMap] = useState<Map<string, string>>(new Map());
  const [qrFailed, setQrFailed] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    setQrFailed(false);
    void (async () => {
      const nextMap = new Map<string, string>();
      try {
        for (const stu of students) {
          const targetYear = normalizeAcademicYear(stu.promotedToYear || stu.academicYear || fallbackYear);
          const url = await generateQrDataUrl(
            `PROMO:${stu.id}:${targetYear}:${stu.classId}:${stu.classRoll || 1}`,
            200
          );
          if (url) nextMap.set(stu.id, url);
        }
        if (active) setQrMap(nextMap);
      } catch {
        if (active) setQrFailed(true);
      }
    })();
    return () => {
      active = false;
    };
  }, [students, fallbackYear]);

  return (
    <div
      className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={slipSheetRef}
        className="print-modal-sheet bg-white border-2 border-[#092C44] rounded-2xl w-full max-w-3xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-1 sm:my-6 animate-modal-pop"
      >
        <div className="no-print sticky top-0 z-20 px-3 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{bn ? 'পেছনে' : 'Back'}</span>
            </button>
            <span className="text-xs font-bold text-[#092C44] truncate">
              {bn
                ? `উত্তীর্ণ স্লিপ ও অভিনন্দন সনদ (${formatNumber(students.length, lang)} জন)`
                : `Official Promotion Slip (${students.length})`}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={generatingPdf}
              onClick={() => {
                void (async () => {
                  setGeneratingPdf(true);
                  try {
                    await exportPrintablePdfFile(
                      slipSheetRef.current,
                      docTitle,
                      lang,
                      onNotify
                    );
                  } finally {
                    setGeneratingPdf(false);
                  }
                })();
              }}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] border border-[#136F46] rounded-lg hover:bg-[#0f5838] disabled:opacity-60 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{bn ? 'PDF ডাউনলোড' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerSmartPrint({
                  targetElement: slipSheetRef.current,
                  title: docTitle,
                  lang,
                  onNotify,
                })
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{bn ? 'প্রিন্ট' : 'Print'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-8 space-y-6 overflow-y-auto flex-1 bg-slate-50/40 print:bg-white print:p-0">
          {students.map((stu) => {
            const fromCls = stu.promotedFromClassId ? classMap.get(stu.promotedFromClassId) : undefined;
            const toCls = classMap.get(stu.classId);
            const targetYear = resolveTargetYear(stu);
            const priorResult = findPriorAnnualResultForPromotedStudent(stu, examResults);
            const qrUrl = qrMap.get(stu.id);

            return (
              <article
                key={stu.id}
                className="bg-white border-2 border-[#092C44] rounded-2xl p-5 sm:p-7 space-y-5 shadow-xs print:shadow-none break-inside-avoid [&:nth-child(2n)]:break-after-page"
              >
                <div className="h-1.5 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] rounded-full" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={getAssetUrl('assets/madrasa-logo.png')}
                      alt={madrasaNameBn}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 sm:w-16 sm:h-16 object-contain shrink-0"
                    />
                    <div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-[#092C44]">
                        {madrasaNameBn}
                      </h3>
                      <p className="text-xs text-slate-600">{madrasaNameEn}</p>
                      <p className="text-xs font-bold text-[#136F46] mt-0.5">
                        {bn ? `বার্ষিক শ্রেণি উত্তীর্ণ স্লিপ · শিক্ষাবর্ষ ${formatNumber(targetYear, lang)}` : `Official Promotion Slip · Session ${targetYear}`}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2 shrink-0">
                    {qrUrl ? (
                      <img src={qrUrl} alt="QR" className="w-12 h-12 object-contain shrink-0" />
                    ) : (
                      <div className="w-12 h-12 rounded-lg border border-dashed border-emerald-300 bg-white flex items-center justify-center text-[9px] font-bold text-emerald-700 text-center shrink-0">
                        {qrFailed ? (bn ? 'QR ব্যর্থ' : 'No QR') : (bn ? 'QR...' : '...')}
                      </div>
                    )}
                    <div className="text-[11px] font-mono-tabular text-emerald-950">
                      <p className="font-bold">{bn ? 'অনুমোদিত ও যাচাইকৃত' : 'Verified Promotion'}</p>
                      <p className="text-slate-600">ID: {stu.id.slice(-8).toUpperCase()}</p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#F6F8FA] border border-slate-200 rounded-xl p-4 text-xs">
                  <div className="sm:col-span-2 space-y-2">
                    <div>
                      <span className="text-slate-500">{bn ? 'শিক্ষার্থীর নাম: ' : 'Student Name: '}</span>
                      <span className="font-bold text-slate-900 text-sm">
                        {stu.nameBn}
                        {stu.nameEn ? ` (${stu.nameEn})` : ''}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200">
                      <div className="bg-white border border-slate-200 rounded-lg p-2.5">
                        <p className="text-[11px] text-slate-500 font-semibold">{bn ? 'পূর্বের শ্রেণি ও রোল' : 'Previous Class & Roll'}</p>
                        <p className="font-bold text-[#092C44] mt-0.5">
                          {fromCls ? (bn ? fromCls.nameBn : fromCls.nameEn) : stu.promotedFromClassId || '—'}
                          {' · '}
                          {bn ? 'রোল' : 'Roll'} {formatNumber(stu.promotedFromRoll ?? '-', lang)}
                        </p>
                      </div>
                      <div className="bg-emerald-50/80 border border-emerald-300 rounded-lg p-2.5">
                        <p className="text-[11px] text-[#136F46] font-bold">{bn ? 'উত্তীর্ণ শ্রেণি ও নতুন রোল' : 'New Class & Roll'}</p>
                        <p className="font-bold text-[#136F46] text-sm mt-0.5">
                          {toCls ? (bn ? toCls.nameBn : toCls.nameEn) : stu.classId}
                          {' · '}
                          {bn ? 'রোল' : 'Roll'} {formatNumber(stu.classRoll ?? '-', lang)}
                        </p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-x-4 gap-y-1 pt-0.5 text-slate-700">
                      {stu.fatherName && (
                        <span>
                          <span className="text-slate-500">{bn ? 'পিতা:' : 'Father:'}</span> {stu.fatherName}
                        </span>
                      )}
                      {stu.guardianPhone && (
                        <span className="font-mono-tabular">
                          <span className="text-slate-500">{bn ? 'মোবাইল:' : 'Phone:'}</span> {stu.guardianPhone}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-center justify-center gap-1 bg-white border border-amber-300 rounded-xl p-3 text-center">
                    <span className="text-xs font-semibold text-slate-500">{bn ? 'নতুন শিক্ষাবর্ষের রোল' : 'New Session Roll'}</span>
                    <span className="font-mono-tabular text-3xl font-extrabold text-[#092C44]">
                      {formatNumber(stu.classRoll ?? '-', lang)}
                    </span>
                    <span className="text-[10px] text-emerald-800 font-bold bg-emerald-50 px-2 py-0.5 rounded-full mt-1">
                      {bn ? 'উত্তীর্ণ শিক্ষার্থী' : 'Promoted'}
                    </span>
                  </div>
                </div>

                {priorResult && (
                  <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#136F46] shrink-0" />
                      <div>
                        <p className="font-bold text-[#092C44]">
                          {bn
                            ? `${formatNumber(priorResult.examYear, lang)} বার্ষিক পরীক্ষার ফলাফল:`
                            : `Annual Exam Result (${priorResult.examYear}):`}
                        </p>
                        <p className="text-slate-700 font-medium">
                          {bn ? 'গ্রেড:' : 'Grade:'} <span className="font-bold text-[#136F46]">{priorResult.letterGrade}</span> (GPA {priorResult.gpa.toFixed(2)})
                          {priorResult.meritPosition ? ` · ${bn ? 'মেধাক্রম:' : 'Merit:'} #${formatNumber(priorResult.meritPosition, lang)}` : ''}
                          {' · '}
                          {bn ? 'মোট নম্বর:' : 'Total:'} {formatNumber(priorResult.totalObtained, lang)}/{formatNumber(priorResult.totalFullMarks, lang)}
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 font-bold text-[#136F46] bg-white border border-emerald-300 px-2.5 py-1 rounded-lg">
                      <Check className="w-3.5 h-3.5" />
                      <span>{bn ? 'সফলভাবে উত্তীর্ণ' : 'Passed & Promoted'}</span>
                    </span>
                  </div>
                )}

                <div className="bg-sky-50 border border-sky-200 rounded-xl px-4 py-3 text-xs text-sky-950 space-y-1">
                  <p className="font-bold">
                    {bn ? 'নতুন শিক্ষাবর্ষের হিসাব নীতি (৳০ থেকে শুরু):' : 'New Year Accounting Policy:'}
                  </p>
                  <p className="text-slate-700">
                    {bn
                      ? `প্রোমোশনের পর পূর্ববর্তী শিক্ষাবর্ষের কোনো বকেয়া টাকা ${formatNumber(targetYear, lang)} শিক্ষাবর্ষের চলতি হিসাবে যুক্ত হয়নি। পূর্বের বকেয়া আলাদা থাকবে এবং নতুন বছরে নতুন হিসাব ৳০ থেকে শুরু হয়েছে।`
                      : `Prior-year dues remain separate and are not carried forward into ${targetYear}. New academic year billing starts from ৳0.`}
                  </p>
                </div>

                <div className="pt-10 flex items-center justify-between gap-6 text-xs text-slate-700">
                  <div className="border-t border-slate-400 pt-1.5 px-4 text-center">
                    {bn ? 'শ্রেণি শিক্ষক / সহকারী' : 'Class Teacher'}
                  </div>
                  <div className="border-t border-slate-400 pt-1.5 px-4 text-center font-semibold text-[#092C44]">
                    {bn ? 'প্রধান শিক্ষক / অধ্যক্ষ (সিল ও স্বাক্ষর)' : 'Head Teacher / Principal'}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </div>
  );
}
