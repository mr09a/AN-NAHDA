// এই ফাইলটি শ্রেণিভিত্তিক বোর্ড পরীক্ষার বিষয়, কোড ও মানবণ্টন পরিচালনা করে।
import { BookOpen, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import type { SettingsCtx } from './useSettingsController';

export function SubjectsSection({ ctx }: { ctx: SettingsCtx }) {
  const {
    applySubjFullPreset,
    classCurriculumMeta,
    classCurriculumMismatch,
    classSubjects,
    classSubjectsTotalMarks,
    confirmDeleteKey,
    deletingKey,
    editingSubjId,
    handleConfirmDelete,
    handleSubjFullChange,
    handleSubjPartChange,
    handleSubjectSubmit,
    lang,
    onDeleteSubject,
    onSeedBoardSubjects,
    resetSubjectForm,
    savingSubj,
    seedingSubj,
    setConfirmDeleteKey,
    setSeedingSubj,
    setSubjClassId,
    setSubjCode,
    setSubjNameBn,
    setSubjNameEn,
    setSubjPass,
    sortedClasses,
    startEditSubject,
    subjClassId,
    subjCode,
    subjFormError,
    subjFull,
    subjMcq,
    subjNameBn,
    subjNameEn,
    subjOral,
    subjPass,
    subjWritten,
  } = ctx;
  const bn = lang === 'bn';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#092C44]" />
          <div>
            <h2 className="text-base font-bold text-[#092C44]">
              {bn ? 'বোর্ড বিষয় ও মানবণ্টন' : 'Exam Subjects & Marks Distribution'}
            </h2>
            <p className="text-xs text-slate-500">
              {bn ? classCurriculumMeta.labelBn : classCurriculumMeta.labelEn} —{' '}
              {bn ? 'মোট পূর্ণমান' : 'Total Full Marks'}:{' '}
              <strong>{formatNumber(classSubjectsTotalMarks, lang)}</strong>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={subjClassId}
            onChange={(e) => {
              setSubjClassId(e.target.value);
              resetSubjectForm();
            }}
            className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold"
          >
            {sortedClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {bn ? c.nameBn : c.nameEn}
              </option>
            ))}
          </select>

          {onSeedBoardSubjects && (
            <button
              type="button"
              disabled={seedingSubj}
              onClick={async () => {
                setSeedingSubj(true);
                try {
                  await onSeedBoardSubjects(subjClassId);
                } finally {
                  setSeedingSubj(false);
                }
              }}
              className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${seedingSubj ? 'animate-spin' : ''}`} />
              <span>{bn ? 'আদর্শ বোর্ড বিষয় লোড করুন' : 'Load Board Subjects'}</span>
            </button>
          )}
        </div>
      </div>

      {classCurriculumMismatch && (
        <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
          {bn ? classCurriculumMismatch.summaryBn : classCurriculumMismatch.summaryEn}
        </div>
      )}

      <form onSubmit={handleSubjectSubmit} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        {subjFormError && (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700">
            {subjFormError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input
            type="text"
            value={subjCode}
            onChange={(e) => setSubjCode(e.target.value)}
            placeholder={bn ? 'বোর্ড কোড (ঐচ্ছিক)' : 'Board Code'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
          <input
            type="text"
            required
            value={subjNameBn}
            onChange={(e) => setSubjNameBn(e.target.value)}
            placeholder={bn ? 'বিষয়ের নাম (বাংলা)' : 'Subject Name (Bangla)'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
          <input
            type="text"
            value={subjNameEn}
            onChange={(e) => setSubjNameEn(e.target.value)}
            placeholder={bn ? 'বিষয়ের নাম (ইংরেজি)' : 'Subject Name (English)'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">{bn ? 'পূর্ণমান' : 'Full'}</span>
            <input
              type="number"
              min={10}
              max={200}
              value={subjFull}
              onChange={(e) => handleSubjFullChange(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">{bn ? 'লিখিত' : 'Written'}</span>
            <input
              type="number"
              min={0}
              value={subjWritten}
              onChange={(e) => handleSubjPartChange('written', e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">{bn ? 'নৈর্ব্যক্তিক' : 'MCQ'}</span>
            <input
              type="number"
              min={0}
              value={subjMcq}
              onChange={(e) => handleSubjPartChange('mcq', e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">{bn ? 'মৌখিক/ব্যব.' : 'Oral'}</span>
            <input
              type="number"
              min={0}
              value={subjOral}
              onChange={(e) => handleSubjPartChange('oral', e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            />
          </label>
          <label className="space-y-1">
            <span className="font-semibold text-slate-600">{bn ? 'পাস নম্বর' : 'Pass'}</span>
            <input
              type="number"
              min={1}
              value={subjPass}
              onChange={(e) => setSubjPass(e.target.value)}
              className="w-full min-h-[40px] rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
            />
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => applySubjFullPreset(50)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {bn ? '৫০ নম্বর প্রিসেট' : '50 preset'}
          </button>
          <button
            type="button"
            onClick={() => applySubjFullPreset(100)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            {bn ? '১০০ নম্বর প্রিসেট' : '100 preset'}
          </button>

          <button
            type="submit"
            disabled={savingSubj}
            className="ml-auto min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-4 py-2 text-xs font-bold text-white hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {editingSubjId
                ? bn ? 'বিষয় আপডেট' : 'Update Subject'
                : bn ? 'বিষয় যোগ করুন' : 'Add Subject'}
            </span>
          </button>
          {editingSubjId && (
            <button
              type="button"
              onClick={resetSubjectForm}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </button>
          )}
        </div>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
        {classSubjects.map((s) => {
          const delKey = `subj:${s.id}`;
          return (
            <div key={s.id} className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 text-sm">
              <div>
                <p className="font-bold text-slate-900">
                  {s.code && <span className="mr-2 font-mono text-xs text-slate-500">[{s.code}]</span>}
                  {bn ? s.nameBn : s.nameEn || s.nameBn}
                </p>
                <p className="text-xs text-slate-500">
                  {bn
                    ? `পূর্ণমান ${formatNumber(s.fullMarks, 'bn')} (লিখিত ${formatNumber(s.writtenMarks, 'bn')} + MCQ ${formatNumber(s.mcqMarks, 'bn')} + মৌখিক ${formatNumber(s.oralPracticalMarks, 'bn')}) • পাস ${formatNumber(s.passMarks, 'bn')}`
                    : `Full ${s.fullMarks} (W ${s.writtenMarks} + MCQ ${s.mcqMarks} + O ${s.oralPracticalMarks}) • Pass ${s.passMarks}`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => startEditSubject(s)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Edit"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {confirmDeleteKey === delKey ? (
                  <button
                    type="button"
                    disabled={deletingKey === delKey}
                    onClick={() =>
                      void handleConfirmDelete(delKey, async () => {
                        await onDeleteSubject(s.id);
                      })
                    }
                    className="min-h-[36px] rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white cursor-pointer"
                  >
                    {bn ? 'নিশ্চিত মুছুন' : 'Confirm'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteKey(delKey)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    aria-label="Delete"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
