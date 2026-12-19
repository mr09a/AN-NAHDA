import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Download,
  Edit3,
  Link2,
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
import { exportPrintableHtmlFile, triggerSmartPrint } from '../lib/printDocument';
import {
  getDualCalendarSnapshot,
  parseDateKeyToLocalNoon,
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
  toLatinDigits,
} from '../lib/i18n';
import { exportFeePaymentsCsv } from '../lib/workspaceService';
import { PosterFeeStructureSection } from './MadrasaInfoSections';
import { feeEntryLabelBn, summarizeFeeLedger } from '../lib/feeLedger';
import type {
  AcademicClass,
  ClassLevel,
  FeePayment,
  FeePaymentPayload,
  FeePaymentResult,
  FeeType,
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
  const [selectedClassId, setSelectedClassId] = useState<string>('all');
  const [feeType, setFeeType] = useState<FeeType>('monthly');
  const currentMonthKey = String(new Date().getMonth() + 1).padStart(2, '0');
  const [monthKey, setMonthKey] = useState<string>(currentMonthKey);
  const [examTermKey, setExamTermKey] = useState<string>('annual');
  const [statusFilter, setStatusFilter] = useState<'all' | 'paid' | 'due' | 'siblings'>('all');
  const [searchText, setSearchText] = useState<string>('');
  const [actionError, setActionError] = useState<string | null>(null);

  const siblingPlan = useMemo(
    () => resolveSiblingFeePlan(students, classes),
    [students, classes]
  );

  // Payment Collection Modal State
  const [collectingStudent, setCollectingStudent] = useState<StudentAdmission | null>(null);
  const [payAmountDraft, setPayAmountDraft] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [waiverDraft, setWaiverDraft] = useState<string>('0');
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [dateDraft, setDateDraft] = useState<string>(() => toLocalDateKey(new Date()));
  const [notesDraft, setNotesDraft] = useState<string>('');
  const [savingPayment, setSavingPayment] = useState<boolean>(false);
  const [deletingPayId, setDeletingPayId] = useState<string | null>(null);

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

  const activePeriod = useMemo(() => {
    const cleanYear = academicYear || String(new Date().getFullYear());
    if (feeType === 'monthly') {
      const m = FEE_MONTH_OPTIONS.find((x) => x.key === monthKey) || FEE_MONTH_OPTIONS[0];
      return {
        periodKey: `${cleanYear}-${m.key}`,
        periodLabelBn: `${m.bn} ${formatNumber(cleanYear, 'bn')}`,
        periodLabelEn: `${m.en} ${cleanYear}`,
      };
    }
    if (feeType === 'exam') {
      const term = EXAM_FEE_TERMS.find((x) => x.key === examTermKey) || EXAM_FEE_TERMS[2];
      return {
        periodKey: `${term.key}-${cleanYear}`,
        periodLabelBn: `${term.bn} ${formatNumber(cleanYear, 'bn')}`,
        periodLabelEn: `${term.en} ${cleanYear}`,
      };
    }
    return {
      periodKey: `admission-${cleanYear}`,
      periodLabelBn: `ভর্তি / সেশন ${formatNumber(cleanYear, 'bn')}`,
      periodLabelEn: `Admission / Session ${cleanYear}`,
    };
  }, [feeType, monthKey, examTermKey, academicYear]);

  const paymentsByStudentForPeriod = useMemo(() => {
    const map = new Map<string, FeePayment[]>();
    for (const p of feePayments) {
      if (p.feeType !== feeType || p.periodKey !== activePeriod.periodKey) continue;
      const arr = map.get(p.studentId);
      if (arr) arr.push(p);
      else map.set(p.studentId, [p]);
    }
    return map;
  }, [feePayments, feeType, activePeriod.periodKey]);

  const studentFeeRows = useMemo(() => {
    const q = toLatinDigits(searchText).trim().toLowerCase();
    const scopedStudents = students
      .filter((s) => (selectedClassId === 'all' ? true : s.classId === selectedClassId))
      .sort((a, b) => {
        const ordA = classMap.get(a.classId)?.order ?? 99;
        const ordB = classMap.get(b.classId)?.order ?? 99;
        if (ordA !== ordB) return ordA - ordB;
        return (a.classRoll ?? 9999) - (b.classRoll ?? 9999);
      });

    return scopedStudents
      .map((stu) => {
        const cls = classMap.get(stu.classId);
        const rates = getClassFeeRates(cls);
        const baseAmount =
          feeType === 'monthly'
            ? rates.monthlyFee
            : feeType === 'exam'
              ? rates.examFee
              : rates.admissionFee;
        const siblingInfo = siblingPlan.byStudentId.get(stu.id);
        const expectedAmount = siblingInfo
          ? Math.round(baseAmount * siblingInfo.feeFactor)
          : baseAmount;
        const stuPayments = paymentsByStudentForPeriod.get(stu.id) || [];
        const summary = summarizeFeeLedger(stuPayments, expectedAmount);
        return {
          student: stu,
          cls,
          baseAmount,
          siblingInfo,
          expectedAmount: summary.expectedAmount,
          paidAmount: summary.paidAmount,
          waiverAmount: summary.waiverAmount,
          advanceAmount: summary.advanceAmount,
          dueAmount: summary.dueAmount,
          status: summary.status,
          payments: stuPayments,
        };
      })
      .filter((row) => {
        if (statusFilter === 'paid' && row.status !== 'paid') return false;
        if (statusFilter === 'due' && row.status === 'paid') return false;
        if (statusFilter === 'siblings' && !row.siblingInfo?.isLinked) return false;
        if (!q) return true;
        const haystack = [
          row.student.nameBn,
          row.student.nameEn,
          row.student.fatherName || '',
          row.student.admissionNo,
          String(row.student.classRoll ?? ''),
          row.student.guardianPhone,
          row.student.guardianName,
        ]
          .join(' ')
          .toLowerCase();
        return haystack.includes(q);
      });
  }, [
    students,
    selectedClassId,
    classMap,
    feeType,
    paymentsByStudentForPeriod,
    siblingPlan,
    statusFilter,
    searchText,
  ]);

  const totals = useMemo(() => {
    let expected = 0;
    let collected = 0;
    let due = 0;
    let paidCount = 0;
    let dueCount = 0;
    let advance = 0;
    for (const r of studentFeeRows) {
      expected += r.expectedAmount;
      collected += r.paidAmount;
      due += r.dueAmount;
      advance += r.advanceAmount;
      if (r.status === 'paid') paidCount += 1;
      else dueCount += 1;
    }
    return { expected, collected, due, advance, paidCount, dueCount };
  }, [studentFeeRows]);

  const canModifyClass = (classId: string) =>
    canCollectFees && (!editableClassIds || editableClassIds.includes(classId));

  const openCollectModal = (row: (typeof studentFeeRows)[number]) => {
    if (!canCollectFees) {
      onPromptUnlock();
      return;
    }
    setActionError(null);
    setCollectingStudent(row.student);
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
  };

  const getFeeTypeLabels = (t: FeeType) =>
    t === 'monthly'
      ? { bn: 'মাসিক বেতন', en: 'Monthly Tuition' }
      : t === 'exam'
        ? { bn: 'পরীক্ষা ফি', en: 'Exam Fee' }
        : { bn: 'ভর্তি / সেশন ফি', en: 'Admission / Session Fee' };

  const getStudentExpectedForActiveFee = (stu: StudentAdmission) => {
    const cls = classMap.get(stu.classId);
    const rates = getClassFeeRates(cls);
    const baseAmount =
      feeType === 'monthly'
        ? rates.monthlyFee
        : feeType === 'exam'
          ? rates.examFee
          : rates.admissionFee;
    const siblingInfo = siblingPlan.byStudentId.get(stu.id);
    const expectedAmount = siblingInfo ? Math.round(baseAmount * siblingInfo.feeFactor) : baseAmount;
    const siblingBadge = siblingInfo?.isLinked
      ? siblingInfo.effectiveRole === 'half'
        ? lang === 'bn'
          ? 'সাবলিংক (৫০% হাফ ফি)'
          : 'Sibling (50% Half)'
        : lang === 'bn'
          ? 'সাবলিংক (১০০% মূল ফি)'
          : 'Sibling (100% Full)'
      : undefined;
    return { cls, baseAmount, expectedAmount, siblingInfo, siblingBadge };
  };

  const openReceiptPreview = (
    payment: FeePayment,
    student: StudentAdmission,
    expectedAmount: number,
    totalPaidForPeriod: number,
    baseAmount?: number,
    siblingBadge?: string
  ) => {
    const labels = getFeeTypeLabels(payment.feeType);
    setPrintingReceipt({
      receiptNo: payment.receiptNo || `REC-${payment.dateKey.replace(/-/g, '')}`,
      dateKey: payment.dateKey,
      paidAmount: payment.paidAmount,
      notes: payment.notes || '',
      student,
      cls: classMap.get(student.classId),
      feeTypeLabelBn: labels.bn,
      feeTypeLabelEn: labels.en,
      periodLabelBn: payment.periodLabelBn,
      periodLabelEn: payment.periodLabelEn,
      expectedAmount,
      baseAmount,
      siblingBadge,
      totalPaidForPeriod,
      collectedBy: payment.collectedBy,
    });
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectingStudent) return;
    const { cls, baseAmount, expectedAmount, siblingBadge } =
      getStudentExpectedForActiveFee(collectingStudent);
    const paidAmount = Math.max(0, parseInt(toLatinDigits(payAmountDraft), 10) || 0);
    if (paidAmount <= 0) {
      setActionError(
        lang === 'bn' ? 'অনুগ্রহ করে সঠিক টাকার পরিমাণ লিখুন।' : 'Enter a valid amount greater than 0.'
      );
      return;
    }

    const existingForStudent = paymentsByStudentForPeriod.get(collectingStudent.id) || [];
    const existingSummary = summarizeFeeLedger(existingForStudent, expectedAmount);
    const waiverAmount = Math.max(0, parseInt(toLatinDigits(waiverDraft), 10) || 0);

    setSavingPayment(true);
    setActionError(null);
    try {
      const saved = await onSaveFeePayment(
        {
          studentId: collectingStudent.id,
          classId: collectingStudent.classId,
          feeType,
          periodKey: activePeriod.periodKey,
          periodLabelBn: activePeriod.periodLabelBn,
          periodLabelEn: activePeriod.periodLabelEn,
          expectedAmount: existingSummary.expectedAmount,
          baseAmount,
          discountAmount: Math.max(0, baseAmount - expectedAmount),
          waiverAmount,
          paidAmount,
          paymentMethod,
          idempotencyKey,
          dateKey: dateDraft,
          notes: notesDraft.trim() || (siblingBadge ? siblingBadge : ''),
        },
        collectingStudent.nameBn
      );
      const labels = getFeeTypeLabels(feeType);
      const savedStudent = collectingStudent;
      setCollectingStudent(null);
      setPrintingReceipt({
        receiptNo: saved.receiptNo,
        dateKey: dateDraft,
        paidAmount,
        notes: notesDraft.trim() || (siblingBadge ? siblingBadge : ''),
        student: savedStudent,
        cls,
        feeTypeLabelBn: labels.bn,
        feeTypeLabelEn: labels.en,
        periodLabelBn: activePeriod.periodLabelBn,
        periodLabelEn: activePeriod.periodLabelEn,
        expectedAmount,
        baseAmount,
        siblingBadge,
        totalPaidForPeriod: existingSummary.settledAmount + paidAmount + waiverAmount,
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

  const modalExistingPayments = collectingStudent
    ? paymentsByStudentForPeriod.get(collectingStudent.id) || []
    : [];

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
                  ? 'সন্তানের বেতন, বকেয়া ও অফিসিয়াল রসিদ'
                  : 'Child Tuition, Dues & Official Receipts'
                : lang === 'bn'
                  ? 'শ্রেণিভিত্তিক বেতন কাঠামো ও পরীক্ষা ফি'
                  : 'Class-Wise Tuition & Exam Fees'}
            </span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {readOnlyGuardian
              ? lang === 'bn'
                ? `${madrasaName} · মাসিক বেতন, পরীক্ষা ফি ও পরিশোধিত রসিদ দেখুন ও প্রিন্ট করুন`
                : `${madrasaName} · View and print monthly tuition, exam fees, and payment receipts`
              : lang === 'bn'
                ? `${madrasaName} · প্রতিটি শ্রেণির আলাদা মাসিক বেতন, ভর্তি ফি, পরীক্ষা ফি নির্ধারণ ও আদায়`
                : `${madrasaName} · Per-class monthly tuition, admission & exam fee setup and collection`}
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
              <span>{lang === 'bn' ? 'বেতন কাঠামো সেট' : 'Fee Structure'}</span>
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
                  <option value="all">
                    {lang === 'bn' ? 'সকল শ্রেণি (প্লে–১০ম)' : 'All Classes'}
                  </option>
                  {sortedClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {lang === 'bn' ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {lang === 'bn' ? 'ফি-এর ধরন' : 'Fee Type'}
                </label>
                <select
                  value={feeType}
                  onChange={(e) => setFeeType(e.target.value as FeeType)}
                  className="w-full min-h-[48px] px-3 py-2 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  <option value="monthly">
                    {lang === 'bn' ? 'মাসিক বেতন' : 'Monthly Tuition'}
                  </option>
                  <option value="exam">
                    {lang === 'bn' ? 'পরীক্ষা ফি' : 'Exam Fee'}
                  </option>
                  <option value="admission">
                    {lang === 'bn' ? 'ভর্তি / সেশন ফি' : 'Admission / Session Fee'}
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  {feeType === 'monthly'
                    ? lang === 'bn'
                      ? 'কোন মাস?'
                      : 'Month'
                    : feeType === 'exam'
                      ? lang === 'bn'
                        ? 'কোন পরীক্ষা?'
                        : 'Exam Term'
                      : lang === 'bn'
                        ? 'শিক্ষাবর্ষ'
                        : 'Session'}
                </label>
                {feeType === 'monthly' ? (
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
                ) : feeType === 'exam' ? (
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
                  {lang === 'bn' ? 'অবস্থা ও সাবলিংক ফিল্টার' : 'Status & Sibling Filter'}
                </label>
                <select
                  value={statusFilter}
                  onChange={(e) =>
                    setStatusFilter(e.target.value as 'all' | 'paid' | 'due' | 'siblings')
                  }
                  className="w-full min-h-[48px] px-3 py-2 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                >
                  <option value="all">{lang === 'bn' ? 'সকল শিক্ষার্থী' : 'All Students'}</option>
                  <option value="due">{lang === 'bn' ? 'বকেয়া / আংশিক' : 'Due / Partial'}</option>
                  <option value="paid">{lang === 'bn' ? 'পরিশোধিত' : 'Fully Paid'}</option>
                  <option value="siblings">
                    {lang === 'bn'
                      ? `সাবলিংক পরিবার (${formatNumber(siblingPlan.groups.length, 'bn')} পরিবার)`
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
                      ? `সাবলিংক নিয়ম সক্রিয় (${formatNumber(siblingPlan.groups.length, 'bn')}টি পরিবার): প্রতিটি পরিবারের ১ জন ১০০% মূল ফি এবং সহোদররা ৫০% হাফ ফি পাবে।`
                      : `Sibling Rule Active (${siblingPlan.groups.length} families): 1 Full 100%, other siblings 50% Half fee.`}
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
                      ? 'সবাই দেখুন'
                      : 'Show All'
                    : lang === 'bn'
                      ? 'শুধু সাবলিংক দেখুন'
                      : 'Filter Siblings'}
                </button>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={
                    lang === 'bn'
                      ? 'নাম, রোল বা অভিভাবকের মোবাইল দিয়ে খুঁজুন...'
                      : 'Search by student name, roll, or phone...'
                  }
                  className="w-full min-h-[48px] pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:border-[#092C44]"
                />
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!readOnlyGuardian && (
                  <button
                    type="button"
                    onClick={() => exportFeePaymentsCsv(feePayments, students, classes, lang)}
                    className="min-h-[48px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'CSV ডাউনলোড' : 'Export CSV'}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    triggerSmartPrint({
                      targetElement: feeRegisterRef.current,
                      title: `${madrasaName} - ${activePeriod.periodLabelBn}`,
                      lang,
                      onNotify,
                    })
                  }
                  className="min-h-[48px] inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                </button>
              </div>
            </div>
          </section>

          {/* 3 Summary KPI Cards */}
          <section className={`${printingReceipt ? 'no-print ' : ''}grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4`}>
            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'নির্ধারিত মোট ফি' : 'Total Expected'}
              </p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#092C44]">
                ৳ {formatNumber(totals.expected, lang)}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {lang === 'bn'
                  ? `${activePeriod.periodLabelBn} · ${formatNumber(studentFeeRows.length, 'bn')} জন`
                  : `${activePeriod.periodLabelEn} · ${studentFeeRows.length} students`}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'মোট আদায়' : 'Total Collected'}
              </p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-[#136F46]">
                ৳ {formatNumber(totals.collected, lang)}
              </p>
              <p className="mt-1 text-xs text-[#136F46] font-medium">
                {lang === 'bn'
                  ? `পরিশোধিত: ${formatNumber(totals.paidCount, 'bn')} জন`
                  : `Fully Paid: ${totals.paidCount}`}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5">
              <p className="text-xs font-medium text-slate-500">
                {lang === 'bn' ? 'মোট বকেয়া' : 'Total Remaining Due'}
              </p>
              <p className="mt-1.5 font-mono-tabular text-2xl font-bold text-red-700">
                ৳ {formatNumber(totals.due, lang)}
              </p>
              <p className="mt-1 text-xs text-red-700 font-medium">
                {lang === 'bn'
                  ? `বকেয়া আছে: ${formatNumber(totals.dueCount, 'bn')} জন`
                  : `Pending/Partial: ${totals.dueCount}`}
                {totals.advance > 0 ? ` · অগ্রিম/পরের পর্বে যাবে: ৳${formatNumber(totals.advance, lang)}` : ''}
              </p>
            </div>
          </section>

          {/* Student Fee List */}
          <section
            ref={feeRegisterRef}
            className={`${printingReceipt ? 'no-print ' : ''}bg-white border border-slate-200 rounded-xl overflow-hidden print-clean-container`}
          >
            <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
              <h3 className="font-display text-sm font-bold text-slate-900">
                {lang === 'bn'
                  ? `${activePeriod.periodLabelBn} — শিক্ষার্থী ফি তালিকা (${formatNumber(studentFeeRows.length, 'bn')} জন)`
                  : `${activePeriod.periodLabelEn} — Student Fee Register (${studentFeeRows.length})`}
              </h3>
            </div>

            {studentFeeRows.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500">
                {lang === 'bn'
                  ? 'এই ফিল্টারে কোনো শিক্ষার্থী পাওয়া যায়নি। আগে শিক্ষার্থী ভর্তি বা পূর্ববর্তী রোল যুক্ত করুন।'
                  : 'No students found for this filter.'}
              </div>
            ) : (
              <>
                {/* Mobile Card Layout */}
                <div className="md:hidden divide-y divide-slate-100">
                  {studentFeeRows.map((row) => {
                    const editable = canModifyClass(row.student.classId);
                    const sib = row.siblingInfo;
                    const sibBadgeLabel = sib?.isLinked
                      ? sib.effectiveRole === 'half'
                        ? lang === 'bn'
                          ? 'সাবলিংক · ৫০% হাফ'
                          : 'Sibling · 50%'
                        : lang === 'bn'
                          ? 'সাবলিংক · ১০০% ফুল'
                          : 'Sibling · 100%'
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
                              {sib?.isLinked && (
                                <span
                                  className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-bold ${
                                    sib.effectiveRole === 'half'
                                      ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                      : 'bg-slate-100 text-[#092C44] border border-slate-200'
                                  }`}
                                >
                                  <Link2 className="w-2.5 h-2.5" />
                                  {sib.effectiveRole === 'half' ? '৫০% হাফ' : '১০০% ফুল'}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {lang === 'bn' ? 'রোল' : 'Roll'}{' '}
                              {formatNumber(row.student.classRoll ?? row.student.admissionNo, lang)} ·{' '}
                              {row.cls ? (lang === 'bn' ? row.cls.nameBn : row.cls.nameEn) : row.student.classId}
                            </p>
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
                                  ? 'আংশিক'
                                  : 'Partial'
                                : lang === 'bn'
                                  ? 'বকেয়া'
                                  : 'Due'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2 text-center font-mono-tabular text-xs">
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
                              {lang === 'bn' ? 'জমা' : 'Paid'}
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
                                  sibBadgeLabel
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
                                    ? 'আরও জমা'
                                    : 'Add Pay'
                                  : lang === 'bn'
                                    ? 'ফি জমা নিন'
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
                        <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'নির্ধারিত (৳)' : 'Fee (৳)'}</th>
                        <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'জমা (৳)' : 'Paid (৳)'}</th>
                        <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'বকেয়া (৳)' : 'Due (৳)'}</th>
                        <th className="py-2.5 px-3">{lang === 'bn' ? 'অবস্থা' : 'Status'}</th>
                        <th className="no-print py-2.5 pl-3 pr-6 text-right">{lang === 'bn' ? 'কার্যক্রম' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {studentFeeRows.map((row) => {
                        const editable = canModifyClass(row.student.classId);
                        const sib = row.siblingInfo;
                        const sibBadgeLabel = sib?.isLinked
                          ? sib.effectiveRole === 'half'
                            ? lang === 'bn'
                              ? 'সাবলিংক (৫০% হাফ ফি)'
                              : 'Sibling (50% Half)'
                            : lang === 'bn'
                              ? 'সাবলিংক (১০০% মূল ফি)'
                              : 'Sibling (100% Full)'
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
                                {sib?.isLinked && (
                                  <span
                                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-xs font-bold ${
                                      sib.effectiveRole === 'half'
                                        ? 'bg-emerald-50 text-[#136F46] border border-emerald-200'
                                        : 'bg-slate-100 text-[#092C44] border border-slate-200'
                                    }`}
                                  >
                                    <Link2 className="w-2.5 h-2.5" />
                                    {sib.effectiveRole === 'half' ? 'সাবলিংক ৫০%' : 'সাবলিংক ১০০%'}
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-500">
                                {row.student.fatherName ? `পিতা: ${row.student.fatherName} · ` : `${row.student.guardianName} · `}
                                <span className="font-mono-tabular">{row.student.guardianPhone}</span>
                              </p>
                            </td>
                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                              {row.cls ? (lang === 'bn' ? row.cls.nameBn : row.cls.nameEn) : row.student.classId}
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
                                      ? 'আংশিক জমা'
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
                                        sibBadgeLabel
                                      )
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-[#092C44] bg-white border border-slate-200 rounded-lg hover:bg-slate-50 cursor-pointer"
                                    title={lang === 'bn' ? 'অফিসিয়াল রসিদ প্রিন্ট' : 'Print Receipt'}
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
                                          ? 'আরও জমা'
                                          : 'Pay'
                                        : lang === 'bn'
                                          ? 'ফি জমা নিন'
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
                            <div className="grid grid-cols-3 gap-2 bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-center font-mono-tabular text-xs">
                              <div>
                                <p className="text-xs font-sans text-slate-500">
                                  {lang === 'bn' ? 'মাসিক বেতন' : 'Monthly'}
                                </p>
                                <p className="font-bold text-[#092C44] mt-0.5">
                                  ৳{formatNumber(rates.monthlyFee, lang)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-sans text-slate-500">
                                  {lang === 'bn' ? 'ভর্তি ফি' : 'Admission'}
                                </p>
                                <p className="font-bold text-slate-900 mt-0.5">
                                  ৳{formatNumber(rates.admissionFee, lang)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-sans text-slate-500">
                                  {lang === 'bn' ? 'সেশন ফি' : 'Session Fee'}
                                </p>
                                <p className="font-bold text-slate-900 mt-0.5">
                                  ৳{formatNumber(rates.sessionFee, lang)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-sans text-slate-500">
                                  {lang === 'bn' ? 'উন্নয়ন ফি' : 'Development Fee'}
                                </p>
                                <p className="font-bold text-slate-900 mt-0.5">
                                  ৳{formatNumber(rates.developmentFee, lang)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs font-sans text-slate-500">
                                  {lang === 'bn' ? 'পরীক্ষা ফি' : 'Exam Fee'}
                                </p>
                                <p className="font-bold text-emerald-700 mt-0.5">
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
                                        {savingStructure ? '...' : lang === 'bn' ? 'সেভ' : 'Save'}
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
          getStudentExpectedForActiveFee(collectingStudent);
        const modalSummary = summarizeFeeLedger(modalExistingPayments, expectedAmount);
        const modalTotalPaid = modalSummary.settledAmount;
        const isAlreadyPaidFull = expectedAmount > 0 && modalTotalPaid >= expectedAmount;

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
                    {lang === 'bn' ? 'বেতন / ফি জমা রসিদ' : 'Collect Student Fee'}
                  </h3>
                  <p className="text-xs text-slate-200 truncate">
                    {collectingStudent.nameBn} ·{' '}
                    {lang === 'bn' ? activePeriod.periodLabelBn : activePeriod.periodLabelEn}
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
                {/* Double Payment Guard Banner */}
                {isAlreadyPaidFull && (
                  <div className="bg-amber-50 border border-amber-300 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-950">
                    <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">
                        {lang === 'bn'
                          ? 'সতর্কতা: এই পর্বে পূর্ণ ফি ইতিমধ্যে পরিশোধিত!'
                          : 'Double-Payment Warning: Already Paid!'}
                      </p>
                      <p className="text-xs text-amber-800 mt-0.5">
                        {lang === 'bn'
                          ? `${activePeriod.periodLabelBn}-এর জন্য ৳${formatNumber(modalTotalPaid, 'bn')} ইতিমধ্যে জমা নেওয়া হয়েছে। ভুল করে ডাবল এন্ট্রি এড়াতে নিচের রসিদ দেখে নিশ্চিত হোন।`
                          : `BDT ${modalTotalPaid} is already recorded for ${activePeriod.periodLabelEn}. Verify receipts below before adding another entry.`}
                      </p>
                    </div>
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
                            ? 'সাবলিংক পরিবার (১ জন ফুল · বাকিরা হাফ)'
                            : 'Sibling Family (1 Full · Others 50%)'}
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
                          ? `৫০% হাফ (৳${formatNumber(expectedAmount, 'bn')})`
                          : `১০০% ফুল (৳${formatNumber(expectedAmount, 'bn')})`}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {siblingInfo.siblings.map((sib) => {
                        const sibPayments = paymentsByStudentForPeriod.get(sib.id) || [];
                        const sibPaid = sibPayments.reduce((acc, p) => acc + (p.paidAmount || 0), 0);
                        const isFull = sib.id === siblingInfo.fullPayerId || sib.siblingFeeRole === 'full';
                        return (
                          <span
                            key={sib.id}
                            className="inline-flex items-center gap-1 px-2 py-0.5 bg-white border border-slate-200 rounded text-xs text-slate-700"
                          >
                            <span className="font-semibold">{sib.nameBn}</span>
                            <span className={isFull ? 'text-[#092C44] font-bold' : 'text-[#136F46] font-bold'}>
                              ({isFull ? '১০০%' : '৫০%'})
                            </span>
                            {sibPaid > 0 && (
                              <span className="text-emerald-700 font-mono-tabular">
                                · জমা ৳{formatNumber(sibPaid, lang)}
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
                        {lang === 'bn' ? 'পূর্ববর্তী জমার রসিদসমূহ:' : 'Recorded Payments:'}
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
                              ৳{formatNumber(p.paidAmount, lang)} · {feeEntryLabelBn(p.entryType)} · {p.receiptNo}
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
                                  siblingBadge
                                );
                              }}
                              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-[#092C44] bg-white border border-emerald-200 rounded hover:bg-emerald-100 cursor-pointer"
                              title={lang === 'bn' ? 'রসিদ প্রিন্ট' : 'Print Receipt'}
                            >
                              <Printer className="w-3 h-3" />
                              <span>{lang === 'bn' ? 'প্রিন্ট' : 'Print'}</span>
                            </button>
                            {canAdmin && (!p.entryType || p.entryType === 'payment') && (
                              <>
                                {(['void', 'refund', 'waiver'] as const).map((kind) => (
                                  <button
                                    key={kind}
                                    type="button"
                                    disabled={deletingPayId === p.id}
                                    onClick={async () => {
                                      const label = kind === 'void' ? 'বাতিল' : kind === 'refund' ? 'ফেরত' : 'ছাড়';
                                      const amountText = window.prompt(`${label}ের পরিমাণ (৳)`, String(Math.abs(p.paidAmount)));
                                      if (!amountText) return;
                                      const reason = window.prompt(`${label}ের কারণ লিখুন`);
                                      if (!reason?.trim()) return;
                                      setDeletingPayId(p.id);
                                      try {
                                        await onReverseFeePayment(p, kind, parseInt(amountText, 10) || 0, reason.trim(), collectingStudent.nameBn);
                                        onNotify?.(`${label}ের নতুন রসিদ তৈরি হয়েছে; মূল রসিদ মুছে ফেলা হয়নি।`);
                                      } catch (err) {
                                        setActionError(err instanceof Error ? err.message : 'সংরক্ষণ করা যায়নি');
                                      } finally {
                                        setDeletingPayId(null);
                                      }
                                    }}
                                    className="min-h-[48px] px-2 py-1 text-xs font-bold text-red-700 bg-white border border-red-200 rounded hover:bg-red-50 cursor-pointer"
                                  >
                                    {kind === 'void' ? 'বাতিল' : kind === 'refund' ? 'ফেরত' : 'ছাড়'}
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
                      {lang === 'bn' ? 'জমার পরিমাণ (৳)*' : 'Amount Paid (৳)*'}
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
                      {lang === 'bn' ? 'জমার তারিখ' : 'Payment Date'}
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
                    <label className="block text-xs font-bold text-slate-700 mb-1">টাকা দেওয়ার মাধ্যম</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full min-h-[48px] px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="cash">নগদ</option>
                      <option value="bkash">বিকাশ</option>
                      <option value="nagad">নগদ (Nagad)</option>
                      <option value="bank">ব্যাংক</option>
                      <option value="other">অন্যান্য</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">ছাড়ের পরিমাণ (৳)</label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={waiverDraft}
                      onChange={(e) => setWaiverDraft(e.target.value)}
                      className="w-full min-h-[48px] px-3 py-2 text-sm font-mono-tabular bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                </div>
                <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                  রসিদ নম্বর সিস্টেম নিজে তৈরি করবে। একই জমা দুইবার চাপলেও duplicate রসিদ হবে না।
                </p>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {lang === 'bn' ? 'মন্তব্য / ছাড়ের বিবরণ (ঐচ্ছিক)' : 'Notes / Discount Note (Optional)'}
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={notesDraft}
                    onChange={(e) => setNotesDraft(e.target.value)}
                    placeholder={lang === 'bn' ? 'যেমন: পূর্ণ বেতন আদায় / এতিম ফান্ড ছাড়' : 'e.g. Full tuition received'}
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
                    disabled={savingPayment}
                    className={`flex-1 min-h-[48px] py-2 text-xs font-semibold text-white rounded-xl disabled:opacity-60 cursor-pointer ${
                      isAlreadyPaidFull
                        ? 'bg-amber-700 hover:bg-amber-800'
                        : 'bg-[#092C44] hover:bg-[#0E3D5E]'
                    }`}
                  >
                    {savingPayment
                      ? '...'
                      : isAlreadyPaidFull
                        ? lang === 'bn'
                          ? 'তবুও অতিরিক্ত জমা সেভ করুন'
                          : 'Save Extra Payment'
                        : lang === 'bn'
                          ? 'ফি সংরক্ষণ ও রসিদ'
                          : 'Save & Receipt'}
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
          printingReceipt.expectedAmount - printingReceipt.totalPaidForPeriod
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
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      exportPrintableHtmlFile(
                        receiptSheetRef.current,
                        `Receipt_${printingReceipt.receiptNo}_${printingReceipt.student.nameBn}`,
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
                        targetElement: receiptSheetRef.current,
                        title: `Receipt_${printingReceipt.receiptNo}_${printingReceipt.student.nameBn}`,
                        lang,
                        onNotify,
                      })
                    }
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'প্রিন্ট করুন' : 'Print'}</span>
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
                      src={getAssetUrl('assets/aistudio/favicon_dab5621c.png')}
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

                <table className="w-full text-left border-collapse border border-slate-200">
                  <thead>
                    <tr className="bg-slate-100 border-b border-slate-200 text-xs font-semibold text-slate-700">
                      <th className="py-2.5 px-3 border-r border-slate-200">
                        {lang === 'bn' ? 'বিবরণ ও মেয়াদ' : 'Fee Description & Period'}
                      </th>
                      <th className="py-2.5 px-3 border-r border-slate-200 text-right">
                        {lang === 'bn' ? 'নির্ধারিত ফি' : 'Payable'}
                      </th>
                      <th className="py-2.5 px-3 text-right">
                        {lang === 'bn' ? 'বর্তমান জমা' : 'Paid Now'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-200">
                      <td className="py-3 px-3 border-r border-slate-200">
                        <p className="font-semibold text-slate-900">
                          {lang === 'bn'
                            ? printingReceipt.feeTypeLabelBn
                            : printingReceipt.feeTypeLabelEn}
                          {printingReceipt.siblingBadge && (
                            <span className="ml-2 px-1.5 py-0.5 bg-emerald-50 text-[#136F46] border border-emerald-200 rounded text-xs font-bold">
                              {printingReceipt.siblingBadge}
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {lang === 'bn'
                            ? printingReceipt.periodLabelBn
                            : printingReceipt.periodLabelEn}
                          {printingReceipt.notes ? ` · ${printingReceipt.notes}` : ''}
                        </p>
                      </td>
                      <td className="py-3 px-3 border-r border-slate-200 text-right font-mono-tabular text-slate-700">
                        ৳ {formatNumber(printingReceipt.expectedAmount, lang)}
                        {typeof printingReceipt.baseAmount === 'number' &&
                          printingReceipt.expectedAmount < printingReceipt.baseAmount && (
                            <span className="block text-xs line-through text-slate-400">
                              ৳ {formatNumber(printingReceipt.baseAmount, lang)}
                            </span>
                          )}
                      </td>
                      <td className="py-3 px-3 text-right font-mono-tabular font-bold text-[#136F46] text-sm">
                        ৳ {formatNumber(printingReceipt.paidAmount, lang)}
                      </td>
                    </tr>
                  </tbody>
                </table>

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
                    {lang === 'bn' ? 'এই পর্বে মোট জমা:' : 'Total Paid:'}{' '}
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
                    {lang === 'bn' ? 'অফিস আদায়কারীর স্বাক্ষর ও সিল' : 'Collector Signature & Seal'}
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
