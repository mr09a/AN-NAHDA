// এই ফাইলটি শ্রেণি, শিক্ষক ও সব ক্লাসের সাপ্তাহিক রুটিন প্রিন্ট প্রিভিউ এবং PDF ডাউনলোড মডাল সরবরাহ করে।
import type { MutableRefObject, ReactNode } from 'react';
import { ArrowLeft, Download, Printer, X } from 'lucide-react';
import { getAssetUrl } from '../../lib/appVersion';
import { exportPrintablePdfFile, triggerSmartPrint } from '../../lib/printDocument';
import type { AcademicClass, LangMode, RoutineEntry } from '../../types/madrasa';

interface RoutinePrintModalProps {
  madrasaName: string;
  lang: LangMode;
  matrixSheetRef: MutableRefObject<HTMLDivElement | null>;
  printMode: 'class' | 'teacher' | 'all';
  setPrintMode: (mode: 'class' | 'teacher' | 'all') => void;
  selectedClassId: string;
  setSelectedClassId: (classId: string) => void;
  selectedClass?: AcademicClass;
  sortedClasses: AcademicClass[];
  classMap: Map<string, AcademicClass>;
  effectivePrintTeacher: string;
  setPrintTeacher: (name: string) => void;
  teacherList: Array<{ name: string }>;
  routines: RoutineEntry[];
  renderMatrixTable: (rows: RoutineEntry[], mode: 'class' | 'teacher') => ReactNode;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}

export function RoutinePrintModal({
  madrasaName,
  lang,
  matrixSheetRef,
  printMode,
  setPrintMode,
  selectedClassId,
  setSelectedClassId,
  selectedClass,
  sortedClasses,
  classMap,
  effectivePrintTeacher,
  setPrintTeacher,
  teacherList,
  routines,
  renderMatrixTable,
  onClose,
  onNotify,
}: RoutinePrintModalProps) {
  return (
    <div
      className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
      role="dialog"
      aria-modal="true"
    >
      <div
        ref={matrixSheetRef}
        className="print-modal-sheet animate-modal-pop bg-white border border-slate-200 rounded-2xl w-full max-w-5xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-auto"
      >
        <div className="no-print sticky top-0 z-20 px-3 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
            </button>
            <span className="text-xs font-bold text-[#092C44] truncate">
              {lang === 'bn'
                ? printMode === 'teacher'
                  ? 'শিক্ষকের সাপ্তাহিক রুটিন ছাপান'
                  : printMode === 'all'
                    ? 'সব ক্লাসের সাপ্তাহিক রুটিন ছাপান'
                    : 'শ্রেণির সাপ্তাহিক রুটিন ছাপান'
                : 'Weekly Routine Print'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() =>
                exportPrintablePdfFile(
                  matrixSheetRef.current,
                  `Weekly_Routine_${classMap.get(selectedClassId)?.nameBn || selectedClassId}`,
                  lang,
                  onNotify
                )
              }
              className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'PDF / ফাইল' : 'PDF / File'}</span>
            </button>
            <button
              type="button"
              onClick={() =>
                triggerSmartPrint({
                  targetElement: matrixSheetRef.current,
                  title: `Weekly_Routine_${classMap.get(selectedClassId)?.nameBn || selectedClassId}`,
                  lang,
                  onNotify,
                })
              }
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print Grid'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200 cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-8 space-y-5 text-xs overflow-y-auto flex-1">
          <div className="h-1.5 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] rounded-full" />

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-4">
            <div className="flex items-center gap-3">
              <img
                src={getAssetUrl('assets/madrasa-logo.png')}
                alt={madrasaName}
                referrerPolicy="no-referrer"
                className="w-12 h-12 object-contain shrink-0"
              />
              <div>
                <h2 className="font-display text-lg font-bold text-[#092C44]">
                  {madrasaName}
                </h2>
                <p className="text-xs font-semibold text-[#136F46]">
                  {lang === 'bn'
                    ? printMode === 'teacher'
                      ? `${effectivePrintTeacher} — শিক্ষকের সাপ্তাহিক রুটিন (শনি–বৃহঃ)`
                      : printMode === 'all'
                        ? 'সব ক্লাসের সাপ্তাহিক রুটিন (শনি–বৃহঃ)'
                        : `${selectedClass?.nameBn || ''} — সাপ্তাহিক ক্লাস রুটিন (শনি–বৃহঃ)`
                    : 'Weekly Routine (Sat–Thu)'}
                </p>
              </div>
            </div>
            <div className="no-print flex flex-wrap items-center gap-2">
              {(['class', 'teacher', 'all'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPrintMode(mode)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${printMode === mode ? 'bg-[#092C44] text-white border-[#092C44]' : 'bg-white text-slate-700 border-slate-200'}`}
                >
                  {lang === 'bn'
                    ? mode === 'class'
                      ? 'শ্রেণি'
                      : mode === 'teacher'
                        ? 'শিক্ষক'
                        : 'সব ক্লাস'
                    : mode}
                </button>
              ))}
              {printMode === 'class' && (
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
              )}
              {printMode === 'teacher' && (
                <select
                  value={effectivePrintTeacher}
                  onChange={(e) => setPrintTeacher(e.target.value)}
                  className="min-h-[36px] px-3 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {teacherList.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {printMode === 'all' ? (
            <div className="space-y-8">
              {sortedClasses.map((cls) => (
                <div key={cls.id} className="space-y-2" style={{ breakInside: 'avoid' }}>
                  <h3 className="text-sm font-bold text-[#092C44]">
                    {lang === 'bn' ? cls.nameBn : cls.nameEn}
                  </h3>
                  {renderMatrixTable(
                    routines.filter((r) => r.classId === cls.id),
                    'class'
                  )}
                </div>
              ))}
            </div>
          ) : printMode === 'teacher' ? (
            renderMatrixTable(
              routines.filter((r) => r.teacherName.trim() === effectivePrintTeacher),
              'teacher'
            )
          ) : (
            renderMatrixTable(
              routines.filter((r) => r.classId === selectedClassId),
              'class'
            )
          )}

          <div className="pt-8 flex items-center justify-between gap-6 text-xs text-slate-600">
            <div className="border-t border-slate-400 pt-1.5 px-4">
              {lang === 'bn' ? 'শিক্ষা সচিব / রুটিন কমিটি' : 'Academic Coordinator'}
            </div>
            <div className="border-t border-slate-400 pt-1.5 px-4">
              {lang === 'bn' ? 'অধ্যক্ষের স্বাক্ষর' : 'Principal Signature'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
