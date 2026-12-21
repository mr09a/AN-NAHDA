import type { LangMode } from '../../types/madrasa';
import {
  BUILT_GITHUB_REPO,
  DEFAULT_GITHUB_REPO,
  OFFICIAL_APK_DOWNLOAD_URL,
  getGithubLatestApkUrl,
  getGithubPagesUrl,
  getRememberedGithubRepo,
  normalizeGithubRepo,
} from '../appVersion';

export { OFFICIAL_APK_DOWNLOAD_URL };

export const OFFICIAL_WEB_APP_URL = 'https://mr09a.github.io/AN-NAHDA/';
export const OFFICIAL_RELEASE_PAGE_URL =
  'https://github.com/mr09a/AN-NAHDA/releases/latest';

export function getOfficialReleasePageUrl(repoSlug?: string): string {
  const clean = normalizeGithubRepo(
    repoSlug || BUILT_GITHUB_REPO || getRememberedGithubRepo() || DEFAULT_GITHUB_REPO
  );
  if (!clean) return OFFICIAL_RELEASE_PAGE_URL;
  return `https://github.com/${clean}/releases/latest`;
}

export function getOfficialApkDownloadUrl(repoSlug?: string): string {
  const clean = normalizeGithubRepo(repoSlug || '');
  if (!clean) return OFFICIAL_APK_DOWNLOAD_URL;
  return getGithubLatestApkUrl(clean) || OFFICIAL_APK_DOWNLOAD_URL;
}

export function getOfficialWebAppUrl(repoSlug?: string): string {
  if (typeof window !== 'undefined') {
    const isGithubPagesHost = /\.github\.io$/i.test(window.location.hostname);
    if (isGithubPagesHost) {
      return `${window.location.origin}${window.location.pathname}`;
    }
  }
  const clean = normalizeGithubRepo(
    repoSlug || BUILT_GITHUB_REPO || getRememberedGithubRepo() || DEFAULT_GITHUB_REPO
  );
  return getGithubPagesUrl(clean) || OFFICIAL_WEB_APP_URL;
}

export function buildInstallStepsText(lang: LangMode): string {
  if (lang === 'bn') {
    return [
      '📥 Android অ্যাপ ইনস্টলের নিয়ম:',
      '১. উপরের "Android APK সরাসরি ডাউনলোড" লিংকে ট্যাপ করলে An-Nahda-Madrasa.apk ফাইলটি সরাসরি ডাউনলোড শুরু হবে।',
      '২. ডাউনলোড শেষ হলে নোটিফিকেশন বা Downloads ফোল্ডার থেকে ফাইলটি খুলুন।',
      '৩. অনুমতি চাইলে Settings → "Install unknown apps" চালু করে Install চাপুন।',
      '৪. iPhone বা কম্পিউটার ব্যবহারকারীরা বিকল্প ওয়েব লিংকটি Safari/Chrome-এ খুলে "Add to Home Screen" দিন।',
    ].join('\n');
  }
  return [
    '📥 Android App Install Steps:',
    '1. Tap the direct Android APK download link above to download An-Nahda-Madrasa.apk.',
    '2. Once finished, open the file from Notifications or your Downloads folder.',
    '3. If prompted, allow "Install unknown apps" for Chrome/Files and tap Install.',
    '4. iPhone or desktop users can open the Web App link in Safari/Chrome and choose "Add to Home Screen".',
  ].join('\n');
}

export function buildTroubleshootingText(
  lang: LangMode,
  audience: 'staff' | 'guardian' | 'general' = 'general'
): string {
  if (lang === 'bn') {
    const loginTip =
      audience === 'guardian'
        ? '• লগইন না হলে: যে মোবাইল নম্বরটি মাদ্রাসা অফিসে জমা আছে সেটি ও সন্তানের সঠিক রোল নম্বর দিয়ে চেষ্টা করুন।'
        : audience === 'staff'
          ? '• লগইন না হলে: ইমেইল ও পাসওয়ার্ডের বড়/ছোট হাতের অক্ষর মিলিয়ে দেখুন। Google পপআপ আটকে গেলে ইমেইল-পাসওয়ার্ড দিয়ে ঢুকুন অথবা "পাসওয়ার্ড ভুলে গেছেন?" থেকে নতুন পাসওয়ার্ড নিন।'
          : '• লগইন না হলে: শিক্ষক/স্টাফরা ইমেইল-পাসওয়ার্ড বা Chrome ওয়েব লিংক ব্যবহার করুন; অভিভাবকরা অফিসে নিবন্ধিত মোবাইল নম্বর ও সঠিক রোল নম্বর যাচাই করুন।';
    return [
      '🛠️ সমস্যা হলে করণীয়:',
      '• ডাউনলোড/ইনস্টল না হলে: লিংকটি Google Chrome ব্রাউজারে খুলে আবার ডাউনলোড করুন, ফোনে খালি জায়গা ও "Install unknown apps" অনুমতি পরীক্ষা করুন।',
      loginTip,
      '• তাও সমস্যা হলে: আপনার ব্যবহৃত ইমেইল/মোবাইল নম্বর ও স্ক্রিনশটসহ মাদ্রাসা অফিসে যোগাযোগ করুন।',
    ].join('\n');
  }
  const loginTip =
    audience === 'guardian'
      ? '• Sign-in issue: verify the mobile number registered at the office and your child’s exact roll number.'
      : audience === 'staff'
        ? '• Sign-in issue: double-check letter casing in your email/password. If Google popup is blocked, use email-password login or tap "Forgot password?".'
        : '• Sign-in issue: staff can use email-password or open the Web App in Chrome; guardians should confirm their registered mobile number and roll.';
  return [
    '🛠️ Troubleshooting:',
    '• Download/install failed: open the link in Google Chrome, retry the download, and verify free storage plus "Install unknown apps" permission.',
    loginTip,
    '• Still stuck? Contact the madrasa office with your email/mobile number and a screenshot.',
  ].join('\n');
}

