// এই ফাইলটি বর্তমান অ্যাডমিন, প্রধান শিক্ষক, হিসাবরক্ষক ও শিক্ষকদের তালিকা ও দ্রুত অ্যাকশন দেখায়।
import { KeyRound, Pencil, Trash2 } from 'lucide-react';
import { ROLE_LABELS } from '../../lib/i18n';
import type { SettingsCtx } from './useSettingsController';

export function MembersDirectoryList({ ctx }: { ctx: SettingsCtx }) {
  const {
    confirmDeleteKey,
    currentUserUid,
    deletingKey,
    handleConfirmDelete,
    handleEditMember,
    lang,
    members,
    onRemoveMember,
    onSendStaffPasswordReset,
    resettingMemberEmail,
    setConfirmDeleteKey,
    setResetMemberMsg,
    setResettingMemberEmail,
    toggleMemberStatus,
  } = ctx;
  const bn = lang === 'bn';
  const uniqueMembers = (() => {
    const seen = new Map<string, (typeof members)[number]>();
    for (const m of members) {
      const key = (m.email || m.uid || '').trim().toLowerCase();
      if (!key) continue;
      const existing = seen.get(key);
      if (!existing) {
        seen.set(key, m);
      } else if (existing.status === 'suspended' && m.status !== 'suspended') {
        seen.set(key, m);
      }
    }
    return Array.from(seen.values());
  })();

  return (
    <div className="space-y-3">
      <h3 className="text-sm sm:text-base font-bold text-slate-900">
        {bn ? `বর্তমান স্টাফ সদস্যবৃন্দ (${uniqueMembers.length})` : `Staff Directory (${uniqueMembers.length})`}
      </h3>
      <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 overflow-hidden">
        {uniqueMembers.map((m) => {
          const roleLabel = ROLE_LABELS[m.role]?.[bn ? 'bn' : 'en'] || m.role;
          const isSelf = m.uid === currentUserUid;
          const delKey = `member:${m.email}`;
          const suspended = m.status === 'suspended';
          const cleanName = (m.displayName || '').trim();
          const showEmailSubtitle = Boolean(cleanName) && cleanName.toLowerCase() !== (m.email || '').trim().toLowerCase();

          return (
            <div
              key={m.uid || m.email}
              className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 text-sm"
            >
              <div className="min-w-0">
                <p className="font-bold text-slate-900 flex flex-wrap items-center gap-2">
                  <span className="truncate">{cleanName || m.email}</span>
                  <span className="rounded-md bg-[#092C44]/10 px-2 py-0.5 text-[11px] font-bold text-[#092C44]">
                    {roleLabel}
                  </span>
                  {suspended && (
                    <span className="rounded-md bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-700">
                      {bn ? 'স্থগিত' : 'Suspended'}
                    </span>
                  )}
                </p>
                {showEmailSubtitle && (
                  <p className="text-xs text-slate-500 break-all">{m.email}</p>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleEditMember(m)}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 cursor-pointer"
                  aria-label={bn ? 'সম্পাদনা' : 'Edit'}
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>

                {onSendStaffPasswordReset && (
                  <button
                    type="button"
                    disabled={resettingMemberEmail === m.email}
                    onClick={async () => {
                      setResettingMemberEmail(m.email);
                      try {
                        await onSendStaffPasswordReset(m.email);
                        setResetMemberMsg(
                          bn
                            ? `${m.email}-এ পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে।`
                            : `Password reset email sent to ${m.email}.`
                        );
                      } finally {
                        setResettingMemberEmail(null);
                      }
                    }}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50 cursor-pointer"
                    title={bn ? 'পাসওয়ার্ড রিসেট পাঠান' : 'Send Password Reset'}
                  >
                    <KeyRound className="h-3.5 w-3.5" />
                  </button>
                )}

                {!isSelf && (
                  <button
                    type="button"
                    onClick={() => void toggleMemberStatus(m)}
                    className={`min-h-[36px] rounded-lg border px-2.5 text-xs font-semibold cursor-pointer ${
                      suspended
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                        : 'border-amber-300 bg-amber-50 text-amber-900'
                    }`}
                  >
                    {suspended
                      ? bn ? 'সক্রিয় করুন' : 'Reactivate'
                      : bn ? 'স্থগিত' : 'Suspend'}
                  </button>
                )}

                {!isSelf &&
                  (confirmDeleteKey === delKey ? (
                    <button
                      type="button"
                      disabled={deletingKey === delKey}
                      onClick={() =>
                        void handleConfirmDelete(delKey, async () => {
                          if (onRemoveMember) await onRemoveMember(m.email);
                        })
                      }
                      className="min-h-[36px] rounded-lg bg-red-600 px-2.5 text-xs font-bold text-white cursor-pointer"
                    >
                      {bn ? 'নিশ্চিত মুছুন' : 'Confirm'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteKey(delKey)}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                      aria-label={bn ? 'অপসারণ' : 'Remove'}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
