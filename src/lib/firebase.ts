import { deleteApp, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged as firebaseOnAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInAnonymously,
  signInWithCredential,
  signInWithEmailAndPassword,
  reauthenticateWithCredential,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateEmail,
  updateProfile,
  type Auth,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  doc,
  getDocFromServer,
  getFirestore,
  initializeFirestore,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';
import { isNativeAndroidApp } from './appVersion';
import {
  formatNativeGoogleError,
  nativeGoogleIdToken,
  nativeGoogleSignOut,
} from './nativeGoogleAuth';
import { googleIdentityAccessToken, googleIdentityIdToken } from './googleIdentityWeb';
import {
  authEmailVerified,
  effectiveAuthEmail,
  googleEmailRepairNeeded,
  userinfoVerifiedEmail,
} from './authAccess';

const app = initializeApp(firebaseConfig);

export const auth: Auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
// Explicit email/profile scopes + account chooser every time. Without
// the email scope a Google account can be created in Firebase Auth
// with NO email at all (live 2026-12-20: "no-email (unknown)"), and
// without select_account the popup silently reuses the last account
// so the chooser never appears.
googleProvider.addScope('email');
googleProvider.addScope('profile');
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type { Unsubscribe, User };
/** The signed-in Firebase Auth user; identity is `uid`, never email alone. */
export type AuthUser = User;

const REDIRECT_PENDING_KEY = 'annahda_pending_google_redirect';

/**
 * Single source of truth for authentication state. The UI should drive
 * every signed-in/signed-out decision from this subscription (and the UID
 * it reports), not from localStorage flags or email strings.
 */
export function subscribeAuthState(
  callback: (user: User | null) => void
): Unsubscribe {
  return firebaseOnAuthStateChanged(auth, callback);
}

/** Alias with the Firebase SDK name, for call sites that prefer it. */
export function onAuthStateChanged(
  callback: (user: User | null) => void
): Unsubscribe {
  return subscribeAuthState(callback);
}

export function getCurrentAuthUser(): User | null {
  return auth.currentUser;
}


/**
 * Makes sure the signed-in Google user actually carries a verified
 * email. The 804 Google Auth account was first created through an
 * access-token-only credential, which left user.email AND
 * providerData email empty, so the verified-email member claim had
 * nothing to match ("no-email (unknown)", live v1.0.76). Repair, in
 * order: reload; re-assert with the Google ID token from this very
 * sign-in (it carries email + email_verified, which Firebase then
 * stores on the account and in the ID token Rules check); finally
 * Google userinfo with the access token, writing the verified email
 * onto the account and re-authenticating so the verified flag is
 * restored. Never throws: worst case the claim reports its reason.
 */
async function ensureGoogleEmail(
  user: User,
  credential: { idToken?: string | null; accessToken?: string | null } | null
): Promise<User> {
  // Fast path: most Google logins already carry a verified email.
  // Skip extra reload() / getIdToken(true) / reauthenticate round-trips
  // that caused repeated verification flashes on slow mobile networks.
  if (!googleEmailRepairNeeded(user) && user.emailVerified) {
    return auth.currentUser || user;
  }

  const settled = async (candidate: User): Promise<boolean> => {
    await candidate.reload().catch(() => null);
    await candidate.getIdToken(true).catch(() => null);
    // BOTH email and verified flag must be present: email alone left
    // the token email_verified=false, Rules denied every same-email
    // source read, and the claim died at "source-select" even though
    // the screen showed the email (live 2026-12-20).
    return !googleEmailRepairNeeded(candidate) ||
      (Boolean(effectiveAuthEmail(candidate)) &&
        (await authEmailVerified(candidate)));
  };

  if (await settled(user)) return auth.currentUser || user;

  if (credential?.idToken) {
    const googleCredential = GoogleAuthProvider.credential(
      credential.idToken,
      credential.accessToken || null
    );
    // Reauthenticate (not a second sign-in, which is a no-op for the
    // already signed-in account and does not restore the verified
    // flag) so Firebase re-reads the Google ID token's
    // email_verified claim onto the account.
    try {
      const current = auth.currentUser || user;
      await reauthenticateWithCredential(current, googleCredential);
      if (await settled(auth.currentUser || current)) {
        return auth.currentUser || current;
      }
    } catch {
      try {
        const upgraded = await signInWithCredential(auth, googleCredential);
        if (await settled(upgraded.user)) return upgraded.user;
      } catch {
        // Fall through to userinfo.
      }
    }
  }

  if (credential?.accessToken) {
    try {
      const res = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
        headers: { Authorization: `Bearer ${credential.accessToken}` },
      });
      const email = res.ok ? userinfoVerifiedEmail(await res.json()) : '';
      const current = auth.currentUser || user;
      if (email && (!current.email || effectiveAuthEmail(current) === email)) {
        if (!current.email) {
          await updateEmail(current, email).catch(() => null);
        }
        // Even when the email is already on the account, reauth with
        // the Google credential is what restores email_verified.
        await reauthenticateWithCredential(
          current,
          GoogleAuthProvider.credential(null, credential.accessToken)
        ).catch(() => null);
        await settled(auth.currentUser || current);
        return auth.currentUser || current;
      }
    } catch {
      // Userinfo unavailable; claim diagnostic will say why.
    }
  }
  return auth.currentUser || user;
}

