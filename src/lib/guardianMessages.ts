import type {
  ExamResult,
  FeePayment,
  GuardianMessage,
  GuardianMessageRead,
  GuardianMessageType,
  StudentAdmission,
} from '../types/madrasa';
import { summarizeFeeLedger } from './feeLedger';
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

export interface CurrentMonthDue {
  /** Monthly period key, e.g. "2026-12". */
  periodKey: string;
  /** This student's monthly fee for that month (sibling factor applied). */
  expectedAmount: number;
}

/**
 * Chronological order of fee periods so an advance from an earlier
 * period can be carried into a later due. Monthly keys are YYYY-MM;
 * admission/session/development sit at the start of their year and exam
 * terms at their rough place in the year.
 */
function periodOrderKey(feeType: string, periodKey: string): string {
  const monthly = /^(\d{4})-(\d{2})$/.exec(periodKey);
  if (feeType === 'monthly' && monthly) return `${monthly[1]}-${monthly[2]}-2`;
  const year = /(\d{4})/.exec(periodKey)?.[1] || '0000';
  if (feeType === 'exam') {
    const month = periodKey.startsWith('first-term')
      ? '03'
      : periodKey.startsWith('half-yearly')
        ? '06'
        : periodKey.startsWith('pre-test')
          ? '10'
          : '12';
    return `${year}-${month}-3`;
  }
  return `${year}-00-1`;
}

interface PeriodDueNet {
  key: string;
  /** Due left after earlier advance has been spent on this period. */
  netDue: number;
}

/**
 * Per-period dues with advance carry-forward: overpayment in an earlier
 * period is spent on the next period's due (once, in order), so a
 * guardian is never asked for money the office already holds. Ledger
 * entries themselves are never changed. When `currentMonth` is given
 * and that month has no ledger entry at all, the month's fee counts as
 * due — a student who never paid must still appear in dues lists and
 * reminders. If an entry exists, the ledger snapshot alone decides, so
 * nothing is double-counted.
 */
function studentPeriodDuesNet(
  studentId: string,
  feePayments: FeePayment[],
  currentMonth?: CurrentMonthDue
): PeriodDueNet[] {
  const byPeriod = new Map<string, FeePayment[]>();
  for (const payment of feePayments) {
    if (payment.studentId !== studentId) continue;
    const key = `${payment.feeType}:${payment.periodKey}`;
    const rows = byPeriod.get(key) || [];
    rows.push(payment);
    byPeriod.set(key, rows);
  }
  const periods = [...byPeriod.entries()].map(([key, rows]) => {
    const summary = summarizeFeeLedger(rows, 0);
    return {
      key,
      order: periodOrderKey(rows[0].feeType, rows[0].periodKey),
      due: summary.dueAmount,
      advance: summary.advanceAmount,
    };
  });
  if (
    currentMonth &&
    currentMonth.expectedAmount > 0 &&
    !byPeriod.has(`monthly:${currentMonth.periodKey}`)
  ) {
    periods.push({
      key: `monthly:${currentMonth.periodKey}`,
      order: periodOrderKey('monthly', currentMonth.periodKey),
      due: Math.max(0, Math.round(currentMonth.expectedAmount)),
      advance: 0,
    });
  }
  periods.sort((a, b) => a.order.localeCompare(b.order) || a.key.localeCompare(b.key));
  let carryAdvance = 0;
  return periods.map((period) => {
    const spent = Math.min(carryAdvance, period.due);
    carryAdvance = carryAdvance - spent + period.advance;
    return { key: period.key, netDue: period.due - spent };
  });
}

/**
 * Outstanding dues for one student across every fee period, net of
 * advance carried forward from earlier periods. Pass `currentMonth`
 * where the student's class fee is known so a month with no entry yet
 * still counts; without it only recorded periods are summed.
 */
export function studentDuesTotal(
  studentId: string,
  feePayments: FeePayment[],
  currentMonth?: CurrentMonthDue
): number {
  return studentPeriodDuesNet(studentId, feePayments, currentMonth).reduce(
    (sum, period) => sum + period.netDue,
    0
  );
}

/**
 * One month's due after earlier advance has been spent on it — what a
 * guardian dashboard shows for the current month.
 */
export function studentMonthlyDueNet(
  studentId: string,
  feePayments: FeePayment[],
  periodKey: string,
  expectedAmount: number
): number {
  const periods = studentPeriodDuesNet(studentId, feePayments, {
    periodKey,
    expectedAmount,
  });
  return periods.find((p) => p.key === `monthly:${periodKey}`)?.netDue ?? 0;
}

export interface CurrentMonthDuesByStudent {
  periodKey: string;
  expectedByStudentId: Map<string, number>;
}

function currentMonthFor(
  studentId: string,
  currentMonth?: CurrentMonthDuesByStudent
): CurrentMonthDue | undefined {
  if (!currentMonth) return undefined;
  const expectedAmount = currentMonth.expectedByStudentId.get(studentId);
  if (!expectedAmount || expectedAmount <= 0) return undefined;
  return { periodKey: currentMonth.periodKey, expectedAmount };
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
  titleBn: string;
  bodyBn: string;
  personalize: boolean;
  /** Current month fee per student, so never-paid students are reached too. */
  currentMonth?: CurrentMonthDuesByStudent;
}): GuardianMessageRecipient[] {
  const recipients: GuardianMessageRecipient[] = [];
  for (const student of input.students) {
    if (input.type === 'dues') {
      const duesTotal = studentDuesTotal(student.id, input.feePayments, currentMonthFor(student.id, input.currentMonth));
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
  /** Current month fee per student, so never-paid students are reminded too. */
  currentMonth?: CurrentMonthDuesByStudent;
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
    const duesTotal = studentDuesTotal(student.id, input.feePayments, currentMonthFor(student.id, input.currentMonth));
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
