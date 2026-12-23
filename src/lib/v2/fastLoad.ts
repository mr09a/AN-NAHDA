import type { AccessProfile, LangMode } from '../../types/madrasa';

const ACCESS_CACHE_PREFIX = 'annahda_access_cache_v1:';

const COLLECTION_LABELS: Record<string, { bn: string; en: string }> = {
  classes: { bn: 'শ্রেণি তালিকা', en: 'Classes' },
  routines: { bn: 'ক্লাস রুটিন', en: 'Class Routine' },
  holidays: { bn: 'ছুটির তালিকা', en: 'Holidays' },
  examSchedules: { bn: 'পরীক্ষার রুটিন', en: 'Exam Schedules' },
  notices: { bn: 'নোটিশ বোর্ড', en: 'Notices' },
  documentTypes: { bn: 'ডকুমেন্ট তালিকা', en: 'Document Types' },
  students: { bn: 'শিক্ষার্থী তালিকা', en: 'Students' },
  studentDirectory: { bn: 'শিক্ষক শিক্ষার্থী তালিকা', en: 'Student Directory' },
  enrollmentHistory: { bn: 'ভর্তি ইতিহাস', en: 'Enrollment History' },
  examSubjects: { bn: 'পরীক্ষার বিষয়সমূহ', en: 'Exam Subjects' },
  examResults: { bn: 'পরীক্ষার ফলাফল', en: 'Exam Results' },
  feePayments: { bn: 'ফি ও বেতন রসিদ', en: 'Fee Payments' },
  accountEntries: { bn: 'আয়-ব্যয়ের হিসাব', en: 'Accounts Ledger' },
  accountCategories: { bn: 'আয়-ব্যয়ের খাত', en: 'Account Categories' },
  guardianMessages: { bn: 'অভিভাবক বার্তা', en: 'Guardian Messages' },
  guardianMessageReads: { bn: 'বার্তা পঠন অবস্থা', en: 'Message Reads' },
  guardianRequests: { bn: 'অভিভাবক আবেদন বক্স', en: 'Guardian Requests' },
  dailyLogs: { bn: 'দৈনিক লগ', en: 'Daily Logs' },
  activityLogs: { bn: 'অ্যাক্টিভিটি লগ', en: 'Activity Logs' },
  members: { bn: 'স্টাফ তালিকা', en: 'Staff Members' },
  memberInvites: { bn: 'স্টাফ আমন্ত্রণ', en: 'Staff Invites' },
  accessRequests: { bn: 'অনুমোদনের অনুরোধ', en: 'Access Requests' },
  guardians: { bn: 'অভিভাবক প্রোফাইল', en: 'Guardians' },
  guardianLinks: { bn: 'অভিভাবক সংযোগ', en: 'Guardian Links' },
};

export interface FormattedLoadError {
  path: string;
  code: string;
  title: string;
  detail: string;
}

export function getCollectionLabel(path: string, lang: LangMode): string {
  const cleanKey = path.split('/')[0].split('-')[0];
  const label = COLLECTION_LABELS[cleanKey];
  if (label) return lang === 'bn' ? label.bn : label.en;
  return path;
}

