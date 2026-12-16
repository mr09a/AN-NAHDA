import type {
  AccountCategory,
  AccountEntry,
  AccountEntryKind,
  LangMode,
  PaymentMethod,
} from '../types/madrasa';

/**
 * Madrasa income & expense (আয়-ব্যয়) helpers. Pure functions only.
 * Donation (দান) and zakat (যাকাত) are separate income heads so their
 * totals never mix with general income. Void entries cancel their
 * original in every total; originals stay visible for audit.
 */

export const ACCOUNT_CATEGORIES: Array<{
  key: AccountCategory;
  kind: AccountEntryKind;
  bn: string;
  en: string;
}> = [
  { key: 'donation', kind: 'income', bn: 'দান', en: 'Donation' },
  { key: 'zakat', kind: 'income', bn: 'যাকাত', en: 'Zakat' },
  { key: 'other_income', kind: 'income', bn: 'অন্য আয়', en: 'Other income' },
  { key: 'salary', kind: 'expense', bn: 'বেতন-ভাতা', en: 'Salary & allowance' },
  { key: 'utilities', kind: 'expense', bn: 'বিদ্যুৎ, পানি ও গ্যাস', en: 'Utilities' },
  { key: 'food', kind: 'expense', bn: 'খাবার ও বাজার', en: 'Food & groceries' },
  { key: 'maintenance', kind: 'expense', bn: 'মেরামত ও রক্ষণাবেক্ষণ', en: 'Maintenance' },
  { key: 'books', kind: 'expense', bn: 'বই ও শিক্ষা উপকরণ', en: 'Books & materials' },
  { key: 'other_expense', kind: 'expense', bn: 'অন্য ব্যয়', en: 'Other expense' },
];

export function accountCategoryLabel(category: AccountCategory, lang: LangMode): string {
  const meta = ACCOUNT_CATEGORIES.find((c) => c.key === category);
  return meta ? (lang === 'bn' ? meta.bn : meta.en) : category;
}

export function accountCategoriesFor(kind: AccountEntryKind) {
  return ACCOUNT_CATEGORIES.filter((c) => c.kind === kind);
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
