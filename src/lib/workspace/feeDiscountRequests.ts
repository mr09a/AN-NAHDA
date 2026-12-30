// এই ফাইলটি ফি ছাড়/মওকুফ অনুমোদন আবেদনের (feeDiscountRequests) লাইভ তালিকা, জমা, অনুমোদন ও বাতিল পরিচালনা করে।
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getDualCalendarSnapshot } from '../calendar';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import {
  fsRunTransaction,
  fsSetDoc,
  fsUpdateDoc,
  generateCleanId,
  recordUsageReads,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import type {
  FeeDiscountRequest,
  FeeDiscountRequestPayload,
} from '../../types/madrasa';

export function subscribeFeeDiscountRequests(
  workspaceId: string,
  onChange: (rows: FeeDiscountRequest[]) => void,
  onError?: (err: unknown) => void
): Unsubscribe {
  const path = `workspaces/${workspaceId}/feeDiscountRequests`;
  const q = query(
    collection(db, path),
    orderBy('createdAt', 'desc'),
    limit(100)
  );
  return onSnapshot(
    q,
    (snap) => {
      recordUsageReads(Math.max(1, snap.docs.length));
      const rows: FeeDiscountRequest[] = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<FeeDiscountRequest, 'id'>),
      }));
      onChange(rows);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, path);
      onError?.(err);
    }
  );
}

