// এই ফাইলটি অভিভাবক প্রোফাইল (guardians) ও শিক্ষার্থী-অভিভাবক লিংক (guardianLinks) অনুমোদন ও বাতিলের কাজ করে।
import { collection, doc, limit, query, serverTimestamp, where } from 'firebase/firestore';
import {
  guardianLinkId,
  normalizeEmail,
  sanitizeGuardianLinkRecord,
  sanitizeGuardianProfileRecord,
} from '../authAccess';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  fsGetDoc,
  fsGetDocs,
  fsSetDoc,
  fsUpdateDoc,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type {
  GuardianLink,
  GuardianLinkStatus,
  GuardianProfile,
  GuardianStatus,
} from '../../types/madrasa';

export interface SaveGuardianProfilePayload {
  uid: string;
  displayName: string;
  phone?: string;
  email?: string;
  status?: GuardianStatus;
}

export async function getGuardianProfile(
  workspaceId: string,
  guardianUid: string
): Promise<GuardianProfile | null> {
  if (!guardianUid) return null;
  const ref = doc(db, 'workspaces', workspaceId, 'guardians', guardianUid);
  try {
    const snap = await fsGetDoc(ref);
    if (!snap.exists()) return null;
    return sanitizeGuardianProfileRecord(snap.id, snap.data());
  } catch {
    return null;
  }
}

export async function listGuardianProfiles(workspaceId: string): Promise<GuardianProfile[]> {
  const path = `workspaces/${workspaceId}/guardians`;
  try {
    const snap = await fsGetDocs(query(collection(db, path), limit(300)));
    return snap.docs.map((d) => sanitizeGuardianProfileRecord(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveGuardianProfile(
  workspaceId: string,
  payload: SaveGuardianProfilePayload
): Promise<void> {
  const uid = sanitizeText(payload.uid, 128);
  if (!uid) throw new Error('অভিভাবকের UID আবশ্যক।');
  const path = `workspaces/${workspaceId}/guardians/${uid}`;
  const ref = doc(db, 'workspaces', workspaceId, 'guardians', uid);
  try {
    const existing = await fsGetDoc(ref).catch(() => null);
    const data = {
      uid,
      displayName: sanitizeText(payload.displayName || 'অভিভাবক', 120),
      phone: sanitizeText(payload.phone || '', 30),
      email: normalizeEmail(payload.email || ''),
      status: (payload.status || 'active') as GuardianStatus,
      updatedAt: serverTimestamp(),
    };
    if (existing?.exists()) {
      await fsUpdateDoc(ref, data);
    } else {
      await fsSetDoc(ref, { ...data, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function setGuardianProfileStatus(
  workspaceId: string,
  guardianUid: string,
  status: GuardianStatus
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardians/${guardianUid}`;
  try {
    await fsUpdateDoc(doc(db, path), {
      status,
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'অভিভাবক প্রোফাইল স্ট্যাটাস',
      locationEn: 'Guardian Profile Status',
      actionType: 'settings',
      targetId: guardianUid,
      summaryBn: `অভিভাবক প্রোফাইল (${guardianUid.slice(0, 8)}) স্ট্যাটাস ${status === 'active' ? 'সক্রিয়' : 'স্থগিত'} করা হয়েছে`,
      summaryEn: `Guardian profile status set to ${status}`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function getGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string
): Promise<GuardianLink | null> {
  const id = guardianLinkId(guardianUid, studentId);
  try {
    const snap = await fsGetDoc(doc(db, 'workspaces', workspaceId, 'guardianLinks', id));
    if (!snap.exists()) return null;
    return sanitizeGuardianLinkRecord(snap.id, snap.data());
  } catch {
    return null;
  }
}

export async function listGuardianLinks(
  workspaceId: string,
  guardianUid?: string
): Promise<GuardianLink[]> {
  const path = `workspaces/${workspaceId}/guardianLinks`;
  try {
    const q = guardianUid
      ? query(collection(db, path), where('guardianUid', '==', guardianUid), limit(50))
      : query(collection(db, path), limit(500));
    const snap = await fsGetDocs(q);
    return snap.docs.map((d) => sanitizeGuardianLinkRecord(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function requestGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string,
  relation = 'অভিভাবক',
  note = ''
): Promise<string> {
  const id = guardianLinkId(guardianUid, studentId);
  const path = `workspaces/${workspaceId}/guardianLinks/${id}`;
  try {
    await fsSetDoc(doc(db, path), {
      guardianUid: sanitizeText(guardianUid, 128),
      studentId: sanitizeText(studentId, 128),
      relation: sanitizeText(relation, 60) || 'অভিভাবক',
      note: sanitizeText(note, 300),
      status: 'pending' as GuardianLinkStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function createGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string,
  relation = 'অভিভাবক',
  approvedBy = ''
): Promise<string> {
  const id = guardianLinkId(guardianUid, studentId);
  const path = `workspaces/${workspaceId}/guardianLinks/${id}`;
  try {
    await fsSetDoc(doc(db, path), {
      guardianUid: sanitizeText(guardianUid, 128),
      studentId: sanitizeText(studentId, 128),
      relation: sanitizeText(relation, 60) || 'অভিভাবক',
      status: 'approved' as GuardianLinkStatus,
      approvedBy: sanitizeText(approvedBy, 128),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    return id;
  }
}

export async function approveGuardianLinkById(
  workspaceId: string,
  linkId: string,
  approvedBy = ''
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardianLinks/${linkId}`;
  try {
    await fsUpdateDoc(doc(db, path), {
      status: 'approved' as GuardianLinkStatus,
      approvedBy: sanitizeText(approvedBy, 128),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'অভিভাবক সংযোগ অনুমোদন',
      locationEn: 'Guardian Link Approval',
      actionType: 'guardian_link',
      targetId: linkId,
      summaryBn: `অভিভাবক সংযোগ অনুমোদিত হয়েছে`,
      summaryEn: `Guardian link approved`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function revokeGuardianLinkById(
  workspaceId: string,
  linkId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardianLinks/${linkId}`;
  try {
    await fsUpdateDoc(doc(db, path), {
      status: 'revoked' as GuardianLinkStatus,
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'অভিভাবক সংযোগ বাতিল',
      locationEn: 'Guardian Link Revoked',
      actionType: 'guardian_link',
      targetId: linkId,
      summaryBn: `অভিভাবক সংযোগ বাতিল করা হয়েছে`,
      summaryEn: `Guardian link revoked`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function approveGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string,
  approvedBy = ''
): Promise<void> {
  return approveGuardianLinkById(workspaceId, guardianLinkId(guardianUid, studentId), approvedBy);
}

export async function revokeGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string
): Promise<void> {
  return revokeGuardianLinkById(workspaceId, guardianLinkId(guardianUid, studentId));
}
