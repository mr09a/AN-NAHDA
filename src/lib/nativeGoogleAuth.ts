import { isNativeAndroidApp } from './appVersion';

/**
 * Native Google sign-in inside the Android APK.
 *
 * Firebase JS `signInWithPopup` / `signInWithRedirect` cannot work inside a
 * Capacitor WebView (Google blocks OAuth in embedded WebViews), so the APK
 * uses the bundled local Capacitor plugin `AnNahdaGoogleAuth`
 * (plugins/annahda-google-auth) which opens the real Android Google account
 * picker and returns an ID token. `src/lib/firebase.ts` then hands that
 * token to the Firebase JS SDK via `signInWithCredential`, so web and APK
 * share exactly one auth state and one role-resolution path.
 *
 * One-time setup still required in Firebase Console (free): register the
 * Android app `com.annahda.madrasa.portal` and add the release signing
 * SHA-1/SHA-256 fingerprints. Until then Google returns DEVELOPER_ERROR
 * and the UI shows a truthful "setup pending" message instead of a broken
 * flow. See docs/ANDROID_GOOGLE_SIGNIN.md.
 */

export interface NativeGoogleAuthPlugin {
  signIn(): Promise<{ idToken: string; email?: string; displayName?: string }>;
  signOut(): Promise<void>;
}

export class NativeGoogleAuthError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

export function getNativeGoogleAuthPlugin(): NativeGoogleAuthPlugin | null {
  if (!isNativeAndroidApp() || typeof window === 'undefined') return null;
  const cap = (
    window as unknown as {
      Capacitor?: { Plugins?: Record<string, unknown> };
    }
  ).Capacitor;
  const plugin = cap?.Plugins?.AnNahdaGoogleAuth as
    | NativeGoogleAuthPlugin
    | undefined;
  return plugin && typeof plugin.signIn === 'function' ? plugin : null;
}

/** True when this build of the APK actually contains the native plugin. */
export function isNativeGoogleAuthAvailable(): boolean {
  return getNativeGoogleAuthPlugin() !== null;
}

/**
 * Runs the Android Google account picker and resolves with the Google ID
 * token. Throws NativeGoogleAuthError with a stable `code`:
 * - `google/plugin-missing`  old APK without the native plugin
 * - `google/setup-pending`   DEVELOPER_ERROR: Android app / SHA fingerprint
 *                            not yet registered in Firebase Console
 * - `google/cancelled`       user closed the account picker
 * - `google/network`         no connection during sign-in
 * - `google/no-id-token`     Google returned no ID token
 */
export async function nativeGoogleIdToken(): Promise<string> {
  const plugin = getNativeGoogleAuthPlugin();
  if (!plugin) {
    throw new NativeGoogleAuthError(
      'google/plugin-missing',
      'Native Google sign-in plugin is not present in this APK build.'
    );
  }
  let result: { idToken?: string };
  try {
    result = await plugin.signIn();
  } catch (err) {
    throw normalizeNativeGoogleError(err);
  }
  const idToken = (result?.idToken || '').trim();
  if (!idToken) {
    throw new NativeGoogleAuthError(
      'google/no-id-token',
      'Google sign-in returned no ID token.'
    );
  }
  return idToken;
}

export async function nativeGoogleSignOut(): Promise<void> {
  const plugin = getNativeGoogleAuthPlugin();
  if (!plugin || typeof plugin.signOut !== 'function') return;
  try {
    await plugin.signOut();
  } catch {
    // Best effort only; Firebase sign-out is the source of truth.
  }
}

export function normalizeNativeGoogleError(err: unknown): NativeGoogleAuthError {
  if (err instanceof NativeGoogleAuthError) return err;
  const raw = err as { code?: string; message?: string } | null;
  const code = String(raw?.code || '');
  const message = String(raw?.message || err || '');
  const haystack = `${code} ${message}`;
  // Google Sign-In ApiException status codes: 10 DEVELOPER_ERROR,
  // 12501 SIGN_IN_CANCELLED, 12500 SIGN_IN_FAILED, 7 NETWORK_ERROR.
  if (/developer_error|status.?10\b|\b10:/i.test(haystack)) {
    return new NativeGoogleAuthError(
      'google/setup-pending',
      'Google sign-in is not configured for this Android app yet (DEVELOPER_ERROR).'
    );
  }
  if (/cancel|12501/i.test(haystack)) {
    return new NativeGoogleAuthError(
      'google/cancelled',
      'Google sign-in was cancelled.'
    );
  }
  if (/network|status.?7\b|\b7:/i.test(haystack)) {
    return new NativeGoogleAuthError(
      'google/network',
      'Network error during Google sign-in.'
    );
  }
  return new NativeGoogleAuthError(
    code.startsWith('google/') ? code : 'google/failed',
    message || 'Google sign-in failed.'
  );
}

/** User-facing message for native Google sign-in failures. */
export function formatNativeGoogleError(
  err: unknown,
  lang: 'bn' | 'en'
): string | null {
  const code = (err as { code?: string })?.code || '';
  if (!code.startsWith('google/')) return null;
  const bn = lang === 'bn';
  switch (code) {
    case 'google/cancelled':
      return bn
        ? 'Google লগইন বাতিল করা হয়েছে। আবার চেষ্টা করুন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'
        : 'Google sign-in was cancelled. Try again or sign in with email and password.';
    case 'google/setup-pending':
      return bn
        ? 'Android অ্যাপে Google লগইনের সেটআপ এখনো শেষ হয়নি। আপাতত ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন; সেটআপ শেষ হলেই Google দিয়ে সরাসরি ঢোকা যাবে।'
        : 'Google sign-in setup for the Android app is not finished yet. Please use email and password for now.';
    case 'google/plugin-missing':
      return bn
        ? 'এই পুরনো অ্যাপে Google লগইন নেই। নতুন আপডেট ইনস্টল করুন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'
        : 'This older app build has no Google sign-in. Install the latest update or use email and password.';
    case 'google/network':
      return bn
        ? 'ইন্টারনেট সংযোগের কারণে Google লগইন সম্পন্ন হয়নি। সংযোগ ঠিক করে আবার চেষ্টা করুন।'
        : 'Network error during Google sign-in. Check your connection and try again.';
    default:
      return bn
        ? 'Google লগইন সম্পন্ন হয়নি। আবার চেষ্টা করুন অথবা ইমেইল ও পাসওয়ার্ড দিয়ে প্রবেশ করুন।'
        : 'Google sign-in failed. Try again or sign in with email and password.';
  }
}
