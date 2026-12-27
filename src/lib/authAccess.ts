/**
 * Pure access-model helpers shared by workspaceService and the UI.
 *
 * Nothing here talks to Firebase: records in, sanitized records / resolved
 * access out. That keeps the authorization decisions unit-testable and
 * lets the UI compute access from Firestore snapshots it already holds.
 *
 * Security invariants:
 * - Identity is the Firebase Auth UID. Email is a display/migration aid.
 * - Credential fields (PINs, PIN hashes, passwords, tokens, mutable
 *   update-source overrides) are stripped from every record read, so they
 *   can never reach UI state, localStorage caches, or backup exports.
 * - Staff membership (members/{uid}) is checked before guardian links.
 */

import type { Timestamp } from 'firebase/firestore';
import type {
  AccessProfile,
  AccessRequestStatus,
  GuardianLink,
  GuardianLinkStatus,
  GuardianProfile,
  GuardianStatus,
  MemberInvite,
  MemberInviteStatus,
  MemberStatus,
  StaffAccessRequest,
  StaffRole,
  StudentAdmission,
  EnrollmentStatus,
  StudentDirectoryEntry,
  Workspace,
  WorkspaceMember,
} from '../types/madrasa';

/** Student name entry scope (user rule 2026-12-20): admin, accountant
 * (moderator), subject teacher and class teacher may enter students in any
 * class; guardian/general none. */
export function canEnterStudentClass(
  role: string | null | undefined,
  _assignedClassIds: string[] | null | undefined,
  _classId: string
): boolean {
  return (
    role === 'admin' ||
    role === 'head_teacher' ||
    role === 'moderator' ||
    role === 'teacher' ||
    role === 'class_teacher'
  );
}

/** Field names that must never enter the client model or a backup file. */
export const CREDENTIAL_FIELD_NAMES = [
  'staffPin',
  'adminPin',
  'staffPinHash',
  'adminPinHash',
  'accessPin',
  'accessPinHash',
  'pin',
  'pinHash',
  'password',
  'passwordHash',
  'credential',
  'credentials',
  'secret',
  'token',
  'refreshToken',
  'accessToken',
  'githubRepo',
] as const;

const CREDENTIAL_FIELD_SET = new Set<string>(CREDENTIAL_FIELD_NAMES);

/** Returns a shallow copy without any credential/legacy-security fields. */
export function stripCredentialFields<T extends Record<string, unknown>>(
  record: T
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (!CREDENTIAL_FIELD_SET.has(key)) out[key] = value;
  }
  return out;
}

/** Recursively strips credential fields from plain backup-shaped data. */
export function stripCredentialFieldsDeep(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stripCredentialFieldsDeep);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      if (!CREDENTIAL_FIELD_SET.has(key)) {
        out[key] = stripCredentialFieldsDeep(entry);
      }
    }
    return out;
  }
  return value;
}

export function normalizeEmail(email: string): string {
  return (email || '').trim().toLowerCase().slice(0, 160);
}

/**
 * Email to match member records against. A Google account created via an
 * access-token credential can have user.email empty while providerData
 * still carries the Google email — the claim silently returned null on
 * the empty email (live failure 2026-12-20), so fall back to the
 * provider email. Rules still verify the token email server-side.
 */
export function effectiveAuthEmail(user: {
  email?: string | null;
  providerData?: Array<{ providerId?: string; email?: string | null }> | null;
}): string {
  const direct = normalizeEmail(user.email || '');
  if (direct) return direct;
  for (const prov of user.providerData || []) {
    const email = normalizeEmail(prov.email || '');
    if (email) return email;
  }
  return '';
}

/** Verified email from Google userinfo JSON; unverified is never trusted. */
export function userinfoVerifiedEmail(raw: unknown): string {
  const r = asRecord(raw);
  if (r.email_verified !== true) return '';
  return normalizeEmail(asString(r.email, 160));
}

/**
 * Email for member-claim matching, from every place Firebase may keep
 * it. Live failure 2026-12-20 (v1.0.76): the Google Auth account was
 * first created through an access-token-only credential, so user.email
 * AND providerData email are both empty ("no-email (unknown)" on the
 * permission screen). The ID token claims are the same source Firestore
 * Rules verify, so a verified claim email is authoritative here too.
 * An unverified claim email is not trusted for matching.
 */
