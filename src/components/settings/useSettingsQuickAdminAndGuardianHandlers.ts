// এই ফাইলটি কুইক অ্যাডমিন যোগ, স্টাফ অ্যাক্টিভ/সাসপেন্ড টগল এবং অভিভাবক লিংক অনুমোদন হ্যান্ডলার পরিচালনা করে।
import { makeStaffPassword } from './inviteMessageHelpers';
import type { MemberStatus, SettingsViewProps } from './settingsTypes';
import type { SettingsStateBag } from './useSettingsState';
import type { WorkspaceMember } from '../../types/madrasa';

export function useSettingsQuickAdminAndGuardianHandlers(
  props: SettingsViewProps,
  state: SettingsStateBag
) {
  const {
    workspace,
    members,
    lang,
    accessRequests = [],
    onSaveMember,
    onCreateDirectMember,
    onApproveAccessRequest,
  } = props;

  const {
    quickAdminMode,
    quickAdminName,
    quickAdminEmail,
    quickAdminPassword,
    setActionError,
    setInviteSuccess,
    setInviteCopied,
    setSavingQuickAdmin,
    setQuickAdminName,
    setQuickAdminEmail,
    setQuickAdminPassword,
    setGuardianActionId,
    setConfirmRevokeLinkId,
  } = state;

  const handleQuickAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = quickAdminEmail.trim().toLowerCase();
    const cleanName = quickAdminName.trim() || cleanEmail.split('@')[0];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setActionError(
        lang === 'bn'
          ? 'ইমেইলটা ঠিক মনে হচ্ছে না। যেমন: name@gmail.com — বানান মিলিয়ে লিখুন।'
          : 'That email looks incorrect (e.g. name@gmail.com). Please check the spelling.'
      );
      return;
    }
    if (
      cleanEmail === workspace.ownerEmail.toLowerCase() ||
      members.some((m) => m.email.toLowerCase() === cleanEmail)
    ) {
      setActionError(
        lang === 'bn'
          ? 'এই ইমেইল আগেই যোগ করা আছে। নিচের তালিকা থেকে তাঁর নামের পাশে “বদলান” চাপ দিয়ে Admin করে দিন।'
          : 'This email is already added. Use Edit next to their name below to make them Admin.'
      );
      return;
    }
    const matchingRequest = accessRequests.find(
      (req) => req.status === 'pending' && req.email.toLowerCase() === cleanEmail
    );
    setSavingQuickAdmin(true);
    setActionError(null);
    try {
      if (matchingRequest && onApproveAccessRequest) {
        await onApproveAccessRequest({
          requestUid: matchingRequest.uid,
          email: matchingRequest.email,
          displayName: cleanName || matchingRequest.displayName,
          role: 'admin',
          assignedClassIds: [],
        });
        setInviteSuccess({
          email: cleanEmail,
          name: cleanName,
          role: 'admin',
          mode: 'invite',
        });
        setInviteCopied(false);
        setQuickAdminName('');
        setQuickAdminEmail('');
        setQuickAdminPassword('');
        return;
      }

      if (quickAdminMode === 'direct' && onCreateDirectMember) {
        const pwd = quickAdminPassword.trim() || makeStaffPassword();
        if (pwd.length < 6) {
          setActionError(
            lang === 'bn'
              ? 'কমপক্ষে ৬ অক্ষরের পাসওয়ার্ড দিন (অথবা স্বয়ংক্রিয় পাসওয়ার্ড তৈরি করুন)।'
              : 'Enter at least a 6-character password (or auto-generate one).'
          );
          return;
        }
        try {
          await onCreateDirectMember({
            email: cleanEmail,
            password: pwd,
            displayName: cleanName,
            role: 'admin',
            assignedClassIds: [],
          });
          setInviteSuccess({
            email: cleanEmail,
            name: cleanName,
            role: 'admin',
            mode: 'direct',
            password: pwd,
          });
          setInviteCopied(false);
          setQuickAdminName('');
          setQuickAdminEmail('');
          setQuickAdminPassword('');
          return;
        } catch (err) {
          const code = (err as { code?: string })?.code || '';
          if (code !== 'auth/email-already-in-use') {
            throw err;
          }
          await onSaveMember({
            email: cleanEmail,
            displayName: cleanName,
            role: 'admin',
            assignedClassIds: [],
            status: 'active',
            inviteState: 'pending',
          });
          setInviteSuccess({
            email: cleanEmail,
            name: cleanName,
            role: 'admin',
            mode: 'invite',
          });
          setInviteCopied(false);
          setQuickAdminName('');
          setQuickAdminEmail('');
          setQuickAdminPassword('');
          return;
        }
      }

      await onSaveMember({
        email: cleanEmail,
        displayName: cleanName,
        role: 'admin',
        assignedClassIds: [],
        status: 'active',
        inviteState: 'pending',
      });
      setInviteSuccess({
        email: cleanEmail,
        name: cleanName,
        role: 'admin',
        mode: 'invite',
      });
      setInviteCopied(false);
      setQuickAdminName('');
      setQuickAdminEmail('');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'Admin যোগ করা যায়নি'
            : 'Could not add Admin'
      );
    } finally {
      setSavingQuickAdmin(false);
    }
  };

  const toggleMemberStatus = async (m: WorkspaceMember) => {
    const auth = m as WorkspaceMember & { uid?: string; status?: MemberStatus };
    setActionError(null);
    try {
      await onSaveMember({
        email: m.email.toLowerCase(),
        displayName: m.displayName || '',
        role: m.role,
        assignedClassIds: m.assignedClassIds || [],
        ...(auth.uid ? { uid: auth.uid } : {}),
        status: auth.status === 'suspended' ? 'active' : 'suspended',
        inviteState: auth.uid ? 'linked' : 'pending',
      });
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'অবস্থা বদলানো যায়নি'
            : 'Failed to change status'
      );
    }
  };

  const runGuardianLinkAction = async (
    linkId: string,
    action: ((id: string) => Promise<void> | void) | undefined,
    fallbackMsg: string
  ) => {
    if (!action) return;
    setGuardianActionId(linkId);
    setActionError(null);
    try {
      await action(linkId);
      setConfirmRevokeLinkId(null);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : fallbackMsg);
    } finally {
      setGuardianActionId(null);
    }
  };

  return {
    handleQuickAdminSubmit,
    toggleMemberStatus,
    runGuardianLinkAction,
  };
}
