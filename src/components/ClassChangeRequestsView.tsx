// একীভূত অনুমোদন কেন্দ্র — শ্রেণি পরিবর্তন, ফি ছাড়/মওকুফ এবং স্টাফ/অভিভাবক আবেদন এক জায়গায়।
import { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Plus,
  Send,
  ShieldCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useBackLayer } from '../lib/backNavigation';
import { canReviewClassChangeRequest } from '../lib/classChangeAccess';
import { canApproveFeeDiscount, canRequestFeeDiscount } from '../lib/governance';
import {
  approveClassChangeRequest,
  approveFeeDiscountRequest,
  rejectClassChangeRequest,
  rejectFeeDiscountRequest,
  submitClassChangeRequest,
  subscribeClassChangeRequests,
  subscribeFeeDiscountRequests,
} from '../lib/workspaceService';
import type {
  AcademicClass,
  ActivePortalRole,
  ClassChangeRequest,
  ClassChangeRequestStatus,
  ClassChangeRequestType,
  DocumentType,
  FeeDiscountRequest,
  LangMode,
  StudentAdmission,
} from '../types/madrasa';

export interface ClassChangeRequestsViewProps {
  workspaceId: string;
  classes: AcademicClass[];
  docTypes: DocumentType[];
  students: StudentAdmission[];
  academicYear: string;
  hijriOffsetDays: number;
  displayRole: ActivePortalRole;
  assignedClassIds: string[];
  currentUserUid: string;
  currentUserName: string;
  lang: LangMode;
  pendingAccessCount?: number;
  pendingGuardianLinkCount?: number;
  onOpenSettingsRolesTab?: () => void;
  onNotify?: (msg: string) => void;
  onRefreshData?: () => void;
}

const REQUEST_TYPE_LABELS: Record<ClassChangeRequestType, { bn: string; en: string }> = {
  student_add: { bn: 'নতুন শিক্ষার্থী', en: 'New Student' },
  student_edit: { bn: 'শিক্ষার্থী সংশোধন', en: 'Student Edit' },
  exam_result: { bn: 'পরীক্ষার নম্বর', en: 'Exam Result' },
  routine_note: { bn: 'রুটিন / নোট', en: 'Routine / Note' },
};

