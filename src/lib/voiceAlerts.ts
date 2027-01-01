// এই ফাইলটি ভয়েস কল অ্যালার্টের ধরন, টেমপ্লেট, টোকেন রেন্ডারিং, ফোন লিংক ও পরিসংখ্যান হেলপার রাখে।
import type { LangMode } from '../types/madrasa';

export type VoiceAlertCategory = 'due' | 'exam' | 'holiday' | 'absence' | 'urgent';
export type VoiceAlertLanguage = 'bn' | 'en';
export type VoiceAlertVoice = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';
export type VoiceAlertMode = 'manual_queue' | 'gateway';
export type VoiceAlertCampaignStatus = 'draft' | 'active' | 'completed';
export type VoiceAlertRecipientStatus =
  | 'pending'
  | 'queued'
  | 'answered'
  | 'missed'
  | 'busy'
  | 'failed'
  | 'no_phone';

export interface VoiceAlertCampaign {
  id: string;
  title: string;
  category: VoiceAlertCategory;
  language: VoiceAlertLanguage;
  templateText: string;
  voice: VoiceAlertVoice;
  mode: VoiceAlertMode;
  status: VoiceAlertCampaignStatus;
  totalCount: number;
  noPhoneCount: number;
  answeredCount: number;
  missedCount: number;
  busyCount: number;
  failedCount: number;
  queuedCount: number;
  createdByUid: string;
  createdByName: string;
  createdByRole: 'admin' | 'head_teacher' | 'moderator';
  dateKey: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VoiceAlertRecipient {
  id: string;
  campaignId: string;
  studentId: string;
  studentName: string;
  classId: string;
  className: string;
  classRoll: number;
  guardianName: string;
  phone: string;
  dueAmount: number;
  finalMessage: string;
  status: VoiceAlertRecipientStatus;
  attempts: number;
  providerCallId: string;
  lastNote: string;
  lastCalledAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface VoiceAlertServerStatus {
  ok: boolean;
  ttsConfigured: boolean;
  ttsModel: string;
  gatewayConfigured: boolean;
  gatewayProvider: 'twilio' | 'custom_obd' | 'none';
  gatewayMissingFields: string[];
  maxBatchSize: number;
  rateLimitPerMinute: number;
}

export const VOICE_ALERT_MAX_TEXT_LEN = 800;

export const VOICE_ALERT_VOICES: Array<{
  id: VoiceAlertVoice;
  labelBn: string;
  labelEn: string;
  toneBn: string;
  toneEn: string;
}> = [
  { id: 'Kore', labelBn: 'কোরে (স্পষ্ট ও নম্র)', labelEn: 'Kore (Clear & Calm)', toneBn: 'নারী কণ্ঠ', toneEn: 'Female' },
  { id: 'Zephyr', labelBn: 'জেফির (উজ্জ্বল)', labelEn: 'Zephyr (Bright)', toneBn: 'নারী কণ্ঠ', toneEn: 'Female' },
  { id: 'Charon', labelBn: 'ক্যারন (গম্ভীর ও দায়িত্বশীল)', labelEn: 'Charon (Formal)', toneBn: 'পুরুষ কণ্ঠ', toneEn: 'Male' },
  { id: 'Puck', labelBn: 'পাক (সহজ ও আন্তরিক)', labelEn: 'Puck (Friendly)', toneBn: 'পুরুষ কণ্ঠ', toneEn: 'Male' },
  { id: 'Fenrir', labelBn: 'ফেনরির (দৃঢ় ও স্পষ্ট)', labelEn: 'Fenrir (Strong)', toneBn: 'পুরুষ কণ্ঠ', toneEn: 'Male' },
];

export const VOICE_ALERT_CATEGORIES: Array<{
  id: VoiceAlertCategory;
  labelBn: string;
  labelEn: string;
  titleBn: string;
  titleEn: string;
  templateBn: string;
  templateEn: string;
}> = [
  {
    id: 'due',
    labelBn: 'বেতন বকেয়া',
    labelEn: 'Fee Dues',
    titleBn: 'মাসিক বেতন বকেয়া অ্যালার্ট',
    titleEn: 'Monthly Fee Due Alert',
    templateBn:
      'আসসালামু আলাইকুম, সম্মানিত অভিভাবক, {মাদ্রাসা} থেকে বলছি। অনুগ্রহ করে আপনার সন্তান {ছাত্রের_নাম} (শ্রেণি: {শ্রেণি}, রোল: {রোল})-এর {মাস} মাসের বকেয়া {বকেয়া} টাকা দ্রুত পরিশোধ করুন। জাযাকাল্লাহু খাইরান।',
    templateEn:
      'Assalamu Alaikum, respected guardian, calling from {মাদ্রাসা}. Please clear the outstanding fee of {বকেয়া} taka for your child {ছাত্রের_নাম} (Class: {শ্রেণি}, Roll: {রোল}) for {মাস}. Thank you.',
  },
  {
    id: 'exam',
    labelBn: 'পরীক্ষা',
    labelEn: 'Exam',
    titleBn: 'পরীক্ষা সংক্রান্ত জরুরি অ্যালার্ট',
    titleEn: 'Exam Schedule Alert',
    templateBn:
      'আসসালামু আলাইকুম, সম্মানিত অভিভাবক, {মাদ্রাসা} থেকে জানানো যাচ্ছে যে আপনার সন্তান {ছাত্রের_নাম} (শ্রেণি: {শ্রেণি}, রোল: {রোল})-এর পরীক্ষা {তারিখ} তারিখ থেকে শুরু হবে। অনুগ্রহ করে প্রস্তুতি ও সময়মতো উপস্থিতি নিশ্চিত করুন।',
    templateEn:
      'Assalamu Alaikum, from {মাদ্রাসা}. The exam for {ছাত্রের_নাম} (Class: {শ্রেণি}, Roll: {রোল}) starts on {তারিখ}. Please ensure full preparation and timely attendance.',
  },
  {
    id: 'holiday',
    labelBn: 'ছুটি',
    labelEn: 'Holiday',
    titleBn: 'প্রতিষ্ঠান ছুটি সংক্রান্ত অ্যালার্ট',
    titleEn: 'Holiday Notice Alert',
    templateBn:
      'আসসালামু আলাইকুম, সম্মানিত অভিভাবক, {মাদ্রাসা} থেকে জানানো যাচ্ছে যে {তারিখ} তারিখ উপলক্ষে মাদ্রাসা বন্ধ থাকবে। {ছাত্রের_নাম} (শ্রেণি: {শ্রেণি}) নির্ধারিত দিনে পুনরায় ক্লাসে উপস্থিত থাকবে।',
    templateEn:
      'Assalamu Alaikum, from {মাদ্রাসা}. The madrasa will remain closed on {তারিখ}. {ছাত্রের_নাম} (Class: {শ্রেণি}) should resume classes on the next scheduled day.',
  },
  {
    id: 'absence',
    labelBn: 'অনুপস্থিতি',
    labelEn: 'Absence',
    titleBn: 'আজকের অনুপস্থিতি অ্যালার্ট',
    titleEn: 'Absence Alert',
    templateBn:
      'আসসালামু আলাইকুম, সম্মানিত অভিভাবক, {মাদ্রাসা} থেকে বলছি। আপনার সন্তান {ছাত্রের_নাম} (শ্রেণি: {শ্রেণি}, রোল: {রোল}) আজ {তারিখ} তারিখে মাদ্রাসায় অনুপস্থিত আছে। অনুগ্রহ করে অনুপস্থিতির কারণ অফিসে জানান।',
    templateEn:
      'Assalamu Alaikum, calling from {মাদ্রাসা}. Your child {ছাত্রের_নাম} (Class: {শ্রেণি}, Roll: {রোল}) is absent today, {তারিখ}. Please inform the office about the reason.',
  },
  {
    id: 'urgent',
    labelBn: 'জরুরি খবর',
    labelEn: 'Urgent Notice',
    titleBn: 'জরুরি ঘোষণা কল অ্যালার্ট',
    titleEn: 'Urgent Announcement Alert',
    templateBn:
      'আসসালামু আলাইকুম, সম্মানিত অভিভাবক, {মাদ্রাসা} থেকে একটি জরুরি ঘোষণা। আপনার সন্তান {ছাত্রের_নাম} (শ্রেণি: {শ্রেণি}) সংক্রান্ত জরুরি বিষয়ে অনুগ্রহ করে আগামীকাল অফিস সময়ে যোগাযোগ করুন।',
    templateEn:
      'Assalamu Alaikum, urgent announcement from {মাদ্রাসা}. Please contact the office regarding your child {ছাত্রের_নাম} (Class: {শ্রেণি}) at your earliest convenience.',
  },
];

export const VOICE_ALERT_TOKENS: Array<{ token: string; labelBn: string; labelEn: string }> = [
  { token: '{ছাত্রের_নাম}', labelBn: 'ছাত্রের নাম', labelEn: 'Student Name' },
  { token: '{শ্রেণি}', labelBn: 'শ্রেণি', labelEn: 'Class' },
  { token: '{রোল}', labelBn: 'রোল', labelEn: 'Roll' },
  { token: '{মাস}', labelBn: 'মাস', labelEn: 'Month' },
  { token: '{বকেয়া}', labelBn: 'বকেয়ার টাকা', labelEn: 'Due Amount' },
  { token: '{মাদ্রাসা}', labelBn: 'মাদ্রাসার নাম', labelEn: 'Madrasa' },
  { token: '{তারিখ}', labelBn: 'তারিখ', labelEn: 'Date' },
];

export function getVoiceCategoryMeta(category: VoiceAlertCategory) {
  return (
    VOICE_ALERT_CATEGORIES.find((item) => item.id === category) ||
    VOICE_ALERT_CATEGORIES[0]
  );
}

export function getRecipientStatusLabel(status: VoiceAlertRecipientStatus, lang: LangMode): string {
  const bn: Record<VoiceAlertRecipientStatus, string> = {
    pending: 'বাকি আছে',
    queued: 'কিউতে আছে',
    answered: 'ধরেছে',
    missed: 'ধরেনি',
    busy: 'ব্যস্ত',
    failed: 'ব্যর্থ',
    no_phone: 'নম্বর নেই',
  };
  const en: Record<VoiceAlertRecipientStatus, string> = {
    pending: 'Pending',
    queued: 'Queued',
    answered: 'Answered',
    missed: 'Missed',
    busy: 'Busy',
    failed: 'Failed',
    no_phone: 'No Phone',
  };
  return lang === 'bn' ? bn[status] : en[status];
}

export interface VoiceTemplateVars {
  studentName: string;
  className: string;
  classRoll: number | string;
  monthLabel: string;
  dueAmount: number;
  madrasaName: string;
  dateLabel: string;
}

export function renderVoiceTemplate(template: string, vars: VoiceTemplateVars): string {
  const formattedDue = Math.max(0, Math.round(Number(vars.dueAmount) || 0)).toLocaleString('en-US');
  const rollText = vars.classRoll ? String(vars.classRoll) : '—';
  const rendered = template
    .replaceAll('{ছাত্রের_নাম}', vars.studentName || 'ছাত্র')
    .replaceAll('{শ্রেণি}', vars.className || 'নির্ধারিত শ্রেণি')
    .replaceAll('{রোল}', rollText)
    .replaceAll('{মাস}', vars.monthLabel || '')
    .replaceAll('{বকেয়া}', formattedDue)
    .replaceAll('{মাদ্রাসা}', vars.madrasaName || 'মাদ্রাসা অফিস')
    .replaceAll('{তারিখ}', vars.dateLabel || '')
    .replace(/\s{2,}/g, ' ')
    .trim();
  return rendered.slice(0, VOICE_ALERT_MAX_TEXT_LEN);
}

export function normalizeDialablePhone(raw: string): string {
  const cleaned = String(raw || '').replace(/[\s\-()]/g, '');
  if (!cleaned) return '';
  if (/^\+?\d{8,16}$/.test(cleaned)) return cleaned;
  return '';
}

export function formatTelHref(phone: string): string | null {
  const normalized = normalizeDialablePhone(phone);
  return normalized ? `tel:${normalized}` : null;
}

export function formatSmsHref(phone: string, message: string): string | null {
  const normalized = normalizeDialablePhone(phone);
  if (!normalized) return null;
  return `sms:${normalized}?body=${encodeURIComponent(message)}`;
}

export function formatWhatsAppHref(phone: string, message: string): string | null {
  const normalized = normalizeDialablePhone(phone);
  if (!normalized) return null;
  let digits = normalized.replace(/[^\d]/g, '');
  if (digits.startsWith('01') && digits.length === 11) {
    digits = `88${digits}`;
  }
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export interface CampaignCounts {
  totalCount: number;
  noPhoneCount: number;
  answeredCount: number;
  missedCount: number;
  busyCount: number;
  failedCount: number;
  queuedCount: number;
  pendingCount: number;
  status: VoiceAlertCampaignStatus;
}

export function computeCampaignCounts(
  recipients: Array<{ status: VoiceAlertRecipientStatus }>
): CampaignCounts {
  let noPhoneCount = 0;
  let answeredCount = 0;
  let missedCount = 0;
  let busyCount = 0;
  let failedCount = 0;
  let queuedCount = 0;
  let pendingCount = 0;

  for (const r of recipients) {
    switch (r.status) {
      case 'no_phone':
        noPhoneCount += 1;
        break;
      case 'answered':
        answeredCount += 1;
        break;
      case 'missed':
        missedCount += 1;
        break;
      case 'busy':
        busyCount += 1;
        break;
      case 'failed':
        failedCount += 1;
        break;
      case 'queued':
        queuedCount += 1;
        break;
      default:
        pendingCount += 1;
    }
  }

  const totalCount = recipients.length;
  const unresolvedCount = pendingCount + queuedCount;
  const status: VoiceAlertCampaignStatus =
    totalCount === 0
      ? 'draft'
      : unresolvedCount === 0 && totalCount > noPhoneCount
        ? 'completed'
        : 'active';

  return {
    totalCount,
    noPhoneCount,
    answeredCount,
    missedCount,
    busyCount,
    failedCount,
    queuedCount,
    pendingCount,
    status,
  };
}

export function base64WavToObjectUrl(base64: string): string {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

export function sanitizeVoiceFilename(raw: string): string {
  const safe = raw.replace(/[^a-zA-Z0-9\u0980-\u09FF_-]+/g, '_').replace(/^_+|_+$/g, '');
  return (safe || 'voice_alert').slice(0, 48);
}

export function getCurrentMonthLabel(dateKey: string, lang: LangMode): string {
  const [y, m] = dateKey.split('-').map(Number);
  const monthIdx = (m || 1) - 1;
  const monthsBn = [
    'জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন',
    'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর',
  ];
  const monthsEn = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December',
  ];
  const name = lang === 'bn' ? monthsBn[monthIdx] || '' : monthsEn[monthIdx] || '';
  return y ? `${name} ${y}` : name;
}
