import QRCode from 'qrcode';
import type { StudentAdmission } from '../../types/madrasa';

export type VerificationDocKind =
  | 'id_card'
  | 'admit_card'
  | 'marksheet'
  | 'study_cert'
  | 'character_cert'
  | 'transfer_cert';

/** Deterministic human-readable verification code (no PII leaked). */
export function buildVerificationCode(
  kind: VerificationDocKind,
  studentId: string,
  academicYear: string
): string {
  const prefixMap: Record<VerificationDocKind, string> = {
    id_card: 'ID',
    admit_card: 'ADM',
    marksheet: 'MS',
    study_cert: 'STC',
    character_cert: 'CHR',
    transfer_cert: 'TC',
  };
  const cleanYear =
    academicYear.replace(/\D/g, '').slice(0, 4) || String(new Date().getFullYear());
  const raw = `${kind}:${studentId}:${cleanYear}`;
  let hash = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const token = (hash >>> 0).toString(36).toUpperCase().padStart(6, '0').slice(-6);
  return `ANH-${prefixMap[kind]}-${cleanYear}-${token}`;
}

export const VERIFY_BASE_URL = 'https://mr09a.github.io/AN-NAHDA/';

const KIND_BY_PREFIX: Record<string, VerificationDocKind> = {
  ID: 'id_card', ADM: 'admit_card', MS: 'marksheet',
  STC: 'study_cert', CHR: 'character_cert', TC: 'transfer_cert',
};
export const DOC_KIND_LABEL_BN: Record<VerificationDocKind, string> = {
  id_card: 'আইডি কার্ড', admit_card: 'প্রবেশপত্র', marksheet: 'মার্কশীট',
  study_cert: 'অধ্যয়ন প্রত্যয়নপত্র', character_cert: 'চারিত্রিক সনদপত্র',
  transfer_cert: 'ছাড়পত্র (টিসি)',
};

/** Parse ANH-<kind>-<year>-<token>; null when the code is not ours. */
export function parseVerificationCode(code: string): {
  kind: VerificationDocKind; year: string; token: string;
} | null {
  const m = /^ANH-([A-Z]{2,3})-(\d{4})-([A-Z0-9]{6})$/.exec((code || '').trim().toUpperCase());
  if (!m || !KIND_BY_PREFIX[m[1]]) return null;
  return { kind: KIND_BY_PREFIX[m[1]], year: m[2], token: m[3] };
}

/**
 * QR opens the public verification page showing authentic marksheet details
 * (logo, institution, student name, class, roll, exam, year, total, GPA,
 * merit position, result). Guardian mobile number and contact info NEVER
 * travel in the QR link.
 */
export function buildVerificationPayload(input: {
  kind: VerificationDocKind;
  madrasaName: string;
  academicYear: string;
  student: Pick<StudentAdmission, 'id' | 'admissionNo' | 'classRoll' | 'nameEn' | 'nameBn' | 'classId'>;
  className: string;
  examLabel?: string;
  studentName?: string;
  roll?: string | number | null;
  totalMarks?: string;
  gpa?: string;
  merit?: string;
  result?: string;
}): string {
  const code = buildVerificationCode(input.kind, input.student.id, input.academicYear);
  const params = new URLSearchParams({
    code,
    doc: input.kind,
    year: input.academicYear.replace(/\D/g, '').slice(0, 4),
    class: input.className,
  });
  if (input.examLabel) params.set('exam', input.examLabel);
  if (input.kind === 'marksheet') {
    const cleanName = (input.studentName || input.student.nameEn || input.student.nameBn || '').trim();
    if (cleanName) params.set('name', cleanName);
    const rollVal =
      input.roll !== undefined && input.roll !== null && String(input.roll).trim() !== ''
        ? String(input.roll).trim()
        : input.student.classRoll !== undefined && input.student.classRoll !== null
          ? String(input.student.classRoll)
          : '';
    if (rollVal) params.set('roll', rollVal);
    if (input.totalMarks) params.set('total', input.totalMarks);
    if (input.gpa) params.set('gpa', input.gpa);
    if (input.merit) params.set('merit', input.merit);
    if (input.result) params.set('result', input.result);
  }
  return `${VERIFY_BASE_URL}#/verify?${params.toString()}`;
}

export async function generateQrDataUrl(text: string, width = 160): Promise<string> {
  return QRCode.toDataURL(text, {
    width,
    margin: 1,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#092C44',
      light: '#FFFFFF',
    },
  });
}
