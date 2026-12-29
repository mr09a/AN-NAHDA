// এই ফাইলটি শিক্ষার্থীর বিদায়/আর্কাইভ (মাইনাস) মডাল ও প্রিন্টযোগ্য ছাড়পত্র (TC) ও প্রশংসাপত্র মডাল সরবরাহ করে।
import type { MutableRefObject } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Download,
  Printer,
  UserMinus,
  X,
} from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { todayLocalDateKey } from '../../lib/calendar';
import { formatNumber } from '../../lib/i18n';
import { exportPrintablePdfFile, triggerSmartPrint } from '../../lib/printDocument';
import type {
  AcademicClass,
  LangMode,
  StudentAdmission,
} from '../../types/madrasa';

export type ArchiveDepartureStatus = 'transferred' | 'dropped' | 'graduated' | 'archived';

export interface TcModalState {
  student: StudentAdmission;
  reason: string;
  conduct: string;
  issueDate: string;
}

interface StudentArchiveModalProps {
  removingStudent: StudentAdmission;
  classMap: Map<string, AcademicClass>;
  lang: LangMode;
  cancelLabel: string;
  removeStatus: ArchiveDepartureStatus;
  setRemoveStatus: (status: ArchiveDepartureStatus) => void;
  removeReason: string;
  setRemoveReason: (reason: string) => void;
  removeConduct: string;
  setRemoveConduct: (conduct: string) => void;
  removeError: string | null;
  setRemoveError: (err: string | null) => void;
  removingBusy: boolean;
  setRemovingBusy: (busy: boolean) => void;
  onClose: () => void;
  onOpenTcPreview: (tc: TcModalState) => void;
  onRemoveStudent?: (
    student: StudentAdmission,
    reasonBn?: string,
    status?: ArchiveDepartureStatus
  ) => Promise<void>;
  onDoneRemoving: () => void;
}

