import { useMemo, useState } from 'react';
import { BellRing, CheckCheck, Mail, MailOpen, Send, Trash2 } from 'lucide-react';
import {
  GUARDIAN_MESSAGE_TYPES,
  guardianMessageTypeLabel,
  duesReminderPlan,
  resolveGuardianMessageRecipients,
  sortGuardianMessages,
  unreadGuardianMessageCount,
} from '../lib/guardianMessages';
import { formatNumber } from '../lib/i18n';
import { Sparkles } from 'lucide-react';
import { expectedMonthlyFeeByStudentId } from '../lib/dues';
import {
  buildCongratulatoryPromotionMessage,
  buildMadrasaPromotionNoticeText,
  isPromotedStudent,
} from '../lib/promotionLifecycle';
import { buildAppShareMessage, buildGuardianAppGuideBlock } from '../lib/v2/appShareGuide';
import { GuardianRequestBox } from './v2/GuardianRequestBox';
import { countPendingGuardianRequests } from '../lib/v2/guardianRequests';
import type {
  AcademicClass,
  ExamResult,
  FeePayment,
  GuardianMessage,
  GuardianMessagePayload,
  GuardianMessageRead,
  GuardianMessageType,
  GuardianRequest,
  GuardianRequestPayload,
  GuardianRequestStatus,
  LangMode,
  StaffRole,
  StudentAdmission,
} from '../types/madrasa';

interface GuardianMessagesViewProps {
  lang: LangMode;
  academicYear?: string;
  madrasaNameBn?: string;
  classes: AcademicClass[];
  /** Role-scoped: office = all students, teacher = basic roster, guardian = linked children. */
  students: StudentAdmission[];
  feePayments: FeePayment[];
  examResults: ExamResult[];
  messages: GuardianMessage[];
  reads: GuardianMessageRead[];
  currentUid: string;
  /** Null for guardians (inbox only). */
  senderRole: StaffRole | null;
  /** Teacher edit scope; null means office (all classes). */
  assignedClassIds: string[] | null;
  isAdmin: boolean;
  isGuardian: boolean;
  onSend: (recipients: GuardianMessagePayload[]) => Promise<void>;
  onMarkRead: (message: GuardianMessage) => Promise<void>;
  onDelete: (message: GuardianMessage) => Promise<void>;
  onNotify?: (msg: string) => void;
  /** v2.00 Two-way Guardian Request Box props. */
  guardianRequests?: GuardianRequest[];
  guardianDisplayName?: string;
  onSubmitGuardianRequest?: (payload: GuardianRequestPayload) => Promise<void>;
  onRespondGuardianRequest?: (
    request: GuardianRequest,
    status: GuardianRequestStatus,
    replyText: string
  ) => Promise<void>;
  onDeleteGuardianRequest?: (request: GuardianRequest) => Promise<void>;
}

type Scope = 'all' | 'class' | 'promoted' | 'student';

const TYPE_BADGE: Record<GuardianMessageType, string> = {
  notice: 'bg-sky-50 text-sky-700 border-sky-200',
  dues: 'bg-red-50 text-red-700 border-red-200',
  result: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  general: 'bg-slate-50 text-slate-700 border-slate-200',
};

function messageDateLabel(message: GuardianMessage, lang: LangMode): string {
  const ts = message.createdAt as { toDate?: () => Date } | null | undefined;
  const date = typeof ts?.toDate === 'function' ? ts.toDate() : null;
  if (date) {
    return date.toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  }
  return message.dateKey || '';
}

