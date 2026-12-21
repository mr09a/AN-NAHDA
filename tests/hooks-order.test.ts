import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

// Regression: StudentModal had a useMemo after `if (!isOpen) return null;`,
// so opening the student form changed the hook count and crashed the page
// with React error #310. Every top-level hook must run before that return.
describe('student modal hooks order', () => {
  test('no top-level hook sits after the isOpen early return', () => {
    const source = readFileSync(
      new URL('../src/components/StudentModal.tsx', import.meta.url),
      'utf8'
    );
    const lines = source.split('\n');
    const earlyReturn = lines.findIndex((line) =>
      /^  if \(!isOpen\) return null;/.test(line)
    );
    expect(earlyReturn).toBeGreaterThan(-1);
    const hookPattern =
      /^  (const|let|var)\b.*\buse(State|Effect|Memo|Ref|Callback|Context|Reducer|LayoutEffect)\s*\(|^  use(State|Effect|Memo|Ref|Callback|Context|Reducer|LayoutEffect)\s*\(/;
    const hooksAfterReturn = lines
      .map((line, index) => ({ line, index }))
      .filter(({ line, index }) => index > earlyReturn && hookPattern.test(line));
    expect(hooksAfterReturn).toEqual([]);
  });
});
