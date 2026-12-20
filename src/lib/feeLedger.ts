import type { FeePayment, FeeType, LangMode, PaymentMethod } from '../types/madrasa';

export type CollectFeeKind = 'monthly' | 'exam' | 'admission' | 'session' | 'development';

export function resolveFeeKindFromPayment(
  payment: Pick<FeePayment, 'feeType' | 'periodKey' | 'periodLabelBn'>
): CollectFeeKind {
  if (payment.feeType === 'monthly') return 'monthly';
  if (payment.feeType === 'exam') return 'exam';
  const pk = (payment.periodKey || '').toLowerCase();
  if (pk.startsWith('session-')) return 'session';
  if (pk.startsWith('development-')) return 'development';
  return 'admission';
}

export function collectKindToFirestoreFeeType(kind: CollectFeeKind): FeeType {
  if (kind === 'monthly') return 'monthly';
  if (kind === 'exam') return 'exam';
  return 'admission';
}

export function getFeeHeadLabel(
  kindOrPayment:
    | CollectFeeKind
    | Pick<FeePayment, 'feeType' | 'periodKey' | 'periodLabelBn'>,
  lang: LangMode
): string {
  const kind: CollectFeeKind =
    typeof kindOrPayment === 'string'
      ? kindOrPayment
      : resolveFeeKindFromPayment(kindOrPayment);
  switch (kind) {
    case 'monthly':
      return lang === 'bn' ? 'মাসিক বেতন' : 'Monthly Tuition';
    case 'exam':
      return lang === 'bn' ? 'পরীক্ষা ফি' : 'Exam Fee';
    case 'session':
      return lang === 'bn' ? 'সেশন ফি' : 'Session Fee';
    case 'development':
      return lang === 'bn' ? 'উন্নয়ন ফি' : 'Development Fee';
    default:
      return lang === 'bn' ? 'ভর্তি ফি' : 'Admission Fee';
  }
}

export function getPaymentMethodLabel(
  method: PaymentMethod | undefined,
  lang: LangMode
): string {
  switch (method) {
    case 'bkash':
      return lang === 'bn' ? 'বিকাশ' : 'bKash';
    case 'nagad':
      return lang === 'bn' ? 'নগদ (Nagad)' : 'Nagad';
    case 'bank':
      return lang === 'bn' ? 'ব্যাংক' : 'Bank';
    case 'other':
      return lang === 'bn' ? 'অন্যান্য' : 'Other';
    default:
      return lang === 'bn' ? 'নগদ' : 'Cash';
  }
}

const BN_DIGITS_MAP = '০১২৩৪৫৬৭৮৯';

function normalizeYearDigits(value: string): string {
  return String(value ?? '')
    .replace(/[০-৯]/g, (ch) => String(BN_DIGITS_MAP.indexOf(ch)))
    .replace(/[^0-9]/g, '')
    .slice(0, 4);
}

/**
 * Resolve which academic year a fee payment belongs to.
 * Uses periodKey (e.g. "2026-01", "annual-2026", "session-2027") first,
 * falling back to dateKey year.
 */
export function paymentAcademicYear(
  payment: Pick<FeePayment, 'periodKey' | 'dateKey'>
): string {
  const pk = String(payment.periodKey || '');
  const prefixMatch = pk.match(/^(\d{4})-/);
  if (prefixMatch) return prefixMatch[1];
  const suffixMatch = pk.match(/-(\d{4})$/);
  if (suffixMatch) return suffixMatch[1];
  const anyYear = pk.match(/(20\d{2})/);
  if (anyYear) return anyYear[1];
  const dk = normalizeYearDigits(String(payment.dateKey || '').slice(0, 4));
  return dk || '';
}

/**
 * Filter fee payments to a single academic year so prior-year dues
 * never carry over into a new academic session.
 */
export function filterPaymentsForAcademicYear<T extends Pick<FeePayment, 'periodKey' | 'dateKey'>>(
  payments: T[],
  academicYear?: string
): T[] {
  const cleanYear = normalizeYearDigits(academicYear || '');
  if (!cleanYear) return payments;
  return payments.filter((p) => {
    const py = paymentAcademicYear(p);
    return !py || py === cleanYear;
  });
}

export interface FeeLedgerSummary {
  expectedAmount: number;
  paidAmount: number;
  waiverAmount: number;
  settledAmount: number;
  dueAmount: number;
  advanceAmount: number;
  status: 'paid' | 'partial' | 'due';
}

const amount = (value: unknown) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.round(n) : 0;
};

/**
 * Summarise one student/period from immutable ledger entries.
 * The expected amount is taken from the earliest entry snapshot when one
 * exists, so changing today's class fee rate cannot rewrite an old due.
 * Void/refund entries carry a negative paidAmount; waivers settle dues
 * without pretending cash was received.
 */
