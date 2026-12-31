import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { clearCollectionSyncTimestamps } from '../lib/v2/cachePolicy';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
  clearingCache: boolean;
}

function toPlainBengaliError(raw: string): string {
  const text = (raw || '').trim();
  if (!text || text.startsWith('{')) {
    return 'একটি অপ্রত্যাশিত কারিগরি সমস্যা হয়েছে। তবে আপনার সার্ভারের মূল তথ্য সম্পূর্ণ নিরাপদ আছে।';
  }
  if (/resource[- ]exhausted|quota/i.test(text)) {
    return 'আজকের ফ্রি ডাটাবেস সীমা শেষ হয়েছে (বাংলাদেশ সময় দুপুর ~২:০০টায় স্বয়ংক্রিয়ভাবে রিসেট হয়)।';
  }
  if (/network|offline|unavailable|fetch/i.test(text)) {
    return 'ইন্টারনেট সংযোগে সাময়িক সমস্যা হয়েছে। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।';
  }
  if (/chunk|loading css|dynamically imported module/i.test(text)) {
    return 'অ্যাপের নতুন ভার্সন আপডেট হয়েছে। “পেজ রিলোড করুন” চাপলেই ঠিক হয়ে যাবে।';
  }
  if (/permission[- ]denied/i.test(text)) {
    return 'এই তথ্য দেখার বা পরিবর্তনের অনুমতি আপনার বর্তমান রোলে নেই। রোল পরিবর্তন হয়ে থাকলে পুনরায় লগইন করুন অথবা অ্যাডমিনের সাথে যোগাযোগ করুন।';
  }
  return text.slice(0, 180);
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
    clearingCache: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, errorMessage: error?.message || '' };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Application Error:', error, errorInfo);
  }

  private handleRetryRender = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  private handleClearCacheAndReload = () => {
    this.setState({ clearingCache: true });
    try {
      clearCollectionSyncTimestamps();
      if (typeof localStorage !== 'undefined') {
        const toRemove: string[] = [];
        for (let i = 0; i < localStorage.length; i += 1) {
          const k = localStorage.key(i);
          if (k && (k.startsWith('annahda_sync_ts_') || k.startsWith('annahda_dash_summary_'))) {
            toRemove.push(k);
          }
        }
        toRemove.forEach((k) => localStorage.removeItem(k));
      }
    } catch {
      // ignore storage errors
    }
    window.location.reload();
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4 sm:p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm">
            <div className="flex items-center gap-3 text-red-700 mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-bold text-[#092C44]">
                সাময়িক একটি সমস্যা হয়েছে
              </h1>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed mb-4">
              {toPlainBengaliError(this.state.errorMessage)}
            </p>
            <p className="text-xs text-slate-500 leading-relaxed mb-6">
              আপনার মাদ্রাসার অনলাইন তথ্য নিরাপদ আছে। নিচের যেকোনো একটি বোতামে চাপ দিয়ে আবার শুরু করুন।
            </p>
            <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
              <button
                type="button"
                onClick={this.handleRetryRender}
                className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#136F46] rounded-xl hover:bg-[#0F5A38] transition-colors cursor-pointer active:scale-[0.98]"
              >
                <RefreshCw className="w-4 h-4" />
                <span>আবার চেষ্টা করুন</span>
              </button>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="min-h-[46px] flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-[#092C44] rounded-xl hover:bg-[#0E3D5E] transition-colors cursor-pointer active:scale-[0.98]"
              >
                <RotateCcw className="w-4 h-4" />
                <span>পেজ রিলোড করুন</span>
              </button>
            </div>
            <button
              type="button"
              disabled={this.state.clearingCache}
              onClick={this.handleClearCacheAndReload}
              className="mt-3 w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 border border-slate-200 rounded-xl hover:bg-slate-200/80 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>
                {this.state.clearingCache
                  ? 'ক্যাশ পরিষ্কার হচ্ছে…'
                  : 'শুধু ফোনের ক্যাশ পরিষ্কার করে চালু করুন (সার্ভার তথ্য নিরাপদ থাকবে)'}
              </span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
