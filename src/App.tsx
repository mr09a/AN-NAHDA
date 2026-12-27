// এই ফাইলটি অ্যাপের মূল লেআউট, সাইডবার, টপবার, ট্যাব ভিউ এবং গ্লোবাল মডাল ওভারলে একত্রিত করে।
import { Suspense, lazy } from 'react';
import { RefreshCw } from 'lucide-react';
import { useAppController } from './hooks/useAppController';
import { MadrasaBackdrop } from './components/MadrasaBackdrop';
import { MadrasaLoader } from './components/MadrasaLoader';
import { AppSidebar } from './components/app/AppSidebar';
import { AppTopBar } from './components/app/AppTopBar';
import { AppStatusBanners } from './components/app/AppStatusBanners';
import { AppOverviewTab } from './components/app/AppOverviewTab';
import { AppAcademicTabs } from './components/app/AppAcademicTabs';
import { AppFinanceAndResultsTabs } from './components/app/AppFinanceAndResultsTabs';
import { AppMessagesAndSettingsTabs } from './components/app/AppMessagesAndSettingsTabs';
import { AppBottomNav } from './components/app/AppBottomNav';
import { AppOverlays } from './components/app/AppOverlays';
import { LazyChunkErrorBoundary } from './components/app/LazyChunkErrorBoundary';

const AppLoginModal = lazy(() =>
  import('./components/app/AppLoginModal').then((m) => ({ default: m.AppLoginModal }))
);

export default function App() {
  const app = useAppController();
  if (!app) {
    return null;
  }

  const {
    activeTab,
    ambiencePrefs,
    bootResolving,
    dataLoading,
    lang,
    pinModalOpen,
    solar,
    workspace,
  } = app;

  return (
    <div
      className={`relative min-h-[100dvh] w-full max-w-full overflow-x-clip flex flex-col lg:flex-row transition-colors duration-700 ${solar.shellBgClass} ${solar.surfaceClass}`}
    >
      <MadrasaBackdrop solar={solar} mode={ambiencePrefs.backdropMode} />

      <AppSidebar app={app} />

      {/* Main Content Area */}
      <div className="relative flex-1 min-w-0 flex flex-col">
        <AppTopBar app={app} />

        {/* Active View Viewport */}
        <main className="flex-1 min-w-0 w-full max-w-7xl mx-auto px-3 pt-2.5 pb-20 sm:p-5 lg:p-6 lg:pb-8 overflow-x-clip">
          <AppStatusBanners app={app} />

          <LazyChunkErrorBoundary lang={lang} resetKey={activeTab}>
            <Suspense
              fallback={
                <div
                  role="status"
                  aria-live="polite"
                  className="min-h-[200px] rounded-2xl border border-slate-200 bg-white p-6 flex items-center justify-center gap-3 text-sm font-medium text-slate-600"
                >
                  <RefreshCw className="w-4 h-4 animate-spin text-[#092C44]" />
                  <span>{lang === 'bn' ? 'পর্দা প্রস্তুত হচ্ছে…' : 'Preparing view…'}</span>
                </div>
              }
            >
              <div key={activeTab} className="crest-tab-enter">
                {dataLoading || bootResolving ? (
                  <MadrasaLoader
                    variant="skeleton"
                    lang={lang}
                    messageBn={workspace.madrasaNameBn || 'আন-নাহদা গ্লোবাল মডেল মাদ্রাসা'}
                    messageEn={workspace.madrasaNameEn || 'An-Nahda Global Model Madrasa'}
                    subtextBn={
                      bootResolving
                        ? 'ব্যবহারকারীর অনুমতি যাচাই হচ্ছে...'
                        : 'ফোনে জমা তথ্য ও সর্বশেষ রেকর্ড প্রস্তুত হচ্ছে...'
                    }
                    subtextEn={
                      bootResolving
                        ? 'Checking account access...'
                        : 'Preparing cached and latest records...'
                    }
                  />
                ) : (
                  <>
                    {(activeTab === 'overview' || activeTab === 'classes') && (
                      <AppOverviewTab app={app} />
                    )}
                    <AppAcademicTabs app={app} />
                    <AppFinanceAndResultsTabs app={app} />
                    <AppMessagesAndSettingsTabs app={app} />
                  </>
                )}
              </div>
            </Suspense>
          </LazyChunkErrorBoundary>
        </main>
      </div>

      {pinModalOpen && (
        <LazyChunkErrorBoundary lang={lang} resetKey="login-modal">
          <Suspense fallback={null}>
            <AppLoginModal app={app} />
          </Suspense>
        </LazyChunkErrorBoundary>
      )}
      <AppBottomNav app={app} />
      <AppOverlays app={app} />
    </div>
  );
}
