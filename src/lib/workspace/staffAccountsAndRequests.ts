// এই ফাইলটি সরাসরি স্টাফ অ্যাকাউন্ট তৈরি এবং সেলফ-সার্ভিস অ্যাক্সেস রিকোয়েস্ট (accessRequests) অনুমোদন/বাতিল পরিচালনা করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  normalizeEmail,
  roleHasAssignedClasses,
  sanitizeMemberRecord,
} from '../authAccess';
import {
  createEmailPasswordAccount,
  db,
  handleFirestoreError,
  OperationType,
} from '../firebase';
import { fsSetDoc, fsUpdateDoc, sanitizeText } from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { StaffRole, WorkspaceMember } from '../../types/madrasa';

export async function createStaffAccountWithMember(
  workspaceId: string,
  payload: {
    email: string;
    password: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds?: string[];
  }
): Promise<WorkspaceMember> {
  const email = normalizeEmail(payload.email);
  const displayName = sanitizeText(payload.displayName || email.split('@')[0], 120);
  if (!email) throw new Error('সঠিক ইমেইল ঠিকানা দিন।');
  if (!payload.password || payload.password.length < 6) {
    throw new Error('পাসওয়ার্ড কমপক্ষে ৬ অক্ষরের হতে হবে।');
  }
  const created = await createEmailPasswordAccount(email, payload.password, displayName);
  const assignedClassIds = roleHasAssignedClasses(payload.role)
    ? (payload.assignedClassIds || []).slice(0, 20)
    : [];
  const memberPayload = {
    uid: created.uid,
    email: normalizeEmail(created.email || email),
    displayName,
    role: payload.role,
    assignedClassIds,
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await fsSetDoc(doc(db, 'workspaces', workspaceId, 'members', created.uid), memberPayload);
  void logWorkspaceActivity(workspaceId, {
    moduleKey: 'settings',
    locationBn: 'নতুন স্টাফ তৈরি',
    locationEn: 'Create Staff',
    actionType: 'member',
    targetId: created.uid,
    targetLabel: email,
    summaryBn: `${displayName} (${payload.role})-এর নতুন অ্যাকাউন্ট তৈরি ও সক্রিয় হয়েছে`,
    summaryEn: `Created and activated ${payload.role} account for ${email}`,
    scope: 'system',
  });
  return sanitizeMemberRecord(created.uid, memberPayload);
}

export async function submitStaffAccessRequest(
  workspaceId: string,
  user: User,
  payload: { displayName?: string; requestedRole?: StaffRole; note?: string }
): Promise<void> {
  const path = `workspaces/${workspaceId}/accessRequests/${user.uid}`;
  const email = normalizeEmail(user.email || '');
  const displayName = sanitizeText(
    payload.displayName || user.displayName || email.split('@')[0] || 'নতুন ব্যবহারকারী',
    120
  );
  try {
    await fsSetDoc(doc(db, 'workspaces', workspaceId, 'accessRequests', user.uid), {
      uid: user.uid,
      email,
      displayName,
      requestedRole: payload.requestedRole || 'teacher',
      note: sanitizeText(payload.note || '', 200),
      status: 'pending',
      reviewedByUid: null,
      reviewedAt: null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function approveStaffAccessRequest(
  workspaceId: string,
  reviewerUid: string,
  input: {
    requestUid: string;
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds?: string[];
  }
): Promise<WorkspaceMember> {
  const uid = sanitizeText(input.requestUid, 128);
  const email = normalizeEmail(input.email);
  const assignedClassIds = roleHasAssignedClasses(input.role)
    ? (input.assignedClassIds || []).slice(0, 20)
    : [];
  const memberPayload = {
    uid,
    email,
    displayName: sanitizeText(input.displayName || email.split('@')[0], 120),
    role: input.role,
    assignedClassIds,
    status: 'active' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await fsSetDoc(doc(db, 'workspaces', workspaceId, 'members', uid), memberPayload);
  await fsUpdateDoc(doc(db, 'workspaces', workspaceId, 'accessRequests', uid), {
    status: 'approved',
    reviewedByUid: reviewerUid,
    reviewedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });
  void logWorkspaceActivity(workspaceId, {
    moduleKey: 'settings',
    locationBn: 'অ্যাক্সেস অনুমোদন',
    locationEn: 'Access Approval',
    actionType: 'approval',
    targetId: uid,
    targetLabel: email,
    summaryBn: `${memberPayload.displayName}-কে ${input.role} হিসেবে অনুমোদন দেওয়া হয়েছে`,
    summaryEn: `Approved ${email} as ${input.role}`,
    scope: 'system',
  });
  return sanitizeMemberRecord(uid, memberPayload);
}

export async function rejectStaffAccessRequest(
  workspaceId: string,
  reviewerUid: string,
  requestUid: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/accessRequests/${requestUid}`;
  try {
    await fsUpdateDoc(doc(db, 'workspaces', workspaceId, 'accessRequests', requestUid), {
      status: 'rejected',
      reviewedByUid: reviewerUid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
