// এই ফাইলটি শিক্ষার্থীর ডকুমেন্ট টগল, আর্কাইভ, ডিলিট, পুনরুদ্ধার ও বার্ষিক শ্রেণি প্রোমোশন পরিচালনা করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { buildStudentDirectoryFirestoreData } from '../authAccess';
import { getDualCalendarSnapshot } from '../calendar';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { computeDocStatus, getApplicableDocs } from '../i18n';
import { normalizeAcademicYear } from '../enrollmentHistory';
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
  const academicYear = normalizeAcademicYear(options?.academicYear);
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
        const nextStudentType = item.markAsExisting
          ? 'existing'
          : item.student.studentType === 'existing'
            ? 'existing'
            : 'new';
        const enrId = generateCleanId('enr');
        const updates: Record<string, unknown> = {
          classId: toClass.id,
          classRoll: newRoll,
          academicYear,
          enrollmentStatus: 'active',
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
              academicYear,
              enrollmentStatus: 'active',
              currentEnrollmentId: hasUid ? enrId : item.student.currentEnrollmentId || '',
            },
            serverTimestamp()
          )
        );

        if (hasUid) {
          batch.set(
            doc(db, 'workspaces', workspaceId, 'enrollmentHistory', enrId),
            buildEnrollmentHistoryWriteData({
              studentId: item.student.id,
              academicYear,
              classId: toClass.id,
              section: item.student.section || 'ক',
              classRoll: newRoll,
              studentType: nextStudentType,
              status: 'promoted',
              eventType: 'promoted',
              startDate: cal.dateKey,
              previousEnrollmentId: item.student.currentEnrollmentId || '',
              reason: `${fromClass.nameBn} থেকে ${toClass.nameBn}-তে উত্তীর্ণ`,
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
