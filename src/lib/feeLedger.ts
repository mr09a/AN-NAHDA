import type { FeePayment } from '../types/madrasa';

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
  const settledAmount = paidAmount + waiverAmount;
  const dueAmount = Math.max(0, expectedAmount - settledAmount);
  const advanceAmount = Math.max(0, settledAmount - expectedAmount);
  return {
    expectedAmount,
    paidAmount,
    waiverAmount,
    settledAmount,
    dueAmount,
    advanceAmount,
    status: expectedAmount === 0 || settledAmount >= expectedAmount ? 'paid' : settledAmount > 0 ? 'partial' : 'due',
  };
}

export function feeEntryLabelBn(entryType: FeePayment['entryType']): string {
  switch (entryType) {
    case 'void': return 'বাতিল';
    case 'refund': return 'ফেরত';
    case 'waiver': return 'ছাড়';
    case 'adjustment': return 'সংশোধন';
    default: return 'আদায়';
  }
}
