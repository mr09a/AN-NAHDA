// এই ফাইলটি স্টাফ আমন্ত্রণ ও সরাসরি অ্যাকাউন্টের পাসওয়ার্ড তৈরি ও WhatsApp/Email বার্তা ফরম্যাট করে।
import { OFFICIAL_APK_DOWNLOAD_URL } from '../../lib/appVersion';
import { ROLE_LABELS } from '../../lib/i18n';
import { buildStaffShareMessage, getOfficialWebAppUrl } from '../../lib/v2/appShareGuide';
import type { LangMode, StaffRole } from '../../types/madrasa';

export function makeStaffPassword(): string {
  const randIndex = (max: number) => {
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      const buf = new Uint32Array(1);
      crypto.getRandomValues(buf);
      return buf[0] % max;
    }
    return Math.floor(Math.random() * max);
  };
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz';
  const digits = '23456789';
  let suffix = '';
  for (let i = 0; i < 4; i += 1) suffix += letters[randIndex(letters.length)];
  for (let i = 0; i < 4; i += 1) suffix += digits[randIndex(digits.length)];
  return `Nahda@${suffix}`;
}

export function formatInviteMessage(params: {
  lang: LangMode;
  officialGithubRepo: string;
  madrasaNameBn: string;
  madrasaNameEn: string;
  email: string;
  name: string;
  role: StaffRole;
  mode?: 'direct' | 'invite';
  password?: string;
}): string {
  const {
    lang,
    officialGithubRepo,
    madrasaNameBn,
    madrasaNameEn,
    email,
    name,
    role,
    mode = 'invite',
    password,
  } = params;
  const roleLabel =
    lang === 'bn' ? ROLE_LABELS[role]?.bn || role : ROLE_LABELS[role]?.en || role;
  const appUrl = getOfficialWebAppUrl(officialGithubRepo);
  const apkUrl = OFFICIAL_APK_DOWNLOAD_URL;
  return buildStaffShareMessage({
    lang,
    email,
    name,
    roleLabel,
    mode,
    password,
    madrasaName: lang === 'bn' ? madrasaNameBn : madrasaNameEn || madrasaNameBn,
    appUrl,
    apkUrl,
  });
}

export function buildInviteMailto(params: {
  lang: LangMode;
  officialGithubRepo: string;
  madrasaNameBn: string;
  madrasaNameEn: string;
  email: string;
  name: string;
  role: StaffRole;
  mode?: 'direct' | 'invite';
  password?: string;
}): string {
  const { lang, email, role } = params;
  const subject =
    lang === 'bn'
      ? `আন-নাহদা গ্লোবাল মডেল মাদ্রাসা — ${ROLE_LABELS[role]?.bn || role} লগইন তথ্য`
      : `An-Nahda Global Model Madrasa — ${ROLE_LABELS[role]?.en || role} Access`;
  const body = formatInviteMessage(params);
  return `mailto:${encodeURIComponent(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function buildInviteWhatsApp(params: {
  lang: LangMode;
  officialGithubRepo: string;
  madrasaNameBn: string;
  madrasaNameEn: string;
  email: string;
  name: string;
  role: StaffRole;
  mode?: 'direct' | 'invite';
  password?: string;
}): string {
  const body = formatInviteMessage(params);
  return `https://wa.me/?text=${encodeURIComponent(body)}`;
}
