/**
 * Guardian mobile-only access helpers (no PIN, no OTP, no email, roll optional).
 *
 * The office records one or two guardian mobile numbers on each student.
 * For every mobile number a phone-only access document is stored at
 * guardianAccess/{sha256('annahda-guardian-phone|' + normalizedPhone)}
 * containing only linked active student ids and basic student labels —
 * never the phone number itself. Legacy (mobile, roll) documents are also
 * generated so older clients keep working during rollout.
 *
 * A guardian signs in anonymously, proves knowledge of the mobile number
 * by locating that exact hashed document (no list allowed), and binds a
 * session document to it; Firestore Rules then allow reads only for the
 * studentIds in that access document.
 */

import { toLatinDigits } from './i18n';

/** Must match isValidGuardianAccess / isValidGuardianSession in firestore.rules. */
export const MAX_GUARDIAN_ACCESS_STUDENTS = 30;

export interface GuardianAccessStudentLabel {
  studentId: string;
  nameBn: string;
  nameEn: string;
  classId: string;
  classRoll: number;
}

export interface GuardianAccessDoc {
  studentIds: string[];
  students: GuardianAccessStudentLabel[];
  status: 'active';
}

/** Normalizes a Bangladeshi mobile to 01XXXXXXXXX form, or '' if invalid. */
export function normalizeGuardianPhone(raw: string): string {
  let digits = toLatinDigits(raw || '').replace(/\D/g, '');
  if (digits.startsWith('00880')) digits = digits.slice(5);
  else if (digits.startsWith('880')) digits = digits.slice(3);
  if (digits.length === 10 && digits.startsWith('1')) digits = `0${digits}`;
  return /^01[3-9]\d{8}$/.test(digits) ? digits : '';
}

/**
 * Extracts all valid Bangladeshi mobile numbers from a raw phone field,
 * supporting Bengali digits, +880/00880/880 prefixes, spaces, dashes,
 * and multiple numbers written in one field (e.g. "017... / 018...").
 */
export function extractGuardianPhones(raw: string): string[] {
  const latin = toLatinDigits(raw || '').trim();
  if (!latin) return [];
  const results = new Set<string>();
  const single = normalizeGuardianPhone(latin);
  if (single) results.add(single);
  const parts = latin.split(/[/,;|\n]+/);
  for (const part of parts) {
    const normalized = normalizeGuardianPhone(part);
    if (normalized) results.add(normalized);
  }
  const matches = latin.match(/(?:\+?88|0088)?0?1[3-9](?:[\s\-]*\d){8}/g) || [];
  for (const m of matches) {
    const normalized = normalizeGuardianPhone(m);
    if (normalized) results.add(normalized);
  }
  return Array.from(results);
}

export function normalizeRoll(raw: string | number): number {
  const digits = toLatinDigits(String(raw ?? '')).replace(/\D/g, '');
  const roll = Number.parseInt(digits, 10);
  return Number.isFinite(roll) && roll >= 1 && roll <= 5000 ? roll : 0;
}

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/** Primary phone-only lookup document ID (no roll required). */
export async function guardianPhoneAccessId(phone: string): Promise<string> {
  const normalized = normalizeGuardianPhone(phone);
  return sha256Hex(`annahda-guardian-phone|${normalized}`);
}

/** Legacy mobile+roll lookup document ID kept for backward compatibility. */
export async function guardianAccessId(phone: string, roll: number): Promise<string> {
  const normalized = normalizeGuardianPhone(phone);
  return sha256Hex(`annahda-guardian|${normalized}|${roll}`);
}

export interface GuardianAccessSourceStudent {
  id: string;
  nameBn?: string;
  nameEn?: string;
  classId?: string;
  classRoll?: number;
  guardianPhone?: string;
  guardianPhone2?: string;
  enrollmentStatus?: string;
}

/**
 * Builds the full desired guardianAccess map from student records.
 * Generates BOTH:
 *   1. phone-only doc (all active siblings linked to that mobile, even if roll is unset)
 *   2. legacy phone+roll doc (for students with roll > 0)
 * Archived/dropped/transferred students are excluded. Groups exceeding the
 * Firestore rules cap (30 students) are omitted so one placeholder number
 * never breaks syncing for real families.
 */
export async function buildGuardianAccessDocs(
  students: GuardianAccessSourceStudent[]
): Promise<Map<string, GuardianAccessDoc>> {
  const docs = new Map<string, GuardianAccessDoc>();
  const addEntry = (id: string, label: GuardianAccessStudentLabel) => {
    const doc = docs.get(id) || { studentIds: [], students: [], status: 'active' as const };
    if (!doc.studentIds.includes(label.studentId)) {
      doc.studentIds.push(label.studentId);
      doc.students.push(label);
    }
    docs.set(id, doc);
  };

  for (const student of students) {
    if (
      !student.id ||
      student.enrollmentStatus === 'archived' ||
      student.enrollmentStatus === 'dropped' ||
      student.enrollmentStatus === 'transferred'
    ) {
      continue;
    }
    const roll = normalizeRoll(student.classRoll ?? 0);
    const phones = Array.from(
      new Set([
        ...extractGuardianPhones(student.guardianPhone || ''),
        ...extractGuardianPhones(student.guardianPhone2 || ''),
      ])
    );
    if (phones.length === 0) continue;

    const label: GuardianAccessStudentLabel = {
      studentId: student.id,
      nameBn: student.nameBn || '',
      nameEn: student.nameEn || '',
      classId: student.classId || '',
      classRoll: roll,
    };

    for (const phone of phones) {
      // 1. Primary phone-only doc (groups all siblings across classes)
      const phoneId = await guardianPhoneAccessId(phone);
      addEntry(phoneId, label);

      // 2. Legacy phone+roll doc (backward compatibility for older clients)
      if (roll > 0) {
        const pairId = await guardianAccessId(phone, roll);
        addEntry(pairId, label);
      }
    }
  }

  for (const [id, doc] of Array.from(docs.entries())) {
    if (doc.studentIds.length > MAX_GUARDIAN_ACCESS_STUDENTS) {
      docs.delete(id);
      continue;
    }
    doc.studentIds.sort();
    doc.students.sort((a, b) => a.studentId.localeCompare(b.studentId));
  }
  return docs;
}

function normalizeName(value: string): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Optional roll filter: when a valid roll is given, keep only students
 * matching that roll. Returns all students when roll is blank/0.
 */
export function filterAccessStudentsByRoll(
  students: GuardianAccessStudentLabel[],
  optionalRoll: string | number
): GuardianAccessStudentLabel[] {
  const raw = String(optionalRoll ?? '').trim();
  if (!raw) return students;
  const roll = normalizeRoll(raw);
  if (!roll) return [];
  return students.filter((s) => s.classRoll === roll);
}

/**
 * Optional student-name filter: when a name is given, keep only labels
 * whose Bengali or English name contains it (or is contained by it).
 * Returns [] when a name was given but nothing matches.
 */
export function filterAccessStudentsByName(
  students: GuardianAccessStudentLabel[],
  optionalName: string
): GuardianAccessStudentLabel[] {
  const needle = normalizeName(optionalName);
  if (!needle) return students;
  return students.filter((s) => {
    const bn = normalizeName(s.nameBn);
    const en = normalizeName(s.nameEn);
    return (
      (bn && (bn.includes(needle) || needle.includes(bn))) ||
      (en && (en.includes(needle) || needle.includes(en)))
    );
  });
}
