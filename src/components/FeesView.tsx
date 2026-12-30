import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Link2,
  MessageCircle,
  Plus,
  Printer,
  Receipt,
  Search,
  Settings2,
  Shield,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { getAssetUrl } from '../lib/appVersion';
import { useBackLayer } from '../lib/backNavigation';
import { exportPrintablePdfFile, triggerSmartPrint } from '../lib/printDocument';
import { validatePositiveAmount } from '../lib/v2/formValidation';
import {
  getDualCalendarSnapshot,
  parseDateKeyToLocalNoon,
  todayLocalDateKey,
  toLocalDateKey,
} from '../lib/calendar';
import {
  EXAM_FEE_TERMS,
  FEE_MONTH_OPTIONS,
  formatNumber,
  getClassFeeRates,
  LEVEL_LABELS,
  numberToBengaliWords,
  numberToEnglishWords,
  resolveSiblingFeePlan,
  studentMatchesSearch,
  toLatinDigits,
} from '../lib/i18n';
import { exportFeePaymentsCsv } from '../lib/workspaceService';
import { PosterFeeStructureSection } from './MadrasaInfoSections';
import {
  collectKindToFirestoreFeeType,
  type CollectFeeKind,
  feeEntryLabelBn,
  getFeeHeadLabel,
  getPaymentMethodLabel,
  resolveFeeKindFromPayment,
  summarizeFeeLedger,
} from '../lib/feeLedger';
import { isDuesActiveStudent } from '../lib/dues';
import {
  isPromotedStudent,
  studentDuesClassIdForYear,
  summarizePriorYearDues,
} from '../lib/promotionLifecycle';
import { studentMonthlyDueNet } from '../lib/guardianMessages';
import { formatReceiptNo } from '../lib/accounts';
import { buildSmsReminderUrl, buildWhatsAppReminderUrl } from '../lib/v2/annualAudit';
import { buildBulkDueReminderText, isMissingGuardianPhone } from '../lib/governance';
import type {
  AcademicClass,
  ClassLevel,
  FeePayment,
  FeePaymentPayload,
  FeePaymentResult,
  PaymentMethod,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';

interface FeesViewProps {
  madrasaName: string;
  academicYear: string;
  classes: AcademicClass[];
  students: StudentAdmission[];
  feePayments: FeePayment[];
  canCollectFees: boolean;
  canAdmin: boolean;
  editableClassIds: string[] | null;
  readOnlyGuardian?: boolean;
  lang: LangMode;
  onSaveFeePayment: (
    payload: FeePaymentPayload,
    studentName: string
  ) => Promise<FeePaymentResult>;
  onReverseFeePayment: (
    payment: FeePayment,
    entryType: 'void' | 'refund' | 'waiver',
    amount: number,
    reason: string,
    studentName: string
  ) => Promise<void>;
  onUpdateClassFees: (
    classId: string,
    fees: { monthlyFee: number; admissionFee: number; sessionFee: number; developmentFee: number; examFee: number }
  ) => Promise<void>;
  onOpenAdminLogin: () => void;
  onPromptUnlock: () => void;
  onNotify?: (msg: string) => void;
  pendingFeeDiscountCount?: number;
  onOpenApprovalsTab?: () => void;
  onRequestFeeDiscount?: (input: {
    student: StudentAdmission;
    classId: string;
    feeType: 'monthly' | 'exam' | 'admission';
    periodKey: string;
    periodLabelBn: string;
    periodLabelEn: string;
    baseAmount: number;
    requestedDiscount: number;
    reason: string;
  }) => Promise<void>;
}

const FEE_HEAD_OPTIONS: Array<{ key: CollectFeeKind; bn: string; en: string }> = [
  { key: 'monthly', bn: 'মাসিক বেতন', en: 'Monthly Tuition' },
  { key: 'exam', bn: 'পরীক্ষা ফি', en: 'Exam Fee' },
  { key: 'admission', bn: 'ভর্তি ফি', en: 'Admission Fee' },
  { key: 'session', bn: 'সেশন ফি', en: 'Session Fee' },
  { key: 'development', bn: 'উন্নয়ন ফি', en: 'Development Fee' },
];

function buildFeePeriodSpec(
  kind: CollectFeeKind,
  monthKey: string,
  examTermKey: string,
  academicYear: string
) {
  const cleanYear = academicYear || String(new Date().getFullYear());
  const bnYear = formatNumber(cleanYear, 'bn');
  if (kind === 'monthly') {
    const m = FEE_MONTH_OPTIONS.find((x) => x.key === monthKey) || FEE_MONTH_OPTIONS[0];
    return {
      firestoreFeeType: collectKindToFirestoreFeeType(kind),
      periodKey: `${cleanYear}-${m.key}`,
      periodLabelBn: `${m.bn} ${bnYear}`,
      periodLabelEn: `${m.en} ${cleanYear}`,
    };
  }
  if (kind === 'exam') {
    const term = EXAM_FEE_TERMS.find((x) => x.key === examTermKey) || EXAM_FEE_TERMS[2];
    return {
      firestoreFeeType: collectKindToFirestoreFeeType(kind),
      periodKey: `${term.key}-${cleanYear}`,
      periodLabelBn: `${term.bn} ${bnYear}`,
      periodLabelEn: `${term.en} ${cleanYear}`,
    };
  }
  if (kind === 'session') {
    return {
      firestoreFeeType: collectKindToFirestoreFeeType(kind),
      periodKey: `session-${cleanYear}`,
      periodLabelBn: `সেশন ফি (শিক্ষাবর্ষ ${bnYear})`,
      periodLabelEn: `Session Fee (${cleanYear})`,
    };
  }
  if (kind === 'development') {
    return {
      firestoreFeeType: collectKindToFirestoreFeeType(kind),
      periodKey: `development-${cleanYear}`,
      periodLabelBn: `উন্নয়ন ফি (শিক্ষাবর্ষ ${bnYear})`,
      periodLabelEn: `Development Fee (${cleanYear})`,
    };
  }
  return {
    firestoreFeeType: collectKindToFirestoreFeeType(kind),
    periodKey: `admission-${cleanYear}`,
    periodLabelBn: `ভর্তি ফি (শিক্ষাবর্ষ ${bnYear})`,
    periodLabelEn: `Admission Fee (${cleanYear})`,
  };
}

function getBaseAmountForKind(cls: AcademicClass | undefined, kind: CollectFeeKind): number {
  const rates = getClassFeeRates(cls);
  switch (kind) {
    case 'monthly':
      return rates.monthlyFee;
    case 'exam':
      return rates.examFee;
    case 'session':
      return rates.sessionFee;
    case 'development':
      return rates.developmentFee;
    default:
      return rates.admissionFee;
  }
}

export function FeesView({
  madrasaName,
  academicYear,
  classes,
  students,
  feePayments,
  canCollectFees,
  canAdmin,
  editableClassIds,
  readOnlyGuardian = false,
  lang,
  onSaveFeePayment,
  onReverseFeePayment,
  onUpdateClassFees,
  onOpenAdminLogin,
  onPromptUnlock,
  onNotify,
  pendingFeeDiscountCount = 0,
  onOpenApprovalsTab,
  onRequestFeeDiscount,
}: FeesViewProps) {
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const classMap = useMemo(
    () => new Map(sortedClasses.map((c) => [c.id, c])),
    [sortedClasses]
  );

  const [subTab, setSubTab] = useState<'collection' | 'structure'>('collection');
  const [selectedClassId, setSelectedClassId] = useState<string>(() => sortedClasses[0]?.id || 'all');
  const [collectKind, setCollectKind] = useState<CollectFeeKind>('monthly');
  const currentMonthKey = String(new Date().getMonth() + 1).padStart(2, '0');
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey);
  const [examTermKey, setExamTermKey] = useState<string>('annual');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'due' | 'siblings'>('all');
  const [searchInput, setSearchInput] = useState<string>('');
  const searchText = useDeferredValue(searchInput);
  const [visibleFeeCount, setVisibleFeeCount] = useState<number>(40);
  const [exportingFeePdf, setExportingFeePdf] = useState<boolean>(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const siblingPlan = useMemo(
    () => resolveSiblingFeePlan(students, classes),
    [students, classes]
  );

  // Payment Collection Modal State (allows picking exact fee head & month inside modal)
  const [collectingStudent, setCollectingStudent] = useState<StudentAdmission | null>(null);
  const [modalCollectKind, setModalCollectKind] = useState<CollectFeeKind>('monthly');
  const [modalMonthKey, setModalMonthKey] = useState<string>(currentMonthKey);
  const [modalExamTermKey, setModalExamTermKey] = useState<string>('annual');
  const [payAmountDraft, setPayAmountDraft] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [waiverDraft, setWaiverDraft] = useState<string>('0');
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [dateDraft, setDateDraft] = useState<string>(() => toLocalDateKey(new Date()));
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [confirmDuplicatePayment, setConfirmDuplicatePayment] = useState<boolean>(false);
  const [savingPayment, setSavingPayment] = useState<boolean>(false);
  const [deletingPayId, setDeletingPayId] = useState<string | null>(null);
  const [reversalDialog, setReversalDialog] = useState<{
    payment: FeePayment;
    kind: 'void' | 'refund' | 'waiver';
    amountText: string;
    reason: string;
    error: string | null;
  } | null>(null);

  // Class Fee Structure Editor State
  const [editingClassId, setEditingClassId] = useState<string | null>(null);
  const [monthlyDraft, setMonthlyDraft] = useState<string>('');
  const [admissionDraft, setAdmissionDraft] = useState<string>('');
  const [sessionDraft, setSessionDraft] = useState<string>('');
  const [developmentDraft, setDevelopmentDraft] = useState<string>('');
  const [examDraft, setExamDraft] = useState<string>('');
  const [savingStructure, setSavingStructure] = useState<boolean>(false);

  // Official Printable Money Receipt State
  const [printingReceipt, setPrintingReceipt] = useState<{
    receiptNo: string;
    dateKey: string;
    paidAmount: number;
    paymentMethod?: PaymentMethod;
    notes: string;
    student: StudentAdmission;
    cls?: AcademicClass;
    feeTypeLabelBn: string;
    feeTypeLabelEn: string;
    periodLabelBn: string;
    periodLabelEn: string;
    expectedAmount: number;
    baseAmount?: number;
    siblingBadge?: string;
    totalPaidForPeriod: number;
    waiverForPeriod?: number;
    collectedBy?: string;
  } | null>(null);

  const feeRegisterRef = useRef<HTMLElement | null>(null);
  const receiptSheetRef = useRef<HTMLDivElement | null>(null);

  useBackLayer(Boolean(collectingStudent), 'fees-collect-modal', () =>
    setCollectingStudent(null)
  );
  useBackLayer(Boolean(printingReceipt), 'fees-receipt-modal', () =>
    setPrintingReceipt(null)
  );

  const activePeriod = useMemo(
    () => buildFeePeriodSpec(collectKind, monthKey, examTermKey, academicYear),
    [collectKind, monthKey, examTermKey, academicYear]
  );

  const modalPeriod = useMemo(
    () => buildFeePeriodSpec(modalCollectKind, modalMonthKey, modalExamTermKey, academicYear),
    [modalCollectKind, modalMonthKey, modalExamTermKey, academicYear]
  );

  const paymentsByStudentForPeriod = useMemo(() => {
    const map = new Map<string, FeePayment[]>();
    for (const p of feePayments) {
      if (p.feeType !== activePeriod.firestoreFeeType || p.periodKey !== activePeriod.periodKey) {
        continue;
      }
      const arr = map.get(p.studentId);
      if (arr) arr.push(p);
      else map.set(p.studentId, [p]);
    }
    return map;
  }, [feePayments, activePeriod.firestoreFeeType, activePeriod.periodKey]);

  const studentFeeRows = useMemo(() => {
    const q = toLatinDigits(searchText).trim().toLowerCase();
    const scopedStudents = students
      .filter((s) => {
        if (!isDuesActiveStudent(s, academicYear)) return false;
        const effClassId = studentDuesClassIdForYear(s, academicYear) || s.classId;
        return selectedClassId === 'all' ? true : effClassId === selectedClassId;
      })
      .sort((a, b) => {
        const effA = studentDuesClassIdForYear(a, academicYear) || a.classId;
        const effB = studentDuesClassIdForYear(b, academicYear) || b.classId;
        const ordA = classMap.get(effA)?.order ?? 99;
        const ordB = classMap.get(effB)?.order ?? 99;
        if (ordA !== ordB) return ordA - ordB;
        return (a.classRoll ?? 9999) - (b.classRoll ?? 9999);
      });

    return scopedStudents
      .map((stu) => {
        const effClassId = studentDuesClassIdForYear(stu, academicYear) || stu.classId;
        const cls = classMap.get(effClassId);
        const baseAmount = getBaseAmountForKind(cls, collectKind);
        const siblingInfo = siblingPlan.byStudentId.get(stu.id);
        const expectedAmount = siblingInfo
          ? Math.round(baseAmount * siblingInfo.feeFactor)
          : baseAmount;
        const stuPayments = paymentsByStudentForPeriod.get(stu.id) || [];
        const summary = summarizeFeeLedger(stuPayments, expectedAmount);
        // Monthly due is net of any unspent advance from earlier
        // months, matching the dashboard and monthly report.
        const dueAmount =
          collectKind === 'monthly'
            ? studentMonthlyDueNet(
                stu.id,
                feePayments,
                activePeriod.periodKey,
                expectedAmount,
                academicYear
              )
            : summary.dueAmount;
        const priorDues = summarizePriorYearDues({
          studentId: stu.id,
          feePayments,
          currentAcademicYear: academicYear,
        });
        const promotedCurrentYear = isPromotedStudent(stu, academicYear);
        return {
          student: stu,
          effectiveClassId: effClassId,
          cls,
          baseAmount,
          siblingInfo,
          expectedAmount: summary.expectedAmount,
          paidAmount: summary.paidAmount,
          waiverAmount: summary.waiverAmount,
          advanceAmount: summary.advanceAmount,
          dueAmount,
          priorDues,
          promotedCurrentYear,
          status: dueAmount === 0 ? ('paid' as const) : summary.status,
          payments: stuPayments,
        };
      })
      .filter((row) => {
        if (statusFilter === 'paid' && row.status !== 'paid') return false;
        if (statusFilter === 'due' && row.status === 'paid') return false;
        if (statusFilter === 'siblings' && !row.siblingInfo?.isLinked) return false;
        if (!q) return true;
        return studentMatchesSearch(row.student, searchText);
      });
  }, [
    students,
    selectedClassId,
    classMap,
    collectKind,
    paymentsByStudentForPeriod,
    siblingPlan,
    statusFilter,
    searchText,
    feePayments,
    activePeriod.periodKey,
    academicYear,
  ]);

  useEffect(() => {
    setVisibleFeeCount(40);
  }, [selectedClassId, collectKind, monthKey, examTermKey, statusFilter, searchText]);

  const visibleFeeRows = useMemo(
    () => (exportingFeePdf ? studentFeeRows : studentFeeRows.slice(0, visibleFeeCount)),
    [exportingFeePdf, studentFeeRows, visibleFeeCount]
  );

  const totals = useMemo(() => {
    let expected = 0;
    let collected = 0;
    let due = 0;
    let paidCount = 0;
    let dueCount = 0;
    let advance = 0;
    let priorDueTotal = 0;
    let priorDueCount = 0;
    for (const r of studentFeeRows) {
      expected += r.expectedAmount;
      collected += r.paidAmount;
      due += r.dueAmount;
      advance += r.advanceAmount;
      if (r.priorDues.totalPriorDue > 0) {
        priorDueTotal += r.priorDues.totalPriorDue;
        priorDueCount += 1;
      }
      if (r.status === 'paid') paidCount += 1;
      else dueCount += 1;
    }
    return { expected, collected, due, advance, paidCount, dueCount, priorDueTotal, priorDueCount };
  }, [studentFeeRows]);

  const canModifyClass = (classId: string) =>
    canCollectFees && (!editableClassIds || editableClassIds.includes(classId));

  const getStudentExpectedForKind = (stu: StudentAdmission, kind: CollectFeeKind) => {
    const effClassId = studentDuesClassIdForYear(stu, academicYear) || stu.classId;
    const cls = classMap.get(effClassId);
    const baseAmount = getBaseAmountForKind(cls, kind);
    const siblingInfo = siblingPlan.byStudentId.get(stu.id);
    const expectedAmount = siblingInfo ? Math.round(baseAmount * siblingInfo.feeFactor) : baseAmount;
    const siblingBadge = siblingInfo?.isLinked
      ? siblingInfo.effectiveRole === 'half'
        ? lang === 'bn'
          ? 'সহোদর ছাড় (৫০%)'
          : 'Sibling · 50% Off'
        : lang === 'bn'
          ? '১ম সন্তান — পূর্ণ ফি'
          : '1st Child · Full Fee'
      : undefined;
    return { cls, baseAmount, expectedAmount, siblingInfo, siblingBadge };
  };

  const syncModalSuggestedAmount = (
    stu: StudentAdmission,
    kind: CollectFeeKind,
    mKey: string,
    eKey: string
  ) => {
    const spec = buildFeePeriodSpec(kind, mKey, eKey, academicYear);
    const { expectedAmount } = getStudentExpectedForKind(stu, kind);
    const existing = feePayments.filter(
      (p) =>
        p.studentId === stu.id &&
        p.feeType === spec.firestoreFeeType &&
        p.periodKey === spec.periodKey
    );
    const summary = summarizeFeeLedger(existing, expectedAmount);
    const dueAmount =
      kind === 'monthly'
        ? studentMonthlyDueNet(stu.id, feePayments, spec.periodKey, expectedAmount, academicYear)
        : summary.dueAmount;
    setPayAmountDraft(String(dueAmount > 0 ? dueAmount : summary.expectedAmount));
    setConfirmDuplicatePayment(false);
  };

  const openCollectModal = (row: (typeof studentFeeRows)[number]) => {
    if (!canCollectFees) {
      onPromptUnlock();
      return;
    }
    setActionError(null);
    setCollectingStudent(row.student);
    setModalCollectKind(collectKind);
    setModalMonthKey(monthKey);
    setModalExamTermKey(examTermKey);
    setPayAmountDraft(String(row.dueAmount > 0 ? row.dueAmount : row.expectedAmount));
    setPaymentMethod('cash');
    setWaiverDraft('0');
    setIdempotencyKey(
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID().replace(/[^a-zA-Z0-9_-]/g, '')
        : `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
    );
    setDateDraft(toLocalDateKey(new Date()));
    setNotesDraft('');
    setConfirmDuplicatePayment(false);
  };

  const openReceiptPreview = (
    payment: FeePayment,
    student: StudentAdmission,
    expectedAmount: number,
    totalPaidForPeriod: number,
    baseAmount?: number,
    siblingBadge?: string,
    waiverForPeriod = 0
  ) => {
    const kind = resolveFeeKindFromPayment(payment);
    setPrintingReceipt({
      receiptNo: formatReceiptNo(payment),
      dateKey: payment.dateKey,
      paidAmount: payment.paidAmount,
      paymentMethod: payment.paymentMethod,
      notes: payment.notes || '',
      student,
      cls: classMap.get(student.classId),
      feeTypeLabelBn: getFeeHeadLabel(kind, 'bn'),
      feeTypeLabelEn: getFeeHeadLabel(kind, 'en'),
      periodLabelBn: payment.periodLabelBn,
      periodLabelEn: payment.periodLabelEn,
      expectedAmount,
      baseAmount,
      siblingBadge,
      totalPaidForPeriod,
      waiverForPeriod,
      collectedBy: payment.collectedBy,
    });
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingStudent || savingPayment) return;
    const { cls, baseAmount, expectedAmount, siblingBadge } = getStudentExpectedForKind(
      collectingStudent,
      modalCollectKind
    );
    const paidAmount = Math.max(0, parseInt(toLatinDigits(payAmountDraft), 10) || 0);
    if (paidAmount <= 0) {
      setActionError(
        lang === 'bn'
          ? 'অনুগ্রহ করে শূন্যের অধিক সঠিক টাকার পরিমাণ লিখুন।'
          : 'Enter a valid amount greater than 0.'
      );
      return;
    }

    const existingForStudent = feePayments.filter(
      (p) =>
        p.studentId === collectingStudent.id &&
        p.feeType === modalPeriod.firestoreFeeType &&
        p.periodKey === modalPeriod.periodKey
    );
    const existingSummary = summarizeFeeLedger(existingForStudent, expectedAmount);
    const currentDueAmount =
      modalCollectKind === 'monthly'
        ? studentMonthlyDueNet(
            collectingStudent.id,
            feePayments,
            modalPeriod.periodKey,
            expectedAmount,
            academicYear
          )
        : existingSummary.dueAmount;
    const isAlreadyPaid = expectedAmount > 0 && currentDueAmount === 0;
    if (isAlreadyPaid && !confirmDuplicatePayment) {
      setActionError(
        lang === 'bn'
          ? 'এই মেয়াদের ফি ইতিমধ্যে পরিশোধিত। নিশ্চিত হয়ে অতিরিক্ত আদায় করতে উপরের টিকচিহ্ন বক্সে ক্লিক করুন।'
          : 'This period is already paid in full. Check the confirmation box above before saving an extra payment.'
      );
      return;
    }
    const waiverAmount = Math.max(0, parseInt(toLatinDigits(waiverDraft), 10) || 0);
    if (waiverAmount > 0 && !canAdmin) {
      setActionError(
        lang === 'bn'
          ? 'ফি ছাড় বা মওকুফ দিতে অ্যাডমিনের অনুমোদন লাগবে। নিচের "ফি ছাড়ের আবেদন" বাটন দিয়ে অনুমোদনের জন্য পাঠান।'
          : 'Fee waivers require Admin approval. Use "Request Waiver Approval" below.'
      );
      return;
    }

    setSavingPayment(true);
    setActionError(null);
    const safeDateKey = dateDraft || todayLocalDateKey();
    try {
      const effectiveClassId =
        studentDuesClassIdForYear(collectingStudent, academicYear) || collectingStudent.classId;
      const saved = await onSaveFeePayment(
        {
          studentId: collectingStudent.id,
          classId: effectiveClassId,
          feeType: modalPeriod.firestoreFeeType,
          periodKey: modalPeriod.periodKey,
          periodLabelBn: modalPeriod.periodLabelBn,
          periodLabelEn: modalPeriod.periodLabelEn,
          expectedAmount: existingSummary.expectedAmount,
          baseAmount,
          discountAmount: Math.max(0, baseAmount - expectedAmount),
          waiverAmount,
          paidAmount,
          paymentMethod,
          idempotencyKey,
          dateKey: safeDateKey,
          notes: notesDraft.trim() || (siblingBadge ? siblingBadge : ''),
        },
        collectingStudent.nameBn
      );
      const savedStudent = collectingStudent;
      setCollectingStudent(null);
      setPrintingReceipt({
        receiptNo: formatReceiptNo({ receiptNo: saved.receiptNo, dateKey: safeDateKey }),
        dateKey: safeDateKey,
        paidAmount,
        paymentMethod,
        notes: notesDraft.trim() || (siblingBadge ? siblingBadge : ''),
        student: savedStudent,
        cls,
        feeTypeLabelBn: getFeeHeadLabel(modalCollectKind, 'bn'),
        feeTypeLabelEn: getFeeHeadLabel(modalCollectKind, 'en'),
        periodLabelBn: modalPeriod.periodLabelBn,
        periodLabelEn: modalPeriod.periodLabelEn,
        expectedAmount,
        baseAmount,
        siblingBadge,
        totalPaidForPeriod: existingSummary.paidAmount + paidAmount,
        waiverForPeriod: existingSummary.waiverAmount + waiverAmount,
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'ফি সংরক্ষণ করা যায়নি'
            : 'Failed to save fee payment'
      );
    } finally {
      setSavingPayment(false);
    }
  };

  const handleSaveClassStructure = async (cls: AcademicClass) => {
    if (savingStructure) return;
    setSavingStructure(true);
    setActionError(null);
    try {
      await onUpdateClassFees(cls.id, {
        monthlyFee: Math.max(0, parseInt(toLatinDigits(monthlyDraft), 10) || 0),
        admissionFee: Math.max(0, parseInt(toLatinDigits(admissionDraft), 10) || 0),
        sessionFee: Math.max(0, parseInt(toLatinDigits(sessionDraft), 10) || 0),
        developmentFee: Math.max(0, parseInt(toLatinDigits(developmentDraft), 10) || 0),
        examFee: Math.max(0, parseInt(toLatinDigits(examDraft), 10) || 0),
      });
      setEditingClassId(null);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'বেতন কাঠামো সংরক্ষণ করা যায়নি'
            : 'Failed to save class fees'
      );
    } finally {
      setSavingStructure(false);
    }
  };

  const levelGroups: ClassLevel[] = ['pre_primary', 'ebtedayee', 'dakhil'];

  const modalExistingPayments = useMemo(() => {
    if (!collectingStudent) return [];
    return feePayments.filter(
      (p) =>
        p.studentId === collectingStudent.id &&
        p.feeType === modalPeriod.firestoreFeeType &&
        p.periodKey === modalPeriod.periodKey
    );
  }, [collectingStudent, feePayments, modalPeriod.firestoreFeeType, modalPeriod.periodKey]);

  const activeHeadLabel = getFeeHeadLabel(collectKind, lang);

  return (
    <div className="space-y-6">
      {/* Header + 2 Clean Sub-tabs */}
      <section
        className={`${printingReceipt ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4`}
      >
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
            <Banknote className="w-5 h-5 text-[#092C44]" />
            <span>
              {readOnlyGuardian
                ? lang === 'bn'
                  ? 'শিক্ষার্থীর বেতন, বকেয়া ও অফিসিয়াল রসিদ'
                  : 'Child Tuition, Dues & Official Receipts'
                : lang === 'bn'
                  ? 'বেতন ও ফি আদায় নিবন্ধন এবং শ্রেণিভিত্তিক কাঠামো'
                  : 'Tuition & Fee Collection Register and Structure'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {readOnlyGuardian
              ? lang === 'bn'
                ? `${madrasaName} · শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}-এর নতুন হিসাব — পূর্ববর্তী বছরের বকেয়া যুক্ত নয়`
                : `${madrasaName} · Fresh ledger for ${academicYear} (no prior-year due carryover)`
              : lang === 'bn'
                ? `${madrasaName} · শিক্ষাবর্ষ ${formatNumber(academicYear, 'bn')}-এর স্বতন্ত্র হিসাব (পরবর্তী বছরে পূর্বের বকেয়া যুক্ত হবে না)`
                : `${madrasaName} · Independent ledger for session ${academicYear} (zero prior-year due carryover)`}
          </p>
        </div>

        {!readOnlyGuardian && (
          <div className="no-print grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-xl shrink-0">
            <button
              type="button"
              onClick={() => setSubTab('collection')}
              className={`min-h-[48px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'collection'
                  ? 'bg-[#092C44] text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Receipt className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'ফি আদায় ও বকেয়া' : 'Fee Collection'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('structure')}
              className={`min-h-[48px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                subTab === 'structure'
                  ? 'bg-[#092C44] text-white'
                  : 'text-slate-700 hover:text-slate-900'
              }`}
            >
              <Settings2 className="w-3.5 h-3.5" />
              <span>{lang === 'bn' ? 'বেতন কাঠামো নির্ধারণ' : 'Fee Structure'}</span>
            </button>
          </div>
        )}
      </section>

      <PosterFeeStructureSection classes={sortedClasses} lang={lang} />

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

      {/* SUB-TAB 1: FEE COLLECTION & DUE TRACKER */}
      {subTab === 'collection' && (
        <>
          {/* Filter Controls */}
          <section className="no-print bg-white border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {lang === 'bn' ? 'শ্রেণি নির্বাচন' : 'Class'}
                </label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full min-h-[48px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {lang === 'bn' ? 'আদায়ের খাত (কী বাবদ)' : 'Fee Head'}
                </label>
                <select
                  value={collectKind}
                  onChange={(e) => setCollectKind(e.target.value as CollectFeeKind)}
                  className="w-full min-h-[48px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  {FEE_HEAD_OPTIONS.map((opt) => (
                    <option key={opt.key} value={opt.key}>
                      {lang === 'bn' ? opt.bn : opt.en}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {collectKind === 'monthly'
                    ? lang === 'bn'
                      ? 'বেতনের মাস'
                      : 'Tuition Month'
                    : collectKind === 'exam'
                      ? lang === 'bn'
                        ? 'পরীক্ষার নাম'
                        : 'Exam Term'
                      : lang === 'bn'
                        ? 'শিক্ষাবর্ষ'
                        : 'Academic Session'}
                </label>
                {collectKind === 'monthly' ? (
                  <select
                    value={monthKey}
                    onChange={(e) => setMonthKey(e.target.value)}
                    className="w-full min-h-[48px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                  >
                    {FEE_MONTH_OPTIONS.map((m) => (
                      <option key={m.key} value={m.key}>
                        {lang === 'bn' ? `${m.bn} ${formatNumber(academicYear, 'bn')}` : `${m.en} ${academicYear}`}
                      </option>
                    ))}
                  </select>
                ) : collectKind === 'exam' ? (
                  <select
                    value={examTermKey}
                    onChange={(e) => setExamTermKey(e.target.value)}
                    className="w-full min-h-[48px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                  >
                    {EXAM_FEE_TERMS.map((term) => (
                      <option key={term.key} value={term.key}>
                        {lang === 'bn' ? term.bn : term.en}
                      </option>
                    ))}
                  </select>
                ) : (
                  <div className="min-h-[48px] px-3 py-2 text-xs font-mono-tabular font-semibold bg-slate-100 border border-slate-200 rounded-lg flex items-center text-slate-700">
                    {lang === 'bn' ? activePeriod.periodLabelBn : activePeriod.periodLabelEn}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {lang === 'bn' ? 'পরিশোধের অবস্থা ও সহোদর সুবিধা' : 'Status & Sibling Benefit'}
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'paid' | 'due' | 'siblings')
                  }
                  className="w-full min-h-[48px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  <option value="all">{lang === 'bn' ? 'সকল শিক্ষার্থী' : 'All Students'}</option>
                  <option value="due">{lang === 'bn' ? 'বকেয়া / আংশিক পরিশোধ' : 'Due / Partial'}</option>
                  <option value="paid">{lang === 'bn' ? 'সম্পূর্ণ পরিশোধিত' : 'Fully Paid'}</option>
                  <option value="siblings">
                    {lang === 'bn'
                      ? `সহোদর পরিবার (${formatNumber(siblingPlan.groups.length, 'bn')} পরিবার)`
                      : `Sibling Families (${siblingPlan.groups.length})`}
                  </option>
                </select>
              </div>
            </div>

            {siblingPlan.groups.length > 0 && (
              <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-emerald-950">
                  <Users className="w-4 h-4 text-[#136F46] shrink-0" />
                  <span>
                    {lang === 'bn'
                      ? `সহোদর ছাড় নীতিমালা কার্যকর (${formatNumber(siblingPlan.groups.length, 'bn')}টি পরিবার): প্রতিটি পরিবারের প্রথমজন পূর্ণ ফি দেবেন, অন্য সহোদররা ৫০% ছাড়ে অর্ধেক ফি দেবেন।`
                      : `Sibling Concession Active (${siblingPlan.groups.length} families): first child pays full fee, other siblings get 50% off (half fee).`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setStatusFilter((prev) => (prev === 'siblings' ? 'all' : 'siblings'))
                  }
                  className={`px-2.5 py-1 text-xs font-semibold rounded-md border cursor-pointer ${
                    statusFilter === 'siblings'
                      ? 'bg-[#136F46] text-white border-[#136F46]'
                      : 'bg-white text-[#136F46] border-emerald-300 hover:bg-emerald-100'
                  }`}
                >
                  {statusFilter === 'siblings'
                    ? lang === 'bn'
                      ? 'সকল শিক্ষার্থী দেখুন'
                      : 'Show All'
                    : lang === 'bn'
                      ? 'শুধু সহোদর পরিবার দেখুন'
                      : 'Filter Siblings'}
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'শিক্ষার্থীর নাম, রোল অথবা অভিভাবকের মোবাইল নম্বর দিয়ে অনুসন্ধান করুন...'
                      : 'Search by student name, roll, or phone...'
                  }
                  className="w-full min-h-[48px] pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!readOnlyGuardian && (
                  <button
                    type="button"
                    onClick={() => exportFeePaymentsCsv(feePayments, students, classes, lang, onNotify)}
                    className="min-h-[48px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
                  </button>
                )}
                <button
                  type="button"
                  disabled={exportingFeePdf}
                  onClick={async () => {
                    setExportingFeePdf(true);
                    await new Promise<void>((r) => setTimeout(r, 30));
                    try {
                      await exportPrintablePdfFile(
                        feeRegisterRef.current,
                        `${madrasaName} - ${activeHeadLabel} (${activePeriod.periodLabelBn})`,
                        lang,
                        onNotify
                      );
                    } finally {
                      setExportingFeePdf(false);
                    }
                  }}
                  className="min-h-[48px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] border border-[#136F46] rounded-lg hover:bg-[#0f5838] disabled:opacity-60 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>
                    {exportingFeePdf
                      ? lang === 'bn'
                        ? 'PDF তৈরি হচ্ছে...'
                        : 'Creating PDF...'
                      : lang === 'bn'
                        ? 'PDF ডাউনলোড'
                        : 'Download PDF'}
                  </span>
                </button>
              </div>
            </div>
          </section>

          {totals.priorDueTotal > 0 && (
            <div className="no-print bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-950">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
                <span>
                  {lang === 'bn'
                    ? `পূর্ববর্তী শিক্ষাবর্ষের আলাদা বকেয়া (${formatNumber(totals.priorDueCount, 'bn')} জন): ৳${formatNumber(totals.priorDueTotal, 'bn')} — এই বকেয়া ${formatNumber(academicYear, 'bn')} শিক্ষাবর্ষের হিসাবে যুক্ত হয়নি; নতুন বছরের হিসাব ৳০ থেকেই শুরু হয়েছে।`
                    : `Isolated prior-year arrears (${totals.priorDueCount} student(s)): ৳${totals.priorDueTotal} — kept separate and not carried into ${academicYear}.`}
                </span>
              </div>
            </div>
          )}

          {/* 3 Summary KPI Cards */}
          <section className={`${printingReceipt ? 'no-print ' : ''}grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4`}>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'নির্ধারিত মোট প্রদেয়' : 'Total Expected'}
              </p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#092C44]">
                ৳ {formatNumber(totals.expected, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {lang === 'bn'
                  ? `${activeHeadLabel} (${activePeriod.periodLabelBn}) · ${formatNumber(studentFeeRows.length, 'bn')} জন`
                  : `${activeHeadLabel} (${activePeriod.periodLabelEn}) · ${studentFeeRows.length} students`}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'মোট আদায়কৃত অর্থ' : 'Total Collected'}
              </p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#136F46]">
                ৳ {formatNumber(totals.collected, lang)}
              </p>
              <p className="mt-1 text-xs text-[#136F46] font-medium">
                {lang === 'bn'
                  ? `সম্পূর্ণ পরিশোধিত: ${formatNumber(totals.paidCount, 'bn')} জন`
                  : `Fully Paid: ${totals.paidCount}`}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn'
                  ? `বকেয়া (${activeHeadLabel} · সময়কাল: ${activePeriod.periodLabelBn})`
                  : `Due (${activeHeadLabel} · Period: ${activePeriod.periodLabelEn})`}
              </p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-red-700">
                ৳ {formatNumber(totals.due, lang)}
              </p>
              <p className="mt-1 text-xs text-red-700 font-medium">
                {lang === 'bn'
                  ? `বকেয়া তালিকাভুক্ত: ${formatNumber(totals.dueCount, 'bn')} জন`
                  : `Pending/Partial: ${totals.dueCount}`}
                {totals.advance > 0
                  ? lang === 'bn'
                    ? ` · অগ্রিম সমন্বয়যোগ্য: ৳${formatNumber(totals.advance, lang)}`
                    : ` · Advance Credit: ৳${formatNumber(totals.advance, lang)}`
                  : ''}
              </p>
            </div>
          </section>

          {/* Due Reminder & Fee Waiver Approval Quick Strip */}
          {canCollectFees && (totals.dueCount > 0 || pendingFeeDiscountCount > 0) && (
            <section className="no-print bg-white border border-slate-200 rounded-xl p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex flex-wrap items-start sm:items-center gap-3 min-w-0">
                <span className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                  <MessageCircle className="w-5 h-5" />
                </span>
                <div className="min-w-0 space-y-0.5">
                  <p className="text-xs sm:text-sm font-bold text-[#092C44]">
                    {lang === 'bn'
                      ? `বকেয়া অনুস্মারক: ${formatNumber(totals.dueCount, 'bn')} জন (মোট ৳${formatNumber(totals.due, 'bn')})`
                      : `Due Reminders: ${totals.dueCount} students (Total BDT ${totals.due})`}
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {(() => {
                      const dueRows = studentFeeRows.filter((r) => r.dueAmount > 0);
                      const noPhoneDue = dueRows.filter((r) => isMissingGuardianPhone(r.student)).length;
                      return lang === 'bn'
                        ? noPhoneDue > 0
                          ? `${formatNumber(dueRows.length - noPhoneDue, 'bn')} জনের মোবাইল আছে • ${formatNumber(noPhoneDue, 'bn')} জনের অভিভাবকের মোবাইল নম্বর নেই`
                          : 'সব বকেয়া শিক্ষার্থীর অভিভাবকের মোবাইল নম্বর যুক্ত আছে'
                        : noPhoneDue > 0
                          ? `${dueRows.length - noPhoneDue} reachable • ${noPhoneDue} missing guardian phone`
                          : 'All due students have guardian mobile numbers';
                    })()}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {totals.dueCount > 0 && (
                  <>
                    <button
                      type="button"
                      onClick={() => setStatusFilter('due')}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                    >
                      {lang === 'bn' ? 'শুধু বকেয়া দেখুন' : 'Show Due Only'}
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const dueRows = studentFeeRows.filter((r) => r.dueAmount > 0);
                        const txt = buildBulkDueReminderText({
                          madrasaName,
                          periodLabelBn: activePeriod.periodLabelBn,
                          items: dueRows.map((r) => ({
                            nameBn: r.student.nameBn,
                            classLabel:
                              classMap.get(r.effectiveClassId)?.nameBn || r.effectiveClassId,
                            roll: r.student.classRoll ?? 0,
                            dueAmount: r.dueAmount,
                            phone: r.student.guardianPhone || r.student.guardianPhone2 || '',
                          })),
                          lang,
                        });
                        try {
                          await navigator.clipboard.writeText(txt);
                          onNotify?.(
                            lang === 'bn'
                              ? 'বকেয়া অনুস্মারক তালিকা কপি হয়েছে'
                              : 'Due reminder list copied'
                          );
                        } catch {
                          onNotify?.(
                            lang === 'bn' ? 'কপি করা যায়নি' : 'Could not copy'
                          );
                        }
                      }}
                      className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#092C44] text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{lang === 'bn' ? 'বকেয়া তালিকা কপি' : 'Copy Due List'}</span>
                    </button>
                  </>
                )}

                {pendingFeeDiscountCount > 0 && onOpenApprovalsTab && (
                  <button
                    type="button"
                    onClick={onOpenApprovalsTab}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500 text-[#092C44] text-xs font-bold hover:bg-amber-400 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    <span>
                      {lang === 'bn'
                        ? `ছাড় অনুমোদন বাকি (${formatNumber(pendingFeeDiscountCount, 'bn')})`
                        : `Waivers Pending (${pendingFeeDiscountCount})`}
                    </span>
                  </button>
                )}
              </div>
            </section>
          )}

          {/* Student Fee List */}
          <section
            ref={feeRegisterRef}
            className={`${printingReceipt ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {lang === 'bn'
                  ? `${activeHeadLabel} · ${activePeriod.periodLabelBn} — শিক্ষার্থী ফি নিবন্ধন (${formatNumber(studentFeeRows.length, 'bn')} জন)`
                  : `${activeHeadLabel} · ${activePeriod.periodLabelEn} — Student Fee Register (${studentFeeRows.length})`}
              </h3>
              <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-slate-100 text-[#092C44] text-xs font-semibold">
                {lang === 'bn'
                  ? `খাত: ${activeHeadLabel} | সময়কাল: ${activePeriod.periodLabelBn}`
                  : `Head: ${activeHeadLabel} | Period: ${activePeriod.periodLabelEn}`}
              </span>
            </div>

            {studentFeeRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'bn'
                  ? 'নির্বাচিত শ্রেণি বা অনুসন্ধানে কোনো শিক্ষার্থীর তথ্য পাওয়া যায়নি।'
                  : 'No students found for this filter.'}
              </div>
            ) : (
              <>
                {/* Mobile Card Layout */}
                <div className="md:hidden divide-y divide-slate-100">
                  {visibleFeeRows.map((row) => {
                    const editable = canModifyClass(row.effectiveClassId);
                    const sib = row.siblingInfo;
                    const sibBadgeLabel = sib?.isLinked
                      ? sib.effectiveRole === 'half'
                        ? lang === 'bn'
                          ? 'সহোদর ছাড় (৫০%)'
                          : 'Sibling · 50% Off'
                        : lang === 'bn'
                          ? '১ম সন্তান — পূর্ণ ফি'
                          : '1st Child · Full Fee'
                      : undefined;
                    return (
                      <div key={row.student.id} className="p-4 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="text-sm font-bold text-slate-900">
                                {lang === 'bn'
                                  ? row.student.nameBn
                                  : row.student.nameEn || row.student.nameBn}
                              </p>
                              {row.promotedCurrentYear && (
                                <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-[#136F46] border border-emerald-200">
                                  {lang === 'bn'
                                    ? `উত্তীর্ণ ${formatNumber(academicYear, 'bn')}`
                                    : `Promoted ${academicYear}`}
                                </span>
                              )}
                              {sib?.isLinked && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-bold ${
                                    sib.effectiveRole === 'half'
                                      ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                      : 'bg-slate-100 text-[#092C44] border border-slate-200'
                                  }`}
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  {sib.effectiveRole === 'half'
                                    ? lang === 'bn' ? '৫০% ছাড়' : '50% Off'
                                    : lang === 'bn' ? 'পূর্ণ ফি' : 'Full Fee'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                              {formatNumber(row.student.classRoll ?? row.student.admissionNo, lang)} ·{' '}
                              {row.cls ? (lang === 'bn' ? row.cls.nameBn : row.cls.nameEn) : row.effectiveClassId}
                            </p>
                            <p className="text-xs text-[#092C44] font-semibold mt-0.5">
                              {activeHeadLabel} · {lang === 'bn' ? activePeriod.periodLabelBn : activePeriod.periodLabelEn}
                            </p>
                            {row.priorDues.totalPriorDue > 0 && (
                              <p className="text-[11px] font-semibold text-amber-800 mt-0.5 font-mono-tabular">
                                {lang === 'bn'
                                  ? `পূর্বের বকেয়া (${row.priorDues.byYear.map((x) => formatNumber(x.year, 'bn')).join(', ')}): ৳${formatNumber(row.priorDues.totalPriorDue, 'bn')}`
                                  : `Prior Due (${row.priorDues.byYear.map((x) => x.year).join(', ')}): ৳${row.priorDues.totalPriorDue}`}
                              </p>
                            )}
                          </div>
                          <span
                            className={`text-xs font-bold shrink-0 ${
                              row.status === 'paid'
                                ? 'text-emerald-700'
                                : row.status === 'partial'
                                  ? 'text-amber-700'
                                  : 'text-red-700'
                            }`}
                          >
                            {row.status === 'paid'
                              ? lang === 'bn'
                                ? 'পরিশোধিত'
                                : 'Paid'
                              : row.status === 'partial'
                                ? lang === 'bn'
                                  ? 'আংশিক পরিশোধ'
                                  : 'Partial'
                                : lang === 'bn'
                                  ? 'বকেয়া'
                                  : 'Due'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2 text-center font-mono-tabular text-xs">
                          <div>
                            <p className="text-xs font-sans text-slate-500">
                              {lang === 'bn' ? 'নির্ধারিত' : 'Fee'}
                            </p>
                            <p className="font-semibold text-slate-900 mt-0.5">
                              ৳{formatNumber(row.expectedAmount, lang)}
                              {row.expectedAmount < row.baseAmount && (
                                <span className="ml-1 text-xs line-through text-slate-400">
                                  ৳{formatNumber(row.baseAmount, lang)}
                                </span>
                              )}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-sans text-slate-500">
                              {lang === 'bn' ? 'পরিশোধিত' : 'Paid'}
                            </p>
                            <p className="font-semibold text-emerald-700 mt-0.5">
                              ৳{formatNumber(row.paidAmount, lang)}
                            </p>
                          </div>
                          <div>
                            <p className="text-xs font-sans text-slate-500">
                              {lang === 'bn' ? 'বকেয়া' : 'Due'}
                            </p>
                            <p className="font-semibold text-red-700 mt-0.5">
                              ৳{formatNumber(row.dueAmount, lang)}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          {row.payments.length > 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                openReceiptPreview(
                                  row.payments[row.payments.length - 1],
                                  row.student,
                                  row.expectedAmount,
                                  row.paidAmount,
                                  row.baseAmount,
                                  sibBadgeLabel,
                                  row.waiverAmount
                                )
                              }
                              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                            >
                              <Printer className="w-3.5 h-3.5" />
                              <span>{lang === 'bn' ? 'রসিদ' : 'Receipt'}</span>
                            </button>
                          )}
                          {!readOnlyGuardian && (
                            <button
                              type="button"
                              onClick={() => openCollectModal(row)}
                              className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                                editable
                                  ? 'bg-[#092C44] text-white hover:bg-[#0E3D5E]'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>
                                {row.payments.length > 0
                                  ? lang === 'bn'
                                    ? 'আরও আদায়'
                                    : 'Add Payment'
                                  : lang === 'bn'
                                    ? 'ফি আদায় করুন'
                                    : 'Collect Fee'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Desktop Table Layout */}
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'রোল' : 'Roll'}</th>
                        <th className="py-2.5 px-3">{lang === 'bn' ? 'শিক্ষার্থীর নাম' : 'Student Name'}</th>
                        <th className="py-2.5 px-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                        <th className="py-2.5 px-3">{lang === 'bn' ? 'আদায়ের খাত ও সময়কাল' : 'Fee Head & Period'}</th>
                        <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'নির্ধারিত (৳)' : 'Fee (৳)'}</th>
                        <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'পরিশোধিত (৳)' : 'Paid (৳)'}</th>
                        <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'বকেয়া (৳)' : 'Due (৳)'}</th>
                        <th className="py-2.5 px-3">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                        <th className="no-print py-2.5 pl-3 pr-6 text-right">{lang === 'bn' ? 'কার্যক্রম' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleFeeRows.map((row) => {
                        const editable = canModifyClass(row.effectiveClassId);
                        const sib = row.siblingInfo;
                        const sibBadgeLabel = sib?.isLinked
                          ? sib.effectiveRole === 'half'
                            ? lang === 'bn'
                              ? 'সহোদর ছাড় (৫০%)'
                              : 'Sibling · 50% Off'
                            : lang === 'bn'
                              ? '১ম সন্তান — পূর্ণ ফি'
                              : '1st Child · Full Fee'
                          : undefined;
                        return (
                          <tr key={row.student.id} className="hover:bg-slate-50/70">
                            <td className="py-3 pl-6 pr-3 font-mono-tabular font-bold text-[#092C44]">
                              {formatNumber(row.student.classRoll ?? row.student.admissionNo, lang)}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <p className="font-semibold text-slate-900">
                                  {lang === 'bn'
                                    ? row.student.nameBn
                                    : row.student.nameEn || row.student.nameBn}
                                </p>
                                {row.promotedCurrentYear && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-bold bg-emerald-50 text-[#136F46] border border-emerald-200">
                                    {lang === 'bn'
                                      ? `উত্তীর্ণ ${formatNumber(academicYear, 'bn')}`
                                      : `Promoted ${academicYear}`}
                                  </span>
                                )}
                                {sib?.isLinked && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-bold ${
                                      sib.effectiveRole === 'half'
                                        ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                        : 'bg-slate-100 text-[#092C44] border border-slate-200'
                                    }`}
                                  >
                                    <Link2 className="w-2.5 h-2.5" />
                                    {sib.effectiveRole === 'half'
                                      ? lang === 'bn' ? '৫০% ছাড়' : '50% Off'
                                      : lang === 'bn' ? 'পূর্ণ ফি' : 'Full Fee'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {row.student.fatherName
                                  ? lang === 'bn'
                                    ? `পিতা: ${row.student.fatherName} · `
                                    : `Father: ${row.student.fatherName} · `
                                  : `${row.student.guardianName} · `}
                                <span className="font-mono-tabular">{row.student.guardianPhone}</span>
                              </p>
                              {row.priorDues.totalPriorDue > 0 && (
                                <p className="text-[11px] font-semibold text-amber-800 mt-0.5 font-mono-tabular">
                                  {lang === 'bn'
                                    ? `পূর্বের বকেয়া (${row.priorDues.byYear.map((x) => formatNumber(x.year, 'bn')).join(', ')}): ৳${formatNumber(row.priorDues.totalPriorDue, 'bn')}`
                                    : `Prior Due (${row.priorDues.byYear.map((x) => x.year).join(', ')}): ৳${row.priorDues.totalPriorDue}`}
                                </p>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                              {row.cls ? (lang === 'bn' ? row.cls.nameBn : row.cls.nameEn) : row.effectiveClassId}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <p className="font-semibold text-[#092C44]">{activeHeadLabel}</p>
                              <p className="text-xs text-slate-500">
                                {lang === 'bn' ? activePeriod.periodLabelBn : activePeriod.periodLabelEn}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-right font-mono-tabular text-slate-800">
                              <span>৳{formatNumber(row.expectedAmount, lang)}</span>
                              {row.expectedAmount < row.baseAmount && (
                                <span className="block text-xs line-through text-slate-400">
                                  ৳{formatNumber(row.baseAmount, lang)}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-emerald-700">
                              ৳{formatNumber(row.paidAmount, lang)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono-tabular font-semibold text-red-700">
                              ৳{formatNumber(row.dueAmount, lang)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`font-semibold ${
                                  row.status === 'paid'
                                    ? 'text-emerald-700'
                                    : row.status === 'partial'
                                      ? 'text-amber-700'
                                      : 'text-red-700'
                                }`}
                              >
                                {row.status === 'paid'
                                  ? lang === 'bn'
                                    ? 'পরিশোধিত'
                                    : 'Paid'
                                  : row.status === 'partial'
                                    ? lang === 'bn'
                                      ? 'আংশিক পরিশোধ'
                                      : 'Partial'
                                    : lang === 'bn'
                                      ? 'বকেয়া'
                                      : 'Due'}
                              </span>
                            </td>
                            <td className="no-print py-3 pl-3 pr-6 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                {row.payments.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      openReceiptPreview(
                                        row.payments[row.payments.length - 1],
                                        row.student,
                                        row.expectedAmount,
                                        row.paidAmount,
                                        row.baseAmount,
                                        sibBadgeLabel,
                                        row.waiverAmount
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                                    title={lang === 'bn' ? 'অফিসিয়াল রসিদ মুদ্রণ' : 'Print Receipt'}
                                  >
                                    <Printer className="w-3.5 h-3.5" />
                                    <span>{lang === 'bn' ? 'রসিদ' : 'Receipt'}</span>
                                  </button>
                                )}
                                {!readOnlyGuardian && (
                                  <button
                                    type="button"
                                    onClick={() => openCollectModal(row)}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg cursor-pointer ${
                                      editable
                                        ? 'bg-[#092C44] text-white hover:bg-[#0E3D5E]'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>
                                      {row.payments.length > 0
                                        ? lang === 'bn'
                                          ? 'আরও আদায়'
                                          : 'Pay'
                                        : lang === 'bn'
                                          ? 'ফি আদায় করুন'
                                          : 'Collect Fee'}
                                    </span>
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {!exportingFeePdf && visibleFeeRows.length < studentFeeRows.length && (
                  <div className="no-print p-4 border-t border-slate-100 flex flex-wrap items-center justify-center gap-2 bg-slate-50/60">
                    <button
                      type="button"
                      onClick={() => setVisibleFeeCount((c) => c + 40)}
                      className="min-h-[38px] px-4 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-xl hover:bg-slate-100 cursor-pointer"
                    >
                      {lang === 'bn'
                        ? `আরও ৪০ জন দেখুন (${formatNumber(visibleFeeRows.length, 'bn')}/${formatNumber(studentFeeRows.length, 'bn')})`
                        : `Load 40 more (${visibleFeeRows.length}/${studentFeeRows.length})`}
                    </button>
                    <button
                      type="button"
                      onClick={() => setVisibleFeeCount(studentFeeRows.length)}
                      className="min-h-[38px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] cursor-pointer"
                    >
                      {lang === 'bn'
                        ? `সব ${formatNumber(studentFeeRows.length, 'bn')} জন দেখুন`
                        : `Show all ${studentFeeRows.length}`}
                    </button>
                  </div>
                )}
              </>
            )}
          </section>
        </>
      )}

      {/* SUB-TAB 2: CLASS-WISE FEE STRUCTURE SETUP */}
      {subTab === 'structure' && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                {lang === 'bn'
                  ? 'শ্রেণি অনুযায়ী মাসিক বেতন, ভর্তি ফি ও পরীক্ষা ফি কাঠামো'
                  : 'Class-Wise Monthly Tuition, Admission & Exam Fee Rates'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {canAdmin
                  ? lang === 'bn'
                    ? 'যেকোনো শ্রেণির পাশে "সম্পাদনা" বাটনে ক্লিক করে আলাদা বেতন ও পরীক্ষা ফি সেট করুন।'
                    : 'Click "Edit" on any class to set distinct monthly, admission, and exam fees.'
                  : lang === 'bn'
                    ? 'দর্শক/স্টাফ মোড — ফি-এর হার পরিবর্তন করতে শুধুমাত্র অ্যাডমিন Google অ্যাকাউন্ট প্রয়োজন।'
                    : 'Read-only view — only verified Admin can change class fee rates.'}
              </p>
            </div>
            {!canAdmin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                className="min-h-[38px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] shrink-0 cursor-pointer"
              >
                <Shield className="w-3.5 h-3.5" />
                <span>{lang === 'bn' ? 'অ্যাডমিন আনলক' : 'Admin Unlock'}</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-200">
            {levelGroups.map((lvl) => {
              const levelClasses = sortedClasses.filter((c) => c.level === lvl);
              if (levelClasses.length === 0) return null;

              return (
                <div key={lvl}>
                  <div className="px-4 sm:px-6 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-800">
                    {LEVEL_LABELS[lvl][lang]}
                  </div>

                  {/* Mobile Card Layout */}
                  <div className="md:hidden divide-y divide-slate-100">
                    {levelClasses.map((cls) => {
                      const rates = getClassFeeRates(cls);
                      const isEditing = editingClassId === cls.id;
                      return (
                        <div key={cls.id} className="p-4 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <p className="text-sm font-bold text-slate-900">
                              {lang === 'bn' ? cls.nameBn : cls.nameEn}
                            </p>
                            {canAdmin && !isEditing && (
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingClassId(cls.id);
                                  setMonthlyDraft(String(rates.monthlyFee));
                                  setAdmissionDraft(String(rates.admissionFee));
                                  setSessionDraft(String(rates.sessionFee));
                                  setDevelopmentDraft(String(rates.developmentFee));
                                  setExamDraft(String(rates.examFee));
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                              >
                                <Edit3 className="w-3 h-3" />
                                <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                              </button>
                            )}
                          </div>

                          {isEditing ? (
                            <div className="space-y-3 bg-slate-50 border border-slate-200 rounded-xl p-3">
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                                    {lang === 'bn' ? 'মাসিক বেতন (৳)' : 'Monthly (৳)'}
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={monthlyDraft}
                                    onChange={(e) => setMonthlyDraft(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                                    {lang === 'bn' ? 'ভর্তি ফি (৳)' : 'Admission (৳)'}
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={admissionDraft}
                                    onChange={(e) => setAdmissionDraft(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                                    {lang === 'bn' ? 'সেশন ফি (৳)' : 'Session (৳)'}
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={sessionDraft}
                                    onChange={(e) => setSessionDraft(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                                    {lang === 'bn' ? 'উন্নয়ন ফি (৳)' : 'Development (৳)'}
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={developmentDraft}
                                    onChange={(e) => setDevelopmentDraft(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                                    {lang === 'bn' ? 'পরীক্ষা ফি (৳)' : 'Exam (৳)'}
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={examDraft}
                                    onChange={(e) => setExamDraft(e.target.value)}
                                    className="w-full px-2 py-1.5 text-xs font-mono-tabular bg-white border border-slate-300 rounded-lg"
                                  />
                                </div>
                              </div>
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => setEditingClassId(null)}
                                  className="px-3 py-1.5 text-xs text-slate-600 border border-slate-200 rounded-lg cursor-pointer"
                                >
                                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                                </button>
                                <button
                                  type="button"
                                  disabled={savingStructure}
                                  onClick={() => void handleSaveClassStructure(cls)}
                                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg disabled:opacity-60 cursor-pointer"
                                >
                                  {savingStructure ? '...' : lang === 'bn' ? 'সংরক্ষণ' : 'Save'}
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-center font-mono-tabular text-xs min-w-0">
                              <div className="min-w-0 rounded bg-white/80 px-1.5 py-1 border border-slate-100">
                                <p className="text-[11px] font-sans text-slate-500 break-words">
                                  {lang === 'bn' ? 'মাসিক বেতন' : 'Monthly'}
                                </p>
                                <p className="font-bold text-[#092C44] mt-0.5 break-words">
                                  ৳{formatNumber(rates.monthlyFee, lang)}
                                </p>
                              </div>
                              <div className="min-w-0 rounded bg-white/80 px-1.5 py-1 border border-slate-100">
                                <p className="text-[11px] font-sans text-slate-500 break-words">
                                  {lang === 'bn' ? 'ভর্তি ফি' : 'Admission'}
                                </p>
                                <p className="font-bold text-slate-900 mt-0.5 break-words">
                                  ৳{formatNumber(rates.admissionFee, lang)}
                                </p>
                              </div>
                              <div className="min-w-0 rounded bg-white/80 px-1.5 py-1 border border-slate-100">
                                <p className="text-[11px] font-sans text-slate-500 break-words">
                                  {lang === 'bn' ? 'সেশন ফি' : 'Session Fee'}
                                </p>
                                <p className="font-bold text-slate-900 mt-0.5 break-words">
                                  ৳{formatNumber(rates.sessionFee, lang)}
                                </p>
                              </div>
                              <div className="min-w-0 rounded bg-white/80 px-1.5 py-1 border border-slate-100">
                                <p className="text-[11px] font-sans text-slate-500 break-words">
                                  {lang === 'bn' ? 'উন্নয়ন ফি' : 'Development Fee'}
                                </p>
                                <p className="font-bold text-slate-900 mt-0.5 break-words">
                                  ৳{formatNumber(rates.developmentFee, lang)}
                                </p>
                              </div>
                              <div className="col-span-2 sm:col-span-1 min-w-0 rounded bg-emerald-50/70 px-1.5 py-1 border border-emerald-100">
                                <p className="text-[11px] font-sans text-slate-600 break-words">
                                  {lang === 'bn' ? 'পরীক্ষা ফি' : 'Exam Fee'}
                                </p>
                                <p className="font-bold text-emerald-700 mt-0.5 break-words">
                                  ৳{formatNumber(rates.examFee, lang)}
                                </p>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table Layout */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-100 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pl-6 pr-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
                          <th className="py-2.5 px-3 text-right">
                            {lang === 'bn' ? 'মাসিক বেতন (৳)' : 'Monthly Tuition (৳)'}
                          </th>
                          <th className="py-2.5 px-3 text-right">
                            {lang === 'bn' ? 'ভর্তি ফি (৳)' : 'Admission (৳)'}
                          </th>
                          <th className="py-2.5 px-3 text-right">
                            {lang === 'bn' ? 'সেশন ফি (৳)' : 'Session (৳)'}
                          </th>
                          <th className="py-2.5 px-3 text-right">
                            {lang === 'bn' ? 'উন্নয়ন ফি (৳)' : 'Development (৳)'}
                          </th>
                          <th className="py-2.5 px-3 text-right">
                            {lang === 'bn' ? 'পরীক্ষা ফি (৳)' : 'Exam Fee (৳)'}
                          </th>
                          {canAdmin && (
                            <th className="py-2.5 pl-3 pr-6 text-right">
                              {lang === 'bn' ? 'কার্যক্রম' : 'Actions'}
                            </th>
                          )}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {levelClasses.map((cls) => {
                          const rates = getClassFeeRates(cls);
                          const isEditing = editingClassId === cls.id;
                          return (
                            <tr key={cls.id} className="hover:bg-slate-50/70">
                              <td className="py-3 pl-6 pr-3 font-semibold text-slate-900">
                                {lang === 'bn' ? cls.nameBn : cls.nameEn}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={monthlyDraft}
                                    onChange={(e) => setMonthlyDraft(e.target.value)}
                                    className="w-24 px-2 py-1 text-xs text-right bg-white border border-slate-300 rounded"
                                  />
                                ) : (
                                  <span className="font-bold text-[#092C44]">
                                    ৳{formatNumber(rates.monthlyFee, lang)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={admissionDraft}
                                    onChange={(e) => setAdmissionDraft(e.target.value)}
                                    className="w-24 px-2 py-1 text-xs text-right bg-white border border-slate-300 rounded"
                                  />
                                ) : (
                                  <span className="font-semibold text-slate-800">
                                    ৳{formatNumber(rates.admissionFee, lang)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={sessionDraft}
                                    onChange={(e) => setSessionDraft(e.target.value)}
                                    className="w-24 px-2 py-1 text-xs text-right bg-white border border-slate-300 rounded"
                                  />
                                ) : (
                                  <span className="font-semibold text-slate-800">
                                    ৳{formatNumber(rates.sessionFee, lang)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={developmentDraft}
                                    onChange={(e) => setDevelopmentDraft(e.target.value)}
                                    className="w-24 px-2 py-1 text-xs text-right bg-white border border-slate-300 rounded"
                                  />
                                ) : (
                                  <span className="font-semibold text-slate-800">
                                    ৳{formatNumber(rates.developmentFee, lang)}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3 text-right font-mono-tabular">
                                {isEditing ? (
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    value={examDraft}
                                    onChange={(e) => setExamDraft(e.target.value)}
                                    className="w-24 px-2 py-1 text-xs text-right bg-white border border-slate-300 rounded"
                                  />
                                ) : (
                                  <span className="font-bold text-emerald-700">
                                    ৳{formatNumber(rates.examFee, lang)}
                                  </span>
                                )}
                              </td>
                              {canAdmin && (
                                <td className="py-3 pl-3 pr-6 text-right whitespace-nowrap">
                                  {isEditing ? (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        disabled={savingStructure}
                                        onClick={() => void handleSaveClassStructure(cls)}
                                        className="px-3 py-1 text-xs font-semibold text-white bg-[#092C44] rounded disabled:opacity-60 cursor-pointer"
                                      >
                                        {savingStructure ? '...' : lang === 'bn' ? 'সংরক্ষণ' : 'Save'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setEditingClassId(null)}
                                        className="px-2.5 py-1 text-xs text-slate-600 border border-slate-200 rounded cursor-pointer"
                                      >
                                        {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setEditingClassId(cls.id);
                                        setMonthlyDraft(String(rates.monthlyFee));
                                        setAdmissionDraft(String(rates.admissionFee));
                                        setSessionDraft(String(rates.sessionFee));
                                        setDevelopmentDraft(String(rates.developmentFee));
                                        setExamDraft(String(rates.examFee));
                                      }}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 border border-slate-200 rounded hover:bg-slate-100 cursor-pointer"
                                    >
                                      <Edit3 className="w-3 h-3" />
                                      <span>{lang === 'bn' ? 'সম্পাদনা' : 'Edit'}</span>
                                    </button>
                                  )}
                                </td>
                              )}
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

      {/* COLLECT / RECEIPT MODAL */}
      {collectingStudent && (() => {
        const { baseAmount, expectedAmount, siblingInfo, siblingBadge } =
          getStudentExpectedForKind(collectingStudent, modalCollectKind);
        const modalSummary = summarizeFeeLedger(modalExistingPayments, expectedAmount);
        // Cash collected only; a waiver settles dues but is not cash.
        const modalTotalPaid = modalSummary.paidAmount;
        const modalDueAmount =
          modalCollectKind === 'monthly'
            ? studentMonthlyDueNet(
                collectingStudent.id,
                feePayments,
                modalPeriod.periodKey,
                expectedAmount,
                academicYear
              )
            : modalSummary.dueAmount;
        const isAlreadyPaidFull = expectedAmount > 0 && modalDueAmount === 0;
        const modalHeadLabel = getFeeHeadLabel(modalCollectKind, lang);

        return (
          <div
            className="no-print fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-start sm:items-center justify-center p-2.5 sm:p-4 pt-safe overflow-y-auto"
            role="dialog"
            aria-modal="true"
          >
            <div className="animate-modal-pop bg-white border border-slate-200 rounded-2xl w-full max-w-md max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-auto">
              <div className="px-5 py-4 bg-[#092C44] text-white flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-display text-sm font-bold truncate">
                    {lang === 'bn' ? 'বেতন ও ফি আদায় রসিদ প্রস্তুত' : 'Collect Student Fee'}
                  </h3>
                  <p className="text-xs text-slate-200 truncate">
                    {collectingStudent.nameBn} · {modalHeadLabel} ·{' '}
                    {lang === 'bn' ? modalPeriod.periodLabelBn : modalPeriod.periodLabelEn}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCollectingStudent(null)}
                  className="p-1.5 text-slate-300 hover:text-white rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleConfirmPayment} className="p-5 space-y-4 overflow-y-auto flex-1">
                {/* Explicit Fee Head & Month/Period Selectors */}
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <p className="text-xs font-bold text-[#092C44]">
                    {lang === 'bn'
                      ? 'আদায়ের খাত ও মাস / সময়কাল নির্বাচন'
                      : 'Select Fee Head & Month / Period'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {lang === 'bn' ? 'আদায়ের খাত (কী বাবদ)' : 'Fee Head'}
                      </label>
                      <select
                        value={modalCollectKind}
                        onChange={(e) => {
                          const nextKind = e.target.value as CollectFeeKind;
                          setModalCollectKind(nextKind);
                          syncModalSuggestedAmount(
                            collectingStudent,
                            nextKind,
                            modalMonthKey,
                            modalExamTermKey
                          );
                        }}
                        className="w-full min-h-[44px] px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                      >
                        {FEE_HEAD_OPTIONS.map((opt) => (
                          <option key={opt.key} value={opt.key}>
                            {lang === 'bn' ? opt.bn : opt.en}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {modalCollectKind === 'monthly'
                          ? lang === 'bn'
                            ? 'বেতনের মাস'
                            : 'Tuition Month'
                          : modalCollectKind === 'exam'
                            ? lang === 'bn'
                              ? 'পরীক্ষার নাম'
                              : 'Exam Term'
                            : lang === 'bn'
                              ? 'শিক্ষাবর্ষ'
                              : 'Academic Session'}
                      </label>
                      {modalCollectKind === 'monthly' ? (
                        <select
                          value={modalMonthKey}
                          onChange={(e) => {
                            const nextMonth = e.target.value;
                            setModalMonthKey(nextMonth);
                            syncModalSuggestedAmount(
                              collectingStudent,
                              modalCollectKind,
                              nextMonth,
                              modalExamTermKey
                            );
                          }}
                          className="w-full min-h-[44px] px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        >
                          {FEE_MONTH_OPTIONS.map((m) => (
                            <option key={m.key} value={m.key}>
                              {lang === 'bn'
                                ? `${m.bn} ${formatNumber(academicYear, 'bn')}`
                                : `${m.en} ${academicYear}`}
                            </option>
                          ))}
                        </select>
                      ) : modalCollectKind === 'exam' ? (
                        <select
                          value={modalExamTermKey}
                          onChange={(e) => {
                            const nextTerm = e.target.value;
                            setModalExamTermKey(nextTerm);
                            syncModalSuggestedAmount(
                              collectingStudent,
                              modalCollectKind,
                              modalMonthKey,
                              nextTerm
                            );
                          }}
                          className="w-full min-h-[44px] px-3 py-2 text-xs font-bold bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                        >
                          {EXAM_FEE_TERMS.map((term) => (
                            <option key={term.key} value={term.key}>
                              {lang === 'bn' ? term.bn : term.en}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="min-h-[44px] px-3 py-2 text-xs font-semibold bg-white border border-slate-200 rounded-lg flex items-center text-slate-700">
                          {lang === 'bn' ? modalPeriod.periodLabelBn : modalPeriod.periodLabelEn}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1 text-slate-600">
                    <span>
                      {lang === 'bn' ? 'নির্ধারিত ফি:' : 'Payable:'}{' '}
                      <strong className="font-mono-tabular text-[#092C44]">
                        ৳{formatNumber(modalSummary.expectedAmount, lang)}
                      </strong>
                    </span>
                    <span>
                      {lang === 'bn' ? 'বকেয়া:' : 'Remaining Due:'}{' '}
                      <strong
                        className={`font-mono-tabular ${
                          modalDueAmount > 0 ? 'text-red-700' : 'text-[#136F46]'
                        }`}
                      >
                        ৳{formatNumber(modalDueAmount, lang)}
                      </strong>
                    </span>
                  </div>
                </div>

                {/* Double Payment Guard Banner */}
                {isAlreadyPaidFull && (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 space-y-2 text-xs text-amber-950">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-bold">
                          {lang === 'bn'
                            ? 'সতর্কীকরণ: নির্বাচিত মেয়াদের নির্ধারিত ফি ইতিমধ্যে পরিশোধিত হয়েছে!'
                            : 'Notice: Fee for the selected period is already paid!'}
                        </p>
                        <p className="text-xs text-amber-800 mt-0.5">
                          {lang === 'bn'
                            ? `${modalHeadLabel} (${modalPeriod.periodLabelBn}) বাবদ ৳${formatNumber(modalTotalPaid, 'bn')} ইতিমধ্যে আদায় হয়েছে। দ্বৈত এন্ট্রি এড়াতে নিচের রসিদ তালিকা যাচাই করুন।`
                            : `BDT ${modalTotalPaid} is already recorded for ${modalHeadLabel} (${modalPeriod.periodLabelEn}). Verify receipts below before adding another entry.`}
                        </p>
                      </div>
                    </div>
                    <label className="flex items-start gap-2 pt-1 border-t border-amber-200 cursor-pointer font-semibold text-amber-950">
                      <input
                        type="checkbox"
                        checked={confirmDuplicatePayment}
                        onChange={(e) => setConfirmDuplicatePayment(e.target.checked)}
                        className="mt-0.5 w-4 h-4 accent-amber-700 shrink-0"
                      />
                      <span>
                        {lang === 'bn'
                          ? 'আমি যাচাই করেছি — এটি ভুলবশত দ্বিতীয় এন্ট্রি নয়, অতিরিক্ত/পুনরায় আদায় হিসেবে সেভ করছি।'
                          : 'I verified the existing receipt — save this as an intentional extra payment.'}
                      </span>
                    </label>
                  </div>
                )}

                {/* Sibling Family Context inside Modal */}
                {siblingInfo?.isLinked && (
                  <div className="bg-[#F6F8FA] border border-slate-200 rounded-xl p-3 space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#092C44] inline-flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'bn'
                            ? 'সহোদর পরিবার (১ম সন্তান পূর্ণ ফি · অন্যরা ৫০% ছাড়)'
                            : 'Sibling Family (1st Full Fee · Others 50% Off)'}
                        </span>
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded text-xs font-bold ${
                          siblingInfo.effectiveRole === 'half'
                            ? 'bg-[#136F46] text-white'
                            : 'bg-[#092C44] text-white'
                        }`}
                      >
                        {siblingInfo.effectiveRole === 'half'
                          ? lang === 'bn'
                            ? `৫০% ছাড় (৳${formatNumber(expectedAmount, 'bn')})`
                            : `50% Off (৳${expectedAmount})`
                          : lang === 'bn'
                            ? `পূর্ণ ফি (৳${formatNumber(expectedAmount, 'bn')})`
                            : `Full Fee (৳${expectedAmount})`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {siblingInfo.siblings.map((sib) => {
                        const sibPayments = feePayments.filter(
                          (p) =>
                            p.studentId === sib.id &&
                            p.feeType === modalPeriod.firestoreFeeType &&
                            p.periodKey === modalPeriod.periodKey
                        );
                        const sibPaid = sibPayments.reduce((acc, p) => acc + (p.paidAmount || 0), 0);
                        const isFull = sib.id === siblingInfo.fullPayerId || sib.siblingFeeRole === 'full';
                        return (
                          <span
                            key={sib.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-200 rounded text-xs text-slate-700"
                          >
                            <span className="font-semibold">
                              {lang === 'bn' ? sib.nameBn : sib.nameEn || sib.nameBn}
                            </span>
                            <span className={isFull ? 'text-[#092C44] font-bold' : 'text-[#136F46] font-bold'}>
                              ({isFull ? (lang === 'bn' ? 'পূর্ণ ফি' : 'Full') : (lang === 'bn' ? '৫০% ছাড়' : '50% Off')})
                            </span>
                            {sibPaid > 0 && (
                              <span className="text-emerald-700 font-mono-tabular">
                                · {lang === 'bn' ? 'পরিশোধ' : 'Paid'} ৳{formatNumber(sibPaid, lang)}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>
                )}

                {modalExistingPayments.length > 0 && (
                  <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 space-y-2">
                    <p className="text-xs font-bold text-emerald-900 flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#136F46]" />
                      <span>
                        {lang === 'bn' ? 'পূর্ববর্তী পরিশোধিত রসিদসমূহ:' : 'Recorded Payments:'}
                      </span>
                    </p>
                    <div className="divide-y divide-emerald-200/70">
                      {modalExistingPayments.map((p) => (
                        <div
                          key={p.id}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-mono-tabular font-semibold text-emerald-950">
                              ৳{formatNumber(p.paidAmount, lang)} · {feeEntryLabelBn(p.entryType)} · {formatReceiptNo(p)}
                            </p>
                            <p className="text-xs text-emerald-800 truncate">
                              {p.dateKey} {p.notes ? `· ${p.notes}` : ''}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                const targetStu = collectingStudent;
                                setCollectingStudent(null);
                                openReceiptPreview(
                                  p,
                                  targetStu,
                                  expectedAmount,
                                  modalTotalPaid,
                                  baseAmount,
                                  siblingBadge,
                                  modalSummary.waiverAmount
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#092C44] bg-white border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                              title={lang === 'bn' ? 'রসিদ মুদ্রণ' : 'Print Receipt'}
                            >
                              <Printer className="w-3 h-3" />
                              <span>{lang === 'bn' ? 'মুদ্রণ' : 'Print'}</span>
                            </button>
                            {canAdmin && (!p.entryType || p.entryType === 'payment') && (
                              <>
                                {(['void', 'refund', 'waiver'] as const).map((kind) => (
                                  <button
                                    key={kind}
                                    type="button"
                                    disabled={deletingPayId === p.id}
                                    onClick={() => {
                                      setReversalDialog({
                                        payment: p,
                                        kind,
                                        amountText: String(Math.abs(p.paidAmount)),
                                        reason: '',
                                        error: null,
                                      });
                                    }}
                                    className="min-h-[48px] px-2 py-1 text-xs font-bold text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                                  >
                                    {kind === 'void' ? 'বাতিল' : kind === 'refund' ? 'ফেরত' : 'ছাড়'}
                                  </button>
                                ))}
                              </>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === 'bn' ? 'আদায়ের পরিমাণ (৳)*' : 'Amount Paid (৳)*'}
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      required
                      value={payAmountDraft}
                      onChange={(e) => setPayAmountDraft(e.target.value)}
                      className="w-full min-h-[48px] px-3 py-2 text-sm font-mono-tabular font-bold bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {lang === 'bn' ? 'আদায়ের তারিখ' : 'Payment Date'}
                    </label>
                    <input
                      type="date"
                      value={dateDraft}
                      onChange={(e) => setDateDraft(e.target.value)}
                      className="w-full min-h-[48px] px-3 py-2 text-xs font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {lang === 'bn' ? 'পরিশোধের মাধ্যম' : 'Payment Method'}
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full min-h-[48px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="cash">{lang === 'bn' ? 'নগদ' : 'Cash'}</option>
                      <option value="bkash">{lang === 'bn' ? 'বিকাশ' : 'bKash'}</option>
                      <option value="nagad">{lang === 'bn' ? 'নগদ (Nagad)' : 'Nagad'}</option>
                      <option value="bank">{lang === 'bn' ? 'ব্যাংক' : 'Bank'}</option>
                      <option value="other">{lang === 'bn' ? 'অন্যান্য' : 'Other'}</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      {canAdmin
                        ? lang === 'bn'
                          ? 'মওকুফ / ছাড়ের পরিমাণ (৳)'
                          : 'Waiver Amount (৳)'
                        : lang === 'bn'
                          ? 'ছাড়ের আবেদন (৳ — অ্যাডমিন অনুমোদন)'
                          : 'Waiver Request (৳ — Admin Approval)'}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        inputMode="numeric"
                        value={waiverDraft}
                        onChange={(e) => setWaiverDraft(e.target.value)}
                        className="w-full min-h-[48px] px-3 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg"
                      />
                      {!canAdmin && onRequestFeeDiscount && (
                        <button
                          type="button"
                          disabled={savingPayment}
                          onClick={async () => {
                            const reqAmt = Math.max(
                              0,
                              parseInt(toLatinDigits(waiverDraft), 10) || 0
                            );
                            if (reqAmt <= 0) {
                              setActionError(
                                lang === 'bn'
                                  ? 'আগে ছাড়ের পরিমাণ (৳) লিখুন।'
                                  : 'Enter a waiver amount first.'
                              );
                              return;
                            }
                            const reason = notesDraft.trim();
                            if (reason.length < 3) {
                              setActionError(
                                lang === 'bn'
                                  ? 'নিচের মন্তব্যের ঘরে ছাড়ের কারণ (কমপক্ষে ৩ অক্ষর) লিখুন।'
                                  : 'Enter a reason (at least 3 chars) in Notes.'
                              );
                              return;
                            }
                            setSavingPayment(true);
                            setActionError(null);
                            try {
                              const effectiveClassId =
                                studentDuesClassIdForYear(collectingStudent, academicYear) ||
                                collectingStudent.classId;
                              await onRequestFeeDiscount({
                                student: collectingStudent,
                                classId: effectiveClassId,
                                feeType:
                                  modalPeriod.firestoreFeeType === 'monthly' ||
                                  modalPeriod.firestoreFeeType === 'exam' ||
                                  modalPeriod.firestoreFeeType === 'admission'
                                    ? modalPeriod.firestoreFeeType
                                    : 'admission',
                                periodKey: modalPeriod.periodKey,
                                periodLabelBn: modalPeriod.periodLabelBn,
                                periodLabelEn: modalPeriod.periodLabelEn,
                                baseAmount,
                                requestedDiscount: reqAmt,
                                reason,
                              });
                              setWaiverDraft('0');
                              setCollectingStudent(null);
                            } catch (err) {
                              setActionError(
                                err instanceof Error
                                  ? err.message
                                  : lang === 'bn'
                                    ? 'আবেদন পাঠানো যায়নি।'
                                    : 'Could not submit waiver request.'
                              );
                            } finally {
                              setSavingPayment(false);
                            }
                          }}
                          className="min-h-[48px] px-3 rounded-lg bg-amber-500 text-[#092C44] text-[11px] font-bold hover:bg-amber-400 shrink-0 cursor-pointer whitespace-nowrap"
                        >
                          {lang === 'bn' ? 'আবেদন' : 'Request'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  {lang === 'bn'
                    ? 'অফিসিয়াল রসিদ নম্বর স্বয়ংক্রিয়ভাবে নির্ধারিত হবে। অনিচ্ছাকৃত একাধিক ক্লিকেও দ্বৈত (ডুপ্লিকেট) রসিদ তৈরি হবে না।'
                    : 'Official receipt numbers are generated automatically with duplicate protection.'}
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'মন্তব্য / ছাড়ের বিবরণ (ঐচ্ছিক)' : 'Notes / Waiver Remarks (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: মাসিক বেতন সম্পূর্ণ আদায় / নির্ধারিত ছাড়' : 'e.g. Full tuition received'}
                    className="w-full min-h-[48px] px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:border-[#092C44]"
                  />
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setCollectingStudent(null)}
                    className="flex-1 min-h-[48px] py-2 text-xs font-semibold text-slate-700 bg-slate-100 rounded-xl hover:bg-slate-200 cursor-pointer"
                  >
                    {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    disabled={savingPayment || (isAlreadyPaidFull && !confirmDuplicatePayment)}
                    className={`flex-1 min-h-[48px] py-2 text-xs font-semibold text-white rounded-xl disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${
                      isAlreadyPaidFull
                        ? 'bg-amber-700 hover:bg-amber-800'
                        : 'bg-[#092C44] hover:bg-[#0E3D5E]'
                    }`}
                  >
                    {savingPayment
                      ? '...'
                      : isAlreadyPaidFull
                        ? lang === 'bn'
                          ? 'অতিরিক্ত আদায় সংরক্ষণ করুন'
                          : 'Save Extra Payment'
                        : lang === 'bn'
                          ? 'আদায় সংরক্ষণ ও রসিদ প্রস্তুত করুন'
                          : 'Save & Issue Receipt'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* OFFICIAL PRINTABLE MONEY RECEIPT MODAL */}
      {printingReceipt && (() => {
        const cal = getDualCalendarSnapshot(parseDateKeyToLocalNoon(printingReceipt.dateKey), 0);
        const remainingDue = Math.max(
          0,
          printingReceipt.expectedAmount -
            Math.min(printingReceipt.waiverForPeriod || 0, printingReceipt.expectedAmount) -
            printingReceipt.totalPaidForPeriod
        );
        const receiptShareText =
          lang === 'bn'
            ? `আসসালামু আলাইকুম। ${madrasaName} — রসিদ নং: ${printingReceipt.receiptNo}\nশিক্ষার্থী: ${printingReceipt.student.nameBn}\nখাত: ${printingReceipt.feeTypeLabelBn} (${printingReceipt.periodLabelBn})\nতারিখ: ${printingReceipt.dateKey}\nপরিশোধিত: ৳${formatNumber(printingReceipt.paidAmount, 'bn')}। জাযাকাল্লাহু খাইরান।`
            : `Assalamu Alaikum. ${madrasaName} — Receipt: ${printingReceipt.receiptNo}\nStudent: ${printingReceipt.student.nameEn || printingReceipt.student.nameBn}\nHead: ${printingReceipt.feeTypeLabelEn} (${printingReceipt.periodLabelEn})\nDate: ${printingReceipt.dateKey}\nPaid: BDT ${printingReceipt.paidAmount}. JazakAllah Khair.`;
        const receiptWaUrl = buildWhatsAppReminderUrl(
          printingReceipt.student.guardianPhone,
          receiptShareText
        );
        const receiptSmsUrl = buildSmsReminderUrl(
          printingReceipt.student.guardianPhone,
          receiptShareText
        );
        return (
          <div
            className="print-modal-backdrop fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-start sm:items-center justify-center p-2 sm:p-4 pt-safe overflow-y-auto"
            role="dialog"
            aria-modal="true"
          >
            <div
              ref={receiptSheetRef}
              className="print-modal-sheet animate-modal-pop bg-white border border-slate-200 rounded-2xl w-full max-w-2xl max-h-[94dvh] flex flex-col overflow-hidden shadow-2xl my-auto"
            >
              <div className="no-print sticky top-0 z-20 px-3 sm:px-5 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <button
                    type="button"
                    onClick={() => setPrintingReceipt(null)}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'পেছনে' : 'Back'}</span>
                  </button>
                  <span className="text-xs font-bold text-[#092C44] truncate">
                    {lang === 'bn' ? 'অফিসিয়াল টাকার রসিদ' : 'Official Money Receipt'}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  {receiptWaUrl && (
                    <a
                      href={receiptWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38]"
                      title="WhatsApp"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {receiptSmsUrl && (
                    <a
                      href={receiptSmsUrl}
                      className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-bold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100"
                      title="SMS"
                    >
                      SMS
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(receiptShareText).catch(() => undefined);
                      onNotify?.(lang === 'bn' ? 'রসিদের তথ্য কপি হয়েছে' : 'Receipt details copied');
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-100 cursor-pointer"
                    title={lang === 'bn' ? 'রসিদ কপি' : 'Copy receipt'}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'কপি' : 'Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      void exportPrintablePdfFile(
                        receiptSheetRef.current,
                        `Receipt_${printingReceipt.receiptNo}_${printingReceipt.student.nameBn}`,
                        lang,
                        onNotify
                      )
                    }
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] border border-[#136F46] rounded-lg hover:bg-[#0f5838] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'PDF ডাউনলোড' : 'Download PDF'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPrintingReceipt(null)}
                    className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-200 cursor-pointer"
                    aria-label="Close"
                  >
                    <X className="w-4 h-4" />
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
                      className="w-12 h-12 object-contain shrink-0"
                    />
                    <div>
                      <h2 className="font-display text-lg font-bold text-[#092C44]">
                        {madrasaName}
                      </h2>
                      <p className="text-xs font-semibold text-[#136F46]">
                        {lang === 'bn'
                          ? 'অফিসিয়াল বেতন ও ফি আদায় রসিদ'
                          : 'Official Tuition & Fee Receipt'}
                      </p>
                    </div>
                  </div>
                  <div className="sm:text-right space-y-0.5 font-mono-tabular">
                    <p className="text-xs font-bold text-[#092C44]">
                      {lang === 'bn' ? 'রসিদ নং:' : 'Receipt #'} {printingReceipt.receiptNo}
                    </p>
                    <p className="text-xs text-slate-600">{cal.gregorian.fullBn}</p>
                    <p className="text-xs text-[#136F46]">{cal.hijri.fullBn}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-[#F6F8FA] border border-slate-200 rounded-xl p-4">
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'শিক্ষার্থীর নাম:' : 'Student:'} </span>
                    <span className="font-bold text-slate-900">
                      {printingReceipt.student.nameBn}
                      {printingReceipt.student.nameEn ? ` (${printingReceipt.student.nameEn})` : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'শ্রেণি ও রোল:' : 'Class & Roll:'} </span>
                    <span className="font-bold text-[#092C44]">
                      {printingReceipt.cls
                        ? lang === 'bn'
                          ? printingReceipt.cls.nameBn
                          : printingReceipt.cls.nameEn
                        : printingReceipt.student.classId}{' '}
                      · {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                      {formatNumber(printingReceipt.student.classRoll ?? '-', lang)}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'অভিভাবক:' : 'Guardian:'} </span>
                    <span className="font-semibold text-slate-800">
                      {printingReceipt.student.guardianName}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500">{lang === 'bn' ? 'মোবাইল:' : 'Mobile:'} </span>
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {printingReceipt.student.guardianPhone}
                    </span>
                  </div>
                </div>

                <div className="overflow-x-auto">
                <table className="w-full text-[11px] sm:text-xs text-left border-collapse border border-slate-200 table-fixed">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      <th className="py-2.5 px-3 border-r border-slate-200">
                        {lang === 'bn' ? 'আদায়ের খাত (কী বাবদ)' : 'Fee Head'}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200">
                        {lang === 'bn' ? 'মাস / সময়কাল ও বিবরণ' : 'Month / Period & Notes'}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-right">
                        {lang === 'bn' ? 'নির্ধারিত ফি' : 'Payable'}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {lang === 'bn' ? 'অত্র রসিদে আদায়' : 'Paid Now'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200">
                      <td className="py-3 px-3 border-r border-slate-200 align-top">
                        <p className="font-bold text-[#092C44]">
                          {lang === 'bn'
                            ? printingReceipt.feeTypeLabelBn
                            : printingReceipt.feeTypeLabelEn}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {lang === 'bn' ? 'মাধ্যম:' : 'Method:'}{' '}
                          {getPaymentMethodLabel(printingReceipt.paymentMethod, lang)}
                        </p>
                      </td>
                      <td className="py-3 px-3 border-r border-slate-200 align-top">
                        <p className="font-semibold text-slate-900">
                          {lang === 'bn'
                            ? printingReceipt.periodLabelBn
                            : printingReceipt.periodLabelEn}
                        </p>
                        {printingReceipt.siblingBadge && (
                          <span className="mt-1 inline-block px-1.5 py-0.5 bg-emerald-50 text-[#136F46] border border-emerald-200 rounded text-xs font-bold">
                            {printingReceipt.siblingBadge}
                          </span>
                        )}
                        {printingReceipt.notes && (
                          <p className="text-xs text-slate-500 mt-0.5">{printingReceipt.notes}</p>
                        )}
                      </td>
                      <td className="py-3 px-3 border-r border-slate-200 text-right font-mono-tabular text-slate-700 align-top">
                        ৳ {formatNumber(printingReceipt.expectedAmount, lang)}
                        {typeof printingReceipt.baseAmount === 'number' &&
                          printingReceipt.expectedAmount < printingReceipt.baseAmount && (
                            <span className="block text-xs line-through text-slate-400">
                              ৳ {formatNumber(printingReceipt.baseAmount, lang)}
                            </span>
                          )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#136F46] text-sm align-top">
                        ৳ {formatNumber(printingReceipt.paidAmount, lang)}
                      </td>
                    </tr>
                  </tbody>
                </table>
                </div>

                <div className="bg-[#F6F8FA] border border-slate-200 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-slate-500">
                      {lang === 'bn' ? 'কথায়:' : 'In Words:'}{' '}
                    </span>
                    <span className="font-bold text-[#092C44]">
                      {lang === 'bn'
                        ? numberToBengaliWords(printingReceipt.paidAmount)
                        : numberToEnglishWords(printingReceipt.paidAmount)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-3.5 font-semibold">
                  <span>
                    {lang === 'bn' ? 'নির্বাচিত মেয়াদে মোট আদায়:' : 'Total Paid for Period:'}{' '}
                    <span className="font-mono-tabular text-[#136F46]">
                      ৳ {formatNumber(printingReceipt.totalPaidForPeriod, lang)}
                    </span>
                  </span>
                  <span>
                    {lang === 'bn' ? 'অবশিষ্ট বকেয়া:' : 'Remaining Due:'}{' '}
                    <span
                      className={`font-mono-tabular ${
                        remainingDue > 0 ? 'text-red-700' : 'text-[#136F46]'
                      }`}
                    >
                      ৳ {formatNumber(remainingDue, lang)}
                    </span>
                  </span>
                </div>

                <div className="pt-10 flex items-center justify-between gap-6 text-xs text-slate-600">
                  <div className="border-t border-slate-400 pt-1.5 px-4">
                    {lang === 'bn' ? 'অভিভাবকের স্বাক্ষর' : 'Guardian Signature'}
                  </div>
                  <div className="border-t border-slate-400 pt-1.5 px-4 text-right">
                    {lang === 'bn' ? 'আদায়কারীর স্বাক্ষর ও অফিসিয়াল সিল' : 'Collector Signature & Seal'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {reversalDialog && collectingStudent && (() => {
        const { payment, kind, amountText, reason, error } = reversalDialog;
        const label = kind === 'void' ? 'বাতিল' : kind === 'refund' ? 'ফেরত' : 'মওকুফ';
        const labelEn = kind === 'void' ? 'Void' : kind === 'refund' ? 'Refund' : 'Waiver';
        const maxAmt = Math.max(0, Math.abs(payment.paidAmount || 0));
        const submitReversal = async (e: React.FormEvent) => {
          e.preventDefault();
          const check = validatePositiveAmount(amountText, lang, kind !== 'waiver' && maxAmt > 0 ? maxAmt : undefined);
          if (!check.valid || !check.amount) {
            setReversalDialog((prev) =>
              prev
                ? {
                    ...prev,
                    error:
                      lang === 'bn' && check.amount === undefined && maxAmt > 0 && kind !== 'waiver' && check.error?.includes('সর্বোচ্চ')
                        ? `${label} সর্বোচ্চ ৳${formatNumber(maxAmt, 'bn')} পর্যন্ত করা যাবে।`
                        : check.error || (lang === 'bn' ? 'সঠিক পরিমাণ লিখুন (০-এর বেশি)।' : 'Enter a valid amount above 0.'),
                  }
                : null
            );
            return;
          }
          const parsedAmt = check.amount;
          if (reason.trim().length < 3) {
            setReversalDialog((prev) =>
              prev
                ? {
                    ...prev,
                    error:
                      lang === 'bn'
                        ? `${label}-এর অফিসিয়াল কারণ লিখুন (কমপক্ষে ৩ অক্ষর)।`
                        : 'Please enter an official reason (at least 3 characters).',
                  }
                : null
            );
            return;
          }
          setDeletingPayId(payment.id);
          setReversalDialog((prev) => (prev ? { ...prev, error: null } : null));
          try {
            await onReverseFeePayment(payment, kind, parsedAmt, reason.trim(), collectingStudent.nameBn);
            onNotify?.(
              lang === 'bn'
                ? `${label}-এর সমন্বয় রসিদ তৈরি হয়েছে; মূল রসিদ সংরক্ষিত রয়েছে।`
                : `${labelEn} adjustment receipt saved; original receipt preserved.`
            );
            setReversalDialog(null);
          } catch (err) {
            setReversalDialog((prev) =>
              prev ? { ...prev, error: err instanceof Error ? err.message : lang === 'bn' ? 'সংরক্ষণ করা যায়নি' : 'Could not save' } : null
            );
          } finally {
            setDeletingPayId(null);
          }
        };
        return (
          <div
            className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-[1px]"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fee-reversal-title"
            onClick={() => {
              if (!deletingPayId) setReversalDialog(null);
            }}
          >
            <form
              onSubmit={submitReversal}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-white border border-slate-200 rounded-2xl shadow-2xl p-5 space-y-4"
            >
              <div>
                <h3 id="fee-reversal-title" className="text-base font-bold text-slate-900">
                  {lang === 'bn' ? `${label}-এর সমন্বয় রসিদ` : `${labelEn} Adjustment Receipt`}
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  {lang === 'bn'
                    ? `${collectingStudent.nameBn} · মূল রসিদ সংরক্ষিত থাকবে (সর্বোচ্চ ৳${formatNumber(maxAmt, 'bn')})।`
                    : `${collectingStudent.nameEn || collectingStudent.nameBn} · Original receipt stays preserved (max ৳${maxAmt}).`}
                </p>
              </div>
              <label className="block text-xs font-semibold text-slate-700 space-y-1">
                <span>{lang === 'bn' ? `${label}-এর পরিমাণ (৳)*` : `${labelEn} Amount (৳)*`}</span>
                <input
                  type="text"
                  inputMode="numeric"
                  autoFocus
                  required
                  value={amountText}
                  onChange={(e) =>
                    setReversalDialog((prev) => (prev ? { ...prev, amountText: e.target.value } : null))
                  }
                  className="w-full min-h-[44px] px-3 py-2 text-base font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg"
                />
              </label>
              <label className="block text-xs font-semibold text-slate-700 space-y-1">
                <span>{lang === 'bn' ? `${label}-এর অফিসিয়াল কারণ*` : `Official Reason for ${labelEn}*`}</span>
                <input
                  type="text"
                  required
                  value={reason}
                  onChange={(e) =>
                    setReversalDialog((prev) => (prev ? { ...prev, reason: e.target.value } : null))
                  }
                  placeholder={lang === 'bn' ? 'যেমন: ডুপ্লিকেট এন্ট্রি / অভিভাবকের অনুরোধ' : 'e.g. Duplicate entry / guardian request'}
                  className="w-full min-h-[44px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </label>
              {error && (
                <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
                  {error}
                </p>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={Boolean(deletingPayId)}
                  onClick={() => setReversalDialog(null)}
                  className="min-h-[42px] px-4 py-2 text-sm font-semibold text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 cursor-pointer"
                >
                  {lang === 'bn' ? 'বাতিল' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={Boolean(deletingPayId)}
                  className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-red-700 rounded-lg hover:bg-red-800 disabled:opacity-60 cursor-pointer"
                >
                  {deletingPayId
                    ? lang === 'bn' ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'
                    : lang === 'bn' ? `${label} নিশ্চিত করুন` : `Confirm ${labelEn}`}
                </button>
              </div>
            </form>
          </div>
        );
      })()}
    </div>
  );
}
