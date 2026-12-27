// এই ফাইলটি অভিভাবক বার্তা (guardianMessages), আয়-ব্যয় হিসাব (accountEntries) ও কাস্টম খাত (accountCategories) পরিচালনা করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { getDualCalendarSnapshot } from '../calendar';
import {
  fsDeleteDoc,
  fsSetDoc,
  fsUpdateDoc,
  fsWriteBatch,
  generateCleanId,
  recordUsageWrites,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type {
  AccountEntry,
  AccountEntryKind,
  AccountEntryPayload,
  GuardianMessagePayload,
} from '../../types/madrasa';

export async function sendGuardianMessages(
  workspaceId: string,
  actor: { uid: string; name: string; email: string },
  hijriOffsetDays: number,
  studentIds: string[],
  payload: GuardianMessagePayload
): Promise<number> {
  const uniqueIds = Array.from(new Set(studentIds.filter(Boolean))).slice(0, 200);
  if (uniqueIds.length === 0) return 0;
  const path = `workspaces/${workspaceId}/guardianMessages`;
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  let sent = 0;

  try {
    const CHUNK = 150;
    for (let i = 0; i < uniqueIds.length; i += CHUNK) {
      const slice = uniqueIds.slice(i, i + CHUNK);
      const batch = fsWriteBatch(db);
      for (const studentId of slice) {
        const id = generateCleanId('msg');
        batch.set(doc(db, path, id), {
          studentId: sanitizeText(studentId, 128),
          type: payload.type || 'general',
          titleBn: sanitizeText(payload.titleBn, 160),
          bodyBn: sanitizeText(payload.bodyBn, 1200),
          dateKey: cal.dateKey,
          time24: cal.time24,
          hijriDateLabel: cal.hijri.fullBn,
          readByGuardian: false,
          sentByUid: sanitizeText(actor.uid, 128),
          sentByName: sanitizeText(actor.name || actor.email || 'মাদ্রাসা অফিস', 120),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        sent += 1;
      }
      await batch.commit();
      recordUsageWrites(slice.length);
    }

    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'messages',
      locationBn: 'অভিভাবক বার্তা প্রেরণ',
      locationEn: 'Guardian Messages',
      actionType: 'message',
      summaryBn: `${sent} জন শিক্ষার্থীর অভিভাবকের কাছে বার্তা পাঠানো হয়েছে: ${payload.titleBn}`,
      summaryEn: `Sent guardian message to ${sent} students`,
      scope: 'academic',
      actorUid: actor.uid,
      actorName: actor.name,
      actorEmail: actor.email,
      hijriOffsetDays,
    });
    return sent;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return sent;
  }
}

export async function markGuardianMessageRead(
  workspaceId: string,
  messageId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardianMessages/${messageId}`;
  try {
    await fsUpdateDoc(doc(db, path), {
      readByGuardian: true,
      readAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteGuardianMessage(
  workspaceId: string,
  messageId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardianMessages/${messageId}`;
  try {
    await fsDeleteDoc(doc(db, path));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function saveAccountEntry(
  workspaceId: string,
  actor: { uid: string; name: string; email: string },
  hijriOffsetDays: number,
  payload: AccountEntryPayload
): Promise<string> {
  const id = generateCleanId('acc');
  const path = `workspaces/${workspaceId}/accountEntries/${id}`;
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const amount = Math.max(0, Math.round(Number(payload.amount) || 0));
  if (amount <= 0) {
    throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
  }
  const kind: AccountEntryKind = payload.kind === 'income' ? 'income' : 'expense';
  try {
    await fsSetDoc(doc(db, path), {
      kind,
      category: sanitizeText(payload.category || (kind === 'income' ? 'অন্যান্য আয়' : 'অন্যান্য ব্যয়'), 120),
      amount,
      dateKey: sanitizeText(payload.dateKey || cal.dateKey, 20),
      hijriDateLabel: cal.hijri.fullBn,
      method: payload.method || 'cash',
      notes: sanitizeText(payload.notes || '', 400),
      status: 'active',
      createdByUid: sanitizeText(actor.uid, 128),
      createdByName: sanitizeText(actor.name || actor.email || 'মাদ্রাসা অফিস', 120),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'accounts',
      locationBn: kind === 'income' ? 'আয় এন্ট্রি' : 'ব্যয় এন্ট্রি',
      locationEn: kind === 'income' ? 'Income Entry' : 'Expense Entry',
      actionType: 'message',
      targetId: id,
      targetLabel: payload.category,
      summaryBn: `${kind === 'income' ? 'আয়' : 'ব্যয়'}: ${payload.category} — ৳${amount}`,
      summaryEn: `${kind}: ${payload.category} — BDT ${amount}`,
      scope: 'office',
      actorUid: actor.uid,
      actorName: actor.name,
      actorEmail: actor.email,
      hijriOffsetDays,
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function voidAccountEntry(
  workspaceId: string,
  actor: { uid: string; name: string; email: string },
  hijriOffsetDays: number,
  entry: AccountEntry,
  reason: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/accountEntries/${entry.id}`;
  try {
    await fsUpdateDoc(doc(db, path), {
      status: 'void',
      voidReason: sanitizeText(reason || 'অ্যাডমিন কর্তৃক বাতিল', 300),
      voidedByUid: sanitizeText(actor.uid, 128),
      voidedByName: sanitizeText(actor.name || actor.email || 'অ্যাডমিন', 120),
      voidedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'accounts',
      locationBn: 'আয়-ব্যয় বাতিল',
      locationEn: 'Void Account Entry',
      actionType: 'accounts',
      targetId: entry.id,
      targetLabel: entry.category,
      summaryBn: `${entry.category} (৳${entry.amount}) বাতিল করা হয়েছে — কারণ: ${reason || 'উল্লেখ নেই'}`,
      summaryEn: `Voided ${entry.category} (${entry.amount})`,
      scope: 'office',
      actorUid: actor.uid,
      actorName: actor.name,
      actorEmail: actor.email,
      hijriOffsetDays,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveAccountCategory(
  workspaceId: string,
  actor: { uid: string },
  kind: AccountEntryKind,
  nameBn: string
): Promise<string> {
  const cleanName = sanitizeText(nameBn, 80);
  if (!cleanName) throw new Error('খাতের নাম লিখুন।');
  const id = generateCleanId('cat');
  const path = `workspaces/${workspaceId}/accountCategories/${id}`;
  try {
    await fsSetDoc(doc(db, path), {
      kind: kind === 'income' ? 'income' : 'expense',
      nameBn: cleanName,
      createdByUid: sanitizeText(actor.uid, 128),
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}