export async function resolveAuthEmail(user: {
  email?: string | null;
  providerData?: Array<{ providerId?: string; email?: string | null }> | null;
  reload?: () => Promise<void>;
  getIdTokenResult?: (
    forceRefresh?: boolean
  ) => Promise<{ claims: Record<string, unknown> }>;
}): Promise<string> {
  const direct = effectiveAuthEmail(user);
  if (direct) return direct;
  try {
    await user.reload?.();
  } catch {
    // Keep going: token claims may still carry the email.
  }
  const afterReload = effectiveAuthEmail(user);
  if (afterReload) return afterReload;
  try {
    const result = await user.getIdTokenResult?.(true);
    const claims = result?.claims || {};
    if (claims.email_verified === true) {
      return normalizeEmail(asString(claims.email, 160));
    }
  } catch {
    // No token email either; caller reports no-email.
  }
  return '';
}

/**
 * True when the Google account still needs its email repaired: either
 * no email at all, or an email whose verified flag is false. The
 * second shape is the 2026-12-20 "source-select" lockout: the screen
 * showed the email, but Firestore Rules require token
 * email_verified=true to read the same-email source record, so every
 * source read was denied and no candidate could be selected.
 */
export function googleEmailRepairNeeded(user: {
  email?: string | null;
  emailVerified?: boolean;
  providerData?: Array<{ providerId?: string; email?: string | null }> | null;
}): boolean {
  return !effectiveAuthEmail(user) || user.emailVerified !== true;
}

/**
 * Verified state from the ID token claims Rules check, falling back
 * to the client flag. The client flag can be stale-false after a
 * Google credential upgrade while the token already says verified.
 */
export async function authEmailVerified(user: {
  emailVerified?: boolean;
  getIdTokenResult?: (
    forceRefresh?: boolean
  ) => Promise<{ claims: Record<string, unknown> }>;
}): Promise<boolean> {
  if (user.emailVerified === true) return true;
  try {
    const result = await user.getIdTokenResult?.(true);
    return result?.claims?.email_verified === true;
  } catch {
    return false;
  }
}

/**
 * Diagnostic that must ALWAYS be shown on the permission screen when
 * access resolves to none — silent claim failure (no stage/code on
 * screen) hid the 2026-12-20 Google lockout. Returns the claim error,
 * the repair stage diagnostic, or an explicit not-run/no-result marker.
 */
export function claimFailureDiagnostic(input: {
  repairAttempted: boolean;
  repairDiagnostic?: string | null;
  claimError?: string | null;
}): string {
  if (input.claimError) return input.claimError;
  if (input.repairDiagnostic) return input.repairDiagnostic;
  return input.repairAttempted
    ? 'claim-no-result (unknown)'
    : 'claim-not-run (unknown)';
}

/**
 * Legacy email-derived document id. Used ONLY for memberInvites documents
 * and for locating pre-Phase-1 email-keyed member records during
 * migration — never as a members/{uid} document id.
 */
export function memberInviteId(email: string): string {
  // The invite document id is the normalized email itself so Firestore
  // Rules can locate the invite from the verified token email when a
  // member record is claimed. Email addresses contain no '/'.
  return normalizeEmail(email).slice(0, 160);
}

export function emailToInviteId(email: string): string {
  return normalizeEmail(email)
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 128);
}

/** Deterministic guardian-link document id: `${guardianUid}_${studentId}`. */
export function guardianLinkId(guardianUid: string, studentId: string): string {
  return `${guardianUid}_${studentId}`;
}

function asRecord(raw: unknown): Record<string, unknown> {
  return raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as Record<string, unknown>)
    : {};
}

function asString(value: unknown, maxLength: number, fallback = ''): string {
  return typeof value === 'string' ? value.slice(0, maxLength) : fallback;
}

function asStringArray(value: unknown, maxItems = 20, maxLength = 128): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is string => typeof item === 'string')
    .map((item) => item.slice(0, maxLength))
    .slice(0, maxItems);
}

function asTimestamp(value: unknown): Timestamp | null {
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof (value as { toDate?: unknown }).toDate === 'function'
  ) {
    return value as Timestamp;
  }
  return null;
}

function asStaffRole(value: unknown): StaffRole {
  const role = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return role === 'admin' ||
    role === 'head_teacher' ||
    role === 'moderator' ||
    role === 'class_teacher'
    ? role
    : 'teacher';
}

