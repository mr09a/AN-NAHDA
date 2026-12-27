// এই ফাইলটি ছুটির তালিকা (holidays) ও নোটিশ বোর্ড (notices) সংরক্ষণ, ডিফল্ট ছুটি সিড ও মুছে ফেলার কাজ করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from '../firebase';
import { DEFAULT_2026_HOLIDAYS, DEFAULT_2027_HOLIDAYS } from '../i18n';
import {
  fsDeleteDoc,
  fsSetDoc,
  fsWriteBatch,
  generateCleanId,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { HolidayEntryPayload, NoticeEntryPayload } from '../../types/madrasa';

export async function saveHolidayEntry(
  workspaceId: string,
  payload: HolidayEntryPayload & { id?: string }
): Promise<string> {
  const id = (payload.id || generateCleanId('hol')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/holidays/${id}`;
  try {
    await fsSetDoc(
      doc(db, path),
      {
        titleBn: sanitizeText(payload.titleBn, 160),
        titleEn: sanitizeText(payload.titleEn || '', 160),
        startDate: sanitizeText(payload.startDate, 20),
        endDate: sanitizeText(payload.endDate || payload.startDate, 20),
        category: payload.category || 'madrasa',
        notes: sanitizeText(payload.notes || '', 300),
        updatedBy: sanitizeText(auth.currentUser?.email || auth.currentUser?.uid || 'office', 160),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'holidays',
      locationBn: 'ছুটির তালিকা',
      locationEn: 'Holidays',
      actionType: 'holiday',
      targetId: id,
      targetLabel: payload.titleBn,
      summaryBn: `ছুটি সংরক্ষিত হয়েছে: ${payload.titleBn}`,
      summaryEn: `Saved holiday ${payload.titleEn || payload.titleBn}`,
      scope: 'academic',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function deleteHolidayEntry(workspaceId: string, holidayId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/holidays/${holidayId}`;
  try {
    await fsDeleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function seedDefaultHolidays(
  workspaceId: string,
  year: '2026' | '2027' = '2026'
): Promise<number> {
  const list = year === '2027' ? DEFAULT_2027_HOLIDAYS : DEFAULT_2026_HOLIDAYS;
  const path = `workspaces/${workspaceId}/holidays`;
  try {
    const batch = fsWriteBatch(db);
    let count = 0;
    for (const h of list) {
      const id = `hol-${year}-${count + 1}`;
      batch.set(doc(db, path, id), {
        ...h,
        updatedBy: sanitizeText(auth.currentUser?.email || 'office', 160),
        updatedAt: serverTimestamp(),
      });
      count += 1;
    }
    await batch.commit();
    recordUsageWrites(count);
    return count;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return 0;
  }
}

export async function seedDefault2026Holidays(workspaceId: string): Promise<number> {
  return seedDefaultHolidays(workspaceId, '2026');
}

export async function saveNoticeEntry(
  workspaceId: string,
  payload: NoticeEntryPayload & { id?: string }
): Promise<string> {
  const id = (payload.id || generateCleanId('ntc')).replace(/[^a-zA-Z0-9_-]/g, '');
  const path = `workspaces/${workspaceId}/notices/${id}`;
  try {
    await fsSetDoc(
      doc(db, path),
      {
        titleBn: sanitizeText(payload.titleBn, 160),
        titleEn: sanitizeText(payload.titleEn || '', 160),
        bodyBn: sanitizeText(payload.bodyBn, 1500),
        audience: payload.audience || 'all',
        dateKey: sanitizeText(payload.dateKey, 20),
        isPinned: Boolean(payload.isPinned),
        postedBy: sanitizeText(auth.currentUser?.displayName || auth.currentUser?.email || 'মাদ্রাসা অফিস', 160),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'notices',
      locationBn: 'নোটিশ বোর্ড',
      locationEn: 'Notice Board',
      actionType: 'notice',
      targetId: id,
      targetLabel: payload.titleBn,
      summaryBn: `নোটিশ প্রকাশিত হয়েছে: ${payload.titleBn}`,
      summaryEn: `Posted notice ${payload.titleEn || payload.titleBn}`,
      scope: 'academic',
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function deleteNoticeEntry(workspaceId: string, noticeId: string): Promise<void> {
  const path = `workspaces/${workspaceId}/notices/${noticeId}`;
  try {
    await fsDeleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}
