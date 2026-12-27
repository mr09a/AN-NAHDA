// এই ফাইলটি স্টাফ রোল, ইনভাইট, অ্যাক্সেস রিকোয়েস্ট ও অভিভাবক অনুমোদন সেকশনকে একত্র করে।
import { PendingInvitesAndRequestsCard } from './PendingInvitesAndRequestsCard';
import type { SettingsCtx } from "./useSettingsController";
import {
  Bell,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Mail,
  MessageCircle,
  UserPlus,
  X,
} from 'lucide-react';
import { formatNumber } from '../../lib/i18n';
import type {
  NotificationPrefs,
  StorageHealthSnapshot,
} from '../../lib/notificationsAndStorage';
import type { MadrasaAmbiencePrefs } from '../../lib/solarTheme';
import { type StaffRole } from '../../types/madrasa';
import { QuickAdminForm } from "./QuickAdminForm";
import { MemberEditorForm } from "./MemberEditorForm";
import { MembersDirectoryList } from "./MembersDirectoryList";

export function RolesSection({ ctx }: { ctx: SettingsCtx }) {
  const {
    accessRequests, buildInviteMailtoHref, buildInviteWhatsAppHref, copiedInviteEmail, copyInviteMessage, editingMemberEmail, inviteCopied, inviteMessageFor, inviteSuccess, lang, memberInvites, members, onApproveAccessRequest, onCreateDirectMember, onRejectAccessRequest, onRevokeMemberInvite, requestActionUid, requestClassesMap, requestRoleMap, resetMemberForm, resetMemberMsg, revokingInviteEmail, section, setActionError, setCopiedInviteEmail, setInviteSuccess, setMemberCreateMode, setMemberRole, setRequestActionUid, setRequestClassesMap, setRequestRoleMap, setResetMemberMsg, setRevokingInviteEmail, setShowInvitePassword, setShowMemberForm, setShowMemberPassword, showInvitePassword, showMemberForm, sortedClasses, startDirectActivateFromInvite,
  } = ctx;

  return (
    <>
        <section className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
          <div className="pb-4 border-b border-slate-200">
            <h2 className="font-display text-base sm:text-lg font-bold text-slate-900">
              {lang === 'bn'
                ? 'সবার দায়িত্ব ও ভূমিকা'
                : 'Roles & Responsibilities'}
            </h2>
            <p className="text-sm sm:text-base text-slate-600 mt-1.5 leading-relaxed">
              {lang === 'bn'
                ? 'এখান থেকেই খুব সহজে নতুন অ্যাডমিন, অ্যাকাউন্ট্যান্ট বা শিক্ষক তৈরি ও পরিবর্তন করুন। সরাসরি তৈরি করলে পাসওয়ার্ড স্বয়ংক্রিয়ভাবে বসে যাবে — আর কেউ নিজে অ্যাকাউন্ট খুললে নিচেই ১ ক্লিকে অনুমোদন দিতে পারবেন।'
                : 'Easily create, update, and approve admins, accountants, or teachers right here. Direct creation auto-fills a password; self-registered accounts appear below for 1-tap approval.'}
            </p>
          </div>

          <div className="bg-amber-50 border border-amber-300 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <p className="font-bold text-sm text-amber-950">
                {lang === 'bn' ? '👑 নতুন অ্যাডমিন যুক্ত করুন (নিচের মূল ফর্মেই)' : '👑 Add New Admin (main form below)'}
              </p>
              <p className="text-xs text-amber-900 mt-0.5">
                {lang === 'bn'
                  ? 'অন্য কাউকে সর্বময় নিয়ন্ত্রণ দেওয়ার জন্য তাৎক্ষণিকভাবে ইমেইল ও পাসওয়ার্ডসহ অ্যাডমিন অ্যাকাউন্ট তৈরি করুন।'
                  : 'Instantly create an admin account with email & password for supreme control.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetMemberForm(true);
                setMemberRole('admin');
                setMemberCreateMode('direct');
                setInviteSuccess(null);
                setActionError(null);
                setShowMemberForm(true);
                const el = document.getElementById('member-invite-form');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] cursor-pointer whitespace-nowrap shrink-0"
            >
              {lang === 'bn' ? 'অ্যাডমিন তৈরি করুন' : 'Create Admin'}
            </button>
          </div>

          {resetMemberMsg && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 text-sm font-medium text-emerald-950 flex items-center justify-between gap-2" role="status">
              <span>{resetMemberMsg}</span>
              <button
                type="button"
                onClick={() => setResetMemberMsg(null)}
                className="text-emerald-700 hover:bg-emerald-100 rounded-lg p-1 cursor-pointer shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {(() => {
            const memberEmailSet = new Set(
              members.map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean)
            );
            const seenReqEmails = new Set<string>();
            const pendingReqs = accessRequests.filter((r) => {
              if (r.status !== 'pending') return false;
              const emailKey = (r.email || '').trim().toLowerCase();
              if (!emailKey || memberEmailSet.has(emailKey) || seenReqEmails.has(emailKey)) {
                return false;
              }
              seenReqEmails.add(emailKey);
              return true;
            });
            if (pendingReqs.length === 0 || !onApproveAccessRequest) return null;
            return (
              <div className="bg-sky-50 border-2 border-sky-300 rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="text-base font-bold text-[#092C44] flex items-center gap-2">
                    <Bell className="w-5 h-5 text-sky-700" />
                    <span>
                      {lang === 'bn'
                        ? `নতুন অ্যাকাউন্ট অনুমোদনের অপেক্ষায় (${formatNumber(pendingReqs.length, 'bn')})`
                        : `New Accounts Waiting for Approval (${pendingReqs.length})`}
                    </span>
                  </h3>
                  <p className="text-xs sm:text-sm text-sky-950 mt-1">
                    {lang === 'bn'
                      ? 'এঁরা অ্যাপ থেকে নিজে অ্যাকাউন্ট খুলেছেন। ইমেইল ভেরিফিকেশন বা UID কপি ছাড়াই দায়িত্ব বাছাই করে ১ ক্লিকে চালু করে দিন।'
                      : 'These users registered from the app. Pick a role and approve in 1 tap — no email verification or UID copy needed.'}
                  </p>
                </div>
                <div className="space-y-3">
                  {pendingReqs.map((req) => {
                    const chosenRole = requestRoleMap[req.uid] || req.requestedRole || 'teacher';
                    const chosenClasses = requestClassesMap[req.uid] || [];
                    const busy = requestActionUid === req.uid;
                    const cleanName = (req.displayName || '').trim();
                    const showReqEmail = Boolean(cleanName) && cleanName.toLowerCase() !== (req.email || '').trim().toLowerCase();
                    return (
                      <div key={req.uid} className="bg-white border border-sky-200 rounded-xl p-3.5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-bold text-slate-900 break-all">
                              {cleanName || req.email}
                            </p>
                            {showReqEmail && (
                              <p className="text-xs text-slate-600 break-all">{req.email}</p>
                            )}
                            {req.note && (
                              <p className="text-xs text-sky-900 mt-1 italic">“{req.note}”</p>
                            )}
                          </div>
                          <select
                            value={chosenRole}
                            onChange={(e) =>
                              setRequestRoleMap((prev) => ({
                                ...prev,
                                [req.uid]: e.target.value as StaffRole,
                              }))
                            }
                            aria-label={lang === 'bn' ? 'দায়িত্ব নির্বাচন করুন' : 'Select role'}
                            className="min-h-[42px] px-3 py-1.5 text-sm font-semibold bg-slate-50 border border-slate-300 rounded-lg"
                          >
                            <option value="admin">{lang === 'bn' ? '👑 অ্যাডমিন (Admin)' : '👑 Admin'}</option>
                            <option value="head_teacher">{lang === 'bn' ? '🎖️ প্রধান শিক্ষক (Head Teacher)' : '🎖️ Head Teacher'}</option>
                            <option value="moderator">{lang === 'bn' ? '🧮 অ্যাকাউন্ট্যান্ট' : '🧮 Accountant'}</option>
                            <option value="class_teacher">{lang === 'bn' ? '🏫 শ্রেণি শিক্ষক' : '🏫 Class Teacher'}</option>
                            <option value="teacher">{lang === 'bn' ? '🎓 বিষয় শিক্ষক' : '🎓 Subject Teacher'}</option>
                          </select>
                        </div>
                        {(chosenRole === 'teacher' || chosenRole === 'class_teacher') && (
                          <div className="flex flex-wrap gap-1.5">
                            {sortedClasses.map((c) => {
                              const picked = chosenClasses.includes(c.id);
                              return (
                                <button
                                  key={c.id}
                                  type="button"
                                  onClick={() =>
                                    setRequestClassesMap((prev) => ({
                                      ...prev,
                                      [req.uid]: picked
                                        ? chosenClasses.filter((id) => id !== c.id)
                                        : [...chosenClasses, c.id],
                                    }))
                                  }
                                  className={`px-2.5 py-1 text-xs font-semibold rounded-lg border cursor-pointer ${
                                    picked
                                      ? 'bg-[#092C44] text-white border-[#092C44]'
                                      : 'bg-slate-50 text-slate-700 border-slate-300'
                                  }`}
                                >
                                  {picked ? '✓ ' : ''}
                                  {lang === 'bn' ? c.nameBn : c.nameEn}
                                </button>
                              );
                            })}
                          </div>
                        )}
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={async () => {
                              setRequestActionUid(req.uid);
                              setActionError(null);
                              try {
                                await onApproveAccessRequest({
                                  requestUid: req.uid,
                                  email: req.email,
                                  displayName: req.displayName || req.email.split('@')[0],
                                  role: chosenRole,
                                  assignedClassIds: chosenClasses,
                                });
                              } catch (err) {
                                setActionError(
                                  err instanceof Error ? err.message : 'অনুমোদন করা যায়নি'
                                );
                              } finally {
                                setRequestActionUid(null);
                              }
                            }}
                            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 text-sm font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5C3A] disabled:opacity-60 cursor-pointer"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            <span>
                              {busy
                                ? '...'
                                : lang === 'bn'
                                  ? 'অনুমোদন ও চালু করুন'
                                  : 'Approve & Activate'}
                            </span>
                          </button>
                          {onRejectAccessRequest && (
                            <button
                              type="button"
                              disabled={busy}
                              onClick={async () => {
                                setRequestActionUid(req.uid);
                                setActionError(null);
                                try {
                                  await onRejectAccessRequest(req.uid);
                                } catch (err) {
                                  setActionError(
                                    err instanceof Error ? err.message : 'বাতিল করা যায়নি'
                                  );
                                } finally {
                                  setRequestActionUid(null);
                                }
                              }}
                              className="min-h-[44px] px-4 py-2 text-sm font-semibold text-red-700 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-60 cursor-pointer"
                            >
                              {lang === 'bn' ? 'বাতিল' : 'Reject'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <details className="bg-[#092C44] rounded-xl border-b-4 border-[#E5A913] overflow-hidden">
            <summary className="px-4 py-3.5 sm:px-5 text-sm sm:text-base font-bold text-white cursor-pointer select-none list-none flex items-center justify-between gap-2">
              <span>{lang === 'bn' ? '👑 শুধু Admin-এর ঐচ্ছিক শর্টকাট — মূল ফর্ম নিচে (একই কাজ)' : '👑 Optional Admin-only shortcut — main form below (same thing)'}</span>
              <span className="text-xs font-normal text-amber-300">{lang === 'bn' ? 'খুলুন' : 'Toggle'}</span>
            </summary>
          <QuickAdminForm ctx={ctx} />
          </details>

          <button
            type="button"
            onClick={() => {
              if (showMemberForm && !editingMemberEmail) {
                resetMemberForm(false);
                setShowMemberForm(false);
              } else {
                resetMemberForm(true);
                setInviteSuccess(null);
                setActionError(null);
                setShowMemberPassword(false);
                setShowMemberForm(true);
                window.setTimeout(() => {
                  document
                    .getElementById('member-invite-form')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 50);
              }
            }}
            className="w-full min-h-[58px] inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base sm:text-lg font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5C3A] cursor-pointer"
          >
            <UserPlus className="w-5 h-5 sm:w-6 sm:h-6" />
            <span>
              {showMemberForm && !editingMemberEmail
                ? lang === 'bn'
                  ? 'ফর্ম বন্ধ করুন'
                  : 'Close Form'
                : lang === 'bn'
                  ? '➕ নতুন Admin / শিক্ষক তৈরি করুন'
                  : '➕ Create New Admin / Teacher'}
            </span>
          </button>

          {inviteSuccess && (
            <div className="bg-emerald-50 border border-emerald-300 rounded-xl p-4 sm:p-5 space-y-3">
              <p className="text-base sm:text-lg font-bold text-emerald-900 leading-relaxed">
                ✅ {inviteSuccess.name || inviteSuccess.email}{' '}
                {inviteSuccess.mode === 'direct'
                  ? lang === 'bn'
                    ? '— নতুন অ্যাকাউন্ট তৈরি ও সরাসরি চালু করা হয়েছে!'
                    : '— account created and activated immediately!'
                  : lang === 'bn'
                    ? 'যোগ করা হয়েছে!'
                    : 'has been added!'}
              </p>
              <p className="text-sm sm:text-base text-emerald-900 leading-relaxed">
                {inviteSuccess.mode === 'direct'
                  ? lang === 'bn'
                    ? `এখন আর কোনো অনুমোদন বা ইমেইল ভেরিফিকেশনের দরকার নেই — তিনি নিচের ইমেইল ও পাসওয়ার্ড দিয়ে এখনই লগইন করতে পারবেন। নিচের বাটন থেকে সরাসরি Gmail/Email বা WhatsApp-এ পাঠিয়ে দিন।`
                    : `No extra approval or verification needed — they can sign in immediately with the email and password below. Send it via Email or WhatsApp right away.`
                  : lang === 'bn'
                    ? `তাঁর অনুমতি অ্যাপে সংরক্ষিত হয়েছে। এই অ্যাপ থেকে স্বয়ংক্রিয়ভাবে Google-এ মেইল যায় না — নিচের "Gmail / ইমেইলে পাঠান" অথবা "WhatsApp-এ পাঠান" বাটনে চাপ দিয়ে বার্তাটি পাঠিয়ে দিন। তিনি ${inviteSuccess.email} দিয়ে লগইন করলেই প্যানেল চালু হবে।`
                    : `Permission is saved in the app. No background email is auto-sent — tap "Send via Email" or "WhatsApp" below to deliver it. Their panel activates once they sign in with ${inviteSuccess.email}.`}
              </p>
              {inviteSuccess.mode === 'direct' && inviteSuccess.password && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1.5 text-xs sm:text-sm text-amber-950">
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono-tabular">
                    <span>
                      <strong className="font-sans">{lang === 'bn' ? 'ইমেইল:' : 'Email:'}</strong>{' '}
                      {inviteSuccess.email}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <strong className="font-sans">{lang === 'bn' ? 'অস্থায়ী পাসওয়ার্ড:' : 'Temporary password:'}</strong>{' '}
                      {showInvitePassword ? inviteSuccess.password : '••••••••'}
                      <button
                        type="button"
                        onClick={() => setShowInvitePassword((v) => !v)}
                        aria-label={showInvitePassword ? (lang === 'bn' ? 'পাসওয়ার্ড লুকান' : 'Hide password') : lang === 'bn' ? 'পাসওয়ার্ড দেখান' : 'Show password'}
                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                      >
                        {showInvitePassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </span>
                  </div>
                  <p className="text-xs text-amber-900">
                    {lang === 'bn'
                      ? 'নিরাপত্তার জন্য এই পাসওয়ার্ড কোথাও সেভ থাকে না—পর্দা বন্ধ করার আগেই নিচের বাটন থেকে পাঠিয়ে বা কপি করে নিন।'
                      : 'For security, this password is not stored—copy or send it before closing this card.'}
                  </p>
                </div>
              )}
              <pre className="whitespace-pre-wrap break-words bg-white border border-emerald-200 rounded-lg p-3.5 text-sm text-slate-800 leading-relaxed">
                {(() => {
                  const text = inviteMessageFor(
                    inviteSuccess.email,
                    inviteSuccess.name,
                    inviteSuccess.role,
                    inviteSuccess.mode,
                    inviteSuccess.password
                  );
                  return !showInvitePassword && inviteSuccess.password
                    ? text.split(inviteSuccess.password).join('••••••••')
                    : text;
                })()}
              </pre>
              <div className="flex flex-wrap gap-2">
                <a
                  href={buildInviteMailtoHref(
                    inviteSuccess.email,
                    inviteSuccess.name,
                    inviteSuccess.role,
                    inviteSuccess.mode,
                    inviteSuccess.password
                  )}
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 text-sm sm:text-base font-bold text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E]"
                >
                  <Mail className="w-5 h-5" />
                  <span>{lang === 'bn' ? 'Gmail / ইমেইলে পাঠান' : 'Send via Email'}</span>
                </a>
                <a
                  href={buildInviteWhatsAppHref(
                    inviteSuccess.email,
                    inviteSuccess.name,
                    inviteSuccess.role,
                    inviteSuccess.mode,
                    inviteSuccess.password
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 text-sm sm:text-base font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38]"
                >
                  <MessageCircle className="w-5 h-5" />
                  <span>{lang === 'bn' ? 'WhatsApp-এ পাঠান' : 'Send on WhatsApp'}</span>
                </a>
                <button
                  type="button"
                  onClick={() => void copyInviteMessage()}
                  className="min-h-[48px] inline-flex items-center gap-2 px-5 py-2.5 text-sm sm:text-base font-bold text-slate-800 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                >
                  <Copy className="w-5 h-5" />
                  <span>
                    {inviteCopied
                      ? lang === 'bn'
                        ? 'কপি হয়েছে ✓'
                        : 'Copied ✓'
                      : lang === 'bn'
                        ? 'বার্তা কপি করুন'
                        : 'Copy Message'}
                  </span>
                </button>
              </div>
            </div>
          )}

          {showMemberForm && (
          <MemberEditorForm ctx={ctx} />

          )}

          <MembersDirectoryList ctx={ctx} />

          <PendingInvitesAndRequestsCard ctx={ctx} />
        </section>
    </>
  );
}


