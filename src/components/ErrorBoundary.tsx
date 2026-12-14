import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    errorMessage: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, errorMessage: error.message };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Application Error:', error, errorInfo);
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="max-w-lg w-full bg-white border border-slate-200 rounded-xl p-8">
            <div className="flex items-center gap-3 text-red-700 mb-4">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h1 className="text-lg font-semibold">
                সিস্টেমে একটি সমস্যা হয়েছে / System Error
              </h1>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed mb-4">
              ডেটা লোড বা সংরক্ষণের সময় একটি ত্রুটি ঘটেছে। অনুগ্রহ করে পৃষ্ঠাটি রিলোড করুন অথবা পুনরায় সাইন-ইন করে চেষ্টা করুন।
            </p>
            {this.state.errorMessage && !this.state.errorMessage.trim().startsWith('{') && (
              <div className="text-xs bg-slate-50 border border-slate-200 rounded-lg p-3 text-slate-700 mb-5 break-words">
                {this.state.errorMessage.slice(0, 220)}
              </div>
            )}
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#092C44] rounded-lg hover:bg-[#0E3D5E] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>পুনরায় লোড করুন (Reload)</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
