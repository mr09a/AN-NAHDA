import { useMemo, useState } from 'react';
import { CheckCircle2, MessageSquareText, Send, Trash2 } from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import {
  GUARDIAN_REQUEST_STATUS_LABELS,
  GUARDIAN_REQUEST_TYPE_LABELS,
  sortGuardianRequestsNewestFirst,
} from '../../lib/v2/guardianRequests';
import { ConfirmActionModal } from './ConfirmActionModal';
import type {
  AcademicClass,
  GuardianRequest,
  GuardianRequestPayload,
  GuardianRequestStatus,
  GuardianRequestType,
  LangMode,
  StudentAdmission,
} from '../../types/madrasa';

interface GuardianRequestBoxProps {
  lang: LangMode;
  classes: AcademicClass[];
  students: StudentAdmission[];
  requests: GuardianRequest[];
  isGuardian: boolean;
  isOfficeManager: boolean;
  isAdmin: boolean;
  guardianDisplayName: string;
  onSubmitRequest: (payload: GuardianRequestPayload) => Promise<void>;
  onRespondRequest: (
    request: GuardianRequest,
    status: GuardianRequestStatus,
    replyText: string
  ) => Promise<void>;
  onDeleteRequest: (request: GuardianRequest) => Promise<void>;
  onNotify?: (msg: string) => void;
}

