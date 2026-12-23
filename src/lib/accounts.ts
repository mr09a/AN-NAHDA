import type {
  AccountCategory,
  AccountCustomCategory,
  AccountEntry,
  AccountEntryKind,
  LangMode,
  PaymentMethod,
} from '../types/madrasa';

/**
 * Madrasa income & expense (আয়-ব্যয়) helpers. Pure functions only.
 * Heads are exactly the ones the madrasa uses; office staff may add
 * their own heads (custom:{id}). Void entries cancel their original in
 * every total; originals stay visible for audit. Legacy heads are only
 * labelled for old entries — never offered for new ones.
 */

export interface AccountCategoryOption {
  key: AccountCategory;
  kind: AccountEntryKind;
  bn: string;
  en: string;
}

export const ACCOUNT_CATEGORIES: AccountCategoryOption[] = [
  { key: 'tuition', kind: 'income', bn: 'বেতন', en: 'Tuition' },
  { key: 'admission_fee', kind: 'income', bn: 'ভর্তি ফি', en: 'Admission fee' },
  { key: 'annual_exam_fee', kind: 'income', bn: 'বার্ষিক পরীক্ষা ফি', en: 'Annual exam fee' },
  { key: 'term_exam_fee', kind: 'income', bn: 'সাময়িক পরীক্ষা ফি', en: 'Term exam fee' },
  { key: 'weekly_exam_fee', kind: 'income', bn: 'সাপ্তাহিক পরীক্ষা ফি', en: 'Weekly exam fee' },
  { key: 'other_income', kind: 'income', bn: 'অন্য আয়', en: 'Other income' },
  { key: 'teacher_salary', kind: 'expense', bn: 'শিক্ষক বেতন', en: 'Teacher salary' },
  { key: 'staff_salary', kind: 'expense', bn: 'কর্মচারী বেতন', en: 'Staff salary' },
  { key: 'electricity', kind: 'expense', bn: 'বিদ্যুৎ বিল', en: 'Electricity bill' },
  { key: 'internet', kind: 'expense', bn: 'ইন্টারনেট', en: 'Internet' },
  { key: 'rent', kind: 'expense', bn: 'ভাড়া', en: 'Rent' },
  { key: 'maintenance', kind: 'expense', bn: 'মেরামত', en: 'Maintenance' },
  { key: 'furniture', kind: 'expense', bn: 'আসবাব', en: 'Furniture' },
  { key: 'books_stationery', kind: 'expense', bn: 'বই-খাতা', en: 'Books & stationery' },
  { key: 'exam', kind: 'expense', bn: 'পরীক্ষা', en: 'Exam' },
  { key: 'event', kind: 'expense', bn: 'অনুষ্ঠান', en: 'Event' },
];

/** Removed heads: label old entries only, never offer for new entries. */
const LEGACY_CATEGORY_LABELS: Record<string, { bn: string; en: string }> = {
  donation: { bn: 'দান (পুরোনো খাত)', en: 'Donation (old head)' },
  zakat: { bn: 'যাকাত (পুরোনো খাত)', en: 'Zakat (old head)' },
  salary: { bn: 'বেতন-ভাতা (পুরোনো খাত)', en: 'Salary (old head)' },
  utilities: { bn: 'বিদ্যুৎ, পানি ও গ্যাস (পুরোনো খাত)', en: 'Utilities (old head)' },
  food: { bn: 'খাবার ও বাজার (পুরোনো খাত)', en: 'Food (old head)' },
  books: { bn: 'বই ও শিক্ষা উপকরণ (পুরোনো খাত)', en: 'Books (old head)' },
  other_expense: { bn: 'অন্য ব্যয় (পুরোনো খাত)', en: 'Other expense (old head)' },
};

export function accountCategoryLabel(
  category: AccountCategory,
  lang: LangMode,
  snapshotLabelBn?: string
): string {
  const meta = ACCOUNT_CATEGORIES.find((c) => c.key === category);
  if (meta) return lang === 'bn' ? meta.bn : meta.en;
  if (snapshotLabelBn && snapshotLabelBn.trim()) return snapshotLabelBn.trim();
  const legacy = LEGACY_CATEGORY_LABELS[category];
  if (legacy) return lang === 'bn' ? legacy.bn : legacy.en;
  return category;
}

export function accountCategoriesFor(
  kind: AccountEntryKind,
  custom: AccountCustomCategory[] = []
): AccountCategoryOption[] {
  const builtIn = ACCOUNT_CATEGORIES.filter((c) => c.kind === kind);
  const own = custom
    .filter((c) => c.kind === kind && c.nameBn.trim())
    .map((c) => ({ key: `custom:${c.id}`, kind, bn: c.nameBn.trim(), en: c.nameBn.trim() }));
  return [...builtIn, ...own];
}

