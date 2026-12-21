import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Edit3,
  FileText,
  Link2,
  MapPin,
  Phone,
  Plus,
  Printer,
  Search,
  UserMinus,
  X,
} from 'lucide-react';
import {
  buildGuardianReminderText,
  formatNumber,
  getApplicableDocs,
  getMissingDocs,
  resolveSiblingFeePlan,
  toLatinDigits,
  UI_TEXT,
} from '../lib/i18n';
import { getAssetUrl } from '../lib/appVersion';
import { useBackLayer } from '../lib/backNavigation';
import { exportPrintableHtmlFile, triggerSmartPrint } from '../lib/printDocument';
import { exportStudentsCsv } from '../lib/workspaceService';
import { EnrollmentTimeline } from './EnrollmentTimeline';
import type {
  AcademicClass,
  DocumentType,
  LangMode,
  EnrollmentStatus,
  StudentAdmission,
  StudentEnrollmentHistory,
} from '../types/madrasa';

interface StudentsAndMissingViewProps {
  mode: 'students' | 'missing_docs';
  madrasaName: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  canArchive?: boolean;
  onRestoreStudent?: (student: StudentAdmission) => Promise<void>;
  editableClassIds: string[] | null;
  /** Teacher directory view: all classes, basic fields only, no edits. */
  readOnly?: boolean;
  lang: LangMode;
  selectedClassId: string;
  onClassFilterChange: (classId: string) => void;
  selectedMissingDocId: string;
  onMissingDocFilterChange: (docId: string) => void;
  filterResetNonce?: number;
  onAddStudent: (classId?: string) => void;
  onEditStudent: (student: StudentAdmission) => void;
  onToggleDoc: (student: StudentAdmission, docId: string) => Promise<void>;
  onRemoveStudent?: (student: StudentAdmission, reasonBn?: string, status?: 'transferred' | 'dropped' | 'graduated' | 'archived') => Promise<void>;
  onNotify?: (msg: string) => void;
}

