import type {
  ExamResult,
  FeePayment,
  GuardianMessage,
  GuardianMessageRead,
  GuardianMessageType,
  StudentAdmission,
} from '../types/madrasa';
import { filterPaymentsForAcademicYear, summarizeFeeLedger } from './feeLedger';
import { averagePercent, isPublishedResult, resultTerm, examTermLabel } from './reportCard';

/**
 * Guardian-message compose/inbox helpers. Pure functions only: the caller
 * passes role-scoped arrays (office sees all students/fees, a teacher only
 * the basic roster and no fees, a guardian only their linked children).
 */

export const GUARDIAN_MESSAGE_TYPES: Array<{
  key: GuardianMessageType;
  bn: string;
  en: string;
}> = [
  { key: 'notice', bn: 'নোটিশ', en: 'Notice' },
  { key: 'dues', bn: 'বকেয়া', en: 'Dues' },
  { key: 'result', bn: 'ফলাফল', en: 'Result' },
  { key: 'general', bn: 'সাধারণ', en: 'General' },
];

export function guardianMessageTypeLabel(type: GuardianMessageType, lang: 'bn' | 'en'): string {
  const meta = GUARDIAN_MESSAGE_TYPES.find((t) => t.key === type);
  return meta ? (lang === 'bn' ? meta.bn : meta.en) : type;
}

const bnNumber = (value: number): string =>
  Math.round(value).toLocaleString('bn-BD', { maximumFractionDigits: 0 });

export interface CurrentMonthDueOption {
  periodKey: string;
  expectedAmount: number;
  academicYear?: string;
}

/**
 * Compute remaining unspent advance accumulated BEFORE `periodKey`
 * across monthly tuition entries, spending advance against any earlier
 * unpaid dues chronologically before applying it to `periodKey`.
 */
function remainingMonthlyAdvanceBefore(
  studentId: string,
  feePayments: FeePayment[],
  targetPeriodKey: string,
  academicYear?: string
): number {
  const scopedPayments = filterPaymentsForAcademicYear(feePayments, academicYear);
  const monthlyByPeriod = new Map<string, FeePayment[]>();
  for (const payment of scopedPayments) {
    if (payment.studentId !== studentId) continue;
    if (payment.feeType !== 'monthly') continue;
    if (!payment.periodKey || payment.periodKey >= targetPeriodKey) continue;
    const rows = monthlyByPeriod.get(payment.periodKey) || [];
    rows.push(payment);
    monthlyByPeriod.set(payment.periodKey, rows);
  }
  const periods = Array.from(monthlyByPeriod.keys()).sort((a, b) => a.localeCompare(b));
  let advancePool = 0;
  for (const pk of periods) {
    const summary = summarizeFeeLedger(monthlyByPeriod.get(pk) || [], 0);
    if (summary.advanceAmount > 0) {
      advancePool += summary.advanceAmount;
    } else if (summary.dueAmount > 0 && advancePool > 0) {
      const covered = Math.min(advancePool, summary.dueAmount);
      advancePool -= covered;
    }
  }
  return Math.max(0, advancePool);
}

/**
 * Net due for a specific month (`YYYY-MM`): if ledger entries exist for
 * that month, uses the ledger summary; otherwise charges `expectedAmount`.
 * Any unspent advance carried forward from earlier months offsets the due.
 */
export function studentMonthlyDueNet(
  studentId: string,
  feePayments: FeePayment[],
  periodKey: string,
  expectedAmount: number,
  academicYear?: string
): number {
  const derivedYear =
    academicYear || (/^\d{4}/.test(periodKey) ? periodKey.slice(0, 4) : undefined);
  const scopedPayments = filterPaymentsForAcademicYear(feePayments, derivedYear);
  const monthRows = scopedPayments.filter(
    (p) => p.studentId === studentId && p.feeType === 'monthly' && p.periodKey === periodKey
  );
  const baseDue =
    monthRows.length > 0
      ? summarizeFeeLedger(monthRows, expectedAmount).dueAmount
      : Math.max(0, Math.round(expectedAmount));
  if (baseDue <= 0) return 0;
  const carryAdvance = remainingMonthlyAdvanceBefore(
    studentId,
    scopedPayments,
    periodKey,
    derivedYear
  );
  return Math.max(0, baseDue - carryAdvance);
}

