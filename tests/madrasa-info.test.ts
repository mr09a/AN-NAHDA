import { describe, expect, test } from 'bun:test';
import { MADRASA_FEATURES, POSTER_FEE_STRUCTURE } from '../src/lib/madrasaInfo';
import { getClassFeeRates } from '../src/lib/i18n';
import type { AcademicClass } from '../src/types/madrasa';

const cls = (extra: Partial<AcademicClass>): AcademicClass =>
  ({ id: 'class-5', level: 'ebtedayee', ...extra }) as AcademicClass;

describe('poster fee structure', () => {
  test('has all 12 classes with poster rates', () => {
    expect(POSTER_FEE_STRUCTURE).toHaveLength(12);
    expect(POSTER_FEE_STRUCTURE[0]).toMatchObject({
      classId: 'play',
      admissionFee: 600,
      sessionFee: 500,
      developmentFee: 500,
      monthlyFee: 600,
    });
    expect(POSTER_FEE_STRUCTURE[11]).toMatchObject({
      classId: 'class-10',
      admissionFee: 1000,
      sessionFee: 500,
      developmentFee: 500,
      monthlyFee: 1000,
    });
  });

  test('features list has 15 items', () => {
    expect(MADRASA_FEATURES).toHaveLength(15);
  });

  test('poster rates win over old seeded defaults', () => {
    const rates = getClassFeeRates(
      cls({ monthlyFee: 800, admissionFee: 2200, examFee: 500 })
    );
    expect(rates).toEqual({
      monthlyFee: 800,
      admissionFee: 800,
      sessionFee: 500,
      developmentFee: 500,
      examFee: 500,
    });
  });

  test('admin-saved rates win once session/development fees are stored', () => {
    const rates = getClassFeeRates(
      cls({
        monthlyFee: 900,
        admissionFee: 900,
        sessionFee: 600,
        developmentFee: 600,
        examFee: 550,
      })
    );
    expect(rates).toEqual({
      monthlyFee: 900,
      admissionFee: 900,
      sessionFee: 600,
      developmentFee: 600,
      examFee: 550,
    });
  });
});
