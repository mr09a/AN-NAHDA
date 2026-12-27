// এই ফাইলটি শ্রেণি (classes), ফি কাঠামো ও ডকুমেন্ট টাইপ (docTypes) তৈরি, আপডেট ও মুছে ফেলার কাজ করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  fsDeleteDoc,
  fsSetDoc,
  fsUpdateDoc,
  generateCleanId,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { AcademicClass, ClassLevel, DocumentType } from '../../types/madrasa';

export async function updateClassTargetsAndPrevious(
  workspaceId: string,
  classId: string,
  targetSeats: number,
  previousCount: number
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  try {
    await fsUpdateDoc(doc(db, path), {
      targetSeats: Math.max(0, Math.round(Number(targetSeats) || 0)),
      previousCount: Math.max(0, Math.round(Number(previousCount) || 0)),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'শ্রেণির আসন লক্ষ্যমাত্রা',
      locationEn: 'Class Targets',
      actionType: 'settings',
      classId,
      targetId: classId,
      summaryBn: `শ্রেণি (${classId})-এর আসন লক্ষ্যমাত্রা ${targetSeats} ও পূর্ববর্তী ছাত্র ${previousCount} হালনাগাদ হয়েছে`,
      summaryEn: `Updated targets for class ${classId}`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateClassFeeStructure(
  workspaceId: string,
  classId: string,
  fees: { monthlyFee: number; admissionFee: number; examFee: number }
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  try {
    const monthlyFee = Math.max(0, Math.round(Number(fees.monthlyFee) || 0));
    const admissionFee = Math.max(0, Math.round(Number(fees.admissionFee) || 0));
    const examFee = Math.max(0, Math.round(Number(fees.examFee) || 0));
    await fsUpdateDoc(doc(db, path), {
      monthlyFee,
      admissionFee,
      examFee,
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'fees',
      locationBn: 'শ্রেণিভিত্তিক ফি কাঠামো',
      locationEn: 'Class Fee Structure',
      actionType: 'settings',
      classId,
      targetId: classId,
      summaryBn: `শ্রেণি (${classId}) ফি কাঠামো হালনাগাদ: মাসিক ৳${monthlyFee}, ভর্তি ৳${admissionFee}, পরীক্ষা ৳${examFee}`,
      summaryEn: `Updated fee structure for ${classId}`,
      scope: 'office',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveAcademicClass(
  workspaceId: string,
  payload: Omit<AcademicClass, 'id' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const id = (payload.id || generateCleanId('cls')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/classes/${id}`;
  const level: ClassLevel =
    payload.level === 'pre_primary' || payload.level === 'ebtedayee' || payload.level === 'dakhil'
      ? payload.level
      : 'ebtedayee';
  try {
    await fsSetDoc(
      doc(db, path),
      {
        nameBn: sanitizeText(payload.nameBn, 80) || 'শ্রেণি',
        nameEn: sanitizeText(payload.nameEn, 80) || 'Class',
        level,
        order: Math.max(1, Math.min(50, Math.round(Number(payload.order) || 1))),
        targetSeats: Math.max(0, Math.round(Number(payload.targetSeats) || 0)),
        previousCount: Math.max(0, Math.round(Number(payload.previousCount) || 0)),
        monthlyFee: Math.max(0, Math.round(Number(payload.monthlyFee) || 0)),
        admissionFee: Math.max(0, Math.round(Number(payload.admissionFee) || 0)),
        examFee: Math.max(0, Math.round(Number(payload.examFee) || 0)),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'শ্রেণি ব্যবস্থাপনা',
      locationEn: 'Classes Management',
      actionType: 'settings',
      classId: id,
      targetId: id,
      targetLabel: payload.nameBn,
      summaryBn: `${payload.nameBn} শ্রেণি সংরক্ষিত হয়েছে`,
      summaryEn: `Saved class ${payload.nameEn || payload.nameBn}`,
      scope: 'system',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function removeAcademicClass(workspaceId: string, classId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  try {
    await fsDeleteDoc(doc(db, path));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'শ্রেণি ব্যবস্থাপনা',
      locationEn: 'Classes Management',
      actionType: 'settings',
      classId,
      targetId: classId,
      summaryBn: `শ্রেণি (${classId}) মুছে ফেলা হয়েছে`,
      summaryEn: `Removed class ${classId}`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveDocumentType(
  workspaceId: string,
  payload: Omit<DocumentType, 'id' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const id = (payload.id || generateCleanId('doc')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/docTypes/${id}`;
  try {
    await fsSetDoc(
      doc(db, path),
      {
        nameBn: sanitizeText(payload.nameBn, 120) || 'ডকুমেন্ট',
        nameEn: sanitizeText(payload.nameEn, 120) || 'Document',
        isRequired: Boolean(payload.isRequired),
        applicableClassIds: (payload.applicableClassIds || []).slice(0, 30),
        order: Math.max(1, Math.min(100, Math.round(Number(payload.order) || 1))),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'ডকুমেন্ট তালিকা',
      locationEn: 'Document Types',
      actionType: 'settings',
      targetId: id,
      targetLabel: payload.nameBn,
      summaryBn: `${payload.nameBn} ডকুমেন্ট ধরন সংরক্ষিত হয়েছে`,
      summaryEn: `Saved document type ${payload.nameEn || payload.nameBn}`,
      scope: 'system',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function removeDocumentType(workspaceId: string, docTypeId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/docTypes/${docTypeId}`;
  try {
    await fsDeleteDoc(doc(db, path));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'ডকুমেন্ট তালিকা',
      locationEn: 'Document Types',
      actionType: 'settings',
      targetId: docTypeId,
      summaryBn: `ডকুমেন্ট ধরন (${docTypeId}) মুছে ফেলা হয়েছে`,
      summaryEn: `Removed document type ${docTypeId}`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
