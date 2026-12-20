/**
 * Guardian mobile + roll access helpers (no PIN, no OTP, no email).
 *
 * The office records one or two guardian mobile numbers on each student.
 * For every (mobile, roll) pair an access document is stored at
 * guardianAccess/{sha256(normalizedPhone + '|' + roll)} containing only
 * the linked student ids and basic student labels — never the phone
 * number itself. A guardian signs in anonymously, proves knowledge of
 * the mobile + roll by locating that document, and binds a session
 * document to it; Firestore Rules then allow reads only for the
 * studentIds in that access document.
 */

import { toLatinDigits } from './i18n';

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
  if (digits.startsWith('880')) digits = digits.slice(3);
  if (digits.length === 10 && digits.startsWith('1')) digits = `0${digits}`;
  return /^01[3-9]\d{8}$/.test(digits) ? digits : '';
}

export function normalizeRoll(raw: string | number): number {
  const digits = toLatinDigits(String(raw ?? '')).replace(/\D/g, '');
  const roll = Number.parseInt(digits, 10);
  return Number.isFinite(roll) && roll >= 1 && roll <= 5000 ? roll : 0;
}

export async function guardianAccessId(phone: string, roll: number): Promise<string> {
  const normalized = normalizeGuardianPhone(phone);
  const text = `annahda-guardian|${normalized}|${roll}`;
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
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
 * Archived students are excluded. Both guardian mobiles work.
 */
export async function buildGuardianAccessDocs(
  students: GuardianAccessSourceStudent[]
): Promise<Map<string, GuardianAccessDoc>> {
  const docs = new Map<string, GuardianAccessDoc>();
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
    if (!roll) continue;
    const phones = Array.from(
      new Set(
        [student.guardianPhone || '', student.guardianPhone2 || '']
          .map(normalizeGuardianPhone)
          .filter(Boolean)
      )
    );
    for (const phone of phones) {
      const id = await guardianAccessId(phone, roll);
      const doc = docs.get(id) || { studentIds: [], students: [], status: 'active' as const };
      if (!doc.studentIds.includes(student.id)) {
        doc.studentIds.push(student.id);
        doc.students.push({
          studentId: student.id,
          nameBn: student.nameBn || '',
          nameEn: student.nameEn || '',
          classId: student.classId || '',
          classRoll: roll,
        });
      }
      docs.set(id, doc);
    }
  }
  for (const doc of docs.values()) {
    doc.studentIds.sort();
    doc.students.sort((a, b) => a.studentId.localeCompare(b.studentId));
  }
  return docs;
}

function normalizeName(value: string): string {
  return (value || '').trim().toLowerCase().replace(/\s+/g, ' ');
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
