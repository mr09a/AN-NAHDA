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