/**
 * Outstanding dues for one student across every fee period present in the
 * ledger (plus an optional current-month charge when no ledger entry exists).
 */
export function studentDuesTotal(
  studentId: string,
  feePayments: FeePayment[],
  yearOrCurrentMonth?: string | CurrentMonthDueOption
): number {
  const currentMonth =
    typeof yearOrCurrentMonth === 'object' && yearOrCurrentMonth !== null
      ? yearOrCurrentMonth
      : undefined;
  const academicYear =
    typeof yearOrCurrentMonth === 'string'
      ? yearOrCurrentMonth
      : currentMonth?.academicYear ||
        (currentMonth?.periodKey && /^\d{4}/.test(currentMonth.periodKey)
          ? currentMonth.periodKey.slice(0, 4)
          : undefined);

  const scopedPayments = filterPaymentsForAcademicYear(feePayments, academicYear);
  const byPeriod = new Map<string, FeePayment[]>();
  for (const payment of scopedPayments) {
    if (payment.studentId !== studentId) continue;
    const key = `${payment.feeType}:${payment.periodKey}`;
    const rows = byPeriod.get(key) || [];
    rows.push(payment);
    byPeriod.set(key, rows);
  }

  let total = 0;
  let currentMonthKeyIncluded = false;
  let advancePool = 0;

  const monthlyKeys = Array.from(byPeriod.keys())
    .filter((k) => k.startsWith('monthly:'))
    .sort((a, b) => a.localeCompare(b));

  for (const key of monthlyKeys) {
    const pk = key.slice('monthly:'.length);
    if (currentMonth && pk === currentMonth.periodKey) {
      currentMonthKeyIncluded = true;
    }
    const summary = summarizeFeeLedger(
      byPeriod.get(key) || [],
      currentMonth && pk === currentMonth.periodKey ? currentMonth.expectedAmount : 0
    );
    if (summary.advanceAmount > 0) {
      advancePool += summary.advanceAmount;
    } else if (summary.dueAmount > 0) {
      const covered = Math.min(advancePool, summary.dueAmount);
      advancePool -= covered;
      total += summary.dueAmount - covered;
    }
  }

  if (currentMonth && !currentMonthKeyIncluded && currentMonth.expectedAmount > 0) {
    const monthDue = Math.max(0, Math.round(currentMonth.expectedAmount));
    const covered = Math.min(advancePool, monthDue);
    advancePool -= covered;
    total += monthDue - covered;
  }

  for (const [key, rows] of byPeriod.entries()) {
    if (key.startsWith('monthly:')) continue;
    total += summarizeFeeLedger(rows, 0).dueAmount;
  }

  return total;
}

/** Latest published result for a student (unpublished marks never leak). */
export function latestPublishedResult(
  studentId: string,
  examResults: ExamResult[]
): ExamResult | null {
  const rows = examResults.filter((r) => r.studentId === studentId && isPublishedResult(r));
  if (rows.length === 0) return null;
  const millis = (r: ExamResult) => {
    const ts = r.updatedAt as { toMillis?: () => number } | null | undefined;
    return typeof ts?.toMillis === 'function' ? ts.toMillis() : 0;
  };
  return rows.sort((a, b) => millis(b) - millis(a))[0];
}

export interface GuardianMessageDraft {
  titleBn: string;
  bodyBn: string;
}

/**
 * Easy-compose templates. Dues/result bodies are personalised per student
 * and are only ever written into that student's own message document.
 */
