import { Fragment, useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowUpDown,
  Award,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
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
  RotateCcw,
  Search,
  UserMinus,
  Users,
  X,
} from 'lucide-react';
import {
  buildGuardianReminderText,
  formatNumber,
  getApplicableDocs,
  getMissingDocs,
  isActiveStudent,
  isPhoneLikeQuery,
  resolveSiblingFeePlan,
  studentMatchesSearch,
  toLatinDigits,
  UI_TEXT,
} from '../lib/i18n';
import { normalizeExamYear, resultTerm } from '../lib/reportCard';
import { getAssetUrl } from '../lib/appVersion';
import { trashDaysLeft } from '../lib/trash';
import {
  getLastInteractionElement,
  restoreScrollAndOrigin,
  useBackLayer,
} from '../lib/backNavigation';
import { todayLocalDateKey } from '../lib/calendar';
import { exportPrintablePdfFile, triggerSmartPrint } from '../lib/printDocument';
import { exportStudentsCsv } from '../lib/workspaceService';
import {
  findPromotionRollbackConflicts,
  isPromotedStudent,
} from '../lib/promotionLifecycle';
import { EnrollmentTimeline } from './EnrollmentTimeline';
import { PromotionSlipModal } from './v2/PromotionSlipModal';
import { TeacherStudentDirectModal } from './v2/TeacherStudentDirectModal';
import type {
  AcademicClass,
  DocumentType,
  ExamResult,
  FeePayment,
  LangMode,
  EnrollmentStatus,
  StudentAdmission,
  StudentEnrollmentHistory,
  StudentFormPayload,
} from '../types/madrasa';

interface StudentsAndMissingViewProps {
  mode: 'students' | 'missing_docs';
  madrasaName: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  examResults?: ExamResult[];
  canArchive?: boolean;
  onRestoreStudent?: (student: StudentAdmission) => Promise<void>;
  onUpdateClassRolls?: (
    cls: AcademicClass,
    changes: Array<{ student: StudentAdmission; newRoll: number }>
  ) => Promise<number>;
  editableClassIds: string[] | null;
  /** Teacher directory view: blocks admin/destructive mutations when true. */
  readOnly?: boolean;
  /** Allows viewing full student details (parents, guardian phone, address, DOB, birth reg) even when readOnly is true. */
  canViewFullDetails?: boolean;
  /** Enables 2-step direct add/edit modal for teachers across all classes without approval wait. */
  directEditMode?: boolean;
  onDirectSaveStudent?: (input: {
    mode: 'add' | 'edit';
    existingStudent: StudentAdmission | null;
    payload: StudentFormPayload;
  }) => Promise<void>;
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
  feePayments?: FeePayment[];
  academicYear?: string;
  canRollbackPromotion?: boolean;
  onRollbackPromotion?: (students: StudentAdmission[], reasonBn?: string) => Promise<number>;
  focusedStudentId?: string | null;
  onClearFocusedStudent?: () => void;
  onNotify?: (msg: string) => void;
}

function formatGuardianRelation(relation: string | undefined, lang: LangMode): string {
  if (!relation) return '';
  if (lang === 'bn') return relation;
  const map: Record<string, string> = {
    পিতা: 'Father',
    মাতা: 'Mother',
    'বড় ভাই': 'Brother',
    'বড় ভাই': 'Brother',
    ভাই: 'Brother',
    বোন: 'Sister',
    চাচা: 'Uncle',
    মামা: 'Maternal Uncle',
    দাদা: 'Grandfather',
    নানা: 'Maternal Grandfather',
    খালা: 'Aunt',
    ফুফু: 'Aunt',
    অন্যান্য: 'Other',
  };
  return map[relation.trim()] || relation;
}

