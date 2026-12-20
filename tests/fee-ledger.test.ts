import { describe, expect, test } from 'bun:test';
import { collectAmountAfterWaiver, summarizeFeeLedger } from '../src/lib/feeLedger';

const entry = (paidAmount: number, extra: Record<string, unknown> = {}) => ({
  entryType: 'payment' as const,
  expectedAmount: 1200,
  paidAmount,
  waiverAmount: 0,
  createdAt: null,
  ...extra,
});

describe('fee ledger', () => {
  test('partial payment leaves a due', () => {
    const s = summarizeFeeLedger([entry(500)], 1200);
    expect(s.dueAmount).toBe(700);
    expect(s.status).toBe('partial');
  });

  test('overpayment becomes advance/carry-forward', () => {
    const s = summarizeFeeLedger([entry(1500)], 1200);
    expect(s.dueAmount).toBe(0);
    expect(s.advanceAmount).toBe(300);
    expect(s.status).toBe('paid');
  });

  test('void/refund negative entries cancel cash without deleting history', () => {
    const s = summarizeFeeLedger([
      entry(1200),
      entry(-1200, { entryType: 'void' }),
      entry(700),
      entry(-200, { entryType: 'refund' }),
    ], 1200);
    expect(s.paidAmount).toBe(500);
    expect(s.dueAmount).toBe(700);
  });

  test('waiver settles due separately from cash', () => {
    const s = summarizeFeeLedger([
      entry(900),
      entry(0, { entryType: 'waiver', waiverAmount: 300 }),
    ], 1200);
    expect(s.paidAmount).toBe(900);
    expect(s.waiverAmount).toBe(300);
    expect(s.dueAmount).toBe(0);
  });

  test('fee 1000, waiver 200, paid 800 -> due 0, collected 800, waiver separate 200', () => {
    const s = summarizeFeeLedger([
      entry(800, { expectedAmount: 1000, waiverAmount: 200 }),
    ], 1000);
    expect(s.expectedAmount).toBe(1000);
    expect(s.paidAmount).toBe(800); // মোট আদায় = প্রকৃত নগদ
    expect(s.waiverAmount).toBe(200); // ছাড় আলাদা, আদায় নয়
    expect(s.dueAmount).toBe(0); // 1000 - 200 - 800
    expect(s.advanceAmount).toBe(0);
    expect(s.status).toBe('paid');
    // Giving the waiver reduces cash to collect; it never adds on top.
    expect(collectAmountAfterWaiver(1000, 200)).toBe(800);
  });

  test('waiver larger than the fee never creates negative due or cash advance', () => {
    const s = summarizeFeeLedger([
      entry(0, { expectedAmount: 1000, waiverAmount: 1500 }),
    ], 1000);
    expect(s.dueAmount).toBe(0);
    expect(s.advanceAmount).toBe(0);
    expect(s.paidAmount).toBe(0);
    expect(collectAmountAfterWaiver(1000, 1500)).toBe(0);
  });

  test('old entry with waiver added on top of full cash reads as advance cash only', () => {
    // Legacy mistake: fee 1000, cash 1000 collected AND waiver 200 recorded.
    // Reading it back: due 0, cash collected 1000, advance 200, waiver 200.
    const s = summarizeFeeLedger([
      entry(1000, { expectedAmount: 1000, waiverAmount: 200 }),
    ], 1000);
    expect(s.dueAmount).toBe(0);
    expect(s.paidAmount).toBe(1000);
    expect(s.waiverAmount).toBe(200);
    expect(s.advanceAmount).toBe(200);
  });

  test('historical snapshot wins over a later fee-rate change', () => {
    const s = summarizeFeeLedger([entry(1000)], 2000);
    expect(s.expectedAmount).toBe(1200);
    expect(s.dueAmount).toBe(200);
  });
});

import {
  cappedWaiverAmount,
  latestFeeEntry,
  parseFeeAmountInput,
  validateFeeReversal,
} from '../src/lib/feeLedger';