export function guardianMessageTemplate(
  type: GuardianMessageType,
  student: Pick<StudentAdmission, 'nameBn'>,
  context: { duesTotal?: number; result?: ExamResult | null } = {}
): GuardianMessageDraft {
  const name = student.nameBn || 'আপনার সন্তান';
  switch (type) {
    case 'dues': {
      const amount = Math.max(0, Math.round(context.duesTotal || 0));
      return {
        titleBn: 'বকেয়া ফি পরিশোধের অনুরোধ',
        bodyBn:
          amount > 0
            ? `আসসালামু আলাইকুম। ${name}-এর হিসাবে বকেয়া আছে ৳${bnNumber(amount)}। অনুগ্রহ করে অফিসে এসে বা যোগাযোগ করে পরিশোধ করুন। ধন্যবাদ।`
            : `আসসালামু আলাইকুম। ${name}-এর ফি সম্পর্কে জানতে অনুগ্রহ করে মাদ্রাসা অফিসে যোগাযোগ করুন। ধন্যবাদ।`,
      };
    }
    case 'result': {
      const result = context.result;
      if (!result) {
        return {
          titleBn: 'পরীক্ষার ফলাফল',
          bodyBn: `আসসালামু আলাইকুম। ${name}-এর পরীক্ষার ফলাফল প্রকাশিত হয়েছে। অ্যাপের “ফলাফল ও মার্কশিট” অংশে দেখুন। ধন্যবাদ।`,
        };
      }
      const merit =
        typeof result.meritPosition === 'number' && result.meritPosition > 0
          ? `, মেধাক্রম ${bnNumber(result.meritPosition)}`
          : '';
      return {
        titleBn: 'পরীক্ষার ফলাফল প্রকাশিত হয়েছে',
        bodyBn:
          `আসসালামু আলাইকুম। ${name}-এর ${examTermLabel(resultTerm(result), 'bn')} পরীক্ষা ${bnNumber(Number(result.examYear) || 0)}-এর ফলাফল: ` +
          `মোট ${bnNumber(result.totalObtained)}/${bnNumber(result.totalFullMarks)}, গড় ${averagePercent(result).toLocaleString('bn-BD')}%, ` +
          `গ্রেড ${result.letterGrade} (GPA ${result.gpa.toFixed(2)})${merit}, ${result.passed ? 'উত্তীর্ণ' : 'অনুত্তীর্ণ'}। ` +
          `বিস্তারিত মার্কশিট অ্যাপের “ফলাফল ও মার্কশিট” অংশে দেখুন। ধন্যবাদ।`,
      };
    }
    case 'notice':
      return {
        titleBn: 'মাদ্রাসার নোটিশ',
        bodyBn: `আসসালামু আলাইকুম। ${name}-এর অভিভাবকের জন্য মাদ্রাসা থেকে একটি নোটিশ দেওয়া হলো। অনুগ্রহ করে পড়ুন। ধন্যবাদ।`,
      };
    default:
      return {
        titleBn: 'মাদ্রাসা থেকে বার্তা',
        bodyBn: `আসসালামু আলাইকুম। ${name}-এর বিষয়ে মাদ্রাসা অফিস থেকে এই বার্তা পাঠানো হলো। ধন্যবাদ।`,
      };
  }
}

export interface GuardianMessageRecipient {
  student: StudentAdmission;
  titleBn: string;
  bodyBn: string;
}

/**
 * Resolve who actually receives a compose action. Dues messages go only to
 * students with recorded dues; result messages only to students with a
 * published result — so an easy-compose tap can never announce a figure
 * that does not exist or leak unpublished marks.
 */
export function resolveGuardianMessageRecipients(input: {
  type: GuardianMessageType;
  students: StudentAdmission[];
  feePayments: FeePayment[];
  examResults: ExamResult[];
  academicYear?: string;
  /** Current month charge so never-paid students are reached too. */
  currentMonth?: {
    periodKey: string;
    expectedByStudentId: Map<string, number>;
  };
  titleBn: string;
  bodyBn: string;
  personalize: boolean;
}): GuardianMessageRecipient[] {
  const recipients: GuardianMessageRecipient[] = [];
  for (const student of input.students) {
    if (input.type === 'dues') {
      const currentExpected = input.currentMonth?.expectedByStudentId.get(student.id) || 0;
      const duesTotal =
        input.currentMonth && currentExpected > 0
          ? studentDuesTotal(student.id, input.feePayments, {
              periodKey: input.currentMonth.periodKey,
              expectedAmount: currentExpected,
              academicYear: input.academicYear,
            })
          : studentDuesTotal(student.id, input.feePayments, input.academicYear);
      if (duesTotal <= 0) continue;
      const template = guardianMessageTemplate('dues', student, { duesTotal });
      recipients.push({
        student,
        titleBn: input.titleBn.trim() || template.titleBn,
        bodyBn: template.bodyBn,
      });
      continue;
    }
    if (input.type === 'result') {
      const result = latestPublishedResult(student.id, input.examResults);
      if (!result) continue;
      const template = guardianMessageTemplate('result', student, { result });
      recipients.push({
        student,
        titleBn: input.titleBn.trim() || template.titleBn,
        bodyBn: template.bodyBn,
      });
      continue;
    }
    const template = guardianMessageTemplate(input.type, student);
    recipients.push({
      student,
      titleBn: input.titleBn.trim() || template.titleBn,
      bodyBn: input.personalize
        ? template.bodyBn
        : input.bodyBn.trim() || template.bodyBn,
    });
  }
  return recipients;
}

