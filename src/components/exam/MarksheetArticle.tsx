// এই ফাইলটি একজন শিক্ষার্থীর পূর্ণাঙ্গ A4 অফিসিয়াল মার্কশীট (রঙিন জলছাপ, QR ও যাচাই লিংক, গ্রেড তালিকা, বিষয় তালিকা, মেধাক্রম ও ৩টি স্বাক্ষরসহ) রেন্ডার করে।
import { getAssetUrl } from '../../lib/appVersion';
import { formatNumber } from '../../lib/i18n';
import {
  MADRASAH_GRADING_SCALE,
  type DetailedMarksheetItem,
} from '../../lib/v2/marksheetDocument';

export interface MarksheetArticleProps {
  item: DetailedMarksheetItem;
  qrSrc?: string;
  madrasaNameEn: string;
  madrasaNameBn: string;
  marksheetExamTitleEn: string;
  marksheetIssueDateEn: string;
  examYear: string;
  lang: 'bn' | 'en';
}

export function MarksheetArticle({
  item,
  qrSrc,
  madrasaNameEn,
  madrasaNameBn,
  marksheetExamTitleEn,
  marksheetIssueDateEn,
  examYear,
  lang,
}: MarksheetArticleProps) {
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
      data-high-subject-count={item.subjects.length >= 12 ? 'true' : undefined}
      className="print-sheet-page marksheet-sheet relative overflow-hidden bg-white border-[2.5px] border-[#092C44] p-[5px] shadow-xs print:shadow-none"
    >
      <div className="marksheet-inner-frame relative border border-[#B48327] px-3 sm:px-5 py-3 sm:py-4 space-y-2.5 flex flex-col">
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
                      className={!subj.entered ? 'bg-red-50 text-red-700' : !subj.passed ? 'bg-red-50/40' : 'bg-transparent'}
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
                        {subj.entered ? subj.total : 'বাকি'}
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
}