export function buildStaffShareMessage(input: {
  lang: LangMode;
  email: string;
  name?: string;
  roleLabel: string;
  mode: 'direct' | 'invite';
  password?: string;
  madrasaName?: string;
  appUrl?: string;
  apkUrl?: string;
}): string {
  const {
    lang,
    email,
    name = '',
    roleLabel,
    mode,
    password,
    madrasaName =
      lang === 'bn'
        ? 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা'
        : 'An-Nahda Global Model Madrasa',
    appUrl = getOfficialWebAppUrl(),
    apkUrl = OFFICIAL_APK_DOWNLOAD_URL,
  } = input;

  const installSteps = buildInstallStepsText(lang);
  const troubleshooting = buildTroubleshootingText(lang, 'staff');

  if (mode === 'direct' && password) {
    if (lang === 'bn') {
      return [
        `আসসালামু আলাইকুম${name ? ` ${name}` : ''}।`,
        `${madrasaName} অ্যাপে আপনার ${roleLabel} অ্যাকাউন্ট সরাসরি চালু করা হয়েছে।`,
        '',
        '📱 Android অ্যাপ (সরাসরি APK ডাউনলোড):',
        apkUrl,
        '',
        '🌐 বিকল্প ওয়েব অ্যাপ (iPhone / কম্পিউটার):',
        appUrl,
        '',
        '🔐 আপনার লগইন তথ্য:',
        `• ইমেইল: ${email}`,
        `• পাসওয়ার্ড: ${password}`,
        '',
        '✅ লগইনের সবচেয়ে সহজ নিয়ম:',
        'অ্যাপটি খুলে "অফিস / শিক্ষক" ট্যাবে যান এবং উপরের ইমেইল ও পাসওয়ার্ড দিয়ে সরাসরি প্রবেশ করুন (কোনো ইমেইল ভেরিফিকেশন লাগবে না)।',
        'নিরাপত্তার জন্য প্রথম লগইনের পর চাইলে লগইন পর্দার "পাসওয়ার্ড ভুলে গেছেন?" থেকে নিজের নতুন পাসওয়ার্ড সেট করে নিতে পারবেন।',
        '',
        installSteps,
        '',
        troubleshooting,
      ].join('\n');
    }

    return [
      `Assalamu alaikum${name ? ` ${name}` : ''}.`,
      `Your ${roleLabel} account is now active in the ${madrasaName} app.`,
      '',
      '📱 Android App (Direct APK Download):',
      apkUrl,
      '',
      '🌐 Web App (iPhone / Computer):',
      appUrl,
      '',
      '🔐 Your Sign-In Credentials:',
      `• Email: ${email}`,
      `• Password: ${password}`,
      '',
      '✅ Easiest Way to Sign In:',
      'Open the app, tap "Office / Teacher", and sign in directly with the email and password above (no email verification needed).',
      'For security, you can change your password anytime via "Forgot password?" on the sign-in screen.',
      '',
      installSteps,
      '',
      troubleshooting,
    ].join('\n');
  }

  if (lang === 'bn') {
    return [
      `আসসালামু আলাইকুম${name ? ` ${name}` : ''}।`,
      `${madrasaName} অ্যাপে আপনাকে ${roleLabel} হিসেবে যুক্ত করা হয়েছে।`,
      '',
      '📱 Android অ্যাপ (সরাসরি APK ডাউনলোড):',
      apkUrl,
      '',
      '🌐 বিকল্প ওয়েব অ্যাপ (iPhone / কম্পিউটার):',
      appUrl,
      '',
      `📧 অনুমোদিত ইমেইল: ${email}`,
      '',
      '✅ লগইনের নিয়ম:',
      `১. অ্যাপটি খুলে "অফিস / শিক্ষক" ট্যাবে "Google দিয়ে প্রবেশ করুন" চেপে ${email} অ্যাকাউন্টটি বেছে নিন — সাথে সাথে প্যানেল খুলবে।`,
      '২. যদি ইমেইল-পাসওয়ার্ডে ঢুকতে চান বা পাসওয়ার্ড ভুলে যান, তাহলে লগইন পর্দার "পাসওয়ার্ড ভুলে গেছেন?" বোতামে চাপ দিয়ে নিজের পাসওয়ার্ড সেট করে নিন।',
      '',
      installSteps,
      '',
      troubleshooting,
    ].join('\n');
  }

  return [
    `Assalamu alaikum${name ? ` ${name}` : ''}.`,
    `You have been invited as ${roleLabel} in the ${madrasaName} app.`,
    '',
    '📱 Android App (Direct APK Download):',
    apkUrl,
    '',
    '🌐 Web App (iPhone / Computer):',
    appUrl,
    '',
    `📧 Authorized Email: ${email}`,
    '',
    '✅ How to Sign In:',
    `1. Open the app, go to "Office / Teacher", tap "Continue with Google", and choose ${email}.`,
    '2. Prefer email-password or forgot your password? Tap "Forgot password?" on the sign-in screen to set your own password.',
    '',
    installSteps,
    '',
    troubleshooting,
  ].join('\n');
}

