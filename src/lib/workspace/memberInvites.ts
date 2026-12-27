// এই ফাইলটি স্টাফ ইমেইল আমন্ত্রণ (memberInvites) তৈরি, তালিকা, বাতিল এবং প্রথম লগইনে ক্লেইম করা পরিচালনা করে।
import { collection, doc, limit, query, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  authEmailVerified,
  memberInviteId,
  normalizeEmail,
  resolveAuthEmail,
  roleHasAssignedClasses,
  sanitizeMemberInviteRecord,
  sanitizeMemberRecord,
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
import type { MemberInvite, StaffRole, WorkspaceMember } from '../../types/madrasa';

export interface InviteMemberPayload {
  email: string;
  displayName?: string;
  role: StaffRole;
  assignedClassIds?: string[];
  invitedByUid: string;
}

export async function inviteWorkspaceMember(
  workspaceId: string,
  payload: InviteMemberPayload
): Promise<MemberInvite> {
  const email = normalizeEmail(payload.email);
  if (!email) throw new Error('সঠিক ইমেইল ঠিকানা দিন।');
  const id = memberInviteId(email);
  const path = `workspaces/${workspaceId}/memberInvites/${id}`;
  const ref = doc(db, 'workspaces', workspaceId, 'memberInvites', id);
  const assignedClassIds = roleHasAssignedClasses(payload.role)
    ? (payload.assignedClassIds || []).slice(0, 20)
    : [];
  const data = {
    email,
    displayName: sanitizeText(payload.displayName || email.split('@')[0], 120),
    role: payload.role,
    assignedClassIds,
    status: 'pending' as const,
    invitedByUid: sanitizeText(payload.invitedByUid, 128),
    claimedAt: null,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  try {
    await fsSetDoc(ref, data);
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'স্টাফ আমন্ত্রণ',
      locationEn: 'Staff Invite',
      actionType: 'member',
      targetId: id,
      targetLabel: email,
      summaryBn: `${data.displayName} (${email})-কে ${payload.role} হিসেবে আমন্ত্রণ পাঠানো হয়েছে`,
      summaryEn: `Invited ${email} as ${payload.role}`,
      scope: 'system',
    });
    return sanitizeMemberInviteRecord(id, data);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
    throw err;
  }
}

export async function listMemberInvites(workspaceId: string): Promise<MemberInvite[]> {
  const path = `workspaces/${workspaceId}/memberInvites`;
  try {
    const snap = await fsGetDocs(query(collection(db, path), limit(100)));
    return snap.docs.map((d) => sanitizeMemberInviteRecord(d.id, d.data()));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, path);
    return [];
  }
}

export async function revokeMemberInvite(
  workspaceId: string,
  emailOrId: string
): Promise<void> {
  const id = memberInviteId(emailOrId);
  const path = `workspaces/${workspaceId}/memberInvites/${id}`;
  try {
    await fsUpdateDoc(doc(db, 'workspaces', workspaceId, 'memberInvites', id), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function claimWorkspaceMemberInvite(
  workspaceId: string,
  user: User
): Promise<WorkspaceMember | null> {
  const verified = await authEmailVerified(user);
  if (!verified) return null;
  const email = await resolveAuthEmail(user);
  if (!email) return null;

  const invId = memberInviteId(email);
  const invRef = doc(db, 'workspaces', workspaceId, 'memberInvites', invId);
  const invSnap = await fsGetDoc(invRef).catch(() => null);
  if (!invSnap || !invSnap.exists()) return null;

  const invite = sanitizeMemberInviteRecord(invSnap.id, invSnap.data());
  if (invite.status !== 'pending' || invite.email !== email) return null;

  const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
  const memberPayload = {
    uid: user.uid,
    email,
    displayName: sanitizeText(user.displayName || invite.displayName || email.split('@')[0], 120),
    role: invite.role,
    assignedClassIds: roleHasAssignedClasses(invite.role) ? invite.assignedClassIds : [],
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await fsSetDoc(memberRef, memberPayload);
  await fsUpdateDoc(invRef, {
    status: 'claimed',
    claimedByUid: user.uid,
    claimedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }).catch(() => undefined);

  return sanitizeMemberRecord(user.uid, memberPayload);
}
