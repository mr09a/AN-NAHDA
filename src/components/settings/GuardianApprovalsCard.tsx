// এই ফাইলটি অভিভাবক-শিক্ষার্থী লিংক অনুমোদন/বাতিল ও মোবাইল লগইন অ্যাক্সেস পুনর্গঠন কার্ড দেখায়।
import { CheckCircle2, RefreshCw, Shield, XCircle } from 'lucide-react';
import type { SettingsCtx } from './useSettingsController';

export function GuardianApprovalsCard({ ctx }: { ctx: SettingsCtx }) {
  const {
    confirmRevokeLinkId,
    guardianActionId,
    guardianLinks,
    guardianRebuildMsg,
    guardians,
    lang,
    onApproveGuardianLink,
    onRebuildGuardianAccess,
    onRevokeGuardianLink,
    rebuildingGuardianAccess,
    runGuardianLinkAction,
    setConfirmRevokeLinkId,
    setGuardianRebuildMsg,
    setRebuildingGuardianAccess,
  } = ctx;
  const bn = lang === 'bn';

  const pendingLinks = (guardianLinks || []).filter((l) => l.status === 'pending');

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm sm:text-base font-bold text-[#092C44] flex items-center gap-2">
            <Shield className="h-4 w-4 text-emerald-700" />
            <span>
              {bn ? 'অভিভাবক লগইন ও সংযোগ অনুমোদন' : 'Guardian Login & Link Approvals'}
            </span>
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            {bn
              ? `নিবন্ধিত অভিভাবক: ${guardians.length} • অপেক্ষমাণ সংযোগ: ${pendingLinks.length}`
              : `Registered guardians: ${guardians.length} • Pending links: ${pendingLinks.length}`}
          </p>
        </div>

        {onRebuildGuardianAccess && (
          <button
            type="button"
            disabled={rebuildingGuardianAccess}
            onClick={async () => {
              setRebuildingGuardianAccess(true);
              setGuardianRebuildMsg(null);
              try {
                await onRebuildGuardianAccess();
                setGuardianRebuildMsg(
                  bn ? 'অভিভাবক মোবাইল লগইন তালিকা হালনাগাদ হয়েছে।' : 'Guardian access rebuilt.'
                );
              } finally {
                setRebuildingGuardianAccess(false);
              }
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-emerald-800 disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${rebuildingGuardianAccess ? 'animate-spin' : ''}`} />
            <span>{bn ? 'মোবাইল লগইন সিঙ্ক করুন' : 'Rebuild Phone Access'}</span>
          </button>
        )}
      </div>

      {guardianRebuildMsg && (
        <p className="text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2">
          {guardianRebuildMsg}
        </p>
      )}

      {pendingLinks.length > 0 && (
        <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
          {pendingLinks.map((link) => {
            const busy = guardianActionId === link.id;
            return (
              <div key={link.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs">
                <div>
                  <p className="font-bold text-slate-900">
                    {link.guardianUid?.slice(0, 12)} → {link.studentId}
                  </p>
                  <p className="text-slate-500">{link.relation || (bn ? 'অভিভাবক' : 'Guardian')}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void runGuardianLinkAction(
                        link.id,
                        onApproveGuardianLink,
                        bn ? 'অনুমোদন করা যায়নি' : 'Failed to approve link'
                      )
                    }
                    className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 font-bold text-white disabled:opacity-60 cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{bn ? 'অনুমোদন' : 'Approve'}</span>
                  </button>
                  {confirmRevokeLinkId === link.id ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        void runGuardianLinkAction(
                          link.id,
                          onRevokeGuardianLink,
                          bn ? 'বাতিল করা যায়নি' : 'Failed to revoke link'
                        )
                      }
                      className="min-h-[36px] rounded-lg bg-red-600 px-3 font-bold text-white disabled:opacity-60 cursor-pointer"
                    >
                      {bn ? 'নিশ্চিত বাতিল' : 'Confirm'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmRevokeLinkId(link.id)}
                      className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-red-200 px-3 font-semibold text-red-700 cursor-pointer"
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      <span>{bn ? 'বাতিল' : 'Revoke'}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
