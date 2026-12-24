import { describe, expect, it } from 'bun:test';
import {
  BISMILLAH_AR,
  getSolarAmbience,
  getWisdomQuoteForHour,
  getWisdomQuoteIndexForHour,
  MADRASA_WISDOM_QUOTES,
  WISDOM_CATEGORIES,
} from '../src/lib/solarTheme';

describe('Madrasa wisdom catalog (108 verified entries)', () => {
  it('contains more than 100 unique entries with complete Arabic, Bengali, English, and references', () => {
    expect(MADRASA_WISDOM_QUOTES.length).toBeGreaterThanOrEqual(100);
    expect(MADRASA_WISDOM_QUOTES.length).toBe(108);
    expect(BISMILLAH_AR.length).toBeGreaterThan(10);

    const ids = new Set<string>();
    const validCategories = new Set(WISDOM_CATEGORIES.map((c) => c.id));
    const draftPattern = /\b(wait|replace|replacing|todo|fixme|placeholder|draft)\b/i;

    for (const q of MADRASA_WISDOM_QUOTES) {
      expect(ids.has(q.id)).toBe(false);
      ids.add(q.id);

      expect(validCategories.has(q.category)).toBe(true);
      expect(q.arabic.trim().length).toBeGreaterThan(4);
      expect(q.bn.trim().length).toBeGreaterThan(4);
      expect(q.en.trim().length).toBeGreaterThan(4);
      expect(q.sourceBn.trim().length).toBeGreaterThan(4);
      expect(q.sourceEn.trim().length).toBeGreaterThan(4);

      // Must contain zero draft or placeholder artifacts
      expect(draftPattern.test(q.en)).toBe(false);
      expect(draftPattern.test(q.bn)).toBe(false);
      expect(draftPattern.test(q.arabic)).toBe(false);
      expect(draftPattern.test(q.sourceBn)).toBe(false);
      expect(draftPattern.test(q.sourceEn)).toBe(false);

      // Valid hourly slots
      expect(q.hours.length).toBeGreaterThan(0);
      for (const h of q.hours) {
        expect(Number.isInteger(h)).toBe(true);
        expect(h).toBeGreaterThanOrEqual(0);
        expect(h).toBeLessThanOrEqual(23);
      }
    }
  });

  it('has distinct Arabic texts across entries and covers every topic category', () => {
    const seenArabic = new Set<string>();
    const duplicates: string[] = [];
    for (const q of MADRASA_WISDOM_QUOTES) {
      const key = q.arabic.replace(/\s+/g, ' ').trim();
      if (seenArabic.has(key)) duplicates.push(`${q.id}: ${key}`);
      seenArabic.add(key);
    }
    expect(duplicates).toEqual([]);

    for (const cat of WISDOM_CATEGORIES) {
      if (cat.id === 'all') continue;
      const count = MADRASA_WISDOM_QUOTES.filter((q) => q.category === cat.id).length;
      expect(count).toBeGreaterThanOrEqual(10);
    }
  });

  it('resolves valid wisdom quotes and complete Arabic/Bengali solar metadata for all 24 hours', () => {
    for (let h = 0; h < 24; h++) {
      const idx = getWisdomQuoteIndexForHour(h);
      expect(idx).toBeGreaterThanOrEqual(0);
      expect(idx).toBeLessThan(MADRASA_WISDOM_QUOTES.length);

      const quote = getWisdomQuoteForHour(h);
      expect(quote.arabic.length).toBeGreaterThan(0);
      expect(quote.bn.length).toBeGreaterThan(0);

      const sampleDate = new Date(2026, 11, 24, h, 30, 0);
      const ambience = getSolarAmbience(sampleDate);
      expect(ambience.hour).toBe(h);
      expect(ambience.labelBn.trim().length).toBeGreaterThan(0);
      expect(ambience.lightLevelBn.trim().length).toBeGreaterThan(0);
      expect(ambience.watchAr.trim().length).toBeGreaterThan(0);
      expect(ambience.watchBn.trim().length).toBeGreaterThan(0);
      expect(ambience.greetingAr.trim().length).toBeGreaterThan(0);
      expect(ambience.greetingBn.trim().length).toBeGreaterThan(0);
    }
  });

  it('uses the classic Sahih al-Bukhari bedtime dua at 23:00 (রাত ১১টা)', () => {
    const elevenPm = new Date(2026, 11, 24, 23, 15, 0);
    const ambience = getSolarAmbience(elevenPm);
    expect(ambience.greetingAr).toBe('اللَّهُمَّ بِاسْمِكَ أَمُوتُ وَأَحْيَا');
    expect(ambience.greetingBn).toContain('ঘুমানোর দোয়া');
    expect(ambience.greetingBn).toContain('হে আল্লাহ');
  });
});
