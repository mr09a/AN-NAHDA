// এই ফাইলটি শিক্ষার্থীর ডকুমেন্ট টগল, আর্কাইভ, ডিলিট, পুনরুদ্ধার ও বার্ষিক শ্রেণি প্রোমোশন পরিচালনা করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { buildStudentDirectoryFirestoreData } from '../authAccess';
import { getDualCalendarSnapshot } from '../calendar';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { computeDocStatus, getApplicableDocs } from '../i18n';
import { normalizeAcademicYear } from '../enrollmentHistory';
import { getNextPromotionYear } from '../promotionLifecycle';
import { buildEnrollmentHistoryWriteData } from './enrollmentAndDirectory';
import {
  fsDeleteDoc,
  fsGetDoc,
  fsSetDoc,
  fsUpdateDoc,
  fsWriteBatch,
  generateCleanId,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type {
  AcademicClass,
  DocumentType,
  EnrollmentStatus,
  StudentAdmission,
} from '../../types/madrasa';

export async function toggleStudentDocument(
  workspaceId: string,
  actorName: string,
  student: StudentAdmission,
  docId: string,
  docTypes: DocumentType[],
  hijriOffsetDays = 0
): Promise<void> {
  const path = `workspaces/${workspaceId}/students/${student.id}`;
  const current = new Set(student.submittedDocIds || []);
  const added = !current.has(docId);
  if (added) current.add(docId);
  else current.delete(docId);
  const submittedDocIds = Array.from(current);
  const applicable = getApplicableDocs(docTypes, student.classId);
  const docStatus = computeDocStatus(
    submittedDocIds,
    applicable,
    student.studentType === 'existing' ? 'existing' : 'new'
  );

  try {
    await fsUpdateDoc(doc(db, path), {
      submittedDocIds,
      docStatus,
      updatedAt: serverTimestamp(),
    });
    await fsSetDoc(
      doc(db, 'workspaces', workspaceId, 'studentDirectory', student.id),
      buildStudentDirectoryFirestoreData(
        {
          ...student,
          submittedDocIds,
          docStatus,
        },
        serverTimestamp()
      )
    ).catch(() => undefined);
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'missing_docs',
      locationBn: 'শিক্ষার্থীর ডকুমেন্ট যাচাই',
      locationEn: 'Student Documents',
      actionType: 'document',
      classId: student.classId,
      targetId: student.id,
      targetLabel: student.nameBn,
      summaryBn: `${student.nameBn}-এর ডকুমেন্ট ${added ? 'জমা' : 'বাদ'} দেওয়া হয়েছে`,
      summaryEn: `${added ? 'Checked' : 'Unchecked'} document for ${student.nameEn || student.nameBn}`,
      scope: 'academic',
      actorName,
      hijriOffsetDays,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function archiveStudentAdmission(
  workspaceId: string,
  studentId: string,
  classId?: string,
  options?: {
    actorName?: string;
    hijriOffsetDays?: number;
    studentName?: string;
    reasonBn?: string;
    status?: EnrollmentStatus;
    enrollmentStatus?: EnrollmentStatus;
    note?: string;
    academicYear?: string;
  }
): Promise<void> {
  void classId;
  const path = `workspaces/${workspaceId}/students/${studentId}`;
  const status: EnrollmentStatus =
    options?.enrollmentStatus || options?.status || 'archived';
  try {
    const snap = await fsGetDoc(doc(db, path));
    const existing = snap.exists() ? (snap.data() as Partial<StudentAdmission>) : null;
    const enrId = generateCleanId('enr');
    const canWriteHistory = Boolean(existing?.classId && auth.currentUser?.uid);
    await fsUpdateDoc(doc(db, path), {
      enrollmentStatus: status,
      ...(canWriteHistory ? { currentEnrollmentId: enrId } : {}),
      updatedAt: serverTimestamp(),
    });
    if (existing?.classId) {
      await fsSetDoc(
        doc(db, 'workspaces', workspaceId, 'studentDirectory', studentId),
        buildStudentDirectoryFirestoreData(
          {
            id: studentId,
            admissionNo: existing.admissionNo || '—',
            classRoll: existing.classRoll,
            studentType: existing.studentType,
            nameBn: existing.nameBn || 'শিক্ষার্থী',
            nameEn: existing.nameEn || '',
            classId: existing.classId,
            section: existing.section || 'ক',
            admissionDate: existing.admissionDate || '',
            submittedDocIds: existing.submittedDocIds || [],
            docStatus: existing.docStatus || 'pending',
            academicYear: existing.academicYear,
            enrollmentStatus: status,
            currentEnrollmentId: canWriteHistory ? enrId : existing.currentEnrollmentId,
            updatedAt: null,
          },
          serverTimestamp()
        )
      ).catch(() => undefined);
    }
    if (canWriteHistory && existing?.classId) {
      const cal = getDualCalendarSnapshot(new Date(), options?.hijriOffsetDays || 0);
      await fsSetDoc(
        doc(db, 'workspaces', workspaceId, 'enrollmentHistory', enrId),
        buildEnrollmentHistoryWriteData({
          studentId,
          academicYear: options?.academicYear || existing.academicYear,
          classId: existing.classId,
          section: existing.section || 'ক',
          classRoll: Number(existing.classRoll) || 1,
          studentType: existing.studentType,
          status,
          eventType:
            status === 'transferred'
              ? 'transferred'
              : status === 'dropped'
                ? 'dropped'
                : status === 'graduated'
                  ? 'graduated'
                  : 'archived',
          startDate: existing.admissionDate || cal.dateKey,
          endDate: cal.dateKey,
          previousEnrollmentId: existing.currentEnrollmentId || '',
          reason: options?.note || options?.reasonBn || 'তালিকা থেকে আর্কাইভ করা হয়েছে',
          hijriOffsetDays: options?.hijriOffsetDays,
        })
      ).catch(() => undefined);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'শিক্ষার্থী আর্কাইভ',
      locationEn: 'Archive Student',
      actionType: 'student_edit',
      classId: existing?.classId || '',
      targetId: studentId,
      targetLabel: existing?.nameBn || '',
      summaryBn: `${existing?.nameBn || 'শিক্ষার্থী'}-কে ${status} হিসেবে চিহ্নিত করা হয়েছে`,
      summaryEn: `Archived student ${existing?.nameEn || studentId} (${status})`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function restoreStudentAdmission(
  workspaceId: string,
  studentId: string,
  options?: { academicYear?: string }
): Promise<void> {
  const path = `workspaces/${workspaceId}/students/${studentId}`;
  try {
    const snap = await fsGetDoc(doc(db, path));
    const existing = snap.exists() ? (snap.data() as Partial<StudentAdmission>) : null;
    const enrId = generateCleanId('enr');
    const canWriteHistory = Boolean(existing?.classId && auth.currentUser?.uid);
    await fsUpdateDoc(doc(db, path), {
      enrollmentStatus: 'active',
      ...(canWriteHistory ? { currentEnrollmentId: enrId } : {}),
      updatedAt: serverTimestamp(),
    });
    if (existing?.classId) {
      await fsSetDoc(
        doc(db, 'workspaces', workspaceId, 'studentDirectory', studentId),
        buildStudentDirectoryFirestoreData(
          {
            id: studentId,
            admissionNo: existing.admissionNo || '—',
            classRoll: existing.classRoll,
            studentType: existing.studentType,
            nameBn: existing.nameBn || 'শিক্ষার্থী',
            nameEn: existing.nameEn || '',
            classId: existing.classId,
            section: existing.section || 'ক',
            admissionDate: existing.admissionDate || '',
            submittedDocIds: existing.submittedDocIds || [],
            docStatus: existing.docStatus || 'pending',
            academicYear: existing.academicYear,
            enrollmentStatus: 'active',
            currentEnrollmentId: canWriteHistory ? enrId : existing.currentEnrollmentId,
            updatedAt: null,
          },
          serverTimestamp()
        )
      ).catch(() => undefined);
    }
    if (canWriteHistory && existing?.classId) {
      await fsSetDoc(
        doc(db, 'workspaces', workspaceId, 'enrollmentHistory', enrId),
        buildEnrollmentHistoryWriteData({
          studentId,
          academicYear: options?.academicYear || existing.academicYear,
          classId: existing.classId,
          section: existing.section || 'ক',
          classRoll: Number(existing.classRoll) || 1,
          studentType: existing.studentType,
          status: 'active',
          eventType: 'restored',
          previousEnrollmentId: existing.currentEnrollmentId || '',
          reason: 'আবার সক্রিয় তালিকায় ফেরানো হয়েছে',
        })
      ).catch(() => undefined);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'শিক্ষার্থী পুনরুদ্ধার',
      locationEn: 'Restore Student',
      actionType: 'student_edit',
      classId: existing?.classId || '',
      targetId: studentId,
      targetLabel: existing?.nameBn || '',
      summaryBn: `${existing?.nameBn || 'শিক্ষার্থী'}-কে আবার সক্রিয় করা হয়েছে`,
      summaryEn: `Restored student ${existing?.nameEn || studentId}`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteStudentAdmission(
  workspaceId: string,
  studentOrId: StudentAdmission | string
): Promise<void> {
  const studentId = typeof studentOrId === 'string' ? studentOrId : studentOrId.id;
  const student = typeof studentOrId === 'string' ? null : studentOrId;
  const path = `workspaces/${workspaceId}/students/${studentId}`;
  try {
    await fsDeleteDoc(doc(db, path));
    await fsDeleteDoc(doc(db, 'workspaces', workspaceId, 'studentDirectory', studentId)).catch(
      () => undefined
    );
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'শিক্ষার্থী মুছে ফেলা',
      locationEn: 'Delete Student',
      actionType: 'student_archive',
      classId: student?.classId || '',
      targetId: studentId,
      targetLabel: student?.nameBn || studentId,
      summaryBn: student
        ? `${student.nameBn} (রোল ${student.classRoll})-কে তালিকা থেকে মুছে ফেলা হয়েছে`
        : `শিক্ষার্থী মুছে ফেলা হয়েছে`,
      summaryEn: `Deleted student ${student?.nameEn || student?.nameBn || studentId}`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function promoteStudentsToClass(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  fromClass: AcademicClass,
  toClass: AcademicClass,
  items: Array<{ student: StudentAdmission; newRoll: number; markAsExisting: boolean }>,
  options?: { academicYear?: string }
): Promise<number> {
  if (items.length === 0) return 0;
  const fromYear = normalizeAcademicYear(options?.academicYear);
  const toYear = getNextPromotionYear(fromYear);
  const batchId = generateCleanId('promo');
  const path = `workspaces/${workspaceId}/students`;
  const hasUid = Boolean(auth.currentUser?.uid);
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  let count = 0;

  try {
    const CHUNK = 100;
    for (let i = 0; i < items.length; i += CHUNK) {
      const slice = items.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const item of slice) {
        const sRef = doc(db, path, item.student.id);
        const newRoll = Math.max(1, Math.min(5000, Math.round(Number(item.newRoll) || 1)));
        const oldRoll = Math.max(1, Math.min(5000, Math.round(Number(item.student.classRoll) || 1)));
        const oldType: 'existing' | 'new' =
          item.student.studentType === 'existing' ? 'existing' : 'new';
        const nextStudentType: 'existing' | 'new' = item.markAsExisting ? 'existing' : oldType;
        const oldEnrollmentId = item.student.currentEnrollmentId || '';
        const enrId = generateCleanId('enr');
        const promoSnapshot = {
          promotedFromClassId: fromClass.id,
          promotedFromRoll: oldRoll,
          promotedFromYear: fromYear,
          promotedToYear: toYear,
          promotedAt: cal.dateKey,
          promotedFromStudentType: oldType,
          previousEnrollmentId: oldEnrollmentId,
          promotionBatchId: batchId,
        };
        const updates: Record<string, unknown> = {
          classId: toClass.id,
          classRoll: newRoll,
          academicYear: toYear,
          enrollmentStatus: 'active',
          ...promoSnapshot,
          updatedAt: serverTimestamp(),
        };
        if (item.markAsExisting) updates.studentType = 'existing';
        if (hasUid) updates.currentEnrollmentId = enrId;
        batch.update(sRef, updates);

        batch.set(
          doc(db, 'workspaces', workspaceId, 'studentDirectory', item.student.id),
          buildStudentDirectoryFirestoreData(
            {
              ...item.student,
              admissionNo: sanitizeText(item.student.admissionNo || '—', 40) || '—',
              classId: toClass.id,
              classRoll: newRoll,
              studentType: nextStudentType,
              nameBn: sanitizeText(item.student.nameBn, 120) || 'শিক্ষার্থী',
              nameEn: sanitizeText(item.student.nameEn || '', 120),
              section: sanitizeText(item.student.section || 'ক', 40),
              admissionDate: sanitizeText(item.student.admissionDate || cal.dateKey, 30),
              academicYear: toYear,
              enrollmentStatus: 'active',
              ...promoSnapshot,
              currentEnrollmentId: hasUid ? enrId : oldEnrollmentId,
            },
            serverTimestamp()
          )
        );

        if (hasUid) {
          batch.set(
            doc(db, 'workspaces', workspaceId, 'enrollmentHistory', enrId),
            buildEnrollmentHistoryWriteData({
              studentId: item.student.id,
              academicYear: toYear,
              classId: toClass.id,
              section: item.student.section || 'ক',
              classRoll: newRoll,
              studentType: nextStudentType,
              status: 'promoted',
              eventType: 'promoted',
              startDate: cal.dateKey,
              previousEnrollmentId: oldEnrollmentId,
              reason: `${fromClass.nameBn} থেকে ${toClass.nameBn}-তে উত্তীর্ণ (${fromYear}→${toYear})`,
              hijriOffsetDays,
            })
          );
        }
        count += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length * (hasUid ? 3 : 2));
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'বার্ষিক শ্রেণি প্রোমোশন',
      locationEn: 'Class Promotion',
      actionType: 'promotion',
      classId: toClass.id,
      summaryBn: `${fromClass.nameBn} থেকে ${count} জন শিক্ষার্থী ${toClass.nameBn}-তে উত্তীর্ণ হয়েছে (${fromYear}→${toYear})`,
      summaryEn: `Promoted ${count} students from ${fromClass.nameEn} to ${toClass.nameEn} (${fromYear}→${toYear})`,
      scope: 'academic',
      actorName,
      hijriOffsetDays,
    });
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return count;
  }
}

export interface AutoClassPromotionBatch {
  fromClass: AcademicClass;
  toClass: AcademicClass | null;
  graduate?: boolean;
  items: Array<{ student: StudentAdmission; newRoll: number; markAsExisting: boolean }>;
}

/**
 * Promotes (or graduates) multiple classes at once from a pre-captured snapshot
 * so Play -> Nursery -> KG -> ... -> Class 10 never double-promotes a student.
 */
export async function promoteAllClassesAuto(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  batches: AutoClassPromotionBatch[],
  options?: { academicYear?: string }
): Promise<number> {
  const flatOps: Array<{
    fromClass: AcademicClass;
    toClass: AcademicClass | null;
    graduate: boolean;
    student: StudentAdmission;
    newRoll: number;
    markAsExisting: boolean;
  }> = [];

  for (const b of batches) {
    if (!b.items.length) continue;
    const isGrad = Boolean(b.graduate || !b.toClass || b.toClass.id === b.fromClass.id);
    for (const item of b.items) {
      flatOps.push({
        fromClass: b.fromClass,
        toClass: b.toClass,
        graduate: isGrad,
        student: item.student,
        newRoll: item.newRoll,
        markAsExisting: item.markAsExisting,
      });
    }
  }
  if (flatOps.length === 0) return 0;

  const fromYear = normalizeAcademicYear(options?.academicYear);
  const toYear = getNextPromotionYear(fromYear);
  const batchId = generateCleanId('promo');
  const path = `workspaces/${workspaceId}/students`;
  const hasUid = Boolean(auth.currentUser?.uid);
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  let count = 0;

  try {
    const CHUNK = 100;
    for (let i = 0; i < flatOps.length; i += CHUNK) {
      const slice = flatOps.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const op of slice) {
        const sRef = doc(db, path, op.student.id);
        const newRoll = Math.max(1, Math.min(5000, Math.round(Number(op.newRoll) || 1)));
        const oldRoll = Math.max(1, Math.min(5000, Math.round(Number(op.student.classRoll) || 1)));
        const oldType: 'existing' | 'new' =
          op.student.studentType === 'existing' ? 'existing' : 'new';
        const nextClassId = op.graduate ? op.fromClass.id : (op.toClass?.id || op.fromClass.id);
        const nextStatus: EnrollmentStatus = op.graduate ? 'graduated' : 'active';
        const nextYear = op.graduate ? fromYear : toYear;
        const nextStudentType: 'existing' | 'new' = op.markAsExisting ? 'existing' : oldType;
        const oldEnrollmentId = op.student.currentEnrollmentId || '';
        const enrId = generateCleanId('enr');

        const promoSnapshot = op.graduate
          ? {}
          : {
              promotedFromClassId: op.fromClass.id,
              promotedFromRoll: oldRoll,
              promotedFromYear: fromYear,
              promotedToYear: toYear,
              promotedAt: cal.dateKey,
              promotedFromStudentType: oldType,
              previousEnrollmentId: oldEnrollmentId,
              promotionBatchId: batchId,
            };

        const updates: Record<string, unknown> = {
          classId: nextClassId,
          classRoll: newRoll,
          academicYear: nextYear,
          enrollmentStatus: nextStatus,
          ...promoSnapshot,
          updatedAt: serverTimestamp(),
        };
        if (op.markAsExisting) updates.studentType = 'existing';
        if (hasUid) updates.currentEnrollmentId = enrId;
        batch.update(sRef, updates);

        batch.set(
          doc(db, 'workspaces', workspaceId, 'studentDirectory', op.student.id),
          buildStudentDirectoryFirestoreData(
            {
              ...op.student,
              admissionNo: sanitizeText(op.student.admissionNo || '—', 40) || '—',
              classId: nextClassId,
              classRoll: newRoll,
              studentType: nextStudentType,
              nameBn: sanitizeText(op.student.nameBn, 120) || 'শিক্ষার্থী',
              nameEn: sanitizeText(op.student.nameEn || '', 120),
              section: sanitizeText(op.student.section || 'ক', 40),
              admissionDate: sanitizeText(op.student.admissionDate || cal.dateKey, 30),
              academicYear: nextYear,
              enrollmentStatus: nextStatus,
              ...promoSnapshot,
              currentEnrollmentId: hasUid ? enrId : oldEnrollmentId,
            },
            serverTimestamp()
          )
        );

        if (hasUid) {
          batch.set(
            doc(db, 'workspaces', workspaceId, 'enrollmentHistory', enrId),
            buildEnrollmentHistoryWriteData({
              studentId: op.student.id,
              academicYear: nextYear,
              classId: nextClassId,
              section: op.student.section || 'ক',
              classRoll: newRoll,
              studentType: nextStudentType,
              status: op.graduate ? 'graduated' : 'promoted',
              eventType: op.graduate ? 'graduated' : 'promoted',
              startDate: cal.dateKey,
              endDate: op.graduate ? cal.dateKey : '',
              previousEnrollmentId: oldEnrollmentId,
              reason: op.graduate
                ? `${op.fromClass.nameBn} থেকে পাঠ সমাপ্ত / উত্তীর্ণ (${fromYear})`
                : `${op.fromClass.nameBn} থেকে ${op.toClass?.nameBn || ''}-তে উত্তীর্ণ (${fromYear}→${toYear})`,
              hijriOffsetDays,
            })
          );
        }
        count += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length * (hasUid ? 3 : 2));
    }

    const activeBatches = batches.filter((b) => b.items.length > 0);
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'সকল শ্রেণি অটো প্রোমোশন',
      locationEn: 'All-Class Auto Promotion',
      actionType: 'promotion',
      classId: activeBatches[0]?.toClass?.id || activeBatches[0]?.fromClass.id || '',
      summaryBn: `${activeBatches.length}টি শ্রেণির মোট ${count} জন শিক্ষার্থী অটো প্রোমোশন সম্পন্ন হয়েছে (${fromYear}→${toYear})`,
      summaryEn: `Auto-promoted ${count} students across ${activeBatches.length} classes (${fromYear}→${toYear})`,
      scope: 'academic',
      actorName,
      hijriOffsetDays,
    });
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return count;
  }
}

/**
 * Updates classRoll values (e.g., separating merit/roll positions) in batches,
 * writing only students whose roll number actually changed.
 */
export async function updateClassRollsAndPositions(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  cls: AcademicClass,
  changes: Array<{ student: StudentAdmission; newRoll: number }>
): Promise<number> {
  const dirty = changes
    .map((c) => ({
      student: c.student,
      newRoll: Math.max(1, Math.min(5000, Math.round(Number(c.newRoll) || 1))),
    }))
    .filter((c) => c.newRoll !== (Number(c.student.classRoll) || 0));

  if (dirty.length === 0) return 0;
  const path = `workspaces/${workspaceId}/students`;
  let updated = 0;

  try {
    const CHUNK = 150;
    for (let i = 0; i < dirty.length; i += CHUNK) {
      const slice = dirty.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const item of slice) {
        batch.update(doc(db, path, item.student.id), {
          classRoll: item.newRoll,
          updatedAt: serverTimestamp(),
        });
        batch.set(
          doc(db, 'workspaces', workspaceId, 'studentDirectory', item.student.id),
          buildStudentDirectoryFirestoreData(
            {
              ...item.student,
              admissionNo: sanitizeText(item.student.admissionNo || '—', 40) || '—',
              nameBn: sanitizeText(item.student.nameBn, 120) || 'শিক্ষার্থী',
              nameEn: sanitizeText(item.student.nameEn || '', 120),
              section: sanitizeText(item.student.section || 'ক', 40),
              classRoll: item.newRoll,
            },
            serverTimestamp()
          )
        );
        updated += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length * 2);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'রোল ও পজিশন বিন্যাস',
      locationEn: 'Roll & Position Update',
      actionType: 'student_edit',
      classId: cls.id,
      summaryBn: `${cls.nameBn}-তে ${updated} জন শিক্ষার্থীর রোল ও পজিশন হালনাগাদ হয়েছে`,
      summaryEn: `Updated rolls/positions for ${updated} students in ${cls.nameEn}`,
      scope: 'academic',
      actorName,
      hijriOffsetDays,
    });
    return updated;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return updated;
  }
}

export async function rollbackPromotedStudents(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  targetStudents: StudentAdmission[],
  options?: { reasonBn?: string }
): Promise<number> {
  if (targetStudents.length === 0) return 0;
  const path = `workspaces/${workspaceId}/students`;
  const hasUid = Boolean(auth.currentUser?.uid);
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  let count = 0;

  try {
    const CHUNK = 100;
    for (let i = 0; i < targetStudents.length; i += CHUNK) {
      const slice = targetStudents.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const stu of slice) {
        if (!stu.promotedFromClassId) continue;
        const sRef = doc(db, path, stu.id);
        const restoredClassId = stu.promotedFromClassId;
        const restoredRoll = stu.promotedFromRoll ?? 1;
        const restoredYear = normalizeAcademicYear(stu.promotedFromYear, cal.dateKey);
        const restoredType = stu.promotedFromStudentType || 'existing';
        const enrId = generateCleanId('enr');

        const updates: Record<string, unknown> = {
          classId: restoredClassId,
          classRoll: restoredRoll,
          academicYear: restoredYear,
          studentType: restoredType,
          enrollmentStatus: 'active',
          promotedFromClassId: '',
          promotedFromRoll: null,
          promotedFromYear: '',
          promotedToYear: '',
          promotedAt: '',
          promotedFromStudentType: '',
          previousEnrollmentId: '',
          promotionBatchId: '',
          updatedAt: serverTimestamp(),
        };
        if (hasUid && stu.previousEnrollmentId) {
          updates.currentEnrollmentId = stu.previousEnrollmentId;
        }
        batch.update(sRef, updates);

        batch.set(
          doc(db, 'workspaces', workspaceId, 'studentDirectory', stu.id),
          buildStudentDirectoryFirestoreData(
            {
              ...stu,
              admissionNo: sanitizeText(stu.admissionNo || '—', 40) || '—',
              nameBn: sanitizeText(stu.nameBn, 120) || 'শিক্ষার্থী',
              nameEn: sanitizeText(stu.nameEn || '', 120),
              section: sanitizeText(stu.section || 'ক', 40),
              classId: restoredClassId,
              classRoll: restoredRoll,
              academicYear: restoredYear,
              studentType: restoredType,
              enrollmentStatus: 'active',
              promotedFromClassId: '',
              promotedFromRoll: undefined,
              promotedFromYear: '',
              promotedToYear: '',
              promotedAt: '',
              promotedFromStudentType: undefined,
              previousEnrollmentId: '',
              promotionBatchId: '',
              currentEnrollmentId: hasUid && stu.previousEnrollmentId ? stu.previousEnrollmentId : stu.currentEnrollmentId,
            },
            serverTimestamp()
          )
        );

        if (hasUid) {
          batch.set(
            doc(db, 'workspaces', workspaceId, 'enrollmentHistory', enrId),
            buildEnrollmentHistoryWriteData({
              studentId: stu.id,
              academicYear: restoredYear,
              classId: restoredClassId,
              section: stu.section || 'ক',
              classRoll: restoredRoll,
              studentType: restoredType,
              status: 'active',
              eventType: 'restored',
              startDate: cal.dateKey,
              previousEnrollmentId: stu.currentEnrollmentId || '',
              reason: options?.reasonBn || 'প্রোমোশন রোলব্যাক (পূর্বের শ্রেণিতে ফেরত)',
              hijriOffsetDays,
            })
          );
        }
        count += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length * (hasUid ? 3 : 2));
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'প্রোমোশন রোলব্যাক',
      locationEn: 'Promotion Rollback',
      actionType: 'student_edit',
      summaryBn: `${count} জন শিক্ষার্থীর প্রোমোশন রোলব্যাক করে পূর্বের শ্রেণিতে ফিরিয়ে নেওয়া হয়েছে`,
      summaryEn: `Rolled back promotion for ${count} students`,
      scope: 'academic',
      actorName,
      hijriOffsetDays,
    });
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return count;
  }
}

