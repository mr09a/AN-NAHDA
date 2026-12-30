// এই ফাইলটি শ্রেণিভিত্তিক সরাসরি পরিবর্তনের অনুমতি, অনুমোদনকারীর অধিকার এবং বেনামি অভিযোগের আইডেন্টিটি-মুক্ত ডেটা নিশ্চিত করে।
import type { ActivePortalRole, TeacherComplaintCategory, TeacherComplaintPayload } from '../types/madrasa';

export const FORBIDDEN_COMPLAINT_IDENTITY_KEYS = [
  'authorUid',
  'authorName',
  'authorEmail',
  'createdBy',
  'updatedBy',
  'repliedByUid',
  'repliedByName',
  'userId',
  'uid',
  'email',
] as const;

export const ALLOWED_COMPLAINT_CATEGORIES: readonly TeacherComplaintCategory[] = [
  'academic',
  'admin',
  'behavior',
  'environment',
  'other',
];

/**
 * Returns true if the active role may directly mutate records inside `targetClassId`
 * without submitting a change request for approval.
 */
export function canDirectEditClass(
  role: ActivePortalRole | string | null | undefined,
  assignedClassIds: readonly string[] | null | undefined,
  targetClassId: string | null | undefined
): boolean {
  if (!role) return false;
  if (role === 'admin' || role === 'head_teacher') return true;
  if (role === 'moderator') return true;
  if (role === 'class_teacher' || role === 'subject_teacher' || role === 'teacher') {
    if (!targetClassId) return false;
    return Array.isArray(assignedClassIds) && assignedClassIds.includes(targetClassId);
  }
  return false;
}

/**
 * Returns true if the user may approve or reject a cross-class change request
 * for `targetClassId`: Admin, Head Teacher, or that class's assigned Class Teacher.
 */
export function canReviewClassChangeRequest(
  role: ActivePortalRole | string | null | undefined,
  assignedClassIds: readonly string[] | null | undefined,
  targetClassId: string | null | undefined
): boolean {
  if (!role) return false;
  if (role === 'admin' || role === 'head_teacher') return true;
  if (role === 'class_teacher' && targetClassId) {
    return Array.isArray(assignedClassIds) && assignedClassIds.includes(targetClassId);
  }
  return false;
}

/**
 * Builds a strictly zero-identity complaint payload for Firestore writes.
 * Explicitly strips any accidental identity fields before saving.
 */
export function buildAnonymousComplaintWriteData(
  input: TeacherComplaintPayload & Record<string, unknown>,
  dateKey: string
): {
  category: TeacherComplaintCategory;
  subject: string;
  message: string;
  status: 'open';
  adminReply: '';
  dateKey: string;
  repliedAt: null;
} {
  const category: TeacherComplaintCategory = ALLOWED_COMPLAINT_CATEGORIES.includes(
    input.category
  )
    ? input.category
    : 'other';
  const subject = String(input.subject ?? '').trim().slice(0, 160);
  const message = String(input.message ?? '').trim().slice(0, 2000);
  const cleanDateKey = /^\d{4}-\d{2}-\d{2}$/.test(dateKey)
    ? dateKey
    : new Date().toISOString().slice(0, 10);

  if (!subject || !message) {
    throw new Error('অভিযোগের শিরোনাম ও বিস্তারিত বিবরণ আবশ্যক।');
  }

  return {
    category,
    subject,
    message,
    status: 'open',
    adminReply: '',
    dateKey: cleanDateKey,
    repliedAt: null,
  };
}