/**
 * Google sign-in. Resolves with the authenticated User, or `null` when a
 * redirect flow was started and the result will arrive after navigation
 * (see consumePendingGoogleRedirect / subscribeAuthState).
 */
export async function signInWithGoogle(): Promise<User | null> {
  if (isNativeAndroidApp()) {
    // Inside the APK, Google OAuth popup/redirect is blocked in the
    // WebView. Use the bundled native plugin: real Android account picker
    // -> Google ID token -> Firebase credential. Same auth state and role
    // resolution as web afterwards.
    const idToken = await nativeGoogleIdToken();
    const credential = GoogleAuthProvider.credential(idToken);
    const res = await signInWithCredential(auth, credential);
    return ensureGoogleEmail(res.user, { idToken });
  }

  try {
    // Firebase popup is the main web path: with the email scope it
    // returns a Google ID token, which is what puts a verified email
    // on the Auth account. (The old GIS One Tap "upgrade" after the
    // popup could hang ~90s with the button stuck on "verifying".)
    const res = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(res);
    return await ensureGoogleEmail(res.user, credential);
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment' ||
      code === 'auth/popup-closed-by-user' ||
      code === 'auth/cancelled-popup-request'
    ) {
      // Never fall back to signInWithRedirect: on mobile Chrome that path
      // can reach accounts.google.com with a malformed request (Google
      // "400 ... malformed. It should not be retried."). Google Identity
      // Services stays on this page and returns a token for Firebase.
      // ID token first: it carries Google's email_verified claim, so
      // Firebase marks the account verified and the verified-email
      // member claim can match the existing Admin record even when the
      // Google UID differs from the password-account UID. The
      // access-token flow is only a fallback (it can leave
      // emailVerified=false).
      try {
        const idToken = await googleIdentityIdToken();
        const credential = GoogleAuthProvider.credential(idToken);
        const res = await signInWithCredential(auth, credential);
        return await ensureGoogleEmail(res.user, { idToken });
      } catch (idErr) {
        const idCode = (idErr as { code?: string })?.code || '';
        if (idCode !== 'google/id-token-unavailable') throw idErr;
      }
      const accessToken = await googleIdentityAccessToken();
      const credential = GoogleAuthProvider.credential(null, accessToken);
      const res = await signInWithCredential(auth, credential);
      return await ensureGoogleEmail(res.user, { accessToken });
    }
    throw err;
  }
}

/**
 * Completes a Google redirect started by signInWithGoogle. Resolves with
 * the authenticated User, or `null` when no redirect was pending.
 */
export async function consumePendingGoogleRedirect(): Promise<User | null> {
  let pending = false;
  try {
    pending = sessionStorage.getItem(REDIRECT_PENDING_KEY) === '1';
  } catch {
    pending = false;
  }
  if (!pending) return null;

  try {
    sessionStorage.removeItem(REDIRECT_PENDING_KEY);
  } catch {
    // ignore
  }

  const res = await getRedirectResult(auth);
  return res?.user ?? auth.currentUser ?? null;
}

/** Anonymous sign-in used only for guardian mobile+roll sessions. */
export async function signInGuardianAnonymous(): Promise<User> {
  if (auth.currentUser?.isAnonymous) return auth.currentUser;
  const res = await signInAnonymously(auth);
  return res.user;
}

/** Email/password sign-in for staff accounts. */
export async function signInWithEmailPassword(
  email: string,
  password: string
): Promise<User> {
  const res = await signInWithEmailAndPassword(
    auth,
    email.trim().toLowerCase(),
    password
  );
  return res.user;
}

/**
 * Self-registration (e.g. a guardian creating their own account). This
 * signs the new account in on the primary Auth instance. Creating an
 * account for someone else while staying signed in as admin must use
 * createEmailPasswordAccount instead.
 */
export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
): Promise<User> {
  const res = await createUserWithEmailAndPassword(
    auth,
    email.trim().toLowerCase(),
    password
  );
  const name = (displayName || '').trim();
  if (name) {
    try {
      await updateProfile(res.user, { displayName: name });
    } catch {
      // The account exists; a missing display name is not fatal.
    }
  }
  try {
    auth.languageCode = 'bn';
    await sendEmailVerification(res.user);
  } catch {
    // Non-fatal: the user can resend verification from the pending-access screen.
  }
  return res.user;
}

