import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFullWorkspaceBackup } from '../src/lib/workspace/backupExport';

const read = (rel: string) => readFileSync(join(process.cwd(), rel), 'utf8');

describe('fee receipt counter & rules contract alignment', () => {
  test('feesAndCsv.ts matches firestore.rules counter, pay_ idempotency, updatedAt, and error rethrow', () => {
    const src = read('src/lib/workspace/feesAndCsv.ts');
    expect(src).toContain("const paymentId = `pay_${cleanKey}`;");
    expect(src).toContain("const id = `pay_${idempotencyKey}`;");
    expect(src).toContain('nextReceiptNumber: 1,');
    expect(src).toContain('nextReceiptNumber: receiptNumber,');
    expect(src).toContain('updatedByUid: currentUid,');
    expect(src).toContain('updatedAt: serverTimestamp(),');
    expect(src).not.toContain('nextNumber: nextNum + 1');
    expect(src).not.toContain('fee_${cleanKey}');
    expect(src).not.toContain('return id;\n  }\n}');
    expect(src).toContain('handleFirestoreError(err, OperationType.WRITE, path);\n    throw err;');
  });

  test('feeDiscountRequests.ts matches firestore.rules counter and pay_ prefix contract', () => {
    const src = read('src/lib/workspace/feeDiscountRequests.ts');
    expect(src).toContain("const paymentId = `pay_${idempotencyKey}`;");
    expect(src).toContain('nextReceiptNumber: 1,');
    expect(src).toContain('nextReceiptNumber: nextReceiptNumber + 1,');
    expect(src).toContain('updatedByUid: reviewerUid,');
    expect(src).toContain('updatedAt: serverTimestamp(),');
  });
});

describe('backup parse & round-trip integrity', () => {
  test('round-trips valid v2 backup and strips accidental credential keys', () => {
    const sample = {
      schemaVersion: 2,
      exportedAt: '2026-12-30T10:00:00.000Z',
      workspaceId: 'ws-demo',
      workspace: { madrasaNameBn: 'আন-নাহদা', staffPin: '9999' },
      classes: [{ id: 'c1', nameBn: 'নূরানি' }],
      docTypes: [],
      members: [{ uid: 'u1', role: 'admin', password: 'secret' }],
      guardians: [{ id: 'g1', name: 'করিম' }],
      guardianLinks: [],
      students: [{ id: 's1', nameBn: 'আব্দুল্লাহ', classId: 'c1', classRoll: 1 }],
      examSubjects: [],
      examResults: [],
      feePayments: [{ id: 'pay_1', paidAmount: 500 }],
      routines: [],
      holidays: [],
      notices: [],
      dailyLogs: [],
    };
    const parsed = parseFullWorkspaceBackup(JSON.stringify(sample));
    expect(parsed.schemaVersion).toBe(2);
    expect(parsed.classes.length).toBe(1);
    expect(parsed.students.length).toBe(1);
    expect(parsed.feePayments.length).toBe(1);
    expect('staffPin' in parsed.workspace).toBe(false);
    expect('password' in parsed.members[0]).toBe(false);
  });

  test('rejects invalid JSON and missing core arrays', () => {
    expect(() => parseFullWorkspaceBackup('{broken')).toThrow();
    expect(() => parseFullWorkspaceBackup('[]')).toThrow();
    expect(() => parseFullWorkspaceBackup(JSON.stringify({ workspace: {} }))).toThrow();
  });
});

describe('bounded listeners, indexes & Bengali error recovery', () => {
  test('every workspace onSnapshot listener uses an explicit limit()', () => {
    for (const file of [
      'src/lib/workspace/teacherPanel.ts',
      'src/lib/workspace/feeDiscountRequests.ts',
      'src/lib/workspace/teacherComplaints.ts',
      'src/lib/workspace/classChangeRequests.ts',
    ]) {
      const src = read(file);
      expect(src).toContain('onSnapshot(');
      expect(src).toContain('limit(');
    }
  });

  test('firestore.indexes.json parses cleanly without duplicate composite indexes', () => {
    const raw = JSON.parse(read('firestore.indexes.json')) as {
      indexes: Array<{ collectionGroup: string; fields: Array<{ fieldPath: string; order: string }> }>;
    };
    expect(Array.isArray(raw.indexes)).toBe(true);
    const seen = new Set<string>();
    for (const ix of raw.indexes) {
      const key = `${ix.collectionGroup}:${ix.fields.map((f) => `${f.fieldPath}=${f.order}`).join(',')}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  test('ErrorBoundary maps quota, offline, chunk, and permission errors into plain Bengali', () => {
    const src = read('src/components/ErrorBoundary.tsx');
    expect(src).toContain('quota');
    expect(src).toContain('offline');
    expect(src).toContain('chunk');
    expect(src).toContain('permission');
    expect(src).toContain('অ্যাডমিনের সাথে যোগাযোগ করুন');
  });
});

describe('code-side security hygiene guards', () => {
  test('firestore.rules contains no open allow-true rules', () => {
    const rules = read('firestore.rules');
    expect(rules).not.toMatch(/allow\s+(read|write|get|list|create|update|delete)\s*:\s*if\s+true\b/);
  });

  test('index.html enforces strict-origin-when-cross-origin referrer policy', () => {
    const html = read('index.html');
    expect(html).toContain('name="referrer" content="strict-origin-when-cross-origin"');
  });

  test('GitHub Actions workflows pass repo expressions via env rather than shell interpolation', () => {
    const pages = read('.github/workflows/deploy-pages.yml');
    const apk = read('.github/workflows/build-apk.yml');
    expect(pages).toContain('REPO_NAME: ${{ github.event.repository.name }}');
    expect(pages).not.toContain('VITE_BASE_PATH="/${{');
    expect(apk).toContain('REPO_FULL: ${{ github.repository }}');
    expect(apk).not.toContain('VITE_GITHUB_REPO="${{');
  });

  test('printDocument.ts sanitizes cloned DOM and escapes interpolated metadata', () => {
    const src = read('src/lib/printDocument.ts');
    expect(src).toContain('stripUnsafeDomNodes(clone)');
    expect(src).toContain('sanitizeStylesheetUrl(');
    expect(src).toContain('escapeHtml(');
  });
});
