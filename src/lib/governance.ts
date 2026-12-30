// এই ফাইলটি ১২টি শাসন, নিরাপত্তা ও তদারকি সুবিধার বিশুদ্ধ (pure) লজিক ও গণনা সরবরাহ করে।
import type {
  ActivePortalRole,
  MeetingNote,
  StudentAdmission,
  TeacherComplaint,
} from '../types/madrasa';
import { isActiveStudent, toLatinDigits } from './i18n';

/** Who can directly edit marks of an already published exam result (or unlock it). */
export function canEditPublishedExamResult(role: ActivePortalRole): boolean {
  return role === 'admin' || role === 'head_teacher';
}

/** Who can submit a fee discount / waiver approval request. */
export function canRequestFeeDiscount(role: ActivePortalRole): boolean {
  return role === 'admin' || role === 'head_teacher' || role === 'moderator';
}

/** Only admin can approve or reject fee discounts / waivers. */
export function canApproveFeeDiscount(role: ActivePortalRole): boolean {
  return role === 'admin';
}

/** Who can view/restore archived (soft-deleted) students. */
export function canRestoreArchivedStudent(role: ActivePortalRole): boolean {
  return role === 'admin' || role === 'head_teacher';
}

/** Who can inspect full office/academic audit trail. */
export function canViewFullAuditLog(role: ActivePortalRole): boolean {
  return role === 'admin' || role === 'head_teacher' || role === 'moderator';
}

/** Checks whether a guardian mobile number is missing or too short to reach (BD 10-11+ digits). */
export function isMissingGuardianPhone(student: Pick<StudentAdmission, 'guardianPhone' | 'guardianPhone2'>): boolean {
  const clean1 = toLatinDigits(student.guardianPhone || '').replace(/\D/g, '');
  const clean2 = toLatinDigits(student.guardianPhone2 || '').replace(/\D/g, '');
  return clean1.length < 10 && clean2.length < 10;
}

/** Returns active students missing a reachable guardian mobile number. */
export function listStudentsMissingGuardianPhone(students: StudentAdmission[]): StudentAdmission[] {
  return students.filter((s) => isActiveStudent(s) && isMissingGuardianPhone(s));
}

/** Returns archived/soft-deleted students eligible for restoration. */
export function listArchivedStudents(students: StudentAdmission[]): StudentAdmission[] {
  return students.filter((s) => !isActiveStudent(s));
}

export interface MeetingTaskStats {
  totalNotes: number;
  totalTasks: number;
  openTasks: number;
  doneTasks: number;
  openDecisions: number;
  openDiscussions: number;
  completionPercent: number;
}

/** Computes task accountability metrics for the Round Meeting Board. */
export function computeMeetingTaskStats(notes: MeetingNote[]): MeetingTaskStats {
  let totalTasks = 0;
  let openTasks = 0;
  let doneTasks = 0;
  let openDecisions = 0;
  let openDiscussions = 0;

  for (const note of notes) {
    if (note.category === 'task') {
      totalTasks += 1;
      if (note.status === 'done') doneTasks += 1;
      else openTasks += 1;
    } else if (note.category === 'decision' && note.status !== 'done') {
      openDecisions += 1;
    } else if (note.category === 'discussion' && note.status !== 'done') {
      openDiscussions += 1;
    }
  }

  const completionPercent =
    totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;

  return {
    totalNotes: notes.length,
    totalTasks,
    openTasks,
    doneTasks,
    openDecisions,
    openDiscussions,
    completionPercent,
  };
}

export interface ComplaintResponseStats {
  total: number;
  openCount: number;
  reviewingCount: number;
  resolvedCount: number;
  repliedCount: number;
  awaitingReplyCount: number;
  resolutionPercent: number;
}

/**
 * Strictly aggregate response-tracking stats for the anonymous complaint center.
 * Never exposes or computes any author identity or exact submission timestamps.
 */
export function computeComplaintResponseStats(
  complaints: TeacherComplaint[]
): ComplaintResponseStats {
  let openCount = 0;
  let reviewingCount = 0;
  let resolvedCount = 0;
  let repliedCount = 0;

  for (const c of complaints) {
    if (c.status === 'open') openCount += 1;
    else if (c.status === 'reviewing') reviewingCount += 1;
    else if (c.status === 'resolved') resolvedCount += 1;
    if ((c.adminReply || '').trim().length > 0) repliedCount += 1;
  }

  const total = complaints.length;
  const awaitingReplyCount = Math.max(0, total - repliedCount);
  const resolutionPercent = total > 0 ? Math.round((resolvedCount / total) * 100) : 0;

  return {
    total,
    openCount,
    reviewingCount,
    resolvedCount,
    repliedCount,
    awaitingReplyCount,
    resolutionPercent,
  };
}

/** Formats a clean bulk Bengali due-fee reminder text for WhatsApp/copying. */
export function buildBulkDueReminderText(input: {
  madrasaName: string;
  periodLabelBn: string;
  items: Array<{
    nameBn: string;
    classLabel: string;
    roll: number;
    dueAmount: number;
    phone: string;
  }>;
  lang?: 'bn' | 'en';
}): string {
  const bn = (input.lang || 'bn') === 'bn';
  const total = input.items.reduce((sum, x) => sum + Math.max(0, x.dueAmount), 0);
  const header = bn
    ? `${input.madrasaName} — বকেয়া ফি অনুস্মারক তালিকা (${input.periodLabelBn})\nমোট বকেয়া: ${input.items.length} জন | ৳${total}`
    : `${input.madrasaName} — Due Fee Reminder List (${input.periodLabelBn})\nTotal Due: ${input.items.length} students | BDT ${total}`;
  const lines = input.items.map((item, idx) => {
    const phoneLabel = item.phone.trim() ? item.phone.trim() : bn ? 'মোবাইল নেই' : 'No phone';
    return bn
      ? `${idx + 1}. ${item.nameBn} (${item.classLabel}, রোল ${item.roll}) — বকেয়া ৳${item.dueAmount} [${phoneLabel}]`
      : `${idx + 1}. ${item.nameBn} (${item.classLabel}, Roll ${item.roll}) — Due BDT ${item.dueAmount} [${phoneLabel}]`;
  });
  return [header, '', ...lines].join('\n');
}
