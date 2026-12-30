// এই ফাইলটি অন্য শ্রেণির তথ্য পরিবর্তনের আবেদন (classChangeRequests) লাইভ সিঙ্ক, জমা, অনুমোদন (অ্যাটমিক আপডেটসহ) এবং বাতিল পরিচালনা করে।
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { computeDocStatus, getApplicableDocs } from '../i18n';
import { getDualCalendarSnapshot } from '../calendar';
import { normalizeAcademicYear } from '../enrollmentHistory';
import { buildStudentDirectoryFirestoreData } from '../authAccess';
import {
  fsSetDoc,
  fsUpdateDoc,
  fsWriteBatch,
  generateCleanId,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type {
  ClassChangeRequest,
  ClassChangeRequestPayload,
  ClassChangeRequestStatus,
  ClassChangeRequestType,
  DocumentType,
  StudentAdmission,
} from '../../types/madrasa';

function mapRequestDoc(id: string, data: Record<string, unknown>): ClassChangeRequest {
  const rawType = data.requestType;
  const requestType: ClassChangeRequestType =
    rawType === 'student_add' ||
    rawType === 'student_edit' ||
    rawType === 'exam_result' ||
    rawType === 'routine_note'
      ? rawType
      : 'student_edit';

  const rawStatus = data.status;
  const status: ClassChangeRequestStatus =
    rawStatus === 'approved' || rawStatus === 'rejected' ? rawStatus : 'pending';

  return {
    id,
    requestType,
    targetClassId: String(data.targetClassId || ''),
    targetId: String(data.targetId || ''),
    targetLabel: String(data.targetLabel || ''),
    reason: String(data.reason || ''),
    changedFields: Array.isArray(data.changedFields)
      ? data.changedFields.map((x) => String(x)).slice(0, 40)
      : [],
    beforeSnapshot:
      data.beforeSnapshot && typeof data.beforeSnapshot === 'object'
        ? (data.beforeSnapshot as Record<string, unknown>)
        : {},
    proposedPayload:
      data.proposedPayload && typeof data.proposedPayload === 'object'
        ? (data.proposedPayload as Record<string, unknown>)
        : {},
    requestedByUid: String(data.requestedByUid || ''),
    requestedByName: String(data.requestedByName || ''),
    requestedByRole: String(data.requestedByRole || ''),
    status,
    reviewedByUid: String(data.reviewedByUid || ''),
    reviewedByName: String(data.reviewedByName || ''),
    reviewNote: String(data.reviewNote || ''),
    reviewedAt: (data.reviewedAt as ClassChangeRequest['reviewedAt']) ?? null,
    createdAt: (data.createdAt as ClassChangeRequest['createdAt']) ?? null,
    updatedAt: (data.updatedAt as ClassChangeRequest['updatedAt']) ?? null,
  };
}

export function subscribeClassChangeRequests(
  workspaceId: string,
  onData: (rows: ClassChangeRequest[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = `workspaces/${workspaceId}/classChangeRequests`;
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) =>
        mapRequestDoc(d.id, d.data() as Record<string, unknown>)
      );
      onData(items);
    },
    (err) => {
      onError?.(err);
      handleFirestoreError(err, OperationType.LIST, path);
    }
  );
}

