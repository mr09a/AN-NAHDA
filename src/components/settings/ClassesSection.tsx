// এই ফাইলটি শ্রেণি তালিকা ও পূর্ববর্তী শিক্ষার্থীর সংখ্যা পরিচালনা করার সেকশন দেখায়।
import { GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import type { ClassLevel } from '../../types/madrasa';
import type { SettingsCtx } from './useSettingsController';

export function ClassesSection({ ctx }: { ctx: SettingsCtx }) {
  const {
    canAdmin,
    classLevel,
    classNameBn,
    classNameEn,
    classPrevious,
    confirmDeleteKey,
    deletingKey,
    editingClassId,
    handleClassSubmit,
    handleConfirmDelete,
    lang,
    onDeleteClass,
    resetClassForm,
    savingClass,
    setClassLevel,
    setClassNameBn,
    setClassNameEn,
    setClassPrevious,
    setConfirmDeleteKey,
    sortedClasses,
    startEditClass,
  } = ctx;
  const bn = lang === 'bn';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <GraduationCap className="h-5 w-5 text-[#092C44]" />
        <h2 className="text-base font-bold text-[#092C44]">
          {bn ? 'শ্রেণি ও পূর্ববর্তী শিক্ষার্থীর সংখ্যা' : 'Classes & Previous Counts'}
        </h2>
      </div>

      <form onSubmit={handleClassSubmit} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            required
            value={classNameBn}
            onChange={(e) => setClassNameBn(e.target.value)}
            placeholder={bn ? 'শ্রেণির নাম (বাংলা)' : 'Class Name (Bangla)'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
          <input
            type="text"
            value={classNameEn}
            onChange={(e) => setClassNameEn(e.target.value)}
            placeholder={bn ? 'শ্রেণির নাম (ইংরেজি)' : 'Class Name (English)'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
          <select
            value={classLevel}
            onChange={(e) => setClassLevel(e.target.value as ClassLevel)}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          >
            <option value="pre_primary">{bn ? 'প্রাক-প্রাথমিক' : 'Pre-Primary'}</option>
            <option value="ebtedayee">{bn ? 'ইবতেদায়ী' : 'Ebtedayee'}</option>
            <option value="dakhil">{bn ? 'দাখিল' : 'Dakhil'}</option>
          </select>
          <input
            type="number"
            min={0}
            value={classPrevious}
            onChange={(e) => setClassPrevious(e.target.value)}
            placeholder={bn ? 'পূর্ববর্তী ছাত্র' : 'Previous Count'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={savingClass}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-4 py-2 text-xs font-bold text-white hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {editingClassId
                ? bn ? 'আপডেট করুন' : 'Update'
                : bn ? 'শ্রেণি যোগ করুন' : 'Add Class'}
            </span>
          </button>
          {editingClassId && (
            <button
              type="button"
              onClick={resetClassForm}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </button>
          )}
        </div>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
        {sortedClasses.map((cls) => {
          const delKey = `cls:${cls.id}`;
          return (
            <div key={cls.id} className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 text-sm">
              <div>
                <p className="font-bold text-slate-900">
                  {bn ? cls.nameBn : cls.nameEn || cls.nameBn}
                </p>
                <p className="text-xs text-slate-500">
                  {bn
                    ? `পূর্ববর্তী: ${formatNumber(cls.previousCount || 0, 'bn')} • মাসিক ফি: ৳${formatNumber(cls.monthlyFee || 0, 'bn')}`
                    : `Previous: ${cls.previousCount || 0} • Monthly: ৳${cls.monthlyFee || 0}`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => startEditClass(cls)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label="Edit"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                {canAdmin &&
                  (confirmDeleteKey === delKey ? (
                    <button
                      type="button"
                      disabled={deletingKey === delKey}
                      onClick={() =>
                        void handleConfirmDelete(delKey, async () => {
                          await onDeleteClass(cls.id);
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
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
