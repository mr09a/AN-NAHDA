import { useMemo } from 'react';
import { Banknote, Sparkles } from 'lucide-react';
import { formatNumber, getClassFeeRates } from '../lib/i18n';
import { MADRASA_FEATURES, POSTER_FEE_STRUCTURE } from '../lib/madrasaInfo';
import type { AcademicClass, LangMode } from '../types/madrasa';

/** Poster features list — shown on the public/overview page. */
export function MadrasaFeaturesSection({ lang }: { lang: LangMode }) {
  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200">
        <h3 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#E5A913]" />
          <span>{lang === 'bn' ? 'আমাদের বৈশিষ্ট্যসমূহ' : 'Our Features'}</span>
        </h3>
      </div>
      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 px-4 sm:px-6 py-4">
        {MADRASA_FEATURES.map((feature) => (
          <li key={feature.bn} className="flex items-start gap-2 text-sm text-slate-800">
            <span className="mt-1.5 w-2 h-2 rounded-full bg-[#136F46] shrink-0" aria-hidden="true" />
            <span>{lang === 'bn' ? feature.bn : feature.en}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * “এক নজরে ফি/বেতন কাঠামো” — poster fee table, visible to everyone.
 * Rates come from getClassFeeRates: poster rates by default, admin-saved
 * rates once the admin edits the structure in the app.
 */
export function PosterFeeStructureSection({
  classes,
  lang,
}: {
  classes: AcademicClass[];
  lang: LangMode;
}) {
  const rows = useMemo(() => {
    const classById = new Map(classes.map((cls) => [cls.id, cls]));
    return POSTER_FEE_STRUCTURE.map((posterRow) => {
      const cls = classById.get(posterRow.classId);
      const rates = getClassFeeRates(cls ?? ({ id: posterRow.classId } as AcademicClass));
      return { posterRow, rates };
    });
  }, [classes]);

  const money = (value: number) =>
    lang === 'bn' ? `${formatNumber(value, 'bn')}/-` : `${value}/-`;

  return (
    <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="px-4 sm:px-6 py-4 border-b border-slate-200">
        <h3 className="font-display text-base font-bold text-[#092C44] flex items-center gap-2">
          <Banknote className="w-4 h-4 text-[#136F46]" />
          <span>
            {lang === 'bn' ? 'এক নজরে ফি/বেতন কাঠামো' : 'Fee Structure at a Glance'}
          </span>
        </h3>
        <p className="text-xs text-slate-500 mt-0.5">
          {lang === 'bn'
            ? 'শ্রেণি অনুযায়ী ভর্তি ফি, সেশন ফি, উন্নয়ন ফি ও মাসিক বেতন'
            : 'Admission, session and development fees and monthly tuition by class'}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm min-w-[520px]">
          <thead>
            <tr className="bg-[#092C44] text-white text-xs font-semibold">
              <th className="py-2.5 pl-4 sm:pl-6 pr-3">{lang === 'bn' ? 'শ্রেণি' : 'Class'}</th>
              <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'ভর্তি ফি' : 'Admission Fee'}</th>
              <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'সেশন ফি' : 'Session Fee'}</th>
              <th className="py-2.5 px-3 text-right">{lang === 'bn' ? 'উন্নয়ন ফি' : 'Development Fee'}</th>
              <th className="py-2.5 pl-3 pr-4 sm:pr-6 text-right">
                {lang === 'bn' ? 'মাসিক বেতন' : 'Monthly Tuition'}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map(({ posterRow, rates }) => (
              <tr key={posterRow.classId} className="hover:bg-slate-50/70">
                <td className="py-2.5 pl-4 sm:pl-6 pr-3 font-semibold text-slate-900">
                  {lang === 'bn' ? posterRow.nameBn : posterRow.nameEn}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-800">
                  {money(rates.admissionFee)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-800">
                  {money(rates.sessionFee)}
                </td>
                <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-800">
                  {money(rates.developmentFee)}
                </td>
                <td className="py-2.5 pl-3 pr-4 sm:pr-6 text-right font-mono-tabular font-bold text-[#092C44]">
                  {money(rates.monthlyFee)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
