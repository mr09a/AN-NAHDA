import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  ArrowUpRight,
  Check,
  ChevronDown,
  ChevronUp,
  GraduationCap,
  Layers,
  MapPin,
  Plus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import {
  formatNumber,
  getClassCounts,
  GUARDIAN_RELATION_OPTIONS,
  LEVEL_LABELS,
  toLatinDigits,
  UI_TEXT,
} from '../lib/i18n';
import { normalizeExamYear, resultTerm } from '../lib/reportCard';
import { normalizeAcademicYear } from '../lib/enrollmentHistory';
import { getNextPromotionYear, isPromotedStudent } from '../lib/promotionLifecycle';
import type {
  AutoClassPromotionBatch,
  BatchExistingStudentInput,
} from '../lib/workspaceService';
import type {
  AcademicClass,
  AccountEntry,
  ActivityLog,
  ActivePortalRole,
  ClassLevel,
  DailyLog,
  DocumentType,
  ExamResult,
  ExamSubject,
  FeePayment,
  GuardianMessage,
  HolidayEntry,
  LangMode,
  NoticeEntry,
  RoutineEntry,
  StudentAdmission,
  StudentEnrollmentHistory,
  WorkspaceMember,
} from '../types/madrasa';
import { RoleDashboards } from './RoleDashboards';
import {
  MadrasaFeaturesSection,
  PosterFeeStructureSection,
  PublicAdmissionInfoSection,
} from './MadrasaInfoSections';

interface OverviewAndClassesViewProps {
  mode: 'overview' | 'classes';
  portalRole: ActivePortalRole;
  activeMember: WorkspaceMember | null;
  verifiedEmail: string | null;
  madrasaNameBn: string;
  madrasaNameEn: string;
  academicYear: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  guardianStudents?: StudentAdmission[];
  enrollmentHistory?: StudentEnrollmentHistory[];
  feePayments?: FeePayment[];
  accountEntries?: AccountEntry[];
  examSubjects?: ExamSubject[];
  examResults?: ExamResult[];
  guardianMessages?: GuardianMessage[];
  dailyLogs: DailyLog[];
  activityLogs?: ActivityLog[];
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  hijriOffsetDays: number;
  canEditClasses: boolean;
  editableClassIds: string[] | null;
  isPreviewMode?: boolean;
  dashboardPreview?: ReactNode;
  lang: LangMode;
  onSelectClassForStudents: (
    classId: string,
    onlyMissing?: boolean,
    missingDocId?: string
  ) => void;
  onOpenClassesTab: () => void;
  onOpenDailyLog: () => void;
  onOpenRoutineTab: () => void;
  onOpenHolidaysTab: () => void;
  onOpenResultsTab: (classId?: string) => void;
  onQuickAddStudent: (classId?: string) => void;
  onSaveBatchExistingStudents: (
    cls: AcademicClass,
    rows: BatchExistingStudentInput[]
  ) => Promise<number>;
  onPromoteStudents?: (
    fromClass: AcademicClass,
    toClass: AcademicClass,
    items: Array<{ student: StudentAdmission; newRoll: number; markAsExisting: boolean }>
  ) => Promise<number>;
  onPromoteAllClasses?: (batches: AutoClassPromotionBatch[]) => Promise<number>;
  onOpenAndroidGuide: () => void;
  onOpenFeesTab: () => void;
  onOpenAccountsTab?: () => void;
  onOpenReportsTab?: () => void;
  onOpenMessagesTab?: () => void;
  onOpenSettingsTab: () => void;
  onOpenApprovalsTab?: () => void;
  pendingAccessCount?: number;
  pendingGuardianLinkCount?: number;
  onOpenLoginModal: (tab?: 'admin_pin' | 'staff_pin' | 'google' | 'guardian') => void;
  onSwitchRolePreview?: (role: ActivePortalRole) => void;
  afterDashboardSlot?: React.ReactNode;
  workspaceId?: string;
  currentUserUid?: string;
  currentUserName?: string;
  onNotify?: (msg: string) => void;
}

const MONTH_NAMES_BN = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

const MONTH_NAMES_EN = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

function createEmptyBatchRow(roll: number): BatchExistingStudentInput {
  return {
    classRoll: roll,
    nameBn: '',
    fatherName: '',
    motherName: '',
    birthDate: '',
    guardianName: '',
    guardianRelation: 'পিতা',
    guardianPhone: '',
    address: '',
  };
}