export function StudentsAndMissingView({
  mode,
  madrasaName,
  classes,
  docTypes,
  students,
  enrollmentHistory = [],
  examResults = [],
  canArchive = false,
  onRestoreStudent,
  onUpdateClassRolls,
  editableClassIds,
  readOnly = false,
  canViewFullDetails,
  directEditMode = false,
  onDirectSaveStudent,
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
  feePayments = [],
  academicYear,
  canRollbackPromotion = false,
  onRollbackPromotion,
  focusedStudentId,
  onClearFocusedStudent,
  onNotify,
}: StudentsAndMissingViewProps) {
  const t = UI_TEXT[lang];
  const showFullInfo = canViewFullDetails ?? !readOnly;
  const [directModal, setDirectModal] = useState<{
    open: boolean;
    mode: 'add' | 'edit';
    student: StudentAdmission | null;
    classId?: string;
  }>({ open: false, mode: 'add', student: null });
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
  const deferredSearchQuery = useDeferredValue(searchQuery);
  const [visibleCount, setVisibleCount] = useState(50);
  const [rosterFilter, setRosterFilter] = useState<'all' | 'existing' | 'new' | 'promoted' | 'archived'>('all');
  const [selectedPromoIds, setSelectedPromoIds] = useState<string[]>([]);
  const [slipModalStudents, setSlipModalStudents] = useState<StudentAdmission[] | null>(null);
  const [generatingSlipPdf, setGeneratingSlipPdf] = useState(false);
  const [rollbackTargets, setRollbackTargets] = useState<StudentAdmission[] | null>(null);
  const [rollbackReason, setRollbackReason] = useState('ভুল শ্রেণিতে প্রোমোশন হওয়ায় পূর্বের শ্রেণিতে ফেরানো');
  const [rollbackBusy, setRollbackBusy] = useState(false);
  const [rollbackError, setRollbackError] = useState<string | null>(null);
  const slipSheetRef = useRef<HTMLDivElement | null>(null);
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
  const [rollModalClass, setRollModalClass] = useState<AcademicClass | null>(null);
  const [rollRows, setRollRows] = useState<
    Array<{
      student: StudentAdmission;
      result?: ExamResult;
      newRoll: number;
    }>
  >([]);
  const [rollBusy, setRollBusy] = useState(false);
  const [rollError, setRollError] = useState<string | null>(null);

  const [enteredClassFromAll, setEnteredClassFromAll] = useState(false);

  const profileSheetRef = useRef<HTMLDivElement | null>(null);
  const profileScrollRef = useRef<HTMLDivElement | null>(null);
  const tcReturnStudentRef = useRef<StudentAdmission | null>(null);
  const lastFocusedStudentIdRef = useRef<string | null>(null);
  const allClassesScrollYRef = useRef<number>(0);
  const lastClassTriggerRef = useRef<HTMLElement | null>(null);
  const tcSheetRef = useRef<HTMLDivElement | null>(null);
  const rosterPrintRef = useRef<HTMLDivElement | null>(null);
  const classSummaryPrintRef = useRef<HTMLDivElement | null>(null);

  const returnToAllClasses = () => {
    setEnteredClassFromAll(false);
    onClassFilterChange('all');
    setSearchQuery('');
    setRosterFilter('all');
    setStatusFilter('all');
    onMissingDocFilterChange('all');
    restoreScrollAndOrigin(allClassesScrollYRef.current, lastClassTriggerRef.current);
  };

  const closeTcModal = () => {
    setTcModal(null);
    if (tcReturnStudentRef.current) {
      const returnStu = tcReturnStudentRef.current;
      tcReturnStudentRef.current = null;
      setProfileStudent(returnStu);
    }
  };

  const closeRemovingToProfile = () => {
    const stu = removingStudent;
    setRemovingStudent(null);
    if (stu) setProfileStudent(stu);
  };

  useBackLayer(
    mode === 'students' && selectedClassId !== 'all' && enteredClassFromAll,
    'students-class-drilldown',
    returnToAllClasses
  );
  useBackLayer(Boolean(profileStudent), 'student-profile-modal', () => {
    setShowDangerActions(false);
    setProfileStudent(null);
  });
  useBackLayer(Boolean(removingStudent), 'student-remove-modal', closeRemovingToProfile);
  useBackLayer(Boolean(tcModal), 'student-tc-modal', closeTcModal);
  useBackLayer(Boolean(rollModalClass), 'students-roll-position-modal', () =>
    setRollModalClass(null)
  );
  useBackLayer(Boolean(rollbackTargets), 'students-rollback-modal', () =>
    setRollbackTargets(null)
  );

  // Fallback index for students promoted before snapshot fields existed.
  const historyPromotedStudentIds = useMemo(() => {
    const ids = new Set<string>();
    for (const h of enrollmentHistory) {
      if (h.eventType === 'promoted') {
        const stu = students.find((s) => s.id === h.studentId);
        if (stu && stu.classId === h.classId && isActiveStudent(stu)) {
          ids.add(h.studentId);
        }
      }
    }
    return ids;
  }, [enrollmentHistory, students]);

  const isStudentPromotedDisplay = (stu: StudentAdmission) =>
    isPromotedStudent(stu) || historyPromotedStudentIds.has(stu.id);

  const promotedRollbackConflicts = useMemo(() => {
    if (!rollbackTargets || rollbackTargets.length === 0) return null;
    return findPromotionRollbackConflicts({
      students: rollbackTargets,
      examResults,
      feePayments,
    });
  }, [rollbackTargets, examResults, feePayments]);

  const handleConfirmRollback = async () => {
    if (!rollbackTargets || !onRollbackPromotion) return;
    const eligible = rollbackTargets.filter((s) => Boolean(s.promotedFromClassId));
    if (eligible.length === 0) {
      setRollbackError(
        lang === 'bn'
          ? 'নির্বাচিত শিক্ষার্থীদের পূর্বের শ্রেণির স্ন্যাপশট তথ্য নেই।'
          : 'Selected students do not have prior-class snapshot data.'
      );
      return;
    }
    setRollbackBusy(true);
    setRollbackError(null);
    try {
      const done = await onRollbackPromotion(eligible, rollbackReason.trim() || undefined);
      if (done > 0) {
        setSelectedPromoIds((prev) => prev.filter((id) => !eligible.some((s) => s.id === id)));
        setRollbackTargets(null);
        setProfileStudent(null);
      }
    } catch (err) {
      setRollbackError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রোলব্যাক করা যায়নি।'
            : 'Could not rollback promotion.'
      );
    } finally {
      setRollbackBusy(false);
    }
  };

  const openRollModal = (cls: AcademicClass) => {
    const latestAnnualByStudent = new Map<string, ExamResult>();
    for (const r of examResults) {
      if (resultTerm(r) !== 'annual') continue;
      const prev = latestAnnualByStudent.get(r.studentId);
      if (!prev) {
        latestAnnualByStudent.set(r.studentId, r);
        continue;
      }
      if (r.classId === cls.id && prev.classId !== cls.id) {
        latestAnnualByStudent.set(r.studentId, r);
        continue;
      }
      if (
        prev.classId === r.classId &&
        normalizeExamYear(r.examYear) > normalizeExamYear(prev.examYear)
      ) {
        latestAnnualByStudent.set(r.studentId, r);
      }
    }
    const activeInClass = students
      .filter((s) => s.classId === cls.id && isActiveStudent(s))
      .sort((a, b) => {
        const rA = a.classRoll ?? 9999;
        const rB = b.classRoll ?? 9999;
        if (rA !== rB) return rA - rB;
        return (a.nameBn || '').localeCompare(b.nameBn || '', 'bn');
      });
    setRollRows(
      activeInClass.map((student, idx) => ({
        student,
        result: latestAnnualByStudent.get(student.id),
        newRoll: Number(student.classRoll) > 0 ? Number(student.classRoll) : idx + 1,
      }))
    );
    setRollError(null);
    setRollModalClass(cls);
  };

  const applyRollPreset = (preset: 'merit' | 'name' | 'sequential' | 'current_order') => {
    setRollRows((prev) => {
      const next = [...prev];
      if (preset === 'merit') {
        next.sort((a, b) => {
          const passA = a.result ? (a.result.passed ? 1 : 0) : 1;
          const passB = b.result ? (b.result.passed ? 1 : 0) : 1;
          if (passB !== passA) return passB - passA;
          const scoreA = a.result?.totalObtained ?? -1;
          const scoreB = b.result?.totalObtained ?? -1;
          if (scoreB !== scoreA) return scoreB - scoreA;
          return (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999);
        });
      } else if (preset === 'name') {
        next.sort((a, b) => (a.student.nameBn || '').localeCompare(b.student.nameBn || '', 'bn'));
      } else if (preset === 'sequential') {
        next.sort((a, b) => a.newRoll - b.newRoll);
      }
      return next.map((row, idx) => ({ ...row, newRoll: idx + 1 }));
    });
  };

  const moveRollRow = (index: number, delta: -1 | 1) => {
    const targetIdx = index + delta;
    if (targetIdx < 0 || targetIdx >= rollRows.length) return;
    setRollRows((prev) => {
      const copy = [...prev];
      const a = copy[index];
      const b = copy[targetIdx];
      const rollA = a.newRoll;
      const rollB = b.newRoll;
      copy[index] = {
        ...b,
        newRoll: rollA !== rollB ? rollA : index + 1,
      };
      copy[targetIdx] = {
        ...a,
        newRoll: rollA !== rollB ? rollB : targetIdx + 1,
      };
      return copy;
    });
  };

  const handleSaveClassRolls = async () => {
    if (!rollModalClass || !onUpdateClassRolls) return;
    setRollBusy(true);
    setRollError(null);
    try {
      await onUpdateClassRolls(
        rollModalClass,
        rollRows.map((r) => ({ student: r.student, newRoll: r.newRoll }))
      );
      setRollModalClass(null);
    } catch (err) {
      setRollError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'রোল সংরক্ষণ করা যায়নি।'
            : 'Could not save rolls.'
      );
    } finally {
      setRollBusy(false);
    }
  };

  useEffect(() => {
    setShowDangerActions(false);
    if (profileStudent && profileScrollRef.current) {
      profileScrollRef.current.scrollTop = 0;
    }
  }, [profileStudent?.id]);

  // #44: Open student profile directly when selected from Global Search
  useEffect(() => {
    if (!focusedStudentId) {
      lastFocusedStudentIdRef.current = null;
      return;
    }
    if (lastFocusedStudentIdRef.current === focusedStudentId) return;
    const match = students.find((s) => s.id === focusedStudentId);
    if (!match) {
      // Students may not have loaded yet; only give up once we have a
      // non-empty list that definitely does not contain the student.
      if (students.length > 0) onClearFocusedStudent?.();
      return;
    }
    lastFocusedStudentIdRef.current = focusedStudentId;
    setSearchQuery('');
    setRosterFilter('all');
    setStatusFilter('all');
    onMissingDocFilterChange('all');
    onClassFilterChange(match.classId);
    setExpandedStudentId(match.id);
    setProfileStudent(match);
    onClearFocusedStudent?.();
  }, [focusedStudentId, students, onClearFocusedStudent, onClassFilterChange, onMissingDocFilterChange]);

  useEffect(() => {
    if (filterResetNonce > 0) {
      setRosterFilter('all');
      setStatusFilter('all');
      setSearchQuery('');
      // #29: Reset stale empty class filter when entering from main navigation
      if (selectedClassId !== 'all') {
        const hasActiveInSelected = students.some(
          (s) => s.classId === selectedClassId && isActiveStudent(s)
        );
        if (!hasActiveInSelected) {
          onClassFilterChange('all');
        }
      }
    }
  }, [filterResetNonce]);

  useEffect(() => { setVisibleCount(50); }, [searchQuery, selectedClassId, selectedMissingDocId, rosterFilter, statusFilter, mode]);

  const effectiveStatusFilter = mode === 'missing_docs' ? 'incomplete' : statusFilter;
  const effectiveRosterFilter = mode === 'missing_docs' ? 'new' : rosterFilter;

  const canModifyClass = (classId: string) =>
    !readOnly && (!editableClassIds || editableClassIds.includes(classId));

  const classSummaryRows = useMemo(() => {
    const countsByClass = new Map<
      string,
      { active: number; existing: number; newCount: number; archived: number }
    >();
    for (const s of students) {
      const bucket = countsByClass.get(s.classId) || {
        active: 0,
        existing: 0,
        newCount: 0,
        archived: 0,
      };
      if (!isActiveStudent(s)) {
        bucket.archived += 1;
      } else {
        bucket.active += 1;
        if (s.studentType === 'existing') bucket.existing += 1;
        else bucket.newCount += 1;
      }
      countsByClass.set(s.classId, bucket);
    }
    return sortedClasses.map((cls) => {
      const counts = countsByClass.get(cls.id) || {
        active: 0,
        existing: 0,
        newCount: 0,
        archived: 0,
      };
      return {
        cls,
        ...counts,
      };
    });
  }, [students, sortedClasses]);

  const totalSummary = useMemo(() => {
    return classSummaryRows.reduce(
      (acc, row) => {
        acc.active += row.active;
        acc.existing += row.existing;
        acc.newCount += row.newCount;
        acc.archived += row.archived;
        return acc;
      },
      { active: 0, existing: 0, newCount: 0, archived: 0 }
    );
  }, [classSummaryRows]);

  const isClassOverviewMode =
    mode === 'students' &&
    selectedClassId === 'all' &&
    !searchQuery.trim() &&
    rosterFilter === 'all' &&
    statusFilter === 'all' &&
    selectedMissingDocId === 'all';

  const isGlobalSearchMode =
    mode === 'students' &&
    selectedClassId === 'all' &&
    searchQuery.trim().length > 0 &&
    rosterFilter !== 'archived';

  const isInsideClassMode = mode === 'students' && selectedClassId !== 'all';
  const selectedClassObj = isInsideClassMode ? classMap.get(selectedClassId) : undefined;
  const selectedClassSummary = isInsideClassMode
    ? classSummaryRows.find((r) => r.cls.id === selectedClassId)
    : undefined;

  const filteredStudents = useMemo(() => {
    const q = searchQuery.trim();

    const list = students.filter((s) => {
      if (selectedClassId !== 'all' && s.classId !== selectedClassId) return false;

      const sType = s.studentType === 'existing' ? 'existing' : 'new';
      const isArchived = !isActiveStudent(s);
      if (effectiveRosterFilter === 'archived') {
        if (!isArchived) return false;
      } else if (effectiveRosterFilter === 'promoted') {
        if (isArchived || !isStudentPromotedDisplay(s)) return false;
      } else {
        if (isArchived) return false;
        if (effectiveRosterFilter !== 'all' && sType !== effectiveRosterFilter) return false;
      }

      const { missingRequired } = getMissingDocs(s, sortedDocs);
      const hasCoreInfo = Boolean(
        s.fatherName?.trim() && s.motherName?.trim() && s.birthDate?.trim()
      );
      const isComplete = missingRequired.length === 0 && hasCoreInfo;

      if (effectiveStatusFilter === 'complete' && !isComplete) return false;
      if (effectiveStatusFilter === 'incomplete' && isComplete) return false;

      if (selectedMissingDocId !== 'all' && effectiveStatusFilter !== 'complete') {
        if (sType === 'existing') return false;
        const applicable = getApplicableDocs(sortedDocs, s.classId);
        const isApp = applicable.some((d) => d.id === selectedMissingDocId);
        if (!isApp || (s.submittedDocIds || []).includes(selectedMissingDocId)) return false;
      }

      if (q && !studentMatchesSearch(s, q)) {
        return false;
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
    deferredSearchQuery,
    sortedDocs,
    classMap,
  ]);

  const otherClassSearchCount = useMemo(() => {
    const q = deferredSearchQuery.trim();
    if (!q || selectedClassId === 'all') return 0;
    return students.filter(
      (s) =>
        s.classId !== selectedClassId &&
        isActiveStudent(s) &&
        studentMatchesSearch(s, q)
    ).length;
  }, [students, selectedClassId, deferredSearchQuery]);

  const archivedSearchCount = useMemo(() => {
    const q = deferredSearchQuery.trim();
    if (!q || effectiveRosterFilter === 'archived') return 0;
    return students.filter((s) => !isActiveStudent(s) && studentMatchesSearch(s, q)).length;
  }, [students, deferredSearchQuery, effectiveRosterFilter]);

  type GroupedSearchItem =
    | {
        kind: 'family';
        familyId: string;
        siblings: StudentAdmission[];
        matchedIds: Set<string>;
        primaryPhone: string;
        secondaryPhone: string;
        guardianLabel: string;
      }
    | {
        kind: 'single';
        student: StudentAdmission;
      };

  const groupedSearchResults = useMemo<GroupedSearchItem[]>(() => {
    if (!deferredSearchQuery.trim() || effectiveRosterFilter === 'archived') return [];
    const seenGroups = new Set<string>();
    const out: GroupedSearchItem[] = [];
    const matchedIdSet = new Set(filteredStudents.map((s) => s.id));

    for (const stu of filteredStudents) {
      const sibInfo = siblingPlan.byStudentId.get(stu.id);
      if (sibInfo?.isLinked && sibInfo.siblings.length > 1) {
        if (seenGroups.has(sibInfo.groupId)) continue;
        seenGroups.add(sibInfo.groupId);
        const firstWithPhone = sibInfo.siblings.find((m) => m.guardianPhone?.trim()) || stu;
        const firstWithFather = sibInfo.siblings.find((m) => m.fatherName?.trim()) || stu;
        out.push({
          kind: 'family',
          familyId: sibInfo.groupId,
          siblings: sibInfo.siblings,
          matchedIds: matchedIdSet,
          primaryPhone: firstWithPhone.guardianPhone || '',
          secondaryPhone: firstWithPhone.guardianPhone2 || '',
          guardianLabel: firstWithFather.fatherName?.trim()
            ? `${lang === 'bn' ? 'পিতা:' : 'Father:'} ${firstWithFather.fatherName.trim()}`
            : firstWithFather.guardianName || '',
        });
      } else {
        out.push({ kind: 'single', student: stu });
      }
    }
    return out;
  }, [filteredStudents, deferredSearchQuery, effectiveRosterFilter, siblingPlan, lang]);

  const visibleStudents = filteredStudents.slice(0, visibleCount);

  const renderSiblingInlineList = (stu: StudentAdmission) => {
    const sibInfo = siblingPlan.byStudentId.get(stu.id);
    if (!sibInfo?.isLinked) return null;
    const otherSiblings = sibInfo.siblings.filter((s) => s.id !== stu.id);
    if (otherSiblings.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1 mt-1 text-[11px] text-[#136F46]">
        <span className="font-semibold">
          {lang === 'bn' ? 'সহোদর:' : 'Siblings:'}
        </span>
        {otherSiblings.map((sib) => {
          const sibCls = classMap.get(sib.classId);
          return (
            <button
              key={sib.id}
              type="button"
              onClick={() => setProfileStudent(sib)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[#092C44] hover:bg-emerald-100 cursor-pointer"
            >
              <span className="font-semibold">{lang === 'bn' ? sib.nameBn : sib.nameEn || sib.nameBn}</span>
              <span className="text-slate-600">
                ({sibCls ? (lang === 'bn' ? sibCls.nameBn : sibCls.nameEn) : sib.classId})
              </span>
            </button>
          );
        })}
      </div>
    );
  };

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

  const handleClassChange = (classId: string) => {
    if (mode === 'students' && classId === 'all') {
      returnToAllClasses();
      return;
    }
    if (mode === 'students' && !isInsideClassMode && classId !== 'all') {
      allClassesScrollYRef.current = typeof window !== 'undefined' ? window.scrollY || 0 : 0;
      lastClassTriggerRef.current = getLastInteractionElement();
      setEnteredClassFromAll(true);
    }
    onClassFilterChange(classId);
    if (mode === 'students') {
      // Choosing a class must open that class list immediately, even if a
      // search / roster / document filter was hiding everyone in it.
      setSearchQuery('');
      setRosterFilter('all');
      setStatusFilter('all');
      onMissingDocFilterChange('all');
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const handleMissingDocChange = (docId: string) => {
    onMissingDocFilterChange(docId);
    if (mode === 'students') {
      // Keep the dropdown and the সব/সম্পূর্ণ/অসম্পূর্ণ tabs in sync.
      setStatusFilter(docId === 'all' ? 'all' : 'incomplete');
    }
  };

  const anyPrintOverlayOpen = Boolean(
    profileStudent || tcModal || slipModalStudents || directModal.open
  );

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
                : !showFullInfo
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
        {isInsideClassMode && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={returnToAllClasses}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-lg cursor-pointer shrink-0"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'সকল শ্রেণি' : 'All Classes'}</span>
              </button>
              <div className="min-w-0">
                <h2 className="font-display text-base font-bold text-[#092C44] truncate">
                  {selectedClassObj
                    ? lang === 'bn'
                      ? selectedClassObj.nameBn
                      : selectedClassObj.nameEn
                    : selectedClassId}
                </h2>
                <p className="text-xs text-slate-600 font-mono-tabular">
                  {lang === 'bn'
                    ? `মোট: ${formatNumber(selectedClassSummary?.active ?? 0, 'bn')} জন · পূর্ববর্তী: ${formatNumber(selectedClassSummary?.existing ?? 0, 'bn')} · নতুন: ${formatNumber(selectedClassSummary?.newCount ?? 0, 'bn')}`
                    : `Total: ${selectedClassSummary?.active ?? 0} · Prev: ${selectedClassSummary?.existing ?? 0} · New: ${selectedClassSummary?.newCount ?? 0}`}
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={lang === 'bn' ? 'শিক্ষার্থী খুঁজুন' : 'Search students'}
              placeholder={
                lang === 'bn'
                  ? 'মোবাইল নম্বর, নাম, রোল বা পিতার নাম লিখুন...'
                  : t.searchPlaceholder
              }
              className="w-full min-h-[48px] pl-10 pr-9 py-2 text-base bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:bg-white focus:border-[#092C44]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={lang === 'bn' ? 'খোঁজা মুছুন' : 'Clear search'}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isClassOverviewMode && totalSummary.archived > 0 && (
              <button
                type="button"
                onClick={() => setRosterFilter('archived')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer whitespace-nowrap"
              >
                <span>
                  {lang === 'bn'
                    ? `আর্কাইভ (${formatNumber(totalSummary.archived, 'bn')})`
                    : `Archived (${totalSummary.archived})`}
                </span>
              </button>
            )}
            {!readOnly && !isClassOverviewMode && (
              <button
                type="button"
                onClick={() => exportStudentsCsv(filteredStudents, sortedClasses, sortedDocs, lang, onNotify)}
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
                  targetElement: isClassOverviewMode
                    ? classSummaryPrintRef.current
                    : rosterPrintRef.current,
                  title: isClassOverviewMode
                    ? lang === 'bn'
                      ? 'শ্রেণিভিত্তিক মোট শিক্ষার্থী তালিকা'
                      : 'Class-wise Student Summary'
                    : mode === 'missing_docs'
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
            {mode === 'students' &&
              isInsideClassMode &&
              selectedClassObj &&
              !readOnly &&
              canModifyClass(selectedClassId) &&
              onUpdateClassRolls && (
                <button
                  type="button"
                  onClick={() => openRollModal(selectedClassObj)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#092C44] bg-amber-50 border border-amber-300 rounded-lg hover:bg-amber-100 cursor-pointer whitespace-nowrap"
                >
                  <ArrowUpDown className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'রোল ও পজিশন সাজান' : 'Rolls & Positions'}</span>
                </button>
              )}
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
            {readOnly && directEditMode && onDirectSaveStudent && (
              <button
                type="button"
                onClick={() =>
                  setDirectModal({
                    open: true,
                    mode: 'add',
                    student: null,
                    classId: selectedClassId !== 'all' ? selectedClassId : undefined,
                  })
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নতুন শিক্ষার্থী' : 'Add Student'}</span>
              </button>
            )}
          </div>
        </div>

        {(
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <select
              value={selectedClassId}
              onChange={(e) => handleClassChange(e.target.value)}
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
              <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'all', bn: 'মোট তালিকা', en: 'All Students' },
                    { id: 'existing', bn: 'পূর্ববর্তী', en: 'Previous' },
                    { id: 'new', bn: 'নতুন ভর্তি', en: 'New Admissions' },
                    { id: 'promoted', bn: 'উত্তীর্ণ', en: 'Promoted' },
                    { id: 'archived', bn: 'মোছা/আর্কাইভ (৩০ দিন ফেরত)', en: 'Trash / Archive (30d restore)' },
                  ] as const
                ).map((seg) => (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => {
                      setRosterFilter(seg.id);
                      if (seg.id !== 'promoted') setSelectedPromoIds([]);
                    }}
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
              onChange={(e) => handleMissingDocChange(e.target.value)}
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
                    onClick={() => {
                      setStatusFilter(tab);
                      if (tab === 'all' || tab === 'complete') {
                        onMissingDocFilterChange('all');
                      }
                    }}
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
        )}

        {mode === 'students' && rosterFilter === 'promoted' && filteredStudents.length > 0 && (
          <div className="no-print bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 font-bold text-[#092C44] cursor-pointer">
                <input
                  type="checkbox"
                  checked={filteredStudents.length > 0 && filteredStudents.every((s) => selectedPromoIds.includes(s.id))}
                  onChange={(e) => {
                    if (e.target.checked) {
                      setSelectedPromoIds(filteredStudents.map((s) => s.id));
                    } else {
                      setSelectedPromoIds([]);
                    }
                  }}
                  className="w-4 h-4 accent-[#136F46] cursor-pointer"
                />
                <span>
                  {lang === 'bn'
                    ? `সব নির্বাচন (${formatNumber(selectedPromoIds.length, 'bn')}/${formatNumber(filteredStudents.length, 'bn')})`
                    : `Select All (${selectedPromoIds.length}/${filteredStudents.length})`}
                </span>
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  triggerSmartPrint({
                    targetElement: rosterPrintRef.current,
                    title: lang === 'bn' ? 'উত্তীর্ণ_শিক্ষার্থী_তালিকা' : 'Promoted_Students_List',
                    lang,
                    onNotify,
                  })
                }
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'তালিকা প্রিন্ট' : 'Print List'}</span>
              </button>
              <button
                type="button"
                disabled={generatingSlipPdf}
                onClick={() => {
                  const targets = selectedPromoIds.length > 0
                    ? filteredStudents.filter((s) => selectedPromoIds.includes(s.id))
                    : filteredStudents;
                  setSlipModalStudents(targets);
                }}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
              >
                <Award className="w-3.5 h-3.5" />
                <span>
                  {lang === 'bn'
                    ? selectedPromoIds.length > 0
                      ? `উত্তীর্ণ স্লিপ (${formatNumber(selectedPromoIds.length, 'bn')} জন)`
                      : 'সব উত্তীর্ণ স্লিপ / PDF'
                    : selectedPromoIds.length > 0
                      ? `Promotion Slips (${selectedPromoIds.length})`
                      : 'All Slips / PDF'}
                </span>
              </button>
              {canRollbackPromotion && onRollbackPromotion && selectedPromoIds.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRollbackError(null);
                    setRollbackTargets(
                      filteredStudents.filter((s) => selectedPromoIds.includes(s.id) && Boolean(s.promotedFromClassId))
                    );
                  }}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn'
                      ? `পূর্বের শ্রেণিতে ফেরান (${formatNumber(selectedPromoIds.length, 'bn')})`
                      : `Rollback (${selectedPromoIds.length})`}
                  </span>
                </button>
              )}
            </div>
          </div>
        )}

        {readOnly && !isClassOverviewMode && (
          <div className="no-print bg-emerald-50/70 border border-emerald-200/80 rounded-lg px-3.5 py-2 text-xs text-emerald-950 flex flex-wrap items-center justify-between gap-2">
            <span>
              {showFullInfo
                ? directEditMode
                  ? lang === 'bn'
                    ? 'সকল শ্রেণির শিক্ষার্থীর পূর্ণ তথ্য দেখা ও ২ ধাপে সরাসরি পরিবর্তন/সংযোজন করা যাবে। প্রতিটি পরিবর্তন স্বয়ংক্রিয়ভাবে অ্যাক্টিভিটি লগে সংরক্ষিত হয়।'
                    : 'Full student details are visible across all classes with direct 2-step editing. Every change is recorded automatically in the activity log.'
                  : lang === 'bn'
                    ? 'সকল শ্রেণির শিক্ষার্থীর পূর্ণ তথ্য দেখা যাচ্ছে (শুধু দেখার মোড)।'
                    : 'Viewing full student details across all classes (read-only mode).'
                : lang === 'bn'
                  ? 'একাডেমিক শিক্ষার্থী তালিকা — অভিভাবকের ব্যক্তিগত মোবাইল নম্বর ও ঠিকানা শুধু অফিসে সংরক্ষিত।'
                  : 'Academic student roster — private guardian phone numbers & addresses are kept with the office.'}
            </span>
            <span className="font-semibold text-emerald-800">
              {showFullInfo
                ? directEditMode
                  ? lang === 'bn'
                    ? 'সরাসরি সম্পাদনা চালু'
                    : 'Direct edit enabled'
                  : lang === 'bn'
                    ? 'পূর্ণ তথ্য দৃশ্যমান'
                    : 'Full details visible'
                : lang === 'bn'
                  ? 'সকল শ্রেণি দেখার অনুমতি'
                  : 'All classes visible'}
            </span>
          </div>
        )}
      </div>

      {/* LEVEL 1: Clean Class-by-Class Total Summary ONLY (Nothing else below!) */}
      {isClassOverviewMode ? (
        <div
          ref={classSummaryPrintRef}
          className={`${anyPrintOverlayOpen ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
        >
          <div className="px-4 sm:px-5 py-3.5 bg-[#092C44] text-white flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#E5A913] shrink-0" />
              <h2 className="font-display text-sm sm:text-base font-bold">
                {lang === 'bn'
                  ? 'শ্রেণিভিত্তিক শিক্ষার্থী তালিকা'
                  : 'Class-wise Student Totals'}
              </h2>
            </div>
            <div className="font-mono-tabular text-xs sm:text-sm font-bold text-[#FDE68A]">
              {lang === 'bn'
                ? `মোট শিক্ষার্থী: ${formatNumber(totalSummary.active, 'bn')} জন`
                : `Total Students: ${totalSummary.active}`}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-600">
                  <th className="py-3 pl-4 sm:pl-5 pr-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                  <th className="py-3 px-3 text-center">{lang === 'bn' ? 'মোট শিক্ষার্থী' : 'Total'}</th>
                  <th className="py-3 px-3 text-center hidden sm:table-cell">
                    {lang === 'bn' ? 'পূর্ববর্তী' : 'Previous'}
                  </th>
                  <th className="py-3 px-3 text-center hidden sm:table-cell">
                    {lang === 'bn' ? 'নতুন ভর্তি' : 'New'}
                  </th>
                  <th className="no-print py-3 pl-3 pr-4 sm:pr-5 text-right">
                    {lang === 'bn' ? 'বিস্তারিত' : 'Details'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {classSummaryRows.map((row) => (
                  <tr
                    key={row.cls.id}
                    onClick={() => handleClassChange(row.cls.id)}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-3 pl-4 sm:pl-5 pr-3 font-bold text-[#092C44]">
                      {lang === 'bn' ? row.cls.nameBn : row.cls.nameEn}
                    </td>
                    <td className="py-3 px-3 text-center">
                      <span className="font-mono-tabular font-extrabold text-base text-[#092C44]">
                        {formatNumber(row.active, lang)}
                      </span>
                      <span className="text-xs text-slate-500 ml-1">
                        {lang === 'bn' ? 'জন' : ''}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-center font-mono-tabular text-slate-600 hidden sm:table-cell">
                      {formatNumber(row.existing, lang)}
                    </td>
                    <td className="py-3 px-3 text-center font-mono-tabular text-[#136F46] font-semibold hidden sm:table-cell">
                      {formatNumber(row.newCount, lang)}
                    </td>
                    <td className="no-print py-3 pl-3 pr-4 sm:pr-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleClassChange(row.cls.id);
                        }}
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-lg hover:bg-[#092C44] hover:text-white transition-colors cursor-pointer"
                      >
                        <span>{lang === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-[#092C44]/30 font-bold text-[#092C44] text-sm">
                  <td className="py-3 pl-4 sm:pl-5 pr-3">
                    {lang === 'bn'
                      ? `সর্বমোট (${formatNumber(classSummaryRows.length, 'bn')}টি শ্রেণি)`
                      : `Grand Total (${classSummaryRows.length} classes)`}
                  </td>
                  <td className="py-3 px-3 text-center font-mono-tabular text-base">
                    {formatNumber(totalSummary.active, lang)} {lang === 'bn' ? 'জন' : ''}
                  </td>
                  <td className="py-3 px-3 text-center font-mono-tabular hidden sm:table-cell">
                    {formatNumber(totalSummary.existing, lang)}
                  </td>
                  <td className="py-3 px-3 text-center font-mono-tabular text-[#136F46] hidden sm:table-cell">
                    {formatNumber(totalSummary.newCount, lang)}
                  </td>
                  <td className="no-print py-3 pl-3 pr-4 sm:pr-5" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : isGlobalSearchMode ? (
        /* LEVEL 1B: Global Search Results (Siblings grouped together with their classes!) */
        <div
          ref={rosterPrintRef}
          className={`${anyPrintOverlayOpen ? 'no-print ' : ''}space-y-3 print-clean-container`}
        >
          {groupedSearchResults.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
              <Search className="w-8 h-8 text-slate-300 mx-auto" />
              <h3 className="text-sm font-semibold text-slate-900">
                {lang === 'bn'
                  ? `"${searchQuery}" দিয়ে কোনো সক্রিয় শিক্ষার্থী পাওয়া যায়নি`
                  : `No active student found for "${searchQuery}"`}
              </h3>
              {!showFullInfo && isPhoneLikeQuery(searchQuery) && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2 max-w-md mx-auto">
                  {lang === 'bn'
                    ? 'অভিভাবকের মোবাইল নম্বর দিয়ে খোঁজার সুবিধা নিরাপত্তার কারণে শুধু অফিস / অ্যাডমিন অ্যাকাউন্টে চালু আছে। নাম বা রোল দিয়ে খুঁজুন।'
                    : 'Searching by private guardian mobile number is available only in Office / Admin accounts. Please search by name or roll.'}
                </p>
              )}
              <div className="flex flex-wrap items-center justify-center gap-2">
                {archivedSearchCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setRosterFilter('archived')}
                    className="min-h-[40px] px-4 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer"
                  >
                    {lang === 'bn'
                      ? `আর্কাইভে ${formatNumber(archivedSearchCount, 'bn')} জন পাওয়া গেছে — দেখুন`
                      : `View ${archivedSearchCount} match(es) in Archive`}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="min-h-[40px] px-4 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg cursor-pointer"
                >
                  {lang === 'bn' ? 'খোঁজা মুছে শ্রেণি তালিকায় ফিরুন' : 'Back to class list'}
                </button>
              </div>
            </div>
          ) : (
            groupedSearchResults.map((group) => {
              if (group.kind === 'family') {
                return (
                  <div
                    key={group.familyId}
                    className="bg-white border-2 border-emerald-200 rounded-xl overflow-hidden shadow-xs"
                  >
                    <div className="px-4 py-2.5 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="inline-flex items-center gap-1 font-bold text-[#136F46]">
                          <Users className="w-3.5 h-3.5" />
                          {lang === 'bn'
                            ? `সহোদর পরিবার (${formatNumber(group.siblings.length, 'bn')} জন)`
                            : `Siblings (${group.siblings.length})`}
                        </span>
                        {group.guardianLabel && (
                          <span className="text-slate-700 font-medium">{group.guardianLabel}</span>
                        )}
                      </div>
                      {showFullInfo && (group.primaryPhone || group.secondaryPhone) && (
                        <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-xs font-bold text-[#092C44]">
                          {group.primaryPhone && (
                            <a href={`tel:${group.primaryPhone}`} className="inline-flex items-center gap-1 hover:underline">
                              <Phone className="w-3 h-3" />
                              {group.primaryPhone}
                            </a>
                          )}
                          {group.secondaryPhone && (
                            <a href={`tel:${group.secondaryPhone}`} className="text-slate-600 hover:underline">
                              · {group.secondaryPhone}
                            </a>
                          )}
                        </div>
                      )}
                    </div>
                    <div className="divide-y divide-slate-100">
                      {group.siblings.map((sib) => {
                        const sibCls = classMap.get(sib.classId);
                        const sibInfo = siblingPlan.byStudentId.get(sib.id);
                        const isDirectMatch = group.matchedIds.has(sib.id);
                        return (
                          <div
                            key={sib.id}
                            className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                              isDirectMatch ? 'bg-amber-50/35' : ''
                            }`}
                          >
                            <div className="min-w-0 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                <span className="font-bold text-white bg-[#092C44] px-2 py-0.5 rounded">
                                  {sibCls ? (lang === 'bn' ? sibCls.nameBn : sibCls.nameEn) : sib.classId}
                                </span>
                                <span className="font-mono-tabular font-semibold text-slate-600">
                                  {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(sib.classRoll ?? '-', lang)}
                                </span>
                                {!readOnly && sibInfo && (
                                  <span
                                    className={`text-[11px] font-bold px-1.5 py-0.5 rounded border ${
                                      sibInfo.effectiveRole === 'half'
                                        ? 'bg-emerald-50 text-[#136F46] border-emerald-200'
                                        : 'bg-slate-100 text-[#092C44] border-slate-200'
                                    }`}
                                  >
                                    {sibInfo.effectiveRole === 'half'
                                      ? lang === 'bn'
                                        ? '৫০% ছাড়'
                                        : '50% Off'
                                      : lang === 'bn'
                                        ? 'পূর্ণ ফি'
                                        : 'Full Fee'}
                                  </span>
                                )}
                              </div>
                              <button type="button" onClick={() => setProfileStudent(sib)} className="text-left text-sm font-bold text-slate-900 hover:underline cursor-pointer">
                                {lang === 'bn' ? sib.nameBn : sib.nameEn || sib.nameBn}
                              </button>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => setProfileStudent(sib)}
                                className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>{lang === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                              </button>
                              {canModifyClass(sib.classId) ? (
                                <button
                                  type="button"
                                  onClick={() => onEditStudent(sib)}
                                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>{t.edit}</span>
                                </button>
                              ) : directEditMode && onDirectSaveStudent ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDirectModal({
                                      open: true,
                                      mode: 'edit',
                                      student: sib,
                                    })
                                  }
                                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                                >
                                  <Edit3 className="w-3 h-3" />
                                  <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                                </button>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              }

              const stu = group.student;
              const cls = classMap.get(stu.classId);
              return (
                <div
                  key={stu.id}
                  className="bg-white border border-slate-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="font-bold text-[#092C44] bg-slate-100 border border-slate-200 px-2 py-0.5 rounded">
                        {cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : stu.classId}
                      </span>
                      <span className="font-mono-tabular font-semibold text-slate-600">
                        {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(stu.classRoll ?? '-', lang)}
                      </span>
                    </div>
                    <button type="button" onClick={() => setProfileStudent(stu)} className="text-left text-sm font-bold text-slate-900 hover:underline cursor-pointer">
                      {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                    </button>
                    <p className="text-xs text-slate-600 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                      {stu.fatherName && (
                        <span>
                          {lang === 'bn' ? 'পিতা:' : 'Father:'} {stu.fatherName}
                        </span>
                      )}
                      {showFullInfo && stu.guardianPhone && (
                        <a
                          href={`tel:${stu.guardianPhone}`}
                          className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#092C44] hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          {stu.guardianPhone}
                        </a>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setProfileStudent(stu)}
                      className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                    </button>
                    {canModifyClass(stu.classId) ? (
                      <button
                        type="button"
                        onClick={() => onEditStudent(stu)}
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{t.edit}</span>
                      </button>
                    ) : directEditMode && onDirectSaveStudent ? (
                      <button
                        type="button"
                        onClick={() =>
                          setDirectModal({
                            open: true,
                            mode: 'edit',
                            student: stu,
                          })
                        }
                        className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
      /* LEVEL 2: Inside Selected Class / Active Filter / Missing Docs Table */
      <div
        ref={rosterPrintRef}
        className={`${anyPrintOverlayOpen ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
      >
        {isInsideClassMode && searchQuery.trim() && otherClassSearchCount > 0 && (
          <div className="no-print px-4 py-2.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
            <span>
              {lang === 'bn'
                ? `অন্য শ্রেণিতে "${searchQuery}" দিয়ে আরও ${formatNumber(otherClassSearchCount, 'bn')} জন শিক্ষার্থী পাওয়া গেছে।`
                : `${otherClassSearchCount} more match(es) found in other classes for "${searchQuery}".`}
            </span>
            <button
              type="button"
              onClick={() => onClassFilterChange('all')}
              className="font-bold text-[#092C44] underline cursor-pointer"
            >
              {lang === 'bn' ? 'সব শ্রেণিতে দেখুন' : 'Search all classes'}
            </button>
          </div>
        )}
        {filteredStudents.length === 0 ? (
          <div className="p-12 text-center">
            <CheckCircle2 className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">
              {mode === 'missing_docs'
                ? t.allClearTitle
                : rosterFilter === 'new'
                  ? lang === 'bn' ? 'কোনো নতুন ভর্তি শিক্ষার্থী নেই' : 'No new-admission students'
                  : rosterFilter === 'promoted'
                    ? lang === 'bn' ? 'কোনো উত্তীর্ণ শিক্ষার্থী পাওয়া যায়নি' : 'No promoted students found'
                    : rosterFilter === 'archived'
                      ? lang === 'bn' ? 'আর্কাইভে কোনো শিক্ষার্থী নেই' : 'No archived students'
                      : rosterFilter === 'existing'
                        ? lang === 'bn' ? 'কোনো পূর্ববর্তী শিক্ষার্থী নেই' : 'No continuing students'
                        : t.noStudentsTitle}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
              {!showFullInfo && isPhoneLikeQuery(searchQuery)
                ? lang === 'bn'
                  ? 'অভিভাবকের মোবাইল নম্বর দিয়ে খোঁজার সুবিধা নিরাপত্তার কারণে শুধু অফিস / অ্যাডমিন অ্যাকাউন্টে চালু আছে। নাম বা রোল দিয়ে খুঁজুন।'
                  : 'Searching by private guardian mobile number is available only in Office / Admin accounts. Please search by name or roll.'
                : mode === 'missing_docs'
                  ? t.allClearDesc
                  : rosterFilter === 'new'
                    ? lang === 'bn' ? 'এই নির্বাচনে নতুন ভর্তি কেউ নেই। পূর্ববর্তী শিক্ষার্থীরা “মোট তালিকা” বা “পূর্ববর্তী”-তে আছেন।' : 'No new admissions match this selection. Continuing students are under All Students / Previous.'
                    : rosterFilter === 'promoted'
                      ? lang === 'bn' ? 'বার্ষিক শ্রেণি প্রোমোশন সম্পন্ন হলে উত্তীর্ণ শিক্ষার্থীদের তালিকা, স্লিপ ও রোলব্যাক অপশন এখানে দেখা যাবে।' : 'Once annual class promotion is run, promoted students, slips, and rollback options appear here.'
                      : rosterFilter === 'archived'
                        ? lang === 'bn' ? 'বিদায়/ছাড়পত্র নেওয়া কেউ আর্কাইভে নেই। সক্রিয় শিক্ষার্থীরা মূল তালিকাতেই আছেন।' : 'Nobody has been archived yet. Active students remain in the main list.'
                        : t.noStudentsDesc}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {archivedSearchCount > 0 && (
                <button
                  type="button"
                  onClick={() => setRosterFilter('archived')}
                  className="inline-flex min-h-[40px] items-center px-4 py-2 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl cursor-pointer"
                >
                  {lang === 'bn'
                    ? `আর্কাইভে ${formatNumber(archivedSearchCount, 'bn')} জন পাওয়া গেছে`
                    : `${archivedSearchCount} in Archive`}
                </button>
              )}
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="inline-flex min-h-[40px] items-center px-4 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl cursor-pointer"
                >
                  {lang === 'bn' ? 'খোঁজা মুছে সব দেখুন' : 'Clear search'}
                </button>
              )}
              {mode === 'students' && !readOnly && (!editableClassIds || editableClassIds.length > 0) && (
                <button
                  type="button"
                  onClick={() =>
                    onAddStudent(selectedClassId !== 'all' ? selectedClassId : undefined)
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{t.newAdmission}</span>
                </button>
              )}
            </div>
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
                  (stu.submittedDocIds || []).includes(d.id)
                ).length;
                const { missingRequired, missingOptional } = getMissingDocs(stu, sortedDocs);
                const isExpanded = expandedStudentId === stu.id;
                const isComplete = missingRequired.length === 0 && Boolean(stu.fatherName?.trim() && stu.motherName?.trim() && stu.birthDate?.trim());
                const editable = canModifyClass(stu.classId);
                const sibInfo = siblingPlan.byStudentId.get(stu.id);

                return (
                  <div key={stu.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5 text-xs font-mono-tabular">
                          {rosterFilter === 'promoted' && (
                            <input
                              type="checkbox"
                              checked={selectedPromoIds.includes(stu.id)}
                              onChange={() =>
                                setSelectedPromoIds((prev) =>
                                  prev.includes(stu.id) ? prev.filter((id) => id !== stu.id) : [...prev, stu.id]
                                )
                              }
                              className="w-4 h-4 accent-[#136F46] cursor-pointer mr-1"
                              aria-label={stu.nameBn}
                            />
                          )}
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
                          {isStudentPromotedDisplay(stu) && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-sans text-[11px] font-bold bg-emerald-50 text-[#136F46] border border-emerald-200">
                              <Award className="w-2.5 h-2.5" />
                              {lang === 'bn' ? 'উত্তীর্ণ শিক্ষার্থী' : 'Promoted'}
                            </span>
                          )}
                          {sibInfo?.isLinked && (
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded font-sans text-xs font-bold ${
                                sibInfo.effectiveRole === 'half'
                                  ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                  : 'bg-slate-100 text-[#092C44] border border-slate-200'
                              }`}
                            >
                              <Link2 className="w-2.5 h-2.5" />
                              {sibInfo.effectiveRole === 'half'
                                ? lang === 'bn'
                                  ? 'সহোদর ৫০% ছাড়'
                                  : 'Sibling 50% Off'
                                : lang === 'bn'
                                  ? '১ম সন্তান · পূর্ণ ফি'
                                  : '1st Child · Full'}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => setProfileStudent(stu)}
                          className="text-left text-sm font-bold text-slate-900 hover:text-[#092C44] hover:underline mt-0.5 cursor-pointer"
                        >
                          {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                        </button>
                        {stu.promotedFromClassId && (
                          <p className="text-[11px] font-medium text-[#136F46] mt-0.5">
                            {(() => {
                              const prevCls = classMap.get(stu.promotedFromClassId);
                              const prevName = prevCls ? (lang === 'bn' ? prevCls.nameBn : prevCls.nameEn) : stu.promotedFromClassId;
                              return lang === 'bn'
                                ? `${prevName} (রোল ${formatNumber(stu.promotedFromRoll ?? '-', 'bn')}) → ${cls ? cls.nameBn : stu.classId} (রোল ${formatNumber(stu.classRoll ?? '-', 'bn')})`
                                : `${prevName} (Roll ${stu.promotedFromRoll ?? '-'}) → ${cls ? cls.nameEn : stu.classId} (Roll ${stu.classRoll ?? '-'})`;
                            })()}
                          </p>
                        )}
                        {renderSiblingInlineList(stu)}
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
                          {!showFullInfo
                            ? stu.fatherName
                              ? `${lang === 'bn' ? 'পিতা:' : 'Father:'} ${stu.fatherName}`
                              : `${lang === 'bn' ? 'ভর্তি নং:' : 'Adm:'} ${stu.admissionNo}`
                            : stu.guardianName}
                          {showFullInfo && stu.guardianRelation ? ` (${formatGuardianRelation(stu.guardianRelation, lang)})` : ''}
                        </span>
                        {!showFullInfo ? (
                          <span className="font-mono-tabular text-slate-500">
                            {stu.admissionNo}
                          </span>
                        ) : stu.guardianPhone?.trim() ? (
                        <a
                          href={`tel:${stu.guardianPhone.trim()}`}
                          className="inline-flex items-center gap-1 font-mono-tabular font-semibold text-[#092C44] hover:underline"
                        >
                          <Phone className="w-3 h-3" />
                          <span>{stu.guardianPhone}</span>
                        </a>
                        ) : (
                          <span className="text-amber-700 font-semibold">{lang === 'bn' ? 'মোবাইল নেই' : 'No mobile'}</span>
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
                        {showFullInfo && (
                        <p className="text-slate-600 flex items-start gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#092C44] shrink-0 mt-0.5" />
                          <span>{stu.address || (lang === 'bn' ? 'ঠিকানা যুক্ত নেই' : 'No address')}</span>
                        </p>
                        )}
                        {!isExisting && (
                          <div className="grid grid-cols-1 gap-1.5 pt-1">
                            {applicable.map((docItem) => {
                              const checked = (stu.submittedDocIds || []).includes(docItem.id);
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
                        className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                      </button>
                      {canArchive && onRestoreStudent && stu.enrollmentStatus && stu.enrollmentStatus !== 'active' && (
                        <button type="button" onClick={() => void onRestoreStudent(stu)} className="min-h-[44px] px-3 py-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer">
                          {lang === 'bn'
                            ? `আবার সক্রিয় করুন${trashDaysLeft(stu.archivedAt) !== null ? ` (ফেরতের বাকি ${formatNumber(trashDaysLeft(stu.archivedAt) as number, 'bn')} দিন)` : ''}`
                            : `Restore${trashDaysLeft(stu.archivedAt) !== null ? ` (${trashDaysLeft(stu.archivedAt)}d left)` : ''}`}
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
                      {editable ? (
                        <button
                          type="button"
                          onClick={() => onEditStudent(stu)}
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{t.edit}</span>
                        </button>
                      ) : directEditMode && onDirectSaveStudent ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDirectModal({
                              open: true,
                              mode: 'edit',
                              student: stu,
                            })
                          }
                          className="min-h-[36px] inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" />
                          <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                        </button>
                      ) : null}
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
                      {!showFullInfo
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
                    (stu.submittedDocIds || []).includes(d.id)
                  ).length;
                  const { missingRequired, missingOptional } = getMissingDocs(stu, sortedDocs);
                  const isExpanded = expandedStudentId === stu.id;
                  const isComplete = missingRequired.length === 0 && Boolean(stu.fatherName?.trim() && stu.motherName?.trim() && stu.birthDate?.trim());
                  const editable = canModifyClass(stu.classId);

                  return (
                    <Fragment key={stu.id}>
                      <tr className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 pl-5 pr-3 whitespace-nowrap">
                          <div className="flex items-center gap-2">
                            {rosterFilter === 'promoted' && (
                              <input
                                type="checkbox"
                                checked={selectedPromoIds.includes(stu.id)}
                                onChange={() =>
                                  setSelectedPromoIds((prev) =>
                                    prev.includes(stu.id) ? prev.filter((id) => id !== stu.id) : [...prev, stu.id]
                                  )
                                }
                                className="w-4 h-4 accent-[#136F46] cursor-pointer"
                                aria-label={stu.nameBn}
                              />
                            )}
                            <div>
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
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => setProfileStudent(stu)}
                              className="text-left font-semibold text-slate-900 hover:text-[#092C44] hover:underline cursor-pointer"
                            >
                              {lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn}
                            </button>
                            {isStudentPromotedDisplay(stu) && (
                              <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-[#136F46] border border-emerald-200">
                                <Award className="w-2.5 h-2.5" />
                                {lang === 'bn' ? 'উত্তীর্ণ' : 'Promoted'}
                              </span>
                            )}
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
                                  ? lang === 'bn'
                                    ? 'সহোদর ৫০% ছাড়'
                                    : 'Sibling 50% Off'
                                  : lang === 'bn'
                                    ? '১ম সন্তান · পূর্ণ ফি'
                                    : '1st Child · Full'}
                              </span>
                            )}
                          </div>
                          {stu.promotedFromClassId && (
                            <p className="text-[11px] font-medium text-[#136F46] mt-0.5">
                              {(() => {
                                const prevCls = classMap.get(stu.promotedFromClassId);
                                const prevName = prevCls ? (lang === 'bn' ? prevCls.nameBn : prevCls.nameEn) : stu.promotedFromClassId;
                                return lang === 'bn'
                                  ? `${prevName} (রোল ${formatNumber(stu.promotedFromRoll ?? '-', 'bn')}) → ${cls ? cls.nameBn : stu.classId} (রোল ${formatNumber(stu.classRoll ?? '-', 'bn')})`
                                  : `${prevName} (Roll ${stu.promotedFromRoll ?? '-'}) → ${cls ? cls.nameEn : stu.classId} (Roll ${stu.classRoll ?? '-'})`;
                              })()}
                            </p>
                          )}
                          {renderSiblingInlineList(stu)}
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
                            {!showFullInfo
                              ? stu.fatherName
                                ? `${lang === 'bn' ? 'পিতা:' : 'Father:'} ${stu.fatherName}`
                                : stu.academicYear
                                  ? `${lang === 'bn' ? 'শিক্ষাবর্ষ:' : 'Year:'} ${formatNumber(stu.academicYear, lang)}`
                                  : stu.admissionNo
                              : stu.guardianName}
                            {showFullInfo && stu.guardianRelation ? (
                              <span className="text-slate-500 font-normal">
                                {' '}
                                ({formatGuardianRelation(stu.guardianRelation, lang)})
                              </span>
                            ) : null}
                          </div>
                          {showFullInfo && (
                          <div className="font-mono-tabular text-xs text-[#092C44] mt-0.5 flex flex-wrap items-center gap-2">
                            {stu.guardianPhone?.trim() ? (
                            <a
                              href={`tel:${stu.guardianPhone.trim()}`}
                              className="inline-flex items-center gap-1 hover:underline"
                            >
                              <Phone className="w-3 h-3 shrink-0" />
                              <span>{stu.guardianPhone}</span>
                            </a>
                            ) : (
                              <span className="text-amber-700 font-sans font-semibold">{lang === 'bn' ? 'মোবাইল নেই' : 'No mobile'}</span>
                            )}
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
                          {!showFullInfo ? (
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
                            isComplete ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <span className="text-amber-700 font-medium">{lang === 'bn' ? 'তথ্য অসম্পূর্ণ (বাবা-মা/জন্মতারিখ)' : 'Profile incomplete (parents/date of birth)'}</span>
                            )
                          ) : missingRequired.length === 0 && !isComplete ? (
                            <span className="text-amber-700 font-medium">
                              {lang === 'bn' ? 'কাগজপত্র ঠিক আছে, কিন্তু তথ্য অসম্পূর্ণ (বাবা-মা/জন্মতারিখ)' : 'Documents OK, but profile incomplete (parents/date of birth)'}
                            </span>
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                              title={lang === 'bn' ? 'বিস্তারিত প্রোফাইল' : 'Student Details'}
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'বিস্তারিত' : 'Details'}</span>
                            </button>
                            {canArchive && onRestoreStudent && stu.enrollmentStatus && stu.enrollmentStatus !== 'active' && (
                              <button type="button" onClick={() => void onRestoreStudent(stu)} className="min-h-[44px] px-3 py-2 text-sm font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer">
                                {lang === 'bn'
                            ? `আবার সক্রিয় করুন${trashDaysLeft(stu.archivedAt) !== null ? ` (ফেরতের বাকি ${formatNumber(trashDaysLeft(stu.archivedAt) as number, 'bn')} দিন)` : ''}`
                            : `Restore${trashDaysLeft(stu.archivedAt) !== null ? ` (${trashDaysLeft(stu.archivedAt)}d left)` : ''}`}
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
                            ) : directEditMode && onDirectSaveStudent ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setDirectModal({
                                    open: true,
                                    mode: 'edit',
                                    student: stu,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                                title={lang === 'bn' ? 'তথ্য সম্পাদনা' : 'Edit'}
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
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
                                  {showFullInfo && (
                                    <>
                                      {' '}· {lang === 'bn' ? 'অভিভাবক:' : 'Guardian:'} {stu.guardianName}{' '}
                                      {stu.guardianRelation ? `(${formatGuardianRelation(stu.guardianRelation, lang)})` : ''}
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
                                {showFullInfo && (
                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-slate-600">
                                  <span className="inline-flex items-center gap-1 font-mono-tabular">
                                    <Phone className="w-3.5 h-3.5 text-[#092C44]" />
                                    {stu.guardianPhone?.trim() ? (
                                      <a href={`tel:${stu.guardianPhone.trim()}`} className="hover:underline">
                                        {stu.guardianPhone}
                                      </a>
                                    ) : (
                                      <span className="text-amber-700 font-semibold">{lang === 'bn' ? 'মোবাইল নেই' : 'No mobile'}</span>
                                    )}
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
                                {editable ? (
                                  <button
                                    type="button"
                                    onClick={() => onEditStudent(stu)}
                                    className="px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                                  >
                                    {lang === 'bn' ? 'পূর্ণ প্রোফাইল এডিট' : 'Edit Full Profile'}
                                  </button>
                                ) : directEditMode && onDirectSaveStudent ? (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDirectModal({
                                        open: true,
                                        mode: 'edit',
                                        student: stu,
                                      })
                                    }
                                    className="px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                                  >
                                    {lang === 'bn' ? 'পূর্ণ প্রোফাইল এডিট' : 'Edit Full Profile'}
                                  </button>
                                ) : null}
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
                                    const checked = (stu.submittedDocIds || []).includes(docItem.id);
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
      )}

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
                  {directEditMode && onDirectSaveStudent && (
                    <button
                      type="button"
                      onClick={() => {
                        const stu = profileStudent;
                        setProfileStudent(null);
                        setDirectModal({
                          open: true,
                          mode: 'edit',
                          student: stu,
                        });
                      }}
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      const stu = profileStudent;
                      tcReturnStudentRef.current = stu;
                      setProfileStudent(null);
                      setTcModal({
                        student: stu,
                        reason: lang === 'bn' ? 'প্রাতিষ্ঠানিক পড়াশোনা / অভিভাবকের আবেদনে সনদ প্রদান' : 'Certificate issued for further study / on guardian request',
                        conduct: lang === 'bn' ? 'অত্যন্ত ভালো ও ভদ্র (Excellent)' : 'Excellent and well-mannered',
                        issueDate: todayLocalDateKey(),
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
                      exportPrintablePdfFile(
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

              <div ref={profileScrollRef} className="p-5 sm:p-8 space-y-5 text-xs overflow-y-auto flex-1">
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
                  {showFullInfo && (
                  <>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'অভিভাবক:' : 'Guardian:'} </span>
                    <span className="font-semibold text-slate-800">
                      {profileStudent.guardianName}
                      {profileStudent.guardianRelation ? ` (${formatGuardianRelation(profileStudent.guardianRelation, lang)})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'মোবাইল নম্বর:' : 'Phone:'} </span>
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {profileStudent.guardianPhone?.trim() || (lang === 'bn' ? 'মোবাইল নেই' : 'No mobile')}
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

                {isStudentPromotedDisplay(profileStudent) && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="space-y-0.5 min-w-0">
                      <p className="font-bold text-[#136F46] flex items-center gap-1.5">
                        <Award className="w-4 h-4 shrink-0" />
                        <span>
                          {lang === 'bn'
                            ? `উত্তীর্ণ শিক্ষার্থী${profileStudent.promotedToYear ? ` · শিক্ষাবর্ষ ${formatNumber(profileStudent.promotedToYear, 'bn')}` : ''}`
                            : `Promoted Student${profileStudent.promotedToYear ? ` · Session ${profileStudent.promotedToYear}` : ''}`}
                        </span>
                      </p>
                      {profileStudent.promotedFromClassId && (
                        <p className="text-slate-700 font-medium">
                          {(() => {
                            const prevCls = classMap.get(profileStudent.promotedFromClassId);
                            const prevName = prevCls ? (lang === 'bn' ? prevCls.nameBn : prevCls.nameEn) : profileStudent.promotedFromClassId;
                            return lang === 'bn'
                              ? `পূর্বের শ্রেণি: ${prevName} (রোল ${formatNumber(profileStudent.promotedFromRoll ?? '-', 'bn')}) → নতুন শ্রেণি: ${cls ? cls.nameBn : profileStudent.classId} (রোল ${formatNumber(profileStudent.classRoll ?? '-', 'bn')})`
                              : `From: ${prevName} (Roll ${profileStudent.promotedFromRoll ?? '-'}) → To: ${cls ? cls.nameEn : profileStudent.classId} (Roll ${profileStudent.classRoll ?? '-'})`;
                          })()}
                        </p>
                      )}
                    </div>
                    <div className="no-print flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSlipModalStudents([profileStudent])}
                        className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{lang === 'bn' ? 'উত্তীর্ণ স্লিপ' : 'Promotion Slip'}</span>
                      </button>
                      {canRollbackPromotion && onRollbackPromotion && profileStudent.promotedFromClassId && (
                        <button
                          type="button"
                          onClick={() => {
                            setRollbackError(null);
                            setRollbackTargets([profileStudent]);
                          }}
                          className="min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-700 bg-white border border-red-300 rounded-lg hover:bg-red-50 cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'পূর্বের শ্রেণিতে ফেরান' : 'Rollback'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {(() => {
                  const sibRes = siblingPlan.byStudentId.get(profileStudent.id);
                  if (!sibRes?.isLinked || sibRes.siblings.length <= 1) return null;
                  return (
                    <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-3.5 space-y-2">
                      <p className="text-xs font-bold text-[#136F46] flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'bn'
                            ? `সহোদর / একই পরিবারের শিক্ষার্থী (${formatNumber(sibRes.siblings.length, 'bn')} জন)`
                            : `Siblings in Same Family (${sibRes.siblings.length})`}
                        </span>
                      </p>
                      <div className="space-y-1.5">
                        {sibRes.siblings.map((sib) => {
                          const sibCls = classMap.get(sib.classId);
                          const isCurrent = sib.id === profileStudent.id;
                          return (
                            <div
                              key={sib.id}
                              className={`flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                                isCurrent
                                  ? 'bg-white border-[#092C44]/40 font-bold'
                                  : 'bg-white border-emerald-200/80'
                              }`}
                            >
                              <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                                <span className="font-bold text-white bg-[#092C44] px-2 py-0.5 rounded">
                                  {sibCls ? (lang === 'bn' ? sibCls.nameBn : sibCls.nameEn) : sib.classId}
                                </span>
                                <span className="font-mono-tabular text-slate-600">
                                  {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(sib.classRoll ?? '-', lang)}
                                </span>
                                <span className="text-slate-900 font-semibold">
                                  {lang === 'bn' ? sib.nameBn : sib.nameEn || sib.nameBn}
                                </span>
                                {isCurrent && (
                                  <span className="text-[11px] text-[#136F46] font-bold">
                                    ({lang === 'bn' ? 'বর্তমান' : 'Current'})
                                  </span>
                                )}
                              </div>
                              {!isCurrent && (
                                <button
                                  type="button"
                                  onClick={() => setProfileStudent(sib)}
                                  className="no-print min-h-[30px] px-2.5 py-1 text-[11px] font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded hover:bg-[#092C44] hover:text-white cursor-pointer"
                                >
                                  {lang === 'bn' ? 'বিস্তারিত দেখুন' : 'View Details'}
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()}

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
                        const ok = (profileStudent.submittedDocIds || []).includes(d.id);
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
                    {lang === 'bn' ? 'অধ্যক্ষ' : 'Principal Signature'}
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
                    {(lang === 'bn' ? classMap.get(removingStudent.classId)?.nameBn : classMap.get(removingStudent.classId)?.nameEn) || removingStudent.classId} ·{' '}
                    {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(removingStudent.classRoll ?? '-', lang)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeRemovingToProfile}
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
                    tcReturnStudentRef.current = removingStudent;
                    setRemovingStudent(null);
                    setTcModal({
                      student: removingStudent,
                      reason: removeReason,
                      conduct: removeConduct,
                      issueDate: todayLocalDateKey(),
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
                    onClick={closeRemovingToProfile}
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
                    onClick={closeTcModal}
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
                    {lang === 'bn' ? 'এই মর্মে প্রত্যয়ন করা যাচ্ছে যে,' : 'This is to certify that'}{' '}
                    <span className="font-bold text-[#092C44]">{lang === 'bn' ? tcModal.student.nameBn : tcModal.student.nameEn || tcModal.student.nameBn}</span>
                    {lang === 'bn' && tcModal.student.nameEn ? ` (${tcModal.student.nameEn})` : ''},{' '}
                    {lang === 'bn' ? 'পিতা:' : 'Father:'}{' '}
                    <span className="font-semibold">{tcModal.student.fatherName || tcModal.student.guardianName}</span>,{' '}
                    {lang === 'bn' ? 'মাতা:' : 'Mother:'}{' '}
                    <span className="font-semibold">{tcModal.student.motherName || '—'}</span>,{' '}
                    {lang === 'bn' ? 'জন্ম তারিখ:' : 'Date of birth:'}{' '}
                    <span className="font-mono-tabular font-semibold">{tcModal.student.birthDate || '—'}</span>,{' '}
                    {lang === 'bn' ? 'ঠিকানা:' : 'Address:'} {tcModal.student.address || '—'}{lang === 'bn' ? '।' : '.'}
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
                    <span className="font-mono-tabular font-bold">{tcModal.student.admissionNo}</span>
                    {lang === 'bn' ? ')। মাদ্রাসায় অধ্যয়নকালে তার স্বভাব-চরিত্র ও আচরণ' : '). During study at this madrasa, conduct and character were'}{' '}
                    <span className="font-bold text-[#136F46]">{tcModal.conduct}</span>
                    {lang === 'bn' ? ' ছিল এবং অত্র প্রতিষ্ঠানের কোনো বকেয়া পাওনা নেই।' : ', and there are no outstanding dues to this institution.'}
                  </p>
                  <p className="text-xs text-slate-600">
                    {lang === 'bn' ? 'ছাড়পত্র প্রদানের কারণ:' : 'Reason for issuing this certificate:'} <span className="font-semibold text-slate-900">{tcModal.reason}</span>{lang === 'bn' ? '।' : '.'}{' '}
                    {lang === 'bn' ? 'আমি তার সর্বাঙ্গীণ মঙ্গল ও দ্বীনি-দুনিয়াবি উন্নতি কামনা করি।' : 'We wish him/her every success in religious and worldly life.'}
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
      })()}

      {rollModalClass && (() => {
        const rollCounts = new Map<number, number>();
        for (const r of rollRows) {
          rollCounts.set(r.newRoll, (rollCounts.get(r.newRoll) || 0) + 1);
        }
        const duplicateCount = Array.from(rollCounts.values()).filter((c) => c > 1).length;
        const changedCount = rollRows.filter(
          (r) => r.newRoll !== (Number(r.student.classRoll) || 0)
        ).length;

        return (
          <div className="no-print fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[92vh]">
              <div className="bg-[#092C44] text-white px-4 sm:px-5 py-3.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ArrowUpDown className="w-5 h-5 text-[#E5A913] shrink-0" />
                  <div className="min-w-0">
                    <h3 className="font-display text-sm sm:text-base font-bold truncate">
                      {lang === 'bn'
                        ? `রোল ও পজিশন সাজান — ${rollModalClass.nameBn}`
                        : `Rolls & Positions — ${rollModalClass.nameEn}`}
                    </h3>
                    <p className="text-[11px] text-slate-300 truncate">
                      {lang === 'bn'
                        ? 'প্রোমোশনের পরে বা যেকোনো সময় রোল নম্বর ও মেধা/অবস্থান আলাদা করুন'
                        : 'Adjust student roll numbers and positions anytime after promotion'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setRollModalClass(null)}
                  className="p-1.5 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-3 flex-1">
                {rollError && (
                  <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                    <span>{rollError}</span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => applyRollPreset('merit')}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 text-[#136F46] border border-emerald-200 hover:bg-emerald-100 cursor-pointer"
                  >
                    {lang === 'bn' ? 'মেধাক্রম অনুযায়ী' : 'By Merit'}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRollPreset('sequential')}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    {lang === 'bn' ? 'ক্রমিক ১, ২, ৩... সাজান' : 'Sequential 1, 2, 3...'}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRollPreset('name')}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 text-slate-700 hover:bg-slate-200 cursor-pointer"
                  >
                    {lang === 'bn' ? 'নামের ক্রমে' : 'By Name'}
                  </button>
                  <button
                    type="button"
                    onClick={() => applyRollPreset('current_order')}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-50 text-amber-900 border border-amber-200 hover:bg-amber-100 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বর্তমান সারি অনুযায়ী ১..N' : 'Renumber List 1..N'}
                  </button>
                </div>

                {duplicateCount > 0 && (
                  <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {lang === 'bn'
                        ? `সতর্কতা: ${formatNumber(duplicateCount, 'bn')}টি একই রোল একাধিক শিক্ষার্থীর ঘরে আছে। সংরক্ষণের আগে রোল আলাদা করে নিতে পারেন।`
                        : `Warning: ${duplicateCount} duplicate roll number(s) detected.`}
                    </span>
                  </div>
                )}

                {rollRows.length === 0 ? (
                  <p className="text-center text-sm text-slate-500 py-8">
                    {lang === 'bn'
                      ? 'এই শ্রেণিতে কোনো সক্রিয় শিক্ষার্থী নেই।'
                      : 'No active students in this class.'}
                  </p>
                ) : (
                  <div className="border border-slate-200 rounded-xl overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                          <th className="py-2 px-2.5 text-left font-semibold">
                            {lang === 'bn' ? 'পজিশন' : 'Pos'}
                          </th>
                          <th className="py-2 px-2 text-left font-semibold">
                            {lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student'}
                          </th>
                          <th className="py-2 px-2 text-center font-semibold">
                            {lang === 'bn' ? 'বর্তমান' : 'Curr'}
                          </th>
                          <th className="py-2 px-2.5 text-right font-semibold">
                            {lang === 'bn' ? 'নতুন রোল' : 'New Roll'}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {rollRows.map((row, idx) => {
                          const isDup = (rollCounts.get(row.newRoll) || 0) > 1;
                          const isModified = row.newRoll !== (Number(row.student.classRoll) || 0);
                          return (
                            <tr
                              key={row.student.id}
                              className={isModified ? 'bg-amber-50/40' : 'bg-white'}
                            >
                              <td className="py-2 px-2.5 whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <span className="font-mono-tabular font-bold text-slate-500 w-5">
                                    #{formatNumber(idx + 1, lang)}
                                  </span>
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => moveRollRow(idx, -1)}
                                    title={lang === 'bn' ? 'উপরে নিন' : 'Move up'}
                                    className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === rollRows.length - 1}
                                    onClick={() => moveRollRow(idx, 1)}
                                    title={lang === 'bn' ? 'নিচে নিন' : 'Move down'}
                                    className="p-1 rounded border border-slate-200 bg-white text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                              <td className="py-2 px-2 min-w-0">
                                <p className="font-semibold text-slate-900 truncate">
                                  {row.student.nameBn}
                                </p>
                                {row.result && (
                                  <p className="text-[11px] text-slate-500">
                                    {row.result.passed
                                      ? lang === 'bn'
                                        ? `পাশ · ${row.result.letterGrade} (${formatNumber(row.result.totalObtained, 'bn')})`
                                        : `Pass · ${row.result.letterGrade} (${row.result.totalObtained})`
                                      : lang === 'bn'
                                        ? `অকৃতকার্য (${formatNumber(row.result.totalObtained, 'bn')})`
                                        : `Fail (${row.result.totalObtained})`}
                                  </p>
                                )}
                              </td>
                              <td className="py-2 px-2 text-center font-mono-tabular text-slate-600">
                                {formatNumber(row.student.classRoll ?? '-', lang)}
                              </td>
                              <td className="py-2 px-2.5 text-right">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  value={String(row.newRoll)}
                                  onChange={(e) => {
                                    const raw = Number(
                                      toLatinDigits(e.target.value).replace(/[^\d]/g, '')
                                    );
                                    const val = Math.max(1, Math.min(5000, raw || 1));
                                    setRollRows((prev) =>
                                      prev.map((item, i) =>
                                        i === idx ? { ...item, newRoll: val } : item
                                      )
                                    );
                                  }}
                                  className={`w-16 px-2 py-1.5 text-right font-mono-tabular font-bold border rounded-md bg-white focus:outline-none ${
                                    isDup
                                      ? 'border-rose-400 text-rose-700 bg-rose-50'
                                      : 'border-slate-300 text-[#092C44] focus:border-[#092C44]'
                                  }`}
                                />
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="px-4 sm:px-5 py-3 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
                <span className="text-xs text-slate-600">
                  {lang === 'bn'
                    ? `পরিবর্তিত: ${formatNumber(changedCount, 'bn')} জন`
                    : `Modified: ${changedCount}`}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setRollModalClass(null)}
                    className="px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={rollBusy || rollRows.length === 0}
                    onClick={handleSaveClassRolls}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {rollBusy
                        ? lang === 'bn'
                          ? 'সংরক্ষণ হচ্ছে...'
                          : 'Saving...'
                        : lang === 'bn'
                          ? 'রোল সংরক্ষণ করুন'
                          : 'Save Rolls'}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {slipModalStudents && slipModalStudents.length > 0 && (
        <PromotionSlipModal
          lang={lang}
          students={slipModalStudents}
          slipSheetRef={slipSheetRef}
          onClose={() => setSlipModalStudents(null)}
          madrasaNameBn={madrasaName}
          madrasaNameEn={madrasaName}
          academicYear={academicYear}
          classes={classes}
          examResults={examResults}
          generatingPdf={generatingSlipPdf}
          setGeneratingPdf={setGeneratingSlipPdf}
          onNotify={onNotify}
        />
      )}

      {rollbackTargets && rollbackTargets.length > 0 && (
        <div
          className="no-print fixed inset-0 z-[60] bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-red-200 rounded-2xl w-full max-w-lg p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 text-red-700">
                <RotateCcw className="w-5 h-5 shrink-0" />
                <h3 className="font-display text-base font-bold">
                  {lang === 'bn'
                    ? `প্রোমোশন রোলব্যাক নিশ্চিত করুন (${formatNumber(rollbackTargets.length, 'bn')} জন)`
                    : `Confirm Promotion Rollback (${rollbackTargets.length})`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRollbackTargets(null)}
                className="p-1 text-slate-500 hover:text-slate-900 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {promotedRollbackConflicts?.hasConflicts && (
              <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 text-xs text-amber-950 space-y-1">
                <p className="font-bold flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? 'সতর্কতা: নতুন শিক্ষাবর্ষে ইতোমধ্যে রেকর্ড পাওয়া গেছে!'
                      : 'Warning: Active records found in the promoted year!'}
                  </span>
                </p>
                <p>
                  {lang === 'bn'
                    ? `প্রভাবিত শিক্ষার্থী: ${formatNumber(promotedRollbackConflicts.affectedStudentIds.length, 'bn')} জন (পরীক্ষার নম্বর: ${formatNumber(promotedRollbackConflicts.examResultCount, 'bn')} · ফি রসিদ: ${formatNumber(promotedRollbackConflicts.feePaymentCount, 'bn')})। রোলব্যাক করলে পূর্বের শ্রেণিতে ফিরে গেলেও ঐ রেকর্ডগুলো মুছে যাবে না।`
                    : `Affected students: ${promotedRollbackConflicts.affectedStudentIds.length} (exam results: ${promotedRollbackConflicts.examResultCount}, fee receipts: ${promotedRollbackConflicts.feePaymentCount}). Existing records will not be deleted.`}
                </p>
              </div>
            )}

            <p className="text-xs text-slate-700 leading-relaxed">
              {lang === 'bn'
                ? 'এই শিক্ষার্থীরা তাদের পূর্বের শ্রেণি, রোল, ধরন ও শিক্ষাবর্ষে ফিরে যাবে এবং ভর্তি ইতিহাসে রোলব্যাকের রেকর্ড সংরক্ষিত থাকবে।'
                : 'These students will be restored to their previous class, roll, type, and academic year, with a rollback entry logged in enrollment history.'}
            </p>

            <label className="block text-xs font-semibold text-slate-700 space-y-1">
              <span>{lang === 'bn' ? 'রোলব্যাকের কারণ' : 'Reason'}</span>
              <input
                type="text"
                value={rollbackReason}
                onChange={(e) => setRollbackReason(e.target.value)}
                maxLength={200}
                className="w-full min-h-[40px] px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg"
              />
            </label>

            {rollbackError && (
              <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                {rollbackError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRollbackTargets(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={rollbackBusy}
                onClick={() => void handleConfirmRollback()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>
                  {rollbackBusy
                    ? lang === 'bn' ? 'ফেরানো হচ্ছে...' : 'Rolling back...'
                    : lang === 'bn' ? 'পূর্বের শ্রেণিতে ফিরিয়ে নিন' : 'Confirm Rollback'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}

      {onDirectSaveStudent && (
        <TeacherStudentDirectModal
          open={directModal.open}
          mode={directModal.mode}
          student={directModal.student}
          defaultClassId={directModal.classId}
          classes={sortedClasses}
          docTypes={sortedDocs}
          lang={lang}
          onClose={() =>
            setDirectModal((prev) => ({ ...prev, open: false, student: null }))
          }
          onSave={onDirectSaveStudent}
        />
      )}
    </div>
  );
}
