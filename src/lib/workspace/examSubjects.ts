// এই ফাইলটি শ্রেণিভিত্তিক পরীক্ষার বিষয় (examSubjects) সিড করা, যোগ/আপডেট ও মুছে ফেলার কাজ করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { buildCanonicalExamSubjectsForClass } from '../curriculum';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  fsDeleteDoc,
  fsSetDoc,
  fsWriteBatch,
  generateCleanId,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { ExamSubject } from '../../types/madrasa';

export async function seedBoardSubjectsForClass(
  workspaceId: string,
  classId: string,
  existingSubjectIds: string[] = []
): Promise<number> {
  const path = `workspaces/${workspaceId}/examSubjects`;
  const canonical = buildCanonicalExamSubjectsForClass(classId);
  const canonicalIds = new Set(canonical.map((s) => s.id));
  try {
    const batch = fsWriteBatch(db);
    let writes = 0;
    for (const oldId of existingSubjectIds) {
      if (oldId && !canonicalIds.has(oldId)) {
        batch.delete(doc(db, path, oldId));
        writes += 1;
      }
    }
    for (const subj of canonical) {
      batch.set(doc(db, path, subj.id), {
        classId: subj.classId,
        code: subj.code,
        nameBn: subj.nameBn,
        nameEn: subj.nameEn,
        fullMarks: subj.fullMarks,
        writtenMarks: subj.writtenMarks,
        mcqMarks: subj.mcqMarks,
        oralPracticalMarks: subj.oralPracticalMarks,
        passMarks: subj.passMarks,
        order: subj.order,
        ...(subj.isOptional ? { isOptional: true } : {}),
        updatedAt: serverTimestamp(),
      });
      writes += 1;
    }
    await batch.commit();
    recordUsageWrites(writes);
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'বোর্ড বিষয় সিঙ্ক',
      locationEn: 'Seed Board Subjects',
      actionType: 'exam_subject',
      classId,
      summaryBn: `${classId}-এর জন্য ${canonical.length}টি আদর্শ বোর্ড বিষয় হালনাগাদ হয়েছে`,
      summaryEn: `Synced ${canonical.length} board subjects for ${classId}`,
      scope: 'academic',
    });
    return canonical.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}

export async function saveExamSubject(
  workspaceId: string,
  payload: Omit<ExamSubject, 'id' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const id = (payload.id || generateCleanId('subj')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/examSubjects/${id}`;
  const fullMarks = Math.max(10, Math.min(200, Math.round(Number(payload.fullMarks) || 100)));
  const writtenMarks = Math.max(0, Math.min(fullMarks, Math.round(Number(payload.writtenMarks) || 0)));
  const mcqMarks = Math.max(0, Math.min(fullMarks, Math.round(Number(payload.mcqMarks) || 0)));
  const oralPracticalMarks = Math.max(
    0,
    Math.min(fullMarks, Math.round(Number(payload.oralPracticalMarks) || 0))
  );
  const passMarks = Math.max(
    1,
    Math.min(fullMarks, Math.round(Number(payload.passMarks) || Math.ceil(fullMarks * 0.33)))
  );
  try {
    await fsSetDoc(
      doc(db, path),
      {
        classId: sanitizeText(payload.classId, 64),
        code: sanitizeText(payload.code || '', 20),
        nameBn: sanitizeText(payload.nameBn, 120) || 'বিষয়',
        nameEn: sanitizeText(payload.nameEn, 120) || 'Subject',
        fullMarks,
        writtenMarks,
        mcqMarks,
        oralPracticalMarks,
        passMarks,
        order: Math.max(1, Math.min(50, Math.round(Number(payload.order) || 1))),
        isOptional: Boolean(payload.isOptional),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'বিষয় সেটিংস',
      locationEn: 'Exam Subject Settings',
      actionType: 'exam_subject',
      classId: payload.classId,
      targetId: id,
      targetLabel: payload.nameBn,
      summaryBn: `${payload.nameBn} (পূর্ণমান ${fullMarks}) সংরক্ষিত হয়েছে`,
      summaryEn: `Saved subject ${payload.nameEn || payload.nameBn}`,
      scope: 'academic',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function removeExamSubject(workspaceId: string, subjectId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/examSubjects/${subjectId}`;
  try {
    await fsDeleteDoc(doc(db, path));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'বিষয় সেটিংস',
      locationEn: 'Exam Subject Settings',
      actionType: 'exam_subject',
      targetId: subjectId,
      summaryBn: `পরীক্ষার বিষয় (${subjectId}) মুছে ফেলা হয়েছে`,
      summaryEn: `Removed subject ${subjectId}`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