/** Stored role if it names a real staff role (any case), else null. */
export function validStoredRole(value: unknown): StaffRole | null {
  const role = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return role === 'admin' ||
    role === 'head_teacher' ||
    role === 'moderator' ||
    role === 'class_teacher' ||
    role === 'teacher'
    ? role
    : null;
}

/** Only an explicit suspended status blocks; legacy pending/missing
 * statuses are malformed-active, matching the UI sanitizer. */
export function isSuspendedStatus(value: unknown): boolean {
  return typeof value === 'string' && value.trim().toLowerCase() === 'suspended';
}

/**
 * True when a raw member record belongs to the verified email: either
 * its email field matches (any case), or it has no email field and its
 * document id is the pre-Phase-1 email-keyed form of that email.
 */
export function recordMatchesEmail(
  recordId: string,
  raw: unknown,
  email: string
): boolean {
  const normalized = normalizeEmail(email);
  if (!normalized) return false;
  const r = asRecord(raw);
  const stored = normalizeEmail(asString(r.email, 160));
  if (stored) return stored === normalized;
  return recordId === normalized || recordId === emailToInviteId(normalized);
}

/** Roles that carry assigned classes (class teacher + subject teacher). */
export function roleHasAssignedClasses(role: StaffRole): boolean {
  return role === 'teacher' || role === 'class_teacher';
}

function asMemberStatus(value: unknown): MemberStatus {
  return isSuspendedStatus(value) ? 'suspended' : 'active';
}

function asGuardianStatus(value: unknown): GuardianStatus {
  return value === 'suspended' ? 'suspended' : 'active';
}

function asGuardianLinkStatus(value: unknown): GuardianLinkStatus {
  return value === 'approved' || value === 'revoked' ? value : 'pending';
}