export async function submitClassChangeRequest(
  workspaceId: string,
  payload: ClassChangeRequestPayload
): Promise<string> {
  const id = generateCleanId('ccr');
  const path = `workspaces/${workspaceId}/classChangeRequests/${id}`;
  const cleanClassId = sanitizeText(payload.targetClassId, 64).replace(/[^a-zA-Z0-9_-]/g, '');
  const cleanLabel = sanitizeText(payload.targetLabel, 160);
  const cleanReason = sanitizeText(payload.reason, 500);

  if (!cleanClassId || !cleanLabel) {
    throw new Error('শ্রেণি ও লক্ষ্যবস্তুর নাম আবশ্যক।');
  }

  try {
    await fsSetDoc(doc(db, path), {
      requestType: payload.requestType,
      targetClassId: cleanClassId,
      targetId: sanitizeText(payload.targetId || '', 128).replace(/[^a-zA-Z0-9_-]/g, ''),
      targetLabel: cleanLabel,
      reason: cleanReason,
      changedFields: (payload.changedFields || []).map((k) => sanitizeText(String(k), 60)).slice(0, 40),
      beforeSnapshot: payload.beforeSnapshot || {},
      proposedPayload: payload.proposedPayload || {},
      requestedByUid: sanitizeText(payload.requestedByUid, 128),
      requestedByName: sanitizeText(payload.requestedByName || 'শিক্ষক', 120),
      requestedByRole: sanitizeText(payload.requestedByRole || 'teacher', 40),
      status: 'pending',
      reviewedByUid: '',
      reviewedByName: '',
      reviewNote: '',
      reviewedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'পরিবর্তন আবেদন কেন্দ্র',
      locationEn: 'Class Change Requests',
      actionType: 'student_edit',
      targetId: id,
      targetLabel: cleanLabel,
      summaryBn: `নতুন পরিবর্তনের আবেদন: ${cleanLabel}${cleanReason ? ` (${cleanReason})` : ''}`,
      summaryEn: `Submitted class change request: ${cleanLabel}`,
      scope: 'academic',
    });

    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
    return id;
  }
}

export interface ApproveClassChangeContext {
  docTypes: DocumentType[];
  academicYear: string;
  hijriOffsetDays: number;
  existingStudents?: StudentAdmission[];
}