export function GuardianMessagesView({
  lang,
  academicYear,
  madrasaNameBn = 'মাদ্রাসা',
  classes,
  students,
  feePayments,
  examResults,
  messages,
  reads,
  currentUid,
  senderRole,
  assignedClassIds,
  isAdmin,
  isGuardian,
  onSend,
  onMarkRead,
  onDelete,
  onNotify,
  guardianRequests = [],
  guardianDisplayName = '',
  onSubmitGuardianRequest,
  onRespondGuardianRequest,
  onDeleteGuardianRequest,
}: GuardianMessagesViewProps) {
  const bn = lang === 'bn';
  const [sectionMode, setSectionMode] = useState<'messages' | 'requests'>('messages');
  const pendingReqCount = countPendingGuardianRequests(guardianRequests);
  const canUseRequestBox =
    isGuardian ||
    senderRole === 'admin' ||
    senderRole === 'head_teacher' ||
    senderRole === 'moderator';
  const sortedClasses = useMemo(
    () => [...classes].sort((a, b) => a.order - b.order),
    [classes]
  );
  const sendableClasses = useMemo(
    () =>
      assignedClassIds
        ? sortedClasses.filter((c) => assignedClassIds.includes(c.id))
        : sortedClasses,
    [sortedClasses, assignedClassIds]
  );
  const sendableStudents = useMemo(
    () =>
      students
        .filter(
          (s) =>
            s.enrollmentStatus !== 'archived' &&
            s.enrollmentStatus !== 'dropped' &&
            s.enrollmentStatus !== 'transferred' &&
            s.enrollmentStatus !== 'graduated' &&
            (!assignedClassIds || assignedClassIds.includes(s.classId))
        )
        .sort((a, b) => (a.classRoll ?? 9999) - (b.classRoll ?? 9999)),
    [students, assignedClassIds]
  );

  // Same dues rule as the dashboard/fees page: current month's fee
  // counts even when a student has no ledger entry yet.
  const currentMonthDuesInput = useMemo(() => {
    // Dhaka calendar month, and the period key is always YYYY-MM of the
    // current month (academicYear may be like "2026-2027", which must not
    // leak into the period key or the dues count is wrong from the start).
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find((x) => x.type === 'year')?.value || String(new Date().getFullYear());
    const month = parts.find((x) => x.type === 'month')?.value || '01';
    return {
      periodKey: `${year}-${month}`,
      expectedByStudentId: expectedMonthlyFeeByStudentId(sendableStudents, classes, academicYear),
    };
  }, [sendableStudents, classes, academicYear]);

  const [scope, setScope] = useState<Scope>(() => (assignedClassIds ? 'class' : 'all'));
  const [classId, setClassId] = useState<string>(sendableClasses[0]?.id || '');
  const [studentId, setStudentId] = useState<string>('');
  const [type, setType] = useState<GuardianMessageType>('notice');
  const [titleBn, setTitleBn] = useState('');
  const [bodyBn, setBodyBn] = useState('');
  const [includeAppGuide, setIncludeAppGuide] = useState(true);
  const [personalizePromo, setPersonalizePromo] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<'all' | GuardianMessageType>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<{
    message: string;
    confirmLabel: string;
    danger?: boolean;
    action: () => void | Promise<void>;
  } | null>(null);

  const effectiveClassId = sendableClasses.some((c) => c.id === classId)
    ? classId
    : sendableClasses[0]?.id || '';
  const classStudents = useMemo(
    () => sendableStudents.filter((s) => s.classId === effectiveClassId),
    [sendableStudents, effectiveClassId]
  );
  const effectiveStudentId = classStudents.some((s) => s.id === studentId)
    ? studentId
    : classStudents[0]?.id || '';

  const promotedStudents = useMemo(
    () => sendableStudents.filter((s) => isPromotedStudent(s)),
    [sendableStudents]
  );

  const scopedStudents = useMemo(() => {
    if (scope === 'all') return sendableStudents;
    if (scope === 'class') return classStudents;
    if (scope === 'promoted') return promotedStudents;
    return classStudents.filter((s) => s.id === effectiveStudentId);
  }, [scope, sendableStudents, classStudents, promotedStudents, effectiveStudentId]);

  const withGuideBody = (raw: string) => {
    if (!includeAppGuide) return raw;
    const suffix = buildGuardianAppGuideBlock({ lang: 'bn', compact: true });
    if (raw.includes('An-Nahda-Madrasa.apk')) return raw;
    const combined = `${raw}${suffix}`;
    return combined.length <= 1000 ? combined : raw;
  };

  const recipients = useMemo(
    () => {
      if (!senderRole) return [];
      if (scope === 'promoted' && personalizePromo && type === 'notice') {
        return scopedStudents.map((student) => {
          const tpl = buildCongratulatoryPromotionMessage({
            student,
            classes,
            madrasaNameBn,
            examResults,
            lang,
          });
          return {
            student,
            titleBn: tpl.titleBn,
            bodyBn: withGuideBody(tpl.bodyBn),
          };
        });
      }
      return resolveGuardianMessageRecipients({
        type,
        students: scopedStudents,
        feePayments,
        examResults,
        academicYear,
        currentMonth: currentMonthDuesInput,
        titleBn,
        bodyBn,
        personalize: false,
      }).map((r) => ({ ...r, bodyBn: withGuideBody(r.bodyBn) }));
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [senderRole, scope, personalizePromo, classes, madrasaNameBn, lang, type, scopedStudents, feePayments, examResults, academicYear, currentMonthDuesInput, titleBn, bodyBn, includeAppGuide]
  );

  const applyPromotionTemplate = () => {
    setType('notice');
    setError(null);
    if (scope === 'promoted' && promotedStudents.length > 0) {
      setPersonalizePromo(true);
      const targetYear =
        promotedStudents[0].promotedToYear ||
        promotedStudents[0].academicYear ||
        academicYear ||
        '';
      const notice = buildMadrasaPromotionNoticeText({
        promotedStudents,
        classes,
        madrasaNameBn,
        targetYear,
      });
      setTitleBn(notice.titleBn);
      setBodyBn(notice.bodyBn);
      return;
    }
    const targetStu =
      scopedStudents.find((s) => isPromotedStudent(s)) || scopedStudents[0];
    if (targetStu) {
      const tpl = buildCongratulatoryPromotionMessage({
        student: targetStu,
        classes,
        madrasaNameBn,
        examResults,
        lang,
      });
      setPersonalizePromo(false);
      setTitleBn(tpl.titleBn);
      setBodyBn(tpl.bodyBn);
    }
  };

  const [duesClassId, setDuesClassId] = useState<string>('');
  const [duesSending, setDuesSending] = useState(false);
  const todayDateKey = useMemo(() => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka', year: 'numeric', month: '2-digit', day: '2-digit',
    }).formatToParts(new Date());
    const get = (t: string) => parts.find((x) => x.type === t)?.value || '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  }, []);
  const isOfficeSender =
    senderRole === 'admin' || senderRole === 'head_teacher' || senderRole === 'moderator';
  const duesPlan = useMemo(
    () =>
      isOfficeSender
        ? duesReminderPlan({
            students: sendableStudents,
            feePayments,
            messages,
            dateKey: todayDateKey,
            classId: duesClassId || undefined,
            academicYear,
            currentMonth: currentMonthDuesInput,
          })
        : null,
    [isOfficeSender, sendableStudents, feePayments, messages, todayDateKey, duesClassId, academicYear, currentMonthDuesInput]
  );

  const handleDuesReminder = () => {
    if (!duesPlan || duesPlan.recipients.length === 0 || duesSending) return;
    const skipped = duesPlan.alreadyRemindedToday.length;
    setConfirmDialog({
      message: bn
        ? `${formatNumber(duesPlan.recipients.length, 'bn')} জন শিক্ষার্থীর অভিভাবককে বকেয়া মনে করানো বার্তা পাঠানো হবে।${skipped > 0 ? ` আজকে ইতিমধ্যে পাঠানো ${formatNumber(skipped, 'bn')} জনকে আবার পাঠানো হবে না।` : ''} পাঠাবেন?`
        : `Send dues reminders to ${duesPlan.recipients.length} guardian(s)?${skipped > 0 ? ` ${skipped} already reminded today will be skipped.` : ''}`,
      confirmLabel: bn ? 'হ্যাঁ, পাঠান' : 'Yes, send',
      action: () => void sendDuesReminder(),
    });
  };

  const sendDuesReminder = async () => {
    if (!duesPlan || duesPlan.recipients.length === 0 || duesSending) return;
    setDuesSending(true);
    setError(null);
    try {
      await onSend(
        duesPlan.recipients.map((r) => ({
          studentId: r.student.id,
          classId: r.student.classId,
          type: 'dues' as const,
          titleBn: r.titleBn,
          bodyBn: withGuideBody(r.bodyBn),
        }))
      );
      onNotify?.(
        bn
          ? `${formatNumber(duesPlan.recipients.length, 'bn')} জন অভিভাবককে বকেয়া বার্তা পাঠানো হয়েছে`
          : `Dues reminders sent to ${duesPlan.recipients.length} guardian(s)`
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : bn ? 'বার্তা পাঠানো যায়নি' : 'Could not send'
      );
    } finally {
      setDuesSending(false);
    }
  };

  const sortedMessages = useMemo(() => sortGuardianMessages(messages), [messages]);
  const visibleMessages = useMemo(
    () =>
      typeFilter === 'all'
        ? sortedMessages
        : sortedMessages.filter((m) => m.type === typeFilter),
    [sortedMessages, typeFilter]
  );
  const readIds = useMemo(
    () =>
      new Set(
        reads.filter((r) => r.guardianUid === currentUid).map((r) => r.messageId)
      ),
    [reads, currentUid]
  );
  const unreadCount = isGuardian
    ? unreadGuardianMessageCount(messages, reads, currentUid)
    : 0;
  const studentName = (id: string) => {
    const stu = students.find((s) => s.id === id);
    return stu ? (bn ? stu.nameBn : stu.nameEn || stu.nameBn) : '';
  };
  const className = (id: string) => {
    const cls = classes.find((c) => c.id === id);
    return cls ? (bn ? cls.nameBn : cls.nameEn) : id;
  };

  // Staff sent list grouped by send batch.
  const sentBatches = useMemo(() => {
    if (isGuardian) return [];
    const byBatch = new Map<string, GuardianMessage[]>();
    for (const message of sortedMessages) {
      const rows = byBatch.get(message.batchId) || [];
      rows.push(message);
      byBatch.set(message.batchId, rows);
    }
    return Array.from(byBatch.values());
  }, [isGuardian, sortedMessages]);
  const readMessageIds = useMemo(
    () => new Set(reads.map((r) => r.messageId)),
    [reads]
  );

  const handleSend = () => {
    if (sending) return;
    if (type !== 'dues' && type !== 'result') {
      if (!titleBn.trim()) {
        setError(bn ? 'অনুগ্রহ করে বার্তার একটি শিরোনাম লিখুন।' : 'Please enter a message title.');
        return;
      }
      if (!bodyBn.trim()) {
        setError(bn ? 'অনুগ্রহ করে বার্তার মূল বক্তব্য লিখুন।' : 'Please enter a message body.');
        return;
      }
    }
    if (recipients.length === 0) {
      setError(bn ? 'এই নির্বাচন অনুযায়ী কোনো প্রাপক পাওয়া যায়নি।' : 'No recipients match your selection.');
      return;
    }
    setError(null);
    setConfirmDialog({
      message: bn
        ? `${formatNumber(recipients.length, 'bn')} জন শিক্ষার্থীর অভিভাবককে বার্তা পাঠানো হবে। পাঠাবেন?`
        : `Send this message to ${recipients.length} student guardian(s)?`,
      confirmLabel: bn ? 'হ্যাঁ, পাঠান' : 'Yes, send',
      action: () => void sendMessage(),
    });
  };

  const sendMessage = async () => {
    if (recipients.length === 0 || sending) return;
    setSending(true);
    setError(null);
    try {
      await onSend(
        recipients.map((r) => ({
          studentId: r.student.id,
          classId: r.student.classId,
          type,
          titleBn: r.titleBn,
          bodyBn: r.bodyBn,
        }))
      );
      setTitleBn('');
      setBodyBn('');
      onNotify?.(
        bn
          ? `${formatNumber(recipients.length, 'bn')} জন অভিভাবককে বার্তা পাঠানো হয়েছে`
          : `Message sent to ${recipients.length} guardian(s)`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'বার্তা পাঠানো যায়নি'
            : 'Could not send the message'
      );
    } finally {
      setSending(false);
    }
  };

  const openMessage = (message: GuardianMessage) => {
    setOpenId((prev) => (prev === message.id ? null : message.id));
    if (isGuardian && !readIds.has(message.id)) {
      void onMarkRead(message).catch(() => undefined);
    }
  };

  const markAllRead = async () => {
    for (const message of sortedMessages) {
      if (!readIds.has(message.id)) {
        await onMarkRead(message).catch(() => undefined);
      }
    }
  };

  return (
    <div className="space-y-6">
      {confirmDialog && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={bn ? 'নিশ্চিত করুন' : 'Confirm'}>
          <div className="bg-white rounded-2xl w-full max-w-md p-6 space-y-5 shadow-xl">
            <p className="text-base leading-relaxed text-slate-900">{confirmDialog.message}</p>
            <div className="flex gap-3">
              <button type="button" onClick={() => setConfirmDialog(null)} className="min-h-[52px] flex-1 px-4 py-3 text-base font-bold text-slate-800 bg-slate-100 rounded-xl cursor-pointer">
                {bn ? 'না, বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => { const a = confirmDialog.action; setConfirmDialog(null); void a(); }}
                className={`min-h-[52px] flex-1 px-4 py-3 text-base font-bold text-white rounded-xl cursor-pointer ${confirmDialog.danger ? 'bg-red-700' : 'bg-[#136F46]'}`}
              >
                {confirmDialog.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
      <section className="bg-white border border-slate-200 rounded-xl p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Mail className="w-4 h-4 text-[#092C44]" />
              <span>{bn ? 'অভিভাবক যোগাযোগ কেন্দ্র' : 'Guardian Communication Hub'}</span>
              {unreadCount > 0 && (
                <span className="inline-flex items-center gap-1 text-xs font-bold text-white bg-red-600 rounded-full px-2 py-0.5">
                  <BellRing className="w-3 h-3" />
                  {bn
                    ? `${formatNumber(unreadCount, 'bn')}টি নতুন`
                    : `${unreadCount} unread`}
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              {isGuardian
                ? bn
                  ? 'আপনার সন্তানের বিষয়ে মাদ্রাসা থেকে পাঠানো বার্তা দেখুন অথবা অফিসে মতামত/আবেদন পাঠান।'
                  : 'Read messages from the madrasa or send feedback and requests to the office.'
                : assignedClassIds
                  ? bn
                    ? `আপনার দায়িত্বের শ্রেণির (${sendableClasses.map((c) => c.nameBn).join(', ') || 'নির্ধারিত শ্রেণি'}) অভিভাবকদের সরাসরি বার্তা পাঠান।`
                    : `Send messages to guardians of your assigned classes (${sendableClasses.map((c) => c.nameEn).join(', ') || 'assigned classes'}).`
                  : bn
                    ? 'অভিভাবকদের বার্তা পাঠান এবং তাঁদের মতামত, অভিযোগ ও আবেদনের জবাব দিন।'
                    : 'Send in-app messages and respond to guardian feedback, complaints, and requests.'}
            </p>
          </div>
          {canUseRequestBox && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl shrink-0">
              <button
                type="button"
                onClick={() => setSectionMode('messages')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                  sectionMode === 'messages' ? 'bg-[#092C44] text-white' : 'text-slate-700 hover:text-[#092C44]'
                }`}
              >
                {bn ? 'বার্তা ও তাগাদা' : 'Messages'}
              </button>
              <button
                type="button"
                onClick={() => setSectionMode('requests')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                  sectionMode === 'requests' ? 'bg-[#092C44] text-white' : 'text-slate-700 hover:text-[#092C44]'
                }`}
              >
                {bn
                  ? `মতামত ও আবেদন${pendingReqCount > 0 ? ` (${formatNumber(pendingReqCount, 'bn')})` : ''}`
                  : `Feedback & Requests${pendingReqCount > 0 ? ` (${pendingReqCount})` : ''}`}
              </button>
            </div>
          )}
        </div>
      </section>

      {canUseRequestBox && sectionMode === 'requests' && (
        <GuardianRequestBox
          lang={lang}
          classes={classes}
          students={students}
          requests={guardianRequests}
          isGuardian={isGuardian}
          isOfficeManager={isOfficeSender}
          isAdmin={isAdmin}
          guardianDisplayName={guardianDisplayName}
          onSubmitRequest={async (payload) => {
            if (!onSubmitGuardianRequest) return;
            await onSubmitGuardianRequest(payload);
          }}
          onRespondRequest={async (req, status, replyText) => {
            if (!onRespondGuardianRequest) return;
            await onRespondGuardianRequest(req, status, replyText);
          }}
          onDeleteRequest={async (req) => {
            if (!onDeleteGuardianRequest) return;
            await onDeleteGuardianRequest(req);
          }}
          onNotify={onNotify}
        />
      )}

      {(!canUseRequestBox || sectionMode === 'messages') && isOfficeSender && duesPlan && (
        <section className="bg-red-50 border border-red-200 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-base font-bold text-red-900 flex items-center gap-2">
            <BellRing className="w-5 h-5" />
            <span>{bn ? 'বকেয়া মনে করানো — এক ক্লিকে' : 'Dues reminder — one click'}</span>
          </h3>
          <p className="text-sm text-red-900">
            {bn
              ? `সক্রিয় বকেয়া: ${formatNumber(duesPlan.recipients.length + duesPlan.alreadyRemindedToday.length, 'bn')} জন শিক্ষার্থী, মোট ৳${formatNumber(Math.round(duesPlan.totalDues), 'bn')} (পাঠানো বাকি: ${formatNumber(duesPlan.recipients.length, 'bn')} জন · আজ পাঠানো হয়েছে: ${formatNumber(duesPlan.alreadyRemindedToday.length, 'bn')} জন)। প্রত্যেক অভিভাবক শুধু নিজের সন্তানের বকেয়া দেখবেন।`
              : `Active dues: ${duesPlan.recipients.length + duesPlan.alreadyRemindedToday.length} student(s), total ৳${formatNumber(Math.round(duesPlan.totalDues), 'en')} (pending reminder: ${duesPlan.recipients.length} · sent today: ${duesPlan.alreadyRemindedToday.length}). Each guardian sees only their own child's amount.`}
          </p>
          <div className="flex flex-wrap gap-3 items-end">
            <label className="text-sm font-semibold text-slate-700 flex flex-col gap-1">
              <span>{bn ? 'শ্রেণি' : 'Class'}</span>
              <select
                value={duesClassId}
                onChange={(e) => setDuesClassId(e.target.value)}
                className="w-full sm:w-auto min-h-[48px] px-3 py-2 text-base bg-white border border-slate-300 rounded-lg"
              >
                <option value="">{bn ? 'সব শ্রেণি' : 'All classes'}</option>
                {sortedClasses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {bn ? c.nameBn : c.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              disabled={duesSending || duesPlan.recipients.length === 0}
              onClick={() => void handleDuesReminder()}
              className="min-h-[52px] inline-flex items-center gap-2 px-5 py-3 text-base font-bold text-white bg-red-700 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-5 h-5" />
              <span>
                {duesSending
                  ? bn
                    ? 'পাঠানো হচ্ছে…'
                    : 'Sending…'
                  : bn
                    ? `বকেয়া বার্তা পাঠান (${formatNumber(duesPlan.recipients.length, 'bn')} জন)`
                    : `Send dues reminders (${duesPlan.recipients.length})`}
              </span>
            </button>
          </div>
          {duesPlan.alreadyRemindedToday.length > 0 && (
            <p className="text-sm font-semibold text-amber-800">
              {bn
                ? `আজকে ইতিমধ্যে পাঠানো হয়েছে ${formatNumber(duesPlan.alreadyRemindedToday.length, 'bn')} জনকে — তাদের আবার পাঠানো হবে না।`
                : `${duesPlan.alreadyRemindedToday.length} student(s) already reminded today — they will not be sent again.`}
            </p>
          )}
          {duesPlan.recipients.length === 0 && duesPlan.alreadyRemindedToday.length === 0 && (
            <p className="text-sm text-slate-600">
              {bn ? 'কারো বকেয়া নেই, আলহামদুলিল্লাহ।' : 'No outstanding dues.'}
            </p>
          )}
        </section>
      )}

      {(!canUseRequestBox || sectionMode === 'messages') && senderRole && (
        <section className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
            <Send className="w-4 h-4 text-[#092C44]" />
            <span>{bn ? 'নতুন বার্তা পাঠান' : 'Send a new message'}</span>
          </h3>

          <div className="flex flex-wrap gap-2" role="group" aria-label={bn ? 'কাকে পাঠাবেন' : 'Recipients'}>
            {(
              [
                ['all', assignedClassIds ? (bn ? 'আমার শ্রেণির সবাই' : 'My classes') : bn ? 'সব অভিভাবক' : 'All guardians'],
                ['class', bn ? 'একটি শ্রেণি' : 'One class'],
                ['promoted', bn ? `উত্তীর্ণ শিক্ষার্থী (${formatNumber(promotedStudents.length, 'bn')})` : `Promoted (${promotedStudents.length})`],
                ['student', bn ? 'একজন শিক্ষার্থী' : 'One student'],
              ] as Array<[Scope, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setScope(key);
                  if (key !== 'promoted') setPersonalizePromo(false);
                }}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  scope === key
                    ? 'bg-[#092C44] text-white border-[#092C44]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {scope === 'promoted' && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <p className="text-xs font-bold text-[#136F46] flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>
                    {bn
                      ? `উত্তীর্ণ শিক্ষার্থীর অভিনন্দন বার্তা (${formatNumber(promotedStudents.length, 'bn')} জন)`
                      : `Promotion congratulations (${promotedStudents.length} student(s))`}
                  </span>
                </p>
                <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={personalizePromo}
                    onChange={(e) => setPersonalizePromo(e.target.checked)}
                    className="w-4 h-4 accent-[#136F46] cursor-pointer"
                  />
                  <span>
                    {bn
                      ? 'প্রত্যেক শিক্ষার্থীর নাম, নতুন শ্রেণি, রোল ও বার্ষিক ফলাফলসহ আলাদা অভিনন্দন বার্তা পাঠান'
                      : 'Personalize each message with student name, new class, roll & annual result'}
                  </span>
                </label>
              </div>
              <button
                type="button"
                disabled={promotedStudents.length === 0}
                onClick={applyPromotionTemplate}
                className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] disabled:opacity-50 cursor-pointer shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{bn ? 'অভিনন্দন টেমপ্লেট বসান' : 'Use Promotion Template'}</span>
              </button>
            </div>
          )}

          {(scope === 'class' || scope === 'student') && (
            <div className="grid sm:grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-700 flex flex-col gap-1">
                <span>{bn ? 'শ্রেণি' : 'Class'}</span>
                <select
                  value={effectiveClassId}
                  onChange={(e) => setClassId(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                >
                  {sendableClasses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {bn ? c.nameBn : c.nameEn}
                    </option>
                  ))}
                </select>
              </label>
              {scope === 'student' && (
                <label className="text-xs font-semibold text-slate-700 flex flex-col gap-1">
                  <span>{bn ? 'শিক্ষার্থী' : 'Student'}</span>
                  <select
                    value={effectiveStudentId}
                    onChange={(e) => setStudentId(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
                  >
                    {classStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {bn ? s.nameBn : s.nameEn || s.nameBn}
                        {s.classRoll ? ` · ${bn ? 'রোল' : 'Roll'} ${formatNumber(s.classRoll, lang)}` : ''}
                      </option>
                    ))}
                  </select>
                </label>
              )}
            </div>
          )}

          <div className="flex flex-wrap gap-2" role="group" aria-label={bn ? 'বার্তার ধরন' : 'Message type'}>
            {GUARDIAN_MESSAGE_TYPES.filter(
              (t) =>
                (senderRole !== 'teacher' && senderRole !== 'class_teacher') ||
                t.key !== 'dues'
            ).map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setType(t.key)}
                className={`min-h-[40px] px-3.5 py-2 text-xs font-semibold rounded-lg border cursor-pointer ${
                  type === t.key
                    ? 'bg-emerald-700 text-white border-emerald-700'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {bn ? t.bn : t.en}
              </button>
            ))}
          </div>

          {(type === 'dues' || type === 'result') && (
            <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg p-3">
              {type === 'dues'
                ? bn
                  ? 'বকেয়া আছে এমন শিক্ষার্থীদের কাছেই যাবে; প্রত্যেকের বার্তায় শুধু তার নিজের বকেয়ার পরিমাণ থাকবে।'
                  : 'Only students with recorded dues receive it, each with only their own amount.'
                : bn
                  ? 'প্রকাশিত ফলাফল আছে এমন শিক্ষার্থীদের কাছেই যাবে; প্রত্যেকের বার্তায় শুধু তার নিজের ফলাফল থাকবে।'
                  : 'Only students with a published result receive it, each with only their own result.'}
            </p>
          )}

          <label className="text-xs font-semibold text-slate-700 flex flex-col gap-1">
            <span>{bn ? 'শিরোনাম' : 'Title'}{type === 'dues' || type === 'result' ? (bn ? ' (খালি রাখলে স্বয়ংক্রিয়)' : ' (optional)') : ' *'}</span>
            <input
              value={titleBn}
              onChange={(e) => { setTitleBn(e.target.value); if (e.target.value.trim()) setError(null); }}
              maxLength={160}
              aria-invalid={type !== 'dues' && type !== 'result' && !titleBn.trim()}
              placeholder={bn ? 'যেমন: আগামীকাল মাদ্রাসা বন্ধ' : 'e.g. Madrasa closed tomorrow'}
              className={`w-full min-h-[42px] px-3 py-2 text-sm bg-slate-50 border rounded-lg ${type !== 'dues' && type !== 'result' && !titleBn.trim() ? 'border-amber-400' : 'border-slate-200'}`}
            />
            {type !== 'dues' && type !== 'result' && !titleBn.trim() && (
              <span className="text-xs font-semibold text-amber-700">
                {bn ? 'শিরোনাম না লিখলে বার্তা পাঠানো যাবে না।' : 'A title is required before sending.'}
              </span>
            )}
          </label>

          {type !== 'dues' && type !== 'result' && !(scope === 'promoted' && personalizePromo && type === 'notice') && (
            <label className="text-xs font-semibold text-slate-700 flex flex-col gap-1">
              <span>{bn ? 'বার্তা' : 'Message'}</span>
              <textarea
                value={bodyBn}
                onChange={(e) => { setBodyBn(e.target.value); if (e.target.value.trim()) setError(null); }}
                maxLength={1000}
                rows={4}
                placeholder={
                  bn
                    ? 'আসসালামু আলাইকুম। অনুগ্রহ করে...'
                    : 'Assalamu alaikum. Please...'
                }
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </label>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeAppGuide}
                onChange={(e) => setIncludeAppGuide(e.target.checked)}
                className="w-4 h-4 accent-[#136F46] cursor-pointer"
              />
              <span>
                {bn
                  ? 'অ্যাপ ডাউনলোড লিংক ও সহজ লগইন গাইড যুক্ত করুন'
                  : 'Include APK download link & login hint'}
              </span>
            </label>
            <a
              href={`https://wa.me/?text=${encodeURIComponent(buildAppShareMessage({ lang }))}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-semibold text-[#136F46] underline whitespace-nowrap"
            >
              {bn ? 'WhatsApp-এ পূর্ণ অ্যাপ গাইড পাঠান' : 'Send Full App Guide on WhatsApp'}
            </a>
          </div>

          {recipients[0] && (
            <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1">
              <p className="font-bold text-slate-800">
                {bn ? 'নমুনা বার্তা:' : 'Preview:'} {recipients[0].titleBn}
              </p>
              <p className="text-slate-600 whitespace-pre-wrap">{recipients[0].bodyBn}</p>
            </div>
          )}

          {error && (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {error}
            </p>
          )}

          <button
            type="button"
            disabled={sending}
            onClick={() => void handleSend()}
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] disabled:bg-slate-300 disabled:text-slate-500 disabled:cursor-not-allowed cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>
              {sending
                ? bn
                  ? 'পাঠানো হচ্ছে...'
                  : 'Sending...'
                : bn
                  ? `পাঠান (${formatNumber(recipients.length, 'bn')} জন)`
                  : `Send (${recipients.length})`}
            </span>
          </button>
          {recipients.length === 0 && (
            <p className="text-xs text-amber-700">
              {type === 'dues'
                ? bn
                  ? 'নির্বাচিত শিক্ষার্থীদের কারো রেকর্ডে বকেয়া নেই।'
                  : 'No recorded dues for the selected students.'
                : type === 'result'
                  ? bn
                    ? 'নির্বাচিত শিক্ষার্থীদের কারো প্রকাশিত ফলাফল নেই। আগে ফলাফল প্রকাশ করুন।'
                    : 'No published result for the selected students yet.'
                  : bn
                    ? 'পাঠানোর মতো শিক্ষার্থী পাওয়া যায়নি।'
                    : 'No students to send to.'}
            </p>
          )}
        </section>
      )}

      {(!canUseRequestBox || sectionMode === 'messages') && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-display text-sm font-bold text-slate-900">
              {isGuardian
                ? bn
                  ? 'আমার বার্তা'
                  : 'My messages'
                : bn
                  ? 'পাঠানো বার্তা'
                  : 'Sent messages'}
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex flex-wrap gap-1.5">
                {(['all', ...GUARDIAN_MESSAGE_TYPES.map((t) => t.key)] as const).map(
                  (key) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTypeFilter(key)}
                      className={`min-h-[34px] px-2.5 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                        typeFilter === key
                          ? 'bg-[#092C44] text-white border-[#092C44]'
                          : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {key === 'all'
                        ? bn
                          ? 'সব'
                          : 'All'
                        : guardianMessageTypeLabel(key, lang)}
                    </button>
                  )
                )}
              </div>
              {isGuardian && unreadCount > 0 && (
                <button
                  type="button"
                  onClick={() => void markAllRead()}
                  className="min-h-[34px] inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg cursor-pointer"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  {bn ? 'সব পড়া হয়েছে' : 'Mark all read'}
                </button>
              )}
            </div>
          </div>

          {isGuardian ? (
            visibleMessages.length === 0 ? (
              <p className="p-8 text-center text-xs text-slate-500">
                {bn ? 'এখনো কোনো বার্তা আসেনি।' : 'No messages yet.'}
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {visibleMessages.map((message) => {
                  const unread = !readIds.has(message.id);
                  const open = openId === message.id;
                  return (
                    <li key={message.id}>
                      <button
                        type="button"
                        onClick={() => openMessage(message)}
                        className={`w-full text-left px-5 py-3.5 cursor-pointer hover:bg-slate-50 ${
                          unread ? 'bg-sky-50/60' : ''
                        }`}
                      >
                        <span className="flex flex-wrap items-center gap-2">
                          {unread ? (
                            <Mail className="w-4 h-4 text-sky-700 shrink-0" />
                          ) : (
                            <MailOpen className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span
                            className={`text-xs font-bold border rounded-full px-2 py-0.5 ${TYPE_BADGE[message.type]}`}
                          >
                            {guardianMessageTypeLabel(message.type, lang)}
                          </span>
                          <span
                            className={`text-sm ${unread ? 'font-bold text-slate-900' : 'font-medium text-slate-700'}`}
                          >
                            {message.titleBn}
                          </span>
                          {unread && (
                            <span className="w-2 h-2 rounded-full bg-red-600 shrink-0" aria-label={bn ? 'নতুন' : 'Unread'} />
                          )}
                        </span>
                        <span className="block text-xs text-slate-500 mt-1 pl-6">
                          {studentName(message.studentId)}
                          {studentName(message.studentId) ? ' · ' : ''}
                          {className(message.classId)} · {messageDateLabel(message, lang)} ·{' '}
                          {message.senderName}
                        </span>
                        {open && (
                          <span className="block text-sm text-slate-700 whitespace-pre-wrap mt-2 pl-6">
                            {message.bodyBn}
                          </span>
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          ) : sentBatches.length === 0 ? (
            <p className="p-8 text-center text-xs text-slate-500">
              {bn ? 'এখনো কোনো বার্তা পাঠানো হয়নি।' : 'No messages sent yet.'}
            </p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {sentBatches
                .filter(
                  (batch) => typeFilter === 'all' || batch[0]?.type === typeFilter
                )
                .map((batch) => {
                  const first = batch[0];
                  const readCount = batch.filter((m) => readMessageIds.has(m.id)).length;
                  return (
                    <li key={first.batchId} className="px-5 py-3.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-2">
                            <span
                              className={`text-xs font-bold border rounded-full px-2 py-0.5 ${TYPE_BADGE[first.type]}`}
                            >
                              {guardianMessageTypeLabel(first.type, lang)}
                            </span>
                            <span className="text-sm font-semibold text-slate-900">
                              {first.titleBn}
                            </span>
                          </p>
                          <p className="text-xs text-slate-500 mt-1">
                            {messageDateLabel(first, lang)} · {first.senderName} ·{' '}
                            {bn
                              ? `${formatNumber(batch.length, 'bn')} জনকে পাঠানো`
                              : `Sent to ${batch.length}`}
                            {!assignedClassIds &&
                              (bn
                                ? ` · পড়েছেন ${formatNumber(readCount, 'bn')} জন`
                                : ` · Read by ${readCount}`)}
                            {batch.length === 1 && studentName(first.studentId)
                              ? ` · ${studentName(first.studentId)} (${className(first.classId)})`
                              : ''}
                          </p>
                          <p className="text-xs text-slate-600 whitespace-pre-wrap mt-1.5">
                            {first.bodyBn}
                          </p>
                        </div>
                        {isAdmin && (
                          <button
                            type="button"
                            aria-label={bn ? 'বার্তা মুছুন' : 'Delete message'}
                            onClick={() =>
                              setConfirmDialog({
                                message: bn
                                  ? 'এই বার্তার সব কপি মুছে ফেলা হবে?'
                                  : 'Delete all copies of this message?',
                                confirmLabel: bn ? 'হ্যাঁ, মুছুন' : 'Yes, delete',
                                danger: true,
                                action: async () => {
                                  try {
                                    for (const m of batch) await onDelete(m);
                                  } catch {
                                    onNotify?.(bn ? 'মোছা যায়নি' : 'Could not delete');
                                  }
                                },
                              })
                            }
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}