/** Clean a user-typed head name; empty result means invalid. */
export function cleanCustomCategoryName(name: string): string {
  return name.replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function isDuplicateCategoryName(
  name: string,
  kind: AccountEntryKind,
  custom: AccountCustomCategory[]
): boolean {
  const clean = cleanCustomCategoryName(name).toLowerCase();
  if (!clean) return true;
  return accountCategoriesFor(kind, custom).some(
    (c) => c.bn.toLowerCase() === clean || c.en.toLowerCase() === clean
  );
}

export const ACCOUNT_METHODS: Array<{ key: PaymentMethod; bn: string; en: string }> = [
  { key: 'cash', bn: 'নগদ', en: 'Cash' },
  { key: 'bkash', bn: 'বিকাশ', en: 'bKash' },
  { key: 'nagad', bn: 'নগদ (মোবাইল)', en: 'Nagad' },
  { key: 'bank', bn: 'ব্যাংক', en: 'Bank' },
  { key: 'other', bn: 'অন্য', en: 'Other' },
];

export function accountMethodLabel(method: PaymentMethod, lang: LangMode): string {
  const meta = ACCOUNT_METHODS.find((m) => m.key === method);
  return meta ? (lang === 'bn' ? meta.bn : meta.en) : method;
}

/**
 * Income heads that duplicate the fee register. Fee collections are
 * already added to income automatically from fee receipts, so entering
 * the same money again under one of these heads would double-count it.
 */
export const FEE_INCOME_CATEGORIES: AccountCategory[] = [
  'tuition',
  'admission_fee',
  'annual_exam_fee',
  'term_exam_fee',
  'weekly_exam_fee',
];

export function isFeeIncomeCategory(category: AccountCategory): boolean {
  return FEE_INCOME_CATEGORIES.includes(category);
}

/**
 * One receipt-number format everywhere: AN-YYYY-000001.
 * Normalizes legacy/short values (bare number, AN-2026-12) using the
 * receipt number and the payment date's year; '—' when unknown.
 */
export function formatReceiptNo(payment: {
  receiptNo?: string | null;
  receiptNumber?: number | null;
  dateKey?: string | null;
}): string {
  const raw = (payment.receiptNo || '').trim().toUpperCase();
  const full = raw.match(/^AN-(\d{4})-(\d{1,6})$/);
  if (full) return `AN-${full[1]}-${full[2].padStart(6, '0')}`;
  const year =
    (payment.dateKey || '').match(/^(\d{4})/)?.[1] ||
    raw.match(/(\d{4})/)?.[1] ||
    String(new Date().getFullYear());
  const num =
    typeof payment.receiptNumber === 'number' && payment.receiptNumber > 0
      ? payment.receiptNumber
      : /^\d{1,6}$/.test(raw)
        ? Number(raw)
        : 0;
  if (num > 0) return `AN-${year}-${String(num).padStart(6, '0')}`;
  return raw || '—';
}

/** Ids of originals cancelled by a void entry. */
export function voidedAccountEntryIds(entries: AccountEntry[]): Set<string> {
  const ids = new Set<string>();
  for (const entry of entries) {
    if (entry.entryType === 'void' && entry.originalEntryId) {
      ids.add(entry.originalEntryId);
    }
  }
  return ids;
}

export interface AccountSummary {
  income: number;
  expense: number;
  balance: number;
  byCategory: Record<string, number>;
}

/**
 * Totals for one month (YYYY-MM) or all entries when monthKey is empty.
 * Void entries and their originals are both excluded, so a cancelled
 * record contributes exactly zero.
 */
export function summarizeAccounts(entries: AccountEntry[], monthKey = ''): AccountSummary {
  const voided = voidedAccountEntryIds(entries);
  const summary: AccountSummary = { income: 0, expense: 0, balance: 0, byCategory: {} };
  for (const entry of entries) {
    if (entry.entryType === 'void' || voided.has(entry.id)) continue;
    if (monthKey && !entry.dateKey.startsWith(monthKey)) continue;
    const amount = Math.max(0, Math.round(Number(entry.amount) || 0));
    if (entry.kind === 'income') summary.income += amount;
    else summary.expense += amount;
    summary.byCategory[entry.category] =
      (summary.byCategory[entry.category] || 0) + amount;
  }
  summary.balance = summary.income - summary.expense;
  return summary;
}

export function sortAccountEntries(entries: AccountEntry[]): AccountEntry[] {
  const millis = (e: AccountEntry) => {
    const ts = e.createdAt as { toMillis?: () => number } | null | undefined;
    return typeof ts?.toMillis === 'function' ? ts.toMillis() : 0;
  };
  return [...entries].sort((a, b) => {
    const byDate = (b.dateKey || '').localeCompare(a.dateKey || '');
    return byDate !== 0 ? byDate : millis(b) - millis(a);
  });
}