export interface CreatedAuthAccount {
  uid: string;
  email: string;
  displayName: string;
}

/**
 * Creates an email/password account for a guardian or staff member WITHOUT
 * disturbing the currently signed-in (admin) session: the account is
 * created on a throwaway secondary Firebase app, signed out there, and
 * the secondary app is deleted. Only the new UID/email are returned —
 * the password is never stored anywhere by this app.
 */
export async function createEmailPasswordAccount(
  email: string,
  password: string,
  displayName?: string
): Promise<CreatedAuthAccount> {
  const normalizedEmail = email.trim().toLowerCase();
  const name = (displayName || '').trim();
  const secondaryApp: FirebaseApp = initializeApp(
    firebaseConfig,
    `account-creation-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  try {
    const secondaryAuth = getAuth(secondaryApp);
    const res = await createUserWithEmailAndPassword(
      secondaryAuth,
      normalizedEmail,
      password
    );
    if (name) {
      try {
        await updateProfile(res.user, { displayName: name });
      } catch {
        // The account exists; a missing display name is not fatal.
      }
    }
    const created: CreatedAuthAccount = {
      uid: res.user.uid,
      email: res.user.email || normalizedEmail,
      displayName: name,
    };
    await firebaseSignOut(secondaryAuth);
    return created;
  } finally {
    await deleteApp(secondaryApp).catch(() => undefined);
  }
}

/** Sends a Firebase password-reset email; no password ever passes through the app. */
export async function sendPasswordReset(
  email: string,
  lang: 'bn' | 'en' = 'bn'
): Promise<void> {
  auth.languageCode = lang === 'bn' ? 'bn' : 'en';
  await sendPasswordResetEmail(auth, email.trim().toLowerCase());
}

/** Sends an email-verification message to the currently signed-in user. */
export async function sendEmailVerificationToCurrentUser(
  lang: 'bn' | 'en' = 'bn'
): Promise<void> {
  if (!auth.currentUser) {
    throw new Error('auth/no-current-user');
  }
  auth.languageCode = lang === 'bn' ? 'bn' : 'en';
  await sendEmailVerification(auth.currentUser);
}

/** Reloads the currently signed-in Firebase Auth user (e.g. to refresh emailVerified). */
export async function reloadCurrentUser(): Promise<User | null> {
  if (!auth.currentUser) return null;
  await auth.currentUser.reload();
  return auth.currentUser;
}

/** Real Firebase sign-out. UI state must follow subscribeAuthState. */
export async function signOutUser(): Promise<void> {
  await firebaseSignOut(auth);
  // Also clear the native Google session so the next sign-in shows the
  // account picker instead of silently reusing the previous account.
  await nativeGoogleSignOut();
}

function authErrorCode(err: unknown): string {
  return (err as { code?: string })?.code || '';
}

/**
 * User-facing message for any Firebase Auth failure. There is no PIN
 * fallback: the alternatives offered are email/password sign-in, Google
 * sign-in, or contacting the madrasa office.
 */
export function formatAuthError(err: unknown, lang: 'bn' | 'en'): string {
  const code = authErrorCode(err);
  const host = typeof window !== 'undefined' ? window.location.hostname : '';
  const bn = lang === 'bn';

  const nativeGoogleMessage = formatNativeGoogleError(err, lang);
  if (nativeGoogleMessage) return nativeGoogleMessage;

  switch (code) {
    case 'auth/unauthorized-domain':
      return bn
        ? `এই ডোমেইনটি (${host || 'github.io'}) Firebase Authorized Domains-এ যুক্ত করা নেই। Firebase Console → Authentication → Settings → Authorized domains-এ "${host}" যোগ করুন, অথবা ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।`
        : `Domain "${host}" is not in Firebase Authorized Domains. Add it in Firebase Console → Authentication → Settings, or sign in with email and password.`;
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return bn
        ? 'Google পপআপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'
        : 'Google sign-in popup was closed. Try again or sign in with email and password.';
    case 'auth/popup-blocked':
    case 'auth/operation-not-supported-in-this-environment':
      return bn
        ? 'ব্রাউজার Google পপআপ ব্লক করেছে। ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'
        : 'Popup blocked by browser. Please sign in with email and password.';
    case 'auth/network-request-failed':
      return bn
        ? 'ইন্টারনেট সংযোগের কারণে যাচাই সম্পন্ন হয়নি। সংযোগ ঠিক করে আবার চেষ্টা করুন।'
        : 'Network error during sign-in. Check your connection and try again.';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return bn
        ? 'ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন, অথবা "পাসওয়ার্ড ভুলে গেছেন" থেকে নতুন পাসওয়ার্ড সেট করুন।'
        : 'Email or password is incorrect. Try again, or use "Forgot password" to set a new one.';
    case 'auth/invalid-email':
      return bn ? 'সঠিক ইমেইল ঠিকানা লিখুন।' : 'Please enter a valid email address.';
    case 'auth/email-already-in-use':
      return bn
        ? 'এই ইমেইল দিয়ে ইতিমধ্যে অ্যাকাউন্ট আছে। লগইন করুন, অথবা পাসওয়ার্ড রিসেট করুন।'
        : 'An account already exists for this email. Sign in, or reset the password.';
    case 'auth/weak-password':
      return bn
        ? 'পাসওয়ার্ড খুব দুর্বল। অন্তত ৬ অক্ষরের শক্তিশালী পাসওয়ার্ড দিন।'
        : 'Password is too weak. Use at least 6 characters.';
    case 'auth/user-disabled':
      return bn
        ? 'এই অ্যাকাউন্টটি বন্ধ করা হয়েছে। মাদ্রাসা অফিসে যোগাযোগ করুন।'
        : 'This account has been disabled. Please contact the madrasa office.';
    case 'auth/too-many-requests':
      return bn
        ? 'অনেকবার ভুল চেষ্টা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।'
        : 'Too many failed attempts. Please wait a while and try again.';
    case 'auth/operation-not-allowed':
      return bn
        ? 'এই লগইন পদ্ধতিটি Firebase Console-এ চালু করা নেই। অ্যাডমিনকে Authentication → Sign-in method থেকে চালু করতে বলুন।'
        : 'This sign-in method is not enabled in Firebase Console. Ask the admin to enable it under Authentication → Sign-in method.';
    default:
      return bn
        ? `লগইন সম্পন্ন হয়নি${code ? ` (${code})` : ''}। আবার চেষ্টা করুন অথবা মাদ্রাসা অফিসে যোগাযোগ করুন।`
        : `Sign-in failed${code ? ` (${code})` : ''}. Try again or contact the madrasa office.`;
  }
}

/** Kept for existing call sites; now delegates to formatAuthError. */
export function formatGoogleAuthError(err: unknown, lang: 'bn' | 'en'): string {
  return formatAuthError(err, lang);
}

function createDb(): Firestore {
  if (typeof window === 'undefined') {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
  try {
    return initializeFirestore(
      app,
      {
        experimentalAutoDetectLongPolling: true,
        experimentalLongPollingOptions: {
          timeoutSeconds: 12,
        },
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
        }),
      },
      firebaseConfig.firestoreDatabaseId
    );
  } catch {
    return getFirestore(app, firebaseConfig.firestoreDatabaseId);
  }
}

export const db = createDb();

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
  };
}

export function isQuotaExhaustedError(error: unknown): boolean {
  const code = String((error as { code?: string })?.code || '').toLowerCase();
  const rawMessage = error instanceof Error ? error.message : String(error || '');
  return (
    code === 'resource-exhausted' ||
    /resource[- ]exhausted|quota exceeded/i.test(rawMessage)
  );
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code || '';

  if (isQuotaExhaustedError(error)) {
    console.warn('Firestore quota exhausted:', { operationType, path, code: code || 'resource-exhausted' });
    throw new Error(
      'আজকের ফ্রি ডাটাবেস সীমা শেষ হয়েছে। সংরক্ষিত (ক্যাশ) তথ্য দিয়ে অ্যাপ কাজ করবে; বাংলাদেশ সময় প্রতিদিন দুপুর ~২:০০টায় সীমা স্বয়ংক্রিয়ভাবে রিসেট হয়।'
    );
  }
  console.error('Firestore Operation Failed:', { operationType, path, code });

  if (code === 'permission-denied' || /missing or insufficient permissions/i.test(rawMessage)) {
    throw new Error(
      'অনুমতি প্রয়োজন: আপনার অ্যাকাউন্টের এই তথ্য দেখা বা পরিবর্তনের অনুমতি নেই। অনুমোদিত অ্যাকাউন্ট দিয়ে লগইন করুন অথবা অ্যাডমিনের অনুমোদনের জন্য অপেক্ষা করুন। (Permission denied — an authorized account is required)'
    );
  }
  if (code === 'unavailable' || /offline/i.test(rawMessage)) {
    throw new Error('ইন্টারনেট সংযোগ বিচ্ছিন্ন রয়েছে; অনলাইন হলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।');
  }
  throw new Error('ডেটাবেজ সংযোগে সাময়িক সমস্যা হয়েছে। অনুগ্রহ করে আবার চেষ্টা করুন।');
}

export async function testConnection(): Promise<void> {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

// NOTE: testConnection is intentionally no longer run on module load —
// under UID-based rules an unauthenticated probe only produces
// permission-denied noise.
