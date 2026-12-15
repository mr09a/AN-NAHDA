import { describe, expect, test } from 'bun:test';
import { summarizeFeeLedger } from '../src/lib/feeLedger';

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

  test('historical snapshot wins over a later fee-rate change', () => {
    const s = summarizeFeeLedger([entry(1000)], 2000);
    expect(s.expectedAmount).toBe(1200);
    expect(s.dueAmount).toBe(200);
  });
});
