import { describe, expect, test } from 'bun:test';
import { FLUSH_INTERVAL_MS, mergeUsageRows, summarizeUsage, usageDateKey, usageDocId, usageRangeStart } from '../src/lib/usageLog';

describe('usage logbook', () => {
  test('date key is Asia/Dhaka calendar day', () => {
    // 2026-12-23T20:00Z is already 2026-12-24 in Dhaka (+6)
    expect(usageDateKey(new Date('2026-12-23T20:00:00Z'))).toBe('2026-12-24');
    expect(usageDateKey(new Date('2026-12-23T10:00:00Z'))).toBe('2026-12-23');
  });

  test('doc id is stable and safe', () => {
    expect(usageDocId('2026-12-23', 'abc123')).toBe('2026-12-23_abc123');
  });

  test('range starts', () => {
    expect(usageRangeStart('today', '2026-12-23')).toBe('2026-12-23');
    expect(usageRangeStart('week', '2026-12-23')).toBe('2026-12-17');
    expect(usageRangeStart('month', '2026-12-23')).toBe('2026-11-24');
  });

  test('summarize sorts biggest user first and computes limit percent', () => {
    const rows = [
      { dateKey: '2026-12-23', uid: 'a', name: 'Admin', role: 'admin', reads: 1000, writes: 50 },
      { dateKey: '2026-12-23', uid: 'b', name: 'Guardian', role: 'guardian', studentName: 'সিয়াম', reads: 20, writes: 2 },
      { dateKey: '2026-12-20', uid: 'b', name: 'Guardian', role: 'guardian', reads: 30, writes: 1 },
      { dateKey: '2026-11-01', uid: 'a', name: 'Admin', role: 'admin', reads: 9999, writes: 9 },
    ];
    const today = summarizeUsage(rows, 'today', '2026-12-23');
    expect(today.users[0].uid).toBe('a');
    expect(today.todayReads).toBe(1020);
    expect(today.todayReadPercent).toBe(2);
    expect(today.warning).toBe(false);
    const week = summarizeUsage(rows, 'week', '2026-12-23');
    expect(week.users.find((u) => u.uid === 'b')?.reads).toBe(50);
    expect(week.users.find((u) => u.uid === 'b')?.studentName).toBe('সিয়াম');
  });

  test('warning at 70% and danger at 90% of free read limit', () => {
    const mk = (reads: number) => [
      { dateKey: '2026-12-23', uid: 'a', name: 'A', role: 'admin', reads, writes: 0 },
    ];
    expect(summarizeUsage(mk(35000), 'today', '2026-12-23').warning).toBe(true);
    expect(summarizeUsage(mk(45000), 'today', '2026-12-23').danger).toBe(true);
  });

  test('live total = server + unsent phone counts, no double count', () => {
    const server=[{dateKey:'2026-12-24',uid:'a',name:'Admin',role:'admin',reads:2908,writes:76}];
    const pending=[{dateKey:'2026-12-24',uid:'a',name:'Admin',role:'admin',reads:10,writes:2}];
    const m=mergeUsageRows(server,pending);
    expect(m[0].reads).toBe(2918); expect(m[0].writes).toBe(78);
    expect(server[0].reads).toBe(2908);
  });

  test('logbook flushes at most once an hour', () => {
    expect(FLUSH_INTERVAL_MS).toBe(60 * 60_000);
  });
});