const STATUS_LABELS: Record<ClassChangeRequestStatus, { bn: string; en: string; cls: string }> = {
  pending: {
    bn: 'অপেক্ষমাণ',
    en: 'Pending',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  approved: {
    bn: 'অনুমোদিত',
    en: 'Approved',
    cls: 'bg-emerald-50 text-[#136F46] border-emerald-200',
  },
  rejected: {
    bn: 'বাতিল',
    en: 'Rejected',
    cls: 'bg-red-50 text-red-700 border-red-200',
  },
};

export function ClassChangeRequestsView({
  workspaceId,
  classes,
  docTypes,
  students,
  academicYear,
  hijriOffsetDays,
  displayRole,
  assignedClassIds,
  currentUserUid,
  currentUserName,
  lang,
  pendingAccessCount = 0,
  pendingGuardianLinkCount = 0,
  onOpenSettingsRolesTab,
  onNotify,
  onRefreshData,
}: ClassChangeRequestsViewProps) {
  const bn = lang === 'bn';
  const canSeeFeeDiscounts = canRequestFeeDiscount(displayRole);
  const canApproveDiscount = canApproveFeeDiscount(displayRole);
  const canSeeAccountQueue =
    displayRole === 'admin' || displayRole === 'head_teacher' || displayRole === 'moderator';

  const [hubTab, setHubTab] = useState<'all' | 'class_change' | 'fee_discount' | 'accounts'>('all');
  const [requests, setRequests] = useState<ClassChangeRequest[]>([]);
  const [feeRequests, setFeeRequests] = useState<FeeDiscountRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [feeLoading, setFeeLoading] = useState(false);
  const [statusFilter, setStatusFilter] = useState<'all' | ClassChangeRequestStatus>('pending');
  const [typeFilter, setTypeFilter] = useState<'all' | ClassChangeRequestType>('all');

  // Review note per request
  const [reviewingReq, setReviewingReq] = useState<{
    req: ClassChangeRequest;
    action: 'approve' | 'reject';
  } | null>(null);
  const [reviewingFeeReq, setReviewingFeeReq] = useState<{
    req: FeeDiscountRequest;
    action: 'approve' | 'reject';
  } | null>(null);
  const [reviewNote, setReviewNote] = useState('');
  const [reviewBusy, setReviewBusy] = useState(false);

  // Submit new request modal
  const [composeOpen, setComposeOpen] = useState(false);
  const [reqType, setReqType] = useState<ClassChangeRequestType>('student_edit');
  const [targetClassId, setTargetClassId] = useState(() => classes[0]?.id || '');
  const [selectedStudentId, setSelectedStudentId] = useState('');
  const [targetLabel, setTargetLabel] = useState('');
  const [changeFieldName, setChangeFieldName] = useState('');
  const [newValueText, setNewValueText] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [composeErr, setComposeErr] = useState('');

  useBackLayer(composeOpen && !submitting, 'ccr-compose', () => setComposeOpen(false));
  useBackLayer(Boolean(reviewingReq) && !reviewBusy, 'ccr-review', () => setReviewingReq(null));
  useBackLayer(Boolean(reviewingFeeReq) && !reviewBusy, 'fdr-review', () => setReviewingFeeReq(null));

  useEffect(() => {
    if (!workspaceId || !currentUserUid) return;
    setLoading(true);
    const unsub = subscribeClassChangeRequests(
      workspaceId,
      (rows) => {
        setRequests(rows);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return () => {
      unsub();
    };
  }, [workspaceId, currentUserUid]);

  useEffect(() => {
    if (!workspaceId || !currentUserUid || !canSeeFeeDiscounts) {
      setFeeRequests([]);
      setFeeLoading(false);
      return;
    }
    setFeeLoading(true);
    const unsub = subscribeFeeDiscountRequests(
      workspaceId,
      (rows) => {
        setFeeRequests(rows);
        setFeeLoading(false);
      },
      () => setFeeLoading(false)
    );
    return () => {
      unsub();
    };
  }, [workspaceId, currentUserUid, canSeeFeeDiscounts]);

  const classMap = useMemo(
    () => new Map(classes.map((c) => [c.id, c])),
    [classes]
  );

  const classStudents = useMemo(
    () => students.filter((s) => s.classId === targetClassId && s.enrollmentStatus !== 'archived'),
    [students, targetClassId]
  );

  const pendingCount = useMemo(
    () => requests.filter((r) => r.status === 'pending').length,
    [requests]
  );

  const pendingFeeCount = useMemo(
    () => feeRequests.filter((r) => r.status === 'pending').length,
    [feeRequests]
  );

  const totalAccountPending = canSeeAccountQueue
    ? pendingAccessCount + pendingGuardianLinkCount
    : 0;

  const totalPendingAll = pendingCount + (canSeeFeeDiscounts ? pendingFeeCount : 0) + totalAccountPending;

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (typeFilter !== 'all' && r.requestType !== typeFilter) return false;
      return true;
    });
  }, [requests, statusFilter, typeFilter]);

  const filteredFeeRequests = useMemo(() => {
    return feeRequests.filter((r) => statusFilter === 'all' || r.status === statusFilter);
  }, [feeRequests, statusFilter]);

  const canCreateRequest =
    displayRole === 'admin' ||
    displayRole === 'head_teacher' ||
    displayRole === 'class_teacher' ||
    displayRole === 'subject_teacher';

  const handleOpenCompose = () => {
    setReqType('student_edit');
    setTargetClassId(classes[0]?.id || '');
    setSelectedStudentId('');
    setTargetLabel('');
    setChangeFieldName('guardianPhone');
    setNewValueText('');
    setReason('');
    setComposeErr('');
    setComposeOpen(true);
  };

  const handleSubmitRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetClassId) {
      setComposeErr(bn ? 'একটি শ্রেণি নির্বাচন করুন।' : 'Please select a class.');
      return;
    }
    const chosenStudent = students.find((s) => s.id === selectedStudentId);
    const finalLabel =
      (reqType === 'student_edit' && chosenStudent ? chosenStudent.nameBn : targetLabel.trim()) ||
      '';
    if (!finalLabel || !reason.trim()) {
      setComposeErr(
        bn ? 'নাম/বিষয় এবং পরিবর্তনের কারণ অবশ্যই লিখুন।' : 'Target label and reason are required.'
      );
      return;
    }

    setSubmitting(true);
    setComposeErr('');
    try {
      let beforeSnapshot: Record<string, unknown> = {};
      let proposedPayload: Record<string, unknown> = {};
      let changedFields: string[] = [];

      if (reqType === 'student_edit' && chosenStudent) {
        const key = changeFieldName || 'notes';
        beforeSnapshot = { [key]: (chosenStudent as unknown as Record<string, unknown>)[key] ?? '' };
        proposedPayload = {
          classId: chosenStudent.classId,
          [key]: key === 'classRoll' ? Number(newValueText) || chosenStudent.classRoll : newValueText.trim(),
        };
        changedFields = [key];
      } else if (reqType === 'student_add') {
        proposedPayload = {
          classId: targetClassId,
          nameBn: finalLabel,
          studentType: 'new',
          section: 'ক',
          notes: newValueText.trim(),
        };
        changedFields = ['nameBn', 'classId', 'notes'];
      } else if (reqType === 'exam_result') {
        proposedPayload = {
          note: newValueText.trim(),
        };
        changedFields = ['examResult'];
      } else {
        proposedPayload = {
          note: newValueText.trim(),
        };
        changedFields = ['routineNote'];
      }

      await submitClassChangeRequest(workspaceId, {
        requestType: reqType,
        targetClassId,
        targetId: chosenStudent?.id || '',
        targetLabel: finalLabel,
        reason: reason.trim(),
        changedFields,
        beforeSnapshot,
        proposedPayload,
        requestedByUid: currentUserUid,
        requestedByName: currentUserName || (bn ? 'শিক্ষক' : 'Teacher'),
        requestedByRole: displayRole,
      });

      setComposeOpen(false);
      onNotify?.(
        bn
          ? 'পরিবর্তনের আবেদন পাঠানো হয়েছে — শ্রেণি শিক্ষক, প্রধান শিক্ষক বা অ্যাডমিন অনুমোদন করলে সবার পর্দায় আপডেট হবে।'
          : 'Change request submitted for approval.'
      );
    } catch (err) {
      setComposeErr(
        err instanceof Error
          ? err.message
          : bn
            ? 'আবেদন জমা দেওয়া যায়নি।'
            : 'Could not submit request.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReview = async () => {
    if (!reviewingReq) return;
    setReviewBusy(true);
    try {
      const { req, action } = reviewingReq;
      if (action === 'approve') {
        await approveClassChangeRequest(
          workspaceId,
          req,
          currentUserUid,
          currentUserName || (bn ? 'অনুমোদনকারী' : 'Approver'),
          reviewNote,
          {
            docTypes,
            academicYear,
            hijriOffsetDays,
            existingStudents: students,
          }
        );
        onRefreshData?.();
        onNotify?.(
          bn
            ? `“${req.targetLabel}” অনুমোদিত হয়েছে — পরিবর্তনটি সবার জন্য আপডেট হয়েছে`
            : `Approved “${req.targetLabel}” — live for everyone`
        );
      } else {
        await rejectClassChangeRequest(
          workspaceId,
          req.id,
          req.targetLabel,
          currentUserUid,
          currentUserName || (bn ? 'অনুমোদনকারী' : 'Approver'),
          reviewNote
        );
        onNotify?.(
          bn ? `“${req.targetLabel}” আবেদনটি বাতিল করা হয়েছে` : `Rejected “${req.targetLabel}”`
        );
      }
      setReviewingReq(null);
      setReviewNote('');
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : bn
            ? 'কার্যক্রমটি সম্পন্ন করা যায়নি।'
            : 'Action failed.'
      );
    } finally {
      setReviewBusy(false);
    }
  };

  const handleConfirmFeeReview = async () => {
    if (!reviewingFeeReq) return;
    setReviewBusy(true);
    try {
      const { req, action } = reviewingFeeReq;
      if (action === 'approve') {
        await approveFeeDiscountRequest(
          workspaceId,
          req,
          currentUserUid,
          currentUserName || (bn ? 'অ্যাডমিন' : 'Admin'),
          reviewNote,
          hijriOffsetDays
        );
        onRefreshData?.();
        onNotify?.(
          bn
            ? `“${req.studentName}”-এর ৳${req.requestedDiscount} ছাড় অনুমোদিত হয়েছে`
            : `Approved BDT ${req.requestedDiscount} waiver for ${req.studentName}`
        );
      } else {
        await rejectFeeDiscountRequest(
          workspaceId,
          req,
          currentUserUid,
          currentUserName || (bn ? 'অ্যাডমিন' : 'Admin'),
          reviewNote,
          hijriOffsetDays
        );
        onNotify?.(
          bn
            ? `“${req.studentName}”-এর ফি ছাড়ের আবেদন বাতিল হয়েছে`
            : `Rejected waiver request for ${req.studentName}`
        );
      }
      setReviewingFeeReq(null);
      setReviewNote('');
    } catch (err) {
      onNotify?.(
        err instanceof Error
          ? err.message
          : bn
            ? 'ফি ছাড়ের আবেদন প্রক্রিয়া করা যায়নি।'
            : 'Could not process waiver request.'
      );
    } finally {
      setReviewBusy(false);
    }
  };

  const showClassChanges = hubTab === 'all' || hubTab === 'class_change';
  const showFeeDiscounts = canSeeFeeDiscounts && (hubTab === 'all' || hubTab === 'fee_discount');
  const showAccountsCard = canSeeAccountQueue && (hubTab === 'all' || hubTab === 'accounts');

  return (
    <div className="space-y-5 max-w-6xl">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-br from-[#092C44] to-[#0E3D5E] text-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <ClipboardCheck className="w-5 h-5 text-[#E5A913]" />
            <h1 className="font-display text-lg sm:text-xl font-bold">
              {bn ? 'একীভূত অনুমোদন কেন্দ্র' : 'Unified Approval Hub'}
            </h1>
            {totalPendingAll > 0 && (
              <span className="rounded-full bg-[#E5A913] text-[#092C44] px-2.5 py-0.5 text-xs font-bold font-mono-tabular">
                {bn ? `${totalPendingAll}টি অপেক্ষমাণ` : `${totalPendingAll} pending`}
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-emerald-100/90 leading-relaxed max-w-2xl">
            {bn
              ? 'শ্রেণি পরিবর্তন, ফি ছাড়/মওকুফ এবং স্টাফ ও অভিভাবক প্রবেশাধিকারের সব অনুমোদন এক জায়গা থেকে দ্রুত নিষ্পত্তি করুন।'
              : 'Review class changes, fee waivers, and staff/guardian access approvals together in one queue.'}
          </p>
        </div>
        {canCreateRequest && (
          <button
            type="button"
            onClick={handleOpenCompose}
            className="min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-[#E5A913] text-[#092C44] px-4 py-2.5 text-xs sm:text-sm font-bold hover:bg-amber-400 shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{bn ? 'নতুন পরিবর্তনের আবেদন' : 'New Request'}</span>
          </button>
        )}
      </section>

      {/* Unified Queue Category Switcher */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <button
          type="button"
          onClick={() => setHubTab('all')}
          className={`rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
            hubTab === 'all'
              ? 'border-[#092C44] bg-[#092C44] text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
          }`}
        >
          <p className={`text-[11px] font-semibold ${hubTab === 'all' ? 'text-emerald-200' : 'text-slate-500'}`}>
            {bn ? 'সব অনুমোদন' : 'All Queues'}
          </p>
          <p className="text-lg font-bold font-mono-tabular mt-0.5">{totalPendingAll}</p>
        </button>

        <button
          type="button"
          onClick={() => setHubTab('class_change')}
          className={`rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
            hubTab === 'class_change'
              ? 'border-[#092C44] bg-[#092C44] text-white'
              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
          }`}
        >
          <p className={`text-[11px] font-semibold ${hubTab === 'class_change' ? 'text-emerald-200' : 'text-slate-500'}`}>
            {bn ? 'শ্রেণি পরিবর্তন' : 'Class Changes'}
          </p>
          <p className="text-lg font-bold font-mono-tabular mt-0.5">{pendingCount}</p>
        </button>

        {canSeeFeeDiscounts && (
          <button
            type="button"
            onClick={() => setHubTab('fee_discount')}
            className={`rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
              hubTab === 'fee_discount'
                ? 'border-[#136F46] bg-[#136F46] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            <p className={`text-[11px] font-semibold ${hubTab === 'fee_discount' ? 'text-emerald-100' : 'text-slate-500'}`}>
              {bn ? 'ফি ছাড় আবেদন' : 'Fee Waivers'}
            </p>
            <p className="text-lg font-bold font-mono-tabular mt-0.5">{pendingFeeCount}</p>
          </button>
        )}

        {canSeeAccountQueue && (
          <button
            type="button"
            onClick={() => setHubTab('accounts')}
            className={`rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer ${
              hubTab === 'accounts'
                ? 'border-[#C89411] bg-[#C89411] text-white'
                : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
            }`}
          >
            <p className={`text-[11px] font-semibold ${hubTab === 'accounts' ? 'text-amber-50' : 'text-slate-500'}`}>
              {bn ? 'স্টাফ ও অভিভাবক' : 'Accounts & Links'}
            </p>
            <p className="text-lg font-bold font-mono-tabular mt-0.5">{totalAccountPending}</p>
          </button>
        )}
      </div>

      {/* Filters */}
      {(showClassChanges || showFeeDiscounts) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl p-3">
          <div className="flex flex-wrap gap-1.5">
            {(['pending', 'approved', 'rejected', 'all'] as const).map((st) => (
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
                {st === 'all'
                  ? bn
                    ? 'সব'
                    : 'All'
                  : bn
                    ? STATUS_LABELS[st].bn
                    : STATUS_LABELS[st].en}
              </button>
            ))}
          </div>

          {showClassChanges && (
            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value as 'all' | ClassChangeRequestType)}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700"
            >
              <option value="all">{bn ? 'সব ধরনের আবেদন' : 'All Types'}</option>
              {(Object.keys(REQUEST_TYPE_LABELS) as ClassChangeRequestType[]).map((k) => (
                <option key={k} value={k}>
                  {bn ? REQUEST_TYPE_LABELS[k].bn : REQUEST_TYPE_LABELS[k].en}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {/* Staff & Guardian Account Approvals Card */}
      {showAccountsCard && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-[#092C44] flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <h2 className="text-sm font-bold text-[#092C44]">
                {bn ? 'স্টাফ ও অভিভাবক প্রবেশাধিকার আবেদন' : 'Staff & Guardian Access Requests'}
              </h2>
              <p className="text-xs text-slate-700">
                {bn
                  ? `অপেক্ষমাণ স্টাফ আবেদন: ${pendingAccessCount}টি · অপেক্ষমাণ অভিভাবক লিংক: ${pendingGuardianLinkCount}টি`
                  : `Pending staff requests: ${pendingAccessCount} · Pending guardian links: ${pendingGuardianLinkCount}`}
              </p>
            </div>
          </div>
          {onOpenSettingsRolesTab && (
            <button
              type="button"
              onClick={onOpenSettingsRolesTab}
              className="min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#092C44] px-4 py-2 text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer shrink-0"
            >
              <ShieldCheck className="w-4 h-4 text-[#E5A913]" />
              <span>{bn ? 'রোল ও অনুমোদন খুলুন' : 'Open Roles & Approvals'}</span>
            </button>
          )}
        </section>
      )}

      {/* Fee Discount Approval Queue */}
      {showFeeDiscounts && (
        <section className="space-y-3">
          {hubTab === 'all' && (
            <h2 className="text-sm font-bold text-[#092C44] flex items-center gap-2">
              <Banknote className="w-4 h-4 text-[#136F46]" />
              <span>{bn ? 'ফি ছাড় ও মওকুফ অনুমোদন' : 'Fee Discount / Waiver Queue'}</span>
              {!canApproveDiscount && (
                <span className="text-[11px] font-medium text-slate-500">
                  ({bn ? 'শুধু অ্যাডমিন অনুমোদন করেন' : 'Admin approval only'})
                </span>
              )}
            </h2>
          )}
          {feeLoading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-xs text-slate-500">
              {bn ? 'ফি ছাড়ের আবেদন লোড হচ্ছে…' : 'Loading fee waiver requests…'}
            </div>
          ) : filteredFeeRequests.length === 0 ? (
            hubTab === 'fee_discount' ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
                <Banknote className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-semibold text-slate-700">
                  {bn ? 'এই অবস্থায় কোনো ফি ছাড়ের আবেদন নেই।' : 'No fee waiver requests match this filter.'}
                </p>
              </div>
            ) : null
          ) : (
            <div className="space-y-2.5">
              {filteredFeeRequests.map((req) => {
                const cls = classMap.get(req.classId);
                const stMeta = STATUS_LABELS[req.status];
                return (
                  <article
                    key={req.id}
                    className="bg-white border border-emerald-200/80 rounded-2xl p-4 sm:p-5 space-y-2.5 shadow-xs"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-md bg-emerald-50 text-[#136F46] px-2 py-0.5 text-[11px] font-bold">
                            {bn ? 'ফি ছাড় আবেদন' : 'Fee Waiver'}
                          </span>
                          <span className="rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px] font-semibold">
                            {cls ? (bn ? cls.nameBn : cls.nameEn) : req.classId}
                          </span>
                          <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${stMeta.cls}`}>
                            {bn ? stMeta.bn : stMeta.en}
                          </span>
                        </div>
                        <h3 className="text-sm sm:text-base font-bold text-[#092C44]">
                          {req.studentName}{' '}
                          <span className="font-mono-tabular text-[#136F46]">
                            — ৳{req.requestedDiscount}
                          </span>
                        </h3>
                        <p className="text-xs text-slate-500">
                          {req.periodLabelBn} · {bn ? 'নির্ধারিত ফি:' : 'Base:'} ৳{req.baseAmount} ·{' '}
                          {bn ? 'আবেদনকারী:' : 'By:'}{' '}
                          <span className="font-semibold text-slate-700">{req.requestedByName}</span>
                        </p>
                      </div>

                      {req.status === 'pending' && canApproveDiscount && (
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewNote('');
                              setReviewingFeeReq({ req, action: 'approve' });
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#136F46] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0F5A38] cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{bn ? 'অনুমোদন করুন' : 'Approve'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setReviewNote('');
                              setReviewingFeeReq({ req, action: 'reject' });
                            }}
                            className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            <span>{bn ? 'বাতিল' : 'Reject'}</span>
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-100 rounded-xl px-3.5 py-2">
                      <span className="font-semibold text-[#092C44]">
                        {bn ? 'কারণ: ' : 'Reason: '}
                      </span>
                      {req.reason}
                    </p>

                    {req.status !== 'pending' && req.reviewedByName && (
                      <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                        {req.status === 'approved'
                          ? bn
                            ? `অনুমোদন করেছেন: ${req.reviewedByName}`
                            : `Approved by: ${req.reviewedByName}`
                          : bn
                            ? `বাতিল করেছেন: ${req.reviewedByName}`
                            : `Rejected by: ${req.reviewedByName}`}
                        {req.reviewNote ? ` — “${req.reviewNote}”` : ''}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Class Change Request List */}
      {showClassChanges && (
        <section className="space-y-3">
          {hubTab === 'all' && (
            <h2 className="text-sm font-bold text-[#092C44] flex items-center gap-2">
              <ClipboardCheck className="w-4 h-4 text-[#092C44]" />
              <span>{bn ? 'শ্রেণিভিত্তিক পরিবর্তন আবেদন' : 'Class Change Requests'}</span>
            </h2>
          )}
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
              {bn ? 'আবেদন তালিকা লোড হচ্ছে…' : 'Loading requests…'}
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-2">
              <Clock className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                {bn ? 'এই তালিকায় কোনো শ্রেণি পরিবর্তনের আবেদন নেই।' : 'No class change requests match this filter.'}
              </p>
            </div>
          ) : (
        <div className="space-y-3">
          {filteredRequests.map((req) => {
            const cls = classMap.get(req.targetClassId);
            const stMeta = STATUS_LABELS[req.status];
            const typeMeta = REQUEST_TYPE_LABELS[req.requestType];
            const canReview =
              req.status === 'pending' &&
              canReviewClassChangeRequest(displayRole, assignedClassIds, req.targetClassId);

            return (
              <article
                key={req.id}
                className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-md bg-[#092C44]/10 text-[#092C44] px-2 py-0.5 text-[11px] font-bold">
                        {bn ? typeMeta.bn : typeMeta.en}
                      </span>
                      <span className="rounded-md bg-slate-100 text-slate-700 px-2 py-0.5 text-[11px] font-semibold">
                        {cls ? (bn ? cls.nameBn : cls.nameEn) : req.targetClassId}
                      </span>
                      <span className={`rounded-md border px-2 py-0.5 text-[11px] font-bold ${stMeta.cls}`}>
                        {bn ? stMeta.bn : stMeta.en}
                      </span>
                    </div>
                    <h3 className="text-sm sm:text-base font-bold text-[#092C44] break-words">
                      {req.targetLabel}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {bn ? 'আবেদনকারী:' : 'Requested by:'}{' '}
                      <span className="font-semibold text-slate-700">{req.requestedByName}</span>
                    </p>
                  </div>

                  {canReview && (
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewNote('');
                          setReviewingReq({ req, action: 'approve' });
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl bg-[#136F46] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0F5A38] cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{bn ? 'অনুমোদন করুন' : 'Approve'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setReviewNote('');
                          setReviewingReq({ req, action: 'reject' });
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-bold text-red-700 hover:bg-red-100 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>{bn ? 'বাতিল' : 'Reject'}</span>
                      </button>
                    </div>
                  )}
                </div>

                {req.reason && (
                  <p className="text-xs sm:text-sm text-slate-700 bg-slate-50 border border-slate-100 rounded-xl px-3.5 py-2.5">
                    <span className="font-semibold text-[#092C44]">
                      {bn ? 'কারণ: ' : 'Reason: '}
                    </span>
                    {req.reason}
                  </p>
                )}

                {req.changedFields.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {req.changedFields.slice(0, 6).map((field) => {
                      const beforeVal = req.beforeSnapshot[field];
                      const afterVal = req.proposedPayload[field];
                      return (
                        <div
                          key={field}
                          className="rounded-lg border border-slate-200 px-3 py-2 text-xs flex flex-wrap items-center gap-1.5"
                        >
                          <span className="font-bold text-slate-700">{field}:</span>
                          {beforeVal !== undefined && (
                            <>
                              <span className="text-slate-400 line-through break-all">
                                {String(beforeVal || '—')}
                              </span>
                              <ArrowRight className="w-3 h-3 text-slate-400 shrink-0" />
                            </>
                          )}
                          <span className="font-semibold text-[#136F46] break-all">
                            {Array.isArray(afterVal)
                              ? afterVal.join(', ') || '—'
                              : String(afterVal ?? req.proposedPayload.note ?? '—')}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {req.status !== 'pending' && req.reviewedByName && (
                  <p className="text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                    {req.status === 'approved'
                      ? bn
                        ? `অনুমোদন করেছেন: ${req.reviewedByName}`
                        : `Approved by: ${req.reviewedByName}`
                      : bn
                        ? `বাতিল করেছেন: ${req.reviewedByName}`
                        : `Rejected by: ${req.reviewedByName}`}
                    {req.reviewNote ? ` — “${req.reviewNote}”` : ''}
                  </p>
                )}
              </article>
            );
          })}
        </div>
          )}
        </section>
      )}

      {/* Compose New Request Modal */}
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
            onSubmit={(e) => void handleSubmitRequest(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-100">
              <h3 className="font-display text-base font-bold text-[#092C44]">
                {bn ? 'নতুন পরিবর্তনের আবেদন পাঠান' : 'Submit Change Request'}
              </h3>
              <button
                type="button"
                disabled={submitting}
                onClick={() => setComposeOpen(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {bn ? 'আবেদনের ধরন' : 'Request Type'}
                  </label>
                  <select
                    value={reqType}
                    onChange={(e) => setReqType(e.target.value as ClassChangeRequestType)}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                  >
                    {(Object.keys(REQUEST_TYPE_LABELS) as ClassChangeRequestType[]).map((k) => (
                      <option key={k} value={k}>
                        {bn ? REQUEST_TYPE_LABELS[k].bn : REQUEST_TYPE_LABELS[k].en}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {bn ? 'লক্ষ্য শ্রেণি' : 'Target Class'}
                  </label>
                  <select
                    value={targetClassId}
                    onChange={(e) => {
                      setTargetClassId(e.target.value);
                      setSelectedStudentId('');
                    }}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-xs font-semibold"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {bn ? c.nameBn : c.nameEn}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {reqType === 'student_edit' && (
                <>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {bn ? 'শিক্ষার্থী নির্বাচন করুন' : 'Select Student'}
                    </label>
                    <select
                      value={selectedStudentId}
                      onChange={(e) => setSelectedStudentId(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="">{bn ? 'তালিকা থেকে বাছাই করুন' : 'Choose student'}</option>
                      {classStudents.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.nameBn} ({bn ? `রোল ${s.classRoll}` : `Roll ${s.classRoll}`})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {bn ? 'যে তথ্য বদলাতে চান' : 'Field to Update'}
                    </label>
                    <select
                      value={changeFieldName}
                      onChange={(e) => setChangeFieldName(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-xs"
                    >
                      <option value="guardianPhone">{bn ? 'অভিভাবকের মোবাইল' : 'Guardian Phone'}</option>
                      <option value="nameBn">{bn ? 'নাম (বাংলা)' : 'Name (Bangla)'}</option>
                      <option value="classRoll">{bn ? 'রোল নম্বর' : 'Roll No'}</option>
                      <option value="address">{bn ? 'ঠিকানা' : 'Address'}</option>
                      <option value="notes">{bn ? 'মন্তব্য / নোট' : 'Notes'}</option>
                    </select>
                  </div>
                </>
              )}

              {reqType !== 'student_edit' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    {bn ? 'শিক্ষার্থী / বিষয় / শিরোনাম *' : 'Student / Subject / Title *'}
                  </label>
                  <input
                    type="text"
                    value={targetLabel}
                    onChange={(e) => setTargetLabel(e.target.value)}
                    maxLength={160}
                    className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'প্রস্তাবিত নতুন মান / বিবরণ' : 'Proposed New Value / Details'}
                </label>
                <input
                  type="text"
                  value={newValueText}
                  onChange={(e) => setNewValueText(e.target.value)}
                  maxLength={300}
                  className="w-full min-h-[42px] px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  {bn ? 'পরিবর্তনের কারণ *' : 'Reason for Change *'}
                </label>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  rows={3}
                  maxLength={500}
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
                  {submitting ? (bn ? 'পাঠানো হচ্ছে…' : 'Sending…') : bn ? 'আবেদন পাঠান' : 'Submit'}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Approve / Reject Confirm Modal */}
      {reviewingReq && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!reviewBusy) setReviewingReq(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-[#092C44]">
              {reviewingReq.action === 'approve'
                ? bn
                  ? 'আবেদন অনুমোদন করবেন?'
                  : 'Approve this request?'
                : bn
                  ? 'আবেদন বাতিল করবেন?'
                  : 'Reject this request?'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {reviewingReq.action === 'approve'
                ? bn
                  ? `“${reviewingReq.req.targetLabel}” অনুমোদন করলে সাথে সাথে মূল রেকর্ড আপডেট হবে এবং সবার পর্দায় দেখাবে।`
                  : `Approving “${reviewingReq.req.targetLabel}” immediately applies the change live for everyone.`
                : bn
                  ? `“${reviewingReq.req.targetLabel}” আবেদনটি বাতিল হিসেবে চিহ্নিত হবে।`
                  : `“${reviewingReq.req.targetLabel}” will be marked as rejected.`}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {bn ? 'মন্তব্য (ঐচ্ছিক)' : 'Review Note (optional)'}
              </label>
              <textarea
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                rows={2}
                maxLength={400}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => setReviewingReq(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                {bn ? 'ফিরে যান' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => void handleConfirmReview()}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-60 ${
                  reviewingReq.action === 'approve'
                    ? 'bg-[#136F46] hover:bg-[#0F5A38]'
                    : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                {reviewBusy
                  ? bn
                    ? 'প্রক্রিয়াধীন…'
                    : 'Processing…'
                  : reviewingReq.action === 'approve'
                    ? bn
                      ? 'নিশ্চিত করে অনুমোদন করুন'
                      : 'Confirm Approve'
                    : bn
                      ? 'নিশ্চিত করে বাতিল করুন'
                      : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Fee Discount Approve / Reject Confirm Modal */}
      {reviewingFeeReq && (
        <div
          className="fixed inset-0 z-[95] bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!reviewBusy) setReviewingFeeReq(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4"
          >
            <h3 className="font-display text-base font-bold text-[#092C44]">
              {reviewingFeeReq.action === 'approve'
                ? bn
                  ? 'ফি ছাড়ের আবেদন অনুমোদন করবেন?'
                  : 'Approve this fee waiver?'
                : bn
                  ? 'ফি ছাড়ের আবেদন বাতিল করবেন?'
                  : 'Reject this fee waiver?'}
            </h3>
            <p className="text-xs text-slate-600 leading-relaxed">
              {reviewingFeeReq.action === 'approve'
                ? bn
                  ? `“${reviewingFeeReq.req.studentName}”-এর জন্য ৳${reviewingFeeReq.req.requestedDiscount} মওকুফ/ছাড় অনুমোদন করলে স্বয়ংক্রিয়ভাবে রসিদসহ লেজারে যুক্ত হবে।`
                  : `Approving BDT ${reviewingFeeReq.req.requestedDiscount} waiver for “${reviewingFeeReq.req.studentName}” immediately writes an official waiver ledger entry.`
                : bn
                  ? `“${reviewingFeeReq.req.studentName}”-এর ৳${reviewingFeeReq.req.requestedDiscount} ছাড়ের আবেদনটি বাতিল হবে।`
                  : `This waiver request will be marked as rejected.`}
            </p>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {bn ? 'মন্তব্য (ঐচ্ছিক)' : 'Review Note (optional)'}
              </label>
              <textarea
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                rows={2}
                maxLength={300}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => setReviewingFeeReq(null)}
                className="min-h-[40px] px-4 py-2 rounded-lg border border-slate-300 text-xs font-bold text-slate-700 cursor-pointer"
              >
                {bn ? 'ফিরে যান' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={reviewBusy}
                onClick={() => void handleConfirmFeeReview()}
                className={`min-h-[40px] px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer disabled:opacity-60 ${
                  reviewingFeeReq.action === 'approve'
                    ? 'bg-[#136F46] hover:bg-[#0F5A38]'
                    : 'bg-red-700 hover:bg-red-800'
                }`}
              >
                {reviewBusy
                  ? bn
                    ? 'প্রক্রিয়াধীন…'
                    : 'Processing…'
                  : reviewingFeeReq.action === 'approve'
                    ? bn
                      ? 'নিশ্চিত করে অনুমোদন করুন'
                      : 'Confirm Approve'
                    : bn
                      ? 'নিশ্চিত করে বাতিল করুন'
                      : 'Confirm Reject'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
