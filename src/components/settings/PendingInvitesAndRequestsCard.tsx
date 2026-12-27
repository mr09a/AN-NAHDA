// এই ফাইলটি অপেক্ষমাণ স্টাফ ইনভাইট ও নতুন অ্যাক্সেস রিকোয়েস্ট অনুমোদন/বাতিলের কার্ড দেখায়।
import type { SettingsCtx } from "./useSettingsController";
import {
  Check,
  Copy,
  KeyRound,
  Mail,
  MessageCircle,
} from 'lucide-react';
import { formatNumber, ROLE_LABELS } from '../../lib/i18n';
import type {
  NotificationPrefs,
  StorageHealthSnapshot,
} from '../../lib/notificationsAndStorage';
import type { MadrasaAmbiencePrefs } from '../../lib/solarTheme';
import { GuardianApprovalsCard } from "./GuardianApprovalsCard";

export function PendingInvitesAndRequestsCard({ ctx }: { ctx: SettingsCtx }) {
  const {
    accessRequests, buildInviteMailtoHref, buildInviteWhatsAppHref, copiedInviteEmail, copyInviteMessage, editingMemberEmail, inviteCopied, inviteMessageFor, inviteSuccess, lang, memberInvites, members, onApproveAccessRequest, onCreateDirectMember, onRejectAccessRequest, onRevokeMemberInvite, requestActionUid, requestClassesMap, requestRoleMap, resetMemberForm, resetMemberMsg, revokingInviteEmail, section, setActionError, setCopiedInviteEmail, setInviteSuccess, setMemberCreateMode, setMemberRole, setRequestActionUid, setRequestClassesMap, setRequestRoleMap, setResetMemberMsg, setRevokingInviteEmail, setShowInvitePassword, setShowMemberForm, setShowMemberPassword, showInvitePassword, showMemberForm, sortedClasses, startDirectActivateFromInvite,
  } = ctx;
  return (
    <>
          {(() => {
            const memberEmailSet = new Set(
              members.map((m) => (m.email || '').trim().toLowerCase()).filter(Boolean)
            );
            const seenInviteEmails = new Set<string>();
            const pendingInvites = memberInvites.filter((inv) => {
              if (inv.status !== 'pending') return false;
              const emailKey = (inv.email || '').trim().toLowerCase();
              if (!emailKey || memberEmailSet.has(emailKey) || seenInviteEmails.has(emailKey)) {
                return false;
              }
              seenInviteEmails.add(emailKey);
              return true;
            });
            if (pendingInvites.length === 0) return null;
            return (
              <div className="border border-amber-200 bg-amber-50/60 rounded-xl p-4 sm:p-5 space-y-3">
                <div>
                  <h3 className="text-base font-bold text-amber-950">
                    {lang === 'bn'
                      ? `⏳ অপেক্ষমাণ ইমেইল আমন্ত্রণ (${formatNumber(pendingInvites.length, 'bn')})`
                      : `⏳ Pending Email Invites (${pendingInvites.length})`}
                  </h3>
                  <p className="text-xs sm:text-sm text-amber-900 mt-1">
                    {lang === 'bn'
                      ? 'এঁদের অনুমতি অ্যাপে প্রস্তুত আছে, কিন্তু এখনো প্রথম লগইন হয়নি। (অ্যাপ স্বয়ংক্রিয়ভাবে মেইল পাঠায় না — নিচের "ইমেইলে পাঠান" বা "WhatsApp" বাটন দিয়ে বার্তাটি পাঠিয়ে দিন।) Google দিয়ে ঢুকলে সাথে সাথে চালু হবে।'
                      : 'Permissions are saved and awaiting first sign-in. (No background email is auto-sent — use "Email" or "WhatsApp" below to notify them.) Google sign-in activates immediately.'}
                  </p>
                </div>
                <div className="divide-y divide-amber-200/70 bg-white border border-amber-200 rounded-lg">
                  {pendingInvites.map((inv) => {
                    const cleanName = (inv.displayName || '').trim();
                    const showParenEmail =
                      Boolean(cleanName) &&
                      cleanName.toLowerCase() !== (inv.email || '').trim().toLowerCase();
                    return (
                    <div
                      key={inv.id}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-sm"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 break-all">
                          {cleanName || inv.email}
                          {showParenEmail && (
                            <>
                              {' '}
                              <span className="font-normal text-slate-500">({inv.email})</span>
                            </>
                          )}
                        </p>
                        <p className="text-xs text-slate-600 mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#092C44]">
                            {ROLE_LABELS[inv.role]?.[lang] || inv.role}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200 font-bold">
                            {lang === 'bn' ? '⏳ লগইন বাকি' : 'Pending first sign-in'}
                          </span>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {onCreateDirectMember && (
                          <button
                            type="button"
                            onClick={() => startDirectActivateFromInvite(inv)}
                            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] cursor-pointer whitespace-nowrap"
                          >
                            <KeyRound className="w-3.5 h-3.5 shrink-0" />
                            <span>{lang === 'bn' ? 'পাসওয়ার্ডসহ চালু ও পাঠান' : 'Activate with Password'}</span>
                          </button>
                        )}
                        <a
                          href={buildInviteMailtoHref(inv.email, inv.displayName, inv.role, 'invite')}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#092C44] bg-sky-50 border border-sky-200 rounded-lg hover:bg-sky-100"
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>{lang === 'bn' ? 'ইমেইলে পাঠান' : 'Email'}</span>
                        </a>
                        <a
                          href={buildInviteWhatsAppHref(inv.email, inv.displayName, inv.role, 'invite')}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp</span>
                        </a>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(
                                inviteMessageFor(inv.email, inv.displayName, inv.role, 'invite')
                              );
                              setCopiedInviteEmail(inv.email);
                              window.setTimeout(() => {
                                setCopiedInviteEmail((prev) => (prev === inv.email ? null : prev));
                              }, 2000);
                            } catch {
                              // ignore
                            }
                          }}
                          className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-slate-700 border border-slate-300 rounded-lg hover:bg-slate-50 cursor-pointer"
                        >
                          {copiedInviteEmail === inv.email ? <Check className="w-3.5 h-3.5 text-[#136F46]" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>
                            {copiedInviteEmail === inv.email
                              ? lang === 'bn' ? 'কপি হয়েছে ✓' : 'Copied ✓'
                              : lang === 'bn' ? 'বার্তা কপি' : 'Copy'}
                          </span>
                        </button>
                        {onRevokeMemberInvite && (
                          <button
                            type="button"
                            disabled={revokingInviteEmail === inv.email}
                            onClick={async () => {
                              setRevokingInviteEmail(inv.email);
                              setActionError(null);
                              try {
                                await onRevokeMemberInvite(inv.email);
                              } catch (err) {
                                setActionError(
                                  err instanceof Error ? err.message : 'আমন্ত্রণ বাতিল করা যায়নি'
                                );
                              } finally {
                                setRevokingInviteEmail(null);
                              }
                            }}
                            className="min-h-[40px] px-3 py-1.5 text-xs font-bold text-red-700 border border-red-300 rounded-lg hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                          >
                            {revokingInviteEmail === inv.email
                              ? '...'
                              : lang === 'bn'
                                ? 'বাতিল করুন'
                                : 'Revoke'}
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

          <GuardianApprovalsCard ctx={ctx} />
    </>
  );
}

