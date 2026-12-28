// এই ফাইলটি নতুন শিক্ষার্থী ভর্তি বা তথ্য হালনাগাদ এবং প্রয়োজনীয় ডিরেক্টরি/ইতিহাস/অভিভাবক অ্যাক্সেস সিঙ্ক করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { buildStudentDirectoryFirestoreData } from '../authAccess';
import { computeDocStatus, getApplicableDocs } from '../i18n';
import { getDualCalendarSnapshot } from '../calendar';
import { normalizeAcademicYear } from '../enrollmentHistory';
import {
  buildGuardianAccessDocs,
  extractGuardianPhones,
} from '../guardianAccess';
import {
  fsGetDoc,
  fsSetDoc,
  fsUpdateDoc,
  generateCleanId,
  sanitizeText,
} from './firestoreCounted';
import { buildEnrollmentHistoryWriteData } from './enrollmentAndDirectory';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import {
  diffStudentFormChanges,
  STUDENT_CHANGE_FIELD_LABELS,
} from '../studentChangeDiff';
import type {
  DocumentType,
  StudentAdmission,
  StudentFormPayload,
} from '../../types/madrasa';

export async function saveStudentAdmission(
  workspaceId: string,
  actorName: string,
  existingStudentOrId: StudentAdmission | string | null,
  payload: StudentFormPayload,
  docTypes: DocumentType[],
  hijriOffsetDays = 0,
  options?: {
    academicYear?: string;
    canEditSensitiveFields?: boolean;
  }
): Promise<string> {
  const existingId =
    typeof existingStudentOrId === 'string'
      ? existingStudentOrId
      : existingStudentOrId?.id || '';
  const isEdit = Boolean(existingId);
  const id = isEdit ? existingId : generateCleanId('stu');
  const path = `workspaces/${workspaceId}/students/${id}`;
  const ref = doc(db, 'workspaces', workspaceId, 'students', id);
  let existingStudent: StudentAdmission | null =
    typeof existingStudentOrId === 'object' ? existingStudentOrId : null;
  if (isEdit && !existingStudent) {
    const snap = await fsGetDoc(ref).catch(() => null);
    if (snap?.exists()) {
      existingStudent = { id, ...(snap.data() as Omit<StudentAdmission, 'id'>) } as StudentAdmission;
    }
  }
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const academicYear = normalizeAcademicYear(
    options?.academicYear || existingStudent?.academicYear,
    payload.admissionDate
  );

  const applicableDocs = getApplicableDocs(docTypes, payload.classId);
  const submittedDocIds = Array.from(new Set((payload.submittedDocIds || []).slice(0, 40)));
  const docStatus = computeDocStatus(
    submittedDocIds,
    applicableDocs,
    payload.studentType === 'existing' ? 'existing' : 'new'
  );

  const canEditSensitive = options?.canEditSensitiveFields !== false;

  const baseData: Record<string, unknown> = {
    admissionNo: sanitizeText(payload.admissionNo || existingStudent?.admissionNo || '—', 40),
    classRoll: Math.max(1, Math.min(5000, Math.round(Number(payload.classRoll) || 1))),
    studentType: payload.studentType === 'existing' ? 'existing' : 'new',
    nameBn: sanitizeText(payload.nameBn, 120) || 'শিক্ষার্থী',
    nameEn: sanitizeText(payload.nameEn, 120),
    classId: sanitizeText(payload.classId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'play',
    section: sanitizeText(payload.section || 'ক', 40),
    academicYear,
    submittedDocIds,
    docStatus,
    notes: sanitizeText(payload.notes || '', 500),
    enrollmentStatus: existingStudent?.enrollmentStatus || 'active',
    updatedAt: serverTimestamp(),
  };

  if (canEditSensitive || !isEdit) {
    baseData.fatherName = sanitizeText(payload.fatherName || '', 120);
    baseData.motherName = sanitizeText(payload.motherName || '', 120);
    baseData.birthDate = sanitizeText(payload.birthDate || '', 30);
    baseData.birthRegNo = sanitizeText(payload.birthRegNo || '', 40);
    baseData.bloodGroup = sanitizeText(payload.bloodGroup || '', 10);
    baseData.guardianName = sanitizeText(payload.guardianName || '', 120);
    baseData.guardianRelation = sanitizeText(payload.guardianRelation || '', 60);
    baseData.guardianPhone = sanitizeText(payload.guardianPhone || '', 25);
    baseData.guardianPhone2 = sanitizeText(payload.guardianPhone2 || '', 25);
    baseData.siblingGroupId = sanitizeText(payload.siblingGroupId || existingStudent?.siblingGroupId || '', 64);
    baseData.siblingFeeRole =
      payload.siblingFeeRole === 'full' || payload.siblingFeeRole === 'half'
        ? payload.siblingFeeRole
        : existingStudent?.siblingFeeRole || 'auto';
    baseData.address = sanitizeText(payload.address || '', 300);
  }

  try {
    if (isEdit) {
      await fsUpdateDoc(ref, baseData);
    } else {
      await fsSetDoc(ref, {
        ...baseData,
        admissionDate: sanitizeText(payload.admissionDate || cal.dateKey, 30),
        hijriDateLabel: sanitizeText(cal.hijri.fullBn, 100),
        entryTime24: sanitizeText(cal.time24, 20),
        createdBy: sanitizeText(auth.currentUser?.uid || actorName, 128) || 'office',
        createdAt: serverTimestamp(),
      });
    }

    const mergedStudent: StudentAdmission = {
      id,
      admissionNo: String(baseData.admissionNo),
      classRoll: Number(baseData.classRoll),
      studentType: baseData.studentType as StudentAdmission['studentType'],
      nameBn: String(baseData.nameBn),
      nameEn: String(baseData.nameEn),
      fatherName: String(baseData.fatherName ?? existingStudent?.fatherName ?? ''),
      motherName: String(baseData.motherName ?? existingStudent?.motherName ?? ''),
      birthDate: String(baseData.birthDate ?? existingStudent?.birthDate ?? ''),
      birthRegNo: String(baseData.birthRegNo ?? existingStudent?.birthRegNo ?? ''),
      bloodGroup: String(baseData.bloodGroup ?? existingStudent?.bloodGroup ?? ''),
      classId: String(baseData.classId),
      section: String(baseData.section),
      guardianName: String(baseData.guardianName ?? existingStudent?.guardianName ?? ''),
      guardianRelation: String(baseData.guardianRelation ?? existingStudent?.guardianRelation ?? ''),
      guardianPhone: String(baseData.guardianPhone ?? existingStudent?.guardianPhone ?? ''),
      guardianPhone2: String(baseData.guardianPhone2 ?? existingStudent?.guardianPhone2 ?? ''),
      siblingGroupId: String(baseData.siblingGroupId ?? existingStudent?.siblingGroupId ?? ''),
      siblingFeeRole: (baseData.siblingFeeRole ?? existingStudent?.siblingFeeRole ?? 'auto') as StudentAdmission['siblingFeeRole'],
      address: String(baseData.address ?? existingStudent?.address ?? ''),
      admissionDate: sanitizeText(payload.admissionDate || existingStudent?.admissionDate || cal.dateKey, 30),
      hijriDateLabel: existingStudent?.hijriDateLabel || cal.hijri.fullBn,
      entryTime24: existingStudent?.entryTime24 || cal.time24,
      submittedDocIds,
      docStatus,
      notes: String(baseData.notes),
      academicYear,
      enrollmentStatus: existingStudent?.enrollmentStatus || 'active',
      currentEnrollmentId: existingStudent?.currentEnrollmentId,
      promotedFromClassId: existingStudent?.promotedFromClassId,
      promotedFromRoll: existingStudent?.promotedFromRoll,
      promotedFromYear: existingStudent?.promotedFromYear,
      promotedToYear: existingStudent?.promotedToYear,
      promotedAt: existingStudent?.promotedAt,
      promotedFromStudentType: existingStudent?.promotedFromStudentType,
      previousEnrollmentId: existingStudent?.previousEnrollmentId,
      promotionBatchId: existingStudent?.promotionBatchId,
      createdBy: existingStudent?.createdBy || actorName,
      createdAt: existingStudent?.createdAt || null,
      updatedAt: null,
    };

    const directoryChanged =
      !isEdit ||
      existingStudent?.nameBn !== mergedStudent.nameBn ||
      existingStudent?.nameEn !== mergedStudent.nameEn ||
      existingStudent?.classId !== mergedStudent.classId ||
      existingStudent?.section !== mergedStudent.section ||
      Number(existingStudent?.classRoll) !== Number(mergedStudent.classRoll) ||
      existingStudent?.admissionNo !== mergedStudent.admissionNo ||
      existingStudent?.enrollmentStatus !== mergedStudent.enrollmentStatus ||
      existingStudent?.docStatus !== mergedStudent.docStatus ||
      existingStudent?.studentType !== mergedStudent.studentType ||
      existingStudent?.academicYear !== mergedStudent.academicYear ||
      existingStudent?.promotedFromClassId !== mergedStudent.promotedFromClassId ||
      existingStudent?.promotedToYear !== mergedStudent.promotedToYear ||
      existingStudent?.promotedFromRoll !== mergedStudent.promotedFromRoll;

    if (directoryChanged) {
      try {
        await fsSetDoc(
          doc(db, 'workspaces', workspaceId, 'studentDirectory', id),
          buildStudentDirectoryFirestoreData(mergedStudent, serverTimestamp())
        );
      } catch {
        // Non-fatal: admin can backfill directory later.
      }
    }

    const phonesChanged =
      !isEdit ||
      existingStudent?.guardianPhone !== mergedStudent.guardianPhone ||
      existingStudent?.guardianPhone2 !== mergedStudent.guardianPhone2 ||
      Number(existingStudent?.classRoll) !== Number(mergedStudent.classRoll) ||
      existingStudent?.nameBn !== mergedStudent.nameBn ||
      existingStudent?.classId !== mergedStudent.classId;

    if (phonesChanged && canEditSensitive) {
      try {
        const phones = [
          ...extractGuardianPhones(mergedStudent.guardianPhone || ''),
          ...extractGuardianPhones(mergedStudent.guardianPhone2 || ''),
        ];
        if (phones.length > 0) {
          const map = await buildGuardianAccessDocs([mergedStudent]);
          for (const [accId, docData] of map.entries()) {
            const accRef = doc(db, 'workspaces', workspaceId, 'guardianAccess', accId);
            const cur = await fsGetDoc(accRef).catch(() => null);
            if (cur?.exists()) {
              const curIds: string[] = Array.isArray(cur.data()?.studentIds)
                ? cur.data().studentIds
                : [];
              const curStudents: Array<{ studentId: string }> = Array.isArray(cur.data()?.students)
                ? cur.data().students
                : [];
              const mergedIds = Array.from(new Set([...curIds, ...docData.studentIds]));
              const byStu = new Map<string, Record<string, unknown>>();
              for (const s of curStudents) {
                if (s && s.studentId) byStu.set(s.studentId, s as unknown as Record<string, unknown>);
              }
              for (const s of docData.students) {
                byStu.set(s.studentId, s as unknown as Record<string, unknown>);
              }
              await fsSetDoc(accRef, {
                studentIds: mergedIds.slice(0, 30),
                students: Array.from(byStu.values()).slice(0, 30),
                status: 'active',
              });
            } else {
              await fsSetDoc(accRef, docData as unknown as Record<string, unknown>);
            }
          }
        }
      } catch {
        // Non-fatal: rebuildGuardianAccess repairs any missing docs.
      }
    }

    if (
      auth.currentUser?.uid &&
      (!isEdit ||
        existingStudent?.classId !== mergedStudent.classId ||
        Number(existingStudent?.classRoll) !== Number(mergedStudent.classRoll))
    ) {
      try {
        const histId = generateCleanId('enr');
        await fsSetDoc(
          doc(db, 'workspaces', workspaceId, 'enrollmentHistory', histId),
          buildEnrollmentHistoryWriteData({
            studentId: id,
            academicYear,
            classId: mergedStudent.classId,
            section: mergedStudent.section,
            classRoll: mergedStudent.classRoll,
            studentType: mergedStudent.studentType,
            status: mergedStudent.enrollmentStatus || 'active',
            eventType: isEdit ? 'class_change' : 'admission',
            startDate: mergedStudent.admissionDate || cal.dateKey,
            previousEnrollmentId: existingStudent?.currentEnrollmentId || '',
            reason: isEdit ? 'শ্রেণি বা রোল পরিবর্তন' : 'নতুন ভর্তি',
            hijriOffsetDays,
          })
        );
      } catch {
        // Non-fatal history write.
      }
    }

    const changedFieldNamesBn = isEdit && existingStudent
      ? diffStudentFormChanges(existingStudent, payload)
          .changedFields.map((k) => STUDENT_CHANGE_FIELD_LABELS[k]?.bn || k)
          .slice(0, 8)
      : [];
    const changedFieldNamesEn = isEdit && existingStudent
      ? diffStudentFormChanges(existingStudent, payload)
          .changedFields.map((k) => STUDENT_CHANGE_FIELD_LABELS[k]?.en || k)
          .slice(0, 8)
      : [];
    const bnDetail =
      changedFieldNamesBn.length > 0 ? ` (${changedFieldNamesBn.join(', ')})` : '';
    const enDetail =
      changedFieldNamesEn.length > 0 ? ` (${changedFieldNamesEn.join(', ')})` : '';

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: isEdit ? 'শিক্ষার্থীর তথ্য হালনাগাদ' : 'নতুন শিক্ষার্থী ভর্তি',
      locationEn: isEdit ? 'Update Student' : 'New Admission',
      actionType: isEdit ? 'student_edit' : 'admission',
      classId: mergedStudent.classId,
      targetId: id,
      targetLabel: mergedStudent.nameBn,
      summaryBn: (
        isEdit
          ? `${mergedStudent.nameBn} (রোল ${mergedStudent.classRoll})-এর তথ্য হালনাগাদ হয়েছে${bnDetail}`
          : `নতুন শিক্ষার্থী ভর্তি হয়েছে: ${mergedStudent.nameBn} (রোল ${mergedStudent.classRoll})`
      ).slice(0, 300),
      summaryEn: (
        isEdit
          ? `Updated student ${mergedStudent.nameEn || mergedStudent.nameBn} (Roll ${mergedStudent.classRoll})${enDetail}`
          : `Admitted student ${mergedStudent.nameEn || mergedStudent.nameBn} (Roll ${mergedStudent.classRoll})`
      ).slice(0, 300),
      scope: 'academic',
      actorName,
      hijriOffsetDays,
    });

    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}
