// এই ফাইলটি শ্রেণির দৈনিক রুটিন (routines) সংরক্ষণ, ডিফল্ট রুটিন সিড, সময় মানসম্মতকরণ ও CSV এক্সপোর্টের কাজ করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_ALIA_ROUTINE_TEMPLATE, STANDARD_ROUTINE_TIME_SLOTS } from '../i18n';
import { sanitizeCsvCell } from '../security';
import { downloadTextFile } from '../printDocument';
import {
  fsDeleteDoc,
  fsSetDoc,
  fsWriteBatch,
  generateCleanId,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type {
  AcademicClass,
  LangMode,
  RoutineEntry,
  RoutineEntryPayload,
  WeekdayKey,
} from '../../types/madrasa';

export async function saveRoutineEntry(
  workspaceId: string,
  payload: RoutineEntryPayload & { id?: string }
): Promise<string> {
  const id = (payload.id || generateCleanId('rtn')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/routines/${id}`;
  try {
    await fsSetDoc(
      doc(db, path),
      {
        dayOfWeek: payload.dayOfWeek,
        periodOrder: Math.max(1, Math.min(20, Math.round(Number(payload.periodOrder) || 1))),
        startTime: sanitizeText(payload.startTime || '09:00', 10),
        endTime: sanitizeText(payload.endTime || '09:45', 10),
        classId: sanitizeText(payload.classId, 64),
        subjectBn: sanitizeText(payload.subjectBn, 120),
        subjectEn: sanitizeText(payload.subjectEn || '', 120),
        teacherName: sanitizeText(payload.teacherName || 'নির্ধারিত নয়', 120),
        room: sanitizeText(payload.room || '', 40),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'routine',
      locationBn: 'ক্লাস রুটিন',
      locationEn: 'Class Routine',
      actionType: 'routine',
      classId: payload.classId,
      targetId: id,
      targetLabel: payload.subjectBn,
      summaryBn: `${payload.classId} রুটিন (${payload.dayOfWeek}): ${payload.subjectBn} সংরক্ষিত হয়েছে`,
      summaryEn: `Saved routine entry ${payload.subjectBn}`,
      scope: 'academic',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function deleteRoutineEntry(workspaceId: string, entryId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/routines/${entryId}`;
  try {
    await fsDeleteDoc(doc(db, path));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'routine',
      locationBn: 'ক্লাস রুটিন',
      locationEn: 'Class Routine',
      actionType: 'routine',
      targetId: entryId,
      summaryBn: `রুটিন পিরিয়ড মুছে ফেলা হয়েছে`,
      summaryEn: `Deleted routine entry ${entryId}`,
      scope: 'academic',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function deleteAllRoutineEntriesBatch(
  workspaceId: string,
  entryIds: string[]
): Promise<number> {
  const uniqueIds = Array.from(new Set(entryIds.filter(Boolean)));
  if (uniqueIds.length === 0) return 0;
  const path = `workspaces/${workspaceId}/routines`;
  const CHUNK = 400;
  let deleted = 0;
  try {
    for (let i = 0; i < uniqueIds.length; i += CHUNK) {
      const slice = uniqueIds.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const id of slice) {
        batch.delete(doc(db, path, id));
      }
      await batch.commit();
      deleted += slice.length;
      recordUsageWrites(slice.length);
    }
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'routine',
      locationBn: 'ক্লাস রুটিন',
      locationEn: 'Class Routine',
      actionType: 'routine',
      targetId: 'batch_delete_all',
      targetLabel: `${deleted} periods`,
      summaryBn: `পুরনো রুটিনের মোট ${deleted}টি পিরিয়ড ব্যাচ আকারে মুছে ফেলা হয়েছে`,
      summaryEn: `Batch deleted ${deleted} routine periods`,
      scope: 'academic',
    });
    return deleted;
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
    return deleted;
  }
}

export async function seedDefaultRoutineForClass(
  workspaceId: string,
  classId: string
): Promise<number> {
  const path = `workspaces/${workspaceId}/routines`;
  const days: WeekdayKey[] = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu'];
  let written = 0;
  try {
    const batch = fsWriteBatch(db);
    for (const day of days) {
      for (const tpl of DEFAULT_ALIA_ROUTINE_TEMPLATE) {
        const id = `${classId}_${day}_p${tpl.periodOrder}`.replace(/[^a-zA-Z0-9_-]/g, '');
        batch.set(doc(db, path, id), {
          dayOfWeek: day,
          periodOrder: tpl.periodOrder,
          startTime: tpl.startTime,
          endTime: tpl.endTime,
          classId,
          subjectBn: tpl.subjectBn,
          subjectEn: tpl.subjectEn,
          teacherName: 'নির্ধারিত নয়',
          room: '',
          updatedAt: serverTimestamp(),
        });
        written += 1;
      }
    }
    await batch.commit();
    recordUsageWrites(written);
    return written;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}

export async function standardizeAllRoutineTimes(
  workspaceId: string,
  routines: RoutineEntry[]
): Promise<number> {
  const path = `workspaces/${workspaceId}/routines`;
  const updates = routines.filter((r) => {
    const slot = STANDARD_ROUTINE_TIME_SLOTS[r.periodOrder];
    return slot && (r.startTime !== slot[0] || r.endTime !== slot[1]);
  });
  if (updates.length === 0) return 0;

  try {
    const CHUNK = 300;
    for (let i = 0; i < updates.length; i += CHUNK) {
      const slice = updates.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const r of slice) {
        const slot = STANDARD_ROUTINE_TIME_SLOTS[r.periodOrder]!;
        batch.update(doc(db, path, r.id), {
          startTime: slot[0],
          endTime: slot[1],
          updatedAt: serverTimestamp(),
        });
      }
      await batch.commit();
      recordUsageWrites(slice.length);
    }
    return updates.length;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}

export function exportRoutineCsv(
  routines: RoutineEntry[],
  classes: AcademicClass[],
  lang: LangMode = 'bn',
  onNotify?: (msg: string) => void
): void {
  const clsMap = new Map(classes.map((c) => [c.id, lang === 'bn' ? c.nameBn : c.nameEn]));
  const headers = ['Day', 'Period', 'StartTime', 'EndTime', 'Class', 'Subject', 'Teacher', 'Room'];
  const lines = [headers.map(sanitizeCsvCell).join(',')];
  for (const r of routines) {
    lines.push(
      [
        r.dayOfWeek,
        r.periodOrder,
        r.startTime,
        r.endTime,
        clsMap.get(r.classId) || r.classId,
        lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn,
        r.teacherName,
        r.room || '',
      ]
        .map(sanitizeCsvCell)
        .join(',')
    );
  }
  downloadTextFile({
    content: lines.join('\r\n'),
    filename: `annahda-routine-${new Date().toISOString().slice(0, 10)}.csv`,
    mimeType: 'text/csv;charset=utf-8',
    lang,
    onNotify,
    prependUtf8Bom: true,
    successMessageBn: 'ক্লাস রুটিন CSV ডাউনলোড হয়েছে',
    successMessageEn: 'Routine CSV downloaded',
  });
}
