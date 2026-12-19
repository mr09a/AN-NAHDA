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
