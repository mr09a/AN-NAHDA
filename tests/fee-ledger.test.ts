import { describe, expect, test } from 'bun:test';
import {
  filterPaymentsForAcademicYear,
  paymentAcademicYear,
  summarizeFeeLedger,
} from '../src/lib/feeLedger';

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

  test('academic year filter isolates prior-year payments cleanly', () => {
    const p2026Monthly = { periodKey: '2026-11', dateKey: '2026-11-10' };
    const p2026Exam = { periodKey: 'annual-2026', dateKey: '2026-12-01' };
    const p2027Session = { periodKey: 'session-2027', dateKey: '2027-01-05' };
    expect(paymentAcademicYear(p2026Monthly)).toBe('2026');
    expect(paymentAcademicYear(p2026Exam)).toBe('2026');
    expect(paymentAcademicYear(p2027Session)).toBe('2027');

    const rows2027 = filterPaymentsForAcademicYear(
      [p2026Monthly, p2026Exam, p2027Session],
      '2027'
    );
    expect(rows2027).toEqual([p2027Session]);
  });
});