export function OverviewAndClassesView({
  mode,
  portalRole,
  activeMember,
  verifiedEmail,
  madrasaNameBn,
  madrasaNameEn,
  academicYear,
  classes,
  docTypes,
  students,
  guardianStudents = [],
  enrollmentHistory = [],
  feePayments = [],
  accountEntries = [],
  examSubjects = [],
  examResults = [],
  guardianMessages = [],
  dailyLogs,
  activityLogs = [],
  routines,
  holidays,
  notices,
  hijriOffsetDays,
  canEditClasses,
  editableClassIds,
  isPreviewMode = false,
  dashboardPreview = null,
  lang,
  onSelectClassForStudents,
  onOpenClassesTab,
  onOpenDailyLog,
  onOpenRoutineTab,
  onOpenHolidaysTab,
  onOpenResultsTab,
  onQuickAddStudent,
  onSaveBatchExistingStudents,
  onPromoteStudents,
  onPromoteAllClasses,
  onOpenAndroidGuide,
  onOpenFeesTab,
  onOpenAccountsTab,
  onOpenReportsTab,
  onOpenMessagesTab,
  onOpenSettingsTab,
  onOpenApprovalsTab,
  pendingAccessCount = 0,
  pendingGuardianLinkCount = 0,
  workspaceId,
  currentUserUid,
  currentUserName,
  onNotify,
  onOpenLoginModal,
  onSwitchRolePreview,
  afterDashboardSlot,
}: OverviewAndClassesViewProps) {
  const t = UI_TEXT[lang];
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const classMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c])),
    [sortedClasses]
  );

  // Batch continuing student modal state (requires complete info for every row)
  const [batchModalOpen, setBatchModalOpen] = useState<boolean>(false);
  const [batchClassId, setBatchClassId] = useState<string>(classes[0]?.id || 'play');
  const [batchCountInput, setBatchCountInput] = useState<string>('5');
  const [batchRows, setBatchRows] = useState<BatchExistingStudentInput[]>([]);
  const [batchCommonAddress, setBatchCommonAddress] = useState<string>('');
  const [recentAddresses] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('annahda_recent_addresses_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === 'string' && item.trim().length > 0).slice(0, 5)
        : [];
    } catch {
      return [];
    }
  });
  const [generatingBatch, setGeneratingBatch] = useState<boolean>(false);
  const [batchError, setBatchError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Year-End 1-Click Promotion Wizard State (All Classes Auto + Single Class)
  const [promoModalOpen, setPromoModalOpen] = useState(false);
  const [promoMode, setPromoMode] = useState<'all' | 'single'>('all');
  const [promoFromClassId, setPromoFromClassId] = useState<string>('');
  const [promoToClassId, setPromoToClassId] = useState<string>('');
  const [promoMarkExisting, setPromoMarkExisting] = useState<boolean>(true);
  const [promoRows, setPromoRows] = useState<
    Array<{
      student: StudentAdmission;
      result?: ExamResult;
      selected: boolean;
      newRoll: number;
      alreadyPromoted?: boolean;
    }>
  >([]);
  const [allPromoSortBy, setAllPromoSortBy] = useState<'merit' | 'roll'>('merit');
  const [allPromoGroups, setAllPromoGroups] = useState<
    Array<{
      fromClassId: string;
      toClassId: string; // '__graduate__' or target class id
      enabled: boolean;
      expanded: boolean;
      rows: Array<{
        student: StudentAdmission;
        result?: ExamResult;
        selected: boolean;
        newRoll: number;
        alreadyPromoted?: boolean;
      }>;
    }>
  >([]);
  const [promoBusy, setPromoBusy] = useState(false);
  const [promoError, setPromoError] = useState<string | null>(null);
  const [promoSummary, setPromoSummary] = useState<{
    count: number;
    classCount: number;
    fromYear: string;
    toYear: string;
  } | null>(null);

  const promoFromYear = normalizeAcademicYear(academicYear);
  const promoToYear = getNextPromotionYear(promoFromYear);

  useBackLayer(batchModalOpen, 'overview-batch-modal', () =>
    setBatchModalOpen(false)
  );
  useBackLayer(promoModalOpen, 'overview-promo-modal', () =>
    setPromoModalOpen(false)
  );

  const buildPromotionRows = (
    fromId: string,
    sortBy: 'merit' | 'roll' = 'merit'
  ) => {
    const inactiveStatuses = new Set(['archived', 'dropped', 'transferred', 'graduated']);
    const classStudents = students.filter(
      (s) =>
        s.classId === fromId &&
        (!s.enrollmentStatus || !inactiveStatuses.has(s.enrollmentStatus))
    );
    const cleanAcademicYear = normalizeExamYear(academicYear);
    const resultByStudent = new Map<string, ExamResult>();
    for (const r of examResults) {
      if (r.classId !== fromId) continue;
      if (resultTerm(r) !== 'annual') continue;
      const existing = resultByStudent.get(r.studentId);
      if (!existing || normalizeExamYear(r.examYear) === cleanAcademicYear) {
        resultByStudent.set(r.studentId, r);
      }
    }

    const combined = classStudents.map((stu) => {
      const res = resultByStudent.get(stu.id);
      const alreadyPromoted = isPromotedStudent(stu, promoToYear);
      const selected = alreadyPromoted ? false : res ? Boolean(res.passed) : true;
      return {
        student: stu,
        result: res,
        selected,
        alreadyPromoted,
      };
    });

    combined.sort((a, b) => {
      if (sortBy === 'merit') {
        const passA = a.result ? (a.result.passed ? 1 : 0) : 1;
        const passB = b.result ? (b.result.passed ? 1 : 0) : 1;
        if (passB !== passA) return passB - passA;
        const scoreA = a.result?.totalObtained ?? -1;
        const scoreB = b.result?.totalObtained ?? -1;
        if (scoreB !== scoreA) return scoreB - scoreA;
      }
      return (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999);
    });

    let nextRoll = 1;
    return combined.map((item) => ({
      ...item,
      newRoll: item.selected ? nextRoll++ : (item.student.classRoll ?? nextRoll++),
    }));
  };

  const buildAllClassPromoGroups = (sortBy: 'merit' | 'roll' = 'merit') => {
    const groups: typeof allPromoGroups = [];
    for (let idx = 0; idx < sortedClasses.length; idx += 1) {
      const cls = sortedClasses[idx];
      const rows = buildPromotionRows(cls.id, sortBy);
      if (rows.length === 0) continue;
      const nextCls = sortedClasses[idx + 1] || null;
      groups.push({
        fromClassId: cls.id,
        toClassId: nextCls ? nextCls.id : '__graduate__',
        enabled: Boolean(nextCls),
        expanded: false,
        rows,
      });
    }
    return groups;
  };

  const openPromotionWizard = (initialFromId?: string, forcedMode?: 'all' | 'single') => {
    const defaultFrom =
      initialFromId ||
      sortedClasses.find((c) => (studentsByClass.get(c.id)?.length || 0) > 0)?.id ||
      sortedClasses[0]?.id ||
      '';
    const fromIdx = sortedClasses.findIndex((c) => c.id === defaultFrom);
    const defaultTo =
      (fromIdx >= 0 && sortedClasses[fromIdx + 1]?.id) ||
      sortedClasses[sortedClasses.length - 1]?.id ||
      '';
    const chosenMode: 'all' | 'single' =
      forcedMode || (!initialFromId && onPromoteAllClasses ? 'all' : 'single');
    setPromoMode(chosenMode);
    setAllPromoSortBy('merit');
    setAllPromoGroups(buildAllClassPromoGroups('merit'));
    setPromoFromClassId(defaultFrom);
    setPromoToClassId(defaultTo);
    setPromoMarkExisting(true);
    setPromoError(null);
    setPromoSummary(null);
    setPromoRows(buildPromotionRows(defaultFrom, 'merit'));
    setPromoModalOpen(true);
  };

  const handlePromoFromClassChange = (nextFromId: string) => {
    setPromoFromClassId(nextFromId);
    const idx = sortedClasses.findIndex((c) => c.id === nextFromId);
    if (idx >= 0 && sortedClasses[idx + 1]) {
      setPromoToClassId(sortedClasses[idx + 1].id);
    }
    setPromoRows(buildPromotionRows(nextFromId, 'merit'));
  };

  const renumberSelectedPromoRows = (
    rows: typeof promoRows,
    sortBy?: 'merit' | 'roll'
  ) => {
    const list = [...rows];
    if (sortBy === 'merit') {
      list.sort((a, b) => {
        const sA = a.result?.totalObtained ?? -1;
        const sB = b.result?.totalObtained ?? -1;
        if (sB !== sA) return sB - sA;
        return (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999);
      });
    } else if (sortBy === 'roll') {
      list.sort((a, b) => (a.student.classRoll ?? 9999) - (b.student.classRoll ?? 9999));
    }
    let rollCounter = 1;
    return list.map((r) =>
      r.selected ? { ...r, newRoll: rollCounter++ } : r
    );
  };

  const movePromoRow = (rows: typeof promoRows, index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= rows.length) return rows;
    const copy = [...rows];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    return renumberSelectedPromoRows(copy);
  };

  const studentsByClass = useMemo(() => {
    const map = new Map<string, StudentAdmission[]>();
    for (const c of sortedClasses) map.set(c.id, []);
    for (const s of students) {
      if (s.enrollmentStatus && s.enrollmentStatus !== 'active') continue;
      const list = map.get(s.classId);
      if (list) list.push(s);
    }
    return map;
  }, [sortedClasses, students]);

  const levelGroups: ClassLevel[] = ['pre_primary', 'ebtedayee', 'dakhil'];

  const canModifyClass = (classId: string) =>
    canEditClasses && (!editableClassIds || editableClassIds.includes(classId));

  const buildRowsForClass = (clsId: string, desiredCount: number) => {
    const cls = classMap.get(clsId);
    const inClass = studentsByClass.get(clsId) || [];
    const startRoll = getClassCounts(
      cls || sortedClasses[0],
      inClass
    ).nextRoll;
    const safeCount = Math.max(1, Math.min(25, desiredCount));
    return Array.from({ length: safeCount }, (_, idx) =>
      createEmptyBatchRow(startRoll + idx)
    );
  };

  const openBatchModalForClass = (clsId?: string) => {
    const targetCls =
      clsId && canModifyClass(clsId)
        ? clsId
        : sortedClasses.find((c) => canModifyClass(c.id))?.id ||
          sortedClasses[0]?.id ||
          'play';
    setBatchClassId(targetCls);
    setBatchCountInput('3');
    setBatchRows(buildRowsForClass(targetCls, 3));
    setBatchError(null);
    setBatchModalOpen(true);
  };

  useEffect(() => {
    if (!batchModalOpen) return;
    if (batchRows.length === 0) {
      setBatchRows(buildRowsForClass(batchClassId, 3));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchModalOpen]);

  const handlePrepareBatchRows = () => {
    const count = Math.max(
      1,
      Math.min(25, parseInt(toLatinDigits(batchCountInput), 10) || 3)
    );
    setBatchCountInput(String(count));
    setBatchRows(buildRowsForClass(batchClassId, count));
    setBatchError(null);
  };

  const handleBatchClassChange = (newClassId: string) => {
    setBatchClassId(newClassId);
    const count = Math.max(
      1,
      Math.min(25, parseInt(toLatinDigits(batchCountInput), 10) || 3)
    );
    setBatchRows(buildRowsForClass(newClassId, count));
    setBatchError(null);
  };

  const updateBatchRow = (
    idx: number,
    patch: Partial<BatchExistingStudentInput>
  ) => {
    setBatchRows((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, ...patch } : row))
    );
  };

  const handleRemoveBatchRow = (idx: number) => {
    setBatchRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleApplyBatchCommonAddress = (addr: string) => {
    const clean = addr.trim();
    if (!clean) return;
    setBatchCommonAddress(clean);
    setBatchRows((prev) =>
      prev.map((row) => (row.address.trim() ? row : { ...row, address: clean }))
    );
  };

  const handleBatchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cls = sortedClasses.find((c) => c.id === batchClassId);
    if (!cls || batchRows.length === 0) return;

    for (let i = 0; i < batchRows.length; i += 1) {
      const r = batchRows[i];
      if (!r.nameBn.trim()) {
        setBatchError(
          lang === 'bn'
            ? `সারি #${formatNumber(i + 1, 'bn')} (রোল ${formatNumber(r.classRoll, 'bn')}): পূর্ববর্তী শিক্ষার্থীর নাম দেওয়া বাধ্যতামূলক।`
            : `Row #${i + 1} (Roll ${r.classRoll}): Student name is required.`
        );
        return;
      }
    }

    setGeneratingBatch(true);
    setBatchError(null);
    setActionError(null);
    try {
      const created = await onSaveBatchExistingStudents(cls, batchRows);
      if (created > 0) {
        try {
          const uniqueAddrs = Array.from(
            new Set([
              ...batchRows.map((r) => r.address.trim()).filter(Boolean),
              ...recentAddresses,
            ])
          ).slice(0, 5);
          localStorage.setItem('annahda_recent_addresses_v1', JSON.stringify(uniqueAddrs));
        } catch {
          // ignore
        }
        setBatchModalOpen(false);
      }
    } catch (err) {
      setBatchError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'পূর্ববর্তী শিক্ষার্থী সংরক্ষণ করা যায়নি।'
            : 'Failed to save continuing student records.'
      );
    } finally {
      setGeneratingBatch(false);
    }
  };

  return (
    <div className="space-y-6">
      {actionError && (
        <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 rounded-xl px-4 py-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{actionError}</span>
          </div>
          <button
            type="button"
            onClick={() => setActionError(null)}
            className="p-1 hover:bg-red-100 rounded cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {mode === 'overview' && isPreviewMode && dashboardPreview}

      {mode === 'overview' && (
        <RoleDashboards
          portalRole={portalRole}
          activeMember={activeMember}
          verifiedEmail={verifiedEmail || ''}
          madrasaNameBn={madrasaNameBn}
          madrasaNameEn={madrasaNameEn}
          academicYear={academicYear}
          classes={classes}
          docTypes={docTypes}
          students={students}
          guardianStudents={guardianStudents}
          enrollmentHistory={enrollmentHistory}
          feePayments={feePayments}
          accountEntries={accountEntries}
          examSubjects={examSubjects}
          examResults={examResults}
          guardianMessages={guardianMessages}
          dailyLogs={dailyLogs}
          activityLogs={activityLogs}
          routines={routines}
          holidays={holidays}
          notices={notices}
          hijriOffsetDays={hijriOffsetDays}
          editableClassIds={editableClassIds}
          isPreviewMode={isPreviewMode}
          lang={lang}
          onSelectClassForStudents={onSelectClassForStudents}
          onOpenClassesTab={onOpenClassesTab}
          onOpenDailyLog={onOpenDailyLog}
          onOpenRoutineTab={onOpenRoutineTab}
          onOpenHolidaysTab={onOpenHolidaysTab}
          onOpenResultsTab={onOpenResultsTab}
          onOpenFeesTab={onOpenFeesTab}
          onOpenAccountsTab={onOpenAccountsTab || (() => {})}
          onOpenReportsTab={onOpenReportsTab || (() => {})}
          onOpenMessagesTab={onOpenMessagesTab || (() => {})}
          onOpenSettingsTab={onOpenSettingsTab}
          onOpenApprovalsTab={onOpenApprovalsTab}
          pendingAccessCount={pendingAccessCount}
          pendingGuardianLinkCount={pendingGuardianLinkCount}
          onQuickAddStudent={onQuickAddStudent}
          onOpenBatchPrevModal={() => openBatchModalForClass()}
          onOpenAndroidGuide={onOpenAndroidGuide}
          onOpenLoginModal={onOpenLoginModal}
          onSwitchRolePreview={onSwitchRolePreview}
          workspaceId={workspaceId}
          currentUserUid={currentUserUid}
          currentUserName={currentUserName}
          onNotify={onNotify}
        />
      )}

      {/* Quick Actions 4-box grid & 6 Dashboard Preview placed right below the main dashboard boxes */}
      {mode === 'overview' && afterDashboardSlot}

      {mode === 'overview' && (
        <>
          <MadrasaFeaturesSection lang={lang} />
          <PosterFeeStructureSection classes={classes} lang={lang} />
          <PublicAdmissionInfoSection lang={lang} />
        </>
      )}

      {/* DEDICATED CLASSES OPTION PAGE (mode === 'classes') */}
      {mode === 'classes' && (
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
                <Users className="w-4 h-4 text-[#136F46]" />
                <span>
                  {lang === 'bn'
                    ? 'শ্রেণিভিত্তিক শিক্ষার্থী ও পরবর্তী রোল'
                    : 'Class-wise Students & Next Roll'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {lang === 'bn'
                  ? 'পূর্ববর্তী শিক্ষার্থীর ক্ষেত্রে শুধু নাম দিলেই যুক্ত করা যাবে; অসম্পূর্ণ তথ্য পরে নোটিফিকেশন থেকে পূরণ করা যাবে।'
                  : 'Continuing students only require their name; missing details can be completed anytime from Notifications.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {canEditClasses && (portalRole === 'admin' || portalRole === 'head_teacher' || portalRole === 'moderator') && (onPromoteStudents || onPromoteAllClasses) && (
                <button
                  type="button"
                  onClick={() => openPromotionWizard()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'বার্ষিক অটো প্রোমোশন (সব শ্রেণি)' : 'Auto Class Promotion'}
                  </span>
                </button>
              )}
              {canEditClasses && (
                <button
                  type="button"
                  onClick={() => openBatchModalForClass()}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>
                    {lang === 'bn' ? 'পূর্ববর্তী শিক্ষার্থী এন্ট্রি' : 'Batch Previous Roster'}
                  </span>
                </button>
              )}
{canEditClasses && (
              <button
                type="button"
                onClick={() => onQuickAddStudent()}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'নতুন ভর্তি' : 'New Admission'}</span>
              </button>
              )}
            </div>
          </div>

          <div className="divide-y divide-slate-200">
            {levelGroups.map((lvl) => {
              const levelClasses = sortedClasses.filter((c) => c.level === lvl);
              if (levelClasses.length === 0) return null;
              const lvlPrev = levelClasses.reduce(
                (acc, c) =>
                  acc + getClassCounts(c, studentsByClass.get(c.id) || []).previousCount,
                0
              );
              const lvlNew = levelClasses.reduce(
                (acc, c) =>
                  acc + getClassCounts(c, studentsByClass.get(c.id) || []).newAdmittedCount,
                0
              );
              const lvlTotal = lvlPrev + lvlNew;

              return (
                <div key={lvl}>
                  <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#092C44]">
                      {LEVEL_LABELS[lvl][lang]}
                    </span>
                    <span className="font-mono-tabular text-slate-600">
                      {lang === 'bn'
                        ? `মোট ${formatNumber(lvlTotal, 'bn')} জন · পূর্ববর্তী ${formatNumber(lvlPrev, 'bn')} · নতুন ${formatNumber(lvlNew, 'bn')}`
                        : `Total ${lvlTotal} · Prev ${lvlPrev} · New ${lvlNew}`}
                    </span>
                  </div>

                  {/* Mobile Card Layout */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {levelClasses.map((cls) => {
                      const classStudents = studentsByClass.get(cls.id) || [];
                      const counts = getClassCounts(cls, classStudents);

                      return (
                        <div key={cls.id} className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => onSelectClassForStudents(cls.id, false)}
                              className="text-left text-sm font-bold text-slate-900 hover:text-[#092C44] cursor-pointer"
                            >
                              {lang === 'bn' ? cls.nameBn : cls.nameEn}
                            </button>
                            <span className="font-mono-tabular text-xs font-bold text-[#136F46] shrink-0">
                              {lang === 'bn' ? 'পরবর্তী রোল' : 'Next Roll'}:{' '}
                              {formatNumber(counts.nextRoll, lang)}
                            </span>
                          </div>

                          <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-center">
                            <div>
                              <p className="text-xs text-slate-500">{t.previousStudents}</p>
                              <p className="font-mono-tabular text-sm font-semibold text-slate-800 mt-0.5">
                                {formatNumber(counts.previousCount, lang)}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">{t.newAdmitted}</p>
                              <p className="font-mono-tabular text-sm font-semibold text-[#136F46] mt-0.5">
                                {formatNumber(counts.newAdmittedCount, lang)}
                              </p>
                            </div>
                            <div>
                              <p className="text-xs text-slate-500">{t.totalStudents}</p>
                              <p className="font-mono-tabular text-sm font-bold text-[#092C44] mt-0.5">
                                {formatNumber(counts.totalStudents, lang)}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center justify-between gap-2 pt-0.5">
                            {canModifyClass(cls.id) ? (
                              <button
                                type="button"
                                onClick={() => openBatchModalForClass(cls.id)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                              >
                                <Layers className="w-3 h-3" />
                                <span>{lang === 'bn' ? '+ পূর্ববর্তী' : '+ Prev'}</span>
                              </button>
                            ) : (
                              <span />
                            )}

                            <div className="flex flex-wrap items-center gap-1.5">
                              {canEditClasses && (portalRole === 'admin' || portalRole === 'head_teacher' || portalRole === 'moderator') && (onPromoteStudents || onPromoteAllClasses) && classStudents.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => openPromotionWizard(cls.id, 'single')}
                                  className="px-2.5 py-1.5 text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 cursor-pointer"
                                >
                                  {lang === 'bn' ? 'প্রোমোশন' : 'Promote'}
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onSelectClassForStudents(cls.id, false)}
                                className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                              >
                                {lang === 'bn' ? 'তালিকা' : 'List'}
                              </button>
                              {canModifyClass(cls.id) && (
                                <button
                                  type="button"
                                  onClick={() => onQuickAddStudent(cls.id)}
                                  className="px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                                >
                                  {lang === 'bn' ? '+ ভর্তি' : '+ Admit'}
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop & Tablet Clean Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                          <th className="py-2.5 px-3 text-right">{t.previousStudents}</th>
                          <th className="py-2.5 px-3 text-right">{t.newAdmitted}</th>
                          <th className="py-2.5 px-3 text-right">{t.totalStudents}</th>
                          <th className="py-2.5 px-3 text-right">{t.nextRollLabel}</th>
                          <th className="py-2.5 pl-3 pr-6 text-right">{t.colActions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 text-xs">
                        {levelClasses.map((cls) => {
                          const classStudents = studentsByClass.get(cls.id) || [];
                          const counts = getClassCounts(cls, classStudents);

                          return (
                            <tr key={cls.id} className="hover:bg-slate-50/80 transition-colors">
                              <td className="py-3 pl-6 pr-3 font-semibold text-slate-900">
                                <button
                                  type="button"
                                  onClick={() => onSelectClassForStudents(cls.id, false)}
                                  className="text-left hover:text-[#092C44] hover:underline cursor-pointer"
                                >
                                  {lang === 'bn' ? cls.nameBn : cls.nameEn}
                                </button>
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular text-slate-700">
                                {formatNumber(counts.previousCount, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#136F46]">
                                {formatNumber(counts.newAdmittedCount, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#092C44]">
                                {formatNumber(counts.totalStudents, lang)}
                              </td>

                              <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-[#136F46] whitespace-nowrap">
                                {lang === 'bn' ? 'রোল' : 'Roll'} {formatNumber(counts.nextRoll, lang)}
                              </td>

                              <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                                <div className="inline-flex items-center gap-3">
                                  <button
                                    type="button"
                                    onClick={() => onSelectClassForStudents(cls.id, false)}
                                    className="text-xs font-medium text-slate-600 hover:text-[#092C44] cursor-pointer"
                                  >
                                    {lang === 'bn' ? 'তালিকা' : 'List'}
                                  </button>
                                  {canEditClasses && (portalRole === 'admin' || portalRole === 'head_teacher' || portalRole === 'moderator') && (onPromoteStudents || onPromoteAllClasses) && classStudents.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => openPromotionWizard(cls.id, 'single')}
                                      className="text-xs font-semibold text-[#136F46] hover:underline cursor-pointer"
                                    >
                                      {lang === 'bn' ? 'প্রোমোশন' : 'Promote'}
                                    </button>
                                  )}
                                  {canModifyClass(cls.id) && (
                                    <>
                                      <button
                                        type="button"
                                        onClick={() => openBatchModalForClass(cls.id)}
                                        className="text-xs font-medium text-slate-700 hover:text-[#092C44] cursor-pointer"
                                      >
                                        {lang === 'bn' ? '+ পূর্ববর্তী' : '+ Prev'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => onQuickAddStudent(cls.id)}
                                        className="text-xs font-semibold text-[#092C44] hover:underline cursor-pointer"
                                      >
                                        {lang === 'bn' ? '+ ভর্তি' : '+ Admit'}
                                      </button>
                                    </>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Batch Verified Continuing Student Entry Modal (Requires full student info for every row) */}
      {batchModalOpen && (
        <div className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-2.5 sm:p-4 pt-safe">
          <div className="bg-white rounded-2xl max-w-4xl w-full max-h-[94dvh] flex flex-col shadow-xl border border-slate-200 overflow-hidden animate-modal-pop my-auto">
            <div className="px-5 py-4 bg-[#092C44] text-white flex items-center justify-between gap-3 border-b-2 border-[#E5A913]/60">
              <div className="flex items-center gap-2.5">
                <Layers className="w-5 h-5 text-[#E5A913] shrink-0" />
                <div>
                  <h3 className="font-display font-bold text-sm">
                    {lang === 'bn'
                      ? 'দ্রুত পূর্ববর্তী শিক্ষার্থী এন্ট্রি (শুধু নাম আবশ্যক)'
                      : 'Fast Continuing Student Batch Entry (Name Only Required)'}
                  </h3>
                  <p className="text-xs text-slate-300">
                    {lang === 'bn'
                      ? 'শুধু শিক্ষার্থীর নাম ও রোল দিলেই সেভ হবে · পিতা-মাতা, মোবাইল ও ঠিকানা চাইলে ফাঁকা রাখুন (পরে নোটিফিকেশন থেকে পূরণ করতে পারবেন)।'
                      : 'Only name & roll required · Leave parents/phone/address blank if needed and complete later from Notifications.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBatchModalOpen(false)}
                className="text-slate-300 hover:text-white p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleBatchSubmit} className="flex-1 flex flex-col overflow-hidden">
              <div className="px-5 py-3 border-b border-slate-200 bg-white flex flex-wrap items-end gap-3">
                <div className="flex-1 min-w-[180px]">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'শ্রেণি নির্বাচন' : 'Select Class'}
                  </label>
                  <select
                    value={batchClassId}
                    onChange={(e) => handleBatchClassChange(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                  >
                    {sortedClasses
                      .filter((c) => canModifyClass(c.id))
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {lang === 'bn' ? c.nameBn : c.nameEn}
                        </option>
                      ))}
                  </select>
                </div>

                <div className="w-36">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'একসাথে সারি (১–২৫)' : 'Rows (1–25)'}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    value={batchCountInput}
                    onChange={(e) => setBatchCountInput(e.target.value)}
                    className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                  />
                </div>

                <button
                  type="button"
                  onClick={handlePrepareBatchRows}
                  className="min-h-[38px] px-3.5 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 border border-slate-300 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'ফরম সারি তৈরি করুন' : 'Prepare Rows'}
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-slate-50/50">
                {/* Fast Batch Speed Toolbar: 1-Click Common Address Fill */}
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-[#092C44] shrink-0">
                      <MapPin className="w-3.5 h-3.5 text-[#136F46]" />
                      <span>{lang === 'bn' ? 'দ্রুত ঠিকানা পূরণ:' : 'Quick Address Fill:'}</span>
                    </div>
                    <input
                      type="text"
                      value={batchCommonAddress}
                      onChange={(e) => setBatchCommonAddress(e.target.value)}
                      placeholder={
                        lang === 'bn'
                          ? 'সাধারণ গ্রাম / এলাকা লিখুন (যেমন: দয়ারামপুর, বাগাতিপাড়া)'
                          : 'Common village / area for empty rows'
                      }
                      className="flex-1 min-h-[34px] px-2.5 py-1 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                    />
                    <button
                      type="button"
                      onClick={() => handleApplyBatchCommonAddress(batchCommonAddress)}
                      disabled={!batchCommonAddress.trim()}
                      className="min-h-[34px] px-3 py-1 text-xs font-bold text-[#092C44] bg-[#E5A913]/20 border border-[#E5A913]/50 rounded-lg hover:bg-[#E5A913]/30 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {lang === 'bn' ? 'খালি সব সারিতে বসান' : 'Apply to Empty Rows'}
                    </button>
                  </div>
                  {recentAddresses.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs font-semibold text-slate-500">
                        {lang === 'bn' ? '১-ট্যাপে বসান:' : '1-Tap:'}
                      </span>
                      {recentAddresses.map((addr) => (
                        <button
                          key={addr}
                          type="button"
                          onClick={() => handleApplyBatchCommonAddress(addr)}
                          className="px-2 py-0.5 text-xs font-semibold text-[#092C44] bg-slate-100 hover:bg-[#092C44]/10 border border-slate-200 rounded-md cursor-pointer truncate max-w-[200px]"
                        >
                          {addr}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {batchError && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{batchError}</span>
                  </div>
                )}

                {batchRows.map((row, idx) => (
                  <div
                    key={idx}
                    className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3"
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-[#092C44]">
                          #{formatNumber(idx + 1, lang)}
                        </span>
                        <label className="text-xs font-semibold text-slate-600">
                          {lang === 'bn' ? 'রোল নং:' : 'Roll:'}
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={4}
                          required
                          value={row.classRoll}
                          onChange={(e) =>
                            updateBatchRow(idx, {
                              classRoll: Math.max(
                                1,
                                parseInt(toLatinDigits(e.target.value), 10) || 1
                              ),
                            })
                          }
                          className="w-20 px-2 py-1 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-md"
                        />
                      </div>

                      {batchRows.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveBatchRow(idx)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded cursor-pointer"
                          title={lang === 'bn' ? 'সারি সরান' : 'Remove row'}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <div>
                        <label className="block text-xs font-semibold text-slate-600 mb-1">
                          {lang === 'bn' ? 'শিক্ষার্থীর নাম *' : 'Student Name *'}
                        </label>
                        <input
                          type="text"
                          required
                          value={row.nameBn}
                          onChange={(e) => updateBatchRow(idx, { nameBn: e.target.value })}
                          placeholder={lang === 'bn' ? 'পূর্ণ নাম' : 'Full Name'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-1">
                          {lang === 'bn' ? 'পিতার নাম (ঐচ্ছিক)' : 'Father Name (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={row.fatherName}
                          onChange={(e) => {
                            const nextFather = e.target.value;
                            const shouldSyncGuardian =
                              row.guardianRelation === 'পিতা' &&
                              (!row.guardianName.trim() ||
                                row.guardianName.trim() === row.fatherName.trim());
                            updateBatchRow(idx, {
                              fatherName: nextFather,
                              ...(shouldSyncGuardian ? { guardianName: nextFather } : {}),
                            });
                          }}
                          placeholder={lang === 'bn' ? 'পিতার নাম' : 'Father Name'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-1">
                          {lang === 'bn' ? 'মাতার নাম (ঐচ্ছিক)' : 'Mother Name (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={row.motherName}
                          onChange={(e) => updateBatchRow(idx, { motherName: e.target.value })}
                          placeholder={lang === 'bn' ? 'মাতার নাম' : 'Mother Name'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-1">
                          {lang === 'bn' ? 'জন্ম তারিখ (ঐচ্ছিক)' : 'Date of Birth (Optional)'}
                        </label>
                        <input
                          type="date"
                          value={row.birthDate}
                          onChange={(e) => updateBatchRow(idx, { birthDate: e.target.value })}
                          className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-1">
                          {lang === 'bn' ? 'অভিভাবকের নাম (ঐচ্ছিক)' : 'Guardian Name (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={row.guardianName}
                          onChange={(e) => updateBatchRow(idx, { guardianName: e.target.value })}
                          placeholder={lang === 'bn' ? 'অভিভাবকের নাম' : 'Guardian'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-1">
                          {lang === 'bn' ? 'সম্পর্ক (ঐচ্ছিক)' : 'Relation (Optional)'}
                        </label>
                        <select
                          value={row.guardianRelation}
                          onChange={(e) =>
                            updateBatchRow(idx, { guardianRelation: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        >
                          {GUARDIAN_RELATION_OPTIONS.map((opt) => (
                            <option key={opt.bn} value={opt.bn}>
                              {lang === 'bn' ? opt.bn : opt.en}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-1">
                          {lang === 'bn' ? 'মোবাইল নম্বর (ঐচ্ছিক)' : 'Mobile Phone (Optional)'}
                        </label>
                        <input
                          type="tel"
                          value={row.guardianPhone}
                          onChange={(e) => updateBatchRow(idx, { guardianPhone: e.target.value })}
                          placeholder="01XXXXXXXXX"
                          className="w-full px-2.5 py-1.5 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-semibold text-slate-500 mb-1">
                          {lang === 'bn' ? 'পূর্ণ ঠিকানা (ঐচ্ছিক)' : 'Address (Optional)'}
                        </label>
                        <input
                          type="text"
                          value={row.address}
                          onChange={(e) => updateBatchRow(idx, { address: e.target.value })}
                          placeholder={lang === 'bn' ? 'গ্রাম, ডাকঘর, উপজেলা' : 'Village, Post, Upazila'}
                          className="w-full px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="px-5 py-3.5 border-t border-slate-200 bg-white flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setBatchModalOpen(false)}
                  className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={generatingBatch || batchRows.length === 0}
                  className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors disabled:opacity-60 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>
                    {generatingBatch
                      ? lang === 'bn'
                        ? 'সংরক্ষণ হচ্ছে...'
                        : 'Saving...'
                      : lang === 'bn'
                        ? `${formatNumber(batchRows.length, 'bn')} জন শিক্ষার্থী সংরক্ষণ করুন`
                        : `Save ${batchRows.length} Continuing Students`}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* YEAR-END 1-CLICK CLASS PROMOTION WIZARD MODAL */}
      {promoModalOpen && (
        <div
          className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-2.5 sm:p-4 pt-safe overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-auto animate-modal-pop">
            <div className="px-5 py-4 bg-[#092C44] text-white flex items-center justify-between gap-3 border-b-2 border-[#E5A913]/60">
              <div className="flex items-center gap-2 min-w-0">
                <GraduationCap className="w-5 h-5 text-[#E5A913] shrink-0" />
                <div className="min-w-0">
                  <h3 className="font-display text-sm sm:text-base font-bold truncate">
                    {lang === 'bn'
                      ? 'বার্ষিক শ্রেণি প্রোমোশন উইজার্ড (১ ক্লিকে পরবর্তী শ্রেণিতে উত্তীর্ণ)'
                      : 'Year-End Class Promotion Wizard (1-Click Roll & Class Upgrade)'}
                  </h3>
                  <p className="text-xs text-slate-200 truncate">
                    {lang === 'bn'
                      ? 'পরীক্ষার রেজাল্ট ও মেধাক্রম অনুযায়ী পাশ করা শিক্ষার্থীদের নতুন রোলসহ পরবর্তী শ্রেণিতে স্থানান্তর করুন'
                      : 'Promote passed students with sequential rolls based on exam merit or previous roll'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPromoModalOpen(false)}
                className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-xs flex-1">
              {promoError && (
                <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl px-3.5 py-2.5 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{promoError}</span>
                </div>
              )}

              {/* Mode Switch: All Classes Auto vs Single Class */}
              <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 p-1.5 rounded-xl">
                <div className="flex items-center gap-1.5 flex-wrap">
                  {onPromoteAllClasses && (
                    <button
                      type="button"
                      onClick={() => setPromoMode('all')}
                      className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                        promoMode === 'all'
                          ? 'bg-[#092C44] text-white shadow-xs'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      {lang === 'bn' ? 'সমস্ত শ্রেণি অটো (১ ক্লিকে)' : 'All Classes Auto (1-Click)'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setPromoMode('single')}
                    className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      promoMode === 'single'
                        ? 'bg-[#092C44] text-white shadow-xs'
                        : 'text-slate-700 hover:bg-white'
                    }`}
                  >
                    {lang === 'bn' ? '১টি শ্রেণি আলাদা' : 'Single Class'}
                  </button>
                </div>

                <label className="inline-flex items-center gap-1.5 px-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={promoMarkExisting}
                    onChange={(e) => setPromoMarkExisting(e.target.checked)}
                    className="rounded border-slate-300 text-[#092C44]"
                  />
                  <span>
                    {lang === 'bn'
                      ? 'উত্তীর্ণদের "পূর্ববর্তী শিক্ষার্থী" করুন'
                      : 'Mark as Continuing'}
                  </span>
                </label>
              </div>

              <div className="bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-sky-950">
                <span className="font-bold">
                  {lang === 'bn'
                    ? `শিক্ষাবর্ষ রূপান্তর: ${formatNumber(promoFromYear, 'bn')} → ${formatNumber(promoToYear, 'bn')}`
                    : `Session Transition: ${promoFromYear} → ${promoToYear}`}
                </span>
                <span className="text-[11px] text-sky-900 font-medium">
                  {lang === 'bn'
                    ? 'পূর্বের রেকর্ড অটুট থাকবে · নতুন বছরে বকেয়া ৳০ থেকে শুরু · ইতোমধ্যে উত্তীর্ণরা স্বয়ংক্রিয়ভাবে বাদ'
                    : 'Prior records preserved · New year starts at ৳0 · Already promoted skipped'}
                </span>
              </div>

              {promoSummary && (
                <div className="bg-emerald-50 border-2 border-emerald-300 rounded-xl p-4 space-y-2.5 text-emerald-950">
                  <p className="font-bold text-sm">
                    {lang === 'bn'
                      ? `✅ প্রোমোশন সম্পন্ন হয়েছে: ${formatNumber(promoSummary.classCount, 'bn')}টি শ্রেণির মোট ${formatNumber(promoSummary.count, 'bn')} জন শিক্ষার্থী ${formatNumber(promoSummary.toYear, 'bn')} শিক্ষাবর্ষে উত্তীর্ণ হয়েছে।`
                      : `✅ Promotion complete: ${promoSummary.count} students across ${promoSummary.classCount} classes moved to ${promoSummary.toYear}.`}
                  </p>
                  <p className="text-xs text-emerald-900">
                    {lang === 'bn'
                      ? 'শিক্ষার্থী তালিকার "উত্তীর্ণ" ট্যাব থেকে স্লিপ প্রিন্ট/PDF, অভিনন্দন বার্তা বা প্রয়োজনে রোলব্যাক করা যাবে।'
                      : 'Visit the Promoted tab in Students to print promotion slips, send notices, or rollback if needed.'}
                  </p>
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setPromoModalOpen(false);
                        setPromoSummary(null);
                        onSelectClassForStudents('all', false);
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-emerald-800 cursor-pointer"
                    >
                      {lang === 'bn' ? 'শিক্ষার্থী তালিকায় যান →' : 'Open Student Roster →'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPromoSummary(null);
                        setPromoModalOpen(false);
                      }}
                      className="min-h-[36px] px-3.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                    >
                      {lang === 'bn' ? 'বন্ধ করুন' : 'Close'}
                    </button>
                  </div>
                </div>
              )}

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-3.5 py-2.5 text-xs text-emerald-950 font-medium">
                {lang === 'bn'
                  ? 'নতুন শিক্ষাবর্ষের হিসাব নীতি: প্রোমোশনের পর পূর্ববর্তী বছরের কোনো বকেয়া টাকা নতুন বছরে যুক্ত হবে না — এবং পরে যেকোনো শ্রেণির "শিক্ষার্থী তালিকা → রোল ও পজিশন সাজান" থেকে রোল আলাদা করে বদলানো যাবে।'
                  : 'New Year Accounting: Prior-year dues do not carry forward — and you can adjust individual student rolls & positions anytime from Students → Reorder Rolls.'}
              </div>

              {promoMode === 'all' ? (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-700">
                      {lang === 'bn'
                        ? 'প্রতিটি শ্রেণি স্বয়ংক্রিয়ভাবে পরবর্তী শ্রেণির সাথে যুক্ত হয়েছে — প্রয়োজনে রোল বা শ্রেণি পরিবর্তন করুন:'
                        : 'All active classes are paired to their next class automatically:'}
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setAllPromoSortBy('merit');
                          setAllPromoGroups((prev) =>
                            prev.map((g) => ({
                              ...g,
                              rows: renumberSelectedPromoRows(g.rows, 'merit'),
                            }))
                          );
                        }}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                          allPromoSortBy === 'merit'
                            ? 'bg-[#136F46] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {lang === 'bn' ? 'সব শ্রেণি: মেধাক্রম রোল' : 'All: Sort by Merit'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setAllPromoSortBy('roll');
                          setAllPromoGroups((prev) =>
                            prev.map((g) => ({
                              ...g,
                              rows: renumberSelectedPromoRows(g.rows, 'roll'),
                            }))
                          );
                        }}
                        className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                          allPromoSortBy === 'roll'
                            ? 'bg-[#136F46] text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {lang === 'bn' ? 'সব শ্রেণি: পূর্বের রোল' : 'All: Sort by Old Roll'}
                      </button>
                    </div>
                  </div>

                  {allPromoGroups.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl text-slate-500">
                      {lang === 'bn'
                        ? 'প্রোমোশনের জন্য কোনো সক্রিয় শ্রেণিতে শিক্ষার্থী পাওয়া যায়নি।'
                        : 'No active students found in any class.'}
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {allPromoGroups.map((grp, gIdx) => {
                        const fromCls = classMap.get(grp.fromClassId);
                        if (!fromCls) return null;
                        const selectedCount = grp.rows.filter((r) => r.selected).length;
                        return (
                          <div
                            key={grp.fromClassId}
                            className={`border rounded-xl overflow-hidden ${
                              grp.enabled ? 'border-emerald-200 bg-white' : 'border-slate-200 bg-slate-50/70 opacity-75'
                            }`}
                          >
                            <div className="p-3 flex flex-wrap items-center justify-between gap-2.5">
                              <label className="inline-flex items-center gap-2 font-bold text-[#092C44] cursor-pointer min-w-0">
                                <input
                                  type="checkbox"
                                  checked={grp.enabled}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    setAllPromoGroups((prev) =>
                                      prev.map((item, idx) =>
                                        idx === gIdx ? { ...item, enabled: checked } : item
                                      )
                                    );
                                  }}
                                  className="w-4 h-4 rounded border-slate-300 text-[#136F46]"
                                />
                                <span className="truncate">
                                  {lang === 'bn' ? fromCls.nameBn : fromCls.nameEn}
                                </span>
                                <span className="text-[11px] font-semibold text-slate-500 font-mono-tabular">
                                  ({formatNumber(selectedCount, lang)}/{formatNumber(grp.rows.length, lang)})
                                </span>
                              </label>

                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-slate-400">→</span>
                                <select
                                  value={grp.toClassId}
                                  disabled={!grp.enabled}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setAllPromoGroups((prev) =>
                                      prev.map((item, idx) =>
                                        idx === gIdx ? { ...item, toClassId: val } : item
                                      )
                                    );
                                  }}
                                  className="min-h-[34px] px-2.5 py-1 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg disabled:opacity-50"
                                >
                                  {sortedClasses
                                    .filter((c) => c.id !== grp.fromClassId)
                                    .map((c) => (
                                      <option key={c.id} value={c.id}>
                                        {lang === 'bn' ? c.nameBn : c.nameEn}
                                      </option>
                                    ))}
                                  <option value="__graduate__">
                                    {lang === 'bn' ? 'পাঠ সমাপ্ত (Graduated)' : 'Graduated'}
                                  </option>
                                </select>

                                <button
                                  type="button"
                                  onClick={() =>
                                    setAllPromoGroups((prev) =>
                                      prev.map((item, idx) =>
                                        idx === gIdx ? { ...item, expanded: !item.expanded } : item
                                      )
                                    )
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                                >
                                  <ArrowUpDown className="w-3.5 h-3.5" />
                                  <span>{lang === 'bn' ? 'রোল/পজিশন' : 'Rolls'}</span>
                                  {grp.expanded ? (
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  ) : (
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  )}
                                </button>
                              </div>
                            </div>

                            {grp.expanded && (
                              <div className="border-t border-slate-200 bg-slate-50/50 p-2.5 space-y-2 max-h-64 overflow-y-auto">
                                {grp.rows.map((row, rIdx) => (
                                  <div
                                    key={row.student.id}
                                    className="flex items-center justify-between gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5"
                                  >
                                    <div className="flex items-center gap-2 min-w-0">
                                      <input
                                        type="checkbox"
                                        checked={row.selected}
                                        disabled={Boolean(row.alreadyPromoted)}
                                        onChange={() => {
                                          if (row.alreadyPromoted) return;
                                          setAllPromoGroups((prev) =>
                                            prev.map((g, gi) =>
                                              gi === gIdx
                                                ? {
                                                    ...g,
                                                    rows: renumberSelectedPromoRows(
                                                      g.rows.map((r, ri) =>
                                                        ri === rIdx ? { ...r, selected: !r.selected } : r
                                                      )
                                                    ),
                                                  }
                                                : g
                                            )
                                          );
                                        }}
                                        className="rounded border-slate-300 text-[#136F46] disabled:opacity-40"
                                      />
                                      <div className="min-w-0">
                                        <p className="font-semibold text-slate-900 truncate flex items-center gap-1.5">
                                          <span>{row.student.nameBn}</span>
                                          {row.alreadyPromoted && (
                                            <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full shrink-0">
                                              {lang === 'bn' ? 'ইতোমধ্যে উত্তীর্ণ' : 'Already Promoted'}
                                            </span>
                                          )}
                                        </p>
                                        <p className="text-[11px] text-slate-500">
                                          {lang === 'bn' ? 'পূর্বের রোল' : 'Old'}: {formatNumber(row.student.classRoll ?? '-', lang)}
                                          {row.result
                                            ? ` · ${row.result.passed ? 'পাশ' : 'ফেল'} (${formatNumber(row.result.totalObtained, lang)})`
                                            : ''}
                                        </p>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        disabled={rIdx === 0}
                                        onClick={() =>
                                          setAllPromoGroups((prev) =>
                                            prev.map((g, gi) =>
                                              gi === gIdx ? { ...g, rows: movePromoRow(g.rows, rIdx, -1) } : g
                                            )
                                          )
                                        }
                                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                        title={lang === 'bn' ? 'উপরে নিন' : 'Move Up'}
                                      >
                                        <ChevronUp className="w-3.5 h-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={rIdx === grp.rows.length - 1}
                                        onClick={() =>
                                          setAllPromoGroups((prev) =>
                                            prev.map((g, gi) =>
                                              gi === gIdx ? { ...g, rows: movePromoRow(g.rows, rIdx, 1) } : g
                                            )
                                          )
                                        }
                                        className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                        title={lang === 'bn' ? 'নিচে নিন' : 'Move Down'}
                                      >
                                        <ChevronDown className="w-3.5 h-3.5" />
                                      </button>
                                      <input
                                        type="text"
                                        inputMode="numeric"
                                        disabled={!row.selected}
                                        value={row.newRoll}
                                        onChange={(e) => {
                                          const val = Math.max(
                                            1,
                                            Math.min(5000, parseInt(toLatinDigits(e.target.value), 10) || 1)
                                          );
                                          setAllPromoGroups((prev) =>
                                            prev.map((g, gi) =>
                                              gi === gIdx
                                                ? {
                                                    ...g,
                                                    rows: g.rows.map((r, ri) =>
                                                      ri === rIdx ? { ...r, newRoll: val } : r
                                                    ),
                                                  }
                                                : g
                                            )
                                          );
                                        }}
                                        className="w-14 px-2 py-1 text-right text-xs font-mono-tabular font-bold bg-slate-50 border border-slate-300 rounded disabled:opacity-45"
                                      />
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-700">
                      {(() => {
                        const enabledGroups = allPromoGroups.filter((g) => g.enabled);
                        const totalSel = enabledGroups.reduce(
                          (acc, g) => acc + g.rows.filter((r) => r.selected).length,
                          0
                        );
                        return lang === 'bn'
                          ? `নির্বাচিত: ${formatNumber(enabledGroups.length, 'bn')}টি শ্রেণি · মোট ${formatNumber(totalSel, 'bn')} জন শিক্ষার্থী`
                          : `Selected: ${enabledGroups.length} classes · ${totalSel} students`;
                      })()}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPromoModalOpen(false)}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="button"
                        disabled={
                          promoBusy ||
                          !onPromoteAllClasses ||
                          allPromoGroups.filter((g) => g.enabled && g.rows.some((r) => r.selected)).length === 0
                        }
                        onClick={async () => {
                          if (!onPromoteAllClasses) return;
                          const batches: AutoClassPromotionBatch[] = [];
                          for (const g of allPromoGroups) {
                            if (!g.enabled) continue;
                            const fromCls = classMap.get(g.fromClassId);
                            if (!fromCls) continue;
                            const isGrad = g.toClassId === '__graduate__';
                            const toCls = isGrad ? null : classMap.get(g.toClassId) || null;
                            if (!isGrad && (!toCls || toCls.id === fromCls.id)) continue;
                            const items = g.rows
                              .filter((r) => r.selected)
                              .map((r) => ({
                                student: r.student,
                                newRoll: r.newRoll,
                                markAsExisting: promoMarkExisting,
                              }));
                            if (items.length > 0) {
                              batches.push({ fromClass: fromCls, toClass: toCls, graduate: isGrad, items });
                            }
                          }
                          if (batches.length === 0) return;
                          setPromoBusy(true);
                          setPromoError(null);
                          try {
                            const promotedCount = await onPromoteAllClasses(batches);
                            if (promotedCount > 0) {
                              setPromoSummary({
                                count: promotedCount,
                                classCount: batches.length,
                                fromYear: promoFromYear,
                                toYear: promoToYear,
                              });
                            }
                          } catch (err) {
                            setPromoError(
                              err instanceof Error
                                ? err.message
                                : lang === 'bn'
                                  ? 'সকল শ্রেণির প্রোমোশন সংরক্ষণ করা যায়নি'
                                  : 'Failed to auto-promote classes'
                            );
                          } finally {
                            setPromoBusy(false);
                          }
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#136F46] rounded-xl hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                        <span>
                          {promoBusy
                            ? lang === 'bn'
                              ? 'প্রোমোশন হচ্ছে...'
                              : 'Promoting...'
                            : lang === 'bn'
                              ? '১ ক্লিকে সব শ্রেণি প্রোমোশন দিন'
                              : 'Auto-Promote All Classes'}
                        </span>
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F6F8FA] border border-slate-200 rounded-xl p-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'bn' ? 'বর্তমান শ্রেণি (যেখান থেকে প্রোমোশন হবে)' : 'From Class'}
                      </label>
                      <select
                        value={promoFromClassId}
                        onChange={(e) => handlePromoFromClassChange(e.target.value)}
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                      >
                        {sortedClasses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {lang === 'bn' ? c.nameBn : c.nameEn} (
                            {formatNumber(studentsByClass.get(c.id)?.length || 0, lang)})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'bn' ? 'উত্তীর্ণ শ্রেণি (যে শ্রেণিতে যাবে)' : 'Promote To Class'}
                      </label>
                      <select
                        value={promoToClassId}
                        onChange={(e) => setPromoToClassId(e.target.value)}
                        className="w-full min-h-[38px] px-3 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                      >
                        {sortedClasses.map((c) => (
                          <option key={c.id} value={c.id}>
                            {lang === 'bn' ? c.nameBn : c.nameEn}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPromoRows((prev) => renumberSelectedPromoRows(prev, 'merit'))}
                      className="px-2.5 py-1 text-xs font-semibold text-[#092C44] bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      {lang === 'bn' ? 'মেধাক্রম অনুযায়ী রোল' : 'Sort by Merit'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromoRows((prev) => renumberSelectedPromoRows(prev, 'roll'))}
                      className="px-2.5 py-1 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg cursor-pointer"
                    >
                      {lang === 'bn' ? 'পূর্বের রোল অনুযায়ী' : 'Sort by Old Roll'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setPromoRows((prev) => renumberSelectedPromoRows(prev))}
                      className="px-2.5 py-1 text-xs font-semibold text-[#136F46] bg-emerald-50 hover:bg-emerald-100 rounded-lg cursor-pointer"
                    >
                      {lang === 'bn' ? 'ক্রমিক ১, ২, ৩... সাজান' : 'Renumber 1, 2, 3...'}
                    </button>
                  </div>

                  {promoRows.length === 0 ? (
                    <div className="p-8 text-center bg-slate-50 border border-slate-200 rounded-xl text-slate-500">
                      {lang === 'bn'
                        ? 'এই শ্রেণিতে প্রোমোশনের জন্য কোনো শিক্ষার্থী পাওয়া যায়নি।'
                        : 'No students found in the source class.'}
                    </div>
                  ) : (
                    <div className="border border-slate-200 rounded-xl overflow-hidden overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                            <th className="py-2.5 pl-3 pr-2 w-10">
                              <input
                                type="checkbox"
                                checked={promoRows.length > 0 && promoRows.every((r) => r.selected)}
                                onChange={(e) => {
                                  const checked = e.target.checked;
                                  setPromoRows((prev) =>
                                    renumberSelectedPromoRows(
                                      prev.map((r) => ({ ...r, selected: checked }))
                                    )
                                  );
                                }}
                              />
                            </th>
                            <th className="py-2.5 px-2">{lang === 'bn' ? 'পূর্বের রোল' : 'Old Roll'}</th>
                            <th className="py-2.5 px-2">{lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student'}</th>
                            <th className="py-2.5 px-2">{lang === 'bn' ? 'বার্ষিক ফলাফল' : 'Exam Result'}</th>
                            <th className="py-2.5 px-2 text-center">{lang === 'bn' ? 'পজিশন' : 'Pos'}</th>
                            <th className="py-2.5 pl-2 pr-3 text-right">{lang === 'bn' ? 'নতুন রোল' : 'New Roll'}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {promoRows.map((row, idx) => (
                            <tr key={row.student.id} className={row.selected ? 'bg-white' : 'bg-slate-50/70 opacity-65'}>
                              <td className="py-2.5 pl-3 pr-2">
                                <button
                                  type="button"
                                  disabled={Boolean(row.alreadyPromoted)}
                                  onClick={() => {
                                    if (row.alreadyPromoted) return;
                                    setPromoRows((prev) =>
                                      renumberSelectedPromoRows(
                                        prev.map((item, i) =>
                                          i === idx ? { ...item, selected: !item.selected } : item
                                        )
                                      )
                                    );
                                  }}
                                  className={`w-4 h-4 rounded flex items-center justify-center border ${
                                    row.alreadyPromoted
                                      ? 'bg-slate-200 border-slate-300 opacity-50 cursor-not-allowed'
                                      : row.selected
                                        ? 'bg-[#136F46] border-[#136F46] text-white cursor-pointer'
                                        : 'bg-white border-slate-300 cursor-pointer'
                                  }`}
                                >
                                  {row.selected && <Check className="w-3 h-3" />}
                                </button>
                              </td>
                              <td className="py-2.5 px-2 font-mono-tabular font-semibold text-slate-700">
                                {formatNumber(row.student.classRoll ?? '-', lang)}
                              </td>
                              <td className="py-2.5 px-2">
                                <p className="font-semibold text-slate-900 flex flex-wrap items-center gap-1.5">
                                  <span>{row.student.nameBn}</span>
                                  {row.alreadyPromoted && (
                                    <span className="text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 px-1.5 py-0.5 rounded-full">
                                      {lang === 'bn' ? 'ইতোমধ্যে উত্তীর্ণ' : 'Already Promoted'}
                                    </span>
                                  )}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {row.student.fatherName || row.student.guardianName}
                                </p>
                              </td>
                              <td className="py-2.5 px-2">
                                {row.result ? (
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-bold ${
                                      row.result.passed
                                        ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                        : 'bg-red-50 text-red-700 border border-red-200'
                                    }`}
                                  >
                                    {row.result.passed ? 'পাশ' : 'ফেল'} · {row.result.letterGrade} (
                                    {formatNumber(row.result.totalObtained, lang)})
                                  </span>
                                ) : (
                                  <span className="text-xs text-slate-400">
                                    {lang === 'bn' ? 'রেজাল্ট এন্ট্রি নেই' : 'No exam entry'}
                                  </span>
                                )}
                              </td>
                              <td className="py-2.5 px-2 text-center whitespace-nowrap">
                                <div className="inline-flex items-center gap-1">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => setPromoRows((prev) => movePromoRow(prev, idx, -1))}
                                    className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                    title={lang === 'bn' ? 'উপরে নিন' : 'Move Up'}
                                  >
                                    <ChevronUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === promoRows.length - 1}
                                    onClick={() => setPromoRows((prev) => movePromoRow(prev, idx, 1))}
                                    className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-35 cursor-pointer"
                                    title={lang === 'bn' ? 'নিচে নিন' : 'Move Down'}
                                  >
                                    <ChevronDown className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </td>
                              <td className="py-2.5 pl-2 pr-3 text-right">
                                <input
                                  type="text"
                                  inputMode="numeric"
                                  disabled={!row.selected}
                                  value={row.newRoll}
                                  onChange={(e) => {
                                    const val = Math.max(1, Math.min(5000, parseInt(toLatinDigits(e.target.value), 10) || 1));
                                    setPromoRows((prev) =>
                                      prev.map((item, i) => (i === idx ? { ...item, newRoll: val } : item))
                                    );
                                  }}
                                  className="w-16 px-2 py-1 text-right text-xs font-mono-tabular font-bold bg-slate-50 border border-slate-300 rounded disabled:opacity-50"
                                />
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs font-semibold text-slate-700">
                      {lang === 'bn'
                        ? `নির্বাচিত: ${formatNumber(promoRows.filter((r) => r.selected).length, 'bn')} জন শিক্ষার্থী`
                        : `Selected: ${promoRows.filter((r) => r.selected).length} students`}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPromoModalOpen(false)}
                        className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="button"
                        disabled={
                          promoBusy ||
                          !onPromoteStudents ||
                          !promoFromClassId ||
                          !promoToClassId ||
                          promoFromClassId === promoToClassId ||
                          promoRows.filter((r) => r.selected).length === 0
                        }
                        onClick={async () => {
                          const fromCls = classMap.get(promoFromClassId);
                          const toCls = classMap.get(promoToClassId);
                          if (!fromCls || !toCls || !onPromoteStudents) return;
                          if (fromCls.id === toCls.id) {
                            setPromoError(
                              lang === 'bn'
                                ? 'বর্তমান শ্রেণি ও উত্তীর্ণ শ্রেণি আলাদা হতে হবে।'
                                : 'Source and target classes must be different.'
                            );
                            return;
                          }
                          const items = promoRows
                            .filter((r) => r.selected)
                            .map((r) => ({
                              student: r.student,
                              newRoll: r.newRoll,
                              markAsExisting: promoMarkExisting,
                            }));
                          setPromoBusy(true);
                          setPromoError(null);
                          try {
                            const promotedCount = await onPromoteStudents(fromCls, toCls, items);
                            if (promotedCount > 0) {
                              setPromoSummary({
                                count: promotedCount,
                                classCount: 1,
                                fromYear: promoFromYear,
                                toYear: promoToYear,
                              });
                            }
                          } catch (err) {
                            setPromoError(
                              err instanceof Error
                                ? err.message
                                : lang === 'bn'
                                  ? 'প্রোমোশন সংরক্ষণ করা যায়নি'
                                  : 'Failed to promote students'
                            );
                          } finally {
                            setPromoBusy(false);
                          }
                        }}
                        className="min-h-[40px] inline-flex items-center gap-1.5 px-5 py-2 text-xs font-semibold text-white bg-[#136F46] rounded-xl hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        <ArrowUpRight className="w-4 h-4" />
                        <span>
                          {promoBusy
                            ? lang === 'bn'
                              ? 'প্রোমোশন হচ্ছে...'
                              : 'Promoting...'
                            : lang === 'bn'
                              ? `১ ক্লিকে ${formatNumber(promoRows.filter((r) => r.selected).length, 'bn')} জনকে প্রোমোশন দিন`
                              : `Promote ${promoRows.filter((r) => r.selected).length} Students`}
                        </span>
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