function messageMillis(message: GuardianMessage): number {
  const ts = message.createdAt as { toMillis?: () => number } | null | undefined;
  return typeof ts?.toMillis === 'function' ? ts.toMillis() : 0;
}

/** Newest first; dateKey breaks ties for pending server timestamps. */
export function sortGuardianMessages(messages: GuardianMessage[]): GuardianMessage[] {
  return [...messages].sort((a, b) => {
    const diff = messageMillis(b) - messageMillis(a);
    if (diff !== 0) return diff;
    return (b.dateKey || '').localeCompare(a.dateKey || '');
  });
}

export function unreadGuardianMessageCount(
  messages: GuardianMessage[],
  reads: GuardianMessageRead[],
  guardianUid: string
): number {
  const readIds = new Set(
    reads.filter((r) => r.guardianUid === guardianUid).map((r) => r.messageId)
  );
  return messages.filter((m) => !readIds.has(m.id)).length;
}

export interface DuesReminderPlan {
  /** Students with dues who have NOT been reminded today. */
  recipients: GuardianMessageRecipient[];
  /** Students with dues already reminded today (skipped to avoid duplicates). */
  alreadyRemindedToday: StudentAdmission[];
  totalDues: number;
}

/**
 * One-click dues reminder plan for office: every student (or one class)
 * with recorded dues gets their own personalised message, except students
 * already sent a dues message today — those are reported separately so
 * the office sees exactly who was skipped and why.
 */
export function duesReminderPlan(input: {
  students: StudentAdmission[];
  feePayments: FeePayment[];
  messages: GuardianMessage[];
  dateKey: string;
  classId?: string;
  academicYear?: string;
  currentMonth?: {
    periodKey: string;
    expectedByStudentId: Map<string, number>;
  };
}): DuesReminderPlan {
  const remindedToday = new Set(
    input.messages
      .filter((m) => m.type === 'dues' && m.dateKey === input.dateKey)
      .map((m) => m.studentId)
  );
  const scoped = input.classId
    ? input.students.filter((s) => s.classId === input.classId)
    : input.students;
  const recipients: GuardianMessageRecipient[] = [];
  const alreadyRemindedToday: StudentAdmission[] = [];
  let totalDues = 0;
  for (const student of scoped) {
    if (
      student.enrollmentStatus === 'archived' ||
      student.enrollmentStatus === 'dropped' ||
      student.enrollmentStatus === 'transferred'
    ) {
      continue;
    }
    const currentExpected = input.currentMonth?.expectedByStudentId.get(student.id) || 0;
    const duesTotal =
      input.currentMonth && currentExpected > 0
        ? studentDuesTotal(student.id, input.feePayments, {
            periodKey: input.currentMonth.periodKey,
            expectedAmount: currentExpected,
            academicYear: input.academicYear,
          })
        : studentDuesTotal(student.id, input.feePayments, input.academicYear);
    if (duesTotal <= 0) continue;
    totalDues += duesTotal;
    if (remindedToday.has(student.id)) {
      alreadyRemindedToday.push(student);
      continue;
    }
    const template = guardianMessageTemplate('dues', student, { duesTotal });
    recipients.push({ student, titleBn: template.titleBn, bodyBn: template.bodyBn });
  }
  return { recipients, alreadyRemindedToday, totalDues };
}
