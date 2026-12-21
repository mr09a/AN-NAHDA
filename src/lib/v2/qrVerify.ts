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

export function buildVerificationPayload(input: {
  kind: VerificationDocKind;
  madrasaName: string;
  academicYear: string;
  student: Pick<StudentAdmission, 'id' | 'admissionNo' | 'classRoll' | 'nameEn' | 'nameBn' | 'classId'>;
  className: string;
  examLabel?: string;
}): string {
  const code = buildVerificationCode(input.kind, input.student.id, input.academicYear);
  const lines = [
    input.madrasaName,
    `Code: ${code}`,
    `Doc: ${input.kind.replace('_', ' ').toUpperCase()}`,
    `Student: ${input.student.nameEn || input.student.nameBn}`,
    `Class: ${input.className}`,
    input.student.classRoll ? `Roll: ${input.student.classRoll}` : '',
    input.student.admissionNo ? `AdmNo: ${input.student.admissionNo}` : '',
    `Year: ${input.academicYear}`,
    input.examLabel ? `Exam: ${input.examLabel}` : '',
  ].filter(Boolean);
  return lines.join('\n');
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