/** Sanitizes a raw workspace document into the client Workspace model. */
export function sanitizeWorkspaceRecord(id: string, raw: unknown): Workspace {
  const r = stripCredentialFields(asRecord(raw));
  return {
    id,
    madrasaNameBn: asString(r.madrasaNameBn, 160, 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা'),
    madrasaNameEn: asString(r.madrasaNameEn, 160, 'An-Nahda Global Model Madrasa'),
    academicYear: asString(r.academicYear, 20, String(new Date().getFullYear())),
    hijriOffsetDays:
      typeof r.hijriOffsetDays === 'number' && Number.isFinite(r.hijriOffsetDays)
        ? Math.max(-2, Math.min(2, Math.round(r.hijriOffsetDays)))
        : 0,
    ownerId: asString(r.ownerId, 128),
    ownerEmail: normalizeEmail(asString(r.ownerEmail, 160)),
    staffEmails: asStringArray(r.staffEmails, 20, 160).map(normalizeEmail),
    createdAt: asTimestamp(r.createdAt),
    updatedAt: asTimestamp(r.updatedAt),
  };
}

/**
 * Sanitizes a raw member document. `uid` falls back to the document id so
 * legacy email-keyed records remain visible to the admin migration UI,
 * while new records always carry uid === id.
 */
export function sanitizeMemberRecord(id: string, raw: unknown): WorkspaceMember {
  const r = stripCredentialFields(asRecord(raw));
  const role = asStaffRole(r.role);
  return {
    id,
    uid: asString(r.uid, 128) || id,
    email: normalizeEmail(asString(r.email, 160)),
    displayName: asString(r.displayName, 120),
    role,
    assignedClassIds: roleHasAssignedClasses(role) ? asStringArray(r.assignedClassIds) : [],
    status: asMemberStatus(r.status),
    createdAt: asTimestamp(r.createdAt),
    updatedAt: asTimestamp(r.updatedAt),
  };
}

export interface OwnMemberRepairPlan {
  role: StaffRole;
  status: MemberStatus;
  assignedClassIds: string[];
  displayName: string;
  /** True when the stored document differs from a valid member record. */
  needsWrite: boolean;
}

const VALID_MEMBER_KEYS = [
  'uid', 'email', 'displayName', 'role', 'assignedClassIds',
  'status', 'createdAt', 'updatedAt',
  'claimedFromUid', 'claimedFromWorkspaceId',
];

const REQUIRED_MEMBER_KEYS = [
  'uid', 'email', 'displayName', 'role', 'assignedClassIds',
  'status', 'createdAt', 'updatedAt',
];

/**
 * Plans a self-repair of the signed-in user's own member document.
 * Hand-created records may miss uid/status/createdAt or carry extra
 * fields: the UI sanitizer defaults those to active, while Firestore
 * Rules used to reject the same record, so the panel showed Admin but
 * saving failed. Repair never changes a valid role, never reactivates
 * a suspended member, and only runs when the record's email exactly
 * matches the verified sign-in email (checked by the caller + Rules).
 */
export function ownMemberRepairPlan(
  raw: unknown,
  input: { uid: string; email: string; displayName?: string | null; recordId?: string }
): OwnMemberRepairPlan | null {
  const r = asRecord(raw);
  const email = normalizeEmail(input.email);
  if (!email || !recordMatchesEmail(input.recordId || '', raw, email)) return null;
  const storedRole = validStoredRole(r.role);
  const roleValid = storedRole !== null && r.role === storedRole;
  const role = storedRole || asStaffRole(r.role);
  const status: MemberStatus = isSuspendedStatus(r.status) ? 'suspended' : 'active';
  // Keep the stored assignment verbatim: Rules require it unchanged.
  const assignedClassIds = asStringArray(r.assignedClassIds);
  const displayName =
    asString(r.displayName, 120) ||
    (input.displayName || '').trim().slice(0, 120) ||
    email.split('@')[0];
  const keys = Object.keys(r);
  const needsWrite =
    status !== 'suspended' &&
    (r.uid !== input.uid ||
      r.email !== email ||
      r.status !== 'active' ||
      !roleValid ||
      !Array.isArray(r.assignedClassIds) ||
      typeof r.displayName !== 'string' ||
      !asTimestamp(r.createdAt) ||
      REQUIRED_MEMBER_KEYS.some((k) => !(k in r)) ||
      keys.some((k) => !VALID_MEMBER_KEYS.includes(k)));
  return { role, status, assignedClassIds, displayName, needsWrite };
}

/** True when a member record is a pre-Phase-1 email-keyed document. */
export function isLegacyEmailMemberRecord(member: WorkspaceMember): boolean {
  return member.id !== member.uid || member.id === emailToInviteId(member.email);
}

export interface EmailClaimSource {
  workspaceId: string;
  sourceUid: string;
  role: StaffRole;
  assignedClassIds: string[];
  displayName: string;
}

/**
 * Picks the existing member record a verified-email identity may claim
 * when Google sign-in arrives under a DIFFERENT Auth UID than the
 * email/password account the record was created for (the 804/806 admin
 * case). Rules re-verify the named source document, so this only
 * chooses; it never grants. Safety: exact verified-email match only
 * (email field any case, or email-keyed document id when the field is
 * missing), the source must be non-suspended with a valid stored role
 * (any case; legacy pending/missing status is malformed-active), and
 * if ANY other same-email record is suspended the claim is blocked
 * entirely (a suspended staff member cannot re-enter through another
 * identity). A stale record under the caller's own UID never blocks:
 * it is the claim target, not a source. Among claimable sources a
 * UID-keyed record is preferred over an email-keyed duplicate, then
 * caller order (own workspace first).
 */
export function selectEmailClaimSource(
  candidates: Array<{ workspaceId: string; id: string; raw: unknown }>,
  input: { uid: string; email: string; displayName?: string | null }
): EmailClaimSource | null {
  const email = normalizeEmail(input.email);
  if (!email) return null;
  const claimable: Array<{ source: EmailClaimSource; emailKeyed: boolean }> = [];
  for (const cand of candidates) {
    if (cand.id === input.uid) continue;
    if (!recordMatchesEmail(cand.id, cand.raw, email)) continue;
    const r = asRecord(cand.raw);
    if (isSuspendedStatus(r.status)) return null;
    if (!validStoredRole(r.role)) continue;
    const plan = ownMemberRepairPlan(cand.raw, {
      uid: input.uid,
      email,
      displayName: input.displayName,
      recordId: cand.id,
    });
    if (!plan || plan.status !== 'active') continue;
    claimable.push({
      emailKeyed: cand.id === email || cand.id === emailToInviteId(email),
      source: {
        workspaceId: cand.workspaceId,
        sourceUid: cand.id,
        role: plan.role,
        assignedClassIds: plan.assignedClassIds,
        displayName: plan.displayName,
      },
    });
  }
  claimable.sort((a, b) => Number(a.emailKeyed) - Number(b.emailKeyed));
  return claimable[0]?.source || null;
}

export function sanitizeMemberInviteRecord(id: string, raw: unknown): MemberInvite {
  const r = stripCredentialFields(asRecord(raw));
  const role = asStaffRole(r.role);
  const status: MemberInviteStatus =
    r.status === 'claimed' || r.status === 'revoked' ? r.status : 'pending';
  return {
    id,
    email: normalizeEmail(asString(r.email, 160)),
    displayName: asString(r.displayName, 120),
    role,
    assignedClassIds: roleHasAssignedClasses(role) ? asStringArray(r.assignedClassIds) : [],
    status,
    invitedByUid: asString(r.invitedByUid, 128),
    claimedByUid: asString(r.claimedByUid, 128) || undefined,
    claimedAt: asTimestamp(r.claimedAt),
    createdAt: asTimestamp(r.createdAt),
    updatedAt: asTimestamp(r.updatedAt),
  };
}

export function sanitizeAccessRequestRecord(
  id: string,
  raw: unknown
): StaffAccessRequest {
  const r = stripCredentialFields(asRecord(raw));
  const status: AccessRequestStatus =
    r.status === 'approved' || r.status === 'rejected' ? r.status : 'pending';
  return {
    id,
    uid: asString(r.uid, 128) || id,
    email: normalizeEmail(asString(r.email, 160)),
    displayName: asString(r.displayName, 120),
    requestedRole: asStaffRole(r.requestedRole),
    note: asString(r.note, 200) || undefined,
    status,
    reviewedByUid: asString(r.reviewedByUid, 128) || null,
    reviewedAt: asTimestamp(r.reviewedAt),
    createdAt: asTimestamp(r.createdAt),
    updatedAt: asTimestamp(r.updatedAt),
  };
}

export function sanitizeGuardianProfileRecord(
  id: string,
  raw: unknown
): GuardianProfile {
  const r = stripCredentialFields(asRecord(raw));
  return {
    id,
    uid: asString(r.uid, 128) || id,
    email: normalizeEmail(asString(r.email, 160)),
    displayName: asString(r.displayName, 120),
    phone: asString(r.phone, 25),
    status: asGuardianStatus(r.status),
    createdAt: asTimestamp(r.createdAt),
    updatedAt: asTimestamp(r.updatedAt),
  };
}

export function sanitizeGuardianLinkRecord(
  id: string,
  raw: unknown
): GuardianLink {
  const r = stripCredentialFields(asRecord(raw));
  return {
    id,
    guardianUid: asString(r.guardianUid, 128),
    studentId: asString(r.studentId, 128),
    relation: asString(r.relation, 60),
    status: asGuardianLinkStatus(r.status),
    // Stored field is approvedBy; approvedByUid is read for older backups.
    approvedBy: asString(r.approvedBy, 128) || asString(r.approvedByUid, 128) || null,
    approvedAt: asTimestamp(r.approvedAt),
    createdAt: asTimestamp(r.createdAt),
    updatedAt: asTimestamp(r.updatedAt),
  };
}

export interface AccessResolutionInput {
  uid: string;
  email?: string | null;
  displayName?: string | null;
  member: WorkspaceMember | null;
  guardian: GuardianProfile | null;
  guardianLinks: GuardianLink[];
}

/**
 * Resolves access from already-loaded records. Staff first: an active
 * member record decides the role; a pending/suspended member record
 * blocks fall-through to guardian access for the same UID. Without a
 * member record, approved guardian links (and a non-suspended guardian
 * profile, when one exists) grant guardian access to linked students.
 */
export function resolveAccessFromRecords(
  input: AccessResolutionInput
): AccessProfile {
  const uid = input.uid;
  const email = normalizeEmail(input.email || input.member?.email || input.guardian?.email || '');
  const displayName =
    (input.displayName || '').trim() ||
    input.member?.displayName ||
    input.guardian?.displayName ||
    '';
  const links = input.guardianLinks.filter((link) => link.guardianUid === uid);
  const approvedLinks = links.filter((link) => link.status === 'approved');

  const base = {
    uid,
    email,
    displayName,
    member: input.member,
    guardian: input.guardian,
    guardianLinks: links,
    studentIds: [] as string[],
    assignedClassIds: [] as string[],
    isAdmin: false,
    isStaff: false,
    isGuardian: false,
  };

  if (input.member) {
    if (input.member.status === 'suspended') {
      return {
        ...base,
        kind: 'none',
        portalRole: 'viewer',
        status: 'suspended',
        reason: 'member_suspended',
      };
    }
    const { role, assignedClassIds } = input.member;
    return {
      ...base,
      kind: role,
      portalRole:
        role === 'admin'
          ? 'admin'
          : role === 'head_teacher'
            ? 'head_teacher'
            : role === 'moderator'
              ? 'moderator'
              : role === 'class_teacher'
                ? 'class_teacher'
                : 'subject_teacher',
      status: 'active',
      assignedClassIds: roleHasAssignedClasses(role) ? [...assignedClassIds] : [],
      isAdmin: role === 'admin',
      isStaff: true,
    };
  }

  if (input.guardian?.status === 'suspended') {
    return {
      ...base,
      kind: 'none',
      portalRole: 'viewer',
      status: 'suspended',
      reason: 'guardian_suspended',
    };
  }

  if (approvedLinks.length > 0) {
    return {
      ...base,
      kind: 'guardian',
      portalRole: 'guardian',
      status: 'active',
      studentIds: Array.from(new Set(approvedLinks.map((link) => link.studentId))),
      isGuardian: true,
    };
  }

  if (links.some((link) => link.status === 'pending')) {
    return {
      ...base,
      kind: 'none',
      portalRole: 'viewer',
      status: 'pending',
      reason: 'guardian_link_pending',
    };
  }
  if (links.some((link) => link.status === 'revoked')) {
    return {
      ...base,
      kind: 'none',
      portalRole: 'viewer',
      status: 'none',
      reason: 'guardian_link_revoked',
    };
  }

  return {
    ...base,
    kind: 'none',
    portalRole: 'viewer',
    status: 'none',
    reason: 'no_member_or_guardian_link',
  };
}

/** Basic academic fields copied into the teacher-readable directory. */
export function buildStudentDirectoryEntry(
  student: Pick<
    StudentAdmission,
    | 'id'
    | 'admissionNo'
    | 'classRoll'
    | 'studentType'
    | 'nameBn'
    | 'nameEn'
    | 'classId'
    | 'section'
    | 'admissionDate'
    | 'submittedDocIds'
    | 'docStatus'
    | 'academicYear'
    | 'enrollmentStatus'
    | 'currentEnrollmentId'
    | 'promotedFromClassId'
    | 'promotedFromRoll'
    | 'promotedFromYear'
    | 'promotedToYear'
    | 'promotedAt'
    | 'promotedFromStudentType'
    | 'previousEnrollmentId'
    | 'promotionBatchId'
    | 'updatedAt'
  >
): StudentDirectoryEntry {
  const entry: StudentDirectoryEntry = {
    id: student.id,
    studentId: student.id,
    admissionNo: student.admissionNo || '',
    classRoll: student.classRoll,
    studentType: student.studentType === 'existing' ? 'existing' : 'new',
    nameBn: student.nameBn || '',
    nameEn: student.nameEn || '',
    classId: student.classId || '',
    section: student.section || '',
    admissionDate: student.admissionDate || '',
    submittedDocIds: [...(student.submittedDocIds || [])].slice(0, 40),
    docStatus: student.docStatus || 'pending',
    academicYear: student.academicYear || '',
    enrollmentStatus: student.enrollmentStatus || 'active',
    currentEnrollmentId: student.currentEnrollmentId || '',
    promotedFromClassId: student.promotedFromClassId || '',
    ...(typeof student.promotedFromRoll === 'number' && Number.isFinite(student.promotedFromRoll) && student.promotedFromRoll >= 1
      ? { promotedFromRoll: Math.round(student.promotedFromRoll) }
      : {}),
    promotedFromYear: student.promotedFromYear || '',
    promotedToYear: student.promotedToYear || '',
    promotedAt: student.promotedAt || '',
    ...(student.promotedFromStudentType === 'existing' || student.promotedFromStudentType === 'new'
      ? { promotedFromStudentType: student.promotedFromStudentType }
      : {}),
    previousEnrollmentId: student.previousEnrollmentId || '',
    promotionBatchId: student.promotionBatchId || '',
    updatedAt: student.updatedAt || null,
  };
  return entry;
}

/**
 * Firestore-ready payload for studentDirectory/{studentId} writes.
 * Excludes the client-side `id` key because `isValidStudentDirectory` in
 * firestore.rules enforces a strict `hasOnly(...)` allowlist without `id`.
 */
export function buildStudentDirectoryFirestoreData(
  student: Parameters<typeof buildStudentDirectoryEntry>[0],
  updatedAtValue: unknown
): Omit<StudentDirectoryEntry, 'id' | 'updatedAt'> & { updatedAt: unknown } {
  const { id: _omitId, updatedAt: _omitUpdatedAt, ...rest } =
    buildStudentDirectoryEntry(student);
  return {
    ...rest,
    ...(typeof rest.promotedFromRoll !== 'number' ? { promotedFromRoll: null as unknown as undefined } : {}),
    updatedAt: updatedAtValue,
  };
}

/** Sanitizes a raw studentDirectory document; sensitive fields are dropped. */
export function sanitizeStudentDirectoryRecord(
  id: string,
  raw: unknown
): StudentDirectoryEntry {
  const r = stripCredentialFields(asRecord(raw));
  const docStatus =
    r.docStatus === 'complete' || r.docStatus === 'partial'
      ? r.docStatus
      : 'pending';
  return {
    id,
    studentId: asString(r.studentId, 128) || id,
    admissionNo: asString(r.admissionNo, 40),
    classRoll:
      typeof r.classRoll === 'number' && Number.isFinite(r.classRoll)
        ? Math.max(1, Math.min(5000, Math.round(r.classRoll)))
        : undefined,
    studentType: r.studentType === 'existing' ? 'existing' : 'new',
    nameBn: asString(r.nameBn, 120),
    nameEn: asString(r.nameEn, 120),
    classId: asString(r.classId, 128),
    section: asString(r.section, 40),
    admissionDate: asString(r.admissionDate, 30),
    submittedDocIds: asStringArray(r.submittedDocIds, 40, 128),
    docStatus,
    academicYear: asString(r.academicYear, 20),
    enrollmentStatus: (['active','promoted','repeated','transferred','dropped','graduated','archived'].includes(String(r.enrollmentStatus))
      ? r.enrollmentStatus
      : 'active') as EnrollmentStatus,
    currentEnrollmentId: asString(r.currentEnrollmentId, 128),
    promotedFromClassId: asString(r.promotedFromClassId, 64) || undefined,
    promotedFromRoll:
      typeof r.promotedFromRoll === 'number' && Number.isFinite(r.promotedFromRoll)
        ? Math.max(1, Math.min(5000, Math.round(r.promotedFromRoll)))
        : undefined,
    promotedFromYear: asString(r.promotedFromYear, 20) || undefined,
    promotedToYear: asString(r.promotedToYear, 20) || undefined,
    promotedAt: asString(r.promotedAt, 30) || undefined,
    promotedFromStudentType:
      r.promotedFromStudentType === 'existing' || r.promotedFromStudentType === 'new'
        ? r.promotedFromStudentType
        : undefined,
    previousEnrollmentId: asString(r.previousEnrollmentId, 128) || undefined,
    promotionBatchId: asString(r.promotionBatchId, 64) || undefined,
    updatedAt: asTimestamp(r.updatedAt),
  };
}

/**
 * Adapts a directory entry to the existing roster UI model. Sensitive
 * fields are intentionally blank: a teacher client never receives them.
 */
export function studentDirectoryToAdmission(
  entry: StudentDirectoryEntry
): StudentAdmission {
  return {
    id: entry.studentId || entry.id,
    admissionNo: entry.admissionNo,
    classRoll: entry.classRoll,
    studentType: entry.studentType,
    nameBn: entry.nameBn,
    nameEn: entry.nameEn,
    fatherName: '',
    motherName: '',
    birthDate: '',
    birthRegNo: '',
    bloodGroup: '',
    classId: entry.classId,
    section: entry.section,
    guardianName: '',
    guardianRelation: '',
    guardianPhone: '',
    guardianPhone2: '',
    siblingGroupId: '',
    siblingFeeRole: 'auto',
    address: '',
    admissionDate: entry.admissionDate,
    submittedDocIds: [...entry.submittedDocIds],
    docStatus: entry.docStatus,
    academicYear: entry.academicYear,
    enrollmentStatus: entry.enrollmentStatus || 'active',
    currentEnrollmentId: entry.currentEnrollmentId,
    promotedFromClassId: entry.promotedFromClassId,
    promotedFromRoll: entry.promotedFromRoll,
    promotedFromYear: entry.promotedFromYear,
    promotedToYear: entry.promotedToYear,
    promotedAt: entry.promotedAt,
    promotedFromStudentType: entry.promotedFromStudentType,
    previousEnrollmentId: entry.previousEnrollmentId,
    promotionBatchId: entry.promotionBatchId,
    notes: '',
    createdBy: '',
    createdAt: null,
    updatedAt: entry.updatedAt,
  };
}

/** Active teachers (including head teacher) read academic data for all classes. */
export function teacherCanReadAllAcademicData(access: AccessProfile): boolean {
  return (
    (access.kind === 'head_teacher' ||
      access.kind === 'teacher' ||
      access.kind === 'class_teacher') &&
    access.status === 'active'
  );
}

/** Active Admin, head teacher, class teacher, and subject teacher may publish/unpublish results. */
export function canPublishResults(access: AccessProfile): boolean {
  return (
    access.status === 'active' &&
    (access.kind === 'admin' ||
      access.kind === 'head_teacher' ||
      access.kind === 'class_teacher' ||
      access.kind === 'teacher')
  );
}

/** Teacher edit scope remains limited to assigned classes. */
export function teacherCanEditClass(
  access: AccessProfile,
  classId: string
): boolean {
  return (
    teacherCanReadAllAcademicData(access) &&
    access.assignedClassIds.includes(classId)
  );
}

function timestampToMillis(value: unknown): number | null {
  if (!value) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value instanceof Date) return Number.isFinite(value.getTime()) ? value.getTime() : null;
  if (typeof value === 'object') {
    const obj = value as { toMillis?: () => number; seconds?: number; nanoseconds?: number };
    if (typeof obj.toMillis === 'function') {
      const ms = obj.toMillis();
      return Number.isFinite(ms) ? ms : null;
    }
    if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) {
      const nanos = typeof obj.nanoseconds === 'number' && Number.isFinite(obj.nanoseconds) ? obj.nanoseconds : 0;
      return obj.seconds * 1000 + Math.floor(nanos / 1_000_000);
    }
  }
  return null;
}

