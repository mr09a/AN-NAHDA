// এই ফাইলটি অফলাইন ক্যাশ বার্তা, লোড এরর, অ্যাক্সেস যাচাই ও আপডেট/ব্যাকআপ ব্যানার দেখায়।
import { AlertTriangle, Database, RefreshCw, X } from 'lucide-react';
import type { AppCtx } from '../../hooks/useAppController';
import { formatAuthError, reloadCurrentUser, sendEmailVerificationToCurrentUser } from '../../lib/firebase';
import { formatNumber } from '../../lib/i18n';
import { submitStaffAccessRequest } from '../../lib/workspaceService';
import type { StaffRole } from '../../types/madrasa';
import { AppUpdateAndBackupBanners } from './AppUpdateAndBackupBanners';

export function AppStatusBanners({ app }: { app: AppCtx }) {
  const {
    access,
    accessError,
    accessLoading,
    activeTab,
    authUser,
    handleLockSession,
    handleManualSync,
    lang,
    loadErrors,
    loginName,
    navigateTo,
    openUnlockModal,
    portalRole,
    quotaExhaustedUntilRef,
    requestBusy,
    requestRoleChoice,
    requestSentMsg,
    setAccessError,
    setAccessRefreshNonce,
    setListenerRetryNonce,
    setLoadErrors,
    setRequestBusy,
    setRequestRoleChoice,
    setRequestSentMsg,
    setUsingPhoneCache,
    setVerificationBusy,
    setVerificationMsg,
    unreadMessageCount,
    usingPhoneCache,
    verificationBusy,
    verificationMsg,
    verifiedAccessKeyRef,
    workspace,
  } = app;

  return (
    <>
      {(usingPhoneCache || loadErrors.some((e) => e.code === 'resource-exhausted')) && (
        <div
          role="status"
          className="no-print mb-3 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs sm:text-sm text-amber-950 flex items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2 min-w-0">
            <Database className="w-4 h-4 text-amber-700 shrink-0" />
            <span className="font-semibold">
              {lang === 'bn'
                ? 'ফোনে জমা তথ্য দেখানো হচ্ছে'
                : 'Showing cached data saved on this device'}
            </span>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleManualSync}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-amber-200/80 hover:bg-amber-300/80 text-amber-950 cursor-pointer"
            >
              {lang === 'bn' ? 'নতুন তথ্য আনুন' : 'Refresh'}
            </button>
            <button
              type="button"
              onClick={() => {
                setUsingPhoneCache(false);
                setLoadErrors((prev) => prev.filter((e) => e.code !== 'resource-exhausted'));
              }}
              className="p-1 text-amber-700 hover:bg-amber-100 rounded-lg cursor-pointer"
              aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}
      {loadErrors.length > 0 && (() => {
        const otherErrors = loadErrors.filter((e) => e.code !== 'resource-exhausted');
        if (otherErrors.length === 0) return null;
        return (
          <div className="no-print mb-4 space-y-3">
            {otherErrors.length > 0 && (
              <div
                role="alert"
                className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3.5 text-sm text-red-950 space-y-2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-red-700 shrink-0 mt-0.5" />
                    <div className="space-y-1 min-w-0">
                      <p className="font-bold">
                        {lang === 'bn'
                          ? `তথ্য লোড করতে সমস্যা হয়েছে (${formatNumber(otherErrors.length, 'bn')}টি অংশ)`
                          : `Some data failed to load (${otherErrors.length})`}
                      </p>
                      <ul className="space-y-1 text-xs text-red-900">
                        {otherErrors.slice(0, 4).map((item) => (
                          <li key={item.path} className="leading-relaxed">
                            <b>{item.title}:</b> {item.detail}{' '}
                            <span className="font-mono-tabular text-[11px] text-red-700/90">
                              [{item.code}]
                            </span>
                          </li>
                        ))}
                        {otherErrors.length > 4 && (
                          <li className="font-medium">
                            {lang === 'bn'
                              ? `আরও ${formatNumber(otherErrors.length - 4, 'bn')}টি ত্রুটি রয়েছে।`
                              : `${otherErrors.length - 4} more error(s).`}
                          </li>
                        )}
                      </ul>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLoadErrors((prev) => prev.filter((e) => e.code === 'resource-exhausted'))}
                    className="p-1 text-red-600 hover:bg-red-100 rounded-lg cursor-pointer shrink-0"
                    aria-label={lang === 'bn' ? 'বন্ধ করুন' : 'Dismiss'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-2 pl-6">
                  <button
                    type="button"
                    onClick={() => {
                      quotaExhaustedUntilRef.current = 0;
                      setLoadErrors([]);
                      setListenerRetryNonce((n) => n + 1);
                      if (authUser && (!access || access.kind === 'none')) {
                        setAccessRefreshNonce((n) => n + 1);
                      }
                    }}
                    className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-red-700 rounded-lg hover:bg-red-800 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>{lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Retry loading'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        );
      })()}
      {portalRole === 'guardian' && unreadMessageCount > 0 && activeTab !== 'messages' && (
        <button
          type="button"
          onClick={() => navigateTo('messages')}
          className="no-print mb-4 w-full text-left rounded-2xl border border-sky-300 bg-sky-50 px-4 py-3 text-base text-sky-950 cursor-pointer hover:bg-sky-100"
          role="status"
        >
          <b>
            {lang === 'bn'
              ? `মাদ্রাসা থেকে ${formatNumber(unreadMessageCount, 'bn')}টি নতুন বার্তা এসেছে।`
              : `${unreadMessageCount} new message(s) from the madrasa.`}
          </b>{' '}
          {lang === 'bn' ? 'পড়তে এখানে চাপ দিন।' : 'Tap to read.'}
        </button>
      )}
      {authUser && !accessLoading && (!access || access.kind === 'none') && authUser.isAnonymous && (
        <div className="no-print mb-4 bg-emerald-50 border border-[#136F46]/30 rounded-2xl px-4 py-4 text-sm text-[#092C44] space-y-3">
          <div>
            <p className="font-bold text-base">
              {lang === 'bn'
                ? 'অভিভাবক হিসেবে প্রবেশ করতে মোবাইল নম্বর দিন'
                : 'Enter your mobile number to access the guardian portal'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-slate-700">
              {lang === 'bn'
                ? 'কোনো আইডি যাচাই, ইমেইল বা পাসওয়ার্ড লাগবে না — শুধু অফিসে নিবন্ধিত ১১ সংখ্যার মোবাইল নম্বর দিলেই আপনার সন্তানের তথ্য দেখতে পারবেন।'
                : 'No ID verification, email, or password is required — just enter your registered 11-digit mobile number.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => openUnlockModal('guardian')}
              className="min-h-[42px] px-4 py-2 text-xs font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] cursor-pointer"
            >
              {lang === 'bn' ? 'মোবাইল নম্বর দিয়ে লগইন' : 'Sign in with mobile number'}
            </button>
            <button
              type="button"
              onClick={() => void handleLockSession()}
              className="min-h-[42px] px-4 py-2 text-xs font-semibold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              {lang === 'bn' ? 'ফিরে যান' : 'Back'}
            </button>
          </div>
        </div>
      )}
      {authUser && !accessLoading && !access && accessError && !authUser.isAnonymous && (
        <div className="no-print mb-4 bg-sky-50 border border-sky-300 rounded-2xl px-4 py-4 text-sm text-sky-950 space-y-2.5">
          <div>
            <p className="font-bold text-base">
              {lang === 'bn' ? 'সংযোগের কারণে লগইন যাচাই সম্পন্ন হয়নি' : 'Could not verify login due to connection'}
            </p>
            <p className="mt-1 leading-relaxed text-xs sm:text-sm">{accessError}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                verifiedAccessKeyRef.current = null;
                setAccessError(null);
                setAccessRefreshNonce((n) => n + 1);
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0D3C5E] cursor-pointer"
            >
              {lang === 'bn' ? 'আবার চেষ্টা করুন' : 'Try again'}
            </button>
            <button
              type="button"
              onClick={() => void handleLockSession()}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer"
            >
              {lang === 'bn' ? 'লগআউট' : 'Sign out'}
            </button>
          </div>
        </div>
      )}
      {authUser && !accessLoading && access?.kind === 'none' && !authUser.isAnonymous && (
        <div className="no-print mb-4 bg-amber-50 border border-amber-300 rounded-2xl px-4 py-4 text-sm text-amber-950 space-y-2.5">
          <div>
            <p className="font-bold text-base">{lang === 'bn' ? 'আপনার অনুমতি এখনো চালু হয়নি' : 'Your access is not active yet'}</p>
            <p className="mt-1 leading-relaxed">{accessError || (lang === 'bn' ? 'নিচ থেকে অ্যাডমিনের কাছে অনুমোদনের অনুরোধ পাঠান — অ্যাডমিন ১ ক্লিকে চালু করে দিলেই আপনার পর্দা খুলবে (ইমেইল ভেরিফিকেশনের অপেক্ষা করতে হবে না)।' : 'Send an approval request below — once the admin approves in 1 tap, your dashboard opens immediately.')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 bg-white/80 border border-amber-200 rounded-xl p-2.5">
            <select
              value={requestRoleChoice}
              onChange={(e) => setRequestRoleChoice(e.target.value as StaffRole)}
              aria-label={lang === 'bn' ? 'কাঙ্ক্ষিত দায়িত্ব' : 'Requested role'}
              className="min-h-[40px] px-3 py-1.5 text-xs font-semibold bg-white border border-slate-300 rounded-lg"
            >
              <option value="teacher">{lang === 'bn' ? 'বিষয় শিক্ষক হিসেবে অনুরোধ' : 'Request Subject Teacher'}</option>
              <option value="class_teacher">{lang === 'bn' ? 'শ্রেণি শিক্ষক হিসেবে অনুরোধ' : 'Request Class Teacher'}</option>
              <option value="head_teacher">{lang === 'bn' ? 'প্রধান শিক্ষক হিসেবে অনুরোধ' : 'Request Head Teacher'}</option>
              <option value="moderator">{lang === 'bn' ? 'অ্যাকাউন্ট্যান্ট হিসেবে অনুরোধ' : 'Request Accountant'}</option>
              <option value="admin">{lang === 'bn' ? 'অ্যাডমিন হিসেবে অনুরোধ' : 'Request Admin'}</option>
            </select>
            <button
              type="button"
              disabled={requestBusy}
              onClick={async () => {
                setRequestBusy(true);
                setRequestSentMsg(null);
                try {
                  await submitStaffAccessRequest(workspace.id, authUser, {
                    displayName: authUser.displayName || loginName.trim(),
                    requestedRole: requestRoleChoice,
                  });
                  setRequestSentMsg(
                    lang === 'bn'
                      ? 'অনুরোধ পাঠানো হয়েছে! অ্যাডমিনকে সেটিংস থেকে অনুমোদন দিতে বলুন, তারপর "আবার যাচাই করুন" চাপুন।'
                      : 'Request sent! Ask the admin to approve it in Settings, then tap Recheck access.'
                  );
                } catch (err) {
                  setAccessError(err instanceof Error ? err.message : formatAuthError(err, lang));
                } finally {
                  setRequestBusy(false);
                }
              }}
              className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#136F46] rounded-lg hover:bg-[#0F5A38] disabled:opacity-60 cursor-pointer"
            >
              {requestBusy
                ? lang === 'bn' ? 'পাঠানো হচ্ছে…' : 'Sending…'
                : lang === 'bn' ? '📩 অ্যাডমিনের অনুমোদন চান' : '📩 Request Admin Approval'}
            </button>
          </div>
          {requestSentMsg && (
            <p className="text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2" role="status">
              {requestSentMsg}
            </p>
          )}
          {verificationMsg && (
            <p className="text-xs font-semibold text-[#136F46] bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
              {verificationMsg}
            </p>
          )}
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <button
              type="button"
              disabled={accessLoading}
              onClick={async () => {
                await reloadCurrentUser().catch(() => null);
                await authUser.getIdToken(true).catch(() => null);
                setAccessRefreshNonce((n) => n + 1);
              }}
              className="min-h-[40px] px-3.5 py-2 text-xs font-bold text-[#092C44] bg-white border border-slate-300 rounded-xl hover:bg-slate-50 cursor-pointer disabled:opacity-60"
            >
              {accessLoading
                ? lang === 'bn' ? '⏳ যাচাই হচ্ছে…' : '⏳ Checking…'
                : lang === 'bn' ? '🔄 আবার যাচাই করুন' : '🔄 Recheck access'}
            </button>
            {!authUser.emailVerified && (
              <>
                <button
                  type="button"
                  disabled={verificationBusy}
                  onClick={async () => {
                    setVerificationBusy(true);
                    setVerificationMsg(null);
                    try {
                      await sendEmailVerificationToCurrentUser(lang);
                      setVerificationMsg(
                        lang === 'bn'
                          ? 'যাচাই ইমেইল পাঠানো হয়েছে — ইনবক্স বা Gmail-এর Spam/Promotions ফোল্ডার দেখে লিংকে ক্লিক করুন।'
                          : 'Verification email sent — check Inbox or Spam/Promotions and click the link.'
                      );
                    } catch (err) {
                      setAccessError(formatAuthError(err, lang));
                    } finally {
                      setVerificationBusy(false);
                    }
                  }}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-[#092C44] bg-white border border-amber-300 rounded-xl hover:bg-amber-100 cursor-pointer disabled:opacity-60"
                >
                  {lang === 'bn' ? 'যাচাই ইমেইল পাঠান' : 'Resend verification'}
                </button>
                <button
                  type="button"
                  disabled={verificationBusy}
                  onClick={async () => {
                    setVerificationBusy(true);
                    try {
                      await reloadCurrentUser();
                      setAccessRefreshNonce((n) => n + 1);
                    } finally {
                      setVerificationBusy(false);
                    }
                  }}
                  className="min-h-[40px] px-3 py-2 text-xs font-semibold text-[#136F46] bg-white border border-emerald-300 rounded-xl hover:bg-emerald-50 cursor-pointer disabled:opacity-60"
                >
                  {lang === 'bn' ? 'ভেরিফাই হয়েছে' : 'I verified'}
                </button>
              </>
            )}
            <button type="button" onClick={() => void handleLockSession()} className="min-h-[40px] px-4 py-2 text-xs font-bold text-white bg-[#092C44] rounded-xl cursor-pointer">{lang === 'bn' ? 'লগআউট করুন' : 'Sign out'}</button>
          </div>
          <details className="text-xs text-amber-900/80">
            <summary className="cursor-pointer font-semibold">{lang === 'bn' ? 'প্রযুক্তিগত আইডি (সাধারণত লাগে না)' : 'Technical ID (usually not needed)'}</summary>
            <p className="mt-1 break-all"><b>{authUser.uid}</b>{authUser.email ? ` · ${authUser.email}` : ''}</p>
          </details>
        </div>
      )}
      <AppUpdateAndBackupBanners app={app} />
    </>
  );
}
