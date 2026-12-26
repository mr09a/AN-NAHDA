// এই ফাইলটি ইমেইল/অভিভাবক/গুগল লগইন, পাসওয়ার্ড রিসেট, লগআউট ও অ্যাক্সেস পপআপ হ্যান্ডলার পরিচালনা করে।
import {
  formatAuthError,
  formatGoogleAuthError,
  registerWithEmailPassword,
  sendPasswordReset,
  signInWithEmailPassword,
  signInWithGoogle,
  signOutUser,
} from '../../lib/firebase';
import { formatNumber } from '../../lib/i18n';
import { clearCachedAccess, writeCachedAccess } from '../../lib/v2/fastLoad';
import {
  logWorkspaceActivity,
  signInGuardianWithPhoneRoll,
  submitStaffAccessRequest,
} from '../../lib/workspaceService';
import type {
  AccessProfile,
  ActivePortalRole,
  WorkspaceMember,
} from '../../types/madrasa';
import type { AppStateBag } from './useAppState';

export function useAppAuthHandlers(
  state: AppStateBag,
  roles: {
    portalRole: ActivePortalRole;
    activeMember: WorkspaceMember | null;
    isEditorUnlocked: boolean;
    canAdmin: boolean;
    hijriOffsetDays: number;
  }
) {
  const {
    lang,
    workspace,
    authUser,
    access,
    setAccess,
    setAccessLoading,
    setAccessError,
    verifiedAccessKeyRef,
    verifyInFlightKeyRef,
    setAccessRefreshNonce,
    setPinModalOpen,
    setUnlockModalTab,
    loginMode,
    setLoginMode,
    loginName,
    loginEmail,
    loginPassword,
    setLoginPassword,
    guardianPhoneInput,
    setGuardianPhoneInput,
    guardianRollInput,
    setGuardianRollInput,
    guardianStudentNameInput,
    setGuardianStudentNameInput,
    setPinError,
    setLoginBusy,
    setResetBusy,
    setResetSentMsg,
    requestRoleChoice,
    setRequestSentMsg,
    setPreviewRole,
    setActiveTab,
    setNavHistory,
    setGoogleUnlocking,
    guardianSignInInFlightRef,
    showToast,
  } = state;

  const {
    portalRole,
    activeMember,
    isEditorUnlocked,
    canAdmin,
    hijriOffsetDays,
  } = roles;

  const finishLogin = (messageBn: string, messageEn: string) => {
    setPinModalOpen(false);
    setLoginPassword('');
    setPinError(null);
    setPreviewRole(null);
    setActiveTab('overview');
    setNavHistory([]);
    showToast(lang === 'bn' ? messageBn : messageEn);
  };

  const handleEmailLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    setLoginBusy(true);
    setPinError(null);
    setResetSentMsg(null);
    try {
      if (loginMode === 'register') {
        const user = await registerWithEmailPassword(
          loginEmail.trim(),
          loginPassword,
          loginName.trim()
        );
        await submitStaffAccessRequest(workspace.id, user, {
          displayName: loginName.trim(),
          requestedRole: requestRoleChoice,
        }).catch(() => undefined);
        setRequestSentMsg(
          lang === 'bn'
            ? 'আপনার অনুমোদনের অনুরোধ অ্যাডমিনের কাছে স্বয়ংক্রিয়ভাবে পাঠানো হয়েছে।'
            : 'Your approval request has been sent to the admin automatically.'
        );
        if (authUser?.uid === user.uid) {
          setAccessRefreshNonce((n) => n + 1);
        }
        finishLogin(
          'অ্যাকাউন্ট তৈরি হয়েছে এবং অ্যাডমিনের কাছে অনুরোধ পাঠানো হয়েছে। অ্যাডমিন ১ ক্লিকে অনুমোদন দিলেই আপনার পর্দা খুলবে।',
          'Account created and approval request sent to the admin. Your dashboard opens as soon as they approve.'
        );
      } else {
        const cred = await signInWithEmailPassword(loginEmail.trim(), loginPassword);
        if (authUser?.uid === cred.uid && (!access || access.kind === 'none')) {
          setAccessRefreshNonce((n) => n + 1);
        }
        finishLogin('সফলভাবে লগইন হয়েছে।', 'Signed in successfully.');
      }
    } catch (err) {
      setPinError(formatAuthError(err, lang));
    } finally {
      setLoginBusy(false);
    }
  };

  const handleGuardianPhoneRollSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspace) return;
    const throttleKey = 'annahda_guardian_throttle_v1';
    const maxAttempts = 5;
    const lockMs = 2 * 60_000;
    const readThrottle = (): { fails: number; lockUntil: number } => {
      try {
        const raw = localStorage.getItem(throttleKey);
        if (!raw) return { fails: 0, lockUntil: 0 };
        const parsed = JSON.parse(raw) as { fails?: number; lockUntil?: number };
        return {
          fails: Number(parsed.fails) || 0,
          lockUntil: Number(parsed.lockUntil) || 0,
        };
      } catch {
        return { fails: 0, lockUntil: 0 };
      }
    };
    const nowMs = Date.now();
    const currentThrottle = readThrottle();
    if (currentThrottle.lockUntil > nowMs) {
      const waitSec = Math.max(1, Math.ceil((currentThrottle.lockUntil - nowMs) / 1000));
      const waitMin = Math.ceil(waitSec / 60);
      setPinError(
        lang === 'bn'
          ? `অনেকবার ভুল চেষ্টা হয়েছে। নিরাপত্তার জন্য ${formatNumber(waitMin, 'bn')} মিনিট (${formatNumber(waitSec, 'bn')} সেকেন্ড) পর আবার চেষ্টা করুন।`
          : `Too many failed attempts. Please wait ${waitSec}s before trying again.`
      );
      return;
    }

    setLoginBusy(true);
    setPinError(null);
    setAccessError(null);
    guardianSignInInFlightRef.current = true;
    try {
      const { uid, studentIds } = await signInGuardianWithPhoneRoll(
        workspace.id,
        guardianPhoneInput.trim(),
        guardianRollInput.trim(),
        guardianStudentNameInput.trim()
      );
      try {
        localStorage.removeItem(throttleKey);
      } catch {
        // ignore storage errors
      }
      const guardianAccess: AccessProfile = {
        uid,
        email: '',
        displayName: '',
        kind: 'guardian',
        portalRole: 'guardian',
        status: 'active',
        member: null,
        guardian: null,
        guardianLinks: [],
        studentIds,
        assignedClassIds: [],
        isAdmin: false,
        isStaff: false,
        isGuardian: true,
      };
      writeCachedAccess(workspace.id, uid, guardianAccess);
      setAccess(guardianAccess);
      setAccessLoading(false);
      setAccessError(null);
      finishLogin('সফলভাবে লগইন হয়েছে।', 'Signed in successfully.');
    } catch (err) {
      const prev = readThrottle();
      const baseFails = prev.lockUntil > 0 && prev.lockUntil <= Date.now() ? 0 : prev.fails;
      const nextFails = baseFails + 1;
      try {
        localStorage.setItem(
          throttleKey,
          JSON.stringify({
            fails: nextFails >= maxAttempts ? 0 : nextFails,
            lockUntil: nextFails >= maxAttempts ? Date.now() + lockMs : 0,
          })
        );
      } catch {
        // ignore storage errors
      }
      setPinError(
        nextFails >= maxAttempts
          ? lang === 'bn'
            ? 'পরপর ৫ বার ভুল তথ্য দেওয়া হয়েছে। নিরাপত্তার জন্য ২ মিনিট পর আবার চেষ্টা করুন।'
            : '5 consecutive failed attempts. Please try again in 2 minutes.'
          : err instanceof Error
            ? err.message
            : lang === 'bn'
              ? 'এই মোবাইল নম্বরটি অফিসে নিবন্ধিত পাওয়া যায়নি। আবার চেষ্টা করুন।'
              : 'This mobile number was not found. Please try again.'
      );
    } finally {
      guardianSignInInFlightRef.current = false;
      setLoginBusy(false);
    }
  };

  const handleGoogleVerifyUnlock = async () => {
    setGoogleUnlocking(true);
    setPinError(null);
    setResetSentMsg(null);
    try {
      const user = await signInWithGoogle();
      if (!user) return;
      if (authUser?.uid === user.uid && (!access || access.kind === 'none')) {
        setAccessRefreshNonce((n) => n + 1);
      }
      finishLogin('Google দিয়ে সফলভাবে লগইন হয়েছে।', 'Signed in with Google.');
    } catch (err) {
      setPinError(formatGoogleAuthError(err, lang));
    } finally {
      setGoogleUnlocking(false);
    }
  };

  const handlePasswordReset = async () => {
    const email = loginEmail.trim();
    if (!email) {
      setPinError(lang === 'bn' ? 'আগে আপনার ইমেইল লিখুন।' : 'Enter your email first.');
      return;
    }
    setResetBusy(true);
    setPinError(null);
    setResetSentMsg(null);
    try {
      await sendPasswordReset(email, lang);
      const msg =
        lang === 'bn'
          ? `${email}-এ পাসওয়ার্ড রিসেট লিংক পাঠানো হয়েছে। ইনবক্সে না পেলে Gmail-এর Spam বা Promotions ফোল্ডার দেখুন। মনে রাখবেন: শুধু ইমেইল আমন্ত্রণ থাকলে আগে নিচের "নতুন অ্যাকাউন্ট তৈরি করুন" থেকে রেজিস্টার অথবা অ্যাডমিনকে দিয়ে সরাসরি পাসওয়ার্ড তৈরি করাতে হবে; আর Google অ্যাকাউন্ট হলে সরাসরি "Google দিয়ে প্রবেশ করুন" ব্যবহার করুন।`
          : `Password reset link sent to ${email}. Check Inbox as well as Gmail Spam / Promotions folders. Note: if you only have an email invite, register via "Create a new account" or ask an admin to create your account directly; for Google sign-in accounts, use "Continue with Google".`;
      setResetSentMsg(msg);
      showToast(
        lang === 'bn'
          ? 'পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে (Spam/Promotions ফোল্ডারও দেখুন)।'
          : 'Password reset email sent (check Spam/Promotions too).'
      );
    } catch (err) {
      setPinError(formatAuthError(err, lang));
    } finally {
      setResetBusy(false);
    }
  };

  const handleLockSession = async () => {
    if (!workspace) return;
    if (authUser && access && access.kind !== 'none') {
      await logWorkspaceActivity(workspace.id, {
        moduleKey: 'auth',
        locationBn: 'পোর্টাল সেশন',
        locationEn: 'Portal Session',
        actionType: 'logout',
        summaryBn: `${activeMember?.displayName || access.guardian?.displayName || (access.kind === 'guardian' ? 'অভিভাবক' : authUser.email || 'ব্যবহারকারী')} পোর্টাল থেকে লগআউট করেছেন`,
        summaryEn: `${activeMember?.displayName || access.guardian?.displayName || (access.kind === 'guardian' ? 'Guardian' : authUser.email || 'User')} signed out from portal`,
        scope: access.kind === 'guardian' ? 'self' : 'academic',
        actorUid: authUser.uid,
        actorName:
          activeMember?.displayName ||
          access.guardian?.displayName ||
          (access.kind === 'guardian' ? 'অভিভাবক' : authUser.displayName || authUser.email || 'ব্যবহারকারী'),
        actorEmail: authUser.email?.trim() || '',
        actorRole: access.kind,
        hijriOffsetDays,
      }).catch(() => undefined);
    }
    try {
      await signOutUser();
    } catch {
      // Auth listener clears local state below.
    }
    verifiedAccessKeyRef.current = null;
    verifyInFlightKeyRef.current = null;
    clearCachedAccess(workspace.id, authUser?.uid || '');
    setGuardianPhoneInput('');
    setGuardianRollInput('');
    setGuardianStudentNameInput('');
    setAccess(null);
    setAccessError(null);
    setPreviewRole(null);
    setActiveTab('overview');
    setNavHistory([]);
    showToast(lang === 'bn' ? 'সফলভাবে লগআউট হয়েছে।' : 'Signed out successfully.');
  };

  const openUnlockModal = (
    tab: 'guardian' | 'staff' | 'staff_pin' | 'admin_pin' | 'google' = 'guardian'
  ) => {
    setUnlockModalTab(tab === 'guardian' ? 'guardian' : 'staff');
    setLoginMode('sign_in');
    setPinError(null);
    setResetSentMsg(null);
    setPinModalOpen(true);
  };

  const verifyUnlockOrPrompt = (actionTitleBn: string) => {
    if (isEditorUnlocked) return true;
    openUnlockModal('staff');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} করার জন্য আপনার স্টাফ অ্যাকাউন্ট দিয়ে লগইন করুন`
        : 'Please sign in with your staff account to proceed'
    );
    return false;
  };

  const verifyAdminOrPrompt = (actionTitleBn: string) => {
    if (canAdmin) return true;
    openUnlockModal('staff');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} শুধুমাত্র অ্যাডমিন অ্যাকাউন্ট দিয়ে করা যাবে`
        : 'Admin account sign-in required'
    );
    return false;
  };

  const verifyAcademicLeaderOrPrompt = (actionTitleBn: string) => {
    if (canAdmin || portalRole === 'head_teacher') return true;
    openUnlockModal('staff');
    showToast(
      lang === 'bn'
        ? `${actionTitleBn} শুধুমাত্র প্রধান শিক্ষক বা অ্যাডমিন অ্যাকাউন্ট দিয়ে করা যাবে`
        : 'Head Teacher or Admin account sign-in required'
    );
    return false;
  };

  return {
    finishLogin,
    handleEmailLoginSubmit,
    handleGuardianPhoneRollSubmit,
    handleGoogleVerifyUnlock,
    handlePasswordReset,
    handleLockSession,
    openUnlockModal,
    verifyUnlockOrPrompt,
    verifyAdminOrPrompt,
    verifyAcademicLeaderOrPrompt,
  };
}