export async function submitFeeDiscountRequest(
  workspaceId: string,
  payload: FeeDiscountRequestPayload,
  hijriOffsetDays = 0
): Promise<string> {
  const id = generateCleanId('fdr');
  const path = `workspaces/${workspaceId}/feeDiscountRequests/${id}`;
  const cleanDiscount = Math.max(1, Math.min(200000, Math.round(Number(payload.requestedDiscount) || 0)));
  const cleanBase = Math.max(0, Math.min(200000, Math.round(Number(payload.baseAmount) || 0)));
  const cleanReason = sanitizeText(payload.reason, 400);
  if (cleanReason.length < 3) {
    throw new Error('ছাড়/মওকুফের কারণ কমপক্ষে ৩ অক্ষরে লিখুন।');
  }
  const ref = doc(db, 'workspaces', workspaceId, 'feeDiscountRequests', id);
  try {
    await fsSetDoc(ref, {
      studentId: sanitizeText(payload.studentId, 128),
      studentName: sanitizeText(payload.studentName, 120) || 'শিক্ষার্থী',
      classId: sanitizeText(payload.classId, 64),
      feeType: payload.feeType,
      periodKey: sanitizeText(payload.periodKey, 64),
      periodLabelBn: sanitizeText(payload.periodLabelBn, 120),
      periodLabelEn: sanitizeText(payload.periodLabelEn || payload.periodLabelBn, 120),
      baseAmount: cleanBase,
      requestedDiscount: cleanDiscount,
      reason: cleanReason,
      requestedByUid: sanitizeText(payload.requestedByUid, 128),
      requestedByName: sanitizeText(payload.requestedByName, 120) || 'স্টাফ',
      requestedByRole: sanitizeText(payload.requestedByRole, 40) || 'moderator',
      status: 'pending',
      reviewedByUid: '',
      reviewedByName: '',
      reviewNote: '',
      approvedPaymentId: '',
      reviewedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    recordUsageWrites(1);

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'fees',
      locationBn: 'ফি ছাড় আবেদন',
      locationEn: 'Fee Discount Request',
      actionType: 'approval',
      classId: payload.classId,
      targetId: id,
      targetLabel: sanitizeText(payload.studentName, 120),
      summaryBn: `${payload.studentName} (${payload.periodLabelBn}): ৳${cleanDiscount} ছাড়ের আবেদন — ${cleanReason}`,
      summaryEn: `Requested BDT ${cleanDiscount} waiver for ${payload.studentName}`,
      scope: 'office',
      actorName: payload.requestedByName,
      hijriOffsetDays,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function approveFeeDiscountRequest(
  workspaceId: string,
  req: FeeDiscountRequest,
  reviewerUid: string,
  reviewerName: string,
  reviewNote: string,
  hijriOffsetDays = 0
): Promise<string> {
  const cleanNote = sanitizeText(reviewNote || '', 300);
  const cleanReviewerName = sanitizeText(reviewerName, 120) || 'অ্যাডমিন';
  const idempotencyKey = `fdr_${req.id.replace(/[^a-zA-Z0-9_-]/g, '')}`.slice(0, 64);
  const paymentId = `pay_${idempotencyKey}`;
  const reqRef = doc(db, 'workspaces', workspaceId, 'feeDiscountRequests', req.id);
  const payRef = doc(db, 'workspaces', workspaceId, 'feePayments', paymentId);
  const counterRef = doc(db, 'workspaces', workspaceId, 'counters', 'feeReceipt');
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const path = `workspaces/${workspaceId}/feeDiscountRequests/${req.id}`;

  try {
    await fsRunTransaction(db, async (tx) => {
      const reqSnap = await tx.get(reqRef);
      const counterSnap = await tx.get(counterRef);
      recordUsageReads(2);
      if (!reqSnap.exists()) {
        throw new Error('আবেদনটি পাওয়া যায়নি।');
      }
      const existingData = reqSnap.data() as FeeDiscountRequest;
      if (existingData.status !== 'pending') {
        throw new Error('এই আবেদনটি ইতিমধ্যে নিষ্পত্তি হয়ে গেছে।');
      }

      const existingNext = counterSnap.exists()
        ? Number(counterSnap.data()?.nextReceiptNumber ?? counterSnap.data()?.nextNumber) || 1
        : 1;
      const nextReceiptNumber = Math.max(1, existingNext);
      const year = cal.dateKey.slice(0, 4);
      const receiptNo = `AN-${year}-${String(nextReceiptNumber).padStart(5, '0')}`;

      if (!counterSnap.exists()) {
        tx.set(counterRef, {
          nextReceiptNumber: 1,
          updatedByUid: reviewerUid,
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.update(counterRef, {
          nextReceiptNumber: nextReceiptNumber + 1,
          updatedByUid: reviewerUid,
          updatedAt: serverTimestamp(),
        });
      }

      tx.set(payRef, {
        entryType: 'waiver',
        studentId: req.studentId,
        classId: req.classId,
        feeType: req.feeType,
        periodKey: req.periodKey,
        periodLabelBn: req.periodLabelBn,
        periodLabelEn: req.periodLabelEn || req.periodLabelBn,
        expectedAmount: req.baseAmount,
        baseAmount: req.baseAmount,
        discountAmount: 0,
        waiverAmount: req.requestedDiscount,
        paidAmount: 0,
        receiptNo,
        receiptNumber: counterSnap.exists() ? nextReceiptNumber + 1 : 1,
        paymentMethod: 'other',
        receivedByUid: reviewerUid,
        idempotencyKey,
        originalPaymentId: '',
        reason: sanitizeText(
          cleanNote ? `${req.reason} (${cleanNote})` : req.reason,
          300
        ),
        dateKey: cal.dateKey,
        hijriDateLabel: cal.hijri.fullBn,
        collectedBy: cleanReviewerName,
        notes: sanitizeText(`অনুমোদিত ফি ছাড় আবেদন (${req.requestedByName})`, 300),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      tx.update(reqRef, {
        status: 'approved',
        reviewedByUid: reviewerUid,
        reviewedByName: cleanReviewerName,
        reviewNote: cleanNote,
        approvedPaymentId: paymentId,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    });
    recordUsageWrites(3);

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'fees',
      locationBn: 'ফি ছাড় অনুমোদন',
      locationEn: 'Fee Discount Approved',
      actionType: 'approval',
      classId: req.classId,
      targetId: req.id,
      targetLabel: req.studentName,
      summaryBn: `${req.studentName} (${req.periodLabelBn}): ৳${req.requestedDiscount} ছাড় অনুমোদিত`,
      summaryEn: `Approved BDT ${req.requestedDiscount} waiver for ${req.studentName}`,
      scope: 'office',
      actorName: cleanReviewerName,
      hijriOffsetDays,
    });
    return paymentId;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function rejectFeeDiscountRequest(
  workspaceId: string,
  req: FeeDiscountRequest,
  reviewerUid: string,
  reviewerName: string,
  reviewNote: string,
  hijriOffsetDays = 0
): Promise<void> {
  const path = `workspaces/${workspaceId}/feeDiscountRequests/${req.id}`;
  const cleanNote = sanitizeText(reviewNote || '', 300);
  const cleanReviewerName = sanitizeText(reviewerName, 120) || 'অ্যাডমিন';
  try {
    await fsUpdateDoc(doc(db, 'workspaces', workspaceId, 'feeDiscountRequests', req.id), {
      status: 'rejected',
      reviewedByUid: reviewerUid,
      reviewedByName: cleanReviewerName,
      reviewNote: cleanNote,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    recordUsageWrites(1);

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'fees',
      locationBn: 'ফি ছাড় বাতিল',
      locationEn: 'Fee Discount Rejected',
      actionType: 'approval',
      classId: req.classId,
      targetId: req.id,
      targetLabel: req.studentName,
      summaryBn: `${req.studentName} (${req.periodLabelBn}): ৳${req.requestedDiscount} ছাড়ের আবেদন বাতিল`,
      summaryEn: `Rejected BDT ${req.requestedDiscount} waiver for ${req.studentName}`,
      scope: 'office',
      actorName: cleanReviewerName,
      hijriOffsetDays,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}
