// এই ফাইলটি শিক্ষার্থীর ডকুমেন্ট টগল, আর্কাইভ, ডিলিট, পুনরুদ্ধার ও বার্ষিক শ্রেণি প্রোমোশন পরিচালনা করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { computeDocStatus, getApplicableDocs } from '../i18n';
import { normalizeAcademicYear } from '../enrollmentHistory';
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
      { docStatus, updatedAt: serverTimestamp() },
      { merge: true }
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
    await fsUpdateDoc(doc(db, path), {
      enrollmentStatus: status,
      updatedAt: serverTimestamp(),
    });
    await fsSetDoc(
      doc(db, 'workspaces', workspaceId, 'studentDirectory', studentId),
      { enrollmentStatus: status, updatedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => undefined);
    await fsSetDoc(doc(db, 'workspaces', workspaceId, 'enrollmentHistory', generateCleanId('enr')), {
      studentId,
      academicYear: normalizeAcademicYear(options?.academicYear || existing?.academicYear),
      classId: existing?.classId || '',
      section: existing?.section || 'ক',
      classRoll: Number(existing?.classRoll) || 1,
      admissionNo: existing?.admissionNo || '',
      status,
      eventType: status === 'transferred' ? 'transferred' : status === 'dropped' ? 'dropped' : status === 'graduated' ? 'graduated' : 'archived',
      note: sanitizeText(options?.note || 'তালিকা থেকে আর্কাইভ করা হয়েছে', 240),
      actorUid: auth.currentUser?.uid || '',
      actorEmail: sanitizeText(auth.currentUser?.email || '', 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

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
    await fsUpdateDoc(doc(db, path), {
      enrollmentStatus: 'active',
      updatedAt: serverTimestamp(),
    });
    await fsSetDoc(
      doc(db, 'workspaces', workspaceId, 'studentDirectory', studentId),
      { enrollmentStatus: 'active', updatedAt: serverTimestamp() },
      { merge: true }
    ).catch(() => undefined);
    await fsSetDoc(doc(db, 'workspaces', workspaceId, 'enrollmentHistory', generateCleanId('enr')), {
      studentId,
      academicYear: normalizeAcademicYear(options?.academicYear || existing?.academicYear),
      classId: existing?.classId || '',
      section: existing?.section || 'ক',
      classRoll: Number(existing?.classRoll) || 1,
      admissionNo: existing?.admissionNo || '',
      status: 'active',
      eventType: 'restored',
      note: 'আবার সক্রিয় তালিকায় ফেরানো হয়েছে',
      actorUid: auth.currentUser?.uid || '',
      actorEmail: sanitizeText(auth.currentUser?.email || '', 160),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }).catch(() => undefined);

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
  const academicYear = normalizeAcademicYear(options?.academicYear);
  const path = `workspaces/${workspaceId}/students`;
  let count = 0;

  try {
    const CHUNK = 100;
    for (let i = 0; i < items.length; i += CHUNK) {
      const slice = items.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const item of slice) {
        const sRef = doc(db, path, item.student.id);
        const newRoll = Math.max(1, Math.min(5000, Math.round(Number(item.newRoll) || 1)));
        const updates: Record<string, unknown> = {
          classId: toClass.id,
          classRoll: newRoll,
          academicYear,
          enrollmentStatus: 'active',
          updatedAt: serverTimestamp(),
        };
        if (item.markAsExisting) updates.studentType = 'existing';
        batch.update(sRef, updates);
        batch.set(
          doc(db, 'workspaces', workspaceId, 'studentDirectory', item.student.id),
          { classId: toClass.id, classRoll: newRoll, enrollmentStatus: 'active', updatedAt: serverTimestamp() },
          { merge: true }
        );
        batch.set(
          doc(db, 'workspaces', workspaceId, 'enrollmentHistory', generateCleanId('enr')),
          {
            studentId: item.student.id,
            academicYear,
            classId: toClass.id,
            section: item.student.section || 'ক',
            classRoll: newRoll,
            admissionNo: item.student.admissionNo || '',
            status: 'promoted',
            eventType: 'promoted',
            note: `${fromClass.nameBn} থেকে ${toClass.nameBn}-তে উত্তীর্ণ`,
            actorUid: auth.currentUser?.uid || '',
            actorEmail: sanitizeText(auth.currentUser?.email || actorName, 160),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          }
        );
        count += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length * 3);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'বার্ষিক শ্রেণি প্রোমোশন',
      locationEn: 'Class Promotion',
      actionType: 'promotion',
      classId: toClass.id,
      summaryBn: `${fromClass.nameBn} থেকে ${count} জন শিক্ষার্থী ${toClass.nameBn}-তে উত্তীর্ণ হয়েছে`,
      summaryEn: `Promoted ${count} students from ${fromClass.nameEn} to ${toClass.nameEn}`,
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
