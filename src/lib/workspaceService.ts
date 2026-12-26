import {
  collection,
  deleteDoc as fsDeleteDoc,
  deleteField,
  doc,
  documentId,
  getDoc as fsGetDoc,
  getDocFromCache,
  getDocs as fsGetDocs,
  getDocsFromCache,
  limit,
  query,
  runTransaction as fsRunTransaction,
  serverTimestamp,
  setDoc as fsSetDoc,
  updateDoc as fsUpdateDoc,
  orderBy,
  startAfter,
  where,
  writeBatch as fsWriteBatch,
  type CollectionReference,
  type QueryConstraint,
} from 'firebase/firestore';
import { recordUsageReads, recordUsageWrites } from './usageLog';

// Usage-logbook wrappers: count server document reads/writes on-device.
// Cache reads (getDocFromCache/getDocsFromCache) are free and uncounted.
const getDoc: typeof fsGetDoc = (async (...args: any[]) => {
  const snap = await (fsGetDoc as any)(...args);
  recordUsageReads(1);
  return snap;
}) as unknown as typeof fsGetDoc;
const getDocs: typeof fsGetDocs = (async (...args: any[]) => {
  const snap = await (fsGetDocs as any)(...args);
  recordUsageReads(Math.max(1, snap.size));
  return snap;
}) as unknown as typeof fsGetDocs;
const setDoc: typeof fsSetDoc = (async (...args: any[]) => {
  const result = await (fsSetDoc as any)(...args);
  recordUsageWrites(1);
  return result;
}) as unknown as typeof fsSetDoc;
const updateDoc: typeof fsUpdateDoc = (async (...args: any[]) => {
  const result = await (fsUpdateDoc as any)(...args);
  recordUsageWrites(1);
  return result;
}) as unknown as typeof fsUpdateDoc;
const deleteDoc: typeof fsDeleteDoc = (async (...args: any[]) => {
  const result = await (fsDeleteDoc as any)(...args);
  recordUsageWrites(1);
  return result;
}) as unknown as typeof fsDeleteDoc;
const writeBatch: typeof fsWriteBatch = (...args: Parameters<typeof fsWriteBatch>) => {
  const batch = fsWriteBatch(...args);
  let ops = 0;
  const originalCommit = batch.commit.bind(batch);
  const counted = {
    set: (...a: Parameters<typeof batch.set>) => { ops += 1; batch.set(...a); return counted; },
    update: (...a: Parameters<typeof batch.update>) => { ops += 1; batch.update(...a); return counted; },
    delete: (...a: Parameters<typeof batch.delete>) => { ops += 1; batch.delete(...a); return counted; },
    commit: async () => { const r = await originalCommit(); recordUsageWrites(ops); return r; },
  };
  return counted as unknown as ReturnType<typeof fsWriteBatch>;
};
const runTransaction: typeof fsRunTransaction = (async (...args: any[]) => {
  const result = await (fsRunTransaction as any)(...args);
  recordUsageWrites(1);
  return result;
}) as unknown as typeof fsRunTransaction;
import { getDualCalendarSnapshot, todayLocalDateKey } from './calendar';
import { downloadTextFile } from './printDocument';
import { encryptBackupText } from './backupCrypto';
import { enqueueFeePayment } from './v2/feeOutbox';
import { enrollmentBackfillId, normalizeAcademicYear, nextAcademicYear, sortEnrollmentHistory } from './enrollmentHistory';
import { getBoardSubjectsForClass } from './curriculum';
import {
  averagePercent,
  diffExamMarks,
  examResultId,
  examTitleFor,
  isLegacyExamResult,
  meritRanks,
  normalizeExamYear,
  resultTerm,
} from './reportCard';
import {
  areExamResultsEffectivelyEqual,
  mergeSubjectMarksMap,
  recalculateMergedExamSummary,
} from './examSync';
import {
  auth,
  createEmailPasswordAccount,
  db,
  formatAuthError,
  handleFirestoreError,
  isQuotaExhaustedError,
  OperationType,
  registerWithEmailPassword,
  signInGuardianAnonymous,
  signOutUser,
  type AuthUser,
  type CreatedAuthAccount,
} from './firebase';
import {
  authEmailVerified,
  canManageMemberRecord,
  resolveAuthEmail,
  emailToInviteId,
  memberInviteId,
  guardianLinkId,
  normalizeEmail,
  ownMemberRepairPlan,
  selectEmailClaimSource,
  buildStudentDirectoryEntry,
  resolveAccessFromRecords,
  sanitizeGuardianLinkRecord,
  sanitizeGuardianProfileRecord,
  sanitizeAccessRequestRecord,
  sanitizeMemberInviteRecord,
  sanitizeMemberRecord,
  sanitizeStudentDirectoryRecord,
  sanitizeWorkspaceRecord,
  stripCredentialFieldsDeep,
} from './authAccess';
import {
  buildGuardianAccessDocs,
  extractGuardianPhones,
  filterAccessStudentsByName,
  filterAccessStudentsByRoll,
  guardianAccessId,
  guardianPhoneAccessId,
  normalizeGuardianPhone,
  normalizeRoll,
  type GuardianAccessSourceStudent,
} from './guardianAccess';
import {
  guardianAccessContentSignature,
  LOW_CHURN_TTL_MS,
  markCollectionSynced,
  MEDIUM_CHURN_TTL_MS,
  shouldRefreshFromServer,
} from './v2/cachePolicy';

/** Fetch every document in pages of 400 (no silent 200/500 truncation). */
async function getAllDocsPaged(
  ref: CollectionReference,
  constraints: QueryConstraint[] = []
) {
  const docs: Array<{ id: string; data: () => Record<string, unknown> }> = [];
  let cursor: unknown = null;
  for (;;) {
    const snap = await getDocs(
      query(ref, ...constraints, orderBy(documentId()), ...(cursor ? [startAfter(cursor)] : []), limit(400))
    );
    if (snap.empty) break;
    snap.docs.forEach((d) => docs.push(d as never));
    cursor = snap.docs[snap.docs.length - 1];
    if (snap.size < 400) break;
  }
  return docs;
}

import {
  sanitizeBackupClass,
  sanitizeBackupDailyLog,
  sanitizeBackupDocType,
  sanitizeBackupFeePayment,
  sanitizeBackupHoliday,
  sanitizeBackupNotice,
  sanitizeBackupResult,
  sanitizeBackupRoutine,
  sanitizeBackupStudent,
  sanitizeBackupSubject,
  sanitizeCsvCell,
  sanitizePlainRecord,
} from './security';
import {
  computeDocStatus,
  DEFAULT_2026_HOLIDAYS,
  DEFAULT_2027_HOLIDAYS,
  DEFAULT_ALIA_CLASSES,
  DEFAULT_ALIA_ROUTINE_TEMPLATE,
  DEFAULT_DOCUMENTS,
  getApplicableDocs,
  getMissingDocs,
  STANDARD_ROUTINE_TIME_SLOTS,
  toLatinDigits,
  WEEKDAY_OPTIONS,
} from './i18n';
import { mapDailyLogMeta } from './activityLog';
import {
  FIELD_LIMITS,
  type AcademicClass,
  type AccountEntry,
  type AccountEntryKind,
  type AccountEntryPayload,
  type ActivityActionType,
  type ActivityActorRole,
  type ActivityModuleKey,
  type ActivityScope,
  type ClassLevel,
  type DailyLog,
  type EnrollmentEventType,
  type EnrollmentStatus,
  type DocumentType,
  type ExamResult,
  type ExamSubject,
  type ExamTerm,
  type FeePayment,
  type FeePaymentPayload,
  type FeePaymentResult,
  type GuardianLink,
  type GuardianLinkStatus,
  type GuardianMessagePayload,
  type GuardianMessageType,
  type GuardianProfile,
  type GuardianStatus,
  type HolidayEntry,
  type HolidayEntryPayload,
  type LangMode,
  type MemberInvite,
  type MemberStatus,
  type NoticeEntry,
  type NoticeEntryPayload,
  type ResolvedAccess,
  type RoutineEntry,
  type RoutineEntryPayload,
  type StaffRole,
  type StudentAdmission,
  type StudentDirectoryEntry,
  type StudentEnrollmentHistory,
  type StudentFormPayload,
  type SubjectMarkEntry,
  type Workspace,
  type WorkspaceMember,
} from '../types/madrasa';

export {
  emailToInviteId,
  guardianLinkId,
  isLegacyEmailMemberRecord,
  buildStudentDirectoryEntry,
  resolveAccessFromRecords,
  sanitizeGuardianLinkRecord,
  sanitizeGuardianProfileRecord,
  sanitizeAccessRequestRecord,
  sanitizeMemberInviteRecord,
  sanitizeMemberRecord,
  sanitizeStudentDirectoryRecord,
  sanitizeWorkspaceRecord,
  studentDirectoryToAdmission,
  teacherCanEditClass,
  teacherCanReadAllAcademicData,
} from './authAccess';
export type { AccessResolutionInput } from './authAccess';

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function generateCleanId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now()}-${rand}`.replace(/[^a-zA-Z0-9_\-]/g, '');
}

/**
 * @deprecated Legacy email-derived id, kept only to locate pre-Phase-1
 * email-keyed member records during migration. New member documents are
 * keyed by Firebase Auth UID; invites use emailToInviteId.
 */
export function emailToMemberId(email: string): string {
  return emailToInviteId(email);
}

export const DEFAULT_WORKSPACE_ID = 'madrasa-annahda-global';

// v2 cache: profile fields only. No owner email, staff list, PIN, hash, or
// repo override is ever written to localStorage.
export const WORKSPACE_CACHE_KEY = 'annahda_workspace_cache_v2';

export function getCachedWorkspace(): Workspace | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WORKSPACE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.madrasaNameBn) {
      return null;
    }
    return sanitizeWorkspaceRecord(parsed.id, parsed);
  } catch {
    return null;
  }
}

export function cacheWorkspace(ws: Workspace): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      WORKSPACE_CACHE_KEY,
      JSON.stringify({
        id: ws.id,
        madrasaNameBn: ws.madrasaNameBn,
        madrasaNameEn: ws.madrasaNameEn,
        academicYear: ws.academicYear,
        hijriOffsetDays: ws.hijriOffsetDays ?? 0,
        ownerId: ws.ownerId,
      })
    );
  } catch {
    // ignore storage errors
  }
}

export async function getWorkspaceById(
  workspaceId: string,
  options?: { preferCache?: boolean }
): Promise<Workspace | null> {
  const wsRef = doc(db, 'workspaces', workspaceId);
  if (options?.preferCache) {
    try {
      const cachedSnap = await getDocFromCache(wsRef);
      if (
        cachedSnap.exists() &&
        !shouldRefreshFromServer(workspaceId, 'workspace_doc', LOW_CHURN_TTL_MS, true)
      ) {
        const ws = sanitizeWorkspaceRecord(cachedSnap.id, cachedSnap.data());
        cacheWorkspace(ws);
        return ws;
      }
    } catch {
      const cached = getCachedWorkspace();
      if (
        cached &&
        cached.id === workspaceId &&
        !shouldRefreshFromServer(workspaceId, 'workspace_doc', LOW_CHURN_TTL_MS, true)
      ) {
        return cached;
      }
    }
  }
  try {
    const snap = await getDoc(wsRef);
    if (!snap.exists()) return null;
    const ws = sanitizeWorkspaceRecord(snap.id, snap.data());
    cacheWorkspace(ws);
    markCollectionSynced(workspaceId, 'workspace_doc');
    return ws;
  } catch (error) {
    if (isQuotaExhaustedError(error)) {
      const cached = getCachedWorkspace();
      if (cached && cached.id === workspaceId) return cached;
      return null;
    }
    handleFirestoreError(error, OperationType.GET, `workspaces/${workspaceId}`);
  }
}

/**
 * Read-only boot lookup. Returns null when the workspace does not exist or
 * cannot be read yet (e.g. signed out under UID-based rules); it never
 * creates data and never invents an owner.
 */
export async function getDefaultWorkspace(
  options?: { preferCache?: boolean }
): Promise<Workspace | null> {
  try {
    return await getWorkspaceById(DEFAULT_WORKSPACE_ID, options);
  } catch {
    return null;
  }
}

/**
 * First-run bootstrap, callable only by a signed-in user. The creator
 * becomes workspace owner (ownerId = their UID) and first admin member
 * (members/{uid}). If the workspace already exists it is returned as-is.
 */
export async function bootstrapDefaultWorkspace(
  user: AuthUser,
  profile?: {
    madrasaNameBn?: string;
    madrasaNameEn?: string;
    academicYear?: string;
  }
): Promise<Workspace> {
  const workspaceId = DEFAULT_WORKSPACE_ID;
  const existing = await getWorkspaceById(workspaceId);
  if (existing) return existing;

  const ownerEmail = normalizeEmail(user.email || '');
  if (!ownerEmail || !user.emailVerified) {
    throw new Error(
      'ওয়ার্কস্পেস তৈরি করতে যাচাইকৃত ইমেইলসহ লগইন প্রয়োজন। (A verified email is required to create the workspace)'
    );
  }
  const madrasaNameBn =
    sanitizeText(profile?.madrasaNameBn || '', FIELD_LIMITS.MADRASA_NAME_MAX) ||
    'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা';
  const madrasaNameEn =
    sanitizeText(profile?.madrasaNameEn || '', FIELD_LIMITS.MADRASA_NAME_MAX) ||
    'An-Nahda Global Model Madrasa';
  const academicYear =
    sanitizeText(profile?.academicYear || '', FIELD_LIMITS.ACADEMIC_YEAR_MAX) ||
    String(new Date().getFullYear());

  try {
    await setDoc(doc(db, 'workspaces', workspaceId), {
      madrasaNameBn,
      madrasaNameEn,
      academicYear,
      hijriOffsetDays: 0,
      ownerId: user.uid,
      ownerEmail,
      staffEmails: ownerEmail ? [ownerEmail] : [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `workspaces/${workspaceId}`);
  }

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'members', user.uid), {
      uid: user.uid,
      email: ownerEmail,
      displayName:
        sanitizeText(user.displayName || '', 120) || 'প্রধান প্রিন্সিপাল / অ্যাডমিন',
      role: 'admin',
      assignedClassIds: [],
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `workspaces/${workspaceId}/members/${user.uid}`
    );
  }

  const batch = writeBatch(db);
  for (const cls of DEFAULT_ALIA_CLASSES) {
    batch.set(doc(db, 'workspaces', workspaceId, 'classes', cls.id), {
      nameBn: cls.nameBn,
      nameEn: cls.nameEn,
      level: cls.level,
      order: cls.order,
      targetSeats: cls.targetSeats,
      previousCount: cls.previousCount,
      monthlyFee: cls.monthlyFee,
      admissionFee: cls.admissionFee,
      sessionFee: cls.sessionFee,
      developmentFee: cls.developmentFee,
      examFee: cls.examFee,
      updatedAt: serverTimestamp(),
    });
  }
  for (const docItem of DEFAULT_DOCUMENTS) {
    batch.set(doc(db, 'workspaces', workspaceId, 'documentTypes', docItem.id), {
      nameBn: docItem.nameBn,
      nameEn: docItem.nameEn,
      isRequired: docItem.isRequired,
      applicableClassIds: docItem.applicableClassIds,
      order: docItem.order,
      updatedAt: serverTimestamp(),
    });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/seed`);
  }

  const createdWs: Workspace = {
    id: workspaceId,
    madrasaNameBn,
    madrasaNameEn,
    academicYear,
    hijriOffsetDays: 0,
    ownerId: user.uid,
    ownerEmail,
    staffEmails: ownerEmail ? [ownerEmail] : [],
    createdAt: null,
    updatedAt: null,
  };
  cacheWorkspace(createdWs);
  return createdWs;
}

/**
 * Backward-compatible entry point. Returns the existing workspace; creates
 * it only when a signed-in user is supplied (or already signed in), who
 * then becomes owner/first admin. Signed-out callers get a clear error
 * instead of an unauthenticated workspace with a fabricated owner — boot
 * code should use getDefaultWorkspace() + subscribeAuthState instead.
 */
export async function findOrCreateDefaultWorkspace(
  user?: AuthUser | null
): Promise<Workspace> {
  const existing = await getDefaultWorkspace();
  if (existing) return existing;
  const actor = user ?? auth.currentUser;
  if (!actor) {
    throw new Error(
      'ওয়ার্কস্পেস তৈরি করতে প্রথমে অনুমোদিত অ্যাকাউন্ট দিয়ে লগইন করুন। (Sign in before creating the workspace)'
    );
  }
  return bootstrapDefaultWorkspace(actor);
}

export async function updateWorkspaceProfile(
  workspaceId: string,
  madrasaNameBn: string,
  madrasaNameEn: string,
  academicYear: string,
  hijriOffsetDays: number
): Promise<void> {
  const path = `workspaces/${workspaceId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      madrasaNameBn:
        sanitizeText(madrasaNameBn, FIELD_LIMITS.MADRASA_NAME_MAX) ||
        'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
      madrasaNameEn:
        sanitizeText(madrasaNameEn, FIELD_LIMITS.MADRASA_NAME_MAX) ||
        'An-Nahda Global Model Madrasa',
      academicYear:
        sanitizeText(academicYear, FIELD_LIMITS.ACADEMIC_YEAR_MAX) ||
        String(new Date().getFullYear()),
      hijriOffsetDays: Math.max(-2, Math.min(2, Math.round(hijriOffsetDays))),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'মাদ্রাসা সেটিংস',
      locationEn: 'Madrasa Settings',
      actionType: 'settings',
      targetId: workspaceId,
      targetLabel: sanitizeText(madrasaNameBn, 120),
      summaryBn: `মাদ্রাসার সাধারণ তথ্য ও শিক্ষাবর্ষ (${sanitizeText(academicYear, 20)}) আপডেট করা হয়েছে`,
      summaryEn: `Updated workspace profile and academic year (${sanitizeText(academicYear, 20)})`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Service-level admin guard mirroring the Firestore Rules: the actor must
 * be the workspace owner (ownerId === uid) or an active admin member.
 * Rules remain the real enforcement; this fails fast with a clear message
 * and keeps admin-only flows (member/guardian management, access-record
 * restore) from being triggered by non-admin UI paths.
 */
export async function requireWorkspaceAdmin(
  workspaceId: string,
  actorUid?: string
): Promise<string> {
  const uid = (actorUid || auth.currentUser?.uid || '').trim();
  if (!uid) {
    throw new Error(
      'এই কাজের জন্য অ্যাডমিন অ্যাকাউন্ট দিয়ে লগইন প্রয়োজন। (Admin sign-in required)'
    );
  }
  const [wsSnap, memberSnap] = await Promise.all([
    getDoc(doc(db, 'workspaces', workspaceId)),
    getDoc(doc(db, 'workspaces', workspaceId, 'members', uid)),
  ]);
  const ownerId = wsSnap.exists()
    ? sanitizeWorkspaceRecord(wsSnap.id, wsSnap.data()).ownerId
    : '';
  if (ownerId && ownerId === uid) return uid;
  if (memberSnap.exists()) {
    const member = sanitizeMemberRecord(memberSnap.id, memberSnap.data());
    if (member.role === 'admin' && member.status === 'active') return uid;
  }
  throw new Error(
    'শুধু অ্যাডমিন এই কাজটি করতে পারবেন। (Only an active admin can do this)'
  );
}

/**
 * One-time cleanup of pre-Phase-1 credential fields on the workspace
 * document. Admin-only; safe to run repeatedly.
 */
export async function stripLegacyWorkspaceSecurityFields(
  workspaceId: string
): Promise<void> {
  await requireWorkspaceAdmin(workspaceId);
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId), {
      staffPin: deleteField(),
      adminPin: deleteField(),
      staffPinHash: deleteField(),
      adminPinHash: deleteField(),
      githubRepo: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}`);
  }
}

