// সম্পূর্ণ বেনামি শিক্ষক অভিযোগ কেন্দ্র।
// কোনো লেখকের নাম, ইমেইল, UID বা অ্যাক্টিভিটি লগ সংরক্ষিত হয় না — পরিচালক, অ্যাডমিন বা প্রধান শিক্ষক কেউই জানতে পারবেন না কে অভিযোগ করেছেন।
import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  EyeOff,
  Lock,
  MessageSquarePlus,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import { computeComplaintResponseStats } from '../lib/governance';
import {
  respondTeacherComplaint,
  submitAnonymousComplaint,
  subscribeTeacherComplaints,
} from '../lib/workspaceService';
import type {
  ActivePortalRole,
  LangMode,
  TeacherComplaint,
  TeacherComplaintCategory,
  TeacherComplaintStatus,
} from '../types/madrasa';

export interface TeacherComplaintsViewProps {
  workspaceId: string;
  displayRole: ActivePortalRole;
  currentUserUid: string;
  lang: LangMode;
  onNotify?: (msg: string) => void;
}

const CATEGORY_LABELS: Record<TeacherComplaintCategory, { bn: string; en: string }> = {
  academic: { bn: 'একাডেমিক ও শ্রেণি', en: 'Academic & Class' },
  admin: { bn: 'প্রশাসনিক', en: 'Administrative' },
  behavior: { bn: 'আচরণ ও শৃঙ্খলা', en: 'Behavior' },
  environment: { bn: 'পরিবেশ ও সুবিধা', en: 'Environment' },
  other: { bn: 'অন্যান্য', en: 'Other' },
};

