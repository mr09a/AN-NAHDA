import type {
  EnrollmentEventType,
  EnrollmentStatus,
  StudentEnrollmentHistory,
} from '../types/madrasa';
import { timestampToMillis } from './calendar';

export const ENROLLMENT_STATUSES: EnrollmentStatus[] = [
  'active', 'promoted', 'repeated', 'transferred', 'dropped', 'graduated', 'archived',
];

export function normalizeAcademicYear(value?: string | null, fallbackDate?: string): string {
  const text = String(value || '').trim();
  const match = text.match(/(20\d{2})/);
  if (match) return match[1];
  const dateMatch = String(fallbackDate || '').match(/^(20\d{2})/);
  return dateMatch ? dateMatch[1] : String(new Date().getFullYear());
}

export function nextAcademicYear(value?: string | null): string {
  return String(Number(normalizeAcademicYear(value)) + 1);
}

export function enrollmentBackfillId(studentId: string, academicYear: string): string {
  return `${studentId}_${normalizeAcademicYear(academicYear)}_initial`.replace(/[^a-zA-Z0-9_-]/g, '-');
}

export function enrollmentStatusLabel(status: EnrollmentStatus, lang: 'bn' | 'en' = 'bn'): string {
  const labels: Record<EnrollmentStatus, [string, string]> = {
    active: ['সক্রিয়', 'Active'],
    promoted: ['উত্তীর্ণ', 'Promoted'],
    repeated: ['একই শ্রেণিতে পুনরায়', 'Repeated'],
    transferred: ['ছাড়পত্র / অন্যত্র ভর্তি', 'Transferred'],
    dropped: ['ঝরে পড়েছে', 'Dropped'],
    graduated: ['পাঠ সমাপ্ত', 'Graduated'],
    archived: ['আর্কাইভ করা', 'Archived'],
  };
  return labels[status][lang === 'bn' ? 0 : 1];
}

export function enrollmentEventLabel(event: EnrollmentEventType, lang: 'bn' | 'en' = 'bn'): string {
  const labels: Record<EnrollmentEventType, [string, string]> = {
    admission: ['ভর্তি', 'Admission'],
    backfill: ['আগের তথ্য থেকে ইতিহাস তৈরি', 'History backfilled'],
    class_change: ['শ্রেণি/রোল পরিবর্তন', 'Class/roll change'],
    promoted: ['পরের শ্রেণিতে উত্তীর্ণ', 'Promoted'],
    repeated: ['একই শ্রেণিতে পুনরায়', 'Repeated'],
    transferred: ['ছাড়পত্র / অন্যত্র ভর্তি', 'Transferred'],
    dropped: ['ঝরে পড়েছে', 'Dropped'],
    graduated: ['পাঠ সমাপ্ত', 'Graduated'],
    archived: ['আর্কাইভ করা', 'Archived'],
    restored: ['আবার সক্রিয় করা', 'Restored'],
  };
  return labels[event][lang === 'bn' ? 0 : 1];
}

export function sortEnrollmentHistory(rows: StudentEnrollmentHistory[]): StudentEnrollmentHistory[] {
  return [...rows].sort((a, b) => {
    const at = timestampToMillis(a.createdAt);
    const bt = timestampToMillis(b.createdAt);
    return bt - at || b.academicYear.localeCompare(a.academicYear);
  });
}
