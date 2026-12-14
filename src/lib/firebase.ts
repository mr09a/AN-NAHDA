import { initializeApp } from 'firebase/app';
import {
  getAuth,
  getRedirectResult,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithRedirect,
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

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

const REDIRECT_PENDING_KEY = 'annahda_pending_google_redirect';

export async function signInWithGoogle(): Promise<string> {
  if (isNativeAndroidApp()) {
    try {
      sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
    } catch {
      // ignore
    }
    await signInWithRedirect(auth, googleProvider);
    return '';
  }

  try {
    const res = await signInWithPopup(auth, googleProvider);
    return res.user.email || 'office@annahda.edu';
  } catch (err) {
    const code = (err as { code?: string })?.code || '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      try {
        sessionStorage.setItem(REDIRECT_PENDING_KEY, '1');
      } catch {
        // ignore
      }
      await signInWithRedirect(auth, googleProvider);
      return '';
    }
    throw err;
  }
}

export function formatGoogleAuthError(err: unknown, lang: 'bn' | 'en'): string {
  const code = (err as { code?: string })?.code || '';
  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  if (isNativeAndroidApp()) {
    return lang === 'bn'
      ? 'Android APK-এর WebView-তে Google নিরাপত্তা নীতিমালায় পপআপ/রিডাইরেক্ট ব্লক থাকে। অনুগ্রহ করে "ইমেইল ও পিন" ট্যাবে আপনার ইমেইল ও গোপন পিন দিয়ে প্রবেশ করুন।'
      : 'Google blocks OAuth popups inside Android APK WebViews. Please sign in using the Email & PIN tab.';
  }

  if (code === 'auth/unauthorized-domain') {
    return lang === 'bn'
      ? `এই ডোমেইনটি (${host || 'github.io'}) Firebase Authorized Domains-এ যুক্ত করা নেই। Firebase Console → Authentication → Settings → Authorized domains-এ "${host}" যোগ করুন অথবা এখনই "ইমেইল ও পিন" ট্যাব ব্যবহার করুন।`
      : `Domain "${host}" is not in Firebase Authorized Domains. Add it in Firebase Console → Authentication → Settings, or use the Email & PIN tab.`;
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return lang === 'bn'
      ? 'Google পপআপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন অথবা "ইমেইল ও পিন" ট্যাব ব্যবহার করুন।'
      : 'Google sign-in popup was closed. Try again or use Email & PIN.';
  }
  if (code === 'auth/network-request-failed') {
    return lang === 'bn'
      ? 'ইন্টারনেট সংযোগের কারণে Google ভেরিফিকেশন হয়নি। "ইমেইল ও পিন" দিয়ে লগইন করুন।'
      : 'Network error during Google sign-in. Use Email & PIN instead.';
  }
  if (code === 'auth/popup-blocked') {
    return lang === 'bn'
      ? 'ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে "ইমেইল ও পিন" ট্যাব ব্যবহার করুন।'
      : 'Popup blocked by browser. Please use the Email & PIN tab.';
  }
  return lang === 'bn'
    ? `গুগল ভেরিফিকেশন সম্পন্ন হয়নি${code ? ` (${code})` : ''}। অনুগ্রহ করে "ইমেইল ও পিন" ট্যাব দিয়ে লগইন করুন।`
    : `Google verification failed${code ? ` (${code})` : ''}. Please use Email & PIN.`;
}

export async function consumePendingGoogleRedirect(): Promise<string | null> {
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
  return res?.user?.email || auth.currentUser?.email || null;
}

function createDb(): Firestore {
  try {
    return initializeFirestore(
      app,
      {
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

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const rawMessage = error instanceof Error ? error.message : String(error);
  const code = (error as { code?: string })?.code || '';
  console.error('Firestore Operation Failed:', { operationType, path, code });

  if (code === 'permission-denied' || /missing or insufficient permissions/i.test(rawMessage)) {
    throw new Error(
      'অনুমতি প্রয়োজন: এই পরিবর্তনটি সংরক্ষণ করতে অনুগ্রহ করে অনুমোদিত অ্যাডমিন Google অ্যাকাউন্ট দিয়ে যাচাই করুন। (Permission denied — verified admin Google sign-in required for protected settings)'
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

void testConnection();
