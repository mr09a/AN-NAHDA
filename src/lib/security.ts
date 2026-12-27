// Client-side security utilities: CSV formula defense,
// safe URL validation, DOM/HTML sanitization, and prototype-safe JSON allowlisting.

import type {
  AcademicClass,
  ClassLevel,
  DocStatus,
  EnrollmentStatus,
  ExamTerm,
  FeeEntryType,
  FeeType,
  PaymentMethod,
  HolidayCategory,
  LetterGrade,
  NoticeAudience,
  SiblingFeeRole,
  StaffRole,
  StudentType,
  WeekdayKey,
} from '../types/madrasa';
import { todayLocalDateKey } from './calendar';

// Compact RFC 6234 SHA-256 fallback for environments where WebCrypto SubtleCrypto is unavailable
function sha256Fallback(ascii: string): string {
  const bytes = new TextEncoder().encode(ascii);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);

  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const dv = new DataView(padded.buffer);
  dv.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  dv.setUint32(paddedLen - 4, bitLen >>> 0, false);

  const w = new Uint32Array(64);
  const rotr = (n: number, x: number) => (x >>> n) | (x << (32 - n));

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i += 1) {
      w[i] = dv.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i += 1) {
      const s0 = rotr(7, w[i - 15]) ^ rotr(18, w[i - 15]) ^ (w[i - 15] >>> 3);
      const s1 = rotr(17, w[i - 2]) ^ rotr(19, w[i - 2]) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i += 1) {
      const S1 = rotr(6, e) ^ rotr(11, e) ^ rotr(25, e);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[i] + w[i]) >>> 0;
      const S0 = rotr(2, a) ^ rotr(13, a) ^ rotr(22, a);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    H[0] = (H[0] + a) >>> 0;
    H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0;
    H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0;
    H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0;
    H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((x) => x.toString(16).padStart(8, '0'))
    .join('');
}

export async function sha256Hex(input: string): Promise<string> {
  if (typeof window !== 'undefined' && window.crypto?.subtle) {
    try {
      const buf = await window.crypto.subtle.digest(
        'SHA-256',
        new TextEncoder().encode(input)
      );
      return Array.from(new Uint8Array(buf))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
    } catch {
      // fall through to synchronous fallback
    }
  }
  return sha256Fallback(input);
}

