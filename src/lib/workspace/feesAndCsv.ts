// এই ফাইলটি ফি আদায়/রসিদ ট্রানজ্যাকশন, ফি বাতিল/ফেরত/মওকুফ এবং নিরাপদ CSV এক্সপোর্টের কাজ করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { getDualCalendarSnapshot } from '../calendar';
import { sanitizeCsvCell } from '../security';
import { downloadTextFile } from '../printDocument';
import { isOfflineNetworkError } from './examResultHelpers';
import {
  fsGetDoc,
  fsRunTransaction,
  generateCleanId,
  recordUsageReads,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type {
  AcademicClass,
  DocumentType,
  FeeEntryType,
  FeePayment,
  FeePaymentPayload,
  FeePaymentResult,
  LangMode,
  StudentAdmission,
} from '../../types/madrasa';

export async function saveFeePayment(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  payload: FeePaymentPayload,
  studentName: string
): Promise<FeePaymentResult> {
  const path = `workspaces/${workspaceId}/feePayments`;
  const rawKey = sanitizeText(payload.idempotencyKey || '', 80).replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanKey = rawKey.length >= 8 ? rawKey : generateCleanId('fp').slice(0, 64);
  const paymentId = `pay_${cleanKey}`;
  const payRef = doc(db, path, paymentId);
  const counterRef = doc(db, 'workspaces', workspaceId, 'counters', 'feeReceipt');
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const cleanActor = sanitizeText(actorName || 'অফিস', 120);
  const safeFeeType =
    payload.feeType === 'monthly' || payload.feeType === 'exam' || payload.feeType === 'admission'
      ? payload.feeType
      : 'admission';
  const currentUid = auth.currentUser?.uid || '';

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      id: paymentId,
      receiptNo: 'OFFLINE-PENDING',
      duplicate: false,
      queued: true,
    };
  }

  try {
    const existing = await fsGetDoc(payRef).catch(() => null);
    if (existing?.exists()) {
      const data = existing.data() as Partial<FeePayment>;
      return {
        id: paymentId,
        receiptNo: data.receiptNo || paymentId,
        duplicate: true,
      };
    }

    const txOut = await fsRunTransaction(db, async (tx) => {
      const snap = await tx.get(payRef);
      const cSnap = await tx.get(counterRef);
      recordUsageReads(2);
      if (snap.exists()) {
        const data = snap.data() as Partial<FeePayment>;
        return {
          id: paymentId,
          receiptNo: data.receiptNo || paymentId,
          duplicate: true,
        };
      }
      const existingNext = cSnap.exists()
        ? Math.max(1, Number(cSnap.data()?.nextReceiptNumber ?? cSnap.data()?.nextNumber) || 1)
        : 1;
      const receiptNumber = cSnap.exists() ? existingNext + 1 : 1;
      const year = cal.dateKey.slice(0, 4);
      const receiptNo = `AN-${year}-${String(receiptNumber).padStart(5, '0')}`;
      if (!cSnap.exists()) {
        tx.set(counterRef, {
          nextReceiptNumber: 1,
          updatedByUid: currentUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(counterRef, {
          nextReceiptNumber: receiptNumber,
          updatedByUid: currentUid,
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(payRef, {
        entryType: (payload.entryType || 'payment') as FeeEntryType,
        studentId: sanitizeText(payload.studentId, 128),
        classId: sanitizeText(payload.classId, 64),
        feeType: safeFeeType,
        periodKey: sanitizeText(payload.periodKey, 64),
        periodLabelBn: sanitizeText(payload.periodLabelBn, 120),
        periodLabelEn: sanitizeText(payload.periodLabelEn || payload.periodLabelBn, 120),
        expectedAmount: Math.max(0, Math.round(Number(payload.expectedAmount) || 0)),
        baseAmount: Math.max(0, Math.round(Number(payload.baseAmount ?? payload.expectedAmount) || 0)),
        discountAmount: Math.max(0, Math.round(Number(payload.discountAmount) || 0)),
        waiverAmount: Math.max(0, Math.round(Number(payload.waiverAmount) || 0)),
        paidAmount: Math.round(Number(payload.paidAmount) || 0),
        receiptNo,
        receiptNumber,
        paymentMethod: payload.paymentMethod || 'cash',
        receivedByUid: currentUid,
        idempotencyKey: cleanKey,
        originalPaymentId: '',
        reason: '',
        dateKey: sanitizeText(payload.dateKey || cal.dateKey, 20),
        hijriDateLabel: cal.hijri.fullBn,
        collectedBy: cleanActor,
        notes: sanitizeText(payload.notes || '', 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recordUsageWrites(2);
      return { id: paymentId, receiptNo, duplicate: false };
    });

    if (!txOut.duplicate) {
      void logWorkspaceActivity(workspaceId, {
        moduleKey: 'fees',
        locationBn: 'ফি আদায় ও রসিদ',
        locationEn: 'Fee Collection',
        actionType: 'fee',
        classId: payload.classId,
        targetId: paymentId,
        targetLabel: studentName,
        summaryBn: `${studentName} (${payload.periodLabelBn}): ৳${payload.paidAmount} আদায়, রসিদ ${txOut.receiptNo}`,
        summaryEn: `Collected BDT ${payload.paidAmount} from ${studentName} (${txOut.receiptNo})`,
        scope: 'office',
        actorName: cleanActor,
        hijriOffsetDays,
      });
    }
    return txOut;
  } catch (err) {
    if (isOfflineNetworkError(err)) {
      return {
        id: paymentId,
        receiptNo: 'OFFLINE-PENDING',
        duplicate: false,
        queued: true,
      };
    }
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function reverseFeePayment(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  original: FeePayment,
  entryType: Extract<FeeEntryType, 'void' | 'refund' | 'waiver'>,
  amount: number,
  reason: string,
  studentName: string
): Promise<string> {
  const path = `workspaces/${workspaceId}/feePayments`;
  const idempotencyKey = generateCleanId('rev').slice(0, 64);
  const id = `pay_${idempotencyKey}`;
  const payRef = doc(db, path, id);
  const counterRef = doc(db, 'workspaces', workspaceId, 'counters', 'feeReceipt');
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const cleanAmount = Math.max(0, Math.round(Number(amount) || 0));
  const cleanReason = sanitizeText(reason || 'অ্যাডমিন সমন্বয়', 300);
  if (cleanAmount <= 0) throw new Error('সঠিক টাকার পরিমাণ দিন।');
  if (cleanReason.length < 3) throw new Error('সমন্বয়ের কারণ কমপক্ষে ৩ অক্ষরে লিখুন।');
  const safeFeeType =
    original.feeType === 'monthly' || original.feeType === 'exam' || original.feeType === 'admission'
      ? original.feeType
      : 'admission';
  const currentUid = auth.currentUser?.uid || '';

  try {
    await fsRunTransaction(db, async (tx) => {
      const cSnap = await tx.get(counterRef);
      recordUsageReads(1);
      const existingNext = cSnap.exists()
        ? Math.max(1, Number(cSnap.data()?.nextReceiptNumber ?? cSnap.data()?.nextNumber) || 1)
        : 1;
      const receiptNumber = cSnap.exists() ? existingNext + 1 : 1;
      const year = cal.dateKey.slice(0, 4);
      const receiptNo = `AN-${year}-${String(receiptNumber).padStart(5, '0')}`;
      if (!cSnap.exists()) {
        tx.set(counterRef, {
          nextReceiptNumber: 1,
          updatedByUid: currentUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(counterRef, {
          nextReceiptNumber: receiptNumber,
          updatedByUid: currentUid,
          updatedAt: serverTimestamp(),
        });
      }
      tx.set(payRef, {
        entryType,
        studentId: original.studentId,
        classId: original.classId,
        feeType: safeFeeType,
        periodKey: original.periodKey,
        periodLabelBn: original.periodLabelBn,
        periodLabelEn: original.periodLabelEn || original.periodLabelBn,
        expectedAmount: original.expectedAmount,
        baseAmount: original.baseAmount ?? original.expectedAmount,
        discountAmount: 0,
        waiverAmount: entryType === 'waiver' ? cleanAmount : 0,
        paidAmount: entryType === 'waiver' ? 0 : -cleanAmount,
        receiptNo,
        receiptNumber,
        paymentMethod: original.paymentMethod || 'cash',
        receivedByUid: currentUid,
        idempotencyKey,
        originalPaymentId: original.id,
        reason: cleanReason,
        dateKey: cal.dateKey,
        hijriDateLabel: cal.hijri.fullBn,
        collectedBy: sanitizeText(actorName || 'অ্যাডমিন', 120),
        notes: cleanReason,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      recordUsageWrites(2);
    });

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'fees',
      locationBn: entryType === 'waiver' ? 'ফি মওকুফ/ছাড়' : 'ফি বাতিল/ফেরত',
      locationEn: `Fee ${entryType}`,
      actionType: 'fee',
      classId: original.classId,
      targetId: id,
      targetLabel: studentName,
      summaryBn: `${studentName} (${original.periodLabelBn}): ${entryType} ৳${cleanAmount} — ${cleanReason}`,
      summaryEn: `Fee ${entryType} ${cleanAmount} for ${studentName}`,
      scope: 'office',
      actorName,
      hijriOffsetDays,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export function exportStudentsCsv(
  students: StudentAdmission[],
  classes: AcademicClass[],
  docTypesOrLang: DocumentType[] | LangMode = 'bn',
  langOrNotify?: LangMode | ((msg: string) => void),
  maybeOnNotify?: (msg: string) => void
): void {
  const lang: LangMode =
    typeof docTypesOrLang === 'string'
      ? docTypesOrLang
      : typeof langOrNotify === 'string'
        ? langOrNotify
        : 'bn';
  const onNotify =
    typeof langOrNotify === 'function' ? langOrNotify : maybeOnNotify;
  const classMap = new Map(classes.map((c) => [c.id, lang === 'bn' ? c.nameBn : c.nameEn]));
  const headers = [
    'AdmissionNo',
    'Class',
    'Roll',
    'Section',
    'NameBn',
    'NameEn',
    'FatherName',
    'MotherName',
    'GuardianName',
    'GuardianPhone',
    'DocStatus',
    'Status',
  ];
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const s of students) {
    lines.push(
      [
        s.admissionNo,
        classMap.get(s.classId) || s.classId,
        s.classRoll,
        s.section,
        s.nameBn,
        s.nameEn,
        s.fatherName,
        s.motherName,
        s.guardianName,
        s.guardianPhone,
        s.docStatus,
        s.enrollmentStatus || 'active',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  downloadTextFile({
    content: lines.join('\r\n'),
    filename: `annahda-students-${new Date().toISOString().slice(0, 10)}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    lang,
    onNotify,
    prependUtf8Bom: true,
    successMessageBn: 'শিক্ষার্থী তালিকা CSV ডাউনলোড হয়েছে',
    successMessageEn: 'Students CSV downloaded',
  });
}

export function exportFeePaymentsCsv(
  payments: FeePayment[],
  students: StudentAdmission[],
  classes: AcademicClass[],
  lang: LangMode = 'bn',
  onNotify?: (msg: string) => void
): void {
  const stuMap = new Map(students.map((s) => [s.id, s]));
  const clsMap = new Map(classes.map((c) => [c.id, lang === 'bn' ? c.nameBn : c.nameEn]));
  const headers = [
    'ReceiptNo',
    'Date',
    'StudentName',
    'Roll',
    'Class',
    'FeePeriod',
    'EntryType',
    'Method',
    'ExpectedAmount',
    'PaidAmount',
    'WaiverAmount',
    'CollectedBy',
    'Notes',
  ];
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const p of payments) {
    const stu = stuMap.get(p.studentId);
    lines.push(
      [
        p.receiptNo,
        p.dateKey,
        stu?.nameBn || p.studentId,
        stu?.classRoll ?? '',
        clsMap.get(p.classId) || p.classId,
        p.periodLabelBn,
        p.entryType || 'payment',
        p.paymentMethod || 'cash',
        p.expectedAmount,
        p.paidAmount,
        p.waiverAmount || 0,
        p.collectedBy,
        p.notes || '',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  downloadTextFile({
    content: lines.join('\r\n'),
    filename: `annahda-fees-${new Date().toISOString().slice(0, 10)}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    lang,
    onNotify,
    prependUtf8Bom: true,
    successMessageBn: 'ফি আদায়ের হিসাব CSV ডাউনলোড হয়েছে',
    successMessageEn: 'Fee ledger CSV downloaded',
  });
}
