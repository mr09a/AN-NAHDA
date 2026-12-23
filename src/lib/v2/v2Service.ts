import {
  deleteDoc as fsDeleteDoc,
  doc,
  serverTimestamp,
  setDoc as fsSetDoc,
  updateDoc as fsUpdateDoc,
} from 'firebase/firestore';
import { recordUsageWrites } from '../usageLog';

const setDoc: typeof fsSetDoc = (async (...a: any[]) => {
  const r = await (fsSetDoc as any)(...a); recordUsageWrites(1); return r;
}) as unknown as typeof fsSetDoc;
const updateDoc: typeof fsUpdateDoc = (async (...a: any[]) => {
  const r = await (fsUpdateDoc as any)(...a); recordUsageWrites(1); return r;
}) as unknown as typeof fsUpdateDoc;
const deleteDoc: typeof fsDeleteDoc = (async (...a: any[]) => {
  const r = await (fsDeleteDoc as any)(...a); recordUsageWrites(1); return r;
}) as unknown as typeof fsDeleteDoc;
import { db, handleFirestoreError, OperationType } from '../firebase';
import { toLocalDateKey } from '../calendar';
import { generateCleanId, logWorkspaceActivity, sanitizeText } from '../workspaceService';
import type {
  ExamSchedulePayload,
  GuardianRequestPayload,
  GuardianRequestStatus,
} from '../../types/madrasa';

export async function saveExamScheduleEntry(
  workspaceId: string,
  payload: ExamSchedulePayload,
  existingId?: string
): Promise<string> {
  const id = existingId || generateCleanId('exsch');
  const path = `workspaces/${workspaceId}/examSchedules/${id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'examSchedules', id), {
      examYear: sanitizeText(payload.examYear, 20),
      term: payload.term,
      classId: sanitizeText(payload.classId, 64),
      dateKey: sanitizeText(payload.dateKey, 20),
      startTime: sanitizeText(payload.startTime, 12),
      endTime: sanitizeText(payload.endTime, 12),
      subjectBn: sanitizeText(payload.subjectBn, 120),
      subjectEn: sanitizeText(payload.subjectEn || payload.subjectBn, 120),
      room: sanitizeText(payload.room, 40),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'পরীক্ষার রুটিন ও সিট প্ল্যান',
      locationEn: 'Exam Schedule & Seat Plan',
      classId: payload.classId,
      actionType: 'exam_schedule',
      targetId: id,
      targetLabel: payload.subjectBn,
      summaryBn: `${payload.dateKey} তারিখে "${payload.subjectBn}" পরীক্ষার সময়সূচি ${existingId ? 'আপডেট' : 'যুক্ত'} করা হয়েছে`,
      summaryEn: `${existingId ? 'Updated' : 'Added'} exam schedule for "${payload.subjectEn || payload.subjectBn}" on ${payload.dateKey}`,
      scope: 'academic',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, existingId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteExamScheduleEntry(
  workspaceId: string,
  scheduleId: string,
  label: string,
  classId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/examSchedules/${scheduleId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'examSchedules', scheduleId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'পরীক্ষার রুটিন ও সিট প্ল্যান',
      locationEn: 'Exam Schedule & Seat Plan',
      classId,
      actionType: 'exam_schedule',
      targetId: scheduleId,
      targetLabel: label,
      summaryBn: `"${label}" পরীক্ষার রুটিন মুছে ফেলা হয়েছে`,
      summaryEn: `Removed exam schedule "${label}"`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function submitGuardianRequest(
  workspaceId: string,
  guardianUid: string,
  payload: GuardianRequestPayload
): Promise<string> {
  const id = generateCleanId('greq');
  const path = `workspaces/${workspaceId}/guardianRequests/${id}`;
  const todayKey = toLocalDateKey(new Date());
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'guardianRequests', id), {
      studentId: sanitizeText(payload.studentId, 128),
      studentName: sanitizeText(payload.studentName, 120),
      classId: sanitizeText(payload.classId, 64),
      guardianUid: sanitizeText(guardianUid, 128),
      guardianName: sanitizeText(payload.guardianName || 'অভিভাবক', 120),
      type: payload.type,
      subject: sanitizeText(payload.subject, 160),
      message: sanitizeText(payload.message, 1000),
      status: 'pending',
      replyText: '',
      repliedByName: '',
      repliedByUid: '',
      repliedAt: null,
      dateKey: todayKey,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'messages',
      locationBn: 'অভিভাবক মতামত ও আবেদন বক্স',
      locationEn: 'Guardian Request Box',
      classId: payload.classId,
      actionType: 'guardian_request',
      targetId: id,
      targetLabel: payload.subject,
      summaryBn: `অভিভাবক আবেদন/মতামত জমা দিয়েছেন: "${payload.subject}"`,
      summaryEn: `Guardian submitted request: "${payload.subject}"`,
      scope: 'self',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function respondGuardianRequest(
  workspaceId: string,
  requestId: string,
  replier: { uid: string; name: string },
  input: { status: GuardianRequestStatus; replyText: string; subject: string; classId: string }
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardianRequests/${requestId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'guardianRequests', requestId), {
      status: input.status,
      replyText: sanitizeText(input.replyText, 1000),
      repliedByName: sanitizeText(replier.name || 'মাদ্রাসা অফিস', 120),
      repliedByUid: sanitizeText(replier.uid, 128),
      repliedAt: input.status === 'pending' ? null : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'messages',
      locationBn: 'অভিভাবক মতামত ও আবেদন বক্স',
      locationEn: 'Guardian Request Box',
      classId: input.classId,
      actionType: 'guardian_request',
      targetId: requestId,
      targetLabel: input.subject,
      summaryBn: `অভিভাবকের "${input.subject}" আবেদনের জবাব / অবস্থা আপডেট (${input.status})`,
      summaryEn: `Updated guardian request "${input.subject}" (${input.status})`,
      scope: 'office',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGuardianRequest(
  workspaceId: string,
  requestId: string,
  subject: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardianRequests/${requestId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'guardianRequests', requestId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'messages',
      locationBn: 'অভিভাবক মতামত ও আবেদন বক্স',
      locationEn: 'Guardian Request Box',
      actionType: 'guardian_request',
      targetId: requestId,
      targetLabel: subject,
      summaryBn: `অভিভাবকের আবেদন মুছে ফেলা হয়েছে: "${subject}"`,
      summaryEn: `Deleted guardian request "${subject}"`,
      scope: 'office',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