describe('reversal guard (void/refund/waiver caps)', () => {
  const period = (rows: Array<Record<string, unknown>>) =>
    rows.map((r, i) => ({
      id: `e${i}`,
      entryType: 'payment' as const,
      expectedAmount: 1000,
      paidAmount: 0,
      waiverAmount: 0,
      createdAt: null,
      ...r,
    }));

  test('Bengali digits parse: ৫০০ -> 500, commas and ৳ tolerated', () => {
    expect(parseFeeAmountInput('৫০০')).toBe(500);
    expect(parseFeeAmountInput('১,০০০')).toBe(1000);
    expect(parseFeeAmountInput('৳ ২৫০')).toBe(250);
    expect(parseFeeAmountInput('')).toBe(0);
    expect(parseFeeAmountInput('abc')).toBe(0);
    expect(parseFeeAmountInput('-৫০')).toBe(0);
  });

  test('refund cannot exceed the original payment, even repeated', () => {
    const original = { id: 'e0', paidAmount: 1000, expectedAmount: 1000 };
    const entries = period([
      { id: 'e0', paidAmount: 1000 },
      { id: 'e1', entryType: 'refund', paidAmount: -400, originalPaymentId: 'e0' },
    ]);
    // Already refunded 400 of 1000 -> at most 600 more.
    expect(validateFeeReversal({ kind: 'refund', amount: 600, original, periodEntries: entries }).ok).toBe(true);
    const tooMuch = validateFeeReversal({ kind: 'refund', amount: 601, original, periodEntries: entries });
    expect(tooMuch.ok).toBe(false);
    expect(tooMuch.cap).toBe(600);
    // Fully reversed -> nothing more, void included.
    const done = period([
      { id: 'e0', paidAmount: 1000 },
      { id: 'e1', entryType: 'void', paidAmount: -1000, originalPaymentId: 'e0' },
    ]);
    expect(validateFeeReversal({ kind: 'void', amount: 1, original, periodEntries: done }).ok).toBe(false);
  });

  test('waiver reversal cannot exceed the remaining due', () => {
    const original = { id: 'e0', paidAmount: 800, expectedAmount: 1000 };
    const entries = period([{ id: 'e0', paidAmount: 800 }]);
    expect(validateFeeReversal({ kind: 'waiver', amount: 200, original, periodEntries: entries }).ok).toBe(true);
    const tooMuch = validateFeeReversal({ kind: 'waiver', amount: 201, original, periodEntries: entries });
    expect(tooMuch.ok).toBe(false);
    expect(tooMuch.cap).toBe(200);
    // Fully paid: no waiver room left.
    const paidFull = period([{ id: 'e0', paidAmount: 1000 }]);
    expect(
      validateFeeReversal({
        kind: 'waiver',
        amount: 100,
        original: { id: 'e0', paidAmount: 1000, expectedAmount: 1000 },
        periodEntries: paidFull,
      }).ok
    ).toBe(false);
  });

  test('zero amount never saves', () => {
    const original = { id: 'e0', paidAmount: 1000, expectedAmount: 1000 };
    const entries = period([{ id: 'e0', paidAmount: 1000 }]);
    for (const kind of ['void', 'refund', 'waiver'] as const) {
      expect(validateFeeReversal({ kind, amount: 0, original, periodEntries: entries }).ok).toBe(false);
    }
  });

  test('displayed total waiver is capped at the fee', () => {
    expect(cappedWaiverAmount(1500, 1000)).toBe(1000);
    expect(cappedWaiverAmount(200, 1000)).toBe(200);
    expect(cappedWaiverAmount(-50, 1000)).toBe(0);
  });

  test('latest entry is by time/receipt number, not array order', () => {
    const rows = [
      { id: 'new', receiptNumber: 9, dateKey: '2026-12-10', createdAt: { toMillis: () => 3000 } },
      { id: 'old', receiptNumber: 3, dateKey: '2026-12-01', createdAt: { toMillis: () => 1000 } },
      { id: 'mid', receiptNumber: 5, dateKey: '2026-12-05', createdAt: { toMillis: () => 2000 } },
    ] as never[];
    expect((latestFeeEntry(rows) as { id: string }).id).toBe('new');
    expect(latestFeeEntry([])).toBeNull();
  });
});