export function GuardianRequestBox({
  lang,
  classes,
  students,
  requests,
  isGuardian,
  isOfficeManager,
  isAdmin,
  guardianDisplayName,
  onSubmitRequest,
  onRespondRequest,
  onDeleteRequest,
  onNotify,
}: GuardianRequestBoxProps) {
  const bn = lang === 'bn';
  const sorted = useMemo(() => sortGuardianRequestsNewestFirst(requests), [requests]);
  const [statusFilter, setStatusFilter] = useState<'all' | GuardianRequestStatus>('all');
  const visible = useMemo(
    () => (statusFilter === 'all' ? sorted : sorted.filter((r) => r.status === statusFilter)),
    [sorted, statusFilter]
  );

  // Guardian submission state
  const [studentId, setStudentId] = useState<string>(students[0]?.id || '');
  const [reqType, setReqType] = useState<GuardianRequestType>('feedback');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Staff reply state
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GuardianRequest | null>(null);
  const [deleting, setDeleting] = useState(false);

  const classLabel = (classId: string) => {
    const cls = classes.find((c) => c.id === classId);
    return cls ? (bn ? cls.nameBn : cls.nameEn || cls.nameBn) : classId;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const stu = students.find((s) => s.id === studentId) || students[0];
    if (!stu) {
      setFormError(bn ? 'শিক্ষার্থী নির্বাচন করুন।' : 'Please select a student.');
      return;
    }
    if (subject.trim().length < 2) {
      setFormError(bn ? 'বিষয়ের শিরোনাম লিখুন।' : 'Please enter a short subject title.');
      return;
    }
    if (message.trim().length < 4) {
      setFormError(bn ? 'বিস্তারিত বার্তা লিখুন।' : 'Please write your message details.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmitRequest({
        studentId: stu.id,
        studentName: bn ? stu.nameBn : stu.nameEn || stu.nameBn,
        classId: stu.classId,
        guardianName: guardianDisplayName || stu.guardianName || (bn ? 'অভিভাবক' : 'Guardian'),
        type: reqType,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject('');
      setMessage('');
      setFormError(null);
      onNotify?.(
        bn
          ? 'আপনার মতামত / আবেদন মাদ্রাসা অফিসে পাঠানো হয়েছে।'
          : 'Your request has been sent to the madrasa office.'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : bn ? 'পাঠানো যায়নি' : 'Could not submit';
      setFormError(msg);
      onNotify?.(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRespond = async (req: GuardianRequest, status: GuardianRequestStatus) => {
    const replyText = (replyDrafts[req.id] ?? req.replyText ?? '').trim();
    setSavingId(req.id);
    try {
      await onRespondRequest(req, status, replyText);
      onNotify?.(bn ? 'জবাব ও অবস্থা আপডেট হয়েছে।' : 'Reply and status updated.');
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : bn ? 'আপডেট করা যায়নি' : 'Update failed');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h3 className="font-display text-lg font-bold text-[#092C44] flex items-center gap-2">
            <MessageSquareText className="w-5 h-5 text-[#136F46]" />
            <span>
              {bn
                ? 'অভিভাবক মতামত, অভিযোগ ও আবেদন বক্স'
                : 'Guardian Feedback, Complaints & Request Box'}
            </span>
          </h3>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {bn
              ? 'অভিভাবকদের মতামত, অভিযোগ, জিজ্ঞাসা ও প্রত্যয়নপত্র/টিসি আবেদনের নিরাপদ দ্বিমুখী মাধ্যম'
              : 'Private two-way channel for guardian feedback, complaints, inquiries, and certificate requests'}
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl shrink-0">
          {(['all', 'pending', 'reviewed', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-2.5 py-1.5 text-xs font-bold rounded-lg whitespace-nowrap cursor-pointer ${
                statusFilter === st ? 'bg-[#092C44] text-white' : 'text-slate-600 hover:text-[#092C44]'
              }`}
            >
              {st === 'all'
                ? bn
                  ? `সব (${formatNumber(sorted.length, 'bn')})`
                  : `All (${sorted.length})`
                : GUARDIAN_REQUEST_STATUS_LABELS[st][lang]}
            </button>
          ))}
        </div>
      </div>

      {isGuardian && (
        <form
          onSubmit={handleSubmit}
          noValidate
          className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3"
        >
          {formError && (
            <p
              role="alert"
              className="px-3 py-2 rounded-lg bg-red-50 border border-red-200 text-xs font-semibold text-red-800"
            >
              {formError}
            </p>
          )}
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>{bn ? 'সন্তান নির্বাচন করুন' : 'Student'}</span>
              <select
                value={studentId || students[0]?.id || ''}
                onChange={(e) => setStudentId(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
              >
                {students.map((s) => (
                  <option key={s.id} value={s.id}>
                    {bn ? s.nameBn : s.nameEn || s.nameBn} · {classLabel(s.classId)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1 text-xs font-semibold text-slate-600">
              <span>{bn ? 'বিষয়ের ধরন' : 'Request Type'}</span>
              <select
                value={reqType}
                onChange={(e) => setReqType(e.target.value as GuardianRequestType)}
                className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
              >
                {(Object.keys(GUARDIAN_REQUEST_TYPE_LABELS) as GuardianRequestType[]).map((key) => (
                  <option key={key} value={key}>
                    {GUARDIAN_REQUEST_TYPE_LABELS[key][lang]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <input
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            maxLength={160}
            required
            placeholder={bn ? 'সংক্ষিপ্ত বিষয় (যেমন: প্রত্যয়নপত্র প্রয়োজন)' : 'Brief subject'}
            className="w-full min-h-[42px] px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl"
          />
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={1000}
            rows={3}
            required
            placeholder={bn ? 'আপনার মতামত বা আবেদন বিস্তারিত লিখুন...' : 'Write your message clearly...'}
            className="w-full p-3 text-sm bg-white border border-slate-200 rounded-xl"
          />
          <button
            type="submit"
            disabled={submitting || students.length === 0}
            className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2 text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />
            <span>{submitting ? (bn ? 'পাঠানো হচ্ছে...' : 'Sending...') : bn ? 'অফিসে পাঠান' : 'Submit Request'}</span>
          </button>
        </form>
      )}

      {visible.length === 0 ? (
        <p className="py-8 text-center text-xs sm:text-sm text-slate-500 border border-dashed border-slate-200 rounded-xl">
          {bn
            ? 'এখনো কোনো মতামত, অভিযোগ বা আবেদন জমা হয়নি।'
            : 'No feedback or requests submitted yet.'}
        </p>
      ) : (
        <div className="space-y-3">
          {visible.map((req) => (
            <article key={req.id} className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500 font-medium">
                    {GUARDIAN_REQUEST_TYPE_LABELS[req.type][lang]} ·{' '}
                    <span className="font-mono-tabular">{req.dateKey}</span> ·{' '}
                    <span
                      className={`font-bold ${
                        req.status === 'resolved'
                          ? 'text-[#136F46]'
                          : req.status === 'reviewed'
                            ? 'text-[#092C44]'
                            : 'text-amber-700'
                      }`}
                    >
                      {GUARDIAN_REQUEST_STATUS_LABELS[req.status][lang]}
                    </span>
                  </p>
                  <h4 className="font-display text-base font-bold text-[#092C44] mt-0.5">
                    {req.subject}
                  </h4>
                  <p className="text-xs text-slate-600">
                    {req.guardianName} · {req.studentName} ({classLabel(req.classId)})
                  </p>
                </div>
                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(req)}
                    className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center p-2 text-red-700 hover:bg-red-50 rounded-xl cursor-pointer shrink-0"
                    aria-label={bn ? 'মুছুন' : 'Delete'}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>

              <p className="text-sm text-slate-800 leading-relaxed whitespace-pre-wrap">
                {req.message}
              </p>

              {req.replyText && (
                <div className="p-3 rounded-lg bg-emerald-50/60 border border-emerald-200 text-xs sm:text-sm space-y-1">
                  <p className="font-bold text-[#136F46]">
                    {bn ? 'মাদ্রাসা অফিসের জবাব' : 'Office Reply'}
                    {req.repliedByName ? ` · ${req.repliedByName}` : ''}
                  </p>
                  <p className="text-slate-800 whitespace-pre-wrap">{req.replyText}</p>
                </div>
              )}

              {isOfficeManager && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <textarea
                    value={replyDrafts[req.id] ?? req.replyText ?? ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                    }
                    rows={2}
                    maxLength={1000}
                    placeholder={bn ? 'অভিভাবকের জন্য উত্তর লিখুন...' : 'Write a reply to guardian...'}
                    className="w-full p-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-200 rounded-lg"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={savingId === req.id}
                      onClick={() => void handleRespond(req, 'reviewed')}
                      className="min-h-[40px] px-3.5 py-2 text-xs font-bold text-[#092C44] bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200 cursor-pointer"
                    >
                      {bn ? 'পর্যালোচনায় রাখুন' : 'Mark In Review'}
                    </button>
                    <button
                      type="button"
                      disabled={savingId === req.id}
                      onClick={() => void handleRespond(req, 'resolved')}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0f5838] cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{bn ? 'জবাব দিয়ে সমাধান করুন' : 'Reply & Resolve'}</span>
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <ConfirmActionModal
        open={Boolean(deleteTarget)}
        lang={lang}
        busy={deleting}
        title={bn ? 'আবেদন / মতামত মুছবেন?' : 'Delete request?'}
        description={
          deleteTarget
            ? bn
              ? `“${deleteTarget.subject}” (${deleteTarget.guardianName}) — এটি স্থায়ীভাবে মুছে যাবে।`
              : `“${deleteTarget.subject}” (${deleteTarget.guardianName}) will be permanently removed.`
            : ''
        }
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (!deleteTarget) return;
          setDeleting(true);
          try {
            await onDeleteRequest(deleteTarget);
            setDeleteTarget(null);
          } catch {
            onNotify?.(bn ? 'আবেদনটি মোছা যায়নি — আবার চেষ্টা করুন।' : 'Could not delete request.');
          } finally {
            setDeleting(false);
          }
        }}
      />
    </section>
  );
}
