import { describe, expect, test } from 'bun:test';
import { formatMegabytes } from '../src/lib/notificationsAndStorage';

describe('device storage meter', () => {
  test('formats bytes as MB for the notification area', () => {
    expect(formatMegabytes(0)).toBe('0.00 MB');
    expect(formatMegabytes(5 * 1024 * 1024)).toBe('5.00 MB');
    expect(formatMegabytes(1536 * 1024)).toBe('1.50 MB');
    expect(formatMegabytes(250 * 1024 * 1024)).toBe('250 MB');
  });
});
