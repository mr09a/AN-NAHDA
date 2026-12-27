// এই ফাইলটি লিগ্যাসি ইমেইল-ভিত্তিক সদস্য রেকর্ডকে নিরাপদে UID-ভিত্তিক রেকর্ডে মেরামত ও মাইগ্রেট করে।
import { doc, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  authEmailVerified,
  emailToInviteId,
  normalizeEmail,
  ownMemberRepairPlan,
  resolveAuthEmail,
  sanitizeMemberRecord,
  selectEmailClaimSource,
} from '../authAccess';
import { db } from '../firebase';
import { fsDeleteDoc, fsGetDoc, fsSetDoc, fsUpdateDoc, sanitizeText } from './firestoreCounted';
import type { StaffRole, WorkspaceMember } from '../../types/madrasa';

export const LEGACY_WORKSPACE_ID = 'madrasa-Nw3LEqQaNWc0cX8V';

export interface MemberRepairDiagnostic {
  repaired: boolean;
  reason?: string;
  sourceWorkspaceId?: string;
  sourceUid?: string;
}

export async function repairOwnMemberRecord(
  workspaceId: string,
  user: User
): Promise<WorkspaceMember | null> {
  const verified = await authEmailVerified(user);
  if (!verified) return null;
  const email = await resolveAuthEmail(user);
  if (!email) return null;

  const ownRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
  const ownSnap = await fsGetDoc(ownRef).catch(() => null);
  if (ownSnap?.exists()) {
    const plan = ownMemberRepairPlan(ownSnap.data(), {
      uid: user.uid,
      email,
      displayName: user.displayName,
      recordId: ownSnap.id,
    });
    if (!plan) return null;
    if (plan.status === 'suspended') return null;
    if (plan.needsWrite) {
      await fsUpdateDoc(ownRef, {
        uid: user.uid,
        email,
        displayName: plan.displayName,
        role: plan.role,
        assignedClassIds: plan.assignedClassIds,
        status: 'active',
        updatedAt: serverTimestamp(),
      });
    }
    return sanitizeMemberRecord(user.uid, {
      ...ownSnap.data(),
      uid: user.uid,
      email,
      displayName: plan.displayName,
      role: plan.role,
      assignedClassIds: plan.assignedClassIds,
      status: 'active',
    });
  }

  const candidateIds = Array.from(new Set([emailToInviteId(email), email]));
  const workspaces = Array.from(new Set([workspaceId, LEGACY_WORKSPACE_ID]));
  const candidates: Array<{ workspaceId: string; id: string; raw: unknown }> = [];
  for (const wsId of workspaces) {
    for (const id of candidateIds) {
      const snap = await fsGetDoc(doc(db, 'workspaces', wsId, 'members', id)).catch(() => null);
      if (snap?.exists()) {
        candidates.push({ workspaceId: wsId, id: snap.id, raw: snap.data() });
      }
    }
  }
  const source = selectEmailClaimSource(candidates, {
    uid: user.uid,
    email,
    displayName: user.displayName,
  });
  if (!source) return null;

  const payload = {
    uid: user.uid,
    email,
    displayName: sanitizeText(source.displayName || user.displayName || email.split('@')[0], 120),
    role: source.role,
    assignedClassIds: source.assignedClassIds,
    status: 'active' as const,
    claimedFromUid: source.sourceUid,
    claimedFromWorkspaceId: source.workspaceId,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await fsSetDoc(ownRef, payload);
  return sanitizeMemberRecord(user.uid, payload);
}

export async function migrateLegacyEmailMemberToUid(
  workspaceId: string,
  legacyMember: WorkspaceMember,
  targetUid: string
): Promise<WorkspaceMember> {
  const uid = sanitizeText(targetUid, 128);
  const email = normalizeEmail(legacyMember.email);
  if (!uid || !email) {
    throw new Error('মাইগ্রেশনের জন্য UID ও ইমেইল প্রয়োজন।');
  }
  const payload = {
    uid,
    email,
    displayName: sanitizeText(legacyMember.displayName || email.split('@')[0], 120),
    role: legacyMember.role as StaffRole,
    assignedClassIds: legacyMember.assignedClassIds || [],
    status: legacyMember.status === 'suspended' ? 'suspended' : 'active',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await fsSetDoc(doc(db, 'workspaces', workspaceId, 'members', uid), payload);
  if (legacyMember.id && legacyMember.id !== uid) {
    await fsDeleteDoc(doc(db, 'workspaces', workspaceId, 'members', legacyMember.id)).catch(
      () => undefined
    );
  }
  return sanitizeMemberRecord(uid, payload);
}