export interface MemberManageDecision {
  allowed: boolean;
  reason?: 'owner' | 'senior_admin' | 'self' | 'not_admin';
}

/**
 * Mirrors Firestore `canManageMemberTarget`:
 * - Workspace owner can manage every non-self member (and edit own record).
 * - A non-owner admin has full management power over non-admin staff and
 *   over admins created strictly AFTER them, but can NEVER edit, demote,
 *   suspend, or delete the workspace owner or any earlier admin (or an
 *   admin whose createdAt timestamp is missing/equal — fail closed).
 */
export function canManageMemberRecord(input: {
  actorUid: string;
  actorRole: StaffRole | null | undefined;
  actorCreatedAt?: unknown;
  isOwner: boolean;
  ownerId?: string | null;
  ownerEmail?: string | null;
  target: {
    id?: string;
    uid?: string;
    email?: string;
    role: StaffRole;
    createdAt?: unknown;
  };
  action: 'edit' | 'suspend' | 'remove';
}): MemberManageDecision {
  if (!input.isOwner && input.actorRole !== 'admin') {
    return { allowed: false, reason: 'not_admin' };
  }
  const targetUid = input.target.uid || input.target.id || '';
  const targetEmail = normalizeEmail(input.target.email || '');
  const ownerEmail = normalizeEmail(input.ownerEmail || '');
  const isTargetOwner =
    Boolean(input.ownerId && targetUid === input.ownerId) ||
    Boolean(ownerEmail && targetEmail === ownerEmail);

  if (input.actorUid && targetUid === input.actorUid) {
    if (input.action === 'suspend' || input.action === 'remove') {
      return { allowed: false, reason: 'self' };
    }
    return { allowed: true };
  }
  if (input.isOwner) {
    return { allowed: true };
  }
  if (isTargetOwner) {
    return { allowed: false, reason: 'owner' };
  }
  if (input.target.role !== 'admin') {
    return { allowed: true };
  }
  const actorMs = timestampToMillis(input.actorCreatedAt);
  const targetMs = timestampToMillis(input.target.createdAt);
  if (actorMs !== null && targetMs !== null && actorMs < targetMs) {
    return { allowed: true };
  }
  return { allowed: false, reason: 'senior_admin' };
}

