import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  MapPin,
  Phone,
  Plus,
  Printer,
  Search,
} from 'lucide-react';
import {
  buildGuardianReminderText,
  formatNumber,
  getApplicableDocs,
  getMissingDocs,
  UI_TEXT,
} from '../lib/i18n';
import { getAssetUrl } from '../lib/appVersion';
import { exportStudentsCsv } from '../lib/workspaceService';
import type {
  AcademicClass,
  DocumentType,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';

interface StudentsAndMissingViewProps {
  mode: 'students' | 'missing_docs';
  madrasaName: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  editableClassIds: string[] | null;
  lang: LangMode;
  selectedClassId: string;
  onClassFilterChange: (classId: string) => void;
  selectedMissingDocId: string;
  onMissingDocFilterChange: (docId: string) => void;
  filterResetNonce?: number;
  onAddStudent: (classId?: string) => void;
  onEditStudent: (student: StudentAdmission) => void;
  onToggleDoc: (student: StudentAdmission, docId: string) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export function StudentsAndMissingView({
  mode,
  madrasaName,
  classes,
  docTypes,
  students,
  editableClassIds,
  lang,
  selectedClassId,
  onClassFilterChange,
  selectedMissingDocId,
  onMissingDocFilterChange,
  filterResetNonce = 0,
  onAddStudent,
  onEditStudent,
  onToggleDoc,
  onNotify,
}: StudentsAndMissingViewProps) {
  const t = UI_TEXT[lang];
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const sortedDocs = useMemo(
    () => [...docTypes].sort((a, b) => a.order - b.order),
    [docTypes]
  );
  const classMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c])),
    [sortedClasses]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [rosterFilter, setRosterFilter] = useState<'all' | 'existing' | 'new'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'complete' | 'incomplete'>('all');
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);

  useEffect(() => {
    if (filterResetNonce > 0) {
      setRosterFilter('all');
      setStatusFilter('all');
      setSearchQuery('');
    }
  }, [filterResetNonce]);

  const effectiveStatusFilter = mode === 'missing_docs' ? 'incomplete' : statusFilter;
  const effectiveRosterFilter = mode === 'missing_docs' ? 'new' : rosterFilter;

  const canModifyClass = (classId: string) =>
    !editableClassIds || editableClassIds.includes(classId);

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = students.filter((s) => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;

      const sType = s.studentType === 'existing' ? 'existing' : 'new';
      if (effectiveRosterFilter !== 'all' && sType !== effectiveRosterFilter) return false;

      const { missingRequired } = getMissingDocs(s, sortedDocs);
      const isComplete = missingRequired.length === 0;

      if (effectiveStatusFilter === 'complete' && !isComplete) return false;
      if (effectiveStatusFilter === 'incomplete' && isComplete) return false;

      if (selectedMissingDocId !== 'all') {
        if (sType === 'existing') return false;
        const applicable = getApplicableDocs(sortedDocs, s.classId);
        const isApp = applicable.some((d) => d.id === selectedMissingDocId);
        if (!isApp || s.submittedDocIds.includes(selectedMissingDocId)) return false;
      }

      if (q) {
        const hay = `${s.classRoll ?? ''} ${s.admissionNo} ${s.nameBn} ${s.nameEn} ${s.fatherName || ''} ${s.motherName || ''} ${s.birthRegNo || ''} ${s.bloodGroup || ''} ${s.guardianName} ${s.guardianRelation || ''} ${s.guardianPhone} ${s.guardianPhone2 || ''} ${s.address || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      return true;
    });

    // Sort by class order then sequential classRoll (existing 1..20 followed by new 21+)
    return [...list].sort((a, b) => {
      const orderA = classMap.get(a.classId)?.order ?? 99;
      const orderB = classMap.get(b.classId)?.order ?? 99;
      if (orderA !== orderB) return orderA - orderB;
      const rollA = a.classRoll ?? 9999;
      const rollB = b.classRoll ?? 9999;
      return rollA - rollB;
    });
  }, [
    students,
    selectedClassId,
    effectiveRosterFilter,
    effectiveStatusFilter,
    selectedMissingDocId,
    searchQuery,
    sortedDocs,
    classMap,
  ]);

  const handleCopyReminder = async (student: StudentAdmission) => {
    const { missingRequired, missingOptional } = getMissingDocs(student, sortedDocs);
    const list = missingRequired.length > 0 ? missingRequired : missingOptional;
    const text = buildGuardianReminderText(
      student,
      classMap.get(student.classId),
      list,
      madrasaName,
      lang
    );

    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        ok = true;
      }
    } catch {
      ok = false;
    }

    if (!ok) {
      try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        ok = document.execCommand('copy');
        document.body.removeChild(ta);
      } catch {
        ok = false;
      }
    }

    if (ok) {
      setCopiedId(student.id);
      setTimeout(() => setCopiedId((cur) => (cur === student.id ? null : cur)), 2000);
      onNotify?.(lang === 'bn' ? 'অভিভাবকের মেসেজ কপি হয়েছে' : 'Notice copied to clipboard');
    } else {
      onNotify?.(
        lang === 'bn' ? 'কপি করা যায়নি, অনুগ্রহ করে ম্যানুয়ালি কপি করুন' : 'Could not copy notice'
      );
    }
  };

  const handleToggleWithFeedback = async (stu: StudentAdmission, docId: string) => {
    const key = `${stu.id}_${docId}`;
    setTogglingKey(key);
    try {
      await onToggleDoc(stu, docId);
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ডকুমেন্ট আপডেট ব্যর্থ হয়েছে'
            : 'Failed to update document'
      );
    } finally {
      setTogglingKey(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="hidden print-only mb-4 pb-3 border-b border-slate-300">
        <div className="flex items-center gap-3">
          <img
            src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
            alt={madrasaName}
            className="w-10 h-10 object-contain"
          />
          <div>
            <h1 className="text-lg font-bold">{madrasaName}</h1>
            <p className="text-xs text-slate-600">
              {mode === 'missing_docs'
                ? lang === 'bn'
                  ? 'নতুন ভর্তির বাকি ডকুমেন্ট তালিকা'
                  : 'Pending Documents Report'
                : lang === 'bn'
                  ? 'মোট শিক্ষার্থী, রোল ও অভিভাবক রেজিস্টার'
                  : 'Student Roll, Guardian & Admission Register'}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Actions Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#0B2545]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportStudentsCsv(filteredStudents, sortedClasses, sortedDocs, lang)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportCsv}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.printReport}</span>
            </button>
            {(!editableClassIds || editableClassIds.length > 0) && (
              <button
                type="button"
                onClick={() =>
                  onAddStudent(selectedClassId !== 'all' ? selectedClassId : undefined)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.newAdmission}</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
          <select
            value={selectedClassId}
            onChange={(e) => onClassFilterChange(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
          >
            <option value="all">{t.allClasses}</option>
            {sortedClasses.map((c) => (
              <option key={c.id} value={c.id}>
                {lang === 'bn' ? c.nameBn : c.nameEn}
              </option>
            ))}
          </select>

          {mode === 'students' && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', bn: 'মোট তালিকা', en: 'All Students' },
                  { id: 'existing', bn: 'পূর্ববর্তী', en: 'Previous' },
                  { id: 'new', bn: 'নতুন ভর্তি', en: 'New Admissions' },
                ] as const
              ).map((seg) => (
                <button
                  key={seg.id}
                  type="button"
                  onClick={() => setRosterFilter(seg.id)}
                  className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    rosterFilter === seg.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {lang === 'bn' ? seg.bn : seg.en}
                </button>
              ))}
            </div>
          )}

          <select
            value={selectedMissingDocId}
            onChange={(e) => onMissingDocFilterChange(e.target.value)}
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#0B2545]"
          >
            <option value="all">
              {lang === 'bn' ? 'সকল ডকুমেন্ট ফিল্টার' : 'Filter by Missing Document'}
            </option>
            {sortedDocs.map((d) => (
              <option key={d.id} value={d.id}>
                {lang === 'bn' ? `বাকি: ${d.nameBn}` : `Missing: ${d.nameEn}`}
              </option>
            ))}
          </select>

          {mode === 'students' && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(['all', 'complete', 'incomplete'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    statusFilter === tab
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab === 'all'
                    ? t.statusAll
                    : tab === 'complete'
                      ? t.statusComplete
                      : t.statusIncomplete}
                </button>
              ))}
            </div>
          )}

          <span className="ml-auto text-xs font-mono-tabular text-slate-500">
            {lang === 'bn'
              ? `তালিকায়: ${formatNumber(filteredStudents.length, 'bn')} জন`
              : `${filteredStudents.length} records`}
          </span>
        </div>
      </div>

      {/* Main Data Table (Zero exposed Delete button — edit modal holds protected Danger Zone) */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container">
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">
              {mode === 'missing_docs' ? t.allClearTitle : t.noStudentsTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {mode === 'missing_docs' ? t.allClearDesc : t.noStudentsDesc}
            </p>
            {mode === 'students' && (!editableClassIds || editableClassIds.length > 0) && (
              <button
                type="button"
                onClick={() => onAddStudent()}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#0B2545] rounded-lg hover:bg-[#133866] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.newAdmission}</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 pl-5 pr-3">{t.colAdmissionNo}</th>
                  <th className="py-3 px-3">{t.colStudent}</th>
                  <th className="py-3 px-3">{t.colClass}</th>
                  <th className="py-3 px-3">{t.colGuardian}</th>
                  <th className="py-3 px-3">{t.colDocsProgress}</th>
                  <th className="py-3 px-3">{t.colMissingList}</th>
                  <th className="no-print py-3 pl-3 pr-5 text-right">{t.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredStudents.map((stu) => {
                  const cls = classMap.get(stu.classId);
                  const isExisting = stu.studentType === 'existing';
                  const applicable = getApplicableDocs(sortedDocs, stu.classId);
                  const submittedCount = applicable.filter((d) =>
                    stu.submittedDocIds.includes(d.id)
                  ).length;
                  const { missingRequired, missingOptional } = getMissingDocs(stu, sortedDocs);
                  const isExpanded = expandedStudentId === stu.id;
                  const isComplete = missingRequired.length === 0;
                  const editable = canModifyClass(stu.classId);

                  return (
                    <Fragment key={stu.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                          <div className="font-mono-tabular font-bold text-[#0B2545]">
                            {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                            {formatNumber(stu.classRoll ?? '-', lang)}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-slate-500">
                            {stu.admissionNo} ·{' '}
                            {isExisting
                              ? lang === 'bn'
                                ? 'পূর্ববর্তী'
                                : 'Prev'
                              : lang === 'bn'
                                ? 'নতুন'
                                : 'New'}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedStudentId(isExpanded ? null : stu.id)
                            }
                            className="text-left font-semibold text-slate-900 hover:text-[#0B2545] hover:underline cursor-pointer"
                          >
                            {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                          </button>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {stu.admissionDate}
                            {stu.hijriDateLabel ? ` · ${stu.hijriDateLabel}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                          {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : stu.classId}
                          {stu.section ? ` · ${stu.section}` : ''}
                        </td>
                        <td className="py-3 px-3 text-slate-700 min-w-[200px] max-w-[260px]">
                          <div className="font-medium text-slate-900">
                            {stu.guardianName}
                            {stu.guardianRelation ? (
                              <span className="text-slate-500 font-normal">
                                {' '}
                                ({stu.guardianRelation})
                              </span>
                            ) : null}
                          </div>
                          <div className="font-mono-tabular text-[11px] text-[#0B2545] mt-0.5 flex flex-wrap items-center gap-2">
                            <a
                              href={`tel:${stu.guardianPhone}`}
                              className="inline-flex items-center gap-1 hover:underline"
                            >
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>{stu.guardianPhone}</span>
                            </a>
                            {stu.guardianPhone2 && (
                              <a
                                href={`tel:${stu.guardianPhone2}`}
                                className="text-slate-500 hover:underline"
                              >
                                · {stu.guardianPhone2}
                              </a>
                            )}
                          </div>
                          {stu.address ? (
                            <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                              {stu.address}
                            </p>
                          ) : (
                            <p className="text-[11px] text-amber-700 mt-0.5">
                              {lang === 'bn' ? 'ঠিকানা যোগ করুন' : 'Address missing'}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          {isExisting ? (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStudentId(isExpanded ? null : stu.id)
                              }
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-[#0B2545] cursor-pointer"
                            >
                              <span>
                                {lang === 'bn' ? 'পূর্ববর্তী তালিকাভুক্ত' : 'Continuing'}
                              </span>
                              <span className="no-print text-slate-400">
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStudentId(isExpanded ? null : stu.id)
                              }
                              className="inline-flex items-center gap-1.5 font-mono-tabular font-semibold text-left hover:underline cursor-pointer"
                            >
                              <span
                                className={
                                  isComplete
                                    ? 'text-emerald-700'
                                    : submittedCount > 0
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                }
                              >
                                {formatNumber(submittedCount, lang)}/
                                {formatNumber(applicable.length, lang)}
                              </span>
                              <span className="text-slate-400 font-sans font-normal">
                                ·{' '}
                                {isComplete
                                  ? t.completeLabel
                                  : submittedCount > 0
                                    ? t.partialLabel
                                    : t.pendingLabel}
                              </span>
                              <span className="no-print text-slate-400">
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </span>
                            </button>
                          )}
                        </td>
                        <td className="py-3 px-3 max-w-[240px]">
                          {isExisting ? (
                            <span className="text-slate-400">—</span>
                          ) : missingRequired.length === 0 ? (
                            <span className="text-emerald-700 font-medium">
                              {lang === 'bn' ? 'প্রয়োজনীয় সব জমা' : 'All required submitted'}
                              {missingOptional.length > 0
                                ? lang === 'bn'
                                  ? ` (ঐচ্ছিক ${formatNumber(missingOptional.length, 'bn')}টি বাকি)`
                                  : ` (${missingOptional.length} optional)`
                                : ''}
                            </span>
                          ) : (
                            <span className="text-red-700 leading-relaxed">
                              {missingRequired
                                .map((d) => (lang === 'bn' ? d.nameBn : d.nameEn))
                                .join(' · ')}
                            </span>
                          )}
                        </td>
                        <td className="no-print py-3 pl-3 pr-5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {!isExisting &&
                              (missingRequired.length > 0 || missingOptional.length > 0) && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyReminder(stu)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                                  title={t.copyReminder}
                                >
                                  <Copy className="w-3 h-3" />
                                  <span>{copiedId === stu.id ? t.copied : t.copyReminder}</span>
                                </button>
                              )}
                            {editable ? (
                              <button
                                type="button"
                                onClick={() => onEditStudent(stu)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-semibold text-[#0B2545] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer"
                                title={t.edit}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{t.edit}</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400">
                                {lang === 'bn' ? 'শুধু দেখা' : 'Read-only'}
                              </span>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="no-print bg-slate-50/70">
                          <td colSpan={7} className="px-5 py-4 border-t border-slate-200 space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-4">
                              <div className="space-y-1.5 text-xs">
                                <p className="font-semibold text-slate-900">
                                  {stu.nameBn}
                                  {stu.nameEn ? ` (${stu.nameEn})` : ''} ·{' '}
                                  {lang === 'bn' ? 'অভিভাবক:' : 'Guardian:'} {stu.guardianName}{' '}
                                  {stu.guardianRelation ? `(${stu.guardianRelation})` : ''}
                                </p>
                                {(stu.fatherName || stu.motherName || stu.birthDate || stu.birthRegNo || stu.bloodGroup) && (
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-600">
                                    {stu.fatherName && (
                                      <span>
                                        {lang === 'bn' ? 'পিতা:' : 'Father:'}{' '}
                                        <span className="font-medium text-slate-800">{stu.fatherName}</span>
                                      </span>
                                    )}
                                    {stu.motherName && (
                                      <span>
                                        {lang === 'bn' ? 'মাতা:' : 'Mother:'}{' '}
                                        <span className="font-medium text-slate-800">{stu.motherName}</span>
                                      </span>
                                    )}
                                    {stu.birthDate && (
                                      <span className="font-mono-tabular">
                                        {lang === 'bn' ? 'জন্ম তারিখ:' : 'DOB:'} {stu.birthDate}
                                      </span>
                                    )}
                                    {stu.birthRegNo && (
                                      <span className="font-mono-tabular">
                                        {lang === 'bn' ? 'জন্ম নিবন্ধন:' : 'Birth Reg:'} {stu.birthRegNo}
                                      </span>
                                    )}
                                    {stu.bloodGroup && (
                                      <span className="font-mono-tabular font-semibold text-red-700">
                                        {lang === 'bn' ? 'রক্ত:' : 'Blood:'} {stu.bloodGroup}
                                      </span>
                                    )}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                                    <Phone className="w-3.5 h-3.5 text-[#0B2545]" />
                                    <a href={`tel:${stu.guardianPhone}`} className="hover:underline">
                                      {stu.guardianPhone}
                                    </a>
                                    {stu.guardianPhone2 ? `, ${stu.guardianPhone2}` : ''}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-[#0B2545]" />
                                    <span>
                                      {stu.address ||
                                        (lang === 'bn'
                                          ? 'ঠিকানা এখনো যুক্ত করা হয়নি'
                                          : 'Address not added yet')}
                                    </span>
                                  </span>
                                </div>
                                {stu.notes && (
                                  <p className="text-[11px] text-slate-500">
                                    {lang === 'bn' ? 'নোট:' : 'Notes:'} {stu.notes}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                {editable && (
                                  <button
                                    type="button"
                                    onClick={() => onEditStudent(stu)}
                                    className="px-3 py-1.5 text-xs font-semibold text-[#0B2545] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                                  >
                                    {lang === 'bn' ? 'পূর্ণ প্রোফাইল এডিট' : 'Edit Full Profile'}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => setExpandedStudentId(null)}
                                  className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-900 cursor-pointer"
                                >
                                  {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                                </button>
                              </div>
                            </div>

                            {!isExisting && (
                              <div>
                                <p className="text-xs font-semibold text-slate-800 mb-2">
                                  {lang === 'bn'
                                    ? 'ডকুমেন্ট চেকলিস্ট (দ্রুত টিক দিন)'
                                    : 'Quick Document Checklist'}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                                  {applicable.map((docItem) => {
                                    const checked = stu.submittedDocIds.includes(docItem.id);
                                    const isToggling = togglingKey === `${stu.id}_${docItem.id}`;
                                    return (
                                      <button
                                        key={docItem.id}
                                        type="button"
                                        disabled={!editable || isToggling}
                                        onClick={() => void handleToggleWithFeedback(stu, docItem.id)}
                                        className={`flex items-center gap-2.5 px-3 py-2 text-left border rounded-lg transition-colors ${
                                          editable && !isToggling
                                            ? 'cursor-pointer'
                                            : 'cursor-not-allowed opacity-70'
                                        } ${
                                          checked
                                            ? 'bg-white border-emerald-300 text-slate-900'
                                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                                        }`}
                                      >
                                        <span
                                          className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                            checked
                                              ? 'bg-emerald-700 border-emerald-700 text-white'
                                              : 'border-slate-300 bg-white'
                                          }`}
                                        >
                                          {checked && <Check className="w-3 h-3" />}
                                        </span>
                                        <span className="text-xs font-medium truncate">
                                          {lang === 'bn' ? docItem.nameBn : docItem.nameEn}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </div>
                            )}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