export function summarizeFeeLedger(
  entries: Pick<FeePayment, 'entryType' | 'expectedAmount' | 'paidAmount' | 'waiverAmount' | 'createdAt'>[],
  currentExpectedAmount: number,
): FeeLedgerSummary {
  const ordered = [...entries].sort((a, b) => {
    const at = a.createdAt?.toMillis?.() ?? 0;
    const bt = b.createdAt?.toMillis?.() ?? 0;
    return at - bt;
  });
  const snapshot = ordered.find((e) => amount(e.expectedAmount) > 0);
  const expectedAmount = snapshot ? amount(snapshot.expectedAmount) : Math.max(0, amount(currentExpectedAmount));
  const paidAmount = ordered.reduce((sum, e) => sum + amount(e.paidAmount), 0);
  const waiverAmount = ordered.reduce((sum, e) => sum + Math.max(0, amount(e.waiverAmount)), 0);
  // One rule everywhere: due = fee - waiver - cash paid. A waiver is never
  // cash collected, and a waiver larger than the fee can never create a
  // negative due or a cash advance.
  const netPayableAmount = Math.max(0, expectedAmount - waiverAmount);
  const settledAmount = paidAmount + Math.min(waiverAmount, expectedAmount);
  const dueAmount = Math.max(0, netPayableAmount - paidAmount);
  const advanceAmount = Math.max(0, paidAmount - netPayableAmount);
  return {
    expectedAmount,
    paidAmount,
    waiverAmount,
    settledAmount,
    dueAmount,
    advanceAmount,
    status: dueAmount === 0 ? 'paid' : settledAmount > 0 ? 'partial' : 'due',
  };
}

export function feeEntryLabelBn(entryType: FeePayment['entryType']): string {
  switch (entryType) {
    case 'void': return 'বাতিল';
    case 'refund': return 'ফেরত';
    case 'waiver': return 'মওকুফ / ছাড়';
    case 'adjustment': return 'সমন্বয়';
    default: return 'আদায়';
  }
}

/**
 * Cash still to collect after giving a waiver/discount on a due amount:
 * fee 1000, waiver 200 -> collect 800 (never 1000 + 200).
 */
export function collectAmountAfterWaiver(dueAmount: number, waiverAmount: number): number {
  return Math.max(0, amount(dueAmount) - Math.max(0, amount(waiverAmount)));
}

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';

/**
 * Parse a money amount typed by office staff. Bengali digits (৫০০),
 * thousands commas and a ৳ sign are accepted; anything unusable or
 * negative reads as 0 so callers can reject it as "no amount".
 */
export function parseFeeAmountInput(text: string | number | null | undefined): number {
  if (typeof text === 'number') {
    return Number.isFinite(text) ? Math.max(0, Math.round(text)) : 0;
  }
  const latin = (text || '').replace(/[০-৯]/g, (ch) => String(BN_DIGITS.indexOf(ch)));
  const cleaned = latin.replace(/[৳,\s]/g, '');
  if (!/^\d+$/.test(cleaned)) return 0;
  return Math.max(0, parseInt(cleaned, 10) || 0);
}

/** Waiver shown to guardians/office never exceeds the fee itself. */
export function cappedWaiverAmount(waiverAmount: number, expectedAmount: number): number {
  return Math.min(Math.max(0, amount(waiverAmount)), Math.max(0, amount(expectedAmount)));
}

type FeeEntryTime = Pick<FeePayment, 'createdAt' | 'dateKey' | 'receiptNumber'>;

function feeEntryMillis(entry: FeeEntryTime): number {
  const ts = entry.createdAt as { toMillis?: () => number } | null | undefined;
  return typeof ts?.toMillis === 'function' ? ts.toMillis() : 0;
}

/**
 * Newest ledger entry first. Firestore rows arrive in document-id order,
 * so array position says nothing about which receipt is the latest.
 */
export function sortFeeEntriesNewestFirst<T extends FeeEntryTime>(entries: T[]): T[] {
  return [...entries].sort((a, b) => {
    const byTime = feeEntryMillis(b) - feeEntryMillis(a);
    if (byTime !== 0) return byTime;
    const byReceipt = (b.receiptNumber || 0) - (a.receiptNumber || 0);
    if (byReceipt !== 0) return byReceipt;
    return (b.dateKey || '').localeCompare(a.dateKey || '');
  });
}

export function latestFeeEntry<T extends FeeEntryTime>(entries: T[]): T | null {
  return sortFeeEntriesNewestFirst(entries)[0] ?? null;
}

export type FeeReversalKind = 'void' | 'refund' | 'waiver';

export interface FeeReversalCheck {
  ok: boolean;
  amount: number;
  /** Largest amount still allowed for this reversal right now. */
  cap: number;
  reason?: 'zero' | 'exceeds-cap';
}

/**
 * Guard for void/refund/waiver entries against one original payment.
 * Cash reversals can never exceed what that receipt actually took in
 * (counting reversals already recorded against it, so pressing refund
 * twice cannot refund more than was paid), and a waiver can never
 * exceed the period's remaining due. Zero never saves.
 */
export function validateFeeReversal(input: {
  kind: FeeReversalKind;
  amount: number;
  original: Pick<FeePayment, 'id' | 'paidAmount' | 'expectedAmount'>;
  periodEntries: FeePayment[];
}): FeeReversalCheck {
  const requested = Math.max(0, amount(input.amount));
  const summary = summarizeFeeLedger(input.periodEntries, input.original.expectedAmount);
  let cap: number;
  if (input.kind === 'waiver') {
    cap = summary.dueAmount;
  } else {
    const alreadyReversed = input.periodEntries
      .filter(
        (e) =>
          (e.entryType === 'void' || e.entryType === 'refund') &&
          e.originalPaymentId === input.original.id
      )
      .reduce((sum, e) => sum + Math.max(0, -amount(e.paidAmount)), 0);
    const originalRemaining = Math.max(0, amount(input.original.paidAmount) - alreadyReversed);
    // Period cash still held also bounds legacy reversals that carry no
    // originalPaymentId link.
    cap = Math.min(originalRemaining, Math.max(0, summary.paidAmount));
  }
  if (requested <= 0) return { ok: false, amount: requested, cap, reason: 'zero' };
  if (requested > cap) return { ok: false, amount: requested, cap, reason: 'exceeds-cap' };
  return { ok: true, amount: requested, cap };
}
