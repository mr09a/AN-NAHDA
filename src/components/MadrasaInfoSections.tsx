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
      {/* Mobile card layout: all fees visible at once with zero horizontal clipping */}
      <div className="md:hidden divide-y divide-slate-100">
        {rows.map(({ posterRow, rates }) => (
          <div key={posterRow.classId} className="p-3.5 space-y-2">
            <p className="text-sm font-bold text-[#092C44]">
              {lang === 'bn' ? posterRow.nameBn : posterRow.nameEn}
            </p>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0">
                <span className="text-slate-500 truncate">{lang === 'bn' ? 'ভর্তি ফি' : 'Admission'}</span>
                <span className="font-mono-tabular font-semibold text-slate-800 shrink-0">{money(rates.admissionFee)}</span>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0">
                <span className="text-slate-500 truncate">{lang === 'bn' ? 'সেশন ফি' : 'Session'}</span>
                <span className="font-mono-tabular font-semibold text-slate-800 shrink-0">{money(rates.sessionFee)}</span>
              </div>
              <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0">
                <span className="text-slate-500 truncate">{lang === 'bn' ? 'উন্নয়ন ফি' : 'Development'}</span>
                <span className="font-mono-tabular font-semibold text-slate-800 shrink-0">{money(rates.developmentFee)}</span>
              </div>
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-2.5 py-1.5 flex items-center justify-between gap-2 min-w-0">
                <span className="text-[#0F5A38] font-medium truncate">{lang === 'bn' ? 'মাসিক বেতন' : 'Monthly'}</span>
                <span className="font-mono-tabular font-bold text-[#092C44] shrink-0">{money(rates.monthlyFee)}</span>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop table layout */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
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

/**
 * Public Admission & Office Information section (#38).
 * Intentionally avoids fabricating admission dates or contact phone numbers —
 * office staff verify live dates and contact channels directly.
 */
export function PublicAdmissionInfoSection({ lang }: { lang: LangMode }) {
  const bn = lang === 'bn';
  const cards = [
    {
      title: bn ? 'ভর্তির প্রয়োজনীয় কাগজপত্র' : 'Required Admission Documents',
      items: bn
        ? [
            'শিক্ষার্থীর জন্ম নিবন্ধন সনদের ফটোকপি',
            'পিতা ও মাতার জাতীয় পরিচয়পত্রের ফটোকপি',
            'শিক্ষার্থীর ২ কপি পাসপোর্ট সাইজের ছবি',
            'পূর্ববর্তী প্রতিষ্ঠানের ছাড়পত্র (প্রযোজ্য ক্ষেত্রে)',
          ]
        : [
            'Copy of student birth registration certificate',
            'Copies of father and mother NID cards',
            '2 passport-size photographs of the student',
            'Previous school transfer certificate (if applicable)',
          ],
    },
    {
      title: bn ? 'ভর্তি প্রক্রিয়া' : 'Admission Process',
      items: bn
        ? [
            'অফিস চলাকালীন মাদ্রাসা থেকে ভর্তি ফরম সংগ্রহ করুন',
            'প্রয়োজনীয় কাগজপত্রসহ ফরমটি জমা দিন',
            'শ্রেণি যাচাই ও নির্ধারিত ফি পরিশোধের মাধ্যমে ভর্তি সম্পন্ন করুন',
            'ভর্তির রসিদ ও শিক্ষার্থী আইডি সংগ্রহ করুন',
          ]
        : [
            'Collect the admission form from the madrasa office',
            'Submit the completed form with required documents',
            'Complete class placement and applicable fee payment',
            'Collect the official receipt and student ID',
          ],
    },
    {
      title: bn ? 'ভর্তির সময়সূচি ও যোগাযোগ' : 'Schedule & Contact',
      items: bn
        ? [
            'চলতি সেশনের ভর্তির শেষ তারিখ ও সাক্ষাৎকারের সময় অফিস থেকে নিশ্চিত করা হয়',
            'নতুন নোটিশ ও ছুটির তালিকা “নোটিশ” মেনুতে প্রকাশ করা হয়',
            'সঠিক মোবাইল নম্বর ও ঠিকানার জন্য সরাসরি মাদ্রাসা অফিসে যোগাযোগ করুন',
          ]
        : [
            'Exact admission deadlines and interview schedules are confirmed by the office',
            'Official announcements and holiday lists are published under Notices',
            'Please contact the madrasa office directly for verified phone and address details',
          ],
    },
  ];

  return (
    <section className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
      <div className="border-b border-slate-200 pb-3">
        <h3 className="font-display text-base font-bold text-[#092C44]">
          {bn ? 'ভর্তি তথ্য ও নির্দেশিকা' : 'Admission Information & Guidelines'}
        </h3>
        <p className="text-xs text-slate-500 mt-1">
          {bn
            ? 'নতুন ও পুরোনো অভিভাবকদের জন্য সাধারণ ভর্তি নিয়মাবলি (কোনো চূড়ান্ত তারিখ বা ফোন নম্বরের জন্য সরাসরি অফিসের সাথে যোগাযোগ করুন)।'
            : 'General admission guide for parents (confirm live dates and phone details directly with the office).'}
        </p>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {cards.map((card) => (
          <div
            key={card.title}
            className="bg-[#F6F8FA] border border-slate-200 rounded-xl p-4 space-y-2"
          >
            <h4 className="text-sm font-bold text-[#092C44]">{card.title}</h4>
            <ul className="space-y-1.5 text-xs text-slate-700 leading-relaxed list-disc list-inside">
              {card.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}

