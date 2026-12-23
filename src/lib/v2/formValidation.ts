import type { LangMode } from '../../types/madrasa';

const BANGLA_DIGITS = '০১২৩৪৫৬৭৮৯';

/** Converts Bangla numerals (০-৯) to ASCII digits (0-9) without altering other characters. */
export function normalizeDigits(value: string): string {
  return String(value ?? '').replace(/[০-৯]/g, (d) => String(BANGLA_DIGITS.indexOf(d)));
}

/** Parses a Bangla/English non-negative integer safely. Returns null when blank or invalid. */
export function parseSafeNonNegativeInt(raw: string): number | null {
  const cleaned = normalizeDigits(raw).replace(/[\s,৳]/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d+$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isSafeInteger(num) && num >= 0 ? num : null;
}

/** Validates Bangladeshi 11-digit mobile numbers (accepts Bangla/English digits, +88 prefix, spaces/dashes). */
export function normalizeBangladeshPhone(raw: string): { valid: boolean; normalized: string; error?: string } {
  const digits = normalizeDigits(raw).replace(/[^\d]/g, '');
  let normalized = digits;
  if (normalized.startsWith('880') && normalized.length === 13) {
    normalized = normalized.slice(2);
  }
  if (!normalized) {
    return { valid: false, normalized: '', error: 'মোবাইল নম্বর লিখুন।' };
  }
  if (!/^01[3-9]\d{8}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error: 'সঠিক ১১ ডিজিটের মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)।',
    };
  }
  return { valid: true, normalized };
}

/** Validates an exam mark against 0..maxMark (Bangla or English numerals allowed). */
export function validateExamMarkInput(
  raw: string,
  maxMark: number,
  lang: LangMode = 'bn'
): { valid: boolean; numeric?: number; absent?: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!trimmed) return { valid: true };
  if (/^(ab|absent|অনু|অনুপস্থিত)$/i.test(trimmed)) {
    return { valid: true, absent: true };
  }
  const normalized = normalizeDigits(trimmed).replace(/,/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(normalized)) {
    return {
      valid: false,
      error:
        lang === 'bn'
          ? 'সঠিক নম্বর লিখুন (শুধু সংখ্যা অথবা Ab)।'
          : 'Enter a valid number (or Ab for absent).',
    };
  }
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) {
    return {
      valid: false,
      error:
        lang === 'bn'
          ? 'নম্বর ০-এর কম হতে পারবে না।'
          : 'Mark cannot be negative.',
    };
  }
  if (maxMark > 0 && num > maxMark) {
    return {
      valid: false,
      error:
        lang === 'bn'
          ? `নম্বর পূর্ণমান (${maxMark})-এর বেশি হতে পারবে না।`
          : `Mark cannot exceed full marks (${maxMark}).`,
    };
  }
  return { valid: true, numeric: num };
}

/** Validates a positive currency/fee amount (Bangla or English digits). */
export function validatePositiveAmount(
  raw: string,
  lang: LangMode = 'bn',
  maxAmount?: number
): { valid: boolean; amount?: number; error?: string } {
  const trimmed = normalizeDigits(raw).replace(/[\s,৳]/g, '').trim();
  if (!trimmed) {
    return {
      valid: false,
      error: lang === 'bn' ? 'টাকার পরিমাণ লিখুন।' : 'Enter an amount.',
    };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      valid: false,
      error:
        lang === 'bn'
          ? 'শুধু সংখ্যায় টাকার পরিমাণ লিখুন।'
          : 'Enter the amount using digits only.',
    };
  }
  const amount = Number(trimmed);
  if (!Number.isFinite(amount) || amount <= 0) {
    return {
      valid: false,
      error:
        lang === 'bn'
          ? 'টাকার পরিমাণ ০-এর বেশি হতে হবে।'
          : 'Amount must be greater than 0.',
    };
  }
  if (typeof maxAmount === 'number' && maxAmount > 0 && amount > maxAmount) {
    return {
      valid: false,
      error:
        lang === 'bn'
          ? `পরিমাণ সর্বোচ্চ ৳${maxAmount} হতে পারবে।`
          : `Amount cannot exceed ৳${maxAmount}.`,
    };
  }
  return { valid: true, amount };
}

/** Smoothly scrolls and focuses the first invalid field inside a form container. */
export function focusFirstInvalidField(container?: HTMLElement | null): void {
  if (typeof document === 'undefined') return;
  const root = container || document;
  const el = root.querySelector<HTMLElement>(
    '[aria-invalid="true"], .input-error, [data-field-error="true"]'
  );
  if (!el) return;
  el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  window.setTimeout(() => {
    try {
      el.focus({ preventScroll: true });
    } catch {
      // ignore non-focusable elements
    }
  }, 150);
}
