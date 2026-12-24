import { describe, expect, test } from 'bun:test';
import {
  decryptBackupText,
  encryptBackupText,
  isEncryptedBackupText,
} from '../src/lib/backupCrypto';
import {
  buildVerificationPayload,
  parseVerificationCode,
} from '../src/lib/v2/qrVerify';
import { trashDaysLeft } from '../src/lib/trash';

describe('password backup', () => {
  test('encrypt/decrypt roundtrip, wrong password fails, plain untouched', async () => {
    const plain = JSON.stringify({ students: [{ id: 'student-secret-991' }] });
    const locked = await encryptBackupText(plain, 'secret123');
    expect(isEncryptedBackupText(locked)).toBe(true);
    expect(locked).not.toContain('student-secret-991');
    expect(await decryptBackupText(locked, 'secret123')).toBe(plain);
    await expect(decryptBackupText(locked, 'wrong-pass')).rejects.toThrow();
    expect(isEncryptedBackupText(plain)).toBe(false);
    expect(await decryptBackupText(plain, '')).toBe(plain);
  });
});

describe('qr verify', () => {
  test('payload is verify URL without phone/personal data', () => {
    const url = buildVerificationPayload({
      kind: 'marksheet',
      madrasaName: 'AN-NAHDA',
      academicYear: '2026',
      student: {
        id: 'stu1', admissionNo: 'A1', classRoll: 2,
        nameEn: 'Test', nameBn: 'টেস্ট', classId: 'class6',
      },
      className: 'Class 6',
    });
    expect(url).toContain('#/verify?');
    expect(url).toContain('ANH-MS-2026-');
    const code = new URLSearchParams(url.split('?')[1]).get('code') || '';
    expect(parseVerificationCode(code)?.kind).toBe('marksheet');
    expect(parseVerificationCode('ANH-XX-2026-ABC123')).toBeNull();
    expect(parseVerificationCode('garbage')).toBeNull();
  });
});

describe('trash', () => {
  test('30 day window', () => {
    const now = Date.now();
    expect(trashDaysLeft(new Date(now).toISOString(), now)).toBe(30);
    expect(trashDaysLeft(new Date(now - 10 * 86400000).toISOString(), now)).toBe(20);
    expect(trashDaysLeft(new Date(now - 40 * 86400000).toISOString(), now)).toBe(0);
    expect(trashDaysLeft(null, now)).toBeNull();
  });
});
