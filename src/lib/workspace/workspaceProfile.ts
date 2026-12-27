// এই ফাইলটি ওয়ার্কস্পেস প্রোফাইল ক্যাশ, প্রাথমিক লোড, বুটস্ট্র্যাপ ও নিরাপদ প্রোফাইল আপডেট পরিচালনা করে।
import { doc, getDocFromCache, serverTimestamp } from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  normalizeEmail,
  sanitizeMemberRecord,
  sanitizeWorkspaceRecord,
  stripCredentialFields,
} from '../authAccess';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  DEFAULT_WORKSPACE_ID,
  fsGetDoc,
  fsSetDoc,
  fsUpdateDoc,
  sanitizeText,
} from './firestoreCounted';
import { logWorkspaceActivity } from './activityAndDailyLogs';
import type { Workspace, WorkspaceMember } from '../../types/madrasa';

export const WORKSPACE_CACHE_KEY = 'annahda_workspace_profile_v1';

export function stripLegacyWorkspaceSecurityFields(raw: Record<string, unknown>): Record<string, unknown> {
  return stripCredentialFields(raw);
}

export function stripLegacyMemberSecurityFields(raw: Record<string, unknown>): Record<string, unknown> {
  return stripCredentialFields(raw);
}

export function getCachedWorkspace(): Workspace | null {
  try {
    const raw = localStorage.getItem(WORKSPACE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object') return null;
    const id = typeof parsed.id === 'string' && parsed.id ? parsed.id : DEFAULT_WORKSPACE_ID;
    return sanitizeWorkspaceRecord(id, parsed);
  } catch {
    return null;
  }
}

export function cacheWorkspace(ws: Workspace): void {
  try {
    const clean = stripCredentialFields({
      id: ws.id,
      madrasaNameBn: ws.madrasaNameBn,
      madrasaNameEn: ws.madrasaNameEn,
      academicYear: ws.academicYear,
      hijriOffsetDays: ws.hijriOffsetDays ?? 0,
      ownerId: ws.ownerId,
      ownerEmail: ws.ownerEmail,
      staffEmails: ws.staffEmails || [],
    });
    localStorage.setItem(WORKSPACE_CACHE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors.
  }
}

export async function getWorkspaceById(
  workspaceId: string,
  options?: { preferCache?: boolean }
): Promise<Workspace | null> {
  const ref = doc(db, 'workspaces', workspaceId);
  try {
    let snap = null;
    if (options?.preferCache) {
      snap = await getDocFromCache(ref).catch(() => null);
    }
    if (!snap || !snap.exists()) {
      snap = await fsGetDoc(ref);
    }
    if (!snap.exists()) return null;
    const ws = sanitizeWorkspaceRecord(snap.id, snap.data());
    cacheWorkspace(ws);
    return ws;
  } catch {
    return null;
  }
}

export async function getDefaultWorkspace(
  options?: { preferCache?: boolean }
): Promise<Workspace> {
  if (options?.preferCache) {
    const cached = getCachedWorkspace();
    if (cached && cached.ownerId) return cached;
  }
  const fetched = await getWorkspaceById(DEFAULT_WORKSPACE_ID, options);
  if (fetched) return fetched;
  const cached = getCachedWorkspace();
  if (cached) return cached;
  return {
    id: DEFAULT_WORKSPACE_ID,
    madrasaNameBn: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
    madrasaNameEn: 'An-Nahda Global Model Madrasa',
    academicYear: String(new Date().getFullYear()),
    hijriOffsetDays: 0,
    ownerId: '',
    ownerEmail: '',
    staffEmails: [],
    createdAt: null,
    updatedAt: null,
  };
}

export async function bootstrapDefaultWorkspace(user: User): Promise<Workspace> {
  const ref = doc(db, 'workspaces', DEFAULT_WORKSPACE_ID);
  const existing = await fsGetDoc(ref).catch(() => null);
  if (existing?.exists()) {
    const ws = sanitizeWorkspaceRecord(existing.id, existing.data());
    cacheWorkspace(ws);
    return ws;
  }
  const email = normalizeEmail(user.email || '');
  const nowPayload = {
    madrasaNameBn: 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
    madrasaNameEn: 'An-Nahda Global Model Madrasa',
    academicYear: String(new Date().getFullYear()),
    hijriOffsetDays: 0,
    ownerId: user.uid,
    ownerEmail: email,
    staffEmails: email ? [email] : [],
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  await fsSetDoc(ref, nowPayload);
  const ws = sanitizeWorkspaceRecord(DEFAULT_WORKSPACE_ID, nowPayload);
  cacheWorkspace(ws);
  return ws;
}

export async function findOrCreateDefaultWorkspace(user?: User | null): Promise<Workspace> {
  if (user) return bootstrapDefaultWorkspace(user);
  return getDefaultWorkspace({ preferCache: true });
}

export async function requireWorkspaceAdmin(
  workspaceId: string,
  uid: string
): Promise<WorkspaceMember> {
  const ref = doc(db, 'workspaces', workspaceId, 'members', uid);
  const snap = await fsGetDoc(ref);
  if (!snap.exists()) {
    throw new Error('অ্যাডমিন অনুমতি যাচাই করা যায়নি।');
  }
  const member = sanitizeMemberRecord(snap.id, snap.data());
  if (member.status !== 'active' || member.role !== 'admin') {
    throw new Error('এই কাজটি শুধুমাত্র সক্রিয় অ্যাডমিনের জন্য।');
  }
  return member;
}

export async function updateWorkspaceProfile(
  workspaceId: string,
  payload: {
    madrasaNameBn: string;
    madrasaNameEn: string;
    academicYear: string;
    hijriOffsetDays?: number;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId);
    const hijri = Math.max(-2, Math.min(2, Math.round(Number(payload.hijriOffsetDays ?? 0) || 0)));
    await fsUpdateDoc(ref, {
      madrasaNameBn: sanitizeText(payload.madrasaNameBn, 160),
      madrasaNameEn: sanitizeText(payload.madrasaNameEn, 160),
      academicYear: sanitizeText(payload.academicYear, 20),
      hijriOffsetDays: hijri,
      updatedAt: serverTimestamp(),
    });
    const prev = getCachedWorkspace();
    if (prev && prev.id === workspaceId) {
      cacheWorkspace({
        ...prev,
        madrasaNameBn: sanitizeText(payload.madrasaNameBn, 160),
        madrasaNameEn: sanitizeText(payload.madrasaNameEn, 160),
        academicYear: sanitizeText(payload.academicYear, 20),
        hijriOffsetDays: hijri,
      });
    }
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'মাদ্রাসার সাধারণ তথ্য',
      locationEn: 'General Profile',
      actionType: 'settings',
      summaryBn: `মাদ্রাসার সাধারণ তথ্য ও শিক্ষাবর্ষ (${payload.academicYear}) হালনাগাদ হয়েছে`,
      summaryEn: `Updated madrasa profile and academic year (${payload.academicYear})`,
      scope: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}
