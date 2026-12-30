import { Lock, MoonStar } from 'lucide-react';
import { getSolarAmbience, type MadrasaAmbiencePrefs } from '../lib/solarTheme';
import type { LangMode } from '../types/madrasa';

interface MadrasaAppearanceCardProps {
  prefs: MadrasaAmbiencePrefs;
  onChange: (next: MadrasaAmbiencePrefs) => void;
  lang: LangMode;
}

export function MadrasaAppearanceCard({
  lang,
}: MadrasaAppearanceCardProps) {
  const solar = getSolarAmbience(new Date(), lang);
  const bn = lang === 'bn';

  return (
    <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-[#092C44]/5 text-[#092C44] shrink-0">
            <MoonStar className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900">
              {bn
                ? 'মাদ্রাসা আবহ ও দোয়ার বোর্ড (স্থায়ীভাবে নির্ধারিত)'
                : 'Madrasa Design & Dua Board (Locked)'}
            </h2>
            <p className="text-xs text-slate-500">
              {bn
                ? 'ড্যাশবোর্ডের ডিজাইন ও দোয়ার বোর্ড স্থায়ীভাবে ফিক্স করা হয়েছে — কেউ এটি পরিবর্তন বা বন্ধ করতে পারবেন না।'
                : 'The dashboard layout, backdrop, and Dua/Wisdom board are permanently locked and cannot be changed.'}
            </p>
          </div>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-lg bg-[#092C44] text-white px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0">
          <Lock className="w-3.5 h-3.5 text-[#E5A913]" />
          <span>{bn ? 'লক করা আছে' : 'Locked'}</span>
        </span>
      </div>

      {/* Current hour poetic & Arabic preview */}
      <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="text-xs text-slate-700">
          <span className="font-semibold text-[#092C44]">
            {bn ? solar.labelBn : solar.labelEn}
          </span>
          <span className="mx-1.5 text-slate-400" aria-hidden="true">
            ·
          </span>
          <span>{bn ? solar.lightLevelBn : solar.lightLevelEn}</span>
        </div>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
          <span dir="rtl" lang="ar" className="font-arabic text-sm font-bold text-[#0F5A38]">
            {solar.watchAr}
          </span>
          <span className="text-slate-400" aria-hidden="true">
            ·
          </span>
          <span dir="rtl" lang="ar" className="font-arabic text-sm font-bold text-[#092C44]">
            {solar.greetingAr}
          </span>
          <span className="text-slate-500">
            ({bn ? solar.greetingBn : solar.greetingEn})
          </span>
        </div>
      </div>

      <div className="rounded-xl border border-[#136F46]/25 bg-emerald-50/60 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-700">
        <Lock className="w-4 h-4 text-[#136F46] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-semibold text-[#092C44]">
            {bn
              ? 'ড্যাশবোর্ডের ডিজাইন ও দোয়া বোর্ড স্থায়ীভাবে নির্ধারিত — পরিবর্তন করা যাবে না।'
              : 'Dashboard design and Dua board are permanently fixed — changes are disabled.'}
          </p>
          <p className="text-slate-600 leading-relaxed">
            {bn
              ? 'বিসমিল্লাহ ও কুরআন-সুন্নাহর সুবচন বোর্ড সবসময় ড্যাশবোর্ডের শীর্ষে প্রদর্শিত থাকবে এবং প্রিন্ট পেজ সবসময় পরিষ্কার সাদা থাকবে।'
              : 'The Bismillah and Quran/Sunnah wisdom board stays permanently at the top of the dashboard, while printed pages remain crisp white.'}
          </p>
        </div>
      </div>
    </section>
  );
}