export function formatFirestoreLoadError(
  err: unknown,
  path: string,
  lang: LangMode
): FormattedLoadError {
  const e = err as { code?: string; message?: string } | null | undefined;
  const code = typeof e?.code === 'string' && e.code.trim() ? e.code.trim() : 'unknown';
  const rawMsg = typeof e?.message === 'string' ? e.message.trim() : '';
  const area = getCollectionLabel(path, lang);

  if (code === 'permission-denied' || rawMsg.includes('permission-denied')) {
    return {
      path,
      code: 'permission-denied',
      title:
        lang === 'bn'
          ? `${area} লোড হয়নি — অনুমতি নেই`
          : `Could not load ${area} — permission denied`,
      detail:
        lang === 'bn'
          ? 'আপনার অ্যাকাউন্টে এই অংশ দেখার অনুমতি চালু নেই অথবা সেশন আপডেট প্রয়োজন।'
          : 'Your account does not have permission for this section or needs a session refresh.',
    };
  }
  if (
    code === 'unavailable' ||
    code === 'network-request-failed' ||
    rawMsg.toLowerCase().includes('offline') ||
    rawMsg.toLowerCase().includes('network')
  ) {
    return {
      path,
      code: 'unavailable',
      title:
        lang === 'bn'
          ? `${area} লোড হয়নি — ইন্টারনেট বা সার্ভার সংযোগ নেই`
          : `Could not load ${area} — server unreachable`,
      detail:
        lang === 'bn'
          ? 'ইন্টারনেট সংযোগ পরীক্ষা করে "আবার চেষ্টা করুন" বোতামে চাপ দিন।'
          : 'Check your internet connection and tap Retry.',
    };
  }
  if (code === 'failed-precondition') {
    return {
      path,
      code: 'failed-precondition',
      title:
        lang === 'bn'
          ? `${area} লোড হয়নি — ডাটাবেস ইনডেক্স/সেটআপ সমস্যা`
          : `Could not load ${area} — database index required`,
      detail:
        lang === 'bn'
          ? rawMsg
            ? `কারণ: ${rawMsg.slice(0, 140)}`
            : 'Firestore ইনডেক্স তৈরি বাকি থাকতে পারে।'
          : rawMsg.slice(0, 140) || 'A Firestore index may still be building.',
    };
  }
  if (
    code === 'resource-exhausted' ||
    /resource[- ]exhausted|quota exceeded/i.test(rawMsg)
  ) {
    return {
      path,
      code: 'resource-exhausted',
      title:
        lang === 'bn'
          ? `${area} — দৈনিক ফ্রি ডাটাবেস সীমা শেষ`
          : `${area} — daily free database limit reached`,
      detail:
        lang === 'bn'
          ? 'আজকের ফ্রি সীমা পূর্ণ হয়েছে (বাংলাদেশ সময় প্রতিদিন দুপুর ~২:০০টায় স্বয়ংক্রিয়ভাবে রিসেট হয়)। সংরক্ষিত (ক্যাশ) তথ্য দিয়ে কাজ চালানো যাবে।'
          : 'Today\'s free quota is exhausted (resets daily around midnight Pacific / ~2:00 PM BST). Cached data remains available.',
    };
  }
  if (code === 'unauthenticated') {
    return {
      path,
      code: 'unauthenticated',
      title:
        lang === 'bn'
          ? `${area} লোড হয়নি — লগইন সেশন শেষ`
          : `Could not load ${area} — session expired`,
      detail:
        lang === 'bn'
          ? 'অনুগ্রহ করে পুনরায় লগইন করুন।'
          : 'Please sign in again.',
    };
  }
  if (code === 'deadline-exceeded' || code === 'timeout') {
    return {
      path,
      code: 'timeout',
      title:
        lang === 'bn'
          ? `${area} লোড হতে বেশি সময় লাগছে`
          : `${area} took too long to load`,
      detail:
        lang === 'bn'
          ? 'ধীর ইন্টারনেটের কারণে সার্ভার সময়মতো সাড়া দেয়নি। আবার চেষ্টা করুন।'
          : 'The server did not respond in time over a slow connection. Please retry.',
    };
  }

  return {
    path,
    code,
    title:
      lang === 'bn'
        ? `${area} লোড করতে সমস্যা হয়েছে`
        : `Failed to load ${area}`,
    detail: rawMsg
      ? rawMsg.slice(0, 160)
      : lang === 'bn'
        ? `ত্রুটি কোড: ${code}`
        : `Error code: ${code}`,
  };
}

export function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      const err = new Error(message) as Error & { code?: string };
      err.code = 'timeout';
      reject(err);
    }, ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function accessCacheKey(workspaceId: string, uid: string): string {
  return `${ACCESS_CACHE_PREFIX}${workspaceId}:${uid}`;
}

export function readCachedAccess(
  workspaceId: string,
  uid: string
): AccessProfile | null {
  try {
    const raw = sessionStorage.getItem(accessCacheKey(workspaceId, uid));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as AccessProfile;
    if (!parsed || typeof parsed !== 'object' || !parsed.kind) return null;
    if (parsed.uid && parsed.uid !== uid) return null;
    if (!Array.isArray(parsed.assignedClassIds) || !Array.isArray(parsed.studentIds)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedAccess(
  workspaceId: string,
  uid: string,
  access: AccessProfile
): void {
  try {
    if (access.kind === 'none') {
      sessionStorage.removeItem(accessCacheKey(workspaceId, uid));
      return;
    }
    sessionStorage.setItem(accessCacheKey(workspaceId, uid), JSON.stringify(access));
  } catch {
    // Ignore storage quota/privacy restrictions
  }
}

export function clearCachedAccess(workspaceId: string, uid?: string): void {
  try {
    if (uid) {
      sessionStorage.removeItem(accessCacheKey(workspaceId, uid));
      return;
    }
    const prefix = workspaceId
      ? `${ACCESS_CACHE_PREFIX}${workspaceId}:`
      : ACCESS_CACHE_PREFIX;
    const keysToRemove: string[] = [];
    for (let i = 0; i < sessionStorage.length; i += 1) {
      const key = sessionStorage.key(i);
      if (key && key.startsWith(prefix)) keysToRemove.push(key);
    }
    keysToRemove.forEach((k) => sessionStorage.removeItem(k));
  } catch {
    // ignore
  }
}

export function isSameAccessProfile(
  a: AccessProfile | null,
  b: AccessProfile | null
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.uid === b.uid &&
    a.kind === b.kind &&
    a.portalRole === b.portalRole &&
    a.status === b.status &&
    a.reason === b.reason &&
    (a.member?.role || '') === (b.member?.role || '') &&
    (a.member?.status || '') === (b.member?.status || '') &&
    a.assignedClassIds.join(',') === b.assignedClassIds.join(',') &&
    a.studentIds.join(',') === b.studentIds.join(',')
  );
}