const STATUS_LABELS: Record<TeacherComplaintStatus, { bn: string; en: string; cls: string }> = {
  open: {
    bn: 'নতুন',
    en: 'New',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  reviewing: {
    bn: 'পর্যালোচনায়',
    en: 'Reviewing',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  resolved: {
    bn: 'সমাধান হয়েছে',
    en: 'Resolved',
    cls: 'bg-emerald-50 text-[#136F46] border-emerald-200',
  },
};

export function TeacherComplaintsView({
  workspaceId,
  displayRole,
  currentUserUid,
  lang,
  onNotify,
}: TeacherComplaintsViewProps) {
  const bn = lang === 'bn';
  const canRespond = displayRole === 'admin' || displayRole === 'head_teacher';

  const [complaints, setComplaints] = useState<TeacherComplaint[]>([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState<'all' | TeacherComplaintCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | TeacherComplaintStatus>('all');

  // New anonymous complaint modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [category, setCategory] = useState<TeacherComplaintCategory>('academic');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [composeErr, setComposeErr] = useState('');

  // Admin/Head reply editor state
  const [replyTarget, setReplyTarget] = useState<TeacherComplaint | null>(null);
  const [replyText, setReplyText] = useState('');
  const [replyStatus, setReplyStatus] = useState<TeacherComplaintStatus>('reviewing');
  const [replySaving, setReplySaving] = useState(false);

  useBackLayer(composeOpen && !submitting, 'complaint-compose', () => setComposeOpen(false));
  useBackLayer(Boolean(replyTarget) && !replySaving, 'complaint-reply', () => setReplyTarget(null));

  useEffect(() => {
    if (!workspaceId || !currentUserUid) return;
    setLoading(true);
    const unsub = subscribeTeacherComplaints(
      workspaceId,
      (rows) => {
        setComplaints(rows);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => {
      unsub();
    };
  }, [workspaceId, currentUserUid]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((c) => {
      if (categoryFilter !== 'all' && c.category !== categoryFilter) return false;
      if (statusFilter !== 'all' && c.status !== statusFilter) return false;
      return true;
    });
  }, [complaints, categoryFilter, statusFilter]);

  const stats = useMemo(() => computeComplaintResponseStats(complaints), [complaints]);
  const openCount = stats.openCount + stats.reviewingCount;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !message.trim()) {
      setComposeErr(
        bn ? 'অভিযোগের শিরোনাম ও বিস্তারিত বিবরণ আবশ্যক।' : 'Subject and details are required.'
      );
      return;
    }
    setSubmitting(true);
    setComposeErr('');
    try {
      await submitAnonymousComplaint(workspaceId, {
        category,
        subject: subject.trim(),
        message: message.trim(),
      });
      setSubject('');
      setMessage('');
      setComposeOpen(false);
      onNotify?.(
        bn
          ? 'আপনার বেনামি অভিযোগটি নিরাপদে জমা হয়েছে — কোনো পরিচয় সংরক্ষিত হয়নি।'
          : 'Anonymous complaint submitted — no identity stored.'
      );
    } catch (err) {
      setComposeErr(
        err instanceof Error
          ? err.message
          : bn
            ? 'অভিযোগ জমা দেওয়া যায়নি।'
            : 'Could not submit complaint.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!replyTarget) return;
    setReplySaving(true);
    try {
      await respondTeacherComplaint(workspaceId, replyTarget.id, {
        status: replyStatus,
        adminReply: replyText.trim(),
      });
      setReplyTarget(null);
      onNotify?.(bn ? 'উত্তর ও অবস্থা হালনাগাদ হয়েছে' : 'Official reply updated');
    } catch (err) {
      onNotify?.(
        err instanceof Error ? err.message : bn ? 'আপডেট করা যায়নি।' : 'Update failed.'
      );
    } finally {
      setReplySaving(false);
    }
  };

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#092C44] to-[#0E3D5E] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#E5A913]" />
            <h1 className="font-display text-lg sm:text-xl font-bold">
              {bn ? 'শিক্ষক অভিযোগ কেন্দ্র (সম্পূর্ণ বেনামি)' : 'Anonymous Teacher Complaint Center'}
            </h1>
            {openCount > 0 && (
              <span className="rounded-full bg-[#E5A913] text-[#092C44] px-2.5 py-0.5 text-xs font-bold font-mono-tabular">
                {bn ? `${openCount}টি চলমান` : `${openCount} active`}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed max-w-2xl">
            {bn
              ? 'সব শিক্ষক অভিযোগের তালিকা দেখতে পারবেন। শুধু অ্যাডমিন/পরিচালক ও প্রধান শিক্ষক উত্তর ও স্ট্যাটাস বদলাতে পারবেন।'
              : 'All teachers can view complaints. Only Admin/Principal and Head Teacher can reply or update status.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setComposeErr('');
            setComposeOpen(true);
          }}
          className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5A913] text-[#092C44] px-4 py-2.5 text-xs sm:text-sm font-bold hover:bg-amber-400 shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-4 h-4" />
          <span>{bn ? 'নতুন বেনামি অভিযোগ' : 'New Anonymous Complaint'}</span>
        </button>
      </section>

      {/* Strict Anonymity Guarantee Banner */}
      <div className="rounded-xl border border-[#136F46]/30 bg-emerald-50/70 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-800">
        <EyeOff className="w-4 h-4 text-[#136F46] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold text-[#092C44]">
            {bn ? 'শতভাগ পরিচয় গোপনীয়তার নিশ্চয়তা' : '100% Zero-Identity Guarantee'}
          </p>
          <p className="text-slate-700 leading-relaxed">
            {bn
              ? 'কোনো শিক্ষকের নাম, ইমেইল, অ্যাকাউন্ট আইডি বা জমার সুনির্দিষ্ট সময় ডাটাবেজে বা অ্যাক্টিভিটি লগে সংরক্ষিত হয় না। পরিচালক, অ্যাডমিন বা প্রধান শিক্ষক কেউই জানতে পারবেন না কে অভিযোগটি করেছেন।'
              : 'No teacher name, email, user ID, exact submission time, or activity log is ever recorded. Not even the Principal, Admin, or Head Teacher can see who submitted a complaint.'}
          </p>
        </div>
      </div>

      {/* Aggregate Zero-Identity Response Tracking Strip */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500">{bn ? 'মোট অভিযোগ' : 'Total'}</p>
          <p className="text-lg font-bold font-mono-tabular text-[#092C44]">{stats.total}</p>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-amber-800">{bn ? 'জবাব বাকি' : 'Awaiting Reply'}</p>
          <p className="text-lg font-bold font-mono-tabular text-amber-900">{stats.awaitingReplyCount}</p>
        </div>
        <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-sky-800">{bn ? 'পর্যালোচনায়' : 'Reviewing'}</p>
          <p className="text-lg font-bold font-mono-tabular text-sky-900">{stats.reviewingCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-[#136F46]">{bn ? 'উত্তর দেওয়া হয়েছে' : 'Replied'}</p>
          <p className="text-lg font-bold font-mono-tabular text-[#136F46]">{stats.repliedCount}</p>
        </div>
        <div className="rounded-xl border border-emerald-200 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500">{bn ? 'সমাধান হয়েছে' : 'Resolved'}</p>
          <p className="text-lg font-bold font-mono-tabular text-[#136F46]">{stats.resolvedCount}</p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-3.5 py-2.5">
          <p className="text-[11px] font-semibold text-slate-500">{bn ? 'সমাধানের হার' : 'Resolution %'}</p>
          <p className="text-lg font-bold font-mono-tabular text-[#092C44]">{stats.resolutionPercent}%</p>
        </div>
      </section>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
        <div className="flex flex-wrap gap-1.5">
          {(['all', 'open', 'reviewing', 'resolved'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                statusFilter === st
                  ? 'bg-[#092C44] text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st === 'all' ? (bn ? 'সব' : 'All') : bn ? STATUS_LABELS[st].bn : STATUS_LABELS[st].en}
            </button>
          ))}
        </div>

        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value as 'all' | TeacherComplaintCategory)}
          className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
        >
          <option value="all">{bn ? 'সব বিভাগ' : 'All Categories'}</option>
          {(Object.keys(CATEGORY_LABELS) as TeacherComplaintCategory[]).map((k) => (
            <option key={k} value={k}>
              {bn ? CATEGORY_LABELS[k].bn : CATEGORY_LABELS[k].en}
            </option>
          ))}
        </select>
      </div>

      {/* Complaint Cards */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          {bn ? 'অভিযোগ তালিকা লোড হচ্ছে…' : 'Loading complaints…'}
        </div>
      ) : filteredComplaints.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
          <Lock className="w-8 h-8 text-slate-300 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">
            {bn ? 'এখনো কোনো অভিযোগ নেই।' : 'No complaints found.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredComplaints.map((item) => {
            const cat = CATEGORY_LABELS[item.category];
            const st = STATUS_LABELS[item.status];
            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px] font-semibold">
                        <EyeOff className="w-3 h-3" />
                        {bn ? 'বেনামি শিক্ষক' : 'Anonymous Teacher'}
                      </span>
                      <span className="rounded-md bg-[#092C44]/10 text-[#092C44] px-2 py-0.5 text-[11px] font-bold">
                        {bn ? cat.bn : cat.en}
                      </span>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${st.cls}`}>
                        {bn ? st.bn : st.en}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-slate-400">
                        {item.dateKey}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-[#092C44] break-words">
                      {item.subject}
                    </h3>
                  </div>

                  {canRespond && (
                    <button
                      type="button"
                      onClick={() => {
                        setReplyTarget(item);
                        setReplyText(item.adminReply || '');
                        setReplyStatus(item.status === 'open' ? 'reviewing' : item.status);
                      }}
                      className="min-h-[36px] px-3 py-1.5 rounded-lg border border-[#092C44]/30 bg-slate-50 text-xs font-bold text-[#092C44] hover:bg-slate-100 cursor-pointer shrink-0"
                    >
                      {item.adminReply
                        ? bn
                          ? 'উত্তর সম্পাদনা'
                          : 'Edit Reply'
                        : bn
                          ? 'উত্তর ও স্ট্যাটাস দিন'
                          : 'Reply & Status'}
                    </button>
                  )}
                </div>

                <p className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-wrap break-words">
                  {item.message}
                </p>

                {item.adminReply && (
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 space-y-1">
                    <p className="inline-flex items-center gap-1.5 text-[11px] font-bold text-[#136F46]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {bn ? 'কর্তৃপক্ষের আনুষ্ঠানিক উত্তর' : 'Official Response'}
                    </p>
                    <p className="text-xs sm:text-sm text-slate-800 whitespace-pre-wrap break-words">
                      {item.adminReply}
                    </p>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Submit Anonymous Complaint Modal */}
      {composeOpen && (
        <div
          className="fixed inset-0 z-[90] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!submitting) setComposeOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSubmit(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <EyeOff className="w-4 h-4 text-[#136F46]" />
                <h3 className="font-display text-base font-bold text-[#092C44]">
                  {bn ? 'নতুন বেনামি অভিযোগ' : 'New Anonymous Complaint'}
                </h3>
              </div>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setComposeOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] text-[#0F5A38] font-medium">
              {bn
                ? 'এই ফর্ম থেকে আপনার নাম, ইমেইল বা আইডি পাঠানো হয় না। কেউই আপনার পরিচয় জানতে পারবেন না।'
                : 'No name, email, or user ID is sent with this form. Your identity stays completely hidden.'}
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'বিভাগ' : 'Category'}
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as TeacherComplaintCategory)}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  {(Object.keys(CATEGORY_LABELS) as TeacherComplaintCategory[]).map((k) => (
                    <option key={k} value={k}>
                      {bn ? CATEGORY_LABELS[k].bn : CATEGORY_LABELS[k].en}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'শিরোনাম *' : 'Subject *'}
                </label>
                <input
                  type="text"
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  maxLength={160}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'বিস্তারিত বিবরণ *' : 'Details *'}
                </label>
                <textarea
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  rows={4}
                  maxLength={2000}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
            </div>

            {composeErr && <p className="text-xs font-semibold text-red-700">{composeErr}</p>}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setComposeOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#092C44] text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {submitting
                    ? bn
                      ? 'জমা হচ্ছে…'
                      : 'Submitting…'
                    : bn
                      ? 'বেনামি জমা দিন'
                      : 'Submit Anonymously'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Admin / Head Teacher Official Reply Modal */}
      {replyTarget && canRespond && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!replySaving) setReplyTarget(null);
          }}
        >
          <form
            onSubmit={(e) => void handleSaveReply(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3.5"
          >
            <h3 className="font-display text-base font-bold text-[#092C44]">
              {bn ? 'উত্তর ও স্ট্যাটাস হালনাগাদ' : 'Official Reply & Status'}
            </h3>
            <p className="text-xs font-semibold text-slate-600 break-words">
              {replyTarget.subject}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {bn ? 'অবস্থা' : 'Status'}
              </label>
              <select
                value={replyStatus}
                onChange={(e) => setReplyStatus(e.target.value as TeacherComplaintStatus)}
                className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
              >
                <option value="open">{bn ? 'নতুন' : 'New'}</option>
                <option value="reviewing">{bn ? 'পর্যালোচনায়' : 'Reviewing'}</option>
                <option value="resolved">{bn ? 'সমাধান হয়েছে' : 'Resolved'}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {bn ? 'কর্তৃপক্ষের উত্তর' : 'Official Reply'}
              </label>
              <textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                rows={4}
                maxLength={1500}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={replySaving}
                onClick={() => setReplyTarget(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={replySaving}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-[#136F46] text-xs font-bold text-white hover:bg-[#0F5A38] cursor-pointer disabled:opacity-60"
              >
                {replySaving
                  ? bn
                    ? 'সংরক্ষণ হচ্ছে…'
                    : 'Saving…'
                  : bn
                    ? 'সংরক্ষণ করুন'
                    : 'Save Reply'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
