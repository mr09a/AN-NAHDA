// এই ফাইলটি ব্যাকআপ JSON থেকে নিরাপদ রিস্টোর ও অসম্পূর্ণ শিক্ষার্থী রেকর্ড শনাক্তকরণের কাজ করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import {
  sanitizeBackupClass,
  sanitizeBackupDocType,
  sanitizeBackupFeePayment,
  sanitizeBackupHoliday,
  sanitizeBackupNotice,
  sanitizeBackupResult,
  sanitizeBackupRoutine,
  sanitizeBackupStudent,
  sanitizeBackupSubject,
} from '../security';
import { fsWriteBatch, generateCleanId, recordUsageWrites } from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { FullWorkspaceBackup } from './backupExport';
import type { StudentAdmission } from '../../types/madrasa';

export function isIncompleteStudentRecord(student: Partial<StudentAdmission>): boolean {
  if (!student) return true;
  const missingName = !String(student.nameBn || '').trim();
  const missingPhone = !String(student.guardianPhone || '').trim();
  const missingFather = !String(student.fatherName || '').trim();
  return missingName || missingPhone || missingFather;
}

export async function restoreFullWorkspaceBackup(
  workspaceId: string,
  actorName: string,
  backup: FullWorkspaceBackup,
  existingSets?: {
    students?: Set<string>;
    feePayments?: Set<string>;
    notices?: Set<string>;
    dailyLogs?: Set<string>;
  }
): Promise<number> {
  const actor = actorName || auth.currentUser?.email || 'admin';
  const ops: Array<{ col: string; id: string; data: Record<string, unknown> }> = [];

  for (const row of backup.classes || []) {
    const id = String(row.id || generateCleanId('cls')).replace(/[^a-zA-Z0-9_-]/g, '');
    ops.push({ col: 'classes', id, data: { ...sanitizeBackupClass(row), updatedAt: serverTimestamp() } });
  }
  for (const row of backup.docTypes || []) {
    const id = String(row.id || generateCleanId('doc')).replace(/[^a-zA-Z0-9_-]/g, '');
    ops.push({ col: 'docTypes', id, data: { ...sanitizeBackupDocType(row), updatedAt: serverTimestamp() } });
  }
  for (const row of backup.students || []) {
    const id = String(row.id || generateCleanId('stu')).replace(/[^a-zA-Z0-9_-]/g, '');
    if (existingSets?.students?.has(id)) continue;
    ops.push({
      col: 'students',
      id,
      data: {
        ...sanitizeBackupStudent(row, actor),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    });
  }
  for (const row of backup.examSubjects || []) {
    const id = String(row.id || generateCleanId('subj')).replace(/[^a-zA-Z0-9_-]/g, '');
    ops.push({ col: 'examSubjects', id, data: { ...sanitizeBackupSubject(row), updatedAt: serverTimestamp() } });
  }
  for (const row of backup.examResults || []) {
    const id = String(row.id || generateCleanId('res')).replace(/[^a-zA-Z0-9_-]/g, '');
    ops.push({ col: 'examResults', id, data: { ...sanitizeBackupResult(row, actor), updatedAt: serverTimestamp() } });
  }
  for (const row of backup.feePayments || []) {
    const id = String(row.id || generateCleanId('fee')).replace(/[^a-zA-Z0-9_-]/g, '');
    if (existingSets?.feePayments?.has(id)) continue;
    ops.push({
      col: 'feePayments',
      id,
      data: { ...sanitizeBackupFeePayment(row, actor), createdAt: serverTimestamp() },
    });
  }
  for (const row of backup.routines || []) {
    const id = String(row.id || generateCleanId('rtn')).replace(/[^a-zA-Z0-9_-]/g, '');
    ops.push({ col: 'routines', id, data: { ...sanitizeBackupRoutine(row, actor), updatedAt: serverTimestamp() } });
  }
  for (const row of backup.holidays || []) {
    const id = String(row.id || generateCleanId('hol')).replace(/[^a-zA-Z0-9_-]/g, '');
    ops.push({ col: 'holidays', id, data: { ...sanitizeBackupHoliday(row, actor), updatedAt: serverTimestamp() } });
  }
  for (const row of backup.notices || []) {
    const id = String(row.id || generateCleanId('ntc')).replace(/[^a-zA-Z0-9_-]/g, '');
    if (existingSets?.notices?.has(id)) continue;
    ops.push({ col: 'notices', id, data: { ...sanitizeBackupNotice(row, actor), updatedAt: serverTimestamp() } });
  }

  let restored = 0;
  try {
    const CHUNK = 300;
    for (let i = 0; i < ops.length; i += CHUNK) {
      const slice = ops.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const op of slice) {
        batch.set(doc(db, 'workspaces', workspaceId, op.col, op.id), op.data, { merge: true });
        restored += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'backup',
      locationBn: 'ব্যাকআপ রিস্টোর',
      locationEn: 'Backup Restore',
      actionType: 'backup',
      targetId: workspaceId,
      summaryBn: `ব্যাকআপ থেকে ${restored}টি রেকর্ড পুনরুদ্ধার হয়েছে`,
      summaryEn: `Restored ${restored} records from backup`,
      scope: 'system',
      actorName: actor,
    });
    return restored;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
    return restored;
  }
}