export function StudentArchiveModal({
  removingStudent,
  classMap,
  lang,
  cancelLabel,
  removeStatus,
  setRemoveStatus,
  removeReason,
  setRemoveReason,
  removeConduct,
  setRemoveConduct,
  removeError,
  setRemoveError,
  removingBusy,
  setRemovingBusy,
  onClose,
  onOpenTcPreview,
  onRemoveStudent,
  onDoneRemoving,
}: StudentArchiveModalProps) {
  return (
    <div
      className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-1 sm:my-6 animate-modal-pop">
        <div className="px-5 py-4 bg-[#092C44] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <UserMinus className="w-4 h-4 text-[#E5A913] shrink-0" />
            <div className="min-w-0">
              <h3 className="font-display text-sm font-bold truncate">
                {lang === 'bn'
                  ? 'শিক্ষার্থী বিদায়, ছাড়পত্র (TC) ও তালিকা থেকে মাইনাস'
                  : 'Student Transfer Out (TC) & Remove'}
              </h3>
              <p className="text-xs text-slate-200 truncate">
                {removingStudent.nameBn} ·{' '}
                {(lang === 'bn'
                  ? classMap.get(removingStudent.classId)?.nameBn
                  : classMap.get(removingStudent.classId)?.nameEn) || removingStudent.classId}{' '}
                · {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                {formatNumber(removingStudent.classRoll ?? '-', lang)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs">
          {removeError && (
            <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-2.5">
              {removeError}
            </div>
          )}

          <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <p className="text-xs leading-relaxed">
              {lang === 'bn'
                ? 'কোনো শিক্ষার্থী মাদ্রাসা ছেড়ে চলে গেলে আগে তার ছাড়পত্র (TC) প্রিন্ট করতে পারেন, এরপর নিচের লাল বাটনে ক্লিক করে শিক্ষার্থী তালিকা থেকে মাইনাস করলে মোট শিক্ষার্থী সংখ্যাও স্বয়ংক্রিয়ভাবে কমে যাবে।'
                : 'If a student is leaving, you can print their Transfer Certificate (TC) first, then click the red button below to subtract them from the active roll and totals.'}
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-slate-700 mb-1">
              {lang === 'bn' ? 'বিদায়ের ধরন' : 'Departure type'}
            </label>
            <select
              value={removeStatus}
              onChange={(e) => setRemoveStatus(e.target.value as ArchiveDepartureStatus)}
              className="w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg"
            >
              <option value="transferred">
                {lang === 'bn' ? 'ছাড়পত্র / অন্যত্র ভর্তি' : 'Transferred'}
              </option>
              <option value="dropped">{lang === 'bn' ? 'ঝরে পড়েছে' : 'Dropped'}</option>
              <option value="graduated">{lang === 'bn' ? 'পাঠ সমাপ্ত' : 'Graduated'}</option>
              <option value="archived">{lang === 'bn' ? 'শুধু আর্কাইভ' : 'Archive only'}</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'bn' ? 'বিদায় / ছাড়পত্রের কারণ' : 'Reason for Leaving'}
            </label>
            <input
              type="text"
              maxLength={160}
              value={removeReason}
              onChange={(e) => setRemoveReason(e.target.value)}
              className="w-full min-h-[38px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
            />
            <div className="flex flex-wrap gap-1.5 mt-2">
              {(lang === 'bn'
                ? [
                    'অভিভাবকের আবেদনে অন্যত্র ভর্তি',
                    'শ্রেণি উত্তীর্ণ / পাঠ সমাপ্ত',
                    'পারিবারিক / ঠিকানা পরিবর্তন',
                  ]
                : [
                    'Transfer on guardian request',
                    'Promoted / course completed',
                    'Family / address change',
                  ]
              ).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setRemoveReason(preset)}
                  className="px-2 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded cursor-pointer"
                >
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {lang === 'bn'
                ? 'চরিত্র ও আচরণ মূল্যায়ন (TC সনদে থাকবে)'
                : 'Conduct & Character Note'}
            </label>
            <input
              type="text"
              maxLength={120}
              value={removeConduct}
              onChange={(e) => setRemoveConduct(e.target.value)}
              className="w-full min-h-[38px] px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() =>
                onOpenTcPreview({
                  student: removingStudent,
                  reason: removeReason,
                  conduct: removeConduct,
                  issueDate: todayLocalDateKey(),
                })
              }
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 cursor-pointer"
            >
              <Award className="w-3.5 h-3.5" />
              <span>
                {lang === 'bn' ? 'ছাড়পত্র (TC) প্রিন্ট প্রিভিউ' : 'Preview & Print TC'}
              </span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
              >
                {cancelLabel}
              </button>
              {onRemoveStudent && (
                <button
                  type="button"
                  disabled={removingBusy}
                  onClick={async () => {
                    setRemovingBusy(true);
                    setRemoveError(null);
                    try {
                      await onRemoveStudent(removingStudent, removeReason, removeStatus);
                      onDoneRemoving();
                    } catch (err) {
                      setRemoveError(
                        err instanceof Error
                          ? err.message
                          : lang === 'bn'
                            ? 'শিক্ষার্থী মাইনাস করা যায়নি'
                            : 'Could not remove student'
                      );
                    } finally {
                      setRemovingBusy(false);
                    }
                  }}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-700 rounded-xl hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                >
                  <UserMinus className="w-3.5 h-3.5" />
                  <span>
                    {removingBusy
                      ? lang === 'bn'
                        ? 'আর্কাইভ হচ্ছে...'
                        : 'Removing...'
                      : lang === 'bn'
                        ? 'আর্কাইভ করুন (ইতিহাস থাকবে)'
                        : 'Confirm Remove (-1)'}
                  </span>
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

interface TransferCertificateModalProps {
  tcModal: TcModalState;
  madrasaName: string;
  classMap: Map<string, AcademicClass>;
  lang: LangMode;
  tcSheetRef: MutableRefObject<HTMLDivElement | null>;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export function TransferCertificateModal({
  tcModal,
  madrasaName,
  classMap,
  lang,
  tcSheetRef,
  onClose,
  onNotify,
}: TransferCertificateModalProps) {
  const cls = classMap.get(tcModal.student.classId);
  return (
    <div
      className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        ref={tcSheetRef}
        className="print-modal-sheet bg-white border-2 border-[#092C44] rounded-2xl w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-1 sm:my-6 animate-modal-pop"
      >
        <div className="no-print sticky top-0 z-20 px-3 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
            </button>
            <span className="text-xs font-bold text-[#092C44] truncate">
              {lang === 'bn' ? 'ছাড়পত্র (TC) ও প্রশংসাপত্র' : 'Transfer Certificate'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                exportPrintablePdfFile(
                  tcSheetRef.current,
                  `TC_${tcModal.student.nameBn}`,
                  lang,
                  onNotify
                )
              }
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer"
              title={lang === 'bn' ? 'PDF / প্রিন্ট ফাইল সেভ করুন' : 'Save Printable File'}
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'PDF / ফাইল' : 'File'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerSmartPrint({
                  targetElement: tcSheetRef.current,
                  title: `TC_${tcModal.student.nameBn}`,
                  lang,
                  onNotify,
                })
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'প্রিন্ট করুন' : 'Print'}</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-10 space-y-6 text-xs text-slate-800 overflow-y-auto flex-1">
          <div className="h-2 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] rounded-full" />

          <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3.5">
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={madrasaName}
                className="w-16 h-16 object-contain shrink-0"
              />
              <div>
                <h2 className="font-display text-xl font-bold text-[#092C44]">
                  {madrasaName}
                </h2>
                <p className="text-xs font-bold text-[#136F46] mt-0.5">
                  {lang === 'bn'
                    ? 'ছাড়পত্র (Transfer Certificate) ও চারিত্রিক প্রশংসাপত্র'
                    : 'Transfer Certificate & Character Testimonial'}
                </p>
              </div>
            </div>
            <div className="text-right font-mono-tabular text-xs space-y-0.5">
              <p className="font-bold text-[#092C44]">TC-{tcModal.student.admissionNo}</p>
              <p className="text-slate-600">
                {lang === 'bn' ? 'তারিখ:' : 'Date:'} {tcModal.issueDate}
              </p>
            </div>
          </div>

          <div className="leading-loose text-sm bg-[#F6F8FA] border border-slate-200 rounded-xl p-5 space-y-3">
            <p>
              {lang === 'bn' ? 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে,' : 'This is to certify that'}{' '}
              <span className="font-bold text-[#092C44]">
                {lang === 'bn'
                  ? tcModal.student.nameBn
                  : tcModal.student.nameEn || tcModal.student.nameBn}
              </span>
              {lang === 'bn' && tcModal.student.nameEn ? ` (${tcModal.student.nameEn})` : ''},{' '}
              {lang === 'bn' ? 'পিতা:' : 'Father:'}{' '}
              <span className="font-semibold">
                {tcModal.student.fatherName || tcModal.student.guardianName}
              </span>
              , {lang === 'bn' ? 'মাতা:' : 'Mother:'}{' '}
              <span className="font-semibold">{tcModal.student.motherName || '—'}</span>,{' '}
              {lang === 'bn' ? 'জন্ম তারিখ:' : 'Date of birth:'}{' '}
              <span className="font-mono-tabular font-semibold">
                {tcModal.student.birthDate || '—'}
              </span>
              , {lang === 'bn' ? 'ঠিকানা:' : 'Address:'} {tcModal.student.address || '—'}
              {lang === 'bn' ? '।' : '.'}
            </p>
            <p>
              {lang === 'bn' ? 'সে অত্র মাদ্রাসার' : 'He/She was a regular student of'}{' '}
              <span className="font-bold text-[#092C44]">
                {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : tcModal.student.classId}
              </span>
              {lang === 'bn' ? '-এর নিয়মিত শিক্ষার্থী ছিল (শ্রেণি রোল:' : ' (Class roll:'}{' '}
              <span className="font-mono-tabular font-bold">
                {formatNumber(tcModal.student.classRoll ?? '-', lang)}
              </span>
              {lang === 'bn' ? ', ভর্তি নং:' : ', Admission no:'}{' '}
              <span className="font-mono-tabular font-bold">
                {tcModal.student.admissionNo}
              </span>
              {lang === 'bn'
                ? ')। মাদ্রাসায় অধ্যয়নকালে তার স্বভাব-চরিত্র ও আচরণ'
                : '). During study at this madrasa, conduct and character were'}{' '}
              <span className="font-bold text-[#136F46]">{tcModal.conduct}</span>
              {lang === 'bn'
                ? ' ছিল এবং অত্র প্রতিষ্ঠানের কোনো বকেয়া পাওনা নেই।'
                : ', and there are no outstanding dues to this institution.'}
            </p>
            <p className="text-xs text-slate-600">
              {lang === 'bn'
                ? 'ছাড়পত্র প্রদানের কারণ:'
                : 'Reason for issuing this certificate:'}{' '}
              <span className="font-semibold text-slate-900">{tcModal.reason}</span>
              {lang === 'bn' ? '।' : '.'}{' '}
              {lang === 'bn'
                ? 'আমি তার সর্বাঙ্গীণ মঙ্গল ও দ্বীনি-দুনিয়াবি উন্নতি কামনা করি।'
                : 'We wish him/her every success in religious and worldly life.'}
            </p>
          </div>

          <div className="pt-12 flex items-center justify-between gap-6 text-xs text-slate-700">
            <div className="border-t border-slate-400 pt-1.5 px-4">
              {lang === 'bn' ? 'অফিস সহকারী / শ্রেণি শিক্ষক' : 'Office / Class Teacher'}
            </div>
            <div className="border-t border-slate-400 pt-1.5 px-4 text-right font-semibold text-[#092C44]">
              {lang === 'bn' ? 'অধ্যক্ষ (সিল ও স্বাক্ষর)' : 'Principal'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
