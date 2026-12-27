// এই ফাইলটি ভর্তির প্রয়োজনীয় ডকুমেন্ট তালিকা তৈরি, সম্পাদনা ও মুছে ফেলার সেকশন দেখায়।
import { FileCheck2, Pencil, Plus, Trash2 } from 'lucide-react';
import type { SettingsCtx } from './useSettingsController';

export function DocumentsSection({ ctx }: { ctx: SettingsCtx }) {
  const {
    confirmDeleteKey,
    deletingKey,
    docClassIds,
    docNameBn,
    docNameEn,
    docRequired,
    docScope,
    editingDocId,
    handleConfirmDelete,
    handleDocSubmit,
    lang,
    onDeleteDocType,
    resetDocForm,
    savingDoc,
    setConfirmDeleteKey,
    setDocClassIds,
    setDocNameBn,
    setDocNameEn,
    setDocRequired,
    setDocScope,
    sortedClasses,
    sortedDocs,
    startEditDoc,
  } = ctx;
  const bn = lang === 'bn';

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-sm space-y-5">
      <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
        <FileCheck2 className="h-5 w-5 text-[#092C44]" />
        <h2 className="text-base font-bold text-[#092C44]">
          {bn ? 'ভর্তির প্রয়োজনীয় ডকুমেন্ট তালিকা' : 'Required Admission Documents'}
        </h2>
      </div>

      <form onSubmit={handleDocSubmit} className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <input
            type="text"
            required
            value={docNameBn}
            onChange={(e) => setDocNameBn(e.target.value)}
            placeholder={bn ? 'ডকুমেন্টের নাম (বাংলা)' : 'Document Name (Bangla)'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
          <input
            type="text"
            value={docNameEn}
            onChange={(e) => setDocNameEn(e.target.value)}
            placeholder={bn ? 'ডকুমেন্টের নাম (ইংরেজি)' : 'Document Name (English)'}
            className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-semibold text-slate-700">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={docRequired}
              onChange={(e) => setDocRequired(e.target.checked)}
            />
            <span>{bn ? 'বাধ্যতামূলক ডকুমেন্ট' : 'Required'}</span>
          </label>
          <select
            value={docScope}
            onChange={(e) => setDocScope(e.target.value as 'all' | 'selected')}
            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
          >
            <option value="all">{bn ? 'সকল শ্রেণির জন্য প্রযোজ্য' : 'All classes'}</option>
            <option value="selected">{bn ? 'নির্বাচিত শ্রেণি' : 'Selected classes'}</option>
          </select>
        </div>

        {docScope === 'selected' && (
          <div className="flex flex-wrap gap-1.5">
            {sortedClasses.map((c) => {
              const active = docClassIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() =>
                    setDocClassIds((prev) =>
                      active ? prev.filter((id) => id !== c.id) : [...prev, c.id]
                    )
                  }
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold cursor-pointer ${
                    active
                      ? 'bg-[#092C44] text-white border-[#092C44]'
                      : 'bg-white text-slate-700 border-slate-300'
                  }`}
                >
                  {bn ? c.nameBn : c.nameEn}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={savingDoc}
            className="min-h-[42px] inline-flex items-center gap-1.5 rounded-xl bg-[#092C44] px-4 py-2 text-xs font-bold text-white hover:bg-[#0E3D5E] disabled:opacity-60 cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>
              {editingDocId
                ? bn ? 'আপডেট করুন' : 'Update'
                : bn ? 'ডকুমেন্ট যোগ করুন' : 'Add Document'}
            </span>
          </button>
          {editingDocId && (
            <button
              type="button"
              onClick={resetDocForm}
              className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              {bn ? 'বাতিল' : 'Cancel'}
            </button>
          )}
        </div>
      </form>

      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
        {sortedDocs.map((docItem) => {
          const delKey = `doc:${docItem.id}`;
          return (
            <div key={docItem.id} className="flex flex-wrap items-center justify-between gap-2 bg-white px-4 py-3 text-sm">
              <div>
                <p className="font-semibold text-slate-900">
                  {bn ? docItem.nameBn : docItem.nameEn || docItem.nameBn}
                  {docItem.isRequired && (
                    <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800">
                      {bn ? 'বাধ্যতামূলক' : 'Required'}
                    </span>
                  )}
                </p>
                <p className="text-xs text-slate-500">
                  {docItem.applicableClassIds.length === 0
                    ? bn ? 'সকল শ্রেণি' : 'All classes'
                    : `${docItem.applicableClassIds.length} ${bn ? 'টি শ্রেণি' : 'classes'}`}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => startEditDoc(docItem)}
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
                        await onDeleteDocType(docItem.id);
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