export function StudentsAndMissingView({
  mode,
  madrasaName,
  classes,
  docTypes,
  students,
  enrollmentHistory = [],
  canArchive = false,
  onRestoreStudent,
  editableClassIds,
  readOnly = false,
  lang,
  selectedClassId,
  onClassFilterChange,
  selectedMissingDocId,
  onMissingDocFilterChange,
  filterResetNonce = 0,
  onAddStudent,
  onEditStudent,
  onToggleDoc,
  onRemoveStudent,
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
  const siblingPlan = useMemo(
    () => resolveSiblingFeePlan(students, classes),
    [students, classes]
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [visibleCount, setVisibleCount] = useState(50);
  const [rosterFilter, setRosterFilter] = useState<'all' | 'existing' | 'new' | 'archived'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'complete' | 'incomplete'>('all');
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [includeAppGuide, setIncludeAppGuide] = useState(true);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [profileStudent, setProfileStudent] = useState<StudentAdmission | null>(null);
  const [showDangerActions, setShowDangerActions] = useState(false);
  const [removingStudent, setRemovingStudent] = useState<StudentAdmission | null>(null);
  const [removeStatus, setRemoveStatus] = useState<'transferred' | 'dropped' | 'graduated' | 'archived'>('transferred');
  const [removeReason, setRemoveReason] = useState('অভিভাবকের আবেদনে অন্যত্র ভর্তি / ছাড়পত্র');
  const [removeConduct, setRemoveConduct] = useState('অত্যন্ত ভালো ও ভদ্র (Excellent)');
  const [removingBusy, setRemovingBusy] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [tcModal, setTcModal] = useState<{
    student: StudentAdmission;
    reason: string;
    conduct: string;
    issueDate: string;
  } | null>(null);

  const profileSheetRef = useRef<HTMLDivElement | null>(null);
  const tcSheetRef = useRef<HTMLDivElement | null>(null);
  const rosterPrintRef = useRef<HTMLDivElement | null>(null);

  useBackLayer(Boolean(profileStudent), 'student-profile-modal', () => {
    setShowDangerActions(false);
    setProfileStudent(null);
  });
  useBackLayer(Boolean(removingStudent), 'student-remove-modal', () => setRemovingStudent(null));
  useBackLayer(Boolean(tcModal), 'student-tc-modal', () => setTcModal(null));

  useEffect(() => {
    setShowDangerActions(false);
  }, [profileStudent?.id]);

  useEffect(() => {
    if (filterResetNonce > 0) {
      setRosterFilter('all');
      setStatusFilter('all');
      setSearchQuery('');
    }
  }, [filterResetNonce]);

  useEffect(() => { setVisibleCount(50); }, [searchQuery, selectedClassId, selectedMissingDocId, rosterFilter, statusFilter, mode]);

  const effectiveStatusFilter = mode === 'missing_docs' ? 'incomplete' : statusFilter;
  const effectiveRosterFilter = mode === 'missing_docs' ? 'new' : rosterFilter;

  const canModifyClass = (classId: string) =>
    !readOnly && (!editableClassIds || editableClassIds.includes(classId));

  const filteredStudents = useMemo(() => {
    const q = toLatinDigits(searchQuery).trim().toLowerCase();

    const list = students.filter((s) => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;

      const sType = s.studentType === 'existing' ? 'existing' : 'new';
      const isArchived = Boolean(s.enrollmentStatus && s.enrollmentStatus !== 'active');
      if (effectiveRosterFilter === 'archived') {
        if (!isArchived) return false;
      } else {
        if (isArchived) return false;
        if (effectiveRosterFilter !== 'all' && sType !== effectiveRosterFilter) return false;
      }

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

  const visibleStudents = filteredStudents.slice(0, visibleCount);

  const handleCopyReminder = async (student: StudentAdmission) => {
    const { missingRequired, missingOptional } = getMissingDocs(student, sortedDocs);
    const list = missingRequired.length > 0 ? missingRequired : missingOptional;
    const text = buildGuardianReminderText(
      student,
      classMap.get(student.classId),
      list,
      madrasaName,
      lang,
      { includeAppGuide }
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

  const anyPrintOverlayOpen = Boolean(profileStudent || tcModal);

  return (
    <div className="space-y-4">
      <div className={`${anyPrintOverlayOpen ? 'no-print ' : ''}hidden print-only mb-4 pb-3 border-b border-slate-300`}>
        <div className="flex items-center gap-3">
          <img
            src={getAssetUrl('assets/madrasa-logo.png')}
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
                : readOnly
                  ? lang === 'bn'
                    ? 'সব শ্রেণির মৌলিক শিক্ষার্থী তালিকা — ব্যক্তিগত যোগাযোগের তথ্য ছাড়া'
                    : 'Basic roster for every class — without private contact details'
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
              aria-label={lang === 'bn' ? 'শিক্ষার্থী খুঁজুন' : 'Search students'}
              placeholder={t.searchPlaceholder}
              className="w-full min-h-[48px] pl-10 pr-3 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#092C44]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!readOnly && (
            <button
              type="button"
              onClick={() => exportStudentsCsv(filteredStudents, sortedClasses, sortedDocs, lang)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t.exportCsv}</span>
            </button>
            )}
            <button
              type="button"
              onClick={() =>
                triggerSmartPrint({
                  targetElement: rosterPrintRef.current,
                  title:
                    mode === 'missing_docs'
                      ? lang === 'bn'
                        ? 'বাকি ডকুমেন্ট তালিকা'
                        : 'Pending Documents Report'
                      : lang === 'bn'
                        ? 'শিক্ষার্থী ও অভিভাবক তালিকা'
                        : 'Student Register',
                  lang,
                  onNotify,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{t.printReport}</span>
            </button>
            {!readOnly && (!editableClassIds || editableClassIds.length > 0) && (
              <button
                type="button"
                onClick={() =>
                  onAddStudent(selectedClassId !== 'all' ? selectedClassId : undefined)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer whitespace-nowrap"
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
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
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
                  { id: 'archived', bn: 'আর্কাইভ', en: 'Archived' },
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
            className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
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

          {mode === 'missing_docs' && (
            <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAppGuide}
                onChange={(e) => setIncludeAppGuide(e.target.checked)}
                className="w-4 h-4 accent-[#136F46] cursor-pointer"
              />
              <span>
                {lang === 'bn' ? 'অ্যাপ ডাউনলোড গাইড যুক্ত করুন' : 'Include app download guide'}
              </span>
            </label>
          )}

          <span className="ml-auto text-xs font-mono-tabular text-slate-500">
            {lang === 'bn'
              ? `তালিকায়: ${formatNumber(filteredStudents.length, 'bn')} জন`
              : `${filteredStudents.length} records`}
          </span>
        </div>

        {readOnly && (
          <div className="no-print bg-indigo-50/70 border border-indigo-200/80 rounded-lg px-3.5 py-2 text-xs text-indigo-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              {lang === 'bn'
                ? 'একাডেমিক শিক্ষার্থী তালিকা — অভিভাবকের ব্যক্তিগত মোবাইল নম্বর ও ঠিকানা শুধু অফিসে সংরক্ষিত।'
                : 'Academic student roster — private guardian phone numbers & addresses are kept with the office.'}
            </span>
            <span className="font-semibold text-indigo-800">
              {lang === 'bn' ? 'সকল শ্রেণি দেখার অনুমতি' : 'All classes visible'}
            </span>
          </div>
        )}
      </div>

      {/* Main Data List + Table */}
      <div
        ref={rosterPrintRef}
        className={`${anyPrintOverlayOpen ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
      >
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">
              {mode === 'missing_docs' ? t.allClearTitle : t.noStudentsTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {mode === 'missing_docs' ? t.allClearDesc : t.noStudentsDesc}
            </p>
            {searchQuery && (<button type="button" onClick={() => setSearchQuery('')} className="mt-4 mr-2 inline-flex min-h-[48px] items-center px-4 py-2 text-base font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl cursor-pointer">{lang === 'bn' ? 'খোঁজা মুছে সব দেখুন' : 'Clear search'}</button>)}
            {mode === 'students' && !readOnly && (!editableClassIds || editableClassIds.length > 0) && (
              <button
                type="button"
                onClick={() => onAddStudent()}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t.newAdmission}</span>
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Clean Card Layout */}
            <div className="no-print md:hidden divide-y divide-slate-100">
              {visibleStudents.map((stu) => {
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
                const sibInfo = siblingPlan.byStudentId.get(stu.id);

                return (
                  <div key={stu.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono-tabular">
                          <span className="font-bold text-[#092C44]">
                            {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(stu.classRoll ?? '-', lang)}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-600 font-sans font-medium">
                            {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : stu.classId}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className={isExisting ? 'text-slate-500 font-sans' : 'text-[#136F46] font-sans font-semibold'}>
                            {isExisting
                              ? lang === 'bn'
                                ? 'পূর্ববর্তী'
                                : 'Prev'
                              : lang === 'bn'
                                ? 'নতুন'
                                : 'New'}
                          </span>
                          {sibInfo?.isLinked && (
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-sans text-xs font-bold ${
                                sibInfo.effectiveRole === 'half'
                                  ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                  : 'bg-slate-100 text-[#092C44] border border-slate-200'
                              }`}
                            >
                              <Link2 className="w-2.5 h-2.5" />
                              {sibInfo.effectiveRole === 'half' ? 'সহোদর ৫০%' : 'সহোদর ১০০%'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedStudentId(isExpanded ? null : stu.id)}
                          className="text-left text-sm font-bold text-slate-900 hover:text-[#092C44] mt-0.5 cursor-pointer"
                        >
                          {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => setExpandedStudentId(isExpanded ? null : stu.id)}
                        className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg bg-slate-50 border border-slate-200 cursor-pointer shrink-0"
                        aria-label="Toggle details"
                      >
                        {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>

                    <div className="bg-[#F6F8FA] border border-slate-200 rounded-lg px-3 py-2 text-xs space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-slate-700 font-medium">
                          {readOnly
                            ? stu.fatherName
                              ? `${lang === 'bn' ? 'পিতা:' : 'Father:'} ${stu.fatherName}`
                              : `${lang === 'bn' ? 'ভর্তি নং:' : 'Adm:'} ${stu.admissionNo}`
                            : stu.guardianName}
                          {!readOnly && stu.guardianRelation ? ` (${stu.guardianRelation})` : ''}
                        </span>
                        {readOnly ? (
                          <span className="font-mono-tabular text-slate-500">
                            {stu.admissionNo}
                          </span>
                        ) : (
                        <a
                          href={`tel:${stu.guardianPhone}`}
                          className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#092C44] hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{stu.guardianPhone}</span>
                        </a>
                        )}
                      </div>
                      {!isExisting && (
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-200/70">
                          <span className="text-slate-500">{lang === 'bn' ? 'ডকুমেন্ট জমা:' : 'Docs:'}</span>
                          <span
                            className={`font-mono-tabular font-semibold ${
                              isComplete
                                ? 'text-[#136F46]'
                                : submittedCount > 0
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {formatNumber(submittedCount, lang)}/{formatNumber(applicable.length, lang)} ·{' '}
                            {isComplete ? t.completeLabel : submittedCount > 0 ? t.partialLabel : t.pendingLabel}
                          </span>
                        </div>
                      )}
                    </div>

                    {isExpanded && (
                      <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-2.5 text-xs">
                        {stu.fatherName && (
                          <p className="text-slate-600">
                            {lang === 'bn' ? 'পিতা:' : 'Father:'}{' '}
                            <span className="font-medium text-slate-900">{stu.fatherName}</span>
                            {stu.motherName ? ` · ${lang === 'bn' ? 'মাতা:' : 'Mother:'} ${stu.motherName}` : ''}
                          </p>
                        )}
                        {!readOnly && (
                        <p className="text-slate-600 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#092C44] shrink-0 mt-0.5" />
                          <span>{stu.address || (lang === 'bn' ? 'ঠিকানা যুক্ত নেই' : 'No address')}</span>
                        </p>
                        )}
                        {!isExisting && (
                          <div className="grid grid-cols-1 gap-1.5 pt-1">
                            {applicable.map((docItem) => {
                              const checked = stu.submittedDocIds.includes(docItem.id);
                              const isToggling = togglingKey === `${stu.id}_${docItem.id}`;
                              return (
                                <button
                                  key={docItem.id}
                                  type="button"
                                  disabled={!editable || isToggling}
                                  onClick={() => void handleToggleWithFeedback(stu, docItem.id)}
                                  className={`flex items-center gap-2 px-2.5 py-1.5 text-left border rounded-lg ${
                                    checked
                                      ? 'bg-white border-emerald-300 text-slate-900'
                                      : 'bg-white border-slate-200 text-slate-600'
                                  }`}
                                >
                                  <span
                                    className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                      checked
                                        ? 'bg-[#136F46] border-[#136F46] text-white'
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
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setProfileStudent(stu)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'প্রোফাইল' : 'Profile'}</span>
                      </button>
                      {canArchive && onRestoreStudent && stu.enrollmentStatus && stu.enrollmentStatus !== 'active' && (
                        <button type="button" onClick={() => void onRestoreStudent(stu)} className="min-h-[44px] px-3 py-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer">
                          {lang === 'bn' ? 'আবার সক্রিয় করুন' : 'Restore'}
                        </button>
                      )}
                      {!readOnly && !isExisting && (missingRequired.length > 0 || missingOptional.length > 0) && (
                        <button
                          type="button"
                          onClick={() => void handleCopyReminder(stu)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{copiedId === stu.id ? t.copied : t.copyReminder}</span>
                        </button>
                      )}
                      {editable && (
                        <button
                          type="button"
                          onClick={() => onEditStudent(stu)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{t.edit}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table Layout */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 pl-5 pr-3">{t.colAdmissionNo}</th>
                    <th className="py-3 px-3">{t.colStudent}</th>
                    <th className="py-3 px-3">{t.colClass}</th>
                    <th className="py-3 px-3">
                      {readOnly
                        ? lang === 'bn'
                          ? 'পিতা ও ভর্তির তথ্য'
                          : 'Father & Admission'
                        : t.colGuardian}
                    </th>
                    <th className="py-3 px-3">{t.colDocsProgress}</th>
                    <th className="py-3 px-3">{t.colMissingList}</th>
                    <th className="no-print py-3 pl-3 pr-5 text-right">{t.colActions}</th>
                  </tr>
                </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {visibleStudents.map((stu) => {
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
                          <div className="font-mono-tabular font-bold text-[#092C44]">
                            {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                            {formatNumber(stu.classRoll ?? '-', lang)}
                          </div>
                          <div className="font-mono-tabular text-xs text-slate-500">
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
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedStudentId(isExpanded ? null : stu.id)
                              }
                              className="text-left font-semibold text-slate-900 hover:text-[#092C44] hover:underline cursor-pointer"
                            >
                              {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                            </button>
                            {siblingPlan.byStudentId.get(stu.id)?.isLinked && (
                              <span
                                className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-xs font-bold ${
                                  siblingPlan.byStudentId.get(stu.id)?.effectiveRole === 'half'
                                    ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                    : 'bg-slate-100 text-[#092C44] border border-slate-200'
                                }`}
                              >
                                <Link2 className="w-2.5 h-2.5" />
                                {siblingPlan.byStudentId.get(stu.id)?.effectiveRole === 'half'
                                  ? 'সহোদর ৫০%'
                                  : 'সহোদর ১০০%'}
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">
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
                            {readOnly
                              ? stu.fatherName
                                ? `${lang === 'bn' ? 'পিতা:' : 'Father:'} ${stu.fatherName}`
                                : stu.academicYear
                                  ? `${lang === 'bn' ? 'শিক্ষাবর্ষ:' : 'Year:'} ${formatNumber(stu.academicYear, lang)}`
                                  : stu.admissionNo
                              : stu.guardianName}
                            {!readOnly && stu.guardianRelation ? (
                              <span className="text-slate-500 font-normal">
                                {' '}
                                ({stu.guardianRelation})
                              </span>
                            ) : null}
                          </div>
                          {!readOnly && (
                          <div className="font-mono-tabular text-xs text-[#092C44] mt-0.5 flex flex-wrap items-center gap-2">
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
                          )}
                          {readOnly ? (
                            <p className="text-xs text-slate-500 mt-0.5 font-mono-tabular">
                              {lang === 'bn' ? 'ভর্তি:' : 'Adm:'} {stu.admissionNo}
                              {stu.section ? ` · ${stu.section}` : ''}
                            </p>
                          ) : stu.address ? (
                            <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                              {stu.address}
                            </p>
                          ) : (
                            <p className="text-xs text-amber-700 mt-0.5">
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
                              className="inline-flex items-center gap-1 text-slate-600 hover:text-[#092C44] cursor-pointer"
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
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setProfileStudent(stu)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                              title={lang === 'bn' ? 'প্রোফাইল প্রিন্ট' : 'Print Profile'}
                            >
                              <FileText className="w-3 h-3" />
                              <span>{lang === 'bn' ? 'প্রোফাইল' : 'Profile'}</span>
                            </button>
                            {canArchive && onRestoreStudent && stu.enrollmentStatus && stu.enrollmentStatus !== 'active' && (
                              <button type="button" onClick={() => void onRestoreStudent(stu)} className="min-h-[44px] px-3 py-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer">
                                {lang === 'bn' ? 'আবার সক্রিয় করুন' : 'Restore'}
                              </button>
                            )}
                            {!isExisting &&
                              (missingRequired.length > 0 || missingOptional.length > 0) && (
                                <button
                                  type="button"
                                  onClick={() => void handleCopyReminder(stu)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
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
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 cursor-pointer"
                                title={t.edit}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{t.edit}</span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">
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
                                  {stu.nameEn ? ` (${stu.nameEn})` : ''}
                                  {!readOnly && (
                                    <>
                                      {' '}· {lang === 'bn' ? 'অভিভাবক:' : 'Guardian:'} {stu.guardianName}{' '}
                                      {stu.guardianRelation ? `(${stu.guardianRelation})` : ''}
                                    </>
                                  )}
                                </p>
                                {(stu.fatherName || stu.motherName || stu.birthDate || stu.birthRegNo || stu.bloodGroup) && (
                                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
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
                                {!readOnly && (
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                                    <Phone className="w-3.5 h-3.5 text-[#092C44]" />
                                    <a href={`tel:${stu.guardianPhone}`} className="hover:underline">
                                      {stu.guardianPhone}
                                    </a>
                                    {stu.guardianPhone2 ? `, ${stu.guardianPhone2}` : ''}
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <MapPin className="w-3.5 h-3.5 text-[#092C44]" />
                                    <span>
                                      {stu.address ||
                                        (lang === 'bn'
                                          ? 'ঠিকানা এখনো যুক্ত করা হয়নি'
                                          : 'Address not added yet')}
                                    </span>
                                  </span>
                                </div>
                                )}
                                {stu.notes && (
                                  <p className="text-xs text-slate-500">
                                    {lang === 'bn' ? 'নোট:' : 'Notes:'} {stu.notes}
                                  </p>
                                )}
                              </div>

                              <div className="flex items-center gap-2">
                                {editable && (
                                  <button
                                    type="button"
                                    onClick={() => onEditStudent(stu)}
                                    className="px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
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
          {visibleCount < filteredStudents.length && (
            <div className="no-print border-t border-slate-200 p-4 text-center">
              <p className="mb-2 text-base text-slate-700">{lang === 'bn' ? `${formatNumber(visibleStudents.length, 'bn')} জন দেখানো হচ্ছে, মোট ${formatNumber(filteredStudents.length, 'bn')} জন` : `Showing ${visibleStudents.length} of ${filteredStudents.length}`}</p>
              <button type="button" onClick={() => setVisibleCount((count) => count + 50)} className="min-h-[52px] rounded-xl bg-[#092C44] px-6 py-3 text-base font-bold text-white hover:bg-[#0E3D5E] cursor-pointer">{lang === 'bn' ? 'আরও শিক্ষার্থী দেখুন' : 'Show more students'}</button>
            </div>
          )}
          </>
        )}
      </div>

      {/* PRINTABLE STUDENT ADMISSION PROFILE MODAL */}
      {profileStudent && (() => {
        const cls = classMap.get(profileStudent.classId);
        const isExisting = profileStudent.studentType === 'existing';
        const applicable = getApplicableDocs(sortedDocs, profileStudent.classId);
        return (
          <div
            className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
            role="dialog"
            aria-modal="true"
          >
            <div
              ref={profileSheetRef}
              className="print-modal-sheet bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-1 sm:my-6 animate-modal-pop"
            >
              <div className="no-print sticky top-0 z-20 px-3 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setProfileStudent(null)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                  </button>
                  <span className="text-xs font-bold text-[#092C44] truncate">
                    {lang === 'bn'
                      ? 'শিক্ষার্থী প্রোফাইল'
                      : 'Student Profile'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const stu = profileStudent;
                      setProfileStudent(null);
                      setTcModal({
                        student: stu,
                        reason: 'প্রাতিষ্ঠানিক পড়াশোনা / অভিভাবকের আবেদনে সনদ প্রদান',
                        conduct: 'অত্যন্ত ভালো ও ভদ্র (Excellent)',
                        issueDate: new Date().toISOString().slice(0, 10),
                      });
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                  >
                    <Award className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'ছাড়পত্র / TC' : 'TC'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      exportPrintableHtmlFile(
                        profileSheetRef.current,
                        `${profileStudent.nameBn}_Profile`,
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
                        targetElement: profileSheetRef.current,
                        title: `${profileStudent.nameBn}_Profile`,
                        lang,
                        onNotify,
                      })
                    }
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                  </button>
                </div>
              </div>

              <div className="p-5 sm:p-8 space-y-5 text-xs overflow-y-auto flex-1">
                <div className="h-1.5 bg-gradient-to-r from-[#092C44] via-[#136F46] to-[#E5A913] rounded-full" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-4">
                  <div className="flex items-center gap-3">
                    <img
                      src={getAssetUrl('assets/madrasa-logo.png')}
                      alt={madrasaName}
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 object-contain shrink-0"
                    />
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#092C44]">
                        {madrasaName}
                      </h2>
                      <p className="text-xs font-semibold text-[#136F46]">
                        {lang === 'bn'
                          ? 'অফিসিয়াল শিক্ষার্থী প্রোফাইল ও ভর্তি ফরম'
                          : 'Official Student Profile & Admission Record'}
                      </p>
                    </div>
                  </div>
                  <div className="sm:text-right font-mono-tabular space-y-0.5">
                    <p className="text-xs font-bold text-[#092C44]">
                      {lang === 'bn' ? 'ভর্তি নং:' : 'Adm #'} {profileStudent.admissionNo}
                    </p>
                    <p className="text-xs text-slate-600">{profileStudent.admissionDate}</p>
                    {profileStudent.hijriDateLabel && (
                      <p className="text-xs text-[#136F46]">{profileStudent.hijriDateLabel}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F6F8FA] border border-slate-200 rounded-xl p-4">
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'শিক্ষার্থীর নাম:' : 'Student Name:'} </span>
                    <span className="font-bold text-slate-900">
                      {profileStudent.nameBn}
                      {profileStudent.nameEn ? ` (${profileStudent.nameEn})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'শ্রেণি ও রোল:' : 'Class & Roll:'} </span>
                    <span className="font-bold text-[#092C44]">
                      {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : profileStudent.classId} ·{' '}
                      {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                      {formatNumber(profileStudent.classRoll ?? '-', lang)}
                      {profileStudent.section ? ` (${profileStudent.section})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'শিক্ষার্থীর ধরন:' : 'Type:'} </span>
                    <span className="font-semibold text-slate-800">
                      {isExisting
                        ? lang === 'bn'
                          ? 'পূর্ববর্তী শ্রেণির শিক্ষার্থী'
                          : 'Continuing Student'
                        : lang === 'bn'
                          ? 'নতুন ভর্তি'
                          : 'New Admission'}
                    </span>
                  </div>
                  {profileStudent.fatherName && (
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'পিতার নাম:' : 'Father Name:'} </span>
                      <span className="font-semibold text-slate-800">{profileStudent.fatherName}</span>
                    </div>
                  )}
                  {profileStudent.motherName && (
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'মাতার নাম:' : 'Mother Name:'} </span>
                      <span className="font-semibold text-slate-800">{profileStudent.motherName}</span>
                    </div>
                  )}
                  {profileStudent.birthDate && (
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'জন্ম তারিখ:' : 'DOB:'} </span>
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {profileStudent.birthDate}
                      </span>
                    </div>
                  )}
                  {profileStudent.birthRegNo && (
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'জন্ম নিবন্ধন নং:' : 'Birth Reg:'} </span>
                      <span className="font-mono-tabular font-semibold text-slate-800">
                        {profileStudent.birthRegNo}
                      </span>
                    </div>
                  )}
                  {profileStudent.bloodGroup && (
                    <div>
                      <span className="text-slate-500">{lang === 'bn' ? 'রক্তের গ্রুপ:' : 'Blood Group:'} </span>
                      <span className="font-mono-tabular font-bold text-red-700">
                        {profileStudent.bloodGroup}
                      </span>
                    </div>
                  )}
                  {!readOnly && (
                  <>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'অভিভাবক:' : 'Guardian:'} </span>
                    <span className="font-semibold text-slate-800">
                      {profileStudent.guardianName}
                      {profileStudent.guardianRelation ? ` (${profileStudent.guardianRelation})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'মোবাইল নম্বর:' : 'Phone:'} </span>
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {profileStudent.guardianPhone}
                      {profileStudent.guardianPhone2 ? `, ${profileStudent.guardianPhone2}` : ''}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-slate-500">{lang === 'bn' ? 'পূর্ণ ঠিকানা:' : 'Full Address:'} </span>
                    <span className="text-slate-800">{profileStudent.address || '—'}</span>
                  </div>
                  </>
                  )}
                  {profileStudent.notes && (
                    <div className="sm:col-span-2">
                      <span className="text-slate-500">{lang === 'bn' ? 'বিশেষ নোট:' : 'Notes:'} </span>
                      <span className="text-slate-800">{profileStudent.notes}</span>
                    </div>
                  )}
                </div>

                <EnrollmentTimeline
                  history={enrollmentHistory.filter((row) => row.studentId === profileStudent.id)}
                  classes={classes}
                  lang={lang}
                />

                {!isExisting && applicable.length > 0 && (
                  <div className="space-y-2">
                    <p className="font-bold text-[#092C44]">
                      {lang === 'bn' ? 'জমাকৃত ডকুমেন্টের অবস্থা' : 'Admission Documents Checklist'}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {applicable.map((d) => {
                        const ok = profileStudent.submittedDocIds.includes(d.id);
                        return (
                          <div
                            key={d.id}
                            className={`flex items-center justify-between px-3 py-2 border rounded-lg ${
                              ok ? 'border-emerald-200 bg-emerald-50/40' : 'border-slate-200 bg-white'
                            }`}
                          >
                            <span className="font-medium text-slate-800">
                              {lang === 'bn' ? d.nameBn : d.nameEn}
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                ok ? 'text-[#136F46]' : 'text-red-700'
                              }`}
                            >
                              {ok
                                ? lang === 'bn'
                                  ? 'জমা হয়েছে'
                                  : 'Submitted'
                                : lang === 'bn'
                                  ? 'বাকি'
                                  : 'Pending'}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="pt-10 flex items-center justify-between gap-4 text-xs text-slate-600">
                  <div className="border-t border-slate-400 pt-1.5 px-3">
                    {lang === 'bn' ? 'অভিভাবকের স্বাক্ষর' : 'Guardian Signature'}
                  </div>
                  <div className="border-t border-slate-400 pt-1.5 px-3">
                    {lang === 'bn' ? 'শ্রেণি শিক্ষকের স্বাক্ষর' : 'Class Teacher'}
                  </div>
                  <div className="border-t border-slate-400 pt-1.5 px-3">
                    {lang === 'bn' ? 'অধ্যক্ষ / মুহতামিম' : 'Principal Signature'}
                  </div>
                </div>
              </div>

              {canArchive &&
                onRemoveStudent &&
                canModifyClass(profileStudent.classId) &&
                (!profileStudent.enrollmentStatus || profileStudent.enrollmentStatus === 'active') && (
                  <div className="no-print border-t border-slate-200 bg-slate-50 px-5 sm:px-7 py-3.5">
                    <button
                      type="button"
                      onClick={() => setShowDangerActions((prev) => !prev)}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer"
                    >
                      {showDangerActions
                        ? lang === 'bn'
                          ? 'অপশন লুকান'
                          : 'Hide advanced actions'
                        : lang === 'bn'
                          ? 'আরও অপশন (বিদায় / ছাড়পত্র)'
                          : 'More options (Remove / TC)'}
                    </button>

                    {showDangerActions && (
                      <div className="mt-3 p-3.5 rounded-lg border border-red-200 bg-red-50/70 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <p className="text-xs text-red-900 leading-relaxed">
                          {lang === 'bn'
                            ? 'সতর্কতা: ভুলবশত বিদায় রোধে এই অপশনটি বিস্তারিত প্রোফাইলের ভেতরে রাখা হয়েছে। পরবর্তী ধাপে বিদায়ের ধরন ও কারণ নিশ্চিত করে তবেই তালিকা থেকে মাইনাস করা যাবে।'
                            : 'This action is tucked inside student details to prevent accidental removal. You will confirm the departure reason in the next step.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => {
                            const stu = profileStudent;
                            setShowDangerActions(false);
                            setProfileStudent(null);
                            setRemoveError(null);
                            setRemovingStudent(stu);
                          }}
                          className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-100 cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          <UserMinus className="w-3.5 h-3.5 shrink-0" />
                          <span>
                            {lang === 'bn' ? 'বিদায় / ছাড়পত্র (মাইনাস)' : 'Remove / Issue TC'}
                          </span>
                        </button>
                      </div>
                    )}
                  </div>
                )}
            </div>
          </div>
        );
      })()}

      {/* STUDENT DEPARTURE / SUBTRACTION (মাইনাস) + TRANSFER CERTIFICATE MODAL */}
      {removingStudent && (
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
                    {classMap.get(removingStudent.classId)?.nameBn || removingStudent.classId} ·{' '}
                    {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(removingStudent.classRoll ?? '-', lang)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setRemovingStudent(null)}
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
                  onChange={(e) => setRemoveStatus(e.target.value as typeof removeStatus)}
                  className="w-full min-h-[48px] px-3 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg"
                >
                  <option value="transferred">{lang === 'bn' ? 'ছাড়পত্র / অন্যত্র ভর্তি' : 'Transferred'}</option>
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
                  {[
                    'অভিভাবকের আবেদনে অন্যত্র ভর্তি',
                    'শ্রেণি উত্তীর্ণ / পাঠ সমাপ্ত',
                    'পারিবারিক / ঠিকানা পরিবর্তন',
                  ].map((preset) => (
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
                  {lang === 'bn' ? 'চরিত্র ও আচরণ মূল্যায়ন (TC সনদে থাকবে)' : 'Conduct & Character Note'}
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
                  onClick={() => {
                    setTcModal({
                      student: removingStudent,
                      reason: removeReason,
                      conduct: removeConduct,
                      issueDate: new Date().toISOString().slice(0, 10),
                    });
                  }}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-xl hover:bg-emerald-100 cursor-pointer"
                >
                  <Award className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'ছাড়পত্র (TC) প্রিন্ট প্রিভিউ' : 'Preview & Print TC'}</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRemovingStudent(null)}
                    className="min-h-[40px] px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                  >
                    {t.cancel}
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
                          setRemovingStudent(null);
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
      )}

      {/* OFFICIAL PRINTABLE TRANSFER CERTIFICATE (TC) & TESTIMONIAL */}
      {tcModal && (() => {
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
                    onClick={() => setTcModal(null)}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                  </button>
                  <span className="text-xs font-bold text-[#092C44] truncate">
                    {lang === 'bn'
                      ? 'ছাড়পত্র (TC) ও প্রশংসাপত্র'
                      : 'Transfer Certificate'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      exportPrintableHtmlFile(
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
                    <p className="font-bold text-[#092C44]">
                      TC-{tcModal.student.admissionNo}
                    </p>
                    <p className="text-slate-600">
                      {lang === 'bn' ? 'তারিখ:' : 'Date:'} {tcModal.issueDate}
                    </p>
                  </div>
                </div>

                <div className="leading-loose text-sm bg-[#F6F8FA] border border-slate-200 rounded-xl p-5 space-y-3">
                  <p>
                    এই মর্মে প্রত্যয়ন করা যাচ্ছে যে,{' '}
                    <span className="font-bold text-[#092C44]">{tcModal.student.nameBn}</span>
                    {tcModal.student.nameEn ? ` (${tcModal.student.nameEn})` : ''},{' '}
                    পিতা:{' '}
                    <span className="font-semibold">{tcModal.student.fatherName || tcModal.student.guardianName}</span>,{' '}
                    মাতা:{' '}
                    <span className="font-semibold">{tcModal.student.motherName || '—'}</span>,{' '}
                    জন্ম তারিখ:{' '}
                    <span className="font-mono-tabular font-semibold">{tcModal.student.birthDate || '—'}</span>,{' '}
                    ঠিকানা: {tcModal.student.address || '—'}।
                  </p>
                  <p>
                    সে অত্র মাদ্রাসার{' '}
                    <span className="font-bold text-[#092C44]">
                      {cls ? cls.nameBn : tcModal.student.classId}
                    </span>
                    -এর নিয়মিত শিক্ষার্থী ছিল (শ্রেণি রোল:{' '}
                    <span className="font-mono-tabular font-bold">
                      {formatNumber(tcModal.student.classRoll ?? '-', 'bn')}
                    </span>
                    , ভর্তি নং:{' '}
                    <span className="font-mono-tabular font-bold">{tcModal.student.admissionNo}</span>)।
                    মাদ্রাসায় অধ্যয়নকালে তার স্বভাব-চরিত্র ও আচরণ{' '}
                    <span className="font-bold text-[#136F46]">{tcModal.conduct}</span> ছিল এবং অত্র
                    প্রতিষ্ঠানের কোনো বকেয়া পাওনা নেই।
                  </p>
                  <p className="text-xs text-slate-600">
                    ছাড়পত্র প্রদানের কারণ: <span className="font-semibold text-slate-900">{tcModal.reason}</span>।
                    আমি তার সর্বাঙ্গীণ মঙ্গল ও দ্বীনি-দুনিয়াবি উন্নতি কামনা করি।
                  </p>
                </div>

                <div className="pt-12 flex items-center justify-between gap-6 text-xs text-slate-700">
                  <div className="border-t border-slate-400 pt-1.5 px-4">
                    {lang === 'bn' ? 'অফিস সহকারী / শ্রেণি শিক্ষক' : 'Office / Class Teacher'}
                  </div>
                  <div className="border-t border-slate-400 pt-1.5 px-4 text-right font-semibold text-[#092C44]">
                    {lang === 'bn' ? 'অধ্যক্ষ / মুহতামিম (সিল ও স্বাক্ষর)' : 'Principal / Muhtamim'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