// Neutralizes CSV formula triggers (=, +, -, @, TAB, CR) before RFC-4180 quoting
export function sanitizeCsvCell(value: unknown): string {
  const raw = String(value ?? '');
  const trimmedStart = raw.replace(/^[\s\uFEFF\xA0]+/, '');
  const firstChar = trimmedStart.charAt(0);
  const needsPrefix =
    firstChar === '=' ||
    firstChar === '+' ||
    firstChar === '-' ||
    firstChar === '@' ||
    raw.startsWith('\t') ||
    raw.startsWith('\r');
  const safe = needsPrefix ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function escapeHtml(raw: string): string {
  return String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSafeHttpsUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed || /[\s"'<>\\]/.test(trimmed)) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

export function sanitizeStylesheetUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || /[\s"'<>]/.test(trimmed)) return null;
  if (trimmed.startsWith('/')) return trimmed;
  try {
    const parsed = new URL(trimmed, window.location.origin);
    if (parsed.protocol === 'https:' || (parsed.protocol === 'http:' && parsed.hostname === 'localhost')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function stripUnsafeDomNodes(root: HTMLElement): void {
  root
    .querySelectorAll('script, iframe, object, embed, base, meta, form')
    .forEach((node) => node.remove());

  const all = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];
  for (const el of all) {
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      const val = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) {
        el.removeAttribute(attr.name);
        continue;
      }
      if (
        (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action') &&
        (val.startsWith('javascript:') || val.startsWith('vbscript:') || val.startsWith('data:text/html'))
      ) {
        el.removeAttribute(attr.name);
      }
    }
  }
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function sanitizePlainRecord(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(k)) continue;
    out[k] = v;
  }
  return out;
}

const str = (v: unknown, max: number, fallback = ''): string =>
  typeof v === 'string' ? v.trim().slice(0, max) : fallback;

const num = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : fallback;
  return Math.max(min, Math.min(max, n));
};

const floatNum = (v: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
};

const strArr = (v: unknown, maxItems: number, maxLen = 128): string[] =>
  Array.isArray(v)
    ? v
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim().slice(0, maxLen))
        .slice(0, maxItems)
    : [];

export function sanitizeBackupClass(raw: unknown): Omit<AcademicClass, 'id' | 'updatedAt'> {
  const r = sanitizePlainRecord(raw);
  const level: ClassLevel =
    r.level === 'pre_primary' || r.level === 'ebtedayee' || r.level === 'dakhil'
      ? r.level
      : 'ebtedayee';
  return {
    nameBn: str(r.nameBn, 80, 'শ্রেণি'),
    nameEn: str(r.nameEn, 80, 'Class'),
    level,
    order: num(r.order, 1, 50, 1),
    targetSeats: num(r.targetSeats, 0, 1000, 40),
    previousCount: num(r.previousCount, 0, 1000, 0),
    monthlyFee: num(r.monthlyFee, 0, 200000, 700),
    admissionFee: num(r.admissionFee, 0, 200000, 2000),
    examFee: num(r.examFee, 0, 200000, 450),
  };
}

export function sanitizeBackupDocType(raw: unknown) {
  const r = sanitizePlainRecord(raw);
  return {
    nameBn: str(r.nameBn, 120, 'ডকুমেন্ট'),
    nameEn: str(r.nameEn, 120, 'Document'),
    isRequired: typeof r.isRequired === 'boolean' ? r.isRequired : true,
    applicableClassIds: strArr(r.applicableClassIds, 20, 64),
    order: num(r.order, 1, 100, 1),
  };
}

export function sanitizeBackupMember(raw: unknown) {
  const r = sanitizePlainRecord(raw);
  const role: StaffRole =
    r.role === 'admin' ||
    r.role === 'head_teacher' ||
    r.role === 'moderator' ||
    r.role === 'teacher' ||
    r.role === 'class_teacher'
      ? r.role
      : 'teacher';
  return {
    uid: str(r.uid, 128),
    email: str(r.email, 160).toLowerCase(),
    displayName: str(r.displayName, 120, 'Staff'),
    role,
    assignedClassIds: role === 'teacher' ? strArr(r.assignedClassIds, 20, 64) : [],
    status: r.status === 'suspended' ? 'suspended' : 'active',
  };
}

export function sanitizeBackupStudent(raw: unknown, fallbackActor: string) {
  const r = sanitizePlainRecord(raw);
  const studentType: StudentType = r.studentType === 'existing' ? 'existing' : 'new';
  const docStatus: DocStatus =
    r.docStatus === 'complete' || r.docStatus === 'partial' || r.docStatus === 'pending'
      ? r.docStatus
      : 'pending';
  const enrollmentStatus: EnrollmentStatus =
    ['active','promoted','repeated','transferred','dropped','graduated','archived'].includes(String(r.enrollmentStatus))
      ? (r.enrollmentStatus as EnrollmentStatus)
      : 'active';
  const siblingFeeRole: SiblingFeeRole =
    r.siblingFeeRole === 'full' || r.siblingFeeRole === 'half' ? r.siblingFeeRole : 'auto';
  const cleanClassId = str(r.classId, 64, 'play').replace(/[^a-zA-Z0-9_-]/g, '') || 'play';

  return {
    admissionNo: str(r.admissionNo, 40, '—'),
    classRoll: num(r.classRoll, 1, 5000, 1),
    studentType,
    nameBn: str(r.nameBn, 120, 'শিক্ষার্থী'),
    nameEn: str(r.nameEn, 120),
    fatherName: str(r.fatherName, 120),
    motherName: str(r.motherName, 120),
    birthDate: str(r.birthDate, 30),
    birthRegNo: str(r.birthRegNo, 40),
    bloodGroup: str(r.bloodGroup, 10),
    classId: cleanClassId,
    section: str(r.section, 40),
    guardianName: str(r.guardianName, 120, 'অভিভাবক'),
    guardianRelation: str(r.guardianRelation, 60),
    guardianPhone: str(r.guardianPhone, 25),
    guardianPhone2: str(r.guardianPhone2, 25),
    siblingGroupId: str(r.siblingGroupId, 64),
    siblingFeeRole,
    address: str(r.address, 300),
    admissionDate: str(r.admissionDate, 30, todayLocalDateKey()),
    hijriDateLabel: str(r.hijriDateLabel, 100),
    entryTime24: str(r.entryTime24, 20),
    submittedDocIds: strArr(r.submittedDocIds, 40, 64),
    docStatus,
    notes: str(r.notes, 500),
    academicYear: str(r.academicYear, 20),
    enrollmentStatus,
    currentEnrollmentId: str(r.currentEnrollmentId, 128).replace(/[^a-zA-Z0-9_-]/g, ''),
    ...(str(r.promotedFromClassId, 64) ? { promotedFromClassId: str(r.promotedFromClassId, 64).replace(/[^a-zA-Z0-9_-]/g, '') } : {}),
    ...(typeof r.promotedFromRoll === 'number' && Number.isFinite(r.promotedFromRoll) && r.promotedFromRoll >= 1
      ? { promotedFromRoll: num(r.promotedFromRoll, 1, 5000, 1) }
      : {}),
    ...(str(r.promotedFromYear, 20) ? { promotedFromYear: str(r.promotedFromYear, 20) } : {}),
    ...(str(r.promotedToYear, 20) ? { promotedToYear: str(r.promotedToYear, 20) } : {}),
    ...(str(r.promotedAt, 30) ? { promotedAt: str(r.promotedAt, 30) } : {}),
    ...(r.promotedFromStudentType === 'existing' || r.promotedFromStudentType === 'new'
      ? { promotedFromStudentType: r.promotedFromStudentType }
      : {}),
    ...(str(r.previousEnrollmentId, 128) ? { previousEnrollmentId: str(r.previousEnrollmentId, 128).replace(/[^a-zA-Z0-9_-]/g, '') } : {}),
    ...(str(r.promotionBatchId, 64) ? { promotionBatchId: str(r.promotionBatchId, 64).replace(/[^a-zA-Z0-9_-]/g, '') } : {}),
    createdBy: str(r.createdBy, 128, fallbackActor) || fallbackActor,
  };
}

export function sanitizeBackupSubject(raw: unknown) {
  const r = sanitizePlainRecord(raw);
  return {
    classId: str(r.classId, 64, 'class-1').replace(/[^a-zA-Z0-9_-]/g, '') || 'class-1',
    code: str(r.code, 20),
    nameBn: str(r.nameBn, 120, 'বিষয়'),
    nameEn: str(r.nameEn, 120, 'Subject'),
    fullMarks: num(r.fullMarks, 10, 200, 100),
    writtenMarks: num(r.writtenMarks, 0, 200, 70),
    mcqMarks: num(r.mcqMarks, 0, 100, 30),
    oralPracticalMarks: num(r.oralPracticalMarks, 0, 100, 0),
    passMarks: num(r.passMarks, 1, 100, 33),
    order: num(r.order, 1, 50, 1),
  };
}

export function sanitizeBackupResult(raw: unknown, fallbackActor: string) {
  const r = sanitizePlainRecord(raw);
  const cleanMarks: Record<string, { written: number; mcq: number; oral: number; total: number; directTotal?: boolean }> = {};
  if (r.marksBySubject && typeof r.marksBySubject === 'object' && !Array.isArray(r.marksBySubject)) {
    for (const [k, v] of Object.entries(r.marksBySubject as Record<string, unknown>).slice(0, 30)) {
      if (FORBIDDEN_KEYS.has(k)) continue;
      const entry = sanitizePlainRecord(v);
      const written = num(entry.written, 0, 200, 0);
      const mcq = num(entry.mcq, 0, 100, 0);
      const oral = num(entry.oral, 0, 100, 0);
      cleanMarks[k.slice(0, 64)] = {
        written,
        mcq,
        oral,
        total: num(entry.total, 0, 300, written + mcq + oral),
        ...(entry.directTotal === true ? { directTotal: true } : {}),
      };
    }
  }
  const grades: LetterGrade[] = ['A+', 'A', 'A-', 'B', 'C', 'D', 'F'];
  const letterGrade = grades.includes(r.letterGrade as LetterGrade)
    ? (r.letterGrade as LetterGrade)
    : 'F';
  const totalObtained = num(r.totalObtained, 0, 5000, 0);
  const totalFullMarks = num(r.totalFullMarks, 0, 5000, 100);
  const title = str(r.examTitle, 120, 'বার্ষিক পরীক্ষা');
  // Legacy backups have no term/published: they were annual and already
  // guardian-visible, so restore them as published annual results.
  const term: ExamTerm =
    r.term === 'first' || r.term === 'second' || r.term === 'annual'
      ? r.term
      : /প্রথম|first/i.test(title)
        ? 'first'
        : /দ্বিতীয়|দ্বিতীয়|second/i.test(title)
          ? 'second'
          : 'annual';
  return {
    examYear: str(r.examYear, 20, String(new Date().getFullYear())).replace(/[০-৯]/g, (ch) =>
      String('০১২৩৪৫৬৭৮৯'.indexOf(ch))
    ),
    term,
    examTitle: title,
    studentId: str(r.studentId, 128).replace(/[^a-zA-Z0-9_-]/g, ''),
    classId: str(r.classId, 64).replace(/[^a-zA-Z0-9_-]/g, ''),
    marksBySubject: cleanMarks,
    totalObtained,
    totalFullMarks,
    averagePercent:
      typeof r.averagePercent === 'number' && Number.isFinite(r.averagePercent)
        ? Math.max(0, Math.min(100, r.averagePercent))
        : totalFullMarks > 0
          ? Math.round((totalObtained / totalFullMarks) * 1000) / 10
          : 0,
    gpa: floatNum(r.gpa, 0, 5, 0),
    letterGrade,
    passed: Boolean(r.passed),
    published: typeof r.published === 'boolean' ? r.published : true,
    meritPosition:
      typeof r.meritPosition === 'number' && r.meritPosition >= 1
        ? Math.round(r.meritPosition)
        : null,
    updatedBy: str(r.updatedBy, 128, fallbackActor) || fallbackActor,
  };
}

export function sanitizeBackupFeePayment(raw: unknown, fallbackActor: string) {
  const r = sanitizePlainRecord(raw);
  const feeType: FeeType =
    r.feeType === 'monthly' || r.feeType === 'exam' || r.feeType === 'admission'
      ? r.feeType
      : 'monthly';
  const entryType: FeeEntryType =
    r.entryType === 'void' || r.entryType === 'refund' || r.entryType === 'waiver' || r.entryType === 'adjustment'
      ? r.entryType
      : 'payment';
  const paymentMethod: PaymentMethod =
    r.paymentMethod === 'bkash' || r.paymentMethod === 'nagad' || r.paymentMethod === 'bank' || r.paymentMethod === 'other'
      ? r.paymentMethod
      : 'cash';
  return {
    entryType,
    studentId: str(r.studentId, 128).replace(/[^a-zA-Z0-9_-]/g, ''),
    classId: str(r.classId, 64).replace(/[^a-zA-Z0-9_-]/g, ''),
    feeType,
    periodKey: str(r.periodKey, 64, todayLocalDateKey().slice(0, 7)),
    periodLabelBn: str(r.periodLabelBn, 120, 'বেতন'),
    periodLabelEn: str(r.periodLabelEn, 120, 'Tuition'),
    expectedAmount: num(r.expectedAmount, 0, 200000, 0),
    baseAmount: num(r.baseAmount, 0, 200000, num(r.expectedAmount, 0, 200000, 0)),
    discountAmount: num(r.discountAmount, 0, 200000, 0),
    waiverAmount: num(r.waiverAmount, 0, 200000, 0),
    paidAmount: num(r.paidAmount, -200000, 200000, 0),
    receiptNo: str(r.receiptNo, 40),
    receiptNumber: num(r.receiptNumber, 0, 999999999, 0),
    paymentMethod,
    receivedByUid: str(r.receivedByUid, 128).replace(/[^a-zA-Z0-9_-]/g, ''),
    idempotencyKey: str(r.idempotencyKey, 80).replace(/[^a-zA-Z0-9_-]/g, ''),
    originalPaymentId: str(r.originalPaymentId, 128).replace(/[^a-zA-Z0-9_-]/g, ''),
    reason: str(r.reason, 300),
    dateKey: str(r.dateKey, 20, todayLocalDateKey()),
    hijriDateLabel: str(r.hijriDateLabel, 100),
    collectedBy: str(r.collectedBy, 160, fallbackActor) || fallbackActor,
    notes: str(r.notes, 300),
  };
}

export function sanitizeBackupRoutine(raw: unknown, _fallbackActor: string) {
  const r = sanitizePlainRecord(raw);
  const days: WeekdayKey[] = ['sat', 'sun', 'mon', 'tue', 'wed', 'thu', 'fri'];
  const dayOfWeek = days.includes(r.dayOfWeek as WeekdayKey) ? (r.dayOfWeek as WeekdayKey) : 'sat';
  return {
    dayOfWeek,
    periodOrder: num(r.periodOrder, 1, 20, 1),
    startTime: str(r.startTime, 10, '09:00'),
    endTime: str(r.endTime, 10, '09:45'),
    classId: str(r.classId, 64, 'play').replace(/[^a-zA-Z0-9_-]/g, '') || 'play',
    subjectBn: str(r.subjectBn, 120, 'বিষয়'),
    subjectEn: str(r.subjectEn, 120),
    teacherName: str(r.teacherName, 120, 'নির্ধারিত নয়'),
    // No teacherEmail/updatedBy: routines are publicly readable and staff
    // emails from an old backup must not be restored into them.
    room: str(r.room, 40),
  };
}

export function sanitizeBackupHoliday(raw: unknown, fallbackActor: string) {
  const r = sanitizePlainRecord(raw);
  const categories: HolidayCategory[] = ['govt', 'islamic', 'madrasa', 'exam'];
  const category = categories.includes(r.category as HolidayCategory)
    ? (r.category as HolidayCategory)
    : 'madrasa';
  return {
    titleBn: str(r.titleBn, 160, 'ছুটি'),
    titleEn: str(r.titleEn, 160),
    startDate: str(r.startDate, 20, todayLocalDateKey()),
    endDate: str(r.endDate, 20, todayLocalDateKey()),
    category,
    notes: str(r.notes, 300),
    updatedBy: str(r.updatedBy, 160, fallbackActor) || fallbackActor,
  };
}

export function sanitizeBackupNotice(raw: unknown, fallbackActor: string) {
  const r = sanitizePlainRecord(raw);
  const audiences: NoticeAudience[] = ['all', 'teachers', 'guardians'];
  const audience = audiences.includes(r.audience as NoticeAudience)
    ? (r.audience as NoticeAudience)
    : 'all';
  return {
    titleBn: str(r.titleBn, 160, 'নোটিশ'),
    titleEn: str(r.titleEn, 160),
    bodyBn: str(r.bodyBn, 1000, 'বিস্তারিত'),
    audience,
    dateKey: str(r.dateKey, 20, todayLocalDateKey()),
    isPinned: Boolean(r.isPinned),
    postedBy: str(r.postedBy, 160, fallbackActor) || fallbackActor,
  };
}

export function sanitizeBackupDailyLog(raw: unknown, fallbackActor: string) {
  const r = sanitizePlainRecord(raw);
  const allowedActions = [
    'admission',
    'document',
    'exam',
    'fee',
    'routine',
    'holiday',
    'notice',
    'settings',
  ] as const;
  const actionType = allowedActions.includes(r.actionType as (typeof allowedActions)[number])
    ? (r.actionType as (typeof allowedActions)[number])
    : 'settings';
  return {
    dateKey: str(r.dateKey, 20, todayLocalDateKey()),
    time24: str(r.time24, 20, '09:00'),
    hijriDateLabel: str(r.hijriDateLabel, 100, 'হিজরি'),
    weekdayBn: str(r.weekdayBn, 40, 'শনিবার'),
    weekdayAr: str(r.weekdayAr, 40, 'السبت'),
    actionType,
    classId: str(r.classId, 64),
    studentId: str(r.studentId, 128),
    studentName: str(r.studentName, 120),
    summaryBn: str(r.summaryBn, 300, 'কার্যক্রম'),
    summaryEn: str(r.summaryEn, 300, 'Activity'),
    actorEmail: str(r.actorEmail, 160, fallbackActor) || fallbackActor,
  };
}
