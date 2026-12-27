// এই ফাইলটি মোবাইল স্ক্রিনের নিচের দ্রুত নেভিগেশন বার পরিষ্কার ও সংক্ষিপ্ত লেবেলসহ পরিচালনা করে।
import { getAcademicSeasonPhase } from '../../lib/i18n';
import type { ActiveTab } from '../../types/madrasa';
import type { AppCtx } from '../../hooks/useAppController';

const SHORT_TAB_LABELS_BN: Partial<Record<ActiveTab, string>> = {
  overview: 'ড্যাশবোর্ড',
  routine: 'রুটিন',
  holidays: 'নোটিশ',
  fees: 'বেতন ও ফি',
  accounts: 'আয়-ব্যয়',
  reports: 'রিপোর্ট',
  daily_log: 'লগ',
  classes: 'শ্রেণি',
  students: 'শিক্ষার্থী',
  missing_docs: 'কাগজপত্র',
  results: 'ফলাফল',
  messages: 'বার্তা',
  settings: 'সেটিংস',
};

const SHORT_TAB_LABELS_EN: Partial<Record<ActiveTab, string>> = {
  overview: 'Home',
  routine: 'Routine',
  holidays: 'Notices',
  fees: 'Fees',
  accounts: 'Accounts',
  reports: 'Reports',
  daily_log: 'Activity',
  classes: 'Classes',
  students: 'Students',
  missing_docs: 'Docs',
  results: 'Results',
  messages: 'Messages',
  settings: 'Settings',
};

export function AppBottomNav({ app }: { app: AppCtx }) {
  const { activeTab, lang, navItems, navigateTo, solar } = app;
  const isResultSeason = getAcademicSeasonPhase().primaryAction === 'results';
  const baseOrder: ActiveTab[] = isResultSeason
    ? ['overview', 'fees', 'routine', 'results', 'holidays']
    : ['overview', 'students', 'fees', 'routine', 'holidays'];
  const preferred = baseOrder
    .map((id) => navItems.find((item) => item.id === id))
    .filter((item): item is (typeof navItems)[number] => Boolean(item));
  const remaining = navItems.filter((item) => !preferred.some((p) => p.id === item.id));
  const visibleItems = [...preferred, ...remaining].slice(0, 5);
  if (visibleItems.length === 0) return null;

  const darkNav = solar.headerDarkSurface;

  return (
    <nav
      className={`fixed bottom-0 inset-x-0 z-30 lg:hidden border-t shadow-[0_-4px_16px_-10px_rgba(9,44,68,0.18)] pb-[env(safe-area-inset-bottom)] transition-colors duration-500 ${solar.mobileNavClass}`}
      aria-label="Mobile navigation"
    >
      <div className="grid grid-flow-col auto-cols-fr">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          const shortLabel =
            (lang === 'bn' ? SHORT_TAB_LABELS_BN[item.id] : SHORT_TAB_LABELS_EN[item.id]) ||
            item.label;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`crest-press relative flex min-h-[50px] flex-col items-center justify-center gap-0.5 px-1 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                active
                  ? darkNav
                    ? 'text-amber-300'
                    : 'text-[#092C44]'
                  : darkNav
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {active && (
                <span
                  className={`animate-crest-fade-up absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full ${
                    darkNav ? 'bg-amber-300' : 'bg-[#136F46]'
                  }`}
                />
              )}
              <Icon
                className={`h-5 w-5 shrink-0 ${
                  active ? (darkNav ? 'text-amber-300' : 'text-[#136F46]') : ''
                }`}
              />
              <span className="max-w-full whitespace-nowrap truncate">{shortLabel}</span>
              {typeof item.count === 'number' && item.count > 0 && item.id !== 'holidays' && item.id !== 'routine' && (
                <span className="absolute right-2 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white tabular-nums">
                  {item.count > 9 ? '9+' : item.count}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
