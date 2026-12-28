// এই ফাইলটি একসাথে একাধিক পুরনো বা নতুন শিক্ষার্থী ব্যাচ আকারে ভর্তি ও ডিরেক্টরি সিঙ্ক করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { buildStudentDirectoryFirestoreData } from '../authAccess';
import { getDualCalendarSnapshot } from '../calendar';
import { normalizeAcademicYear } from '../enrollmentHistory';
import { fsWriteBatch, generateCleanId, recordUsageWrites, sanitizeText } from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { AcademicClass, StudentAdmission } from '../../types/madrasa';

export interface BatchExistingStudentInput {
  classId?: string;
  classRoll: number;
  nameBn: string;
  nameEn?: string;
  section?: string;
  guardianName: string;
  guardianPhone?: string;
  guardianRelation?: string;
  fatherName: string;
  motherName: string;
  birthDate?: string;
  address: string;
  admissionNo?: string;
}

export async function saveBatchExistingStudents(
  workspaceId: string,
  actorName: string,
  cls: AcademicClass,
  existingInClass: StudentAdmission[],
  rows: BatchExistingStudentInput[],
  hijriOffsetDays = 0,
  options?: { academicYear?: string }
): Promise<number> {
  const validRows = rows.filter((r) => r.nameBn && r.nameBn.trim());
  if (validRows.length === 0) return 0;

  const path = `workspaces/${workspaceId}/students`;
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const year = normalizeAcademicYear(options?.academicYear, cal.dateKey);
  let nextRoll = existingInClass.reduce((max, s) => Math.max(max, Number(s.classRoll) || 0), 0);
  let written = 0;

  try {
    const CHUNK = 120;
    for (let i = 0; i < validRows.length; i += CHUNK) {
      const slice = validRows.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const row of slice) {
        const id = generateCleanId('stu');
        nextRoll += 1;
        const roll =
          row.classRoll && Number(row.classRoll) > 0
            ? Math.max(1, Math.min(5000, Math.round(Number(row.classRoll))))
            : nextRoll;
        const cleanClassId = sanitizeText(row.classId || cls.id, 64).replace(/[^a-zA-Z0-9_-]/g, '') || cls.id;
        const nameBn = sanitizeText(row.nameBn, 120);
        const nameEn = sanitizeText(row.nameEn || '', 120);
        const section = sanitizeText(row.section || 'ক', 40);
        const admissionNo = sanitizeText(
          row.admissionNo || `${year}-${String(cls.order ?? 1).padStart(2, '0')}${String(roll).padStart(3, '0')}`,
          40
        );

        const stuData = {
          admissionNo,
          classRoll: roll,
          studentType: 'existing' as const,
          nameBn,
          nameEn,
          fatherName: sanitizeText(row.fatherName || '', 120),
          motherName: sanitizeText(row.motherName || '', 120),
          birthDate: sanitizeText(row.birthDate || '', 30),
          birthRegNo: '',
          bloodGroup: '',
          classId: cleanClassId,
          section,
          guardianName: sanitizeText(row.guardianName || '', 120),
          guardianRelation: sanitizeText(row.guardianRelation || '', 60),
          guardianPhone: sanitizeText(row.guardianPhone || '', 25),
          guardianPhone2: '',
          siblingGroupId: '',
          siblingFeeRole: 'auto' as const,
          address: sanitizeText(row.address || '', 300),
          admissionDate: cal.dateKey,
          hijriDateLabel: cal.hijri.fullBn,
          entryTime24: cal.time24,
          submittedDocIds: [],
          docStatus: 'pending' as const,
          notes: 'ব্যাচ তালিকার মাধ্যমে যুক্ত',
          academicYear: year,
          enrollmentStatus: 'active' as const,
          createdBy: sanitizeText(auth.currentUser?.uid || actorName, 128) || 'office',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };

        batch.set(doc(db, path, id), stuData);
        batch.set(
          doc(db, 'workspaces', workspaceId, 'studentDirectory', id),
          buildStudentDirectoryFirestoreData(
            {
              id,
              ...stuData,
              createdAt: null,
              updatedAt: null,
            } as StudentAdmission,
            serverTimestamp()
          )
        );
        written += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length * 2);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'students',
      locationBn: 'একসাথে শিক্ষার্থী এন্ট্রি',
      locationEn: 'Batch Student Entry',
      actionType: 'admission',
      classId: cls.id,
      summaryBn: `${cls.nameBn}: একসাথে ${written} জন শিক্ষার্থী যুক্ত হয়েছে`,
      summaryEn: `Batch added ${written} existing students to ${cls.nameEn}`,
      scope: 'academic',
      actorName,
      hijriOffsetDays,
    });
    return written;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return written;
  }
}
