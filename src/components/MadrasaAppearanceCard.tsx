import { MoonStar } from 'lucide-react';
import {
  getSolarAmbience,
  type BackdropIntensityMode,
  type MadrasaAmbiencePrefs,
} from '../lib/solarTheme';
import type { LangMode } from '../types/madrasa';

interface MadrasaAppearanceCardProps {
  prefs: MadrasaAmbiencePrefs;
  onChange: (next: MadrasaAmbiencePrefs) => void;
  lang: LangMode;
}

const BACKDROP_MODES: Array<{
  id: BackdropIntensityMode;
  bn: string;
  en: string;
  descBn: string;
  descEn: string;
}> = [
  {
    id: 'auto',
    bn: 'স্বয়ংক্রিয়',
    en: 'Auto',
    descBn: 'দিনে হালকা, রাতে একটু স্পষ্ট',
    descEn: 'Softer by day, clearer at night',
  },
  {
    id: 'subtle',
    bn: 'হালকা',
    en: 'Subtle',
    descBn: 'সবসময় খুবই সূক্ষ্ম জলছাপ',
    descEn: 'Very faint watermark always',
  },
  {
    id: 'vivid',
    bn: 'একটু উজ্জ্বল',
    en: 'Clearer',
    descBn: 'নকশা ও গম্বুজ আরও দৃশ্যমান',
    descEn: 'More visible geometry & skyline',
  },
  {
    id: 'off',
    bn: 'বন্ধ',
    en: 'Off',
    descBn: 'শুধু ২৪ ঘণ্টার আলোর রঙ',
    descEn: 'Color atmosphere only',
  },
];

export function MadrasaAppearanceCard({
  prefs,
  onChange,
  lang,
}: MadrasaAppearanceCardProps) {
  const solar = getSolarAmbience(new Date(), lang);

  return (
    <section className="lg:col-span-12 bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200">
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-lg bg-[#092C44]/5 text-[#092C44] shrink-0">
            <MoonStar className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display text-base font-bold text-slate-900">
              {lang === 'bn'
                ? 'মাদ্রাসা আবহ ও আরবি প্রদর্শন'
                : 'Madrasa Backdrop & Arabic Display'}
            </h2>
            <p className="text-xs text-slate-500">
              {lang === 'bn'
                ? 'এই পছন্দ শুধু আপনার এই ডিভাইসে সংরক্ষিত থাকবে; প্রিন্ট পেজ সবসময় পরিষ্কার সাদা থাকবে।'
                : 'Saved locally on this device only; printed pages always stay crisp white.'}
            </p>
          </div>
        </div>
      </div>

      {/* Current hour poetic & Arabic preview */}
      <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="text-xs text-slate-700">
          <span className="font-semibold text-[#092C44]">
            {lang === 'bn' ? solar.labelBn : solar.labelEn}
          </span>
          <span className="mx-1.5 text-slate-400" aria-hidden="true">
            ·
          </span>
          <span>{lang === 'bn' ? solar.lightLevelBn : solar.lightLevelEn}</span>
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
            ({lang === 'bn' ? solar.greetingBn : solar.greetingEn})
          </span>
        </div>
      </div>

      {/* Backdrop intensity selector */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-slate-700">
          {lang === 'bn'
            ? 'ব্যাকগ্রাউন্ডের নকশা ও মসজিদ সিলুয়েটের উজ্জ্বলতা'
            : 'Background pattern & skyline visibility'}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {BACKDROP_MODES.map((item) => {
            const active = prefs.backdropMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={active}
                onClick={() => onChange({ ...prefs, backdropMode: item.id })}
                className={`min-h-[54px] px-3 py-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#092C44] text-white border-[#092C44]'
                    : 'bg-white text-slate-800 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="block text-sm font-bold whitespace-nowrap">
                  {lang === 'bn' ? item.bn : item.en}
                </span>
                <span
                  className={`block text-xs mt-0.5 leading-snug ${
                    active ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  {lang === 'bn' ? item.descBn : item.descEn}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dashboard Bismillah & wisdom banner toggle */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-slate-200">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-slate-900">
            {lang === 'bn'
              ? 'ড্যাশবোর্ডে বিসমিল্লাহ ও কোরআনিক সুবচন'
              : 'Show Bismillah & daily Quranic verse on Dashboard'}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {lang === 'bn'
              ? 'ড্যাশবোর্ডের শীর্ষে সময়ের সাথে বদলানো সংক্ষিপ্ত আরবি আয়াত ও বাংলা অর্থ দেখাবে।'
              : 'Displays a compact time-matched verse with Bengali translation above the dashboard.'}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={prefs.showWisdomBanner}
          onClick={() => onChange({ ...prefs, showWisdomBanner: !prefs.showWisdomBanner })}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-bold border whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            prefs.showWisdomBanner
              ? 'bg-[#136F46] text-white border-[#136F46]'
              : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
          }`}
        >
          {prefs.showWisdomBanner
            ? lang === 'bn'
              ? 'চালু আছে'
              : 'On'
            : lang === 'bn'
              ? 'বন্ধ আছে'
              : 'Off'}
        </button>
      </div>
    </section>
  );
}