/** One-time cleanup of legacy PIN fields on a single member document. */
export async function stripLegacyMemberSecurityFields(
  workspaceId: string,
  memberId: string
): Promise<void> {
  await requireWorkspaceAdmin(workspaceId);
  const path = `workspaces/${workspaceId}/members/${memberId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'members', memberId), {
      accessPin: deleteField(),
      accessPinHash: deleteField(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Staff members (members/{uid}) ----------

export interface SaveMemberPayload {
  uid: string;
  email: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
  status?: MemberStatus;
}

export async function getWorkspaceMemberByUid(
  workspaceId: string,
  uid: string,
  options?: { preferCache?: boolean }
): Promise<WorkspaceMember | null> {
  const path = `workspaces/${workspaceId}/members/${uid}`;
  const syncKey = `member_${uid}`;
  try {
    const ref = doc(db, 'workspaces', workspaceId, 'members', uid);
    if (options?.preferCache) {
      try {
        const cachedSnap = await getDocFromCache(ref);
        if (
          cachedSnap.exists() &&
          !shouldRefreshFromServer(workspaceId, syncKey, LOW_CHURN_TTL_MS, true)
        ) {
          return sanitizeMemberRecord(cachedSnap.id, cachedSnap.data());
        }
      } catch {
        // Cache miss — fall back to server read
      }
    }
    const snap = await getDoc(ref);
    if (snap.exists()) {
      markCollectionSynced(workspaceId, syncKey);
      return sanitizeMemberRecord(snap.id, snap.data());
    }
    return null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Admin-UI member list, including legacy email-keyed records to migrate. */
export async function listWorkspaceMembers(
  workspaceId: string
): Promise<WorkspaceMember[]> {
  const path = `workspaces/${workspaceId}/members`;
  try {
    const docs = await getAllDocsPaged(collection(db, 'workspaces', workspaceId, 'members'));
    return docs
      .map((d) => sanitizeMemberRecord(d.id, d.data()))
      .sort((a, b) =>
        (a.displayName || a.email).localeCompare(b.displayName || b.email)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function writeMemberRecord(
  workspaceId: string,
  payload: SaveMemberPayload
): Promise<WorkspaceMember> {
  const uid = payload.uid.trim();
  const email = normalizeEmail(payload.email);
  if (!uid) throw new Error('সদস্যের Firebase UID প্রয়োজন। (Member UID is required)');
  if (!email.includes('@')) {
    throw new Error('সদস্যের সঠিক ইমেইল প্রয়োজন। (Valid member email is required)');
  }
  const path = `workspaces/${workspaceId}/members/${uid}`;
  const existing = await getWorkspaceMemberByUid(workspaceId, uid);
  const member: WorkspaceMember = {
    id: uid,
    uid,
    email,
    displayName:
      sanitizeText(payload.displayName || '', 120) || email.split('@')[0],
    role: payload.role,
    assignedClassIds:
      (payload.role === 'teacher' || payload.role === 'class_teacher')
      ? payload.assignedClassIds.slice(0, 20)
      : [],
    status: payload.status ?? existing?.status ?? 'active',
    createdAt: existing?.createdAt ?? null,
    updatedAt: existing?.updatedAt ?? null,
  };
  try {
    const memberRef = doc(db, 'workspaces', workspaceId, 'members', uid);
    if (existing) {
      // Targeted update guarantees createdAt stays byte-identical to pass Firestore Rules.
      await updateDoc(memberRef, {
        uid: member.uid,
        email: member.email,
        displayName: member.displayName,
        role: member.role,
        assignedClassIds: member.assignedClassIds,
        status: member.status,
        accessPin: deleteField(),
        accessPinHash: deleteField(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(memberRef, {
        uid: member.uid,
        email: member.email,
        displayName: member.displayName,
        role: member.role,
        assignedClassIds: member.assignedClassIds,
        status: member.status,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return member;
}

async function assertCanManageMemberTarget(
  workspaceId: string,
  actorUid: string,
  targetUid: string,
  action: 'edit' | 'suspend' | 'remove'
): Promise<void> {
  const [ws, actorMember, targetMember] = await Promise.all([
    getWorkspaceById(workspaceId).catch(() => null),
    getWorkspaceMemberByUid(workspaceId, actorUid, { preferCache: false }),
    getWorkspaceMemberByUid(workspaceId, targetUid, { preferCache: false }),
  ]);
  if (!targetMember) return;
  const decision = canManageMemberRecord({
    actorUid,
    actorRole: actorMember?.role,
    actorCreatedAt: actorMember?.createdAt,
    isOwner: Boolean(ws?.ownerId && ws.ownerId === actorUid),
    ownerId: ws?.ownerId,
    ownerEmail: ws?.ownerEmail,
    target: targetMember,
    action,
  });
  if (!decision.allowed) {
    if (decision.reason === 'owner') {
      throw new Error('প্রধান অ্যাডমিনের (মালিক) অনুমতি পরিবর্তন, বন্ধ বা অপসারণ করা যাবে না।');
    }
    if (decision.reason === 'senior_admin') {
      throw new Error('আগের অ্যাডমিনের অনুমতি পরিবর্তন, বন্ধ বা অপসারণ করা যাবে না।');
    }
    if (decision.reason === 'self') {
      throw new Error('নিজের অ্যাকাউন্ট বন্ধ বা অপসারণ করা যাবে না।');
    }
    throw new Error('শুধু অনুমোদিত অ্যাডমিন এই কাজটি করতে পারবেন।');
  }
}

/** Creates/updates the UID-keyed member record. Admin-only. */
export async function saveWorkspaceMemberByUid(
  workspaceId: string,
  payload: SaveMemberPayload
): Promise<WorkspaceMember> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  await assertCanManageMemberTarget(
    workspaceId,
    actorUid,
    payload.uid.trim(),
    payload.status === 'suspended' ? 'suspend' : 'edit'
  );
  return writeMemberRecord(workspaceId, payload);
}

/** Alias used by migration/bootstrap flows that create a UID record. */
export async function createUidMemberRecord(
  workspaceId: string,
  payload: SaveMemberPayload
): Promise<WorkspaceMember> {
  return saveWorkspaceMemberByUid(workspaceId, payload);
}

/**
 * Backward-compatible wrapper for the existing settings UI: same first
 * arguments and staff-email-list return value, but the payload must now
 * carry the member's UID and no PIN is accepted or stored. The returned
 * list is computed locally for UI state; authorization lives in
 * members/{uid}, so the workspace document's legacy staffEmails field is
 * no longer written here.
 */
export async function saveWorkspaceMember(
  workspaceId: string,
  currentStaffEmails: string[],
  payload: SaveMemberPayload
): Promise<string[]> {
  const member = await saveWorkspaceMemberByUid(workspaceId, payload);
  void logWorkspaceActivity(workspaceId, {
    moduleKey: 'settings',
    locationBn: 'স্টাফ ও দায়িত্ব ব্যবস্থাপনা',
    locationEn: 'Staff & Role Access',
    actionType: 'member',
    targetId: member.uid,
    targetLabel: member.displayName || member.email,
    summaryBn: `স্টাফ সদস্য আপডেট/সংরক্ষণ: ${member.displayName || member.email} (${member.role})`,
    summaryEn: `Saved member access: ${member.displayName || member.email} (${member.role})`,
    scope: 'system',
  });
  return Array.from(
    new Set([
      ...currentStaffEmails.map((e) => normalizeEmail(e)).filter(Boolean),
      member.email,
    ])
  ).slice(0, FIELD_LIMITS.STAFF_EMAILS_MAX);
}

export async function setWorkspaceMemberStatus(
  workspaceId: string,
  uid: string,
  status: MemberStatus
): Promise<void> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  if (uid === actorUid && status === 'suspended') {
    throw new Error('নিজের অ্যাকাউন্ট স্থগিত করা যাবে না। (You cannot suspend yourself)');
  }
  await assertCanManageMemberTarget(
    workspaceId,
    actorUid,
    uid,
    status === 'suspended' ? 'suspend' : 'edit'
  );
  const path = `workspaces/${workspaceId}/members/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'members', uid), {
      status,
      accessPin: deleteField(),
      accessPinHash: deleteField(),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'স্টাফ ও দায়িত্ব ব্যবস্থাপনা',
      locationEn: 'Staff & Role Access',
      actionType: 'member',
      targetId: uid,
      targetLabel: uid,
      summaryBn: status === 'suspended' ? `সদস্য অ্যাকাউন্ট স্থগিত করা হয়েছে` : `সদস্য অ্যাকাউন্ট পুনরায় সক্রিয় করা হয়েছে`,
      summaryEn: status === 'suspended' ? `Suspended staff member account` : `Reactivated staff member account`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function suspendWorkspaceMember(
  workspaceId: string,
  uid: string
): Promise<void> {
  return setWorkspaceMemberStatus(workspaceId, uid, 'suspended');
}

export async function reactivateWorkspaceMember(
  workspaceId: string,
  uid: string
): Promise<void> {
  return setWorkspaceMemberStatus(workspaceId, uid, 'active');
}

export async function removeWorkspaceMember(
  workspaceId: string,
  currentStaffEmails: string[],
  memberId: string,
  email: string
): Promise<string[]> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  if (memberId === actorUid) {
    throw new Error('নিজের সদস্য রেকর্ড মুছে ফেলা যাবে না। (You cannot remove yourself)');
  }
  await assertCanManageMemberTarget(workspaceId, actorUid, memberId, 'remove');
  const path = `workspaces/${workspaceId}/members/${memberId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', memberId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'স্টাফ ও দায়িত্ব ব্যবস্থাপনা',
      locationEn: 'Staff & Role Access',
      actionType: 'member',
      targetId: memberId,
      targetLabel: normalizeEmail(email) || memberId,
      summaryBn: `স্টাফ সদস্য তালিকা থেকে অপসারণ: ${normalizeEmail(email) || memberId}`,
      summaryEn: `Removed staff member: ${normalizeEmail(email) || memberId}`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
  const normalized = normalizeEmail(email);
  return currentStaffEmails.filter((e) => normalizeEmail(e) !== normalized);
}

/**
 * Creates the first admin member record for the workspace owner. Succeeds
 * only when workspace.ownerId === user.uid. Legacy workspaces first go
 * through claimLegacyWorkspaceOwnership(), where Firestore Rules require a
 * verified token email exactly matching workspace.ownerEmail.
 */
export async function bootstrapFirstAdmin(
  workspaceId: string,
  user: AuthUser
): Promise<WorkspaceMember> {
  const ws = await getWorkspaceById(workspaceId);
  if (!ws) {
    throw new Error('ওয়ার্কস্পেস পাওয়া যায়নি। (Workspace not found)');
  }
  if (!ws.ownerId || ws.ownerId !== user.uid) {
    throw new Error(
      'শুধু ওয়ার্কস্পেস মালিক (ownerId মিললে) প্রথম অ্যাডমিন তৈরি করতে পারবেন। (Only the workspace owner can bootstrap the first admin)'
    );
  }
  const existing = await getWorkspaceMemberByUid(workspaceId, user.uid);
  return writeMemberRecord(workspaceId, {
    uid: user.uid,
    email: normalizeEmail(user.email || existing?.email || ws.ownerEmail),
    displayName:
      existing?.displayName ||
      sanitizeText(user.displayName || '', 120) ||
      'প্রধান প্রিন্সিপাল / অ্যাডমিন',
    role: 'admin',
    assignedClassIds: [],
    status: 'active',
  });
}

export const ensureOwnerAdminMember = bootstrapFirstAdmin;

/**
 * One-time legacy migration claim. A signed-in user whose VERIFIED email
 * exactly matches workspace.ownerEmail may set ownerId to their own UID and
 * create/reactivate only their own admin member record. Firestore Rules
 * enforce the same checks server-side; email matching is never a permanent
 * authorization grant and no PIN is involved. Returns null for anyone who
 * is not the verified ownerEmail holder (including when Rules deny the
 * initial workspace read).
 */
export async function claimLegacyWorkspaceOwnership(
  workspaceId: string,
  user: AuthUser
): Promise<Workspace | null> {
  const email = await resolveAuthEmail(user);
  if (!email || !(await authEmailVerified(user))) return null;

  const workspaceRef = doc(db, 'workspaces', workspaceId);
  let workspaceSnap;
  try {
    workspaceSnap = await getDoc(workspaceRef);
  } catch {
    return null;
  }
  if (!workspaceSnap.exists()) return null;

  const raw = workspaceSnap.data() as Record<string, unknown>;
  const ownerEmail = normalizeEmail(
    typeof raw.ownerEmail === 'string' ? raw.ownerEmail : ''
  );
  if (ownerEmail !== email) return null;
  if (raw.ownerId === user.uid) {
    await bootstrapFirstAdmin(workspaceId, user);
    return getWorkspaceById(workspaceId);
  }

  const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
  try {
    await runTransaction(db, async (tx) => {
      const [freshWorkspaceSnap, memberSnap] = await Promise.all([
        tx.get(workspaceRef),
        tx.get(memberRef),
      ]);
      if (!freshWorkspaceSnap.exists()) {
        throw new Error('Workspace not found');
      }
      const fresh = freshWorkspaceSnap.data() as Record<string, unknown>;
      if (
        normalizeEmail(
          typeof fresh.ownerEmail === 'string' ? fresh.ownerEmail : ''
        ) !== email
      ) {
        throw new Error('Verified owner email does not match');
      }

      tx.update(workspaceRef, {
        madrasaNameBn:
          typeof fresh.madrasaNameBn === 'string' && fresh.madrasaNameBn
            ? fresh.madrasaNameBn
            : 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা',
        madrasaNameEn:
          typeof fresh.madrasaNameEn === 'string' && fresh.madrasaNameEn
            ? fresh.madrasaNameEn
            : 'An-Nahda Global Model Madrasa',
        academicYear:
          typeof fresh.academicYear === 'string' && fresh.academicYear
            ? fresh.academicYear
            : String(new Date().getFullYear()),
        staffEmails: Array.isArray(fresh.staffEmails)
          ? fresh.staffEmails
          : [email],
        ownerId: user.uid,
        ownerEmail: email,
        staffPin: deleteField(),
        adminPin: deleteField(),
        accessPin: deleteField(),
        staffPinHash: deleteField(),
        adminPinHash: deleteField(),
        accessPinHash: deleteField(),
        githubRepo: deleteField(),
        updatedAt: serverTimestamp(),
      });

      if (!memberSnap.exists()) {
        tx.set(memberRef, {
          uid: user.uid,
          email,
          displayName:
            sanitizeText(user.displayName || '', 120) ||
            'প্রধান প্রিন্সিপাল / অ্যাডমিন',
          role: 'admin',
          assignedClassIds: [],
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `workspaces/${workspaceId}/owner-claim`
    );
  }

  // If a same-UID member record already existed with a lesser role or a
  // suspended status, the now-claimed owner repairs it to active admin.
  await bootstrapFirstAdmin(workspaceId, user);
  return getWorkspaceById(workspaceId);
}

// ---------- Staff invites (memberInvites/{emailId}) ----------

export interface InviteMemberPayload {
  email: string;
  displayName: string;
  role: StaffRole;
  assignedClassIds: string[];
}

/**
 * Records a pending staff invitation. The invitee claims it after signing
 * in with that verified email (claimWorkspaceMemberInvite), or an admin
 * creates their account directly (createStaffAccountWithMember).
 */
export async function inviteWorkspaceMember(
  workspaceId: string,
  payload: InviteMemberPayload
): Promise<MemberInvite> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  const email = normalizeEmail(payload.email);
  if (!email.includes('@')) {
    throw new Error('আমন্ত্রণের জন্য সঠিক ইমেইল প্রয়োজন। (Valid invite email is required)');
  }
  const inviteId = memberInviteId(email);
  const path = `workspaces/${workspaceId}/memberInvites/${inviteId}`;
  const invite: MemberInvite = {
    id: inviteId,
    email,
    displayName:
      sanitizeText(payload.displayName || '', 120) || email.split('@')[0],
    role: payload.role,
    assignedClassIds:
      (payload.role === 'teacher' || payload.role === 'class_teacher')
      ? payload.assignedClassIds.slice(0, 20)
      : [],
    status: 'pending',
    invitedByUid: actorUid,
    claimedAt: null,
    createdAt: null,
    updatedAt: null,
  };
  try {
    const inviteRef = doc(db, 'workspaces', workspaceId, 'memberInvites', inviteId);
    const existingSnap = await getDoc(inviteRef);
    const existing = existingSnap.exists()
      ? sanitizeMemberInviteRecord(existingSnap.id, existingSnap.data())
      : null;
    if (existing) {
      await updateDoc(inviteRef, {
        displayName: invite.displayName,
        role: invite.role,
        assignedClassIds: invite.assignedClassIds,
        status: 'pending',
        invitedByUid: actorUid,
        claimedByUid: null,
        claimedAt: null,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(inviteRef, {
        email: invite.email,
        displayName: invite.displayName,
        role: invite.role,
        assignedClassIds: invite.assignedClassIds,
        status: 'pending',
        invitedByUid: actorUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    invite.createdAt = existing?.createdAt ?? null;
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'স্টাফ আমন্ত্রণ ও অনুমোদন',
      locationEn: 'Staff Invites',
      actionType: 'member',
      targetId: inviteId,
      targetLabel: invite.email,
      summaryBn: `নতুন স্টাফ আমন্ত্রণ পাঠানো হয়েছে: ${invite.displayName} (${invite.role})`,
      summaryEn: `Invited staff member: ${invite.displayName} (${invite.role})`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return invite;
}

export async function listMemberInvites(
  workspaceId: string
): Promise<MemberInvite[]> {
  await requireWorkspaceAdmin(workspaceId);
  const path = `workspaces/${workspaceId}/memberInvites`;
  try {
    const docs = await getAllDocsPaged(collection(db, 'workspaces', workspaceId, 'memberInvites'));
    return docs
      .map((d) => sanitizeMemberInviteRecord(d.id, d.data()))
      .sort((a, b) => a.email.localeCompare(b.email));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function revokeMemberInvite(
  workspaceId: string,
  email: string
): Promise<void> {
  await requireWorkspaceAdmin(workspaceId);
  const inviteId = memberInviteId(email);
  const path = `workspaces/${workspaceId}/memberInvites/${inviteId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'memberInvites', inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'স্টাফ আমন্ত্রণ ও অনুমোদন',
      locationEn: 'Staff Invites',
      actionType: 'member',
      targetId: inviteId,
      targetLabel: normalizeEmail(email),
      summaryBn: `ইমেইল আমন্ত্রণ বাতিল করা হয়েছে: ${normalizeEmail(email)}`,
      summaryEn: `Revoked staff invite: ${normalizeEmail(email)}`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Claims a pending invite for the signed-in user, creating members/{uid}.
 * Requires a verified email so nobody can register an invited address
 * first and take the staff role; Google accounts are already verified.
 * Returns null when there is no claimable invite for this user.
 */
export async function claimWorkspaceMemberInvite(
  workspaceId: string,
  user: AuthUser
): Promise<WorkspaceMember | null> {
  const email = await resolveAuthEmail(user);
  if (!email) return null;
  // Token claims decide: a Google account whose client emailVerified
  // flag is stale-false is still verified in the token Rules check.
  if (!(await authEmailVerified(user))) {
    throw new Error(
      'আপনার ইমেইল এখনো যাচাই হয়নি। Gmail-এ যাচাই লিংকে চাপ দিয়ে আবার ঢুকুন, অথবা Google দিয়ে ঢুকুন — Google-এ আলাদা যাচাই লাগে না।'
    );
  }
  const inviteId = memberInviteId(email);
  const inviteRef = doc(db, 'workspaces', workspaceId, 'memberInvites', inviteId);
  const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
  try {
    return await runTransaction(db, async (tx) => {
      const [inviteSnap, memberSnap] = await Promise.all([
        tx.get(inviteRef),
        tx.get(memberRef),
      ]);
      const existingMember = memberSnap.exists()
        ? sanitizeMemberRecord(memberSnap.id, memberSnap.data())
        : null;
      if (!inviteSnap.exists()) {
        return existingMember?.status === 'active' ? existingMember : null;
      }
      const invite = sanitizeMemberInviteRecord(inviteSnap.id, inviteSnap.data());
      if (invite.status !== 'pending' || invite.email !== email) {
        return existingMember?.status === 'active' ? existingMember : null;
      }
      // A suspended own record never self-reactivates through an invite;
      // only the admin can turn it back on.
      if (existingMember?.status === 'suspended') {
        throw new Error(
          'আপনার অ্যাকাউন্ট অ্যাডমিন বন্ধ করে রেখেছেন। চালু করতে অ্যাডমিনকে বলুন — নিজে থেকে চালু হবে না।'
        );
      }
      // Already active with an equal/higher role: keep it (never let a
      // stale lesser invite downgrade an Admin) and close the invite.
      const rank: Record<StaffRole, number> = {
        admin: 5, head_teacher: 4, moderator: 3, class_teacher: 2, teacher: 1,
      };
      if (
        existingMember?.status === 'active' &&
        existingMember.email === email &&
        rank[existingMember.role] >= rank[invite.role]
      ) {
        tx.update(inviteRef, {
          status: 'claimed',
          claimedByUid: user.uid,
          claimedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        return existingMember;
      }
      const member: WorkspaceMember = {
        id: user.uid,
        uid: user.uid,
        email,
        displayName:
          invite.displayName ||
          sanitizeText(user.displayName || '', 120) ||
          email.split('@')[0],
        role: invite.role,
        assignedClassIds: invite.assignedClassIds,
        status: 'active',
        createdAt: null,
        updatedAt: null,
      };
      tx.set(memberRef, {
        uid: member.uid,
        email: member.email,
        displayName: member.displayName,
        role: member.role,
        assignedClassIds: member.assignedClassIds,
        status: member.status,
        createdAt: existingMember?.createdAt ?? serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      tx.update(inviteRef, {
        status: 'claimed',
        claimedByUid: user.uid,
        claimedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return member;
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `workspaces/${workspaceId}/memberInvites/${inviteId}`
    );
  }
}

/**
 * Duplicate workspace created before the app settled on
 * DEFAULT_WORKSPACE_ID. Both owner Gmail accounts were added as admins
 * there, while the app reads/writes the default workspace — so a
 * verified staff member of the legacy workspace may claim the same
 * role in the default workspace. Firestore Rules enforce the same
 * check; no role is granted from email alone.
 */
export const LEGACY_WORKSPACE_ID = 'madrasa-Nw3LEqQaNWc0cX8V';

export interface MemberRepairDiagnostic {
  stage: string;
  code: string;
  message: string;
}

/**
 * Self-repair / identity claim on sign-in. Every path is tried
 * independently and every failure is logged with its stage — the old
 * version let one denied write abort all later paths and returned
 * null silently, which is how verified Google Admins stayed locked
 * out (2026-12-19). Order:
 * 1. Own members/{uid} is already an active record for this email:
 *    rewrite it valid if malformed, keep its role. A stale own record
 *    (suspended/pending/other role) does NOT short-circuit: an active
 *    same-email source record may still be claimed over it.
 * 2. Known source documents by id: email-keyed (both id forms) and
 *    UID-keyed records in this and the duplicate legacy workspace.
 * 3. Query by verified email in both workspaces and claim the exact
 *    stored role from the chosen source (804/806 Google case).
 * Rules re-verify every write; email alone grants nothing, a
 * suspended source claims nothing, role never grows beyond source.
 */
export async function repairOwnMemberRecord(
  workspaceId: string,
  user: AuthUser,
  options?: { onDiagnostic?: (d: MemberRepairDiagnostic) => void }
): Promise<WorkspaceMember | null> {
  // Google access-token accounts can have user.email AND providerData
  // email empty (live v1.0.76 "no-email"); resolve from reload + the
  // verified ID-token claims Rules themselves check.
  const email = await resolveAuthEmail(user);
  const diagnose = (stage: string, error: unknown) => {
    const code = (error as { code?: string })?.code || 'unknown';
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[member-claim] ${stage} failed (${code}): ${message}`);
    options?.onDiagnostic?.({ stage, code, message });
  };
  if (!email) {
    diagnose('no-email', new Error('Signed-in account has no email to match a member record.'));
    return null;
  }
  const memberRef = doc(db, 'workspaces', workspaceId, 'members', user.uid);
  const searchWorkspaces =
    workspaceId !== LEGACY_WORKSPACE_ID
      ? [workspaceId, LEGACY_WORKSPACE_ID]
      : [workspaceId];

  const writeClaim = async (input: {
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
    sourceWs: string;
    sourceId: string;
    createdAt?: unknown;
  }): Promise<WorkspaceMember> => {
    await setDoc(memberRef, {
      uid: user.uid,
      email,
      displayName: input.displayName,
      role: input.role,
      assignedClassIds: input.assignedClassIds,
      status: 'active',
      claimedFromUid: input.sourceId,
      claimedFromWorkspaceId: input.sourceWs,
      createdAt:
        input.createdAt && typeof input.createdAt === 'object'
          ? input.createdAt
          : serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: user.uid,
      uid: user.uid,
      email,
      displayName: input.displayName,
      role: input.role,
      assignedClassIds: input.assignedClassIds,
      status: 'active',
      createdAt: null,
      updatedAt: null,
    };
  };

  // 1. Own record.
  let ownRaw: Record<string, unknown> | null = null;
  let quotaHit = false;
  try {
    const ownSnap = await getDoc(memberRef);
    if (ownSnap.exists()) {
      ownRaw = ownSnap.data() as Record<string, unknown>;
      const plan = ownMemberRepairPlan(ownRaw, {
        uid: user.uid,
        email,
        displayName: user.displayName,
        recordId: ownSnap.id,
      });
      if (plan && plan.status === 'active' && plan.role === 'admin') {
        if (plan.needsWrite) {
          try {
            await setDoc(memberRef, {
              uid: user.uid,
              email,
              displayName: plan.displayName,
              role: plan.role,
              assignedClassIds: plan.assignedClassIds,
              status: 'active',
              createdAt:
                ownRaw.createdAt && typeof ownRaw.createdAt === 'object'
                  ? ownRaw.createdAt
                  : serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch (error) {
            diagnose('own-record-repair', error);
          }
        }
        return {
          id: user.uid, uid: user.uid, email,
          displayName: plan.displayName, role: plan.role,
          assignedClassIds: plan.assignedClassIds, status: 'active',
          createdAt: null, updatedAt: null,
        };
      }
      if (plan && plan.status === 'active' && !plan.needsWrite) {
        // Valid active non-admin record: still check below whether an
        // active Admin source exists for the same verified email (stale
        // duplicate identity), but never downgrade a valid record.
      }
    }
  } catch (error) {
    if (isQuotaExhaustedError(error)) quotaHit = true;
    diagnose('own-record-read', error);
  }

  // 2+3. Collect every candidate source, then claim from the best.
  const candidates: Array<{ workspaceId: string; id: string; raw: unknown }> = [];
  const seen = new Set<string>();
  const addCandidate = (wsId: string, id: string, raw: unknown) => {
    const key = `${wsId}/${id}`;
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ workspaceId: wsId, id, raw });
  };

  // The real workspace first: claim must work from its own records
  // alone, so deleting duplicate workspaces cannot break it. The
  // legacy workspace is only a fallback source.
  for (const wsId of searchWorkspaces) {
    if (quotaHit) break;
    // Every email-keyed id form hand-created records have used.
    const idForms = Array.from(new Set([
      emailToInviteId(email),
      email,
      email.replace(/[^a-zA-Z0-9_-]/g, '-'),
    ]));
    for (const id of idForms) {
      if (quotaHit) break;
      try {
        const ref = doc(db, 'workspaces', wsId, 'members', id);
        const snap = await getDoc(ref);
        if (snap.exists()) addCandidate(wsId, id, snap.data());
      } catch (error) {
        if (isQuotaExhaustedError(error)) quotaHit = true;
        diagnose(`source-read:${wsId}`, error);
      }
    }
  }
  if (!quotaHit && workspaceId !== LEGACY_WORKSPACE_ID) {
    try {
      const ref = doc(db, 'workspaces', LEGACY_WORKSPACE_ID, 'members', user.uid);
      const snap = await getDoc(ref);
      if (snap.exists()) addCandidate(LEGACY_WORKSPACE_ID, user.uid, snap.data());
    } catch (error) {
      if (isQuotaExhaustedError(error)) quotaHit = true;
      diagnose('source-read:legacy-uid', error);
    }
  }
  for (const wsId of searchWorkspaces) {
    if (quotaHit) break;
    // Stored email may carry any case; query the realistic variants.
    // Rules list-check lowercases the stored email before comparing.
    const variants = Array.from(new Set([
      email,
      email.toUpperCase(),
      email.charAt(0).toUpperCase() + email.slice(1),
    ]));
    // One exact-equality query per variant, never an 'in' query:
    // Rules list access must be provable from the query constraints,
    // and a single email == verified-email constraint is the form
    // that proof (and the emulator tests) support.
    for (const variant of variants) {
      if (quotaHit) break;
      try {
        const q = query(
          collection(db, 'workspaces', wsId, 'members'),
          where('email', '==', variant),
          limit(10)
        );
        const snap = await getDocs(q);
        snap.docs.forEach((d) => addCandidate(wsId, d.id, d.data()));
      } catch (error) {
        if (isQuotaExhaustedError(error)) quotaHit = true;
        diagnose(`source-query:${wsId}`, error);
      }
    }
  }

  const source = selectEmailClaimSource(candidates, {
    uid: user.uid,
    email,
    displayName: user.displayName,
  });
  if (!source) {
    // Distinct codes so the permission screen says WHICH failure it
    // was: zero candidates means the source reads themselves were
    // denied or missed (e.g. token email_verified=false), while
    // rejected candidates mean records were read but none claimable.
    const selectError = new Error(
      candidates.length
        ? 'No claimable active source record for the verified email.'
        : 'No member record found for the verified email.'
    ) as Error & { code?: string };
    selectError.code = candidates.length
      ? `rejected-${candidates.length}`
      : 'no-candidates';
    diagnose('source-select', selectError);
    // Fall back to a valid own record if one exists.
    if (ownRaw) {
      const plan = ownMemberRepairPlan(ownRaw, {
        uid: user.uid, email, displayName: user.displayName, recordId: user.uid,
      });
      if (plan && plan.status === 'active') {
        return {
          id: user.uid, uid: user.uid, email,
          displayName: plan.displayName, role: plan.role,
          assignedClassIds: plan.assignedClassIds, status: 'active',
          createdAt: null, updatedAt: null,
        };
      }
    }
    return null;
  }

  // Never downgrade or rewrite a valid active own record for an
  // equal/lower source role.
  if (ownRaw) {
    const ownPlan = ownMemberRepairPlan(ownRaw, {
      uid: user.uid, email, displayName: user.displayName, recordId: user.uid,
    });
    const rank: Record<StaffRole, number> = {
      admin: 5, head_teacher: 4, moderator: 3, class_teacher: 2, teacher: 1,
    };
    if (
      ownPlan && ownPlan.status === 'active' && !ownPlan.needsWrite &&
      rank[source.role] <= rank[ownPlan.role]
    ) {
      return {
        id: user.uid, uid: user.uid, email,
        displayName: ownPlan.displayName, role: ownPlan.role,
        assignedClassIds: ownPlan.assignedClassIds, status: 'active',
        createdAt: null, updatedAt: null,
      };
    }
  }

  try {
    return await writeClaim({
      displayName: source.displayName,
      role: source.role,
      assignedClassIds: source.assignedClassIds,
      sourceWs: source.workspaceId,
      sourceId: source.sourceUid,
      createdAt: ownRaw?.createdAt,
    });
  } catch (error) {
    diagnose('claim-write', error);
    return null;
  }
}

/**
 * Migrates a pre-Phase-1 email-keyed member record to a UID-keyed record
 * (admin creates the UID record once the person's Auth UID is known, e.g.
 * after they sign in once or an admin creates their account). The legacy
 * document is kept unless deleteLegacy is set, so the migration can be
 * verified before the old record is removed.
 */
export async function migrateLegacyEmailMemberToUid(
  workspaceId: string,
  input: {
    uid: string;
    legacyMemberId?: string;
    email?: string;
    displayName?: string;
    role?: StaffRole;
    assignedClassIds?: string[];
    status?: MemberStatus;
    deleteLegacy?: boolean;
  }
): Promise<WorkspaceMember> {
  await requireWorkspaceAdmin(workspaceId);
  const legacyId =
    input.legacyMemberId ||
    (input.email ? emailToInviteId(input.email) : '');
  let legacy: WorkspaceMember | null = null;
  if (legacyId) {
    const snap = await getDoc(
      doc(db, 'workspaces', workspaceId, 'members', legacyId)
    );
    if (snap.exists()) legacy = sanitizeMemberRecord(snap.id, snap.data());
  }
  const email = normalizeEmail(input.email || legacy?.email || '');
  if (!email.includes('@')) {
    throw new Error(
      'মাইগ্রেশনের জন্য সদস্যের ইমেইল পাওয়া যায়নি। (Member email not found for migration)'
    );
  }
  const member = await writeMemberRecord(workspaceId, {
    uid: input.uid,
    email,
    displayName: input.displayName || legacy?.displayName || '',
    role: input.role || legacy?.role || 'teacher',
    assignedClassIds: input.assignedClassIds || legacy?.assignedClassIds || [],
    status: input.status || legacy?.status || 'active',
  });
  if (input.deleteLegacy && legacyId && legacyId !== input.uid) {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'members', legacyId));
  }
  return member;
}

/**
 * Admin flow: create a staff email/password account (without losing the
 * admin session) and its UID member record in one step. The temporary
 * password is handed to the staff member out-of-band; they should reset
 * it via sendPasswordReset on first use.
 */
export async function createStaffAccountWithMember(
  workspaceId: string,
  input: {
    email: string;
    password: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
  }
): Promise<{ account: CreatedAuthAccount; member: WorkspaceMember }> {
  await requireWorkspaceAdmin(workspaceId);
  const normalizedEmail = normalizeEmail(input.email);
  if (!normalizedEmail.includes('@')) {
    throw new Error('সঠিক ইমেইল ঠিকানা লিখুন। (Enter a valid email address)');
  }
  if (!input.password || input.password.length < 6) {
    throw new Error('কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন। (Password must be at least 6 characters)');
  }
  let account: CreatedAuthAccount;
  try {
    account = await createEmailPasswordAccount(
      normalizedEmail,
      input.password,
      input.displayName
    );
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/email-already-in-use') {
      const wrapped = new Error(
        'এই ইমেইল দিয়ে আগেই Firebase অ্যাকাউন্ট তৈরি করা আছে। তিনি নিজে লগইন করতে পারেন — নিচে “ইমেইল আমন্ত্রণ পাঠান” বাটনে চাপ দিলে তাঁর জন্য রোল অনুমোদন তৈরি হয়ে যাবে।'
      ) as Error & { code?: string };
      wrapped.code = code;
      throw wrapped;
    }
    throw new Error(formatAuthError(err, 'bn'));
  }
  try {
    const member = await writeMemberRecord(workspaceId, {
      uid: account.uid,
      email: account.email,
      displayName: input.displayName,
      role: input.role,
      assignedClassIds: input.assignedClassIds,
      status: 'active',
    });
    // Mark any pending invite for this email as claimed so it disappears from Pending Invites.
    try {
      const inviteRef = doc(
        db,
        'workspaces',
        workspaceId,
        'memberInvites',
        memberInviteId(account.email)
      );
      const inviteSnap = await getDoc(inviteRef);
      if (inviteSnap.exists() && inviteSnap.data()?.status === 'pending') {
        await updateDoc(inviteRef, {
          status: 'claimed',
          claimedByUid: account.uid,
          claimedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    } catch {
      // Non-fatal: active member record is already saved.
    }
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'স্টাফ অ্যাকাউন্ট তৈরি',
      locationEn: 'Staff Account Provisioning',
      actionType: 'member',
      targetId: member.uid,
      targetLabel: member.displayName || member.email,
      summaryBn: `নতুন স্টাফ অ্যাকাউন্ট তৈরি ও যুক্ত: ${member.displayName} (${member.role})`,
      summaryEn: `Created staff account & member access: ${member.displayName} (${member.role})`,
      scope: 'system',
    });
    return { account, member };
  } catch (error) {
    throw new Error(
      `অ্যাকাউন্ট তৈরি হয়েছে (UID: ${account.uid}) কিন্তু সদস্য রেকর্ড সেভ হয়নি। এই UID দিয়ে আবার সদস্য রেকর্ড তৈরি করুন। (${error instanceof Error ? error.message : 'member record failed'})`
    );
  }
}

// ---------- Self-service staff access requests (accessRequests/{uid}) ----------

/**
 * Lets a newly registered / signed-in (non-anonymous) user request staff
 * access so an Admin can approve them in ONE tap without email-verification
 * deadlocks or copying 28-character UIDs.
 */
export async function submitStaffAccessRequest(
  workspaceId: string,
  user: AuthUser,
  input?: {
    displayName?: string;
    requestedRole?: StaffRole;
    note?: string;
  }
): Promise<void> {
  if (!user || user.isAnonymous) {
    throw new Error('অ্যাক্সেস অনুরোধ পাঠাতে ইমেইল বা Google অ্যাকাউন্ট দিয়ে লগইন করুন।');
  }
  const email = normalizeEmail(user.email || '');
  if (!email.includes('@')) {
    throw new Error('এই অ্যাকাউন্টে সঠিক ইমেইল পাওয়া যায়নি।');
  }
  const ref = doc(db, 'workspaces', workspaceId, 'accessRequests', user.uid);
  const path = `workspaces/${workspaceId}/accessRequests/${user.uid}`;
  const displayName =
    sanitizeText(input?.displayName || user.displayName || '', 120) ||
    email.split('@')[0];
  const requestedRole: StaffRole = input?.requestedRole || 'teacher';
  const note = sanitizeText(input?.note || '', 200);
  try {
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      const status = existingSnap.data()?.status;
      if (status === 'approved') return;
      await updateDoc(ref, {
        displayName,
        requestedRole,
        ...(note ? { note } : {}),
        status: 'pending',
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        uid: user.uid,
        email,
        displayName,
        requestedRole,
        ...(note ? { note } : {}),
        status: 'pending',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/** Admin 1-tap approval: atomically creates/updates members/{uid} & marks request approved. */
export async function approveStaffAccessRequest(
  workspaceId: string,
  input: {
    requestUid: string;
    email: string;
    displayName: string;
    role: StaffRole;
    assignedClassIds: string[];
  }
): Promise<WorkspaceMember> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  const uid = input.requestUid.trim();
  const email = normalizeEmail(input.email);
  const displayName = sanitizeText(input.displayName || '', 120) || email.split('@')[0];
  const assignedClassIds =
    input.role === 'teacher' || input.role === 'class_teacher'
      ? input.assignedClassIds.slice(0, 20)
      : [];
  const reqRef = doc(db, 'workspaces', workspaceId, 'accessRequests', uid);
  const memberRef = doc(db, 'workspaces', workspaceId, 'members', uid);
  const inviteRef = doc(db, 'workspaces', workspaceId, 'memberInvites', memberInviteId(email));
  const path = `workspaces/${workspaceId}/accessRequests/${uid}`;
  try {
    await runTransaction(db, async (tx) => {
      const [memberSnap, reqSnap, inviteSnap] = await Promise.all([
        tx.get(memberRef),
        tx.get(reqRef),
        tx.get(inviteRef),
      ]);
      if (memberSnap.exists()) {
        tx.update(memberRef, {
          uid,
          email,
          displayName,
          role: input.role,
          assignedClassIds,
          status: 'active',
          updatedAt: serverTimestamp(),
        });
      } else {
        tx.set(memberRef, {
          uid,
          email,
          displayName,
          role: input.role,
          assignedClassIds,
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (reqSnap.exists()) {
        tx.update(reqRef, {
          displayName,
          requestedRole: input.role,
          status: 'approved',
          reviewedByUid: actorUid,
          reviewedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      if (inviteSnap.exists() && inviteSnap.data()?.status === 'pending') {
        tx.update(inviteRef, {
          status: 'claimed',
          claimedByUid: uid,
          claimedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'অ্যাক্সেস অনুরোধ অনুমোদন',
      locationEn: 'Access Approvals',
      actionType: 'approval',
      targetId: uid,
      targetLabel: displayName,
      summaryBn: `স্টাফ অনুমোদন সম্পন্ন: ${displayName} (${input.role})`,
      summaryEn: `Approved staff access request: ${displayName} (${input.role})`,
      scope: 'system',
    });
    return {
      id: uid,
      uid,
      email,
      displayName,
      role: input.role,
      assignedClassIds,
      status: 'active',
      createdAt: null,
      updatedAt: null,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function rejectStaffAccessRequest(
  workspaceId: string,
  requestUid: string
): Promise<void> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  const path = `workspaces/${workspaceId}/accessRequests/${requestUid}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'accessRequests', requestUid), {
      status: 'rejected',
      reviewedByUid: actorUid,
      reviewedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'settings',
      locationBn: 'অ্যাক্সেস অনুরোধ অনুমোদন',
      locationEn: 'Access Approvals',
      actionType: 'approval',
      targetId: requestUid,
      targetLabel: requestUid,
      summaryBn: `স্টাফ অ্যাক্সেস অনুরোধ বাতিল/প্রত্যাখ্যান করা হয়েছে`,
      summaryEn: `Rejected pending staff access request`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// ---------- Guardians (guardians/{uid}) & links (guardianLinks/{uid_studentId}) ----------

export interface SaveGuardianProfilePayload {
  uid: string;
  email: string;
  displayName: string;
  phone?: string;
  status?: GuardianStatus;
}

export async function getGuardianProfile(
  workspaceId: string,
  uid: string
): Promise<GuardianProfile | null> {
  const path = `workspaces/${workspaceId}/guardians/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'workspaces', workspaceId, 'guardians', uid));
    return snap.exists() ? sanitizeGuardianProfileRecord(snap.id, snap.data()) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Admin-UI guardian list. */
export async function listGuardianProfiles(
  workspaceId: string
): Promise<GuardianProfile[]> {
  await requireWorkspaceAdmin(workspaceId);
  const path = `workspaces/${workspaceId}/guardians`;
  try {
    const docs = await getAllDocsPaged(collection(db, 'workspaces', workspaceId, 'guardians'));
    return docs
      .map((d) => sanitizeGuardianProfileRecord(d.id, d.data()))
      .sort((a, b) =>
        (a.displayName || a.email).localeCompare(b.displayName || b.email)
      );
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function writeGuardianProfileRecord(
  workspaceId: string,
  payload: SaveGuardianProfilePayload
): Promise<GuardianProfile> {
  const uid = payload.uid.trim();
  if (!uid) throw new Error('অভিভাবকের Firebase UID প্রয়োজন। (Guardian UID is required)');
  const email = normalizeEmail(payload.email);
  const existing = await getGuardianProfile(workspaceId, uid);
  const profile: GuardianProfile = {
    id: uid,
    uid,
    email: email || existing?.email || '',
    displayName:
      sanitizeText(payload.displayName || '', 120) ||
      existing?.displayName ||
      email.split('@')[0] ||
      '',
    phone:
      sanitizeText(toLatinDigits(payload.phone || ''), FIELD_LIMITS.GUARDIAN_PHONE_MAX) ||
      existing?.phone ||
      '',
    status: payload.status ?? existing?.status ?? 'active',
    createdAt: existing?.createdAt ?? null,
    updatedAt: existing?.updatedAt ?? null,
  };
  if (profile.phone.replace(/\D/g, '').length < 6) {
    throw new Error(
      'অভিভাবকের সঠিক মোবাইল নম্বর প্রয়োজন। (A valid guardian phone number is required)'
    );
  }
  const path = `workspaces/${workspaceId}/guardians/${uid}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'guardians', uid), {
      uid: profile.uid,
      email: profile.email,
      displayName: profile.displayName,
      phone: profile.phone,
      status: profile.status,
      createdAt: existing?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return profile;
}

/** Saves a guardian profile; guardians may save only their own, admins any. */
export async function saveGuardianProfile(
  workspaceId: string,
  payload: SaveGuardianProfilePayload
): Promise<GuardianProfile> {
  if (auth.currentUser?.uid !== payload.uid) {
    await requireWorkspaceAdmin(workspaceId);
    return writeGuardianProfileRecord(workspaceId, payload);
  }
  // Self-save: status is staff-controlled, so it is never taken from the
  // guardian's own payload.
  const { status: _ignoredStatus, ...selfPayload } = payload;
  void _ignoredStatus;
  return writeGuardianProfileRecord(workspaceId, selfPayload);
}

export async function setGuardianProfileStatus(
  workspaceId: string,
  uid: string,
  status: GuardianStatus
): Promise<void> {
  await requireWorkspaceAdmin(workspaceId);
  const path = `workspaces/${workspaceId}/guardians/${uid}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'guardians', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function getGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string
): Promise<GuardianLink | null> {
  const linkId = guardianLinkId(guardianUid, studentId);
  const path = `workspaces/${workspaceId}/guardianLinks/${linkId}`;
  try {
    const snap = await getDoc(
      doc(db, 'workspaces', workspaceId, 'guardianLinks', linkId)
    );
    return snap.exists() ? sanitizeGuardianLinkRecord(snap.id, snap.data()) : null;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function listGuardianLinks(
  workspaceId: string,
  filter?: {
    guardianUid?: string;
    studentId?: string;
    status?: GuardianLinkStatus;
  }
): Promise<GuardianLink[]> {
  const path = `workspaces/${workspaceId}/guardianLinks`;
  try {
    const constraints = [];
    if (filter?.guardianUid) {
      constraints.push(where('guardianUid', '==', filter.guardianUid));
    } else if (filter?.studentId) {
      constraints.push(where('studentId', '==', filter.studentId));
    }
    const docs = await getAllDocsPaged(
      collection(db, 'workspaces', workspaceId, 'guardianLinks'),
      constraints
    );
    return docs
      .map((d) => sanitizeGuardianLinkRecord(d.id, d.data()))
      .filter((link) => !filter?.status || link.status === filter.status)
      .sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

async function writeGuardianLinkRecord(
  workspaceId: string,
  input: {
    guardianUid: string;
    studentId: string;
    relation?: string;
    status: GuardianLinkStatus;
    approvedBy?: string;
  }
): Promise<GuardianLink> {
  const guardianUid = input.guardianUid.trim();
  const studentId = input.studentId.trim();
  if (!guardianUid || !studentId) {
    throw new Error(
      'অভিভাবক UID ও শিক্ষার্থী আইডি প্রয়োজন। (Guardian UID and student id are required)'
    );
  }
  const linkId = guardianLinkId(guardianUid, studentId);
  const existing = await getGuardianLink(workspaceId, guardianUid, studentId);
  const link: GuardianLink = {
    id: linkId,
    guardianUid,
    studentId,
    relation:
      sanitizeText(input.relation || '', FIELD_LIMITS.GUARDIAN_RELATION_MAX) ||
      existing?.relation ||
      'অভিভাবক',
    status: input.status,
    approvedBy:
      input.status === 'approved'
        ? input.approvedBy ?? existing?.approvedBy ?? null
        : null,
    approvedAt: input.status === 'approved' ? existing?.approvedAt ?? null : null,
    createdAt: existing?.createdAt ?? null,
    updatedAt: existing?.updatedAt ?? null,
  };
  const path = `workspaces/${workspaceId}/guardianLinks/${linkId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'guardianLinks', linkId), {
      guardianUid: link.guardianUid,
      studentId: link.studentId,
      relation: link.relation,
      status: link.status,
      approvedBy: link.approvedBy,
      approvedAt: link.status === 'approved' ? serverTimestamp() : null,
      createdAt: existing?.createdAt ?? serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
  return link;
}

/**
 * Guardian self-service link request (status stays pending until an admin
 * approves). Re-requesting a revoked link returns it to pending; an
 * already approved/pending link is returned unchanged.
 */
export async function requestGuardianLink(
  workspaceId: string,
  input: { guardianUid: string; studentId: string; relation?: string }
): Promise<GuardianLink> {
  if (auth.currentUser?.uid !== input.guardianUid) {
    await requireWorkspaceAdmin(workspaceId);
  }
  const existing = await getGuardianLink(
    workspaceId,
    input.guardianUid,
    input.studentId
  );
  if (existing && existing.status !== 'revoked') return existing;
  if (existing?.status === 'revoked') {
    throw new Error(
      'এই সংযোগটি বাতিল করা হয়েছে; পুনরায় চালু করতে মাদ্রাসা অফিসে যোগাযোগ করুন। (This link was revoked; contact the madrasa office to restore it)'
    );
  }
  return writeGuardianLinkRecord(workspaceId, {
    ...input,
    status: 'pending',
  });
}

/** Admin-created link; pass status 'approved' to grant access immediately. */
export async function createGuardianLink(
  workspaceId: string,
  input: {
    guardianUid: string;
    studentId: string;
    relation?: string;
    status?: GuardianLinkStatus;
  }
): Promise<GuardianLink> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  const status = input.status ?? 'pending';
  return writeGuardianLinkRecord(workspaceId, {
    ...input,
    status,
    approvedBy: status === 'approved' ? actorUid : undefined,
  });
}

export async function approveGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string
): Promise<void> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  const linkId = guardianLinkId(guardianUid, studentId);
  const path = `workspaces/${workspaceId}/guardianLinks/${linkId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'guardianLinks', linkId), {
      status: 'approved',
      approvedBy: actorUid,
      approvedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function revokeGuardianLink(
  workspaceId: string,
  guardianUid: string,
  studentId: string
): Promise<void> {
  await requireWorkspaceAdmin(workspaceId);
  const linkId = guardianLinkId(guardianUid, studentId);
  const path = `workspaces/${workspaceId}/guardianLinks/${linkId}`;
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'guardianLinks', linkId), {
      status: 'revoked',
      approvedBy: null,
      approvedAt: null,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

async function getGuardianLinkById(
  workspaceId: string,
  linkId: string
): Promise<GuardianLink> {
  const path = `workspaces/${workspaceId}/guardianLinks/${linkId}`;
  try {
    const snap = await getDoc(
      doc(db, 'workspaces', workspaceId, 'guardianLinks', linkId)
    );
    if (!snap.exists()) {
      throw new Error('অভিভাবক সংযোগটি পাওয়া যায়নি। (Guardian link not found)');
    }
    return sanitizeGuardianLinkRecord(snap.id, snap.data());
  } catch (error) {
    if (error instanceof Error && error.message.includes('Guardian link not found')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.GET, path);
  }
}

/** Approve by deterministic link id, as admin list UIs hold it. */
export async function approveGuardianLinkById(
  workspaceId: string,
  linkId: string
): Promise<void> {
  const link = await getGuardianLinkById(workspaceId, linkId);
  await approveGuardianLink(workspaceId, link.guardianUid, link.studentId);
  void logWorkspaceActivity(workspaceId, {
    moduleKey: 'settings',
    locationBn: 'অভিভাবক সংযোগ অনুমোদন',
    locationEn: 'Guardian Links',
    actionType: 'guardian_link',
    targetId: linkId,
    targetLabel: link.studentId,
    summaryBn: `অভিভাবক ও শিক্ষার্থীর সংযোগ অনুমোদন করা হয়েছে`,
    summaryEn: `Approved guardian-student portal link`,
    scope: 'system',
  });
}

/** Revoke by deterministic link id, as admin list UIs hold it. */
export async function revokeGuardianLinkById(
  workspaceId: string,
  linkId: string
): Promise<void> {
  const link = await getGuardianLinkById(workspaceId, linkId);
  await revokeGuardianLink(workspaceId, link.guardianUid, link.studentId);
  void logWorkspaceActivity(workspaceId, {
    moduleKey: 'settings',
    locationBn: 'অভিভাবক সংযোগ অনুমোদন',
    locationEn: 'Guardian Links',
    actionType: 'guardian_link',
    targetId: linkId,
    targetLabel: link.studentId,
    summaryBn: `অভিভাবক সংযোগ বাতিল করা হয়েছে`,
    summaryEn: `Revoked guardian-student portal link`,
    scope: 'system',
  });
}

/**
 * Admin flow: create a guardian email/password account (admin session is
 * preserved), its profile, and optionally a student link — approved
 * immediately when approveLink is set, otherwise pending.
 */
export async function createGuardianAccountWithProfile(
  workspaceId: string,
  input: {
    email: string;
    password: string;
    displayName: string;
    phone: string;
    studentId?: string;
    relation?: string;
    approveLink?: boolean;
  }
): Promise<{
  account: CreatedAuthAccount;
  profile: GuardianProfile;
  link: GuardianLink | null;
}> {
  const actorUid = await requireWorkspaceAdmin(workspaceId);
  const account = await createEmailPasswordAccount(
    input.email,
    input.password,
    input.displayName
  );
  try {
    const profile = await writeGuardianProfileRecord(workspaceId, {
      uid: account.uid,
      email: account.email,
      displayName: input.displayName,
      phone: input.phone,
      status: 'active',
    });
    const link = input.studentId
      ? await writeGuardianLinkRecord(workspaceId, {
          guardianUid: account.uid,
          studentId: input.studentId,
          relation: input.relation,
          status: input.approveLink ? 'approved' : 'pending',
          approvedBy: input.approveLink ? actorUid : undefined,
        })
      : null;
    return { account, profile, link };
  } catch (error) {
    throw new Error(
      `অ্যাকাউন্ট তৈরি হয়েছে (UID: ${account.uid}) কিন্তু অভিভাবক রেকর্ড সেভ হয়নি। এই UID দিয়ে আবার রেকর্ড তৈরি করুন। (${error instanceof Error ? error.message : 'guardian record failed'})`
    );
  }
}

/**
 * Guardian self-registration: creates and signs in the account, saves the
 * profile, and files a pending link request for admin approval.
 * No student access is granted until the link is approved.
 */
export async function registerGuardianAccount(
  workspaceId: string,
  input: {
    email: string;
    password: string;
    displayName: string;
    phone: string;
    studentId?: string;
    relation?: string;
  }
): Promise<{
  user: AuthUser;
  profile: GuardianProfile;
  link: GuardianLink | null;
}> {
  const user = await registerWithEmailPassword(
    input.email,
    input.password,
    input.displayName
  );
  const profile = await writeGuardianProfileRecord(workspaceId, {
    uid: user.uid,
    email: user.email || input.email,
    displayName: input.displayName,
    phone: input.phone,
    status: 'active',
  });
  const link = input.studentId
    ? await requestGuardianLink(workspaceId, {
        guardianUid: user.uid,
        studentId: input.studentId,
        relation: input.relation,
      })
    : null;
  return { user, profile, link };
}

/**
 * Targeted guardianAccess sync for only the students/phones affected by a
 * single save, archive, restore, batch save, or promotion.
 * Reads the students collection from IndexedDB cache first (0 server reads),
 * falling back to narrow phone-equality queries only if cache is empty, and
 * reads/writes only the 1-4 hashed guardianAccess docs that could change.
 */
async function syncGuardianAccessForAffectedStudents(
  workspaceId: string,
  previousStudents: GuardianAccessSourceStudent[],
  updatedStudents: GuardianAccessSourceStudent[]
): Promise<void> {
  try {
    const actorUid = auth.currentUser?.uid || '';
    const affectedPhones = new Set<string>();
    const targetDocIds = new Set<string>();

    const collectTargets = async (stu: GuardianAccessSourceStudent) => {
      const phones = Array.from(
        new Set([
          ...extractGuardianPhones(stu.guardianPhone || ''),
          ...extractGuardianPhones(stu.guardianPhone2 || ''),
        ])
      );
      const roll = normalizeRoll(stu.classRoll ?? 0);
      for (const p of phones) {
        affectedPhones.add(p);
        targetDocIds.add(await guardianPhoneAccessId(p));
        if (roll > 0) {
          targetDocIds.add(await guardianAccessId(p, roll));
        }
      }
    };

    for (const stu of [...previousStudents, ...updatedStudents]) {
      await collectTargets(stu);
    }
    if (affectedPhones.size === 0 || targetDocIds.size === 0) return;

    // 1. Load students sharing any affected phone from IndexedDB cache first (0 server reads).
    const studentsById = new Map<string, GuardianAccessSourceStudent>();
    const studentsCol = collection(db, 'workspaces', workspaceId, 'students');
    let cacheHasStudents = false;
    try {
      const cachedSnap = await getDocsFromCache(studentsCol);
      if (!cachedSnap.empty) {
        cacheHasStudents = true;
        for (const d of cachedSnap.docs) {
          const raw = d.data() as Record<string, unknown>;
          studentsById.set(d.id, {
            id: d.id,
            nameBn: String(raw.nameBn || ''),
            nameEn: String(raw.nameEn || ''),
            classId: String(raw.classId || ''),
            classRoll: typeof raw.classRoll === 'number' ? raw.classRoll : undefined,
            guardianPhone: String(raw.guardianPhone || ''),
            guardianPhone2: String(raw.guardianPhone2 || ''),
            enrollmentStatus: String(raw.enrollmentStatus || 'active'),
          });
        }
      }
    } catch {
      // Cache unavailable; fall back to narrow phone-equality queries below.
    }

    if (!cacheHasStudents) {
      const phoneArray = Array.from(affectedPhones).slice(0, 10);
      for (const p of phoneArray) {
        const [s1, s2] = await Promise.all([
          getDocs(query(studentsCol, where('guardianPhone', '==', p), limit(40))),
          getDocs(query(studentsCol, where('guardianPhone2', '==', p), limit(40))),
        ]);
        for (const d of [...s1.docs, ...s2.docs]) {
          const raw = d.data() as Record<string, unknown>;
          studentsById.set(d.id, {
            id: d.id,
            nameBn: String(raw.nameBn || ''),
            nameEn: String(raw.nameEn || ''),
            classId: String(raw.classId || ''),
            classRoll: typeof raw.classRoll === 'number' ? raw.classRoll : undefined,
            guardianPhone: String(raw.guardianPhone || ''),
            guardianPhone2: String(raw.guardianPhone2 || ''),
            enrollmentStatus: String(raw.enrollmentStatus || 'active'),
          });
        }
      }
    }

    // Patch in the exact latest saved/archived/promoted state.
    for (const stu of updatedStudents) {
      if (stu.id) studentsById.set(stu.id, stu);
    }

    // Filter strictly to students linked to any affected phone.
    const relevantStudents: GuardianAccessSourceStudent[] = [];
    for (const stu of studentsById.values()) {
      const phones = [
        ...extractGuardianPhones(stu.guardianPhone || ''),
        ...extractGuardianPhones(stu.guardianPhone2 || ''),
      ];
      if (phones.some((p) => affectedPhones.has(p))) {
        relevantStudents.push(stu);
      }
    }

    const desired = await buildGuardianAccessDocs(relevantStudents);
    let batch = writeBatch(db);
    let ops = 0;

    for (const accessId of targetDocIds) {
      const ref = doc(db, 'workspaces', workspaceId, 'guardianAccess', accessId);
      let existingSnap = null;
      try {
        const cached = await getDocFromCache(ref);
        if (cached.exists()) existingSnap = cached;
      } catch {
        // Cache miss; fetch once from server below.
      }
      if (!existingSnap) {
        existingSnap = await getDoc(ref);
      }
      const nextDoc = desired.get(accessId);

      if (!nextDoc) {
        if (existingSnap.exists()) {
          batch.delete(ref);
          ops += 1;
        }
        continue;
      }

      const nextSig = guardianAccessContentSignature({
        status: 'active',
        studentIds: nextDoc.studentIds,
        students: nextDoc.students,
      });

      if (existingSnap.exists()) {
        const raw = existingSnap.data() as Record<string, unknown>;
        const existingSig = guardianAccessContentSignature({
          status: String(raw.status || 'active'),
          studentIds: Array.isArray(raw.studentIds) ? raw.studentIds.map(String) : [],
          students: Array.isArray(raw.students)
            ? (raw.students as Array<{
                id?: string;
                studentId?: string;
                nameBn?: string;
                nameEn?: string;
                classId?: string;
                classRoll?: number;
              }>)
            : [],
        });
        if (existingSig === nextSig) continue;
        batch.set(
          ref,
          {
            studentIds: nextDoc.studentIds,
            students: nextDoc.students,
            status: 'active',
            updatedByUid: actorUid,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        );
      } else {
        batch.set(ref, {
          studentIds: nextDoc.studentIds,
          students: nextDoc.students,
          status: 'active',
          updatedByUid: actorUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      ops += 1;
      if (ops >= 400) {
        await batch.commit();
        batch = writeBatch(db);
        ops = 0;
      }
    }

    if (ops > 0) await batch.commit();
  } catch (error) {
    console.warn('Targeted guardian access sync failed; run Settings backfill if needed', error);
  }
}

/**
 * Rebuilds every guardianAccess document from current student records.
 * Idempotent manual backfill action in Settings.
 */
export async function rebuildGuardianAccess(workspaceId: string): Promise<number> {
  const actorUid = auth.currentUser?.uid || '';
  const students: Array<Record<string, unknown> & { id: string }> = [];
  let cursor: unknown = null;
  for (;;) {
    const constraints = [
      orderBy(documentId()),
      ...(cursor ? [startAfter(cursor)] : []),
      limit(400),
    ];
    const snap = await getDocs(
      query(collection(db, 'workspaces', workspaceId, 'students'), ...constraints)
    );
    if (snap.empty) break;
    snap.docs.forEach((d) => students.push({ id: d.id, ...(d.data() as Record<string, unknown>) }));
    cursor = snap.docs[snap.docs.length - 1];
    if (snap.size < 400) break;
  }
  const desired = await buildGuardianAccessDocs(
    students.map((s) => ({
      id: s.id,
      nameBn: String(s.nameBn || ''),
      nameEn: String(s.nameEn || ''),
      classId: String(s.classId || ''),
      classRoll: typeof s.classRoll === 'number' ? s.classRoll : undefined,
      guardianPhone: String(s.guardianPhone || ''),
      guardianPhone2: String(s.guardianPhone2 || ''),
      enrollmentStatus: String(s.enrollmentStatus || 'active'),
    }))
  );
  if (
    desired.size === 0 &&
    students.some((s) => Boolean(String(s.guardianPhone || '').trim() || String(s.guardianPhone2 || '').trim()))
  ) {
    return 0;
  }
  const existingDocs = await getAllDocsPaged(
    collection(db, 'workspaces', workspaceId, 'guardianAccess')
  );
  const existingSigMap = new Map<string, string>();
  for (const d of existingDocs) {
    const raw = d.data();
    existingSigMap.set(
      d.id,
      guardianAccessContentSignature({
        status: String(raw.status || 'active'),
        studentIds: Array.isArray(raw.studentIds) ? raw.studentIds.map(String) : [],
        students: Array.isArray(raw.students)
          ? (raw.students as Array<{
              id?: string;
              studentId?: string;
              nameBn?: string;
              nameEn?: string;
              classId?: string;
              classRoll?: number;
            }>)
          : [],
      })
    );
  }

  let batch = writeBatch(db);
  let ops = 0;
  let written = 0;
  const flush = async () => {
    if (ops > 0) await batch.commit();
    batch = writeBatch(db);
    ops = 0;
  };
  for (const [accessId, data] of desired) {
    const nextSig = guardianAccessContentSignature({
      status: 'active',
      studentIds: data.studentIds,
      students: data.students,
    });
    if (existingSigMap.get(accessId) === nextSig) {
      continue;
    }
    const ref = doc(db, 'workspaces', workspaceId, 'guardianAccess', accessId);
    const basePayload = {
      studentIds: data.studentIds,
      students: data.students,
      status: 'active',
      updatedByUid: actorUid,
      updatedAt: serverTimestamp(),
    };
    if (existingSigMap.has(accessId)) {
      batch.set(ref, basePayload, { merge: true });
    } else {
      batch.set(ref, { ...basePayload, createdAt: serverTimestamp() });
    }
    ops += 1;
    written += 1;
    if (ops >= 400) await flush();
  }
  for (const id of existingSigMap.keys()) {
    if (!desired.has(id)) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'guardianAccess', id));
      ops += 1;
      written += 1;
      if (ops >= 400) await flush();
    }
  }
  await flush();
  return written;
}

/**
 * Guardian sign-in with mobile number only (roll & student name optional).
 * Anonymous Firebase Auth session is bound to the matching hashed
 * guardianAccess document; Rules scope every read to its studentIds.
 * Supports both new phone-only docs (all siblings across classes) and
 * legacy (mobile, roll) docs when a roll is supplied.
 */
export async function signInGuardianWithPhoneRoll(
  workspaceId: string,
  phone: string,
  rollInput = '',
  optionalStudentName = ''
): Promise<{ uid: string; studentIds: string[] }> {
  const normalizedPhone = normalizeGuardianPhone(phone);
  const rawRoll = (rollInput || '').trim();
  const roll = rawRoll ? normalizeRoll(rawRoll) : 0;
  const invalidPhoneError = new Error(
    'সঠিক ১১ সংখ্যার মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)।'
  );
  const notFoundError = new Error(
    rawRoll
      ? 'মোবাইল নম্বর বা রোল মিলছে না। অফিসে দেওয়া নম্বর ও শিক্ষার্থীর রোল ঠিক করে আবার চেষ্টা করুন।'
      : 'এই মোবাইল নম্বরটি অফিসে নিবন্ধিত পাওয়া যায়নি। অফিসে দেওয়া মোবাইল নম্বর ঠিক করে আবার চেষ্টা করুন অথবা মাদ্রাসা অফিসে সিঙ্ক করতে বলুন।'
  );
  if (!normalizedPhone) throw invalidPhoneError;
  if (rawRoll && !roll) throw notFoundError;

  let user: AuthUser;
  try {
    user = await signInGuardianAnonymous();
    // Ensure the anonymous Auth ID token is ready before Firestore reads/writes.
    await user.getIdToken();
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (code === 'auth/operation-not-allowed') {
      throw new Error(
        'অভিভাবক মোবাইল লগইন চালু করতে অ্যাডমিনকে Firebase Console → Authentication → Sign-in method থেকে "Anonymous" চালু করতে বলুন।'
      );
    }
    throw new Error(formatAuthError(err, 'bn'));
  }

  const executeLookupAndBind = async () => {
    // 1. Primary path: phone-only access doc (returns all active siblings)
    let accessId = await guardianPhoneAccessId(normalizedPhone);
    let snap = await getDoc(
      doc(db, 'workspaces', workspaceId, 'guardianAccess', accessId)
    );

    // 2. Fallback: legacy mobile+roll doc when roll is provided and phone-only
    // doc hasn't been synced yet.
    let usedLegacyPair = false;
    if (!snap.exists() && roll > 0) {
      accessId = await guardianAccessId(normalizedPhone, roll);
      snap = await getDoc(
        doc(db, 'workspaces', workspaceId, 'guardianAccess', accessId)
      );
      usedLegacyPair = true;
    }

    if (!snap.exists()) throw notFoundError;
    const data = snap.data() as {
      studentIds?: string[];
      students?: Array<{ studentId: string; nameBn: string; nameEn: string; classId: string; classRoll: number }>;
      status?: string;
    };
    if (data.status !== 'active' || !Array.isArray(data.students)) throw notFoundError;
    const rollMatched = usedLegacyPair
      ? data.students
      : filterAccessStudentsByRoll(data.students, rawRoll);
    const matched = filterAccessStudentsByName(rollMatched, optionalStudentName);
    if (matched.length === 0) throw notFoundError;
    const studentIds = matched.map((s) => s.studentId);
    await setDoc(doc(db, 'workspaces', workspaceId, 'guardianSessions', user.uid), {
      uid: user.uid,
      accessId,
      studentIds,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { uid: user.uid, studentIds };
  };

  try {
    try {
      return await executeLookupAndBind();
    } catch (firstErr) {
      const code = (firstErr as { code?: string })?.code || '';
      if (code === 'permission-denied') {
        // Retry once after force-refreshing the brand-new anonymous token.
        await user.getIdToken(true);
        return await executeLookupAndBind();
      }
      throw firstErr;
    }
  } catch (error) {
    await signOutUser().catch(() => undefined);
    if (
      error instanceof Error &&
      (error.message === notFoundError.message || error.message === invalidPhoneError.message)
    ) {
      throw error;
    }
    const code = (error as { code?: string })?.code || '';
    if (code === 'unavailable' || code === 'network-request-failed') {
      throw new Error(
        'ইন্টারনেট সংযোগের কারণে যাচাই সম্পন্ন হয়নি। সংযোগ ঠিক করে আবার চেষ্টা করুন।'
      );
    }
    if (code === 'permission-denied') {
      throw new Error(
        'সার্ভার অনুমতির কারণে অভিভাবক সেশন তৈরি হয়নি। কিছুক্ষণ পর আবার চেষ্টা করুন অথবা মাদ্রাসা অফিসে জানান।'
      );
    }
    throw notFoundError;
  }
}

/** Reads the caller's guardian session studentIds, verified against access doc. */
export async function getGuardianSessionStudentIds(
  workspaceId: string,
  uid: string,
  options?: { preferCache?: boolean }
): Promise<string[]> {
  const syncKey = `guardianSession_${uid}`;
  const sessionRef = doc(db, 'workspaces', workspaceId, 'guardianSessions', uid);
  try {
    if (
      options?.preferCache &&
      !shouldRefreshFromServer(workspaceId, syncKey, MEDIUM_CHURN_TTL_MS, true)
    ) {
      try {
        const cachedSession = await getDocFromCache(sessionRef);
        if (cachedSession.exists()) {
          const session = cachedSession.data() as { accessId?: string; studentIds?: string[] };
          if (session.accessId && Array.isArray(session.studentIds)) {
            const cachedAccess = await getDocFromCache(
              doc(db, 'workspaces', workspaceId, 'guardianAccess', session.accessId)
            );
            if (cachedAccess.exists()) {
              const access = cachedAccess.data() as { studentIds?: string[]; status?: string };
              if (access.status === 'active' && Array.isArray(access.studentIds)) {
                const allowed = new Set(access.studentIds);
                return session.studentIds.filter((id) => allowed.has(id));
              }
            }
          }
        }
      } catch {
        // Cache miss; fall back to server read
      }
    }
    const sessionSnap = await getDoc(sessionRef);
    if (!sessionSnap.exists()) return [];
    const session = sessionSnap.data() as { accessId?: string; studentIds?: string[] };
    if (!session.accessId || !Array.isArray(session.studentIds)) return [];
    const accessSnap = await getDoc(
      doc(db, 'workspaces', workspaceId, 'guardianAccess', session.accessId)
    );
    if (!accessSnap.exists()) return [];
    const access = accessSnap.data() as { studentIds?: string[]; status?: string };
    if (access.status !== 'active' || !Array.isArray(access.studentIds)) return [];
    const allowed = new Set(access.studentIds);
    markCollectionSynced(workspaceId, syncKey);
    return session.studentIds.filter((id) => allowed.has(id));
  } catch {
    return [];
  }
}

/**
 * Resolves what a signed-in UID may access: staff member record first,
 * then approved guardian links. Rules must allow a user to get their own
 * members/{uid} and guardians/{uid} documents and list guardianLinks
 * where guardianUid == their UID.
 */
export async function resolveWorkspaceAccess(
  workspaceId: string,
  user: AuthUser | { uid: string; email?: string | null; displayName?: string | null; isAnonymous?: boolean } | string,
  options?: { preferCache?: boolean }
): Promise<ResolvedAccess> {
  const uid = typeof user === 'string' ? user : user.uid;
  const email = typeof user === 'string' ? null : user.email ?? null;
  const displayName =
    typeof user === 'string' ? null : user.displayName ?? null;
  const isAnonymous =
    typeof user !== 'string' && 'isAnonymous' in user && Boolean(user.isAnonymous);

  // Fast path: returning staff (admin/teacher/class_teacher/accountant/suspended)
  // resolves in a single cached/server doc read instead of four reads.
  if (!isAnonymous) {
    const member = await getWorkspaceMemberByUid(workspaceId, uid, options);
    if (member) {
      return resolveAccessFromRecords({
        uid,
        email,
        displayName,
        member,
        guardian: null,
        guardianLinks: [],
      });
    }
  }

  // Fast path for mobile-only anonymous guardians: avoid unnecessary
  // guardians/{uid} and guardianLinks list queries that can time out or fail.
  if (isAnonymous) {
    const sessionStudentIds = await getGuardianSessionStudentIds(workspaceId, uid, options);
    if (sessionStudentIds.length > 0) {
      return {
        uid,
        email: email || '',
        displayName: displayName || '',
        kind: 'guardian',
        portalRole: 'guardian',
        status: 'active',
        assignedClassIds: [],
        studentIds: sessionStudentIds,
        member: null,
        guardian: null,
        guardianLinks: [],
        isAdmin: false,
        isStaff: false,
        isGuardian: true,
      };
    }
    return resolveAccessFromRecords({
      uid,
      email,
      displayName,
      member: null,
      guardian: null,
      guardianLinks: [],
    });
  }

  const [guardian, guardianLinks, sessionStudentIds] = await Promise.all([
    getGuardianProfile(workspaceId, uid),
    listGuardianLinks(workspaceId, { guardianUid: uid }),
    getGuardianSessionStudentIds(workspaceId, uid, options),
  ]);
  const resolved = resolveAccessFromRecords({
    uid,
    email,
    displayName,
    member: null,
    guardian,
    guardianLinks,
  });
  // Mobile guardian session. Staff records and suspensions always win;
  // a session only grants guardian scope.
  if (sessionStudentIds.length > 0 && guardian?.status !== 'suspended') {
    return {
      ...resolved,
      kind: 'guardian',
      portalRole: 'guardian',
      status: 'active',
      studentIds: Array.from(new Set([...resolved.studentIds, ...sessionStudentIds])),
      isGuardian: true,
      reason: undefined,
    };
  }
  return resolved;
}

export async function updateClassTargetsAndPrevious(
  workspaceId: string,
  classId: string,
  targetSeats: number,
  previousCount: number
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  const safeTarget = Math.max(0, Math.min(FIELD_LIMITS.TARGET_SEATS_MAX, Math.round(targetSeats)));
  const safePrev = Math.max(0, Math.min(FIELD_LIMITS.PREVIOUS_COUNT_MAX, Math.round(previousCount)));
  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'classes', classId), {
      targetSeats: safeTarget,
      previousCount: safePrev,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateClassFeeStructure(
  workspaceId: string,
  classId: string,
  fees: {
    monthlyFee: number;
    admissionFee: number;
    sessionFee: number;
    developmentFee: number;
    examFee: number;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  const clampFee = (val: number) =>
    Math.max(0, Math.min(FIELD_LIMITS.FEE_MAX, Math.round(Number.isFinite(val) ? val : 0)));

  try {
    await updateDoc(doc(db, 'workspaces', workspaceId, 'classes', classId), {
      monthlyFee: clampFee(fees.monthlyFee),
      admissionFee: clampFee(fees.admissionFee),
      sessionFee: clampFee(fees.sessionFee),
      developmentFee: clampFee(fees.developmentFee),
      examFee: clampFee(fees.examFee),
      updatedAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'classes',
      locationBn: 'শ্রেণি ও ফি কাঠামো',
      locationEn: 'Classes & Fee Structure',
      actionType: 'settings',
      classId,
      targetId: classId,
      targetLabel: classId,
      summaryBn: `শ্রেণির মাসিক ও ভর্তি ফি কাঠামো হালনাগাদ করা হয়েছে`,
      summaryEn: `Updated class monthly/admission fee structure`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveAcademicClass(
  workspaceId: string,
  classId: string | null,
  payload: {
    nameBn: string;
    nameEn: string;
    level: ClassLevel;
    order: number;
    targetSeats: number;
    previousCount: number;
  }
): Promise<void> {
  const id = classId || generateCleanId('cls');
  const path = `workspaces/${workspaceId}/classes/${id}`;
  const data = {
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.CLASS_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.CLASS_NAME_MAX),
    level: payload.level,
    order: Math.max(1, Math.min(50, Math.round(payload.order))),
    targetSeats: Math.max(0, Math.min(FIELD_LIMITS.TARGET_SEATS_MAX, Math.round(payload.targetSeats))),
    previousCount: Math.max(0, Math.min(FIELD_LIMITS.PREVIOUS_COUNT_MAX, Math.round(payload.previousCount))),
    updatedAt: serverTimestamp(),
  };

  try {
    if (classId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'classes', id), data);
    } else {
      await setDoc(doc(db, 'workspaces', workspaceId, 'classes', id), data);
    }
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'classes',
      locationBn: `শ্রেণি (${data.nameBn})`,
      locationEn: `Class (${data.nameEn})`,
      actionType: 'settings',
      classId: id,
      targetId: id,
      targetLabel: data.nameBn,
      summaryBn: classId
        ? `শ্রেণির তথ্য আপডেট করা হয়েছে: ${data.nameBn}`
        : `নতুন শ্রেণি যুক্ত করা হয়েছে: ${data.nameBn}`,
      summaryEn: classId
        ? `Updated class configuration: ${data.nameEn}`
        : `Created academic class: ${data.nameEn}`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, classId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeAcademicClass(
  workspaceId: string,
  classId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/classes/${classId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'classes', classId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'classes',
      locationBn: 'শ্রেণি ব্যবস্থাপনা',
      locationEn: 'Classes Management',
      actionType: 'settings',
      classId,
      targetId: classId,
      targetLabel: classId,
      summaryBn: `একটি শ্রেণি মুছে ফেলা হয়েছে`,
      summaryEn: `Deleted academic class`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function saveDocumentType(
  workspaceId: string,
  docId: string | null,
  payload: {
    nameBn: string;
    nameEn: string;
    isRequired: boolean;
    applicableClassIds: string[];
    order: number;
  }
): Promise<void> {
  const id = docId || generateCleanId('doc');
  const path = `workspaces/${workspaceId}/documentTypes/${id}`;
  const data = {
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.DOC_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.DOC_NAME_MAX),
    isRequired: Boolean(payload.isRequired),
    applicableClassIds: payload.applicableClassIds.slice(0, FIELD_LIMITS.APPLICABLE_CLASSES_MAX),
    order: Math.max(1, Math.min(100, Math.round(payload.order))),
    updatedAt: serverTimestamp(),
  };

  try {
    if (docId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'documentTypes', id), data);
    } else {
      await setDoc(doc(db, 'workspaces', workspaceId, 'documentTypes', id), data);
    }
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'missing_docs',
      locationBn: 'ডকুমেন্ট তালিকা ও সেটআপ',
      locationEn: 'Required Documents Setup',
      actionType: 'document',
      targetId: id,
      targetLabel: data.nameBn,
      summaryBn: docId
        ? `ডকুমেন্টের ধরন আপডেট করা হয়েছে: ${data.nameBn}`
        : `নতুন ডকুমেন্ট যুক্ত করা হয়েছে: ${data.nameBn}`,
      summaryEn: docId
        ? `Updated required document type: ${data.nameEn}`
        : `Added required document type: ${data.nameEn}`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, docId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeDocumentType(
  workspaceId: string,
  docId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/documentTypes/${docId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'documentTypes', docId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'missing_docs',
      locationBn: 'ডকুমেন্ট তালিকা ও সেটআপ',
      locationEn: 'Required Documents Setup',
      actionType: 'document',
      targetId: docId,
      targetLabel: docId,
      summaryBn: `ডকুমেন্টের ধরন মুছে ফেলা হয়েছে`,
      summaryEn: `Removed required document type`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export interface ActivityActorContext {
  uid: string;
  name: string;
  email: string;
  role: ActivityActorRole;
  hijriOffsetDays?: number;
}

let activityActorContext: ActivityActorContext | null = null;

export function setActivityActorContext(ctx: ActivityActorContext | null): void {
  activityActorContext = ctx;
}

export interface LogWorkspaceActivityInput {
  moduleKey: ActivityModuleKey;
  locationBn: string;
  locationEn: string;
  actionType: ActivityActionType;
  summaryBn: string;
  summaryEn: string;
  classId?: string;
  targetId?: string;
  targetLabel?: string;
  scope?: ActivityScope;
  actorUid?: string;
  actorName?: string;
  actorEmail?: string;
  actorRole?: ActivityActorRole;
  authMethod?: string;
  hijriOffsetDays?: number;
}

export async function logWorkspaceActivity(
  workspaceId: string,
  input: LogWorkspaceActivityInput
): Promise<void> {
  if (!workspaceId) return;
  const uid = sanitizeText(
    input.actorUid || auth.currentUser?.uid || activityActorContext?.uid || '',
    128
  );
  if (!uid) return;
  const role: ActivityActorRole = input.actorRole || activityActorContext?.role || 'viewer';
  if (role === 'viewer') return;

  const tokenEmail = (auth.currentUser?.email || '').trim().toLowerCase();
  const fallbackEmail = (input.actorEmail || activityActorContext?.email || '').trim().toLowerCase();
  const actorEmail = sanitizeText(tokenEmail || fallbackEmail, 160);
  const actorName =
    sanitizeText(
      input.actorName ||
        activityActorContext?.name ||
        auth.currentUser?.displayName ||
        actorEmail ||
        'ব্যবহারকারী',
      120
    ) || 'ব্যবহারকারী';

  const now = new Date();
  const offset = input.hijriOffsetDays ?? activityActorContext?.hijriOffsetDays ?? 0;
  const cal = getDualCalendarSnapshot(now, offset);
  const time24 = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  let scope: ActivityScope = input.scope || 'academic';
  if (role === 'guardian') {
    scope = 'self';
  } else if (scope === 'office' && role !== 'admin' && role !== 'moderator' && role !== 'head_teacher') {
    scope = 'academic';
  }

  const logId = generateCleanId('act');
  const payload = {
    dateKey: cal.dateKey,
    time24,
    hijriDateLabel: sanitizeText(cal.hijri.fullBn, 100) || cal.dateKey,
    weekdayBn: sanitizeText(cal.gregorian.weekdayBn, 40) || '—',
    actorUid: uid,
    actorName,
    actorEmail,
    actorRole: role,
    ...(input.authMethod ? { authMethod: sanitizeText(input.authMethod, 40) } : {}),
    moduleKey: input.moduleKey,
    locationBn: sanitizeText(input.locationBn, 120) || 'পোর্টাল',
    locationEn: sanitizeText(input.locationEn, 120) || 'Portal',
    classId: sanitizeText(input.classId || '', 64),
    actionType: input.actionType,
    targetId: sanitizeText(input.targetId || '', 128),
    targetLabel: sanitizeText(input.targetLabel || '', 160),
    summaryBn: sanitizeText(input.summaryBn, 300) || 'কার্যক্রম সম্পন্ন হয়েছে',
    summaryEn: sanitizeText(input.summaryEn, 300) || 'Action completed',
    scope,
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'activityLogs', logId), payload);
  } catch (error) {
    // Non-blocking audit log: never fail primary business operation if log write is skipped/offline.
    console.warn('Activity log write skipped:', error);
  }
}

export async function writeDailyLog(
  workspaceId: string,
  actorEmail: string,
  hijriOffsetDays: number,
  log: {
    actionType: DailyLog['actionType'];
    classId: string;
    studentId: string;
    studentName: string;
    summaryBn: string;
    summaryEn: string;
    /** Defaults to the signed-in user's UID when not supplied. */
    actorUid?: string;
    activityMeta?: {
      actionType?: ActivityActionType;
      moduleKey?: ActivityModuleKey;
      locationBn?: string;
      locationEn?: string;
      scope?: ActivityScope;
    };
  }
): Promise<void> {
  // Single authoritative audit log write to activityLogs instead of duplicating
  // every action into both dailyLogs and activityLogs (cuts log writes by 50%).
  const actorUid = sanitizeText(log.actorUid || auth.currentUser?.uid || '', 128);
  const actorHint = sanitizeText(actorEmail || '', 160);
  const mapped = mapDailyLogMeta(log.actionType);
  await logWorkspaceActivity(workspaceId, {
    moduleKey: log.activityMeta?.moduleKey || mapped.moduleKey,
    locationBn: log.activityMeta?.locationBn || mapped.locationBn,
    locationEn: log.activityMeta?.locationEn || mapped.locationEn,
    actionType: log.activityMeta?.actionType || mapped.activityAction,
    classId: log.classId,
    targetId: log.studentId,
    targetLabel: log.studentName,
    summaryBn: log.summaryBn,
    summaryEn: log.summaryEn,
    scope: log.activityMeta?.scope || mapped.scope,
    actorUid,
    ...(actorHint.includes('@')
      ? { actorEmail: actorHint.toLowerCase() }
      : actorHint
        ? { actorName: actorHint }
        : {}),
    hijriOffsetDays,
  });
}

async function syncClassExistingCount(
  workspaceId: string,
  classId: string
): Promise<void> {
  if (!classId) return;
  try {
    const q = query(
      collection(db, 'workspaces', workspaceId, 'students'),
      where('classId', '==', classId),
      where('studentType', '==', 'existing')
    );
    let activeCount: number | null = null;
    try {
      const cached = await getDocsFromCache(q);
      if (!cached.empty) {
        activeCount = cached.docs.filter((d) => {
          const status = (d.data() as Partial<StudentAdmission>).enrollmentStatus;
          return !status || status === 'active';
        }).length;
      }
    } catch {
      // fall back to server query below
    }
    if (activeCount === null) {
      const docs = await getAllDocsPaged(
        collection(db, 'workspaces', workspaceId, 'students'),
        [where('classId', '==', classId), where('studentType', '==', 'existing')]
      );
      activeCount = docs.filter((d) => {
        const status = (d.data() as Partial<StudentAdmission>).enrollmentStatus;
        return !status || status === 'active';
      }).length;
    }

    const classRef = doc(db, 'workspaces', workspaceId, 'classes', classId);
    try {
      const cachedClass = await getDocFromCache(classRef);
      if (cachedClass.exists() && cachedClass.data()?.previousCount === activeCount) {
        return; // Avoid redundant write when count did not change.
      }
    } catch {
      // proceed with update
    }

    await updateDoc(classRef, {
      previousCount: activeCount,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal background sync
  }
}


function studentDirectoryRef(workspaceId: string, studentId: string) {
  return doc(db, 'workspaces', workspaceId, 'studentDirectory', studentId);
}

function studentDirectoryWriteData(
  student: Parameters<typeof buildStudentDirectoryEntry>[0]
): Record<string, unknown> {
  const entry = buildStudentDirectoryEntry(student);
  return {
    studentId: entry.studentId,
    admissionNo: entry.admissionNo,
    ...(entry.classRoll ? { classRoll: entry.classRoll } : {}),
    studentType: entry.studentType || 'new',
    nameBn: entry.nameBn,
    nameEn: entry.nameEn,
    classId: entry.classId,
    section: entry.section,
    admissionDate: entry.admissionDate,
    submittedDocIds: entry.submittedDocIds,
    docStatus: entry.docStatus,
    academicYear: entry.academicYear || '',
    enrollmentStatus: entry.enrollmentStatus || 'active',
    currentEnrollmentId: entry.currentEnrollmentId || '',
    updatedAt: serverTimestamp(),
  };
}


function enrollmentHistoryRef(workspaceId: string, historyId: string) {
  return doc(db, 'workspaces', workspaceId, 'enrollmentHistory', historyId);
}

interface EnrollmentSnapshot {
  studentId: string;
  academicYear: string;
  classId: string;
  section: string;
  classRoll?: number;
  studentType?: StudentAdmission['studentType'];
}

function enrollmentHistoryWriteData(input: EnrollmentSnapshot & {
  status: EnrollmentStatus;
  eventType: EnrollmentEventType;
  startDate: string;
  endDate?: string;
  previousEnrollmentId?: string;
  reason?: string;
}): Record<string, unknown> {
  return {
    studentId: input.studentId,
    academicYear: normalizeAcademicYear(input.academicYear, input.startDate),
    classId: input.classId,
    section: sanitizeText(input.section || '', FIELD_LIMITS.SECTION_MAX),
    ...(input.classRoll ? { classRoll: Math.max(1, Math.min(5000, Math.round(input.classRoll))) } : {}),
    studentType: input.studentType || 'new',
    status: input.status,
    eventType: input.eventType,
    startDate: sanitizeText(input.startDate, 30),
    endDate: sanitizeText(input.endDate || '', 30),
    previousEnrollmentId: sanitizeText(input.previousEnrollmentId || '', 128),
    changedByUid: auth.currentUser?.uid || '',
    reason: sanitizeText(input.reason || '', 300),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

export async function listStudentEnrollmentHistory(
  workspaceId: string,
  studentId: string
): Promise<StudentEnrollmentHistory[]> {
  const snap = await getDocs(
    query(
      collection(db, 'workspaces', workspaceId, 'enrollmentHistory'),
      where('studentId', '==', studentId),
      limit(100)
    )
  );
  return sortEnrollmentHistory(
    snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<StudentEnrollmentHistory, 'id'>) }))
  );
}

/**
 * Idempotent admin backfill for legacy students. Deterministic history IDs
 * plus an existence check make repeated runs create no duplicates.
 */
export async function backfillEnrollmentHistory(
  workspaceId: string,
  academicYear?: string
): Promise<number> {
  let created = 0;
  let cursor: unknown = null;
  const year = normalizeAcademicYear(academicYear);
  try {
    for (;;) {
      const constraints = [
        orderBy(documentId()),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(200),
      ];
      const snap = await getDocs(
        query(collection(db, 'workspaces', workspaceId, 'students'), ...constraints)
      );
      if (snap.empty) break;
      const checks = await Promise.all(
        snap.docs.map(async (studentDoc) => {
          const data = studentDoc.data() as Partial<StudentAdmission>;
          const studentYear = normalizeAcademicYear(data.academicYear || year, data.admissionDate);
          const historyId = data.currentEnrollmentId || enrollmentBackfillId(studentDoc.id, studentYear);
          const existing = await getDoc(enrollmentHistoryRef(workspaceId, historyId));
          return { studentDoc, data, studentYear, historyId, exists: existing.exists() };
        })
      );
      const batch = writeBatch(db);
      let writes = 0;
      for (const item of checks) {
        const status = item.data.enrollmentStatus || 'active';
        if (!item.exists) {
          batch.set(
            enrollmentHistoryRef(workspaceId, item.historyId),
            enrollmentHistoryWriteData({
              studentId: item.studentDoc.id,
              academicYear: item.studentYear,
              classId: item.data.classId || '',
              section: item.data.section || '',
              classRoll: item.data.classRoll,
              studentType: item.data.studentType,
              status,
              eventType: 'backfill',
              startDate: item.data.admissionDate || `${item.studentYear}-01-01`,
              endDate: status === 'active' ? '' : item.data.admissionDate || '',
              reason: 'আগের শিক্ষার্থী তথ্য থেকে বছরভিত্তিক ইতিহাস তৈরি',
            })
          );
          created += 1;
          writes += 1;
        }
        if (!item.data.currentEnrollmentId || !item.data.academicYear || !item.data.enrollmentStatus) {
          const current = {
            academicYear: item.studentYear,
            enrollmentStatus: status,
            currentEnrollmentId: item.historyId,
          };
          batch.update(item.studentDoc.ref, { ...current, updatedAt: serverTimestamp() });
          batch.set(
            studentDirectoryRef(workspaceId, item.studentDoc.id),
            studentDirectoryWriteData({
              id: item.studentDoc.id,
              admissionNo: item.data.admissionNo || '',
              classRoll: item.data.classRoll,
              studentType: item.data.studentType,
              nameBn: item.data.nameBn || '',
              nameEn: item.data.nameEn || '',
              classId: item.data.classId || '',
              section: item.data.section || '',
              admissionDate: item.data.admissionDate || '',
              submittedDocIds: item.data.submittedDocIds || [],
              docStatus: item.data.docStatus || 'pending',
              ...current,
              updatedAt: null,
            })
          );
          writes += 2;
        }
      }
      if (writes > 0) await batch.commit();
      cursor = snap.docs[snap.docs.length - 1];
      if (snap.size < 200) break;
    }
    return created;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/enrollmentHistory`);
    return created;
  }
}

/**
 * One-time/idempotent migration for existing students: creates the
 * teacher-safe directory copy for every full student record. Run by an
 * admin/moderator from Settings before teachers rely on the all-class
 * roster. It never copies guardian phone/address/birth-registration or
 * other sensitive fields.
 */
export async function backfillStudentDirectory(
  workspaceId: string
): Promise<number> {
  let count = 0;
  let cursor: unknown = null;
  try {
    for (;;) {
      const constraints = [
        orderBy(documentId()),
        ...(cursor ? [startAfter(cursor)] : []),
        limit(400),
      ];
      const snap = await getDocs(
        query(collection(db, 'workspaces', workspaceId, 'students'), ...constraints)
      );
      if (snap.empty) break;
      const batch = writeBatch(db);
      for (const studentDoc of snap.docs) {
        const data = studentDoc.data() as Partial<StudentAdmission>;
        batch.set(
          studentDirectoryRef(workspaceId, studentDoc.id),
          studentDirectoryWriteData({
            id: studentDoc.id,
            admissionNo: data.admissionNo || '',
            classRoll: data.classRoll,
            studentType: data.studentType,
            nameBn: data.nameBn || '',
            nameEn: data.nameEn || '',
            classId: data.classId || '',
            section: data.section || '',
            admissionDate: data.admissionDate || '',
            submittedDocIds: data.submittedDocIds || [],
            docStatus: data.docStatus || 'pending',
            academicYear: data.academicYear || '',
            enrollmentStatus: data.enrollmentStatus || 'active',
            currentEnrollmentId: data.currentEnrollmentId || '',
            updatedAt: data.updatedAt || null,
          })
        );
        count += 1;
      }
      await batch.commit();
      cursor = snap.docs[snap.docs.length - 1];
      if (snap.size < 400) break;
    }
    return count;
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.WRITE,
      `workspaces/${workspaceId}/studentDirectory`
    );
    return count;
  }
}

export type { StudentDirectoryEntry };

export async function saveStudentAdmission(
  workspaceId: string,
  actorName: string,
  studentId: string | null,
  payload: StudentFormPayload,
  docTypes: DocumentType[],
  hijriOffsetDays: number,
  options?: { academicYear?: string; reason?: string; canEditSensitiveFields?: boolean }
): Promise<string> {
  const isExisting = payload.studentType === 'existing';
  const cleanPhone = toLatinDigits(payload.guardianPhone).replace(/\D/g, '');
  const normalizedBdPhone =
    cleanPhone.length === 13 && cleanPhone.startsWith('88') ? cleanPhone.slice(2) : cleanPhone;
  const phoneValid =
    /^01[3-9]\d{8}$/.test(normalizedBdPhone) && normalizedBdPhone !== '01700000000';
  if (!payload.admissionNo.trim() || !payload.nameBn.trim() || !payload.classId) {
    throw new Error('শিক্ষার্থীর নাম, ভর্তি নং এবং শ্রেণি দেওয়া বাধ্যতামূলক।');
  }
  const canEditSensitive = options?.canEditSensitiveFields !== false;
  if (
    canEditSensitive &&
    !isExisting &&
    (!payload.fatherName.trim() ||
      !payload.motherName.trim() ||
      !payload.guardianName.trim() ||
      !payload.guardianRelation.trim() ||
      !phoneValid ||
      !payload.address.trim())
  ) {
    throw new Error(
      'নতুন ভর্তির ক্ষেত্রে নাম, রোল, ভর্তি নং, পিতা-মাতার নাম, অভিভাবকের নাম-সম্পর্ক, সঠিক মোবাইল নম্বর ও পূর্ণ ঠিকানা বাধ্যতামূলক।'
    );
  }

  const id = studentId || generateCleanId('stu');
  const path = `workspaces/${workspaceId}/students/${id}`;
  const applicableDocs = getApplicableDocs(docTypes, payload.classId);
  const validSubmitted = payload.submittedDocIds
    .filter((dId) => applicableDocs.some((d) => d.id === dId))
    .slice(0, FIELD_LIMITS.SUBMITTED_DOCS_MAX);

  const docStatus = computeDocStatus(validSubmitted, applicableDocs, payload.studentType);
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);

  const baseData = {
    admissionNo: sanitizeText(payload.admissionNo, FIELD_LIMITS.ADMISSION_NO_MAX),
    classRoll: Math.max(1, Math.min(5000, Math.round(payload.classRoll))),
    studentType: payload.studentType,
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.STUDENT_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.STUDENT_NAME_MAX),
    fatherName: sanitizeText(payload.fatherName, FIELD_LIMITS.FATHER_NAME_MAX),
    motherName: sanitizeText(payload.motherName, FIELD_LIMITS.MOTHER_NAME_MAX),
    birthDate: sanitizeText(payload.birthDate, FIELD_LIMITS.BIRTH_DATE_MAX),
    birthRegNo: sanitizeText(toLatinDigits(payload.birthRegNo), FIELD_LIMITS.BIRTH_REG_NO_MAX),
    bloodGroup: sanitizeText(payload.bloodGroup, FIELD_LIMITS.BLOOD_GROUP_MAX),
    classId: payload.classId,
    section: sanitizeText(payload.section, FIELD_LIMITS.SECTION_MAX),
    guardianName: sanitizeText(payload.guardianName, FIELD_LIMITS.GUARDIAN_NAME_MAX),
    guardianRelation: sanitizeText(payload.guardianRelation, FIELD_LIMITS.GUARDIAN_RELATION_MAX) || 'পিতা',
    guardianPhone: sanitizeText(toLatinDigits(payload.guardianPhone), FIELD_LIMITS.GUARDIAN_PHONE_MAX),
    guardianPhone2: sanitizeText(toLatinDigits(payload.guardianPhone2), FIELD_LIMITS.GUARDIAN_PHONE_MAX),
    siblingGroupId: sanitizeText(payload.siblingGroupId || '', 64),
    siblingFeeRole:
      payload.siblingFeeRole === 'full' || payload.siblingFeeRole === 'half'
        ? payload.siblingFeeRole
        : ('auto' as const),
    address: sanitizeText(payload.address, FIELD_LIMITS.ADDRESS_MAX),
    admissionDate: sanitizeText(payload.admissionDate, FIELD_LIMITS.ADMISSION_DATE_MAX) || cal.dateKey,
    hijriDateLabel: cal.hijri.fullBn,
    entryTime24: cal.time24,
    submittedDocIds: validSubmitted,
    docStatus,
    notes: sanitizeText(payload.notes, FIELD_LIMITS.NOTES_MAX),
    updatedAt: serverTimestamp(),
  };
  const academicYear = normalizeAcademicYear(options?.academicYear, baseData.admissionDate);

  try {
    let previousClassId: string | null = null;
    let existingData: Partial<StudentAdmission> | null = null;
    const stuRef = doc(db, 'workspaces', workspaceId, 'students', id);
    if (studentId && canEditSensitive) {
      const existingSnap = await getDoc(stuRef);
      if (existingSnap.exists()) {
        existingData = existingSnap.data() as Partial<StudentAdmission>;
        previousClassId = existingData.classId || null;
      }
    }

    const enrollmentChanged =
      !existingData ||
      !existingData.currentEnrollmentId ||
      existingData.classId !== baseData.classId ||
      existingData.section !== baseData.section ||
      existingData.classRoll !== baseData.classRoll ||
      existingData.studentType !== baseData.studentType ||
      normalizeAcademicYear(existingData.academicYear, existingData.admissionDate) !== academicYear;
    const currentEnrollmentId = enrollmentChanged
      ? generateCleanId('enroll')
      : existingData?.currentEnrollmentId || enrollmentBackfillId(id, academicYear);
    const enrollmentStatus = existingData?.enrollmentStatus || 'active';
    const currentEnrollment = {
      academicYear,
      enrollmentStatus,
      currentEnrollmentId,
    };

    const batch = writeBatch(db);
    if (studentId) {
      if (!canEditSensitive) {
        // Teachers cannot read /students/{id} or modify sensitive office fields.
        batch.update(stuRef, {
          admissionNo: baseData.admissionNo,
          classRoll: baseData.classRoll,
          studentType: baseData.studentType,
          nameBn: baseData.nameBn,
          nameEn: baseData.nameEn,
          classId: baseData.classId,
          section: baseData.section,
          admissionDate: baseData.admissionDate,
          hijriDateLabel: baseData.hijriDateLabel,
          entryTime24: baseData.entryTime24,
          submittedDocIds: baseData.submittedDocIds,
          docStatus: baseData.docStatus,
          updatedAt: baseData.updatedAt,
          ...currentEnrollment,
        });
      } else if (existingData) {
        if (existingData.createdAt && existingData.createdBy) {
          batch.update(stuRef, { ...baseData, ...currentEnrollment });
        } else {
          batch.set(stuRef, {
            ...baseData,
            ...currentEnrollment,
            createdBy: existingData.createdBy || sanitizeText(actorName, 128) || 'office',
            createdAt: existingData.createdAt || serverTimestamp(),
          });
        }
      } else {
        batch.set(stuRef, {
          ...baseData,
          ...currentEnrollment,
          createdBy: sanitizeText(actorName, 128) || 'office',
          createdAt: serverTimestamp(),
        });
      }
    } else {
      batch.set(stuRef, {
        ...baseData,
        ...currentEnrollment,
        createdBy: sanitizeText(actorName, 128) || 'office',
        createdAt: serverTimestamp(),
      });
    }

    if (enrollmentChanged) {
      batch.set(
        enrollmentHistoryRef(workspaceId, currentEnrollmentId),
        enrollmentHistoryWriteData({
          studentId: id,
          academicYear,
          classId: baseData.classId,
          section: baseData.section,
          classRoll: baseData.classRoll,
          studentType: baseData.studentType,
          status: enrollmentStatus,
          eventType: !existingData ? 'admission' : existingData.currentEnrollmentId ? 'class_change' : 'backfill',
          startDate: baseData.admissionDate || cal.dateKey,
          previousEnrollmentId: existingData?.currentEnrollmentId || '',
          reason: options?.reason || (!existingData ? 'নতুন ভর্তি' : 'শ্রেণি/রোল/বছর হালনাগাদ'),
        })
      );
    }

    const prevDocsJoined = Array.isArray(existingData?.submittedDocIds)
      ? existingData.submittedDocIds.join(',')
      : '';
    const nextDocsJoined = baseData.submittedDocIds.join(',');
    const directoryChanged =
      !existingData ||
      !canEditSensitive ||
      enrollmentChanged ||
      (existingData.admissionNo || '') !== baseData.admissionNo ||
      (existingData.nameBn || '') !== baseData.nameBn ||
      (existingData.nameEn || '') !== baseData.nameEn ||
      (existingData.admissionDate || '') !== baseData.admissionDate ||
      (existingData.docStatus || '') !== baseData.docStatus ||
      prevDocsJoined !== nextDocsJoined;

    if (directoryChanged) {
      batch.set(
        studentDirectoryRef(workspaceId, id),
        studentDirectoryWriteData({
          id,
          ...baseData,
          ...currentEnrollment,
          updatedAt: null,
        })
      );
    }
    await batch.commit();

    if (canEditSensitive) {
      const guardianAccessChanged =
        !existingData ||
        (existingData.nameBn || '') !== baseData.nameBn ||
        (existingData.nameEn || '') !== baseData.nameEn ||
        (existingData.classId || '') !== baseData.classId ||
        (existingData.classRoll ?? 0) !== baseData.classRoll ||
        (existingData.guardianPhone || '') !== baseData.guardianPhone ||
        (existingData.guardianPhone2 || '') !== baseData.guardianPhone2 ||
        (existingData.enrollmentStatus || 'active') !== (existingData?.enrollmentStatus || enrollmentStatus);

      if (guardianAccessChanged) {
        const prevStuForSync: GuardianAccessSourceStudent[] = existingData
          ? [
              {
                id,
                nameBn: existingData.nameBn,
                nameEn: existingData.nameEn,
                classId: existingData.classId,
                classRoll: existingData.classRoll,
                guardianPhone: existingData.guardianPhone,
                guardianPhone2: existingData.guardianPhone2,
                enrollmentStatus: existingData.enrollmentStatus,
              },
            ]
          : [];
        await syncGuardianAccessForAffectedStudents(workspaceId, prevStuForSync, [
          {
            id,
            nameBn: baseData.nameBn,
            nameEn: baseData.nameEn,
            classId: baseData.classId,
            classRoll: baseData.classRoll,
            guardianPhone: baseData.guardianPhone,
            guardianPhone2: baseData.guardianPhone2,
            enrollmentStatus: existingData?.enrollmentStatus || enrollmentStatus,
          },
        ]);
      }

      const existingCountAffected =
        (baseData.studentType === 'existing' || existingData?.studentType === 'existing') &&
        (!existingData ||
          existingData.classId !== baseData.classId ||
          existingData.studentType !== baseData.studentType);
      if (existingCountAffected) {
        await syncClassExistingCount(workspaceId, payload.classId);
        if (previousClassId && previousClassId !== payload.classId) {
          await syncClassExistingCount(workspaceId, previousClassId);
        }
      }
    }

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'admission',
      classId: payload.classId,
      studentId: id,
      studentName: baseData.nameBn,
      summaryBn: studentId
        ? `${baseData.nameBn} (রোল ${baseData.classRoll})-এর তথ্য আপডেট করা হয়েছে`
        : `${baseData.nameBn} (রোল ${baseData.classRoll}) — ${payload.studentType === 'new' ? 'নতুন ভর্তি' : 'পূর্ববর্তী শিক্ষার্থী'} যুক্ত হয়েছে`,
      summaryEn: studentId
        ? `Updated ${baseData.nameEn || baseData.nameBn} (Roll ${baseData.classRoll})`
        : `Added ${baseData.nameEn || baseData.nameBn} (Roll ${baseData.classRoll})`,
      activityMeta: {
        actionType: studentId ? 'student_edit' : 'admission',
      },
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, studentId ? OperationType.UPDATE : OperationType.CREATE, path);
    return id;
  }
}

export interface BatchExistingStudentInput {
  classRoll: number;
  nameBn: string;
  fatherName: string;
  motherName: string;
  birthDate?: string;
  guardianName: string;
  guardianRelation: string;
  guardianPhone: string;
  address: string;
}

export async function saveBatchExistingStudents(
  workspaceId: string,
  actorName: string,
  cls: AcademicClass,
  existingStudentsInClass: StudentAdmission[],
  rows: BatchExistingStudentInput[],
  hijriOffsetDays: number,
  options?: {
    academicYear?: string;
    /**
     * False for subject/class teachers: updating an existing student then
     * writes only basic academic fields, so blank (or any) sensitive
     * fields in the batch row can never overwrite guardian phone/address/
     * parents/notes on the real record. New students are still created
     * with the full row. Defaults to true (admin/accountant).
     */
    canEditSensitiveFields?: boolean;
  }
): Promise<number> {
  if (rows.length === 0) return 0;

  for (let i = 0; i < rows.length; i += 1) {
    const r = rows[i];
    if (!r.nameBn.trim()) {
      throw new Error(
        `সারি #${i + 1} (রোল ${r.classRoll}): পূর্ববর্তী শিক্ষার্থীর নাম দেওয়া বাধ্যতামূলক।`
      );
    }
  }

  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const academicYear = normalizeAcademicYear(options?.academicYear, cal.dateKey);
  const batch = writeBatch(db);
  let savedCount = 0;

  const existingMap = new Map<number, StudentAdmission>();
  for (const s of existingStudentsInClass) {
    if (typeof s.classRoll === 'number') {
      existingMap.set(s.classRoll, s);
    }
  }

  // Deduplicate incoming rows by classRoll (latest row wins)
  const dedupedRowsMap = new Map<number, BatchExistingStudentInput>();
  for (const r of rows) {
    const roll = Math.max(1, Math.min(5000, Math.round(r.classRoll)));
    dedupedRowsMap.set(roll, { ...r, classRoll: roll });
  }

  const prevGuardianStudents: GuardianAccessSourceStudent[] = [];
  const nextGuardianStudents: GuardianAccessSourceStudent[] = [];

  for (const r of dedupedRowsMap.values()) {
    const roll = r.classRoll;
    const matchedExisting = existingMap.get(roll);
    const stuId = matchedExisting ? matchedExisting.id : generateCleanId(`old-${cls.id}-r${roll}`);
    const stuRef = doc(db, 'workspaces', workspaceId, 'students', stuId);

    // A blank batch field never erases real data already on the record:
    // teachers see only the basic directory, so their rows are blank for
    // sensitive fields even when the office record is complete.
    const keep = (incoming: string, existingValue?: string) =>
      incoming.trim() ? incoming : existingValue || '';
    const recordFields = {
      admissionNo: matchedExisting?.admissionNo || `OLD-${cls.order}-${String(roll).padStart(3, '0')}`,
      classRoll: roll,
      studentType: 'existing' as const,
      nameBn: sanitizeText(r.nameBn, FIELD_LIMITS.STUDENT_NAME_MAX),
      nameEn: matchedExisting?.nameEn || sanitizeText(r.nameBn, FIELD_LIMITS.STUDENT_NAME_MAX),
      fatherName: sanitizeText(keep(r.fatherName, matchedExisting?.fatherName), FIELD_LIMITS.FATHER_NAME_MAX),
      motherName: sanitizeText(keep(r.motherName, matchedExisting?.motherName), FIELD_LIMITS.MOTHER_NAME_MAX),
      birthDate: sanitizeText(keep(r.birthDate || '', matchedExisting?.birthDate), FIELD_LIMITS.BIRTH_DATE_MAX),
      birthRegNo: matchedExisting?.birthRegNo || '',
      bloodGroup: matchedExisting?.bloodGroup || '',
      classId: cls.id,
      section: matchedExisting?.section || '',
      guardianName: sanitizeText(keep(r.guardianName, matchedExisting?.guardianName), FIELD_LIMITS.GUARDIAN_NAME_MAX),
      // The batch form defaults relation to 'পিতা'; never let that default
      // overwrite a relation already recorded for an existing student.
      guardianRelation:
        matchedExisting?.guardianRelation ||
        sanitizeText(r.guardianRelation, FIELD_LIMITS.GUARDIAN_RELATION_MAX) ||
        'পিতা',
      guardianPhone: sanitizeText(
        keep(toLatinDigits(r.guardianPhone), matchedExisting?.guardianPhone),
        FIELD_LIMITS.GUARDIAN_PHONE_MAX
      ),
      guardianPhone2: matchedExisting?.guardianPhone2 || '',
      address: sanitizeText(keep(r.address, matchedExisting?.address), FIELD_LIMITS.ADDRESS_MAX),
      admissionDate: matchedExisting?.admissionDate || cal.dateKey,
      hijriDateLabel: matchedExisting?.hijriDateLabel || cal.hijri.fullBn,
      entryTime24: matchedExisting?.entryTime24 || cal.time24,
      submittedDocIds: matchedExisting?.submittedDocIds || [],
      docStatus: matchedExisting?.docStatus || ('complete' as const),
      notes: matchedExisting?.notes || 'পূর্ববর্তী শ্রেণির যাচাইকৃত শিক্ষার্থী',
      updatedAt: serverTimestamp(),
    };

    if (!matchedExisting) {
      batch.set(stuRef, {
        ...recordFields,
        createdBy: sanitizeText(actorName, 128) || 'office',
        createdAt: serverTimestamp(),
      });
    } else if (options?.canEditSensitiveFields === false) {
      // Teacher update of an existing student: basic academic fields only
      // (mirrors the Rules allowlist). Sensitive fields are not sent at
      // all, so the real office record stays untouched.
      batch.update(stuRef, {
        admissionNo: recordFields.admissionNo,
        classRoll: recordFields.classRoll,
        studentType: recordFields.studentType,
        nameBn: recordFields.nameBn,
        nameEn: recordFields.nameEn,
        classId: recordFields.classId,
        section: recordFields.section,
        admissionDate: recordFields.admissionDate,
        hijriDateLabel: recordFields.hijriDateLabel,
        entryTime24: recordFields.entryTime24,
        submittedDocIds: recordFields.submittedDocIds,
        docStatus: recordFields.docStatus,
        updatedAt: recordFields.updatedAt,
      });
    } else {
      batch.update(stuRef, recordFields);
    }
    const enrollmentChanged =
      !matchedExisting ||
      !matchedExisting.currentEnrollmentId ||
      matchedExisting.classId !== cls.id ||
      matchedExisting.classRoll !== roll;
    const currentEnrollmentId = enrollmentChanged
      ? generateCleanId('enroll')
      : matchedExisting.currentEnrollmentId || enrollmentBackfillId(stuId, academicYear);
    const currentEnrollment = {
      academicYear,
      enrollmentStatus: matchedExisting?.enrollmentStatus || ('active' as const),
      currentEnrollmentId,
    };
    batch.set(stuRef, currentEnrollment, { merge: true });
    if (enrollmentChanged) {
      batch.set(
        enrollmentHistoryRef(workspaceId, currentEnrollmentId),
        enrollmentHistoryWriteData({
          studentId: stuId,
          academicYear,
          classId: cls.id,
          section: recordFields.section,
          classRoll: roll,
          studentType: recordFields.studentType,
          status: currentEnrollment.enrollmentStatus,
          eventType: matchedExisting?.currentEnrollmentId ? 'class_change' : 'backfill',
          startDate: recordFields.admissionDate,
          previousEnrollmentId: matchedExisting?.currentEnrollmentId || '',
          reason: 'পূর্ববর্তী শিক্ষার্থীর বছরভিত্তিক ইতিহাস',
        })
      );
    }
    batch.set(
      studentDirectoryRef(workspaceId, stuId),
      studentDirectoryWriteData({ id: stuId, ...recordFields, ...currentEnrollment, updatedAt: null })
    );
    if (matchedExisting) {
      prevGuardianStudents.push({
        id: matchedExisting.id,
        nameBn: matchedExisting.nameBn,
        nameEn: matchedExisting.nameEn,
        classId: matchedExisting.classId,
        classRoll: matchedExisting.classRoll,
        guardianPhone: matchedExisting.guardianPhone,
        guardianPhone2: matchedExisting.guardianPhone2,
        enrollmentStatus: matchedExisting.enrollmentStatus,
      });
    }
    nextGuardianStudents.push({
      id: stuId,
      nameBn: recordFields.nameBn,
      nameEn: recordFields.nameEn,
      classId: cls.id,
      classRoll: roll,
      guardianPhone: recordFields.guardianPhone,
      guardianPhone2: recordFields.guardianPhone2,
      enrollmentStatus: currentEnrollment.enrollmentStatus,
    });
    savedCount += 1;
  }

  try {
    await batch.commit();
    await syncGuardianAccessForAffectedStudents(
      workspaceId,
      prevGuardianStudents,
      nextGuardianStudents
    );
    await syncClassExistingCount(workspaceId, cls.id);

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'admission',
      classId: cls.id,
      studentId: cls.id,
      studentName: cls.nameBn,
      summaryBn: `${cls.nameBn}-এ ${savedCount} জন পূর্ববর্তী শিক্ষার্থীর তথ্য সংরক্ষণ করা হয়েছে`,
      summaryEn: `Saved ${savedCount} continuing students in ${cls.nameEn}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/students`);
  }

  return savedCount;
}

export async function toggleStudentDocument(
  workspaceId: string,
  actorName: string,
  student: StudentAdmission,
  docId: string,
  docTypes: DocumentType[],
  hijriOffsetDays: number
): Promise<void> {
  const path = `workspaces/${workspaceId}/students/${student.id}`;
  const exists = student.submittedDocIds.includes(docId);
  const nextSubmitted = exists
    ? student.submittedDocIds.filter((id) => id !== docId)
    : [...student.submittedDocIds, docId].slice(0, FIELD_LIMITS.SUBMITTED_DOCS_MAX);

  const applicableDocs = getApplicableDocs(docTypes, student.classId);
  const docStatus = computeDocStatus(
    nextSubmitted,
    applicableDocs,
    student.studentType || 'new'
  );

  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'workspaces', workspaceId, 'students', student.id), {
      submittedDocIds: nextSubmitted,
      docStatus,
      updatedAt: serverTimestamp(),
    });
    batch.set(
      studentDirectoryRef(workspaceId, student.id),
      studentDirectoryWriteData({
        ...student,
        submittedDocIds: nextSubmitted,
        docStatus,
        updatedAt: null,
      })
    );
    await batch.commit();

    const docLabel = docTypes.find((d) => d.id === docId);
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'document',
      classId: student.classId,
      studentId: student.id,
      studentName: student.nameBn,
      summaryBn: `${student.nameBn}: "${docLabel?.nameBn || docId}" ${exists ? 'বাতিল করা হয়েছে' : 'জমা নেওয়া হয়েছে'}`,
      summaryEn: `${student.nameEn || student.nameBn}: "${docLabel?.nameEn || docId}" ${exists ? 'unchecked' : 'submitted'}`,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function archiveStudentAdmission(
  workspaceId: string,
  studentId: string,
  classId?: string,
  logInfo?: {
    actorName: string;
    hijriOffsetDays: number;
    studentName: string;
    reasonBn?: string;
    enrollmentStatus?: Exclude<EnrollmentStatus, 'active' | 'promoted' | 'repeated'>;
    academicYear?: string;
  }
): Promise<void> {
  const path = `workspaces/${workspaceId}/students/${studentId}`;
  try {
    const stuRef = doc(db, 'workspaces', workspaceId, 'students', studentId);
    const snap = await getDoc(stuRef);
    if (!snap.exists()) return;
    const student = { id: studentId, ...(snap.data() as Partial<StudentAdmission>) } as StudentAdmission;
    const status = logInfo?.enrollmentStatus || 'archived';
    if (student.enrollmentStatus === status) return;
    const academicYear = normalizeAcademicYear(logInfo?.academicYear || student.academicYear, student.admissionDate);
    const historyId = generateCleanId('enroll');
    const dateKey = todayLocalDateKey();
    const batch = writeBatch(db);
    batch.set(
      enrollmentHistoryRef(workspaceId, historyId),
      enrollmentHistoryWriteData({
        studentId,
        academicYear,
        classId: student.classId || classId || '',
        section: student.section || '',
        classRoll: student.classRoll,
        studentType: student.studentType,
        status,
        eventType: status,
        startDate: student.admissionDate || dateKey,
        endDate: dateKey,
        previousEnrollmentId: student.currentEnrollmentId || '',
        reason: logInfo?.reasonBn || 'সক্রিয় তালিকা থেকে আর্কাইভ',
      })
    );
    batch.update(stuRef, {
      academicYear,
      enrollmentStatus: status,
      currentEnrollmentId: historyId,
      archivedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(
      studentDirectoryRef(workspaceId, studentId),
      studentDirectoryWriteData({
        ...student,
        academicYear,
        enrollmentStatus: status,
        currentEnrollmentId: historyId,
        updatedAt: null,
      })
    );
    await batch.commit();
    await syncGuardianAccessForAffectedStudents(
      workspaceId,
      [student],
      [{ ...student, enrollmentStatus: status }]
    );
    if (classId || student.classId) {
      await syncClassExistingCount(workspaceId, classId || student.classId);
    }
    if (logInfo) {
      const reasonText = logInfo.reasonBn?.trim() ? ` (${logInfo.reasonBn.trim()})` : '';
      await writeDailyLog(workspaceId, logInfo.actorName, logInfo.hijriOffsetDays, {
        actionType: 'admission',
        classId: classId || student.classId || '',
        studentId,
        studentName: logInfo.studentName,
        summaryBn: `${logInfo.studentName} — সক্রিয় তালিকা থেকে আর্কাইভ করা হয়েছে${reasonText}`,
        summaryEn: `${logInfo.studentName} archived from active roster`,
        activityMeta: {
          actionType: 'student_archive',
        },
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/** Backwards-compatible name: this no longer hard-deletes the student. */
export const deleteStudentAdmission = archiveStudentAdmission;

export async function restoreStudentAdmission(
  workspaceId: string,
  studentId: string,
  options?: { academicYear?: string; reason?: string }
): Promise<void> {
  const stuRef = doc(db, 'workspaces', workspaceId, 'students', studentId);
  const snap = await getDoc(stuRef);
  if (!snap.exists()) throw new Error('শিক্ষার্থী পাওয়া যায়নি।');
  const student = { id: studentId, ...(snap.data() as Partial<StudentAdmission>) } as StudentAdmission;
  const academicYear = normalizeAcademicYear(options?.academicYear || student.academicYear, student.admissionDate);
  const historyId = generateCleanId('enroll');
  const dateKey = todayLocalDateKey();
  const batch = writeBatch(db);
  batch.set(
    enrollmentHistoryRef(workspaceId, historyId),
    enrollmentHistoryWriteData({
      studentId,
      academicYear,
      classId: student.classId,
      section: student.section,
      classRoll: student.classRoll,
      studentType: student.studentType,
      status: 'active',
      eventType: 'restored',
      startDate: dateKey,
      previousEnrollmentId: student.currentEnrollmentId || '',
      reason: options?.reason || 'আর্কাইভ থেকে আবার সক্রিয় করা হয়েছে',
    })
  );
  batch.update(stuRef, {
    academicYear,
    enrollmentStatus: 'active',
    currentEnrollmentId: historyId,
    archivedAt: null,
    updatedAt: serverTimestamp(),
  });
  batch.set(
    studentDirectoryRef(workspaceId, studentId),
    studentDirectoryWriteData({
      ...student,
      academicYear,
      enrollmentStatus: 'active',
      currentEnrollmentId: historyId,
      updatedAt: null,
    })
  );
  await batch.commit();
  await syncGuardianAccessForAffectedStudents(
    workspaceId,
    [student],
    [{ ...student, enrollmentStatus: 'active' }]
  );
  void logWorkspaceActivity(workspaceId, {
    moduleKey: 'students',
    locationBn: 'শিক্ষার্থী পুনরুদ্ধার',
    locationEn: 'Student Roster Restore',
    actionType: 'student_restore',
    classId: student.classId,
    targetId: studentId,
    targetLabel: student.nameBn,
    summaryBn: `${student.nameBn}-কে আর্কাইভ থেকে পুনরায় সক্রিয় তালিকায় ফেরানো হয়েছে`,
    summaryEn: `Restored ${student.nameEn || student.nameBn} to active roster`,
    scope: 'academic',
  });
}

export async function promoteStudentsToClass(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  fromClass: AcademicClass,
  toClass: AcademicClass,
  items: Array<{
    student: StudentAdmission;
    newRoll: number;
    markAsExisting: boolean;
  }>,
  options?: { academicYear?: string }
): Promise<number> {
  if (items.length === 0) return 0;
  const fromYear = normalizeAcademicYear(options?.academicYear);
  const toYear = nextAcademicYear(fromYear);
  const repeated = fromClass.id === toClass.id;
  const dateKey = todayLocalDateKey();
  // Four writes per student: closing history, new history, student, directory.
  const CHUNK_SIZE = 100;
  try {
    for (let i = 0; i < items.length; i += CHUNK_SIZE) {
      const slice = items.slice(i, i + CHUNK_SIZE);
      const batch = writeBatch(db);
      for (const item of slice) {
        const stuRef = doc(db, 'workspaces', workspaceId, 'students', item.student.id);
        const nextType = item.markAsExisting ? ('existing' as const) : item.student.studentType || ('existing' as const);
        const closingId = generateCleanId('enroll');
        const currentEnrollmentId = generateCleanId('enroll');
        const promoted = {
          ...item.student,
          classId: toClass.id,
          classRoll: Math.max(1, Math.min(5000, Math.round(item.newRoll))),
          studentType: nextType,
          docStatus: item.markAsExisting ? ('complete' as const) : item.student.docStatus,
          academicYear: toYear,
          enrollmentStatus: 'active' as const,
          currentEnrollmentId,
          updatedAt: null,
        };
        batch.set(
          enrollmentHistoryRef(workspaceId, closingId),
          enrollmentHistoryWriteData({
            studentId: item.student.id,
            academicYear: normalizeAcademicYear(item.student.academicYear || fromYear, item.student.admissionDate),
            classId: item.student.classId || fromClass.id,
            section: item.student.section,
            classRoll: item.student.classRoll,
            studentType: item.student.studentType,
            status: repeated ? 'repeated' : 'promoted',
            eventType: repeated ? 'repeated' : 'promoted',
            startDate: item.student.admissionDate || dateKey,
            endDate: dateKey,
            previousEnrollmentId: item.student.currentEnrollmentId || '',
            reason: repeated ? 'একই শ্রেণিতে পুনরায় ভর্তি' : `${fromClass.nameBn} থেকে ${toClass.nameBn}-তে উত্তীর্ণ`,
          })
        );
        batch.set(
          enrollmentHistoryRef(workspaceId, currentEnrollmentId),
          enrollmentHistoryWriteData({
            studentId: item.student.id,
            academicYear: toYear,
            classId: promoted.classId,
            section: promoted.section,
            classRoll: promoted.classRoll,
            studentType: promoted.studentType,
            status: 'active',
            eventType: repeated ? 'repeated' : 'promoted',
            startDate: dateKey,
            previousEnrollmentId: closingId,
            reason: repeated ? 'নতুন শিক্ষাবর্ষে একই শ্রেণি' : 'নতুন শিক্ষাবর্ষে উত্তীর্ণ শ্রেণি',
          })
        );
        batch.update(stuRef, {
          classId: promoted.classId,
          classRoll: promoted.classRoll,
          studentType: promoted.studentType,
          docStatus: promoted.docStatus,
          academicYear: toYear,
          enrollmentStatus: 'active',
          currentEnrollmentId,
          updatedAt: serverTimestamp(),
        });
        batch.set(
          studentDirectoryRef(workspaceId, item.student.id),
          studentDirectoryWriteData(promoted)
        );
      }
      await batch.commit();
      await syncGuardianAccessForAffectedStudents(
        workspaceId,
        slice.map((item) => item.student),
        slice.map((item) => ({
          ...item.student,
          classId: toClass.id,
          classRoll: Math.max(1, Math.min(5000, Math.round(item.newRoll))),
          enrollmentStatus: 'active',
        }))
      );
    }

    await syncClassExistingCount(workspaceId, fromClass.id);
    if (toClass.id !== fromClass.id) {
      await syncClassExistingCount(workspaceId, toClass.id);
    }

    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'admission',
      classId: toClass.id,
      studentId: toClass.id,
      studentName: `${fromClass.nameBn} → ${toClass.nameBn}`,
      summaryBn: repeated
        ? `${fromClass.nameBn}-এ ${items.length} জন শিক্ষার্থী একই শ্রেণিতে পুনরায় থাকবে`
        : `বার্ষিক প্রোমোশন: ${fromClass.nameBn} থেকে ${items.length} জন শিক্ষার্থী ${toClass.nameBn}-তে উত্তীর্ণ হয়েছে`,
      summaryEn: repeated
        ? `${items.length} students repeat ${fromClass.nameEn}`
        : `Promoted ${items.length} students from ${fromClass.nameEn} to ${toClass.nameEn}`,
      activityMeta: {
        actionType: 'promotion',
        moduleKey: 'classes',
        locationBn: 'শ্রেণি প্রোমোশন',
        locationEn: 'Class Promotion',
      },
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/students`);
  }
  return items.length;
}

export async function seedBoardSubjectsForClass(
  workspaceId: string,
  classId: string,
  existingIdsToClean?: string[]
): Promise<void> {
  const templates = getBoardSubjectsForClass(classId);
  const totalFullMarks = templates.reduce((sum, t) => sum + t.fullMarks, 0);
  const canonicalIds = new Set<string>();
  const batch = writeBatch(db);
  templates.forEach((tpl, idx) => {
    const subjId = `${classId}-subj-${idx + 1}`.replace(/[^a-zA-Z0-9_\-]/g, '');
    canonicalIds.add(subjId);
    batch.set(doc(db, 'workspaces', workspaceId, 'examSubjects', subjId), {
      classId,
      code: tpl.code,
      nameBn: tpl.nameBn,
      nameEn: tpl.nameEn,
      fullMarks: tpl.fullMarks,
      writtenMarks: tpl.writtenMarks,
      mcqMarks: tpl.mcqMarks,
      oralPracticalMarks: tpl.oralPracticalMarks,
      passMarks: tpl.passMarks,
      order: idx + 1,
      updatedAt: serverTimestamp(),
    });
  });

  if (existingIdsToClean && existingIdsToClean.length > 0) {
    for (const oldId of existingIdsToClean) {
      if (!canonicalIds.has(oldId)) {
        batch.delete(doc(db, 'workspaces', workspaceId, 'examSubjects', oldId));
      }
    }
  }

  try {
    await batch.commit();
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'পরীক্ষার বিষয় তালিকা',
      locationEn: 'Exam Subjects Setup',
      actionType: 'exam_subject',
      classId,
      targetId: classId,
      targetLabel: classId,
      summaryBn: `শ্রেণির জন্য আদর্শ বোর্ড পাঠ্যক্রম অনুযায়ী ${templates.length}টি বিষয় (মোট ${totalFullMarks} নম্বর) সেট করা হয়েছে`,
      summaryEn: `Synced ${templates.length} standard board exam subjects (${totalFullMarks} total marks) for class`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/examSubjects`);
  }
}

export async function saveExamSubject(
  workspaceId: string,
  subjectId: string | null,
  payload: Omit<ExamSubject, 'id' | 'updatedAt'>
): Promise<void> {
  if (payload.passMarks > payload.fullMarks) {
    throw new Error(
      `পাস নম্বর (${payload.passMarks}) পূর্ণমানের (${payload.fullMarks}) বেশি হতে পারে না। পাস নম্বর ঠিক করে আবার সেভ করুন।`
    );
  }
  const id = subjectId || generateCleanId('subj');
  const path = `workspaces/${workspaceId}/examSubjects/${id}`;
  const data = {
    classId: payload.classId,
    code: sanitizeText(payload.code, FIELD_LIMITS.SUBJECT_CODE_MAX),
    nameBn: sanitizeText(payload.nameBn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    nameEn: sanitizeText(payload.nameEn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    fullMarks: Math.max(10, Math.min(200, Math.round(payload.fullMarks))),
    writtenMarks: Math.max(0, Math.min(200, Math.round(payload.writtenMarks))),
    mcqMarks: Math.max(0, Math.min(100, Math.round(payload.mcqMarks))),
    oralPracticalMarks: Math.max(0, Math.min(100, Math.round(payload.oralPracticalMarks))),
    passMarks: Math.max(1, Math.min(100, Math.round(payload.passMarks))),
    order: Math.max(1, Math.min(50, Math.round(payload.order))),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'examSubjects', id), data);
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'পরীক্ষার বিষয় তালিকা',
      locationEn: 'Exam Subjects Setup',
      actionType: 'exam_subject',
      classId: payload.classId,
      targetId: id,
      targetLabel: data.nameBn,
      summaryBn: subjectId
        ? `পরীক্ষার বিষয় আপডেট করা হয়েছে: ${data.nameBn} (${data.fullMarks} নম্বর)`
        : `নতুন পরীক্ষার বিষয় যুক্ত হয়েছে: ${data.nameBn} (${data.fullMarks} নম্বর)`,
      summaryEn: subjectId
        ? `Updated exam subject: ${data.nameEn} (${data.fullMarks} marks)`
        : `Added exam subject: ${data.nameEn} (${data.fullMarks} marks)`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, subjectId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function removeExamSubject(
  workspaceId: string,
  subjectId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/examSubjects/${subjectId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'examSubjects', subjectId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'results',
      locationBn: 'পরীক্ষার বিষয় তালিকা',
      locationEn: 'Exam Subjects Setup',
      actionType: 'exam_subject',
      targetId: subjectId,
      targetLabel: subjectId,
      summaryBn: `একটি পরীক্ষার বিষয় তালিকা থেকে মুছে ফেলা হয়েছে`,
      summaryEn: `Removed an exam subject`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function buildExamResultPayload(input: {
  examYear: string;
  term: ExamTerm;
  examTitle: string;
  studentId: string;
  classId: string;
  marksBySubject: Record<string, SubjectMarkEntry>;
  totalObtained: number;
  totalFullMarks: number;
  averagePercent: number;
  gpa: number;
  letterGrade: ExamResult['letterGrade'];
  passed: boolean;
  published: boolean;
  publishedAt: unknown;
  meritPosition: number | null;
  actorName: string;
}) {
  return {
    examYear: input.examYear,
    term: input.term,
    examTitle: sanitizeText(input.examTitle || examTitleFor(input.term, input.examYear), 120),
    studentId: input.studentId,
    classId: input.classId,
    marksBySubject: input.marksBySubject,
    totalObtained: input.totalObtained,
    totalFullMarks: input.totalFullMarks,
    averagePercent: input.averagePercent,
    gpa: input.gpa,
    letterGrade: input.letterGrade,
    passed: input.passed,
    published: input.published,
    publishedAt: input.published ? (input.publishedAt ?? serverTimestamp()) : null,
    meritPosition: input.meritPosition,
    updatedBy: sanitizeText(input.actorName, 128),
    updatedAt: serverTimestamp(),
  };
}

function buildOfflineMergedMarks(
  incomingMarks: Record<string, SubjectMarkEntry>,
  opts?: {
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
    previousResult?: ExamResult | null;
  }
): Record<string, SubjectMarkEntry> {
  const hasExplicitLists =
    Array.isArray(opts?.changedSubjectIds) || Array.isArray(opts?.removedSubjectIds);
  if (!opts?.previousResult && !hasExplicitLists) return incomingMarks;
  const changed = opts?.changedSubjectIds || [];
  const removed = opts?.removedSubjectIds || [];
  if (!opts?.previousResult && changed.length === 0 && removed.length === 0) {
    return incomingMarks;
  }
  const subset: Record<string, unknown> = {};
  for (const subjId of changed) {
    if (subjId && incomingMarks[subjId]) {
      subset[subjId] = incomingMarks[subjId];
    }
  }
  for (const subjId of removed) {
    if (subjId && !subset[subjId]) {
      subset[subjId] = deleteField();
    }
  }
  if (hasExplicitLists) {
    return subset as Record<string, SubjectMarkEntry>;
  }
  return Object.keys(subset).length > 0
    ? (subset as Record<string, SubjectMarkEntry>)
    : incomingMarks;
}

function errorMessageOf(err: unknown): string {
  return err instanceof Error ? err.message : String(err || '');
}

function errorCodeOf(err: unknown): string {
  return String((err as { code?: string })?.code || '').toLowerCase();
}

function isTransientTxError(err: unknown): boolean {
  const code = errorCodeOf(err);
  if (
    code === 'permission-denied' ||
    code === 'invalid-argument' ||
    code === 'resource-exhausted' ||
    code === 'unauthenticated'
  ) {
    return false;
  }
  if (
    code === 'aborted' ||
    code === 'unavailable' ||
    code === 'deadline-exceeded' ||
    code === 'internal' ||
    code === 'unknown'
  ) {
    return true;
  }
  return /aborted|transaction|lock|deadline|timeout|unavailable|offline|network/i.test(
    errorMessageOf(err)
  );
}

function isOfflineNetworkError(err: unknown): boolean {
  const code = errorCodeOf(err);
  if (
    code === 'permission-denied' ||
    code === 'invalid-argument' ||
    code === 'resource-exhausted' ||
    code === 'unauthenticated'
  ) {
    return false;
  }
  if (code === 'unavailable') return true;
  return /unavailable|client is offline|network/i.test(errorMessageOf(err));
}

function friendlyWriteError(err: unknown, path: string): string {
  try {
    handleFirestoreError(err, OperationType.WRITE, path);
  } catch (mapped) {
    return mapped instanceof Error ? mapped.message : 'সংরক্ষণ ব্যর্থ হয়েছে';
  }
  return 'সংরক্ষণ ব্যর্থ হয়েছে';
}

export async function saveExamResult(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>,
  studentName: string,
  audit?: {
    previousResult?: ExamResult | null;
    subjects?: ExamSubject[];
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
  }
): Promise<ExamResult | null> {
  // Term-scoped id: first/second/annual results in one year no longer
  // overwrite each other (the old id was only `${year}_${studentId}`).
  const term = resultTerm(result);
  const examYear = normalizeExamYear(result.examYear);
  const resultId = examResultId(examYear, term, result.studentId);
  const path = `workspaces/${workspaceId}/examResults/${resultId}`;
  const docRef = doc(db, 'workspaces', workspaceId, 'examResults', resultId);
  const cleanActor = sanitizeText(actorName, 128) || 'স্টাফ';
  const classSubjects = (audit?.subjects || []).filter((s) => s.classId === result.classId);
  const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

  try {
    let didWrite = false;
    let effectivePrev: ExamResult | null = audit?.previousResult || null;
    let mergedResult: ExamResult | null = null;

    if (offlineNow) {
      const published = result.published === true;
      const mergedMarks = mergeSubjectMarksMap(
        effectivePrev?.marksBySubject,
        result.marksBySubject,
        {
          changedSubjectIds: audit?.changedSubjectIds,
          removedSubjectIds: audit?.removedSubjectIds,
          previousLocalMarks: effectivePrev?.marksBySubject || null,
        }
      );
      const summary =
        classSubjects.length > 0
          ? recalculateMergedExamSummary(classSubjects, mergedMarks)
          : {
              totalObtained: result.totalObtained,
              totalFullMarks: result.totalFullMarks,
              gpa: result.gpa,
              letterGrade: result.letterGrade,
              passed: result.passed,
            };
      const avg = averagePercent({
        totalObtained: summary.totalObtained,
        totalFullMarks: summary.totalFullMarks,
      });
      const marksForOfflineWrite = buildOfflineMergedMarks(result.marksBySubject, {
        changedSubjectIds: audit?.changedSubjectIds,
        removedSubjectIds: audit?.removedSubjectIds,
        previousResult: effectivePrev,
      });
      const payload = buildExamResultPayload({
        examYear,
        term,
        examTitle: result.examTitle || examTitleFor(term, examYear),
        studentId: result.studentId,
        classId: result.classId,
        marksBySubject: marksForOfflineWrite,
        totalObtained: summary.totalObtained,
        totalFullMarks: summary.totalFullMarks,
        averagePercent: avg,
        gpa: summary.gpa,
        letterGrade: summary.letterGrade,
        passed: summary.passed,
        published,
        publishedAt: published ? serverTimestamp() : null,
        meritPosition:
          typeof result.meritPosition === 'number' ? result.meritPosition : null,
        actorName: cleanActor,
      });
      // Offline queue: merge nested map fields so untouched subjects on server stay intact.
      const writePromise = fsSetDoc(docRef, payload, { merge: true }).then(() => {
        recordUsageWrites(1);
      });
      void writePromise.catch(() => undefined);
      didWrite = true;
      mergedResult = {
        id: resultId,
        examYear,
        term,
        examTitle: payload.examTitle,
        studentId: result.studentId,
        classId: result.classId,
        marksBySubject: mergedMarks,
        totalObtained: summary.totalObtained,
        totalFullMarks: summary.totalFullMarks,
        averagePercent: avg,
        gpa: summary.gpa,
        letterGrade: summary.letterGrade,
        passed: summary.passed,
        published,
        meritPosition: payload.meritPosition,
        updatedBy: cleanActor,
        updatedAt: null,
        localSavedAtMs: Date.now(),
      };
    } else {
      // Online atomic read-modify-write transaction:
      // NEVER wipes untouched subjects entered concurrently on another phone.
      const txResult = await fsRunTransaction(db, async (tx) => {
        const snap = await tx.get(docRef);
        recordUsageReads(1);
        const serverData = snap.exists()
          ? ({ id: snap.id, ...(snap.data() as Omit<ExamResult, 'id'>) } as ExamResult)
          : null;
        const mergedMarks = mergeSubjectMarksMap(
          serverData?.marksBySubject,
          result.marksBySubject,
          {
            changedSubjectIds: audit?.changedSubjectIds,
            removedSubjectIds: audit?.removedSubjectIds,
            previousLocalMarks: audit?.previousResult?.marksBySubject || null,
          }
        );
        const summary =
          classSubjects.length > 0
            ? recalculateMergedExamSummary(classSubjects, mergedMarks)
            : {
                totalObtained: result.totalObtained,
                totalFullMarks: result.totalFullMarks,
                gpa: result.gpa,
                letterGrade: result.letterGrade,
                passed: result.passed,
              };
        const avg = averagePercent({
          totalObtained: summary.totalObtained,
          totalFullMarks: summary.totalFullMarks,
        });
        const published = result.published === true || serverData?.published === true;
        const meritPosition =
          typeof result.meritPosition === 'number'
            ? result.meritPosition
            : typeof serverData?.meritPosition === 'number'
              ? serverData.meritPosition
              : null;
        const candidate = {
          examYear,
          term,
          classId: result.classId,
          marksBySubject: mergedMarks,
          totalObtained: summary.totalObtained,
          totalFullMarks: summary.totalFullMarks,
          averagePercent: avg,
          gpa: summary.gpa,
          letterGrade: summary.letterGrade,
          passed: summary.passed,
          published,
          meritPosition,
        };
        if (areExamResultsEffectivelyEqual(serverData, candidate)) {
          return {
            didWrite: false,
            serverData,
            merged: serverData!,
          };
        }
        const payload = buildExamResultPayload({
          ...candidate,
          examTitle: result.examTitle || serverData?.examTitle || examTitleFor(term, examYear),
          studentId: result.studentId,
          publishedAt: serverData?.publishedAt || null,
          actorName: cleanActor,
        });
        tx.set(docRef, payload);
        return {
          didWrite: true,
          serverData,
          merged: {
            id: resultId,
            examYear,
            term,
            examTitle: payload.examTitle,
            studentId: result.studentId,
            classId: result.classId,
            marksBySubject: mergedMarks,
            totalObtained: summary.totalObtained,
            totalFullMarks: summary.totalFullMarks,
            averagePercent: avg,
            gpa: summary.gpa,
            letterGrade: summary.letterGrade,
            passed: summary.passed,
            published,
            meritPosition,
            updatedBy: cleanActor,
            updatedAt: null,
            localSavedAtMs: Date.now(),
          } as ExamResult,
        };
      });
      didWrite = txResult.didWrite;
      if (txResult.didWrite) recordUsageWrites(1);
      effectivePrev = txResult.serverData || effectivePrev;
      mergedResult = txResult.merged;
    }

    if (!didWrite || !mergedResult) {
      return mergedResult;
    }

    try {
      const logPromise = writeDailyLog(workspaceId, cleanActor, hijriOffsetDays, {
        actionType: 'exam',
        classId: result.classId,
        studentId: result.studentId,
        studentName,
        // No grade/GPA here: daily logs are office-readable (accountant
        // included) and results are not the accountant's area.
        summaryBn: `${studentName}-এর ${mergedResult.examTitle} রেজাল্ট সেভ হয়েছে`,
        summaryEn: `Saved ${mergedResult.examTitle} result for ${studentName}`,
      });
      if (offlineNow) void logPromise.catch(() => undefined);
      else await logPromise;

      const diff = diffExamMarks(effectivePrev, mergedResult, audit?.subjects || []);
      void logWorkspaceActivity(workspaceId, {
        moduleKey: 'results',
        locationBn: 'পরীক্ষা ও নম্বর এন্ট্রি',
        locationEn: 'Exams & Marks Entry',
        actionType: 'exam_marks',
        classId: result.classId,
        targetId: resultId,
        targetLabel: sanitizeText(studentName, 120),
        summaryBn: sanitizeText(
          `${studentName} (${mergedResult.examTitle}): ${diff.summaryBn}`,
          380
        ),
        summaryEn: sanitizeText(
          `${studentName} (${mergedResult.examTitle}): ${diff.summaryEn}`,
          380
        ),
        scope: 'academic',
        actorName: cleanActor,
        hijriOffsetDays,
      });
    } catch {
      // Non-fatal post-commit log failure must never undo or fail a saved mark.
    }
    return mergedResult;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return null;
  }
}

export async function saveExamResultsBatch(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  entries: Array<{
    result: Omit<ExamResult, 'id' | 'updatedBy' | 'updatedAt'>;
    studentName: string;
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
  }>,
  contextLabel?: string,
  audit?: {
    previousResults?: ExamResult[];
    subjects?: ExamSubject[];
    changedSubjectIds?: string[];
    removedSubjectIds?: string[];
    onChunkSaved?: (savedStudentIds: string[], chunkMerged: ExamResult[]) => void;
  }
): Promise<{
  writtenCount: number;
  skippedCount: number;
  mergedResults: ExamResult[];
  failedEntries: Array<{ studentId: string; studentName: string; reason: string }>;
}> {
  if (!entries.length) {
    return { writtenCount: 0, skippedCount: 0, mergedResults: [], failedEntries: [] };
  }
  const path = `workspaces/${workspaceId}/examResults`;
  const cleanActor = sanitizeText(actorName, 128) || 'স্টাফ';
  const prevById = new Map<string, ExamResult>();
  for (const prev of audit?.previousResults || []) {
    const pTerm = resultTerm(prev);
    const pYear = normalizeExamYear(prev.examYear);
    prevById.set(examResultId(pYear, pTerm, prev.studentId), prev);
  }
  const subjectsByClass = new Map<string, ExamSubject[]>();
  for (const subj of audit?.subjects || []) {
    const list = subjectsByClass.get(subj.classId) || [];
    list.push(subj);
    subjectsByClass.set(subj.classId, list);
  }

  const diffSnippetsBn: string[] = [];
  const diffSnippetsEn: string[] = [];
  let editedPublishedCount = 0;
  let writtenCount = 0;
  let skippedCount = 0;
  const mergedResults: ExamResult[] = [];
  const failedEntries: Array<{ studentId: string; studentName: string; reason: string }> = [];
  const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

  const prepareOfflineWrite = (item: (typeof entries)[number]) => {
    const res = item.result;
    const term = resultTerm(res);
    const examYear = normalizeExamYear(res.examYear);
    const resultId = examResultId(examYear, term, res.studentId);
    const published = res.published === true;
    const prev = prevById.get(resultId) || null;
    const changedIds = item.changedSubjectIds ?? audit?.changedSubjectIds;
    const removedIds = item.removedSubjectIds ?? audit?.removedSubjectIds;
    const mergedMarks = mergeSubjectMarksMap(prev?.marksBySubject, res.marksBySubject, {
      changedSubjectIds: changedIds,
      removedSubjectIds: removedIds,
      previousLocalMarks: prev?.marksBySubject || null,
    });
    const classSubjects = subjectsByClass.get(res.classId) || [];
    const summary =
      classSubjects.length > 0
        ? recalculateMergedExamSummary(classSubjects, mergedMarks)
        : {
            totalObtained: res.totalObtained,
            totalFullMarks: res.totalFullMarks,
            gpa: res.gpa,
            letterGrade: res.letterGrade,
            passed: res.passed,
          };
    const avg = averagePercent({
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
    });
    const marksForOfflineWrite = buildOfflineMergedMarks(res.marksBySubject, {
      changedSubjectIds: changedIds,
      removedSubjectIds: removedIds,
      previousResult: prev,
    });
    const ref = doc(db, 'workspaces', workspaceId, 'examResults', resultId);
    const payload = buildExamResultPayload({
      examYear,
      term,
      examTitle: res.examTitle || examTitleFor(term, examYear),
      studentId: res.studentId,
      classId: res.classId,
      marksBySubject: marksForOfflineWrite,
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
      averagePercent: avg,
      gpa: summary.gpa,
      letterGrade: summary.letterGrade,
      passed: summary.passed,
      published,
      publishedAt: published ? serverTimestamp() : null,
      meritPosition: typeof res.meritPosition === 'number' ? res.meritPosition : null,
      actorName: cleanActor,
    });
    const mergedRow: ExamResult = {
      id: resultId,
      examYear,
      term,
      examTitle: payload.examTitle,
      studentId: res.studentId,
      classId: res.classId,
      marksBySubject: mergedMarks,
      totalObtained: summary.totalObtained,
      totalFullMarks: summary.totalFullMarks,
      averagePercent: avg,
      gpa: summary.gpa,
      letterGrade: summary.letterGrade,
      passed: summary.passed,
      published,
      meritPosition: payload.meritPosition,
      updatedBy: cleanActor,
      updatedAt: null,
      localSavedAtMs: Date.now(),
    };
    return { ref, payload, mergedRow };
  };

  try {
    if (offlineNow) {
      for (let i = 0; i < entries.length; i += 8) {
        const batch = fsWriteBatch(db);
        const slice = entries.slice(i, i + 8);
        const sliceMerged: ExamResult[] = [];
        for (const item of slice) {
          const { ref, payload, mergedRow } = prepareOfflineWrite(item);
          batch.set(ref, payload, { merge: true });
          writtenCount += 1;
          mergedResults.push(mergedRow);
          sliceMerged.push(mergedRow);
        }
        // Deterministic result ids + persistent cache: queued, merged, no duplicates.
        void batch.commit().then(() => recordUsageWrites(slice.length)).catch(() => undefined);
        audit?.onChunkSaved?.(
          slice.map((item) => item.result.studentId),
          sliceMerged
        );
      }
    } else {
      const CHUNK_SIZE = 8;
      type ChunkItem = {
        item: (typeof entries)[number];
        term: ExamTerm;
        examYear: string;
        resultId: string;
        ref: ReturnType<typeof doc>;
      };

      const runChunkTx = async (chunk: ChunkItem[]) => {
        const retryDelays = [150, 400];
        let lastErr: unknown = null;
        for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
          try {
            return await fsRunTransaction(db, async (tx) => {
              const snaps = await Promise.all(chunk.map((c) => tx.get(c.ref)));
              recordUsageReads(chunk.length);

              let chunkWritten = 0;
              let chunkSkipped = 0;
              const chunkMerged: ExamResult[] = [];
              const chunkDiffs: Array<{
                studentName: string;
                wasPublished: boolean;
                changedCount: number;
                summaryBn: string;
                summaryEn: string;
              }> = [];

              for (let j = 0; j < chunk.length; j += 1) {
                const c = chunk[j];
                const res = c.item.result;
                const snap = snaps[j];
                const serverData = snap.exists()
                  ? ({ id: snap.id, ...(snap.data() as Omit<ExamResult, 'id'>) } as ExamResult)
                  : null;
                const prevLocal = prevById.get(c.resultId) || null;
                const mergedMarks = mergeSubjectMarksMap(
                  serverData?.marksBySubject,
                  res.marksBySubject,
                  {
                    changedSubjectIds: c.item.changedSubjectIds ?? audit?.changedSubjectIds,
                    removedSubjectIds: c.item.removedSubjectIds ?? audit?.removedSubjectIds,
                    previousLocalMarks: prevLocal?.marksBySubject || null,
                  }
                );
                const classSubjects = subjectsByClass.get(res.classId) || [];
                const summary =
                  classSubjects.length > 0
                    ? recalculateMergedExamSummary(classSubjects, mergedMarks)
                    : {
                        totalObtained: res.totalObtained,
                        totalFullMarks: res.totalFullMarks,
                        gpa: res.gpa,
                        letterGrade: res.letterGrade,
                        passed: res.passed,
                      };
                const avg = averagePercent({
                  totalObtained: summary.totalObtained,
                  totalFullMarks: summary.totalFullMarks,
                });
                const published = res.published === true || serverData?.published === true;
                const meritPosition =
                  typeof res.meritPosition === 'number'
                    ? res.meritPosition
                    : typeof serverData?.meritPosition === 'number'
                      ? serverData.meritPosition
                      : null;
                const candidate = {
                  examYear: c.examYear,
                  term: c.term,
                  classId: res.classId,
                  marksBySubject: mergedMarks,
                  totalObtained: summary.totalObtained,
                  totalFullMarks: summary.totalFullMarks,
                  averagePercent: avg,
                  gpa: summary.gpa,
                  letterGrade: summary.letterGrade,
                  passed: summary.passed,
                  published,
                  meritPosition,
                };

                if (areExamResultsEffectivelyEqual(serverData, candidate)) {
                  chunkSkipped += 1;
                  if (serverData) chunkMerged.push(serverData);
                  continue;
                }

                const payload = buildExamResultPayload({
                  ...candidate,
                  examTitle:
                    res.examTitle || serverData?.examTitle || examTitleFor(c.term, c.examYear),
                  studentId: res.studentId,
                  publishedAt: serverData?.publishedAt || null,
                  actorName: cleanActor,
                });
                tx.set(c.ref, payload);
                chunkWritten += 1;

                const mergedRow: ExamResult = {
                  id: c.resultId,
                  examYear: c.examYear,
                  term: c.term,
                  examTitle: payload.examTitle,
                  studentId: res.studentId,
                  classId: res.classId,
                  marksBySubject: mergedMarks,
                  totalObtained: summary.totalObtained,
                  totalFullMarks: summary.totalFullMarks,
                  averagePercent: avg,
                  gpa: summary.gpa,
                  letterGrade: summary.letterGrade,
                  passed: summary.passed,
                  published,
                  meritPosition,
                  updatedBy: cleanActor,
                  updatedAt: null,
                  localSavedAtMs: Date.now(),
                };
                chunkMerged.push(mergedRow);

                const diff = diffExamMarks(
                  serverData || prevLocal,
                  mergedRow,
                  audit?.subjects || []
                );
                chunkDiffs.push({
                  studentName: c.item.studentName,
                  wasPublished: diff.wasPublished,
                  changedCount: diff.changedCount,
                  summaryBn: diff.summaryBn,
                  summaryEn: diff.summaryEn,
                });
              }

              return { chunkWritten, chunkSkipped, chunkMerged, chunkDiffs };
            });
          } catch (err) {
            lastErr = err;
            if (attempt < retryDelays.length && isTransientTxError(err)) {
              await new Promise((resolve) => setTimeout(resolve, retryDelays[attempt]));
              continue;
            }
            throw err;
          }
        }
        throw lastErr;
      };

      const recordTxSuccess = (
        chunk: ChunkItem[],
        txOut: Awaited<ReturnType<typeof runChunkTx>>
      ) => {
        if (txOut.chunkWritten > 0) recordUsageWrites(txOut.chunkWritten);
        writtenCount += txOut.chunkWritten;
        skippedCount += txOut.chunkSkipped;
        mergedResults.push(...txOut.chunkMerged);
        audit?.onChunkSaved?.(
          chunk.map((c) => c.item.result.studentId),
          txOut.chunkMerged
        );
        for (const d of txOut.chunkDiffs) {
          if (d.wasPublished && d.changedCount > 0) editedPublishedCount += 1;
          if (d.changedCount > 0 && diffSnippetsBn.length < 3) {
            diffSnippetsBn.push(`${d.studentName}: ${d.summaryBn}`);
            diffSnippetsEn.push(`${d.studentName}: ${d.summaryEn}`);
          }
        }
      };

      for (let i = 0; i < entries.length; i += CHUNK_SIZE) {
        const chunk: ChunkItem[] = entries.slice(i, i + CHUNK_SIZE).map((item) => {
          const term = resultTerm(item.result);
          const examYear = normalizeExamYear(item.result.examYear);
          const resultId = examResultId(examYear, term, item.result.studentId);
          return {
            item,
            term,
            examYear,
            resultId,
            ref: doc(db, 'workspaces', workspaceId, 'examResults', resultId),
          };
        });

        try {
          const txOut = await runChunkTx(chunk);
          recordTxSuccess(chunk, txOut);
        } catch (chunkErr) {
          if (isQuotaExhaustedError(chunkErr) || errorCodeOf(chunkErr) === 'unauthenticated') {
            const reason = friendlyWriteError(chunkErr, path);
            for (const c of chunk) {
              failedEntries.push({
                studentId: c.item.result.studentId,
                studentName: c.item.studentName,
                reason,
              });
            }
            continue;
          }

          // Chunk failed (e.g. contention, 1 bad student doc, or transient blip):
          // fall back to per-student transactions so unaffected students save immediately.
          for (const single of chunk) {
            try {
              const singleOut = await runChunkTx([single]);
              recordTxSuccess([single], singleOut);
            } catch (singleErr) {
              if (isOfflineNetworkError(singleErr)) {
                const { ref, payload, mergedRow } = prepareOfflineWrite(single.item);
                void fsSetDoc(ref, payload, { merge: true })
                  .then(() => recordUsageWrites(1))
                  .catch(() => undefined);
                writtenCount += 1;
                mergedResults.push(mergedRow);
                audit?.onChunkSaved?.([single.item.result.studentId], [mergedRow]);
              } else {
                failedEntries.push({
                  studentId: single.item.result.studentId,
                  studentName: single.item.studentName,
                  reason: friendlyWriteError(singleErr, path),
                });
              }
            }
          }
        }
      }
    }

    if (writtenCount === 0) {
      return { writtenCount: 0, skippedCount, mergedResults, failedEntries };
    }

    try {
      const first = entries[0]?.result;
      const label = sanitizeText(
        contextLabel || first?.examTitle || 'বাল্ক নম্বর এন্ট্রি',
        120
      );
      await writeDailyLog(workspaceId, cleanActor, hijriOffsetDays, {
        actionType: 'exam',
        classId: first?.classId || '',
        studentId: first?.studentId || '',
        studentName:
          writtenCount === 1
            ? entries[0].studentName
            : `${writtenCount} জন শিক্ষার্থী`,
        summaryBn: `${label}: মোট ${writtenCount} জন শিক্ষার্থীর নম্বর একসাথে সংরক্ষণ হয়েছে`,
        summaryEn: `Batch saved ${writtenCount} student exam results (${label})`,
      });
      const pubPrefixBn =
        editedPublishedCount > 0 ? `[প্রকাশিত ফল পরিবর্তন: ${editedPublishedCount} জন] ` : '';
      const pubPrefixEn =
        editedPublishedCount > 0 ? `[Published edited: ${editedPublishedCount}] ` : '';
      const tailBn = diffSnippetsBn.length > 0 ? ` — ${diffSnippetsBn.join(' | ')}` : '';
      const tailEn = diffSnippetsEn.length > 0 ? ` — ${diffSnippetsEn.join(' | ')}` : '';
      void logWorkspaceActivity(workspaceId, {
        moduleKey: 'results',
        locationBn: 'পরীক্ষা ও নম্বর এন্ট্রি',
        locationEn: 'Exams & Marks Entry',
        actionType: 'exam_marks',
        classId: first?.classId || '',
        targetId: first?.studentId || label,
        targetLabel: label,
        summaryBn: sanitizeText(
          `${pubPrefixBn}${label}: ${writtenCount} জন শিক্ষার্থীর নম্বর সংরক্ষণ হয়েছে${tailBn}`,
          380
        ),
        summaryEn: sanitizeText(
          `${pubPrefixEn}Batch saved ${writtenCount} exam results (${label})${tailEn}`,
          380
        ),
        scope: 'academic',
        actorName: cleanActor,
        hijriOffsetDays,
      });
    } catch {
      // Non-fatal post-commit logging errors must never invalidate saved marks.
    }
    return { writtenCount, skippedCount, mergedResults, failedEntries };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return { writtenCount, skippedCount, mergedResults, failedEntries };
  }
}

/**
 * Publish (or unpublish) every result of one class/year/term and stamp the
 * class merit position + average on each record, so a guardian — who may
 * read only their own child's document — still sees the true merit rank.
 * Reads live server docs inside transactions so publishing NEVER wipes a
 * teacher's just-saved marks. Returns updated count and merged records.
 */
export async function publishExamResults(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  input: {
    classId: string;
    classNameBn: string;
    examYear: string;
    term: ExamTerm;
    results: ExamResult[];
    published: boolean;
    subjects?: ExamSubject[];
  }
): Promise<{ writtenCount: number; mergedResults: ExamResult[] }> {
  const path = `workspaces/${workspaceId}/examResults`;
  const cleanActor = sanitizeText(actorName, 128) || 'স্টাফ';
  const classSubjects = (input.subjects || []).filter((s) => s.classId === input.classId);
  const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;

  try {
    let writtenCount = 0;
    const mergedResults: ExamResult[] = [];

    if (offlineNow) {
      const ranks = meritRanks(input.results);
      for (let i = 0; i < input.results.length; i += 400) {
        const batch = writeBatch(db);
        for (const result of input.results.slice(i, i + 400)) {
          const term = resultTerm(result);
          const examYear = normalizeExamYear(result.examYear);
          const resultId = examResultId(examYear, term, result.studentId);
          const ref = doc(db, 'workspaces', workspaceId, 'examResults', resultId);
          const meritPosition = ranks.get(result.studentId) ?? null;
          const avg = averagePercent(result);
          batch.set(
            ref,
            buildExamResultPayload({
              examYear,
              term,
              examTitle: result.examTitle || examTitleFor(term, examYear),
              studentId: result.studentId,
              classId: result.classId,
              marksBySubject: result.marksBySubject,
              totalObtained: result.totalObtained,
              totalFullMarks: result.totalFullMarks,
              averagePercent: avg,
              gpa: result.gpa,
              letterGrade: result.letterGrade,
              passed: result.passed,
              published: input.published,
              publishedAt: null,
              meritPosition,
              actorName: cleanActor,
            }),
            { merge: true }
          );
          writtenCount += 1;
          mergedResults.push({
            ...result,
            id: resultId,
            published: input.published,
            meritPosition,
            updatedBy: cleanActor,
            updatedAt: null,
            localSavedAtMs: Date.now(),
          });
        }
        await batch.commit();
      }
    } else {
      const CHUNK_SIZE = 50;
      const liveRows: Array<{
        result: ExamResult;
        term: ExamTerm;
        examYear: string;
        resultId: string;
        ref: ReturnType<typeof doc>;
        serverData: ExamResult | null;
        mergedMarks: Record<string, SubjectMarkEntry>;
        summary: {
          totalObtained: number;
          totalFullMarks: number;
          gpa: number;
          letterGrade: ExamResult['letterGrade'];
          passed: boolean;
        };
        avg: number;
      }> = [];

      // Read all live docs and merge any concurrent teacher marks before computing merit ranks.
      for (let i = 0; i < input.results.length; i += CHUNK_SIZE) {
        const chunk = input.results.slice(i, i + CHUNK_SIZE).map((result) => {
          const term = resultTerm(result);
          const examYear = normalizeExamYear(result.examYear);
          const resultId = examResultId(examYear, term, result.studentId);
          return {
            result,
            term,
            examYear,
            resultId,
            ref: doc(db, 'workspaces', workspaceId, 'examResults', resultId),
          };
        });
        const snaps = await Promise.all(chunk.map((c) => fsGetDoc(c.ref)));
        recordUsageReads(chunk.length);
        for (let j = 0; j < chunk.length; j += 1) {
          const c = chunk[j];
          const snap = snaps[j];
          const serverData = snap.exists()
            ? ({ id: snap.id, ...(snap.data() as Omit<ExamResult, 'id'>) } as ExamResult)
            : null;
          const mergedMarks = mergeSubjectMarksMap(
            serverData?.marksBySubject,
            c.result.marksBySubject,
            { previousLocalMarks: c.result.marksBySubject }
          );
          const summary =
            classSubjects.length > 0
              ? recalculateMergedExamSummary(classSubjects, mergedMarks)
              : {
                  totalObtained: serverData?.totalObtained ?? c.result.totalObtained,
                  totalFullMarks: serverData?.totalFullMarks ?? c.result.totalFullMarks,
                  gpa: serverData?.gpa ?? c.result.gpa,
                  letterGrade: serverData?.letterGrade ?? c.result.letterGrade,
                  passed: serverData?.passed ?? c.result.passed,
                };
          const avg = averagePercent({
            totalObtained: summary.totalObtained,
            totalFullMarks: summary.totalFullMarks,
          });
          liveRows.push({
            ...c,
            serverData,
            mergedMarks,
            summary,
            avg,
          });
        }
      }

      const ranks = meritRanks(
        liveRows.map((row) => ({
          ...row.result,
          id: row.resultId,
          marksBySubject: row.mergedMarks,
          totalObtained: row.summary.totalObtained,
          totalFullMarks: row.summary.totalFullMarks,
          averagePercent: row.avg,
          gpa: row.summary.gpa,
          letterGrade: row.summary.letterGrade,
          passed: row.summary.passed,
        }))
      );

      // Split writes safely: same-class updates take 0 studentInClass rule lookups,
      // while creates or class changes take 1 lookup each (cap at 10 per batch).
      let batch = fsWriteBatch(db);
      let batchOps = 0;
      let batchLookups = 0;
      const flushPublishBatch = async () => {
        if (batchOps <= 0) return;
        await batch.commit();
        recordUsageWrites(batchOps);
        writtenCount += batchOps;
        batch = fsWriteBatch(db);
        batchOps = 0;
        batchLookups = 0;
      };

      for (const row of liveRows) {
        const meritPosition = ranks.get(row.result.studentId) ?? null;
        const candidate = {
          examYear: row.examYear,
          term: row.term,
          classId: row.result.classId,
          marksBySubject: row.mergedMarks,
          totalObtained: row.summary.totalObtained,
          totalFullMarks: row.summary.totalFullMarks,
          averagePercent: row.avg,
          gpa: row.summary.gpa,
          letterGrade: row.summary.letterGrade,
          passed: row.summary.passed,
          published: input.published,
          meritPosition,
        };
        if (areExamResultsEffectivelyEqual(row.serverData, candidate)) {
          if (row.serverData) mergedResults.push(row.serverData);
          continue;
        }
        const needsStudentLookup = !row.serverData || row.serverData.classId !== row.result.classId;
        if (batchOps >= 200 || (needsStudentLookup && batchLookups >= 10)) {
          await flushPublishBatch();
        }
        const payload = buildExamResultPayload({
          ...candidate,
          examTitle:
            row.result.examTitle ||
            row.serverData?.examTitle ||
            examTitleFor(row.term, row.examYear),
          studentId: row.result.studentId,
          publishedAt: row.serverData?.publishedAt || null,
          actorName: cleanActor,
        });
        batch.set(row.ref, payload);
        batchOps += 1;
        if (needsStudentLookup) batchLookups += 1;
        mergedResults.push({
          id: row.resultId,
          examYear: row.examYear,
          term: row.term,
          examTitle: payload.examTitle,
          studentId: row.result.studentId,
          classId: row.result.classId,
          marksBySubject: row.mergedMarks,
          totalObtained: row.summary.totalObtained,
          totalFullMarks: row.summary.totalFullMarks,
          averagePercent: row.avg,
          gpa: row.summary.gpa,
          letterGrade: row.summary.letterGrade,
          passed: row.summary.passed,
          published: input.published,
          meritPosition,
          updatedBy: cleanActor,
          updatedAt: null,
          localSavedAtMs: Date.now(),
        });
      }
      await flushPublishBatch();
    }

    try {
      await writeDailyLog(workspaceId, cleanActor, hijriOffsetDays, {
        actionType: 'exam',
        classId: input.classId,
        studentId: '',
        studentName: input.classNameBn,
        summaryBn: `${input.classNameBn}-এর ${examTitleFor(input.term, input.examYear)} ফলাফল ${input.published ? 'প্রকাশিত' : 'অপ্রকাশিত'} হয়েছে (${input.results.length} জন)`,
        summaryEn: `${input.published ? 'Published' : 'Unpublished'} ${input.term} results for ${input.classNameBn} (${input.results.length} students)`,
        activityMeta: {
          actionType: 'exam_publish',
        },
      });
    } catch {
      // Non-fatal post-commit logging error
    }
    return { writtenCount, mergedResults };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return { writtenCount: 0, mergedResults: [] };
  }
}

/**
 * Safe one-tap migration for pre-term results: copies each legacy record
 * to its term-scoped id with published: true (legacy results were already
 * guardian-visible) and a computed average. Legacy documents are left in
 * place and shadowed by dedupeExamResults; running this twice is a no-op
 * for records that already have a term-scoped copy.
 */
export async function backfillExamResultTerms(
  workspaceId: string,
  actorName: string,
  results: ExamResult[]
): Promise<number> {
  const legacy = results.filter(isLegacyExamResult);
  const path = `workspaces/${workspaceId}/examResults`;
  let copied = 0;
  try {
    for (const result of legacy) {
      const term = resultTerm(result);
      const examYear = normalizeExamYear(result.examYear);
      const targetId = examResultId(examYear, term, result.studentId);
      if (targetId === result.id && typeof result.published === 'boolean') continue;
      const ref = doc(db, 'workspaces', workspaceId, 'examResults', targetId);
      const existing = await getDoc(ref);
      if (existing.exists() && targetId !== result.id) continue;
      await setDoc(ref, {
        examYear,
        term,
        examTitle: sanitizeText(result.examTitle || examTitleFor(term, examYear), 120),
        studentId: result.studentId,
        classId: result.classId,
        marksBySubject: result.marksBySubject,
        totalObtained: result.totalObtained,
        totalFullMarks: result.totalFullMarks,
        averagePercent: averagePercent(result),
        gpa: result.gpa,
        letterGrade: result.letterGrade,
        passed: result.passed,
        published: true,
        publishedAt: serverTimestamp(),
        meritPosition:
          typeof result.meritPosition === 'number' ? result.meritPosition : null,
        updatedBy: sanitizeText(actorName, 128) || 'স্টাফ',
        updatedAt: serverTimestamp(),
      });
      copied += 1;
    }
    return copied;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
    return copied;
  }
}

// ---------- Guardian messages (in-app inbox; no paid push/server) ----------

/**
 * Send one message document per recipient student. Fan-out is what makes
 * guardian isolation provable in Firestore Rules and keeps personalised
 * dues/result figures inside only that child's copy. Batches are chunked
 * under Firestore's 500-write limit. Returns the number sent.
 */
export async function sendGuardianMessages(
  workspaceId: string,
  actor: { uid: string; name: string; email: string; role: StaffRole },
  hijriOffsetDays: number,
  recipients: GuardianMessagePayload[]
): Promise<number> {
  if (recipients.length === 0) return 0;
  const batchId = generateCleanId('gmsg-batch');
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const path = `workspaces/${workspaceId}/guardianMessages`;
  try {
    for (let i = 0; i < recipients.length; i += 400) {
      const batch = writeBatch(db);
      for (const recipient of recipients.slice(i, i + 400)) {
        const ref = doc(
          db, 'workspaces', workspaceId, 'guardianMessages', generateCleanId('gmsg')
        );
        batch.set(ref, {
          studentId: recipient.studentId,
          classId: recipient.classId,
          type: recipient.type,
          titleBn: sanitizeText(recipient.titleBn, 160),
          bodyBn: sanitizeText(recipient.bodyBn, 1000),
          batchId,
          senderUid: actor.uid,
          senderName: sanitizeText(actor.name, 120),
          senderRole: actor.role,
          dateKey: cal.dateKey,
          createdAt: serverTimestamp(),
        });
      }
      await batch.commit();
    }
    const first = recipients[0];
    await writeDailyLog(workspaceId, actor.email || actor.name, hijriOffsetDays, {
      actionType: 'message',
      classId: first.classId,
      studentId: recipients.length === 1 ? first.studentId : '',
      studentName: sanitizeText(first.titleBn, 120),
      summaryBn: `অভিভাবক বার্তা পাঠানো হয়েছে (${recipients.length} জন শিক্ষার্থীর অভিভাবক) — ${sanitizeText(first.titleBn, 80)}`,
      summaryEn: `Guardian message sent to ${recipients.length} student guardian(s)`,
      actorUid: actor.uid,
    });
    return recipients.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    return 0;
  }
}

/** Mark one message read for the signed-in guardian (own receipt only). */
export async function markGuardianMessageRead(
  workspaceId: string,
  guardianUid: string,
  message: { id: string; studentId: string }
): Promise<void> {
  const receiptId = `${message.id}_${guardianUid}`;
  const path = `workspaces/${workspaceId}/guardianMessageReads/${receiptId}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'guardianMessageReads', receiptId), {
      messageId: message.id,
      studentId: message.studentId,
      guardianUid,
      readAt: serverTimestamp(),
    });
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'messages',
      locationBn: 'অভিভাবক ইনবক্স',
      locationEn: 'Guardian Inbox',
      actionType: 'message',
      targetId: message.id,
      targetLabel: message.studentId,
      summaryBn: `অভিভাবক পাঠানো বার্তাটি পড়েছেন`,
      summaryEn: `Guardian marked message as read`,
      scope: 'self',
      actorUid: guardianUid,
      actorRole: 'guardian',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/** Admin-only removal of a mistakenly sent message copy. */
export async function deleteGuardianMessage(
  workspaceId: string,
  messageId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/guardianMessages/${messageId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'guardianMessages', messageId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'messages',
      locationBn: 'অভিভাবক বার্তা',
      locationEn: 'Guardian Messages',
      actionType: 'message',
      targetId: messageId,
      targetLabel: messageId,
      summaryBn: `প্রেরিত অভিভাবক বার্তার একটি কপি মুছে ফেলা হয়েছে`,
      summaryEn: `Deleted a guardian message copy`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}


// ---------- Madrasa income & expense (আয়-ব্যয়) ----------

/**
 * Save one immutable income/expense entry plus its audit daily-log in the
 * same batch. Corrections use voidAccountEntry, never edit/delete.
 */
export async function saveAccountEntry(
  workspaceId: string,
  actor: { uid: string; name: string; email: string },
  hijriOffsetDays: number,
  payload: AccountEntryPayload
): Promise<string> {
  const amount = Math.round(Number(payload.amount) || 0);
  if (amount <= 0 || amount > 10000000) throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
  if (!actor.uid) throw new Error('হিসাব লিখতে সাইন-ইন প্রয়োজন।');
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const id = generateCleanId('acct');
  const path = `workspaces/${workspaceId}/accountEntries/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'accountEntries', id), {
      entryType: 'entry',
      kind: payload.kind,
      category: payload.category,
      categoryLabelBn: sanitizeText(payload.categoryLabelBn || '', 80),
      amount,
      dateKey: sanitizeText(payload.dateKey, 20) || cal.dateKey,
      method: payload.method,
      notes: sanitizeText(payload.notes, 300),
      recordedByUid: actor.uid,
      recordedByName: sanitizeText(actor.name, 120),
      originalEntryId: '',
      reason: '',
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'dailyLogs', `acct_${id}`), {
      dateKey: cal.dateKey,
      time24: cal.time24,
      hijriDateLabel: cal.hijri.fullBn,
      weekdayBn: cal.gregorian.weekdayBn,
      weekdayAr: cal.hijri.weekdayArBn,
      actionType: 'accounts',
      classId: '',
      studentId: '',
      studentName: '',
      summaryBn: `মাদ্রাসার ${payload.kind === 'income' ? 'আয়' : 'ব্যয়'} লেখা হয়েছে ৳${amount} (${sanitizeText(payload.notes, 80)})`,
      summaryEn: `Madrasa ${payload.kind} recorded BDT ${amount}`,
      actorEmail: sanitizeText((actor.email || actor.name).toLowerCase(), 160),
      actorUid: actor.uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

/** Admin void of an account entry: a cancelling record, never a delete. */
export async function voidAccountEntry(
  workspaceId: string,
  actor: { uid: string; name: string; email: string },
  hijriOffsetDays: number,
  original: AccountEntry,
  reason: string
): Promise<string> {
  const cleanReason = sanitizeText(reason, 300);
  if (cleanReason.length < 3) throw new Error('বাতিলের কারণ লিখুন।');
  if (original.entryType === 'void') throw new Error('বাতিল রেকর্ড আবার বাতিল করা যায় না।');
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const id = generateCleanId('acct-void');
  const path = `workspaces/${workspaceId}/accountEntries/${id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'workspaces', workspaceId, 'accountEntries', id), {
      entryType: 'void',
      kind: original.kind,
      category: original.category,
      categoryLabelBn: sanitizeText(original.categoryLabelBn || '', 80),
      amount: Math.round(Number(original.amount) || 0),
      dateKey: cal.dateKey,
      method: original.method,
      notes: sanitizeText(original.notes || '', 300),
      recordedByUid: actor.uid,
      recordedByName: sanitizeText(actor.name, 120),
      originalEntryId: original.id,
      reason: cleanReason,
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'workspaces', workspaceId, 'dailyLogs', `acct_${id}`), {
      dateKey: cal.dateKey,
      time24: cal.time24,
      hijriDateLabel: cal.hijri.fullBn,
      weekdayBn: cal.gregorian.weekdayBn,
      weekdayAr: cal.hijri.weekdayArBn,
      actionType: 'accounts',
      classId: '',
      studentId: '',
      studentName: '',
      summaryBn: `আয়-ব্যয়ের রেকর্ড বাতিল করা হয়েছে ৳${Math.round(Number(original.amount) || 0)} — কারণ: ${cleanReason}`,
      summaryEn: `Account entry voided BDT ${Math.round(Number(original.amount) || 0)}`,
      actorEmail: sanitizeText((actor.email || actor.name).toLowerCase(), 160),
      actorUid: actor.uid,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

/** Add an office-defined income/expense head, saved for future entries. */
export async function saveAccountCategory(
  workspaceId: string,
  actor: { uid: string },
  kind: AccountEntryKind,
  nameBn: string
): Promise<string> {
  const cleanName = sanitizeText(nameBn.replace(/\s+/g, ' ').trim(), 80);
  if (!cleanName) throw new Error('খাতের নাম লিখুন।');
  if (!actor.uid) throw new Error('খাত যোগ করতে সাইন-ইন প্রয়োজন।');
  const id = generateCleanId('acctcat');
  const path = `workspaces/${workspaceId}/accountCategories/${id}`;
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'accountCategories', id), {
      kind,
      nameBn: cleanName,
      createdByUid: actor.uid,
      createdAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

export function exportStudentsCsv(
  students: StudentAdmission[],
  classes: AcademicClass[],
  docTypes: DocumentType[],
  lang: LangMode,
  onNotify?: (msg: string) => void
): void {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const headers =
    lang === 'bn'
      ? ['রোল', 'ধরন', 'ভর্তি নং', 'শিক্ষার্থীর নাম', 'পিতার নাম', 'মাতার নাম', 'জন্ম তারিখ', 'জন্ম নিবন্ধন নং', 'রক্তের গ্রুপ', 'শ্রেণি', 'শাখা', 'অভিভাবক', 'সম্পর্ক', 'মোবাইল', 'বিকল্প মোবাইল', 'ঠিকানা', 'ইংরেজি তারিখ', 'আরবি তারিখ', 'ডকুমেন্ট অবস্থা', 'বাকি ডকুমেন্ট', 'মন্তব্য']
      : ['Class Roll', 'Type', 'Admission No', 'Student Name', 'Father Name', 'Mother Name', 'Birth Date', 'Birth Reg No', 'Blood Group', 'Class', 'Section', 'Guardian', 'Relation', 'Phone', 'Alt Phone', 'Address', 'Date', 'Hijri Date', 'Doc Status', 'Missing Documents', 'Notes'];

  const rows = students.map((s) => {
    const cls = classMap.get(s.classId);
    const className = cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : s.classId;
    const { missingRequired, missingOptional } = getMissingDocs(s, docTypes);
    const missingNames = [...missingRequired, ...missingOptional]
      .map((d) => (lang === 'bn' ? d.nameBn : d.nameEn))
      .join('; ');

    return [
      s.classRoll ?? '-',
      s.studentType === 'existing' ? (lang === 'bn' ? 'পূর্ববর্তী' : 'Existing') : (lang === 'bn' ? 'নতুন ভর্তি' : 'New'),
      s.admissionNo,
      lang === 'bn' ? s.nameBn : s.nameEn || s.nameBn,
      s.fatherName || '-',
      s.motherName || '-',
      s.birthDate || '-',
      s.birthRegNo || '-',
      s.bloodGroup || '-',
      className,
      s.section || '-',
      s.guardianName,
      s.guardianRelation || '-',
      s.guardianPhone,
      s.guardianPhone2 || '-',
      s.address || '-',
      s.admissionDate,
      s.hijriDateLabel || '-',
      s.docStatus,
      missingNames || (lang === 'bn' ? 'সব জমা হয়েছে' : 'All submitted'),
      s.notes || '',
    ];
  });

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
    .join('\n');

  downloadTextFile({
    content: csvContent,
    filename: `annahda-students-${todayLocalDateKey()}.csv`,
    mimeType: 'text/csv',
    lang,
    onNotify,
    prependUtf8Bom: true,
    successMessageBn: 'শিক্ষার্থী তালিকা CSV ডাউনলোড হয়েছে',
    successMessageEn: 'Student list CSV downloaded',
  });
}

export async function saveFeePayment(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  payload: FeePaymentPayload,
  studentName: string
): Promise<FeePaymentResult> {
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const clampFee = (val: number) =>
    Math.max(0, Math.min(FIELD_LIMITS.FEE_MAX, Math.round(Number.isFinite(val) ? val : 0)));
  const clampSigned = (val: number) =>
    Math.max(-FIELD_LIMITS.FEE_MAX, Math.min(FIELD_LIMITS.FEE_MAX, Math.round(Number.isFinite(val) ? val : 0)));

  const entryType = payload.entryType || 'payment';
  const expectedAmount = clampFee(payload.expectedAmount);
  const baseAmount = clampFee(payload.baseAmount ?? payload.expectedAmount);
  const discountAmount = clampFee(
    payload.discountAmount ?? Math.max(0, baseAmount - expectedAmount)
  );
  const waiverAmount = clampFee(payload.waiverAmount || 0);
  const paidAmount = clampSigned(payload.paidAmount);
  const receivedByUid = sanitizeText(auth.currentUser?.uid || '', 128);
  if (!receivedByUid) throw new Error('ফি সংরক্ষণের জন্য সাইন-ইন প্রয়োজন।');
  if (entryType === 'payment' && paidAmount <= 0 && waiverAmount <= 0) {
    throw new Error('সঠিক টাকার পরিমাণ লিখুন।');
  }
  if ((entryType === 'void' || entryType === 'refund') && paidAmount >= 0) {
    throw new Error('বাতিল/ফেরতের পরিমাণ সঠিক নয়।');
  }
  const reason = sanitizeText(payload.reason || '', 300);
  if (entryType !== 'payment' && !reason) {
    throw new Error('বাতিল, ফেরত, ছাড় বা সংশোধনের কারণ লিখুন।');
  }

  const rawKey = sanitizeText(payload.idempotencyKey || '', 80).replace(/[^a-zA-Z0-9_-]/g, '');
  const idempotencyKey = rawKey || generateCleanId('idem').replace(/[^a-zA-Z0-9_-]/g, '');
  const id = `pay_${idempotencyKey}`;
  const path = `workspaces/${workspaceId}/feePayments/${id}`;
  const paymentRef = doc(db, 'workspaces', workspaceId, 'feePayments', id);
  const counterRef = doc(db, 'workspaces', workspaceId, 'counters', 'feeReceipt');
  const logRef = doc(db, 'workspaces', workspaceId, 'dailyLogs', `fee_${id}`);
  const dateKey = sanitizeText(payload.dateKey, 20) || cal.dateKey;
  const paymentMethod = payload.paymentMethod || 'cash';

  // Offline: receipt-number transaction cannot run. Queue on-device with
  // the idempotency key; replay on reconnect can never double-charge.
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueFeePayment({
      workspaceId, actorName, hijriOffsetDays,
      payload: { ...payload, idempotencyKey },
      studentName, queuedAtMs: Date.now(),
    });
    return { id, receiptNo: 'অফলাইন-অপেক্ষমাণ', duplicate: false, queued: true };
  }

  try {
    return await runTransaction(db, async (tx) => {
      const existing = await tx.get(paymentRef);
      if (existing.exists()) {
        const data = existing.data() as Partial<FeePayment>;
        return { id, receiptNo: String(data.receiptNo || ''), duplicate: true };
      }
      const counterSnap = await tx.get(counterRef);
      const previous = counterSnap.exists()
        ? Math.max(0, Math.round(Number(counterSnap.data().nextReceiptNumber) || 0))
        : 0;
      const receiptNumber = previous + 1;
      const receiptNo = `AN-${dateKey.slice(0, 4)}-${String(receiptNumber).padStart(6, '0')}`;

      tx.set(counterRef, {
        nextReceiptNumber: receiptNumber,
        updatedByUid: receivedByUid,
        updatedAt: serverTimestamp(),
      });
      tx.set(paymentRef, {
        entryType,
        studentId: payload.studentId,
        classId: payload.classId,
        feeType: payload.feeType,
        periodKey: sanitizeText(payload.periodKey, 64),
        periodLabelBn: sanitizeText(payload.periodLabelBn, 120),
        periodLabelEn: sanitizeText(payload.periodLabelEn, 120),
        expectedAmount,
        baseAmount,
        discountAmount,
        waiverAmount,
        paidAmount,
        receiptNo,
        receiptNumber,
        paymentMethod,
        receivedByUid,
        idempotencyKey,
        originalPaymentId: sanitizeText(payload.originalPaymentId || '', 128),
        reason,
        dateKey,
        hijriDateLabel: cal.hijri.fullBn,
        collectedBy: sanitizeText(actorName, 160),
        notes: sanitizeText(payload.notes, FIELD_LIMITS.FEE_NOTES_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const labelBn =
        entryType === 'void' ? 'ফি বাতিল' :
        entryType === 'refund' ? 'ফি ফেরত' :
        entryType === 'waiver' ? 'ফি ছাড়' :
        entryType === 'adjustment' ? 'ফি সংশোধন' : 'ফি আদায়';
      tx.set(logRef, {
        dateKey: cal.dateKey,
        time24: cal.time24,
        hijriDateLabel: cal.hijri.fullBn,
        weekdayBn: cal.gregorian.weekdayBn,
        weekdayAr: cal.hijri.weekdayArBn,
        actionType: 'fee',
        classId: sanitizeText(payload.classId, 64),
        studentId: sanitizeText(payload.studentId, 128),
        studentName: sanitizeText(studentName, 120),
        summaryBn: `${studentName} — ${labelBn} (${payload.periodLabelBn}) ৳${paidAmount} (রসিদ: ${receiptNo})${reason ? ` কারণ: ${reason}` : ''}`,
        summaryEn: `${studentName} — fee ${entryType} (${payload.periodLabelEn}) BDT ${paidAmount} (Receipt: ${receiptNo})`,
        actorEmail: sanitizeText((auth.currentUser?.email || actorName).toLowerCase(), 160),
        actorUid: receivedByUid,
        createdAt: serverTimestamp(),
      });
      return { id, receiptNo, duplicate: false };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
    throw error;
  }
}

/**
 * Ledger entries are immutable. Corrections are new void/refund/waiver/
 * adjustment entries, never edits or deletes of the original receipt.
 */
export async function reverseFeePayment(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  original: FeePayment,
  entryType: 'void' | 'refund' | 'waiver' | 'adjustment',
  amount: number,
  reason: string,
  studentName: string
): Promise<FeePaymentResult> {
  const cleanAmount = Math.max(0, Math.round(Math.abs(amount) || 0));
  return saveFeePayment(workspaceId, actorName, hijriOffsetDays, {
    entryType,
    studentId: original.studentId,
    classId: original.classId,
    feeType: original.feeType,
    periodKey: original.periodKey,
    periodLabelBn: original.periodLabelBn,
    periodLabelEn: original.periodLabelEn,
    expectedAmount: original.expectedAmount,
    baseAmount: original.baseAmount ?? original.expectedAmount,
    discountAmount: original.discountAmount || 0,
    waiverAmount: entryType === 'waiver' ? cleanAmount : 0,
    paidAmount: entryType === 'waiver' ? 0 : entryType === 'adjustment' ? cleanAmount : -cleanAmount,
    paymentMethod: original.paymentMethod || 'cash',
    idempotencyKey: generateCleanId('rev').replace(/[^a-zA-Z0-9_-]/g, ''),
    originalPaymentId: original.id,
    reason,
    dateKey: getDualCalendarSnapshot(new Date(), hijriOffsetDays).dateKey,
    notes: `মূল রসিদ: ${original.receiptNo}`,
  }, studentName);
}

export function exportFeePaymentsCsv(
  payments: FeePayment[],
  students: StudentAdmission[],
  classes: AcademicClass[],
  lang: LangMode,
  onNotify?: (msg: string) => void
): void {
  const studentMap = new Map(students.map((s) => [s.id, s]));
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const headers =
    lang === 'bn'
      ? ['তারিখ', 'রসিদ নং', 'রোল', 'শিক্ষার্থীর নাম', 'শ্রেণি', 'ফি ধরন', 'মাস / পরীক্ষা', 'নির্ধারিত (৳)', 'জমা/ফেরত (৳)', 'ছাড় (৳)', 'ধরন', 'মাধ্যম', 'আদায়কারী', 'মন্তব্য']
      : ['Date', 'Receipt No', 'Roll', 'Student Name', 'Class', 'Fee Type', 'Period', 'Expected (BDT)', 'Paid/Refund (BDT)', 'Waiver (BDT)', 'Entry Type', 'Method', 'Collected By', 'Notes'];

  const rows = payments.map((p) => {
    const stu = studentMap.get(p.studentId);
    const cls = classMap.get(p.classId);
    const pk = (p.periodKey || '').toLowerCase();
    const typeLabel =
      p.feeType === 'monthly'
        ? lang === 'bn'
          ? 'মাসিক বেতন'
          : 'Monthly Tuition'
        : p.feeType === 'exam'
          ? lang === 'bn'
            ? 'পরীক্ষা ফি'
            : 'Exam Fee'
          : pk.startsWith('session-')
            ? lang === 'bn'
              ? 'সেশন ফি'
              : 'Session Fee'
            : pk.startsWith('development-')
              ? lang === 'bn'
                ? 'উন্নয়ন ফি'
                : 'Development Fee'
              : lang === 'bn'
                ? 'ভর্তি ফি'
                : 'Admission Fee';

    return [
      p.dateKey,
      p.receiptNo,
      stu?.classRoll ?? stu?.admissionNo ?? '-',
      stu ? (lang === 'bn' ? stu.nameBn : stu.nameEn || stu.nameBn) : p.studentId,
      cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : p.classId,
      typeLabel,
      lang === 'bn' ? p.periodLabelBn : p.periodLabelEn,
      p.expectedAmount,
      p.paidAmount,
      p.waiverAmount || 0,
      p.entryType || 'payment',
      p.paymentMethod || 'cash',
      p.collectedBy,
      p.notes || '',
    ];
  });

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
    .join('\n');

  downloadTextFile({
    content: csvContent,
    filename: `annahda-fees-${todayLocalDateKey()}.csv`,
    mimeType: 'text/csv',
    lang,
    onNotify,
    prependUtf8Bom: true,
    successMessageBn: 'ফি আদায় তালিকা CSV ডাউনলোড হয়েছে',
    successMessageEn: 'Fee ledger CSV downloaded',
  });
}

// ---------- Class Routine & Teacher Schedule ----------

export async function saveRoutineEntry(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  routineId: string | null,
  payload: RoutineEntryPayload
): Promise<void> {
  const id = routineId || generateCleanId('rtn');
  const path = `workspaces/${workspaceId}/routines/${id}`;
  const data = {
    dayOfWeek: payload.dayOfWeek,
    periodOrder: Math.max(1, Math.min(20, Math.round(payload.periodOrder))),
    startTime: sanitizeText(payload.startTime, 10) || '08:30',
    endTime: sanitizeText(payload.endTime, 10) || '09:15',
    classId: payload.classId,
    subjectBn: sanitizeText(payload.subjectBn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    subjectEn: sanitizeText(payload.subjectEn || payload.subjectBn, FIELD_LIMITS.SUBJECT_NAME_MAX),
    teacherName: sanitizeText(payload.teacherName, FIELD_LIMITS.STUDENT_NAME_MAX),
    // No teacherEmail/updatedBy: routines are publicly readable, so staff
    // emails must not be stored here. Full setDoc also drops legacy fields.
    room: sanitizeText(payload.room, FIELD_LIMITS.ROOM_MAX),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'routines', id), data);
    const dayObj = WEEKDAY_OPTIONS.find((w) => w.key === payload.dayOfWeek);
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'routine',
      classId: payload.classId,
      studentId: id,
      studentName: data.teacherName,
      summaryBn: `রুটিন ${routineId ? 'আপডেট' : 'যুক্ত'}: ${dayObj?.bn || payload.dayOfWeek} · ${data.periodOrder}ম পিরিয়ড (${data.subjectBn} — ${data.teacherName})`,
      summaryEn: `Routine ${routineId ? 'updated' : 'added'}: ${dayObj?.en || payload.dayOfWeek} P${data.periodOrder} (${data.subjectEn} — ${data.teacherName})`,
    });
  } catch (error) {
    handleFirestoreError(error, routineId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteRoutineEntry(
  workspaceId: string,
  routineId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/routines/${routineId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'routines', routineId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'routine',
      locationBn: 'ক্লাস রুটিন',
      locationEn: 'Class Routine',
      actionType: 'routine',
      targetId: routineId,
      targetLabel: routineId,
      summaryBn: `রুটিন থেকে একটি ক্লাস পিরিয়ড মুছে ফেলা হয়েছে`,
      summaryEn: `Removed a class period from routine`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefaultRoutineForClass(
  workspaceId: string,
  actorName: string,
  classId: string
): Promise<number> {
  const batch = writeBatch(db);
  let count = 0;
  DEFAULT_ALIA_ROUTINE_TEMPLATE.forEach((tpl) => {
    const docId = `${classId}-${tpl.dayOfWeek}-p${tpl.periodOrder}`.replace(/[^a-zA-Z0-9_\-]/g, '');
    batch.set(doc(db, 'workspaces', workspaceId, 'routines', docId), {
      dayOfWeek: tpl.dayOfWeek,
      periodOrder: tpl.periodOrder,
      startTime: tpl.startTime,
      endTime: tpl.endTime,
      classId,
      subjectBn: tpl.subjectBn,
      subjectEn: tpl.subjectEn,
      teacherName: tpl.teacherName || 'নির্ধারিত নয়',
      room: '',
      updatedAt: serverTimestamp(),
    });
    count += 1;
  });

  try {
    await batch.commit();
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'routine',
      locationBn: 'ক্লাস রুটিন',
      locationEn: 'Class Routine',
      actionType: 'routine',
      classId,
      targetId: classId,
      targetLabel: classId,
      summaryBn: `শ্রেণির জন্য আদর্শ রুটিনে ${count}টি পিরিয়ড লোড করা হয়েছে`,
      summaryEn: `Loaded ${count} default routine periods for class`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/routines`);
  }
  return count;
}

export async function standardizeAllRoutineTimes(
  workspaceId: string,
  routines: RoutineEntry[],
  actorName: string
): Promise<number> {
  void actorName; // routine docs no longer store who updated them (public read)
  const targets = routines.filter((r) => {
    const slot = STANDARD_ROUTINE_TIME_SLOTS[r.periodOrder];
    if (!slot) return false;
    return r.startTime !== slot[0] || r.endTime !== slot[1];
  });
  if (targets.length === 0) return 0;

  const CHUNK_SIZE = 400;
  let updated = 0;
  for (let i = 0; i < targets.length; i += CHUNK_SIZE) {
    const slice = targets.slice(i, i + CHUNK_SIZE);
    const batch = writeBatch(db);
    for (const r of slice) {
      const [startTime, endTime] = STANDARD_ROUTINE_TIME_SLOTS[r.periodOrder];
      batch.update(doc(db, 'workspaces', workspaceId, 'routines', r.id), {
        startTime,
        endTime,
        // Clear legacy staff emails from the public routine document.
        teacherEmail: deleteField(),
        updatedBy: deleteField(),
        updatedAt: serverTimestamp(),
      });
      updated += 1;
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `workspaces/${workspaceId}/routines`);
    }
  }
  if (updated > 0) {
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'routine',
      locationBn: 'ক্লাস রুটিন',
      locationEn: 'Class Routine',
      actionType: 'routine',
      targetLabel: 'Standard Schedule',
      summaryBn: `সকল শ্রেণির ${updated}টি পিরিয়ডের সময় ৪৫-মিনিট মানক সূচিতে সমন্বয় করা হয়েছে`,
      summaryEn: `Standardized ${updated} routine slots to 45-minute schedule`,
      scope: 'academic',
    });
  }
  return updated;
}

export function exportRoutineCsv(
  routines: RoutineEntry[],
  classes: AcademicClass[],
  lang: LangMode,
  onNotify?: (msg: string) => void
): void {
  const classMap = new Map(classes.map((c) => [c.id, c]));
  const dayMap = new Map(WEEKDAY_OPTIONS.map((w) => [w.key, w]));
  const headers =
    lang === 'bn'
      ? ['দিন', 'পিরিয়ড', 'সময়', 'শ্রেণি', 'বিষয়', 'শিক্ষকের নাম', 'কক্ষ']
      : ['Day', 'Period', 'Time', 'Class', 'Subject', 'Teacher Name', 'Room'];

  const dayOrder = new Map(WEEKDAY_OPTIONS.map((w, i) => [w.key, i]));
  const sorted = [...routines].sort((a, b) => {
    const dDiff = (dayOrder.get(a.dayOfWeek) ?? 9) - (dayOrder.get(b.dayOfWeek) ?? 9);
    if (dDiff !== 0) return dDiff;
    return a.periodOrder - b.periodOrder;
  });

  const rows = sorted.map((r) => {
    const cls = classMap.get(r.classId);
    const dayObj = dayMap.get(r.dayOfWeek);
    return [
      dayObj ? (lang === 'bn' ? dayObj.bn : dayObj.en) : r.dayOfWeek,
      r.periodOrder,
      `${r.startTime} - ${r.endTime}`,
      cls ? (lang === 'bn' ? cls.nameBn : cls.nameEn) : r.classId,
      lang === 'bn' ? r.subjectBn : r.subjectEn || r.subjectBn,
      r.teacherName,
      r.room || '-',
    ];
  });

  const csvContent = [headers, ...rows]
    .map((row) => row.map((cell) => sanitizeCsvCell(cell)).join(','))
    .join('\n');

  downloadTextFile({
    content: csvContent,
    filename: `annahda-routine-${todayLocalDateKey()}.csv`,
    mimeType: 'text/csv',
    lang,
    onNotify,
    prependUtf8Bom: true,
    successMessageBn: 'ক্লাস রুটিন CSV ডাউনলোড হয়েছে',
    successMessageEn: 'Class routine CSV downloaded',
  });
}

// ---------- Official Holidays & Notice Board ----------

export async function saveHolidayEntry(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  holidayId: string | null,
  payload: HolidayEntryPayload
): Promise<void> {
  const id = holidayId || generateCleanId('hol');
  const path = `workspaces/${workspaceId}/holidays/${id}`;
  const start = sanitizeText(payload.startDate, 20);
  const end = sanitizeText(payload.endDate, 20) || start;
  const data = {
    titleBn: sanitizeText(payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    titleEn: sanitizeText(payload.titleEn || payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    startDate: start,
    endDate: end < start ? start : end,
    category: payload.category,
    notes: sanitizeText(payload.notes, 300),
    updatedBy: sanitizeText(actorName, 160),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'holidays', id), data);
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'holiday',
      classId: '',
      studentId: id,
      studentName: data.titleBn,
      summaryBn: `সরকারি/মাদ্রাসা ছুটি ${holidayId ? 'আপডেট' : 'যুক্ত'}: ${data.titleBn} (${data.startDate})`,
      summaryEn: `Holiday ${holidayId ? 'updated' : 'added'}: ${data.titleEn} (${data.startDate})`,
    });
  } catch (error) {
    handleFirestoreError(error, holidayId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteHolidayEntry(
  workspaceId: string,
  holidayId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/holidays/${holidayId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'holidays', holidayId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'holidays',
      locationBn: 'ছুটির তালিকা',
      locationEn: 'Holiday Calendar',
      actionType: 'holiday',
      targetId: holidayId,
      targetLabel: holidayId,
      summaryBn: `তালিকা থেকে একটি ছুটির তথ্য মুছে ফেলা হয়েছে`,
      summaryEn: `Removed a holiday entry`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefault2026Holidays(
  workspaceId: string,
  actorName: string
): Promise<number> {
  const batch = writeBatch(db);
  for (const h of DEFAULT_2026_HOLIDAYS) {
    batch.set(doc(db, 'workspaces', workspaceId, 'holidays', h.id), {
      titleBn: h.titleBn,
      titleEn: h.titleEn,
      startDate: h.startDate,
      endDate: h.endDate,
      category: h.category,
      notes: h.notes,
      updatedBy: sanitizeText(actorName, 160),
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/holidays`);
  }
  return DEFAULT_2026_HOLIDAYS.length;
}

export async function seedDefaultHolidays(
  workspaceId: string,
  actorName: string,
  existingIds: Iterable<string> = [],
  includeYears: ReadonlyArray<2026 | 2027> = [2026, 2027]
): Promise<number> {
  const existingSet = new Set(existingIds);
  const candidates = [
    ...(includeYears.includes(2026) ? DEFAULT_2026_HOLIDAYS : []),
    ...(includeYears.includes(2027) ? DEFAULT_2027_HOLIDAYS : []),
  ].filter((h) => !existingSet.has(h.id));

  if (candidates.length === 0) return 0;

  const safeActor = sanitizeText(actorName, 160) || 'স্টাফ (অফিস)';
  const batch = writeBatch(db);
  for (const h of candidates) {
    batch.set(doc(db, 'workspaces', workspaceId, 'holidays', h.id), {
      titleBn: h.titleBn,
      titleEn: h.titleEn,
      startDate: h.startDate,
      endDate: h.endDate,
      category: h.category,
      notes: h.notes,
      updatedBy: safeActor,
      updatedAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'holidays',
      locationBn: 'ছুটির তালিকা',
      locationEn: 'Holiday Calendar',
      actionType: 'holiday',
      targetLabel: 'Official Holidays',
      summaryBn: `${candidates.length}টি সরকারি ও ইসলামী ছুটি ক্যালেন্ডারে যুক্ত করা হয়েছে`,
      summaryEn: `Added ${candidates.length} official holidays to calendar`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/holidays`);
  }
  return candidates.length;
}

export async function saveNoticeEntry(
  workspaceId: string,
  actorName: string,
  hijriOffsetDays: number,
  noticeId: string | null,
  payload: NoticeEntryPayload
): Promise<void> {
  const id = noticeId || generateCleanId('ntc');
  const path = `workspaces/${workspaceId}/notices/${id}`;
  const cal = getDualCalendarSnapshot(new Date(), hijriOffsetDays);
  const baseData = {
    titleBn: sanitizeText(payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    titleEn: sanitizeText(payload.titleEn || payload.titleBn, FIELD_LIMITS.HOLIDAY_TITLE_MAX),
    bodyBn: sanitizeText(payload.bodyBn, FIELD_LIMITS.NOTICE_BODY_MAX),
    audience: payload.audience,
    dateKey: sanitizeText(payload.dateKey, 20) || cal.dateKey,
    isPinned: Boolean(payload.isPinned),
    postedBy: sanitizeText(actorName, 160),
    updatedAt: serverTimestamp(),
  };

  try {
    if (noticeId) {
      await updateDoc(doc(db, 'workspaces', workspaceId, 'notices', id), baseData);
    } else {
      await setDoc(doc(db, 'workspaces', workspaceId, 'notices', id), {
        ...baseData,
        createdAt: serverTimestamp(),
      });
    }
    await writeDailyLog(workspaceId, actorName, hijriOffsetDays, {
      actionType: 'notice',
      classId: '',
      studentId: id,
      studentName: baseData.titleBn,
      summaryBn: `অফিসিয়াল নোটিশ ${noticeId ? 'আপডেট' : 'প্রকাশিত'}: ${baseData.titleBn}`,
      summaryEn: `Notice ${noticeId ? 'updated' : 'published'}: ${baseData.titleEn}`,
    });
  } catch (error) {
    handleFirestoreError(error, noticeId ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function deleteNoticeEntry(
  workspaceId: string,
  noticeId: string
): Promise<void> {
  const path = `workspaces/${workspaceId}/notices/${noticeId}`;
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'notices', noticeId));
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'notices',
      locationBn: 'নোটিশ বোর্ড',
      locationEn: 'Notice Board',
      actionType: 'notice',
      targetId: noticeId,
      targetLabel: noticeId,
      summaryBn: `নোটিশ বোর্ড থেকে একটি নোটিশ মুছে ফেলা হয়েছে`,
      summaryEn: `Deleted an official notice`,
      scope: 'academic',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---------- Full Workspace Data Backup & Emergency Restore ----------
//
// Backups never contain credential material: PINs, PIN hashes, passwords,
// tokens, and mutable update-source overrides are stripped recursively on
// export AND on parse, so even a pre-Phase-1 backup file cannot reintroduce
// them. Access records (members/guardians/guardianLinks) are restored only
// when the caller explicitly opts in AND the signed-in actor is a verified
// workspace admin (service guard; Firestore Rules enforce the same).

export const BACKUP_STORAGE_KEY = 'annahda_last_backup_at';
export const BACKUP_OVERDUE_DAYS = 7;

export interface FullWorkspaceBackup {
  /** v2 adds guardians/guardianLinks; v1 files remain readable. */
  schemaVersion: 1 | 2;
  exportedAt: string;
  workspaceId: string;
  workspace: Record<string, unknown>;
  classes: Array<Record<string, unknown>>;
  docTypes: Array<Record<string, unknown>>;
  members: Array<Record<string, unknown>>;
  guardians: Array<Record<string, unknown>>;
  guardianLinks: Array<Record<string, unknown>>;
  students: Array<Record<string, unknown>>;
  examSubjects: Array<Record<string, unknown>>;
  examResults: Array<Record<string, unknown>>;
  feePayments: Array<Record<string, unknown>>;
  routines: Array<Record<string, unknown>>;
  holidays: Array<Record<string, unknown>>;
  notices: Array<Record<string, unknown>>;
  dailyLogs: Array<Record<string, unknown>>;
}

export interface RestoreBackupOptions {
  /**
   * Must be explicitly true (from an admin-only UI) to overwrite
   * members/guardians/guardianLinks. Default false: access records in the
   * backup file are ignored.
   */
  restoreAccessRecords?: boolean;
  /** Defaults to the signed-in user's UID for the admin guard. */
  actorUid?: string;
}

function serializeFirestoreValue(val: unknown): unknown {
  if (val === null || val === undefined) return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate?: () => Date }).toDate === 'function') {
    try {
      return (val as { toDate: () => Date }).toDate().toISOString();
    } catch {
      return null;
    }
  }
  if (Array.isArray(val)) return val.map(serializeFirestoreValue);
  if (typeof val === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      out[k] = serializeFirestoreValue(v);
    }
    return out;
  }
  return val;
}

function serializeBackupRecord(value: unknown): Record<string, unknown> {
  return stripCredentialFieldsDeep(
    serializeFirestoreValue(value)
  ) as Record<string, unknown>;
}

export function getLastBackupTimestamp(): string | null {
  try {
    return localStorage.getItem(BACKUP_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function getBackupHealthStatus(studentCount: number): {
  lastBackupAt: string | null;
  daysSinceBackup: number | null;
  isEmergencyDue: boolean;
} {
  const lastBackupAt = getLastBackupTimestamp();
  if (studentCount === 0) {
    return { lastBackupAt, daysSinceBackup: null, isEmergencyDue: false };
  }
  if (!lastBackupAt) {
    return { lastBackupAt: null, daysSinceBackup: null, isEmergencyDue: true };
  }
  const ms = Date.now() - new Date(lastBackupAt).getTime();
  if (!Number.isFinite(ms)) {
    return { lastBackupAt, daysSinceBackup: null, isEmergencyDue: true };
  }
  const daysSinceBackup = Math.max(0, Math.floor(ms / (1000 * 60 * 60 * 24)));
  return {
    lastBackupAt,
    daysSinceBackup,
    isEmergencyDue: daysSinceBackup >= BACKUP_OVERDUE_DAYS,
  };
}

export async function exportFullWorkspaceBackup(data: {
  workspace: Workspace;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  members: WorkspaceMember[];
  guardians?: GuardianProfile[];
  guardianLinks?: GuardianLink[];
  students: StudentAdmission[];
  examSubjects: ExamSubject[];
  examResults: ExamResult[];
  feePayments: FeePayment[];
  routines: RoutineEntry[];
  holidays: HolidayEntry[];
  notices: NoticeEntry[];
  dailyLogs: DailyLog[];
  lang?: LangMode;
  onNotify?: (msg: string) => void;
  /** When set, the backup file is AES-GCM encrypted with this password. */
  password?: string;
}): Promise<string> {
  const nowIso = new Date().toISOString();

  const backup: FullWorkspaceBackup = {
    schemaVersion: 2,
    exportedAt: nowIso,
    workspaceId: data.workspace.id,
    workspace: serializeBackupRecord(data.workspace),
    classes: data.classes.map(serializeBackupRecord),
    docTypes: data.docTypes.map(serializeBackupRecord),
    members: data.members.map(serializeBackupRecord),
    guardians: (data.guardians ?? []).map(serializeBackupRecord),
    guardianLinks: (data.guardianLinks ?? []).map(serializeBackupRecord),
    students: data.students.map(serializeBackupRecord),
    examSubjects: data.examSubjects.map(serializeBackupRecord),
    examResults: data.examResults.map(serializeBackupRecord),
    feePayments: data.feePayments.map(serializeBackupRecord),
    routines: data.routines.map(serializeBackupRecord),
    holidays: data.holidays.map(serializeBackupRecord),
    notices: data.notices.map(serializeBackupRecord),
    dailyLogs: data.dailyLogs.map(serializeBackupRecord),
  };

  const plainJson = JSON.stringify(backup, null, 2);
  const locked = Boolean(data.password);
  const json = locked
    ? await encryptBackupText(plainJson, data.password as string)
    : plainJson;
  const stamp = nowIso.slice(0, 16).replace(/[:T]/g, '-');
  downloadTextFile({
    content: json,
    filename: locked
      ? `annahda-full-backup-locked-${stamp}.json`
      : `annahda-full-backup-${stamp}.json`,
    mimeType: 'application/json',
    lang: data.lang || 'bn',
    onNotify: data.onNotify,
    prependUtf8Bom: false,
    successMessageBn: locked
      ? 'পাসওয়ার্ড-তালা ব্যাকআপ ডাউনলোড হয়েছে — পাসওয়ার্ড মনে রাখুন, হারালে ফাইল খুলবে না'
      : 'সম্পূর্ণ মাদ্রাসা ডেটা ব্যাকআপ (.json) ডাউনলোড সম্পন্ন হয়েছে',
    successMessageEn: 'Full madrasa backup (.json) downloaded',
  });

  try {
    localStorage.setItem(BACKUP_STORAGE_KEY, nowIso);
  } catch {
    // ignore storage errors
  }

  void logWorkspaceActivity(data.workspace.id, {
    moduleKey: 'backup',
    locationBn: 'পূর্ণ ব্যাকআপ ডাউনলোড',
    locationEn: 'Full Workspace Backup',
    actionType: 'backup',
    targetId: data.workspace.id,
    targetLabel: stamp,
    summaryBn: `পূর্ণ মাদ্রাসা ডেটা ব্যাকআপ ডাউনলোড করা হয়েছে (${data.students.length} শিক্ষার্থী)`,
    summaryEn: `Downloaded full workspace JSON backup (${data.students.length} students)`,
    scope: 'system',
  });

  return nowIso;
}

export function parseFullWorkspaceBackup(jsonText: string): FullWorkspaceBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('ফাইলটি সঠিক JSON ব্যাকআপ ফরম্যাটে নেই।');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new Error('ব্যাকআপ ফাইলের গঠন সঠিক নয়।');
  }
  const obj = sanitizePlainRecord(raw);
  if (!Array.isArray(obj.students) || !Array.isArray(obj.classes)) {
    throw new Error('এই ফাইলে শ্রেণি বা শিক্ষার্থীর ব্যাকআপ ডেটা পাওয়া যায়নি।');
  }
  const cleanArray = (arr: unknown): Array<Record<string, unknown>> =>
    Array.isArray(arr)
      ? arr
          .slice(0, 2000)
          .map(
            (item) =>
              stripCredentialFieldsDeep(
                sanitizePlainRecord(item)
              ) as Record<string, unknown>
          )
      : [];

  return {
    schemaVersion: obj.schemaVersion === 2 ? 2 : 1,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt.slice(0, 64) : new Date().toISOString(),
    workspaceId: typeof obj.workspaceId === 'string' ? obj.workspaceId.slice(0, 128) : DEFAULT_WORKSPACE_ID,
    workspace: stripCredentialFieldsDeep(
      sanitizePlainRecord(obj.workspace)
    ) as Record<string, unknown>,
    classes: cleanArray(obj.classes),
    docTypes: cleanArray(obj.docTypes),
    members: cleanArray(obj.members),
    guardians: cleanArray(obj.guardians),
    guardianLinks: cleanArray(obj.guardianLinks),
    students: cleanArray(obj.students),
    examSubjects: cleanArray(obj.examSubjects),
    examResults: cleanArray(obj.examResults),
    feePayments: cleanArray(obj.feePayments),
    routines: cleanArray(obj.routines),
    holidays: cleanArray(obj.holidays),
    notices: cleanArray(obj.notices),
    dailyLogs: cleanArray(obj.dailyLogs),
  };
}

export async function restoreFullWorkspaceBackup(
  workspaceId: string,
  actorName: string,
  backup: FullWorkspaceBackup,
  existingIds: {
    students: Set<string>;
    feePayments: Set<string>;
    notices: Set<string>;
    dailyLogs: Set<string>;
  },
  options?: RestoreBackupOptions
): Promise<number> {
  const restoreAccessRecords = options?.restoreAccessRecords === true;
  if (restoreAccessRecords) {
    // Fail before any write when a non-admin path tries to overwrite
    // access records; the UI must also gate this behind admin-only screens.
    await requireWorkspaceAdmin(workspaceId, options?.actorUid);
  }

  let restoredCount = 0;

  try {
    // 1. Restore workspace profile settings safely (strictly allowlisted;
    //    owner/staff/credential fields are never restored from a file)
    const ws = sanitizePlainRecord(backup.workspace);
    const wsUpdate: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (typeof ws.madrasaNameBn === 'string' && ws.madrasaNameBn.trim()) {
      wsUpdate.madrasaNameBn = sanitizeText(ws.madrasaNameBn, FIELD_LIMITS.MADRASA_NAME_MAX);
    }
    if (typeof ws.madrasaNameEn === 'string' && ws.madrasaNameEn.trim()) {
      wsUpdate.madrasaNameEn = sanitizeText(ws.madrasaNameEn, FIELD_LIMITS.MADRASA_NAME_MAX);
    }
    if (typeof ws.academicYear === 'string' && ws.academicYear.trim()) {
      wsUpdate.academicYear = sanitizeText(ws.academicYear, FIELD_LIMITS.ACADEMIC_YEAR_MAX);
    }
    if (typeof ws.hijriOffsetDays === 'number' && Number.isFinite(ws.hijriOffsetDays)) {
      wsUpdate.hijriOffsetDays = Math.max(-2, Math.min(2, Math.round(ws.hijriOffsetDays)));
    }
    await updateDoc(doc(db, 'workspaces', workspaceId), wsUpdate);

    // 2. Collect schema-validated writes (structural classes/documentTypes written first)
    type Op = {
      refPath: [string, string];
      mode: 'set' | 'update';
      merge?: boolean;
      data: Record<string, unknown>;
    };
    const priorityOps: Op[] = [];
    const ops: Op[] = [];
    const cleanActor = sanitizeText(actorName, 128) || 'office';
    const actorUid = sanitizeText(options?.actorUid || auth.currentUser?.uid || '', 128);

    const cleanDocId = (rawId: unknown, prefix: string): string => {
      const s = String(rawId || '').replace(/[^a-zA-Z0-9_\-]/g, '').slice(0, 128);
      return s || generateCleanId(prefix);
    };

    for (const item of backup.classes) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'cls');
      priorityOps.push({
        refPath: ['classes', id],
        mode: 'set',
        data: { ...sanitizeBackupClass(rec), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.docTypes) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'doc');
      priorityOps.push({
        refPath: ['documentTypes', id],
        mode: 'set',
        data: { ...sanitizeBackupDocType(rec), updatedAt: serverTimestamp() },
      });
    }

    if (restoreAccessRecords) {
      // Existing access docs are read first so createdAt can be preserved
      // on update and stamped on create, matching the stored schema.
      const existingCreatedAt = async (
        collectionName: string,
        id: string
      ): Promise<unknown> => {
        const snap = await getDoc(
          doc(db, 'workspaces', workspaceId, collectionName, id)
        );
        if (!snap.exists()) return serverTimestamp();
        const data = snap.data() as Record<string, unknown>;
        return data.createdAt ?? serverTimestamp();
      };

      // Members: only UID-keyed records are restored. Legacy email-keyed
      // records (no explicit uid field) are skipped — they must go through
      // migrateLegacyEmailMemberToUid, not a backup overwrite.
      for (const item of backup.members) {
        const rec = sanitizePlainRecord(item);
        const uid = typeof rec.uid === 'string' ? rec.uid.trim().slice(0, 128) : '';
        if (!uid) continue;
        const member = sanitizeMemberRecord(uid, rec);
        if (!member.email.includes('@')) continue;
        ops.push({
          refPath: ['members', uid],
          mode: 'set',
          data: {
            uid: member.uid,
            email: member.email,
            displayName: member.displayName,
            role: member.role,
            assignedClassIds: member.assignedClassIds,
            status: member.status,
            createdAt: await existingCreatedAt('members', uid),
            updatedAt: serverTimestamp(),
          },
        });
      }

      for (const item of backup.guardians ?? []) {
        const rec = sanitizePlainRecord(item);
        const uid = typeof rec.uid === 'string' ? rec.uid.trim().slice(0, 128) : '';
        if (!uid) continue;
        const profile = sanitizeGuardianProfileRecord(uid, rec);
        if (profile.phone.replace(/\D/g, '').length < 6) continue;
        ops.push({
          refPath: ['guardians', uid],
          mode: 'set',
          data: {
            uid: profile.uid,
            email: profile.email,
            displayName: profile.displayName,
            phone: profile.phone,
            status: profile.status,
            createdAt: await existingCreatedAt('guardians', uid),
            updatedAt: serverTimestamp(),
          },
        });
      }

      for (const item of backup.guardianLinks ?? []) {
        const rec = sanitizePlainRecord(item);
        const link = sanitizeGuardianLinkRecord(
          typeof rec.id === 'string' ? rec.id : '',
          rec
        );
        if (!link.guardianUid || !link.studentId) continue;
        const linkId = guardianLinkId(link.guardianUid, link.studentId);
        const approved = link.status === 'approved';
        ops.push({
          refPath: ['guardianLinks', linkId],
          mode: 'set',
          data: {
            guardianUid: link.guardianUid,
            studentId: link.studentId,
            relation: link.relation || 'অভিভাবক',
            status: link.status,
            // Approval stamp must be non-null exactly when approved; the
            // restoring admin becomes the approver of record.
            approvedBy: approved ? link.approvedBy || actorUid || null : null,
            approvedAt: approved ? serverTimestamp() : null,
            createdAt: await existingCreatedAt('guardianLinks', linkId),
            updatedAt: serverTimestamp(),
          },
        });
      }
    }

    for (const item of backup.students) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'stu');
      const cleanStu = sanitizeBackupStudent(rec, cleanActor);
      if (existingIds.students.has(id)) {
        const { createdBy: _cb, ...updateFields } = cleanStu;
        void _cb;
        ops.push({
          refPath: ['students', id],
          mode: 'update',
          data: { ...updateFields, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          refPath: ['students', id],
          mode: 'set',
          data: {
            ...cleanStu,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          },
        });
      }
      ops.push({
        refPath: ['studentDirectory', id],
        mode: 'set',
        data: studentDirectoryWriteData({
          id,
          admissionNo: String(cleanStu.admissionNo || ''),
          classRoll:
            typeof cleanStu.classRoll === 'number' ? cleanStu.classRoll : undefined,
          studentType:
            cleanStu.studentType === 'existing' ? 'existing' : 'new',
          nameBn: String(cleanStu.nameBn || ''),
          nameEn: String(cleanStu.nameEn || ''),
          classId: String(cleanStu.classId || ''),
          section: String(cleanStu.section || ''),
          admissionDate: String(cleanStu.admissionDate || ''),
          submittedDocIds: Array.isArray(cleanStu.submittedDocIds)
            ? cleanStu.submittedDocIds.filter(
                (value): value is string => typeof value === 'string'
              )
            : [],
          docStatus:
            cleanStu.docStatus === 'complete' || cleanStu.docStatus === 'partial'
              ? cleanStu.docStatus
              : 'pending',
          academicYear: String(cleanStu.academicYear || ''),
          enrollmentStatus: cleanStu.enrollmentStatus,
          currentEnrollmentId: String(cleanStu.currentEnrollmentId || ''),
          updatedAt: null,
        }),
      });
    }

    for (const item of backup.examSubjects) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'subj');
      ops.push({
        refPath: ['examSubjects', id],
        mode: 'set',
        data: { ...sanitizeBackupSubject(rec), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.examResults) {
      const rec = sanitizePlainRecord(item);
      const cleanRes = sanitizeBackupResult(rec, cleanActor);
      if (!cleanRes.studentId || !cleanRes.classId) continue;
      // Deterministic term-scoped id: restoring an old backup can never
      // overwrite a different term's result for the same student/year.
      const id = examResultId(cleanRes.examYear, cleanRes.term, cleanRes.studentId);
      ops.push({
        refPath: ['examResults', id],
        mode: 'set',
        data: {
          ...cleanRes,
          publishedAt: cleanRes.published ? serverTimestamp() : null,
          updatedAt: serverTimestamp(),
        },
      });
    }

    for (const item of backup.feePayments) {
      const rec = sanitizePlainRecord(item);
      const cleanPay = sanitizeBackupFeePayment(rec, cleanActor);
      if (!cleanPay.studentId || !cleanPay.classId) continue;
      const id = cleanDocId(rec.id, 'pay');
      if (existingIds.feePayments.has(id)) {
        // Immutable ledger: an existing receipt is never overwritten by restore.
        continue;
      } else {
        ops.push({
          refPath: ['feePayments', id],
          mode: 'set',
          data: { ...cleanPay, receivedByUid: auth.currentUser?.uid || '', idempotencyKey: 'restore', createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        });
      }
    }

    for (const item of backup.routines) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'rtn');
      ops.push({
        refPath: ['routines', id],
        mode: 'set',
        data: { ...sanitizeBackupRoutine(rec, cleanActor), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.holidays) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'hol');
      ops.push({
        refPath: ['holidays', id],
        mode: 'set',
        data: { ...sanitizeBackupHoliday(rec, cleanActor), updatedAt: serverTimestamp() },
      });
    }

    for (const item of backup.notices) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'ntc');
      const cleanNotice = sanitizeBackupNotice(rec, cleanActor);
      if (existingIds.notices.has(id)) {
        ops.push({
          refPath: ['notices', id],
          mode: 'update',
          data: { ...cleanNotice, updatedAt: serverTimestamp() },
        });
      } else {
        ops.push({
          refPath: ['notices', id],
          mode: 'set',
          data: { ...cleanNotice, createdAt: serverTimestamp(), updatedAt: serverTimestamp() },
        });
      }
    }

    for (const item of backup.dailyLogs) {
      const rec = sanitizePlainRecord(item);
      const id = cleanDocId(rec.id, 'log');
      if (existingIds.dailyLogs.has(id)) continue;
      const logActorUid =
        typeof rec.actorUid === 'string'
          ? sanitizeText(rec.actorUid, 128)
          : actorUid;
      ops.push({
        refPath: ['dailyLogs', id],
        mode: 'set',
        data: {
          ...sanitizeBackupDailyLog(rec, cleanActor),
          ...(logActorUid ? { actorUid: logActorUid } : {}),
          createdAt: serverTimestamp(),
        },
      });
    }

    const commitOps = async (queue: Op[]) => {
      const CHUNK = 300;
      for (let i = 0; i < queue.length; i += CHUNK) {
        const slice = queue.slice(i, i + CHUNK);
        const batch = writeBatch(db);
        for (const op of slice) {
          const ref = doc(db, 'workspaces', workspaceId, op.refPath[0], op.refPath[1]);
          if (op.mode === 'update') {
            batch.update(ref, op.data);
          } else if (op.merge) {
            batch.set(ref, op.data, { merge: true });
          } else {
            batch.set(ref, op.data);
          }
          restoredCount += 1;
        }
        await batch.commit();
      }
    };

    await commitOps(priorityOps);
    await commitOps(ops);

    try {
      localStorage.setItem(BACKUP_STORAGE_KEY, new Date().toISOString());
    } catch {
      // ignore
    }
    void logWorkspaceActivity(workspaceId, {
      moduleKey: 'backup',
      locationBn: 'ব্যাকআপ পুনরুদ্ধার (Restore)',
      locationEn: 'Workspace Backup Restore',
      actionType: 'backup',
      targetId: workspaceId,
      targetLabel: String(restoredCount),
      summaryBn: `ব্যাকআপ ফাইল থেকে মোট ${restoredCount}টি রেকর্ড পুনরুদ্ধার করা হয়েছে`,
      summaryEn: `Restored ${restoredCount} records from backup file`,
      scope: 'system',
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `workspaces/${workspaceId}/restore`);
  }

  return restoredCount;
}

export function isIncompleteStudentRecord(s: StudentAdmission): boolean {
  const cleanPhone = toLatinDigits(s.guardianPhone || '').replace(/\D/g, '');
  const validPhone = cleanPhone.length >= 10 && cleanPhone !== '01700000000';
  return (
    !(s.nameBn || '').trim() ||
    !(s.fatherName || '').trim() ||
    !(s.motherName || '').trim() ||
    !(s.guardianName || '').trim() ||
    !validPhone ||
    !(s.address || '').trim()
  );
}
