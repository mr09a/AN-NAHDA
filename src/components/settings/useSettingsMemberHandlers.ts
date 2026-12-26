// এই ফাইলটি সেটিংস পেজের স্টাফ সদস্য যোগ/সম্পাদনা ও আমন্ত্রণ বার্তা হ্যান্ডলার পরিচালনা করে।
import type { MemberInvite, StaffRole, WorkspaceMember } from '../../types/madrasa';
import {
  buildInviteMailto,
  buildInviteWhatsApp,
  formatInviteMessage,
  makeStaffPassword,
} from './inviteMessageHelpers';
import type { MemberStatus, SettingsViewProps } from './settingsTypes';
import type { SettingsStateBag } from './useSettingsState';

export function useSettingsMemberHandlers(props: SettingsViewProps, state: SettingsStateBag) {
  const {
    workspace,
    members,
    lang,
    onSaveMember,
    onCreateDirectMember,
  } = props;

  const {
    officialGithubRepo,
    madrasaNameBn,
    madrasaNameEn,
    memberCreateMode,
    memberEmail,
    memberName,
    memberPassword,
    memberRole,
    memberUid,
    memberStatus,
    memberClassIds,
    editingMemberEmail,
    existingAuthFallback,
    inviteSuccess,
    setActionError,
    setMemberEmail,
    setMemberName,
    setMemberPassword,
    setShowMemberPassword,
    setMemberRole,
    setMemberUid,
    setMemberStatus,
    setMemberClassIds,
    setEditingMemberEmail,
    setExistingAuthFallback,
    setInviteSuccess,
    setShowMemberForm,
    setMemberCreateMode,
    setInviteCopied,
    setSavingMember,
  } = state;

  const handleEditMember = (m: WorkspaceMember) => {
    const auth = m as WorkspaceMember & { uid?: string; status?: MemberStatus };
    setMemberEmail(m.email);
    setMemberName(m.displayName);
    setMemberPassword('');
    setShowMemberPassword(false);
    setMemberRole(m.role);
    setMemberUid(auth.uid || '');
    setMemberStatus(auth.status === 'suspended' ? 'suspended' : 'active');
    setMemberClassIds(m.assignedClassIds || []);
    setEditingMemberEmail(m.email.toLowerCase());
    setExistingAuthFallback(null);
    setInviteSuccess(null);
    setShowMemberForm(true);
    window.setTimeout(() => {
      document
        .getElementById('member-invite-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const resetMemberForm = (withAutoPassword = true) => {
    const useDirect = Boolean(onCreateDirectMember);
    setMemberCreateMode(useDirect ? 'direct' : 'invite');
    setMemberEmail('');
    setMemberName('');
    setMemberPassword(withAutoPassword && useDirect ? makeStaffPassword() : '');
    setShowMemberPassword(false);
    setMemberRole('teacher');
    setMemberUid('');
    setMemberStatus('active');
    setMemberClassIds([]);
    setEditingMemberEmail(null);
    setExistingAuthFallback(null);
  };

  const generateStaffPassword = () => {
    setMemberPassword(makeStaffPassword());
    setShowMemberPassword(false);
  };

  const startDirectActivateFromInvite = (inv: MemberInvite) => {
    setEditingMemberEmail(null);
    setExistingAuthFallback(null);
    setActionError(null);
    setInviteSuccess(null);
    setMemberCreateMode('direct');
    setMemberEmail(inv.email);
    setMemberName(inv.displayName || '');
    setMemberPassword(makeStaffPassword());
    setShowMemberPassword(false);
    setMemberRole(inv.role);
    setMemberUid('');
    setMemberStatus('active');
    setMemberClassIds(inv.assignedClassIds || []);
    setShowMemberForm(true);
    window.setTimeout(() => {
      document
        .getElementById('member-invite-form')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 50);
  };

  const inviteMessageFor = (
    email: string,
    name: string,
    role: StaffRole,
    mode: 'direct' | 'invite' = 'invite',
    password?: string
  ) =>
    formatInviteMessage({
      lang,
      officialGithubRepo,
      madrasaNameBn,
      madrasaNameEn,
      email,
      name,
      role,
      mode,
      password,
    });

  const buildInviteMailtoHref = (
    email: string,
    name: string,
    role: StaffRole,
    mode: 'direct' | 'invite' = 'invite',
    password?: string
  ) =>
    buildInviteMailto({
      lang,
      officialGithubRepo,
      madrasaNameBn,
      madrasaNameEn,
      email,
      name,
      role,
      mode,
      password,
    });

  const buildInviteWhatsAppHref = (
    email: string,
    name: string,
    role: StaffRole,
    mode: 'direct' | 'invite' = 'invite',
    password?: string
  ) =>
    buildInviteWhatsApp({
      lang,
      officialGithubRepo,
      madrasaNameBn,
      madrasaNameEn,
      email,
      name,
      role,
      mode,
      password,
    });

  const copyInviteMessage = async () => {
    if (!inviteSuccess) return;
    const text = inviteMessageFor(
      inviteSuccess.email,
      inviteSuccess.name,
      inviteSuccess.role,
      inviteSuccess.mode,
      inviteSuccess.password
    );
    try {
      await navigator.clipboard.writeText(text);
      setInviteCopied(true);
    } catch {
      setActionError(
        lang === 'bn'
          ? 'কপি করা যায়নি। নিচের বার্তাটি নিজে কপি করে পাঠান।'
          : 'Copy failed. Please copy the message below manually.'
      );
    }
  };

  const handleSaveMemberSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = memberEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setActionError(
        lang === 'bn'
          ? 'ইমেইলটা ঠিক মনে হচ্ছে না। যেমন: name@gmail.com — এই ইমেইল দিয়েই তিনি লগইন করবেন, তাই বানান মিলিয়ে লিখুন।'
          : 'That email looks incorrect (e.g. name@gmail.com). They will sign in with it, so please check the spelling.'
      );
      return;
    }
    if (
      cleanEmail !== editingMemberEmail &&
      (cleanEmail === workspace.ownerEmail.toLowerCase() ||
        members.some((m) => m.email.toLowerCase() === cleanEmail))
    ) {
      setActionError(
        lang === 'bn'
          ? 'এই ইমেইল আগেই যোগ করা আছে। নিচের তালিকা থেকে তাঁর নামের পাশে “বদলান” চাপ দিয়ে দায়িত্ব বদলাতে পারবেন।'
          : 'This email is already added. Use Edit next to their name in the list below to change their role.'
      );
      return;
    }
    const cleanUid = memberUid.trim();
    if (cleanUid && (/\s/.test(cleanUid) || cleanUid.length > 128)) {
      setActionError(
        lang === 'bn'
          ? 'UID ঠিকমতো লিখুন (মাঝে ফাঁকা জায়গা থাকবে না), অথবা UID-এর ঘর ফাঁকা রাখুন।'
          : 'Enter the UID without spaces, or leave it blank.'
      );
      return;
    }

    const isDirectCreate =
      !editingMemberEmail && !cleanUid && memberCreateMode === 'direct' && Boolean(onCreateDirectMember);
    if (isDirectCreate && memberPassword.length < 6) {
      setActionError(
        lang === 'bn'
          ? 'সরাসরি অ্যাকাউন্ট তৈরি করতে কমপক্ষে ৬ অক্ষরের একটি পাসওয়ার্ড দিন (অথবা "স্বয়ংক্রিয় পাসওয়ার্ড" বোতামে চাপ দিন)।'
          : 'Enter at least a 6-character password to create an account directly (or click Auto-generate).'
      );
      return;
    }

    setSavingMember(true);
    setActionError(null);
    setExistingAuthFallback(null);
    try {
      if (isDirectCreate && onCreateDirectMember) {
        await onCreateDirectMember({
          email: cleanEmail,
          password: memberPassword,
          displayName: memberName.trim() || cleanEmail.split('@')[0],
          role: memberRole,
          assignedClassIds: memberClassIds,
        });
        setInviteSuccess({
          email: cleanEmail,
          name: memberName.trim(),
          role: memberRole,
          mode: 'direct',
          password: memberPassword,
        });
      } else {
        await onSaveMember({
          email: cleanEmail,
          displayName: memberName.trim(),
          role: memberRole,
          assignedClassIds: memberClassIds,
          ...(cleanUid ? { uid: cleanUid } : {}),
          status: memberStatus,
          inviteState: cleanUid ? 'linked' : 'pending',
        });
        setInviteSuccess({
          email: cleanEmail,
          name: memberName.trim(),
          role: memberRole,
          mode: 'invite',
        });
      }
      setInviteCopied(false);
      resetMemberForm();
      setShowMemberForm(false);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/email-already-in-use') {
        setExistingAuthFallback({
          email: cleanEmail,
          displayName: memberName.trim(),
          role: memberRole,
          assignedClassIds: memberClassIds,
        });
      }
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'স্টাফ রোল সংরক্ষণ করা যায়নি'
            : 'Failed to save staff member'
      );
    } finally {
      setSavingMember(false);
    }
  };

  const handleFallbackSendInvite = async () => {
    if (!existingAuthFallback) return;
    setSavingMember(true);
    setActionError(null);
    try {
      await onSaveMember({
        email: existingAuthFallback.email,
        displayName: existingAuthFallback.displayName,
        role: existingAuthFallback.role,
        assignedClassIds: existingAuthFallback.assignedClassIds,
        status: 'active',
        inviteState: 'pending',
      });
      setInviteSuccess({
        email: existingAuthFallback.email,
        name: existingAuthFallback.displayName,
        role: existingAuthFallback.role,
        mode: 'invite',
      });
      setInviteCopied(false);
      setExistingAuthFallback(null);
      resetMemberForm();
      setShowMemberForm(false);
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : lang === 'bn'
            ? 'আমন্ত্রণ সংরক্ষণ করা যায়নি'
            : 'Could not save invite'
      );
    } finally {
      setSavingMember(false);
    }
  };

  return {
    makeStaffPassword,
    handleEditMember,
    resetMemberForm,
    generateStaffPassword,
    startDirectActivateFromInvite,
    inviteMessageFor,
    buildInviteMailtoHref,
    buildInviteWhatsAppHref,
    copyInviteMessage,
    handleSaveMemberSubmit,
    handleFallbackSendInvite,
  };
}