export function buildAppShareMessage(input: {
  lang: LangMode;
  madrasaName?: string;
  appUrl?: string;
  apkUrl?: string;
}): string {
  const {
    lang,
    madrasaName =
      lang === 'bn'
        ? 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা'
        : 'An-Nahda Global Model Madrasa',
    appUrl = getOfficialWebAppUrl(),
    apkUrl = OFFICIAL_APK_DOWNLOAD_URL,
  } = input;

  const installSteps = buildInstallStepsText(lang);
  const troubleshooting = buildTroubleshootingText(lang, 'general');

  if (lang === 'bn') {
    return [
      `${madrasaName} — অফিসিয়াল মোবাইল অ্যাপ`,
      '',
      '📱 Android অ্যাপ (সরাসরি APK ডাউনলোড):',
      apkUrl,
      '',
      '🌐 বিকল্প ওয়েব অ্যাপ (iPhone / কম্পিউটার):',
      appUrl,
      '',
      '🔐 লগইন নির্দেশনা:',
      '• শিক্ষক / স্টাফ: "অফিস / শিক্ষক" ট্যাবে অফিস থেকে দেওয়া ইমেইল ও পাসওয়ার্ড (অথবা Google) দিয়ে প্রবেশ করুন।',
      '• অভিভাবক: কোনো পাসওয়ার্ড বা অ্যাকাউন্ট লাগবে না — "অভিভাবক" ট্যাবে মোবাইল নম্বর ও সন্তানের রোল নম্বর দিন।',
      '',
      installSteps,
      '',
      troubleshooting,
    ].join('\n');
  }

  return [
    `${madrasaName} — Official Mobile App`,
    '',
    '📱 Android App (Direct APK Download):',
    apkUrl,
    '',
    '🌐 Web App (iPhone / Computer):',
    appUrl,
    '',
    '🔐 Sign-In Guide:',
    '• Teachers / Staff: Open "Office / Teacher" and sign in with your provided email and password (or Google).',
    '• Guardians: No password or account needed — open "Guardian" and enter your mobile number + child’s roll number.',
    '',
    installSteps,
    '',
    troubleshooting,
  ].join('\n');
}

export function buildGuardianAppGuideBlock(input: {
  lang: LangMode;
  compact?: boolean;
  appUrl?: string;
  apkUrl?: string;
}): string {
  const {
    lang,
    compact = false,
    appUrl = getOfficialWebAppUrl(),
    apkUrl = OFFICIAL_APK_DOWNLOAD_URL,
  } = input;

  if (compact) {
    return lang === 'bn'
      ? `\n\nঅ্যাপ ডাউনলোড: ${apkUrl}\nলগইন: পাসওয়ার্ড ছাড়াই মোবাইল নম্বর + সন্তানের রোল দিন।`
      : `\n\nApp APK: ${apkUrl}\nSign in: Mobile + child's roll (no password needed).`;
  }

  const installSteps = buildInstallStepsText(lang);
  const troubleshooting = buildTroubleshootingText(lang, 'guardian');

  if (lang === 'bn') {
    return [
      '',
      '',
      '— — —',
      '📱 মাদ্রাসার অফিসিয়াল অ্যাপ (ফলাফল, নোটিশ ও ফি দেখতে):',
      `• Android সরাসরি ডাউনলোড (APK): ${apkUrl}`,
      `• ওয়েব লিংক (iPhone / কম্পিউটার): ${appUrl}`,
      '• লগইন নিয়ম: কোনো পাসওয়ার্ড বা অ্যাকাউন্ট খোলা লাগবে না — "অভিভাবক" ট্যাবে আপনার মোবাইল নম্বর ও সন্তানের রোল নম্বর দিন।',
      '',
      installSteps,
      '',
      troubleshooting,
    ].join('\n');
  }

  return [
    '',
    '',
    '— — —',
    '📱 Official Madrasa App (Results, Notices & Fees):',
    `• Android Direct Download (APK): ${apkUrl}`,
    `• Web App (iPhone / Computer): ${appUrl}`,
    '• Sign-In: No password or account needed — open "Guardian" and enter your mobile number + child’s roll number.',
    '',
    installSteps,
    '',
    troubleshooting,
  ].join('\n');
}