export async function approveClassChangeRequest(
  workspaceId: string,
  req: ClassChangeRequest,
  reviewerUid: string,
  reviewerName: string,
  reviewNote: string,
  context: ApproveClassChangeContext
): Promise<void> {
  const reqPath = `workspaces/${workspaceId}/classChangeRequests/${req.id}`;
  const reqRef = doc(db, reqPath);
  const cleanNote = sanitizeText(reviewNote || '', 400);
  const cleanReviewerName = sanitizeText(reviewerName || 'অনুমোদনকারী', 120);

  try {
    const batch = fsWriteBatch(db);
    let writeCount = 1;

    if (req.requestType === 'student_add') {
      const stuId = generateCleanId('stu');
      const stuRef = doc(db, 'workspaces', workspaceId, 'students', stuId);
      const dirRef = doc(db, 'workspaces', workspaceId, 'studentDirectory', stuId);
      const p = req.proposedPayload || {};
      const classId =
        sanitizeText(String(p.classId || req.targetClassId), 64).replace(/[^a-zA-Z0-9_-]/g, '') ||
        req.targetClassId;
      const submittedDocIds = Array.isArray(p.submittedDocIds)
        ? Array.from(new Set(p.submittedDocIds.map(String).slice(0, 40)))
        : [];
      const studentType = p.studentType === 'existing' ? 'existing' : 'new';
      const applicableDocs = getApplicableDocs(context.docTypes, classId);
      const docStatus = computeDocStatus(submittedDocIds, applicableDocs, studentType);
      const cal = getDualCalendarSnapshot(new Date(), context.hijriOffsetDays);
      const academicYear = normalizeAcademicYear(
        context.academicYear,
        typeof p.admissionDate === 'string' ? p.admissionDate : cal.dateKey
      );

      const newStudentData: Record<string, unknown> = {
        admissionNo: sanitizeText(String(p.admissionNo || '—'), 40) || '—',
        classRoll: Math.max(1, Math.min(5000, Math.round(Number(p.classRoll) || 1))),
        studentType,
        nameBn: sanitizeText(String(p.nameBn || req.targetLabel || 'শিক্ষার্থী'), 120),
        nameEn: sanitizeText(String(p.nameEn || ''), 120),
        fatherName: sanitizeText(String(p.fatherName || ''), 120),
        motherName: sanitizeText(String(p.motherName || ''), 120),
        birthDate: sanitizeText(String(p.birthDate || ''), 30),
        birthRegNo: sanitizeText(String(p.birthRegNo || ''), 40),
        bloodGroup: sanitizeText(String(p.bloodGroup || ''), 10),
        classId,
        section: sanitizeText(String(p.section || 'ক'), 40) || 'ক',
        academicYear,
        guardianName: sanitizeText(String(p.guardianName || ''), 120),
        guardianRelation: sanitizeText(String(p.guardianRelation || ''), 60),
        guardianPhone: sanitizeText(String(p.guardianPhone || ''), 25),
        guardianPhone2: sanitizeText(String(p.guardianPhone2 || ''), 25),
        siblingGroupId: sanitizeText(String(p.siblingGroupId || ''), 64),
        siblingFeeRole:
          p.siblingFeeRole === 'full' || p.siblingFeeRole === 'half' ? p.siblingFeeRole : 'auto',
        address: sanitizeText(String(p.address || ''), 300),
        admissionDate: sanitizeText(String(p.admissionDate || cal.dateKey), 30),
        hijriDateLabel: sanitizeText(cal.hijri.fullBn, 100),
        entryTime24: sanitizeText(cal.time24, 20),
        submittedDocIds,
        docStatus,
        notes: sanitizeText(String(p.notes || ''), 500),
        enrollmentStatus: 'active',
        createdBy: sanitizeText(reviewerUid, 128) || 'approver',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      batch.set(stuRef, newStudentData);
      batch.set(
        dirRef,
        buildStudentDirectoryFirestoreData(
          {
            id: stuId,
            ...(newStudentData as Partial<StudentAdmission>),
          } as StudentAdmission,
          serverTimestamp()
        )
      );
      writeCount += 2;
    } else if (req.requestType === 'student_edit' && req.targetId) {
      const stuRef = doc(db, 'workspaces', workspaceId, 'students', req.targetId);
      const dirRef = doc(db, 'workspaces', workspaceId, 'studentDirectory', req.targetId);
      const p = req.proposedPayload || {};
      const existing = context.existingStudents?.find((s) => s.id === req.targetId);
      const classId =
        sanitizeText(String(p.classId || existing?.classId || req.targetClassId), 64).replace(
          /[^a-zA-Z0-9_-]/g,
          ''
        ) || req.targetClassId;
      const submittedDocIds = Array.isArray(p.submittedDocIds)
        ? Array.from(new Set(p.submittedDocIds.map(String).slice(0, 40)))
        : existing?.submittedDocIds || [];
      const studentType =
        p.studentType === 'existing'
          ? 'existing'
          : p.studentType === 'new'
            ? 'new'
            : existing?.studentType || 'new';
      const applicableDocs = getApplicableDocs(context.docTypes, classId);
      const docStatus = computeDocStatus(submittedDocIds, applicableDocs, studentType);

      const updateFields: Record<string, unknown> = {
        updatedAt: serverTimestamp(),
        docStatus,
        submittedDocIds,
      };
      const stringKeys: Array<[string, number]> = [
        ['admissionNo', 40],
        ['nameBn', 120],
        ['nameEn', 120],
        ['fatherName', 120],
        ['motherName', 120],
        ['birthDate', 30],
        ['birthRegNo', 40],
        ['bloodGroup', 10],
        ['section', 40],
        ['guardianName', 120],
        ['guardianRelation', 60],
        ['guardianPhone', 25],
        ['guardianPhone2', 25],
        ['siblingGroupId', 64],
        ['address', 300],
        ['notes', 500],
      ];
      for (const [k, maxLen] of stringKeys) {
        if (k in p) {
          updateFields[k] = sanitizeText(String(p[k] ?? ''), maxLen);
        }
      }
      if ('classRoll' in p) {
        updateFields.classRoll = Math.max(1, Math.min(5000, Math.round(Number(p.classRoll) || 1)));
      }
      if ('classId' in p) {
        updateFields.classId = classId;
      }
      if ('studentType' in p) {
        updateFields.studentType = studentType;
      }
      if ('siblingFeeRole' in p) {
        updateFields.siblingFeeRole =
          p.siblingFeeRole === 'full' || p.siblingFeeRole === 'half' ? p.siblingFeeRole : 'auto';
      }

      batch.update(stuRef, updateFields);
      if (existing) {
        batch.set(
          dirRef,
          buildStudentDirectoryFirestoreData(
            {
              ...existing,
              ...updateFields,
              classId,
              submittedDocIds,
              docStatus,
            } as StudentAdmission,
            serverTimestamp()
          ),
          { merge: true }
        );
        writeCount += 2;
      } else {
        writeCount += 1;
      }
    } else if (req.requestType === 'routine_note' && req.targetId) {
      // Routine update or class note applied atomically if routine payload exists
      const p = req.proposedPayload || {};
      if (p.subjectBn || p.dayKey || p.startTime) {
        const routineRef = doc(db, 'workspaces', workspaceId, 'routines', req.targetId);
        const routinePatch: Record<string, unknown> = { updatedAt: serverTimestamp() };
        if (p.subjectBn) routinePatch.subjectBn = sanitizeText(String(p.subjectBn), 100);
        if (p.subjectEn) routinePatch.subjectEn = sanitizeText(String(p.subjectEn), 100);
        if (p.teacherName) routinePatch.teacherName = sanitizeText(String(p.teacherName), 120);
        if (p.room) routinePatch.room = sanitizeText(String(p.room), 60);
        if (p.startTime) routinePatch.startTime = sanitizeText(String(p.startTime), 20);
        if (p.endTime) routinePatch.endTime = sanitizeText(String(p.endTime), 20);
        batch.update(routineRef, routinePatch);
        writeCount += 1;
      }
    } else if (req.requestType === 'exam_result' && req.targetId) {
      const p = req.proposedPayload || {};
      if (typeof p.writtenMarks === 'number' || typeof p.mcqMarks === 'number' || typeof p.oralMarks === 'number') {
        const resRef = doc(db, 'workspaces', workspaceId, 'examResults', req.targetId);
        const written = Math.max(0, Math.min(500, Number(p.writtenMarks ?? 0)));
        const mcq = Math.max(0, Math.min(500, Number(p.mcqMarks ?? 0)));
        const oral = Math.max(0, Math.min(500, Number(p.oralMarks ?? 0)));
        batch.update(resRef, {
          writtenMarks: written,
          mcqMarks: mcq,
          oralMarks: oral,
          totalMarks: written + mcq + oral,
          updatedAt: serverTimestamp(),
        });
        writeCount += 1;
      }
    }

    batch.update(reqRef, {
      status: 'approved',
      reviewedByUid: sanitizeText(reviewerUid, 128),
      reviewedByName: cleanReviewerName,
      reviewNote: cleanNote,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    recordUsageWrites(writeCount);

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'পরিবর্তন আবেদন কেন্দ্র',
      locationEn: 'Class Change Requests',
      actionType: 'student_edit',
      targetId: req.id,
      targetLabel: req.targetLabel,
      summaryBn: `আবেদন অনুমোদিত হয়েছে: ${req.targetLabel}${cleanNote ? ` — ${cleanNote}` : ''}`,
      summaryEn: `Approved change request: ${req.targetLabel}`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, reqPath);
    throw err;
  }
}

export async function rejectClassChangeRequest(
  workspaceId: string,
  requestId: string,
  targetLabel: string,
  reviewerUid: string,
  reviewerName: string,
  reviewNote: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/classChangeRequests/${requestId}`;
  const cleanNote = sanitizeText(reviewNote || '', 400);
  try {
    await fsUpdateDoc(doc(db, path), {
      status: 'rejected',
      reviewedByUid: sanitizeText(reviewerUid, 128),
      reviewedByName: sanitizeText(reviewerName || 'অনুমোদনকারী', 120),
      reviewNote: cleanNote,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'পরিবর্তন আবেদন কেন্দ্র',
      locationEn: 'Class Change Requests',
      actionType: 'student_edit',
      targetId: requestId,
      targetLabel,
      summaryBn: `আবেদন বাতিল করা হয়েছে: ${targetLabel}${cleanNote ? ` — ${cleanNote}` : ''}`,
      summaryEn: `Rejected change request: ${targetLabel}`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
    throw err;
  }
}
