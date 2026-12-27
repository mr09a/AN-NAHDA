// এই ফাইলটি ওয়ার্কস্পেস সদস্য (members/{uid}) তৈরি, তালিকা, ভূমিকা আপডেট, সাসপেন্ড ও মালিকানা দাবি পরিচালনা করে।
import { collection, doc, limit, query, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  normalizeEmail,
  roleHasAssignedClasses,
  sanitizeMemberRecord,
  sanitizeWorkspaceRecord,
} from '../authAccess';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  fsDeleteDoc,
  fsGetDoc,
  fsGetDocCachedFirst,
  fsGetDocs,
  fsSetDoc,
  fsUpdateDoc,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import { cacheWorkspace } from './workspaceProfile';
import type { MemberStatus, StaffRole, Workspace, WorkspaceMember } from '../../types/madrasa';

export interface SaveMemberPayload {
  uid: string;
  email: string;
  displayName?: string;
  role: StaffRole;
  assignedClassIds?: string[];
  status?: MemberStatus;
}

export async function getWorkspaceMemberByUid(
  workspaceId: string,
  uid: string,
  options?: { preferCache?: boolean }
): Promise<WorkspaceMember | null> {
  if (!uid) return null;
  const ref = doc(db, 'workspaces', workspaceId, 'members', uid);
  const snap = options?.preferCache
    ? await fsGetDocCachedFirst(ref, true)
    : await fsGetDoc(ref);
  if (!snap.exists()) return null;
  return sanitizeMemberRecord(snap.id, snap.data());
}

export async function listWorkspaceMembers(workspaceId: string): Promise<WorkspaceMember[]> {
  const path = `workspaces/${workspaceId}/members`;
  try {
    const snap = await fsGetDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => sanitizeMemberRecord(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function saveWorkspaceMemberByUid(
  workspaceId: string,
  payload: SaveMemberPayload
): Promise<void> {
  const uid = sanitizeText(payload.uid, 128);
  const email = normalizeEmail(payload.email);
  if (!uid || !email) {
    throw new Error('সদস্যের UID এবং ইমেইল আবশ্যক।');
  }
  const path = `workspaces/${workspaceId}/members/${uid}`;
  const ref = doc(db, 'workspaces', workspaceId, 'members', uid);
  const assignedClassIds = roleHasAssignedClasses(payload.role)
    ? (payload.assignedClassIds || []).slice(0, 20)
    : [];
  try {
    const existing = await fsGetDoc(ref);
    if (existing.exists()) {
      await fsUpdateDoc(ref, {
        uid,
        email,
        displayName: sanitizeText(payload.displayName || email.split('@')[0], 120),
        role: payload.role,
        assignedClassIds,
        status: payload.status === 'suspended' ? 'suspended' : 'active',
        updatedAt: serverTimestamp(),
      });
    } else {
      await fsSetDoc(ref, {
        uid,
        email,
        displayName: sanitizeText(payload.displayName || email.split('@')[0], 120),
        role: payload.role,
        assignedClassIds,
        status: payload.status === 'suspended' ? 'suspended' : 'active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'সদস্য ও দায়িত্ব',
      locationEn: 'Staff & Roles',
      actionType: 'member',
      targetId: uid,
      targetLabel: email,
      summaryBn: `${payload.displayName || email}-এর দায়িত্ব (${payload.role}) হালনাগাদ হয়েছে`,
      summaryEn: `Updated role (${payload.role}) for ${email}`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createUidMemberRecord(
  workspaceId: string,
  payload: SaveMemberPayload
): Promise<void> {
  return saveWorkspaceMemberByUid(workspaceId, payload);
}

export async function saveWorkspaceMember(
  workspaceId: string,
  payload: SaveMemberPayload
): Promise<void> {
  return saveWorkspaceMemberByUid(workspaceId, payload);
}

export async function setWorkspaceMemberStatus(
  workspaceId: string,
  uid: string,
  status: MemberStatus
): Promise<void> {
  const path = `workspaces/${workspaceId}/members/${uid}`;
  try {
    await fsUpdateDoc(doc(db, 'workspaces', workspaceId, 'members', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function suspendWorkspaceMember(workspaceId: string, uid: string): Promise<void> {
  return setWorkspaceMemberStatus(workspaceId, uid, 'suspended');
}

export async function reactivateWorkspaceMember(workspaceId: string, uid: string): Promise<void> {
  return setWorkspaceMemberStatus(workspaceId, uid, 'active');
}

export async function removeWorkspaceMember(workspaceId: string, uid: string): Promise<void> {
  const path = `workspaces/${workspaceId}/members/${uid}`;
  try {
    await fsDeleteDoc(doc(db, 'workspaces', workspaceId, 'members', uid));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'সদস্য ও দায়িত্ব',
      locationEn: 'Staff & Roles',
      actionType: 'member',
      targetId: uid,
      summaryBn: `সদস্য অ্যাকাউন্ট (${uid}) তালিকা থেকে সরানো হয়েছে`,
      summaryEn: `Removed member ${uid}`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export async function bootstrapFirstAdmin(
  workspaceId: string,
  user: User
): Promise<WorkspaceMember> {
  const email = normalizeEmail(user.email || '');
  const ref = doc(db, 'workspaces', workspaceId, 'members', user.uid);
  const displayName = sanitizeText(user.displayName || email.split('@')[0] || 'Admin', 120);
  await fsSetDoc(ref, {
    uid: user.uid,
    email,
    displayName,
    role: 'admin',
    assignedClassIds: [],
    status: 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  const snap = await fsGetDoc(ref);
  return sanitizeMemberRecord(snap.id, snap.data());
}

export async function ensureOwnerAdminMember(
  workspaceId: string,
  user: User
): Promise<WorkspaceMember> {
  const existing = await getWorkspaceMemberByUid(workspaceId, user.uid);
  if (existing && existing.role === 'admin' && existing.status === 'active') return existing;
  return bootstrapFirstAdmin(workspaceId, user);
}

export async function claimLegacyWorkspaceOwnership(
  workspaceId: string,
  user: User
): Promise<Workspace | null> {
  const ref = doc(db, 'workspaces', workspaceId);
  const snap = await fsGetDoc(ref);
  if (!snap.exists()) return null;
  const ws = sanitizeWorkspaceRecord(snap.id, snap.data());
  const userEmail = normalizeEmail(user.email || '');
  if (ws.ownerId && ws.ownerId !== user.uid && (!ws.ownerEmail || ws.ownerEmail !== userEmail)) {
    return null;
  }
  await fsUpdateDoc(ref, {
    ownerId: user.uid,
    ownerEmail: userEmail || ws.ownerEmail,
    updatedAt: serverTimestamp(),
  });
  const updated = { ...ws, ownerId: user.uid, ownerEmail: userEmail || ws.ownerEmail };
  cacheWorkspace(updated);
  return updated;
}
