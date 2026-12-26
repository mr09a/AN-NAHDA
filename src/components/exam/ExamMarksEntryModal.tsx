// এই ফাইলটি একজন শিক্ষার্থীর বিষয়ভিত্তিক নম্বর এন্ট্রি ও সংশোধন মডাল (সরাসরি মোট নম্বর অথবা আলাদা অংশভিত্তিক) দেখায়।
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { Edit3, Lock, X } from 'lucide-react';
import { getGradeFromPercentage } from '../../lib/curriculum';
import { formatNumber } from '../../lib/i18n';
import {
  effectiveFullMarks,
  effectivePassMarks,
  isPublishedResult,
} from '../../lib/reportCard';
import type {
  AcademicClass,
  ExamResult,
  ExamSubject,
  LetterGrade,
  StudentAdmission,
  SubjectMarkEntry,
} from '../../types/madrasa';

interface ExamMarksEntryModalProps {
  lang: 'bn' | 'en';
  editingStudent: StudentAdmission;
  classObj?: AcademicClass;
  examTitle: string;
  actionError: string | null;
  canPublish: boolean;
  existingResult?: ExamResult;
  marksWarning: string | null;
  marksEntryMode: 'total' | 'parts';
  switchMarksEntryMode: (mode: 'total' | 'parts') => void;
  classSubjects: ExamSubject[];
  marksDraft: Record<string, SubjectMarkEntry>;
  setMarksDraft: Dispatch<SetStateAction<Record<string, SubjectMarkEntry>>>;
  unlockedSubjectIds: Set<string>;
  setUnlockedSubjectIds: Dispatch<SetStateAction<Set<string>>>;
  updateSubjectScore: (
    subj: ExamSubject,
    part: 'written' | 'mcq' | 'oral',
    raw: string
  ) => void;
  updateSubjectTotal: (subj: ExamSubject, raw: string) => void;
  draftSummary: {
    totalObtained: number;
    totalFullMarks: number;
    gpa: number;
    letterGrade: LetterGrade;
    passed: boolean;
  };
  savingMarks: boolean;
  onClose: () => void;
  onSubmit: (e: FormEvent) => void;
}

export function ExamMarksEntryModal({
  lang,
  editingStudent,
  classObj,
  examTitle,
  actionError,
  canPublish,
  existingResult,
  marksWarning,
  marksEntryMode,
  switchMarksEntryMode,
  classSubjects,
  marksDraft,
  setMarksDraft,
  unlockedSubjectIds,
  setUnlockedSubjectIds,
  updateSubjectScore,
  updateSubjectTotal,
  draftSummary,
  savingMarks,
  onClose,
  onSubmit,
}: ExamMarksEntryModalProps) {
  return (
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
            onClick={onClose}
            className="p-2 text-slate-500 hover:text-slate-900 rounded-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit}>
          {actionError && (
            <div className="mx-6 mt-4 text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {actionError}
            </div>
          )}
          {!canPublish && isPublishedResult(existingResult || {}) && (
            <div className="mx-6 mt-4 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-3">
              {lang === 'bn'
                ? '⚠️ এই ফলাফল প্রকাশিত আছে। নম্বর বদলে সেভ করলে এটি অপ্রকাশিত হয়ে যাবে — অভিভাবক তখন দেখতে পাবেন না। শ্রেণী শিক্ষক বা অ্যাডমিন যাচাই করে আবার প্রকাশ করবেন।'
                : '⚠️ This result is published. Saving changed marks will unpublish it — guardians will not see it until the class teacher/Admin republishes.'}
            </div>
          )}
          {marksWarning && (
            <div
              className="mx-6 mt-4 text-xs font-semibold text-amber-900 bg-amber-50 border border-amber-300 rounded-lg p-3"
              role="alert"
            >
              {marksWarning}
            </div>
          )}
          <div className="px-6 pt-4">
            <div className="grid grid-cols-2 gap-2 p-1 bg-slate-200/80 rounded-xl">
              <button
                type="button"
                onClick={() => switchMarksEntryMode('total')}
                className={`min-h-[48px] px-3 py-2 rounded-lg text-sm font-bold cursor-pointer ${
                  marksEntryMode === 'total'
                    ? 'bg-[#136F46] text-white'
                    : 'text-slate-700 hover:bg-white/60'
                }`}
              >
                {lang === 'bn' ? '✅ মোট নাম্বার সরাসরি (এক ঘরে)' : '✅ Total marks directly'}
              </button>
              <button
                type="button"
                onClick={() => switchMarksEntryMode('parts')}
                className={`min-h-[48px] px-3 py-2 rounded-lg text-sm font-bold cursor-pointer ${
                  marksEntryMode === 'parts'
                    ? 'bg-[#092C44] text-white'
                    : 'text-slate-700 hover:bg-white/60'
                }`}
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
                  const savedForSubj = existingResult?.marksBySubject?.[subj.id];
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
              <span className={draftSummary.passed ? 'text-emerald-700' : 'text-red-700'}>
                {lang === 'bn' ? 'গ্রেড:' : 'Grade:'} {draftSummary.letterGrade}
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={onClose}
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
  );
}
