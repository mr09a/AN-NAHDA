// এই ফাইলটি মোবাইল স্ক্রিনের নিচের দ্রুত নেভিগেশন বার পরিচালনা করে।
import { getAcademicSeasonPhase } from '../../lib/i18n';
import type { AppCtx } from '../../hooks/useAppController';

export function AppBottomNav({ app }: { app: AppCtx }) {
  const { activeTab, navItems, navigateTo } = app;
  const isResultSeason = getAcademicSeasonPhase().primaryAction === 'results';
  const ordered = isResultSeason
    ? [
        ...navItems.filter((item) => item.id === 'results'),
        ...navItems.filter((item) => item.id !== 'results'),
      ]
    : navItems;
  const visibleItems = ordered.slice(0, 5);
  if (visibleItems.length === 0) return null;

  return (
    <nav
      className="fixed bottom-0 inset-x-0 z-30 lg:hidden border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]"
      aria-label="Mobile navigation"
    >
      <div className="grid grid-flow-col auto-cols-fr">
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => navigateTo(item.id)}
              className={`relative flex min-h-[56px] flex-col items-center justify-center gap-0.5 px-1 py-1.5 text-[10px] font-bold transition-colors cursor-pointer ${
                active ? 'text-[#092C44]' : 'text-slate-500 hover:text-slate-800'
              }`}
            >
              {active && (
                <span className="absolute top-0 left-1/2 -translate-x-1/2 h-0.5 w-8 rounded-full bg-amber-500" />
              )}
              <Icon className="h-5 w-5 shrink-0" />
              <span className="max-w-full truncate">{item.label}</span>
              {typeof item.count === 'number' && item.count > 0 && (
                <span className="absolute right-2 top-1.5 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-bold text-white tabular-nums">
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
