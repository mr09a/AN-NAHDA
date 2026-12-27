// এই ফাইলটি লেজি-লোডেড চাঙ্ক বা পর্দা লোড ব্যর্থ হলে পরিচ্ছন্ন পুনরুদ্ধার বার্তা ও রিট্রাই বোতাম দেখায়।
import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw, WifiOff } from 'lucide-react';
import type { LangMode } from '../../types/madrasa';

interface LazyChunkErrorBoundaryProps {
  children: ReactNode;
  lang: LangMode;
  resetKey?: string;
}

interface LazyChunkErrorBoundaryState {
  hasError: boolean;
}

export class LazyChunkErrorBoundary extends Component<
  LazyChunkErrorBoundaryProps,
  LazyChunkErrorBoundaryState
> {
  state: LazyChunkErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): LazyChunkErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: LazyChunkErrorBoundaryProps) {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(err: Error, info: ErrorInfo) {
    console.warn('[LazyChunkErrorBoundary]', err, info.componentStack);
  }

  render() {
    if (this.state.hasError) {
      const bn = this.props.lang === 'bn';
      return (
        <div
          role="alert"
          className="rounded-2xl border border-amber-200 bg-white p-6 text-center shadow-sm space-y-3"
        >
          <div className="mx-auto inline-flex h-11 w-11 items-center justify-center rounded-full bg-amber-50 text-amber-700">
            <WifiOff className="h-5 w-5" />
          </div>
          <p className="text-sm font-bold text-[#092C44]">
            {bn
              ? 'নেটওয়ার্ক বা আপডেটের কারণে পর্দাটি খোলা যায়নি'
              : 'Could not load this view due to network or an app update'}
          </p>
          <p className="text-xs text-slate-600">
            {bn
              ? 'চিন্তা নেই, আপনার কোনো তথ্য হারায়নি — নিচের বোতামে চাপ দিয়ে আবার চেষ্টা করুন।'
              : 'No data was lost — tap retry to load this section cleanly.'}
          </p>
          <button
            type="button"
            onClick={() => this.setState({ hasError: false })}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#092C44] px-4 py-2 text-xs font-bold text-white hover:bg-[#0E3D5E] cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{bn ? 'আবার চেষ্টা করুন' : 'Retry View'}</span>
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}
