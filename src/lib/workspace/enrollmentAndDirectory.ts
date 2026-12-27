// এই ফাইলটি শিক্ষার্থীর ভর্তির ইতিহাস (enrollmentHistory) ও শিক্ষকদের জন্য নিরাপদ ডিরেক্টরি (studentDirectory) ব্যাকফিল ও তালিকাভুক্তির কাজ করে।
import { collection, doc, limit, query, serverTimestamp, where } from 'firebase/firestore';
import { buildStudentDirectoryFirestoreData } from '../authAccess';
import { getDualCalendarSnapshot } from '../calendar';
import { enrollmentBackfillId, normalizeAcademicYear, sortEnrollmentHistory } from '../enrollmentHistory';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { fsGetDocs, fsWriteBatch, recordUsageWrites, sanitizeText } from './firestoreCounted';
import type {
  EnrollmentEventType,
  EnrollmentStatus,
  StudentAdmission,
  StudentEnrollmentHistory,
  StudentType,
} from '../../types/madrasa';

export function buildEnrollmentHistoryWriteData(params: {
  studentId: string;
  academicYear?: string | null;
  classId: string;
  section?: string;
  classRoll?: number;
  studentType?: StudentType;
  status: EnrollmentStatus;
  eventType: EnrollmentEventType;
  startDate?: string;
  endDate?: string;
  previousEnrollmentId?: string;
  reason?: string;
  hijriOffsetDays?: number;
}): Record<string, unknown> {
  const cal = getDualCalendarSnapshot(new Date(), params.hijriOffsetDays || 0);
  const year = normalizeAcademicYear(params.academicYear, params.startDate || cal.dateKey);
  const safeRoll = Math.max(1, Math.min(5000, Math.round(Number(params.classRoll) || 1)));
  return {
    studentId: sanitizeText(params.studentId, 128),
    academicYear: year,
    classId: sanitizeText(params.classId, 64).replace(/[^a-zA-Z0-9_-]/g, '') || 'play',
    section: sanitizeText(params.section || 'ক', 40),
    classRoll: safeRoll,
    studentType: params.studentType === 'existing' ? 'existing' : 'new',
    status: params.status,
    eventType: params.eventType,
    startDate: sanitizeText(params.startDate || cal.dateKey, 30) || cal.dateKey,
    endDate: sanitizeText(params.endDate || '', 30),
    previousEnrollmentId: sanitizeText(params.previousEnrollmentId || '', 128),
    changedByUid: sanitizeText(auth.currentUser?.uid || '', 128),
    reason: sanitizeText(params.reason || '', 300),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function listStudentEnrollmentHistory(
  workspaceId: string,
  studentId: string
): Promise<StudentEnrollmentHistory[]> {
  const path = `workspaces/${workspaceId}/enrollmentHistory`;
  try {
    const q = query(collection(db, path), where('studentId', '==', studentId), limit(50));
    const snap = await fsGetDocs(q);
    const rows = snap.docs.map(
      (d) =>
        ({
          id: d.id,
          ...(d.data() as Omit<StudentEnrollmentHistory, 'id'>),
        }) as StudentEnrollmentHistory
    );
    return sortEnrollmentHistory(rows);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function backfillEnrollmentHistory(
  workspaceId: string,
  academicYear?: string
): Promise<number> {
  const path = `workspaces/${workspaceId}/enrollmentHistory`;
  try {
    if (!auth.currentUser?.uid) return 0;
    const [studentsSnap, existingSnap] = await Promise.all([
      fsGetDocs(query(collection(db, 'workspaces', workspaceId, 'students'), limit(1000))),
      fsGetDocs(query(collection(db, path), limit(2000))).catch(() => null),
    ]);
    const existingIds = new Set(existingSnap ? existingSnap.docs.map((d) => d.id) : []);
    const toWrite: Array<{ id: string; data: Record<string, unknown> }> = [];

    for (const sDoc of studentsSnap.docs) {
      const student = {
        id: sDoc.id,
        ...(sDoc.data() as Omit<StudentAdmission, 'id'>),
      } as StudentAdmission;
      const year = normalizeAcademicYear(
        student.academicYear || academicYear,
        student.admissionDate
      );
      const id = enrollmentBackfillId(student.id, year);
      if (existingIds.has(id)) continue;
      toWrite.push({
        id,
        data: buildEnrollmentHistoryWriteData({
          studentId: student.id,
          academicYear: year,
          classId: student.classId,
          section: student.section || 'ক',
          classRoll: Number(student.classRoll) || 1,
          studentType: student.studentType,
          status: student.enrollmentStatus || 'active',
          eventType: 'backfill',
          startDate: student.admissionDate,
          previousEnrollmentId: student.currentEnrollmentId || '',
          reason: 'আগের রেকর্ড থেকে ইতিহাস তৈরি',
        }),
      });
    }

    const CHUNK = 400;
    for (let i = 0; i < toWrite.length; i += CHUNK) {
      const batch = fsWriteBatch(db);
      const slice = toWrite.slice(i, i + CHUNK);
      for (const item of slice) {
        batch.set(doc(db, path, item.id), item.data);
      }
      await batch.commit();
      recordUsageWrites(slice.length);
    }
    return toWrite.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}

export async function backfillStudentDirectory(workspaceId: string): Promise<number> {
  const path = `workspaces/${workspaceId}/studentDirectory`;
  try {
    const snap = await fsGetDocs(
      query(collection(db, 'workspaces', workspaceId, 'students'), limit(1000))
    );
    const docs = snap.docs.map((d) => {
      const student = {
        id: d.id,
        ...(d.data() as Omit<StudentAdmission, 'id'>),
      } as StudentAdmission;
      return {
        id: d.id,
        entry: buildStudentDirectoryFirestoreData(student, serverTimestamp()),
      };
    });

    const CHUNK = 400;
    for (let i = 0; i < docs.length; i += CHUNK) {
      const batch = fsWriteBatch(db);
      const slice = docs.slice(i, i + CHUNK);
      for (const item of slice) {
        batch.set(doc(db, path, item.id), item.entry);
      }
      await batch.commit();
      recordUsageWrites(slice.length);
    }
    return docs.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}
